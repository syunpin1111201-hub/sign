-- 拿掉搬舊分頁的程式。已經搬進來的資料留著（from_old = true 的那些，或批次 12 碼的打卡補正）
drop function if exists public.old_tab_put(text, text, jsonb, text), public.old_want(text), public._old_load(text, jsonb), public._old_ts(text), public._old_md(text, timestamptz);
drop table if exists public.old_tabs;
