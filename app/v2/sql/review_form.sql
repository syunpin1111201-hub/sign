-- 面談表（2027-01-02）：老闆點員工，看到的是跟舊版一樣的正式考核表，在老闆手機上簽。可重複執行，要先跑 reviews.sql。還原：review_form_rollback.sql
-- 這一份跑完之後：一般員工和儲備自己的 App 看不到考核、收不到提醒，資料庫也不給（review_my、review_sign、review_ask 關掉，簽名圖只給老闆）。
-- 幹部考核（lead_rev_*）不受影響，維持原樣。
-- 表的版面（正職、兼職各一張）是公司文件，只放在資料庫 review_form，不寫在程式庫裡；版面裡的 {{…}} 由畫面填進去。

create table if not exists public.review_form (
  category text primary key check (category in ('正職','兼職')),
  html text not null,
  opts jsonb not null default '{}'::jsonb      -- 印在表上的門檻（考核獎金多少以下不發杯數獎金…）
);
alter table public.review_form enable row level security;
revoke all on public.review_form from anon, authenticated;

alter table public.reviews add column if not exists facts jsonb;        -- 簽名那一刻的到職、等級、薪資，之後員工資料變了也不跟著變
alter table public.reviews add column if not exists cash_draft jsonb;   -- 還沒簽收的現金獎金 [{t, a}]

-- 表上的到職、轉正、等級、底薪、下次升等。用員工資料推回那一期當時的等級：升等日還沒到，就是前一個等級
create or replace function public._rev_facts(p_employee text, p_period text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare e employees; d_end date; v_cat text; lv int; lv0 int; nr date; reg date; g text; sal numeric; nxt numeric; up boolean;
begin
  select * into e from employees where id = p_employee;
  if e.id is null then return '{}'::jsonb; end if;
  d_end := (p_period || '-20')::date;
  v_cat := case when e.category = '正職' then '正職' else '兼職' end;
  reg := e.regular_date; nr := e.next_raise_date;
  lv0 := case when e.grade like '%試用' then 0 else nullif(regexp_replace(coalesce(e.grade, ''), '\D', '', 'g'), '')::int end;
  lv := lv0;
  while lv > 0 and nr is not null and (nr - interval '1 year')::date > d_end loop nr := (nr - interval '1 year')::date; lv := lv - 1; end loop;
  if reg > d_end then reg := null; lv := case when lv is not null then 0 end; nr := null; end if;
  if lv = 0 then reg := null; nr := null; end if;
  g := case when lv is null then null when lv = 0 then v_cat || '試用' else v_cat || lv || '等' end;
  sal := case when lv = lv0 then e.current_salary else (select coalesce(s.monthly, s.hourly) from grade_salary s where s.grade = g) end;
  if p_period < '2026-12' then sal := null; end if;   -- 2026/12/1 調薪前的底薪沒有放進來，空白比寫錯好
  up := sal is not null and lv > 0 and nr = ((p_period || '-01')::date + interval '1 month')::date;
  if up then select coalesce(s.monthly, s.hourly) into nxt from grade_salary s where s.grade = v_cat || (lv + 1) || '等'; end if;
  return jsonb_build_object('code', e.id, 'hire', e.hire_date, 'reg', reg, 'lv', lv, 'next', nr, 'pay', sal, 'up', nxt);
end $$;
revoke all on function public._rev_facts(text, text) from public, anon, authenticated;

-- 老闆打開一個人：考核、表的版面、表上的員工資料、還沒簽收的現金獎金
create or replace function public.review_get(p_token text, p_period text, p_employee text)
returns json language plpgsql security definer set search_path = public as $$
declare v bigint; j jsonb; r reviews;
begin
  perform _require_owner(p_token); perform _rev_from(p_period);
  select * into r from reviews where period = p_period and employee_id = p_employee; v := r.id;
  if v is not null then j := _rev_json(v);
  else
    select jsonb_build_object('id', null, 'period', p_period, 'employee_id', t.id, 'name', t.name, 'store', t.store, 'category', t.category, 'kind', t.kind, 'ver', 0, 'n', 0, 'auto', 0, 'auto0', 0, 'pay', 0,
      'items', (select jsonb_agg(jsonb_build_object('i', d.item, 'name', d.name, 'cap', case when t.category = '正職' then d.full_cap else d.part_cap end, 'a', null, 'b', null) order by d.item) from review_item_def d))
      into j from _rev_targets(p_period, null) t where t.id = p_employee;
    if j is null then raise exception 'not_found'; end if;
  end if;
  return (j || jsonb_build_object(
    'defs', (select jsonb_agg(jsonb_build_object('i', item, 'opts', opts, 'guide', guide) order by item) from review_item_def),
    'rec_at', (select last_at from record_link),
    'records', _rec_json(p_period, p_employee, null),
    'form', (select jsonb_build_object('html', f.html, 'opts', f.opts) from review_form f where f.category = j ->> 'category'),
    'facts', coalesce(r.facts, _rev_facts(p_employee, p_period)),
    'img', (select s.sign_image from review_signs s where s.id = r.sign_id),
    'cash_img', (select c.sign_image from receipts c where c.review_id = v and c.voided_at is null order by c.id limit 1),
    'cash_draft', r.cash_draft,
    'cash', (select coalesce(jsonb_agg(jsonb_build_object('title', c.title, 'amount', c.amount) order by c.id), '[]'::jsonb) from receipts c where c.review_id = v and c.voided_at is null)))::json;
end $$;

-- 在老闆手機上簽。不用先「送給他」，簽的時候才算談過；簽的內容連同當時的員工資料一起留著
create or replace function public._rev_sign(p_id bigint, p_ver int, p_place text, p_image text)
returns boolean language plpgsql security definer set search_path = public as $$
declare r reviews; v bigint; f jsonb;
begin
  if p_place is distinct from '老闆手機' then raise exception 'forbidden'; end if;
  if p_image is null or p_image !~ '^data:image/png;base64,' or length(p_image) > 400000 then raise exception 'sign_invalid'; end if;
  select * into r from reviews where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  if r.ver is distinct from p_ver then raise exception 'changed'; end if;
  if r.signed_at is not null then raise exception 'already_signed'; end if;
  if (_rev_sum(r.id) ->> 'total') is null then raise exception 'incomplete'; end if;
  f := _rev_facts(r.employee_id, r.period);
  insert into review_signs(review_id, place, sign_image, content) values (r.id, p_place, p_image, _rev_json(r.id) || jsonb_build_object('facts', f)) returning id into v;
  update reviews set asked_at = coalesce(asked_at, now()), signed_at = now(), sign_id = v, facts = f where id = r.id;
  return true;
end $$;
revoke all on function public._rev_sign(bigint, int, text, text) from public, anon, authenticated;

-- 改分數、實發、評語：內容變了就清掉簽名，凍結的員工資料也一起放掉，重簽時再記
create or replace function public._rev_unfreeze() returns trigger language plpgsql set search_path = public as $$
begin if old.signed_at is not null and new.signed_at is null then new.facts := null; end if; return new; end $$;
revoke all on function public._rev_unfreeze() from public, anon, authenticated;
create or replace trigger review_unfreeze before update on public.reviews for each row execute function public._rev_unfreeze();

-- 先把現金獎金的金額存起來，還沒簽收之前都能改。p_rows：[{t, a}]
create or replace function public.review_cash_set(p_token text, p_id bigint, p_rows jsonb)
returns boolean language plpgsql security definer set search_path = public as $$
declare r reviews; x record; o jsonb := '[]'::jsonb;
begin
  perform _require_owner(p_token);
  select * into r from reviews where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  if r.cash_at is not null or r.from_old then raise exception 'locked'; end if;
  if jsonb_typeof(coalesce(p_rows, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_rows, '[]'::jsonb)) > 20 then raise exception 'amount_invalid'; end if;
  for x in select * from jsonb_to_recordset(coalesce(p_rows, '[]'::jsonb)) as y(t text, a int) loop
    if coalesce(x.a, 0) <= 0 or x.a > 1000000 then raise exception 'amount_invalid'; end if;
    if coalesce(trim(x.t), '') = '' or length(trim(x.t)) > 60 then raise exception 'name_required'; end if;
    o := o || jsonb_build_array(jsonb_build_object('t', trim(x.t), 'a', x.a));
  end loop;
  update reviews set cash_draft = o where id = r.id;
  return true;
end $$;

-- 簽名圖：只有老闆
create or replace function public.review_image(p_token text, p_id bigint)
returns text language plpgsql security definer set search_path = public as $$
declare v text;
begin
  perform _require_owner(p_token);
  select s.sign_image into v from reviews r join review_signs s on s.id = r.sign_id where r.id = p_id;
  if not found then raise exception 'not_found'; end if;
  return v;
end $$;

-- 員工端的考核關掉：函式留著但一律不給，也不開放呼叫
create or replace function public.review_my(p_token text) returns json language plpgsql security definer set search_path = public as $$ begin raise exception 'forbidden'; end $$;
create or replace function public.review_sign(p_token text, p_id bigint, p_ver int, p_image text) returns boolean language plpgsql security definer set search_path = public as $$ begin raise exception 'forbidden'; end $$;
create or replace function public.review_ask(p_token text, p_id bigint, p_ver int) returns boolean language plpgsql security definer set search_path = public as $$ begin raise exception 'forbidden'; end $$;
revoke all on function public.review_my(text), public.review_sign(text, bigint, int, text), public.review_ask(text, bigint, int) from public, anon, authenticated;
