-- 老闆月報表（2027-01-02 第三批）。只新增表和函式，可重複執行。要先跑 reviews.sql。還原：reports_rollback.sql
-- 只有老闆看得到。損益、人事成本、柚香、熱銷、耗損、支出從原本的檔案同步進來，App 不能改；來客數、客單價只有老闆能填。
-- 支出直接加總從支出表補進來的那些（old_expenses.sql）。在職、新進、離職、平均考核、新版試打的支出也直接用資料庫裡現在的資料算。沒有資料就是空的，不補 0。
create table if not exists public.report_month (
  store text not null references public.stores(code),
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  revenue numeric, rev_net numeric,        -- 含稅、未稅營收
  labor numeric, net numeric, hours numeric,
  waste numeric, expense numeric, advance numeric,
  closed boolean not null default false,   -- false＝還沒結完
  missing text check (length(missing) <= 200),
  source text, updated_at timestamptz not null default now(),
  primary key (store, month)
);
create table if not exists public.report_traffic (
  store text not null references public.stores(code),
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  guests int not null check (guests between 1 and 200000),
  ticket numeric(6,1) check (ticket between 1 and 2000),   -- 收銀機印的客單價；空的就用營收除來客數
  updated_at timestamptz not null default now(),
  primary key (store, month)
);
create table if not exists public.report_product (
  store text not null references public.stores(code),
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  name text not null, cups int not null check (cups >= 0),
  price numeric, profit numeric,           -- 售價、每杯毛利，同步那時候的
  primary key (store, month, name)
);
create table if not exists public.report_citrus (
  store text not null references public.stores(code),
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  cups int, rate numeric,                  -- 柚香覺醒307 杯數、獎金比例（照原檔）
  rows jsonb not null default '[]'::jsonb, -- [{n 名字, k 幹部或儲備, c 考核係數, p 金額}]
  primary key (store, month)
);
create table if not exists public.report_waste (
  store text not null references public.stores(code),
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  name text not null, amount numeric not null,
  primary key (store, month, name)
);
-- 報廢表只有數量、沒有金額；柚香檔有「缺失發放比例」和儲備實發（rows 的 a）
alter table public.report_waste alter column amount drop not null, add column if not exists qty numeric, add column if not exists unit text;
alter table public.report_citrus add column if not exists cut numeric;
do $$ declare t text; begin
  foreach t in array array['report_month','report_traffic','report_product','report_citrus','report_waste'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

create or replace function public._report_json(p_month text) returns jsonb language sql stable security definer set search_path = public as $$
  with d as (select (p_month || '-01')::date a, ((p_month || '-01')::date + interval '1 month')::date - 1 z)
  select jsonb_build_object('month', p_month, 'days', extract(day from d.z)::int, 'stores', (select jsonb_object_agg(s.code, jsonb_build_object(
    'revenue', m.revenue, 'rev_net', m.rev_net, 'labor', m.labor, 'net', m.net, 'hours', m.hours, 'waste', m.waste, 'expense', (select sum(case when s.code = '熱河' then x.rehe_amount else x.fengshan_amount end) from expenses x where x.voided_at is null and x.from_old and x.spent_on between d.a and d.z), 'advance', m.advance, 'closed', coalesce(m.closed, false), 'missing', m.missing,
    'guests', t.guests, 'ticket', t.ticket,
    'ppl', (select count(*) from employees e where e.store = s.code and e.system_role is distinct from '老闆' and coalesce(e.hire_date, d.a) <= d.z and (e.leave_date is null or e.leave_date > d.z)),
    'joined', (select count(*) from employees e where e.store = s.code and e.hire_date between d.a and d.z),
    'gone', (select count(*) from employees e where e.store = s.code and e.leave_date between d.a and d.z),
    'score', (select round(avg((_rev_sum(r.id) ->> 'total')::numeric), 1) from reviews r where r.store = s.code and r.period = p_month),
    'app_exp', (select sum(case when s.code = '熱河' then x.rehe_amount else x.fengshan_amount end) from expenses x where x.voided_at is null and not x.from_old and x.spent_on between d.a and d.z),
    'citrus', (select jsonb_build_object('cups', c.cups, 'rate', c.rate, 'cut', c.cut, 'rows', c.rows) from report_citrus c where c.store = s.code and c.month = p_month),
    'wtop', (select coalesce(jsonb_agg(jsonb_build_object('n', w.name, 'a', w.amount, 'q', w.qty, 'u', w.unit) order by w.amount desc nulls last, w.qty desc), '[]') from report_waste w where w.store = s.code and w.month = p_month)))
    from stores s left join report_month m on m.store = s.code and m.month = p_month left join report_traffic t on t.store = s.code and t.month = p_month)) from d
$$;
revoke all on function public._report_json(text) from public, anon, authenticated;

-- 從 p_to 往前數 5 個月，第一個只拿來跟下個月比
create or replace function public.report_load(p_token text, p_to text)
returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token); perform _rev_from(p_to);
  return json_build_object(
    'asof', (select to_char(max(updated_at) at time zone 'Asia/Taipei', 'YYYY-MM-DD') from report_month), 'first', (select min(month) from report_month), 'exp_from', (select min(spent_on) from expenses where from_old and voided_at is null),
    'months', (select json_agg(_report_json(to_char((p_to || '-01')::date - (n || ' month')::interval, 'YYYY-MM')) order by n desc) from generate_series(0, 4) n),
    'hot', (select coalesce(json_agg(json_build_array(p.month, p.store, p.name, p.cups, p.price, p.profit)), '[]'::json) from report_product p
      where p.month between to_char((p_to || '-01')::date - interval '4 month', 'YYYY-MM') and p_to));
end $$;

-- 來客數、客單價。p_guests 空的＝刪掉那個月填的
create or replace function public.report_traffic_set(p_token text, p_store text, p_month text, p_guests int, p_ticket numeric)
returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token); perform _rev_from(p_month);
  if not exists (select 1 from stores where code = p_store) then raise exception 'not_found'; end if;
  if p_month > to_char(now() at time zone 'Asia/Taipei', 'YYYY-MM') then raise exception 'period_invalid'; end if;
  if p_guests is null then delete from report_traffic where store = p_store and month = p_month;
  else
    if p_guests not between 1 and 200000 or p_ticket is not null and p_ticket not between 1 and 2000 then raise exception 'amount_invalid'; end if;
    insert into report_traffic(store, month, guests, ticket) values (p_store, p_month, p_guests, p_ticket)
      on conflict (store, month) do update set guests = excluded.guests, ticket = excluded.ticket, updated_at = now();
  end if;
  return _report_json(p_month)::json;
end $$;
