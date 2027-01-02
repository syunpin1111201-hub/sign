-- 舊檔案的營收、入庫、報廢搬進來：只有老闆 Google 裡那支程式的金鑰能送（schedule.gs 的 oldLoad）。可以重跑；新版 App 裡自己填的不會被蓋掉
-- 要先跑 daily_job.sql、shift_auto.sql。還原：drop function public.old_put(text, text, jsonb)
create or replace function public.old_put(p_key text, p_kind text, p_rows jsonb) returns json language plpgsql security definer set search_path = public as $$
declare n int; g int := 0;
begin
  perform _rec_ok(p_key);
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) = 0 then raise exception 'no_rows'; end if;
  if p_kind = 'rev' then
    insert into rev_reports(store, day, shift, sales, disc, uber, panda, lp, web, exp, cash, cups, pm_rev, pm_cups, inv, note, by_old, fixed, from_old, at)
      select r ->> 0, (r ->> 1)::date, r ->> 2, (r ->> 3)::int, (r ->> 4)::int, (r ->> 5)::int, (r ->> 6)::int, (r ->> 7)::int, (r ->> 8)::int, (r ->> 9)::int, (r ->> 10)::int, (r ->> 11)::int, (r ->> 12)::int, (r ->> 13)::int, (r ->> 14)::int,
        r ->> 15, r ->> 16, nullif(r -> 17, 'null'::jsonb), true, ((r ->> 1)::date + interval '22 hour') at time zone 'Asia/Taipei' from jsonb_array_elements(p_rows) r
      on conflict (store, day, shift) do update set sales = excluded.sales, disc = excluded.disc, uber = excluded.uber, panda = excluded.panda, lp = excluded.lp, web = excluded.web, exp = excluded.exp, cash = excluded.cash,
        cups = excluded.cups, pm_rev = excluded.pm_rev, pm_cups = excluded.pm_cups, inv = excluded.inv, note = excluded.note, by_old = excluded.by_old, fixed = excluded.fixed where rev_reports.from_old;
  elsif p_kind = 'dep' then
    insert into deposits(store, day, should, diff, cash, closer, recount, by_old, cups, mail, at, note, from_old, sure)
      select distinct on (r ->> 0, r ->> 1) r ->> 0, (r ->> 1)::date, (r ->> 2)::int, (r ->> 3)::int, (r ->> 2)::int + (r ->> 3)::int, r ->> 4, (r ->> 5)::int, r ->> 6, (r ->> 7)::int, r ->> 8, coalesce((r ->> 9)::timestamptz, now()), r ->> 10, true, (r ->> 5)::int <> (r ->> 2)::int + (r ->> 3)::int
        from jsonb_array_elements(p_rows) with ordinality q(r, o) order by r ->> 0, r ->> 1, o desc   -- 同一天填兩次的，用後面那筆
      on conflict (store, day) do update set should = excluded.should, diff = excluded.diff, cash = excluded.cash, closer = excluded.closer, recount = excluded.recount, by_old = excluded.by_old, cups = excluded.cups, mail = excluded.mail, at = excluded.at, note = excluded.note, sure = excluded.sure where deposits.from_old;
  elsif p_kind = 'waste' then
    insert into waste_logs(client_key, idx, store, day, item_id, qty, reason, note, by_old, at, from_old)
      select r ->> 0, (r ->> 1)::int, r ->> 2, (r ->> 3)::date, i.id, (r ->> 5)::int, r ->> 6, left(r ->> 7, 200), r ->> 8, (r ->> 9)::timestamptz, true
        from jsonb_array_elements(p_rows) r join waste_items i on i.name = r ->> 4
      on conflict (client_key, idx) do update set qty = excluded.qty, reason = excluded.reason, note = excluded.note, by_old = excluded.by_old, at = excluded.at, voided_at = null where waste_logs.from_old;
    update waste_logs w set voided_at = now() where w.from_old and w.voided_at is null and not exists (select 1 from jsonb_array_elements(p_rows) r where r ->> 0 = w.client_key and (r ->> 1)::int = w.idx);
    get diagnostics g = row_count;
  else raise exception 'kind_invalid'; end if;
  select case p_kind when 'rev' then (select count(*) from rev_reports where from_old) when 'dep' then (select count(*) from deposits where from_old) else (select count(*) from waste_logs where from_old and voided_at is null) end into n;
  return json_build_object('rows', jsonb_array_length(p_rows), 'now', n, 'gone', g);
end $$;
