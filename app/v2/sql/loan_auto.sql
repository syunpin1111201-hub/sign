-- 借支每月 10 號自動扣（2027-01-03）。先關著，換新版那天資料重抓對過才打開：
--   update loan_auto_cfg set on_from = 'YYYY-MM';   從哪個薪資月開始自動扣；null＝關著
-- 誰來叫：班表發布的 Google 程式每 5 分鐘本來就會問 shift_want，順便看一下到時間了沒。一個月只會跑一次。
-- 順便修好：延後的那期跟原本那個月的那期撞在同一個月時，舊寫法只扣一筆、另一筆沒扣就標成已扣。
--   扣款紀錄改成一期一筆（schedule_id），同一個月可以有兩期。
-- 還原：loan_auto_rollback.sql

alter table public.loan_repayments add column if not exists schedule_id bigint references public.loan_schedule(id) on delete cascade;
alter table public.loan_repayments drop constraint if exists loan_repayments_loan_id_period_key;
create unique index if not exists loan_repayments_sched_uq on public.loan_repayments(schedule_id);
create unique index if not exists loan_repayments_manual_uq on public.loan_repayments(loan_id, period) where schedule_id is null;

create table if not exists public.loan_auto_cfg (id int primary key default 1 check (id = 1), on_from text check (on_from ~ '^\d{4}-\d{2}$'), day int not null default 10 check (day between 1 and 28), hour int not null default 8 check (hour between 0 and 23));
insert into public.loan_auto_cfg(id) values (1) on conflict do nothing;
create table if not exists public.loan_auto_runs (period text primary key, at timestamptz not null default now(), n int not null default 0, total int not null default 0, error text);
alter table public.loan_auto_cfg enable row level security; alter table public.loan_auto_runs enable row level security;

-- 排到這個月為止該扣的每一期。分期照每月扣；一般是一次扣完，改少扣才會有剩下的，排到下個月
create or replace function public._loan_fill(p_store text, p_period text) returns void language plpgsql security definer set search_path = public as $$
declare r loans; v_per text; v_rem int;
begin
  for r in select * from loans where (p_store is null or store = p_store) and status = '進行中' and disbursed_at is not null for update loop
    v_per := (select max(greatest(period, case when status = '已扣' then due_period end)) from loan_schedule where loan_id = r.id);
    if v_per is null then continue; end if;
    while v_per < p_period loop
      v_per := to_char((v_per || '-01')::date + interval '1 month', 'YYYY-MM');
      v_rem := r.balance - coalesce((select sum(planned_amount) from loan_schedule where loan_id = r.id and status = '待扣'), 0);
      exit when v_rem <= 0;
      insert into loan_schedule(loan_id, period, due_period, planned_amount) values (r.id, v_per, v_per, least(coalesce(r.monthly_deduction, v_rem), v_rem)) on conflict (loan_id, period) do nothing;
    end loop;
  end loop;
end $$;

-- 扣一期。回傳扣了多少；這期不能扣就回 null
create or replace function public._loan_take(p_id bigint) returns int language plpgsql security definer set search_path = public as $$
declare s loan_schedule; l loans; v_amt int;
begin
  select l2.* into l from loans l2 join loan_schedule x on x.loan_id = l2.id where x.id = p_id for update of l2;
  select * into s from loan_schedule where id = p_id for update;
  if s.id is null or s.status <> '待扣' or l.status <> '進行中' or l.disbursed_at is null then return null; end if;
  v_amt := least(s.planned_amount, l.balance); if v_amt <= 0 then return null; end if;
  -- 這個月已經用手動還款記過（舊資料），這期就當扣過，不再扣一次
  if exists (select 1 from loan_repayments where loan_id = l.id and period = s.period and schedule_id is null) then update loan_schedule set status = '已扣', paid_at = now() where id = s.id; return null; end if;
  insert into loan_repayments(loan_id, period, amount, schedule_id) values (l.id, s.due_period, v_amt, s.id);
  update loans set balance = balance - v_amt, status = case when balance - v_amt = 0 then '已還清' else status end where id = l.id;
  update loan_schedule set status = '已扣', planned_amount = v_amt, paid_at = now() where id = s.id;
  return v_amt;
end $$;

create or replace function public.loan_auto_deduct(p_period text) returns json language plpgsql security definer set search_path = public as $$
declare x bigint; v_amt int; v_list jsonb := '[]'; v_total int := 0;
begin
  if p_period is null or p_period !~ '^\d{4}-\d{2}$' then raise exception 'period_invalid'; end if;
  perform _loan_fill(null, p_period);
  for x in select id from loan_schedule where status = '待扣' and due_period <= p_period order by due_period, id loop
    v_amt := _loan_take(x); if v_amt is null then continue; end if;
    v_total := v_total + v_amt;
    v_list := v_list || (select jsonb_build_object('name', e.name, 'store', l.store, 'amount', v_amt, 'balance', l.balance, 'period', s.due_period)
      from loan_schedule s join loans l on l.id = s.loan_id join employees e on e.id = l.employee_id where s.id = x);
  end loop;
  return json_build_object('period', p_period, 'total', v_total, 'items', v_list);
end $$;

-- 到時間了就扣，一個月一次。p_now 只給測試用
create or replace function public._loan_auto_tick(p_now timestamptz default now()) returns boolean language plpgsql security definer set search_path = public as $$
declare c loan_auto_cfg; t timestamp := p_now at time zone 'Asia/Taipei'; v_per text := to_char(t, 'YYYY-MM'); j json; v_err text;
begin
  select * into c from loan_auto_cfg where id = 1;
  if c.on_from is null or v_per < c.on_from or t < date_trunc('month', t) + make_interval(days => c.day - 1, hours => c.hour) then return false; end if;
  insert into loan_auto_runs(period, at) values (v_per, p_now) on conflict (period) do nothing; if not found then return false; end if;
  begin j := loan_auto_deduct(v_per);
  exception when others then get stacked diagnostics v_err = message_text; end;
  update loan_auto_runs set n = coalesce(json_array_length(j->'items'), 0), total = coalesce((j->>'total')::int, 0), error = v_err where period = v_per;
  return v_err is null;
end $$;

create or replace function public.shift_want(p_key text) returns json language plpgsql security definer set search_path = public as $$
begin
  perform _rec_ok(p_key);
  begin perform _loan_auto_tick(); exception when others then null; end;
  return (select coalesce(json_agg(store), '[]'::json) from shift_draft where want_at is not null or quick_at is not null);
end $$;

-- 扣款清單上面那一行：有沒有打開、這個月哪天扣、扣了沒
create or replace function public.loan_auto_info(p_token text) returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token);
  return (select json_build_object('from', c.on_from, 'day', c.day, 'hour', c.hour, 'run', (select json_build_object('period', r.period, 'at', r.at, 'n', r.n, 'total', r.total, 'bad', r.error is not null)
    from loan_auto_runs r where r.period = to_char(now() at time zone 'Asia/Taipei', 'YYYY-MM'))) from loan_auto_cfg c where id = 1);
end $$;
-- 首頁：扣好後三天內說一聲；沒扣成功就一直掛著
create or replace function public._home_loanauto() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('p', period, 'n', n, 'total', total, 'bad', error is not null) from loan_auto_runs where error is not null or (n > 0 and at > now() - interval '3 days') order by error is null, period desc limit 1 $$;
-- 沒扣成功，按一下再扣一次
create or replace function public.loan_auto_retry(p_token text) returns json language plpgsql security definer set search_path = public as $$
declare r loan_auto_runs; j json;
begin
  perform _require_owner(p_token); select * into r from loan_auto_runs where error is not null order by period limit 1 for update; if not found then raise exception 'not_found'; end if;
  j := loan_auto_deduct(r.period); update loan_auto_runs set at = now(), n = json_array_length(j->'items'), total = (j->>'total')::int, error = null where period = r.period;
  return j;
end $$;

-- 老闆的清單、按確認、改金額、手動還款：改用同一套
create or replace function public.loan_schedule_list(p_token text, p_store text, p_period text) returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token);
  if p_period is null or p_period !~ '^\d{4}-\d{2}$' then raise exception 'period_invalid'; end if;
  perform _loan_fill(p_store, p_period);
  return coalesce((select json_agg(x order by x.due_period, x.name) from (
      select s.id, s.loan_id, e.name, l.kind, s.period, s.due_period, s.planned_amount, s.status, l.balance
      from loan_schedule s join loans l on l.id = s.loan_id join employees e on e.id = l.employee_id
      where l.store = p_store and l.disbursed_at is not null
        and ((s.status = '待扣' and s.due_period <= p_period and l.status = '進行中') or (s.status = '已扣' and s.due_period = p_period))) x), '[]'::json);
end $$;
create or replace function public.loan_schedule_confirm(p_token text, p_id bigint) returns json language plpgsql security definer set search_path = public as $$
declare s loan_schedule; l loans; v_amt int;
begin
  perform _require_owner(p_token);
  select * into s from loan_schedule where id = p_id; if not found then raise exception 'not_found'; end if;
  if s.status <> '待扣' then raise exception 'already_done'; end if;
  select * into l from loans where id = s.loan_id; if l.status <> '進行中' then raise exception 'already_closed'; end if;
  v_amt := _loan_take(p_id); if v_amt is null then raise exception 'amount_invalid'; end if;
  return json_build_object('ok', true, 'amount', v_amt, 'balance', (select balance from loans where id = l.id));
end $$;
create or replace function public.loan_schedule_adjust(p_token text, p_id bigint, p_amount int, p_reason text) returns json language plpgsql security definer set search_path = public as $$
declare s loan_schedule; l loans; v_diff int; v_bal int;
begin
  perform _require_owner(p_token);
  select * into s from loan_schedule where id = p_id for update; if not found then raise exception 'not_found'; end if;
  if s.status <> '已扣' then raise exception 'not_deducted'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'amount_invalid'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'reason_required'; end if;
  select * into l from loans where id = s.loan_id for update;
  v_diff := s.planned_amount - p_amount; if v_diff = 0 then raise exception 'amount_unchanged'; end if;
  if l.balance + v_diff < 0 then raise exception 'amount_invalid'; end if;
  update loans set balance = balance + v_diff, status = case when balance + v_diff > 0 then '進行中' else '已還清' end where id = l.id returning balance into v_bal;
  update loan_repayments set amount = p_amount where schedule_id = s.id or (schedule_id is null and loan_id = l.id and period = s.due_period);
  update loan_schedule set planned_amount = p_amount where id = s.id;
  insert into loan_schedule_log(schedule_id, from_period, to_period, reason) values (s.id, s.due_period, s.due_period, '改金額 ' || s.planned_amount || ' → ' || p_amount || '：' || trim(p_reason));
  return json_build_object('ok', true, 'balance', v_bal);
end $$;

revoke all on function public._loan_fill(text, text), public._loan_take(bigint), public._loan_auto_tick(timestamptz), public._home_loanauto(), public.loan_auto_deduct(text) from public, anon, authenticated;
grant execute on function public.loan_auto_deduct(text) to service_role;
revoke all on table public.loan_auto_cfg, public.loan_auto_runs from anon, authenticated;
grant execute on function public.loan_auto_info(text), public.loan_auto_retry(text), public.loan_schedule_list(text, text, text), public.loan_schedule_confirm(text, bigint), public.loan_schedule_adjust(text, bigint, int, text), public.shift_want(text) to anon, authenticated;
