-- 還原 daily_job.sql。表裡有資料就先備份，會一起刪掉。跑完要重新套用 commit 0a3e47f 的 home_load.sql、export_copy.sql
drop function if exists public.job_load(text, text), public.rev_save(text, text, date, text, int, jsonb), public.clean_tick(text, int, date, boolean), public.clean_check(text, text, text, date, text, int, boolean),
  public.waste_add(text, text, date, text, jsonb), public.waste_void(text, bigint), public.dep_save(text, text, date, int, text, text, boolean, boolean), public.job_board(text, date), public.clean_count(text, text, text),
  public._job_sum(text, date), public._dep_pend(text), public._rev_row(public.rev_reports), public._job_who(text, text, boolean, boolean), public._job_per(text, date), public._job_day();
drop table if exists public.waste_logs, public.waste_items, public.clean_checks, public.clean_marks, public.clean_items, public.job_log, public.deposits, public.rev_reports;
