-- 第六批之四（2027-01-03）：幹部週報，還有首頁要的摘要。可重複執行，要先跑 tea.sql、duty.sql、punch.sql。還原：batch6_rollback.sql
-- 只有幹部（含儲備）寫，寫的人看得到自己寫的和老闆回的，老闆看全部。週日 23:59 前交，之後到星期二還能補交，標晚交。
-- 員工表現送出後放進那個人的紀錄（打考核時看的那份），改了重送就換新的。
create table if not exists public.weekly_reports (
  id bigint generated always as identity primary key,
  employee_id text not null references public.employees(id), store text not null references public.stores(code),
  week date not null check (extract(dow from week) = 0),      -- 那一週的星期日
  t jsonb not null default '{}', pf jsonb not null default '[]',   -- pf：[{id 員工編號, g 優良, x 做了什麼}]
  nums jsonb, sent jsonb,                                       -- sent＝送出那一刻的內容 {t, pf}
  saved_at timestamptz not null default now(), sent_at timestamptz, first_at timestamptz, late boolean not null default false,
  reply text check (length(reply) <= 1000), reply_at timestamptz, seen_at timestamptz,
  old_text text, from_old boolean not null default false,      -- 舊的是整篇文字
  unique (employee_id, week)
);
create table if not exists public.deliv_days (store text not null references public.stores(code), day date not null, n int not null, cups int not null, at timestamptz not null default now(), primary key (store, day));   -- 外送單數、杯數，Google 程式送來
do $$ declare t text; begin foreach t in array array['weekly_reports','deliv_days'] loop
  execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from anon, authenticated', t); end loop; end $$;

create or replace function public._wk_sun(d date) returns date language sql immutable set search_path = public as $$ select d + ((7 - extract(dow from d)::int) % 7) $$;
-- 這週的數字：營收跟上週同一天比（兩邊都有才比）、連三天比上週少的日子、外送、清潔完成率
create or replace function public._wk_nums(p_store text, p_week date) returns jsonb language sql stable security definer set search_path = public as $$
  with d as (select x::date d from generate_series(p_week - 6, least(p_week, (now() at time zone 'Asia/Taipei')::date), interval '1 day') x),
  r as (select d.d, a.sales - a.disc v, b.sales - b.disc w from d left join rev_reports a on a.store = p_store and a.day = d.d and a.shift = '晚班' left join rev_reports b on b.store = p_store and b.day = d.d - 7 and b.shift = '晚班'),
  m as (select d, v < w bad, sum(case when v < w then 0 else 1 end) over (order by d) g from r),
  q as (select min(d) a, max(d) b, count(*) n from m where bad group by g having count(*) >= 3 order by 2 desc limit 1),
  c as (select i.shift, count(*) t, count(*) filter (where exists (select 1 from clean_marks k where k.item_id = i.id and k.period = d.d and k.removed_at is null)) n from d, clean_items i where i.store = p_store and i.kind = '每日' and i.active and d.d < (now() at time zone 'Asia/Taipei')::date group by 1)
  select jsonb_build_object('rev', (select sum(v) from r where v is not null and w is not null), 'was', (select sum(w) from r where v is not null and w is not null), 'days', (select count(*) from r where v is not null and w is not null),
    'low', (select jsonb_build_array(a, b) from q), 'dl', (select jsonb_build_array(sum(n), sum(cups)) from deliv_days where store = p_store and day between p_week - 6 and p_week having count(*) > 0),
    'clean', (select case when sum(n) > 0 then jsonb_object_agg(shift, round(n * 100.0 / t)) end from c)) $$;
-- 現在該寫哪一週：星期一、二上週還沒交就先補上週
create or replace function public._wk_cur(p_id text) returns date language sql stable security definer set search_path = public as $$
  select case when extract(dow from n.d) in (1, 2) and not exists (select 1 from weekly_reports w where w.employee_id = p_id and w.week = _wk_sun(n.d) - 7 and w.sent_at is not null) and (select coalesce((cfg ->> 'on')::boolean, false) from calc_cfg where key = 'weekly') then _wk_sun(n.d) - 7 else _wk_sun(n.d) end from (select (now() at time zone 'Asia/Taipei')::date d) n $$;
create or replace function public._wk_row(w weekly_reports) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', w.id, 'e', w.employee_id, 'n', (select name from employees where id = w.employee_id), 's', w.store, 'k', case when exists (select 1 from reserve_leads where employee_id = w.employee_id) then '儲備幹部' else '幹部' end, 'week', w.week,
    't', coalesce(w.sent -> 't', '{}'::jsonb), 'pf', (select coalesce(jsonb_agg(jsonb_build_object('n', e.name, 'g', p -> 'g', 'x', p ->> 'x')), '[]'::jsonb) from jsonb_array_elements(coalesce(w.sent -> 'pf', '[]'::jsonb)) p join employees e on e.id = p ->> 'id'),
    'nums', w.nums, 'at', w.sent_at, 'late', w.late, 'reply', w.reply, 'reply_at', w.reply_at, 'old', w.old_text) $$;

create or replace function public.week_load(p_token text) returns json language plpgsql security definer set search_path = public as $$
declare e employees; w date; x weekly_reports;
begin
  e := _emp_from_token(p_token); if e.id is null or e.system_role is distinct from '幹部' then raise exception 'forbidden'; end if;
  w := _wk_cur(e.id);
  update weekly_reports set seen_at = now() where employee_id = e.id and reply_at is not null and (seen_at is null or seen_at < reply_at);
  select * into x from weekly_reports where employee_id = e.id and week = w;
  return json_build_object('week', w, 'over', (now() at time zone 'Asia/Taipei')::date > w, 'store', e.store, 'nums', _wk_nums(e.store, w),
    't', coalesce(x.t, '{}'::jsonb), 'pf', coalesce(x.pf, '[]'::jsonb), 'sent_at', x.sent_at, 'saved_at', x.saved_at,
    'staff', (select coalesce(json_agg(json_build_object('id', id, 'n', name) order by id), '[]'::json) from employees where store = e.store and status = '在職' and system_role is null),
    'old', (select coalesce(jsonb_agg(_wk_row(o) order by o.week desc), '[]'::jsonb) from (select * from weekly_reports where employee_id = e.id and sent_at is not null and week <> w order by week desc limit 12) o));
end $$;
-- 寫到一半先存（p_send=false），送出才給老闆看
create or replace function public.week_save(p_token text, p_week date, p_t jsonb, p_pf jsonb, p_send boolean) returns json language plpgsql security definer set search_path = public as $$
declare e employees; k text; v text; tt jsonb := '{}'; pp jsonb := '[]'; p jsonb; x weekly_reports; nm jsonb; td date := (now() at time zone 'Asia/Taipei')::date;
begin
  e := _emp_from_token(p_token); if e.id is null or e.system_role is distinct from '幹部' then raise exception 'forbidden'; end if;
  if p_week is null or p_week <> _wk_sun(p_week) or p_week < td - 2 or p_week > td + 6 then raise exception 'week_over'; end if;
  for k, v in select * from jsonb_each_text(coalesce(p_t, '{}')) loop
    if k not in ('yj','rs','zs','dw','gk','ws','qj','bz') or length(v) > 3000 then raise exception 'bad_field'; end if;
    if btrim(v) <> '' then tt := tt || jsonb_build_object(k, btrim(v)); end if;
  end loop;
  if jsonb_typeof(coalesce(p_pf, '[]')) <> 'array' or jsonb_array_length(coalesce(p_pf, '[]')) > 60 then raise exception 'bad_field'; end if;
  for p in select * from jsonb_array_elements(coalesce(p_pf, '[]')) loop
    if btrim(coalesce(p ->> 'x', '')) = '' or length(p ->> 'x') > 500 or jsonb_typeof(p -> 'g') is distinct from 'boolean' or not exists (select 1 from employees where id = p ->> 'id' and store = e.store and system_role is null) then raise exception 'bad_field'; end if;
    pp := pp || jsonb_build_object('id', p ->> 'id', 'g', p -> 'g', 'x', btrim(p ->> 'x'));
  end loop;
  insert into weekly_reports(employee_id, store, week, t, pf) values (e.id, e.store, p_week, tt, pp) on conflict (employee_id, week) do update set t = excluded.t, pf = excluded.pf, saved_at = now() returning * into x;
  if p_send then
    nm := _wk_nums(e.store, p_week);
    if tt = '{}' and pp = '[]' then raise exception 'empty'; end if;
    if nm -> 'low' <> 'null'::jsonb and not tt ? 'yj' then raise exception 'need_yj'; end if;
    update weekly_reports set sent = jsonb_build_object('t', tt, 'pf', pp), nums = nm, sent_at = now(), first_at = coalesce(first_at, now()), late = td > p_week and (first_at is null or late) where id = x.id returning * into x;
    update staff_records set gone_at = now() where src_key like 'wk-' || x.id || '-%' and gone_at is null;
    insert into staff_records(src_key, employee_id, on_date, good, note, by_id, by_name, lead_ok, src)
      select 'wk-' || x.id || '-' || to_char(now(), 'YYYYMMDDHH24MISS') || '-' || o, q ->> 'id', least(td, p_week), (q ->> 'g')::boolean, q ->> 'x', e.id, e.name, true, '週報' from jsonb_array_elements(pp) with ordinality z(q, o);
  end if;
  return json_build_object('saved_at', x.saved_at, 'sent_at', x.sent_at, 'late', x.late);
end $$;
create or replace function public.week_board(p_token text, p_week date) returns json language plpgsql security definer set search_path = public as $$
declare w date := coalesce(p_week, _wk_sun((now() at time zone 'Asia/Taipei')::date));
begin
  perform _require_owner(p_token);
  if w <> _wk_sun(w) then raise exception 'date_invalid'; end if;
  return json_build_object('week', w, 'this', _wk_sun((now() at time zone 'Asia/Taipei')::date),
    'ppl', (select coalesce(json_agg(json_build_object('id', e.id, 'n', e.name, 's', e.store, 'k', case when r.employee_id is null then '幹部' else '儲備幹部' end) order by e.store = '鳳山中山', r.employee_id is not null, e.id), '[]'::json) from employees e left join reserve_leads r on r.employee_id = e.id where e.system_role = '幹部' and e.status = '在職'),
    'rows', (select coalesce(jsonb_agg(_wk_row(x) order by x.store = '鳳山中山', x.employee_id), '[]'::jsonb) from weekly_reports x where x.week = w and x.sent_at is not null),
    -- 前幾週還沒回的「需要公司協助的」
    'left', (select coalesce(jsonb_agg(_wk_row(x) order by x.week desc), '[]'::jsonb) from weekly_reports x where x.week < w and x.week > w - 29 and x.sent -> 't' ? 'bz' and x.reply is null and not x.from_old));
end $$;
create or replace function public.week_reply(p_token text, p_id bigint, p_text text) returns json language plpgsql security definer set search_path = public as $$
declare x weekly_reports;
begin
  perform _require_owner(p_token);
  if btrim(coalesce(p_text, '')) = '' or length(p_text) > 1000 then raise exception 'bad_field'; end if;
  update weekly_reports set reply = btrim(p_text), reply_at = now() where id = p_id and sent_at is not null returning * into x; if not found then raise exception 'not_found'; end if;
  return _wk_row(x);
end $$;
-- 沒交、晚交記進幹部考核的紀錄。換新版那天才打開（calc_cfg 的 weekly.on）
create or replace function public._wk_settle() returns void language plpgsql security definer set search_path = public as $$
declare w date := _wk_sun((now() at time zone 'Asia/Taipei')::date) - 7; c jsonb;
begin
  select cfg into c from calc_cfg where key = 'weekly';
  if not coalesce((c ->> 'on')::boolean, false) or w < (c ->> 'from')::date then return; end if;
  insert into lead_events(src_key, employee_id, on_date, good, cat, note)
    select 'wk-miss-' || e.id || '-' || w, e.id, w, false, '週報', to_char(w, 'FMMM/FMDD') || case when x.sent_at is null then ' 沒交週報' else ' 週報晚交' end
    from employees e left join weekly_reports x on x.employee_id = e.id and x.week = w where e.system_role = '幹部' and e.status = '在職' and (x.sent_at is null or x.late) and e.hire_date <= w
    on conflict (src_key) do update set note = excluded.note where lead_events.voided_at is null and lead_events.note <> excluded.note;
end $$;
create or replace function public.deliv_put(p_key text, p_store text, p_rows jsonb) returns boolean language plpgsql security definer set search_path = public as $$
begin
  perform _rec_ok(p_key); if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 400 then raise exception 'bad_field'; end if;
  insert into deliv_days(store, day, n, cups) select p_store, (r ->> 'd')::date, (r ->> 'n')::int, (r ->> 'c')::int from jsonb_array_elements(p_rows) r on conflict (store, day) do update set n = excluded.n, cups = excluded.cups, at = now(); return true;
end $$;

-- 首頁要的第六批摘要
create or replace function public._home_b6(e employees) returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb := '{}'; s employees := e; d date := _job_day(); td date := (now() at time zone 'Asia/Taipei')::date; w date; x weekly_reports; l boolean := coalesce(e.system_role = '幹部', false);
begin
  if e.system_role is distinct from '老闆' then
    s.system_role := null;
    r := jsonb_build_object('tea', jsonb_build_object('pm', _tea_json(e.store, d, l), 'am', _tea_json(e.store, d - 1, false), 'fr', _fridge_today(e.store)),
      'duty', jsonb_build_object('am', _duty_json(s, e.store, d, true), 'pm', _duty_json(s, e.store, d, false)), 'punch', _punch_my(e.id));
  end if;
  if l then
    w := _wk_cur(e.id); select * into x from weekly_reports where employee_id = e.id and week = w;
    r := r || jsonb_build_object('dutyin', (select coalesce(jsonb_object_agg(case when am then 'am' else 'pm' end, jsonb_build_object('warn', jsonb_array_length(coalesce(plan -> 'warn', '[]'::jsonb)), 'pub', pub_at is not null)), '{}'::jsonb) from duty_plans where store = e.store and day = d),
      'wk', jsonb_build_object('week', w, 'sent', x.sent_at, 'has', x.t is not null and (x.t <> '{}' or x.pf <> '[]'), 'over', td > w, 'reply', (select count(*) from weekly_reports where employee_id = e.id and reply_at is not null and (seen_at is null or seen_at < reply_at))));
  end if;
  if e.system_role in ('老闆','幹部') then
    r := r || jsonb_build_object('visit', (select count(*) from visits v where v.state is null and v.gone_at is null and v.day >= date_trunc('month', td - 5) and v.day < d and (e.system_role = '老闆' or v.store = e.store)));
  end if;
  if e.system_role = '老闆' then
    perform _wk_settle(); w := _wk_sun(td);
    r := r || jsonb_build_object('wk', jsonb_build_object('help', (select count(*) from weekly_reports q where q.week > w - 29 and q.sent -> 't' ? 'bz' and q.reply is null and not q.from_old), 'new', (select count(*) from weekly_reports q where q.week >= w - 7 and q.sent_at is not null),
      'miss', case when extract(dow from td) in (1, 2) and coalesce((select (cfg ->> 'on')::boolean from calc_cfg where key = 'weekly'), false) then (select count(*) from employees y where y.system_role = '幹部' and y.status = '在職' and not exists (select 1 from weekly_reports q where q.employee_id = y.id and q.week = w - 7 and q.sent_at is not null)) else 0 end),
      'punchleft', (select count(distinct p.employee_id) from punch_fixes p where p.done_at is null and p.voided_at is null and p.due >= td - 3));
  end if;
  return r;
end $$;
revoke all on function public._wk_sun(date), public._wk_nums(text, date), public._wk_cur(text), public._wk_row(weekly_reports), public._wk_settle(), public._home_b6(employees) from public, anon, authenticated;
