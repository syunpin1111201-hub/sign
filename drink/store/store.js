'use strict';
{
const TK='drink_store_t',root=new URL('../',location.href).href;
let T=mem.get(TK),me=null,GS=[],gid=mem.get('drink_store_g'),tab='i',tr={},set=null,busy=false,pend=0,seeMsg=false;
const call=(a,b)=>api(a,{t:T,...b});
const G=()=>GS.find(g=>g.id===gid)||GS[0];
const shown=()=>{const r=G().rounds;return r.find(x=>x.id===tr[gid])||r.at(-1)};
const isOff=t=>t.closed||nowS()>=t.cut_at;
const O=t=>t.orders,sumA=a=>a.reduce((s,o)=>s+o.amt,0),sumC=a=>a.reduce((s,o)=>s+o.cups,0);
const zi=z=>{const i=G().zones.findIndex(x=>x.z===z);return i<0?99:i};
const sorted=t=>[...O(t)].sort((a,b)=>zi(a.zone)-zi(b.zone)||a.spot.localeCompare(b.spot,'zh-Hant',{numeric:true}));
const flags=o=>[o.inv!=='紙本發票'&&(o.inv+(o.tax?' '+o.tax:'')),o.pt&&'要集點'].filter(Boolean);
const spec=t=>sorted(t).filter(o=>flags(o).length),norm=t=>O(t).filter(o=>!flags(o).length);
const tally=os=>{const r={};for(const o of os)for(const l of o.items){const k=l.n+'|'+desc(l),x=r[k]??={l:{...l,q:0},k,w:[]};x.l.q+=l.q;x.w.push(`${loc(o)} ${l.q}`)}return Object.values(r).sort((a,b)=>a.l.m-b.l.m||a.k.localeCompare(b.k,'zh-Hant'))};
const short=l=>[l.n+(l.o?` ${l.o}`:''),l.sw.startsWith('黑糖')?'黑糖甜':l.sw.startsWith('固定')?'固定甜':l.sw.replace('分糖','分'),l.ice,l.bai&&'+白玉',l.er&&'+ㄦㄦ菌'].filter(Boolean).join(' ')+` ×${l.q}`+(l.note?`（${l.note}）`:'');
const ordTxt=o=>[`【${loc(o)}】`,...o.items.map(short),`${o.cups}杯 ${o.amt}元${flags(o).length?'｜'+flags(o).join('｜'):''}`].join('\n');
const text=t=>[`${G().name} 第${t.n}趟 約${t.arr}送`,`共 ${sumC(O(t))} 杯 ${sumA(O(t))} 元，${O(t).length} 張單`,'',...(norm(t).length?['── 合併打 ──',...tally(norm(t)).map(x=>short(x.l)),'']:[]),...(spec(t).length?['── 單獨打 ──',...spec(t).flatMap(o=>[ordTxt(o),''])]:[]),'── 分裝，各櫃位 ──',...sorted(t).flatMap(o=>[ordTxt(o),''])].join('\n');
const card=o=>`<article class="ord ${o.done?'done':''}"><h3>${esc(loc(o))}</h3><p class="small">${o.at} 送出${o.upd?`，${o.upd} 改過`:''}</p>${lines(o.items)}<div class="sum num"><span>${o.cups} 杯</span><span>${o.amt} 元</span></div>${flags(o).length?`<p class="flag">${esc(flags(o).join('、'))}</p>`:''}${o.phone?`<p class="mt">${o.pt?'會員電話':'電話'} <a class="tel num" href="tel:${esc(o.phone)}">${esc(o.phone)}</a></p>`:''}<label class="chk"><input type="checkbox" data-done="${o.id}" ${o.done?'checked':''}>已打進肚肚</label></article>`;
const unset=()=>pw?[...new Set(GS.map(g=>g.store))].filter(n=>!pw[n]):[];
/* 老闆才有的一條，不用滑就看得到；有店還沒設密碼就變成提醒 */
const bar=()=>{if(!me.owner||set)return'';const n=unset();return`<button class="own ${n.length?'need':''}" type="button" data-a="openSet"><span class="wrap"><span>${n.length?`<b>${n.length>1?'兩間店都':esc(n[0])}還沒設密碼</b><small>設好員工才打得開這一頁</small>`:'<b>老闆設定</b><small>密碼、時間、櫃位、網址</small>'}</span><i>${n.length?'去設密碼':'打開'}</i></span></button>`};
const top=()=>`${bar()}<div class="gs"><div class="wrap">${GS.map(g=>{const t=g.rounds.at(-1);return`<button type="button" data-g="${esc(g.id)}" aria-pressed="${!set&&g===G()}">${esc(g.name)}<small>${t?`${isOff(t)?'已截單':t.cut+' 截'}，${sumC(t.orders)} 杯`:'還沒開'}</small></button>`}).join('')}</div></div>`;
const view=()=>{const g=G(),t=shown();let h=top();
 if(!t)return h+`<div class="head"><div class="wrap"><h1>${esc(g.name)}</h1><p class="who">今天還沒開始收單</p></div></div><section><div class="wrap">${nextForm()}</div></section>`+foot();
 const last=t===g.rounds.at(-1),off=!last||isOff(t),all=O(t),dn=all.filter(o=>o.done).length;
 h+=`<div class="head"><div class="wrap"><h1>${esc(g.name)}</h1><p class="who">${esc(g.store)}門市，第 ${t.n} 趟，${off?'已截單':`收單中，${t.cut} 自動截單`}</p>
 <div class="figs num"><div><b>${sumC(all)}</b><span>杯</span></div><div><b>${sumA(all)}</b><span>元</span></div><div><b>${all.length}</b><span>張單</span></div><div><b>${dn}/${all.length}</b><span>已打肚肚</span></div></div>
 ${g.rounds.length>1?`<div class="trips">${g.rounds.map(x=>`<button type="button" data-tr="${x.id}" aria-pressed="${x===t}">第 ${x.n} 趟，${x.arr} 送</button>`).join('')}</div>`:''}</div></div>`;
 if(last)h+=`<section class="place"><div class="wrap">${off?`<h2>這趟已截單</h2><label class="lab" for="gm">貼到 LINE 群組的話</label><textarea id="gm" class="fld" rows="2" readonly>這趟已經截單囉，飲料大約 ${t.arr} 送到，謝謝大家。</textarea><button class="btn tea mt" type="button" data-a="copyMsg">複製這段話</button><div class="row2"><button class="btn" type="button" data-a="askNext">開下一趟</button><button class="btn alt" type="button" data-a="reopen">這趟再收一下</button></div><p class="small mt">開下一趟後，客人用同一個網址就能再點，單子分開算。</p>`
  :`<div class="ctl"><label><span class="lab" style="margin-top:0">截單時間</span><input id="cut" class="fld" type="time" value="${t.cut}"></label><label><span class="lab" style="margin-top:0">大約送到</span><input id="arr" class="fld" type="time" value="${t.arr}"></label><button class="btn" type="button" data-a="askClose" style="grid-column:1/-1">現在就截單</button></div><p class="small mt">改時間只影響這一趟。按截單後，客人馬上不能再點、不能改。</p>`}</div></section>${off?'':msgBox(g,t)}`;
 h+=newSpots(g);
 const TB=[['i','合併總單'],['s','依櫃位'],['t','文字單'],['x','今天沒賣']];
 h+=`<div class="wrap" style="padding-bottom:30px"><div class="tabs" role="tablist">${TB.map(([k,n])=>`<button type="button" role="tab" data-tab="${k}" aria-selected="${tab===k}">${n}</button>`).join('')}</div>`;
 if(tab==='x')h+=`<p style="padding:14px 0 4px">勾起來的品項，${esc(g.store)}的客人今天會看到「今天沒賣」，點不下去。明天會自動恢復。</p>${CATS.map(c=>`<h3 style="font-size:17px;padding-top:14px">${esc(c.t)}</h3><div style="columns:2 150px">${LIST.filter(m=>m.cat===c.id).map(m=>`<label class="chk" style="break-inside:avoid"><input type="checkbox" data-stop="${m.id}" ${g.stop.includes(m.id)?'checked':''}>${esc(m.n)}</label>`).join('')}</div>`).join('')}`;
 else if(!all.length)h+='<p style="padding:34px 0">這趟還沒有人點。有人點了，這裡幾秒內就會出現，不用重新整理。</p>';
 else if(tab==='s')h+=`<div class="grid">${sorted(t).map(card).join('')}</div>`;
 else if(tab==='t')h+=`<div style="padding-top:14px"><button class="btn tea" type="button" data-a="copy">複製整張</button><textarea class="out mt" id="out" readonly aria-label="文字單">${esc(text(t))}</textarea></div>`;
 else{const sp=spec(t),no=norm(t),tk=t.ticks||{};
  if(!off)h+='<p class="hot" style="padding-top:14px;font-weight:600">還在收單，數字還會變。截單後再打進肚肚。</p>';
  h+=`<p style="padding:14px 0 4px">同品項、同甜度、同冰塊已經併在一起，照菜單順序排。打好一行勾一行。</p>${no.length?`<h2 style="margin-top:14px">合併打，${sumC(no)} 杯 ${sumA(no)} 元</h2>`:''}${tally(no).map(x=>{const ok=tk[x.k]===x.l.q;return`<label class="it ${ok?'ok':''}"><input type="checkbox" data-tick="${esc(x.k)}" data-c="${x.l.q}" ${ok?'checked':''}><span><b>${esc(x.l.n)}</b><span class="spec">${[x.l.o,x.l.sw,x.l.ice,x.l.bai&&'加白玉',x.l.er&&'加ㄦㄦ益生菌',x.l.note&&'備註：'+x.l.note].filter(Boolean).map(v=>`<i>${esc(v)}</i>`).join('')}</span><span class="small">${esc(x.w.join('、'))}</span></span><span class="n num">${x.l.q}</span></label>`}).join('')}
  ${sp.length?`<h2 style="margin-top:26px">單獨打，${sp.length} 張</h2><p class="small">用載具、打統編、要集點的要自己一張，沒有算進上面。</p><div class="grid">${sp.map(card).join('')}</div>`:''}<div class="sum num"><span>全部打完對一下：${sumC(all)} 杯</span><span>${sumA(all)} 元</span></div><button class="btn tea mt" type="button" data-a="allDone" ${off?'':'disabled'}>整趟都打進肚肚了</button>`}
 return h+'</div>'+foot()};
const foot=()=>`<div class="wrap" style="padding-bottom:40px"><button class="lnk small" type="button" data-a="out">登出</button></div>`;
/* 貼到叫飲料群組的話，網址和時間照這一趟帶 */
const part=h=>h<5?'凌晨':h<12?'上午':h<13?'中午':h<18?'下午':'晚上';
const say=(t,ref)=>{const h=+t.slice(0,2),m=+t.slice(3),p=part(h);return(ref&&part(+ref.slice(0,2))===p?'':p+' ')+`${h>12?h-12:h||12} 點${m===30?'半':m?` ${m} 分`:''}`};
const url=g=>root+'?g='+g.key;
const openMsg=(g,t)=>`大家好，今天的飲料${t.n>1?'再開一趟':'開始點'}囉！\n\n點這裡選飲料：${url(g)}\n\n${say(t.cut)}結單，大約 ${say(t.arr,t.cut)}送到你的${g.spot_label}${g.one?'，一杯也送':''}。\n${g.mode==='pick'?`選好${g.spot_label}跟飲料`:`填好${g.id==='jg'?'店名和門牌':'攤位在哪'}，選好飲料`}按送出就好，送到再付錢。`;
const lastMsg=(g,t)=>`${say(t.cut)}就結單囉，還沒點的快來！\n\n點這裡選飲料：${url(g)}\n\n${say(t.cut,t.cut)}一到我們就開始做，大約 ${say(t.arr,t.cut)}送到。`;
const msgBox=(g,t)=>`<section><div class="wrap"><h2>貼到${esc(g.name)}群組</h2><div class="row2" style="margin-top:0"><button class="btn tea" type="button" data-a="copyOpen">複製開團的話</button><button class="btn alt" type="button" data-a="copyLast">複製快結單的話</button></div><button class="lnk small" type="button" data-a="seeMsg">${seeMsg?'收起來':'先看內容'}</button>${seeMsg?`<label class="lab" for="m1">開團</label><textarea id="m1" class="fld msg" rows="7" readonly>${esc(openMsg(g,t))}</textarea><label class="lab" for="m2">結單前 30 分鐘左右再貼一次</label><textarea id="m2" class="fld msg" rows="6" readonly>${esc(lastMsg(g,t))}</textarea>`:''}</div></section>`;
const newSpots=g=>me.owner&&g.news&&g.news.length?`<section><div class="wrap"><h2>客人自己填的${esc(g.spot_label)}</h2><p class="small">按一下就加進名單，下次大家直接點，不用再打。</p>${g.news.map((n,i)=>`<div class="nw"><b>${esc(n.z)} ${esc(n.s)}</b><button class="btn tea" type="button" data-add="${i}" data-gid="${esc(g.id)}">加進名單</button><button class="lnk small" type="button" data-skip="${i}" data-gid="${esc(g.id)}">不用</button></div>`).join('')}</div></section>`:'';
const nextForm=()=>{const b=Math.min(1380,Math.ceil((toMin(nowT())+60)/10)*10),g=G(),d=toMin(g.cut)>toMin(nowT())&&!g.rounds.length;return`<h2>${g.rounds.length?`開第 ${g.rounds.at(-1).n+1} 趟`:'開始收單'}</h2><div class="ctl" style="grid-template-columns:1fr 1fr"><label><span class="lab">截單時間</span><input id="nc" class="fld" type="time" value="${d?g.cut:toT(b)}"></label><label><span class="lab">大約送到</span><input id="na" class="fld" type="time" value="${d?g.arr:toT(b+60)}"></label></div><button class="btn mt" type="button" data-a="next">開始收單</button>`};
/* 老闆設定 */
const setView=()=>{const s=set,g=GS.find(x=>x.id===s.g&&x.mode==='pick')||GS.find(x=>x.mode==='pick');s.g=g.id;
 return top()+`<div class="head"><div class="wrap"><h1>老闆設定</h1><p class="who">這一頁只有你的老闆帳號看得到</p><button class="btn tea mt" type="button" data-a="closeSet">回到點單</button></div></div><div class="wrap">
 <div class="card"><h2>門市密碼</h2><p class="small">門市用這組密碼打開這一頁。改密碼後，那間店已登入的裝置要重新輸入。</p>${[...new Set(GS.map(x=>x.store))].map((n,i)=>`<label class="lab" for="pw${i}">${esc(n)}：${s.pass[n]?'已設定':'<span class="hot">還沒設定</span>'}</label><div style="display:grid;grid-template-columns:1fr 92px;gap:8px"><input id="pw${i}" class="fld" type="text" autocomplete="off" autocapitalize="off" maxlength="60" placeholder="至少 6 個字"><button class="btn tea" type="button" data-pw="${i}" data-store="${esc(n)}">存</button></div>`).join('')}</div>
 <div class="card"><h2>每天固定的時間</h2><p class="small">每天第一趟照這個時間，從明天開始算。今天的到各群組那頁改。</p>${GS.map(x=>`<p class="lab">${esc(x.name)}</p><div style="display:grid;grid-template-columns:1fr 1fr 76px;gap:8px"><input class="fld" type="time" id="dc-${esc(x.id)}" value="${x.cut}" aria-label="截單"><input class="fld" type="time" id="da-${esc(x.id)}" value="${x.arr}" aria-label="送到"><button class="btn tea" type="button" data-def="${esc(x.id)}">存</button></div><label class="chk"><input type="checkbox" id="dk-${esc(x.id)}" ${x.auto?'checked':''}>每天自動開始收單</label>`).join('')}</div>
 <div class="card"><h2>櫃位名單</h2><div class="chips">${GS.filter(x=>x.mode==='pick').map(x=>`<button class="chip" type="button" data-sg="${esc(x.id)}" aria-pressed="${x===g}">${esc(x.name)}</button>`).join('')}</div><p class="small mt">一行一個${esc(g.spot_label)}，刪掉或直接改字都可以，改完按最下面的存。</p>${g.zones.map((z,i)=>`<label class="lab" for="z${i}">${esc(z.z)}（${z.s.length}）</label><textarea id="z${i}" class="fld" data-zone="${esc(z.z)}" rows="${Math.min(12,z.s.length+1)}">${esc(z.s.join('\n'))}</textarea>`).join('')}<label class="lab" for="znew">多加一個${esc(g.zone_label)}（可不填）</label><input id="znew" class="fld" maxlength="12"><textarea id="znews" class="fld mt" rows="3" aria-label="新的名單"></textarea><button class="btn mt" type="button" data-a="saveSpots">存${esc(g.name)}的名單</button></div>
 <div class="card"><h2>手機號碼</h2><label class="chk"><input type="checkbox" id="pall" ${s.phone_all?'checked':''}>每個人都要填</label><p class="small">不勾的話，只有要集點的人一定要填。號碼放 7 天就會自動清掉。</p></div>
 <div class="card"><h2>網址</h2>${s.links.map(l=>`<p class="lab">${esc(l.name)}</p><p class="brk small">${esc(root+'?g='+l.key)}</p><button class="lnk" type="button" data-copy="${esc(root+'?g='+l.key)}">複製</button>`).join('')}</div>
 <div class="card"><h2>幹部機器人的鑰匙</h2><p class="small">要讓機器人在門市大群喊單時才需要。${s.bot?'已經有一把，再按會換新的，舊的就不能用。':'還沒做過。'}鑰匙只會顯示一次，貼到機器人的設定裡就好，不要傳到群組。</p>${s.key?`<p class="fix brk">${esc(s.key)}</p><button class="btn tea mt" type="button" data-copy="${esc(s.key)}">複製鑰匙</button>`:`<button class="btn alt mt" type="button" data-a="bot">${s.bot?'換一把新的':'做一把鑰匙'}</button>`}</div></div>`+foot()};
const V2='../../app/v2/';
let pw=null,bad='',want=false,lg=false;/* pw：哪間店設過密碼；bad：過期的老闆登入；want：按了去登入，回來就自動打開 */
const v2=()=>{try{const x=JSON.parse(mem.get('v2_me'));return x&&x.token&&x.role==='老闆'?x.token:''}catch{return''}};
const login=(e='')=>{me=null;lg=true;const t=v2(),own=t&&t!==bad,st=mem.get('drink_store_s'),none=pw&&!Object.values(pw).some(Boolean);
 const so=`<section class="place"><div class="wrap"><h2>老闆</h2>${none?'<p>兩間店都還沒有密碼，要先用你的老闆帳號打開，設好才能用。</p>':''}${own?'<button class="btn tea mt" type="button" data-a="owner">用老闆帳號打開</button>':`<p class="${t?'hot':''}">${t?'你在新版 App 的登入過期了，重新登入一次就好。':'要先在這個瀏覽器登入新版 App。'}</p><a class="btn tea mt" href="${V2}" target="_blank" rel="noopener" data-v2="1">登入新版 App</a><p class="small mt">登入好再回到這一頁，會自動打開。</p>`}</div></section>`;
 const ss=`<section><div class="wrap"><h2>門市</h2><span class="lab">哪一間店</span><div class="chips">${['熱河','鳳山中山'].map(s=>`<button class="chip" type="button" data-st="${s}" aria-pressed="${st===s}">${s}</button>`).join('')}</div>${st&&pw&&!pw[st]?`<p class="fix">${esc(st)}還沒設定密碼，要老闆先設定，門市才能打開。</p>`:`<label class="lab" for="pw">密碼</label><input id="pw" class="fld" type="password" autocomplete="current-password"><button class="btn mt" type="button" data-a="login">打開</button>`}</div></section>`;
 $('#store').innerHTML=`<div class="head"><div class="wrap"><h1>群組點單</h1><p class="who">門市頁，員工用</p></div></div>${e?`<section style="padding-bottom:0"><div class="wrap"><p class="err" role="alert">${esc(e)}</p></div></section>`:''}${none?so+ss:ss+so}`;
 if(!pw)api('s_info').then(j=>{if(!j.ok)return;pw=j.pass;if(lg&&!$('#pw')?.value&&!busy)login(e)})};
/* 從新版 App 登入回來 */
const back=()=>{if(!document.hidden&&lg&&want&&!busy){const t=v2();if(t&&t!==bad)A.owner()}};
const typing=()=>/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName||'')&&!['checkbox'].includes(document.activeElement.type)&&!document.activeElement.readOnly;
let last='';
const sig=()=>JSON.stringify([GS,GS.map(g=>g.rounds.map(isOff))]);
const draw=()=>{last=sig();const y=scrollY,x=$('.gs .wrap')?.scrollLeft||0;$('#store').innerHTML=set?setView():view();const n=$('.gs .wrap');if(n)n.scrollLeft=x;scrollTo(0,y)};
const take=j=>{setNow(j.now);if(j.menu)setMenu(j.menu);GS=j.groups;if('owner' in j)me={owner:j.owner,store:j.store};if(!GS.some(g=>g.id===gid))gid=GS[0]?.id};
const fail=j=>{if(j.out){T=null;mem.del(TK);set=null;login(j.m)}else toast(j.m)};
const act=async(a,b,ok)=>{pend++;const j=await call(a,b);pend--;if(!j.ok){fail(j);if(!j.out&&me)draw();return false}if(!pend){take(j);draw()}if(ok)toast(ok);return j};
const start=async()=>{if(!T)return login();const j=await call('s_load');if(!j.ok){if(j.out)return fail(j);$('#store').innerHTML=`<section><div class="wrap"><p>${esc(j.m)}</p><button class="btn mt" type="button" data-a="again">再試一次</button></div></section>`;return}take(j);if(me.owner&&!pw){const p=await api('s_info');if(p.ok)pw=p.pass}draw()};
const enter=async(a,b)=>{if(busy)return;busy=true;const j=await api(a,b);busy=false;if(!j.ok){if(j.exp){bad=b.token;return login()}return login(j.m)}lg=false;want=false;T=j.t;mem.set(TK,T);await start();if(a==='o_in'&&me&&pw&&unset().length)await A.openSet()};
const show=h=>{const d=$('#dl');d.innerHTML=`<div class="dlg">${h}<div style="height:18px"></div></div>`;if(!d.open)d.showModal()},shut=()=>{const d=$('#dl');if(d.open)d.close()};
const last1=()=>G().rounds.at(-1);
const A={again:start,close:shut,
 login(){const s=mem.get('drink_store_s');if(!s)return login('先選哪一間店');enter('s_in',{store:s,pw:$('#pw').value})},
 owner(){let k='';try{k=JSON.parse(mem.get('v2_me')).token}catch{}return enter('o_in',{token:k})},
 async out(){await call('s_out');T=null;mem.del(TK);set=null;login()},
 askClose(){const t=last1();show(`<h2>現在就截單嗎？</h2><p>${esc(G().name)}第 ${t.n} 趟目前 ${sumC(O(t))} 杯。截單後客人馬上不能再點。</p><div class="row2"><button class="btn" type="button" data-a="closeT">現在截單</button><button class="btn alt" type="button" data-a="close">先不要</button></div>`)},
 closeT(){shut();act('s_close',{r:last1().id},'已截單，客人那邊也停了')},
 async reopen(){const j=await act('s_reopen',{r:last1().id});if(j)toast(`繼續收到 ${last1().cut}`)},
 askNext(){show(nextForm()+'<button class="btn alt mt" type="button" data-a="close">先不要</button>')},
 async next(){const b={gid:G().id,cut:$('#nc').value,arr:$('#na').value};if(!b.cut||!b.arr)return toast('時間還沒填');shut();const j=await act('s_next',b);if(j){delete tr[gid];draw();scrollTo(0,0);toast(`第 ${last1().n} 趟開始收單`)}},
 allDone(){act('s_all',{r:shown().id},'整趟都標成打好了')},
 seeMsg(){seeMsg=!seeMsg;draw()},
 copyOpen(){copyText(openMsg(G(),last1()),$('#m1'),()=>{seeMsg=true;draw();return $('#m1')})},copyLast(){copyText(lastMsg(G(),last1()),$('#m2'),()=>{seeMsg=true;draw();return $('#m2')})},
 copyMsg(){copyText($('#gm').value,$('#gm'))},copy(){copyText($('#out').value,$('#out'))},
 async openSet(){const j=await call('o_get');if(!j.ok)return fail(j);set={g:set?.g,pass:j.pass,links:j.links,bot:j.bot,phone_all:j.phone_all};pw=j.pass;take(j);draw();scrollTo(0,0)},
 closeSet(){set=null;draw();scrollTo(0,0)},
 async saveSpots(){const z=[...document.querySelectorAll('[data-zone]')].map(e=>({z:e.dataset.zone,s:e.value.split('\n').map(x=>x.trim()).filter(Boolean)}));const n=$('#znew').value.trim();if(n)z.push({z:n,s:$('#znews').value.split('\n').map(x=>x.trim()).filter(Boolean)});await act('o_spots',{gid:set.g,zones:z},'名單存好了')},
 async bot(){const j=await call('o_bot');if(!j.ok)return fail(j);set.key=j.key;set.bot=true;draw()}};
document.addEventListener('click',async ev=>{if(ev.target===$('#dl'))return shut();const b=ev.target.closest('button');if(!b||b.disabled)return;const d=b.dataset;
 if(d.a)A[d.a]?.();
 else if(d.st){mem.set('drink_store_s',d.st);login()}
 else if(d.g){gid=d.g;set=null;mem.set('drink_store_g',gid);draw();scrollTo(0,0)}
 else if(d.tr){tr[gid]=+d.tr;draw()}
 else if(d.tab){tab=d.tab;draw()}
 else if(d.sg){set.g=d.sg;draw()}
 else if(d.add||d.skip){const g=GS.find(x=>x.id===d.gid),n=g.news[+(d.add||d.skip)];act(d.add?'o_spot':'o_skip',{gid:g.id,zone:n.z,name:n.s},d.add?`${n.s} 加進 ${n.z} 的名單了`:'好，這個不加')}
 else if(d.copy)copyText(d.copy);
 else if(d.pw){const v=$('#pw'+d.pw).value;if(v.length<6)return toast('密碼至少 6 個字');const j=await call('o_pw',{store:d.store,pw:v});if(!j.ok)return fail(j);set.pass=j.pass;pw=j.pass;draw();toast(d.store+'密碼設好了')}
 else if(d.def)act('s_def',{gid:d.def,cut:$('#dc-'+d.def).value,arr:$('#da-'+d.def).value,auto:$('#dk-'+d.def).checked},'存好了')});
document.addEventListener('keydown',ev=>{if(ev.key==='Enter'&&ev.target.id==='pw')A.login()});
document.addEventListener('change',ev=>{const e=ev.target,d=e.dataset,i=e.id;
 if((i==='cut'||i==='arr')&&e.value){let c=$('#cut').value,v=$('#arr').value;if(v<c)v=toT(toMin(c)+60);e.blur();act('s_time',{r:last1().id,cut:c,arr:v},i==='cut'?'截單時間改好了':'送達時間改好了')}
 else if(i==='pall'){set.phone_all=e.checked;act('o_phone',{v:e.checked},'存好了')}
 else if(d.done)act('s_done',{r:shown().id,id:+d.done,v:e.checked});
 else if(d.tick!==undefined)act('s_tick',{r:shown().id,k:d.tick,q:e.checked?+d.c:0});
 else if(d.stop)act('s_stop',{gid:G().id,m:+d.stop,v:e.checked})});
/* 每 10 秒拿一次新單 */
const poll=async()=>{if(!me||set||pend||busy||document.hidden)return;const j=await call('s_poll');if(!j.ok){if(j.out)fail(j);return}if(pend||set||!me)return;take(j);if(sig()!==last&&!typing())draw()};
setInterval(poll,10000);document.addEventListener('visibilitychange',()=>{poll();back()});addEventListener('storage',back);addEventListener('focus',back);addEventListener('pageshow',back);
document.addEventListener('click',ev=>{if(ev.target.closest('[data-v2]'))want=true});
start();
}
