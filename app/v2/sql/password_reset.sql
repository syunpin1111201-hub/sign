-- 老闆重設員工密碼：改回生日四碼（MMDD），員工下次登入後自行更改。
-- 需要老闆登入 token（_require_owner），不接受明文管理員密碼。
create or replace function public.owner_reset_password(p_token text, p_target_id text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare p employee_private;
begin
  perform _require_owner(p_token);
  select * into p from employee_private where employee_id = p_target_id;
  if not found then raise exception 'not_found'; end if;
  if p.birthday is null then raise exception 'no_birthday'; end if;
  update employee_private
     set password_hash = extensions.crypt(to_char(p.birthday, 'MMDD'), extensions.gen_salt('bf'))
   where employee_id = p_target_id;
  return json_build_object('ok', true);
end $$;
