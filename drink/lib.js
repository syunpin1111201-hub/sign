'use strict';
/* 客人頁和門市頁共用：連線、菜單、選項文字 */
const API='https://ylspqmehskskhhrauwoo.supabase.co/functions/v1/drink';
const api=async(a,b={})=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),20000);
 try{const r=await fetch(API,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({a,...b}),signal:c.signal});const j=await r.json();return j&&typeof j==='object'?j:{ok:false,m:'系統忙，請再試一次'}}
 catch{return{ok:false,net:1,m:'網路不穩，請再試一次'}}finally{clearTimeout(t)}};
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const FI='固定冰量';
let CATS=[],LIST=[],M={};
const setMenu=m=>{CATS=m.cats;LIST=m.items;M={};for(const x of LIST)M[x.id]=x};
const price=l=>{const m=M[l.m];if(!m)return l.p||0;return(m.p2&&m.o&&l.o===m.o.v[1]?m.p2:m.p)+(l.bai?10:0)+(l.er?25:0)};
const cups=a=>a.reduce((s,l)=>s+l.q,0);
const desc=l=>[l.o,l.sw,l.ice,l.bai&&'加白玉',l.er&&'加ㄦㄦ益生菌',l.note&&'備註：'+l.note].filter(Boolean).join('、');
const loc=o=>[o.zone,o.spot].filter(Boolean).join(' ');
let tt;const toast=s=>{const e=$('#toast');e.textContent=s;e.hidden=false;clearTimeout(tt);tt=setTimeout(()=>e.hidden=true,2800)};
const copyText=(v,e,see)=>{const no=()=>{if(!e&&see)e=see();if(e){e.focus();e.select()}toast('長按文字就能複製')};navigator.clipboard?navigator.clipboard.writeText(v).then(()=>toast('複製好了'),no):no()};
const toMin=t=>+t.slice(0,2)*60+ +t.slice(3),toT=m=>{m=Math.min(m,1439);return String(m/60|0).padStart(2,'0')+':'+String(m%60).padStart(2,'0')};
let skew=0;const nowS=()=>Date.now()/1000+skew,setNow=n=>{if(n)skew=n-Date.now()/1000};
const nowT=()=>new Date(nowS()*1000).toLocaleTimeString('en-GB',{timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit'});
const mem={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v)}catch{}},del(k){try{localStorage.removeItem(k)}catch{}}};
const lines=a=>a.map(l=>`<div class="ln"><b>${esc(l.n)} × ${l.q}</b><span class="amt num">${l.q*l.p} 元</span><span class="d">${esc(desc(l))}</span></div>`).join('');
