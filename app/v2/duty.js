// 崗位（今晚站哪裡、誰去拜訪、誰盤點）和拜訪杯數。崗位由 functions/calc 排，權限在資料庫擋（sql/duty.sql）
'use strict';
let DU = null, VI = null;
const DMSG = { ...TMSG, not_found: '找不到這個人，請重新打開', time_invalid: '時間要像 1800-2300', date_invalid: '這天不能改', no_visit: '這天沒有排拜訪', not_ready: '崗位還沒排好，等一下再按', too_many: '同一段超過 8 個人，排不出來，先把多的人拿掉', bad_field: '內容不對，請再看一次' };
const dErr = e => DMSG[e.code] || '沒有存到，網路不穩，再按一次就好', tm4 = t => { const x = parseT(t); return x ? rng(x) : esc(t || ''); };
const dName = () => isOwner() ? '' : ME.name, dShift = am => am ? '早班' : '晚班';
// 我那天的崗位：[時段, 站哪裡, 在不在學, 誰帶]
const dMine = (P, n) => !P || P.none ? [] : (P.blocks || []).flatMap(b => b.rows.flatMap(r => r.who.filter(w => w.name === n).map(w => [b.t, r.st, w.learn, w.by])));
const dTeach = (P, n) => !P || P.none ? [] : [...new Set((P.blocks || []).flatMap(b => b.rows.flatMap(r => r.who.filter(w => w.by === n).map(w => w.name + '的' + r.st))))];
// 首頁：班的卡片上那個標籤，和「今天輪到你」
function dutyTag() { const U = D.duty; if (!U) return ''; const L = [...new Set(dMine(U.pm, ME.name).map(x => x[1]))]; return L.length ? `<span class="tag">${ic('pin')}崗位：${L.map(esc).join('、')}</span>` : ''; }
function dutyRows() {
  const U = D.duty, out = []; if (!U || isOwner()) return out;
  [U.am, U.pm].forEach(P => { if (!P || P.none) return; const s = dShift(P.am); if (P.visit && P.visit.name === ME.name) out.push(row('pin', 'pink', `${P.am ? '今天' : '今晚'}你去拜訪`, `${esc(P.visit.loc)}，${esc(P.visit.t)}`, s, 'duty')); if (P.pd === ME.name) out.push(row('check', 'yam', `${P.am ? '今天早班' : '今晚'}盤點是你`, '收班前盤完', s, 'duty')); });
  return out;
}
const freshDU = () => ({ s: myStore(), am: hour() >= 5 && hour() < 14, k: 0, r: {}, edit: 0, mv: '', an: '', at: '', err: '' });
const dDay = () => addDaysYmd(dToday(), DU.k), dToday = () => hour() < 5 ? addDaysYmd(today(), -1) : today(), dKey = () => DU.s + dDay() + DU.am, dCan = () => VIEW !== '員工';
function loadDU() { const U = DU, k = dKey(); return calc({ op: 'duty', store: U.s, day: dDay(), am: U.am }).then(r => { if (U !== DU) return; if (r.code === 'no_shift') r = { v: { none: true, day: dDay(), am: U.am, no: 1 } }; if (!r.v && U.r[k] && U.r[k].v) return; U.r[k] = r; if (PAGE === 'duty' && dKey() === k) { keep(); draw(1); } }); }
const dWho = (w, P, b) => `${esc(w.name)}${P.visit && P.visit.name === w.name && P.visit.t === b.t ? '<small>出去拜訪</small>' : w.learn ? `<small>學習中${w.by ? `，${esc(w.by)}帶` : ''}</small>` : ''}`;
const dSel = (k, cur, L) => { const A = [...new Set([cur, ...(L || [])])].filter(Boolean); return `<select class="rw" data-in="g_${k}" aria-label="換人">${A.map(n => `<option${n === cur ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>`; };
function pageDuty() {
  const U = DU, r = U.r[dKey()], P = r && r.v, d = dDay(), lead = dCan(), boss = VIEW === '老闆', me = dName();
  const H = asView() + head('崗位', `${esc(U.s)}・${md(d)}（${WD[dow(d)]}）`) + `<div class="body">${boss ? `<div class="cs tb n2">${STORES.map(s => `<button data-g="s|${s}" aria-pressed="${s === U.s}">${s}</button>`).join('')}</div>` : ''}${lead ? `<div class="cs tb n2">${['今天', '明天'].map((t, i) => `<button data-g="k|${i}" aria-pressed="${i === U.k}">${t}</button>`).join('')}</div>` : ''}<div class="cs tb n2">${[1, 0].map(a => `<button data-g="am|${a}" aria-pressed="${!!a === U.am}">${dShift(a)}</button>`).join('')}</div>`;
  if (!P) return H + `<div class="box"><p class="fine" style="margin:0">${!r ? '排崗位中…' : DMSG[r.code] || fail(r) + '，等一下再打開看看。'}</p></div></div>`;
  if (P.none) return H + `<div class="box"><p style="margin:0">${P.no ? '這天的班表還沒發到新版，發了才排得出來。' : `${dShift(U.am)}的安排還沒公布，${U.am ? '10:30' : '17:00'} 會出現在這裡。`}</p></div></div>`;
  const mine = dMine(P, me), te = dTeach(P, me), V = P.visit, sub = P.sub || [];
  const top = !lead && (mine.length || te.length) ? `<div class="box" style="margin-bottom:12px"><h3>你的崗位</h3>${mine.map(x => `<div class="ln"><span>${x[0]}</span><b>${esc(x[1])}${x[2] ? `<small class="tm">學習中${x[3] ? `，${esc(x[3])}帶` : ''}</small>` : ''}</b></div>`).join('')}${te.length ? `<p class="fine">你帶${te.map(esc).join('、')}。</p>` : ''}</div>` : '';
  const blocks = U.am ? `<div class="box"><h3>早班的人</h3>${P.people.map(x => `<div class="ln"><span${x.name === me ? ' class="me"' : ''}>${esc(x.name)}</span><b>${tm4(x.t)}</b></div>`).join('')}</div>` : (P.blocks || []).map((b, bi) => `<div class="box" style="margin-bottom:12px"><h3>${b.t}</h3>${b.rows.map(x => `<div class="ln"><span>${esc(x.st)}</span><b class="dw">${x.who.map(w => lead && U.edit ? `<button data-g="mv|${bi}|${esc(w.name)}" aria-pressed="${U.mv === bi + '|' + w.name}">${dWho(w, P, b)}</button>` : `<span${w.name === me ? ' class="me"' : ''}>${dWho(w, P, b)}</span>`).join('') || '<span class="rd">沒人</span>'}</b></div>${lead && U.edit && U.mv.startsWith(bi + '|') && !x.who.some(w => bi + '|' + w.name === U.mv) ? `<button class="ckb2" data-g="to|${esc(x.st)}">換到${esc(x.st)}</button>` : ''}`).join('') || '<p class="fine">這一段沒有人</p>'}</div>`).join('');
  const vp = `<div class="box"><h3>拜訪</h3>${V ? `<div class="ln"><span>${esc(V.loc)}${V.route ? `<small class="tm">${esc(V.route)}</small>` : ''}<small class="tm">${esc(V.t)}</small></span>${lead ? dSel('visit', V.name, V.cand) : `<b${V.name === me ? ' class="me"' : ''}>${esc(V.name)}</b>`}</div>` : `<p class="fine" style="margin:4px 0 0">${dShift(U.am)}沒有排拜訪。</p>`}<h3 style="margin-top:14px">盤點</h3><div class="ln"><span>${dShift(U.am)}盤點</span>${lead ? dSel('pd', P.pd, P.pdCand) : `<b${P.pd === me ? ' class="me"' : ''}>${esc(P.pd || '沒有排')}</b>`}</div></div>`;
  if (!lead) return H + top + blocks + `<div style="height:12px"></div>` + vp + `${line('pin', '這週去哪拜訪、拜訪幾杯', '', 'visit')}</div>`;
  const W = [...(P.warn || []).filter(w => !(P.unknown || []).some(n => w.includes(n))), ...(P.unknown && P.unknown.length ? ['職能還沒評：' + P.unknown.join('、')] : [])], opt = (P.staff || []).filter(n => !P.people.some(x => x.name === n) && !(P.off || []).includes(n));
  return H + `<div class="box" style="margin-bottom:12px"><p style="margin:0"><b>${P.on ? '公布了，員工看得到' : U.k ? '照明天班表先排的' : `還沒公布，${U.am ? '10:30' : '17:00'} 員工就看得到`}</b></p><p class="fine">${P.state === '改過' ? `${esc(P.by || '')} ${when(P.at).slice(5)} 改過` : '照職能和班表排的'}，${P.on ? '現在改，員工看到的馬上會變。' : '要改現在改。'}</p>${W.map(w => `<p class="fine w">${esc(w)}</p>`).join('')}</div>${blocks}${U.am ? '' : `<button class="cta g" data-g="edit" style="margin:0 0 12px">${U.edit ? '換好了' : '換崗位'}</button>${U.edit ? '<p class="fine" style="margin:-4px 2px 12px">先點人，再按要換去哪裡。</p>' : ''}`}${vp}
 <div class="sec"><h2>${dShift(U.am)}的人</h2><span>${P.people.length} 位</span></div><div class="box">${P.people.map(x => `<div class="ln"><span>${esc(x.name)}${sub.includes(x.name) ? '（代班）' : ''}<small class="tm">${tm4(x.t)}</small></span><button class="ckb2" data-g="off|${esc(x.name)}">${sub.includes(x.name) ? '拿掉' : '請假'}</button></div>`).join('')}${(P.off || []).map(n => `<div class="ln"><span><s>${esc(n)}</s>請假</span><button class="ckb2" data-g="undo|${esc(n)}">回來上班</button></div>`).join('')}<div class="two2" style="grid-template-columns:minmax(0,1fr) 124px;margin-top:10px"><select class="rw" data-in="g_an" aria-label="加代班的人"><option value="">加代班的人</option>${opt.map(n => `<option${n === U.an ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select><input class="rw" data-in="g_at" inputmode="numeric" aria-label="代班時間" value="${esc(U.at || (U.am ? '0930-1800' : '1800-2300'))}"></div><div class="err">${esc(U.err)}</div><button class="cta g" data-g="add">加代班，重新排</button></div><p class="fine">請假、代班只會重排崗位，不會改到班表。</p>
 <button class="cta" data-g="pub"${P.on || U.k ? ' disabled' : ''}>${P.on ? '已經公布了' : U.k ? '明天才能公布' : '沒問題，現在公布'}</button><button class="cta g" data-g="copy">複製要貼門市大群的字</button><button class="cta g" data-g="redo">照班表重新排</button><p class="fine">${TRIAL}</p></div>`;
}
function dText(P, s) {
  const d = P.day, h = `${s} ${md(d)}（${WD[dow(d)]}）`, V = P.visit, vt = V ? `${V.name} → ${V.loc}${V.route ? `（${V.route}）` : ''} ${V.t}` : '';
  if (P.am) return [`🌅 ${h}早班`, V ? '🚶 拜訪 ' + vt : '🚶 今天沒排拜訪', P.pd && '📦 盤點 ' + P.pd].filter(Boolean).join('\n');
  return `🧭 ${h}晚班崗位` + P.blocks.map(b => `\n\n⏰ ${b.t}\n` + (b.rows.map(r => r.st + '｜' + (r.who.map(w => w.name + (w.learn ? `（學習中${w.by ? '，' + w.by + '帶' : ''}）` : '')).join('、') || '—')).join('\n') || '（沒有人）')).join('') + (V ? `\n\n🚶 拜訪：${vt}` : '') + (P.pd ? `\n\n📦 今晚盤點：${P.pd}` : '');
}
const dutyKeep = (k, v) => { if (!DU) return; if (k === 'an') DU.an = v; if (k === 'at') DU.at = v; };
const dView = () => isOwner() && VIEW !== '老闆' && (toast(DMSG.owner_view), 1);
function dTake(r, ok) { if (r.v) { DU.r[dKey()] = r; D.at = 0; if (ok) toast(ok); } else toast(DMSG[r.code] || dErr({})); DU.err = ''; draw(1); }
const dRe = (a, ok) => calc({ op: 'duty', store: DU.s, day: dDay(), am: DU.am, ...a }).then(r => { busy = false; dTake(r, ok); });
function dutyChange(k, v) { if (dView()) return draw(1); rpc('duty_set', { p_token: ME.token, p_store: DU.s, p_day: dDay(), p_am: DU.am, p_kind: k, p_name: v }).then(r => dTake({ v: r }, (k === 'pd' ? '盤點' : '拜訪') + '換成' + v), e => { toast(dErr(e)); draw(1); }); }
function dutyClick(c, b) {
  const [a, x, y] = c.split('|'), U = DU;
  if (PAGE === 'visit') return visitClick(a, x, y, b);
  if (a === 's' || a === 'k' || a === 'am') { U[a] = a === 's' ? x : a === 'k' ? +x : x === '1'; U.edit = 0; U.mv = U.err = ''; draw(); scrollTo(0, 0); return U.r[dKey()] && U.r[dKey()].v ? 0 : loadDU(); }
  const P = U.r[dKey()].v;
  if (a === 'edit') { U.edit = !U.edit; U.mv = ''; return draw(1); }
  if (a === 'mv') { U.mv = U.mv === x + '|' + y ? '' : x + '|' + y; return draw(1); }
  if (a === 'copy') return copyTx(dText(P, U.s), '複製好了，貼到門市大群就可以');
  if (dView() || busy) return;
  if (a === 'to') { const [bi, n] = U.mv.split('|'); b.disabled = true; U.mv = ''; return dRe({ move: [+bi, n, x] }, `${n} 換到${x}`); }
  if (a === 'pub') { b.disabled = true; return rpc('duty_pub', { p_token: ME.token, p_store: U.s, p_am: U.am }).then(r => dTake({ v: r }, '公布了，員工看得到了'), e => { toast(dErr(e)); draw(1); }); }
  if (a === 'redo') { if (!confirm('照班表重新排，剛剛換過的崗位會不見。要重排嗎？')) return; b.disabled = true; return dRe({ redo: true }, '重新排好了'); }
  if (a === 'add' && !U.an) { U.err = '先選要加誰'; return draw(1); }
  if (a === 'off' && !confirm(`${x}今天${dShift(U.am)}不在，重新排崗位？`)) return;
  busy = true; b.disabled = true; const t = (U.at || (U.am ? '0930-1800' : '1800-2300')).replace(/[:：\s]/g, '').replace(/[–~～]/, '-');
  return rpc('duty_person', { p_token: ME.token, p_store: U.s, p_day: dDay(), p_am: U.am, p_act: a, p_name: a === 'add' ? U.an : x, p_t: a === 'add' ? t : null }).then(() => { U.an = ''; return dRe({ redo: true }, '重新排好了'); }, e => { busy = false; U.err = dErr(e); draw(1); });
}

// ---------- 拜訪 ----------
const freshVI = () => ({ t: VIEW === '員工' ? 'my' : 'ck', s: myStore(), m: 0, r: {}, op: 0, e: {} });
const vYm = () => addMonths(today().slice(0, 7), -VI.m), vKey = () => VI.t + (VI.t === 'my' ? '' : VI.s) + vYm();
const loadVI = () => { const V = VI, k = vKey(); return (V.t === 'my' ? call('visit_my', { p_ym: vYm() }) : call('visit_board', { p_store: V.s, p_ym: vYm() })).then(r => { if (V !== VI) return; V.r[k] = r; if (PAGE === 'visit' && vKey() === k) { keep(); draw(1); } }); };
const vBar = (n, g) => `<span class="bar"><i style="width:${Math.min(100, Math.round(n / g * 100))}%"></i></span>`, vFl = x => [x.u, x.f && (/^b/i.test(x.f) ? x.f.toUpperCase() : x.f + ' 樓')].filter(Boolean).map(esc).join('・') || '沒寫單位';
function pageVisit() {
  const V = VI, r = V.r[vKey()], v = r && r.v, lead = VIEW !== '員工', boss = VIEW === '老闆', mon = `${+vYm().slice(5)} 月`;
  const H = asView() + head('拜訪', V.t === 'my' ? `${mon}，兩間店合計` : `${esc(V.s)}・${mon}`) + `<div class="body">${lead && !boss ? `<div class="cs tb n2">${[['ck', '核對'], ['my', '我的']].map(x => `<button data-g="t|${x[0]}" aria-pressed="${x[0] === V.t}">${x[1]}</button>`).join('')}</div>` : ''}${boss ? `<div class="cs tb n2">${STORES.map(s => `<button data-g="s|${s}" aria-pressed="${s === V.s}">${s}</button>`).join('')}</div>` : ''}<div class="cs tb n2">${['這個月', '上個月'].map((t, i) => `<button data-g="m|${i}" aria-pressed="${i === V.m}">${t}</button>`).join('')}</div>`;
  if (!v) return H + `<div class="box"><p class="fine" style="margin:0">${!r ? '載入中…' : fail(r) + '，等一下再打開看看。'}</p></div></div>`;
  const c = v.cfg, no = v.linked ? '' : '<div class="box" style="margin-bottom:12px"><p style="margin:0">拜訪紀錄還沒搬到新版，先看舊版。</p></div>';
  if (V.t === 'my') { const left = c.goal - Math.round(v.ok);
    return H + no + `<div class="box"><div class="ln" style="border:0"><span>幹部確認過的</span><b style="font-size:26px">${v.ok} 杯</b></div>${vBar(v.ok, c.goal)}<p class="fine">${left > 0 ? `再 ${left} 杯滿 ${c.goal} 杯，多 ${f(c.gb)} 元。` : `滿 ${c.goal} 杯了，多 ${f(c.gb)} 元。`}</p><div class="ln"><span>目前獎金</span><b>${money(v.bonus)} 元</b></div>${v.pend ? `<div class="ln"><span>等幹部確認</span><b>${v.pend} 杯</b></div>` : ''}<p class="fine">每杯 ${c.per} 元，早晚班合計，一起去的平分。</p></div>
 <div class="sec"><h2>這週去哪拜訪</h2></div><div class="box">${v.plan.map(p => `<div class="ln"><span>星期${WD[p.wd]} ${p.sh}</span><b style="white-space:normal;text-align:end">${esc(p.loc)}${p.route ? `<small class="tm">${esc(p.route)}</small>` : ''}</b></div>`).join('') || '<p class="fine" style="margin:0">還沒有排。</p>'}</div>
 <div class="sec"><h2>我的明細</h2></div><div class="box">${v.rows.map(x => `<div class="ln"><span>${md(x.d)}（${WD[dow(x.d)]}）${vFl(x)}<small class="tm">${esc(x.loc || '沒寫地點')}${x.mate ? `・跟${esc(x.mate)}平分` : ''}・${x.ok ? '確認了' : '等確認'}</small></span><b>${x.c} 杯</b></div>`).join('') || `<p class="fine" style="margin:0">${mon}還沒有紀錄。</p>`}</div><p class="fine">杯數不對或漏掉，下個月 2 號以前跟幹部說。</p></div>`; }
  const wait = v.rows.filter(x => !x.st), G = []; v.rows.forEach(x => { const k = [x.d, x.w, x.loc, x.sh].join('|'), g = G.find(y => y.k === k); g ? g.L.push(x) : G.push({ k, d: x.d, w: x.w, loc: x.loc, sh: x.sh, L: [x] }); });
  const days = [...new Set(wait.map(x => x.d))].slice(0, 6), nm = i => esc((v.staff.find(s => s.id === i) || {}).n || '');
  const ed = x => { const E = V.e; return `<div class="txe"><div class="tq"><span><b>杯數</b></span><span class="pm"><button data-g="c|-1" aria-label="少一杯">−</button><span class="q">${E.c}</span><button data-g="c|1" aria-label="多一杯">＋</button></span></div><label class="fl">樓層 <em>可以不填</em><input data-in="g_fl" maxlength="4" value="${esc(E.f)}"></label><div class="fl">一起去的人，杯數平分<div class="cs">${E.mate.map(i => `<button data-g="mate|${esc(i)}" aria-pressed="true">${nm(i)}　×</button>`).join('')}</div><select data-in="g_mt" aria-label="加一起去的人"><option value="">加一個人</option>${v.staff.filter(s => s.id !== x.e && !E.mate.includes(s.id)).map(s => `<option value="${esc(s.id)}">${esc(s.n)}</option>`).join('')}</select></div><div class="two2 eq"><button class="cta" data-g="ok">存檔並確認</button>${x.st ? '<button class="cta g" data-g="undo1">改回還沒確認</button>' : '<button class="cta g" data-g="not">不算拜訪</button>'}</div></div>`; };
  return H + no + `<div class="fast" style="margin:0 0 12px"><span class="box"><small>等你確認</small><b${wait.length ? ' class="rd"' : ''}>${wait.length} 筆</b></span><span class="box"><small>這個月</small><b>${f(v.rows.filter(x => x.st !== '不算').reduce((t, x) => t + x.c, 0))} 杯</b></span></div>${days.length ? `<div class="cs" style="margin:0 0 12px">${days.map(d => `<button data-g="day|${d}">${md(d)} 全部確認</button>`).join('')}</div>` : ''}
 ${v.ppl.length ? `<div class="sec"><h2>每個人</h2><span>只算這間店</span></div><div class="box">${v.ppl.map(p => `<div class="ln"><span>${esc(p.n)}<small class="tm">${p.ok} 杯${p.pend ? `，等確認 ${p.pend} 杯` : ''}</small></span><b>${money(p.bonus)} 元</b></div>`).join('')}</div>` : ''}
 <div class="sec"><h2>紀錄</h2><span>點一筆可以改</span></div>${G.map((g, i) => `<div class="list" style="margin-bottom:12px"><div class="vgh"><b>${md(g.d)}（${WD[dow(g.d)]}）${esc(g.w)}</b><small>${esc(g.loc || '沒寫地點')}${g.sh ? '・' + g.sh : ''}・${f(g.L.filter(x => x.st !== '不算').reduce((t, x) => t + x.c, 0))} 杯</small>${!g.loc && v.places.length ? `<span class="cs">${v.places.map(p => `<button data-g="loc|${i}|${esc(p)}">${esc(p)}</button>`).join('')}</span>` : ''}</div>${g.L.map(x => `<button class="row txr" data-g="op|${x.id}" aria-expanded="${V.op === x.id}"><span><b${x.st === '不算' ? ' class="off"' : ''}>${vFl(x)}　${x.c} 杯</b><small>${x.mate.length ? `跟${x.mate.map(nm).join('、')}平分・` : ''}${x.st ? (x.st === '確認' ? '確認了' : '不算') + (x.by ? '，' + esc(x.by) : '') : '等確認'}</small></span><span class="pill${x.st === '確認' ? ' ok' : x.st ? '' : ' red'}">${x.st === '確認' ? '✓' : x.st || '待確認'}</span></button>${V.op === x.id ? ed(x) : ''}`).join('')}</div>`).join('') || `<div class="box"><p class="fine" style="margin:0">${mon}還沒有拜訪紀錄。</p></div>`}<p class="fine">紀錄從門市大群的回報來，這裡確認後才算獎金。${TRIAL}</p></div>`;
}
const visitKeep = (k, v) => { if (VI && k === 'fl') VI.e.f = v; };
function visitClick(a, x, y, b) {
  const V = VI, re = () => { V.op = 0; draw(); scrollTo(0, 0); if (!V.r[vKey()]) loadVI(); };
  if (a === 't') { V.t = x; return re(); } if (a === 's') { V.s = x; return re(); } if (a === 'm') { V.m = +x; return re(); }
  const k = vKey(), v = V.r[k].v, it = v.rows.find(r => r.id === V.op);
  if (a === 'op') { V.op = V.op === +x ? 0 : +x; const r = v.rows.find(q => q.id === +x); V.e = { c: r.c, f: r.f || '', mate: r.mate.slice() }; return draw(1); }
  if (a === 'c') { V.e.c = Math.max(0, V.e.c + +x); return draw(1); }
  if (a === 'mate') { V.e.mate = V.e.mate.filter(i => i !== x); return draw(1); }
  if (dView()) return;
  const put = (ids, p, ok) => { b.disabled = true; return rpc('visit_set', { p_token: ME.token, p_ids: ids, p }).then(r => { V.r[k] = { v: r }; delete V.r['my' + vYm()]; V.op = 0; D.at = 0; draw(1); toast(ok); }, e => { b.disabled = false; toast(dErr(e)); }); };
  if (a === 'ok') return put([it.id], { act: '確認', cups: V.e.c, floor: V.e.f.trim(), mate: V.e.mate }, '確認了');
  if (a === 'not') return put([it.id], { act: '不算' }, '標成不算拜訪了');
  if (a === 'undo1') return put([it.id], { act: '改回' }, '改回還沒確認');
  if (a === 'day') { const L = v.rows.filter(r => r.d === x && !r.st); if (!confirm(`${md(x)} ${L.length} 筆、${L.reduce((t, r) => t + r.c, 0)} 杯，全部確認？`)) return; return put(L.map(r => r.id), { act: '確認' }, '確認了'); }
  if (a === 'loc') { const q = v.rows.filter(r => !r.loc), g = q.length && b.closest('.list').querySelectorAll('[data-g^="op|"]'); return put([...g].map(e => +e.dataset.g.slice(3)), { loc: y }, '地點補好了'); }
}
function dutySelect(k, v) { if (k === 'visit' || k === 'pd') return dutyChange(k, v); if (k === 'mt') { if (v) VI.e.mate.push(v); return draw(1); } }
