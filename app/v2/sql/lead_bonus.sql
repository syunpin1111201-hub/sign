-- 幹部獎金（2027-01-02）：柚香＋淨利分紅＋老闆填的多發。算法照舊版：12 月期＝11 月柚香＋10 月分紅。可重複執行，要先跑 reports.sql、lead_reviews.sql。還原：lead_bonus_rollback.sql
-- 老闆送出之前，資料庫裡沒有多發的數字，幹部什麼都拿不到；送出之後只拿得到自己的。責任獎金、茶譜獎金不在這裡。
alter table public.report_month add column if not exists pre numeric;             -- 分紅前淨利（損益表），分紅用這個算
alter table public.report_citrus add column if not exists labor numeric, add column if not exists chk numeric;  -- 人事成本占比、門市巡查，都用百分比

-- 新版之前（舊檔案）的幹部考核：只有算獎金要的幾個數字
create table if not exists public.lead_bonus_base (
  period text not null check (period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  employee_id text not null references public.employees(id),
  kind text not null check (kind in ('幹部','儲備')), store text not null,
  score numeric, due numeric, pct numeric not null default 0, down text check (down in ('全額','一半','不發')),
  primary key (period, employee_id)
);
create table if not exists public.lead_bonus (
  id bigint generated always as identity primary key,
  period text not null check (period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  employee_id text not null references public.employees(id),
  kind text not null check (kind in ('幹部','儲備')), store text not null,
  citrus int not null, div int not null, extra int not null check (extra between -1000000 and 1000000),
  total int generated always as (citrus + div + extra) stored,
  info jsonb not null,                                   -- 送出那一刻怎麼算的
  sent_at timestamptz not null default now(),
  from_old boolean not null default false,
  unique (period, employee_id)
);
-- 重新送出前的內容
create table if not exists public.lead_bonus_log (
  id bigint generated always as identity primary key, period text not null, was jsonb not null, at timestamptz not null default now()
);
do $$ declare t text; begin
  foreach t in array array['lead_bonus_base','lead_bonus','lead_bonus_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

create or replace function public._ym_add(p text, n int) returns text language sql immutable set search_path = public as $$ select to_char((p || '-01')::date + make_interval(months => n), 'YYYY-MM') $$;
-- 某一期打完的幹部考核，新版和舊檔案放一起（同一個人兩邊都有就用新版）
create or replace function public._lb_rev(p text) returns table(employee_id text, kind text, store text, score numeric, due numeric, pct numeric, down text)
language sql stable security definer set search_path = public as $$
  select r.employee_id, r.kind, r.store, (j.s ->> 'total')::numeric, case when r.kind = '幹部' then (j.s ->> 'due')::numeric end, case when r.kind = '幹部' then r.pct else 0 end, r.citrus
    from lead_reviews r, lateral (select coalesce(r.snap, _lead_json(r.period, r.employee_id, true)) -> 'sum' s) j where r.period = p and r.done_at is not null
  union all
  select b.employee_id, b.kind, b.store, b.score, b.due, b.pct, b.down from lead_bonus_base b where b.period = p and not exists (select 1 from lead_reviews r where r.period = p and r.employee_id = b.employee_id and r.done_at is not null)
$$;
-- 一期每個人的柚香和分紅。分紅的 % 用上一期考核，上一期沒有才用這一期
create or replace function public._lb_calc(pm text) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.employee_id, 'name', e.name, 'store', c.store, 'kind', c.kind, 'down', c.down,
      'score', coalesce(v.score, c.score), 'due', case when v.employee_id is null then c.due else v.due end, 'pct', case when c.kind = '儲備' then 0 else coalesce(v.pct, c.pct) end, 'this', v.employee_id is null,
      'citrus', round(x.p * case when c.kind = '儲備' then case c.down when '全額' then 1 when '一半' then 0.5 else 0 end else 1 end)::int,
      'pre', case when c.kind = '幹部' then m2.pre end,
      'div', case when c.kind = '儲備' then 0 else round(greatest(m2.pre, 0) * coalesce(v.pct, c.pct) / 100)::int end,
      'last', (select total from lead_bonus where period = _ym_add(pm, -1) and employee_id = c.employee_id),
      'last_cit', coalesce((select citrus from lead_bonus where period = _ym_add(pm, -1) and employee_id = c.employee_id), (select round((q ->> 'p')::numeric)::int from report_citrus z, jsonb_array_elements(z.rows) q where z.store = c.store and z.month = _ym_add(pm, -2) and q ->> 'n' = e.name limit 1)),
      'info', jsonb_build_object('rev', m1.revenue, 'cups', ct.cups, 'labor', ct.labor, 'chk', ct.chk, 'miss', ct.cut)) order by c.store = '鳳山中山', c.kind = '儲備', c.employee_id), '[]'::jsonb)
  from _lb_rev(pm) c join employees e on e.id = c.employee_id left join _lb_rev(_ym_add(pm, -1)) v on v.employee_id = c.employee_id and (c.kind = '儲備' or v.kind = '幹部')
    left join report_month m1 on m1.store = c.store and m1.month = _ym_add(pm, -1) left join report_month m2 on m2.store = c.store and m2.month = _ym_add(pm, -2)
    left join report_citrus ct on ct.store = c.store and ct.month = _ym_add(pm, -1)
    left join lateral (select (q ->> 'p')::numeric p from jsonb_array_elements(ct.rows) q where q ->> 'n' = e.name limit 1) x on true
$$;
-- 送出去給本人看的那一份
create or replace function public._lb_mine(b lead_bonus) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('period', b.period, 'kind', b.kind, 'store', b.store, 'citrus', b.citrus, 'div', b.div, 'extra', b.extra, 'total', b.total, 'at', b.sent_at, 'down', b.info -> 'down', 'pct', b.info -> 'pct') ||
    case when b.kind = '幹部' then jsonb_build_object('score', b.info -> 'score', 'due', b.info -> 'due', 'pre', b.info -> 'pre') else '{}'::jsonb end || jsonb_build_object('info', b.info -> 'info') $$;
revoke all on function public._ym_add(text, int), public._lb_rev(text), public._lb_calc(text), public._lb_mine(lead_bonus) from public, anon, authenticated;

create or replace function public.lead_bonus_load(p_token text, p_period text)
returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token); perform _rev_from(p_period);
  return json_build_object('period', p_period, 'mon', _ym_add(p_period, -1), 'dmon', _ym_add(p_period, -2), 'list', _lb_calc(p_period),
    'sent', (select max(sent_at) from lead_bonus where period = p_period), 'rows', (select coalesce(json_agg(_lb_mine(b) || jsonb_build_object('id', b.employee_id, 'name', e.name, 'last', b.info -> 'last', 'last_cit', b.info -> 'last_cit', 'this', b.info -> 'this') order by b.store = '鳳山中山', b.kind = '儲備', b.employee_id), '[]'::json) from lead_bonus b join employees e on e.id = b.employee_id where b.period = p_period),
    'rev', (select json_object_agg(s.code, json_build_object('now', a.revenue, 'prev', b.revenue)) from stores s left join report_month a on a.store = s.code and a.month = _ym_add(p_period, -1) left join report_month b on b.store = s.code and b.month = _ym_add(p_period, -2)),
    'first', (select min(x) from (select min(period) x from lead_bonus union all select min(period) from lead_bonus_base union all select min(period) from lead_reviews) q));
end $$;

-- 送出。p_x：{員工編號: 多發}，每個人都要有。柚香、分紅由這裡算，不收手機傳的；p_seen 是手機上看到的合計，對不起來就請他重看
create or replace function public.lead_bonus_send(p_token text, p_period text, p_x jsonb, p_seen bigint)
returns json language plpgsql security definer set search_path = public as $$
declare L jsonb; x jsonb; t bigint := 0;
begin
  perform _require_owner(p_token); perform _rev_from(p_period);
  perform pg_advisory_xact_lock(hashtext('lb' || p_period));
  L := _lb_calc(p_period);
  if jsonb_array_length(L) = 0 then raise exception 'not_found'; end if;
  if p_x is null or jsonb_typeof(p_x) <> 'object' then raise exception 'number_invalid'; end if;
  for x in select * from jsonb_array_elements(L) loop
    if x ->> 'citrus' is null or x ->> 'div' is null then raise exception 'data_missing'; end if;
    if coalesce(p_x ->> (x ->> 'id'), '') !~ '^-?\d{1,6}$' then raise exception 'number_invalid'; end if;
    t := t + (x ->> 'citrus')::int + (x ->> 'div')::int + (p_x ->> (x ->> 'id'))::int;
  end loop;
  if t is distinct from p_seen then raise exception 'changed'; end if;
  insert into lead_bonus_log(period, was) select p_period, jsonb_agg(to_jsonb(b)) from lead_bonus b where b.period = p_period having count(*) > 0;
  insert into lead_bonus(period, employee_id, kind, store, citrus, div, extra, info)
    select p_period, q ->> 'id', q ->> 'kind', q ->> 'store', (q ->> 'citrus')::int, (q ->> 'div')::int, (p_x ->> (q ->> 'id'))::int, q - 'id' - 'name' from jsonb_array_elements(L) q
    on conflict (period, employee_id) do update set kind = excluded.kind, store = excluded.store, citrus = excluded.citrus, div = excluded.div, extra = excluded.extra, info = excluded.info, sent_at = now(), from_old = false;
  return lead_bonus_load(p_token, p_period);
end $$;

-- 幹部、儲備自己的，送出過的才有
create or replace function public.lead_bonus_my(p_token text)
returns json language plpgsql security definer set search_path = public as $$
declare e employees;
begin
  e := _emp_from_token(p_token);
  if e.id is null or e.system_role is distinct from '幹部' then raise exception 'forbidden'; end if;
  return (select coalesce(json_agg(_lb_mine(b) order by b.period desc), '[]'::json) from (select * from lead_bonus where employee_id = e.id order by period desc limit 12) b);
end $$;
