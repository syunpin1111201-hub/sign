-- 整個拿掉群組點單（訂單也會一起刪掉），不影響員工 App
drop function if exists public.drink_api(jsonb,text);
drop schema if exists grp cascade;
