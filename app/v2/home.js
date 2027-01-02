// 新版畫面（2027-01-02 定案的預覽）第一批：三種首頁、兩店班表、快速輸入
// 沒有接到資料的地方一律寫「還沒接」，不放假數字。權限在資料庫擋，這裡只決定畫面放什麼。
'use strict';
const I={
cal:'<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/><path d="M12 18l-2.3-2.2a1.5 1.5 0 0 1 2.3-1.9 1.5 1.5 0 0 1 2.3 1.9z"/>',
week:'<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01"/>',
pen:'<path d="M5 3.5h9l5 5V19a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19z"/><path d="M8.5 14.5l2.2 2.2 4.5-4.7"/>',
cup:'<path d="M6 8h12l-1.3 11.3a1.8 1.8 0 0 1-1.8 1.7H9.1a1.8 1.8 0 0 1-1.8-1.7zM4.5 8h15M12 8l1.5-5.5H16M7 13h10"/>',
pin:'<path d="M12 21s7-6.1 7-11.3A7 7 0 0 0 5 9.700C5 14.900 12 21 12 21z"/><circle cx="12" cy="9.700" r="2.500"/>',
note:'<rect x="5" y="3.500" width="14" height="17" rx="2.500"/><path d="M9 8h6M9 12h6M9 16h3"/>',
coin:'<circle cx="12" cy="12" r="8.500"/><path d="M14.800 9.200c-.6-1-1.600-1.400-2.800-1.400-1.600 0-2.800.8-2.800 2.100 0 2.900 5.700 1.300 5.700 4.200 0 1.300-1.300 2.100-2.900 2.100-1.300 0-2.400-.5-3-1.500M12 6v12"/>',
clock:'<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>',
key:'<circle cx="8" cy="15" r="4.500"/><path d="M11.300 11.700L19.500 3.500M16 7l3 3M13.500 9.500l2 2"/>',
id:'<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="8.500" cy="11" r="2"/><path d="M5.500 16c.5-1.500 1.600-2.200 3-2.200s2.500.7 3 2.200M14.500 10h3.500M14.500 14h3.500"/>',
talk:'<path d="M20.500 11.500c0 4-3.800 7-8.500 7-1.100 0-2.200-.2-3.200-.5L4 20l1.300-3.900c-1.100-1.200-1.800-2.800-1.800-4.600 0-4 3.800-7 8.500-7s8.500 3 8.500 7z"/><path d="M12 14.500l-2.500-2.400a1.500 1.500 0 0 1 2.500-1.800 1.500 1.500 0 0 1 2.500 1.800z"/>',
tick:'<path d="M5 12.500l4.500 4.500L19 7.500"/>',
add:'<path d="M12 5v14M5 12h14"/>',
broom:'<path d="M19.5 3.5l-7 8M7.500 10.500l6 5.200c-1.500 3-4.500 4.800-10 4.800 1-4 1.800-7.500 4-10zM7 20.300l2.200-3.300"/>',
trash:'<path d="M4.500 6.500h15M9 6.500V4h6v2.500M6.500 6.500l1 14h9l1-14M10 10.500v6M14 10.500v6"/>',
home:'<path d="M3.500 11.500L12 4l8.500 7.500M6 9.500V20h12V9.500M10 20v-5h4v5"/>',
check:'<circle cx="12" cy="12" r="8.500"/><path d="M8.300 12.300l2.600 2.600 4.900-5.200"/>',
user:'<circle cx="12" cy="8" r="4"/><path d="M4.500 20.500c.8-4 3.800-6 7.500-6s6.700 2 7.500 6"/>',
star:'<path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z"/>',
sprout:'<path d="M12 20.500V11M12 13c0-3.500-2.500-5.500-7-5.500 0 4 2.500 5.800 7 5.800M12 11c0-3.800 2.500-6.300 7.500-6.500 0 4.500-2.700 6.800-7.500 6.500M7 20.500h10"/>',
flag:'<path d="M5.500 21V4M5.500 4.500c4-2 7 2 13 0v9c-6 2-9-2-13 0"/>',
safe:'<rect x="3.500" y="4.500" width="17" height="14" rx="3"/><circle cx="12" cy="11.500" r="3.200"/><path d="M12 8.300v1.500M7 18.500V21M17 18.500V21"/>',
door:'<path d="M13 3.500H6V20.500h7M10 12h10.500M17 8.500l3.500 3.500-3.500 3.500"/>',
chart:'<path d="M4 4v16h16M8.500 16v-4M12.500 16V8M16.500 16v-6"/>',
find:'<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L20.500 20.500"/>',
eye:'<path d="M2.500 12C5 7.800 8.200 5.700 12 5.700S19 7.800 21.500 12c-2.500 4.200-5.700 6.300-9.500 6.300S5 16.200 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>',
slip:'<path d="M5.500 3.500h13v17l-2.200-1.500-2.100 1.500-2.200-1.500-2.200 1.500-2.100-1.500-2.200 1.500z"/><path d="M9 8.500h6M9 12.500h6"/>',
down:'<path d="M3.500 6.500l6 6 4-4 7 7.500M20.500 11v5h-5"/>',
plus:'<rect x="3.500" y="5" width="17" height="15.500" rx="3"/><path d="M8 3v4M16 3v4M3.500 10h17M12 12.500v5M9.500 15h5"/>',
send:'<path d="M20.500 3.500L3.500 10.500l7 3 3 7zM10.500 13.500l4.500-4.500"/>',
bell:'<path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15zM10 20.500h4"/>',
moon:'<path d="M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z"/>',
sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2.500v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300l1.800 1.800M16.900 16.900l1.800 1.800M18.700 5.300l-1.800 1.800M7.100 16.900l-1.800 1.800"/>',
go:'<path d="M9 5.500l6.500 6.500L9 18.500"/>',
out:'<path d="M12 5H6.500A1.500 1.500 0 0 0 5 6.500v11A1.500 1.500 0 0 0 6.500 19h11a1.500 1.500 0 0 0 1.500-1.500V12M14.500 4H20v5.500M20 4l-8.500 8.500"/>'
};
const ic=n=>`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
const C={blue:'#185FA5',sky:'#378ADD',tea:'#BA7517',brown:'#854F0B',red:'#B5482F',yam:'#8A5A9E',yel:'#FAC775',pink:'#C95F76'};
// 你的 cola 機器人（沿用新版的黃色 logo，這裡只取圖案）
const logo='<svg class="logo" viewBox="0 0 380 380" role="img" aria-label="cola 機器人"><circle cx="190" cy="190" r="178" fill="#FAC775" stroke="#854F0B" stroke-width="6"/><circle cx="190" cy="190" r="164" fill="none" stroke="#BA7517" stroke-width="2"/><line x1="180" y1="98" x2="180" y2="78" stroke="#FFF8EC" stroke-width="4"/><circle cx="180" cy="70" r="8" fill="#BA7517"/><rect x="108" y="122" width="14" height="28" rx="5" fill="#BA7517"/><rect x="238" y="122" width="14" height="28" rx="5" fill="#BA7517"/><rect x="118" y="96" width="124" height="104" rx="22" fill="#FFF8EC" stroke="#854F0B" stroke-width="4"/><rect x="134" y="112" width="92" height="70" rx="14" fill="#854F0B"/><path d="M152 150 Q163 132 174 150M186 150 Q197 132 208 150" fill="none" stroke="#FAC775" stroke-width="5" stroke-linecap="round"/><rect x="140" y="200" width="88" height="10" rx="5" fill="#FAC775"/><path d="M146 210 L172 210 L180 226 L188 210 L214 210 L214 275 L146 275 Z" fill="#BA7517"/><path d="M168 210 L180 232 L192 210 Z" fill="#FFF8EC"/><ellipse cx="126" cy="230" rx="20" ry="14" fill="#FFF8EC"/><rect x="232" y="186" width="58" height="96" rx="10" fill="#854F0B" stroke="#FFF8EC" stroke-width="4"/><rect x="242" y="202" width="38" height="64" rx="4" fill="#BA7517"/><rect x="250" y="210" width="22" height="16" rx="8" fill="#FFF8EC"/><circle cx="262" cy="262" r="14" fill="#FFF8EC"/><text x="190" y="332" text-anchor="middle" font-size="58" font-weight="700" fill="#633806">cola</text></svg>';
const rise=p=>`translateY(${Math.round((1-p)*112)}px)`;
const cup=(id,p,tea)=>`<svg viewBox="0 0 130 176" aria-hidden="true"><defs><clipPath id="c-${id}"><path d="M20 42h90l-9 120q-1 9-10 9H39q-9 0-10-9z"/></clipPath></defs>
<path d="M78 4l-9 38" stroke="#185FA5" stroke-width="9" stroke-linecap="round"/>
<path d="M20 42h90l-9 120q-1 9-10 9H39q-9 0-10-9z" fill="#fff"/>
<g clip-path="url(#c-${id})"><g class="fill" id="f-${id}" style="transform:${rise(p)}"><path d="M0 58q16-9 32 0t32 0 32 0 34 0v240H0z" fill="${tea}"/><path d="M0 58q16-9 32 0t32 0 32 0 34 0v8q-16 9-34 0t-32 0-32 0-32 0z" fill="#fff" opacity=".35"/></g>
<g fill="#4A2A08"><circle cx="40" cy="163" r="7"/><circle cx="55" cy="160" r="7"/><circle cx="70" cy="164" r="7"/><circle cx="85" cy="160" r="7"/><circle cx="48" cy="150" r="7"/><circle cx="77" cy="150" r="7"/></g>
<path d="M31 50h9l6 112h-7z" fill="#fff" opacity=".35"/></g>
<path d="M20 42h90l-9 120q-1 9-10 9H39q-9 0-10-9z" fill="none" stroke="#854F0B" stroke-width="4"/>
<rect x="13" y="33" width="104" height="12" rx="6" fill="#fff" stroke="#854F0B" stroke-width="4"/></svg>`;
const WD = '日一二三四五六', STORES = ['熱河', '鳳山中山'], OLD = '../';
const f = n => Number(n || 0).toLocaleString('en-US'), money = n => `<span class="amt">${f(n)}</span>`;
const dow = d => new Date(d + 'T00:00:00Z').getUTCDay(), md = d => +d.slice(5, 7) + '/' + +d.slice(8), other = s => STORES[s === STORES[0] ? 1 : 0];
// 國定假日和補假（2027）；明年的到時候再加
const HOLS = new Set('2027-01-01 2027-02-04 2027-02-05 2027-02-06 2027-02-07 2027-02-08 2027-02-09 2027-02-10 2027-02-28 2027-03-01 2027-04-04 2027-04-05 2027-04-06 2027-04-30 2027-05-01 2027-06-09 2027-09-15 2027-09-28 2027-10-10 2027-10-11 2027-10-25 2027-12-24 2027-12-25 2027-12-31'.split(' '));
const isHol = d => HOLS.has(d) || dow(d) % 6 === 0;

// ---------- 拿資料 ----------
// 回傳 {v: 資料}、{soon: 資料庫還沒有這個函式}、{no: 沒權限或登入過期}、{err: 網路或其他錯誤}
const call = (fn, a) => rpc(fn, { p_token: ME.token, ...a }).then(v => ({ v }), e => e.pg === 'PGRST202' ? { soon: 1 } : e.code === 'forbidden' ? { no: 1 } : { err: e.code || 1 });
let VIEW = '員工', PAGE = 'home', D = {}, MONTHS = {}, SEQ = 0;
const myStore = () => isOwner() ? CUR_STORE : ME.store;
const SH = {};   // SH[門市][YYYY-MM] = {v: 列} 或 soon / no / err
const monthEnd = ym => addDaysYmd(addMonths(ym, 1) + '-01', -1);
const loadShift = (s, ym) => call('list_shifts', { p_store: s, p_from: ym + '-01', p_to: monthEnd(ym) }).then(r => { (SH[s] = SH[s] || {})[ym] = r; });
const loadMine = ym => call('my_shifts', { p_from: ym + '-01', p_to: monthEnd(ym) }).then(r => { (SH.me = SH.me || {})[ym] = r; });

function loadHome() {
  const seq = ++SEQ, ym = today().slice(0, 7), v = VIEW, L = {}, jobs = [], put = (k, p) => jobs.push(p.then(r => { L[k] = r; }));
  put('mine', call('loan_my'));
  if (v === '老闆') {
    STORES.forEach((s, i) => { put('loan' + i, call('loan_list', { p_store: s })); put('res' + i, call('list_resign_tasks', { p_store: s })); jobs.push(loadShift(s, ym)); });
    put('skill', call('skill_list')); put('todo', call('monthly_todo_list', { p_month: ym }));
  } else {
    jobs.push(loadMine(ym));
    const t = addDaysYmd(today(), 1).slice(0, 7); if (t !== ym) jobs.push(loadMine(t));
    if (v === '幹部') { put('res0', call('list_resign_tasks', { p_store: myStore() })); jobs.push(loadShift(myStore(), ym)); }
  }
  return Promise.all(jobs).then(() => {
    if (seq !== SEQ || !ME) return;
    if (L.mine.no) { logout(); $('loginErr').textContent = '登入過期了，請再登入一次'; return; }
    L.at = Date.now(); D = L; draw();
  });
}

// ---------- 班表 ----------
// 時間是文字，像 0930-1800，後面可能跟著標記（加、補、鳳、熱…）
const parseT = t => { const m = /^(\d{1,2})(\d{2})-(\d{1,2})(\d{2})(.*)$/.exec(t || ''); return m && { a: +m[1] + m[2] / 60, b: +m[3] + m[4] / 60, tag: m[5] }; };
const hm = t => Math.floor(t) + ':' + String(Math.round(t % 1 * 60)).padStart(2, '0'), hp = t => hm(t).padStart(5, '0'), rng = x => `${hp(x.a)}–${hp(x.b)}`;
const SKN = ['櫃台', '吧台', '煮茶', '調飲'], SKV = ['不會', '還在學', '可獨立', '可帶人'];
const people = () => (D.skill && D.skill.v) || [], who = n => people().find(x => x.name === n);
const sk = (n, i) => { const p = who(n); return p && p.s ? p.s[i] : 0; };
const isNew = n => { const p = who(n); return !p || !p.s || p.s.every(x => x < 2); };
const weak = n => {
  if (!D.skill || !D.skill.v) return '';
  const p = who(n); if (!p || !p.s) return '職能還沒評';
  if (isNew(n)) return '新人，四站都還不能自己做';
  return p.s.map((v, i) => v < 2 ? SKN[i] + SKV[v] : '').filter(Boolean).join('、');
};
const rowsOf = (s, d) => { const r = (SH[s] || {})[d.slice(0, 7)]; return r && r.v ? r.v.filter(x => x.date === d) : []; };
const pubd = (s, d) => rowsOf(s, d).length > 0;
// 某店某天實際在店裡的人。標記有另一間店的字＝跨店：自己店的人是去對面，對面的人是過來
const dayOf = (s, d) => {
  const out = [], seen = {};
  STORES.forEach(S => rowsOf(S, d).forEach(r => {
    const t = r.kind !== 'off' && parseT(r.time); if (!t) return;
    const T = other(S), p = who(r.name), at = t.tag.includes(T[0]) && (!p || p.store !== T) ? T : S, k = r.name + t.a;
    if (at !== s || seen[k]) return; seen[k] = 1;
    out.push({ n: r.name, a: t.a, b: t.b, sup: t.tag.includes(T[0]) });
  }));
  return out.sort((x, y) => x.a - y.a || x.b - y.b);
};
const at1 = (L, t) => L.filter(x => x.a <= t && t < x.b);
const nNoon = (s, d) => (s === '熱河') !== isHol(d) ? 5 : 4, nEve = d => [0, 5, 6].includes(dow(d)) ? 5 : 4;
const need = (s, d, t) => t >= 11 && t < 13.5 ? nNoon(s, d) : t >= 16.5 && t < 18 ? 3 : t >= 18 ? nEve(d) : 0;
// 要過去的時段：人數不夠；能自己煮茶或調飲的不到兩位；有新人但沒有人能帶。連續 1 小時以上才算
const wins = (s, d) => {
  if (!pubd(s, d)) return [];
  const L = dayOf(s, d), out = [], S = D.skill && D.skill.v; let w = 0;
  for (let t = 11; t <= 23; t += .5) {
    const N = at1(L, t), R = {};
    if (t < 23) {
      const q = need(s, d, t) - N.length; if (q > 0) R.a = q;
      if (S) {
        [[2, '煮茶'], [3, '調飲']].forEach(([i, n]) => { const g = N.filter(x => sk(x.n, i) > 1); if (g.length < 2) R[n] = g.length ? `${n}只有${g[0].n}能自己做` : `沒有人能自己${n}`; });
        const z = N.filter(x => isNew(x.n)); if (z.length && !N.some(x => sk(x.n, 1) > 2)) R.z = `${z[0].n}是新人，沒有人能帶`;
      }
    }
    const K = Object.keys(R), end = () => { w.b = t; if (t - w.a >= 1) out.push(w); w = 0; };
    if (w && !K.some(k => w.R[k])) end();
    if (K.length) { if (!w) w = { s, a: t, R: {} }; K.forEach(k => { w.R[k] = k === 'a' ? Math.max(w.R.a || 0, R.a) : w.R[k] || R[k]; }); }
  }
  return out.map(x => ({ ...x, x: Object.keys(x.R).map(k => k === 'a' ? `少 ${x.R.a} 人` : x.R[k]).join('，') }));
};
const shiftMsg = (s, ym) => { const r = (SH[s] || {})[ym]; return !r ? '載入中…' : r.soon ? '班表還沒接上' : r.no ? '沒有權限看班表' : r.err ? '網路不穩，班表沒有讀到' : ''; };
const unpub = d => STORES.filter(s => !pubd(s, d));
const goBox = (d, t) => {
  const bad = STORES.map(s => shiftMsg(s, d.slice(0, 7))).find(Boolean); if (bad) return `<p class="fine">${bad}</p>`;
  const W = STORES.flatMap(s => wins(s, d)), U = unpub(d), skn = D.skill && !D.skill.v ? '<p class="fine">職能還沒接，現在只看人數。</p>' : '';
  const no = U.length ? `<p class="fine">${U.join('、')}這天的班表還沒發到新版，所以不能算。</p>` : '';
  if (U.length === 2) return no;
  return (W.length ? `<span class="gow"><em>${t}</em>${W.map(w => `<span><b>${w.s}　${hm(w.a)}–${hm(w.b)}</b><small>${esc(w.x)}</small></span>`).join('')}</span>`
    : `<span class="gow ok"><b>${U.length ? other(U[0]) + '這天夠人' : '兩店都夠人，不用過去'}</b></span>`) + no + skn;
};
const roster = (d, S) => {
  const A = S.map(s => dayOf(s, d)), K = [...new Set(A.flat().map(rng))].sort(), one = S.length === 1;
  const c = (L, k) => `<span class="n">${L.filter(x => rng(x) === k).map(x => `<span${!one && weak(x.n) && isNew(x.n) ? ' class="w"' : ''}>${esc(x.n)}${x.sup ? '<small>（支援）</small>' : ''}</span>`).join('')}</span>`;
  return K.length ? `<span class="rg"${one ? ' style="grid-template-columns:100px minmax(0,1fr)"' : ''}>${one ? '' : `<em class="w">${D.skill && D.skill.v ? '紅字是新人' : ''}</em><em>熱河</em><em>鳳山中山</em>`}${K.map(k => `<em>${k}</em>${A.map(L => c(L, k)).join('')}`).join('')}</span>` : '';
};
// 月曆：cell(日期) 回傳 {c: 樣式, x: 下面的小字, l: 念給螢幕報讀聽的}
const SS = { ym: '', d: '', n: '' };
const calendar = (ym, cell, sel) => `<div class="cald">${[...WD].map(x => `<i>${x}</i>`).join('')}${'<i></i>'.repeat(dow(ym + '-01'))}${Array.from({ length: +monthEnd(ym).slice(8) }, (_, k) => {
  const d = ym + '-' + String(k + 1).padStart(2, '0'), x = cell(d);
  return `<button data-sd="${d}" class="${HOLS.has(d) ? 'h ' : ''}${x.c || ''}" aria-pressed="${d === sel}" aria-label="${md(d)}${x.l || ''}">${k + 1}<small class="${x.g ? 'gd' : ''}">${x.x || ''}</small></button>`;
}).join('')}</div>`;
const calHead = (ym, t) => `<div class="calh"><button data-ym="-1" aria-label="上個月">‹</button><h3>${t || `${+ym.slice(0, 4)} 年 ${+ym.slice(5)} 月`}</h3><button data-ym="1" aria-label="下個月">›</button></div>`;
const px = t => ((Math.min(23, Math.max(8, t)) - 8) / 15 * 100).toFixed(2) + '%';
const line1 = (s, d) => {
  if (!pubd(s, d)) return `<div class="box tlb"><div class="tlh"><h3>${s}</h3><span>還沒發到新版</span></div></div>`;
  const L = dayOf(s, d), W = wins(s, d);
  return `<div class="box tlb"><div class="tlh"><h3>${s}</h3><span>${new Set(L.map(x => x.n)).size} 人</span></div>
 <div class="tl ax"><span></span><span></span><span class="tk">${[8, 11, 14, 17, 20, 23].map(t => `<i style="left:${px(t)}">${t}</i>`).join('')}</span></div>
 ${L.map(x => { const k = [x.sup ? '跨店支援' : '', weak(x.n)].filter(Boolean).join('，'); return `<button class="tl" data-sp="${esc(x.n)}"><b>${esc(x.n)}</b><span class="tm">${rng(x)}</span><span class="tk">${W.map(w => `<u style="left:${px(w.a)};right:calc(100% - ${px(w.b)})"></u>`).join('')}<i class="${x.a >= 14 ? 'pmb' : ''}" style="left:${px(x.a)};right:calc(100% - ${px(x.b)})"></i></span>${k ? `<small>${esc(k)}</small>` : ''}</button>`; }).join('')}
 <div class="tl ct"><b>人數</b><span class="tm">那個時間有幾人</span><span class="tk">${[9.5, 12, 14.5, 17, 19.5, 21.5].map(t => { const n = at1(L, t).length; return `<i style="left:${px(t)}" class="${n < need(s, d, t) ? 'w' : ''}">${n}</i>`; }).join('')}</span></div></div>`;
};

// ---------- 共用的畫面 ----------
const head = (t, x, back) => `<div class="kh"><button class="bk" data-go="${back || 'home'}">‹ ${back === 'add' ? '快速輸入' : back === 'sch' ? '兩店班表' : '首頁'}</button><h2>${t}</h2><p>${x || ''}</p></div>`;
const NAV = {
  老闆: [['home', '首頁', 'home'], ['chart', '報表', 'rep'], ['add', '輸入', 'add'], ['star', '考核', 'kao'], ['id', '員工', 'emp'], ['user', '更多', 'more']],
  幹部: [['home', '首頁', 'home'], ['week', '店裡班表', 'shop'], ['cal', '我的班', 'my'], ['door', '離職', 'res'], ['user', '更多', 'more']],
  員工: [['home', '首頁', 'home'], ['week', '班表', 'my'], ['coin', '借支', 'myloan'], ['user', '我的', 'more']]
};
const UNDER = { exp: 'add', pub: 'add', loannew: 'add', sch: 'home', todo: 'home', loan: 'home' };
const nav = () => { const N = NAV[VIEW], on = N.some(x => x[2] === PAGE) ? PAGE : UNDER[PAGE] || 'more'; return `<div class="nav" style="grid-template-columns:repeat(${N.length},minmax(0,1fr))">${N.map(x => `<button class="${x[2] === on ? 'on' : ''}${x[0] === 'add' ? ' pl' : ''}" data-go="${x[2]}">${ic(x[0])}${x[1]}</button>`).join('')}</div>`; };
const line = (i, t, x, go) => `<button class="say b" data-go="${go}">${ic(i)}<span><b>${t}</b>${x ? `<small>${x}</small>` : ''}</span><span class="go">${ic('go')}</span></button>`;
const old = (L, t) => `<div class="box soonb"><h3>${t || '還沒接，先用舊版'}</h3><p>${L.join('、')}</p><a class="cta g" href="${OLD}">打開舊版</a></div>`;
const row = (i, c, t, x, pl, go, red) => `<button class="row" data-go="${go}"><span class="dot" style="--c:${C[c]}">${ic(i)}</span><span><b>${t}</b><small>${x}</small></span><span class="pill${red ? ' red' : ''}">${pl}</span></button>`;
const hello = eye => { const h = +new Date(Date.now() + 8 * 36e5).toISOString().slice(11, 13), d = today(); return `<div class="hi">${logo}<div><b>${h < 11 ? '早安' : h < 18 ? '午安' : '晚安'}，${esc(ME.name)}</b><span>${+d.slice(5, 7)} 月 ${+d.slice(8)} 日 星期${WD[dow(d)]}・${VIEW === '老闆' ? '兩間店一起看' : myStore() + (VIEW === '幹部' ? '幹部' : '')}</span></div>${eye ? `<button class="bell" data-eye="1" aria-label="${HIDE ? '顯示金額' : '藏金額'}">${ic('eye')}</button>` : ''}</div>`; };
const asView = () => isOwner() && VIEW !== '老闆' ? `<div class="asv">你在看${VIEW}的畫面（${esc(myStore())}）<button data-view="老闆">回老闆</button></div>` : '';
const toast = t => { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 3200); };
let HIDE = localStorage.getItem('v2_hide') === '1';

// ---------- 首頁 ----------
const both = k => [0, 1].map(i => D[k + i] || {}), okAll = a => a.every(x => x.v);
const fail = r => r.soon ? '還沒接' : '沒讀到';
const todoDays = t => { const d = today(), last = +monthEnd(d.slice(0, 7)).slice(8); return Math.min(t.day, last) - +d.slice(8); };
const todoWhen = t => { const n = todoDays(t); return t.done ? '完成' : n < 0 ? '過期' : n === 0 ? '今天' : n === 1 ? '明天' : `剩 ${n} 天`; };
function homeBoss() {
  if (!D.at) return `<div class="hero">${hello(1)}<div class="ask"><div class="sec"><h2>等你決定</h2></div><div class="list"><p class="ld">載入中…</p></div></div></div>`;
  const L = both('loan'), R = both('res'), T = D.todo || {}, rows = [];
  if (okAll(L)) {
    const wait = L.flatMap((x, i) => x.v.filter(y => y.status === '進行中' && y.sign_state === '已簽名' && !y.disbursed_at).map(() => STORES[i]));
    if (wait.length) rows.push(row('coin', 'tea', '借支簽好了', STORES.filter(s => wait.includes(s)).map(s => `${s} ${wait.filter(x => x === s).length} 位`).join('、') + '，等你確認匯款', wait.length + ' 筆', 'loan', 1));
  }
  if (okAll(R)) { const n = R.map(x => x.v.length); if (n[0] + n[1]) rows.push(row('door', 'pink', '離職還沒辦完', STORES.map((s, i) => n[i] ? `${s} ${n[i]} 位` : '').filter(Boolean).join('、') + '，離職單或制服還沒好', n[0] + n[1] + ' 位', 'res')); }
  if (T.v) T.v.filter(t => !t.done && todoDays(t) <= 1).forEach(t => rows.push(row('note', 'red', esc(t.title), esc(t.note || '每月待辦'), todoWhen(t), 'todo', todoDays(t) <= 0)));
  const broke = [...L, ...R].some(x => !x.v), d = today(), next = T.v && T.v.filter(t => !t.done).sort((a, b) => todoDays(a) - todoDays(b))[0];
  const owe = okAll(L) ? L.flatMap(x => x.v).filter(x => x.status === '進行中' && x.disbursed_at).reduce((t, x) => t + x.balance, 0) : null;
  return `<div class="hero">${hello(1)}<div class="ask"><div class="sec"><h2>等你決定</h2>${rows.length ? `<span>${rows.length} 件</span>` : ''}</div><div class="list">${rows.join('') || `<p class="ld">${broke ? '有資料沒讀到，等一下再打開看看' : '目前沒有等你決定的事'}</p>`}</div></div></div>
 <div class="body"><button class="ros" data-go="sch"><span class="rh"><b>今天班表 ${md(d)}（${WD[dow(d)]}）</b><span>看時間線 ›</span></span>${goBox(d, '今天要過去')}${roster(d, STORES)}</button>
 <div class="fast">${[['coin', 'tea', '借支還欠', owe === null ? '沒讀到' : money(owe), 'loan'], ['note', 'red', '每月待辦', T.v ? (next ? todoWhen(next) + ' ' + esc(next.title) : '都做完了') : fail(T), 'todo']].map(x => `<button data-go="${x[4]}"><span class="dot" style="--c:${C[x[1]]}">${ic(x[0])}</span><span><small>${x[2]}</small><b>${x[3]}</b></span></button>`).join('')}</div>
 <p class="fine ctr">淨利、今天營收還沒接，先看舊版。</p></div>`;
}
// 幹部、員工：自己今天和明天的班
const myRows = d => { const r = (SH.me || {})[d.slice(0, 7)]; if (!r) return { w: '載入中…' }; if (!r.v) return { w: r.soon ? '還沒接' : '沒讀到' }; return { L: r.v.filter(x => x.date === d).map(x => ({ ...x, t: parseT(x.time) })) }; };
const shiftTxt = d => {
  const { w, L } = myRows(d); if (w) return [w, ''];
  const W = L.filter(x => x.t).sort((a, b) => a.t.a - b.t.a); if (W.length) return [W.map(x => x.t.a >= 14 ? '晚班' : '早班').join('＋'), W.map(x => rng(x.t)).join('、'), W.map(x => x.store).find(s => s && s !== myStore())];
  return L.length ? [L[0].status || '休', ''] : ['沒有班', '班表還沒發，或這天沒排'];
};
function homeMe() {
  const lead = VIEW === '幹部', d = today(), a = shiftTxt(d), b = shiftTxt(addDaysYmd(d, 1)), rows = [];
  const mine = (D.mine && D.mine.v) || [], sign = mine.filter(x => x.status === '進行中' && x.sign_state === '待簽名'), owe = mine.filter(x => x.status === '進行中' && x.disbursed_at).reduce((t, x) => t + x.balance, 0);
  if (sign.length) rows.push(row('coin', 'tea', '借支單要簽名', '打開看金額，沒問題再簽', sign.length + ' 張', 'myloan', 1));
  if (lead && D.res0 && D.res0.v && D.res0.v.length) rows.push(row('door', 'pink', '離職待完成', '手寫離職單、制服歸還', D.res0.v.length + ' 位', 'res'));
  const shop = lead && pubd(myStore(), d) ? dayOf(myStore(), d) : null;
  return `${asView()}<div class="hero">${hello()}<div class="shift"><div><div class="k">今天的班</div><div class="n${a[0].length > 3 ? ' s' : ''}">${esc(a[0])}</div><div class="h">${esc(a[1])}</div>${a[2] ? `<span class="tag">${ic('pin')}在${esc(a[2])}</span>` : shop ? `<span class="tag">${ic('user')}今天店裡 ${new Set(shop.map(x => x.n)).size} 人</span>` : '<div style="height:14px"></div>'}<div class="t2" style="margin-top:0">明天：${esc([b[0], b[1]].filter(Boolean).join(' '))}</div></div><div class="cupbox">${cup('me', .8, lead ? C.red : C.tea)}</div></div></div>
 <div class="body"><div class="sec" style="margin-top:0"><h2>${lead ? '今天要處理' : '還沒完成的事'}</h2><span>${rows.length ? rows.length + ' 件' : ''}</span></div><div class="list low">${rows.join('') || `<p class="ld">${D.at ? '新版這裡沒有要做的事' : '載入中…'}</p>`}</div>
 ${lead ? `<div class="sec"><h2>今天店裡</h2><span>${md(d)}（${WD[dow(d)]}）</span></div><button class="ros" data-go="shop">${shop ? roster(d, [myStore()]) : `<p class="fine" style="margin:0">${shiftMsg(myStore(), d.slice(0, 7)) || '今天的班表還沒發到新版'}</p>`}</button>` : ''}
 ${owe ? line('coin', `借支還剩 ${f(owe)} 元`, '看每一筆和扣款月份', 'myloan') : ''}
 ${old(lead ? ['打考核', '開考試', '清潔驗收', '報廢', '營收報表', '入庫', '留茶湯', '週報', '公告'] : ['劃假', '公告簽名', '考試', '考核', '清潔表', '報廢', '營收報表', '留茶湯'])}</div>`;
}

// ---------- 各頁 ----------
function pageSch() {
  const { ym, d, n } = SS, p = n && who(n), mine = x => STORES.flatMap(s => dayOf(s, x)).find(y => y.n === n);
  const cell = x => { if (n) { const w = mine(x); return w ? { c: w.a < 14 ? 'am' : 'pm1', x: hm(w.a) } : { x: pubd(STORES[0], x) || pubd(STORES[1], x) ? '休' : '' }; }
    const g = x >= today() ? [...new Set(STORES.flatMap(s => wins(s, x)).map(y => y.s[0]))].join('') : ''; return { c: pubd(STORES[0], x) || pubd(STORES[1], x) ? '' : 'wait', x: g, g: 1, l: g ? '，' + g + '要過去' : '' }; };
  const t = d === today() ? '今天要過去' : '這天要過去';
  return head('兩店班表', '兩間一起看，點日期就換') + `<div class="body"><div class="box">${calHead(ym, n ? `${esc(n)}的 ${+ym.slice(5)} 月` : '')}${n ? `<div class="skb">${p ? `<p class="fine" style="margin:0 0 6px">職能${p.rated_on ? `，${p.rated_on.replace(/-/g, '/')} 評的` : '還沒評'}，只有你看得到。點一下就改。</p>${SKN.map((x, i) => `<div class="skr"><b>${x}</b><div class="seg">${SKV.map((v, j) => `<button data-sk="${i},${j}" aria-pressed="${!!p.s && p.s[i] === j}">${v}</button>`).join('')}</div></div>`).join('')}` : `<p class="fine" style="margin:0">${D.skill && D.skill.v ? '員工名單裡找不到這個名字，沒辦法評職能。' : '職能還沒接。'}</p>`}</div><button class="more" data-sp="">看全部人</button>` : ''}${calendar(ym, cell, n ? '' : d)}<p class="fine">${n ? '數字是幾點上班。' : '日期下面紅色的「熱」「鳳」，是那天要過去的店。白底是還沒發到新版的。'}</p></div>
 <div class="sec"><h2>${md(d)}（${WD[dow(d)]}）${d === today() ? '今天' : ''}</h2><span>點名字看他整個月</span></div>${goBox(d, t)}${STORES.map(s => shiftMsg(s, ym) ? '' : line1(s, d)).join('')}
 <div class="box"><h3>怎麼算要過去</h3><p class="fine" style="margin-top:6px"><b>人少：</b>中午 11:00–13:30，熱河平日不到 5 人、假日不到 4 人，鳳山中山平日不到 4 人、假日不到 5 人；16:30–18:00 不到 3 人；18:00 以後平日不到 4 人、星期五六日不到 5 人。</p><p class="fine"><b>職能：</b>能自己煮茶或調飲的不到 2 位，或有新人但沒有人能帶。</p><p class="fine">連續 1 小時以上才會提醒。人數照班表算，外送出去的沒有扣掉。</p></div><button class="cta" data-go="pub">發班表</button></div>`;
}
function pageShop() {
  const s = myStore(), { ym, d } = SS, msg = shiftMsg(s, ym);
  return asView() + head('店裡班表', s) + `<div class="body"><div class="box">${calHead(ym)}${calendar(ym, x => ({ c: pubd(s, x) ? '' : 'wait' }), d)}</div><div class="sec"><h2>${md(d)}（${WD[dow(d)]}）</h2><span>${d === today() ? '今天' : ''}</span></div><div class="ros">${msg ? `<p class="fine" style="margin:0">${msg}</p>` : roster(d, [s]) || '<p class="fine" style="margin:0">這天的班表還沒發到新版</p>'}</div></div>`;
}
function pageMy() {
  const { ym, d } = SS, r = (SH.me || {})[ym] || {}, t = shiftTxt(d);
  return asView() + head('我的班表', '含支援另一間店的班') + `<div class="body"><div class="box">${calHead(ym)}${r.v ? calendar(ym, x => { const w = myRows(x).L, g = w.find(y => y.t); return g ? { c: g.t.a < 14 ? 'am' : 'pm1', x: hm(g.t.a) } : { c: w.length ? '' : 'wait', x: w.length ? esc((w[0].status || '休').slice(0, 2)) : '' }; }, d) + '<p class="fine">黃色早班、藍色晚班，數字是幾點上班。白底是還沒發到新版的。</p>' : `<p class="fine">${r.soon ? '還沒接，先看舊版。' : r.v === undefined && !r.err && !r.no ? '載入中…' : '沒讀到，等一下再打開看看。'}</p>`}</div>${r.v ? `<div class="sec"><h2>${md(d)}（${WD[dow(d)]}）</h2></div><div class="box"><h3>${esc(t[0])}</h3><p style="margin:4px 0 0">${esc(t[1])}${t[2] ? `・在${esc(t[2])}` : ''}</p></div>` : ''}</div>`;
}
function pageTodo() {
  const T = D.todo || {}, ym = today().slice(0, 7);
  return head('每月待辦', `${+ym.slice(5)} 月，做完打勾`) + `<div class="body">${T.v ? `<div class="list">${T.v.map(t => `<div class="row td"><span class="dot" style="--c:${t.done ? '#CDBDA6' : todoDays(t) < 0 ? C.red : C.blue};font-size:16px;font-weight:900">${t.day > 30 ? '底' : t.day}</span><span><b>${esc(t.title)}</b><small>${esc(t.note || '')}</small>${t.commands.length ? `<span class="cs">${t.commands.map(c => `<button data-cp="${esc(c)}">複製 ${esc(c)}</button>`).join('')}</span>` : ''}</span><button class="ckb" data-ck="${t.id}" aria-pressed="${t.done}">${t.done ? '完成' : '打勾'}</button></div>`).join('') || '<p class="ld">還沒有待辦項目</p>'}</div><p class="fine">這裡打勾只記在新版，舊版的勾不會跟著變。</p>` : old(['每月待辦'])}</div>`;
}
const pageAdd = () => head('快速輸入', '臨時要記的都在這裡') + `<div class="body"><div class="list">${[['coin', 'tea', '打支出', '項目、金額，送出就好', 'exp'], ['send', 'blue', '發班表', '從 Google 班表發到新版', 'pub'], ['note', 'brown', '借支單', '一般借支、分期借支', 'loannew'], ['user', 'pink', '新增員工', '員工資料裡面按新增', 'emp']].map(x => `<button class="row" data-go="${x[4]}"><span class="dot" style="--c:${C[x[1]]}">${ic(x[0])}</span><span><b>${x[2]}</b><small>${x[3]}</small></span><span class="go">${ic('go')}</span></button>`).join('')}</div><div style="height:14px"></div>${old(['簽收單', '登記紅榜', '開考試', '多劃假', '補資料', '考勤', '現場抽查', '拜訪地點', '開會內容'])}</div>`;
// 打支出
const PAY = ['現金', '轉帳', '信用卡'], SPLIT = ['一人一半', '全部熱河', '全部鳳山中山'];
const newKey = () => Date.now().toString(36) + '-' + Array.from(crypto.getRandomValues(new Uint8Array(8)), x => x.toString(16).padStart(2, '0')).join('');
const freshExp = () => ({ key: newKey(), st: '熱河', sp: SPLIT[0], pay: PAY[0], dt: today(), it: '', am: '', by: '', no: '' });
let EX = null, EXL = null, busy = false;
const chips = (k, L, cur) => `<div class="cs">${L.map(o => `<button data-pick="${k}|${o}" aria-pressed="${o === cur}">${o}</button>`).join('')}</div>`;
const inp = (k, l, v, a, opt) => `<label class="fl">${l}${opt ? ' <em>可以不填</em>' : ''}<input data-in="${k}" value="${esc(v)}" ${a || ''}></label>`;
function pageExp() {
  const v = EX || (EX = freshExp()), ym = today().slice(0, 7);
  return head('打支出', '', 'add') + `<div class="body"><div class="box"><div class="fl">門市${chips('st', [...STORES, '共用'], v.st)}</div>${v.st === '共用' ? `<div class="fl">怎麼分攤${chips('sp', SPLIT, v.sp)}</div>` : ''}${inp('it', '項目', v.it, 'placeholder="例：清潔用品"')}${inp('am', '金額', v.am, 'inputmode="numeric" placeholder="例：1250"')}<div class="fl">付款方式${chips('pay', PAY, v.pay)}</div>${inp('dt', '哪一天', v.dt, `type="date" max="${today()}"`)}${inp('by', '誰先付的', v.by, 'placeholder="沒有就不用填"', 1)}${inp('no', '備註', v.no, '', 1)}<div class="err" id="exErr"></div><button class="cta" data-exp="1"${busy ? ' disabled' : ''}>${busy ? '送出中…' : '送出支出'}</button><p class="fine">先試用就好：這裡打的存在新版資料庫，還沒有接回支出表，月底損益不會算到。真的支出先照舊從舊版打。</p></div>
 <div class="sec"><h2>${+ym.slice(5)} 月打的</h2><span>${EXL && EXL.v ? money(EXL.v.reduce((t, x) => t + x.amount, 0)) + ' 元' : ''}</span></div><div class="list">${!EXL ? '<p class="ld">載入中…</p>' : !EXL.v ? `<p class="ld">${fail(EXL)}</p>` : EXL.v.map(x => `<div class="row" style="grid-template-columns:minmax(0,1fr) auto"><span><b>${esc(x.item)}　${money(x.amount)}</b><small>${md(x.date)}・${x.store}${x.split ? `（熱河 ${f(x.rehe)}、鳳山 ${f(x.fengshan)}）` : ''}・${x.pay}${x.payer ? '・' + esc(x.payer) + '先付' : ''}${x.note ? '・' + esc(x.note) : ''}</small></span><button class="ckb2" data-void="${x.id}">刪除</button></div>`).join('') || '<p class="ld">這個月還沒有</p>'}</div></div>`;
}
const loadExp = () => call('expense_list', { p_month: today().slice(0, 7) }).then(r => { EXL = r; if (PAGE === 'exp') { keep(); draw(1); } });
const EXMSG = { amount_invalid: '金額要大於 0', name_required: '請填項目', date_invalid: '日期不對，不能填未來的日子' };
const sayErr = e => { const m = EXMSG[e.code] || (e.pg === 'PGRST202' ? '這個功能還沒接好，資料沒有存' : e.code === 'forbidden' ? '登入過期了，請重新登入' : '沒有送出，網路不穩，再按一次就好'); return m; };
function sendExp() {
  const v = EX, am = Number(String(v.am).replace(/[,\s]/g, ''));
  const miss = !v.it.trim() ? '請填項目' : !(Number.isInteger(am) && am > 0) ? '金額請填整數' : !v.dt ? '請選日期' : '';
  if (miss) { $('exErr').textContent = miss; return; }
  busy = true; draw(1);
  rpc('expense_add', { p_token: ME.token, p_key: v.key, p_date: v.dt, p_store: v.st, p_split: v.st === '共用' ? v.sp : null, p_item: v.it, p_amount: am, p_pay: v.pay, p_payer: v.by || null, p_note: v.no || null })
    .then(() => { busy = false; EX = { ...freshExp(), st: v.st, pay: v.pay }; toast(`記好了：${v.it.trim()} ${f(am)} 元`); draw(1); loadExp(); },
      e => { busy = false; draw(1); const x = $('exErr'); if (x) x.textContent = sayErr(e); });
}
// 發班表：兩週一期，從 2027/1/3 開始算
const period = d => { const n = Math.floor((Date.parse(d + 'T00:00:00Z') - Date.parse('2027-01-03T00:00:00Z')) / 864e5 / 14), a = addDaysYmd('2027-01-03', n * 14); return [a, addDaysYmd(a, 13)]; };
let PB = null;
function pagePub() {
  const now = period(today()), nx = period(addDaysYmd(now[1], 1)), v = PB || (PB = { st: '兩店', pe: 0, a: now[0], b: now[1], log: [] }), T = [`這一期 ${md(now[0])}–${md(now[1])}`, `下一期 ${md(nx[0])}–${md(nx[1])}`, '自己選日期'];
  return head('發班表', '', 'add') + `<div class="body"><div class="box"><div class="fl">門市${chips('pst', ['兩店', ...STORES], v.st)}</div><div class="fl">哪一期${chips('pe', T, T[v.pe])}</div>${v.pe === 2 ? inp('pa', '從哪天', v.a, 'type="date"') + inp('pb', '到哪天', v.b, 'type="date"') : ''}<div class="err" id="pbErr"></div><button class="cta" data-pub="1"${busy ? ' disabled' : ''}>${busy ? '發布中，大約半分鐘…' : '發布'}</button><p class="fine">從 Google 班表抓最新的放進新版。改班後再發一次，就會換成新的。</p><p class="fine">員工現在看的還是舊版，所以舊版也要照原本的方式發。</p></div>${v.log.length ? `<div class="sec"><h2>剛剛發的</h2></div><div class="list">${v.log.map(x => `<div class="row" style="grid-template-columns:minmax(0,1fr)"><span><b>${esc(x[0])}</b><small>${esc(x[1])}</small></span></div>`).join('')}</div>` : ''}</div>`;
}
function sendPub() {
  const v = PB, now = period(today()), [a, b] = v.pe === 0 ? now : v.pe === 1 ? period(addDaysYmd(now[1], 1)) : [v.a, v.b];
  if (!a || !b || b < a || Date.parse(b) - Date.parse(a) > 62 * 864e5) { $('pbErr').textContent = '日期不對，請再看一次（一次最多兩個月）'; return; }
  busy = true; draw(1);
  Promise.all((v.st === '兩店' ? STORES : [v.st]).map(s => publishStore(s, a, b).then(r => [s, r], () => [s, null]))).then(R => {
    busy = false; R.forEach(([s, r]) => v.log.unshift([`${s} ${md(a)}–${md(b)}`, r && r.ok ? `發好了，${r.days} 天、${r.n} 筆` : r ? '還沒看到新的班表，過一下再按一次；還是沒有就跟我說' : '沒有發出去，登入可能過期或網路不穩']));
    STORES.forEach(s => { SH[s] = {}; }); draw(1); toast(R.every(x => x[1] && x[1].ok) ? '班表發好了' : '有一間店沒有發成功'); loadHome();
  });
}
const pageSoon = (t, L) => () => head(t, '') + `<div class="body">${old(L)}</div>`;
const pageMore = () => {
  const o = VIEW === '老闆', l = VIEW === '幹部';
  return asView() + head(NAV[VIEW][NAV[VIEW].length - 1][1], '') + `<div class="body">${o ? line('week', '兩店班表', '', 'sch') + line('coin', '借支', '總表、扣款清單、新增', 'loan') + line('door', '離職待完成', '離職單、制服歸還', 'res') + line('note', '每月待辦', '', 'todo') : l ? line('id', '員工資料', '自己店的', 'emp') + line('door', '離職待完成', '', 'res') + line('coin', '我的借支', '', 'myloan') : line('coin', '我的借支', '', 'myloan')}
 <div style="height:14px"></div>${old(o ? ['留茶湯', '幹部週報', '劃假', '今天核對', '查詢', '公告', '手機通知'] : l ? ['考核', '考試', '清潔驗收', '報廢', '營收報表', '入庫', '留茶湯', '週報', '劃假', '公告', '拜訪'] : ['劃假', '公告', '考試', '考核', '清潔表', '報廢', '營收報表', '留茶湯', '拜訪', '開會內容', '欠時數', '對可樂說'])}
 ${isOwner() && o ? `<div class="sec"><h2>看別人的畫面</h2><span>用你的帳號看排版</span></div><div class="cs"><button data-view="幹部">幹部畫面</button><button data-view="員工">員工畫面</button></div>` : ''}<div class="two2 eq"><button class="cta g" data-pw="1">改密碼</button><button class="cta g" data-out="1">登出</button></div></div>`;
};
const PAGES = { home: () => VIEW === '老闆' ? homeBoss() : homeMe(), sch: pageSch, shop: pageShop, my: pageMy, todo: pageTodo, add: pageAdd, exp: pageExp, pub: pagePub, more: pageMore, rep: pageSoon('報表', ['淨利', '營收', '人事成本', '耗損', '柚香307', '熱銷商品', '支出']), kao: pageSoon('考核', ['打考核', '考核面談', '簽收單']) };
// 沿用原本程式的頁：[標題, 說明, 模組, 分頁]
const MODS = { emp: ['員工資料', '點名字看詳細', '員工資料', ['員工主檔']], res: ['離職待完成', '兩個都勾完就會消失', '員工資料', ['離職待完成']], loan: ['借支', '', '借支', ['借支總表', '扣款清單', '新增借支']], loannew: ['借支單', '', '借支', ['新增借支']], myloan: ['我的借支', '', '我的借支', ['我的借支']] };
const ALLOW = { 老闆: ['home', 'rep', 'add', 'kao', 'emp', 'more', 'sch', 'todo', 'exp', 'pub', 'res', 'loan', 'loannew'], 幹部: ['home', 'shop', 'my', 'res', 'emp', 'myloan', 'more'], 員工: ['home', 'my', 'myloan', 'more'] };
let MOD = '', SUB = '';

function draw(stay) {
  const y = scrollY, m = MODS[PAGE];
  $('ap').hidden = !!m; $('pg-mod').hidden = !m; $('home').classList.toggle('hide', HIDE);
  if (!m) { $('ap').innerHTML = PAGES[PAGE](); }
  $('bar').innerHTML = nav();
  if (stay) scrollTo(0, y);
}
function openMod() {
  const [t, x, mod, subs] = MODS[PAGE];
  if (MOD !== mod || !subs.includes(SUB)) SUB = subs[0];
  MOD = mod; $('mTitle').textContent = t; $('mSub').textContent = x; $('mBack').textContent = PAGE === 'loannew' ? '‹ 快速輸入' : '‹ 首頁'; $('mBack').onclick = () => go(PAGE === 'loannew' ? 'add' : 'home');
  $('subTabs').style.display = subs.length > 1 ? 'flex' : 'none';
  $('subTabs').innerHTML = subs.map(s => `<span data-sub="${s}" class="${s === SUB ? 'on' : ''}">${s}</span>`).join('');
  $('staffView').style.display = mod === '員工資料' && SUB === '員工主檔' ? 'block' : 'none';
  $('resignView').style.display = mod === '員工資料' && SUB === '離職待完成' ? 'block' : 'none';
  $('loanView').style.display = mod.includes('借支') ? 'block' : 'none';
  $('hSwitch').style.display = isOwner() && mod !== '我的借支' ? 'block' : 'none';
  if (SUB === '員工主檔') initStaff(); else modRefresh();
}
function modRefresh() {
  if (SUB === '員工主檔') loadStaff(); else if (SUB === '離職待完成') loadPending(); else if (MOD === '借支') loadLoan(); else if (MOD === '我的借支') loadMyLoan();
}
const go = p => { if (location.hash === '#' + p) open1(); else location.hash = p; };
function open1() {
  if (!ME || !$('home').classList.contains('on')) return;
  const p = location.hash.slice(1); PAGE = ALLOW[VIEW].includes(p) ? p : 'home'; LOAN_PERSON = null;
  if (MODS[PAGE]) { draw(); scrollTo(0, 0); openMod(); return; }
  if (PAGE === 'sch' || PAGE === 'shop' || PAGE === 'my') { SS.d = today(); SS.ym = SS.d.slice(0, 7); SS.n = ''; }
  if (PAGE === 'exp') { EXL = null; loadExp(); }
  draw(); scrollTo(0, 0);
  if (!D.at || Date.now() - D.at > 60000 || PAGE === 'home') loadHome();
}
window.addEventListener('hashchange', open1);
function needMonth() {
  const ym = SS.ym, L = PAGE === 'my' ? ['me'] : PAGE === 'shop' ? [myStore()] : STORES, miss = L.filter(s => !(SH[s] || {})[ym]);
  if (miss.length) Promise.all(miss.map(s => s === 'me' ? loadMine(ym) : loadShift(s, ym))).then(() => { if (SS.ym === ym) draw(1); });
}
// 重畫之前先把打到一半的字留下來
function keep() { document.querySelectorAll('#ap [data-in]').forEach(e => { const k = e.dataset.in; if (k === 'pa') PB.a = e.value; else if (k === 'pb') PB.b = e.value; else if (EX) EX[k] = e.value; }); }

$('home').addEventListener('input', e => { if (e.target.dataset.in) keep(); });
$('home').addEventListener('click', e => {
  const s = e.target.closest('#subTabs span'); if (s) { SUB = s.dataset.sub; LOAN_PERSON = null; openMod(); return; }
  const b = e.target.closest('button'); if (!b) return; const q = b.dataset;
  if (q.go) return go(q.go);
  if (q.eye) { HIDE = !HIDE; localStorage.setItem('v2_hide', HIDE ? '1' : '0'); draw(1); toast(HIDE ? '金額藏起來了，再按一次就會出現' : '金額顯示了'); return; }
  if (q.view) { VIEW = q.view; D = {}; if (location.hash.slice(1) === 'home') open1(); else go('home'); return; }
  if (q.out) return logout();
  if (q.pw) return openMyPw();
  if (q.ym) { SS.ym = addMonths(SS.ym, +q.ym); SS.d = SS.ym === today().slice(0, 7) ? today() : SS.ym + '-01'; draw(1); needMonth(); return; }
  if (q.sd) { SS.d = q.sd; SS.n = ''; draw(1); return; }
  if (q.sp !== undefined) { SS.n = q.sp; draw(); scrollTo(0, 0); return; }
  if (q.sk) {
    const p = who(SS.n), [i, v] = q.sk.split(',').map(Number), a = p.s ? p.s.slice() : [0, 0, 0, 0]; a[i] = v;
    call('skill_set', { p_id: p.id, p_s: a }).then(r => { if (r.v) { p.s = a; p.rated_on = today(); toast('改好了'); } else toast('沒有改成功，再按一次'); draw(1); }); return;
  }
  if (q.ck) {
    const t = D.todo.v.find(x => String(x.id) === q.ck); b.disabled = true;
    call('monthly_todo_check', { p_id: t.id, p_month: today().slice(0, 7), p_done: !t.done }).then(r => { if (r.v) t.done = !t.done; else toast('沒有存到，再按一次'); draw(1); }); return;
  }
  if (q.cp) { navigator.clipboard.writeText(q.cp).then(() => toast('已複製 ' + q.cp), () => toast('這支手機不能自動複製，請長按選取')); return; }
  if (q.pick) { keep(); const [k, o] = q.pick.split('|'); if (k === 'pst') PB.st = o; else if (k === 'pe') PB.pe = ['這', '下', '自'].indexOf(o[0]); else EX[k] = o; draw(1); return; }
  if (q.exp) { keep(); return sendExp(); }
  if (q.pub) { keep(); return sendPub(); }
  if (q.void) { const x = EXL.v.find(y => String(y.id) === q.void); if (confirm(`刪除「${x.item} ${f(x.amount)} 元」？`)) call('expense_void', { p_id: x.id }).then(r => { toast(r.v ? '刪掉了' : '沒有刪成功，再按一次'); loadExp(); }); }
});

// ---------- 進首頁 ----------
function enterHome() {
  VIEW = ME.role === '老闆' ? '老闆' : ME.role === '幹部' ? '幹部' : '員工';
  D = {}; MOD = SUB = ''; EX = EXL = PB = null; Object.keys(SH).forEach(k => delete SH[k]);
  renderSwitch(); show('home'); open1();
}
(function boot() {
  let saved = null; try { saved = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { }
  if (saved && saved.id && saved.token && !saved.mustChange) { ME = saved; enterHome(); }
})();
