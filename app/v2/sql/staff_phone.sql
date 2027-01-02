-- 員工資料多回傳電話（2027-01-02 可樂：幹部要打電話時找得到）。只多這一欄，employee_private 其他欄位不帶出來。
-- 老闆看兩店；幹部只看自己店、還在職或留停的人；一般員工叫不動這支函式。還原：重跑 password_lock.sql 裡的 staff_master
create or replace function public.staff_master(p_token text, p_store text default null, p_show_inactive boolean default false, p_q text default null)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare me employees; v_owner boolean;
begin
  me := _require_admin(p_token, p_store);
  v_owner := me.system_role = '老闆';
  return (select coalesce(json_agg(t order by t.status, t.name), '[]'::json) from (
    select e.id, e.name, e.store, e.category, e.status, e.hire_date, e.regular_date, e.leave_date, e.leave_reason,
           case when v_owner then e.current_salary end as current_salary,
           case when v_owner then e.grade end as grade, e.pay_system, e.system_role,
           case when v_owner or e.status in ('在職','留職停薪') then (select p.phone from employee_private p where p.employee_id = e.id) end as phone
    from employees e
    where (p_store is null or e.store = p_store)
      and (v_owner or e.store = me.store)
      and (p_show_inactive or e.status in ('在職','留職停薪'))
      and (p_q is null or e.name like '%' || p_q || '%' or e.id like '%' || p_q || '%')
  ) t);
end $$;
