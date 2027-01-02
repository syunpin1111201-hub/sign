// 留茶湯（今晚留、早上開）和冰箱茶湯時間。量由 functions/calc 算，誰看得到、誰能改由資料庫決定（sql/tea.sql）
'use strict';
let TE = null;
const TEAL = [['和茶', '桶', .5], ['307', '桶', .5], ['308', '桶', .5], ['紅茶', '桶', .5], ['406', '桶', .5], ['505', '桶', .5], ['黑烏龍', '桶', 0], ['青茶', '桶', 0], ['厚奶', '包', 1], ['琥珀糖', '罐', 1], ['白玉', 'g', 500]];
const FRL = [['和茶', '桶'], ['307', '桶'], ['308', '桶'], ['紅茶', '桶'], ['406', '桶'], ['檸檬汁', '瓶'], ['葡萄柚汁', '瓶'], ['琥珀糖', '罐'], ['厚奶', '包']], HALF = ['和茶', '307', '308', '紅茶', '406'];
const TMSG = { day_over: '過了凌晨 5 點，已經是新的一天，請重新打開', not_ready: '量還沒算好，等一下再按', future: '這個時間還沒到，是不是昨天的？', too_old: '超過 7 天了，請看一下日期', bad_field: '數字不對，請再看一次', forbidden: '登入過期，或這件事只有店裡幹部能做', busy: '算不出來，等一下再打開看看', no_shift: '這天的班表還沒發到新版', owner_view: '你在看他們的畫面，沒有存' };
const tErr = e => TMSG[e.code] || '沒有存到，網路不穩，再按一次就好';
// 要算的東西走 functions/calc，回傳跟 call 一樣
const calc = a => fetch(SB + '/functions/v1/calc', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: ME.token, ...a }) }).then(async r => {
  const j = await r.json().catch(() => null); if (r.ok) return { v: j }; if (r.status === 404) return { soon: 1 }; const c = (j && j.code) || 1; return c === 'forbidden' ? { no: 1, code: c } : { err: c, code: c };
}, () => ({ err: 1 }));
const tq = (n, u) => u === 'g' ? f(n) + ' g' : n === .5 ? '半' + u : `${n} ${u}`;
// 一份量：k＝night 或 morn。回傳 [品項, 單位, 一次加減, 現在的量, 算出來的, 改的人]；還沒公布或還沒算回傳 null
const tRows = (d, k) => {
  if (!d || !d[k]) return null; const A = d.adj || {}, nb = (A.night || {}).白玉;
  return TEAL.map(([n, u, st]) => {
    if (n === '黑烏龍' || n === '青茶') { const v = k === 'night' ? 0 : n === '青茶' ? 1 : .5; return [n, u, 0, v, v]; }
    if (n === '505' && k === 'night') return [n, u, 0, 0, 0];
    if (n === '白玉' && k === 'morn') { const v = nb ? nb.v : (d.night || d[k]).白玉 ?? 2000; return [n, u, 0, v, v]; }
    const o = d[k][n], a = (A[k] || {})[n]; return [n, u, st, a ? a.v : o, o, a && a.by, a && a.at];
  });
};
const tLast = R => { const L = R.filter(x => x[6] && x[3] !== x[4]).sort((a, b) => b[6].localeCompare(a[6])); return L.length ? `${esc(L[0][5] || '')} ${when(L[0][6]).slice(11)} 改過，紅框的是改過的量` : ''; };
// 早上要開的是昨晚那一份；凌晨 5 點以前還算昨天，所以就是 pm 那一份
const tAm = T => hour() < 5 ? T.pm : T.am;
// 首頁那一塊：晚班看今晚留、早班看早上開，一次只放一種
function teaHome() {
  const T = D.tea; if (!T) return ''; const am = nowShift() === '早班', d = am ? tAm(T) : T.pm, k = am ? 'morn' : 'night', R = tRows(d, k);
  const ti = `<span class="tt1">${ic(am ? 'sun' : 'moon')}<b>${am ? '早上開' : '今晚留'}</b><span>${am ? '9:30 開店時' : '22:30 收店時'}<br>冰箱裡要有的量</span></span>`, c = `tea${am ? ' am' : ''}`;
  if (!R) return `<button class="${c}" data-go="tea">${ti}<p>${!am && !T.pm.night_on ? '17:30 公布，到時候這裡會直接列出每款要留多少。' : '量還在算，點進來看。'}</p></button>`;
  const no = R.filter(x => !x[3]).map(x => x[0]);
  return `<button class="${c}" data-go="tea">${ti}<span class="tg">${R.filter(x => x[3]).map(x => `<span${x[3] !== x[4] ? ' class="ch"' : ''}><small>${x[0]}${x[3] !== x[4] ? ' 改' : ''}</small><b>${tq(x[3], x[1])}</b></span>`).join('')}</span>${no.length ? `<p>${am ? '早上不用開' : '不留，剩的倒掉'}：${no.join('、')}</p>` : ''}<p class="f">${tLast(R) || (am ? d.early ? '幹部看過，公布了' : '昨晚 23:30 公布' : '17:30 公布')}</p></button>`;
}
const teaLine = () => { const d = D.tea && D.tea.pm, n = d ? tRows(d, 'night') : null, c = d && d.adj ? Object.keys(d.adj.night || {}).length : 0; return line('cup', '留茶湯', !n ? '今晚留多少、明早開多少，點進去看' : `今晚留的${c ? '改過了' : d.night_on ? '公布了' : ' 17:30 公布'}，明早開的${d.morn_on ? '也公布了' : ' 23:30 公布'}，點進去改`, 'tea'); };
// 首頁打開時順便把還沒算的算好。同一種 10 分鐘內只試一次
const CALCED = {};
function homeCalc() {
  if (!D.tea || isOwner()) return; const s = ME.store, h = hour(), seq = SEQ, jobs = [], once = (k, a) => { if (CALCED[k] && Date.now() - CALCED[k] < 6e5) return; CALCED[k] = Date.now(); jobs.push(calc({ store: s, ...a })); }, T = D.tea, U = D.duty || {};
  const old = (d, ms) => !d.at || Date.now() - Date.parse(d.at) > ms;
  if (h >= 12 || h < 5) { if (old(T.pm, 36e5) && (!T.pm.night_on || !T.pm.at || h >= 21)) once('pm', { op: 'tea' }); }
  else if (!T.am.at || Date.parse(T.am.at) < Date.parse(T.am.day + 'T23:30:00+08:00')) once('am', { op: 'tea', prev: true });
  if (U.am && U.am.none && (VIEW === '幹部' || U.am.on) && h >= 5 && h < 17) once('dam', { op: 'duty', day: U.am.day, am: true });
  if (U.pm && U.pm.none && (VIEW === '幹部' || U.pm.on)) once('dpm', { op: 'duty', day: U.pm.day, am: false });
  if (jobs.length) Promise.all(jobs).then(R => { if (ME && R.some(r => r.v) && seq === SEQ && PAGE === 'home') loadHome(); });
}

const freshTE = () => ({ s: myStore(), t: '', r: null, e: null, f: { k: '和茶', d: 0, h: '', s: 1 } });
const teaT = () => TE.t || (nowShift() === '早班' && !(TE.r && TE.r.v && TE.r.v.can) ? 'morn' : 'night');
// 先看資料庫現在的，再重算一次（天氣、早班杯數有新的就會跟著變）
function loadTea() {
  const T = TE, prev = nowShift() === '早班' && hour() >= 5, got = r => { if (T !== TE) return; if (r.v) { if (r.v.exp === undefined && T.r && T.r.v) r.v.exp = T.r.v.exp; T.r = r; } else if (!T.r) T.r = r; if (PAGE === 'tea') { keep(); draw(1); } };
  call('tea_view', { p_store: T.s }).then(r => { if (T === TE && !(T.r && T.r.v && T.r.v.exp)) got(r); if (!r.v) return;
    const am = r.v.am, go = () => calc({ op: 'tea', store: T.s }).then(x => { T.calc = x; if (x.v) got(x); else if (T === TE && PAGE === 'tea') draw(1); });
    return prev && (!am.at || Date.parse(am.at) < Date.parse(am.day + 'T23:30:00+08:00')) ? calc({ op: 'tea', store: T.s, prev: true }).then(go) : go(); });
}
const pct = r => Math.round((r - 1) * 100), tMn = n => n >= 5 ? `比平常多 ${n}%` : n <= -5 ? `比平常少 ${-n}%` : '跟平常差不多';
function teaWhy(d, k) {
  const i = d.info; if (!i) return ''; const w = i.why || {}, TN = ['和茶', '307', '308', '紅茶', '505', '406'], tr = (i.trend || []).map((x, n) => Math.abs(pct(x)) >= 3 ? `${TN[n]} ${pct(x) > 0 ? '多' : '少'} ${Math.abs(pct(x))}%` : '').filter(Boolean), P = i.perf, day = P && P.day, m = k === 'morn', x = m ? day : P;
  const rain = w.rh >= 6 ? '幾乎整天下雨' : w.rh >= 3 ? '會下雨' : w.rh >= 1 ? '可能下一陣雨' : '沒下雨';
  return `<div class="box" style="margin-bottom:12px"><h3>怎麼算的</h3>${[['明天', `${md(d.tmr)} ${esc(w.day || '')}${w.hi != null ? `，${rain}，${w.lo} 到 ${w.hi} 度` : ''}`], ['星期和天氣', w.hi == null ? tMn(pct(i.f)) + '，還沒抓到天氣' : tMn(pct(i.f))], ['最近 4 週用量', tr.join('，') || '跟平常差不多'], [m ? '今天全天杯數' : '今天早班杯數', x ? `${f(x.cups)} 杯，平常同一天 ${f(x.avg)} 杯，量${pct(x.f) ? (pct(x.f) > 0 ? '加 ' : '減 ') + Math.abs(pct(x.f)) + '%' : '不變'}` : m ? '收班報表填了會再算一次' : '早班報表填了會再算一次']].map(y => `<div class="ln"><span style="flex:none">${y[0]}</span><b style="white-space:normal;text-align:end">${y[1]}</b></div>`).join('')}</div>`;
}
const fT = ms => { const d = new Date(ms + 8 * 36e5).toISOString(), t = today(), x = d.slice(0, 10); return (x === t ? '今天 ' : x === addDaysYmd(t, -1) ? '昨天 ' : x === addDaysYmd(t, 1) ? '明天 ' : md(x) + ' ') + d.slice(11, 16); };
function teaFridge(v) {
  const F = v.fridge, E = TE.e, b = (F && F.b) || {};
  if (E) { const z = TE.f, u = FRL.find(x => x[0] === z.k)[1];
    return `<div class="box"><h3>更新冰箱</h3><p class="fine" style="margin:2px 0 8px">看桶子上貼的時間。上次的已經帶出來，只改有變的。</p><div class="cs">${FRL.map(x => `<button data-t="fk|${x[0]}" aria-pressed="${x[0] === z.k}">${x[0]}</button>`).join('')}</div><div class="cs">${['今天', '昨天', '前天'].map((t, i) => `<button data-t="fd|${i}" aria-pressed="${i === z.d}">${t}</button>`).join('')}</div><div class="two2 eq"><label class="fl">${u === '桶' ? '幾點煮好' : '幾點退冰'}<input type="time" data-in="t_h" value="${z.h}"></label>${HALF.includes(z.k) ? `<div class="fl">多少<div class="cs" style="margin-top:6px">${[[1, '1 桶'], [.5, '半桶']].map(x => `<button data-t="fs|${x[0]}" aria-pressed="${x[0] === z.s}">${x[1]}</button>`).join('')}</div></div>` : ''}</div><div class="err" id="tErr"></div><button class="cta g" data-t="fa">加${u === '桶' && z.s === .5 ? '半桶' : '一' + u} ${z.k}</button></div>
 <div class="box" style="margin-top:12px"><h3>現在冰箱裡</h3>${FRL.map(([k, u]) => `<div class="frr"><b>${k}</b><span class="cs">${(E[k] || []).map((x, i) => `<button data-t="fx|${k}|${i}" aria-label="拿掉 ${k} ${fT(x.t)}">${x.s === .5 ? '半桶 ' : ''}${fT(x.t)}　×</button>`).join('') || '<em>沒有</em>'}</span></div>`).join('')}<button class="ckb2" data-t="fc">全部清空</button></div>
 <button class="cta" data-t="fo"${busy ? ' disabled' : ''}>${busy ? '存檔中…' : '更新冰箱'}</button><button class="cta g" data-t="fq">不改了</button>`; }
  const X = v.exp, cc = x => x.u === '桶' ? x.waste >= 10000 ? tq(x.waste / 10000, '桶') : f(x.waste) + ' cc' : `${x.waste / x.cap} ${x.u}`;
  return `<div class="box"><h3>冰箱每一桶幾點到期</h3><p class="fine" style="margin:2px 0 4px">${F ? `${esc(F.by || '')} ${when(F.at)} 更新` : '還沒有人填過冰箱。'}</p>${!F ? '' : !X ? '<p class="fine">載入中…</p>' : X.filter(x => x.n).map(x => `<div class="frr"><b>${x.k}<small>${tq(x.n, x.u)}</small></b><span><span class="cs">${x.list.map(y => `<em class="${y.w ? 'w' : ''}">${y.s === .5 ? '半桶 ' : ''}${fT(y.t)} → ${fT(y.e)}</em>`).join('')}</span>${x.waste > 0 ? `<small class="w">${x.same > 1 ? x.same + ' ' + x.u + '一起 ' : ''}${fT(x.first)} 到期，大概還會剩 ${cc(x)}</small><small>${x.u !== '桶' ? `一次不要退冰太多，平常約 ${x.gap} 小時用一${x.u}` : x.same > 1 ? `下次第二桶晚 ${x.gap} 小時以上再開` : '先用這桶'}</small>` : `<small>最快 ${fT(x.first)} 到期，照平常賣得完</small>`}</span></div>`).join('') || '<p class="fine">冰箱是空的。</p>'}</div><button class="cta" data-t="fe">填茶湯時間</button><p class="fine">照每個時段平常賣多少估的，先用最早煮的那桶。505、黑烏龍、青茶當天沒賣完就倒掉，不用記。</p>`;
}
function pageTea() {
  const T = TE, v = T.r && T.r.v, boss = VIEW === '老闆', H = x => asView() + head('留茶湯', x) + '<div class="body">' + (boss ? `<div class="cs tb n2">${STORES.map(s => `<button data-t="s|${s}" aria-pressed="${s === T.s}">${s}</button>`).join('')}</div>` : '');
  if (!v) return H(esc(T.s)) + `<div class="box"><p class="fine" style="margin:0">${!T.r ? '載入中…' : fail(T.r) + '，等一下再打開看看。'}</p></div></div>`;
  const can = v.can, t = teaT(), tabs = can ? [['night', '今晚留'], ['morn', '明早開'], ['fr', '冰箱時間']] : [nowShift() === '早班' ? ['morn', '早上開'] : ['night', '今晚留'], ['fr', '冰箱時間']];
  const top = H(can ? `${esc(T.s)}，你可以改量` : `${esc(T.s)}，量只能看`) + `<div class="cs tb n${tabs.length}">${tabs.map(x => `<button data-t="t|${x[0]}" aria-pressed="${x[0] === t}">${x[1]}</button>`).join('')}</div>`;
  if (t === 'fr') return top + teaFridge(v) + '</div>';
  const m = t === 'morn', d = m && !can ? tAm(v) : v.pm, R = tRows(d, t), ch = R && R.some(x => x[2] && x[3] !== x[4]);
  const note = n => /505|黑烏龍|青茶/.test(n) ? m ? '12 小時茶，賣掉再補' : '12 小時茶，剩的倒掉' : n === '白玉' ? m ? '晚班準備好的那盒' : '準備好一盒給明天開早' : n === '琥珀糖' ? '5 公斤糖加約 1630 水' : '';
  return top + (can ? teaWhy(d, t) : '') + `<div class="box"><h3>${m ? `${can ? '明早' : '早上'} 9:30 開店時冰箱要有` : '今晚 22:30 收店時冰箱要留'}</h3><p class="fine" style="margin:2px 0 6px">${m ? '昨晚留的加早上煮的，總共要有這些。不是要煮多少。' : '留給明天早班的量，不是要煮多少。'}</p>${!R ? `<p>${!m && !d.night_on && !can ? '17:30 公布，還沒到。' : T.calc && !T.calc.v ? TMSG[T.calc.code] || TMSG.busy : '量還在算…'}</p>` : R.map(x => { const c = x[3] !== x[4], q = `<span class="q${x[3] ? '' : ' no'}">${x[3] ? tq(x[3], x[1]) : m ? '不用開' : '不留'}</span>`; return `<div class="tq"><span><b>${x[0]}</b>${c ? `<small class="w">改過，原本 ${x[4] ? tq(x[4], x[1]) : m ? '不用開' : '不留'}</small>` : note(x[0]) ? `<small>${note(x[0])}</small>` : ''}</span>${!can || !x[2] ? q : `<span class="pm"><button data-t="a|${x[0]}|-1" aria-label="${x[0]}減少">−</button>${q}<button data-t="a|${x[0]}|1" aria-label="${x[0]}增加">＋</button></span>`}</div>`; }).join('')}</div>
 ${R && tLast(R) ? `<p class="fine">${tLast(R).replace('紅框的是改過的量', '只改這一次')}</p>` : ''}${can && R ? `${ch ? '<button class="cta g" data-t="z">全部改回算出來的</button>' : ''}${m ? `<button class="cta" data-t="p"${d.morn_on ? ' disabled' : ''}>${d.morn_on ? '已經公布了' : '看完了，公布給早班'}</button><p class="fine">沒按也會在 23:30 自己公布。半夜再改，早班看到的也會跟著變。</p>` : `<p class="fine">${d.night_on ? '17:30 已經公布給晚班。' : '17:30 會公布給晚班。'}現在改，晚班首頁馬上會變，改過的會框紅色。</p>`}` : ''}${m ? '<p class="fine">調飲機裡的量已經扣掉了。</p>' : ''}${can ? `<p class="fine">${TRIAL}</p>` : ''}</div>`;
}
const teaKeep = (k, v) => { if (TE && k === 'h') TE.f.h = v; };
// 加減：先顯示，停手 0.6 秒再存
const TQ = {};
function teaSave(part, item) {
  const T = TE, d = T.r.v.pm, K = part + item; clearTimeout(TQ[K]);
  TQ[K] = setTimeout(() => { delete TQ[K]; const a = d.adj[part][item]; rpc('tea_adjust', { p_token: ME.token, p_store: T.s, p_day: d.day, p_part: part, p_item: item, p_v: a.v === d[part][item] ? null : a.v }).then(r => { D.at = 0; if (T === TE && !Object.keys(TQ).length) { T.r.v.pm = r; if (PAGE === 'tea') { keep(); draw(1); } } }, e => { toast(tErr(e)); if (T === TE) loadTea(); }); }, 600);
}
function teaClick(c, b) {
  const [a, x, y] = c.split('|'), T = TE, v = T.r && T.r.v, z = T.f, view = isOwner() && VIEW !== '老闆';
  if (a === 's') { TE = freshTE(); TE.s = x; TE.t = T.t; draw(1); return loadTea(); }
  if (a === 't') { T.t = x; T.e = null; draw(); return scrollTo(0, 0); }
  if (a === 'fe') { T.e = Object.fromEntries(FRL.map(([k]) => [k, ((v.fridge && v.fridge.b[k]) || []).slice()])); z.h = z.h || fT(Date.now()).slice(-5); draw(); return scrollTo(0, 0); }
  if (a === 'fq') { T.e = null; return draw(1); }
  if (a === 'fk') { z.k = x; z.s = 1; return draw(1); } if (a === 'fd') { z.d = +x; return draw(1); } if (a === 'fs') { z.s = +x; return draw(1); }
  if (a === 'fx') { T.e[x].splice(+y, 1); return draw(1); }
  if (a === 'fc') { if (confirm('冰箱全部清空？還沒按「更新冰箱」以前，按「不改了」可以還原。')) FRL.forEach(([k]) => { T.e[k] = []; }); return draw(1); }
  if (a === 'fa') { const t = z.h && Date.parse(addDaysYmd(today(), -z.d) + 'T' + z.h + ':00+08:00'), m = !t ? '請選幾點' : t > Date.now() + 6e4 ? TMSG.future : ''; if (m) { $('tErr').textContent = m; return; } T.e[z.k].push({ t, s: z.s }); T.e[z.k].sort((p, q) => p.t - q.t); draw(1); return toast(`加好了：${z.k} ${fT(t)}`); }
  if (view) return toast(TMSG.owner_view);
  if (a === 'fo') { busy = true; draw(1); return rpc('fridge_save', { p_token: ME.token, p_store: T.s, p_b: T.e }).then(r => { busy = false; T.e = null; v.fridge = r.fridge; v.fr = r.fr; v.exp = undefined; if (D.tea) D.tea.fr = r.fr; D.at = 0; draw(); scrollTo(0, 0); toast('冰箱更新好了'); calc({ op: 'tea', store: T.s }).then(q => { if (T === TE && q.v) { T.r = q; if (PAGE === 'tea') draw(1); } }); }, e => { busy = false; draw(1); const q = $('tErr'); if (q) q.textContent = tErr(e); }); }
  const d = v.pm, k = teaT();
  if (a === 'a') { const R = tRows(d, k).find(r => r[0] === x), g = R[1] === 'g'; let n = Math.max(0, R[3] + y * R[2]); if (g) n = Math.min(2000, n < 1000 ? (y > 0 ? 1000 : 0) : n); d.adj = d.adj || {}; (d.adj[k] = d.adj[k] || {})[x] = { v: n, by: ME.name, at: new Date().toISOString() }; draw(1); return teaSave(k, x); }
  b.disabled = true;
  if (a === 'z') return rpc('tea_reset', { p_token: ME.token, p_store: T.s, p_day: d.day, p_part: k }).then(r => { v.pm = r; D.at = 0; draw(1); toast('改回算出來的量了'); }, e => { toast(tErr(e)); loadTea(); });
  if (a === 'p') return rpc('tea_publish', { p_token: ME.token, p_store: T.s, p_day: d.day }).then(r => { v.pm = r; D.at = 0; draw(1); toast('公布了，明天早班打開首頁就看到「早上開」'); }, e => { toast(tErr(e)); draw(1); });
}
