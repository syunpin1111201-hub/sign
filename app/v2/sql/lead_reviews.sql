-- 幹部考核（2027-01-02）。從 2027 年 1 月期（12/21–1/20）開始。只新增表和函式，可重複執行。要先跑 reviews.sql。還原：lead_reviews_rollback.sql
-- 誰看得到：老闆全部；幹部、儲備只有自己的，而且要老闆按「談完了」之後才看得到，看到的是那一刻凍結的內容。實發分紅、責任獎金只有老闆改得到。
-- 項目、滿分、級距是設定，照期別記在 lead_review_cfg，不寫在程式庫裡。要改配分就加一筆新的起始期別，之前的期別不會變。
-- 自動統計沒有資料的項目就是「還沒有資料」：不當滿分也不當 0 分，沒有總分，也不能按談完。
create table if not exists public.lead_review_cfg (
  from_period text primary key check (from_period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  cfg jsonb not null
);
create table if not exists public.lead_reviews (
  id bigint generated always as identity primary key,
  period text not null check (period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  employee_id text not null references public.employees(id),
  kind text not null check (kind in ('幹部','儲備')),
  store text not null,
  d jsonb not null default '{}'::jsonb,             -- 日常工作：{項目: 第幾個選項}
  r jsonb not null default '{}'::jsonb,             -- 老闆總評：{項目: 1–5}
  pct numeric(3,1) not null check (pct between 0 and 20),
  duty boolean, tea boolean,                        -- 責任獎金、茶譜獎金發不發；空的＝還沒選
  citrus text check (citrus in ('全額','一半','不發')),
  word text check (length(word) <= 500),
  next_word text check (length(next_word) <= 500),
  done_at timestamptz,
  asked_at timestamptz,
  snap jsonb,
  signed_at timestamptz,
  sign_id bigint,
  ver int not null default 1,
  created_at timestamptz not null default now(),
  unique (period, employee_id),
  check ((asked_at is null) = (snap is null)),
  check (signed_at is null or asked_at is not null)
);
create table if not exists public.lead_review_signs (
  id bigint generated always as identity primary key,
  review_id bigint not null references public.lead_reviews(id),
  signed_at timestamptz not null default now(),
  place text not null check (place in ('老闆手機','員工App')),
  sign_image text not null,
  content jsonb not null
);
-- 本期紀錄：正面、待改善。只有老闆看得到；談完之後本人在考核裡看得到
create table if not exists public.lead_events (
  id bigint generated always as identity primary key,
  src_key text unique,
  employee_id text not null references public.employees(id),
  on_date date not null,
  good boolean not null,
  cat text check (length(cat) <= 20),
  note text not null check (length(note) between 1 and 200),
  voided_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists lead_events_e on public.lead_events(employee_id, on_date);
-- 自動統計的原始數字。全店一起算的項目 employee_id 空著，用 store
create table if not exists public.lead_auto (
  id bigint generated always as identity primary key,
  period text not null check (period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  item text not null,
  store text, employee_id text references public.employees(id),
  num numeric not null check (num >= 0), den numeric not null check (den >= 0),
  detail text check (length(detail) <= 100),
  updated_at timestamptz not null default now(),
  check ((store is null) <> (employee_id is null))
);
create unique index if not exists lead_auto_one on public.lead_auto(period, item, coalesce(employee_id, store));
do $$ declare t text; begin
  foreach t in array array['lead_review_cfg','lead_reviews','lead_review_signs','lead_events','lead_auto'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

create or replace function public._lead_cfg(p_period text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c jsonb;
begin
  perform _rev_from(p_period);
  select cfg into c from lead_review_cfg where from_period <= p_period order by from_period desc limit 1;
  if c is null or p_period > to_char(now() at time zone 'Asia/Taipei', 'YYYY-MM') then raise exception 'period_invalid'; end if;
  return c;
end $$;

create or replace function public._lead_targets(p_period text)
returns table(id text, name text, store text, kind text) language sql stable security definer set search_path = public as $$
  select e.id, e.name, e.store, case when r.employee_id is null then '幹部' else '儲備' end
  from employees e left join reserve_leads r on r.employee_id = e.id
  where (e.system_role = '幹部' and (e.status <> '離職' or e.leave_date >= _rev_from(p_period)))
    or exists (select 1 from lead_reviews x where x.period = p_period and x.employee_id = e.id)
$$;

-- 一項自動統計幾分。late、rate：做到／應做；share：自己做的／應該分到的；spot：不合格幾次，每次扣三分之一。沒有要做的就是滿分
create or replace function public._lead_auto_score(p_type text, p_max numeric, p_num numeric, p_den numeric) returns numeric language sql immutable set search_path = public as $$
  select case when p_num is null then null when p_type = 'spot' then round(p_max * greatest(0, 3 - p_num) / 3, 1)
    when p_den = 0 then p_max else round(p_max * least(1, p_num / p_den)) end
$$;

-- 一個人這一期的全部內容。p_self＝給本人看的（不帶選項和每一分的意思）
create or replace function public._lead_json(p_period text, p_employee text, p_self boolean)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c jsonb := _lead_cfg(p_period); t record; x lead_reviews; dj jsonb; rj jsonb; aj jsonb; ej jsonb; sd numeric; sr numeric; sa numeric; se numeric; l int; la int; tot numeric; due numeric;
begin
  select * into t from _lead_targets(p_period) q where q.id = p_employee;
  if not found then raise exception 'not_found'; end if;
  select * into x from lead_reviews where period = p_period and employee_id = p_employee;
  select jsonb_agg(jsonb_build_object('k', i ->> 'k', 'n', i ->> 'n', 'c', i -> 'c', 'v', v, 'max', (i -> 'o' -> 0 ->> 1)::numeric, 'pt', (i -> 'o' -> v ->> 1)::numeric, 't', i -> 'o' -> v ->> 0)
      || case when p_self then '{}' else jsonb_build_object('o', i -> 'o') end order by n),
    coalesce(sum((i -> 'o' -> v ->> 1)::numeric), 0), count(*) filter (where v is null)
    into dj, sd, l from (select i, n, (x.d ->> (i ->> 'k'))::int v from jsonb_array_elements(c -> 'daily') with ordinality z(i, n)) q;
  select jsonb_agg(jsonb_build_object('k', i ->> 'k', 'n', i ->> 'n', 'v', v, 't', i -> 'g' ->> (v - 1)) || case when p_self then '{}' else jsonb_build_object('g', i -> 'g') end order by n),
    round(coalesce(sum(v), 0) * (c ->> 'rev_mul')::numeric, 1), l + count(*) filter (where v is null)
    into rj, sr, l from (select i, n, (x.r ->> (i ->> 'k'))::int v from jsonb_array_elements(c -> 'rev') with ordinality z(i, n)) q;
  select jsonb_agg(jsonb_build_object('k', i ->> 'k', 'n', i ->> 'n', 'max', i -> 'max', 'pt', pt, 't', detail) order by n), coalesce(sum(pt), 0), count(*) filter (where pt is null)
    into aj, sa, la from (select i, n, a.detail, _lead_auto_score(i ->> 'type', (i ->> 'max')::numeric, a.num, a.den) pt
      from jsonb_array_elements(c -> 'auto') with ordinality z(i, n) left join lead_auto a on a.period = p_period and a.item = i ->> 'k' and (a.employee_id = p_employee or a.store = coalesce(x.store, t.store))) q;
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'd', on_date, 'g', good, 'c', cat, 't', note) order by on_date, id), '[]'),
    greatest(0, least((c ->> 'ev_max')::numeric, (c ->> 'ev_base')::numeric + coalesce(sum(case when good then (c ->> 'ev_good')::numeric else - (c ->> 'ev_bad')::numeric end), 0)))
    into ej, se from lead_events where employee_id = p_employee and voided_at is null and on_date between _rev_from(p_period) and (p_period || '-20')::date;
  tot := case when l = 0 and la = 0 then round(sd + sr + sa + se, 1) end;
  select (q ->> 1)::numeric into due from jsonb_array_elements(c -> 'tiers') q where tot >= (q ->> 0)::numeric order by (q ->> 0)::numeric desc limit 1;
  return jsonb_build_object('id', x.id, 'period', p_period, 'employee_id', t.id, 'name', t.name, 'store', coalesce(x.store, t.store), 'kind', coalesce(x.kind, t.kind),
    'daily', dj, 'rev', rj, 'auto', aj, 'ev', ej,
    'sum', jsonb_build_object('daily', sd, 'rev', sr, 'auto', case when la < jsonb_array_length(c -> 'auto') then sa end, 'ev', se, 'left', l, 'nodata', la, 'total', tot, 'due', case when tot is not null then coalesce(due, 0) end,
      'max', jsonb_build_array((select sum((i -> 'o' -> 0 ->> 1)::numeric) from jsonb_array_elements(c -> 'daily') i), jsonb_array_length(c -> 'rev') * 5 * (c ->> 'rev_mul')::numeric, (c ->> 'ev_max')::numeric, (select sum((i ->> 'max')::numeric) from jsonb_array_elements(c -> 'auto') i))),
    'pct', case when t.kind = '幹部' then coalesce(x.pct, (c ->> 'pct')::numeric) end, 'duty', x.duty, 'tea', x.tea, 'citrus', case when t.kind = '儲備' then coalesce(x.citrus, '全額') end,
    'duty_amt', c -> 'duty', 'tea_amt', c -> 'tea', 'word', x.word, 'next', x.next_word)
    || case when p_self then '{}' else jsonb_build_object('done_at', x.done_at, 'asked_at', x.asked_at, 'signed_at', x.signed_at, 'ver', coalesce(x.ver, 0), 'snap', x.snap,
      'pcts', c -> 'pcts', 'ev_base', c -> 'ev_base', 'ev_good', c -> 'ev_good', 'ev_bad', c -> 'ev_bad') end;
end $$;

create or replace function public._lead_open(p_period text, p_employee text) returns lead_reviews language plpgsql security definer set search_path = public as $$
declare x lead_reviews; c jsonb := _lead_cfg(p_period); t record;
begin
  select * into t from _lead_targets(p_period) q where q.id = p_employee;
  if not found then raise exception 'not_found'; end if;
  insert into lead_reviews(period, employee_id, kind, store, pct, citrus) values (p_period, t.id, t.kind, t.store, (c ->> 'pct')::numeric, case when t.kind = '儲備' then '全額' end)
    on conflict (period, employee_id) do nothing;
  select * into x from lead_reviews where period = p_period and employee_id = p_employee for update;
  if x.asked_at is not null then raise exception 'locked'; end if;
  return x;
end $$;
revoke all on function public._lead_cfg(text), public._lead_targets(text), public._lead_auto_score(text, numeric, numeric, numeric), public._lead_json(text, text, boolean), public._lead_open(text, text) from public, anon, authenticated;

-- ---------- 老闆 ----------
create or replace function public.lead_rev_load(p_token text, p_period text)
returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token); perform _lead_cfg(p_period);
  return json_build_object('period', p_period, 'people', (select coalesce(json_agg(_lead_json(p_period, t.id, false) order by t.store = '鳳山中山', t.kind = '儲備', t.id), '[]'::json) from _lead_targets(p_period) t));
end $$;

-- 點一下存一下。p：{d:{項目:選項}, r:{項目:1–5}, pct, duty, tea, citrus, word, next, done}，有給的才改
create or replace function public.lead_rev_set(p_token text, p_period text, p_employee text, p jsonb)
returns json language plpgsql security definer set search_path = public as $$
declare x lead_reviews; c jsonb; k text; v jsonb; i jsonb; d2 jsonb; r2 jsonb;
begin
  perform _require_owner(p_token); c := _lead_cfg(p_period);
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'score_invalid'; end if;
  x := _lead_open(p_period, p_employee); d2 := x.d; r2 := x.r;
  for k, v in select * from jsonb_each(coalesce(p -> 'd', '{}')) loop
    select q into i from jsonb_array_elements(c -> 'daily') q where q ->> 'k' = k;
    if i is null or jsonb_typeof(v) <> 'number' or v::text !~ '^\d$' or (v::text)::int >= jsonb_array_length(i -> 'o') then raise exception 'score_invalid'; end if;
    d2 := d2 || jsonb_build_object(k, v); i := null;
  end loop;
  for k, v in select * from jsonb_each(coalesce(p -> 'r', '{}')) loop
    if not exists (select 1 from jsonb_array_elements(c -> 'rev') q where q ->> 'k' = k) or v::text !~ '^[1-5]$' then raise exception 'score_invalid'; end if;
    r2 := r2 || jsonb_build_object(k, v);
  end loop;
  if p ? 'pct' and not coalesce(c -> 'pcts', '[]') @> (p -> 'pct') then raise exception 'score_invalid'; end if;
  if x.kind = '儲備' and p ?| array['pct','duty','tea'] or x.kind = '幹部' and p ? 'citrus' then raise exception 'score_invalid'; end if;
  update lead_reviews set d = d2, r = r2, ver = ver + 1,
    pct = case when p ? 'pct' then (p ->> 'pct')::numeric else pct end,
    duty = case when p ? 'duty' then (p ->> 'duty')::boolean else duty end,
    tea = case when p ? 'tea' then (p ->> 'tea')::boolean else tea end,
    citrus = case when p ? 'citrus' then p ->> 'citrus' else citrus end,
    word = case when p ? 'word' then nullif(trim(p ->> 'word'), '') else word end,
    next_word = case when p ? 'next' then nullif(trim(p ->> 'next'), '') else next_word end,
    done_at = case when p ? 'done' then case when (p ->> 'done')::boolean then now() end when p ?| array['d','r'] then null else done_at end
    where id = x.id;
  if coalesce((p ->> 'done')::boolean, false) and (_lead_json(p_period, p_employee, false) -> 'sum' ->> 'left')::int > 0 then raise exception 'incomplete'; end if;
  return _lead_json(p_period, p_employee, false)::json;
end $$;

-- 補一筆紀錄、正面和待改善互換、刪掉。p_id 空的＝新增
create or replace function public.lead_rev_event(p_token text, p_period text, p_employee text, p_id bigint, p_date date, p_good boolean, p_note text, p_void boolean)
returns json language plpgsql security definer set search_path = public as $$
declare x lead_reviews; a date := _rev_from(p_period); z date := (p_period || '-20')::date; n int;
begin
  perform _require_owner(p_token); x := _lead_open(p_period, p_employee);
  if p_id is null then
    if coalesce(trim(p_note), '') = '' or length(trim(p_note)) > 200 then raise exception 'name_required'; end if;
    if p_good is null then raise exception 'score_invalid'; end if;
    if p_date is null or p_date not between a and z or p_date > (now() at time zone 'Asia/Taipei')::date then raise exception 'date_invalid'; end if;
    insert into lead_events(employee_id, on_date, good, note) values (p_employee, p_date, p_good, trim(p_note));
  else
    update lead_events set good = coalesce(p_good, good), voided_at = case when p_void then now() else voided_at end
      where id = p_id and employee_id = p_employee and on_date between a and z and voided_at is null;
    get diagnostics n = row_count; if n = 0 then raise exception 'not_found'; end if;
  end if;
  update lead_reviews set ver = ver + 1, done_at = null where id = x.id;
  return _lead_json(p_period, p_employee, false)::json;
end $$;

-- 談完了：把那一刻的內容凍結，本人才看得到。要全部都有分數
create or replace function public.lead_rev_ask(p_token text, p_period text, p_employee text, p_ver int)
returns json language plpgsql security definer set search_path = public as $$
declare x lead_reviews; j jsonb;
begin
  perform _require_owner(p_token); x := _lead_open(p_period, p_employee);
  if x.ver is distinct from p_ver then raise exception 'changed'; end if;
  j := _lead_json(p_period, p_employee, true);
  if (j -> 'sum' ->> 'total') is null or x.kind = '幹部' and (x.duty is null or x.tea is null) then raise exception 'incomplete'; end if;
  update lead_reviews set asked_at = now(), snap = j, done_at = coalesce(done_at, now()) where id = x.id;
  return _lead_json(p_period, p_employee, false)::json;
end $$;

-- 談完之後還要改：收回來，改完要重談、重簽。之前的簽名還留著
create or replace function public.lead_rev_reopen(p_token text, p_period text, p_employee text)
returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token);
  update lead_reviews set asked_at = null, snap = null, signed_at = null, sign_id = null, ver = ver + 1 where period = p_period and employee_id = p_employee;
  if not found then raise exception 'not_found'; end if;
  return _lead_json(p_period, p_employee, false)::json;
end $$;

create or replace function public._lead_sign(p_id bigint, p_ver int, p_place text, p_image text)
returns boolean language plpgsql security definer set search_path = public as $$
declare x lead_reviews; v bigint;
begin
  if p_image is null or p_image !~ '^data:image/png;base64,' or length(p_image) > 400000 then raise exception 'sign_invalid'; end if;
  select * into x from lead_reviews where id = p_id for update;
  if not found or x.asked_at is null then raise exception 'not_found'; end if;
  if x.ver is distinct from p_ver then raise exception 'changed'; end if;
  if x.signed_at is not null then raise exception 'already_signed'; end if;
  insert into lead_review_signs(review_id, place, sign_image, content) values (x.id, p_place, p_image, x.snap) returning id into v;
  update lead_reviews set signed_at = now(), sign_id = v where id = x.id;
  return true;
end $$;
revoke all on function public._lead_sign(bigint, int, text, text) from public, anon, authenticated;

create or replace function public.lead_rev_sign_here(p_token text, p_id bigint, p_ver int, p_image text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token);
  return _lead_sign(p_id, p_ver, '老闆手機', p_image);
end $$;

-- ---------- 本人 ----------
create or replace function public.lead_rev_my(p_token text)
returns json language plpgsql security definer set search_path = public as $$
declare e employees;
begin
  e := _emp_from_token(p_token);
  if e.id is null then raise exception 'forbidden'; end if;
  return coalesce((select json_agg(x.snap || jsonb_build_object('id', x.id, 'ver', x.ver, 'asked_at', x.asked_at, 'signed_at', x.signed_at) order by x.period desc)
    from lead_reviews x where x.employee_id = e.id and x.asked_at is not null), '[]'::json);
end $$;

create or replace function public.lead_rev_sign(p_token text, p_id bigint, p_ver int, p_image text)
returns boolean language plpgsql security definer set search_path = public as $$
declare e employees;
begin
  e := _emp_from_token(p_token);
  if e.id is null then raise exception 'forbidden'; end if;
  if not exists (select 1 from lead_reviews where id = p_id and employee_id = e.id and asked_at is not null) then raise exception 'not_found'; end if;
  return _lead_sign(p_id, p_ver, '員工App', p_image);
end $$;

create or replace function public.lead_rev_image(p_token text, p_id bigint)
returns text language plpgsql security definer set search_path = public as $$
declare e employees; v text;
begin
  e := _emp_from_token(p_token);
  if e.id is null then raise exception 'forbidden'; end if;
  select s.sign_image into v from lead_reviews x join lead_review_signs s on s.id = x.sign_id
    where x.id = p_id and (e.system_role = '老闆' or (x.employee_id = e.id and x.asked_at is not null));
  if not found then raise exception 'not_found'; end if;
  return v;
end $$;
