-- 借支簽名（2026-12-31）：新借支先由員工在 APP 簽名 → 老闆匯款 → 才納入扣款排程
-- 執行順序：只執行一次。執行前已存在的借支視為已簽、已匯款（避免被當成待簽名）。

alter table public.loans add column if not exists signed_at timestamptz;
alter table public.loans add column if not exists sign_image text;
alter table public.loans add column if not exists disbursed_at timestamptz;

update public.loans
set signed_at = created_at, disbursed_at = created_at
where signed_at is null and disbursed_at is null;

-- 通知佇列：會計機器人（Apps Script）定時讀取 sent_at 為空的資料，送出後回寫 sent_at
create table if not exists public.loan_notify (
  id bigint generated always as identity primary key,
  loan_id bigint not null references public.loans(id),
  event text not null check (event in ('已簽名','已匯款')),
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
alter table public.loan_notify enable row level security;

-- 我的借支（員工）：含簽名狀態與第一次扣款月份
create or replace function public.loan_my(p_token text)
returns json language plpgsql security definer set search_path = public as $$
declare e employees;
begin
  e := _emp_from_token(p_token);
  if e.id is null then raise exception 'forbidden'; end if;
  return coalesce((
    select json_agg(x order by x.created_at desc) from (
      select l.id, l.store, l.kind, l.amount, l.monthly_deduction, l.balance, l.status, l.note, l.created_at,
        l.signed_at, l.disbursed_at,
        case when l.disbursed_at is not null then '已匯款'
             when l.signed_at is not null then '已簽名'
             else '待簽名' end as sign_state,
        (select min(s.due_period) from loan_schedule s where s.loan_id = l.id and s.status = '待扣') as first_due
      from loans l
      where l.employee_id = e.id
    ) x
  ), '[]'::json);
end $$;

-- 借支總表（老闆：任何門市；幹部：自己門市）：多回傳簽名與匯款狀態
create or replace function public.loan_list(p_token text, p_store text)
returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_admin(p_token, p_store);
  return coalesce((
    select json_agg(x order by x.status, x.created_at desc) from (
      select l.id, l.employee_id, e.name, l.kind, l.amount, l.monthly_deduction, l.balance, l.status, l.note, l.created_at,
        l.signed_at, l.disbursed_at,
        case when l.disbursed_at is not null then '已匯款'
             when l.signed_at is not null then '已簽名'
             else '待簽名' end as sign_state
      from loans l join employees e on e.id = l.employee_id
      where l.store = p_store
    ) x
  ), '[]'::json);
end $$;

-- 員工簽名：只能簽自己的借支，且只能簽一次
create or replace function public.loan_sign(p_token text, p_loan_id bigint, p_image text)
returns json language plpgsql security definer set search_path = public as $$
declare e employees; l loans; v_at text;
begin
  e := _emp_from_token(p_token);
  if e.id is null then raise exception 'forbidden'; end if;
  select * into l from loans where id = p_loan_id and employee_id = e.id;
  if not found then raise exception 'not_found'; end if;
  if l.signed_at is not null then raise exception 'already_signed'; end if;
  if l.status <> '進行中' then raise exception 'already_closed'; end if;
  if p_image is null or p_image !~ '^data:image/png;base64,' or length(p_image) > 400000 then
    raise exception 'sign_invalid';
  end if;
  update loans set signed_at = now(), sign_image = p_image where id = l.id;
  insert into loan_notify(loan_id, event) values (l.id, '已簽名');
  v_at := to_char(now() at time zone 'Asia/Taipei', 'YYYY-MM-DD HH24:MI');
  return json_build_object('ok', true, 'at', v_at);
end $$;

-- 老闆匯款：必須先簽名；匯款後這筆才會納入扣款
create or replace function public.loan_disburse(p_token text, p_loan_id bigint)
returns json language plpgsql security definer set search_path = public as $$
declare l loans;
begin
  perform _require_owner(p_token);
  select * into l from loans where id = p_loan_id;
  if not found then raise exception 'not_found'; end if;
  if l.signed_at is null then raise exception 'not_signed'; end if;
  if l.disbursed_at is not null then raise exception 'already_disbursed'; end if;
  update loans set disbursed_at = now() where id = l.id;
  insert into loan_notify(loan_id, event) values (l.id, '已匯款');
  return json_build_object('ok', true);
end $$;

-- 扣款清單：只納入已匯款的借支（待簽名、已簽名未匯款的不扣）
create or replace function public.loan_schedule_list(p_token text, p_store text, p_period text)
returns json language plpgsql security definer set search_path = public as $$
declare r record; v_per text; v_rem int;
begin
  perform _require_admin(p_token, p_store);
  if p_period is null or p_period !~ '^\d{4}-\d{2}$' then raise exception 'period_invalid'; end if;
  for r in select * from loans where store = p_store and status = '進行中' and kind = '分期' and disbursed_at is not null loop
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
        and l.disbursed_at is not null
        and ((s.status = '待扣' and s.due_period <= p_period and l.status = '進行中')
          or (s.status = '已扣' and s.due_period = p_period))
    ) x
  ), '[]'::json);
end $$;
