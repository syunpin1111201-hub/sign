-- 還原 reviews.sql。表裡有資料就先備份，會一起刪掉。跑完要重新套用上一版的 home_load.sql、export_copy.sql（commit 01b6983）
drop function if exists public.review_lead_load(text,text,text), public.review_lead_set(text,text,text,int,int,text), public.review_lead_submit(text,text,text,text), public.review_list(text,text), public.review_get(text,text,text),
  public.review_owner_save(text,text,text,int,jsonb,int,text,text), public.review_ask(text,bigint,int), public.review_sign_here(text,bigint,int,text), public.review_cash(text,bigint,jsonb,text), public.review_my(text), public.review_sign(text,bigint,int,text), public.review_image(text,bigint),
  public._rev_lead_open(text,text,text), public._rev_sign(bigint,int,text,text), public._rev_json(bigint), public._rev_sum(bigint), public._rev_open(text,text), public._rev_targets(text,text);
alter table public.receipts drop column if exists review_id;
drop table if exists public.staff_records, public.review_signs, public.review_items, public.reviews, public.reserve_leads, public.review_item_def;
drop function if exists public._review_locked(), public._rev_from(text);
