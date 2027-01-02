-- 班表自動更新（2027-01-02 可樂：發布後員工常請他改班，改一次就要再發一次，又怕改到一半反悔）。可重複執行，要先跑 home_load.sql、export_copy.sql、staff_records.sql、old_announcements.sql。還原：shift_auto_rollback.sql
-- 第一次還是老闆按發布。發布過的日子，Google 班表改了之後 30 分鐘沒再動就自動換成新的，並記下誰、哪天、從什麼改成什麼；30 分鐘內改回原樣就什麼都不會發生。
-- 班表由「班表發布」那支 Apps Script 用專用金鑰定時送進來（跟員工紀錄同一把），網址不用開放給別人。
create table if not exists public.shift_draft (
  store text primary key references public.stores(code),
  days jsonb not null default '[]',                      -- [{d, e:[[名字, 時段]], l, off}]，Google 班表現在的樣子
  read_at timestamptz, changed_at timestamptz, last_error text,
  want_from date, want_to date, want_at timestamptz,     -- 老闆按了發布，等下一次讀班表時做
  done_at timestamptz, done jsonb                        -- 上一次按發布的結果
);
alter table public.shift_draft add column if not exists quick_at timestamptz;   -- 按發布時先用讀好的發出去了；下一次讀到有不一樣就馬上補，不等 30 分鐘
alter table public.shift_publishes add column if not exists auto boolean not null default false, add column if not exists copied_at timestamptz;
create table if not exists public.shift_changes (
  id bigint generated always as identity primary key,
  publish_id bigint not null references public.shift_publishes(id),
  store text not null, work_date date not null, name text not null, was text, now text
);
create index if not exists shift_changes_p on public.shift_changes(publish_id);
alter table public.shift_draft enable row level security; alter table public.shift_changes enable row level security;
revoke all on public.shift_draft, public.shift_changes from anon, authenticated;

create or replace function public._rec_ok(p_key text) returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if p_key is null or length(p_key) < 32 or not exists (select 1 from record_link where key_hash = encode(extensions.digest(p_key, 'sha256'), 'hex')) then raise exception 'forbidden'; end if;
end $$;

-- 班表內容攤平成一格一格。名字換成真名，跟發布過的比才不會對不起來
create or replace function public._draft_rows(p_days jsonb) returns table(work_date date, kind text, raw text, name text, time_range text, status text)
language sql stable security definer set search_path = public as $$
  select to_date(d ->> 'd', 'YYYY/MM/DD'), k.kind, x ->> 0, coalesce(e.name, x ->> 0), case when k.key <> 'off' then x ->> 1 end, case when k.key = 'off' then x ->> 1 end
  from jsonb_array_elements(p_days) d, (values ('e','day'),('l','late'),('off','off')) k(key, kind), jsonb_array_elements(coalesce(d -> k.key, '[]'::jsonb)) x
    left join shift_alias a on a.nick = x ->> 0 left join employees e on e.id = a.employee_id
$$;
-- 發布過的日子現在長怎樣，用來看有沒有動過
create or replace function public._draft_sig(p_store text, p_days jsonb) returns text language sql stable security definer set search_path = public as $$
  select md5(coalesce(string_agg(concat_ws('|', r.work_date, r.kind, r.name, r.time_range, r.status), '/' order by r.work_date, r.kind, r.name, r.time_range, r.status), ''))
  from _draft_rows(p_days) r where r.work_date in (select e.work_date from shift_entries e where e.store = p_store)
$$;
-- 發布過的日子裡，Google 班表跟發布的不一樣的格子。這個月 1 號以後的才看
create or replace function public._shift_diff(p_store text) returns table(work_date date, name text, was text, now text)
language sql stable security definer set search_path = public as $$
  with m as (select date_trunc('month', now() at time zone 'Asia/Taipei')::date a),
  p as (select r.work_date, r.name, string_agg(coalesce(r.time_range, r.status), '＋' order by r.time_range, r.status) t from m, _shift_rows(p_store, m.a, m.a + 100) r group by 1, 2),
  g as (select r.work_date, r.name, string_agg(coalesce(r.time_range, r.status), '＋' order by r.time_range, r.status) t from shift_draft s, _draft_rows(s.days) r where s.store = p_store group by 1, 2)
  select coalesce(p.work_date, g.work_date), coalesce(p.name, g.name), p.t, g.t from p full join g on g.work_date = p.work_date and g.name = p.name
  where p.t is distinct from g.t and coalesce(p.work_date, g.work_date) in (select work_date from p)
$$;
-- 不自動更新的情形：整天讀不到班、或一次改太多格，怕是班表正在大改或讀錯，要老闆自己看過
create or replace function public._shift_hold(p_store text) returns text language sql stable security definer set search_path = public as $$
  select case when exists (select 1 from _shift_diff(p_store) x where not exists (select 1 from shift_draft s, jsonb_array_elements(s.days) d where s.store = p_store and to_date(d ->> 'd', 'YYYY/MM/DD') = x.work_date)) then 'day_gone'
    when (select count(*) from _shift_diff(p_store)) > 40 then 'too_many' end
$$;
-- 把 Google 班表的這幾天發布出去。以前發布過的日子，記下今天以後誰改了什麼（本來就沒班、改完也沒班的不記）
create or replace function public._shift_apply(p_store text, p_dates date[], p_from date, p_to date, p_by text, p_auto boolean) returns bigint language plpgsql security definer set search_path = public as $$
declare pid bigint; v int; c jsonb; td date := (now() at time zone 'Asia/Taipei')::date;
begin
  select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) into c from _shift_diff(p_store) x where x.work_date = any(p_dates) and x.work_date >= td and (x.was ~ '\d{4}-\d{4}' or x.now ~ '\d{4}-\d{4}');
  select coalesce(max(version), 0) + 1 into v from shift_publishes where store = p_store and start_date = p_from and end_date = p_to;
  insert into shift_publishes(store, start_date, end_date, version, published_by, auto) values (p_store, p_from, p_to, v, p_by, p_auto) returning id into pid;
  insert into shift_entries(publish_id, store, work_date, kind, name, time_range, status)
    select pid, p_store, r.work_date, r.kind, r.raw, r.time_range, r.status from shift_draft s, _draft_rows(s.days) r where s.store = p_store and r.work_date = any(p_dates);
  insert into shift_changes(publish_id, store, work_date, name, was, now) select pid, p_store, (x ->> 'work_date')::date, x ->> 'name', x ->> 'was', x ->> 'now' from jsonb_array_elements(c) x order by 3, 4;
  return pid;
end $$;
revoke all on function public._rec_ok(text), public._draft_rows(jsonb), public._draft_sig(text, jsonb), public._shift_diff(text), public._shift_hold(text), public._shift_apply(text, date[], date, date, text, boolean) from public, anon, authenticated;

-- Apps Script 送班表進來。p_days 空白＝檔案沒有動過。順便做老闆按的發布，還有到 30 分鐘的自動更新
create or replace function public.shift_put(p_key text, p_store text, p_days jsonb, p_error text)
returns json language plpgsql security definer set search_path = public as $$
declare s shift_draft; ds date[]; pid bigint; r text := ''; q boolean := false;
begin
  perform _rec_ok(p_key);
  insert into shift_draft(store) values (p_store) on conflict do nothing;
  select * into s from shift_draft where store = p_store for update;
  if p_error is not null then update shift_draft set last_error = left(p_error, 200) where store = p_store; return json_build_object('ok', false); end if;
  if p_days is not null then
    if jsonb_typeof(p_days) <> 'array' or jsonb_array_length(p_days) = 0 then raise exception 'no_days'; end if;
    -- 只看發布過的日子有沒有動；正在排的下個月怎麼改都不影響
    update shift_draft set days = p_days, read_at = now(), last_error = null,
      changed_at = case when changed_at is null or _draft_sig(p_store, s.days) <> _draft_sig(p_store, p_days) then now() else changed_at end where store = p_store;
  else update shift_draft set read_at = now(), last_error = null where store = p_store; end if;
  select * into s from shift_draft where store = p_store;
  if s.quick_at is not null and p_days is not null then q := s.want_at is null; update shift_draft set quick_at = null where store = p_store; end if;
  if s.want_at is not null and p_days is not null then
    select array_agg(distinct work_date) into ds from _draft_rows(s.days) where work_date between s.want_from and s.want_to;
    if ds is null then update shift_draft set want_at = null, done_at = now(), done = jsonb_build_object('ok', false) where store = p_store;
    else
      pid := _shift_apply(p_store, ds, s.want_from, s.want_to, (select id from employees where system_role = '老闆' order by id limit 1), false);
      update shift_draft set want_at = null, done_at = now(), done = jsonb_build_object('ok', true, 'from', s.want_from, 'to', s.want_to, 'days', cardinality(ds), 'n', (select count(*) from shift_entries where publish_id = pid)) where store = p_store;
      r := 'published';
    end if;
  elsif q and _shift_hold(p_store) is null then
    select array_agg(distinct work_date) into ds from (select work_date from _shift_diff(p_store)
      union select work_date from _draft_rows(s.days) where work_date between s.want_from and s.want_to and work_date not in (select e.work_date from shift_entries e where e.store = p_store)) z;
    if ds is not null then perform _shift_apply(p_store, ds, (select min(x) from unnest(ds) x), (select max(x) from unnest(ds) x), null, true); r := 'quick'; end if;
  elsif s.changed_at < now() - interval '30 minutes' and _shift_hold(p_store) is null then
    select array_agg(distinct work_date) into ds from _shift_diff(p_store);
    if ds is not null then perform _shift_apply(p_store, ds, (select min(x) from unnest(ds) x), (select max(x) from unnest(ds) x), null, true); r := 'auto'; end if;
  end if;
  return json_build_object('ok', true, 'did', r);
end $$;
-- 老闆有沒有按發布在等（每 5 分鐘問一次）
create or replace function public.shift_want(p_key text) returns json language plpgsql security definer set search_path = public as $$
begin perform _rec_ok(p_key); return (select coalesce(json_agg(store), '[]'::json) from shift_draft where want_at is not null or quick_at is not null); end $$;

-- 老闆按發布：班表一直有在讀，用 20 分鐘內讀好的馬上發；下一次讀到不一樣的再補。太久沒讀到才排隊等
drop function if exists public.shift_ask(text, text, date, date);
create or replace function public.shift_ask(p_token text, p_store text, p_from date, p_to date) returns json language plpgsql security definer set search_path = public as $$
declare e employees; s shift_draft; ds date[]; pid bigint; j jsonb;
begin
  perform _require_owner(p_token); e := _emp_from_token(p_token);
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 62 then raise exception 'date_invalid'; end if;
  insert into shift_draft(store) select code from stores where code = p_store on conflict do nothing;
  select * into s from shift_draft where store = p_store for update;
  if not found then raise exception 'not_found'; end if;
  if s.read_at > now() - interval '20 minutes' and s.last_error is null and _shift_hold(p_store) is distinct from 'day_gone' then
    select array_agg(distinct work_date) into ds from _draft_rows(s.days) where work_date between p_from and p_to;
  end if;
  if ds is null then update shift_draft set want_from = p_from, want_to = p_to, want_at = now(), quick_at = null where store = p_store; return json_build_object('done', false); end if;
  pid := _shift_apply(p_store, ds, p_from, p_to, e.id, false);
  j := jsonb_build_object('ok', true, 'from', p_from, 'to', p_to, 'days', cardinality(ds), 'n', (select count(*) from shift_entries where publish_id = pid));
  update shift_draft set want_from = p_from, want_to = p_to, want_at = null, quick_at = now(), done_at = now(), done = j where store = p_store;
  return json_build_object('done', true, 'read_at', s.read_at);
end $$;
grant execute on function public.shift_ask(text, text, date, date) to anon, authenticated;
-- 不等 30 分鐘，現在就換。p_n 是手機上看到的改動數，不一樣就請他重看
create or replace function public.shift_push(p_token text, p_store text, p_n int) returns boolean language plpgsql security definer set search_path = public as $$
declare e employees; ds date[]; n int;
begin
  perform _require_owner(p_token); e := _emp_from_token(p_token);
  perform 1 from shift_draft where store = p_store for update;
  select array_agg(distinct work_date), count(*) into ds, n from _shift_diff(p_store);
  if ds is null or n is distinct from p_n then raise exception 'changed'; end if;
  if _shift_hold(p_store) = 'day_gone' then raise exception 'day_gone'; end if;
  perform _shift_apply(p_store, ds, (select min(x) from unnest(ds) x), (select max(x) from unnest(ds) x), e.id, false);
  return true;
end $$;
create or replace function public.shift_state(p_token text) returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token);
  return json_build_object('now', now(), 'stores', (select coalesce(json_object_agg(s.store, json_build_object('read_at', s.read_at, 'error', s.last_error, 'want', s.want_at, 'quick', s.quick_at, 'done_at', s.done_at, 'done', s.done,
      'due', s.changed_at + interval '30 minutes', 'hold', _shift_hold(s.store),
      'diff', (select coalesce(json_agg(json_build_object('d', x.work_date, 'n', x.name, 'a', x.was, 'b', x.now) order by x.work_date, x.name), '[]'::json) from _shift_diff(s.store) x))), '{}'::json) from shift_draft s),
    'log', (select coalesce(json_agg(q order by q.at desc), '[]'::json) from (select p.id, p.store, p.published_at at, p.auto, p.copied_at, (select json_agg(json_build_object('d', c.work_date, 'n', c.name, 'a', c.was, 'b', c.now) order by c.work_date, c.name) from shift_changes c where c.publish_id = p.id) rows
      from shift_publishes p where exists (select 1 from shift_changes c where c.publish_id = p.id) order by p.published_at desc limit 12) q));
end $$;
create or replace function public.shift_copied(p_token text, p_id bigint) returns boolean language plpgsql security definer set search_path = public as $$
begin perform _require_owner(p_token); update shift_publishes set copied_at = now() where id = p_id; return true; end $$;

-- 舊的發布方式不再用。發班表只有老闆可以
revoke all on function public.publish_shifts(text, text, date, date, jsonb) from public, anon, authenticated;

-- 舊公告的 PDF 也改成用這把金鑰送，不用老闆的登入
create or replace function public.copy_ann_todo(p_key text) returns json language plpgsql security definer set search_path = public as $$
begin perform _rec_ok(p_key); return (select coalesce(json_agg(json_build_object('id', a.id, 'file', a.old_file) order by a.id), '[]'::json) from announcements a where a.old_file is not null and not exists (select 1 from announcement_files f where f.ann_id = a.id)); end $$;
create or replace function public.copy_ann_file(p_key text, p_id bigint, p_mime text, p_data text) returns boolean language plpgsql security definer set search_path = public as $$
begin
  perform _rec_ok(p_key);
  if p_mime is distinct from 'application/pdf' or not exists (select 1 from announcements where id = p_id and old_file is not null) then raise exception 'not_found'; end if;
  insert into announcement_files(ann_id, n, mime, data) values (p_id, 1, p_mime, p_data) on conflict do nothing;
  return true;
end $$;
revoke all on function public.ann_old_todo(text), public.ann_old_file(text, bigint, text, text) from public, anon, authenticated;
