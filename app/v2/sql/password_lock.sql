-- 2027-01-02 可樂同意：補密碼漏洞＋員工資料對幹部藏薪資。不改任何人的密碼，不動任何資料列。可重複執行。
-- 1. 關掉舊的 reset_password：它沒有檢查要重設的是誰，幹部可以拿來重設老闆的密碼。App 用的是 owner_reset_password，照常能用。
revoke all on function public.reset_password(text, text, text) from public, anon, authenticated;

-- 2. 改密碼輸錯跟登入用同一組次數：連錯 6 次鎖 10 分鐘，兩邊加起來算。
create or replace function public.change_password(p_id text, p_old text, p_new text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare p employee_private;
begin
  select * into p from employee_private where employee_id = p_id for update;
  if not found or p.password_hash is null then return json_build_object('ok', false, 'error', 'not_enabled'); end if;
  if p.locked_until is not null and p.locked_until > now() then return json_build_object('ok', false, 'error', 'locked'); end if;
  if p_old is null or p.password_hash <> extensions.crypt(p_old, p.password_hash) then
    update employee_private set
      failed_attempts = case when failed_attempts + 1 > 5 then 0 else failed_attempts + 1 end,
      locked_until = case when failed_attempts + 1 > 5 then now() + interval '10 minutes' else null end
    where employee_id = p_id;
    return json_build_object('ok', false, 'error', 'wrong_old');
  end if;
  if p_new is null or length(p_new) < 6 then return json_build_object('ok', false, 'error', 'too_short'); end if;
  if p_new ~ '^[0-9]{4}$' then return json_build_object('ok', false, 'error', 'birthday_like'); end if;
  update employee_private set password_hash = extensions.crypt(p_new, extensions.gen_salt('bf')),
    must_change_password = false, failed_attempts = 0, locked_until = null where employee_id = p_id;
  return json_build_object('ok', true);
end $$;

-- 3. 員工主檔：薪資和等級（看等級就推得出薪資）只有老闆拿得到，幹部那兩格是空的。
create or replace function public.staff_master(p_token text, p_store text default null, p_show_inactive boolean default false, p_q text default null)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare me employees; v_owner boolean;
begin
  me := _require_admin(p_token, p_store);
  v_owner := me.system_role = '老闆';
  return (select coalesce(json_agg(t order by t.status, t.name), '[]'::json) from (
    select e.id, e.name, e.store, e.category, e.status, e.hire_date, e.regular_date, e.leave_date, e.leave_reason,
           case when v_owner then e.current_salary end as current_salary,
           case when v_owner then e.grade end as grade, e.pay_system, e.system_role
    from employees e
    where (p_store is null or e.store = p_store)
      and (v_owner or e.store = me.store)
      and (p_show_inactive or e.status in ('在職','留職停薪'))
      and (p_q is null or e.name like '%' || p_q || '%' or e.id like '%' || p_q || '%')
  ) t);
end $$;

-- 4. 權限檢查的漏洞：一般員工的 system_role 是空的，原本的比較遇到空值不會擋，等於一般員工登入後有老闆的權限。
create or replace function public._require_owner(p_token text)
returns employees language plpgsql security definer set search_path = public, extensions as $$
declare e employees;
begin
  e := _emp_from_token(p_token);
  if e.id is null or e.system_role is distinct from '老闆' then raise exception 'forbidden'; end if;
  return e;
end $$;
create or replace function public._require_admin(p_token text, p_target_store text)
returns employees language plpgsql security definer set search_path = public, extensions as $$
declare e employees;
begin
  e := _emp_from_token(p_token);
  if e.id is null or coalesce(e.system_role, '') not in ('老闆','幹部') then raise exception 'forbidden'; end if;
  if e.system_role = '幹部' and p_target_store is not null and p_target_store is distinct from e.store then raise exception 'forbidden'; end if;
  return e;
end $$;
revoke all on function public._require_owner(text), public._require_admin(text, text) from public, anon, authenticated;
