-- 新版首頁：班表讀取＋首頁一次拿完（2027-01-02）。只新增表和函式，不動既有的表、函式、資料。可重複執行。
-- 要先跑 home_batch1.sql、receipts.sql、reviews.sql、lead_reviews.sql、announcements.sql、daily_job.sql、lead_bonus.sql，建好後再跑 shift_auto.sql、exams.sql、leaves.sql。還原：home_load_rollback.sql

-- 班表上用一個字代表的支援的人（對照真名的內容只放在資料庫，不放程式庫）
create table if not exists public.shift_alias (
  nick text primary key check (length(nick) between 1 and 4),
  employee_id text not null references public.employees(id)
);
alter table public.shift_alias enable row level security;
revoke all on public.shift_alias from anon, authenticated;

-- 某店一段日期最新發布的班。單字暱稱換成真名；對不到就照原樣顯示
create or replace function public._shift_rows(p_store text, p_from date, p_to date)
returns table(store text, work_date date, kind text, name text, time_range text, status text, publish_id bigint)
language sql stable security definer set search_path = public as $$
  with latest as (
    select s.work_date, max(s.publish_id) as pid from shift_entries s
    where s.store = p_store and s.work_date between p_from and p_to group by s.work_date
  )
  select s.store, s.work_date, s.kind, coalesce(e.name, s.name), s.time_range, s.status, s.publish_id
  from shift_entries s
  join latest l on l.pid = s.publish_id and l.work_date = s.work_date
  left join shift_alias a on a.nick = s.name
  left join employees e on e.id = a.employee_id
  where s.store = p_store
$$;
revoke all on function public._shift_rows(text, date, date) from public, anon, authenticated;

create or replace function public._shift_json(p_store text, p_from date, p_to date)
returns json language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('date', r.work_date, 'kind', r.kind, 'name', r.name, 'time', r.time_range,
    'status', r.status, 'publish_id', r.publish_id) order by r.work_date, r.kind, r.time_range, r.name), '[]'::json)
  from _shift_rows(p_store, p_from, p_to) r
$$;
revoke all on function public._shift_json(text, date, date) from public, anon, authenticated;

-- 老闆：兩店；幹部：自己店
create or replace function public.shift_month(p_token text, p_store text, p_from date, p_to date)
returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_admin(p_token, p_store);
  if p_store is null or p_from is null or p_to is null or p_to - p_from > 62 then raise exception 'date_invalid'; end if;
  return _shift_json(p_store, p_from, p_to);
end $$;

-- 自己的班，含去另一間店支援的。兩間班表都寫同一班時只留一筆
create or replace function public._my_shift_json(p_employee text, p_from date, p_to date)
returns json language sql stable security definer set search_path = public as $$
  with me as (select * from employees where id = p_employee),
  raw as (
    select r.work_date, r.kind, r.time_range, r.status,
      case when r.time_range like '%熱%' and r.store = '鳳山中山' and me.store <> '熱河' then '熱河'
           when r.time_range like '%鳳%' and r.store = '熱河' and me.store <> '鳳山中山' then '鳳山中山'
           else r.store end as at_store
    from me, unnest(array['熱河','鳳山中山']) s(st), lateral _shift_rows(s.st, p_from, p_to) r
    where r.name = me.name
  ),
  one as (
    select distinct on (work_date, kind = 'off', left(time_range, 4)) * from raw
    order by work_date, kind = 'off', left(time_range, 4), at_store
  )
  select coalesce(json_agg(json_build_object('date', o.work_date, 'kind', o.kind, 'time', o.time_range, 'status', o.status, 'store', o.at_store)
    order by o.work_date, o.time_range), '[]'::json)
  from one o
  where o.kind <> 'off' or not exists (select 1 from one w where w.work_date = o.work_date and w.kind <> 'off')
$$;
revoke all on function public._my_shift_json(text, date, date) from public, anon, authenticated;

create or replace function public.my_shifts(p_token text, p_from date, p_to date)
returns json language plpgsql security definer set search_path = public as $$
declare e employees;
begin
  e := _emp_from_token(p_token);
  if e.id is null then raise exception 'forbidden'; end if;
  if p_from is null or p_to is null or p_to - p_from > 62 then raise exception 'date_invalid'; end if;
  return _my_shift_json(e.id, p_from, p_to);
end $$;

-- 幹部考核、儲備的員工考核，這一期還有幾位老闆沒打。18 號換下一期；打完就沒有了，不用打勾。新版從 2027 年 1 月期開始
create or replace function public._lead_left() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p text := to_char((now() at time zone 'Asia/Taipei')::date - 17, 'YYYY-MM'); a text[]; b text[];
begin
  if p < '2027-01' or not exists (select 1 from lead_review_cfg where from_period <= p) then return null; end if;
  select coalesce(array_agg(t.id), '{}') into a from _lead_targets(p) t where (_lead_json(p, t.id, false) -> 'sum' ->> 'left')::int > 0;
  select coalesce(array_agg(t.id), '{}') into b from _rev_targets(p, null) t left join reviews x on x.period = p and x.employee_id = t.id where t.kind = '儲備' and x.submitted_at is null;
  return jsonb_build_object('p', p, 'lead', cardinality(a), 'res', cardinality(b), 'n', (select count(distinct i) from unnest(a || b) i));
end $$;
revoke all on function public._lead_left() from public, anon, authenticated;

-- 首頁要的一次拿完。看得到什麼由登入的人決定，不看手機傳了什麼
create or replace function public.home_load(p_token text, p_month text)
returns json language plpgsql security definer set search_path = public as $$
declare e employees; a date; z date; n date; r jsonb;
begin
  e := _emp_from_token(p_token);
  if e.id is null then raise exception 'forbidden'; end if;
  if p_month is null or p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception 'period_invalid'; end if;
  a := (p_month || '-01')::date; z := (a + interval '1 month')::date - 1; n := (a + interval '2 months')::date - 1;
  r := jsonb_build_object('role', e.system_role,
    'mine', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'amount', l.amount, 'balance', l.balance, 'status', l.status, 'disbursed_at', l.disbursed_at,
        'sign_state', case when l.disbursed_at is not null then '已匯款' when l.signed_at is not null then '已簽名' else '待簽名' end)), '[]'::jsonb)
      from loans l where l.employee_id = e.id and l.status = '進行中'),
    'me', _my_shift_json(e.id, a, n),
    'slip', (select count(*) from receipts x where x.employee_id = e.id and x.place = '員工App' and x.voided_at is null and x.signed_at is null),
    'rev', (select count(*) from lead_reviews x where x.employee_id = e.id and x.asked_at is not null and x.signed_at is null),   -- 只有幹部考核；一般員工和儲備的考核在老闆手機上簽
    'ann', (select count(*) from announcement_people p join announcements x on x.id = p.ann_id where p.employee_id = e.id and p.signed_at is null and x.voided_at is null and x.closed_at is null));
  r := r || jsonb_build_object('job', case when e.system_role = '老闆' then (select jsonb_object_agg(s.code, _job_sum(s.code, _job_day())) from stores s) else jsonb_build_object(e.store, _job_sum(e.store, _job_day()) - case when e.system_role = '幹部' then '' else 'dep' end) end);
  if e.system_role in ('老闆','幹部') then
    r := r || jsonb_build_object('stores', (select jsonb_object_agg(s.code, jsonb_build_object(
      'shift', _shift_json(s.code, a, z),
      'res', list_resign_tasks(p_token, s.code)))
      from stores s where e.system_role = '老闆' or s.code = e.store));
  end if;
  if e.system_role = '幹部' then
    r := r || jsonb_build_object('lb', (select jsonb_build_object('period', b.period, 'total', b.total, 'at', b.sent_at) from lead_bonus b where b.employee_id = e.id order by b.period desc limit 1),
      'kao', (select jsonb_build_object('total', count(*), 'n', count(x.submitted_at)) from _rev_targets(p_month, e.store) t
      left join reviews x on x.period = p_month and x.employee_id = t.id where t.kind = '員工'));
  end if;
  if e.system_role = '老闆' then
    r := r || jsonb_build_object(
      'talk', (select count(*) from reviews x where x.submitted_at is not null and x.signed_at is null and not x.from_old),
      'leadleft', _lead_left(), 'loanauto', _home_loanauto(),
      'wsign', (select count(*) from lead_reviews x where x.asked_at is not null and x.signed_at is null),
      'anno', (select count(*) from announcement_people p join announcements x on x.id = p.ann_id join employees w on w.id = p.employee_id
        where p.signed_at is null and x.voided_at is null and x.closed_at is null and w.status <> '離職'),
      'loans', (select coalesce(jsonb_agg(jsonb_build_object('store', l.store, 'employee_id', l.employee_id, 'amount', l.amount, 'balance', l.balance, 'kind', l.kind,
          'created_at', l.created_at, 'signed', l.signed_at is not null, 'paid', l.disbursed_at is not null) order by l.created_at), '[]'::jsonb) from loans l where l.status = '進行中'),
      'skill', skill_list(p_token), 'todo', monthly_todo_list(p_token, p_month),
      'chg', (select count(*) from shift_publishes x where x.copied_at is null and x.published_at > now() - interval '3 days' and exists (select 1 from shift_changes c where c.publish_id = x.id)),
      'slips', (select count(*) from receipts x where x.voided_at is null and x.signed_at is null));
  end if;
  r := r || _home_b5(e);      -- 第五批：劃假、欠時數、考試（leaves.sql）
  r := r || _home_b6(e);      -- 第六批：茶湯、崗位、週報、打卡補正（weekly.sql）
  return r::json;
end $$;
