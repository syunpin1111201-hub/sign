-- 2027-01-02 可樂決定：員工簽名送出就算匯款完成，會計群組只收一則「已匯款」。
-- 只換掉 loan_sign 這個函式；既有借支紀錄不動。已簽名但還沒匯款的舊單，仍可用 loan_disburse 處理。
-- 套用前先用 select pg_get_functiondef('public.loan_sign(text,bigint,text)'::regprocedure) 存下正式環境現在的版本。
-- 還原：重跑 loan_sign.sql 裡的 loan_sign 那一段。
create or replace function public.loan_sign(p_token text, p_loan_id bigint, p_image text)
returns json language plpgsql security definer set search_path = public as $$
declare e employees; l loans;
begin
  e := _emp_from_token(p_token);
  if e.id is null then raise exception 'forbidden'; end if;
  select * into l from loans where id = p_loan_id and employee_id = e.id for update;
  if not found then raise exception 'not_found'; end if;
  if l.signed_at is not null then raise exception 'already_signed'; end if;
  if l.status <> '進行中' then raise exception 'already_closed'; end if;
  if p_image is null or p_image !~ '^data:image/png;base64,' or length(p_image) > 400000 then
    raise exception 'sign_invalid';
  end if;
  update loans set signed_at = now(), sign_image = p_image, disbursed_at = now() where id = l.id;
  insert into loan_notify(loan_id, event) values (l.id, '已匯款');
  return json_build_object('ok', true, 'disbursed', true, 'at', to_char(now() at time zone 'Asia/Taipei', 'YYYY-MM-DD HH24:MI'));
end $$;
