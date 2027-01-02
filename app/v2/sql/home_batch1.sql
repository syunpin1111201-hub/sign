-- 新版首頁第一批（2027-01-02）：每月待辦、打支出、崗位職能
-- 只新增表和函式，不動任何既有的表、欄位、資料。可重複執行。
-- 三張表都開 RLS、不開 policy，只能走下面的函式；每個函式都先驗老闆的登入 token。
-- 還原：home_batch1_rollback.sql

-- ---------- 每月待辦 ----------
create table if not exists public.monthly_todo (
  id bigint generated always as identity primary key,
  day int not null check (day between 1 and 31),      -- 31＝月底最後一天
  title text not null,
  note text,
  commands text[] not null default '{}',
  active boolean not null default true
);
create table if not exists public.monthly_todo_done (
  todo_id bigint not null references public.monthly_todo(id),
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  done_at timestamptz not null default now(),
  primary key (todo_id, month)
);
alter table public.monthly_todo enable row level security;
alter table public.monthly_todo_done enable row level security;

create or replace function public.monthly_todo_list(p_token text, p_month text)
returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token);
  if p_month is null or p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception 'period_invalid'; end if;
  return coalesce((
    select json_agg(json_build_object('id', t.id, 'day', t.day, 'title', t.title, 'note', t.note,
      'commands', t.commands, 'done', d.todo_id is not null) order by t.day, t.id)
    from monthly_todo t
    left join monthly_todo_done d on d.todo_id = t.id and d.month = p_month
    where t.active), '[]'::json);
end $$;

create or replace function public.monthly_todo_check(p_token text, p_id bigint, p_month text, p_done boolean)
returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token);
  if p_month is null or p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception 'period_invalid'; end if;
  if not exists (select 1 from monthly_todo where id = p_id and active) then raise exception 'not_found'; end if;
  if p_done then
    insert into monthly_todo_done(todo_id, month) values (p_id, p_month) on conflict do nothing;
  else
    delete from monthly_todo_done where todo_id = p_id and month = p_month;
  end if;
  return json_build_object('ok', true);
end $$;

-- ---------- 打支出 ----------
-- client_key：手機每開一次表單產生一組，同一組只會存一筆，網路不穩重按不會重複記帳
-- 刪除只是作廢（voided_at），資料留著
create table if not exists public.expenses (
  id bigint generated always as identity primary key,
  client_key text not null unique,
  spent_on date not null,
  store text not null check (store in ('熱河','鳳山中山','共用')),
  split text check (split in ('一人一半','全部熱河','全部鳳山中山')),
  item text not null,
  amount int not null check (amount > 0),
  rehe_amount int not null,
  fengshan_amount int not null,
  pay_method text not null check (pay_method in ('現金','轉帳','信用卡')),
  payer text,
  note text,
  created_by text not null references public.employees(id),
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  check (rehe_amount + fengshan_amount = amount),
  check ((store = '共用') = (split is not null))
);
alter table public.expenses enable row level security;

create or replace function public.expense_add(p_token text, p_key text, p_date date, p_store text, p_split text,
  p_item text, p_amount int, p_pay text, p_payer text, p_note text)
returns json language plpgsql security definer set search_path = public as $$
declare e employees; v_split text; v_rehe int; v_id bigint;
begin
  perform _require_owner(p_token);
  e := _emp_from_token(p_token);
  if coalesce(length(p_key), 0) < 8 then raise exception 'key_required'; end if;
  select id into v_id from expenses where client_key = p_key;
  if found then return json_build_object('ok', true, 'id', v_id, 'repeat', true); end if;
  if p_store is null or p_store not in ('熱河','鳳山中山','共用') then raise exception 'store_invalid'; end if;
  if coalesce(trim(p_item), '') = '' then raise exception 'name_required'; end if;
  if coalesce(p_amount, 0) <= 0 then raise exception 'amount_invalid'; end if;
  if p_date is null or p_date > (now() at time zone 'Asia/Taipei')::date
     or p_date < (now() at time zone 'Asia/Taipei')::date - 400 then raise exception 'date_invalid'; end if;
  if p_pay is null or p_pay not in ('現金','轉帳','信用卡') then raise exception 'pay_invalid'; end if;
  if p_store = '共用' then
    v_split := coalesce(p_split, '一人一半');
    if v_split not in ('一人一半','全部熱河','全部鳳山中山') then raise exception 'split_invalid'; end if;
  end if;
  v_rehe := case
    when p_store = '熱河' or v_split = '全部熱河' then p_amount
    when p_store = '鳳山中山' or v_split = '全部鳳山中山' then 0
    else p_amount - p_amount / 2 end;   -- 單數的那 1 元算熱河
  insert into expenses(client_key, spent_on, store, split, item, amount, rehe_amount, fengshan_amount, pay_method, payer, note, created_by)
  values (p_key, p_date, p_store, v_split, trim(p_item), p_amount, v_rehe, p_amount - v_rehe, p_pay,
    nullif(trim(coalesce(p_payer, '')), ''), nullif(trim(coalesce(p_note, '')), ''), e.id)
  on conflict (client_key) do nothing
  returning id into v_id;
  return json_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.expense_list(p_token text, p_month text)
returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token);
  if p_month is null or p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception 'period_invalid'; end if;
  return coalesce((
    select json_agg(json_build_object('id', x.id, 'date', x.spent_on, 'store', x.store, 'split', x.split, 'item', x.item,
      'amount', x.amount, 'rehe', x.rehe_amount, 'fengshan', x.fengshan_amount, 'pay', x.pay_method,
      'payer', x.payer, 'note', x.note) order by x.spent_on desc, x.id desc)
    from expenses x
    where x.voided_at is null and to_char(x.spent_on, 'YYYY-MM') = p_month), '[]'::json);
end $$;

create or replace function public.expense_void(p_token text, p_id bigint)
returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token);
  update expenses set voided_at = now() where id = p_id and voided_at is null;
  if not found then raise exception 'not_found'; end if;
  return json_build_object('ok', true);
end $$;

-- ---------- 崗位職能（只有老闆看得到） ----------
-- 0 不會、1 學習中、2 可獨立、3 可帶人
create table if not exists public.position_skill (
  employee_id text primary key references public.employees(id),
  counter smallint not null check (counter between 0 and 3),
  bar smallint not null check (bar between 0 and 3),
  brew smallint not null check (brew between 0 and 3),
  mix smallint not null check (mix between 0 and 3),
  rated_on date not null
);
alter table public.position_skill enable row level security;

create or replace function public.skill_list(p_token text)
returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token);
  return coalesce((
    select json_agg(json_build_object('id', e.id, 'name', e.name, 'store', e.store, 'rated_on', s.rated_on,
      's', case when s.employee_id is null then null else json_build_array(s.counter, s.bar, s.brew, s.mix) end)
      order by e.store, e.id)
    from employees e left join position_skill s on s.employee_id = e.id
    where e.status = '在職'), '[]'::json);
end $$;

create or replace function public.skill_set(p_token text, p_id text, p_s int[])
returns json language plpgsql security definer set search_path = public as $$
declare x int;
begin
  perform _require_owner(p_token);
  if not exists (select 1 from employees where id = p_id) then raise exception 'not_found'; end if;
  if p_s is null or coalesce(array_length(p_s, 1), 0) <> 4 then raise exception 'skill_invalid'; end if;
  foreach x in array p_s loop
    if x is null or x not between 0 and 3 then raise exception 'skill_invalid'; end if;
  end loop;
  insert into position_skill(employee_id, counter, bar, brew, mix, rated_on)
  values (p_id, p_s[1], p_s[2], p_s[3], p_s[4], (now() at time zone 'Asia/Taipei')::date)
  on conflict (employee_id) do update set counter = excluded.counter, bar = excluded.bar,
    brew = excluded.brew, mix = excluded.mix, rated_on = excluded.rated_on;
  return json_build_object('ok', true);
end $$;

revoke all on public.monthly_todo, public.monthly_todo_done, public.expenses, public.position_skill from anon, authenticated;
