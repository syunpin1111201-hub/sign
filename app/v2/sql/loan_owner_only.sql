-- 借支權限（2026-12-31）：幹部不能看借支總表與扣款清單，只能看自己的借支（loan_my）
-- 借支總表、扣款清單改為只有老闆可呼叫。執行一次即可。

create or replace function public.loan_list(p_token text, p_store text)
returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token);
  return coalesce((
    select json_agg(x order by x.status, x.created_at desc) from (
      select l.id, l.employee_id, e.name, l.kind, l.amount, l.monthly_deduction, l.balance, l.status, l.note, l.created_at,
        l.signed_at, l.disbursed_at,
        case when l.disbursed_at is not null then '已匯款'
             when l.signed_at is not null then '已簽名'
             else '待簽名' end as sign_state
      from loans l join employees e on e.id = l.employee_id
      where l.store = p_store
    ) x
  ), '[]'::json);
end $$;

-- 員工簽名：只能簽自己的借支，且只能簽一次

create or replace function public.loan_schedule_list(p_token text, p_store text, p_period text)
returns json language plpgsql security definer set search_path = public as $$
declare r record; v_per text; v_rem int;
begin
  perform _require_owner(p_token);
  if p_period is null or p_period !~ '^\d{4}-\d{2}$' then raise exception 'period_invalid'; end if;
  for r in select * from loans where store = p_store and status = '進行中' and kind = '分期' and disbursed_at is not null loop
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
  return coalesce((
    select json_agg(x order by x.due_period, x.name) from (
      select s.id, s.loan_id, e.name, l.kind, s.period, s.due_period, s.planned_amount, s.status, l.balance
      from loan_schedule s
      join loans l on l.id = s.loan_id
      join employees e on e.id = l.employee_id
      where l.store = p_store
        and l.disbursed_at is not null
        and ((s.status = '待扣' and s.due_period <= p_period and l.status = '進行中')
          or (s.status = '已扣' and s.due_period = p_period))
    ) x
  ), '[]'::json);
end $$;
