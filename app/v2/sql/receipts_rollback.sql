-- 還原 receipts.sql。會刪掉簽收紀錄，已經有人簽過就不要跑，先問可樂。
drop function if exists public.receipt_create(text,text,text,text,text,int,text,text,bigint), public.receipt_set_place(text,bigint,text), public.receipt_void(text,bigint), public.receipt_list(text,text,boolean), public.receipt_my(text), public.receipt_sign(text,bigint[],text), public.receipt_sign_here(text,text,bigint[],text), public._receipt_sign(text,text,bigint[],text), public.receipt_image(text,bigint);
drop table if exists public.receipts;
drop function if exists public._receipt_locked();
