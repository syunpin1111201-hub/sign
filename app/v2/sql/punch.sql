-- 第六批之三（2027-01-03）：打卡補正。可重複執行。還原：batch6_rollback.sql
-- 老闆貼核對考勤的公告，只有名單上的人首頁看得到；自己送完風行申覆按「已送出」。老闆看誰還沒送。
create table if not exists public.punch_fixes (
  id bigint generated always as identity primary key, batch text not null, title text, due date not null,
  employee_id text not null references public.employees(id), txt text not null check (length(txt) between 1 and 200),
  at timestamptz not null default now(), done_at timestamptz, voided_at timestamptz
);
create index if not exists punch_fixes_e on public.punch_fixes(employee_id) where done_at is null and voided_at is null;
alter table public.punch_fixes enable row level security; revoke all on public.punch_fixes from anon, authenticated;
-- p_rows：[{n 名字, t 內容}]。p_save=false 只回報對到誰
create or replace function public.punch_post(p_token text, p_title text, p_due date, p_rows jsonb, p_save boolean default false) returns json language plpgsql security definer set search_path = public as $$
declare b text := to_char(now() at time zone 'Asia/Taipei', 'YYYYMMDDHH24MISS'); r jsonb; bad int;
begin
  perform _require_owner(p_token);
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 200 then raise exception 'bad_field'; end if;
  if p_due is null or p_due < (now() at time zone 'Asia/Taipei')::date or p_due > current_date + 60 then raise exception 'date_invalid'; end if;
  create temp table _pp on commit drop as select o, btrim(x ->> 'n') n, left(btrim(x ->> 't'), 200) t, (select case when count(*) = 1 then min(e.id) end from employees e where e.name = btrim(x ->> 'n') and e.status in ('在職','留職停薪') and e.system_role is distinct from '老闆') id from jsonb_array_elements(p_rows) with ordinality z(x, o) where btrim(coalesce(x ->> 't', '')) <> '';
  select count(*) filter (where id is null), coalesce(jsonb_agg(jsonb_build_object('n', n, 't', t, 's', (select store from employees where employees.id = _pp.id)) order by o), '[]'::jsonb) into bad, r from _pp;
  if p_save then
    if not exists (select 1 from _pp where id is not null) then raise exception 'nothing'; end if;
    -- 同一份公告貼兩次：還沒送的先換成新的
    update punch_fixes p set voided_at = now() from _pp where p.employee_id = _pp.id and p.txt = _pp.t and p.due = p_due and p.done_at is null and p.voided_at is null;
    insert into punch_fixes(batch, title, due, employee_id, txt) select b, nullif(left(btrim(p_title), 60), ''), p_due, id, t from _pp where id is not null order by o;
  end if;
  return json_build_object('rows', r, 'saved', case when p_save then (select count(*) from _pp where id is not null) else 0 end, 'people', (select count(distinct id) from _pp));
end $$;
create or replace function public.punch_board(p_token text) returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token);
  return (select coalesce(json_agg(json_build_object('b', q.batch, 'title', q.title, 'due', q.due, 'at', q.at, 'rows', q.rows) order by q.batch desc), '[]'::json) from (
    select p.batch, max(p.title) title, max(p.due) due, min(p.at) at, json_agg(json_build_object('id', p.id, 'n', e.name, 's', e.store, 't', p.txt, 'done', p.done_at) order by p.done_at is not null, e.store, e.name, p.id) rows
      from punch_fixes p join employees e on e.id = p.employee_id where p.voided_at is null and p.at > now() - interval '60 days' group by p.batch order by p.batch desc limit 4) q);
end $$;
create or replace function public.punch_void(p_token text, p_id bigint) returns boolean language plpgsql security definer set search_path = public as $$
begin perform _require_owner(p_token); update punch_fixes set voided_at = now() where id = p_id and voided_at is null; if not found then raise exception 'not_found'; end if; return true; end $$;
create or replace function public._punch_my(p_id text) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('b', q.batch, 'title', q.title, 'due', q.due, 'L', q.l) order by q.due, q.batch), '[]'::jsonb) from (select batch, max(title) title, max(due) due, jsonb_agg(txt order by id) l from punch_fixes where employee_id = p_id and done_at is null and voided_at is null and at > now() - interval '40 days' group by batch) q $$;
create or replace function public.punch_done(p_token text, p_batch text) returns json language plpgsql security definer set search_path = public as $$
declare e employees;
begin
  e := _emp_from_token(p_token); if e.id is null then raise exception 'forbidden'; end if;
  update punch_fixes set done_at = now() where employee_id = e.id and batch = p_batch and done_at is null and voided_at is null; if not found then raise exception 'not_found'; end if;
  return _punch_my(e.id);
end $$;
revoke all on function public._punch_my(text) from public, anon, authenticated;
