-- 舊支出表補進來（2027-01-02）。舊檔有「沒分到兩店」「付款方式自由打」「一人一半有 0.5 元」，所以放寬欄位；App 打的支出規則不變。
-- 舊檔搬來的（from_old）只能看，不能在 App 刪，畫面標「要確認」的由 check_note 決定。真實資料只在資料庫。
alter table public.expenses
  add column if not exists from_old boolean not null default false,
  add column if not exists old_row int unique,
  add column if not exists old_pay text,
  add column if not exists old_store text,
  add column if not exists check_note text;
do $$ declare c text; begin
  for c in select conname from pg_constraint where conrelid = 'public.expenses'::regclass and contype = 'c' loop
    execute format('alter table public.expenses drop constraint %I', c);
  end loop;
end $$;
alter table public.expenses alter column store drop not null, alter column pay_method drop not null,
  alter column rehe_amount type numeric, alter column fengshan_amount type numeric;
alter table public.expenses add constraint expenses_amount_ok check (amount > 0),
  add constraint expenses_store_ok check (store in ('熱河','鳳山中山','共用')),
  add constraint expenses_split_ok check (split in ('一人一半','全部熱河','全部鳳山中山')),
  add constraint expenses_pay_ok check (pay_method in ('現金','轉帳','信用卡')),
  add constraint expenses_shape_ok check ((store is null and from_old and split is null and rehe_amount = 0 and fengshan_amount = 0)
    or (store is not null and (store = '共用') = (split is not null) and rehe_amount + fengshan_amount = amount)),
  add constraint expenses_new_ok check (from_old = (old_row is not null) and (from_old or (pay_method is not null and old_pay is null and old_store is null and check_note is null)));

-- p_month：YYYY-MM，或 check＝所有要確認的
create or replace function public.expense_list(p_token text, p_month text)
returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token);
  if p_month is null or p_month !~ '^(check|\d{4}-(0[1-9]|1[0-2]))$' then raise exception 'period_invalid'; end if;
  return coalesce((
    select json_agg(json_build_object('id', x.id, 'date', x.spent_on, 'store', x.store, 'split', x.split, 'item', x.item,
      'amount', x.amount, 'rehe', x.rehe_amount, 'fengshan', x.fengshan_amount, 'pay', coalesce(x.pay_method, x.old_pay),
      'payer', x.payer, 'note', x.note, 'old', x.from_old, 'check', x.check_note) order by x.spent_on desc, x.old_row desc nulls first, x.id desc)
    from expenses x
    where x.voided_at is null and case when p_month = 'check' then x.check_note is not null else to_char(x.spent_on, 'YYYY-MM') = p_month end), '[]'::json);
end $$;

create or replace function public.expense_void(p_token text, p_id bigint)
returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token);
  if exists (select 1 from expenses where id = p_id and from_old) then raise exception 'from_old'; end if;
  update expenses set voided_at = now() where id = p_id and voided_at is null;
  if not found then raise exception 'not_found'; end if;
  return json_build_object('ok', true);
end $$;

-- 員工資料：老闆多看生日、調薪紀錄。還沒離職的人，離職日和原因只有老闆看得到。
create or replace function public.staff_master(p_token text, p_store text default null, p_show_inactive boolean default false, p_q text default null)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare me employees; v_owner boolean;
begin
  me := _require_admin(p_token, p_store);
  v_owner := me.system_role is not distinct from '老闆';
  return (select coalesce(json_agg(t order by t.status, t.name), '[]'::json) from (
    select e.id, e.name, e.store, e.category, e.status, e.hire_date, e.regular_date,
           case when v_owner or e.status = '離職' then e.leave_date end as leave_date,
           case when v_owner or e.status = '離職' then e.leave_reason end as leave_reason,
           case when v_owner then e.current_salary end as current_salary,
           case when v_owner then e.grade end as grade, e.pay_system, e.system_role,
           case when v_owner or e.status in ('在職','留職停薪') then (select p.phone from employee_private p where p.employee_id = e.id) end as phone,
           case when v_owner then (select p.birthday from employee_private p where p.employee_id = e.id) end as birthday,
           case when v_owner then (select json_agg(json_build_object('date', c.change_date, 'from', c.before_salary, 'to', c.after_salary, 'pay', c.pay_system, 'why', c.reason) order by c.change_date desc, c.id desc)
             from salary_changes c where c.employee_id = e.id) end as raises
    from employees e
    where (p_store is null or e.store = p_store)
      and (v_owner or e.store = me.store)
      and (p_show_inactive or e.status in ('在職','留職停薪'))
      and (p_q is null or e.name like '%' || p_q || '%' or e.id like '%' || p_q || '%')
  ) t);
end $$;
