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
  if p_hash is null then delete from export_link where one; return json_build_object('ok', true); end if;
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
    json_build_object('name', '幹部考核', 'head', json_build_array('考核月份','門市','姓名','種類','總分','日常工作','老闆總評','本期紀錄','自動統計','應得分紅%','實發分紅%','責任獎金','茶譜獎金','柚香','這期的話','下個月要改的','送出時間','簽名時間'),
      'rows', (select coalesce(json_agg(json_build_array(r.period, r.store, e.name, r.kind, j #> '{sum,total}', j #> '{sum,daily}', j #> '{sum,rev}', j #> '{sum,ev}', j #> '{sum,auto}', case when r.kind = '幹部' then j #> '{sum,due}' end, j -> 'pct',
        case r.duty when true then '發' when false then '不發' end, case r.tea when true then '發' when false then '不發' end, r.citrus, r.word, r.next_word,
        to_char(r.asked_at at time zone 'Asia/Taipei', 'YYYY-MM-DD HH24:MI'), to_char(r.signed_at at time zone 'Asia/Taipei', 'YYYY-MM-DD HH24:MI')) order by r.period desc, r.store desc, r.employee_id), '[]'::json)
        from lead_reviews r join employees e on e.id = r.employee_id, lateral (select coalesce(r.snap, _lead_json(r.period, r.employee_id, true)) j) q)),
    json_build_object('name', '幹部紀錄', 'head', json_build_array('日期','姓名','正面或待改善','分類','內容','狀態'),
      'rows', (select coalesce(json_agg(json_build_array(v.on_date, e.name, case when v.good then '正面' else '待改善' end, v.cat, v.note, case when v.voided_at is null then '' else '已刪除' end) order by v.on_date desc, v.id desc), '[]'::json)
        from lead_events v join employees e on e.id = v.employee_id)),
    json_build_object('name', '營收報表', 'head', json_build_array('日期','門市','班別','銷售總額','總折扣讓','營業額','UberEats','Foodpanda','LINE Pay','線上點','門市支出','應有現金','短溢','實際現有現金','銷售杯數','晚班營業額','晚班杯數','作廢發票張數','支出備註','填表人','送出時間'),
      'rows', (select coalesce(json_agg(json_build_array(j -> 'day', r.store, r.shift, r.sales, r.disc, j -> 'rev', r.uber, r.panda, r.lp, r.web, r.exp, j -> 'should', j -> 'diff', r.cash, r.cups, r.pm_rev, r.pm_cups, r.inv, r.note, j -> 'who', to_char(r.at at time zone 'Asia/Taipei', 'YYYY-MM-DD HH24:MI')) order by r.day desc, r.store desc, r.shift desc), '[]'::json)
        from rev_reports r, lateral (select _rev_row(r) j) q)),
    json_build_object('name', '入庫', 'head', json_build_array('營收日期','門市','關帳金額','關帳短溢','員工實際現金','復點金額','復點差異','關帳人員','復點人員','當日杯數','信件','備註','入庫時間'),
      'rows', (select coalesce(json_agg(json_build_array(d.day, d.store, d.should, d.diff, d.cash, d.recount, d.recount - d.cash, d.closer, coalesce(w.name, d.by_old), d.cups, d.mail, d.note, to_char(d.at at time zone 'Asia/Taipei', 'YYYY-MM-DD HH24:MI')) order by d.day desc, d.store desc), '[]'::json)
        from deposits d left join employees w on w.id = d.by_id)),
    json_build_object('name', '清潔表', 'head', json_build_array('哪一期','門市','種類','班別','項目','誰做的','做的日期','驗收'),
      'rows', (select coalesce(json_agg(json_build_array(x.period, x.store, x.kind, x.shift, x.name, x.who, x.done, x.chk) order by x.period desc, x.store desc, x.kind, x.shift desc, x.sort), '[]'::json) from (
        select m.period, i.store, i.kind, i.shift, i.name, i.sort, string_agg(w.name, '、' order by m.id) who, min(m.done_on) done,
          (select e.name from clean_checks c join employees e on e.id = c.employee_id where c.removed_at is null and c.store = i.store and c.period = m.period and (c.item_id = i.id or c.item_id is null and i.kind = '每日' and c.shift = i.shift) limit 1) chk
        from clean_marks m join clean_items i on i.id = m.item_id join employees w on w.id = m.employee_id where m.removed_at is null and m.period >= (now() at time zone 'Asia/Taipei')::date - 62 group by i.id, m.period) x)),
    json_build_object('name', '報廢', 'head', json_build_array('日期','門市','品項','數量','單位','原因','備註','登記的人','登記時間'),
      'rows', (select coalesce(json_agg(json_build_array(w.day, w.store, i.name, w.qty, i.unit, w.reason, w.note, coalesce(e.name, w.by_old), to_char(w.at at time zone 'Asia/Taipei', 'YYYY-MM-DD HH24:MI')) order by w.day desc, w.store desc, w.id desc), '[]'::json)
        from waste_logs w join waste_items i on i.id = w.item_id left join employees e on e.id = w.by_id where w.voided_at is null)),
    json_build_object('name', '幹部獎金', 'head', json_build_array('期別','門市','姓名','種類','柚香','分紅','多發','總額','送出時間'),
      'rows', (select coalesce(json_agg(json_build_array(b.period, b.store, e.name, b.kind, b.citrus, b.div, b.extra, b.total, to_char(b.sent_at at time zone 'Asia/Taipei', 'YYYY-MM-DD HH24:MI')) order by b.period desc, b.store desc, b.kind desc, b.employee_id), '[]'::json)
        from lead_bonus b join employees e on e.id = b.employee_id)),
    json_build_object('name', '來客數', 'head', json_build_array('月份','門市','來客數','客單價'),
      'rows', (select coalesce(json_agg(json_build_array(month, store, guests, ticket) order by month desc, store desc), '[]'::json) from report_traffic)),
    json_build_object('name', '劃假', 'head', json_build_array('哪一期開始','日期','門市','姓名','班別','假別','狀態','劃的時間'),
      'rows', (select coalesce(json_agg(json_build_array(l.per, l.day, l.store, e.name, l.shift, l.kind, case when l.cancelled_at is not null then '取消（' || coalesce(l.why, '') || '）' when l.wait then '候補' else '' end, to_char(l.at at time zone 'Asia/Taipei', 'YYYY-MM-DD HH24:MI')) order by l.day desc, l.store desc, l.id), '[]'::json)
        from leaves l join employees e on e.id = l.employee_id)),
    json_build_object('name', '特休', 'head', json_build_array('門市','姓名','這期從','到','應休','還剩'),
      'rows', (select coalesce(json_agg(json_build_array(e.store, e.name, t.s, t.e, t.days, _tx_left(e.id, null)) order by e.store desc, e.id), '[]'::json) from tx_state t join employees e on e.id = t.employee_id where e.status <> '離職')),
    json_build_object('name', '尚欠時數', 'head', json_build_array('日期','門市','姓名','增減時數','備註','狀態'),
      'rows', (select coalesce(json_agg(json_build_array(coalesce(o.span, to_char(o.day, 'YYYY-MM-DD')), e.store, e.name, o.hours, o.note, case when o.voided_at is not null then '已刪除' else '' end) order by e.store desc, e.id, coalesce(o.old_row, 1000000 + o.id) desc), '[]'::json) from owe_logs o join employees e on e.id = o.employee_id)),
    json_build_object('name', '考試成績', 'head', json_build_array('交卷時間','門市','姓名','考試','分數','答對','題數','結果','離開 App 次數','開考的人','錯的題目'),
      'rows', (select coalesce(json_agg(json_build_array(to_char(x.submitted_at at time zone 'Asia/Taipei', 'YYYY-MM-DD HH24:MI'), x.store, e.name, x.kind, x.score, x.right_n, x.total, case when x.pass then '通過' else '未通過' end, x.leaves, coalesce(o.name, x.opened_old),
        (select string_agg(concat_ws('｜', w ->> 't', w ->> 's'), '、') from jsonb_array_elements(x.wrong) w)) order by x.submitted_at desc), '[]'::json) from exams x join employees e on e.id = x.employee_id left join employees o on o.id = x.opened_by where x.submitted_at is not null)),
    json_build_object('name', '留茶湯', 'head', json_build_array('晚上哪一天','門市','品項','今晚留（算的）','今晚留（最後）','明早開（算的）','明早開（最後）','改的人'),
      'rows', (select coalesce(json_agg(json_build_array(p.day, p.store, i.k, p.plan #> array['night', i.k], coalesce(to_jsonb(n.v), p.plan #> array['night', i.k]), p.plan #> array['morn', i.k], coalesce(to_jsonb(m.v), p.plan #> array['morn', i.k]), nullif(concat_ws('、', n.w, nullif(m.w, n.w)), '')) order by p.day desc, p.store desc, i.o), '[]'::json)
        from tea_plans p, unnest(_tea_items()) with ordinality i(k, o)
        left join lateral (select x.v, coalesce(e.name, x.by_old) w from tea_adj x left join employees e on e.id = x.by_id where x.store = p.store and x.for_day = p.day + 1 and x.part = 'night' and x.item = i.k order by x.id desc limit 1) n on n.v is not null
        left join lateral (select x.v, coalesce(e.name, x.by_old) w from tea_adj x left join employees e on e.id = x.by_id where x.store = p.store and x.for_day = p.day + 1 and x.part = 'morn' and x.item = i.k order by x.id desc limit 1) m on m.v is not null
        where p.day >= (now() at time zone 'Asia/Taipei')::date - 92)),
    json_build_object('name', '冰箱茶湯', 'head', json_build_array('填的時間','門市','誰填的','冰箱裡'),
      'rows', (select coalesce(json_agg(json_build_array(to_char(f.at at time zone 'Asia/Taipei', 'YYYY-MM-DD HH24:MI'), f.store, coalesce(e.name, f.by_old),
        (select string_agg(k || '：' || (select string_agg(case when (y ->> 's')::numeric = 0.5 then '半桶 ' else '' end || to_char(to_timestamp((y ->> 't')::numeric / 1000) at time zone 'Asia/Taipei', 'MM-DD HH24:MI'), '、') from jsonb_array_elements(v) y), '；') from jsonb_each(f.b) z(k, v) where jsonb_array_length(v) > 0)) order by f.id desc), '[]'::json) from fridge_logs f left join employees e on e.id = f.by_id where f.at > now() - interval '92 days')),
    json_build_object('name', '崗位', 'head', json_build_array('日期','門市','班別','時段','崗位','誰','學習中','拜訪','盤點','誰改過'),
      'rows', (select coalesce(json_agg(json_build_array(q.day, q.store, q.sh, q.t, q.st, q.who, q.ln, q.v, q.pd, q.w) order by q.day desc, q.store desc, q.sh, q.bo, q.ro), '[]'::json) from (
        select d.day, d.store, '晚班' sh, b ->> 't' t, r ->> 'st' st, (select string_agg(w ->> 'name', '、') from jsonb_array_elements(r -> 'who') w) who, (select string_agg(w ->> 'name', '、') from jsonb_array_elements(r -> 'who') w where (w ->> 'learn')::boolean) ln, d.plan #>> '{visit,name}' v, d.plan ->> 'pd' pd, e.name w, bo, ro
          from duty_plans d left join employees e on e.id = d.by_id, jsonb_array_elements(d.plan -> 'blocks') with ordinality z(b, bo), jsonb_array_elements(b -> 'rows') with ordinality y(r, ro) where not d.am
        union all select d.day, d.store, '早班', '', '', (select string_agg(w ->> 'name', '、') from jsonb_array_elements(d.plan -> 'people') w), null, d.plan #>> '{visit,name}', d.plan ->> 'pd', e.name, 0, 0 from duty_plans d left join employees e on e.id = d.by_id where d.am) q)),
    json_build_object('name', '拜訪', 'head', json_build_array('日期','門市','班別','誰','地點','單位','樓層','杯數','一起去的','狀態','誰確認的'),
      'rows', (select coalesce(json_agg(json_build_array(v.day, v.store, v.shift, coalesce(e.name, v.who), v.loc, v.unit, v.floor, v.cups, (select string_agg(x.name, '、') from employees x where x.id = any(v.mate)), coalesce(v.state, '還沒確認'), coalesce(b.name, v.by_old)) order by v.day desc, v.store desc, v.id), '[]'::json)
        from visits v left join employees e on e.id = v.employee_id left join employees b on b.id = v.by_id where v.gone_at is null)),
    json_build_object('name', '幹部週報', 'head', json_build_array('哪一週（星期日）','門市','姓名','送出時間','晚交','業績檢討','人事狀況','自身狀況','店務狀況','門市顧客狀況','外送狀況','清潔狀況','需要公司協助的','員工表現','可樂回的','舊的整篇'),
      'rows', (select coalesce(json_agg(json_build_array(w.week, w.store, e.name, to_char(w.sent_at at time zone 'Asia/Taipei', 'YYYY-MM-DD HH24:MI'), case when w.late then '晚交' end, w.sent #>> '{t,yj}', w.sent #>> '{t,rs}', w.sent #>> '{t,zs}', w.sent #>> '{t,dw}', w.sent #>> '{t,gk}', w.sent #>> '{t,ws}', w.sent #>> '{t,qj}', w.sent #>> '{t,bz}',
        (select string_agg(x.name || '（' || case when (p ->> 'g')::boolean then '優良' else '待改善' end || '）' || (p ->> 'x'), '；') from jsonb_array_elements(w.sent -> 'pf') p join employees x on x.id = p ->> 'id'), w.reply, w.old_text) order by w.week desc, w.store desc, w.employee_id), '[]'::json) from weekly_reports w join employees e on e.id = w.employee_id where w.sent_at is not null)),
    json_build_object('name', '打卡補正', 'head', json_build_array('哪份公告','截止','門市','姓名','內容','送出時間','狀態'),
      'rows', (select coalesce(json_agg(json_build_array(coalesce(p.title, p.batch), p.due, e.store, e.name, p.txt, to_char(p.done_at at time zone 'Asia/Taipei', 'YYYY-MM-DD HH24:MI'), case when p.voided_at is not null then '不用補了' when p.done_at is null then '還沒送' else '送了' end) order by p.id desc), '[]'::json) from punch_fixes p join employees e on e.id = p.employee_id))
  );
end $$;

create or replace function public.export_mark(p_key text, p_url text, p_error text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  perform _export_ok(p_key);
  if p_url is not null and p_url !~ '^https://docs\.google\.com/spreadsheets/d/[A-Za-z0-9_-]+/edit$' then raise exception 'url_invalid'; end if;
  update export_link set file_url = coalesce(p_url, file_url), last_error = left(p_error, 200),
    last_at = case when p_error is null then now() else last_at end where one;   -- API 這邊的資料庫不收沒有 where 的 update
  return true;
end $$;
