-- 第六批之二（2027-01-03）：崗位、拜訪。可重複執行，要先跑 tea.sql。還原：batch6_rollback.sql
-- 崗位由 functions/calc 排（跟舊版機器人同一套）。職能等級只給那支程式算，不傳到任何人的手機；員工只看得到自己是不是在學、誰帶。
-- 早班 10:30、晚班 17:00 自己公布，幹部可以提早。公布後再改，員工看到的馬上跟著變。
create table if not exists public.duty_plans (
  store text not null references public.stores(code), day date not null, am boolean not null,
  plan jsonb not null, state text not null default '建議' check (state in ('建議','改過')),
  by_id text references public.employees(id), at timestamptz not null default now(), pub_at timestamptz, pub_by text references public.employees(id),
  primary key (store, day, am)
);
-- 臨時請假、代班。只影響排崗位，不改班表
create table if not exists public.duty_people (
  store text not null references public.stores(code), day date not null, am boolean not null,
  name text not null, t text, off boolean not null default false,   -- off＝請假；不是的話 t 是代班時間
  by_id text references public.employees(id), at timestamptz not null default now(), primary key (store, day, am, name)
);
-- 每週哪天去哪裡拜訪（照「拜訪排程」）
create table if not exists public.visit_plan (store text not null references public.stores(code), wd int not null check (wd between 0 and 6), shift text not null check (shift in ('早班','晚班')), loc text not null, route text, primary key (store, wd, shift));
create table if not exists public.visit_alias (store text not null, nick text not null check (length(nick) between 1 and 20), employee_id text not null references public.employees(id), primary key (store, nick));
create table if not exists public.visits (
  id bigint generated always as identity primary key,
  src_key text unique, store text not null references public.stores(code), day date not null,
  who text not null, employee_id text references public.employees(id),          -- who＝原本寫的名字
  loc text, unit text, floor text, cups int not null check (cups between 0 and 2000), shift text, rep text,
  state text check (state in ('確認','不算')), mate text[] not null default '{}',   -- 同行的員工編號，杯數平分
  by_id text references public.employees(id), by_old text, set_at timestamptz, edited boolean not null default false, gone_at timestamptz
);
create index if not exists visits_d on public.visits(store, day);
do $$ declare t text; begin foreach t in array array['duty_plans','duty_people','visit_plan','visit_alias','visits'] loop
  execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from anon, authenticated', t); end loop; end $$;

create or replace function public._duty_on(p_day date, p_am boolean, p_pub timestamptz) returns boolean language sql stable set search_path = public as $$
  select p_pub is not null or (now() at time zone 'Asia/Taipei') >= p_day + case when p_am then time '10:30' else time '17:00' end $$;
-- 一個人看到的安排。幹部、老闆全部；員工公布了才有，學習中只標自己和自己帶的人
create or replace function public._duty_json(e employees, p_store text, p_day date, p_am boolean) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare x duty_plans; l boolean := coalesce(e.system_role in ('老闆','幹部'), false); p jsonb;
begin
  select * into x from duty_plans where store = p_store and day = p_day and am = p_am;
  if x.store is null then return jsonb_build_object('day', p_day, 'am', p_am, 'none', true, 'on', _duty_on(p_day, p_am, null)); end if;
  p := x.plan;
  if l then
    return p || jsonb_build_object('day', p_day, 'am', p_am, 'state', x.state, 'on', _duty_on(p_day, p_am, x.pub_at), 'pub', x.pub_at, 'at', x.at, 'by', (select name from employees where id = x.by_id),
      'off', (select coalesce(jsonb_agg(name order by at), '[]'::jsonb) from duty_people where store = p_store and day = p_day and am = p_am and off), 'sub', (select coalesce(jsonb_agg(name), '[]'::jsonb) from duty_people where store = p_store and day = p_day and am = p_am and not off),
      'staff', (select coalesce(jsonb_agg(name order by store <> p_store, name), '[]'::jsonb) from employees where status = '在職' and system_role is distinct from '老闆'));
  end if;
  if not _duty_on(p_day, p_am, x.pub_at) then return jsonb_build_object('day', p_day, 'am', p_am, 'none', true, 'on', false); end if;
  return jsonb_build_object('day', p_day, 'am', p_am, 'on', true, 'people', p -> 'people', 'pd', p -> 'pd', 'visit', case when jsonb_typeof(p -> 'visit') = 'object' then (p -> 'visit') - 'cand' end,
    'blocks', (select coalesce(jsonb_agg(jsonb_build_object('t', b ->> 't', 'rows', (select coalesce(jsonb_agg(jsonb_build_object('st', r ->> 'st', 'who', (select coalesce(jsonb_agg(case when w ->> 'name' = e.name or w ->> 'by' = e.name then w else jsonb_build_object('name', w ->> 'name') end), '[]'::jsonb) from jsonb_array_elements(r -> 'who') w)) order by o), '[]'::jsonb) from jsonb_array_elements(b -> 'rows') with ordinality q(r, o))) order by bo), '[]'::jsonb) from jsonb_array_elements(p -> 'blocks') with ordinality z(b, bo)));
end $$;
create or replace function public.duty_view(p_token text, p_store text, p_day date, p_am boolean) returns json language plpgsql security definer set search_path = public as $$
declare e employees;
begin
  e := _store_who(p_token, p_store, false);
  if p_day < _job_day() - 31 or p_day > (_job_day() + coalesce(e.system_role in ('老闆','幹部'), false)::int) then raise exception 'date_invalid'; end if;
  return _duty_json(e, p_store, p_day, p_am);
end $$;
-- 換拜訪、盤點的人
create or replace function public.duty_set(p_token text, p_store text, p_day date, p_am boolean, p_kind text, p_name text) returns json language plpgsql security definer set search_path = public as $$
declare e employees; p jsonb;
begin
  e := _store_who(p_token, p_store, true);
  if p_day not between _job_day() and _job_day() + 1 then raise exception 'date_invalid'; end if;
  select plan into p from duty_plans where store = p_store and day = p_day and am = p_am for update;
  if p is null then raise exception 'not_ready'; end if;
  if not exists (select 1 from jsonb_array_elements(p -> 'people') x where x ->> 'name' = p_name) then raise exception 'not_found'; end if;
  if p_kind = 'visit' then if jsonb_typeof(p -> 'visit') is distinct from 'object' then raise exception 'no_visit'; end if; p := jsonb_set(p, '{visit,name}', to_jsonb(p_name));
  elsif p_kind = 'pd' then p := jsonb_set(p, '{pd}', to_jsonb(p_name)); else raise exception 'bad_field'; end if;
  update duty_plans set plan = p, state = '改過', by_id = e.id, at = now() where store = p_store and day = p_day and am = p_am;
  return _duty_json(e, p_store, p_day, p_am);
end $$;
-- 請假（off）、代班（add）、還原（undo）。改完由 functions/calc 重排
create or replace function public.duty_person(p_token text, p_store text, p_day date, p_am boolean, p_act text, p_name text, p_t text) returns boolean language plpgsql security definer set search_path = public as $$
declare e employees;
begin
  e := _store_who(p_token, p_store, true);
  if p_day not between _job_day() and _job_day() + 1 then raise exception 'date_invalid'; end if;
  if not exists (select 1 from employees where name = p_name and status = '在職') then raise exception 'not_found'; end if;
  if p_act = 'undo' then delete from duty_people where store = p_store and day = p_day and am = p_am and name = p_name;
  elsif p_act = 'off' then
    if exists (select 1 from duty_people where store = p_store and day = p_day and am = p_am and name = p_name and not off) then delete from duty_people where store = p_store and day = p_day and am = p_am and name = p_name;
    else insert into duty_people(store, day, am, name, off, by_id) values (p_store, p_day, p_am, p_name, true, e.id) on conflict (store, day, am, name) do update set off = true, t = null, by_id = excluded.by_id, at = now(); end if;
  elsif p_act = 'add' then
    if coalesce(p_t, '') !~ '^([01]\d|2[0-3])[0-5]\d-([01]\d|2[0-4])[0-5]\d$' or left(p_t, 4) >= right(p_t, 4) then raise exception 'time_invalid'; end if;
    insert into duty_people(store, day, am, name, t, off, by_id) values (p_store, p_day, p_am, p_name, p_t, false, e.id) on conflict (store, day, am, name) do update set off = false, t = excluded.t, by_id = excluded.by_id, at = now();
  else raise exception 'bad_field'; end if;
  return true;
end $$;
create or replace function public.duty_pub(p_token text, p_store text, p_am boolean) returns json language plpgsql security definer set search_path = public as $$
declare e employees;
begin
  e := _store_who(p_token, p_store, true);
  update duty_plans set pub_at = coalesce(pub_at, now()), pub_by = coalesce(pub_by, e.id) where store = p_store and day = _job_day() and am = p_am;
  if not found then raise exception 'not_ready'; end if;
  return _duty_json(e, p_store, _job_day(), p_am);
end $$;

-- 以下只給 functions/calc 用
create or replace function public.calc_duty_in(p_token text, p_store text, p_day date, p_am boolean, p_lead boolean) returns json language plpgsql security definer set search_path = public as $$
declare e employees; sh text := case when p_am then '早班' else '晚班' end;
begin
  e := _store_who(p_token, p_store, p_lead);
  if p_day not between _job_day() and _job_day() + 1 then raise exception 'date_invalid'; end if;
  return jsonb_build_object('store', p_store, 'day', p_day, 'am', p_am,
    'plan', (select plan from duty_plans where store = p_store and day = p_day and am = p_am),
    'fresh', (select state = '建議' and not _duty_on(p_day, p_am, pub_at) from duty_plans where store = p_store and day = p_day and am = p_am),   -- 還沒公布、沒人改過：班表變了就重排
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('at', s.code, 'n', r.name, 't', r.time_range, 'k', r.kind, 'home', coalesce(w.store, s.code)) order by s.code = p_store desc, r.time_range, r.name), '[]'::jsonb) from stores s, _shift_rows(s.code, p_day, p_day) r left join employees w on w.name = r.name and w.status = '在職' where r.kind <> 'off' and r.time_range is not null),
    'ov', (select coalesce(jsonb_agg(jsonb_build_object('n', name, 't', t, 'off', off) order by at), '[]'::jsonb) from duty_people where store = p_store and day = p_day and am = p_am),
    'skill', (select coalesce(jsonb_object_agg(w.name, jsonb_build_array(k.counter, k.bar, k.brew, k.mix)), '{}'::jsonb) from position_skill k join employees w on w.id = k.employee_id and w.status = '在職'),
    'seg', (select coalesce(jsonb_object_agg(z.n, z.j), '{}'::jsonb) from (select n, jsonb_build_array(count(*) filter (where st ~ '櫃台'), count(*) filter (where st ~ '吧台'), count(*) filter (where st ~ '煮茶'), count(*) filter (where st ~ '調飲')) j
      from (select w ->> 'name' n, r ->> 'st' st from duty_plans d, jsonb_array_elements(d.plan -> 'blocks') b, jsonb_array_elements(b -> 'rows') r, jsonb_array_elements(r -> 'who') w where not d.am and d.day < p_day and (w ->> 'learn')::boolean) y group by n) z),
    'visit', (select jsonb_build_object('loc', loc, 'route', coalesce(route, '')) from visit_plan where store = p_store and wd = extract(dow from p_day) and shift = sh),
    'vcnt', (select coalesce(jsonb_object_agg(n, c), '{}'::jsonb) from (select plan -> 'visit' ->> 'name' n, count(*) c from duty_plans where store = p_store and day between p_day - 45 and p_day - 1 and plan -> 'visit' ->> 'name' is not null group by 1) y),
    'pdcnt', (select coalesce(jsonb_object_agg(n, c), '{}'::jsonb) from (select plan ->> 'pd' n, count(*) c from duty_plans where store = p_store and am = p_am and day between p_day - 45 and p_day - 1 and plan ->> 'pd' <> '' group by 1) y));
end $$;
create or replace function public.calc_duty_out(p_token text, p_store text, p_day date, p_am boolean, p_plan jsonb, p_new boolean) returns json language plpgsql security definer set search_path = public as $$
declare e employees;
begin
  e := _store_who(p_token, p_store, not p_new);
  if p_new then insert into duty_plans(store, day, am, plan) values (p_store, p_day, p_am, p_plan) on conflict (store, day, am) do update set plan = excluded.plan, at = now() where duty_plans.state = '建議' and duty_plans.plan <> excluded.plan and not _duty_on(p_day, p_am, duty_plans.pub_at);
  else insert into duty_plans(store, day, am, plan, state, by_id) values (p_store, p_day, p_am, p_plan, '改過', e.id) on conflict (store, day, am) do update set plan = excluded.plan, state = '改過', by_id = excluded.by_id, at = now(); end if;
  return _duty_json(e, p_store, p_day, p_am);
end $$;

-- ---------- 拜訪杯數 ----------
create or replace function public._vc_bonus(n numeric) returns int language sql stable security definer set search_path = public as $$
  select (round(n) * (cfg ->> 'per')::int + case when round(n) >= (cfg ->> 'goal')::int then (cfg ->> 'gb')::int else 0 end)::int from calc_cfg where key = 'visit' $$;
-- 一杯一杯攤到人：同行平分。pid 空白＝對不到員工，用原本寫的名字
create or replace function public._vc_split(p_from date, p_to date) returns table(id bigint, pid text, nm text, c numeric, state text) language sql stable security definer set search_path = public as $$
  select v.id, p.pid, coalesce(e.name, v.who), v.cups::numeric / (1 + cardinality(v.mate)), v.state from visits v, lateral (select v.employee_id pid union all select unnest(v.mate)) p left join employees e on e.id = p.pid
  where v.day between p_from and p_to and v.gone_at is null and v.state is distinct from '不算' and v.cups > 0 $$;
create or replace function public._vc_month(p_ym text) returns date language plpgsql immutable set search_path = public as $$ begin if coalesce(p_ym, '') !~ '^20\d\d-(0[1-9]|1[0-2])$' then raise exception 'period_invalid'; end if; return (p_ym || '-01')::date; end $$;
create or replace function public.visit_my(p_token text, p_ym text) returns json language plpgsql security definer set search_path = public as $$
declare e employees; a date := _vc_month(p_ym); z date := (a + interval '1 month')::date - 1; k numeric; w numeric;
begin
  e := _emp_from_token(p_token); if e.id is null then raise exception 'forbidden'; end if;
  select coalesce(sum(c) filter (where state = '確認'), 0), coalesce(sum(c) filter (where state is null), 0) into k, w from _vc_split(a, z) where pid = e.id;
  return json_build_object('ok', round(k, 1), 'pend', round(w, 1), 'bonus', _vc_bonus(k), 'cfg', (select cfg from calc_cfg where key = 'visit'), 'linked', exists (select 1 from visits),
    'rows', (select coalesce(json_agg(json_build_object('d', v.day, 's', v.store, 'loc', v.loc, 'u', v.unit, 'f', v.floor, 'c', round(s.c, 1), 'ok', v.state = '確認', 'mate', (select string_agg(x.name, '、') from employees x where x.id = any(v.mate || v.employee_id) and x.id <> e.id)) order by v.day desc, v.id), '[]'::json) from _vc_split(a, z) s join visits v on v.id = s.id where s.pid = e.id),
    'plan', (select coalesce(json_agg(json_build_object('wd', p.wd, 'sh', p.shift, 'loc', p.loc, 'route', p.route) order by (p.wd + 6) % 7, p.shift desc), '[]'::json) from visit_plan p where p.store = e.store));
end $$;
create or replace function public._visit_board(p_store text, p_ym text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare a date := _vc_month(p_ym); z date := (a + interval '1 month')::date - 1;
begin
  return jsonb_build_object('store', p_store, 'ym', p_ym, 'cfg', (select cfg from calc_cfg where key = 'visit'), 'linked', exists (select 1 from visits),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'd', v.day, 'w', coalesce(e.name, v.who), 'e', v.employee_id, 'loc', v.loc, 'u', v.unit, 'f', v.floor, 'c', v.cups, 'sh', v.shift, 'st', v.state, 'mate', v.mate, 'by', coalesce(b.name, v.by_old)) order by v.day desc, v.id), '[]'::jsonb) from visits v left join employees e on e.id = v.employee_id left join employees b on b.id = v.by_id where v.store = p_store and v.day between a and z and v.gone_at is null),
    'ppl', (select coalesce(jsonb_agg(jsonb_build_object('n', q.nm, 'ok', round(q.k, 1), 'pend', round(q.w, 1), 'bonus', _vc_bonus(q.k)) order by q.k + q.w desc), '[]'::jsonb) from (select s.nm, coalesce(sum(s.c) filter (where s.state = '確認'), 0) k, coalesce(sum(s.c) filter (where s.state is null), 0) w from _vc_split(a, z) s join visits v on v.id = s.id where v.store = p_store group by s.nm) q),
    'places', (select coalesce(jsonb_agg(distinct x), '[]'::jsonb) from (select loc x from visit_plan where store = p_store union select loc from visits where store = p_store and loc is not null and day > a - 60) y),
    'staff', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'n', name) order by store <> p_store, name), '[]'::jsonb) from employees where status = '在職' and system_role is distinct from '老闆'));
end $$;
create or replace function public.visit_board(p_token text, p_store text, p_ym text) returns json language plpgsql security definer set search_path = public as $$
begin perform _store_who(p_token, p_store, true); return _visit_board(p_store, p_ym); end $$;
-- p：{act: 確認|不算|改回, cups, mate:[員工編號], floor, loc}，沒放的不動
create or replace function public.visit_set(p_token text, p_ids bigint[], p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare e employees; v visits; m text[]; s text; st text;
begin
  if cardinality(p_ids) not between 1 and 200 then raise exception 'bad_field'; end if;
  for v in select * from visits where id = any(p_ids) and gone_at is null order by id for update loop
    e := _store_who(p_token, v.store, true); s := v.store; st := to_char(v.day, 'YYYY-MM');
    if p ? 'mate' then select coalesce(array_agg(distinct x), '{}') into m from jsonb_array_elements_text(p -> 'mate') x where x is distinct from v.employee_id; if (select count(*) from employees where id = any(m)) <> cardinality(m) then raise exception 'not_found'; end if; else m := v.mate; end if;
    if p ? 'cups' and (p ->> 'cups') !~ '^\d{1,4}$' or p ? 'act' and p ->> 'act' not in ('確認','不算','改回') then raise exception 'bad_field'; end if;
    update visits set cups = case when p ? 'cups' then (p ->> 'cups')::int else cups end, mate = m, floor = case when p ? 'floor' then nullif(left(p ->> 'floor', 4), '') else floor end, loc = case when p ? 'loc' then nullif(left(p ->> 'loc', 30), '') else loc end,
      state = case p ->> 'act' when '確認' then '確認' when '不算' then '不算' when '改回' then null else state end,
      by_id = case when p ->> 'act' = '改回' then null when p ? 'act' then e.id else by_id end, by_old = case when p ? 'act' then null else by_old end, set_at = now(), edited = true where id = v.id;
  end loop;
  if s is null then raise exception 'not_found'; end if;
  return _visit_board(s, st);
end $$;
-- Google 程式送來：每週排程、這兩個月的拜訪紀錄。在 App 確認過、改過的不會被蓋掉
create or replace function public.visit_put(p_key text, p_store text, p_from date, p_rows jsonb, p_plan jsonb) returns json language plpgsql security definer set search_path = public as $$
declare n int := 0; g int := 0;
begin
  perform _rec_ok(p_key);
  if jsonb_typeof(p_plan) = 'array' and jsonb_array_length(p_plan) > 0 then
    delete from visit_plan where store = p_store;
    insert into visit_plan(store, wd, shift, loc, route) select distinct on (x ->> 'wd', x ->> 'sh') p_store, (x ->> 'wd')::int, x ->> 'sh', left(x ->> 'loc', 30), nullif(left(coalesce(x ->> 'route', ''), 100), '') from jsonb_array_elements(p_plan) x where x ->> 'sh' in ('早班','晚班') and coalesce(x ->> 'loc', '') <> '';
  end if;
  if p_rows is not null then
    if p_from is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 3000 then raise exception 'bad_field'; end if;
    create temp table _vp on commit drop as select p_store || '-' || md5(r ->> 'k') || '-' || row_number() over (partition by r ->> 'k' order by o) k, r.* from (select r, o, (r ->> 'd')::date d from jsonb_array_elements(p_rows) with ordinality z(r, o)) r where r.d >= p_from;
    insert into visits(src_key, store, day, who, employee_id, loc, unit, floor, cups, shift, rep, state, mate, by_old)
      select k, p_store, d, left(coalesce(nullif(r ->> 'w', ''), '沒寫'), 20), coalesce((select employee_id from visit_alias a where a.store = p_store and a.nick = r ->> 'w'), (select min(id) from employees where name = r ->> 'w' having count(*) = 1)), nullif(left(r ->> 'loc', 30), ''), nullif(left(r ->> 'u', 60), ''), nullif(left(r ->> 'f', 4), ''), least(2000, greatest(0, coalesce((r ->> 'c')::int, 0))), nullif(r ->> 'sh', ''), nullif(left(r ->> 'rep', 20), ''),
        case when r ->> 'ok' in ('確認','不算') then r ->> 'ok' end, (select coalesce(array_agg(distinct coalesce(a.employee_id, w.id)) filter (where coalesce(a.employee_id, w.id) is not null), '{}') from regexp_split_to_table(coalesce(r ->> 'm', ''), '[、,，\s]+') q left join visit_alias a on a.store = p_store and a.nick = q left join employees w on w.name = q where q <> ''), nullif(left(r ->> 'by', 20), '')
      from _vp on conflict (src_key) do update set gone_at = null, cups = case when visits.edited then visits.cups else excluded.cups end, state = case when visits.edited then visits.state else excluded.state end, mate = case when visits.edited then visits.mate else excluded.mate end,
        employee_id = excluded.employee_id, loc = case when visits.edited then visits.loc else excluded.loc end, floor = case when visits.edited then visits.floor else excluded.floor end, by_old = case when visits.edited then visits.by_old else excluded.by_old end;
    get diagnostics n = row_count;
    update visits v set gone_at = now() where v.store = p_store and v.day >= p_from and v.gone_at is null and not v.edited and v.src_key is not null and not exists (select 1 from _vp where k = v.src_key); get diagnostics g = row_count;
  end if;
  return json_build_object('n', n, 'gone', g, 'who', (select coalesce(json_agg(distinct who), '[]'::json) from visits where store = p_store and employee_id is null and gone_at is null));
end $$;
revoke all on function public._duty_on(date, boolean, timestamptz), public._duty_json(employees, text, date, boolean), public.calc_duty_in(text, text, date, boolean, boolean), public.calc_duty_out(text, text, date, boolean, jsonb, boolean), public._vc_bonus(numeric), public._vc_split(date, date), public._vc_month(text), public._visit_board(text, text) from public, anon, authenticated;
grant execute on function public.calc_duty_in(text, text, date, boolean, boolean), public.calc_duty_out(text, text, date, boolean, jsonb, boolean) to service_role;
