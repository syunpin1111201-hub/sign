-- 貼上銀行帳號：只有老闆能用。p_save=false 只回報對到誰，不存
create or replace function public.staff_bank_put(p_token text, p_rows jsonb, p_save boolean default false) returns json language plpgsql security definer set search_path = public as $$
declare x record; r jsonb := '[]'; st text; hit int; old text; oldb text; eid text; es text; n_save int := 0;
begin
  perform _require_owner(p_token);
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 300 then raise exception 'bad_field'; end if;
  for x in select regexp_replace(coalesce(v ->> 'n', ''), '\s', '', 'g') as n, left(btrim(coalesce(v ->> 'b', '')), 40) as b, regexp_replace(coalesce(v ->> 'a', ''), '[\s-]', '', 'g') as a,
      count(*) over (partition by regexp_replace(coalesce(v ->> 'n', ''), '\s', '', 'g')) as times from jsonb_array_elements(p_rows) with ordinality t(v, o) order by o loop
    continue when x.n = '';
    old := null; oldb := null; eid := null; es := null;
    select count(*), min(id), min(store) into hit, eid, es from employees where status in ('在職', '留職停薪') and regexp_replace(name, '\s', '', 'g') = x.n;
    if hit = 1 then select regexp_replace(coalesce(bank_account, ''), '[\s-]', '', 'g'), coalesce(bank, '') into old, oldb from employee_private where employee_id = eid; end if;
    st := case when hit = 0 then 'no' when hit > 1 or x.times > 1 then 'dup' when x.a = '' then 'blank' when x.a !~ '^\d{6,16}$' then 'bad'
      when coalesce(old, '') = '' then 'new' when old = x.a and (x.b = '' or x.b = oldb) then 'same' when old = x.a then 'bank' when x.a = ltrim(old, '0') then 'same' when old = ltrim(x.a, '0') then 'zero' else 'diff' end;
    if p_save and st in ('new', 'bank', 'zero', 'diff') then
      insert into employee_private(employee_id) values (eid) on conflict (employee_id) do nothing;
      update employee_private set bank_account = x.a, bank = coalesce(nullif(x.b, ''), bank) where employee_id = eid;
      n_save := n_save + 1;
    end if;
    r := r || jsonb_build_object('n', x.n, 's', es, 'st', st, 'b', x.b, 'old', case when st in ('diff', 'zero') then right(old, 3) end);
  end loop;
  return json_build_object('rows', r, 'saved', n_save,
    'miss', (select coalesce(json_agg(e.name order by e.store = '鳳山中山', e.id), '[]'::json) from employees e left join employee_private p on p.employee_id = e.id where e.status in ('在職', '留職停薪') and coalesce(p.bank_account, '') = ''));
end $$;
revoke all on function public.staff_bank_put(text, jsonb, boolean) from public;
grant execute on function public.staff_bank_put(text, jsonb, boolean) to anon, authenticated;
