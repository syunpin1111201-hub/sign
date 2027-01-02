-- 第六批之一（2027-01-03）：留茶湯、冰箱茶湯時間。可重複執行，要先跑 daily_job.sql、leaves.sql。還原：batch6_rollback.sql
-- 誰能做什麼：員工只看公布了的量（晚上 17:30、明早 23:30）；幹部、儲備改自己店的；老闆兩間都能改；冰箱時間全店都能填。
-- 一天從凌晨 5 點算，半夜改的還是算前一天晚上的。
-- 量由 functions/calc 算（跟舊版機器人同一套），店裡的用量數字放 calc_cfg，不寫在程式庫。
create table if not exists public.calc_cfg (key text primary key, cfg jsonb not null);
create table if not exists public.tea_plans (
  store text not null references public.stores(code), day date not null,   -- day＝那天晚上；明早是 day+1
  plan jsonb not null, at timestamptz not null default now(),
  morn_at timestamptz, morn_by text references public.employees(id),         -- 提早公布明早開的量
  primary key (store, day)
);
create table if not exists public.tea_adj (
  id bigint generated always as identity primary key,
  store text not null references public.stores(code), for_day date not null, -- 給哪天早上
  part text not null check (part in ('night','morn')), item text not null, v numeric check (v between 0 and 9999),  -- 空白＝改回算出來的
  by_id text references public.employees(id), by_old text, at timestamptz not null default now(), from_old boolean not null default false
);
create index if not exists tea_adj_d on public.tea_adj(store, for_day);
create table if not exists public.tea_wx (store text not null references public.stores(code), day date not null, hi int not null, lo int not null, rh int not null, at timestamptz not null default now(), primary key (store, day));
create table if not exists public.tea_trend (store text primary key references public.stores(code), f jsonb not null, at timestamptz not null default now());   -- 最近 4 週茶葉用量跟平常比
create table if not exists public.fridge_logs (
  id bigint generated always as identity primary key, store text not null references public.stores(code),
  b jsonb not null, by_id text references public.employees(id), by_old text, at timestamptz not null default now(), from_old boolean not null default false
);
create index if not exists fridge_logs_s on public.fridge_logs(store, at);
do $$ declare t text; begin foreach t in array array['calc_cfg','tea_plans','tea_adj','tea_wx','tea_trend','fridge_logs'] loop
  execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from anon, authenticated', t); end loop; end $$;

create or replace function public._tea_items() returns text[] language sql immutable set search_path = public as $$ select array['和茶','307','308','紅茶','406','505','厚奶','琥珀糖','白玉'] $$;
-- 這間店的人：員工、幹部自己店；老闆兩間
create or replace function public._store_who(p_token text, p_store text, p_lead boolean) returns employees language plpgsql security definer set search_path = public as $$
declare e employees;
begin
  e := _emp_from_token(p_token);
  if e.id is null or not exists (select 1 from stores where code = p_store) then raise exception 'forbidden'; end if;
  if e.system_role = '老闆' then return e; end if;
  if p_store is distinct from e.store or (p_lead and e.system_role is distinct from '幹部') then raise exception 'forbidden'; end if;
  return e;
end $$;
-- 一天的量。p_can＝能改的人看全部；員工沒公布的不給
create or replace function public._tea_json(p_store text, p_day date, p_can boolean) returns jsonb language sql stable security definer set search_path = public as $$
  with t as (select now() at time zone 'Asia/Taipei' n),
  p as (select * from tea_plans where store = p_store and day = p_day),
  o as (select (select n from t) >= p_day + time '17:30' night, (select n from t) >= p_day + time '23:30' or (select morn_at from p) is not null morn),
  a as (select distinct on (x.part, x.item) x.part, x.item, x.v, x.at, coalesce(e.name, x.by_old) who from tea_adj x left join employees e on e.id = x.by_id where x.store = p_store and x.for_day = p_day + 1 order by x.part, x.item, x.id desc)
  select jsonb_build_object('day', p_day, 'tmr', p_day + 1, 'at', (select at from p), 'night_on', o.night, 'morn_on', o.morn, 'early', (select morn_at is not null from p),
    'night', case when p_can or o.night then (select plan -> 'night' from p) end, 'morn', case when p_can or o.morn then (select plan -> 'morn' from p) end,
    'info', case when p_can then (select plan - 'night' - 'morn' from p) end,
    'adj', (select coalesce(jsonb_object_agg(k.part, k.j), '{}'::jsonb) from (select part, jsonb_object_agg(item, jsonb_build_object('v', v, 'by', who, 'at', at)) j from a where v is not null and (p_can or case part when 'night' then o.night else o.morn end) group by part) k)) from o
$$;
create or replace function public._fridge_json(p_store text) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('b', f.b, 'at', f.at, 'by', coalesce(e.name, f.by_old)) from fridge_logs f left join employees e on e.id = f.by_id where f.store = p_store order by f.id desc limit 1 $$;
-- 今天早班、晚班有沒有填冰箱時間（下午 5 點前算早班）
create or replace function public._fridge_today(p_store text) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(k, jsonb_build_object('by', w, 'at', at)), '{}'::jsonb) from (
    select distinct on (k) k, at, w from (select case when (f.at at time zone 'Asia/Taipei') < _job_day() + time '17:00' then '早班' else '晚班' end k, f.at, coalesce(e.name, f.by_old) w from fridge_logs f left join employees e on e.id = f.by_id
      where f.store = p_store and ((f.at at time zone 'Asia/Taipei') - interval '5 hours')::date = _job_day()) z order by k, at desc) y $$;

create or replace function public.tea_view(p_token text, p_store text) returns json language plpgsql security definer set search_path = public as $$
declare e employees; c boolean;
begin
  e := _store_who(p_token, p_store, false); c := e.system_role in ('老闆','幹部');
  return jsonb_build_object('store', p_store, 'can', coalesce(c, false), 'pm', _tea_json(p_store, _job_day(), coalesce(c, false)), 'am', _tea_json(p_store, _job_day() - 1, false), 'fridge', _fridge_json(p_store), 'fr', _fridge_today(p_store));
end $$;
create or replace function public.tea_adjust(p_token text, p_store text, p_day date, p_part text, p_item text, p_v numeric) returns json language plpgsql security definer set search_path = public as $$
declare e employees;
begin
  e := _store_who(p_token, p_store, true);
  if p_day is distinct from _job_day() then raise exception 'day_over'; end if;
  if p_part not in ('night','morn') or not p_item = any(_tea_items()) or p_v < 0 or p_v > 9999 then raise exception 'bad_field'; end if;
  insert into tea_adj(store, for_day, part, item, v, by_id) values (p_store, p_day + 1, p_part, p_item, p_v, e.id);
  return _tea_json(p_store, p_day, true);
end $$;
create or replace function public.tea_reset(p_token text, p_store text, p_day date, p_part text) returns json language plpgsql security definer set search_path = public as $$
declare e employees;
begin
  e := _store_who(p_token, p_store, true);
  if p_day is distinct from _job_day() then raise exception 'day_over'; end if;
  insert into tea_adj(store, for_day, part, item, v, by_id) select p_store, p_day + 1, p_part, k, null, e.id from jsonb_object_keys(coalesce(_tea_json(p_store, p_day, true) -> 'adj' -> p_part, '{}'::jsonb)) k;
  return _tea_json(p_store, p_day, true);
end $$;
create or replace function public.tea_publish(p_token text, p_store text, p_day date) returns json language plpgsql security definer set search_path = public as $$
declare e employees;
begin
  e := _store_who(p_token, p_store, true);
  if p_day is distinct from _job_day() then raise exception 'day_over'; end if;
  update tea_plans set morn_at = coalesce(morn_at, now()), morn_by = coalesce(morn_by, e.id) where store = p_store and day = p_day;
  if not found then raise exception 'not_ready'; end if;
  return _tea_json(p_store, p_day, true);
end $$;
-- p_b：{品項: [{t: 煮好（退冰）的毫秒, s: 1 或 0.5}]}
create or replace function public.fridge_save(p_token text, p_store text, p_b jsonb) returns json language plpgsql security definer set search_path = public as $$
declare e employees; k text; v jsonb; x jsonb; c jsonb := '{}'; a jsonb; lim numeric := extract(epoch from now() + interval '5 min') * 1000; ok text[] := array['和茶','307','308','紅茶','406','檸檬汁','葡萄柚汁','琥珀糖','厚奶'];
begin
  e := _store_who(p_token, p_store, false);
  if jsonb_typeof(p_b) is distinct from 'object' then raise exception 'bad_field'; end if;
  for k, v in select * from jsonb_each(p_b) loop
    if not k = any(ok) or jsonb_typeof(v) <> 'array' or jsonb_array_length(v) > 20 then raise exception 'bad_field'; end if;
    a := '[]';
    for x in select y from jsonb_array_elements(v) y order by (y ->> 't')::numeric loop
      if (x ->> 't')::numeric > lim then raise exception 'future'; end if;
      if (x ->> 't')::numeric < lim - 7 * 864e5 then raise exception 'too_old'; end if;
      a := a || jsonb_build_object('t', (x ->> 't')::bigint, 's', case when (x ->> 's')::numeric = 0.5 and k in ('和茶','307','308','紅茶','406') then 0.5 else 1 end);
    end loop;
    c := c || jsonb_build_object(k, a);
  end loop;
  insert into fridge_logs(store, b, by_id) values (p_store, c, e.id);
  return jsonb_build_object('fridge', _fridge_json(p_store), 'fr', _fridge_today(p_store));
end $$;

-- 以下只給 functions/calc 用（service_role）
create or replace function public.calc_tea_in(p_token text, p_store text, p_prev boolean) returns json language plpgsql security definer set search_path = public as $$
declare e employees; d date := _job_day() - case when p_prev then 1 else 0 end;
begin
  e := _store_who(p_token, p_store, false);
  return jsonb_build_object('store', p_store, 'day', d, 'can', coalesce(e.system_role in ('老闆','幹部'), false), 'cfg', (select cfg from calc_cfg where key = 'tea'),
    'wx', (select coalesce(jsonb_object_agg(day, jsonb_build_object('hi', hi, 'lo', lo, 'rh', rh)), '{}'::jsonb) from tea_wx where store = p_store and day between d and d + 2), 'wx_at', (select max(at) from tea_wx where store = p_store),
    'hol', (select coalesce(jsonb_object_agg(day, name), '{}'::jsonb) from holidays where day between d - 40 and d + 10),
    'adj', (select coalesce(jsonb_agg(jsonb_build_object('for', for_day, 'part', part, 'item', item, 'v', v) order by id), '[]'::jsonb) from tea_adj where store = p_store and for_day between d - 20 and d),
    'trend', (select f from tea_trend where store = p_store and at > now() - interval '10 days'),
    'cups', (select coalesce(jsonb_object_agg(x.day, jsonb_build_object('am', x.a, 'pm', x.b)), '{}'::jsonb) from (select r.day, max(r.cups) filter (where r.shift = '早班') a, max(r.pm_cups) filter (where r.shift = '晚班') b from rev_reports r where r.store = p_store and r.day between d - 28 and d and (d - r.day) % 7 = 0 group by r.day) x),
    'fridge', _fridge_json(p_store));
end $$;
create or replace function public.calc_tea_out(p_token text, p_store text, p_day date, p_plan jsonb, p_wx jsonb) returns json language plpgsql security definer set search_path = public as $$
begin
  perform _store_who(p_token, p_store, false);
  if p_wx is not null then insert into tea_wx(store, day, hi, lo, rh) select p_store, k::date, (v ->> 'hi')::int, (v ->> 'lo')::int, (v ->> 'rh')::int from jsonb_each(p_wx) z(k, v) on conflict (store, day) do update set hi = excluded.hi, lo = excluded.lo, rh = excluded.rh, at = now(); end if;
  insert into tea_plans(store, day, plan) values (p_store, p_day, p_plan) on conflict (store, day) do update set plan = excluded.plan, at = now();
  return tea_view(p_token, p_store);
end $$;
-- 茶葉用量：班表發布那支 Google 程式每天送一次
create or replace function public.tea_trend_put(p_key text, p_store text, p_f jsonb) returns boolean language plpgsql security definer set search_path = public as $$
begin
  perform _rec_ok(p_key);
  if jsonb_typeof(p_f) is distinct from 'array' or jsonb_array_length(p_f) <> 6 or exists (select 1 from jsonb_array_elements_text(p_f) x where x::numeric not between 0.7 and 1.3) then raise exception 'bad_field'; end if;
  insert into tea_trend(store, f) values (p_store, p_f) on conflict (store) do update set f = excluded.f, at = now(); return true;
end $$;
revoke all on function public._tea_items(), public._store_who(text, text, boolean), public._tea_json(text, date, boolean), public._fridge_json(text), public._fridge_today(text), public.calc_tea_in(text, text, boolean), public.calc_tea_out(text, text, date, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.calc_tea_in(text, text, boolean), public.calc_tea_out(text, text, date, jsonb, jsonb) to service_role;
