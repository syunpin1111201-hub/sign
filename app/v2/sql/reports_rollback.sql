-- 還原 reports.sql（月報表的數字是從損益表等檔案搬來的，可以重搬）。來客數是老闆自己填的，跑之前先備份 report_traffic。跑完要重新套用上一版的 export_copy.sql
drop function if exists public.report_load(text,text), public.report_traffic_set(text,text,text,int,numeric), public._report_json(text);
drop table if exists public.report_waste, public.report_citrus, public.report_product, public.report_traffic, public.report_month;
