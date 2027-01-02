-- 還原：先把 from_old 的支出備份再刪，欄位留著不影響；函式重跑 home_batch1.sql（expense_list、expense_void）、staff_phone.sql、reports.sql 的前一版。
delete from public.expenses where from_old;
