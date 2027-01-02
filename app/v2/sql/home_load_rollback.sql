-- 還原 home_load.sql
drop function if exists public.home_load(text, text), public.my_shifts(text, date, date), public.shift_month(text, text, date, date),
  public._my_shift_json(text, date, date), public._shift_json(text, date, date), public._shift_rows(text, date, date);
drop table if exists public.shift_alias;
