-- 還原 review_form.sql：先重新套用 commit 3ca0289 的 reviews.sql（review_get、_rev_sign、review_image、review_my、review_sign、review_ask）和 home_load.sql，再跑這一份。
-- review_form 裡是考核表的版面，不是員工資料；facts 是簽名時凍結的到職、等級、薪資，要留就先備份。
grant execute on function public.review_my(text), public.review_sign(text, bigint, int, text), public.review_ask(text, bigint, int) to public, anon, authenticated;
drop trigger if exists review_unfreeze on public.reviews;
drop function if exists public._rev_unfreeze(), public.review_cash_set(text, bigint, jsonb), public._rev_facts(text, text);
alter table public.reviews drop column if exists facts, drop column if exists cash_draft;
drop table if exists public.review_form;
