-- 還原 exams.sql：停掉考試。考卷和成績留著不刪，要整個清掉再自己刪表。
drop function if exists public.exam_my(text), public.exam_open(text, text, text, boolean), public.exam_cancel(text, bigint), public.exam_start(text, bigint), public.exam_leave(text, bigint, int), public.exam_submit(text, bigint, jsonb), public.exam_board(text), public.exam_trial_done(text, text);
