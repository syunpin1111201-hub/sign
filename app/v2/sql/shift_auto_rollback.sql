-- 還原 shift_auto.sql。發布過的班表留著，不刪資料。舊的發布方式和舊公告那兩支要再開放的話，重跑 old_announcements.sql，並把 publish_shifts 授權給 anon
drop function if exists public.shift_put(text, text, jsonb, text), public.shift_want(text), public.shift_ask(text, text, date, date), public.shift_push(text, text, int), public.shift_state(text), public.shift_copied(text, bigint),
  public._shift_apply(text, date[], date, date, text, boolean), public._shift_hold(text), public._shift_diff(text), public._draft_sig(text, jsonb), public._draft_rows(jsonb), public.copy_ann_todo(text), public.copy_ann_file(text, bigint, text, text), public._rec_ok(text);
drop table if exists public.shift_changes, public.shift_draft;
