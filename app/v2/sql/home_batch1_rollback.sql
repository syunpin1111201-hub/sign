-- 還原 home_batch1.sql。會刪掉這三塊的資料，執行前先匯出 expenses、monthly_todo_done、position_skill。
drop function if exists public.monthly_todo_list(text, text);
drop function if exists public.monthly_todo_check(text, bigint, text, boolean);
drop function if exists public.expense_add(text, text, date, text, text, text, int, text, text, text);
drop function if exists public.expense_list(text, text);
drop function if exists public.expense_void(text, bigint);
drop function if exists public.skill_list(text);
drop function if exists public.skill_set(text, text, int[]);
drop table if exists public.monthly_todo_done;
drop table if exists public.monthly_todo;
drop table if exists public.expenses;
drop table if exists public.position_skill;
