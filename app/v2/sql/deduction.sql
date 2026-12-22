-- 扣款排程（2026-12-23）：每期一筆應扣；10 號前確認入帳；忘記扣則留在逾期；延後只改 due_period 並留紀錄。

create table if not exists public.loan_schedule (
  id bigint generated always as identity primary key,
  loan_id bigint not null references public.loans(id) on delete cascade,
  period text not null check (period ~ '^\d{4}-\d{2}$'),
  due_period text not null check (due_period ~ '^\d{4}-\d{2}$'),
  planned_amount int not null check (planned_amount > 0),
  status text not null default '待扣' check (status in ('待扣','已扣')),
  paid_at timestamptz,
  unique (loan_id, period)
);

create table if not exists public.loan_schedule_log (
  id bigint generated always as identity primary key,
  schedule_id bigint not null references public.loan_schedule(id) on delete cascade,
  from_period text not null,
  to_period text not null,
  reason text not null,
  created_at timestamptz not null default now()
);

alter table public.loan_schedule enable row level security;
alter table public.loan_schedule_log enable row level security;

-- 新增借支：多一個 p_first（第一次扣款的薪資月），同時建立第一期應扣
drop function if exists public.loan_create(text, text, text, text, int, int, text);
create or replace function public.loan_create(p_token text, p_store text, p_employee_id text, p_kind text, p_amount int, p_monthly int, p_note text, p_first text)
returns json language plpgsql security definer set search_path = public as $$
declare v_emp employees; v_monthly int; v_id bigint;
begin
  perform _require_owner(p_token);
  select * into v_emp from employees where id = p_employee_id;
  if not found or v_emp.store <> p_store or v_emp.status not in ('在職','留職停薪') then raise exception 'not_found'; end if;
  if p_kind not in ('一般','分期') then raise exception 'invalid_kind'; end if;
  if coalesce(p_amount, 0) <= 0 then raise exception 'amount_invalid'; end if;
  if p_first is null or p_first !~ '^\d{4}-\d{2}$' then raise exception 'period_invalid'; end if;
  if p_kind = '一般' then v_monthly := null;
  else
    v_monthly := coalesce(p_monthly, 0);
    if v_monthly <= 0 or v_monthly > p_amount then raise exception 'monthly_invalid'; end if;
  end if;
  insert into loans(employee_id, store, kind, amount, monthly_deduction, balance, note)
  values (p_employee_id, p_store, p_kind, p_amount, v_monthly, p_amount, nullif(trim(coalesce(p_note, '')), ''))
  returning id into v_id;
  insert into loan_schedule(loan_id, period, due_period, planned_amount)
  values (v_id, p_first, p_first, case when p_kind = '一般' then p_amount else v_monthly end);
  return json_build_object('ok', true, 'id', v_id);
end $$;

-- 扣款清單（老闆）：分期借支自動補到本期的應扣；回傳本期待扣、逾期未扣、本期已扣
create or replace function public.loan_schedule_list(p_token text, p_store text, p_period text)
returns json language plpgsql security definer set search_path = public as $$
declare r record; v_per text; v_rem int;
begin
  perform _require_admin(p_token, p_store);
  if p_period is null or p_period !~ '^\d{4}-\d{2}$' then raise exception 'period_invalid'; end if;
  for r in select * from loans where store = p_store and status = '進行中' and kind = '分期' loop
    v_per := (select max(period) from loan_schedule where loan_id = r.id);
    if v_per is null then continue; end if;
    while v_per < p_period loop
      v_per := to_char((v_per || '-01')::date + interval '1 month', 'YYYY-MM');
      v_rem := r.balance - coalesce((select sum(planned_amount) from loan_schedule where loan_id = r.id and status = '待扣'), 0);
      exit when v_rem <= 0;
      insert into loan_schedule(loan_id, period, due_period, planned_amount)
      values (r.id, v_per, v_per, least(r.monthly_deduction, v_rem))
      on conflict (loan_id, period) do nothing;
    end loop;
  end loop;
  return coalesce((
    select json_agg(x order by x.due_period, x.name) from (
      select s.id, s.loan_id, e.name, l.kind, s.period, s.due_period, s.planned_amount, s.status, l.balance
      from loan_schedule s
      join loans l on l.id = s.loan_id
      join employees e on e.id = l.employee_id
      where l.store = p_store
        and ((s.status = '待扣' and s.due_period <= p_period and l.status = '進行中')
          or (s.status = '已扣' and s.due_period = p_period))
    ) x
  ), '[]'::json);
end $$;

-- 確認已扣（老闆）：金額以應扣為準，不超過剩餘；入帳後扣除剩餘金額
create or replace function public.loan_schedule_confirm(p_token text, p_id bigint)
returns json language plpgsql security definer set search_path = public as $$
declare s loan_schedule; v_loan loans; v_amt int; v_bal int;
begin
  perform _require_owner(p_token);
  select * into s from loan_schedule where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  if s.status <> '待扣' then raise exception 'already_done'; end if;
  select * into v_loan from loans where id = s.loan_id for update;
  if v_loan.status <> '進行中' then raise exception 'already_closed'; end if;
  v_amt := least(s.planned_amount, v_loan.balance);
  if v_amt <= 0 then raise exception 'amount_invalid'; end if;
  begin
    insert into loan_repayments(loan_id, period, amount) values (v_loan.id, s.due_period, v_amt);
  exception when unique_violation then
    raise exception 'already_deducted';
  end;
  update loans set balance = balance - v_amt,
                   status = case when balance - v_amt = 0 then '已還清' else status end
  where id = v_loan.id
  returning balance into v_bal;
  update loan_schedule set status = '已扣', planned_amount = v_amt, paid_at = now() where id = s.id;
  return json_build_object('ok', true, 'amount', v_amt, 'balance', v_bal);
end $$;

-- 延後（老闆）：移到更晚的薪資月，必填原因，留紀錄；借支總額不變
create or replace function public.loan_schedule_defer(p_token text, p_id bigint, p_to text, p_reason text)
returns json language plpgsql security definer set search_path = public as $$
declare s loan_schedule;
begin
  perform _require_owner(p_token);
  select * into s from loan_schedule where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  if s.status <> '待扣' then raise exception 'already_done'; end if;
  if p_to is null or p_to !~ '^\d{4}-\d{2}$' or p_to <= s.due_period then raise exception 'defer_invalid'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'reason_required'; end if;
  insert into loan_schedule_log(schedule_id, from_period, to_period, reason)
  values (s.id, s.due_period, p_to, trim(p_reason));
  update loan_schedule set due_period = p_to where id = s.id;
  return json_build_object('ok', true);
end $$;
