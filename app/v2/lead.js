// 幹部考核：老闆打分、送出；送出後本人在自己的 App 自己看、自己簽，不一定有面談。從 2027 年 1 月期開始。共用的小工具在 home.js、kao.js
// 項目、滿分、級距都從資料庫來。自動統計沒有資料就寫「還沒有資料」，不當滿分也不當 0 分，也沒有總分。
'use strict';
const L0 = '2027-01', CIT = ['全額', '一半', '不發'];
const freshLD = () => ({ p: kNow() < L0 ? L0 : kNow(), i: '', v: '打分', r: null, pend: 0, q: Promise.resolve(), w: {}, ev: '', ed: '', img: {} });
let LD = null, LM = null;
const LMSG = { ...KMSG, incomplete: '還有項目沒有分數，或是獎金還沒選', locked: '已經送出鎖住了，要改先按「還要改」', period_invalid: '這一期還不能打', date_invalid: '日期要在這一期裡面，不能填未來', name_required: '先寫發生什麼事' };
const lErr = e => LMSG[e.code] || kErr(e);
const ldP = () => LD.r.v.people.find(x => x.employee_id === LD.i) || LD.r.v.people[0];
const loadLD = () => call('lead_rev_load', { p_period: LD.p }).then(r => { LD.r = r; if (r.v && !r.v.people.some(x => x.employee_id === LD.i)) LD.i = (r.v.people.find(x => !x.done_at) || r.v.people[0] || {}).employee_id || ''; if (PAGE === 'kaolead' && !SIGN) { keep(); draw(1); } });
// 一次送一個，照順序存；全部存完才換成資料庫算好的
function ldSend(fn, a, ok) {
  const L = LD, id = a.p_employee; L.pend++;
  return L.q = L.q.then(() => rpc(fn, { p_token: ME.token, p_period: L.p, ...a })).then(v => { L.pend--; if (ok) ok(v); if (!L.pend) { const A = L.r.v.people, i = A.findIndex(x => x.employee_id === id); A[i] = v; if (LD === L && PAGE === 'kaolead' && !SIGN) { keep(); draw(1); } } return 1; },
    e => { L.pend--; toast(lErr(e)); if (LD === L && !L.pend) return loadLD().then(() => 0); return 0; });
}
const n1 = v => String(+(+v).toFixed(2)), lTop = x => {
  const s = x.sum, t = s.total, P = [['日常工作', s.daily], ['老闆總評', s.rev], ['本期紀錄', s.ev], ['自動統計', s.auto]];
  return `<div class="box"><div class="sum"><div class="pt">${t == null ? '—' : n1(t)}</div><div><b>${esc(x.name)}</b><small>${x.store}・${x.kind === '儲備' ? '儲備幹部' : '幹部'}</small><small>${s.left ? `還有 ${s.left} 項沒打，打完才有總分` : s.nodata ? '自動統計還沒有資料，先沒有總分' : x.kind === '儲備' ? '儲備沒有分紅，這份分數看柚香獎金' : +s.due ? `照分數應得分紅 ${n1(s.due)}%` : '照分數暫停分紅'}</small></div></div><div class="lpt">${P.map(([n, v], i) => `<div><span>${n}<em>${v == null ? '還沒有資料' : n1(v) + '／' + n1(s.max[i])}</em></span><i class="bar"><i style="width:${v == null ? 0 : v / s.max[i] * 100}%"></i></i></div>`).join('')}</div></div>`;
};
const lSeg = (L, on, k) => `<div class="seg">${L.map((o, j) => `<button data-l="${k}|${j}" class="${o[1] || ''}" aria-pressed="${on === j}">${o[0]}</button>`).join('')}</div>`;
const lWhy = (x, c) => x.ev.filter(e => e.c && c.startsWith(e.c)).map(e => `<small>${md(e.d)}　${esc(e.t)}</small>`).join('');
const lEnd = p => { const z = p + '-20'; return today() < z ? today() : z; };

function lScore(x) {
  const s = x.sum, w = LD.w[x.employee_id] || (LD.w[x.employee_id] = { word: x.word || '', next: x.next || '' }), C3 = ['', 'w', 'b'];
  return `${lTop(x)}
 <div class="sec"><h2>日常工作</h2><span>${n1(s.max[0])} 分</span></div>
 <div class="box its">${x.daily.map(d => `<div class="it"><b>${esc(d.n)}</b><span class="v">${d.v == null ? '' : n1(d.pt) + '／' + n1(d.max)}</span>${lWhy(x, d.c || d.n)}${lSeg(d.o.map((o, j) => [esc(o[0]), C3[j]]), d.v, 'd|' + d.k)}</div>`).join('')}</div>
 ${x.daily.some(d => d.v == null && d.o[0][0] === '穩定') ? '<button class="cta g" data-l="all">還沒打的都先設「穩定」</button>' : ''}
 <div class="sec"><h2>老闆總評</h2><span>${n1(s.max[1])} 分，每項 1 到 5</span></div>
 <div class="box its">${x.rev.map(r => `<div class="it"><b>${esc(r.n)}</b><span class="v"></span>${lSeg([[1], [2], [3], [4], [5]], r.v == null ? null : r.v - 1, 'r|' + r.k)}${r.v ? `<small>${esc(r.g[r.v - 1])}</small>` : ''}<details class="gd2"><summary>看每一分的意思</summary>${r.g.map((t, j) => `<p><b>${j + 1}</b>${esc(t)}</p>`).join('')}</details></div>`).join('')}</div>
 <div class="sec"><h2>本期紀錄</h2><span>${n1(s.max[2])} 分，基本 ${x.ev_base} 分</span></div>
 <div class="box its">${x.ev.map(e => `<div class="it"><div><small>${md(e.d)}</small><div>${esc(e.t)}</div></div><div class="lev"><button class="lgt${e.g ? '' : ' r'}" data-l="flip|${e.id}" aria-label="改成${e.g ? '待改善' : '正面'}">${e.g ? '正面 ＋' + x.ev_good : '待改善 −' + x.ev_bad}</button><button class="ckb2" data-l="del|${e.id}">刪掉</button></div></div>`).join('') || '<div class="it"><small>這期還沒有紀錄。</small></div>'}<div class="ladd"><input data-in="l_ev" value="${esc(LD.ev)}" aria-label="補一筆紀錄" placeholder="補一筆，例：忘了安排外送" maxlength="200"><input data-in="l_ed" type="date" aria-label="哪一天" value="${LD.ed || lEnd(LD.p)}" min="${addMonths(LD.p, -1)}-21" max="${lEnd(LD.p)}"><div class="seg"><button data-l="ev|1">記正面</button><button data-l="ev|0">記待改善</button></div></div></div>
 <p class="fine">點標籤可以在正面和待改善之間換。</p>
 <div class="sec"><h2>自動統計</h2><span>${n1(s.max[3])} 分，不用打</span></div>
 <div class="box its">${x.auto.map(a => `<div class="it"><b>${esc(a.n)}</b><span class="v${a.pt != null && +a.pt < +a.max ? ' low' : ''}">${a.pt == null ? '—' : n1(a.pt) + '／' + n1(a.max)}</span><small>${a.pt == null ? `還沒有資料，滿分 ${n1(a.max)} 分` : esc(a.t || '')}</small></div>`).join('')}</div>
 <div class="sec"><h2>獎金</h2><span>${x.kind === '儲備' ? '儲備只有柚香' : '你可以改'}</span></div>
 <div class="box its">${x.kind === '儲備' ? `<div class="it"><b>柚香獎金</b><span class="v"></span>${lSeg([['全額'], ['一半', 'w'], ['不發', 'b']], CIT.indexOf(x.citrus), 'cit')}</div>` : `
  <div class="it"><b>實發分紅</b><span class="v">${n1(x.pct)}%</span><small>${s.due == null ? '有總分才知道照分數應得多少' : `照分數應得 ${n1(s.due)}%${x.pct > s.due ? `，你多給 ${n1(x.pct - s.due)}%` : ''}`}</small>${lSeg(x.pcts.map(p => [p + '%']), x.pcts.findIndex(p => +p === +x.pct), 'pct')}</div>
  <div class="it"><b>責任獎金 <span class="amt">${f(x.duty_amt)}</span></b><span class="v"></span><small>沒有請假、遲到、早退才發。這個還沒有資料，先自己選。</small>${lSeg([['發'], ['不發', 'w']], x.duty == null ? null : x.duty ? 0 : 1, 'duty')}</div>
  <div class="it"><b>茶譜獎金 <span class="amt">${f(x.tea_amt)}</span></b><span class="v"></span><small>茶譜考過才發。這個還沒有資料，先自己選。</small>${lSeg([['發'], ['不發', 'w']], x.tea == null ? null : x.tea ? 0 : 1, 'tea')}</div>`}</div>
 <div class="sec"><h2>寫給他的話</h2><span>可以不填</span></div>
 <div class="box"><label class="fl">這期的話<textarea data-in="l_word" maxlength="500">${esc(w.word)}</textarea></label><label class="fl">下個月要改的<textarea data-in="l_next" maxlength="500">${esc(w.next)}</textarea></label></div>
 <div class="lft"><b>${s.total == null ? '—' : n1(s.total)}</b><span>${LD.pend ? '存檔中…' : s.left ? `還有 ${s.left} 項` : x.done_at ? '打完了，到「他看到的」送出' : s.nodata ? '你的部分打好了' : x.kind === '儲備' ? `柚香${x.citrus}` : `應得 ${n1(s.due)}%，實發 ${n1(x.pct)}%`}</span><button class="cta" data-l="done"${s.left || x.done_at || LD.pend ? ' disabled' : ''}>${x.done_at ? '已打完' : '打完了'}</button></div>`;
}
// 本人看到的：要改進的在前面
function lSee(x) {
  const bad = [], good = [], G = {}, put = (n, t, b) => { const k = b + t; if (G[k]) G[k][0] += '、' + n; else (b ? bad : good).push(G[k] = [n, t]); };
  x.daily.forEach(d => { if (d.v != null) put(d.n, d.t, d.v > 0); });
  x.auto.forEach(a => { if (a.pt != null) put(a.n, +a.pt < +a.max ? `${n1(a.pt)}／${n1(a.max)}` : '滿分', +a.pt < +a.max); });
  x.rev.forEach(r => { if (r.v) (r.v <= 2 ? bad : good).push([r.n.replace(/（.*/, ''), r.t]); });
  x.ev.forEach(e => (e.g ? good : bad).push([`${md(e.d)}　${e.t}`, '']));
  const L = a => `<div class="box its">${a.map(y => `<div class="it"><span>${esc(y[0])}</span>${y[1] ? `<small>${esc(y[1])}</small>` : ''}</div>`).join('')}</div>`;
  const B = x.kind === '儲備' ? `柚香獎金${x.citrus}。` : `${x.sum.due == null ? '' : `照分數應得 ${n1(x.sum.due)}%，`}可樂這期實發分紅 ${n1(x.pct)}%。責任獎金${x.duty == null ? '還沒選' : x.duty ? ` ${money(x.duty_amt)} 元` : '不發'}，茶譜獎金${x.tea == null ? '還沒選' : x.tea ? ` ${money(x.tea_amt)} 元` : '不發'}。`;
  return `${lTop(x)}<p class="fine">${B}</p>${bad.length ? `<div class="sec"><h2>要改進的地方</h2><span>${bad.length} 項</span></div>${L(bad)}` : ''}${good.length ? `<div class="sec"><h2>做得好的</h2><span>${good.length} 項</span></div>${L(good)}` : ''}
 ${x.word || x.next ? `<div class="sec"><h2>可樂的話</h2></div><div class="box wd">${esc(x.word || '')}${x.next ? `<b class="lnx">下個月要改的</b>${esc(x.next)}` : ''}</div>` : ''}`;
}
const lImg = (x, S) => S.img[x.id] ? `<img class="sgi" src="${esc(S.img[x.id])}" alt="簽名">` : '';
const lSigned = (x, S) => `<div class="okd" style="margin-top:0">${ic('check')}<span>已簽名 ${when(x.signed_at)}</span></div>${lImg(x, S)}<div class="cs"><button data-l="img|${x.id}">${S.img[x.id] ? '收起簽名' : '看簽名'}</button></div>`;
const lSign = (x, go, done) => openSign({ title: '幹部考核簽名', sub: `${kMon(x.period)}考核・${kPd(x.period)}`, name: x.name, store: x.store, body: `<div class="sgl"><span>總分</span><b>${n1(x.sum.total)}</b>${x.kind === '儲備' ? `<span>柚香獎金</span><b>${x.citrus}</b>` : `<span>實發分紅</span><b>${n1(x.pct)}%</b>`}</div>`, say: '我已經看過這個月的考核內容。', go, done, err: lErr });
function lHis(x) {
  if (x.asked_at) { const y = { ...x.snap, id: x.id, signed_at: x.signed_at };
    return `${lSee(y)}<div class="sec"><h2>考核簽名</h2><span>${x.signed_at ? '已簽名' : '等他簽名'}</span></div><div class="box">${x.signed_at ? lSigned(x, LD) : '<p style="margin:0">已經在他的 App 裡等他簽。他沒帶手機的話，也可以直接在這裡簽。</p><button class="cta" data-l="here">在這支手機簽</button>'}</div><button class="cta g" data-l="reopen">還要改</button>`; }
  if (!x.done_at) return `<div class="box"><b>${esc(x.name)}現在什麼都看不到。</b><p class="fine" style="margin:6px 0 0">先回「打分」把分數打完，送出之後他才看得到。</p></div>`;
  const s = x.sum, no = s.nodata ? `自動統計還有 ${s.nodata} 項沒有資料，要有總分才能送出。` : x.kind === '幹部' && (x.duty == null || x.tea == null) ? '責任獎金和茶譜獎金還沒選發不發。' : '';
  return `${lSee(x)}<div class="sec"><h2>考核簽名</h2><span>還沒送出</span></div><div class="box">${no ? `<p class="fine" style="margin:0">${no}</p>` : '<p style="margin:0">送出之後，他在自己的 App 就能自己看、自己簽名。送出之前他什麼都看不到。</p>'}<button class="cta" data-l="ask"${no || busy || LD.pend ? ' disabled' : ''}>送出給他看</button></div>`;
}
function pageKaoLead() {
  if (!LD) LD = freshLD();
  const r = LD.r, P = r && r.v ? r.v.people : [], x = P.length && ldP(), now = kNow(), ms = [0, -1, -2].map(i => addMonths(now, i)).filter(p => p >= L0);
  const H = head('幹部考核', `${kMon(LD.p)}・${kPd(LD.p)}${P.length ? `，已打完 ${P.filter(y => y.done_at).length}／${P.length} 位` : ''}`, 'kao').replace('</div>', `<div class="ltw">${['打分', '他看到的'].map(t => `<button data-l="v|${t}" aria-pressed="${LD.v === t}">${t}</button>`).join('')}</div></div>`);
  const M = ms.length > 1 ? `<div class="cs" style="margin:0 0 12px">${ms.map(p => `<button data-l="m|${p}" aria-pressed="${p === LD.p}">${kMon(p)}期</button>`).join('')}</div>` : '', B = t => H + `<div class="body">${M}<div class="box"><p class="fine" style="margin:0">${t}</p></div></div>`;
  if (!r) return B('載入中…'); if (!r.v) return B(r.err === 'period_invalid' ? '這一期還不能打。' : kBad(r)); if (!x) return B('沒有幹部的名單。');
  return H + `<div class="body">${M}<div class="jump">${P.map(y => `<button data-l="p|${esc(y.employee_id)}" class="${y.done_at ? 'ok' : ''}" aria-pressed="${y === x}">${esc(y.name)}</button>`).join('')}</div>${LD.v !== '打分' ? lHis(x) : x.asked_at ? `${lTop(x.snap)}<div class="box" style="margin-top:12px"><p style="margin:0">${x.signed_at ? '已經簽名' : '已經送出，在等他簽名'}，分數鎖住了。</p><button class="cta g" data-l="reopen">還要改</button></div>` : lScore(x)}</div>`;
}
function leadKeep(k, v) {
  if (!LD) return; if (k === 'ev' || k === 'ed') LD[k] = v; else { const w = LD.w[LD.i]; if (w) w[k] = v; }
}
// 寫給他的話：離開欄位就存
function leadChange(k) { if (k !== 'word' && k !== 'next' || !LD || !LD.r || !LD.r.v) return; const x = ldP(), v = LD.w[x.employee_id][k]; if ((x[k] || '') === v.trim()) return; ldSend('lead_rev_set', { p_employee: x.employee_id, p: { [k]: v } }); }
function leadClick(c, b) {
  const [a, y, z] = c.split('|');
  if (a === 'img') { const S = PAGE === 'kaolead' ? LD : LM; if (S.img[y]) { delete S.img[y]; draw(1); return; } b.disabled = true; call('lead_rev_image', { p_id: +y }).then(r => { if (r.v && /^data:image\/png;base64,/.test(r.v)) S.img[y] = r.v; else toast('沒讀到，再按一次'); draw(1); }); return; }
  if (a === 'sign') { const x = LM.v.find(r => String(r.id) === y); return lSign(x, img => rpc('lead_rev_sign', { p_token: ME.token, p_id: x.id, p_ver: x.ver, p_image: img }).catch(e => { if (e.code === 'changed' || e.code === 'not_found') loadKM(); throw e; }), () => { D.at = 0; loadKM(); }); }
  if (a === 'v') { LD.v = y; draw(); scrollTo(0, 0); return; }
  if (a === 'm') { LD = { ...freshLD(), p: y }; draw(); return loadLD(); }
  if (a === 'p') { LD.i = y; LD.ev = ''; draw(); scrollTo(0, 0); return; }
  const x = ldP(), id = x.employee_id, set = p => { x.done_at = null; draw(1); return ldSend('lead_rev_set', { p_employee: id, p }); };
  if (a === 'd') { const d = x.daily.find(q => q.k === y); if (d.v == null) x.sum.left--; d.v = +z; d.pt = d.o[+z][1]; return set({ d: { [y]: +z } }); }
  if (a === 'r') { const r = x.rev.find(q => q.k === y); if (r.v == null) x.sum.left--; r.v = +z + 1; return set({ r: { [y]: +z + 1 } }); }
  if (a === 'all') { const o = {}; x.daily.forEach(d => { if (d.v == null && d.o[0][0] === '穩定') { o[d.k] = 0; d.v = 0; d.pt = d.o[0][1]; x.sum.left--; } }); return set({ d: o }); }
  if (a === 'pct') { x.pct = x.pcts[+y]; return ldSend('lead_rev_set', { p_employee: id, p: { pct: x.pct } }), draw(1); }
  if (a === 'duty' || a === 'tea') { x[a] = y === '0'; return ldSend('lead_rev_set', { p_employee: id, p: { [a]: x[a] } }), draw(1); }
  if (a === 'cit') { x.citrus = CIT[+y]; return ldSend('lead_rev_set', { p_employee: id, p: { citrus: x.citrus } }), draw(1); }
  if (a === 'done') { ldSend('lead_rev_set', { p_employee: id, p: { done: true } }); draw(1); return; }
  if (a === 'ev') { const t = LD.ev.trim(), d = LD.ed || lEnd(LD.p); if (!t) { toast('先寫發生什麼事'); return; } ldSend('lead_rev_event', { p_employee: id, p_id: null, p_date: d, p_good: y === '1', p_note: t, p_void: false }, () => { LD.ev = ''; const e = document.querySelector('[data-in="l_ev"]'); if (e) e.value = ''; }); draw(1); return; }
  if (a === 'flip' || a === 'del') { const e = x.ev.find(q => String(q.id) === y); if (a === 'del' && !confirm(`刪掉「${e.t}」？`)) return; b.disabled = true; ldSend('lead_rev_event', { p_employee: id, p_id: e.id, p_date: null, p_good: a === 'flip' ? !e.g : null, p_note: null, p_void: a === 'del' }); return; }
  if (a === 'ask') { ldSend('lead_rev_ask', { p_employee: id, p_ver: x.ver }, () => toast('他的 App 看得到了')); draw(1); D.at = 0; return; }
  if (a === 'reopen') { if (!confirm(x.signed_at ? '他已經簽過名，改了要重新送出，他要再簽一次。要改嗎？' : '收回來之後他就看不到了，改完要再送出一次。要改嗎？')) return; LD.v = '打分'; ldSend('lead_rev_reopen', { p_employee: id }); D.at = 0; return; }
  if (a === 'here') { const y2 = { ...x.snap, id: x.id }; return lSign(y2, img => rpc('lead_rev_sign_here', { p_token: ME.token, p_id: x.id, p_ver: x.ver, p_image: img }), () => { D.at = 0; loadLD(); }); }
}
