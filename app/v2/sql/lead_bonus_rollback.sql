-- 還原 lead_bonus.sql。表裡有資料就先備份，會一起刪掉。跑完要重新套用 commit 0a3e47f 的 home_load.sql、export_copy.sql
drop function if exists public.lead_bonus_load(text, text), public.lead_bonus_send(text, text, jsonb, bigint), public.lead_bonus_my(text), public._lb_mine(public.lead_bonus), public._lb_calc(text), public._lb_rev(text), public._ym_add(text, int);
drop table if exists public.lead_bonus_log, public.lead_bonus, public.lead_bonus_base;
alter table public.report_month drop column if exists pre;
alter table public.report_citrus drop column if exists labor, drop column if exists chk;
