-- 還原 announcements.sql。表裡有資料就先備份，會一起刪掉。跑完要重新套用上一版的 home_load.sql、export_copy.sql（commit 01b6983）
drop function if exists public.ann_create(text,text,text,text,text,jsonb,jsonb), public.ann_load(text), public.ann_open(text,bigint,text), public.ann_file(text,bigint,int), public.ann_sign(text,bigint,text), public.ann_set(text,bigint,text);
drop table if exists public.announcement_people, public.announcement_files, public.announcements;
drop function if exists public._ann_locked();
