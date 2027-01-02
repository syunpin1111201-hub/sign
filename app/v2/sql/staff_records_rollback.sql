-- 還原 staff_records.sql。先備份 staff_records；跑完要重新套用上一版 reviews.sql（commit 3e54dbb）裡的 review_lead_load、review_get、review_list
drop function if exists public.record_sync(text,date,jsonb,text), public.record_key_set(text,text), public._records_put(date,jsonb), public._rec_json(text,text,text);
drop table if exists public.record_alias, public.record_miss, public.record_link;
alter table public.staff_records drop column if exists src, drop column if exists by_name, drop column if exists grp, drop column if exists gone_at;
