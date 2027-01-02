-- 簽收單（薪資、獎金、補助）。借支照原本的借支簽名流程，不在這張表。可以重複執行。
-- place：'員工App'＝員工在自己的 App 簽；'老闆手機'＝當面在老闆手機簽，員工 App 完全看不到（簽前簽後都一樣）。
-- 薪資一律員工App。還沒簽可以改 place 或作廢；簽了就鎖住，金額不能改，要改就另開一張重簽。
create table if not exists public.receipts (
  id bigint generated always as identity primary key,
  client_key text not null unique,
  employee_id text not null references public.employees(id),
  kind text not null check (kind in ('薪資','獎金','補助')),
  title text not null check (length(title) between 1 and 60),
  amount int not null check (amount > 0 and amount <= 1000000),
  place text not null check (place in ('老闆手機','員工App')),
  note text check (length(note) <= 200),
  created_at timestamptz not null default now(),
  signed_at timestamptz,
  sign_image text,
  voided_at timestamptz,
  replaces bigint references public.receipts(id),   -- 金額改了重簽：指到舊的那張，舊的照樣留著
  check (kind <> '薪資' or place = '員工App'),
  check ((signed_at is null) = (sign_image is null)),
  check (signed_at is null or voided_at is null)
);
create index if not exists receipts_emp on public.receipts(employee_id, created_at desc);
create unique index if not exists receipts_replaces on public.receipts(replaces) where voided_at is null;
alter table public.receipts enable row level security;
revoke all on public.receipts from anon, authenticated;

create or replace function public._receipt_locked() returns trigger language plpgsql set search_path = public as $$
begin
  if old.signed_at is not null then raise exception 'already_signed'; end if;
  if tg_op = 'DELETE' then return old; end if;
  if new.amount <> old.amount or new.employee_id <> old.employee_id or new.kind <> old.kind or new.title <> old.title or new.replaces is distinct from old.replaces then
    raise exception 'receipt_locked';
  end if;
  return new;
end $$;
revoke all on function public._receipt_locked() from public, anon, authenticated;
create or replace trigger receipt_locked before update or delete on public.receipts for each row execute function public._receipt_locked();

create or replace function public.receipt_create(p_token text, p_key text, p_employee text, p_kind text, p_title text, p_amount int, p_place text, p_note text, p_replaces bigint default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint; o receipts;
begin
  perform _require_owner(p_token);
  if coalesce(length(p_key), 0) < 8 then raise exception 'key_invalid'; end if;
  select id into v from receipts where client_key = p_key;
  if found then return v; end if;
  if coalesce(p_kind, '') not in ('薪資','獎金','補助') then raise exception 'invalid_kind'; end if;
  if coalesce(p_amount, 0) <= 0 or p_amount > 1000000 then raise exception 'amount_invalid'; end if;
  if coalesce(trim(p_title), '') = '' or length(trim(p_title)) > 60 then raise exception 'name_required'; end if;
  if not exists (select 1 from employees where id = p_employee) then raise exception 'not_found'; end if;
  if p_replaces is not null then
    select * into o from receipts where id = p_replaces for update;
    if not found or o.signed_at is null or o.employee_id <> p_employee or o.kind <> p_kind then raise exception 'replace_invalid'; end if;
    if exists (select 1 from receipts where replaces = p_replaces and voided_at is null) then raise exception 'already_replaced'; end if;
  end if;
  insert into receipts(client_key, employee_id, kind, title, amount, place, note, replaces)
  values (p_key, p_employee, p_kind, trim(p_title), p_amount,
    case when p_kind = '薪資' or p_place = '員工App' then '員工App' else '老闆手機' end, nullif(left(trim(p_note), 200), ''), p_replaces)
  on conflict (client_key) do nothing returning id into v;
  if v is null then select id into v from receipts where client_key = p_key; end if;
  return v;
end $$;

create or replace function public.receipt_set_place(p_token text, p_id bigint, p_place text)
returns boolean language plpgsql security definer set search_path = public as $$
declare r receipts;
begin
  perform _require_owner(p_token);
  if coalesce(p_place, '') not in ('老闆手機','員工App') then raise exception 'place_invalid'; end if;
  select * into r from receipts where id = p_id and voided_at is null for update;
  if not found then raise exception 'not_found'; end if;
  if r.signed_at is not null then raise exception 'already_signed'; end if;
  if r.kind = '薪資' and p_place <> '員工App' then raise exception 'place_invalid'; end if;
  update receipts set place = p_place where id = p_id;
  return true;
end $$;

create or replace function public.receipt_void(p_token text, p_id bigint)
returns boolean language plpgsql security definer set search_path = public as $$
declare r receipts;
begin
  perform _require_owner(p_token);
  select * into r from receipts where id = p_id and voided_at is null for update;
  if not found then raise exception 'not_found'; end if;
  if r.signed_at is not null then raise exception 'already_signed'; end if;
  update receipts set voided_at = now() where id = p_id;
  return true;
end $$;

-- 老闆：全部；p_employee 有填就只看一個人，p_open = true 只看還沒簽的
create or replace function public.receipt_list(p_token text, p_employee text, p_open boolean)
returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token);
  return coalesce((select json_agg(x order by x.created_at desc, x.id desc) from (
    select r.id, r.employee_id, e.name, e.store, r.kind, r.title, r.amount, r.place, r.note, r.created_at, r.signed_at, r.replaces,
      (select n.id from receipts n where n.replaces = r.id and n.voided_at is null) as replaced_by
    from receipts r join employees e on e.id = r.employee_id
    where r.voided_at is null and (p_employee is null or r.employee_id = p_employee) and (not coalesce(p_open, false) or r.signed_at is null)
  ) x), '[]'::json);
end $$;

-- 員工、幹部：只有自己的，而且只有推到員工App 的
create or replace function public.receipt_my(p_token text)
returns json language plpgsql security definer set search_path = public as $$
declare e employees;
begin
  e := _emp_from_token(p_token);
  if e.id is null then raise exception 'forbidden'; end if;
  return coalesce((select json_agg(x order by x.created_at desc, x.id desc) from (
    select r.id, r.kind, r.title, r.amount, r.note, r.created_at, r.signed_at,
      exists (select 1 from receipts n where n.replaces = r.id and n.voided_at is null and n.place = '員工App') as replaced
    from receipts r
    where r.employee_id = e.id and r.place = '員工App' and r.voided_at is null
  ) x), '[]'::json);
end $$;

-- 一次簽完好幾張：全部都要符合條件，有一張不符合就整批不簽
create or replace function public._receipt_sign(p_employee text, p_place text, p_ids bigint[], p_image text)
returns json language plpgsql security definer set search_path = public as $$
declare v int; v_ids bigint[];
begin
  if p_image is null or p_image !~ '^data:image/png;base64,' or length(p_image) > 400000 then raise exception 'sign_invalid'; end if;
  select array_agg(distinct i) into v_ids from unnest(p_ids) i where i is not null;
  if v_ids is null or cardinality(v_ids) > 30 then raise exception 'not_found'; end if;
  perform 1 from receipts where id = any(v_ids) order by id for update;
  select count(*) into v from receipts where id = any(v_ids) and employee_id = p_employee and place = p_place and voided_at is null and signed_at is null;
  if v <> cardinality(v_ids) then raise exception 'not_found'; end if;
  update receipts set signed_at = now(), sign_image = p_image where id = any(v_ids);
  return json_build_object('ok', true, 'n', v, 'at', to_char(now() at time zone 'Asia/Taipei', 'YYYY-MM-DD HH24:MI'));
end $$;
revoke all on function public._receipt_sign(text, text, bigint[], text) from public, anon, authenticated;

create or replace function public.receipt_sign(p_token text, p_ids bigint[], p_image text)
returns json language plpgsql security definer set search_path = public as $$
declare e employees;
begin
  e := _emp_from_token(p_token);
  if e.id is null then raise exception 'forbidden'; end if;
  return _receipt_sign(e.id, '員工App', p_ids, p_image);
end $$;

create or replace function public.receipt_sign_here(p_token text, p_employee text, p_ids bigint[], p_image text)
returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token);
  return _receipt_sign(p_employee, '老闆手機', p_ids, p_image);
end $$;

-- 看簽名圖：老闆全部；員工只有自己 App 裡的
create or replace function public.receipt_image(p_token text, p_id bigint)
returns text language plpgsql security definer set search_path = public as $$
declare e employees; r receipts; v_owner boolean := true;
begin
  begin perform _require_owner(p_token); exception when others then v_owner := false; end;
  if not v_owner then
    e := _emp_from_token(p_token);
    if e.id is null then raise exception 'forbidden'; end if;
  end if;
  select * into r from receipts where id = p_id and voided_at is null and (v_owner or (employee_id = e.id and place = '員工App'));
  if not found then raise exception 'not_found'; end if;
  return r.sign_image;
end $$;
