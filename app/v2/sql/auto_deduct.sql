-- 自動扣款與個人明細（2026-12-31）
-- 1) loan_auto_deduct：每月 10 號由 Apps Script 用 service key 呼叫；只給 service_role，APP 的金鑰打不到
-- 2) loan_person_detail：老闆點某人進明細（借支、扣款紀錄、延後/改金額紀錄）
-- 3) loan_schedule_adjust：已扣的一期改金額，差額退回或加回借支餘額，並留紀錄
-- 注意：系統不知道實際薪資，自動扣款一律扣足應扣額；薪資不足時老闆用「改金額」調整

create or replace function public.loan_auto_deduct(p_period text)
returns json language plpgsql security definer set search_path = public as $$
declare r record; s loan_schedule; l loans; v_per text; v_rem int; v_amt int; v_bal int;
  v_ok boolean; v_list jsonb := '[]'::jsonb; v_total int := 0;
begin
  if p_period is null or p_period !~ '^\d{4}-\d{2}$' then raise exception 'period_invalid'; end if;
  -- 分期借支補齊到本期應扣（與扣款清單相同規則）
  for r in select * from loans where status = '進行中' and kind = '分期' and disbursed_at is not null loop
    v_per := (select max(period) from loan_schedule where loan_id = r.id);
    if v_per is null then continue; end if;
    while v_per < p_period loop
      v_per := to_char((v_per || '-01')::date + interval '1 month', 'YYYY-MM');
      v_rem := r.balance - coalesce((select sum(planned_amount) from loan_schedule where loan_id = r.id and status = '待扣'), 0);
      exit when v_rem <= 0;
      insert into loan_schedule(loan_id, period, due_period, planned_amount)
      values (r.id, v_per, v_per, least(r.monthly_deduction, v_rem))
      on conflict (loan_id, period) do nothing;
    end loop;
  end loop;
  -- 本期（含之前逾期未扣）的待扣，全額記為已扣
  for s in select * from loan_schedule where status = '待扣' and due_period <= p_period order by due_period, id loop
    select * into l from loans where id = s.loan_id for update;
    if l.status <> '進行中' or l.disbursed_at is null then continue; end if;
    v_amt := least(s.planned_amount, l.balance);
    if v_amt <= 0 then continue; end if;
    v_ok := true;
    begin
      insert into loan_repayments(loan_id, period, amount) values (l.id, s.due_period, v_amt);
    exception when unique_violation then
      v_ok := false;
    end;
    if not v_ok then
      update loan_schedule set status = '已扣', paid_at = now() where id = s.id;
      continue;
    end if;
    update loans set balance = balance - v_amt,
                     status = case when balance - v_amt = 0 then '已還清' else status end
    where id = l.id
    returning balance into v_bal;
    update loan_schedule set status = '已扣', planned_amount = v_amt, paid_at = now() where id = s.id;
    v_total := v_total + v_amt;
    v_list := v_list || jsonb_build_object(
      'name', (select name from employees where id = l.employee_id),
      'store', l.store, 'amount', v_amt, 'balance', v_bal, 'period', s.due_period);
  end loop;
  return json_build_object('period', p_period, 'total', v_total, 'items', v_list);
end $$;

revoke all on function public.loan_auto_deduct(text) from public, anon, authenticated;
grant execute on function public.loan_auto_deduct(text) to service_role;

-- 個人明細（老闆）
create or replace function public.loan_person_detail(p_token text, p_store text, p_employee_id text)
returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token);
  return json_build_object(
    'loans', coalesce((
      select json_agg(json_build_object('id', l.id, 'kind', l.kind, 'amount', l.amount, 'monthly', l.monthly_deduction,
        'balance', l.balance, 'status', l.status, 'disbursed', l.disbursed_at is not null,
        'created', to_char(l.created_at, 'YYYY-MM-DD'), 'note', l.note) order by l.created_at)
      from loans l where l.employee_id = p_employee_id and l.store = p_store), '[]'::json),
    'schedule', coalesce((
      select json_agg(json_build_object('id', s.id, 'loan_id', s.loan_id, 'period', s.period, 'due', s.due_period,
        'amount', s.planned_amount, 'status', s.status, 'paid_at', s.paid_at,
        'logs', coalesce((
          select json_agg(json_build_object('from', g.from_period, 'to', g.to_period, 'reason', g.reason,
            'at', to_char(g.created_at, 'YYYY-MM-DD')) order by g.created_at)
          from loan_schedule_log g where g.schedule_id = s.id), '[]'::json)
      ) order by s.due_period, s.id)
      from loan_schedule s join loans l on l.id = s.loan_id
      where l.employee_id = p_employee_id and l.store = p_store), '[]'::json));
end $$;

-- 改金額（老闆）：只能改已扣的一期；多扣退回借支餘額，少扣加回；必填原因
create or replace function public.loan_schedule_adjust(p_token text, p_id bigint, p_amount int, p_reason text)
returns json language plpgsql security definer set search_path = public as $$
declare s loan_schedule; l loans; v_diff int; v_bal int;
begin
  perform _require_owner(p_token);
  select * into s from loan_schedule where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  if s.status <> '已扣' then raise exception 'not_deducted'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'amount_invalid'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'reason_required'; end if;
  select * into l from loans where id = s.loan_id for update;
  v_diff := s.planned_amount - p_amount;
  if v_diff = 0 then raise exception 'amount_unchanged'; end if;
  if l.balance + v_diff < 0 then raise exception 'amount_invalid'; end if;
  update loans set balance = balance + v_diff,
                   status = case when balance + v_diff > 0 then '進行中' else '已還清' end
  where id = l.id
  returning balance into v_bal;
  update loan_repayments set amount = p_amount where loan_id = l.id and period = s.due_period;
  update loan_schedule set planned_amount = p_amount where id = s.id;
  insert into loan_schedule_log(schedule_id, from_period, to_period, reason)
  values (s.id, s.due_period, s.due_period, '改金額 ' || s.planned_amount || ' → ' || p_amount || '：' || trim(p_reason));
  return json_build_object('ok', true, 'balance', v_bal);
end $$;
