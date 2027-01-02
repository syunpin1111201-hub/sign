-- 舊公告搬進來（2027-01-02）：只多一個欄位和兩支老闆才能叫的函式。可重複執行，要先跑 announcements.sql。還原：old_announcements_rollback.sql
-- 公告、誰簽了、哪一天簽的直接放資料庫；PDF 由班表發布那支 Apps Script 從原本的檔案送進來。簽名圖留在舊檔案。
alter table public.announcements add column if not exists old_file text;   -- 原本的檔案代號；有值＝從舊檔搬進來的

create or replace function public.ann_old_todo(p_token text)
returns json language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token);
  return (select coalesce(json_agg(json_build_object('id', a.id, 'file', a.old_file) order by a.id), '[]'::json) from announcements a where a.old_file is not null and not exists (select 1 from announcement_files f where f.ann_id = a.id));
end $$;

create or replace function public.ann_old_file(p_token text, p_id bigint, p_mime text, p_data text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  perform _require_owner(p_token);
  if not exists (select 1 from announcements where id = p_id and old_file is not null) then raise exception 'not_found'; end if;
  insert into announcement_files(ann_id, n, mime, data) values (p_id, 1, p_mime, p_data) on conflict do nothing;
  return true;
end $$;
