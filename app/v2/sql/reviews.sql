-- 考核（2027-01-02 第二批）。只新增表和函式，可重複執行。要先跑 home_batch1.sql、receipts.sql。還原：reviews_rollback.sql
-- 誰看得到：老闆全部；幹部只有自己店員工的第 1–10 項原始分數（看不到出勤、老闆改的分數、金額）；
-- 員工（含幹部看自己的）只有自己的，而且要老闆按「談完了」之後才看得到。
-- 一期：上個月 21 號到這個月 20 號，用「YYYY-MM」記（1 月期＝12/21–1/20）。
-- 原本的分數留在 lead_score，老闆改的放 owner_score，不互相蓋掉。改了要重新簽；獎金簽收後整張鎖住。
-- 項目、上限、給分標準是設定，直接放資料庫，不寫在程式庫裡。

create table if not exists public.review_item_def (
  item smallint primary key check (item between 1 and 11),
  name text not null,
  full_cap int not null check (full_cap >= 0),   -- 正職上限
  part_cap int not null check (part_cap >= 0),   -- 兼職上限
  opts int[] not null,
  guide jsonb not null default '{}'::jsonb
);

-- from_old＝從舊檔搬來的（2026 年 10、11 月）：整張只能看，不算待辦，簽名圖和現金簽收留在舊檔
-- 儲備幹部：一般考核由老闆打，不出現在幹部的名單
create table if not exists public.reserve_leads (employee_id text primary key references public.employees(id));

create table if not exists public.reviews (
  id bigint generated always as identity primary key,
  period text not null check (period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  employee_id text not null references public.employees(id),
  kind text not null default '員工' check (kind in ('員工','儲備')),
  store text not null,
  category text not null check (category in ('正職','兼職')),
  lead_id text references public.employees(id),
  lead_word text check (length(lead_word) <= 1000),
  submitted_at timestamptz,
  owner_word text check (length(owner_word) <= 1000),
  pay int check (pay between 0 and 100000),       -- 實發；空的就照分數算
  pay_note text check (length(pay_note) <= 200),
  ver int not null default 1,
  asked_at timestamptz,
  signed_at timestamptz,
  sign_id bigint,
  cash_at timestamptz,
  created_at timestamptz not null default now(),
  from_old boolean not null default false,
  unique (period, employee_id),
  check (signed_at is null or asked_at is not null),
  check (cash_at is null or signed_at is not null)
);
create table if not exists public.review_items (
  review_id bigint not null references public.reviews(id),
  item smallint not null references public.review_item_def(item),
  cap int not null,
  lead_score smallint check (lead_score in (0,20,40,60,80,100)),
  lead_note text check (length(lead_note) <= 1000),
  owner_score smallint check (owner_score in (0,20,40,60,80,100)),
  owner_note text check (length(owner_note) <= 1000),
  primary key (review_id, item)
);
-- 每一次簽名都留著，連同簽的那一刻的內容；分數改過重簽，舊的還在
create table if not exists public.review_signs (
  id bigint generated always as identity primary key,
  review_id bigint not null references public.reviews(id),
  signed_at timestamptz not null default now(),
  place text not null check (place in ('老闆手機','員工App')),
  sign_image text not null,
  content jsonb not null
);
create index if not exists review_signs_r on public.review_signs(review_id);
-- 打分數時要看的紀錄。lead_ok＝幹部也可以看（黑紅榜那種）；不然只有寫的人和老闆看得到。出勤只有老闆看得到
create table if not exists public.staff_records (
  id bigint generated always as identity primary key,
  src_key text unique,
  employee_id text not null references public.employees(id),
  on_date date not null,
  item smallint references public.review_item_def(item),
  good boolean,
  note text not null check (length(note) between 1 and 1000),
  by_id text references public.employees(id),
  lead_ok boolean not null default false
);
create index if not exists staff_records_e on public.staff_records(employee_id, on_date);
alter table public.receipts add column if not exists review_id bigint references public.reviews(id);

do $$ declare t text; begin
  foreach t in array array['review_item_def','reserve_leads','reviews','review_items','review_signs','staff_records'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

create or replace function public._review_locked() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_table_name = 'reviews' then
    if old.cash_at is not null or old.from_old then raise exception 'locked'; end if;
  elsif exists (select 1 from reviews where id = (case when tg_op = 'INSERT' then new.review_id else old.review_id end) and (cash_at is not null or from_old)) then
    raise exception 'locked';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke all on function public._review_locked() from public, anon, authenticated;
create or replace trigger review_locked before update or delete on public.reviews for each row execute function public._review_locked();
create or replace trigger review_items_locked before insert or update or delete on public.review_items for each row execute function public._review_locked();

create or replace function public._rev_from(p text) returns date language plpgsql immutable set search_path = public as $$
begin
  if p is null or p !~ '^20\d\d-(0[1-9]|1[0-2])$' then raise exception 'period_invalid'; end if;
  return ((p || '-21')::date - interval '1 month')::date;
end $$;

-- 這一期要打考核的人
create or replace function public._rev_targets(p_period text, p_store text)
returns table(id text, name text, store text, category text, kind text) language sql stable security definer set search_path = public as $$
  select e.id, e.name, e.store, case when e.category = '正職' then '正職' else '兼職' end, case when r.employee_id is null then '員工' else '儲備' end
  from employees e left join reserve_leads r on r.employee_id = e.id
  where (e.system_role is null or r.employee_id is not null) and e.system_role is distinct from '老闆'
    and (p_store is null or e.store = p_store)
    and (e.status = '在職' or (e.status = '離職' and e.leave_date >= _rev_from(p_period)))
    and coalesce(e.hire_date, '2000-01-01') <= (p_period || '-20')::date
$$;

create or replace function public._rev_open(p_period text, p_employee text)
returns reviews language plpgsql security definer set search_path = public as $$
declare r reviews; t record;
begin
  select * into r from reviews where period = p_period and employee_id = p_employee for update;
  if found then return r; end if;
  if p_period > to_char(now() at time zone 'Asia/Taipei', 'YYYY-MM') then raise exception 'period_invalid'; end if;
  select * into t from _rev_targets(p_period, null) x where x.id = p_employee;
  if not found then raise exception 'not_found'; end if;
  insert into reviews(period, employee_id, kind, store, category) values (p_period, t.id, t.kind, t.store, t.category)
    on conflict (period, employee_id) do nothing;
  select * into r from reviews where period = p_period and employee_id = p_employee for update;
  insert into review_items(review_id, item, cap) select r.id, d.item, case when r.category = '正職' then d.full_cap else d.part_cap end from review_item_def d
    on conflict do nothing;
  return r;
end $$;

create or replace function public._rev_sum(p_id bigint) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'n', count(coalesce(i.owner_score, i.lead_score)),
    'total', case when count(coalesce(i.owner_score, i.lead_score)) = 11 then round(avg(coalesce(i.owner_score, i.lead_score)), 1) end,
    'auto', coalesce(round(sum(i.cap * coalesce(i.owner_score, i.lead_score) / 100.0)), 0),
    'auto0', coalesce(round(sum(i.cap * coalesce(i.lead_score, i.owner_score) / 100.0)), 0),
    'changed', bool_or(i.owner_score is not null and i.lead_score is not null and i.owner_score <> i.lead_score),
    'pay', coalesce((select pay from reviews where id = p_id), round(sum(i.cap * coalesce(i.owner_score, i.lead_score) / 100.0))))
  from review_items i where i.review_id = p_id
$$;

-- 一張完整的考核。老闆和本人看到的一樣，差別只在本人要談完才拿得到
create or replace function public._rev_json(p_id bigint) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', r.id, 'period', r.period, 'employee_id', r.employee_id, 'name', e.name, 'store', r.store, 'category', r.category, 'kind', r.kind,
      'lead', l.name, 'lead_word', r.lead_word, 'word', r.owner_word, 'pay_note', r.pay_note, 'pay_set', r.pay is not null, 'ver', r.ver,
      'submitted_at', r.submitted_at, 'asked_at', r.asked_at, 'signed_at', r.signed_at, 'cash_at', r.cash_at, 'from_old', r.from_old,
      'items', (select jsonb_agg(jsonb_build_object('i', i.item, 'name', d.name, 'cap', i.cap, 'a', i.lead_score, 'b', i.owner_score, 'an', i.lead_note, 'bn', i.owner_note) order by i.item)
        from review_items i join review_item_def d on d.item = i.item where i.review_id = r.id)) || _rev_sum(r.id)
  from reviews r join employees e on e.id = r.employee_id left join employees l on l.id = r.lead_id where r.id = p_id
$$;
revoke all on function public._rev_from(text), public._rev_targets(text, text), public._rev_open(text, text), public._rev_sum(bigint), public._rev_json(bigint) from public, anon, authenticated;

-- ---------- 幹部打分 ----------
create or replace function public.review_lead_load(p_token text, p_store text, p_period text)
returns json language plpgsql security definer set search_path = public as $$
declare e employees; a date;
begin
  e := _require_admin(p_token, p_store); a := _rev_from(p_period);
  if p_store is null then raise exception 'forbidden'; end if;
  return json_build_object(
    'defs', (select json_agg(json_build_object('i', item, 'name', name, 'opts', opts, 'guide', guide) order by item) from review_item_def where item <= 10),
    'people', (select coalesce(json_agg(json_build_object('id', t.id, 'name', t.name, 'sent', r.submitted_at is not null or r.asked_at is not null, 'word', r.lead_word,
        's', (select json_object_agg(i.item, i.lead_score) from review_items i where i.review_id = r.id and i.item <= 10 and i.lead_score is not null),
        'n', (select json_object_agg(i.item, i.lead_note) from review_items i where i.review_id = r.id and i.item <= 10 and i.lead_note is not null)) order by t.id), '[]'::json)
      from _rev_targets(p_period, p_store) t left join reviews r on r.period = p_period and r.employee_id = t.id where t.kind = '員工'),
    'records', (select coalesce(json_agg(json_build_object('e', s.employee_id, 'i', s.item, 'd', s.on_date, 'g', s.good, 't', s.note) order by s.on_date), '[]'::json)
      from staff_records s join _rev_targets(p_period, p_store) t on t.id = s.employee_id and t.kind = '員工'
      where s.on_date between a and (p_period || '-20')::date and s.item is distinct from 11 and (s.lead_ok or s.by_id = e.id)));
end $$;

create or replace function public._rev_lead_open(p_token text, p_period text, p_employee text)
returns reviews language plpgsql security definer set search_path = public as $$
declare e employees; r reviews; v_store text;
begin
  select store into v_store from employees where id = p_employee;
  if v_store is null then raise exception 'forbidden'; end if;
  e := _require_admin(p_token, v_store);
  if exists (select 1 from reserve_leads where employee_id = p_employee) or p_employee = e.id then raise exception 'forbidden'; end if;
  r := _rev_open(p_period, p_employee);
  if r.submitted_at is not null or r.asked_at is not null then raise exception 'locked'; end if;
  update reviews set lead_id = e.id where id = r.id;
  return r;
end $$;
revoke all on function public._rev_lead_open(text, text, text) from public, anon, authenticated;

-- 點一下就存一項，打到一半離開也留著
create or replace function public.review_lead_set(p_token text, p_period text, p_employee text, p_item int, p_score int, p_note text)
returns boolean language plpgsql security definer set search_path = public as $$
declare r reviews;
begin
  r := _rev_lead_open(p_token, p_period, p_employee);
  if p_item is null or p_item not between 1 and 10 or (p_score is not null and not exists (select 1 from review_item_def where item = p_item and p_score = any(opts))) then raise exception 'score_invalid'; end if;
  update review_items set lead_score = p_score, lead_note = nullif(left(trim(p_note), 1000), '') where review_id = r.id and item = p_item;
  return true;
end $$;

create or replace function public.review_lead_submit(p_token text, p_period text, p_employee text, p_word text)
returns boolean language plpgsql security definer set search_path = public as $$
declare r reviews;
begin
  r := _rev_lead_open(p_token, p_period, p_employee);
  if (select count(lead_score) from review_items where review_id = r.id and item <= 10) < 10 then raise exception 'incomplete'; end if;
  update reviews set lead_word = nullif(left(trim(p_word), 1000), ''), submitted_at = now() where id = r.id;
  return true;
end $$;

-- ---------- 老闆 ----------
create or replace function public.review_list(p_token text, p_period text)
returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token); perform _rev_from(p_period);
  return json_build_object(
    'people', (select coalesce(json_agg(x order by x.kind desc, x.store desc, x.id), '[]'::json) from (
      select t.id, t.name, t.store, t.category, t.kind, r.submitted_at is not null as sent, r.asked_at is not null as asked, r.signed_at is not null as signed, r.cash_at is not null as cash, coalesce(r.from_old, false) as from_old,
        (select count(i.lead_score) from review_items i where i.review_id = r.id and i.item <= 10) as n, case when r.id is not null then _rev_sum(r.id) end as sum
      from (select * from _rev_targets(p_period, null)
        union select e.id, e.name, r2.store, r2.category, r2.kind from reviews r2 join employees e on e.id = r2.employee_id
          where r2.period = p_period and not exists (select 1 from _rev_targets(p_period, null) q where q.id = r2.employee_id)) t
      left join reviews r on r.period = p_period and r.employee_id = t.id) x),
    'periods', (select coalesce(json_agg(distinct period), '[]'::json) from reviews));
end $$;

create or replace function public.review_get(p_token text, p_period text, p_employee text)
returns json language plpgsql security definer set search_path = public as $$
declare a date; v bigint; j jsonb;
begin
  perform _require_owner(p_token); a := _rev_from(p_period);
  select id into v from reviews where period = p_period and employee_id = p_employee;
  if v is not null then j := _rev_json(v);
  else
    select jsonb_build_object('id', null, 'period', p_period, 'employee_id', t.id, 'name', t.name, 'store', t.store, 'category', t.category, 'kind', t.kind, 'ver', 0, 'n', 0, 'auto', 0, 'auto0', 0, 'pay', 0,
      'items', (select jsonb_agg(jsonb_build_object('i', d.item, 'name', d.name, 'cap', case when t.category = '正職' then d.full_cap else d.part_cap end, 'a', null, 'b', null) order by d.item) from review_item_def d))
      into j from _rev_targets(p_period, null) t where t.id = p_employee;
    if j is null then raise exception 'not_found'; end if;
  end if;
  return (j || jsonb_build_object(
    'defs', (select jsonb_agg(jsonb_build_object('i', item, 'opts', opts, 'guide', guide) order by item) from review_item_def),
    'records', (select coalesce(jsonb_agg(jsonb_build_object('i', s.item, 'd', s.on_date, 'g', s.good, 't', s.note, 'by', b.name) order by s.on_date), '[]'::jsonb)
      from staff_records s left join employees b on b.id = s.by_id where s.employee_id = p_employee and s.on_date between a and (p_period || '-20')::date),
    'cash', (select coalesce(jsonb_agg(jsonb_build_object('title', c.title, 'amount', c.amount) order by c.id), '[]'::jsonb) from receipts c where c.review_id = v and c.voided_at is null)))::json;
end $$;

-- 存分數、實發、要寫給他的話。p_items：[{i, s, n}]，只放要存的項目；s 跟幹部打的一樣就當沒改
create or replace function public.review_owner_save(p_token text, p_period text, p_employee text, p_ver int, p_items jsonb, p_pay int, p_pay_note text, p_word text)
returns json language plpgsql security definer set search_path = public as $$
declare r reviews; x record; v_before jsonb; v_after jsonb;
begin
  perform _require_owner(p_token); perform _rev_from(p_period);
  r := _rev_open(p_period, p_employee);
  if r.cash_at is not null then raise exception 'locked'; end if;
  if p_ver is distinct from r.ver and not (p_ver = 0 and r.ver = 1) then raise exception 'changed'; end if;
  v_before := _rev_json(r.id);
  for x in select * from jsonb_to_recordset(coalesce(p_items, '[]'::jsonb)) as y(i int, s int, n text) loop
    if x.s is not null and not exists (select 1 from review_item_def where item = x.i and x.s = any(opts)) then raise exception 'score_invalid'; end if;
    update review_items set owner_score = case when x.s is distinct from lead_score then x.s end, owner_note = nullif(left(trim(x.n), 1000), '') where review_id = r.id and item = x.i;
  end loop;
  update reviews set pay = p_pay, pay_note = nullif(left(trim(p_pay_note), 200), ''), owner_word = nullif(left(trim(p_word), 1000), '') where id = r.id;
  v_after := _rev_json(r.id);
  if v_after <> v_before then
    if r.asked_at is not null and (v_after ->> 'total') is null then raise exception 'incomplete'; end if;
    update reviews set ver = ver + 1, signed_at = null, sign_id = null where id = r.id;   -- 簽的內容變了，要重新簽
  end if;
  return review_get(p_token, p_period, p_employee);
end $$;

-- 談完了，請他簽名：這之後本人才看得到
create or replace function public.review_ask(p_token text, p_id bigint, p_ver int)
returns boolean language plpgsql security definer set search_path = public as $$
declare r reviews;
begin
  perform _require_owner(p_token);
  select * into r from reviews where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  if r.ver is distinct from p_ver then raise exception 'changed'; end if;
  if (_rev_sum(r.id) ->> 'total') is null then raise exception 'incomplete'; end if;
  if r.asked_at is null then update reviews set asked_at = now() where id = r.id; end if;
  return true;
end $$;

create or replace function public._rev_sign(p_id bigint, p_ver int, p_place text, p_image text)
returns boolean language plpgsql security definer set search_path = public as $$
declare r reviews; v bigint;
begin
  if p_image is null or p_image !~ '^data:image/png;base64,' or length(p_image) > 400000 then raise exception 'sign_invalid'; end if;
  select * into r from reviews where id = p_id for update;
  if not found or r.asked_at is null then raise exception 'not_found'; end if;
  if r.ver is distinct from p_ver then raise exception 'changed'; end if;
  if r.signed_at is not null then raise exception 'already_signed'; end if;
  insert into review_signs(review_id, place, sign_image, content) values (r.id, p_place, p_image, _rev_json(r.id)) returning id into v;
  update reviews set signed_at = now(), sign_id = v where id = r.id;
  return true;
end $$;
revoke all on function public._rev_sign(bigint, int, text, text) from public, anon, authenticated;

create or replace function public.review_sign_here(p_token text, p_id bigint, p_ver int, p_image text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token);
  return _rev_sign(p_id, p_ver, '老闆手機', p_image);
end $$;

-- 現金獎金簽收：一次開好、簽好，然後整張鎖住。p_rows：[{t, a}]；沒有現金獎金就給空的，不用簽
create or replace function public.review_cash(p_token text, p_id bigint, p_rows jsonb, p_image text)
returns boolean language plpgsql security definer set search_path = public as $$
declare r reviews; x record; n int := 0;
begin
  perform _require_owner(p_token);
  select * into r from reviews where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  if r.cash_at is not null then raise exception 'locked'; end if;
  if r.signed_at is null then raise exception 'not_signed'; end if;
  if jsonb_array_length(coalesce(p_rows, '[]'::jsonb)) > 0 then
    if p_image is null or p_image !~ '^data:image/png;base64,' or length(p_image) > 400000 then raise exception 'sign_invalid'; end if;
    for x in select * from jsonb_to_recordset(p_rows) as y(t text, a int) loop
      n := n + 1;
      if coalesce(x.a, 0) <= 0 or x.a > 1000000 then raise exception 'amount_invalid'; end if;
      if coalesce(trim(x.t), '') = '' or length(trim(x.t)) > 60 then raise exception 'name_required'; end if;
      insert into receipts(client_key, employee_id, kind, title, amount, place, signed_at, sign_image, review_id)
        values ('review-' || r.id || '-' || n, r.employee_id, '獎金', trim(x.t), x.a, '老闆手機', now(), p_image, r.id);
    end loop;
  end if;
  update reviews set cash_at = now() where id = r.id;
  return true;
end $$;

-- ---------- 本人 ----------
create or replace function public.review_my(p_token text)
returns json language plpgsql security definer set search_path = public as $$
declare e employees;
begin
  e := _emp_from_token(p_token);
  if e.id is null then raise exception 'forbidden'; end if;
  return coalesce((select json_agg(_rev_json(r.id) order by r.period desc) from reviews r where r.employee_id = e.id and r.asked_at is not null), '[]'::json);
end $$;

create or replace function public.review_sign(p_token text, p_id bigint, p_ver int, p_image text)
returns boolean language plpgsql security definer set search_path = public as $$
declare e employees;
begin
  e := _emp_from_token(p_token);
  if e.id is null then raise exception 'forbidden'; end if;
  if not exists (select 1 from reviews where id = p_id and employee_id = e.id and asked_at is not null) then raise exception 'not_found'; end if;
  return _rev_sign(p_id, p_ver, '員工App', p_image);
end $$;

create or replace function public.review_image(p_token text, p_id bigint)
returns text language plpgsql security definer set search_path = public as $$
declare e employees; v text;
begin
  e := _emp_from_token(p_token);
  if e.id is null then raise exception 'forbidden'; end if;
  select s.sign_image into v from reviews r join review_signs s on s.id = r.sign_id
    where r.id = p_id and (e.system_role = '老闆' or (r.employee_id = e.id and r.asked_at is not null));
  if not found then raise exception 'not_found'; end if;
  return v;
end $$;
