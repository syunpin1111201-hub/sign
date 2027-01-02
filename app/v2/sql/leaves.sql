-- 第五批（2027-01-03）劃假、多劃假、特休、尚欠時數。可重複執行，要先跑 home_load.sql、shift_auto.sql、exams.sql。還原：leaves_rollback.sql
-- 規則照舊版：一期 28 天（2026/10/25 起算），開始前一週的星期日 23:59 截止，可以往後劃 3 期。
-- 正職 4 天、兼職 5 天、六日 2 天；固定休不算在裡面。六日多劃的先候補，截止後那天同班沒人休才算數。
-- 同店的人看得到那天誰劃了（他要大家先自己喬），看不到別人劃的是特休還是欠休。特休天數、欠時數只有老闆和本人看得到。
create table if not exists public.lv_cfg (
  store text primary key references public.stores(code),
  cap_e int not null default 2, cap_l int not null default 2,      -- 早班、晚班同一天最多幾人休（超過只提醒）
  ft int not null default 4, pt int not null default 5, wk int not null default 2,
  to_sheet boolean not null default false                            -- 換新版那天才打開：把劃假寫進 Google 班表
);
insert into lv_cfg(store) select code from stores on conflict do nothing;
create table if not exists public.holidays (day date primary key, name text not null check (length(name) between 1 and 20));
create table if not exists public.lv_fixed (employee_id text primary key references public.employees(id), dow int not null check (dow between 0 and 6));
create table if not exists public.lv_grants (
  id bigint generated always as identity primary key,
  employee_id text not null references public.employees(id),
  days int not null check (days between 1 and 28), lo date not null, hi date not null check (hi >= lo),
  by_id text, at timestamptz not null default now(), voided_at timestamptz,
  old_code text unique
);
create table if not exists public.leaves (
  id bigint generated always as identity primary key,
  employee_id text not null references public.employees(id),
  store text not null, per date not null, day date not null,
  shift text not null check (shift in ('早班','晚班')),
  kind text not null default '指休' check (kind in ('指休','特休','欠休')),
  grant_id bigint references public.lv_grants(id),
  wait boolean not null default false,                               -- 六日候補
  at timestamptz not null default now(), by_id text,
  cancelled_at timestamptz, why text,
  owe_id bigint,                                                     -- 欠休記進欠時數的那一筆
  sheet_at timestamptz, sheet_off_at timestamptz, sheet_note text,
  from_old boolean not null default false
);
create unique index if not exists leaves_one on public.leaves(employee_id, day) where cancelled_at is null;
create index if not exists leaves_p on public.leaves(store, per);
create table if not exists public.tx_state (                         -- 特休：這一期
  employee_id text primary key references public.employees(id),
  s date not null, e date not null check (e > s), days numeric(5,2) not null check (days between 0 and 60),
  used numeric(5,2) not null default 0,                              -- App 以外已經休掉的
  cut date not null default '2000-01-01',                            -- 這天以前在 App 劃的特休已經算在 used 裡
  at timestamptz not null default now()
);
create table if not exists public.owe_logs (
  id bigint generated always as identity primary key,
  employee_id text not null references public.employees(id),
  day date, span text,                                               -- 舊檔有的寫一段日子
  hours numeric(6,2) not null check (hours between -300 and 300),     -- 正的是欠，負的是補回來
  note text check (length(note) <= 100),
  by_id text, at timestamptz not null default now(), voided_at timestamptz,
  client_key text unique, old_row int unique
);
create index if not exists owe_logs_e on public.owe_logs(employee_id);
do $$ declare t text; begin
  foreach t in array array['lv_cfg','holidays','lv_fixed','lv_grants','leaves','tx_state','owe_logs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

create or replace function public._td() returns date language sql stable set search_path = public as $$ select (now() at time zone 'Asia/Taipei')::date $$;
create or replace function public._lv_per(d date) returns date language sql immutable set search_path = public as $$ select date '2026-10-25' + 28 * floor((d - date '2026-10-25') / 28.0)::int $$;
create or replace function public._lv_shift(p_route text) returns text language sql immutable set search_path = public as $$ select case when p_route like '%晚班%' then '晚班' else '早班' end $$;
-- 看得到的期別：還沒過完的已截止期＋往後可以劃的 3 期
create or replace function public._lv_pers() returns table(s date, e date, dl date, closed boolean) language sql stable set search_path = public as $$
  select p, p + 27, p - 7, _td() > p - 7 from (select _lv_per(_td()) + 28 * k p from generate_series(0, 4) k) z
  where p <= (select min(q) from (select _lv_per(_td()) + 28 * k q from generate_series(0, 4) k) y where _td() <= q - 7) + 56
$$;
create or replace function public._owe(p_employee text) returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(sum(hours), 0) from owe_logs where employee_id = p_employee and voided_at is null $$;
-- 特休還剩幾天：應休 − 欠時數抵掉的 − 已經休的。p_skip：正在改的那次多劃不算
create or replace function public._tx_left(p_employee text, p_skip bigint) returns numeric language sql stable security definer set search_path = public as $$
  select round(t.days - greatest(_owe(t.employee_id), 0) / 8 - t.used - (select count(*) from leaves l where l.employee_id = t.employee_id and l.kind = '特休' and l.cancelled_at is null and l.day between t.s and t.e and l.day >= t.cut and l.grant_id is distinct from p_skip), 3)
  from tx_state t where t.employee_id = p_employee $$;
-- 那天同班有沒有別人休（含固定休）
create or replace function public._lv_busy(p_employee text, p_store text, p_shift text, p_day date) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from leaves l join employees w on w.id = l.employee_id and w.status = '在職' where l.store = p_store and l.day = p_day and l.shift = p_shift and l.cancelled_at is null and not l.wait and l.employee_id <> p_employee)
    or exists (select 1 from lv_fixed f join employees e on e.id = f.employee_id where e.store = p_store and e.status = '在職' and _lv_shift(e.learning_route) = p_shift and f.dow = extract(dow from p_day) and e.id <> p_employee)
$$;
-- 六日超過上限的排候補：那天有人休的先留著算正式，多的排後面
create or replace function public._lv_relabel(p_employee text, p_per date) returns void language plpgsql security definer set search_path = public as $$
begin
  with w as (select l.id, row_number() over (order by not _lv_busy(l.employee_id, l.store, l.shift, l.day), l.day) k, c.wk from leaves l join lv_cfg c on c.store = l.store
    where l.employee_id = p_employee and l.per = p_per and l.cancelled_at is null and l.grant_id is null and extract(dow from l.day) in (0, 6))
  update leaves l set wait = w.k > w.wk from w where l.id = w.id and l.wait is distinct from (w.k > w.wk);
end $$;
-- 截止以後把候補定下來。沒有排程，有人打開劃假或同步班表的時候順便做
create or replace function public._lv_settle() returns void language plpgsql security definer set search_path = public as $$
declare x leaves;
begin
  for x in select * from leaves where wait and cancelled_at is null and _td() > per - 7 order by day, at for update skip locked loop
    if _lv_busy(x.employee_id, x.store, x.shift, x.day) then update leaves set cancelled_at = now(), why = '候補取消：那天同班有人休' where id = x.id;
    else update leaves set wait = false, why = '候補確定' where id = x.id; end if;
  end loop;
end $$;

create or replace function public._lv_json(me employees, p_store text) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('store', c.store, 'today', _td(), 'me', me.id,
    'cfg', jsonb_build_object('cap', jsonb_build_object('早班', c.cap_e, '晚班', c.cap_l), 'ft', c.ft, 'pt', c.pt, 'wk', c.wk),
    'pers', (select jsonb_agg(jsonb_build_object('s', p.s, 'e', p.e, 'dl', p.dl, 'closed', p.closed) order by p.s) from _lv_pers() p),
    'staff', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'n', e.name, 'sh', _lv_shift(e.learning_route), 'cls', case when e.category = '兼職' then '兼職' else '正職' end, 'fx', f.dow) order by _lv_shift(e.learning_route), e.id), '[]')
      from employees e left join lv_fixed f on f.employee_id = e.id where e.store = c.store and e.status = '在職' and e.system_role is distinct from '老闆'),
    'leaves', (select coalesce(jsonb_agg(jsonb_build_object('i', l.employee_id, 'd', l.day, 'w', l.wait, 'x', case when me.system_role = '老闆' or l.employee_id = me.id then l.grant_id is not null end, 't', case when me.system_role = '老闆' or l.employee_id = me.id then l.kind end, 'g', case when l.employee_id = me.id then l.grant_id end) order by l.day, l.at), '[]')
      from leaves l join employees e on e.id = l.employee_id where l.store = c.store and l.cancelled_at is null and e.status = '在職' and l.per in (select s from _lv_pers())),
    'hol', (select coalesce(jsonb_object_agg(h.day, h.name), '{}') from holidays h where h.day between _lv_per(_td()) and _td() + 150),
    'gone', (select coalesce(jsonb_agg(l.day order by l.day), '[]') from leaves l where l.employee_id = me.id and l.why like '候補取消%' and l.per in (select s from _lv_pers())),
    'grants', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'n', g.days, 'lo', g.lo, 'hi', g.hi) order by g.lo), '[]') from lv_grants g where g.employee_id = me.id and g.voided_at is null and g.hi >= _td()))
  from lv_cfg c where c.store = p_store
$$;
-- 劃假頁。員工、幹部：自己店；老闆：選哪一間
create or replace function public.lv_load(p_token text, p_store text) returns json language plpgsql security definer set search_path = public as $$
declare e employees;
begin
  e := _emp_from_token(p_token); if e.id is null then raise exception 'forbidden'; end if;
  perform _lv_settle();
  return _lv_json(e, case when e.system_role = '老闆' then coalesce(p_store, e.store) else e.store end);
end $$;

-- 送出自己這一期的指休（整批換掉）；p_grant 有給就連多劃的一起存
create or replace function public.lv_save(p_token text, p_per date, p_days date[], p_grant bigint, p_extra date[]) returns json language plpgsql security definer set search_path = public as $$
declare e employees; c lv_cfg; sh text; cap int; d date[]; x date[]; g lv_grants; fx int; cl boolean; n int; lf int; i int;
begin
  e := _emp_from_token(p_token); if e.id is null then raise exception 'forbidden'; end if;
  if e.system_role = '老闆' then raise exception 'owner_view'; end if;
  select * into c from lv_cfg where store = e.store for update;            -- 同一間店一次只存一個人的，候補才不會算錯
  select closed into cl from _lv_pers() where s = p_per;
  if cl is null then raise exception 'per_invalid'; end if;
  perform _lv_settle();
  sh := _lv_shift(e.learning_route); cap := case when e.category = '兼職' then c.pt else c.ft end;
  select dow into fx from lv_fixed where employee_id = e.id;
  if not cl then
    select coalesce(array_agg(distinct y order by y), '{}') into d from unnest(coalesce(p_days, '{}')) y where extract(dow from y) is distinct from fx;
    if exists (select 1 from unnest(d) y where y is null or y not between p_per and p_per + 27) then raise exception 'date_invalid'; end if;
    if cardinality(d) > cap then raise exception 'too_many'; end if;
    update leaves set cancelled_at = now(), why = '自己取消' where employee_id = e.id and per = p_per and grant_id is null and cancelled_at is null and not day = any(d);
    if exists (select 1 from leaves where employee_id = e.id and cancelled_at is null and grant_id is not null and day = any(d) and grant_id is distinct from p_grant) then raise exception 'same_day'; end if;
  end if;
  if p_grant is not null then
    select * into g from lv_grants where id = p_grant and employee_id = e.id and voided_at is null and hi >= _td();
    if g.id is null then raise exception 'grant_invalid'; end if;
    -- 已經過去的日子不能改：原本劃過的留著，新的不收
    select coalesce(array_agg(distinct y order by y), '{}') into x from (select y from unnest(coalesce(p_extra, '{}')) y union select day from leaves where grant_id = g.id and cancelled_at is null and day < _td()) z;
    if exists (select 1 from unnest(x) y where y < _td() and not exists (select 1 from leaves where grant_id = g.id and cancelled_at is null and day = y)) then raise exception 'past'; end if;
    if exists (select 1 from unnest(x) y where y is null or y not between g.lo and g.hi) then raise exception 'date_invalid'; end if;
    if cardinality(x) > g.days then raise exception 'too_many'; end if;
    if d && x then raise exception 'same_day'; end if;
    update leaves set cancelled_at = now(), why = '自己取消' where grant_id = g.id and cancelled_at is null and not day = any(x);
  end if;
  insert into leaves(employee_id, store, per, day, shift, by_id) select e.id, e.store, p_per, y, sh, e.id from unnest(coalesce(d, '{}')) y
    where not exists (select 1 from leaves where employee_id = e.id and day = y and cancelled_at is null);
  if p_grant is not null then
    if exists (select 1 from leaves where employee_id = e.id and cancelled_at is null and day = any(x) and grant_id is distinct from g.id) then raise exception 'same_day'; end if;
    insert into leaves(employee_id, store, per, day, shift, kind, grant_id, by_id) select e.id, e.store, _lv_per(y), y, sh, '欠休', g.id, e.id from unnest(x) y
      where not exists (select 1 from leaves where grant_id = g.id and day = y and cancelled_at is null);
    -- 先用特休（整天），不夠的算欠休
    lf := greatest(0, floor(coalesce(_tx_left(e.id, g.id), 0)));
    with o as (select id, row_number() over (order by day) k from leaves where grant_id = g.id and cancelled_at is null)
    update leaves l set kind = case when o.k <= lf then '特休' else '欠休' end from o where l.id = o.id and l.owe_id is null and l.kind is distinct from case when o.k <= lf then '特休' else '欠休' end;
  end if;
  if not cl then perform _lv_relabel(e.id, p_per); end if;
  return _lv_json(e, e.store);
end $$;

-- ---------- 老闆 ----------
create or replace function public.lv_boss(p_token text) returns json language plpgsql security definer set search_path = public as $$
declare e employees;
begin
  e := _require_owner(p_token);
  perform _lv_settle();
  return json_build_object('stores', (select jsonb_object_agg(code, _lv_json(e, code)) from stores),
    'grants', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'i', g.employee_id, 'n', w.name, 'store', w.store, 'days', g.days, 'lo', g.lo, 'hi', g.hi, 'tx', k.tx, 'owe', k.ow) order by g.id desc), '[]')
      from lv_grants g join employees w on w.id = g.employee_id, lateral (select count(*) filter (where kind = '特休') tx, count(*) filter (where kind = '欠休') ow from leaves l where l.grant_id = g.id and l.cancelled_at is null) k
      where g.voided_at is null and g.hi >= _td() - 30),
    'tx', (select coalesce(jsonb_agg(jsonb_build_object('i', w.id, 'n', w.name, 'store', w.store, 'cls', w.category, 'hire', w.hire_date, 's', t.s, 'e', t.e, 'days', t.days, 'used', t.used + (select count(*) from leaves l where l.employee_id = t.employee_id and l.kind = '特休' and l.cancelled_at is null and l.day between t.s and t.e and l.day >= t.cut),
        'owe', _owe(w.id), 'left', _tx_left(w.id, null)) order by w.store desc, w.id), '[]') from employees w left join tx_state t on t.employee_id = w.id where w.status = '在職' and w.system_role is distinct from '老闆'),
    'fixed', (select coalesce(jsonb_agg(jsonb_build_object('i', f.employee_id, 'n', w.name, 'store', w.store, 'dow', f.dow)), '[]') from lv_fixed f join employees w on w.id = f.employee_id where w.status = '在職'),
    'hol', (select coalesce(jsonb_agg(jsonb_build_object('d', day, 'n', name) order by day), '[]') from holidays where day >= date_trunc('year', _td())));
end $$;
create or replace function public.lv_grant_add(p_token text, p_employee text, p_days int, p_lo date, p_hi date) returns json language plpgsql security definer set search_path = public as $$
declare e employees; i bigint;
begin
  e := _require_owner(p_token);
  if not exists (select 1 from employees where id = p_employee and status = '在職' and system_role is distinct from '老闆') then raise exception 'not_found'; end if;
  if p_lo is null or p_hi is null or p_hi < p_lo or p_hi < _td() or p_hi > _td() + 200 or p_hi - p_lo > 83 then raise exception 'date_invalid'; end if;
  if p_days is null or p_days < 1 or p_days > p_hi - p_lo + 1 then raise exception 'days_invalid'; end if;
  select id into i from lv_grants where employee_id = p_employee and days = p_days and lo = p_lo and hi = p_hi and voided_at is null and at > now() - interval '2 minutes';   -- 連按兩下只算一次
  if i is null then
    if exists (select 1 from lv_grants where employee_id = p_employee and voided_at is null and lo <= p_hi and hi >= p_lo) then raise exception 'overlap'; end if;
    insert into lv_grants(employee_id, days, lo, hi, by_id) values (p_employee, p_days, p_lo, p_hi, e.id) returning id into i;
  end if;
  return json_build_object('id', i);
end $$;
-- 收回：還沒到的那幾天一起取消
create or replace function public.lv_grant_void(p_token text, p_id bigint) returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token);
  update lv_grants set voided_at = now() where id = p_id and voided_at is null; if not found then raise exception 'not_found'; end if;
  update leaves set cancelled_at = now(), why = '多劃收回' where grant_id = p_id and cancelled_at is null and day >= _td();
  return json_build_object('ok', true);
end $$;
create or replace function public.lv_cfg_set(p_token text, p_store text, p jsonb) returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token);
  if exists (select 1 from unnest(array['cap_e','cap_l','ft','pt','wk']) k where coalesce(p ->> k, '') !~ '^\d{1,2}$' or (p ->> k)::int > 28) then raise exception 'number_invalid'; end if;
  update lv_cfg set cap_e = (p ->> 'cap_e')::int, cap_l = (p ->> 'cap_l')::int, ft = (p ->> 'ft')::int, pt = (p ->> 'pt')::int, wk = (p ->> 'wk')::int where store = p_store;
  if not found then raise exception 'not_found'; end if;
  return json_build_object('ok', true);
end $$;
create or replace function public.lv_fixed_set(p_token text, p_employee text, p_dow int) returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token);
  if p_dow is null then delete from lv_fixed where employee_id = p_employee;
  else
    if p_dow not between 0 and 6 or not exists (select 1 from employees where id = p_employee and status = '在職') then raise exception 'not_found'; end if;
    insert into lv_fixed values (p_employee, p_dow) on conflict (employee_id) do update set dow = excluded.dow;
    -- 還沒截止的那幾期，原本劃在固定休那天的不用再算指休
    update leaves set cancelled_at = now(), why = '固定休，不用劃' where employee_id = p_employee and cancelled_at is null and grant_id is null and extract(dow from day) = p_dow and _td() <= per - 7;
  end if;
  return json_build_object('ok', true);
end $$;
create or replace function public.holiday_set(p_token text, p_day date, p_name text) returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token);
  if p_day is null then raise exception 'date_invalid'; end if;
  if coalesce(trim(p_name), '') = '' then delete from holidays where day = p_day;
  else insert into holidays values (p_day, left(trim(p_name), 20)) on conflict (day) do update set name = excluded.name; end if;
  return json_build_object('ok', true);
end $$;
create or replace function public.tx_set(p_token text, p_employee text, p_s date, p_e date, p_days numeric, p_used numeric) returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token);
  if p_s is null or p_e is null or p_e <= p_s or p_e - p_s > 400 then raise exception 'date_invalid'; end if;
  if p_days is null or p_days not between 0 and 60 or coalesce(p_used, 0) not between 0 and 60 then raise exception 'number_invalid'; end if;
  if not exists (select 1 from employees where id = p_employee) then raise exception 'not_found'; end if;
  -- 老闆填的「已休」是到今天為止全部的，所以今天以前在 App 劃的都算在裡面了
  insert into tx_state(employee_id, s, e, days, used, cut) values (p_employee, p_s, p_e, p_days, coalesce(p_used, 0), _td() + 1)
  on conflict (employee_id) do update set s = excluded.s, e = excluded.e, days = excluded.days, used = excluded.used, cut = excluded.cut, at = now();
  return json_build_object('left', _tx_left(p_employee, null));
end $$;

-- ---------- 尚欠時數（只有老闆；員工只看得到自己欠多少）----------
create or replace function public.owe_list(p_token text, p_employee text) returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token);
  if p_employee is null then
    return json_build_object('sum', (select coalesce(jsonb_agg(jsonb_build_object('i', e.id, 'n', e.name, 'store', e.store, 'gone', e.status = '離職', 'h', z.h, 'last', z.d) order by e.status = '離職', z.h desc, e.id), '[]')
        from employees e join (select employee_id, sum(hours) h, max(day) d from owe_logs where voided_at is null group by 1) z on z.employee_id = e.id where e.status <> '離職' or z.h <> 0),
      'staff', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'n', e.name, 'store', e.store) order by e.store desc, e.id), '[]') from employees e where e.status <> '離職' and e.system_role is distinct from '老闆'),
      -- 劃了欠休，還沒記進欠時數的
      'todo', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'n', e.name, 'd', l.day) order by l.day), '[]') from leaves l join employees e on e.id = l.employee_id where l.kind = '欠休' and l.cancelled_at is null and l.owe_id is null and not l.from_old));
  end if;
  return json_build_object('log', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'd', o.day, 'sp', o.span, 'h', o.hours, 'note', o.note, 'old', o.old_row is not null) order by coalesce(o.old_row, 1000000 + o.id) desc), '[]') from owe_logs o where o.employee_id = p_employee and o.voided_at is null), 'h', _owe(p_employee));
end $$;
create or replace function public.owe_add(p_token text, p_key text, p_employee text, p_day date, p_hours numeric, p_note text, p_leave bigint) returns json language plpgsql security definer set search_path = public as $$
declare e employees; i bigint; l leaves;
begin
  e := _require_owner(p_token);
  if p_key is null or length(p_key) < 8 then raise exception 'key_invalid'; end if;
  if p_leave is not null then
    select * into l from leaves where id = p_leave and kind = '欠休' and cancelled_at is null for update;
    if l.id is null or l.owe_id is not null then raise exception 'not_found'; end if;
    p_employee := l.employee_id; p_day := l.day; p_hours := coalesce(p_hours, 8); p_note := coalesce(p_note, '欠休');
  end if;
  if not exists (select 1 from employees where id = p_employee) then raise exception 'not_found'; end if;
  if p_day is null or p_day > _td() + 200 or p_day < _td() - 400 then raise exception 'date_invalid'; end if;
  if p_hours is null or p_hours = 0 or abs(p_hours) > 100 then raise exception 'number_invalid'; end if;
  insert into owe_logs(employee_id, day, hours, note, by_id, client_key) values (p_employee, p_day, p_hours, nullif(trim(p_note), ''), e.id, p_key) on conflict (client_key) do nothing returning id into i;
  if i is null then select id into i from owe_logs where client_key = p_key; end if;
  if p_leave is not null then update leaves set owe_id = i where id = p_leave; end if;
  return json_build_object('id', i, 'h', _owe(p_employee));
end $$;
create or replace function public.owe_void(p_token text, p_id bigint) returns json language plpgsql security definer set search_path = public as $$
declare w text;
begin
  perform _require_owner(p_token);
  update owe_logs set voided_at = now() where id = p_id and voided_at is null returning employee_id into w; if w is null then raise exception 'not_found'; end if;
  update leaves set owe_id = null where owe_id = p_id;
  return json_build_object('h', _owe(w));
end $$;

-- ---------- 首頁要的 ----------
create or replace function public._home_b5(e employees) returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb; p record; td date := _td();
begin
  select * into p from _lv_pers() where not closed order by s limit 1;
  r := jsonb_build_object('exam', _ex_cur(e.id));
  if e.system_role is distinct from '老闆' then
    r := r || jsonb_build_object('owe', greatest(_owe(e.id), 0),
      'lv', jsonb_build_object('s', p.s, 'e', p.e, 'dl', p.dl, 'n', (select count(*) from leaves l where l.employee_id = e.id and l.per = p.s and l.grant_id is null and l.cancelled_at is null),
        'fx', exists (select 1 from lv_fixed where employee_id = e.id),
        'grant', (select coalesce(sum(g.days - (select count(*) from leaves l where l.grant_id = g.id and l.cancelled_at is null)), 0) from lv_grants g where g.employee_id = e.id and g.voided_at is null and g.hi >= td)));
  end if;
  if e.system_role in ('老闆','幹部') then
    r := r || jsonb_build_object('exams', (select jsonb_build_object('open', count(*) filter (where submitted_at is null and _ex_row(x) ->> 'state' in ('待考','作答中')), 'done', count(*) filter (where (submitted_at at time zone 'Asia/Taipei')::date = td))
        from exams x where x.voided_at is null and x.opened_at > now() - interval '1 day' and (e.system_role = '老闆' or x.store = e.store)),
      -- 同一天同班超過人數的，還沒截止的那幾期
      'clash', (select count(*) from (select l.store, l.day, l.shift from (
          select l.store, l.day, l.shift, l.employee_id from leaves l join employees w on w.id = l.employee_id and w.status = '在職' where l.cancelled_at is null and not l.wait and l.per in (select s from _lv_pers() where not closed)
          union select w.store, d::date, _lv_shift(w.learning_route), w.id from lv_fixed f join employees w on w.id = f.employee_id and w.status = '在職', _lv_pers() q, generate_series(q.s, q.e, interval '1 day') d where not q.closed and extract(dow from d) = f.dow) l
        join lv_cfg c on c.store = l.store where e.system_role = '老闆' or l.store = e.store
        group by l.store, l.day, l.shift, c.cap_e, c.cap_l having count(*) > case l.shift when '晚班' then c.cap_l else c.cap_e end) z));
  end if;
  if e.system_role = '老闆' then
    r := r || jsonb_build_object('trial', (select count(*) from exam_trials t join employees w on w.id = t.employee_id where t.done_at is null and t.due_on <= td and w.status = '在職'),
      'owetodo', (select count(*) from leaves l where l.kind = '欠休' and l.cancelled_at is null and l.owe_id is null and not l.from_old));
  end if;
  return r;
end $$;

-- ---------- 寫進 Google 班表（換新版那天才打開 lv_cfg.to_sheet）----------
create or replace function public.lv_sheet_todo(p_key text) returns json language plpgsql security definer set search_path = public as $$
begin
  perform _rec_ok(p_key);
  perform _lv_settle();
  return json_build_object('on', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'store', l.store, 'tab', to_char(l.per + 27, 'YYMM'), 'n', e.name, 'd', to_char(l.day, 'YYYY/MM/DD'), 't', l.kind) order by l.day), '[]')
      from leaves l join employees e on e.id = l.employee_id join lv_cfg c on c.store = l.store and c.to_sheet where l.cancelled_at is null and not l.wait and l.sheet_at is null and l.day >= _td()),
    'off', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'store', l.store, 'tab', to_char(l.per + 27, 'YYMM'), 'n', e.name, 'd', to_char(l.day, 'YYYY/MM/DD'), 't', l.kind) order by l.day), '[]')
      from leaves l join employees e on e.id = l.employee_id join lv_cfg c on c.store = l.store and c.to_sheet where l.cancelled_at is not null and l.sheet_at is not null and l.sheet_off_at is null and l.day >= _td()),
    'fixed', (select coalesce(jsonb_agg(jsonb_build_object('store', e.store, 'n', e.name, 'dow', f.dow)), '[]') from lv_fixed f join employees e on e.id = f.employee_id join lv_cfg c on c.store = e.store and c.to_sheet where e.status = '在職'));
end $$;
-- p：[{id, ok, msg}]；沒有分頁的先不記，下次再寫
create or replace function public.lv_sheet_done(p_key text, p jsonb) returns json language plpgsql security definer set search_path = public as $$
begin
  perform _rec_ok(p_key);
  update leaves l set sheet_at = case when l.cancelled_at is null and (x ->> 'ok')::boolean then now() else l.sheet_at end,
    sheet_off_at = case when l.cancelled_at is not null and (x ->> 'ok')::boolean then now() else l.sheet_off_at end, sheet_note = left(x ->> 'msg', 200)
  from jsonb_array_elements(p) x where l.id = (x ->> 'id')::bigint;
  return json_build_object('ok', true);
end $$;
revoke all on function public._td(), public._lv_per(date), public._lv_shift(text), public._lv_pers(), public._owe(text), public._tx_left(text, bigint), public._lv_busy(text, text, text, date), public._lv_relabel(text, date), public._lv_settle(), public._lv_json(employees, text), public._home_b5(employees) from public, anon, authenticated;
