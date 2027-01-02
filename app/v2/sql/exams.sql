-- 第五批（2027-01-03）考試：果汁比例、茶譜。可重複執行，要先跑 home_load.sql、lead_reviews.sql（用到 reserve_leads）。還原：exams_rollback.sql
-- 幹部、儲備只能幫自己店的人開考，不能開自己的；幹部的考試只有老闆能開。開考後 30 分鐘內要開始。
-- 題庫和答案是公司配方，只放資料庫，不放程式庫。答案交卷以後才會給手機。批改在資料庫做。
create table if not exists public.exam_cfg (
  kind text primary key check (kind in ('果汁','茶譜')),
  n int, max_same int,                       -- 果汁：抽幾題、同一品項最多幾題；茶譜整份考
  pass int not null, open_min int not null default 30, max_min int not null default 180
);
create table if not exists public.exam_bank (
  id text primary key, kind text not null check (kind in ('果汁','茶譜')), sort int not null,
  series text, title text not null, spec text not null,
  keys jsonb not null,                       -- 果汁 {"果汁":"","多多":"","燕麥奶":""}；茶譜 {"tea":"","sugar":"","extras":[["鮮奶","150"]]}，寫的是微糖
  grp text, active boolean not null default true
);
create table if not exists public.exam_sugar (grp text primary key, l1 numeric, l3 numeric not null, l5 numeric, l7 numeric);   -- 1度糖、微糖、5度糖、正常 各幾匙
create table if not exists public.exams (
  id bigint generated always as identity primary key,
  employee_id text not null references public.employees(id),
  kind text not null check (kind in ('果汁','茶譜')),
  store text not null, opened_by text references public.employees(id), opened_old text, opened_at timestamptz not null default now(),
  started_at timestamptz, submitted_at timestamptz, voided_at timestamptz,
  paper jsonb, answers jsonb,
  right_n int, total int, score int, pass boolean, wrong jsonb,
  leaves int not null default 0,
  from_old boolean not null default false, old_code text unique
);
create index if not exists exams_e on public.exams(employee_id, opened_at desc);
-- 果汁考過之後，老闆看一個月能不能自己調飲
create table if not exists public.exam_trials (
  employee_id text primary key references public.employees(id),
  passed_on date not null, due_on date not null, done_at timestamptz, done_by text
);
do $$ declare t text; begin
  foreach t in array array['exam_cfg','exam_bank','exam_sugar','exams','exam_trials'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;
insert into exam_cfg(kind, n, max_same, pass) values ('果汁', 30, 2, 95), ('茶譜', null, null, 90) on conflict (kind) do nothing;

-- 寫法不同但意思一樣的都算對：全形半形、空白、括號、加／＋、到／至、綠＝505
create or replace function public._ex_norm(p text) returns text language sql immutable set search_path = public as $$
  select replace(replace(replace(regexp_replace(lower(normalize(coalesce(p, ''), NFKC)), '[\s()匙克]|c\.?c\.?|ml|g$', '', 'g'), '加', '+'), '到', '至'), '綠', '505')
$$;
create or replace function public._ex_eq(p_key text, p_ans text) returns boolean language sql immutable set search_path = public as $$
  select exists (select 1 from unnest(string_to_array(p_key, '|')) k where _ex_norm(k) = _ex_norm(p_ans)
    or (_ex_norm(k) ~ '^\d*\.?\d+$' and _ex_norm(p_ans) ~ '^\d*\.?\d+$' and _ex_norm(k)::numeric = _ex_norm(p_ans)::numeric))
$$;
-- 茶湯只有一種茶（沒有＋）才有茶種；回傳 {code, amt}
create or replace function public._ex_one(p_tea text) returns text[] language sql immutable set search_path = public as $$
  select case when p_tea !~ '[+|]' and p_tea ~ '^(\(\d+\)|\D+)\d+$' then array[regexp_replace(substring(p_tea from '^(\(\d+\)|\D+)'), '[()]', '', 'g'), substring(p_tea from '(\d+)$')] end
$$;
create or replace function public._ex_type(p_series text, p_tea text) returns boolean language sql immutable set search_path = public as $$
  select _ex_one(p_tea) is not null and (_ex_one(p_tea))[1] <> '水' and p_series not in ('和風茶','自然茶','纖果爽') $$;

-- 一題對不對
create or replace function public._ex_right(p_kind text, q jsonb, a jsonb) returns boolean language plpgsql immutable set search_path = public as $$
declare k text; i int; t text := a ->> 'tea'; one text[];
begin
  if p_kind = '果汁' then
    foreach k in array array['果汁','多多','燕麥奶'] loop
      if coalesce(q #>> array['keys', k], '') = '' then
        if _ex_norm(a ->> k) not in ('', '0') then return false; end if;      -- 沒有的填 0 也算對
      elsif not _ex_eq(q #>> array['keys', k], a ->> k) then return false; end if;
    end loop;
    return true;
  end if;
  one := _ex_one(q #>> '{keys,tea}');
  if not (_ex_eq(q #>> '{keys,tea}', t) or _ex_eq(q #>> '{keys,tea}', coalesce(a ->> 'type', '') || coalesce(t, '')) or (one[1] = '水' and _ex_eq(one[2], t))) then return false; end if;
  if coalesce(q #>> '{keys,sugar}', '') <> '' and not _ex_eq(q #>> '{keys,sugar}', a ->> 'sugar') then return false; end if;
  for i in 0 .. jsonb_array_length(coalesce(q #> '{keys,extras}', '[]')) - 1 loop
    if not _ex_eq(q #>> array['keys','extras', i::text, '1'], a ->> ('x' || i)) then return false; end if;
  end loop;
  return true;
end $$;

-- 出一份考卷。茶譜：每個品項抽一種規格、一種甜度；同系列只差茶種的（樂多、茶乳、乳茶、厚奶茶、極韻白）只抽一個
create or replace function public._ex_paper(p_kind text) returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare c exam_cfg; r jsonb;
begin
  select * into c from exam_cfg where kind = p_kind;
  if p_kind = '果汁' then
    with a as (select b.*, row_number() over (partition by b.title order by random()) k from exam_bank b where b.kind = '果汁' and b.active),
    p as (select * from a where k <= c.max_same order by random() limit c.n)
    select jsonb_agg(jsonb_build_object('title', title, 'spec', spec, 'keys', keys)) into r from p;
  else
    with b as (select x.*, case when _ex_one(x.keys ->> 'tea') is null then x.keys ->> 'tea' else (_ex_one(x.keys ->> 'tea'))[2] end amt from exam_bank x where x.kind = '茶譜' and x.active),
    t as (select title, min(series) series, min(sort) sort, case when min(series) in ('樂多','茶乳','乳茶','厚奶茶','極韻白')
        then min(series) || '#' || coalesce(min(grp), '') || '#' || string_agg(concat_ws('~', spec, amt, keys ->> 'sugar', keys ->> 'extras'), '/' order by sort) else title end sig from b group by title),
    u as (select distinct on (sig) title, min(sort) over (partition by sig) sort from t order by sig, random()),
    v as (select distinct on (b.title) b.*, u.sort ord from b join u on u.title = b.title order by b.title, random()),
    w as (select v.*, g.l3, l.name lname, l.v lv from v left join exam_sugar g on g.grp = v.grp
      left join lateral (select * from (values ('1度糖', g.l1), ('微糖', g.l3), ('5度糖', g.l5), ('正常', g.l7)) z(name, v) where v.spec like '微糖%' and z.v is not null order by random() limit 1) l on true)
    select jsonb_agg(jsonb_build_object('title', title, 'series', series,
      'spec', case when lname is null then spec else regexp_replace(spec, '^微糖', lname) end,
      'keys', case when lname is null or coalesce(keys ->> 'sugar', '') = '' then keys else jsonb_set(keys, '{sugar}', to_jsonb(trim_scale((keys ->> 'sugar')::numeric + lv - l3)::text)) end) order by ord) into r from w;
  end if;
  return r;
end $$;
-- 給手機的題目，不含答案
create or replace function public._ex_show(p_kind text, p_paper jsonb) returns jsonb language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(case when p_kind = '果汁' then jsonb_build_object('title', q ->> 'title', 'spec', q ->> 'spec')
    else jsonb_build_object('title', q ->> 'title', 'spec', q ->> 'spec', 'series', q ->> 'series', 'type', _ex_type(q ->> 'series', q #>> '{keys,tea}'), 'sugar', coalesce(q #>> '{keys,sugar}', '') <> '',
      'extras', (select coalesce(jsonb_agg(x -> 0 order by o), '[]') from jsonb_array_elements(coalesce(q #> '{keys,extras}', '[]')) with ordinality e(x, o))) end order by n), '[]')
  from jsonb_array_elements(p_paper) with ordinality z(q, n)
$$;
create or replace function public._ex_row(x exams) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', x.id, 'n', e.name, 'store', x.store, 'kind', x.kind, 'by', coalesce(o.name, x.opened_old), 'at', x.opened_at, 'done', x.submitted_at, 'score', x.score, 'right', x.right_n, 'total', x.total, 'pass', x.pass, 'leaves', x.leaves,
    'state', case when x.voided_at is not null then '取消' when x.submitted_at is not null then '交卷' when x.opened_at < now() - make_interval(mins => case when x.started_at is null then c.open_min else c.max_min end) then '過期' when x.started_at is not null then '作答中' else '待考' end)
  from employees e, exam_cfg c, (select (select name from employees where id = x.opened_by)) o(name) where e.id = x.employee_id and c.kind = x.kind
$$;
-- 現在這個人有沒有考試。過期的一天內還會提醒找幹部重開
create or replace function public._ex_cur(p_employee text) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', x.id, 'kind', x.kind, 'state', r ->> 'state', 'left', greatest(0, ceil(extract(epoch from x.opened_at + make_interval(mins => c.open_min) - now()) / 60)), 'pass', c.pass)
  from exams x join exam_cfg c on c.kind = x.kind, lateral _ex_row(x) r
  where x.employee_id = p_employee and x.voided_at is null and x.submitted_at is null and x.opened_at > now() - interval '1 day' and x.id = (select max(id) from exams where employee_id = p_employee)
$$;

-- 給考的人看的錯題：只有題目和他寫的，不給答案（不然交白卷就能拿到全部答案）
create or replace function public._ex_strip(p jsonb) returns jsonb language sql immutable set search_path = public as $$
  select coalesce(jsonb_agg(w - 'k' order by n), '[]') from jsonb_array_elements(coalesce(p, '[]')) with ordinality z(w, n)
$$;
create or replace function public.exam_my(p_token text) returns json language plpgsql security definer set search_path = public as $$
declare e employees;
begin
  e := _emp_from_token(p_token); if e.id is null then raise exception 'forbidden'; end if;
  return json_build_object('cur', _ex_cur(e.id), 'rec', (select coalesce(jsonb_agg(_ex_row(x) || jsonb_build_object('wrong', _ex_strip(x.wrong)) order by x.submitted_at desc), '[]') from (select * from exams where employee_id = e.id and submitted_at is not null order by submitted_at desc limit 5) x));
end $$;

create or replace function public.exam_open(p_token text, p_employee text, p_kind text, p_again boolean) returns json language plpgsql security definer set search_path = public as $$
declare me employees; w employees; h exams;
begin
  select * into w from employees where id = p_employee for update;
  me := _require_admin(p_token, w.store);
  if w.id is null or w.status <> '在職' or w.system_role = '老闆' or p_kind not in ('果汁','茶譜') then raise exception 'not_found'; end if;
  if me.system_role <> '老闆' then
    if w.id = me.id then raise exception 'self'; end if;
    if w.system_role = '幹部' and not exists (select 1 from reserve_leads where employee_id = w.id) then raise exception 'owner_only'; end if;
  end if;
  select * into h from exams where employee_id = w.id and kind = p_kind and pass order by submitted_at desc limit 1;
  if h.id is not null and not coalesce(p_again, false) then raise exception 'passed'; end if;
  -- 連按或網路重送：2 分鐘內開過同一科就用那一份
  select * into h from exams where employee_id = w.id and kind = p_kind and voided_at is null and submitted_at is null and opened_at > now() - interval '2 minutes' order by id desc limit 1;
  if h.id is null then
    update exams set voided_at = now() where employee_id = w.id and voided_at is null and submitted_at is null;
    insert into exams(employee_id, kind, store, opened_by) values (w.id, p_kind, w.store, me.id) returning * into h;
  end if;
  return _ex_row(h);
end $$;
create or replace function public.exam_cancel(p_token text, p_id bigint) returns json language plpgsql security definer set search_path = public as $$
declare x exams; me employees;
begin
  select * into x from exams where id = p_id for update;
  me := _require_admin(p_token, x.store);
  if x.id is null or x.submitted_at is not null or (x.employee_id = me.id and me.system_role <> '老闆') then raise exception 'not_found'; end if;
  update exams set voided_at = coalesce(voided_at, now()) where id = x.id;
  return json_build_object('ok', true);
end $$;

create or replace function public.exam_start(p_token text, p_id bigint) returns json language plpgsql security definer set search_path = public as $$
declare e employees; x exams;
begin
  e := _emp_from_token(p_token); if e.id is null then raise exception 'forbidden'; end if;
  select * into x from exams where id = p_id and employee_id = e.id for update;
  if x.id is null or x.voided_at is not null or x.submitted_at is not null then raise exception 'not_found'; end if;
  if _ex_row(x) ->> 'state' = '過期' then raise exception 'late'; end if;
  if x.started_at is null then
    update exams set started_at = now(), paper = _ex_paper(kind) where id = x.id returning * into x;
  end if;
  if x.paper is null or jsonb_array_length(x.paper) = 0 then raise exception 'not_ready'; end if;
  return json_build_object('id', x.id, 'kind', x.kind, 'qs', _ex_show(x.kind, x.paper), 'pass', (select pass from exam_cfg where kind = x.kind), 'leaves', x.leaves,
    -- 茶種的按鈕（題庫裡有的全部列出來，不會洩漏答案）
    'types', case when x.kind = '茶譜' then (select jsonb_agg(c order by c) from (select distinct (_ex_one(keys ->> 'tea'))[1] c from exam_bank where kind = '茶譜' and active) z where c <> '水') end);
end $$;
-- 考試中離開 App 幾次
create or replace function public.exam_leave(p_token text, p_id bigint, p_n int) returns json language plpgsql security definer set search_path = public as $$
declare e employees; n int;
begin
  e := _emp_from_token(p_token); if e.id is null then raise exception 'forbidden'; end if;
  update exams set leaves = least(999, greatest(leaves + 1, coalesce(p_n, 0))) where id = p_id and employee_id = e.id and started_at is not null and submitted_at is null and voided_at is null returning leaves into n;
  return json_build_object('n', n);
end $$;

create or replace function public.exam_submit(p_token text, p_id bigint, p_answers jsonb) returns json language plpgsql security definer set search_path = public as $$
declare e employees; x exams; c exam_cfg; w jsonb; ok int; td date := (now() at time zone 'Asia/Taipei')::date;
begin
  e := _emp_from_token(p_token); if e.id is null then raise exception 'forbidden'; end if;
  select * into x from exams where id = p_id and employee_id = e.id for update;
  if x.id is null or x.started_at is null then raise exception 'not_found'; end if;
  if x.submitted_at is null then       -- 已經交過就回原本的成績，不重算
    if x.voided_at is not null then raise exception 'not_found'; end if;
    select * into c from exam_cfg where kind = x.kind;
    if x.opened_at < now() - make_interval(mins => c.max_min + 15) then raise exception 'late'; end if;
    if jsonb_typeof(p_answers) is distinct from 'array' or length(p_answers::text) > 60000 then raise exception 'answer_invalid'; end if;
    with z as (select q, n, coalesce(p_answers -> (n::int - 1), '{}') a from jsonb_array_elements(x.paper) with ordinality t(q, n)), g as (select z.*, _ex_right(x.kind, q, a) r from z)
    select count(*) filter (where r), coalesce(jsonb_agg(jsonb_build_object('t', q ->> 'title', 's', q ->> 'spec', 'k', q -> 'keys', 'a', a) order by n) filter (where not r), '[]') into ok, w from g;
    update exams set submitted_at = now(), answers = p_answers, right_n = ok, total = jsonb_array_length(paper), score = round(ok * 100.0 / jsonb_array_length(paper)), pass = round(ok * 100.0 / jsonb_array_length(paper)) >= c.pass, wrong = w where id = x.id returning * into x;
    if x.pass and x.kind = '果汁' then insert into exam_trials(employee_id, passed_on, due_on) values (e.id, td, td + 30) on conflict (employee_id) do nothing; end if;
  end if;
  return _ex_row(x) || jsonb_build_object('wrong', _ex_strip(x.wrong));
end $$;

-- 幹部看自己店、老闆看兩店：開著的、考過的、每個人考到哪
create or replace function public.exam_board(p_token text) returns json language plpgsql security definer set search_path = public as $$
declare me employees; own boolean; r jsonb;
begin
  me := _require_admin(p_token, null); own := me.system_role = '老闆';
  r := jsonb_build_object(
    'ready', (select jsonb_object_agg(k, exists (select 1 from exam_bank b where b.kind = k and b.active)) from unnest(array['果汁','茶譜']) k),
    'staff', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'n', e.name, 'store', e.store, 'can', own or (e.id <> me.id and (e.system_role is distinct from '幹部' or exists (select 1 from reserve_leads l where l.employee_id = e.id))),
        'juice', (select to_char(max(submitted_at) at time zone 'Asia/Taipei', 'YYYY-MM-DD') from exams x where x.employee_id = e.id and x.kind = '果汁' and x.pass),
        'tea', (select to_char(max(submitted_at) at time zone 'Asia/Taipei', 'YYYY-MM-DD') from exams x where x.employee_id = e.id and x.kind = '茶譜' and x.pass)) order by e.store desc, e.id), '[]')
      from employees e where e.status = '在職' and e.system_role is distinct from '老闆' and (own or e.store = me.store)),
    'open', (select coalesce(jsonb_agg(j order by j -> 'id' desc), '[]') from (select _ex_row(x) j from exams x where x.voided_at is null and x.submitted_at is null and x.opened_at > now() - interval '1 day' and (own or x.store = me.store)) z),
    'rec', (select coalesce(jsonb_agg(_ex_row(x) || jsonb_build_object('wrong', case when x.employee_id = me.id then _ex_strip(x.wrong) else x.wrong end) order by x.submitted_at desc), '[]') from (select * from exams where submitted_at is not null and (own or store = me.store) order by submitted_at desc limit 60) x));
  if own then
    r := r || jsonb_build_object(
      'trial', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'n', e.name, 'store', e.store, 'on', t.passed_on, 'due', t.due_on) order by t.due_on), '[]') from exam_trials t join employees e on e.id = t.employee_id where t.done_at is null and e.status = '在職'),
      -- 茶譜獎金：2026/12/1 以後考過，下個月起發；試用不發
      'bonus', (select coalesce(jsonb_agg(jsonb_build_object('n', e.name, 'store', e.store, 'from', to_char(date_trunc('month', x.at) + interval '1 month', 'YYYY-MM'), 'amt', case when e.grade like '%試用%' then 0 when e.category = '兼職' then 300 else 500 end) order by x.at), '[]')
        from (select employee_id, min(submitted_at at time zone 'Asia/Taipei') at from exams where kind = '茶譜' and pass and submitted_at >= '2026-12-01 00:00+08' group by 1) x join employees e on e.id = x.employee_id where e.status = '在職'));
  end if;
  return r;
end $$;
create or replace function public.exam_trial_done(p_token text, p_employee text) returns json language plpgsql security definer set search_path = public as $$
declare me employees;
begin
  me := _require_owner(p_token);
  update exam_trials set done_at = now(), done_by = me.id where employee_id = p_employee and done_at is null;
  if not found then raise exception 'not_found'; end if;
  return json_build_object('ok', true);
end $$;
revoke all on function public._ex_norm(text), public._ex_eq(text, text), public._ex_one(text), public._ex_type(text, text), public._ex_right(text, jsonb, jsonb), public._ex_paper(text), public._ex_show(text, jsonb), public._ex_row(exams), public._ex_cur(text), public._ex_strip(jsonb) from public, anon, authenticated;
