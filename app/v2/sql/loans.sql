-- 借支（2026-12-23）：資料表 + 函式。RLS 開啟、不開 policy，全部走 security definer 函式。

create table if not exists public.loans (
  id bigint generated always as identity primary key,
  employee_id text not null references public.employees(id),
  store text not null,
  kind text not null check (kind in ('一般','分期')),
  amount int not null check (amount > 0),
  monthly_deduction int not null check (monthly_deduction > 0),
  balance int not null check (balance >= 0),
  status text not null default '進行中' check (status in ('進行中','已還清')),
  note text,
  created_at timestamptz not null default now()
);

create table if not exists public.loan_repayments (
  id bigint generated always as identity primary key,
  loan_id bigint not null references public.loans(id) on delete cascade,
  period text not null check (period ~ '^\d{4}-\d{2}$'),
  amount int not null check (amount > 0),
  created_at timestamptz not null default now(),
  unique (loan_id, period)
);

alter table public.loans enable row level security;
alter table public.loan_repayments enable row level security;

-- 新增借支（只有老闆）。一般借支＝下次發薪一次扣清，所以每月扣款＝金額；分期要填每月扣款。
create or replace function public.loan_create(p_token text, p_store text, p_employee_id text, p_kind text, p_amount int, p_monthly int, p_note text)
returns json language plpgsql security definer set search_path = public as $$
declare v_emp employees; v_monthly int; v_id bigint;
begin
  perform _require_owner(p_token);
  select * into v_emp from employees where id = p_employee_id;
  if not found or v_emp.store <> p_store or v_emp.status not in ('在職','留職停薪') then raise exception 'not_found'; end if;
  if p_kind not in ('一般','分期') then raise exception 'invalid_kind'; end if;
  if coalesce(p_amount, 0) <= 0 then raise exception 'amount_invalid'; end if;
  if p_kind = '一般' then v_monthly := p_amount;
  else
    v_monthly := coalesce(p_monthly, 0);
    if v_monthly <= 0 or v_monthly > p_amount then raise exception 'monthly_invalid'; end if;
  end if;
  insert into loans(employee_id, store, kind, amount, monthly_deduction, balance, note)
  values (p_employee_id, p_store, p_kind, p_amount, v_monthly, p_amount, nullif(trim(coalesce(p_note, '')), ''))
  returning id into v_id;
  return json_build_object('ok', true, 'id', v_id);
end $$;

-- 借支總表（老闆：任何門市；幹部：自己門市）
create or replace function public.loan_list(p_token text, p_store text)
returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_admin(p_token, p_store);
  return coalesce((
    select json_agg(x order by x.status, x.created_at desc) from (
      select l.id, l.employee_id, e.name, l.kind, l.amount, l.monthly_deduction, l.balance, l.status, l.note, l.created_at
      from loans l join employees e on e.id = l.employee_id
      where l.store = p_store
    ) x
  ), '[]'::json);
end $$;

-- 登記扣款（老闆）：同一張借支、同一個月只能扣一次；扣到 0 就改成已還清
create or replace function public.loan_repay(p_token text, p_loan_id bigint, p_period text, p_amount int)
returns json language plpgsql security definer set search_path = public as $$
declare v_loan loans; v_bal int;
begin
  perform _require_owner(p_token);
  if p_period is null or p_period !~ '^\d{4}-\d{2}$' then raise exception 'period_invalid'; end if;
  select * into v_loan from loans where id = p_loan_id for update;
  if not found then raise exception 'not_found'; end if;
  if v_loan.status <> '進行中' then raise exception 'already_closed'; end if;
  if coalesce(p_amount, 0) <= 0 or p_amount > v_loan.balance then raise exception 'amount_invalid'; end if;
  begin
    insert into loan_repayments(loan_id, period, amount) values (p_loan_id, p_period, p_amount);
  exception when unique_violation then
    raise exception 'already_deducted';
  end;
  update loans set balance = balance - p_amount,
                   status = case when balance - p_amount = 0 then '已還清' else status end
  where id = p_loan_id
  returning balance into v_bal;
  return json_build_object('ok', true, 'balance', v_bal);
end $$;

-- 員工看自己的借支
create or replace function public.loan_my(p_token text)
returns json language plpgsql security definer set search_path = public as $$
declare e employees;
begin
  e := _emp_from_token(p_token);
  if e.id is null then raise exception 'forbidden'; end if;
  return coalesce((
    select json_agg(x order by x.created_at desc) from (
      select id, kind, amount, monthly_deduction, balance, status, note, created_at
      from loans where employee_id = e.id
    ) x
  ), '[]'::json);
end $$;

-- 修正（2026-12-23）：一般借支不設每月扣款，扣哪一期的薪資由老闆在登記扣款時選月份，可分次扣。
alter table public.loans drop constraint if exists loans_monthly_deduction_check;
alter table public.loans alter column monthly_deduction drop not null;
alter table public.loans add constraint loans_monthly_deduction_check check (monthly_deduction is null or monthly_deduction > 0);

create or replace function public.loan_create(p_token text, p_store text, p_employee_id text, p_kind text, p_amount int, p_monthly int, p_note text)
returns json language plpgsql security definer set search_path = public as $$
declare v_emp employees; v_monthly int; v_id bigint;
begin
  perform _require_owner(p_token);
  select * into v_emp from employees where id = p_employee_id;
  if not found or v_emp.store <> p_store or v_emp.status not in ('在職','留職停薪') then raise exception 'not_found'; end if;
  if p_kind not in ('一般','分期') then raise exception 'invalid_kind'; end if;
  if coalesce(p_amount, 0) <= 0 then raise exception 'amount_invalid'; end if;
  if p_kind = '一般' then v_monthly := null;
  else
    v_monthly := coalesce(p_monthly, 0);
    if v_monthly <= 0 or v_monthly > p_amount then raise exception 'monthly_invalid'; end if;
  end if;
  insert into loans(employee_id, store, kind, amount, monthly_deduction, balance, note)
  values (p_employee_id, p_store, p_kind, p_amount, v_monthly, p_amount, nullif(trim(coalesce(p_note, '')), ''))
  returning id into v_id;
  return json_build_object('ok', true, 'id', v_id);
end $$;
