-- 還原借支自動扣：先關掉就好，不用拆
update public.loan_auto_cfg set on_from = null;
-- 整套拆掉：重跑 shift_auto.sql 的 shift_want、loan_owner_only.sql 的 loan_schedule_list、deduction.sql 的 loan_schedule_confirm、auto_deduct.sql，再
-- drop function public.loan_auto_info(text), public.loan_auto_retry(text), public._loan_auto_tick(timestamptz), public._loan_take(bigint), public._loan_fill(text, text);
-- home_load 裡的 _home_loanauto() 拿掉後再 drop。扣款紀錄的 schedule_id 欄位留著（同一個月可能已經有兩期）。
