-- 打考核時看的員工紀錄（2027-01-02）：每日回報、週報裡寫員工的部分。只新增，可重複執行。要先跑 reviews.sql。還原：staff_records_rollback.sql
-- 來源是「幹部機器人-員工表現追蹤」兩店的工作表現紀錄，只讀不改。老闆全部看得到，幹部只看得到自己店員工的、看不到出勤；員工看不到。
-- 名字要完全一樣才算對到（打錯字的寫法放在 record_alias，內容只放資料庫）。對不到人、沒有日期的不猜，記在 record_miss 給老闆看。
alter table public.staff_records add column if not exists src text check (src in ('每日回報','週報','紅榜','黑榜','盤點'));
alter table public.staff_records add column if not exists by_name text check (length(by_name) <= 20);
alter table public.staff_records add column if not exists grp text check (length(grp) <= 60);   -- 同一件事的合併標題
alter table public.staff_records add column if not exists gone_at timestamptz;                   -- 來源已經收回或改掉的
create table if not exists public.record_alias (nick text primary key check (length(nick) between 1 and 20), name text not null);
create table if not exists public.record_miss (
  src_key text primary key, on_text text, store text, name text, by_name text,
  why text not null check (why in ('對不到人','沒有日期')), found_at timestamptz not null default now()
);
-- 自動更新：班表發布那支 Apps Script 每 10 分鐘讀一次舊檔案，用專用金鑰送進來。這把金鑰只能寫這一種紀錄，讀不到任何資料
create table if not exists public.record_link (
  one boolean primary key default true check (one),
  key_hash text check (key_hash ~ '^[0-9a-f]{64}$'), linked_at timestamptz, last_at timestamptz, last_error text
);
do $$ declare t text; begin
  foreach t in array array['record_alias','record_miss','record_link'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- p_rows：[[日期, 門市, 姓名, 項目, 狀況, 內容, 回報人], …]，p_from 這天以後要給完整的。少掉的當作來源已經收回
create or replace function public._records_put(p_from date, p_rows jsonb) returns json language plpgsql security definer set search_path = public as $$
declare had int; n int; m int; ins int; g int;
begin
  if p_from is null or p_from < '2026-12-21' or jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 5000 then raise exception 'date_invalid'; end if;
  create temp table _rp on commit drop as
    with raw as (select ord, btrim(coalesce(r ->> 0, '')) d, btrim(coalesce(r ->> 1, '')) s, btrim(coalesce(r ->> 2, '')) nm, btrim(coalesce(r ->> 3, '')) it, btrim(coalesce(r ->> 4, '')) st, btrim(coalesce(r ->> 5, '')) t, btrim(coalesce(r ->> 6, '')) b
      from jsonb_array_elements(p_rows) with ordinality x(r, ord)),
    k as (select *, md5(concat_ws('|', d, s, nm, it, st, t, b)) h, case when d ~ '^20\d\d/(1[0-2]|0?[1-9])/(3[01]|[12]\d|0?[1-9])$' then to_date(d, 'YYYY/MM/DD') end dt, btrim(regexp_replace(b, '[（(]週報[)）]', '')) b1 from raw where t <> '' and nm <> ''),
    a as (select k.*, k.h || '-' || row_number() over (partition by h order by ord) key, coalesce(an.name, k.nm) n1, coalesce(ab.name, k.b1) b2 from k left join record_alias an on an.nick = k.nm left join record_alias ab on ab.nick = k.b1)
    select a.*, e.id eid, w.id wid, case when b ~ '週報' then '週報' else '每日回報' end src,
      case when it in ('產品維持') and t ~ '盤點' then 3 when it in ('櫃台','櫃檯') then 7 when it = '調飲' then 8 when it = '煮茶' then 9 else (select d2.item from review_item_def d2 where d2.name = it) end item
    from a left join lateral (select min(x.id) id from employees x where x.name = a.n1 and x.system_role is distinct from '老闆' having count(*) = 1) e on true
      left join lateral (select min(x.id) id from employees x where x.name = a.b2 having count(*) = 1) w on true
    where a.dt is null or a.dt >= p_from;
  select count(*) into had from staff_records where src in ('每日回報','週報') and src_key like 'rec-%' and gone_at is null and on_date >= p_from;
  select count(*) into n from _rp where eid is not null and dt is not null;
  if n * 2 < had then raise exception 'too_few'; end if;
  insert into staff_records(src_key, employee_id, on_date, item, good, note, by_id, by_name, lead_ok, src)
    select 'rec-' || key, eid, dt, item, case st when '優良' then true when '待改善' then false end, left(t, 1000), wid, left(b2, 20), true, src from _rp where eid is not null and dt is not null order by ord
    on conflict (src_key) do update set gone_at = null where staff_records.gone_at is not null;
  get diagnostics ins = row_count;
  update staff_records r set gone_at = now() where r.src in ('每日回報','週報') and r.src_key like 'rec-%' and r.gone_at is null and r.on_date >= p_from
    and not exists (select 1 from _rp where 'rec-' || key = r.src_key and eid is not null and dt is not null);
  get diagnostics g = row_count;
  delete from record_miss x where not exists (select 1 from _rp where key = x.src_key and (eid is null or dt is null));
  insert into record_miss(src_key, on_text, store, name, by_name, why) select key, left(d, 20), left(s, 20), left(nm, 20), left(b2, 20), case when dt is null then '沒有日期' else '對不到人' end from _rp where eid is null or dt is null on conflict do nothing;
  select count(*) into m from record_miss;
  insert into record_link(one, last_at) values (true, now()) on conflict (one) do update set last_at = now(), last_error = null;
  return json_build_object('all', n, 'changed', ins, 'gone', g, 'miss', m);
end $$;
revoke all on function public._records_put(date, jsonb) from public, anon, authenticated;

create or replace function public.record_key_set(p_token text, p_hash text) returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token);
  if p_hash is not null and p_hash !~ '^[0-9a-f]{64}$' then raise exception 'key_invalid'; end if;
  insert into record_link(one, key_hash, linked_at) values (true, p_hash, now()) on conflict (one) do update set key_hash = excluded.key_hash, linked_at = now();
  return json_build_object('ok', true);
end $$;

create or replace function public.record_sync(p_key text, p_from date, p_rows jsonb, p_error text default null) returns json language plpgsql security definer set search_path = public, extensions as $$
begin
  if p_key is null or length(p_key) < 32 or not exists (select 1 from record_link where key_hash = encode(extensions.digest(p_key, 'sha256'), 'hex')) then raise exception 'forbidden'; end if;
  if p_error is not null then update record_link set last_error = left(p_error, 200) where one; return json_build_object('ok', true); end if;
  return _records_put(p_from, p_rows);
end $$;

-- 一個人這一期的紀錄。p_lead＝幹部看的，不含出勤
create or replace function public._rec_json(p_period text, p_employee text, p_lead text) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('e', s.employee_id, 'i', s.item, 'd', s.on_date, 'g', s.good, 't', s.note, 'by', coalesce(b.name, s.by_name), 'src', s.src, 'x', s.grp) order by s.on_date, s.id), '[]'::jsonb)
  from staff_records s left join employees b on b.id = s.by_id
  where s.employee_id = p_employee and s.gone_at is null and s.on_date between _rev_from(p_period) and (p_period || '-20')::date
    and (p_lead is null or s.item is distinct from 11 and (s.lead_ok or s.by_id = p_lead))
$$;
revoke all on function public._rec_json(text, text, text) from public, anon, authenticated;
