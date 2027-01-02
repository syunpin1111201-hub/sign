-- 舊檔案整張分頁搬進來：「班表發布」那支每 10 分鐘問一次 old_want，老闆說要搬的才讀、才送（old_tab_put）。可以重跑；新版自己寫的不會被蓋掉。
-- 要哪幾張：update old_tabs set want = true where kind in (...)。送來的原始內容解完就清掉，只留筆數。
-- 要先跑 tea.sql、weekly.sql、punch.sql。還原：old_tabs_rollback.sql
create table if not exists public.old_tabs (kind text primary key, want boolean not null default false, at timestamptz, res jsonb, err text);
alter table public.old_tabs enable row level security; revoke all on public.old_tabs from anon, authenticated;
insert into old_tabs(kind) values ('adj'),('fridge'),('punch'),('weekly') on conflict do nothing;

-- 'MM/dd HH:mm' 沒有年份：取不晚於 p_max 的最近一次
create or replace function public._old_md(p text, p_max timestamptz) returns timestamptz language plpgsql immutable set search_path = public as $$
declare t timestamptz; y int := extract(year from p_max at time zone 'Asia/Taipei');
begin
  if p !~ '^\d{1,2}/\d{1,2} \d{1,2}:\d{2}' then return null; end if;
  t := to_timestamp(y || '/' || substring(p from '^\d{1,2}/\d{1,2} \d{1,2}:\d{2}'), 'YYYY/MM/DD HH24:MI')::timestamp at time zone 'Asia/Taipei';
  return case when t > p_max then t - interval '1 year' else t end;
end $$;
-- '2026/11/1 上午 12:54:10' 或 '2026/11/20 12:05'
create or replace function public._old_ts(p text) returns timestamptz language plpgsql immutable set search_path = public as $$
declare m text[] := regexp_match(btrim(p), '^(\d{4})[/-](\d{1,2})[/-](\d{1,2})\s*(上午|下午)?\s*(\d{1,2}):(\d{2})'); h int;
begin
  if m is null then return null; end if;
  h := m[5]::int; if m[4] is not null then h := h % 12 + case when m[4] = '下午' then 12 else 0 end; end if;
  return make_timestamp(m[1]::int, m[2]::int, m[3]::int, h, m[6]::int, 0) at time zone 'Asia/Taipei';
end $$;

create or replace function public._old_load(p_kind text, v jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare n int; sk jsonb;
begin
  if p_kind = 'adj' then
    create temp table _o on commit drop as select o, r ->> 1 s, to_date(r ->> 0, 'YYYYMMDD') d, r ->> 2 p, r ->> 3 i, nullif(r ->> 4, '')::numeric q, r ->> 5 w, r ->> 6 t from jsonb_array_elements(v) with ordinality z(r, o) where r ->> 0 ~ '^\d{8}$';
    delete from tea_adj where from_old;
    insert into tea_adj(store, for_day, part, item, v, by_old, at, from_old) select s, d, p, i, q, w, coalesce(_old_md(t, (d + 1)::timestamp at time zone 'Asia/Taipei'), (d - 1)::timestamp at time zone 'Asia/Taipei'), true from _o where s in (select code from stores) and p in ('night','morn') order by o;
    get diagnostics n = row_count;
  elsif p_kind = 'fridge' then
    create temp table _o on commit drop as select o, r ->> 0 t, r ->> 1 s, r ->> 2 w, r ->> 3 b from jsonb_array_elements(v) with ordinality z(r, o) where coalesce(r ->> 3, '') <> '';
    delete from fridge_logs where from_old;
    insert into fridge_logs(store, b, by_old, at, from_old) select s, b::jsonb, w, _old_md(t, now() + interval '1 day'), true from _o where s in (select code from stores) and left(b, 1) = '{' and _old_md(t, now()) is not null order by o;
    get diagnostics n = row_count;
  elsif p_kind = 'punch' then
    -- 批次是 12 碼的是舊的（新版 14 碼）
    create temp table _o on commit drop as select o, r ->> 0 b, r ->> 1 tt, to_date(r ->> 2, 'YYYY/MM/DD') due, r ->> 5 x, _old_ts(r ->> 6) at, r ->> 7 dn, r ->> 4 nm, (select min(e.id) from employees e where e.name = btrim(r ->> 4) having count(*) = 1) id from jsonb_array_elements(v) with ordinality z(r, o) where r ->> 0 ~ '^\d{12}$' and coalesce(r ->> 5, '') <> '';
    update punch_fixes p set done_at = coalesce(p.done_at, _old_md(_o.dn, now() + interval '1 day')) from _o where p.batch = _o.b and p.employee_id = _o.id and p.txt = left(_o.x, 200);
    insert into punch_fixes(batch, title, due, employee_id, txt, at, done_at) select b, tt, due, id, left(x, 200), coalesce(at, now()), _old_md(dn, now() + interval '1 day') from _o where id is not null and not exists (select 1 from punch_fixes p where p.batch = _o.b and p.employee_id = _o.id and p.txt = left(_o.x, 200)) order by o;
    select count(*) into n from _o where exists (select 1 from punch_fixes p where p.batch = _o.b and p.employee_id = _o.id and p.txt = left(_o.x, 200));
    sk := (select jsonb_agg(distinct nm) from _o where id is null);
  elsif p_kind = 'weekly' then
    -- 同一個人同一週重送的，用最後一份沒收回的
    create temp table _o on commit drop as select distinct on (wk, nm) * from (select o, to_date(r ->> 0, 'YYYY/MM/DD') wk, r ->> 1 s, btrim(r ->> 2) nm, _old_ts(r ->> 3) at, r ->> 4 lt, r ->> 6 x, nullif(btrim(coalesce(r ->> 9, '')), '') re, (select min(e.id) from employees e where e.name = btrim(r ->> 2) having count(*) = 1) id
      from jsonb_array_elements(v) with ordinality z(r, o) where r ->> 0 ~ '^\d{4}/' and coalesce(r ->> 4, '') <> '已收回' and btrim(coalesce(r ->> 6, '')) <> '') q order by wk, nm, o desc;
    delete from weekly_reports w where w.from_old and not exists (select 1 from _o where _o.id = w.employee_id and _o.wk = w.week);
    insert into weekly_reports(employee_id, store, week, saved_at, sent_at, first_at, late, reply, reply_at, seen_at, old_text, from_old) select id, s, wk, coalesce(at, now()), coalesce(at, now()), coalesce(at, now()), lt = '遲交', left(re, 1000), case when re is not null then coalesce(at, now()) end, case when re is not null then now() end, x, true from _o where id is not null and extract(dow from wk) = 0 and s in (select code from stores)
      on conflict (employee_id, week) do update set store = excluded.store, sent_at = excluded.sent_at, first_at = excluded.first_at, late = excluded.late, old_text = excluded.old_text, reply = coalesce(weekly_reports.reply, excluded.reply), reply_at = coalesce(weekly_reports.reply_at, excluded.reply_at) where weekly_reports.from_old;
    select count(*) into n from weekly_reports where from_old;
    sk := (select jsonb_agg(distinct nm) from _o where id is null);
  else raise exception 'kind_invalid'; end if;
  drop table if exists _o;
  return jsonb_build_object('rows', jsonb_array_length(v), 'in', n, 'miss', sk);
end $$;

create or replace function public.old_want(p_key text) returns json language plpgsql security definer set search_path = public as $$
begin perform _rec_ok(p_key); return (select coalesce(json_agg(kind), '[]'::json) from old_tabs where want); end $$;
create or replace function public.old_tab_put(p_key text, p_kind text, p_rows jsonb, p_error text default null) returns json language plpgsql security definer set search_path = public as $$
declare j jsonb;
begin
  perform _rec_ok(p_key);
  if not exists (select 1 from old_tabs where kind = p_kind and want) then raise exception 'kind_invalid'; end if;
  if p_error is not null or jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 5000 then
    update old_tabs set want = false, err = left(coalesce(p_error, '沒有資料'), 200), at = now() where kind = p_kind; return null;
  end if;
  begin j := _old_load(p_kind, p_rows); exception when others then update old_tabs set want = false, err = left(sqlerrm, 200), at = now() where kind = p_kind; return null; end;
  update old_tabs set want = false, err = null, res = j, at = now() where kind = p_kind;
  return j;
end $$;
revoke all on function public._old_md(text, timestamptz), public._old_ts(text), public._old_load(text, jsonb), public.old_want(text), public.old_tab_put(text, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.old_want(text), public.old_tab_put(text, text, jsonb, text) to anon, authenticated;
