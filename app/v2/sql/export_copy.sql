-- 檔案抄本（2027-01-02 可樂：資料進資料庫後也要看得到檔案，放熱河的 Google 帳號）。只新增，可重複執行。
-- 班表發布那支 Apps Script 每 10 分鐘用專用金鑰來拿一次，只拿得到 export_load 列的這些，不能改資料。
-- 資料庫只存金鑰的雜湊。不含：密碼、登入紀錄、簽名圖片、電話、身分證、銀行帳號。還原：export_copy_rollback.sql
create table if not exists public.export_link (
  one boolean primary key default true check (one),
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'),
  linked_at timestamptz not null default now(),
  last_at timestamptz,
  last_error text,
  file_url text
);
alter table public.export_link enable row level security;
revoke all on public.export_link from anon, authenticated;

-- 老闆按「抄一份」時登記新金鑰的雜湊；給 null 就是停掉
create or replace function public.export_key_set(p_token text, p_hash text)
returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token);
  if p_hash is null then delete from export_link; return json_build_object('ok', true); end if;
  if p_hash !~ '^[0-9a-f]{64}$' then raise exception 'key_invalid'; end if;
  insert into export_link(one, key_hash) values (true, p_hash)
  on conflict (one) do update set key_hash = excluded.key_hash, linked_at = now(), last_error = null;
  return json_build_object('ok', true);
end $$;

create or replace function public.export_status(p_token text)
returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token);
  return coalesce((select json_build_object('linked', true, 'last_at', last_at, 'error', last_error, 'url', file_url) from export_link), json_build_object('linked', false));
end $$;

create or replace function public._export_ok(p_key text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if p_key is null or length(p_key) < 32 or not exists (select 1 from export_link where key_hash = encode(extensions.digest(p_key, 'sha256'), 'hex')) then
    raise exception 'forbidden';
  end if;
end $$;
revoke all on function public._export_ok(text) from public, anon, authenticated;

create or replace function public.export_load(p_key text)
returns json language plpgsql security definer set search_path = public as $$
begin
  perform _export_ok(p_key);
  return json_build_array(
    json_build_object('name', '員工資料', 'head', json_build_array('員工編號','門市','姓名','狀態','類別','學習路線','到職日','轉正日','離職日','離職原因','薪資制度','目前薪資','等級','上次調薪日'),
      'rows', (select coalesce(json_agg(json_build_array(id, store, name, status, category, learning_route, hire_date, regular_date, leave_date, leave_reason, pay_system, current_salary, grade, last_raise_date)
        order by status = '離職', store, id), '[]'::json) from employees)),
    json_build_object('name', '調薪紀錄', 'head', json_build_array('日期','門市','姓名','原本','調整後','薪資制度','原因'),
      'rows', (select coalesce(json_agg(json_build_array(change_date, store, name, before_salary, after_salary, pay_system, reason) order by change_date desc, id desc), '[]'::json) from salary_changes)),
    json_build_object('name', '借支', 'head', json_build_array('單號','門市','姓名','種類','借支金額','每月扣','還剩','狀態','借出日','簽名時間','匯款時間','備註'),
      'rows', (select coalesce(json_agg(json_build_array(l.id, l.store, e.name, l.kind, l.amount, l.monthly_deduction, l.balance, l.status,
        to_char(l.created_at at time zone 'Asia/Taipei', 'YYYY-MM-DD'), to_char(l.signed_at at time zone 'Asia/Taipei', 'YYYY-MM-DD HH24:MI'), to_char(l.disbursed_at at time zone 'Asia/Taipei', 'YYYY-MM-DD HH24:MI'), l.note)
        order by l.created_at desc, l.id desc), '[]'::json) from loans l join employees e on e.id = l.employee_id)),
    json_build_object('name', '借支扣款', 'head', json_build_array('借支單號','門市','姓名','扣款月','金額','狀態','扣款時間'),
      'rows', (select coalesce(json_agg(json_build_array(s.loan_id, l.store, e.name, s.due_period, s.planned_amount, s.status, to_char(s.paid_at at time zone 'Asia/Taipei', 'YYYY-MM-DD HH24:MI'))
        order by s.due_period desc, l.store, s.id), '[]'::json) from loan_schedule s join loans l on l.id = s.loan_id join employees e on e.id = l.employee_id)),
    json_build_object('name', '支出', 'head', json_build_array('日期','門市','分攤','項目','金額','熱河','鳳山中山','付款方式','誰先付','備註','打的時間','狀態'),
      'rows', (select coalesce(json_agg(json_build_array(spent_on, coalesce(store, '沒分到店'), split, item, amount, rehe_amount, fengshan_amount, coalesce(pay_method, old_pay), payer, note,
        to_char(created_at at time zone 'Asia/Taipei', 'YYYY-MM-DD HH24:MI'), case when voided_at is not null then '已刪除' when check_note is not null then '要確認：' || check_note when from_old then '舊檔' else '' end) order by spent_on desc, id desc), '[]'::json) from expenses)),
    json_build_object('name', '簽收單', 'head', json_build_array('單號','門市','姓名','種類','名稱','金額','在哪裡簽','開單時間','簽名時間','狀態','備註'),
      'rows', (select coalesce(json_agg(json_build_array(r.id, e.store, e.name, r.kind, r.title, r.amount, r.place,
        to_char(r.created_at at time zone 'Asia/Taipei', 'YYYY-MM-DD HH24:MI'), to_char(r.signed_at at time zone 'Asia/Taipei', 'YYYY-MM-DD HH24:MI'),
        case when r.voided_at is not null then '作廢' when exists (select 1 from receipts n where n.replaces = r.id and n.voided_at is null) then '已改開新單' when r.signed_at is null then '還沒簽' else '已簽' end, r.note)
        order by r.created_at desc, r.id desc), '[]'::json) from receipts r join employees e on e.id = r.employee_id)),
    json_build_object('name', '職能', 'head', json_build_array('門市','姓名','櫃台','吧台','煮茶','調飲','評的日期'),
      'rows', (select coalesce(json_agg(json_build_array(e.store, e.name, s.counter, s.bar, s.brew, s.mix, s.rated_on) order by e.store, e.id), '[]'::json) from employees e left join position_skill s on s.employee_id = e.id where e.status = '在職' and e.system_role is distinct from '老闆')),
    json_build_object('name', '考核', 'head', json_build_array('考核月份','門市','姓名','類別','總分','考核獎金（照分數）','實發考核獎金','實發原因','打分數的人','幹部的話','可樂的話','談完時間','簽名時間','獎金簽收時間')::jsonb ||
        (select coalesce(json_agg(name order by item), '[]'::json)::jsonb from review_item_def),
      'rows', (select coalesce(json_agg(json_build_array(r.period, r.store, e.name, r.category, s.j -> 'total', s.j -> 'auto', s.j -> 'pay', r.pay_note, l.name, r.lead_word, r.owner_word,
          to_char(r.asked_at at time zone 'Asia/Taipei', 'YYYY-MM-DD HH24:MI'), to_char(r.signed_at at time zone 'Asia/Taipei', 'YYYY-MM-DD HH24:MI'), to_char(r.cash_at at time zone 'Asia/Taipei', 'YYYY-MM-DD HH24:MI'))::jsonb ||
          (select coalesce(jsonb_agg(coalesce(i.owner_score, i.lead_score) order by i.item), '[]'::jsonb) from review_items i where i.review_id = r.id)
        order by r.period desc, r.store desc, r.employee_id), '[]'::json)
        from reviews r join employees e on e.id = r.employee_id left join employees l on l.id = r.lead_id, lateral (select _rev_sum(r.id) as j) s)),
    json_build_object('name', '公告簽名', 'head', json_build_array('發布日','公告','種類','門市','姓名','簽名時間','狀態'),
      'rows', (select coalesce(json_agg(json_build_array(to_char(a.created_at at time zone 'Asia/Taipei', 'YYYY-MM-DD'), a.title, a.kind, p.store, e.name, to_char(p.signed_at at time zone 'Asia/Taipei', 'YYYY-MM-DD HH24:MI'),
        case when p.signed_at is not null then '已簽' when a.closed_at is not null then '沒簽，已結束' else '還沒簽' end) order by a.created_at desc, a.id desc, p.store desc, e.id), '[]'::json)
        from announcement_people p join announcements a on a.id = p.ann_id join employees e on e.id = p.employee_id where a.voided_at is null)),
    json_build_object('name', '幹部考核', 'head', json_build_array('考核月份','門市','姓名','種類','總分','日常工作','老闆總評','本期紀錄','自動統計','應得分紅%','實發分紅%','責任獎金','茶譜獎金','柚香','這期的話','下個月要改的','談完時間','簽名時間'),
      'rows', (select coalesce(json_agg(json_build_array(r.period, r.store, e.name, r.kind, j #> '{sum,total}', j #> '{sum,daily}', j #> '{sum,rev}', j #> '{sum,ev}', j #> '{sum,auto}', case when r.kind = '幹部' then j #> '{sum,due}' end, j -> 'pct',
        case r.duty when true then '發' when false then '不發' end, case r.tea when true then '發' when false then '不發' end, r.citrus, r.word, r.next_word,
        to_char(r.asked_at at time zone 'Asia/Taipei', 'YYYY-MM-DD HH24:MI'), to_char(r.signed_at at time zone 'Asia/Taipei', 'YYYY-MM-DD HH24:MI')) order by r.period desc, r.store desc, r.employee_id), '[]'::json)
        from lead_reviews r join employees e on e.id = r.employee_id, lateral (select coalesce(r.snap, _lead_json(r.period, r.employee_id, true)) j) q)),
    json_build_object('name', '幹部紀錄', 'head', json_build_array('日期','姓名','正面或待改善','分類','內容','狀態'),
      'rows', (select coalesce(json_agg(json_build_array(v.on_date, e.name, case when v.good then '正面' else '待改善' end, v.cat, v.note, case when v.voided_at is null then '' else '已刪除' end) order by v.on_date desc, v.id desc), '[]'::json)
        from lead_events v join employees e on e.id = v.employee_id)),
    json_build_object('name', '來客數', 'head', json_build_array('月份','門市','來客數','客單價'),
      'rows', (select coalesce(json_agg(json_build_array(month, store, guests, ticket) order by month desc, store desc), '[]'::json) from report_traffic))
  );
end $$;

create or replace function public.export_mark(p_key text, p_url text, p_error text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  perform _export_ok(p_key);
  if p_url is not null and p_url !~ '^https://docs\.google\.com/spreadsheets/d/[A-Za-z0-9_-]+/edit$' then raise exception 'url_invalid'; end if;
  update export_link set file_url = coalesce(p_url, file_url), last_error = left(p_error, 200),
    last_at = case when p_error is null then now() else last_at end;
  return true;
end $$;
