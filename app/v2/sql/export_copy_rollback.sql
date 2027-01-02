-- 還原 export_copy.sql。Google 檔案不會被刪
drop function if exists public.export_key_set(text, text), public.export_status(text), public.export_load(text), public.export_mark(text, text, text), public._export_ok(text);
drop table if exists public.export_link;
