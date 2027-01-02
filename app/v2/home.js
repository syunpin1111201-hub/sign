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
const loadShift = (s, ym) => call('shift_month', { p_store: s, p_from: ym + '-01', p_to: monthEnd(ym) }).then(r => { (SH[s] = SH[s] || {})[ym] = r; });
const loadMine = ym => call('my_shifts', { p_from: ym + '-01', p_to: monthEnd(ym) }).then(r => { (SH.me = SH.me || {})[ym] = r; });

// 首頁要的一次跟資料庫拿完，看得到什麼由資料庫決定
function loadHome() {
  const seq = ++SEQ, ym = today().slice(0, 7), nx = addMonths(ym, 1);
  return call('home_load', { p_month: ym }).then(r => {
    if (seq !== SEQ || !ME) return;
    if (r.no) { logout(); $('loginErr').textContent = '登入過期了，請再登入一次'; return; }
    const L = { at: Date.now() };
    if (r.v) {
      const v = r.v; L.mine = { v: v.mine }; L.slip = v.slip;
      SH.me = { ...SH.me, [ym]: { v: v.me.filter(x => x.date < nx) }, [nx]: { v: v.me.filter(x => x.date >= nx) } };
      Object.keys(v.stores || {}).forEach(k => { SH[k] = { ...SH[k], [ym]: { v: v.stores[k].shift } }; });
      L.job = v.job; L.lb = v.lb; L.rev = v.rev; L.ann = v.ann; L.kao = v.kao; L.talk = v.talk; L.anno = v.anno; L.chg = v.chg; L.wsign = v.wsign; L.leadleft = v.leadleft; L.loanauto = v.loanauto; ['exam', 'owe', 'lv', 'exams', 'clash', 'trial', 'owetodo', 'tea', 'duty', 'dutyin', 'punch', 'wk', 'visit', 'punchleft'].forEach(k => { L[k] = v[k]; });
      L.res = v.stores ? Object.fromEntries(Object.keys(v.stores).map(k => [k, v.stores[k].res])) : null;
      L.loans = v.loans; L.slips = v.slips; L.todo = v.todo ? { v: v.todo } : {};
      L.skill = v.skill && v.skill.some(x => x.s) ? { v: v.skill } : { soon: 1 };
    } else {
      L.bad = r; L.mine = L.todo = L.skill = r;
      const M = VIEW === '老闆' ? STORES : VIEW === '幹部' ? [myStore()] : [];
      [...M, 'me'].forEach(k => { const c = (SH[k] || {})[ym]; if (!c || !c.v) SH[k] = { ...SH[k], [ym]: r }; });
    }
    D = L;
    const el = document.activeElement;
    if (!SIGN && !(el && el.closest && el.closest('#ap') && /INPUT|SELECT|TEXTAREA/.test(el.tagName)) && !(PAGE === 'kao' && K && K.n)) { keep(); draw(1); }
    homeCalc();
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
// 同一天兩個班（早班加晚班）兩個時間都寫，晚班是藍色那一條
const shCell = L => { const W = L.slice().sort((a, b) => a.a - b.a), w = W[0]; return W.length > 1 ? { c: 'two', x: `<em${w.a < 14 ? '' : ' class="p"'}>${hm(w.a)}</em>` + W.slice(1, 3).map(y => `<em${y.a < 14 ? '' : ' class="p"'}>${hm(y.a)}</em>`).join(''), l: `，${W.length} 個班：${W.map(rng).join('、')}` } : { c: w.a < 14 ? 'am' : 'pm1', x: hm(w.a) }; };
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
const head = (t, x, back) => `<div class="kh"><button class="bk" data-go="${back || 'home'}">‹ ${back === 'add' ? '快速輸入' : back === 'sch' ? '兩店班表' : back === 'kao' ? '考核' : back === 'job' ? VIEW === '幹部' ? '核對' : '今天要填的' : back === 'more' ? NAV[VIEW][NAV[VIEW].length - 1][1] : '首頁'}</button><h2>${t}</h2><p>${x || ''}</p></div>`;
const NAV = {
  老闆: [['home', '首頁', 'home'], ['chart', '報表', 'rep'], ['add', '輸入', 'add'], ['star', '考核', 'kao'], ['id', '員工', 'emp'], ['user', '更多', 'more']],
  幹部: [['home', '首頁', 'home'], ['week', '店裡班表', 'shop'], ['cal', '我的班', 'my'], ['star', '考核', 'kao'], ['user', '更多', 'more']],
  員工: [['home', '首頁', 'home'], ['cal', '劃假', 'lv'], ['week', '班表', 'my'], ['note', '公告', 'ann'], ['user', '我的', 'more']]
};
const UNDER = { exp: 'add', pub: 'add', slip: 'add', loannew: 'add', sch: 'home', todo: 'home', loan: 'home', kaolead: 'kao', lbon: 'add', punch: 'add', tea: 'home', duty: 'home', week: 'home', weekb: 'home', job: 'home', jcln: 'home', jrev: 'home', jwas: 'home', jdep: 'home', jboss: 'home', exam: 'home' };
const nav = () => { const N = NAV[VIEW], on = N.some(x => x[2] === PAGE) ? PAGE : PAGE === 'exams' ? (VIEW === '老闆' ? 'add' : 'home') : UNDER[PAGE] || 'more'; return `<div class="nav" style="grid-template-columns:repeat(${N.length},minmax(0,1fr))">${N.map(x => `<button class="${x[2] === on ? 'on' : ''}${x[0] === 'add' ? ' pl' : ''}" data-go="${x[2]}">${ic(x[0])}${x[1]}${x[2] === 'ann' && D.ann ? `<i class="nb">${D.ann}</i>` : ''}</button>`).join('')}</div>`; };
const line = (i, t, x, go) => `<button class="say b" data-go="${go}">${ic(i)}<span><b>${t}</b>${x ? `<small>${x}</small>` : ''}</span><span class="go">${ic('go')}</span></button>`;
const old = (L, t) => `<div class="box soonb"><h3>${t || '還沒接，先用舊版'}</h3><p>${L.join('、')}</p><a class="cta g" href="${OLD}">打開舊版</a></div>`;
const row = (i, c, t, x, pl, go, red) => `<button class="row" data-go="${go}"><span class="dot" style="--c:${C[c]}">${ic(i)}</span><span><b>${t}</b><small>${x}</small></span><span class="pill${red ? ' red' : ''}">${pl}</span></button>`;
const hello = eye => { const h = +new Date(Date.now() + 8 * 36e5).toISOString().slice(11, 13), d = today(); return `<div class="hi">${logo}<div><b>${h < 11 ? '早安' : h < 18 ? '午安' : '晚安'}，${esc(ME.name)}</b><span>${+d.slice(5, 7)} 月 ${+d.slice(8)} 日 星期${WD[dow(d)]}・${VIEW === '老闆' ? '兩間店一起看' : myStore() + (VIEW === '幹部' ? '幹部' : '')}</span></div>${eye ? `<button class="bell" data-eye="1" aria-label="${HIDE ? '顯示金額' : '藏金額'}">${ic('eye')}</button>` : ''}</div>`; };
const asView = () => isOwner() && VIEW !== '老闆' ? `<div class="asv">你在看${VIEW}的畫面（${esc(myStore())}）<button data-view="老闆">回老闆</button></div>` : '';
const copyTx = (t, ok) => navigator.clipboard.writeText(t).then(() => toast(ok), () => toast('這支手機不能自動複製'));
const toast = t => { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 3200); };
let HIDE = localStorage.getItem('v2_hide') === '1';

// ---------- 首頁 ----------
const fail = r => r.soon ? '還沒接' : '沒讀到';
const todoDays = t => { const d = today(), last = +monthEnd(d.slice(0, 7)).slice(8); return Math.min(t.day, last) - +d.slice(8); };
const todoWhen = t => { const n = todoDays(t); return t.done ? '完成' : n < 0 ? '過期' : n === 0 ? '今天' : n === 1 ? '明天' : `剩 ${n} 天`; };
const homeJob = () => { const j = D.job; if (!j) return ''; const V = STORES.map(s => { const r = (j[s] || {}).rev || {}, x = r['晚班'] || r['早班']; return x && `${s} ${money(x.rev)}${r['晚班'] ? '' : '（早班）'}`; }); return line('broom', '兩店填的內容', V.some(Boolean) ? '今天營業額：' + V.map((t, i) => t || STORES[i] + ' 還沒填').join('、') : '營收、清潔、報廢、入庫。今天新版還沒有人填', 'jboss'); };
function homeBoss() {
  if (!D.at) return `<div class="hero">${hello(1)}<div class="ask"><div class="sec"><h2>等你決定</h2></div><div class="list"><p class="ld">載入中…</p></div></div></div>`;
  const L = D.loans, R = D.res, T = D.todo || {}, rows = [], per = (A, f) => STORES.map(f).filter(Boolean).join('、');
  if (L) {
    const wait = L.filter(x => x.signed && !x.paid), cnt = k => wait.filter(x => x.store === k).length;
    if (wait.length) rows.push(row('coin', 'tea', '借支簽好了', per(0, k => cnt(k) ? `${k} ${cnt(k)} 筆` : '') + '，等你確認匯款', wait.length + ' 筆', 'loan', 1));
  }
  const LA = D.loanauto; if (LA) rows.push(row('coin', LA.bad ? 'red' : 'tea', LA.bad ? '借支自動扣沒成功' : '借支扣好了', LA.bad ? '一筆都還沒扣，點進去再扣一次' : `${+LA.p.slice(5)} 月的 ${LA.n} 筆，共 ${money(LA.total)} 元`, LA.bad ? '要處理' : '看清單', 'loan', LA.bad));
  const LL = D.leadleft; if (LL && LL.n) rows.push(row('star', 'tea', '打幹部考核', `${+LL.p.slice(5)} 月期：` + [LL.lead && `幹部考核 ${LL.lead} 位`, LL.res && `儲備的員工考核 ${LL.res} 位`].filter(Boolean).join('、') + '還沒打', LL.n + ' 位', LL.lead ? 'kaolead' : 'kao', 1));
  const wk = D.wk; if (wk && (wk.help || wk.miss)) rows.push(row('send', 'sky', '幹部週報', [wk.help && `${wk.help} 件需要協助，等你回`, wk.miss && `${wk.miss} 位上週還沒交`].filter(Boolean).join('、'), wk.help ? wk.help + ' 件' : wk.miss + ' 位', 'weekb', 1));
  if (D.talk) rows.push(row('star', 'blue', '考核還沒談', '幹部打好了，談完在你手機簽', D.talk + ' 位', 'kao', 1));
  if (D.chg) rows.push(row('week', 'sky', '班表有改', '名單複製好，貼到門市大群', D.chg + ' 次', 'pub', 1));
  if (D.slips) rows.push(row('slip', 'yam', '簽收單還沒簽', '要當面簽的，點進去選人', D.slips + ' 張', 'slip', 1));
  if (R) { const n = STORES.map(k => (R[k] || []).length); if (n[0] + n[1]) rows.push(row('door', 'pink', '離職還沒辦完', per(0, (k, i) => n[i] ? `${k} ${n[i]} 位` : '') + '，離職單或制服還沒好', n[0] + n[1] + ' 位', 'res')); }
  if (T.v) T.v.filter(t => !t.done && todoDays(t) <= 1).forEach(t => rows.push(row('note', 'red', esc(t.title), esc(t.note || '每月待辦'), todoWhen(t), 'todo', todoDays(t) <= 0)));
  if (D.clash) rows.push(row('cal', 'red', '同一天太多人休', '還沒截止，可以先喬', D.clash + ' 天', 'lvb', 1));
  if (D.owetodo) rows.push(row('clock', 'pink', '劃了欠休', '要不要記進尚欠時數', D.owetodo + ' 天', 'owe'));
  if (D.trial) rows.push(row('star', 'sky', '轉正考核', '果汁考過滿 30 天', D.trial + ' 位', 'exams'));
  if (D.punchleft) rows.push(row('clock', 'pink', '打卡補正還沒送', '點進去看是誰，可以複製提醒', D.punchleft + ' 位', 'punch'));
  if (D.anno) rows.push(row('note', 'sky', '公告還沒簽完', '點進去看是誰', D.anno + ' 份', 'ann'));
  const broke = !!D.bad, d = today(), next = T.v && T.v.filter(t => !t.done).sort((a, b) => todoDays(a) - todoDays(b))[0];
  const owe = L ? L.filter(x => x.paid).reduce((t, x) => t + x.balance, 0) : null;
  return `<div class="hero">${hello(1)}<div class="ask"><div class="sec"><h2>等你決定</h2>${rows.length ? `<span>${rows.length} 件</span>` : ''}</div><div class="list">${rows.join('') || `<p class="ld">${broke ? '有資料沒讀到，等一下再打開看看' : '目前沒有等你決定的事'}</p>`}</div></div></div>
 <div class="body"><button class="ros" data-go="sch"><span class="rh"><b>今天班表 ${md(d)}（${WD[dow(d)]}）</b><span>看時間線 ›</span></span>${goBox(d, '今天要過去')}${roster(d, STORES)}</button>
 <div class="fast">${[['coin', 'tea', '借支還欠', owe === null ? '沒讀到' : money(owe), 'loan'], ['note', 'red', '每月待辦', T.v ? (next ? todoWhen(next) + ' ' + esc(next.title) : '都做完了') : fail(T), 'todo']].map(x => `<button data-go="${x[4]}"><span class="dot" style="--c:${C[x[1]]}">${ic(x[0])}</span><span><small>${x[2]}</small><b>${x[3]}</b></span></button>`).join('')}</div>
 ${homeJob()}</div>`;
}
// 幹部、員工：自己今天和明天的班
const myRows = d => { const r = (SH.me || {})[d.slice(0, 7)]; if (!r) return { w: '載入中…' }; if (!r.v) return { w: r.soon ? '還沒接' : '沒讀到' }; return { L: r.v.filter(x => x.date === d).map(x => ({ ...x, t: parseT(x.time) })) }; };
const shiftTxt = d => {
  const { w, L } = myRows(d); if (w) return [w, ''];
  const W = L.filter(x => x.t).sort((a, b) => a.t.a - b.t.a); if (W.length) return [W.map(x => x.t.a >= 14 ? '晚班' : '早班').join('＋'), W.map(x => rng(x.t) + (W.length > 1 && x.store && x.store !== myStore() ? `（${x.store}）` : '')).join('、'), W.length > 1 ? '' : W.map(x => x.store).find(s => s && s !== myStore())];
  return L.length ? [L[0].status || '休', ''] : ['沒有班', '班表還沒發，或這天沒排'];
};
function homeMe() {
  const lead = VIEW === '幹部', d = today(), a = shiftTxt(d), b = shiftTxt(addDaysYmd(d, 1)), rows = [];
  const mine = (D.mine && D.mine.v) || [], sign = mine.filter(x => x.status === '進行中' && x.sign_state === '待簽名'), owe = mine.filter(x => x.status === '進行中' && x.disbursed_at).reduce((t, x) => t + x.balance, 0);
  const ex = D.exam, lv = D.lv, es = D.exams;
  if (ex && /待考|作答中/.test(ex.state)) rows.push(row('pen', 'red', ex.kind + '考試', ex.state === '待考' ? `開好了，${ex.left} 分鐘內要開始` : '還沒交卷，點進去繼續寫', '現在', 'exam', 1));
  if (sign.length) rows.push(row('coin', 'tea', '借支單要簽名', '打開看金額，沒問題再簽', sign.length + ' 張', 'myloan', 1));
  if (D.slip) rows.push(row('slip', 'yam', '簽收單要簽名', '金額對了再簽，可以一次簽完', D.slip + ' 張', 'slipmy', 1));
  if (D.rev && lead) rows.push(row('star', 'blue', '幹部考核要簽名', '看過分數，沒問題再簽', D.rev + ' 張', 'kaomy', 1));
  if (D.ann) rows.push(row('note', 'sky', '公告要簽名', '簽完還可以回來看', D.ann + ' 則', 'ann', 1));
  const wk = D.wk; if (lead && wk && wk.week && !isOwner()) {
    if (wk.over && !wk.sent) rows.push(row('send', 'red', '補上週的週報', `${wT(wk.week)} 還沒交，星期二以前都還收`, '晚了', 'week', 1));
    else if (dow(d) === 0) rows.push(row('send', 'sky', wk.sent ? '週報交了' : '寫週報', wk.sent ? '23:59 前都可以改' : wk.has ? '寫到一半，還沒送出' : '今天 23:59 前，寫一半會幫你存著', wk.sent ? '交了' : '今天', 'week', !wk.sent));
    if (wk.reply) rows.push(row('talk', 'sky', '可樂回你的週報了', '點進去看', wk.reply + ' 篇', 'week', 1));
  }
  if (lead && D.visit) rows.push(row('pin', 'pink', '拜訪杯數要確認', '確認後才算獎金', D.visit + ' 筆', 'visit', 1));
  const DI = lead && D.dutyin; if (DI && DI.pm && !DI.pm.pub && hour() < 17 && hour() >= 5) rows.push(row('pin', 'blue', '看今晚崗位', DI.pm.warn ? '有地方要你看一下，17:00 員工就看得到' : '17:00 員工就看得到，要換現在換', DI.pm.warn ? DI.pm.warn + ' 個提醒' : '排好了', 'duty', DI.pm.warn > 0));
  rows.push(...dutyRows());
  const q = lead && D.kao; if (q && q.n < q.total) rows.push(row('star', 'tea', '打員工考核', `${+d.slice(5, 7)} 月期，${+d.slice(5, 7)}/23 前`, `${q.n}／${q.total}`, 'kao', +d.slice(8) >= 20));
  const jl = jobLeft(); if (jl) rows.push(row('broom', 'blue', lead ? '店裡今天要核對' : '今天要填的', jl.join('、') || '都填好了', jl.length ? jl.length + ' 件' : '完成', 'job'));
  if (lead && D.lb) rows.push(row('coin', 'yam', '獎金公告', `${+D.lb.period.slice(5)} 月期，點開看怎麼算的`, money(D.lb.total), 'lbmy'));
  if (lead && es && (es.open || es.done)) rows.push(row('pen', 'blue', '今天的考試', [es.open && `${es.open} 場還在考`, es.done && `${es.done} 場考完了`].filter(Boolean).join('，'), '看成績', 'exams'));
  if (lead && D.clash) rows.push(row('cal', 'red', '同一天太多人休', '店裡有人劃到同一天，先喬一下', D.clash + ' 天', 'lv'));
  if (lv && !isOwner()) { const n = Math.round((Date.parse(lv.dl) - Date.parse(d)) / 864e5); if (lv.grant > 0) rows.push(row('cal', 'tea', '多劃假可以選了', `可樂開給你，還有 ${lv.grant} 天沒選`, '還沒選', 'lv', 1)); if (!lv.n && !lv.fx && n <= 7) rows.push(row('cal', 'tea', '劃假', `${md(lv.s)}–${md(lv.e)} 還沒劃`, n > 0 ? `剩 ${n} 天` : '今天截止', 'lv', n <= 1)); }
  const res = lead && D.res && D.res[myStore()] || []; if (res.length) rows.push(row('door', 'pink', '離職待完成', '手寫離職單、制服歸還', res.length + ' 位', 'res'));
  const shop = lead && pubd(myStore(), d) ? dayOf(myStore(), d) : null;
  return `${asView()}<div class="hero">${hello()}<div class="shift"><div><div class="k">今天的班</div><div class="n${a[0].length > 3 ? ' s' : ''}">${esc(a[0])}</div><div class="h">${esc(a[1]).replace('、', '<br>')}</div>${a[2] ? `<span class="tag">${ic('pin')}在${esc(a[2])}</span>` : shop ? `<span class="tag">${ic('user')}今天店裡 ${new Set(shop.map(x => x.n)).size} 人</span>` : dutyTag() || '<div style="height:14px"></div>'}<div class="t2" style="margin-top:0">明天：${esc([b[0], b[1]].filter(Boolean).join(' '))}</div></div><div class="cupbox">${cup('me', .8, lead ? C.red : C.tea)}</div></div></div>
 <div class="body">${lead ? '' : teaHome()}<div class="sec" style="margin-top:0"><h2>${lead ? '今天要處理' : '還沒完成的事'}</h2><span>${rows.length ? rows.length + ' 件' : ''}</span></div><div class="list low">${rows.join('') || `<p class="ld">${D.bad ? '沒讀到，等一下再打開看看' : D.at ? '新版這裡沒有要做的事' : '載入中…'}</p>`}</div>
 ${lead ? `<div class="sec"><h2>今天店裡</h2><span>${md(d)}（${WD[dow(d)]}）</span></div><button class="ros" data-go="shop">${shop ? roster(d, [myStore()]) : `<p class="fine" style="margin:0">${shiftMsg(myStore(), d.slice(0, 7)) || '今天的班表還沒發到新版'}</p>`}</button>` : ''}
 ${owe ? line('coin', `借支還剩 ${f(owe)} 元`, '看每一筆和扣款月份', 'myloan') : ''}
 ${D.owe > 0 ? `<div class="say b"><span class="ow">${ic('clock')}</span><span><b>尚欠時數 ${f1(D.owe)} 小時</b><small>只有你和可樂看得到，要補班找可樂</small></span></div>` : ''}
 ${punchHome()}${lead ? teaLine() + line('pin', '崗位', '今天、明天誰站哪裡，要換在這裡換', 'duty') : D.duty || isOwner() ? line('pin', '今天的崗位', '誰站哪裡、誰去拜訪', 'duty') : ''}
 ${lead ? line('pen', '幫員工開考試', '果汁、茶譜，要在現場考', 'exams') : ''}
</div>`;
}

// ---------- 各頁 ----------
function pageSch() {
  const { ym, d, n } = SS, p = n && who(n), mine = x => STORES.flatMap(s => dayOf(s, x)).filter(y => y.n === n);
  const cell = x => { if (n) { const w = mine(x); return w.length ? shCell(w) : { x: pubd(STORES[0], x) || pubd(STORES[1], x) ? '休' : '' }; }
    const g = x >= today() ? [...new Set(STORES.flatMap(s => wins(s, x)).map(y => y.s[0]))].join('') : ''; return { c: pubd(STORES[0], x) || pubd(STORES[1], x) ? '' : 'wait', x: g, g: 1, l: g ? '，' + g + '要過去' : '' }; };
  const t = d === today() ? '今天要過去' : '這天要過去';
  return head('兩店班表', '兩間一起看，點日期就換') + `<div class="body"><div class="box">${calHead(ym, n ? `${esc(n)}的 ${+ym.slice(5)} 月` : '')}${n ? `<div class="skb">${p ? `<p class="fine" style="margin:0 0 6px">職能${p.rated_on ? `，${p.rated_on.replace(/-/g, '/')} 評的` : '還沒評'}，只有你看得到。點一下就改。</p>${SKN.map((x, i) => `<div class="skr"><b>${x}</b><div class="seg">${SKV.map((v, j) => `<button data-sk="${i},${j}" aria-pressed="${!!p.s && p.s[i] === j}">${v}</button>`).join('')}</div></div>`).join('')}` : `<p class="fine" style="margin:0">${D.skill && D.skill.v ? '員工名單裡找不到這個名字，沒辦法評職能。' : '職能還沒接。'}</p>`}</div><button class="more" data-sp="">看全部人</button>` : ''}${calendar(ym, cell, n ? '' : d)}<p class="fine">${n ? '數字是幾點上班。有兩個時間的，是那天早班、晚班都有。' : '日期下面紅色的「熱」「鳳」，是那天要過去的店。白底是還沒發到新版的。'}</p></div>
 <div class="sec"><h2>${md(d)}（${WD[dow(d)]}）${d === today() ? '今天' : ''}</h2><span>點名字看他整個月</span></div>${goBox(d, t)}${STORES.map(s => shiftMsg(s, ym) ? '' : line1(s, d)).join('')}
 <div class="box"><h3>怎麼算要過去</h3><p class="fine" style="margin-top:6px"><b>人少：</b>中午 11:00–13:30，熱河平日不到 5 人、假日不到 4 人，鳳山中山平日不到 4 人、假日不到 5 人；16:30–18:00 不到 3 人；18:00 以後平日不到 4 人、星期五六日不到 5 人。</p><p class="fine"><b>職能：</b>能自己煮茶或調飲的不到 2 位，或有新人但沒有人能帶。</p><p class="fine">連續 1 小時以上才會提醒。人數照班表算，外送出去的沒有扣掉。</p></div><button class="cta" data-go="pub">發班表</button></div>`;
}
function pageShop() {
  const s = myStore(), { ym, d } = SS, msg = shiftMsg(s, ym);
  return asView() + head('店裡班表', s) + `<div class="body"><div class="box">${calHead(ym)}${calendar(ym, x => ({ c: pubd(s, x) ? '' : 'wait' }), d)}</div><div class="sec"><h2>${md(d)}（${WD[dow(d)]}）</h2><span>${d === today() ? '今天' : ''}</span></div><div class="ros">${msg ? `<p class="fine" style="margin:0">${msg}</p>` : roster(d, [s]) || '<p class="fine" style="margin:0">這天的班表還沒發到新版</p>'}</div></div>`;
}
function pageMy() {
  const { ym, d } = SS, r = (SH.me || {})[ym] || {}, t = shiftTxt(d);
  return asView() + head('我的班表', '含支援另一間店的班') + `<div class="body"><div class="box">${calHead(ym)}${r.v ? calendar(ym, x => { const w = myRows(x).L, g = w.filter(y => y.t).map(y => y.t); return g.length ? shCell(g) : { c: w.length ? '' : 'wait', x: w.length ? esc((w[0].status || '休').slice(0, 2)) : '' }; }, d) + '<p class="fine">黃色早班、藍色晚班，數字是幾點上班，有兩個時間就是那天兩個班都有。白底是還沒發到新版的。</p>' : `<p class="fine">${r.soon ? '還沒接，先看舊版。' : r.v === undefined && !r.err && !r.no ? '載入中…' : '沒讀到，等一下再打開看看。'}</p>`}</div>${r.v ? `<div class="sec"><h2>${md(d)}（${WD[dow(d)]}）</h2></div><div class="box"><h3>${esc(t[0])}</h3><p style="margin:4px 0 0">${esc(t[1])}${t[2] ? `・在${esc(t[2])}` : ''}</p></div>` : ''}</div>`;
}
function pageTodo() {
  const T = D.todo || {}, ym = today().slice(0, 7);
  return head('每月待辦', `${+ym.slice(5)} 月，做完打勾`) + `<div class="body">${T.v ? `<div class="list">${T.v.map(t => `<div class="row td"><span class="dot" style="--c:${t.done ? '#CDBDA6' : todoDays(t) < 0 ? C.red : C.blue};font-size:16px;font-weight:900">${t.day > 30 ? '底' : t.day}</span><span><b>${esc(t.title)}</b><small>${esc(t.note || '')}</small>${t.commands.length ? `<span class="cs">${t.commands.map(c => `<button data-cp="${esc(c)}">複製 ${esc(c)}</button>`).join('')}</span>` : ''}</span><button class="ckb" data-ck="${t.id}" aria-pressed="${t.done}">${t.done ? '完成' : '打勾'}</button></div>`).join('') || '<p class="ld">還沒有待辦項目</p>'}</div><p class="fine">這裡打勾只記在新版，舊版的勾不會跟著變。</p>` : old(['每月待辦'])}</div>`;
}
const pageAdd = () => head('快速輸入', '臨時要記的都在這裡') + `<div class="body"><div class="list">${[['coin', 'tea', '打支出', '項目、金額，送出就好', 'exp'], ['send', 'blue', '發班表', '從 Google 班表發到新版', 'pub'], ['note', 'brown', '借支單', '一般借支、分期借支', 'loannew'], ['slip', 'yam', '簽收單', '獎金、補助、薪資，選人一次簽完', 'slip'], ['star', 'sky', '幹部獎金', '填多發，送出幹部才看得到', 'lbon'], ['pen', 'red', '開考試', '開考、看成績、轉正考核', 'exams'], ['clock', 'brown', '考勤', '打卡補正，貼公告發給要補的人', 'punch'], ['cal', 'blue', '多劃假', '有人要多休，從這裡開給他', 'lvb'], ['user', 'pink', '新增員工', '員工資料裡面按新增', 'emp']].map(x => `<button class="row" data-go="${x[4]}"><span class="dot" style="--c:${C[x[1]]}">${ic(x[0])}</span><span><b>${x[2]}</b><small>${x[3]}</small></span><span class="go">${ic('go')}</span></button>`).join('')}</div><div style="height:14px"></div>${old(['登記紅榜', '遲到早退', '現場抽查', '拜訪地點', '開會內容'])}</div>`;
// 打支出
const PAY = ['現金', '轉帳', '信用卡'], SPLIT = ['一人一半', '全部熱河', '全部鳳山中山'];
const newKey = () => Date.now().toString(36) + '-' + Array.from(crypto.getRandomValues(new Uint8Array(8)), x => x.toString(16).padStart(2, '0')).join('');
const freshExp = () => ({ key: newKey(), st: '熱河', sp: SPLIT[0], pay: PAY[0], dt: today(), it: '', am: '', by: '', no: '' });
let EX = null, EXL = null, busy = false;
const chips = (k, L, cur) => `<div class="cs">${L.map(o => `<button data-pick="${k}|${o}" aria-pressed="${o === cur}">${o}</button>`).join('')}</div>`;
const inp = (k, l, v, a, opt) => `<label class="fl">${l}${opt ? ' <em>可以不填</em>' : ''}<input data-in="${k}" value="${esc(v)}" ${a || ''}></label>`;
function pageExp() {
  const v = EX || (EX = freshExp()), ym = EXM || today().slice(0, 7);
  return head('打支出', '', 'add') + `<div class="body"><div class="box"><div class="fl">門市${chips('st', [...STORES, '共用'], v.st)}</div>${v.st === '共用' ? `<div class="fl">怎麼分攤${chips('sp', SPLIT, v.sp)}</div>` : ''}${inp('it', '項目', v.it, 'placeholder="例：清潔用品"')}${inp('am', '金額', v.am, 'inputmode="numeric" placeholder="例：1250"')}<div class="fl">付款方式${chips('pay', PAY, v.pay)}</div>${inp('dt', '哪一天', v.dt, `type="date" max="${today()}"`)}${inp('by', '誰先付的', v.by, 'placeholder="沒有就不用填"', 1)}${inp('no', '備註', v.no, '', 1)}<div class="err" id="exErr"></div><button class="cta" data-exp="1"${busy ? ' disabled' : ''}>${busy ? '送出中…' : '送出支出'}</button><p class="fine">先試用就好：這裡打的存在新版資料庫，還沒有接回支出表，月底損益不會算到。真的支出先照舊從舊版打。</p></div>${EXC && EXC.v && EXC.v.length ? `
 <div class="sec"><h2>要確認 ${EXC.v.length} 筆</h2></div><div class="list">${EXC.v.map(x => expRow(x, 1)).join('')}</div>` : ''}
 <div class="sec"><h2>${ym.slice(0, 4)} 年 ${+ym.slice(5)} 月</h2><span><button class="ckb2" data-exm="-1" aria-label="上個月">‹</button> <button class="ckb2" data-exm="1" aria-label="下個月"${ym >= today().slice(0, 7) ? ' disabled' : ''}>›</button></span></div>${EXL && EXL.v && EXL.v.length ? `<p class="fine" style="margin:0 2px 8px">共 ${money(sumOf(EXL.v))} 元：熱河 ${money(EXL.v.reduce((t, x) => t + Number(x.rehe), 0))}、鳳山中山 ${money(EXL.v.reduce((t, x) => t + Number(x.fengshan), 0))}${EXL.v.some(x => !x.store) ? `、沒分到店 ${money(sumOf(EXL.v.filter(x => !x.store)))}` : ''}</p>` : ''}<div class="list">${!EXL ? '<p class="ld">載入中…</p>' : !EXL.v ? `<p class="ld">${fail(EXL)}</p>` : EXL.v.map(x => expRow(x)).join('') || '<p class="ld">這個月還沒有</p>'}</div>${EXL && EXL.v && EXL.v.some(x => x.old) ? '<p class="fine">寫「舊檔」的是從支出表補進來的，要改請先改支出表。</p>' : ''}</div>`;
}
const expRow = (x, d) => `<div class="row" style="grid-template-columns:minmax(0,1fr) auto"><span><b>${esc(x.item)}　${money(x.amount)}</b><small>${d ? x.date.replace(/-/g, '/') : md(x.date)}・${x.store || '沒分到店'}${x.split ? `（熱河 ${f(x.rehe)}、鳳山 ${f(x.fengshan)}）` : ''}${x.pay ? '・' + esc(x.pay) : ''}${x.payer ? '・' + esc(x.payer) + '先付' : ''}${x.note ? '・' + esc(x.note) : ''}</small>${x.check ? `<small style="color:${C.red};font-weight:700">要確認：${esc(x.check)}</small>` : ''}</span>${x.old ? '<small>舊檔</small>' : `<button class="ckb2" data-void="${x.id}">刪除</button>`}</div>`;
let EXM = '', EXC = null;
const loadExp = () => { const m = EXM || today().slice(0, 7); EXC || call('expense_list', { p_month: 'check' }).then(r => { EXC = r; if (PAGE === 'exp') { keep(); draw(1); } }); return call('expense_list', { p_month: m }).then(r => { if (m !== (EXM || today().slice(0, 7))) return; EXL = r; if (PAGE === 'exp') { keep(); draw(1); } }); };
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
// ---------- 簽收單 ----------
// 老闆：開單、當面簽、改簽名的地方、看紀錄。員工：只看得到推到自己 App 的。借支在「我的借支」簽，不在這裡
const KINDS = ['獎金', '補助', '薪資'], PLACES = ['在我手機簽', '推到他的 App'];
const QUICK = { 獎金: ['杯數獎金', '紅榜獎金', '國定假日獎金', '拜訪獎金', '茶譜獎金', '職務加給'], 補助: ['體檢補助', '生日禮金'], 薪資: [] };
const freshForm = (o = {}) => ({ key: newKey(), who: '', kind: '獎金', title: '', am: '', pl: PLACES[0], no: '', rep: 0, was: '', ...o });
const freshSlip = () => ({ tab: '還沒簽', list: null, ppl: null, f: freshForm(), see: '', img: {} });
let SIGN = null, SL = freshSlip(), SM = null;
const SLMSG = { amount_invalid: '金額要大於 0', name_required: '請填名稱', already_signed: '這張已經簽了，不能再改', already_replaced: '這張已經重開過了', not_found: '這張已經變動，請重新打開看看', sign_invalid: '請在框內簽名' };
const slErr = e => SLMSG[e.code] || (e.code === 'forbidden' ? '登入過期了，請重新登入' : '沒有送出，網路不穩，再按一次就好');
const sumOf = L => L.reduce((t, x) => t + x.amount, 0), when = t => new Date(Date.parse(t) + 8 * 36e5).toISOString().slice(0, 16).replace('T', ' ').replace(/-/g, '/');
const reSlip = () => { if (PAGE === 'slip' && !SIGN) { keep(); draw(1); } };
const loadSlip = () => Promise.all([call('receipt_list', { p_employee: null, p_open: false }).then(r => { SL.list = r; }),
  SL.ppl ? 0 : call('staff_master', { p_store: null, p_show_inactive: true, p_q: null }).then(r => { if (r.v) SL.ppl = r.v.filter(x => x.system_role !== '老闆' && (x.status !== '離職' || (x.leave_date && x.leave_date > addDaysYmd(today(), -90)))); })]).then(reSlip);
const pplSel = (k, cur, all) => `<select data-in="${k}"><option value="">${all}</option>${[...STORES.map(s => [s, x => x.store === s && x.status !== '離職']), ['最近離職', x => x.status === '離職']].map(([t, f]) => { const L = (SL.ppl || []).filter(f); return L.length ? `<optgroup label="${t}">${L.map(x => `<option value="${esc(x.id)}"${x.id === cur ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</optgroup>` : ''; }).join('')}</select>`;
const slRow = (x, r) => `<div class="row slr"><span><b>${esc(x.title)}　${money(x.amount)}</b><small>${x.kind}${x.note ? '・' + esc(x.note) : ''}${x.replaces ? '・金額改過，重簽' : ''}</small>${r || ''}</span></div>`;
function pageSlip() {
  const v = SL, L = v.list && v.list.v, H = head('簽收單', '借支不在這裡，他在自己的 App 簽', 'add') + `<div class="body"><div class="cs tb">${['還沒簽', '開一張', '簽過的'].map(t => `<button data-sl="tab|${t}" aria-pressed="${t === v.tab}">${t}</button>`).join('')}</div>`;
  if (v.tab === '開一張') {
    const f = v.f, sal = f.kind === '薪資';
    return H + `<div class="box">${f.rep ? `<p class="fine" style="margin-top:0">重開「${esc(f.title)}」，原本簽的是 ${esc(f.was)} 元。舊的會留著，標示已改開新單。</p>` : `<label class="fl">給誰${pplSel('s_who', f.who, v.ppl ? '選人' : '名單載入中…')}</label><div class="fl">種類<div class="cs">${KINDS.map(k => `<button data-sl="kind|${k}" aria-pressed="${k === f.kind}">${k}</button>`).join('')}</div></div>${inp('s_title', '名稱', f.title, `maxlength="60" placeholder="${sal ? `例：${+addMonths(today().slice(0, 7), -1).slice(5)} 月薪資` : '例：' + QUICK[f.kind][0]}"`)}${QUICK[f.kind].length ? `<div class="cs qk">${QUICK[f.kind].map(k => `<button data-sl="title|${k}" aria-pressed="${k === f.title}">${k}</button>`).join('')}</div>` : ''}`}${inp('s_am', '金額', f.am, 'inputmode="numeric" placeholder="例：500"')}<div class="fl">在哪裡簽${sal ? '<p class="fine" style="margin:4px 0 0">薪資一律推到他自己的 App。</p>' : `<div class="cs">${PLACES.map(k => `<button data-sl="pl|${k}" aria-pressed="${k === f.pl}">${k}</button>`).join('')}</div><p class="fine" style="margin:6px 0 0">${f.pl === PLACES[0] ? '他的 App 看不到這張，簽完也看不到。' : '他打開 App 就會看到，簽完可以回去看。'}</p>`}</div>${inp('s_no', '備註', f.no, 'maxlength="200"', 1)}<div class="err" id="slErr"></div><button class="cta" data-sl="save"${busy ? ' disabled' : ''}>${busy ? '存檔中…' : '開單'}</button>${f.rep ? '<button class="cta g" data-sl="norep" style="margin-top:8px">不重開了</button>' : ''}</div></div>`;
  }
  if (!v.list) return H + '<div class="box"><p class="fine" style="margin:0">載入中…</p></div></div>';
  if (!L) return H + `<div class="box"><p class="fine" style="margin:0">${fail(v.list)}，等一下再打開看看。</p></div></div>`;
  if (v.tab === '還沒簽') {
    const O = L.filter(x => !x.signed_at), G = [...new Set(O.map(x => x.employee_id))].map(id => O.filter(x => x.employee_id === id));
    return H + (G.map(P => { const me = P.filter(x => x.place === '老闆手機'); return `<div class="sec"><h2>${esc(P[0].name)}</h2><span>${P[0].store}・${P.length} 張・${money(sumOf(P))} 元</span></div><div class="list">${P.map(x => slRow(x, `<span class="cs">${x.kind === '薪資' ? '<em class="wt">等他在 App 簽</em>' : ['老闆手機', '員工App'].map((p, i) => `<button data-sl="place|${x.id}|${p}" aria-pressed="${x.place === p}">${PLACES[i]}</button>`).join('')}<button class="del" data-sl="void|${x.id}">作廢</button></span>`)).join('')}</div>${me.length ? `<button class="cta" data-sl="here|${esc(P[0].employee_id)}">現在簽 ${me.length} 張，${money(sumOf(me))} 元</button>` : ''}`; }).join('') || '<div class="box"><p class="fine" style="margin:0">目前沒有還沒簽的簽收單。</p></div>') + '</div>';
  }
  const S = L.filter(x => x.signed_at && (!v.see || x.employee_id === v.see)).sort((a, b) => b.signed_at.localeCompare(a.signed_at));
  return H + `<div class="box"><label class="fl" style="margin:0">看誰的${pplSel('s_see', v.see, '全部人')}</label></div><div class="sec"><h2>簽過的</h2><span>${S.length} 張・${money(sumOf(S.filter(x => !x.replaced_by)))} 元</span></div><div class="list">${S.map(x => `<div class="row slr"><span><b>${esc(x.name)}　${esc(x.title)}　${money(x.amount)}</b><small>${when(x.signed_at)}・${x.place === '老闆手機' ? '在你手機簽' : '在他的 App 簽'}${x.note ? '・' + esc(x.note) : ''}${x.replaced_by ? '・已改開新單，這張不算' : ''}</small>${v.img[x.id] ? `<img class="sgi" src="${esc(v.img[x.id])}" alt="${esc(x.name)}的簽名">` : ''}<span class="cs"><button data-sl="img|${x.id}">${v.img[x.id] ? '收起簽名' : '看簽名'}</button>${x.replaced_by ? '' : `<button data-sl="redo|${x.id}">金額不對，重開</button>`}</span></span></div>`).join('') || '<p class="ld">還沒有簽過的</p>'}</div></div>`;
}
const loadSlipMy = () => call('receipt_my').then(r => { SM = { ...r, off: new Set(), img: {} }; if (PAGE === 'slipmy' && !SIGN) draw(1); });
function pageSlipMy() {
  const H = asView() + head('我的簽收單', '只有你和可樂看得到') + '<div class="body">';
  if (!SM) return H + '<div class="box"><p class="fine" style="margin:0">載入中…</p></div></div>';
  if (!SM.v) return H + `<div class="box"><p class="fine" style="margin:0">${fail(SM)}，等一下再打開看看。</p></div></div>`;
  const O = SM.v.filter(x => !x.signed_at), S = SM.v.filter(x => x.signed_at), P = O.filter(x => !SM.off.has(x.id));
  return H + `${O.length ? `<div class="sec" style="margin-top:0"><h2>要簽的</h2><span>${O.length} 張</span></div><div class="list">${O.map(x => `<div class="row td"><span class="dot" style="--c:${C.yam}">${ic('slip')}</span><span><b>${esc(x.title)}　${money(x.amount)}</b><small>${x.kind}${x.note ? '・' + esc(x.note) : ''}</small></span><button class="ckb" data-sl="pick|${x.id}" aria-pressed="${!SM.off.has(x.id)}">${SM.off.has(x.id) ? '先不簽' : '要簽'}</button></div>`).join('')}</div><button class="cta" data-sl="mine"${P.length ? '' : ' disabled'}>簽名，${P.length} 張共 ${money(sumOf(P))} 元</button><p class="fine">金額不對先不要簽，跟可樂說。</p>` : '<div class="box"><p class="fine" style="margin:0">目前沒有要簽的。</p></div>'}
 <div class="sec"><h2>簽過的</h2></div><div class="list">${S.map(x => `<div class="row slr"><span><b>${esc(x.title)}　${money(x.amount)}</b><small>${when(x.signed_at)}${x.replaced ? '・金額改過，看新的那張' : ''}</small>${SM.img[x.id] ? `<img class="sgi" src="${esc(SM.img[x.id])}" alt="我的簽名">` : ''}<span class="cs"><button data-sl="img|${x.id}">${SM.img[x.id] ? '收起簽名' : '看簽名'}</button></span></span></div>`).join('') || '<p class="ld">還沒有</p>'}</div></div>`;
}
// 簽名板：ink＝寫了多長（太短當沒簽）
function padOn(cv) {
  const x = cv.getContext('2d'), k = Math.min(2, devicePixelRatio || 1), o = { ink: 0 }; let on = 0, l;
  cv.width = cv.clientWidth * k; cv.height = cv.clientHeight * k; x.scale(k, k); x.lineWidth = 2.4; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#111';
  const at = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  cv.onpointerdown = e => { on = 1; l = at(e); cv.setPointerCapture(e.pointerId); };
  cv.onpointermove = e => { if (!on) return; const p = at(e); x.beginPath(); x.moveTo(...l); x.lineTo(...p); x.stroke(); o.ink += Math.hypot(p[0] - l[0], p[1] - l[1]); l = p; };
  cv.onpointerup = cv.onpointercancel = () => { on = 0; };
  o.clear = () => { x.clearRect(0, 0, cv.width, cv.height); o.ink = 0; };
  o.png = () => cv.toDataURL('image/png');
  return o;
}
// 簽名畫面：蓋住整頁、收起下面選單，交給員工時看不到別的東西
function openSign(o) {
  SIGN = o; $('bar').hidden = true; $('pg-mod').hidden = true; $('ap').hidden = false;
  const co = o.store === '熱河' ? '薰品企業社（熱河門市）' : '葶品企業社（鳳山中山門市）';
  $('ap').innerHTML = `<div class="kh"><h2>${o.title || '簽收單'}</h2><p>${esc(o.sub || co)}</p></div><div class="body"><div class="box"><h3>${esc(o.name)}</h3>${o.say ? `${o.body}<p>${esc(o.say)}</p>` : `<div class="sgl">${o.rows.map(x => `<span>${esc(x.title)}${x.note ? `<small>${esc(x.note)}</small>` : ''}</span><b>${f(x.amount)} 元</b>`).join('')}<span><b>合計</b></span><b class="tt">${f(sumOf(o.rows))} 元</b></div><p class="fine">本人已確認並收到以上款項，共新台幣 ${f(sumOf(o.rows))} 元。</p>`}<canvas class="pad" id="slPad"></canvas><div class="err" id="sgErr"></div><div class="two2 eq"><button class="cta g" data-sl="clr">重寫</button><button class="cta" data-sl="ok">確認簽名</button></div></div><button class="cta g" data-sl="back">先不簽，返回</button></div>`;
  scrollTo(0, 0);
  o.pad = padOn($('slPad'));
}
const closeSign = () => { SIGN = null; $('bar').hidden = false; draw(); scrollTo(0, 0); };
function slipClick(c, b) {
  const [a, x, y] = c.split('|'), it = id => (PAGE === 'slip' ? SL.list.v : SM.v).find(r => String(r.id) === id), fr = SL.f;
  if (a === 'tab') { SL.tab = x; draw(1); return; }
  if (a === 'kind') { fr.kind = x; fr.title = ''; draw(1); return; }
  if (a === 'title') { fr.title = x; draw(1); return; }
  if (a === 'pl') { fr.pl = x; draw(1); return; }
  if (a === 'norep') { SL.f = freshForm(); draw(1); return; }
  if (a === 'redo') { const r = it(x); SL.f = freshForm({ who: r.employee_id, kind: r.kind, title: r.title, pl: PLACES[r.place === '員工App' ? 1 : 0], rep: r.id, was: f(r.amount) }); SL.tab = '開一張'; draw(); scrollTo(0, 0); return; }
  if (a === 'save') {
    const am = Number(String(fr.am).replace(/[,\s]/g, '')), miss = !fr.who ? '請選人' : !fr.title.trim() ? '請填名稱' : !(Number.isInteger(am) && am > 0 && am <= 1e6) ? '金額請填整數' : '';
    if (miss) { $('slErr').textContent = miss; return; }
    busy = true; draw(1);
    rpc('receipt_create', { p_token: ME.token, p_key: fr.key, p_employee: fr.who, p_kind: fr.kind, p_title: fr.title, p_amount: am, p_place: fr.kind === '薪資' || fr.pl === PLACES[1] ? '員工App' : '老闆手機', p_note: fr.no || null, p_replaces: fr.rep || null })
      .then(() => { busy = false; toast(`開好了：${fr.title.trim()} ${f(am)} 元`); SL.f = freshForm({ who: fr.rep ? '' : fr.who, kind: fr.kind, pl: fr.pl }); SL.tab = '還沒簽'; D.at = 0; loadSlip(); },
        e => { busy = false; draw(1); const z = $('slErr'); if (z) z.textContent = slErr(e); });
    return;
  }
  if (a === 'place' || a === 'void') {
    const r = it(x); if (a === 'place' && r.place === y) return; if (a === 'void' && !confirm(`作廢「${r.name} ${r.title} ${f(r.amount)} 元」？`)) return;
    b.disabled = true;
    (a === 'place' ? rpc('receipt_set_place', { p_token: ME.token, p_id: r.id, p_place: y }) : rpc('receipt_void', { p_token: ME.token, p_id: r.id })).then(() => toast(a === 'void' ? '作廢了' : y === '員工App' ? '推到他的 App 了' : '改成在你手機簽'), e => toast(slErr(e))).then(() => { D.at = 0; loadSlip(); });
    return;
  }
  if (a === 'img') {
    const M = PAGE === 'slip' ? SL.img : SM.img; if (M[x]) { delete M[x]; draw(1); return; }
    b.disabled = true; call('receipt_image', { p_id: +x }).then(r => { if (r.v && /^data:image\/png;base64,/.test(r.v)) M[x] = r.v; else toast('沒讀到，再按一次'); draw(1); }); return;
  }
  if (a === 'here') { const R = SL.list.v.filter(r => !r.signed_at && r.employee_id === x && r.place === '老闆手機'); return openSign({ name: R[0].name, store: R[0].store, rows: R, go: img => rpc('receipt_sign_here', { p_token: ME.token, p_employee: x, p_ids: R.map(r => r.id), p_image: img }), done: () => { D.at = 0; loadSlip(); } }); }
  if (a === 'pick') { const id = +x; SM.off.has(id) ? SM.off.delete(id) : SM.off.add(id); draw(1); return; }
  if (a === 'mine') { const R = SM.v.filter(r => !r.signed_at && !SM.off.has(r.id)); return openSign({ name: ME.name, store: ME.store, rows: R, go: img => rpc('receipt_sign', { p_token: ME.token, p_ids: R.map(r => r.id), p_image: img }), done: () => { D.at = 0; loadSlipMy(); } }); }
  if (a === 'clr') { SIGN.pad.clear(); return; }
  if (a === 'back') return closeSign();
  if (a === 'ok') {
    if (SIGN.pad.ink < 30) { $('sgErr').textContent = '請在框內簽名'; return; }
    $('sgErr').textContent = ''; b.disabled = true; b.textContent = '送出中…';
    const o = SIGN; o.go(o.pad.png()).then(() => { closeSign(); toast('簽好了'); o.done(); }, e => { b.disabled = false; b.textContent = '確認簽名'; const z = $('sgErr'); if (z) z.textContent = (o.err || slErr)(e); });
  }
}
// 檔案抄本：由班表發布那支 Apps Script 每 10 分鐘看一次，App 不等它
let CP = null;
const loadCopy = () => call('export_status').then(r => { CP = r; if (PAGE === 'copy') draw(1); });
function pageCopy() {
  const v = CP && CP.v, at = v && v.last_at;
  return head('檔案抄本', '新版的資料，自動抄一份到 Google 檔案') + `<div class="body"><div class="box">${!CP ? '<p class="fine" style="margin:0">載入中…</p>' : !v ? `<p class="fine" style="margin:0">${fail(CP)}，等一下再打開看看。</p>` : `<h3>${at ? '上次更新 ' + when(at) : v.linked ? '連上了，還沒抄過' : '還沒連上'}</h3>${v.error ? '<p class="fine">最近一次沒有抄成功，會自己再試。</p>' : ''}${v.url ? `<a class="cta" href="${esc(v.url)}" target="_blank" rel="noopener">打開檔案</a>` : ''}`}</div>
 <div class="box"><p class="fine" style="margin-top:0">有：員工資料、調薪、借支、扣款、支出、簽收單、職能、考核、幹部考核、公告簽名、來客數、營收報表、入庫、清潔表、報廢、幹部獎金、劃假、特休、尚欠時數、考試成績、留茶湯、冰箱茶湯、崗位、拜訪、幹部週報、打卡補正。</p><p class="fine">每 10 分鐘看一次，有變才更新。要改資料在 App 改，檔案裡改的不會回來。</p><p class="fine">檔案裡有薪資和借支，不要分享給別人。</p></div></div>`;
}
const pageSoon = (t, L) => () => head(t, '') + `<div class="body">${old(L)}</div>`;
const pageMore = () => {
  const o = VIEW === '老闆', l = VIEW === '幹部';
  return asView() + head(NAV[VIEW][NAV[VIEW].length - 1][1], '') + `<div class="body">${o ? line('week', '兩店班表', '', 'sch') + line('cup', '留茶湯', '兩店今晚留、明早開、冰箱時間', 'tea') + line('pin', '崗位', '今天、明天誰站哪裡', 'duty') + line('send', '幹部週報', '看誰寫了什麼，直接回', 'weekb') + line('pin', '拜訪', '杯數核對、每個人幾杯', 'visit') + line('coin', '借支', '總表、扣款清單、新增', 'loan') + line('slip', '簽收單', '開單、當面簽、看紀錄', 'slip') + line('door', '離職待完成', '離職單、制服歸還', 'res') + line('cal', '劃假', '誰還沒劃、多劃假、特休', 'lvb') + line('clock', '尚欠時數', '誰欠多少、記一筆', 'owe') + line('pen', '考試', '開考、成績、茶譜獎金名單', 'exams') + line('note', '公告', '發公告、誰還沒簽', 'ann') + line('broom', '兩店填的內容', '營收、清潔、報廢、入庫', 'jboss') + line('star', '幹部獎金', '柚香、分紅、多發', 'lbon') + line('check', '每月待辦', '', 'todo') + line('out', '檔案抄本', '資料自動抄一份到 Google 檔案', 'copy') : l ? line('broom', '核對', '清潔、營收、報廢、入庫', 'job') + line('cup', '留茶湯', '改量、冰箱時間', 'tea') + line('pin', '崗位', '換人、請假代班', 'duty') + line('pin', '拜訪', '核對杯數、我的獎金', 'visit') + line('send', '週報', '寫這週、看以前寫的', 'week') + line('cal', '劃假', '劃自己的、看店裡誰休', 'lv') + line('pen', '幫員工開考試', '看店裡的成績', 'exams') + line('note', '公告', '簽名、店裡誰還沒簽', 'ann') + line('id', '員工資料', '自己店的', 'emp') + line('door', '離職待完成', '', 'res') + line('chart', '我的幹部考核', '', 'kaomy') + line('star', '我的獎金公告', '', 'lbmy') + line('pen', '我的考試', '', 'exam') + line('coin', '我的借支', '', 'myloan') + line('slip', '我的簽收單', '簽名、看簽過的', 'slipmy') : line('broom', '今天要填的', '清潔、營收、報廢', 'job') + line('cup', '留茶湯', '要留多少、冰箱時間', 'tea') + line('pin', '崗位', '今天誰站哪裡', 'duty') + line('pin', '拜訪', '這週去哪、這個月幾杯', 'visit') + line('pen', '考試', '考試、看錯的題目', 'exam') + line('coin', '我的借支', '', 'myloan') + line('slip', '我的簽收單', '簽名、看簽過的', 'slipmy')}
 <div style="height:14px"></div>${old(o ? ['查詢', '手機通知'] : l ? ['新人訓練', '紅榜黑榜', '開會內容'] : ['紅榜黑榜', '開會內容', '對可樂說'])}
 ${isOwner() && o ? `<div class="sec"><h2>看別人的畫面</h2><span>用你的帳號看排版</span></div><div class="cs"><button data-view="幹部">幹部畫面</button><button data-view="員工">員工畫面</button></div>` : ''}<div class="two2 eq"><button class="cta g" data-pw="1">改密碼</button><button class="cta g" data-out="1">登出</button></div></div>`;
};
const PAGES = { home: () => VIEW === '老闆' ? homeBoss() : homeMe(), sch: pageSch, shop: pageShop, my: pageMy, todo: pageTodo, add: pageAdd, exp: pageExp, pub: pagePub, copy: pageCopy, slip: () => pageSlip(), slipmy: () => pageSlipMy(), more: pageMore, rep: pageRep, kaolead: pageKaoLead, kao: pageKao, kaomy: pageKaoMy, ann: pageAnn, job: pageJob, jcln: pageJCln, jrev: pageJRev, jwas: pageJWas, jdep: pageJDep, jboss: pageJBoss, lbon: pageLBon, lbmy: pageLBmy, lv: pageLv, lvb: pageLvb, owe: pageOwe, exam: pageExam, exams: pageExams, tea: pageTea, week: pageWeek, weekb: pageWeekB, duty: pageDuty, visit: pageVisit, punch: pagePunch };
// 沿用原本程式的頁：[標題, 說明, 模組, 分頁]
const MODS = { emp: ['員工資料', '點名字看詳細', '員工資料', ['員工主檔']], res: ['離職待完成', '兩個都勾完就會消失', '員工資料', ['離職待完成']], loan: ['借支', '', '借支', ['借支總表', '扣款清單', '新增借支']], loannew: ['借支單', '', '借支', ['新增借支']], myloan: ['我的借支', '', '我的借支', ['我的借支']] };
const ALLOW = { 老闆: ['home', 'rep', 'add', 'kao', 'kaolead', 'emp', 'more', 'sch', 'todo', 'exp', 'pub', 'slip', 'copy', 'res', 'loan', 'loannew', 'ann', 'jboss', 'lbon', 'lvb', 'owe', 'exams', 'tea', 'duty', 'visit', 'weekb', 'punch'], 幹部: ['home', 'tea', 'duty', 'visit', 'week', 'lv', 'exam', 'exams', 'job', 'jcln', 'jrev', 'jwas', 'jdep', 'lbmy', 'shop', 'my', 'kao', 'kaomy', 'ann', 'res', 'emp', 'myloan', 'slipmy', 'more'], 員工: ['home', 'tea', 'duty', 'visit', 'lv', 'exam', 'job', 'jcln', 'jrev', 'jwas', 'my', 'ann', 'myloan', 'slipmy', 'more'] };
let MOD = '', SUB = '', NEXT = '';

function draw(stay) {
  if (SIGN) return;
  const y = scrollY, m = MODS[PAGE];
  $('ap').hidden = !!m; $('pg-mod').hidden = !m; $('home').classList.toggle('hide', HIDE);
  if (!m) { $('ap').innerHTML = PAGES[PAGE](); }
  if (PAGE === 'ann') annAfter(); kaoAfter();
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
  $('hSwitch').style.display = isOwner() && !mod.includes('借支') ? 'block' : 'none';
  if (SUB === '員工主檔') initStaff(); else modRefresh();
}
function modRefresh() {
  if (SUB === '員工主檔') loadStaff(); else if (SUB === '離職待完成') loadPending(); else if (MOD === '借支') loadLoan(); else if (MOD === '我的借支') loadMyLoan();
}
const go = p => { if (location.hash === '#' + p) open1(); else location.hash = p; };
function open1() {
  if (!ME || !$('home').classList.contains('on')) return;
  const p = location.hash.slice(1); PAGE = ALLOW[VIEW].includes(p) ? p : 'home'; LOAN_PERSON = null; LOAN_ST = LOAN_M = ''; SIGN = null; $('bar').hidden = false;
  if (MODS[PAGE]) { draw(); scrollTo(0, 0); openMod(); return; }
  if (PAGE === 'sch' || PAGE === 'shop' || PAGE === 'my') { SS.d = today(); SS.ym = SS.d.slice(0, 7); SS.n = ''; }
  if (PAGE === 'exp') { EXL = null; loadExp(); }
  if (PAGE === 'copy') { CP = null; loadCopy(); }
  if (PAGE === 'pub') { PB = PB || freshPB(); loadPB(); }
  if (PAGE === 'slip') { SL.list = null; loadSlip(); }
  if (PAGE === 'slipmy') { SM = null; loadSlipMy(); }
  if (PAGE === 'kao') { if (VIEW === '幹部') { KL = { p: kNow(), n: '', r: null }; loadLead(); } else { K = freshK(); loadKao(); } }
  if (PAGE === 'kaolead') { LD = { ...freshLD(), i: LD && LD.i || '' }; loadLD(); }
  if (PAGE === 'rep') { RP = freshRP(); loadRep(); }
  if (PAGE === 'kaomy') { KM = LM = null; loadKM(); }
  if (PAGE === 'ann') { A = { r: null, id: '', one: null }; AF = null; loadAnn(); }
  if (/^job$|^j(cln|rev|was|dep)$/.test(PAGE)) openJob();
  if (PAGE === 'jboss') { BD = freshBD(); loadBD(); }
  if (PAGE === 'lv') { LV = freshLV(); loadLV(); }
  if (PAGE === 'lvb') { LB = freshLB(); if (NEXT) { LB.t = NEXT; NEXT = ''; } loadLB(); }
  if (PAGE === 'owe') { OW = freshOW(); loadOW(); }
  if (PAGE === 'exam') { XM = null; loadXM(); }
  if (PAGE === 'exams') { XB = freshXB(); loadXB(); }
  if (PAGE === 'tea') { TE = freshTE(); if (NEXT === 'fr') TE.t = 'fr'; NEXT = ''; loadTea(); }
  if (PAGE === 'duty') { DU = freshDU(); loadDU(); }
  if (PAGE === 'visit') { VI = freshVI(); loadVI(); }
  if (PAGE === 'week') { if (!(WR && WR.dirty)) { WR = freshWR(); if (!isOwner()) loadWR(); } }
  if (PAGE === 'weekb') { WB = freshWB(); loadWB(); }
  if (PAGE === 'punch') { PF = PF && PF.tx ? PF : freshPF(); loadPF(); }
  if (PAGE === 'lbon') { BN = freshBN(); loadBN(); }
  if (PAGE === 'lbmy') { BM = null; if (!isOwner()) loadBM(); }
  draw(); scrollTo(0, 0);
  if (!D.at || Date.now() - D.at > 60000 || PAGE === 'home') loadHome();
}
window.addEventListener('hashchange', open1);
function needMonth() {
  const ym = SS.ym, L = PAGE === 'my' ? ['me'] : PAGE === 'shop' ? [myStore()] : STORES, miss = L.filter(s => !(SH[s] || {})[ym]);
  if (miss.length) Promise.all(miss.map(s => s === 'me' ? loadMine(ym) : loadShift(s, ym))).then(() => { if (SS.ym === ym) draw(1); });
}
// 重畫之前先把打到一半的字留下來
function keep() { document.querySelectorAll('#ap [data-in]').forEach(e => { const k = e.dataset.in; if (k === 'pa') PB.a = e.value; else if (k === 'pb') PB.b = e.value; else if (k.slice(0, 2) === 'k_') kaoKeep(k.slice(2), e.value); else if (k.slice(0, 2) === 'l_') leadKeep(k.slice(2), e.value); else if (k.slice(0, 2) === 'r_') repKeep(k.slice(2), e.value); else if (k.slice(0, 2) === 'a_') annKeep(k.slice(2), e.value); else if (k.slice(0, 2) === 's_') SL.f[k.slice(2)] = e.value; else if (k.slice(0, 2) === 'j_') jobKeep(k.slice(2), e.value); else if (k.slice(0, 2) === 'b_') bonusKeep(k.slice(2), e.value); else if (k.slice(0, 2) === 'e_') examKeep(k.slice(2), e.value); else if (k.slice(0, 2) === 'x_') examsKeep(k.slice(2), e.value); else if (k.slice(0, 2) === 'v_') leaveKeep(k.slice(2), e.value); else if (k.slice(0, 2) === 'o_') oweKeep(k.slice(2), e.value); else if (k.slice(0, 2) === 't_') teaKeep(k.slice(2), e.value); else if (k.slice(0, 2) === 'w_') PAGE === 'weekb' ? wbKeep(k.slice(2), e.value) : weekKeep(k.slice(2), e.value); else if (k.slice(0, 2) === 'g_') PAGE === 'visit' ? visitKeep(k.slice(2), e.value) : dutyKeep(k.slice(2), e.value); else if (k.slice(0, 2) === 'p_') punchKeep(k.slice(2), e.value); else if (EX) EX[k] = e.value; }); }

$('home').addEventListener('input', e => { if (e.target.dataset.in) keep(); });
$('home').addEventListener('change', e => { if (/^g_(visit|pd|mt)$/.test(e.target.dataset.in || '')) { keep(); return dutySelect(e.target.dataset.in.slice(2), e.target.value); } if (e.target.id === 'aFile') return annFile(e.target); if (/^k_l\d/.test(e.target.dataset.in || '')) { keep(); return kaoChange(e.target.dataset.in.slice(2)); } if (/^l_(word|next)$/.test(e.target.dataset.in || '')) { keep(); return leadChange(e.target.dataset.in.slice(2)); } if (/^(x_who|v_g_i)$/.test(e.target.dataset.in || '') || e.target.dataset.in === 's_who' || e.target.dataset.in === 's_see') { keep(); draw(1); } });
$('home').addEventListener('click', e => {
  const s = e.target.closest('#subTabs span'); if (s) { SUB = s.dataset.sub; LOAN_PERSON = null; openMod(); return; }
  const b = e.target.closest('button'); if (!b) return; const q = b.dataset;
  if (q.go) { NEXT = q.go === 'lvb' && PAGE === 'add' ? '多劃假' : ''; return go(q.go); }
  if (q.sl) { keep(); return slipClick(q.sl, b); }
  if (q.k) { keep(); return kaoClick(q.k, b); }
  if (q.an) { keep(); return annClick(q.an, b); }
  if (q.l) { keep(); return leadClick(q.l, b); }
  if (q.r) { keep(); return repClick(q.r); }
  if (q.j) { keep(); return jobClick(q.j, b); }
  if (q.b) { keep(); return bonusClick(q.b); }
  if (q.v) { keep(); return leaveClick(q.v, b); }
  if (q.e) { keep(); return examClick(q.e, b); }
  if (q.t) { keep(); return teaClick(q.t, b); }
  if (q.w) { keep(); return weekClick(q.w, b); }
  if (q.g) { keep(); return dutyClick(q.g, b); }
  if (q.p) { keep(); return punchClick(q.p, b); }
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
  if (q.pb) { keep(); return pubClick(q.pb); }
  if (q.exm) { keep(); EXM = addMonths(EXM || today().slice(0, 7), +q.exm); EXL = null; draw(1); loadExp(); return; }
  if (q.void) { const x = EXL.v.find(y => String(y.id) === q.void); if (confirm(`刪除「${x.item} ${f(x.amount)} 元」？`)) call('expense_void', { p_id: x.id }).then(r => { toast(r.v ? '刪掉了' : '沒有刪成功，再按一次'); loadExp(); }); }
});

// ---------- 進首頁 ----------
function enterHome() {
  VIEW = ME.role === '老闆' ? '老闆' : ME.role === '幹部' ? '幹部' : '員工';
  D = {}; MOD = SUB = ''; EX = EXL = EXC = PB = null; EXM = ''; SIGN = SM = K = KL = KM = LD = LM = RP = A = AF = JB = BD = BN = BM = LV = LB = OW = XM = XQ = XB = TE = WR = WB = DU = VI = PF = null; Object.keys(CALCED).forEach(k => delete CALCED[k]); SL = freshSlip(); Object.keys(SH).forEach(k => delete SH[k]);
  renderSwitch(); show('home'); open1();
}
(function boot() {
  let saved = null; try { saved = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { }
  if (saved && saved.id && saved.token && !saved.mustChange) { ME = saved; enterHome(); }
})();
