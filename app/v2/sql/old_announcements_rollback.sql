-- 還原 old_announcements.sql。搬進來的公告要先確認再另外處理，這裡不刪資料
drop function if exists public.ann_old_todo(text), public.ann_old_file(text, bigint, text, text);
