-- 群組點單：自己一個 schema（grp），跟員工 App 的表分開。
-- 外面只有一個入口 public.drink_api，而且只有伺服器端函式（service_role）叫得動；
-- 訪客金鑰（anon）和登入身分（authenticated）都不行。真實櫃位、網址代碼、密碼都不在這個檔案裡。
create schema grp;
revoke all on schema grp from public;

create table grp.cfg(id int primary key default 1 check (id=1), store_url text not null, bot_hash text, bot_at timestamptz, phone_all boolean not null default true, call_at time not null default '13:30');
create table grp.groups(
  id text primary key, key text not null unique default translate(encode(extensions.gen_random_bytes(9),'base64'),'+/','ab'),
  name text not null, store text not null, phone text not null, mode text not null check (mode in ('pick','free')),
  zone_label text not null default '', spot_label text not null default '', ask text not null default '', ph text not null default '',
  cut time not null default '15:00', arr time not null default '16:00', auto boolean not null default true, sort int not null default 0,
  one_cup boolean not null default false);
create table grp.spots(id bigserial primary key, group_id text not null references grp.groups, zone text not null, name text not null, sort int not null default 0, unique(group_id,zone,name));
create table grp.cats(id text primary key, t text not null, s text not null default '', sort int not null);
create table grp.menu(id int primary key, cat text not null references grp.cats, n text not null unique, p int not null, p2 int, c text not null, k text not null,
  sw jsonb not null, ice jsonb not null, add boolean not null, er boolean not null default false, o jsonb, cf boolean not null default false, g boolean not null default false,
  d text not null default '', until date, active boolean not null default true);
create table grp.rounds(id bigserial primary key, group_id text not null references grp.groups, day date not null, n int not null,
  cut timestamptz not null, arr timestamptz not null, closed_at timestamptz, created_at timestamptz not null default now(), unique(group_id,day,n));
create table grp.orders(id bigserial primary key, round_id bigint not null references grp.rounds, dev text not null, ip text not null default '',
  zone text not null default '', spot text not null, items jsonb not null, cups int not null, amount int not null, inv text not null, tax text not null default '', pt boolean not null default false,
  cancelled boolean not null default false, done boolean not null default false, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  phone text not null default '');
create unique index orders_one on grp.orders(round_id,dev) where not cancelled;
create table grp.ticks(round_id bigint not null references grp.rounds on delete cascade, k text not null, q int not null, primary key(round_id,k));
create table grp.stops(store text not null, menu_id int not null references grp.menu, day date not null, primary key(store,menu_id,day));
create table grp.pass(store text primary key, hash text not null, set_at timestamptz not null default now());
create table grp.sess(hash text primary key, store text not null, owner boolean not null default false, until timestamptz not null);
create table grp.hits(k text not null, slot timestamptz not null, c int not null, primary key(k,slot));
create table grp.notices(round_id bigint not null references grp.rounds on delete cascade, kind text not null, leased timestamptz, sent timestamptz, primary key(round_id,kind));
do $$ declare t text; begin for t in select tablename from pg_tables where schemaname='grp' loop execute format('alter table grp.%I enable row level security',t); end loop; end $$;

create function grp.today() returns date language sql stable set search_path='' as $$ select (now() at time zone 'Asia/Taipei')::date $$;
create function grp.at(d date, t time) returns timestamptz language sql stable set search_path='' as $$ select (d+t) at time zone 'Asia/Taipei' $$;
create function grp.hm(t timestamptz) returns text language sql stable set search_path='' as $$ select to_char(t at time zone 'Asia/Taipei','HH24:MI') $$;
create function grp.sha(s text) returns text language sql immutable set search_path='' as $$ select encode(extensions.digest(s,'sha256'),'hex') $$;
create function grp.clean(s text, n int) returns text language sql immutable set search_path='' as $$ select left(btrim(regexp_replace(coalesce(s,''),'[[:cntrl:]\s]+',' ','g')),n) $$;
create function grp.is_open(r grp.rounds) returns boolean language sql stable set search_path='' as $$ select r.closed_at is null and now()<r.cut $$;

create function grp.rate(p_k text, lim int, win interval) returns boolean language plpgsql set search_path='' as $$
declare v int; begin
  insert into grp.hits as h values (p_k, date_bin(win, now(), timestamptz 'epoch'), 1) on conflict (k,slot) do update set c=h.c+1 returning h.c into v;
  if random()<0.01 then delete from grp.hits where slot<now()-interval '1 day'; end if;
  return v<=lim; end $$;

create function grp.cur(g grp.groups) returns grp.rounds language plpgsql set search_path='' as $$
declare r grp.rounds; begin
  select * into r from grp.rounds where group_id=g.id and day=grp.today() order by n desc limit 1;
  if r.id is null and g.auto then
    insert into grp.rounds(group_id,day,n,cut,arr) values (g.id,grp.today(),1,grp.at(grp.today(),g.cut),grp.at(grp.today(),g.arr)) on conflict do nothing;
    select * into r from grp.rounds where group_id=g.id and day=grp.today() order by n desc limit 1;
  end if;
  return r; end $$;

create function grp.rj(r grp.rounds) returns jsonb language sql stable set search_path='' as $$
  select case when r.id is null then null else jsonb_build_object('id',r.id,'n',r.n,'cut',grp.hm(r.cut),'arr',grp.hm(r.arr),'cut_at',extract(epoch from r.cut)::bigint,'closed',r.closed_at is not null,'open',grp.is_open(r)) end $$;
create function grp.oj(o grp.orders) returns jsonb language sql stable set search_path='' as $$
  select case when o.id is null then null else jsonb_build_object('id',o.id,'zone',o.zone,'spot',o.spot,'items',o.items,'cups',o.cups,'amt',o.amount,'inv',o.inv,'tax',o.tax,'phone',o.phone,'pt',o.pt,'done',o.done,'at',grp.hm(o.created_at),'upd',case when o.updated_at>o.created_at+interval '1 second' then grp.hm(o.updated_at) end) end $$;
create function grp.stop_list(s text) returns jsonb language sql stable set search_path='' as $$ select coalesce(jsonb_agg(menu_id order by menu_id),'[]') from grp.stops where store=s and day=grp.today() $$;
create function grp.menu_json() returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('cats',(select jsonb_agg(jsonb_build_object('id',id,'t',t,'s',s) order by sort) from grp.cats),
   'items',(select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',id,'cat',cat,'n',n,'p',p,'p2',p2,'c',c,'k',k,'sw',sw,'ice',ice,'add',add,'er',er,'o',o,'cf',cf,'g',g,'d',d)) order by id) from grp.menu where active and (until is null or until>=grp.today()))) $$;

-- 一行飲料：選項照菜單檢查，價格由這裡算，不信手機送來的金額
create function grp.line(l jsonb, s text) returns jsonb language plpgsql stable set search_path='' as $$
declare m grp.menu; o text:=coalesce(l->>'o',''); sw text:=coalesce(l->>'sw',''); ic text:=coalesce(l->>'ice',''); b boolean:=coalesce((l->>'bai')::boolean,false); e boolean:=coalesce((l->>'er')::boolean,false); q int:=(l->>'q')::int; pr int;
begin
  select * into m from grp.menu where id=(l->>'m')::int and active and (until is null or until>=grp.today());
  if m.id is null then raise exception '有一款飲料已經沒賣了，請刪掉再送出'; end if;
  if exists(select 1 from grp.stops where store=s and menu_id=m.id and day=grp.today()) then raise exception '%今天沒賣了，請刪掉再送出',m.n; end if;
  if q is null or q<1 or q>50 then raise exception '杯數不對，請重新選'; end if;
  if m.o is null then o:=''; elsif not ((m.o->'v') ? o) then raise exception '%還沒選%',m.n,m.o->>'t'; end if;
  if jsonb_typeof(m.sw)='string' then sw:=m.sw#>>'{}'; elsif not (m.sw ? sw) then raise exception '%還沒選甜度',m.n; end if;
  e:=e and m.er; b:=b and m.add;
  if e then ic:='固定冰量'; elsif jsonb_typeof(m.ice)='string' then ic:=m.ice#>>'{}'; elsif not (m.ice ? ic) then raise exception '%還沒選冰塊',m.n; end if;
  pr:=case when m.p2 is not null and o=(m.o->'v'->>1) then m.p2 else m.p end + case when b then 10 else 0 end + case when e then 25 else 0 end;
  return jsonb_build_object('m',m.id,'n',m.n,'o',o,'sw',sw,'ice',ic,'bai',b,'er',e,'q',q,'note',grp.clean(l->>'note',30),'p',pr);
end $$;

create function grp.g_json(g grp.groups) returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',g.id,'name',g.name,'store',g.store,'phone',g.phone,'mode',g.mode,'zone_label',g.zone_label,'spot_label',g.spot_label,'ask',g.ask,'one',g.one_cup,'ph',g.ph,'cut',to_char(g.cut,'HH24:MI'),'arr',to_char(g.arr,'HH24:MI'),'auto',g.auto,
   'zones',(select coalesce(jsonb_agg(jsonb_build_object('z',zone,'s',ss) order by so),'[]') from (select zone,min(sort) so,jsonb_agg(name order by sort,id) ss from grp.spots where group_id=g.id group by zone) q)) $$;

-- 客人
create function grp.cust(a text, p jsonb, ip text) returns jsonb language plpgsql set search_path='' as $$
declare g grp.groups; r grp.rounds; o grp.orders; d text; z text; sp text; its jsonb; cu int; am int; iv text; tx text; fo text; al boolean; res jsonb;
begin
  select * into g from grp.groups where key=p->>'g';
  if g.id is null then raise exception '這個網址不能用，請跟門市要新的'; end if;
  if length(coalesce(p->>'d',''))<20 then raise exception '請重新打開這個頁面'; end if;
  d:=grp.sha('dev:'||(p->>'d')); r:=grp.cur(g); select phone_all into al from grp.cfg where id=1;
  if a in ('send','cancel') then
    if not grp.rate('w:'||ip,80,interval '10 minutes') then raise exception '送太多次了，請等幾分鐘再試'; end if;
    if r.id is null or r.id is distinct from (p->>'r')::bigint then raise exception '這趟已經換了，請看一下最新的截單時間再送'; end if;
    select * into r from grp.rounds where id=r.id for update;
    if not grp.is_open(r) then raise exception '這趟剛剛截單了'; end if;
    select * into o from grp.orders where round_id=r.id and dev=d and not cancelled for update;
  end if;
  if a='cancel' then
    if o.id is null then raise exception '找不到你的單'; end if;
    if o.done then raise exception '門市已經在打這張單了，請直接打電話 %',g.phone; end if;
    update grp.orders set cancelled=true,updated_at=now() where id=o.id;
  elsif a='send' then
    if o.done then raise exception '門市已經在打這張單了，要改請直接打電話 %',g.phone; end if;
    sp:=grp.clean(p->>'spot',30); z:=case when g.mode='pick' then coalesce(p->>'zone','') else '' end;
    if sp='' then raise exception '還沒填送到哪裡'; end if;
    if g.mode='pick' and not exists(select 1 from grp.spots where group_id=g.id and zone=z) then raise exception '還沒選%',g.zone_label; end if;
    if jsonb_typeof(p->'items') is distinct from 'array' or jsonb_array_length(p->'items')=0 then raise exception '還沒選飲料'; end if;
    if jsonb_array_length(p->'items')>30 then raise exception '品項太多了，請分開點或打電話 %',g.phone; end if;
    select jsonb_agg(grp.line(x.v,g.store) order by x.i) into its from jsonb_array_elements(p->'items') with ordinality x(v,i);
    select sum((x->>'q')::int),sum((x->>'q')::int*(x->>'p')::int) into cu,am from jsonb_array_elements(its) x;
    if cu>50 then raise exception '一張單最多 50 杯，更多請直接打電話 %',g.phone; end if;
    iv:=p->>'inv'; if iv is null or iv not in ('紙本發票','用載具','打統編') then raise exception '還沒選發票'; end if;
    tx:=case when iv='打統編' then coalesce(p->>'tax','') else '' end;
    if iv='打統編' and tx !~ '^[0-9]{8}$' then raise exception '統一編號要 8 個數字'; end if;
    fo:=regexp_replace(coalesce(p->>'phone',''),'[^0-9]','','g'); if fo like '8869%' then fo:='0'||substr(fo,4); end if;
    if fo='' and (al or coalesce((p->>'pt')::boolean,false)) then raise exception '還沒填手機號碼'; end if;
    if fo<>'' and fo !~ '^09[0-9]{8}$' then raise exception '手機號碼要 09 開頭，共 10 個數字'; end if;
    if o.id is null then
      if (select count(*) from grp.orders x where x.round_id=r.id and not x.cancelled)>=150 or (select count(*) from grp.orders x where x.round_id=r.id and x.ip=cust.ip)>=80 then raise exception '這趟單太多了，請直接打電話 %',g.phone; end if;
      insert into grp.orders(round_id,dev,ip,zone,spot,items,cups,amount,inv,tax,phone,pt) values (r.id,d,ip,z,sp,its,cu,am,iv,tx,fo,coalesce((p->>'pt')::boolean,false));
    else
      update grp.orders set zone=z,spot=sp,items=its,cups=cu,amount=am,inv=iv,tax=tx,phone=fo,pt=coalesce((p->>'pt')::boolean,false),updated_at=now() where id=o.id;
    end if;
  end if;
  select * into o from grp.orders where round_id=r.id and dev=d and not cancelled;
  res:=jsonb_build_object('ok',true,'now',extract(epoch from now())::bigint,'round',grp.rj(r),'mine',grp.oj(o),'stop',grp.stop_list(g.store),'need_phone',al,
    'old',(select coalesce(jsonb_agg(jsonb_build_object('n',rr.n,'arr',grp.hm(rr.arr),'o',grp.oj(oo)) order by rr.n),'[]') from grp.rounds rr join grp.orders oo on oo.round_id=rr.id where rr.group_id=g.id and rr.day=grp.today() and rr.id is distinct from r.id and oo.dev=d and not oo.cancelled));
  if a='load' then res:=res||jsonb_build_object('group',grp.g_json(g),'menu',grp.menu_json()); end if;
  return res;
end $$;

create table grp.skips(group_id text not null references grp.groups, zone text not null, k text not null, primary key(group_id,zone,k));
alter table grp.skips enable row level security;
-- 客人自己填、名單裡還沒有的櫃位（近 14 天）；大小寫和空格不同算同一個
create function grp.nk(s text) returns text language sql immutable set search_path='' as $$ select lower(regexp_replace(s,'\s','','g')) $$;
create function grp.news(gid text) returns jsonb language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('z',zone,'s',spot,'c',c) order by zone,spot),'[]') from (
    select o.zone,min(o.spot) spot,count(*) c from grp.orders o join grp.rounds r on r.id=o.round_id join grp.groups g on g.id=r.group_id
    where g.id=gid and g.mode='pick' and not o.cancelled and r.day>grp.today()-14
      and not exists(select 1 from grp.spots x where x.group_id=gid and x.zone=o.zone and grp.nk(x.name)=grp.nk(o.spot))
      and not exists(select 1 from grp.skips k where k.group_id=gid and k.zone=o.zone and k.k=grp.nk(o.spot)) group by o.zone,grp.nk(o.spot)) q $$;
revoke all on function grp.nk(text),grp.news(text) from public;

-- 門市
create function grp.s_json(s text) returns jsonb language plpgsql set search_path='' as $$
declare g grp.groups; out jsonb:='[]'; begin
  for g in select * from grp.groups where s='*' or store=s order by sort loop
    perform grp.cur(g);
    out:=out||jsonb_build_array(grp.g_json(g)||jsonb_build_object('key',g.key,'news',case when s='*' then grp.news(g.id) else '[]' end,'stop',grp.stop_list(g.store),'rounds',(select coalesce(jsonb_agg(grp.rj(r)||jsonb_build_object(
      'orders',(select coalesce(jsonb_agg(grp.oj(o) order by o.id),'[]') from grp.orders o where o.round_id=r.id and not o.cancelled),
      'ticks',(select coalesce(jsonb_object_agg(k,q),'{}') from grp.ticks where round_id=r.id)) order by r.n),'[]') from grp.rounds r where r.group_id=g.id and r.day=grp.today())));
  end loop; return out; end $$;

create function grp.new_sess(s text, own boolean, keep interval) returns text language plpgsql set search_path='' as $$
declare t text:=encode(extensions.gen_random_bytes(24),'hex'); begin
  delete from grp.sess where until<now(); insert into grp.sess values (grp.sha('sess:'||t),s,own,now()+keep); return t; end $$;

create function grp.stf(a text, p jsonb, ip text) returns jsonb language plpgsql set search_path='' as $$
declare s grp.sess; g grp.groups; r grp.rounds; h text; t text; d date:=grp.today(); c time; v time; x jsonb;
begin
  if a='s_info' then return jsonb_build_object('ok',true,'pass',(select jsonb_object_agg(x.store,exists(select 1 from grp.pass q where q.store=x.store)) from (select distinct store from grp.groups) x)); end if;
  if a='s_in' then
    t:=p->>'store';
    if not grp.rate('pw:'||ip,10,interval '10 minutes') or not grp.rate('pws:'||coalesce(t,''),100,interval '10 minutes') then return jsonb_build_object('ok',false,'m','密碼錯太多次，請等 10 分鐘再試'); end if;
    select hash into h from grp.pass where store=t;
    if h is null then return jsonb_build_object('ok',false,'m','這間店還沒設定密碼，請老闆先設定'); end if;
    if h<>extensions.crypt(coalesce(p->>'pw',''),h) then return jsonb_build_object('ok',false,'m','密碼不對'); end if;
    return jsonb_build_object('ok',true,'t',grp.new_sess(t,false,interval '60 days'));
  elsif a='o_in' then
    if not grp.rate('ow:'||ip,20,interval '10 minutes') then return jsonb_build_object('ok',false,'m','請等幾分鐘再試'); end if;
    begin perform public._require_owner(p->>'token'); exception when others then return jsonb_build_object('ok',false,'exp',true,'m','老闆的登入過期了，要重新登入'); end;
    return jsonb_build_object('ok',true,'t',grp.new_sess('*',true,interval '7 days'));
  end if;
  select * into s from grp.sess where hash=grp.sha('sess:'||coalesce(p->>'t','')) and until>now();
  if s.hash is null then return jsonb_build_object('ok',false,'out',true,'m','請重新登入'); end if;
  if a='s_out' then delete from grp.sess where hash=s.hash; return jsonb_build_object('ok',true); end if;

  if a like 'o\_%' then
    if not s.owner then raise exception '只有老闆可以改'; end if;
    if a='o_pw' then
      if not exists(select 1 from grp.groups where store=p->>'store') then raise exception '沒有這間店'; end if;
      if length(coalesce(p->>'pw',''))<6 or length(p->>'pw')>60 then raise exception '密碼至少 6 個字'; end if;
      insert into grp.pass values (p->>'store',extensions.crypt(p->>'pw',extensions.gen_salt('bf',9)),now()) on conflict (store) do update set hash=excluded.hash,set_at=now();
      delete from grp.sess where store=p->>'store';
    elsif a='o_spots' then
      select * into g from grp.groups where id=p->>'gid' and mode='pick'; if g.id is null then raise exception '這個群組不用櫃位名單'; end if;
      if jsonb_typeof(p->'zones') is distinct from 'array' or pg_column_size(p->'zones')>40000 then raise exception '名單格式不對'; end if;
      if not exists(select 1 from jsonb_array_elements(p->'zones') z, jsonb_array_elements_text(z->'s') n where grp.clean(z->>'z',12)<>'' and grp.clean(n,30)<>'') then raise exception '名單不能全部清空'; end if;
      delete from grp.spots where group_id=g.id;
      insert into grp.spots(group_id,zone,name,sort) select g.id,grp.clean(z.v->>'z',12),grp.clean(n.v,30),(z.i*1000+n.i)::int from jsonb_array_elements(p->'zones') with ordinality z(v,i), jsonb_array_elements_text(z.v->'s') with ordinality n(v,i)
        where grp.clean(z.v->>'z',12)<>'' and grp.clean(n.v,30)<>'' on conflict do nothing;
    elsif a='o_bot' then
      t:=encode(extensions.gen_random_bytes(24),'hex'); update grp.cfg set bot_hash=grp.sha('bot:'||t),bot_at=now() where id=1; return jsonb_build_object('ok',true,'key',t);
    elsif a='o_phone' then update grp.cfg set phone_all=(p->>'v')::boolean where id=1;
    elsif a in ('o_spot','o_skip') then
      select * into g from grp.groups where id=p->>'gid' and mode='pick'; h:=grp.clean(p->>'zone',12); t:=grp.clean(p->>'name',30);
      if g.id is null or t='' or not exists(select 1 from grp.spots where group_id=g.id and zone=h) then raise exception '這個櫃位加不進去，請到老闆設定改名單'; end if;
      if a='o_spot' then
        insert into grp.spots(group_id,zone,name,sort) select g.id,h,t,max(sort)+1 from grp.spots where group_id=g.id and zone=h on conflict do nothing;
      else insert into grp.skips values (g.id,h,grp.nk(t)) on conflict do nothing; end if;
    elsif a<>'o_get' then raise exception '不能做這個'; end if;
    return jsonb_build_object('ok',true,'groups',grp.s_json('*'),'pass',(select coalesce(jsonb_object_agg(store,grp.hm(set_at)),'{}') from grp.pass),
      'links',(select jsonb_agg(jsonb_build_object('name',name,'store',store,'key',key) order by sort) from grp.groups),'bot',(select bot_at is not null from grp.cfg),'phone_all',(select phone_all from grp.cfg));
  end if;

  if p ? 'r' then
    select * into r from grp.rounds where id=(p->>'r')::bigint for update; select * into g from grp.groups where id=r.group_id;
  elsif p ? 'gid' then select * into g from grp.groups where id=p->>'gid'; end if;
  if (p ? 'r' or p ? 'gid') and (g.id is null or (s.store<>'*' and g.store<>s.store)) then raise exception '這不是你們店的群組'; end if;
  if a in ('s_time','s_close','s_reopen') and (r.id is null or r.day<>d or exists(select 1 from grp.rounds q where q.group_id=r.group_id and q.day=r.day and q.n>r.n)) then raise exception '這趟已經不能改了'; end if;

  if a='s_time' then
    c:=(p->>'cut')::time; v:=(p->>'arr')::time; if v<c then raise exception '送到的時間要比截單晚'; end if;
    update grp.rounds set cut=grp.at(d,c),arr=grp.at(d,v) where id=r.id;
    if grp.at(d,c)>now() then delete from grp.notices where round_id=r.id and kind in ('ten','end'); end if;
  elsif a='s_close' then update grp.rounds set closed_at=now() where id=r.id and closed_at is null;
  elsif a='s_reopen' then
    update grp.rounds set closed_at=null,cut=greatest(cut,date_trunc('minute',now())+interval '15 minutes') where id=r.id;
    update grp.rounds set arr=greatest(arr,cut) where id=r.id; delete from grp.notices where round_id=r.id and kind in ('ten','end');
  elsif a='s_next' then
    perform 1 from grp.groups where id=g.id for update;
    select * into r from grp.rounds where group_id=g.id and day=d order by n desc limit 1;
    if r.id is not null and grp.is_open(r) then raise exception '這趟還在收單，先截單才能開下一趟'; end if;
    c:=(p->>'cut')::time; v:=(p->>'arr')::time; if grp.at(d,c)<=now() then raise exception '截單時間要比現在晚'; end if; if v<c then raise exception '送到的時間要比截單晚'; end if;
    insert into grp.rounds(group_id,day,n,cut,arr) values (g.id,d,coalesce(r.n,0)+1,grp.at(d,c),grp.at(d,v));
  elsif a='s_done' then update grp.orders set done=(p->>'v')::boolean where id=(p->>'id')::bigint and round_id=r.id;
  elsif a='s_all' then update grp.orders set done=true where round_id=r.id and not cancelled;
  elsif a='s_tick' then
    if (p->>'q')::int>0 then insert into grp.ticks values (r.id,left(p->>'k',300),(p->>'q')::int) on conflict (round_id,k) do update set q=excluded.q; else delete from grp.ticks where round_id=r.id and k=left(p->>'k',300); end if;
  elsif a='s_stop' then
    if (p->>'v')::boolean then insert into grp.stops values (g.store,(p->>'m')::int,d) on conflict do nothing; else delete from grp.stops where store=g.store and menu_id=(p->>'m')::int and day=d; end if;
  elsif a='s_def' then
    c:=(p->>'cut')::time; v:=(p->>'arr')::time; if v<c then raise exception '送到的時間要比截單晚'; end if;
    update grp.groups set cut=c,arr=v,auto=(p->>'auto')::boolean where id=g.id;
  elsif a not in ('s_load','s_poll') then raise exception '不能做這個'; end if;
  x:=jsonb_build_object('ok',true,'now',extract(epoch from now())::bigint,'store',s.store,'owner',s.owner,'groups',grp.s_json(s.store));
  if a='s_load' then update grp.orders set phone='' where phone<>'' and created_at<now()-interval '7 days'; x:=x||jsonb_build_object('menu',grp.menu_json()); end if;
  return x;
end $$;

create table grp.calls(store text not null, day date not null, leased timestamptz, sent timestamptz, primary key(store,day));
alter table grp.calls enable row level security;

-- 幹部機器人來問「現在該喊什麼」。拿到的先保留 3 分鐘，喊完回報才算喊過
create function grp.bot(a text, p jsonb, ip text) returns jsonb language plpgsql set search_path='' as $$
declare h text; u text; r record; kd text; msgs jsonb:='[]'; tx text; cl time;
begin
  select bot_hash,store_url,call_at into h,u,cl from grp.cfg;
  if h is null or h<>grp.sha('bot:'||coalesce(p->>'k','')) then
    return jsonb_build_object('ok',false,'m','金鑰不對'); end if;
  if a='bot_done' then
    update grp.notices n set sent=now() from jsonb_array_elements_text(coalesce(p->'ids','[]')) i where n.round_id::text||':'||n.kind=i and n.sent is null;
    update grp.calls c set sent=now() from jsonb_array_elements_text(coalesce(p->'ids','[]')) i where 'call:'||c.store||':'||c.day=i and c.sent is null; return jsonb_build_object('ok',true);
  end if;
  perform pg_advisory_xact_lock(724001);
  -- 每天固定時間請門市去群組貼開團的話；那時候沒有在收單的群組就不提
  if (now() at time zone 'Asia/Taipei')::time>=cl and (now() at time zone 'Asia/Taipei')::time<cl+interval '1 hour' then
    perform grp.cur(g) from grp.groups g;
    for r in select g.store gs,string_agg(g.name,'、' order by g.sort) names from grp.groups g join grp.rounds q on q.group_id=g.id and q.day=grp.today() where grp.is_open(q) and q.cut>now()+interval '10 minutes' group by g.store order by min(g.sort) loop
      continue when exists(select 1 from grp.calls where store=r.gs and day=grp.today() and (sent is not null or leased>now()-interval '3 minutes'));
      insert into grp.calls values (r.gs,grp.today(),now(),null) on conflict (store,day) do update set leased=now();
      msgs:=msgs||jsonb_build_array(jsonb_build_object('id','call:'||r.gs||':'||grp.today(),'store',r.gs,'text',format(E'請幹部到叫飲料群組貼開團的話：%s。\n打開這頁，選群組，按「複製開團的話」就能貼：%s',r.names,u)));
    end loop;
  end if;
  for r in select q.*,g.name,g.store gs,grp.is_open(q) op,(select count(*) from grp.orders o where o.round_id=q.id and not o.cancelled) cnt,(select coalesce(sum(cups),0) from grp.orders o where o.round_id=q.id and not o.cancelled) cu,(select coalesce(sum(amount),0) from grp.orders o where o.round_id=q.id and not o.cancelled) am
     from grp.rounds q join grp.groups g on g.id=q.group_id where q.day=grp.today() order by q.id loop
    continue when r.cnt=0;
    kd:=case when not r.op then 'end' when r.cut-now()<=interval '10 minutes' then 'ten' else 'first' end;
    continue when exists(select 1 from grp.notices where round_id=r.id and kind=kd and (sent is not null or leased>now()-interval '3 minutes'));
    continue when kd='first' and exists(select 1 from grp.notices where round_id=r.id);
    insert into grp.notices values (r.id,kd,now(),null) on conflict (round_id,kind) do update set leased=now();
    tx:=case kd when 'first' then format(E'%s有人點了，第 %s 趟，%s 截單。\n看總單：%s',r.name,r.n,grp.hm(r.cut),u)
      when 'ten' then format(E'%s %s 截單，剩不到 10 分鐘，目前 %s 張單 %s 杯。\n看總單：%s',r.name,grp.hm(r.cut),r.cnt,r.cu,u)
      else format(E'%s第 %s 趟截單了，共 %s 杯 %s 元，%s 張單，約 %s 送到。\n照總單打進肚肚：%s',r.name,r.n,r.cu,r.am,r.cnt,grp.hm(r.arr),u) end;
    msgs:=msgs||jsonb_build_array(jsonb_build_object('id',r.id||':'||kd,'store',r.gs,'text',tx));
  end loop;
  return jsonb_build_object('ok',true,'msgs',msgs);
end $$;

create function public.drink_api(p jsonb, p_ip text) returns jsonb language plpgsql security definer set search_path='' as $$
declare a text:=p->>'a';
begin
  -- 放在外層：就算裡面出錯退回，次數也照算
  if not grp.rate('all:'||p_ip,4000,interval '10 minutes') then return jsonb_build_object('ok',false,'m','太多人同時在用，請等幾分鐘再試'); end if;
  begin
  if a in ('load','poll','send','cancel') then return grp.cust(a,p,p_ip);
  elsif a like 's\_%' or a like 'o\_%' then return grp.stf(a,p,p_ip);
  elsif a in ('bot','bot_done') then return grp.bot(a,p,p_ip);
  end if;
  return jsonb_build_object('ok',false,'m','不能做這個');
exception when raise_exception then return jsonb_build_object('ok',false,'m',sqlerrm);
  when unique_violation then return jsonb_build_object('ok',false,'m','剛剛已經送過了，請重新打開頁面看一下');
  when data_exception then return jsonb_build_object('ok',false,'m','資料格式不對，請重新打開頁面');
  end;
end $$;
revoke all on function public.drink_api(jsonb,text) from public, anon, authenticated;
grant execute on function public.drink_api(jsonb,text) to service_role;
revoke all on all functions in schema grp from public;
