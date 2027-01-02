-- 公告簽名（2027-01-02 第二批）。只新增表和函式，可重複執行。還原：announcements_rollback.sql
-- 總部公告：大家看同一份（PDF、照片或文字）。薪資福利：每個人一份，員工只拿得到自己的。
-- 員工：自己的公告，簽過的一直可以再看。幹部：另外看得到自己店還沒簽的名字，看不到別人的內容。老闆：全部。
create table if not exists public.announcements (
  id bigint generated always as identity primary key,
  client_key text not null unique,
  kind text not null check (kind in ('總部公告','薪資福利')),
  title text not null check (length(title) between 1 and 80),
  body text check (length(body) <= 20000),
  created_at timestamptz not null default now(),
  closed_at timestamptz,     -- 結束簽名：不再催，內容還看得到
  voided_at timestamptz      -- 發錯了：有人簽過就不能作廢
);
create table if not exists public.announcement_files (
  ann_id bigint not null references public.announcements(id),
  n smallint not null,
  mime text not null check (mime in ('application/pdf','image/jpeg','image/png')),
  data text not null check (length(data) <= 11000000),
  primary key (ann_id, n)
);
create table if not exists public.announcement_people (
  ann_id bigint not null references public.announcements(id),
  employee_id text not null references public.employees(id),
  store text not null,
  own text check (length(own) <= 4000),   -- 薪資福利：這個人自己的內容，一行一項
  signed_at timestamptz,
  sign_image text,
  primary key (ann_id, employee_id),
  check (sign_image is null or signed_at is not null)
);
create index if not exists announcement_people_e on public.announcement_people(employee_id);
do $$ declare t text; begin
  foreach t in array array['announcements','announcement_files','announcement_people'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- 有人簽了，內容就不能再改
create or replace function public._ann_locked() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_table_name = 'announcement_people' then
    if old.signed_at is not null then raise exception 'already_signed'; end if;
  elsif tg_op = 'DELETE' or new.title <> old.title or new.body is distinct from old.body or new.kind <> old.kind then
    if exists (select 1 from announcement_people where ann_id = old.id and signed_at is not null) then raise exception 'already_signed'; end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke all on function public._ann_locked() from public, anon, authenticated;
create or replace trigger ann_people_locked before update or delete on public.announcement_people for each row execute function public._ann_locked();
create or replace trigger ann_locked before update or delete on public.announcements for each row execute function public._ann_locked();

-- p_people：[{id, own}]；p_files：[{mime, data}]，data 是 base64
create or replace function public.ann_create(p_token text, p_key text, p_kind text, p_title text, p_body text, p_files jsonb, p_people jsonb)
returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint; n int;
begin
  perform _require_owner(p_token);
  if coalesce(length(p_key), 0) < 8 then raise exception 'key_invalid'; end if;
  select id into v from announcements where client_key = p_key;
  if found then return v; end if;
  if coalesce(p_kind, '') not in ('總部公告','薪資福利') then raise exception 'invalid_kind'; end if;
  if coalesce(trim(p_title), '') = '' or length(trim(p_title)) > 80 then raise exception 'name_required'; end if;
  n := jsonb_array_length(coalesce(p_people, '[]'::jsonb));
  if n = 0 then raise exception 'people_required'; end if;
  if p_kind = '總部公告' and coalesce(trim(p_body), '') = '' and jsonb_array_length(coalesce(p_files, '[]'::jsonb)) = 0 then raise exception 'body_required'; end if;
  if p_kind = '薪資福利' and exists (select 1 from jsonb_array_elements(p_people) x where coalesce(trim(x ->> 'own'), '') = '') then raise exception 'own_required'; end if;
  if jsonb_array_length(coalesce(p_files, '[]'::jsonb)) > 10 then raise exception 'file_invalid'; end if;
  insert into announcements(client_key, kind, title, body) values (p_key, p_kind, trim(p_title), nullif(trim(p_body), ''))
    on conflict (client_key) do nothing returning id into v;
  if v is null then select id into v from announcements where client_key = p_key; return v; end if;
  insert into announcement_files(ann_id, n, mime, data) select v, o, x ->> 'mime', x ->> 'data' from jsonb_array_elements(coalesce(p_files, '[]'::jsonb)) with ordinality q(x, o);
  insert into announcement_people(ann_id, employee_id, store, own)
    select v, e.id, e.store, case when p_kind = '薪資福利' then trim(x ->> 'own') end from jsonb_array_elements(p_people) x join employees e on e.id = x ->> 'id';
  if (select count(*) from announcement_people where ann_id = v) <> n then raise exception 'not_found'; end if;
  return v;
end $$;

-- 一次拿完公告頁要的。mine＝自己的；shop＝幹部自己店還沒簽的名字；all＝老闆
create or replace function public.ann_load(p_token text)
returns json language plpgsql security definer set search_path = public as $$
declare e employees; r jsonb;
begin
  e := _emp_from_token(p_token);
  if e.id is null then raise exception 'forbidden'; end if;
  r := jsonb_build_object('mine', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'title', a.title, 'at', a.created_at, 'signed_at', p.signed_at, 'closed', a.closed_at is not null) order by a.created_at desc, a.id desc), '[]'::jsonb)
    from announcement_people p join announcements a on a.id = p.ann_id where p.employee_id = e.id and a.voided_at is null and (a.closed_at is null or p.signed_at is not null)));
  if e.system_role = '幹部' then
    r := r || jsonb_build_object('shop', (select coalesce(jsonb_agg(x order by x ->> 'at' desc), '[]'::jsonb) from (
      select jsonb_build_object('id', a.id, 'kind', a.kind, 'title', a.title, 'at', a.created_at, 'no', jsonb_agg(w.name order by w.id)) as x
      from announcements a join announcement_people p on p.ann_id = a.id join employees w on w.id = p.employee_id
      where a.voided_at is null and a.closed_at is null and p.signed_at is null and w.store = e.store and w.status <> '離職' group by a.id) q));
  end if;
  if e.system_role = '老闆' then
    r := r || jsonb_build_object('all', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'title', a.title, 'at', a.created_at, 'closed', a.closed_at is not null,
      'people', (select jsonb_agg(jsonb_build_object('id', w.id, 'name', w.name, 'store', p.store, 'signed_at', p.signed_at, 'left', w.status = '離職') order by p.store desc, w.id)
        from announcement_people p join employees w on w.id = p.employee_id where p.ann_id = a.id)) order by a.created_at desc, a.id desc), '[]'::jsonb)
      from announcements a where a.voided_at is null));
  end if;
  return r::json;
end $$;

-- 打開一則。老闆可以指定看誰的那一份；其他人只拿得到自己的
create or replace function public.ann_open(p_token text, p_id bigint, p_employee text)
returns json language plpgsql security definer set search_path = public as $$
declare e employees; a announcements; p announcement_people; v_id text;
begin
  e := _emp_from_token(p_token);
  if e.id is null then raise exception 'forbidden'; end if;
  v_id := case when e.system_role = '老闆' then p_employee else e.id end;
  select * into a from announcements where id = p_id and voided_at is null;
  if not found then raise exception 'not_found'; end if;
  select * into p from announcement_people where ann_id = p_id and employee_id = v_id;
  if not found and e.system_role is distinct from '老闆' then raise exception 'not_found'; end if;
  return json_build_object('id', a.id, 'kind', a.kind, 'title', a.title, 'at', a.created_at, 'closed', a.closed_at is not null, 'body', a.body,
    'files', (select count(*) from announcement_files f where f.ann_id = a.id),
    'name', (select name from employees where id = p.employee_id), 'own', p.own, 'signed_at', p.signed_at, 'image', p.sign_image);
end $$;

create or replace function public.ann_file(p_token text, p_id bigint, p_n int)
returns json language plpgsql security definer set search_path = public as $$
declare e employees; f announcement_files;
begin
  e := _emp_from_token(p_token);
  if e.id is null then raise exception 'forbidden'; end if;
  select f1.* into f from announcement_files f1 join announcements a on a.id = f1.ann_id
    where f1.ann_id = p_id and f1.n = p_n and a.voided_at is null
      and (e.system_role = '老闆' or exists (select 1 from announcement_people p where p.ann_id = p_id and p.employee_id = e.id));
  if not found then raise exception 'not_found'; end if;
  return json_build_object('mime', f.mime, 'data', f.data);
end $$;

create or replace function public.ann_sign(p_token text, p_id bigint, p_image text)
returns boolean language plpgsql security definer set search_path = public as $$
declare e employees; p announcement_people;
begin
  e := _emp_from_token(p_token);
  if e.id is null then raise exception 'forbidden'; end if;
  if p_image is null or p_image !~ '^data:image/png;base64,' or length(p_image) > 400000 then raise exception 'sign_invalid'; end if;
  select q.* into p from announcement_people q join announcements a on a.id = q.ann_id
    where q.ann_id = p_id and q.employee_id = e.id and a.voided_at is null and a.closed_at is null for update of q;
  if not found then raise exception 'not_found'; end if;
  if p.signed_at is not null then raise exception 'already_signed'; end if;
  update announcement_people set signed_at = now(), sign_image = p_image where ann_id = p_id and employee_id = e.id;
  return true;
end $$;

-- p_act：close 結束簽名、open 重新開放、void 作廢（沒有人簽過才可以）
create or replace function public.ann_set(p_token text, p_id bigint, p_act text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token);
  perform 1 from announcements where id = p_id and voided_at is null for update;
  if not found then raise exception 'not_found'; end if;
  if p_act = 'close' then update announcements set closed_at = now() where id = p_id;
  elsif p_act = 'open' then update announcements set closed_at = null where id = p_id;
  elsif p_act = 'void' then
    if exists (select 1 from announcement_people where ann_id = p_id and signed_at is not null) then raise exception 'already_signed'; end if;
    update announcements set voided_at = now() where id = p_id;
  else raise exception 'invalid_act'; end if;
  return true;
end $$;
