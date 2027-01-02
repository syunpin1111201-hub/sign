'use strict';
{
const KEY=new URLSearchParams(location.search).get('g')||'';
let dev=mem.get('drink_dev');if(!dev){dev=[...crypto.getRandomValues(new Uint8Array(20))].map(b=>b.toString(16).padStart(2,'0')).join('');mem.set('drink_dev',dev)}
const SK='drink_c_'+KEY;
let needPhone=true,G=null,R=null,mine=null,old=[],stop=[],q='',dr=null,ed=false,busy=false;
let S={zone:'',spot:'',own:0,cart:[],F:{inv:'紙本發票',tax:'',pt:0,phone:mem.get('drink_phone')||''}};
try{const x=JSON.parse(mem.get(SK));if(x&&Array.isArray(x.cart))S={...S,...x,F:{...S.F,...x.F}}}catch{}
const save=()=>mem.set(SK,JSON.stringify(S));
const call=(a,b)=>api(a,{g:KEY,d:dev,...b});
const isOff=()=>!R||R.closed||nowS()>=R.cut_at;
const amt=a=>a.reduce((s,l)=>s+l.q*price(l),0);
const ordering=()=>!isOff()&&(!mine||ed);
const take=j=>{setNow(j.now);const was=R&&R.id;R=j.round;mine=j.mine;old=j.old||[];stop=j.stop||[];needPhone=!!j.need_phone;if(j.group)G=j.group;if(G.mode==='pick'&&S.own&&G.zones.some(z=>z.z===S.zone&&z.s.includes(S.spot)))S.own=0;if(j.menu){setMenu(j.menu);S.cart=S.cart.filter(l=>M[l.m])}if(was&&R&&was!==R.id)ed=false;if(ed&&(!mine||isOff())){ed=false;S.cart=[]}};
const sig=()=>JSON.stringify([R,mine,old,stop,isOff()]);

const left=()=>{const m=Math.max(1,Math.ceil((R.cut_at-nowS())/60));return m>=60?`${m/60|0} 小時${m%60?` ${m%60} 分`:''}`:`${m} 分鐘`};
const view=()=>{const off=isOff(),my=mine;
 let h=`<div class="head ${off?'off':''}"><div class="wrap"><h1>${esc(G.name)}點飲料</h1><p class="who">八曜和茶 ${esc(G.store)}門市</p>
 ${R?`<div class="times num"><div><span>截單</span><b>${off?'已截單':R.cut}</b></div><div><span>大約送到</span><b>${R.arr}</b></div></div>`:''}
 <p class="left" id="left">${!R?'今天還沒開始收單':off?(my?'這趟已截單，飲料準備中':'這趟已截單'):`還有 ${left()}${G.one?'，一杯也送':''}`}</p></div></div>`;
 if(my&&!ed)h+=`<section class="mine"><div class="wrap"><h2>${off?'你的單，準備中':'你的單已送出'}</h2><p>${esc(loc(my))}，${my.at} 送出${my.upd?`，${my.upd} 改過`:''}</p>${lines(my.items)}<div class="sum num"><span>${my.cups} 杯</span><span>${my.amt} 元</span></div><p class="small">${esc(my.inv)}${my.tax?' '+esc(my.tax):''}${my.pt?'、要集點':''}${my.phone?'，手機 '+esc(my.phone):''}。送到時再付款。</p>
 ${off||my.done?`<p class="mt">${off?'已經不能改了':'門市已經在打這張單了'}，有急事請打電話 <a href="tel:${esc(G.phone)}">${esc(G.phone)}</a>。</p>`:`<div class="row2"><button class="btn" data-a="edit" type="button">修改</button><button class="btn alt" data-a="cancel" type="button">取消這張單</button></div><p class="small mt">${R.cut} 截單前都可以改，門市可能會提早截單。</p>`}</div></section>`;
 if(!my&&off)h+=`<section><div class="wrap"><h2>${R?'晚了一步，這趟收單結束了':'今天還沒開始收單'}</h2><p>門市開下一趟時，同一個網址就可以點，不用換連結。急著要可以打電話 <a href="tel:${esc(G.phone)}">${esc(G.phone)}</a>。</p></div></section>`;
 if(old.length)h+=`<section><div class="wrap"><h2>你今天前面的單</h2>${old.map(x=>`<p><b>第 ${x.n} 趟</b>，約 ${x.arr} 送到，${x.o.cups} 杯 ${x.o.amt} 元</p>${lines(x.o.items)}`).join('')}</div></section>`;
 if(ordering()){
  h+=`<section class="place"><div class="wrap"><h2>送到哪裡</h2>`;
  if(G.mode==='free')h+=`<label class="lab" for="ct">${esc(G.ask)}</label><input id="ct" class="fld" maxlength="30" placeholder="${esc(G.ph)}" value="${esc(S.spot)}">`;
  else{const z=G.zones.find(x=>x.z===S.zone);
   h+=`<span class="lab">1. 先選${esc(G.zone_label)}</span><div class="chips" role="group" aria-label="${esc(G.zone_label)}">${G.zones.map(x=>`<button class="chip" type="button" data-fl="${esc(x.z)}" aria-pressed="${x===z}">${esc(x.z)}</button>`).join('')}</div><span class="lab">2. 你是哪個${esc(G.spot_label)}</span>`;
   h+=z?`<div class="chips" role="group" aria-label="${esc(G.spot_label)}">${z.s.map(c=>`<button class="chip" type="button" data-ct="${esc(c)}" aria-pressed="${!S.own&&S.spot===c}">${esc(c)}</button>`).join('')}<button class="chip" type="button" data-own="1" aria-pressed="${!!S.own}">沒有我的，自己填</button></div>`:`<p class="small">選好${esc(G.zone_label)}，這裡就會列出${esc(G.spot_label)}給你選。</p>`;
   if(z&&S.own)h+=`<label class="lab" for="ct">${esc(G.spot_label)}名稱</label><input id="ct" class="fld" maxlength="30" value="${esc(S.spot)}">`}
  h+=`</div></section><nav id="cats" aria-label="分類"><div>${CATS.filter(c=>LIST.some(m=>m.cat===c.id)).map(c=>`<button type="button" data-cat="${c.id}">${esc(c.t)}</button>`).join('')}</div></nav><div class="wrap" style="padding-bottom:110px"><label class="lab" for="find">找飲料</label><input id="find" class="fld" type="search" placeholder="例如：307、檸檬" value="${esc(q)}"><div id="menu">${menuView()}</div></div>`}
 return h};
const tags=m=>[m.cf&&'無咖啡因',m.g&&'含麩質',typeof m.sw==='string'&&!['nut','erer'].includes(m.cat)&&m.sw.replace('固定（約半糖）','甜度約半糖'),m.ice===FI&&!['yakult','erer','nut'].includes(m.cat)&&FI].filter(Boolean).join('、');
const menuView=()=>{const k=q.trim().toLowerCase(),inC={};for(const l of S.cart)inC[l.m]=(inC[l.m]||0)+l.q;
 return CATS.map(c=>{const it=LIST.filter(m=>m.cat===c.id&&(!k||m.n.toLowerCase().includes(k)));
  return it.length?`<div class="cat" id="c-${c.id}"><h3>${esc(c.t)}</h3>${c.s?`<p class="small">${esc(c.s)}</p>`:''}${it.map(m=>{const no=stop.includes(m.id);return`<button class="item" type="button" data-n="${m.id}" ${no?'disabled':''}><span><b>${esc(m.n)}</b><span class="tags">${no?'今天沒賣':esc(m.d||tags(m))}</span></span><span class="p num">${m.p2?m.p+' / '+m.p2:m.p}${inC[m.id]?`<em>已選 ${inC[m.id]} 杯</em>`:''}</span></button>`}).join('')}</div>`:''}).join('')||'<p style="padding:30px 0">找不到這個品項，換個字試試。</p>'};

const show=()=>{const d=$('#dl');if(!d.open)d.showModal();d.scrollTop=0},shut=()=>{dr=null;const d=$('#dl');if(d.open)d.close()};
const openItem=(id,idx=-1)=>{const m=M[id];if(!m)return;dr={idx,l:idx>=0?{...S.cart[idx]}:{m:id,n:m.n,sw:typeof m.sw==='string'?m.sw:'',ice:typeof m.ice==='string'?m.ice:'',q:1,o:'',bai:false,er:false,note:''},e:''};drawItem();show()};
const pick=(lab,key,arr,v)=>`<span class="lab">${esc(lab)}</span><div class="chips" role="group" aria-label="${esc(lab)}">${arr.map(a=>`<button class="chip" type="button" data-k="${key}" data-v="${esc(a)}" aria-pressed="${v===a}">${esc(a)}</button>`).join('')}</div>`;
const drawItem=()=>{const l=dr.l,m=M[l.m],top=$('#dl').scrollTop,fx=[typeof m.sw==='string'&&'甜度'+m.sw,(typeof m.ice==='string'||l.er)&&FI].filter(Boolean);
 $('#dl').innerHTML=`<div class="dlg"><div class="dh"><div><h2>${esc(m.n)}</h2><span class="tags">${esc(m.d||tags(m))}</span></div><button class="x" type="button" data-a="close" aria-label="關閉">✕</button></div>
 ${m.o?pick(m.o.t,'o',m.o.v,l.o):''}${typeof m.sw==='string'?'':pick('甜度','sw',m.sw,l.sw)}${typeof m.ice==='string'||l.er?'':pick('冰塊','ice',m.ice,l.ice)}
 ${fx.length?`<p class="fix">${esc(fx.join('，'))}，不能調整。</p>`:''}
 ${m.add||m.er?`<span class="lab">加料</span>${m.add?`<label class="chk"><input id="bai" type="checkbox" ${l.bai?'checked':''}>蜜漬白玉丸 +10 元</label>`:''}${m.er?`<label class="chk"><input id="er" type="checkbox" ${l.er?'checked':''}>ㄦㄦ益生菌 +25 元（改成固定冰量）</label>`:''}`:''}
 <label class="lab" for="note">備註（可不填）</label><input id="note" class="fld" maxlength="30" value="${esc(l.note)}">
 <span class="lab">幾杯</span><div class="qty"><button type="button" data-q="-1" aria-label="少一杯">−</button><b class="num">${l.q}</b><button type="button" data-q="1" aria-label="多一杯">+</button></div>
 <div class="foot">${dr.e?`<p class="err">${esc(dr.e)}</p>`:''}<button class="btn num" type="button" data-a="add">${dr.idx>=0?'改好了':'加入'}　${price(l)*l.q} 元</button></div></div>`;
 $('#dl').scrollTop=top};
const phone=s=>{s=String(s||'').replace(/\D/g,'');return s.startsWith('8869')?'0'+s.slice(3):s};
const where=()=>[G.mode==='pick'&&S.zone,S.spot.trim()].filter(Boolean).join(' ');
const drawCart=(e='')=>{const a=S.cart,F=S.F,top=$('#dl').open?$('#dl').scrollTop:0;
 $('#dl').innerHTML=`<div class="dlg"><div class="dh"><h2>${ed?'修改我的單':'我的單'}</h2><button class="x" type="button" data-a="close" aria-label="關閉">✕</button></div>
 <p>${where()?'送到 '+esc(where()):'還沒選送到哪裡'}</p>${a.map((l,i)=>`<div class="ln"><b>${esc(l.n)} × ${l.q}</b><span class="amt num">${l.q*price(l)} 元</span><span class="d">${esc(desc(l))}${stop.includes(l.m)?'，<b class="hot">今天沒賣</b>':''}</span><span class="act"><button type="button" data-ei="${i}">改</button><button type="button" data-di="${i}">刪掉</button></span></div>`).join('')}
 ${a.length?`<div class="sum num"><span>${cups(a)} 杯</span><span>${amt(a)} 元</span></div>`:'<p style="padding:20px 0">還沒選飲料。</p>'}
 ${pick('發票','inv',['紙本發票','用載具','打統編'],F.inv)}${F.inv==='打統編'?`<label class="lab" for="tax">統一編號</label><input id="tax" class="fld" inputmode="numeric" maxlength="8" value="${esc(F.tax)}">`:''}
 <label class="lab" for="phone">手機號碼${needPhone||F.pt?'':'（可不填）'}</label><input id="phone" class="fld" type="tel" inputmode="tel" autocomplete="tel" maxlength="16" placeholder="09 開頭，10 個數字" value="${esc(F.phone)}"><p class="small mt">飲料有問題時，門市會打給你。只有門市看得到。</p>
 <label class="chk"><input id="pt" type="checkbox" ${F.pt?'checked':''}>我要集點，用上面的手機號碼</label><p class="small">用載具的，門市會在 LINE 群組跟你確認。送到時再付款。</p>
 <div class="foot">${e?`<p class="err" role="alert">${esc(e)}</p>`:''}<button class="btn" type="button" data-a="send" ${busy?'disabled':''}>${busy?'送出中…':ed?'送出修改':'送出'}</button></div></div>`;show();$('#dl').scrollTop=top};
const bar=()=>{const on=G&&ordering()&&(S.cart.length||ed);$('#cart').hidden=!on;if(on){$('#cN').textContent=`${cups(S.cart)} 杯，看我的單`;$('#cA').textContent=amt(S.cart)+' 元'}};
const draw=()=>{const x=$('#cats')?.scrollLeft||0;$('#cust').innerHTML=view();const n=$('#cats');if(n)n.scrollLeft=x;bar();save()};
const reMenu=()=>{const e=$('#menu');if(e)e.innerHTML=menuView();bar();save()};
const typing=()=>/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName||'');
const A={close:shut,reload:()=>start(),
 add(){const l=dr.l,m=M[l.m],miss=[m.o&&!l.o&&m.o.t,!l.sw&&'甜度',!l.ice&&!l.er&&'冰塊'].filter(Boolean);
  if(miss.length){dr.e='還沒選'+miss.join('、');return drawItem()}
  if(l.er)l.ice=FI;l.note=l.note.trim();const back=dr.idx>=0;
  if(back)S.cart[dr.idx]=l;else{const s=S.cart.find(x=>x.m===l.m&&desc(x)===desc(l));if(s)s.q=Math.min(50,s.q+l.q);else S.cart.push(l)}
  dr=null;reMenu();if(back)drawCart();else{shut();toast('加進去了')}},
 async send(){if(busy)return;const a=S.cart,F=S.F;
  if(isOff()){shut();ed=false;draw();return toast('這趟剛剛截單了')}
  if(!a.length)return drawCart('還沒選飲料');
  if(!S.spot.trim()||(G.mode==='pick'&&!G.zones.some(z=>z.z===S.zone))){shut();$('.place').scrollIntoView();return toast(G.mode==='free'?'請先填'+G.ask:`請先選${G.zone_label}和${G.spot_label}`)}
  if(F.inv==='打統編'&&!/^\d{8}$/.test(F.tax))return drawCart('統一編號要 8 個數字');
  const ph=phone(F.phone);if(!ph&&(needPhone||F.pt))return drawCart('還沒填手機號碼');
  if(ph&&!/^09\d{8}$/.test(ph))return drawCart('手機號碼要 09 開頭，共 10 個數字');
  F.phone=ph;if(ph)mem.set('drink_phone',ph);busy=true;drawCart();
  const j=await call('send',{r:R.id,zone:S.zone,spot:S.spot.trim(),inv:F.inv,tax:F.tax,pt:!!F.pt,phone:ph,items:a.map(l=>({m:l.m,o:l.o,sw:l.sw,ice:l.ice,bai:!!l.bai,er:!!l.er,q:l.q,note:l.note}))});
  busy=false;
  if(!j.ok){drawCart(j.m);if(!j.net)poll();return}
  const was=ed;ed=false;S.cart=[];take(j);q='';shut();draw();scrollTo(0,0);toast(was?'改好了':'送出了')},
 edit(){ed=true;S.cart=mine.items.filter(l=>M[l.m]).map(l=>({...l}));S.zone=mine.zone;S.spot=mine.spot;S.own=G.mode==='pick'&&!G.zones.some(z=>z.z===mine.zone&&z.s.includes(mine.spot))?1:0;S.F={inv:mine.inv,tax:mine.tax,pt:mine.pt?1:0,phone:mine.phone||S.F.phone};draw();drawCart()},
 cancel(){$('#dl').innerHTML=`<div class="dlg"><h2>要取消這張單嗎？</h2><p>取消後，截單前都可以再點一次。</p><div class="row2 foot"><button class="btn" type="button" data-a="cancelYes">取消這張單</button><button class="btn alt" type="button" data-a="close">先留著</button></div></div>`;show()},
 async cancelYes(){if(busy)return;busy=true;const j=await call('cancel',{r:R.id});busy=false;shut();if(!j.ok){toast(j.m);return poll()}take(j);draw();toast('已取消')}};
document.addEventListener('click',ev=>{if(ev.target===$('#dl'))return shut();
 const b=ev.target.closest('button');if(!b||b.disabled)return;const d=b.dataset;
 if(b.id==='bCart')drawCart();
 else if(d.a)A[d.a]?.();
 else if(d.fl!==undefined){if(S.zone!==d.fl){S.zone=d.fl;S.spot='';S.own=0}draw()}
 else if(d.ct!==undefined){S.spot=d.ct;S.own=0;draw()}
 else if(d.own){if(!S.own){S.own=1;S.spot=''}draw();$('#ct').focus()}
 else if(d.cat){q='';$('#find').value='';reMenu();$('#c-'+d.cat).scrollIntoView();for(const x of document.querySelectorAll('#cats button'))x.classList.toggle('on',x===b)}
 else if(d.n)openItem(+d.n);
 else if(d.k){if(d.k==='inv'){S.F.inv=d.v;save();drawCart()}else{dr.l[d.k]=d.v;dr.e='';drawItem()}}
 else if(d.q){dr.l.q=Math.min(50,Math.max(1,dr.l.q+ +d.q));drawItem()}
 else if(d.ei)openItem(S.cart[+d.ei].m,+d.ei);
 else if(d.di){S.cart.splice(+d.di,1);reMenu();drawCart()}});
document.addEventListener('input',ev=>{const e=ev.target,i=e.id;
 if(i==='ct')S.spot=e.value;else if(i==='find'){q=e.value;return reMenu()}else if(i==='note')dr.l.note=e.value;else if(i==='phone')S.F.phone=e.value;else if(i==='tax')S.F.tax=e.value=e.value.replace(/\D/g,'');else return;save()});
document.addEventListener('change',ev=>{const e=ev.target,i=e.id;
 if(i==='bai'||i==='er'){dr.l[i]=e.checked;if(i==='er'&&!e.checked&&Array.isArray(M[dr.l.m].ice))dr.l.ice='';drawItem()}
 else if(i==='pt'){S.F.pt=e.checked?1:0;save();if(!needPhone)drawCart()}});
/* 每 20 秒看一次截單有沒有改；正在打字時不重畫 */
let last='';
const poll=async()=>{if(!G||busy)return;const j=await call('poll');if(!j.ok||busy)return;take(j);tick()};
const tick=()=>{if(!G)return;const s=sig();if(s!==last&&!typing()){last=s;if(isOff()&&$('#dl').open&&!mine){shut();toast('這趟剛剛截單了')}draw()}else if(!isOff()){const e=$('#left');if(e)e.textContent=`還有 ${left()}${G.one?'，一杯也送':''}`}};
setInterval(()=>{if(!document.hidden)poll()},20000);setInterval(tick,5000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll()});
const msg=(t,p,btn)=>{$('#cust').innerHTML=`<div class="head"><div class="wrap"><h1>${esc(t)}</h1></div></div><section><div class="wrap"><p>${esc(p)}</p>${btn?'<button class="btn mt" type="button" data-a="reload">再試一次</button>':''}</div></section>`};
const start=async()=>{if(!KEY)return msg('網址不完整','請從 LINE 群組裡門市給的網址打開。');msg('打開中…','');const j=await call('load');if(!j.ok)return msg('打不開',j.m,1);take(j);document.title=G.name+'點飲料';last=sig();draw()};
start();
}
