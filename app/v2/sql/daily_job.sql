-- 第四批（2027-01-02）：營收報表、清潔表、報廢、入庫。可重複執行，要先跑 home_batch1.sql。還原：daily_job_rollback.sql
-- 誰能做什麼：員工和幹部只能填自己店的；驗收、入庫只有那間店的幹部（含儲備）；老闆兩間都看得到，只看不填。
-- 一天從凌晨 5 點算，所以收班過 12 點還是填前一天。員工能填今天和昨天。
-- 清潔項目、報廢品項是店裡的設定，直接放資料庫，不寫在程式庫裡。

create table if not exists public.rev_reports (
  id bigint generated always as identity primary key,
  store text not null references public.stores(code),
  day date not null,
  shift text not null check (shift in ('早班','晚班')),     -- 晚班那張是全天的
  sales int not null check (sales between 1 and 10000000),
  disc int not null default 0, uber int not null default 0, panda int not null default 0, lp int not null default 0, web int not null default 0, exp int not null default 0,
  note text check (length(note) <= 500),
  cash int not null default 0,
  cups int, pm_rev int, pm_cups int,
  inv int not null default 0,
  by_id text references public.employees(id),
  by_old text,                                            -- 舊檔案裡寫的填表人
  at timestamptz not null default now(),
  ver int not null default 1,
  from_old boolean not null default false,
  unique (store, day, shift),
  check (exp <= 0 or from_old or coalesce(trim(note), '') <> '')
);
create table if not exists public.deposits (
  id bigint generated always as identity primary key,
  store text not null references public.stores(code),
  day date not null,                                      -- 營收日期
  should int not null, diff int not null, cash int not null, closer text, cups int,   -- 從晚班報表帶過來的，存的是那時候的數字
  recount int not null check (recount between 0 and 10000000),
  mail text check (length(mail) <= 100),
  note text check (length(note) <= 500),
  sure boolean not null default false,                    -- 復點跟實際現金不一樣，按了確定
  by_id text references public.employees(id),
  by_old text,
  at timestamptz not null default now(),
  from_old boolean not null default false,
  unique (store, day)
);
-- 被蓋掉的營收報表、入庫，原本的內容都留在這裡
create table if not exists public.job_log (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('營收','入庫')),
  store text not null, day date not null, shift text,
  was jsonb not null,
  by_id text, at timestamptz not null default now()
);
create table if not exists public.clean_items (
  id int primary key,
  store text not null references public.stores(code),
  kind text not null check (kind in ('每日','週清','月清')),
  shift text not null check (shift in ('早班','晚班')),
  code text, sort int not null, name text not null, std text,
  active boolean not null default true
);
-- period：每日＝那一天、週清＝那週的星期一、月清＝那個月 1 號
create table if not exists public.clean_marks (
  id bigint generated always as identity primary key,
  item_id int not null references public.clean_items(id),
  period date not null,
  employee_id text not null references public.employees(id),
  done_on date not null,
  at timestamptz not null default now(),
  removed_at timestamptz
);
create unique index if not exists clean_marks_one on public.clean_marks(item_id, period, employee_id) where removed_at is null;
create index if not exists clean_marks_p on public.clean_marks(period);
create table if not exists public.clean_checks (
  id bigint generated always as identity primary key,
  store text not null, kind text not null check (kind in ('每日','週清','月清')), period date not null, shift text not null check (shift in ('早班','晚班')),
  item_id int references public.clean_items(id),          -- 每日是整班一起驗收，這裡空白
  employee_id text not null references public.employees(id),
  at timestamptz not null default now(),
  removed_at timestamptz
);
create unique index if not exists clean_checks_item on public.clean_checks(item_id, period) where removed_at is null and item_id is not null;
create unique index if not exists clean_checks_shift on public.clean_checks(store, period, shift) where removed_at is null and item_id is null;
create table if not exists public.waste_items (
  id int primary key, sort int not null, name text not null, unit text not null,
  hold text,                                              -- 放多久：24H、12H、當日…
  bucket int,                                             -- 一桶多少（有按鈕的才填）
  daily boolean not null default false,                   -- 收班前都要看一次的
  store text references public.stores(code),              -- 只有一間店有的
  active boolean not null default true
);
create table if not exists public.waste_logs (
  id bigint generated always as identity primary key,
  client_key text not null, idx int not null,
  store text not null references public.stores(code), day date not null,
  item_id int not null references public.waste_items(id),
  qty int not null check (qty between 1 and 1000000),
  reason text not null check (reason in ('沒賣完','煮錯','打翻','過期','其他','沒寫原因')),   -- 沒寫原因：只有舊報廢表搬進來的
  note text check (length(note) <= 200),
  by_id text references public.employees(id), by_old text,
  at timestamptz not null default now(),
  voided_at timestamptz, voided_by text,
  from_old boolean not null default false,
  unique (client_key, idx)
);
create index if not exists waste_logs_d on public.waste_logs(store, day);

-- 舊檔案自己手寫的營業額、應有現金、短溢跟算式不合時，照舊檔顯示：{rev, should, diff}
alter table public.rev_reports add column if not exists fixed jsonb;
do $$ declare t text; begin
  foreach t in array array['rev_reports','deposits','job_log','clean_items','clean_marks','clean_checks','waste_items','waste_logs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

create or replace function public._job_day() returns date language sql stable set search_path = public as $$ select ((now() at time zone 'Asia/Taipei') - interval '5 hours')::date $$;
create or replace function public._job_per(p_kind text, p_day date) returns date language sql immutable set search_path = public as $$
  select case p_kind when '每日' then p_day when '週清' then date_trunc('week', p_day)::date when '月清' then date_trunc('month', p_day)::date end $$;

-- 登入的人能不能碰這間店。要填東西的時候老闆不行（老闆只看）
create or replace function public._job_who(p_token text, p_store text, p_write boolean, p_lead boolean)
returns employees language plpgsql security definer set search_path = public as $$
declare e employees;
begin
  e := _emp_from_token(p_token);
  if e.id is null then raise exception 'forbidden'; end if;
  if e.system_role = '老闆' then if p_write then raise exception 'owner_view'; end if; return e; end if;
  if p_store is distinct from e.store or (p_lead and e.system_role is distinct from '幹部') then raise exception 'forbidden'; end if;
  return e;
end $$;

create or replace function public._rev_row(r rev_reports) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('day', r.day, 'shift', r.shift, 'sales', r.sales, 'disc', r.disc, 'uber', r.uber, 'panda', r.panda, 'lp', r.lp, 'web', r.web, 'exp', r.exp, 'note', r.note, 'cash', r.cash,
    'cups', r.cups, 'pm_rev', r.pm_rev, 'pm_cups', r.pm_cups, 'inv', r.inv, 'who', coalesce((select name from employees where id = r.by_id), r.by_old), 'at', r.at, 'ver', r.ver,
    'rev', r.sales - r.disc, 'should', r.sales - r.disc - r.uber - r.panda - r.lp - r.web - r.exp, 'diff', r.cash - (r.sales - r.disc - r.uber - r.panda - r.lp - r.web - r.exp)) || coalesce(r.fixed, '{}'::jsonb) $$;

-- 最近兩週有晚班報表、還沒入庫的日子
create or replace function public._dep_pend(p_store text) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(_rev_row(r) || jsonb_build_object('am_cups', (select a.cups from rev_reports a where a.store = r.store and a.day = r.day and a.shift = '早班')) order by r.day), '[]'::jsonb)
  from rev_reports r where r.store = p_store and r.shift = '晚班' and not r.from_old and r.day > _job_day() - 14 and not exists (select 1 from deposits d where d.store = r.store and d.day = r.day) $$;

-- 首頁和核對頁用的摘要
create or replace function public._job_sum(p_store text, p_day date) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'clean', (select jsonb_object_agg(x.shift, jsonb_build_array(x.n, x.t)) from (select i.shift, count(*) t, count(*) filter (where exists (select 1 from clean_marks m where m.item_id = i.id and m.period = p_day and m.removed_at is null)) n
      from clean_items i where i.store = p_store and i.kind = '每日' and i.active group by 1) x),
    'check', (select coalesce(jsonb_object_agg(c.shift, (select name from employees where id = c.employee_id)), '{}'::jsonb) from clean_checks c where c.store = p_store and c.kind = '每日' and c.period = p_day and c.removed_at is null),
    'rev', (select coalesce(jsonb_object_agg(r.shift, jsonb_build_object('who', coalesce((select name from employees where id = r.by_id), r.by_old), 'at', r.at, 'rev', r.sales - r.disc)), '{}'::jsonb) from rev_reports r where r.store = p_store and r.day = p_day),
    'waste', (select count(*) from waste_logs w where w.store = p_store and w.day = p_day and w.voided_at is null),
    'dep', jsonb_array_length(_dep_pend(p_store))) $$;
revoke all on function public._job_day(), public._job_per(text, date), public._job_who(text, text, boolean, boolean), public._rev_row(rev_reports), public._dep_pend(text), public._job_sum(text, date) from public, anon, authenticated;

-- 一間店要填的東西一次拿完
create or replace function public.job_load(p_token text, p_store text)
returns json language plpgsql security definer set search_path = public as $$
declare e employees; d date := _job_day(); v_lead boolean;
begin
  e := _job_who(p_token, p_store, false, false);
  v_lead := e.system_role in ('老闆','幹部');
  return json_build_object('today', d, 'store', p_store, 'me', e.name,
    'sum', _job_sum(p_store, d),
    'rev', (select coalesce(json_agg(_rev_row(r)), '[]'::json) from rev_reports r where r.store = p_store and r.day in (d, d - 1)),
    'items', (select coalesce(json_agg(json_build_object('i', i.id, 'k', i.kind, 's', i.shift, 'n', i.name, 't', i.std) order by i.sort, i.id), '[]'::json) from clean_items i where i.store = p_store and i.active),
    'marks', (select coalesce(json_agg(json_build_object('i', m.item_id, 'p', m.period, 'n', w.name, 'd', m.done_on, 'me', m.employee_id = e.id) order by m.id), '[]'::json)
      from clean_marks m join clean_items i on i.id = m.item_id join employees w on w.id = m.employee_id
      where i.store = p_store and m.removed_at is null and m.period in (d, d - 1, _job_per('週清', d), _job_per('週清', d - 7), _job_per('月清', d), _job_per('月清', _job_per('月清', d) - 1))
        and m.period in (_job_per(i.kind, d), case i.kind when '每日' then d - 1 when '週清' then _job_per('週清', d - 7) else _job_per('月清', _job_per('月清', d) - 1) end)),
    'checks', (select coalesce(json_agg(json_build_object('k', c.kind, 'p', c.period, 's', c.shift, 'i', c.item_id, 'n', w.name)), '[]'::json) from clean_checks c join employees w on w.id = c.employee_id
      where c.store = p_store and c.removed_at is null and c.period >= _job_per('月清', _job_per('月清', d) - 1)),
    'wi', (select coalesce(json_agg(json_build_object('i', x.id, 'n', x.name, 'u', x.unit, 'h', x.hold, 'b', x.bucket, 'd', x.daily) order by x.sort), '[]'::json) from waste_items x where x.active and (x.store is null or x.store = p_store)),
    'waste', (select coalesce(json_agg(json_build_object('id', w.id, 'day', w.day, 'i', w.item_id, 'q', w.qty, 'r', w.reason, 't', w.note, 'at', w.at, 'can', w.day >= d - 1 and (w.by_id = e.id or v_lead) and e.system_role is distinct from '老闆') order by w.id), '[]'::json) from waste_logs w where w.store = p_store and w.day in (d, d - 1) and w.voided_at is null),
    'pend', case when v_lead then _dep_pend(p_store) end,
    'done', case when v_lead then (select coalesce(json_agg(json_build_object('day', x.day, 'recount', x.recount, 'cash', x.cash, 'who', coalesce(w.name, x.by_old), 'at', x.at, 'mail', x.mail, 'note', x.note) order by x.day desc), '[]'::json) from deposits x left join employees w on w.id = x.by_id where x.store = p_store and x.day > d - 14) end);
end $$;

-- 營收報表。p_ver＝手機上看到的那一版（沒填過是 0）；別人先改過就不蓋掉，請他重看
create or replace function public.rev_save(p_token text, p_store text, p_day date, p_shift text, p_ver int, p jsonb)
returns json language plpgsql security definer set search_path = public as $$
declare e employees; r rev_reports; n rev_reports; k text;
begin
  e := _job_who(p_token, p_store, true, false);
  if p_day is null or p_day not in (_job_day(), _job_day() - 1) then raise exception 'date_invalid'; end if;
  if p_shift is null or p_shift not in ('早班','晚班') then raise exception 'shift_invalid'; end if;
  foreach k in array array['sales','disc','uber','panda','lp','web','exp','cash','cups','pm_rev','pm_cups','inv'] loop
    if p ? k and p ->> k is not null and (p ->> k !~ '^-?\d{1,8}$') then raise exception 'number_invalid'; end if;
  end loop;
  if coalesce((p ->> 'sales')::int, 0) <= 0 then raise exception 'sales_required'; end if;
  if coalesce((p ->> 'exp')::int, 0) > 0 and coalesce(trim(p ->> 'note'), '') = '' then raise exception 'note_required'; end if;
  perform pg_advisory_xact_lock(hashtext('rev' || p_store || p_day || p_shift));
  select * into r from rev_reports where store = p_store and day = p_day and shift = p_shift for update;
  if coalesce(r.ver, 0) is distinct from coalesce(p_ver, 0) then raise exception 'changed'; end if;
  if r.id is not null then insert into job_log(kind, store, day, shift, was, by_id) values ('營收', p_store, p_day, p_shift, to_jsonb(r), e.id); end if;
  insert into rev_reports(store, day, shift, sales, disc, uber, panda, lp, web, exp, note, cash, cups, pm_rev, pm_cups, inv, by_id)
    values (p_store, p_day, p_shift, (p ->> 'sales')::int, coalesce((p ->> 'disc')::int, 0), coalesce((p ->> 'uber')::int, 0), coalesce((p ->> 'panda')::int, 0), coalesce((p ->> 'lp')::int, 0), coalesce((p ->> 'web')::int, 0), coalesce((p ->> 'exp')::int, 0),
      nullif(left(trim(p ->> 'note'), 500), ''), coalesce((p ->> 'cash')::int, 0), case when p_shift = '早班' then (p ->> 'cups')::int end, case when p_shift = '晚班' then (p ->> 'pm_rev')::int end, case when p_shift = '晚班' then (p ->> 'pm_cups')::int end, coalesce((p ->> 'inv')::int, 0), e.id)
    on conflict (store, day, shift) do update set sales = excluded.sales, disc = excluded.disc, uber = excluded.uber, panda = excluded.panda, lp = excluded.lp, web = excluded.web, exp = excluded.exp, note = excluded.note,
      cash = excluded.cash, cups = excluded.cups, pm_rev = excluded.pm_rev, pm_cups = excluded.pm_cups, inv = excluded.inv, by_id = excluded.by_id, by_old = null, from_old = false, fixed = null, at = now(), ver = rev_reports.ver + 1
    returning * into n;
  return _rev_row(n);
end $$;

-- 清潔打勾：只能勾自己的、只能勾現在這一期（每日可以補昨天）。全部的人都取消，那一項的驗收也跟著拿掉
create or replace function public.clean_tick(p_token text, p_item int, p_period date, p_on boolean)
returns boolean language plpgsql security definer set search_path = public as $$
declare e employees; i clean_items; d date := _job_day();
begin
  select * into i from clean_items where id = p_item and active;
  e := _job_who(p_token, i.store, true, false);
  if i.id is null then raise exception 'forbidden'; end if;
  if p_period is distinct from _job_per(i.kind, d) and not (i.kind = '每日' and p_period = d - 1) then raise exception 'date_invalid'; end if;
  if p_on then
    insert into clean_marks(item_id, period, employee_id, done_on) values (i.id, p_period, e.id, case when i.kind = '每日' then p_period else d end) on conflict do nothing;
  else
    update clean_marks set removed_at = now() where item_id = i.id and period = p_period and employee_id = e.id and removed_at is null;
    if i.kind <> '每日' and not exists (select 1 from clean_marks where item_id = i.id and period = p_period and removed_at is null) then
      update clean_checks set removed_at = now() where item_id = i.id and period = p_period and removed_at is null;
    end if;
  end if;
  return true;
end $$;

-- 驗收：每日整班一起（p_item 空白），週清月清一項一項。可以補前一期
create or replace function public.clean_check(p_token text, p_store text, p_kind text, p_period date, p_shift text, p_item int, p_on boolean)
returns boolean language plpgsql security definer set search_path = public as $$
declare e employees; i clean_items; d date := _job_day();
begin
  e := _job_who(p_token, p_store, true, true);
  if p_kind = '每日' then
    if p_item is not null or p_shift is null or p_shift not in ('早班','晚班') or p_period is null or p_period not in (d, d - 1) then raise exception 'date_invalid'; end if;
  else
    select * into i from clean_items where id = p_item and active and store = p_store and kind = p_kind;
    if i.id is null then raise exception 'forbidden'; end if;
    if p_period is null or p_period not in (_job_per(p_kind, d), case p_kind when '週清' then _job_per('週清', d - 7) else _job_per('月清', _job_per('月清', d) - 1) end) then raise exception 'date_invalid'; end if;
    if p_on and not exists (select 1 from clean_marks where item_id = i.id and period = p_period and removed_at is null) then raise exception 'not_done'; end if;
  end if;
  if p_on then
    insert into clean_checks(store, kind, period, shift, item_id, employee_id) values (p_store, p_kind, p_period, coalesce(i.shift, p_shift), i.id, e.id) on conflict do nothing;
  else
    update clean_checks set removed_at = now() where store = p_store and kind = p_kind and period = p_period and removed_at is null and case when i.id is null then item_id is null and shift = p_shift else item_id = i.id end;
  end if;
  return true;
end $$;

-- 報廢登記：一次送好幾樣。p_key 同一次送出都一樣，斷線重按不會重複。p_rows：[{i, q, r, t}]
create or replace function public.waste_add(p_token text, p_store text, p_day date, p_key text, p_rows jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare e employees; x record; n int := 0;
begin
  e := _job_who(p_token, p_store, true, false);
  if p_day is null or p_day not in (_job_day(), _job_day() - 1) then raise exception 'date_invalid'; end if;
  if coalesce(length(p_key), 0) not between 8 and 80 then raise exception 'key_invalid'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 60 then raise exception 'number_invalid'; end if;
  for x in select * from jsonb_to_recordset(p_rows) as y(i int, q int, r text, t text) loop
    n := n + 1;
    if coalesce(x.q, 0) not between 1 and 1000000 then raise exception 'number_invalid'; end if;
    if x.r is null or x.r not in ('沒賣完','煮錯','打翻','過期','其他') then raise exception 'reason_invalid'; end if;
    if not exists (select 1 from waste_items w where w.id = x.i and w.active and (w.store is null or w.store = p_store)) then raise exception 'item_invalid'; end if;
    insert into waste_logs(client_key, idx, store, day, item_id, qty, reason, note, by_id) values (e.id || ':' || p_key, n, p_store, p_day, x.i, x.q, x.r, nullif(left(trim(x.t), 200), ''), e.id) on conflict (client_key, idx) do nothing;
  end loop;
  return n;
end $$;

-- 登記錯了拿掉：自己登記的，或那間店的幹部；只能動今天和昨天的。原本那筆留著，標記拿掉
create or replace function public.waste_void(p_token text, p_id bigint)
returns boolean language plpgsql security definer set search_path = public as $$
declare e employees; w waste_logs;
begin
  select * into w from waste_logs where id = p_id for update;
  e := _job_who(p_token, w.store, true, false);
  if w.id is null or (w.by_id is distinct from e.id and e.system_role is distinct from '幹部') then raise exception 'forbidden'; end if;
  if w.day < _job_day() - 1 or w.from_old then raise exception 'date_invalid'; end if;
  update waste_logs set voided_at = now(), voided_by = e.id where id = w.id and voided_at is null;
  return true;
end $$;

-- 入庫。復點跟晚班的實際現金不一樣，要再點一次、按確定（p_sure）；已經入庫過，要按確定才會蓋掉（p_over）
create or replace function public.dep_save(p_token text, p_store text, p_day date, p_recount int, p_mail text, p_note text, p_sure boolean, p_over boolean)
returns boolean language plpgsql security definer set search_path = public as $$
declare e employees; r rev_reports; j jsonb; o deposits;
begin
  e := _job_who(p_token, p_store, true, true);
  if p_day is null or p_day > _job_day() or p_day <= _job_day() - 14 then raise exception 'date_invalid'; end if;
  if p_recount is null or p_recount < 0 or p_recount > 10000000 then raise exception 'number_invalid'; end if;
  perform pg_advisory_xact_lock(hashtext('dep' || p_store || p_day));
  select * into r from rev_reports where store = p_store and day = p_day and shift = '晚班';
  if r.id is null then raise exception 'pm_missing'; end if;
  j := _rev_row(r);
  select * into o from deposits where store = p_store and day = p_day for update;
  if o.id is not null and not coalesce(p_over, false) then raise exception 'dup'; end if;
  if p_recount <> r.cash and not coalesce(p_sure, false) then raise exception 'recount'; end if;
  if o.id is not null then insert into job_log(kind, store, day, was, by_id) values ('入庫', p_store, p_day, to_jsonb(o), e.id); end if;
  insert into deposits(store, day, should, diff, cash, closer, cups, recount, mail, note, sure, by_id)
    values (p_store, p_day, (j ->> 'should')::int, (j ->> 'diff')::int, r.cash, j ->> 'who', coalesce(r.pm_cups, 0) + coalesce((select cups from rev_reports where store = p_store and day = p_day and shift = '早班'), 0),
      p_recount, coalesce(nullif(left(trim(p_mail), 100), ''), '無'), nullif(left(trim(p_note), 500), ''), p_recount <> r.cash, e.id)
    on conflict (store, day) do update set should = excluded.should, diff = excluded.diff, cash = excluded.cash, closer = excluded.closer, cups = excluded.cups, recount = excluded.recount, mail = excluded.mail, note = excluded.note,
      sure = excluded.sure, by_id = excluded.by_id, by_old = null, at = now(), from_old = false;
  return true;
end $$;

-- 老闆看兩間店某一天填的內容。報廢不帶登記的人
create or replace function public.job_board(p_token text, p_day date)
returns json language plpgsql security definer set search_path = public as $$
declare d date := coalesce(p_day, _job_day());
begin
  perform _require_owner(p_token);
  if d > _job_day() then raise exception 'date_invalid'; end if;
  return (select json_build_object('today', _job_day(), 'day', d, 'stores', json_object_agg(s.code, json_build_object(
    'rev', (select coalesce(json_object_agg(r.shift, _rev_row(r)), '{}'::json) from rev_reports r where r.store = s.code and r.day = d),
    'week', (select json_agg(json_build_object('d', g::date, 'v', (select r.sales - r.disc from rev_reports r where r.store = s.code and r.day = g::date and r.shift = '晚班')) order by g) from generate_series(d - 6, d, interval '1 day') g),
    'sum', _job_sum(s.code, d),
    'undone', (select coalesce(json_agg(json_build_object('k', i.kind, 's', i.shift, 'n', i.name) order by i.kind, i.shift desc, i.sort), '[]'::json) from clean_items i where i.store = s.code and i.active and i.kind = '每日' and not exists (select 1 from clean_marks m where m.item_id = i.id and m.period = d and m.removed_at is null)),
    'per', (select json_object_agg(k, (select json_build_object('t', count(*), 'n', count(*) filter (where q.m), 'c', count(*) filter (where q.m and q.c)) from (select exists (select 1 from clean_marks m where m.item_id = i.id and m.period = _job_per(k, d) and m.removed_at is null) m,
        exists (select 1 from clean_checks c where c.item_id = i.id and c.period = _job_per(k, d) and c.removed_at is null) c from clean_items i where i.store = s.code and i.kind = k and i.active) q)) from unnest(array['週清','月清']) k),
    'waste', (select coalesce(json_agg(json_build_object('n', i.name, 'u', i.unit, 'q', w.qty, 'r', w.reason, 't', w.note, 'at', w.at) order by w.id), '[]'::json) from waste_logs w join waste_items i on i.id = w.item_id where w.store = s.code and w.day = d and w.voided_at is null),
    'wrong', (select count(*) from waste_logs w where w.store = s.code and w.reason = '煮錯' and w.voided_at is null and w.day between date_trunc('month', d)::date and d),
    'pend', (select coalesce(json_agg(json_build_object('day', x ->> 'day', 'cash', (x ->> 'cash')::int)), '[]'::json) from jsonb_array_elements(_dep_pend(s.code)) x),
    'dep', (select coalesce(json_agg(json_build_object('day', x.day, 'cash', x.cash, 'recount', x.recount, 'who', coalesce(w.name, x.by_old), 'at', x.at, 'note', x.note) order by x.day desc), '[]'::json) from (select * from deposits where store = s.code and day <= d order by day desc limit 7) x left join employees w on w.id = x.by_id)))) from stores s);
end $$;

-- 這個月誰做了幾項（老闆兩間，幹部自己店）
create or replace function public.clean_count(p_token text, p_store text, p_month text)
returns json language plpgsql security definer set search_path = public as $$
declare a date;
begin
  perform _job_who(p_token, p_store, false, true);
  if p_month is null or p_month !~ '^20\d\d-(0[1-9]|1[0-2])$' then raise exception 'period_invalid'; end if;
  a := (p_month || '-01')::date;
  return (select coalesce(json_agg(x order by x.t desc, x.n), '[]'::json) from (select w.name n, count(*) filter (where i.kind = '每日') d, count(*) filter (where i.kind = '週清') k, count(*) filter (where i.kind = '月清') m, count(*) t
    from clean_marks c join clean_items i on i.id = c.item_id join employees w on w.id = c.employee_id where i.store = p_store and c.removed_at is null and c.done_on >= a and c.done_on < a + interval '1 month' group by w.id, w.name) x);
end $$;
