// 劃假（員工、幹部劃自己的）、老闆看全部人＋多劃假＋特休＋設定、尚欠時數。規則和上限都在資料庫算（sql/leaves.sql）
'use strict';
let LV = null, LB = null, OW = null;
const LVMSG = { too_many: '超過可以劃的天數了，要多休先跟可樂說', date_invalid: '日期不在可以劃的範圍，請再看一次', same_day: '同一天不能劃兩次', past: '已經過去的日子不能改', grant_invalid: '這次的多劃假已經收回或過期了', per_invalid: '這一期不能劃了，請重新打開', owner_view: '你在看他們的畫面，沒有存', overlap: '這段日子已經開過多劃假給他了', days_invalid: '天數要在 1 天到那段日子的天數之間', number_invalid: '數字不對，請再看一次', not_found: '這筆已經變動，請重新打開看看', forbidden: '登入過期了，請重新登入' };
const lvErr = e => LVMSG[e.code] || (e.pg === 'PGRST202' ? '這個功能還沒接好，沒有存' : '沒有存到，網路不穩，再按一次就好');
const perT = p => `${md(p.s)}–${md(p.e)}`, lvDay = d => `${md(d)}（${WD[dow(d)]}）`;
// 某天某班休假的人：劃的＋固定休
const offOn = (v, d, sh) => { const S = {}; v.staff.forEach(s => { S[s.id] = s; }); const L = v.leaves.filter(x => x.d === d && S[x.i] && S[x.i].sh === sh).map(x => ({ ...x, n: S[x.i].n })); v.staff.filter(s => s.sh === sh && s.fx === dow(d) && !L.some(x => x.i === s.id)).forEach(s => L.push({ i: s.id, n: s.n, f: 1 })); return L; };
const offTx = x => esc(x.n) + (x.w ? '<small>候補</small>' : x.f ? '<small>固定休</small>' : x.t && x.t !== '指休' ? `<small>${x.t}</small>` : '');
const lvCal = (p, cell) => `<div class="cald">${[...WD].map(x => `<i>${x}</i>`).join('')}${Array.from({ length: 28 }, (_, k) => { const d = addDaysYmd(p.s, k), x = cell(d); return `<button data-v="d|${d}" class="${x.h ? 'h ' : ''}${x.c || ''}" aria-pressed="${!!x.on}"${x.dis ? ' disabled' : ''} aria-label="${md(d)}${x.l || ''}">${k === 0 || d.slice(8) === '01' ? md(d) : +d.slice(8)}<small>${x.x || ''}</small></button>`; }).join('')}</div>`;

// ---------- 自己劃 ----------
const freshLV = () => ({ r: null, p: '', m: 0, d: {}, x: {}, sh: '', dirty: false, err: '', see: '' });
const lvTake = r => { const v = LV, me = r.me; v.r = { v: r }; v.d = {}; v.x = {}; r.pers.forEach(p => { v.d[p.s] = []; }); r.leaves.filter(l => l.i === me).forEach(l => { if (l.g) (v.x[l.g] = v.x[l.g] || []).push(l.d); else { const p = r.pers.find(q => l.d >= q.s && l.d <= q.e); if (p) v.d[p.s].push(l.d); } }); v.dirty = false; v.dd = v.dx = 0; if (!r.pers.some(p => p.s === v.p)) v.p = (r.pers.find(p => !p.closed) || r.pers[0]).s; if (!r.grants.some(g => g.id === v.m)) v.m = 0; const w = r.staff.find(s => s.id === me); v.sh = v.sh || (w ? w.sh : '早班'); };
const loadLV = () => { const V = LV; return call('lv_load', { p_store: myStore() }).then(r => { if (V !== LV || V.dirty) return; if (r.v) lvTake(r.v); else if (!V.r) V.r = r; if (PAGE === 'lv') draw(1); }); };
const lvWait = (r, t, x, back) => r && r.v ? '' : asView() + head(t, x || '', back) + `<div class="body"><div class="box"><p class="fine" style="margin:0">${!r ? '載入中…' : fail(r) + '，等一下再打開看看。'}</p></div></div>`;
function pageLv() {
  const w = lvWait(LV.r, '劃假', esc(myStore())); if (w) return w;
  const V = LV, v = V.r.v, p = v.pers.find(q => q.s === V.p), me = v.staff.find(s => s.id === v.me) || { cls: '正職', sh: '早班' }, cap = me.cls === '兼職' ? v.cfg.pt : v.cfg.ft, g = v.grants.find(z => z.id === V.m), D1 = V.d[p.s], X = g ? V.x[g.id] || [] : [], allX = v.leaves.filter(l => l.i === v.me && l.x), wk = D1.filter(d => dow(d) % 6 === 0).length;
  const hols = Object.keys(v.hol).filter(d => d >= p.s && d <= p.e).sort(), last = Math.round((Date.parse(p.dl) - Date.parse(v.today)) / 864e5);
  const cell = d => {
    const o = offOn(v, d, me.sh).filter(x => x.i !== v.me && !x.w).length, mine = v.leaves.find(l => l.i === v.me && l.d === d), on = g ? X.includes(d) : D1.includes(d), ex = !g && allX.some(l => l.d === d), fx = me.fx === dow(d), bad = o >= v.cfg.cap[me.sh];
    return { on, h: v.hol[d] || dow(d) % 6 === 0, c: [fx ? 'fx' : '', ex ? 'am' : '', bad && !on ? 'ful' : '', v.hol[d] ? 'hol' : ''].join(' '), x: fx ? '固定' : on && mine && mine.w && !V.dirty ? '候補' : ex ? '多劃' : o ? o + ' 人' : '', l: `${v.hol[d] ? '，' + v.hol[d] : ''}，${o} 人休` };
  };
  const list = Array.from({ length: 28 }, (_, k) => addDaysYmd(p.s, k)).map(d => [d, offOn(v, d, V.sh)]).filter(x => x[1].some(y => !y.f) && x[0] >= v.today);
  return asView() + head('劃假', `${esc(v.store)}・${me.sh}${me.cls}，一期 ${cap} 天`) + `<div class="body">${v.gone.length ? `<div class="box" style="margin-bottom:12px"><p style="margin:0"><b>候補沒有排到：${v.gone.map(lvDay).join('、')}</b></p><p class="fine">那天同班已經有人休。</p></div>` : ''}
 <div class="cs lvp">${v.pers.map(q => `<button data-v="p|${q.s}" aria-pressed="${q.s === p.s}">${perT(q)}${q.closed ? '<small>截止了</small>' : `<small>劃 ${V.d[q.s].length} 天</small>`}</button>`).join('')}</div>
 ${v.grants.length ? `<div class="cs">${[[0, '指休'], ...v.grants.map(z => [z.id, `多劃 ${z.n} 天（${md(z.lo)}–${md(z.hi)}）`])].map(z => `<button data-v="m|${z[0]}" aria-pressed="${z[0] === V.m}">${z[1]}</button>`).join('')}</div>` : ''}
 <div class="box" style="margin-top:12px"><p class="lvh"><b>${g ? `多劃：選了 ${X.length}／${g.n} 天` : p.closed ? '這一期截止了' : `選了 ${D1.length}／${cap} 天`}</b><span>${g ? '先用特休，不夠算欠休' : p.closed ? '只能看' : last > 0 ? `${md(p.dl)} 晚上截止，剩 ${last} 天` : '今天晚上截止'}</span></p>${lvCal(p, cell)}
 <p class="fine">藍色是你選的，數字是${me.sh}那天已經有幾個人休。${me.fx != null ? `星期${WD[me.fx]}是你的固定休，不用劃。` : ''}</p>
 ${hols.length ? `<p class="fine"><b class="rd">國定假日上班是雙倍薪：</b>${hols.map(d => `${lvDay(d)}${esc(v.hol[d])}`).join('、')}</p>` : ''}
 ${!g && wk > v.cfg.wk ? `<p class="fine w">六日劃了 ${wk} 天，超過 ${v.cfg.wk} 天的先排候補，截止後那天同班沒有人休才算。</p>` : ''}
 <div class="err">${esc(V.err)}</div>${p.closed && !g ? '' : `<button class="cta" data-v="save"${busy || !V.dirty ? ' disabled' : ''}>${busy ? '送出中…' : V.dirty ? '送出' : D1.length || X.length ? '已經送出' : '點日期選要休的'}</button>`}</div>
 ${allX.length ? `<div class="sec"><h2>我多劃的</h2></div><div class="box">${allX.map(l => `<div class="ln"><span>${lvDay(l.d)}</span><b>${l.t}</b></div>`).join('')}</div>` : ''}
 <div class="sec"><h2>大家劃的</h2><span>先自己喬好</span></div><div class="cs" style="margin:0 0 10px">${SHF.map(s => `<button data-v="sh|${s}" aria-pressed="${s === V.sh}">${s}</button>`).join('')}</div><div class="box">${list.map(([d, L]) => `<div class="ln"><span>${lvDay(d)}</span><b class="lvn${L.filter(x => !x.w).length > v.cfg.cap[V.sh] ? ' rd' : ''}">${L.map(offTx).join('、')}</b></div>`).join('') || '<p class="fine" style="margin:0">這一期還沒有人劃。</p>'}<p class="fine">${V.sh}同一天超過 ${v.cfg.cap[V.sh]} 個人休會變紅色。</p></div>
 <p class="fine">要多休，先跟可樂說，他開了這裡才會多出來。${typeof TRIAL === 'string' ? '先試用。正式換過來之前，還是在舊版劃。' : ''}</p></div>`;
}
function lvSend() {
  const V = LV, v = V.r.v, g = v.grants.find(z => z.id === (V.dx || V.m));
  busy = true; V.err = ''; draw(1);
  rpc('lv_save', { p_token: ME.token, p_per: V.p, p_days: V.d[V.p], p_grant: g ? g.id : null, p_extra: g ? V.x[g.id] || [] : null }).then(r => {
    busy = false; const p = V.p; lvTake(r); V.p = p; D.at = 0; draw(1); loadHome();
    const me = r.staff.find(s => s.id === r.me), mine = r.leaves.filter(l => l.i === r.me && l.d >= p && l.d <= addDaysYmd(p, 27)), W = mine.filter(l => l.w), F = me ? mine.filter(l => !l.w && offOn(r, l.d, me.sh).filter(x => !x.w).length > r.cfg.cap[me.sh]) : [];
    toast(F.length ? `送出了。${F.map(l => md(l.d)).join('、')} 同班超過 ${r.cfg.cap[me.sh]} 個人，先跟同事喬一下` : W.length ? `送出了。${W.map(l => md(l.d)).join('、')} 先排候補` : '送出了');
  }, e => { busy = false; V.err = lvErr(e); draw(1); });
}
function lvTap(d) {
  const V = LV, v = V.r.v, p = v.pers.find(q => q.s === V.p), me = v.staff.find(s => s.id === v.me), g = v.grants.find(z => z.id === V.m); V.err = '';
  if (!me) { toast(LVMSG.owner_view); return; }
  const L = g ? V.x[g.id] = V.x[g.id] || [] : V.d[p.s], i = L.indexOf(d);
  if (!g && p.closed) { toast('這一期截止了，要改請跟可樂說'); return; }
  if (i >= 0) { if (g && d < v.today) { toast(LVMSG.past); return; } L.splice(i, 1); V.dirty = true; if (g) V.dx = g.id; else V.dd = 1; draw(1); return; }
  const cap = g ? g.n : me.cls === '兼職' ? v.cfg.pt : v.cfg.ft;
  const other1 = g ? Object.values(V.d).some(x => x.includes(d)) || Object.keys(V.x).some(k => +k !== g.id && V.x[k].includes(d)) : Object.values(V.x).some(x => x.includes(d));
  const bad = other1 ? LVMSG.same_day : me.fx === dow(d) ? '這天是你的固定休，不用劃' : g && (d < g.lo || d > g.hi || d < v.today) ? `多劃只能選 ${md(g.lo < v.today ? v.today : g.lo)} 到 ${md(g.hi)}` : L.length >= cap ? (g ? `這次最多多劃 ${cap} 天` : `一期最多 ${cap} 天，要多休先跟可樂說`) : '';
  if (bad) { toast(bad); return; }
  L.push(d); V.dirty = true; if (g) V.dx = g.id; else V.dd = 1; if (v.hol[d]) toast(`${md(d)} ${v.hol[d]}，這天上班是雙倍薪`); draw(1);
}

// ---------- 老闆：看全部人 ----------
const freshLB = () => ({ r: null, t: '誰劃了', p: '', g: { i: '', n: '', lo: '', hi: '' }, x: null, h: { d: '', n: '' }, f: { i: '', w: '' }, c: {}, err: '' });
const loadLB = () => { const B = LB; return call('lv_boss').then(r => { if (B !== LB) return; if (r.v || !B.r) B.r = r; if (r.v) { const P = r.v.stores[STORES[0]].pers; if (!P.some(p => p.s === B.p)) B.p = (P.find(p => !p.closed) || P[0]).s; } if (PAGE === 'lvb') { keep(); draw(1); } }); };
const lbSel = (k, cur, V) => `<select data-in="v_${k}"><option value="">選人</option>${STORES.map(s => `<optgroup label="${s}">${V.stores[s].staff.map(x => `<option value="${esc(x.id)}"${x.id === cur ? ' selected' : ''}>${esc(x.n)}</option>`).join('')}</optgroup>`).join('')}</select>`;
const lbRows = () => { const V = LB.r.v, p = V.stores[STORES[0]].pers.find(q => q.s === LB.p); return STORES.flatMap(s => { const v = V.stores[s], S = {}; v.staff.forEach(x => { S[x.id] = x; }); return v.leaves.filter(l => l.d >= p.s && l.d <= p.e && !l.w && S[l.i]).map(l => [s, S[l.i].n, l.d.replace(/-/g, '/'), S[l.i].sh, l.t]); }); };
function lbWho() {
  const V = LB.r.v, P = V.stores[STORES[0]].pers, p = P.find(q => q.s === LB.p), days = Array.from({ length: 28 }, (_, k) => addDaysYmd(p.s, k));
  return `<div class="cs lvp">${P.map(q => `<button data-v="bp|${q.s}" aria-pressed="${q.s === p.s}">${perT(q)}<small>${q.closed ? '截止了' : md(q.dl) + ' 截止'}</small></button>`).join('')}</div>${STORES.map(s => {
    const v = V.stores[s], did = new Set(v.leaves.filter(l => l.d >= p.s && l.d <= p.e && !l.x).map(l => l.i)), need1 = v.staff, no = need1.filter(x => !did.has(x.id)), hot = days.flatMap(d => SHF.map(sh => [d, sh, offOn(v, d, sh).filter(x => !x.w)])).filter(x => x[2].length > v.cfg.cap[x[1]]);
    return `<div class="sec"><h2>${s}</h2><span>劃好 ${need1.length - no.length}／${need1.length} 位</span></div><div class="box">${no.length ? `<b>還沒劃</b><div class="who">${no.map(x => `<span>${esc(x.n)}</span>`).join('')}</div>${p.closed ? '' : `<button class="cta g" data-v="ask|${s}">複製提醒，貼到門市大群</button>`}` : '<b>都劃好了</b>'}${hot.length ? `<p class="fine w" style="margin-top:12px">同一天太多人休：</p>${hot.map(x => `<div class="ln"><span>${lvDay(x[0])} ${x[1]}</span><b class="lvn rd">${x[2].map(offTx).join('、')}</b></div>`).join('')}` : ''}<details><summary>每天誰休</summary>${days.map(d => { const L = SHF.map(sh => offOn(v, d, sh)); return L[0].length + L[1].length ? `<div class="ln"><span>${lvDay(d)}${v.hol[d] ? `<small class="tm rd">${esc(v.hol[d])}</small>` : ''}</span><b class="lvn">${SHF.map((sh, i) => L[i].length ? `${sh[0]}：${L[i].map(offTx).join('、')}` : '').filter(Boolean).join('<br>')}</b></div>` : ''; }).join('') || '<p class="fine">還沒有人劃</p>'}</details></div>`;
  }).join('')}<div class="sec"><h2>給八曜 App 用的名單</h2></div><div class="box"><p class="fine" style="margin:0">${perT(p)}，兩間店一共 ${lbRows().length} 天：門市、姓名、日期、班別、假別。候補的不算。</p><div class="two2 eq"><button class="cta g" data-v="copy">複製</button><button class="cta g" data-v="csv">下載檔案</button></div></div>`;
}
const lbGrant = V => { const z = LB.g, p = V.stores[STORES[0]].pers.find(q => !q.closed); z.lo = z.lo || p.s; z.hi = z.hi || p.e;
  const t = z.i && V.tx.find(x => x.i === z.i);
  return `<div class="box"><label class="fl" style="margin:0">給誰${lbSel('g_i', z.i, V)}</label>${t ? `<p class="fine">${t.left == null ? '還沒有他的特休資料，會全部算欠休。' : `特休還剩 ${f1(t.left)} 天${t.owe > 0 ? `（欠 ${f1(t.owe)} 小時已經扣掉）` : ''}。先用特休，不夠的算欠休。`}</p>` : ''}${inp('v_g_n', '多幾天', z.n, 'inputmode="numeric" placeholder="例：2"')}<div class="two2 eq">${inp('v_g_lo', '從哪天', z.lo, 'type="date"')}${inp('v_g_hi', '到哪天', z.hi, 'type="date"')}</div><div class="err">${esc(LB.err)}</div><button class="cta" data-v="grant"${busy ? ' disabled' : ''}>開給他</button><p class="fine">日期先帶現在可以劃的那一期。他的劃假頁會多出來，自己選哪幾天。</p></div><div class="sec"><h2>開過的</h2></div><div class="list">${V.grants.map(x => `<div class="row slr"><span><b>${esc(x.n)}　多 ${x.days} 天</b><small>${x.store}・${md(x.lo)}–${md(x.hi)}・${x.tx + x.owe ? `劃了 ${x.tx + x.owe} 天${x.tx ? `，特休 ${x.tx}` : ''}${x.owe ? `，欠休 ${x.owe}` : ''}` : '還沒劃'}</small><span class="cs"><button class="del" data-v="gx|${x.id}">收回</button></span></span></div>`).join('') || '<p class="ld">還沒有開過</p>'}</div>`; };
const f1 = n => String(Math.round(Number(n) * 100) / 100);
const lbTx = V => STORES.map(s => `<div class="sec"><h2>${s}</h2><span>點名字可以改</span></div><div class="list">${V.tx.filter(x => x.store === s).map(x => { const o = LB.x && LB.x.i === x.i; return `<button class="row txr" data-v="tx|${esc(x.i)}" aria-expanded="${!!o}"><span><b>${esc(x.n)}</b><small>${x.s ? `${x.s.replace(/-/g, '/')}–${x.e.replace(/-/g, '/')}・應休 ${f1(x.days)}，休了 ${f1(x.used)}${x.owe > 0 ? `，欠 ${f1(x.owe)} 小時` : ''}` : `${x.cls || ''}・還沒填`}</small></span><span class="pill${x.left != null && x.left < 0 ? ' red' : ''}">${x.left == null ? '沒有' : `剩 ${f1(x.left)} 天`}</span></button>${o ? `<div class="txe"><div class="two2 eq">${inp('v_x_s', '這期從', LB.x.s, 'type="date"')}${inp('v_x_e', '到', LB.x.e, 'type="date"')}</div><div class="two2 eq">${inp('v_x_days', '應休幾天', LB.x.days, 'inputmode="decimal"')}${inp('v_x_used', '到今天休了幾天', LB.x.used, 'inputmode="decimal"')}</div><div class="err">${esc(LB.err)}</div><button class="cta" data-v="txs"${busy ? ' disabled' : ''}>存起來</button></div>` : ''}`; }).join('')}</div>`).join('') + '<p class="fine">還剩＝應休，減掉欠的時數（8 小時算 1 天），再減掉休過的。這頁只有你看得到。</p>';
const CFG = [['cap_e', '早班同一天最多幾人休'], ['cap_l', '晚班同一天最多幾人休'], ['ft', '正職一期幾天'], ['pt', '兼職一期幾天'], ['wk', '六日最多幾天']];
const lbCfg = V => STORES.map(s => { const c = V.stores[s].cfg, z = LB.c[s] || (LB.c[s] = { cap_e: c.cap.早班, cap_l: c.cap.晚班, ft: c.ft, pt: c.pt, wk: c.wk }); return `<div class="box" style="margin-bottom:12px"><h3>${s}</h3>${CFG.map(([k, n]) => `<label class="rv"><span>${n}</span><input data-in="v_c_${s}_${k}" inputmode="numeric" value="${esc(z[k])}"></label>`).join('')}<button class="cta g" data-v="cfg|${s}">存${s}的設定</button></div>`; }).join('') +
  `<div class="sec"><h2>固定休</h2><span>不用劃，也不算天數</span></div><div class="box">${V.fixed.map(x => `<div class="ln"><span>${esc(x.n)}<small class="tm">${x.store}・每個星期${WD[x.dow]}</small></span><button class="ckb2" data-v="fx|${esc(x.i)}">拿掉</button></div>`).join('') || '<p class="fine" style="margin:0">目前沒有</p>'}<div class="two2 eq"><label class="fl">誰${lbSel('f_i', LB.f.i, V)}</label><label class="fl">星期幾<select data-in="v_f_w"><option value="">選</option>${[...WD].map((w, i) => `<option value="${i}"${String(i) === LB.f.w ? ' selected' : ''}>星期${w}</option>`).join('')}</select></label></div><button class="cta g" data-v="fa">加上去</button></div>
 <div class="sec"><h2>國定假日</h2><span>劃假頁會提醒雙倍薪</span></div><div class="box">${V.hol.map(x => `<div class="ln"><span>${x.d.replace(/-/g, '/')}（${WD[dow(x.d)]}）${esc(x.n)}</span><button class="ckb2" data-v="hx|${x.d}">拿掉</button></div>`).join('') || '<p class="fine" style="margin:0">還沒有放</p>'}<div class="two2 eq">${inp('v_h_d', '哪一天', LB.h.d, 'type="date"')}${inp('v_h_n', '名稱', LB.h.n, 'maxlength="20" placeholder="例：春節"')}</div><button class="cta g" data-v="ha">加上去</button></div>`;
function pageLvb() {
  const w = lvWait(LB.r, '劃假', '兩間店一起看', 'more'); if (w) return w;
  const V = LB.r.v;
  return head('劃假', '兩間店一起看', 'more') + `<div class="body"><div class="cs tb n4">${['誰劃了', '多劃假', '特休', '設定'].map(t => `<button data-v="t|${t}" aria-pressed="${t === LB.t}">${t}</button>`).join('')}</div>${LB.t === '誰劃了' ? lbWho() : LB.t === '多劃假' ? lbGrant(V) : LB.t === '特休' ? lbTx(V) : lbCfg(V)}</div>`;
}
const lbDo = (fn, a, ok, after) => { busy = true; LB.err = ''; draw(1); return rpc(fn, { p_token: ME.token, ...a }).then(() => { busy = false; if (after) after(); toast(ok); D.at = 0; return loadLB(); }, e => { busy = false; LB.err = lvErr(e); draw(1); toast(LB.err); }); };

// ---------- 尚欠時數（只有老闆）----------
const freshOW = () => ({ r: null, i: '', one: null, f: { key: newKey(), i: '', d: today(), s: 1, h: '', n: '' }, err: '', add: false });
const loadOW = () => { const O = OW, i = O.i; return Promise.all([call('owe_list', { p_employee: null }), i ? call('owe_list', { p_employee: i }) : null]).then(([r, one]) => { if (O !== OW) return; if (r.v || !O.r) O.r = r; if (O.i === i) O.one = one; if (PAGE === 'owe') { keep(); draw(1); } }); };
function pageOwe() {
  const w = lvWait(OW.r, '尚欠時數', '只有你看得到', 'more'); if (w) return w;
  const V = OW.r.v, z = OW.f, S = V.sum.filter(x => !x.gone && x.h > 0), Z = V.sum.filter(x => !x.gone && x.h <= 0), G = V.sum.filter(x => x.gone);
  const one = x => `<button class="row txr" data-v="ow|${esc(x.i)}" aria-expanded="${OW.i === x.i}"><span><b>${esc(x.n)}</b><small>${x.store}${x.gone ? '・離職了' : ''}${x.last ? '・最後一筆 ' + md(x.last) : ''}</small></span><span class="pill${x.h > 0 ? ' red' : ''}">${x.h > 0 ? '欠' : x.h < 0 ? '多' : ''} ${f1(Math.abs(x.h))} 小時</span></button>${OW.i === x.i ? `<div class="txe">${!OW.one ? '<p class="fine" style="margin:0">載入中…</p>' : !OW.one.v ? `<p class="fine" style="margin:0">${fail(OW.one)}</p>` : OW.one.v.log.map(y => `<div class="ln"><span>${esc(y.sp || (y.d ? y.d.replace(/-/g, '/') : ''))}<small class="tm">${esc(y.note || '')}${y.old ? '・舊檔' : ''}</small></span><b${y.h > 0 ? ' class="rd"' : ''}>${y.h > 0 ? '欠 ' : '補 '}${f1(Math.abs(y.h))}</b>${y.old ? '' : `<button class="ckb2" data-v="ox|${y.id}">刪除</button>`}</div>`).join('') || '<p class="fine" style="margin:0">沒有紀錄</p>'}</div>` : ''}`;
  return head('尚欠時數', `${S.length} 位還欠，共 ${f1(S.reduce((t, x) => t + x.h, 0))} 小時`, 'more') + `<div class="body">${V.todo.length ? `<div class="sec" style="margin-top:0"><h2>劃了欠休，要不要記</h2><span>${V.todo.length} 天</span></div><div class="list">${V.todo.map(x => `<div class="row td"><span class="dot" style="--c:${C.red}">${ic('clock')}</span><span><b>${esc(x.n)}　${lvDay(x.d)}</b><small>特休不夠，這天算欠休</small></span><button class="ckb" data-v="ot|${x.id}">記欠 8 小時</button></div>`).join('')}</div><div style="height:14px"></div>` : ''}
 <div class="box"><h3>記一筆</h3><label class="fl">誰<select data-in="o_i"><option value="">選人</option>${STORES.map(s => `<optgroup label="${s}">${V.staff.filter(x => x.store === s).map(x => `<option value="${esc(x.id)}"${x.id === z.i ? ' selected' : ''}>${esc(x.n)}</option>`).join('')}</optgroup>`).join('')}</select></label><div class="cs">${[[1, '欠'], [-1, '補回來']].map(x => `<button data-v="os|${x[0]}" aria-pressed="${z.s === x[0]}">${x[1]}</button>`).join('')}</div><div class="two2 eq">${inp('o_d', '哪一天', z.d, 'type="date"')}${inp('o_h', '幾小時', z.h, 'inputmode="decimal" placeholder="例：1.5"')}</div>${inp('o_n', '備註', z.n, 'maxlength="100" placeholder="例：早退"', 1)}<div class="err" id="owErr">${esc(OW.err)}</div><button class="cta" data-v="oa"${busy ? ' disabled' : ''}>${busy ? '送出中…' : '記下來'}</button><p class="fine">先試用。正式換過來之前，真的時數還是記在原本的檔案。</p></div>
 <div class="sec"><h2>還欠的</h2><span>點名字看每一筆</span></div><div class="list">${S.map(one).join('') || '<p class="ld">沒有人欠時數</p>'}</div>${Z.length ? `<div class="sec"><h2>沒有欠的</h2></div><div class="list">${Z.map(one).join('')}</div>` : ''}${G.length ? `<div class="sec"><h2>離職還沒清的</h2></div><div class="list">${G.map(one).join('')}</div>` : ''}</div>`;
}
const owDo = (fn, a, ok) => { busy = true; OW.err = ''; draw(1); return rpc(fn, { p_token: ME.token, ...a }).then(() => { busy = false; toast(ok); D.at = 0; return loadOW(); }, e => { busy = false; OW.err = lvErr(e); draw(1); toast(OW.err); throw e; }); };

// ---------- 打字、按鈕 ----------
function leaveKeep(k, v) {
  let m;
  if (/^g_/.test(k)) LB.g[k.slice(2)] = v; else if (/^x_/.test(k)) { if (LB.x) LB.x[k.slice(2)] = v; } else if (/^h_/.test(k)) LB.h[k.slice(2)] = v; else if (/^f_/.test(k)) LB.f[k.slice(2)] = v;
  else if ((m = /^c_(.+?)_(cap_e|cap_l|ft|pt|wk)$/.exec(k)) && LB.c[m[1]]) LB.c[m[1]][m[2]] = v;
}
const oweKeep = (k, v) => { OW.f[k] = v; };
function leaveClick(c, b) {
  const [a, x] = c.split('|'), cp = (t, ok) => navigator.clipboard.writeText(t).then(() => toast(ok), () => toast('這支手機不能自動複製'));
  if (a === 'd') return lvTap(x);
  if (a === 'p') { if (x === LV.p) return; if (LV.dd) { if (!confirm('選的還沒送出，要換到別期嗎？')) return; const X = LV.x, g = LV.dx; lvTake(LV.r.v); if (g) { LV.x = X; LV.dx = g; LV.dirty = true; } } LV.p = x; LV.err = ''; return draw(1); }
  if (a === 'm') { if (LV.dx && +x && +x !== LV.dx) return toast('先把剛剛選的送出'); LV.m = +x; LV.err = ''; return draw(1); }
  if (a === 'sh') { LV.sh = x; return draw(1); }
  if (a === 'save') return lvSend();
  if (a === 't') { LB.t = x; LB.err = ''; LB.x = null; draw(); return scrollTo(0, 0); }
  if (a === 'bp') { LB.p = x; return draw(1); }
  if (a === 'ask') { const v = LB.r.v.stores[x], p = v.pers.find(q => q.s === LB.p), did = new Set(v.leaves.filter(l => l.d >= p.s && l.d <= p.e && !l.x).map(l => l.i)); return cp(`【${x}劃假】${perT(p)} 這一期，${lvDay(p.dl)} 晚上 12 點前要劃好。\n還沒劃：${v.staff.filter(s => !did.has(s.id)).map(s => s.n).join('、')}\n沒有要劃指定休的不用理我。`, '複製好了，貼到門市大群'); }
  if (a === 'copy') return cp(['門市\t姓名\t日期\t班別\t假別', ...lbRows().map(r => r.join('\t'))].join('\n'), '複製好了，可以直接貼到表格');
  if (a === 'csv') { const u = URL.createObjectURL(new Blob(['\ufeff' + ['門市,姓名,日期,班別,假別', ...lbRows().map(r => r.join(','))].join('\r\n')], { type: 'text/csv' })), l = document.createElement('a'); l.href = u; l.download = `劃假_${LB.p}.csv`; l.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); return; }
  if (a === 'grant') {
    const z = LB.g, n = num(z.n), bad = !z.i ? '請選給誰' : !(n > 0) ? '請填多幾天' : !z.lo || !z.hi ? '請選日期' : ''; if (bad) { LB.err = bad; return draw(1); }
    return lbDo('lv_grant_add', { p_employee: z.i, p_days: n, p_lo: z.lo, p_hi: z.hi }, '開好了，他的劃假頁會多出來', () => { LB.g = { i: '', n: '', lo: '', hi: '' }; });
  }
  if (a === 'gx') { const g = LB.r.v.grants.find(y => String(y.id) === x); return confirm(`收回${g.n}的多劃假？還沒到的那幾天會一起取消。`) ? lbDo('lv_grant_void', { p_id: g.id }, '收回了') : 0; }
  if (a === 'tx') { const t = LB.r.v.tx.find(y => y.i === x); LB.x = LB.x && LB.x.i === x ? null : { i: x, s: t.s || '', e: t.e || '', days: t.days == null ? '' : f1(t.days), used: t.used == null ? '' : f1(t.used) }; LB.err = ''; return draw(1); }
  if (a === 'txs') { const z = LB.x, n = v => String(v).trim() === '' ? null : Number(v); if (!z.s || !z.e || !(n(z.days) >= 0) || Number.isNaN(n(z.used))) { LB.err = '日期和天數都要填'; return draw(1); } return lbDo('tx_set', { p_employee: z.i, p_s: z.s, p_e: z.e, p_days: n(z.days), p_used: n(z.used) || 0 }, '存好了', () => { LB.x = null; }); }
  if (a === 'cfg') return lbDo('lv_cfg_set', { p_store: x, p: Object.fromEntries(CFG.map(([k]) => [k, String(LB.c[x][k]).trim()])) }, '存好了', () => { delete LB.c[x]; });
  if (a === 'fa') { if (!LB.f.i || LB.f.w === '') return toast('請選人和星期幾'); return lbDo('lv_fixed_set', { p_employee: LB.f.i, p_dow: +LB.f.w }, '加好了', () => { LB.f = { i: '', w: '' }; }); }
  if (a === 'fx') { const z = LB.r.v.fixed.find(y => y.i === x); return confirm(`拿掉${z.n}的固定休？`) ? lbDo('lv_fixed_set', { p_employee: x, p_dow: null }, '拿掉了') : 0; }
  if (a === 'ha') { if (!LB.h.d || !LB.h.n.trim()) return toast('請填日期和名稱'); return lbDo('holiday_set', { p_day: LB.h.d, p_name: LB.h.n }, '加好了', () => { LB.h = { d: '', n: '' }; }); }
  if (a === 'hx') return confirm(`拿掉 ${md(x)} 這個國定假日？`) ? lbDo('holiday_set', { p_day: x, p_name: '' }, '拿掉了') : 0;
  if (a === 'ow') { OW.i = OW.i === x ? '' : x; OW.one = null; draw(1); return OW.i && loadOW(); }
  if (a === 'os') { OW.f.s = +x; return draw(1); }
  if (a === 'oa') {
    const z = OW.f, h = Number(z.h), bad = !z.i ? '請選誰' : !z.d ? '請選日期' : !(h > 0) ? '請填幾小時，例：1.5' : ''; if (bad) { OW.err = bad; return draw(1); }
    return owDo('owe_add', { p_key: z.key, p_employee: z.i, p_day: z.d, p_hours: h * z.s, p_note: z.n || null, p_leave: null }, '記好了').then(() => { OW.f = { key: newKey(), i: '', d: today(), s: 1, h: '', n: '' }; OW.i = z.i; OW.one = null; draw(1); return loadOW(); }, () => {});
  }
  if (a === 'ot') { b.disabled = true; return owDo('owe_add', { p_key: 'leave-' + x + '-' + newKey(), p_employee: null, p_day: null, p_hours: null, p_note: null, p_leave: +x }, '記好了').catch(() => {}); }
  if (a === 'ox') return confirm('刪除這一筆？') ? owDo('owe_void', { p_id: +x }, '刪掉了').catch(() => {}) : 0;
}
