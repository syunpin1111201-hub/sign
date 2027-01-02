-- 退回：只拿掉函式，欄位和已經補的資料留著
drop function if exists public.staff_more(text, text), public.staff_more_save(text, text, jsonb);
do $$
declare s text;
begin
  execute replace(pg_get_functiondef('public.exam_board(text)'::regprocedure), '_trial_on(e)', 'e.status = ''在職''');
  select pg_get_functiondef(oid) into s from pg_proc where proname = '_home_b5' and pronamespace = 'public'::regnamespace;
  execute replace(s, '_trial_on(w)', 'w.status = ''在職''');
end $$;
drop function if exists public._trial_on(employees);
