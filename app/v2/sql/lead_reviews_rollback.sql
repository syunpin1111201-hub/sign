-- 還原 lead_reviews.sql。表裡有資料就先備份，會一起刪掉。跑完要重新套用上一版的 home_load.sql、export_copy.sql（commit 3e54dbb）
drop function if exists public.lead_rev_load(text,text), public.lead_rev_set(text,text,text,jsonb), public.lead_rev_event(text,text,text,bigint,date,boolean,text,boolean), public.lead_rev_ask(text,text,text,int), public.lead_rev_reopen(text,text,text),
  public.lead_rev_sign_here(text,bigint,int,text), public.lead_rev_my(text), public.lead_rev_sign(text,bigint,int,text), public.lead_rev_image(text,bigint),
  public._lead_sign(bigint,int,text,text), public._lead_open(text,text), public._lead_json(text,text,boolean), public._lead_auto_score(text,numeric,numeric,numeric), public._lead_targets(text), public._lead_cfg(text);
drop table if exists public.lead_auto, public.lead_events, public.lead_review_signs, public.lead_reviews, public.lead_review_cfg;
