-- 補員工資料（只有老闆看得到、改得到）；轉正考核只列還沒轉正的人
alter table public.employee_private add column if not exists passbook text, add column if not exists checkup_on date, add column if not exists checkup_due date,
  add column if not exists nhi_status text, add column if not exists li_on date, add column if not exists nhi_on date, add column if not exists li_off date, add column if not exists nhi_off date;

create or replace function public.staff_more(p_token text, p_id text) returns json language plpgsql security definer set search_path = public as $$
declare r json;
begin
  perform _require_owner(p_token);
  select json_build_object('id', e.id, 'name', e.name,
    'route', e.learning_route, 'cat', e.category, 'pay', e.pay_system, 'hire', e.hire_date, 'reg', e.regular_date, 'size', e.uniform_size, 'uni', e.uniform_issued, 'notes', e.notes,
    'phone', p.phone, 'line', p.line_id, 'em', p.emergency_name, 'emtel', p.emergency_phone, 'nid', p.national_id, 'birth', p.birthday, 'lic', p.license, 'gc', p.good_conduct,
    'bank', p.bank, 'acct', p.bank_account, 'book', p.passbook, 'chk', p.checkup_on, 'due', p.checkup_due,
    'nhi', p.nhi_status, 'lion', p.li_on, 'nhion', p.nhi_on, 'lioff', p.li_off, 'nhioff', p.nhi_off) into r
    from employees e left join employee_private p on p.employee_id = e.id where e.id = p_id;
  if r is null then raise exception 'not_found'; end if;
  return r;
end $$;

-- p_data 只放有改的欄位；沒放的不動，放空白就是清掉
create or replace function public.staff_more_save(p_token text, p_id text, p_data jsonb) returns json language plpgsql security definer set search_path = public as $$
declare d jsonb := '{}'; k text; v text; old_cat text;
begin
  perform _require_owner(p_token);
  select category into old_cat from employees where id = p_id;
  if not found then raise exception 'not_found'; end if;
  for k, v in select * from jsonb_each_text(coalesce(p_data, '{}')) loop
    v := nullif(btrim(coalesce(v, '')), '');
    if k not in ('route','cat','pay','hire','reg','size','uni','notes','phone','line','em','emtel','nid','birth','lic','gc','bank','acct','book','chk','due','nhi','lion','nhion','lioff','nhioff') then raise exception 'bad_field'; end if;
    if length(v) > 200 then raise exception 'too_long'; end if;
    if k in ('hire','reg','birth','chk','due','lion','nhion','lioff','nhioff') and v is not null and (v !~ '^\d{4}-\d{2}-\d{2}$' or v < '1930' or v > '2100') then raise exception 'bad_date'; end if;
    if k in ('hire','cat','pay','birth') and v is null then raise exception 'need_value'; end if;
    if k = 'cat' and v not in ('正職','兼職') or k = 'pay' and v not in ('月薪','時薪') then raise exception 'bad_field'; end if;
    d := d || jsonb_build_object(k, v);
  end loop;
  if d = '{}' then raise exception 'nothing'; end if;
  insert into employee_private(employee_id) values (p_id) on conflict (employee_id) do nothing;
  update employees e set
    learning_route = case when d ? 'route' then d ->> 'route' else e.learning_route end,
    category = case when d ? 'cat' then d ->> 'cat' else e.category end,
    pay_system = case when d ? 'pay' then d ->> 'pay' else e.pay_system end,
    hire_date = case when d ? 'hire' then (d ->> 'hire')::date else e.hire_date end,
    regular_date = case when d ? 'reg' then (d ->> 'reg')::date else e.regular_date end,
    uniform_size = case when d ? 'size' then d ->> 'size' else e.uniform_size end,
    uniform_issued = case when d ? 'uni' then d ->> 'uni' else e.uniform_issued end,
    notes = case when d ? 'notes' then d ->> 'notes' else e.notes end, updated_at = now()
  where e.id = p_id;
  update employment_stints s set category = e.category, hire_date = e.hire_date, regular_date = e.regular_date, pay_system = e.pay_system
    from employees e where e.id = p_id and d ?| array['cat','pay','hire','reg'] and s.id = (select max(x.id) from employment_stints x where x.employee_id = p_id);
  update employee_private p set
    phone = case when d ? 'phone' then d ->> 'phone' else p.phone end, line_id = case when d ? 'line' then d ->> 'line' else p.line_id end,
    emergency_name = case when d ? 'em' then d ->> 'em' else p.emergency_name end, emergency_phone = case when d ? 'emtel' then d ->> 'emtel' else p.emergency_phone end,
    national_id = case when d ? 'nid' then upper(d ->> 'nid') else p.national_id end, birthday = case when d ? 'birth' then (d ->> 'birth')::date else p.birthday end,
    license = case when d ? 'lic' then d ->> 'lic' else p.license end, good_conduct = case when d ? 'gc' then d ->> 'gc' else p.good_conduct end,
    bank = case when d ? 'bank' then d ->> 'bank' else p.bank end, bank_account = case when d ? 'acct' then d ->> 'acct' else p.bank_account end, passbook = case when d ? 'book' then d ->> 'book' else p.passbook end,
    checkup_on = case when d ? 'chk' then (d ->> 'chk')::date else p.checkup_on end,
    checkup_due = case when d ? 'due' then (d ->> 'due')::date when d ? 'chk' then ((d ->> 'chk')::date + interval '1 year')::date else p.checkup_due end,
    nhi_status = case when d ? 'nhi' then d ->> 'nhi' else p.nhi_status end, li_on = case when d ? 'lion' then (d ->> 'lion')::date else p.li_on end, nhi_on = case when d ? 'nhion' then (d ->> 'nhion')::date else p.nhi_on end,
    li_off = case when d ? 'lioff' then (d ->> 'lioff')::date else p.li_off end, nhi_off = case when d ? 'nhioff' then (d ->> 'nhioff')::date else p.nhi_off end
  where p.employee_id = p_id;
  return json_build_object('ok', true);
end $$;
revoke all on function public.staff_more(text, text), public.staff_more_save(text, text, jsonb) from public;
grant execute on function public.staff_more(text, text), public.staff_more_save(text, text, jsonb) to anon, authenticated;

-- 轉正考核：已經轉正、或已經到離職日的人不列；紀錄留著
create or replace function public._trial_on(e employees) returns boolean language sql stable set search_path = public as
$$ select e.status = '在職' and (e.regular_date is null or e.regular_date > (now() at time zone 'Asia/Taipei')::date) and (e.leave_date is null or e.leave_date > (now() at time zone 'Asia/Taipei')::date) $$;
revoke all on function public._trial_on(employees) from public, anon, authenticated;
do $$
declare s text; n text;
begin
  s := pg_get_functiondef('public.exam_board(text)'::regprocedure);
  n := replace(s, 't.done_at is null and e.status = ''在職''', 't.done_at is null and _trial_on(e)');
  if n <> s then execute n; elsif s not like '%_trial_on(e)%' then raise exception 'exam_board not patched'; end if;
  select pg_get_functiondef(oid) into s from pg_proc where proname = '_home_b5' and pronamespace = 'public'::regnamespace;
  n := replace(s, 't.due_on <= td and w.status = ''在職''', 't.due_on <= td and _trial_on(w)');
  if n <> s then execute n; elsif s not like '%_trial_on(w)%' then raise exception '_home_b5 not patched'; end if;
end $$;
