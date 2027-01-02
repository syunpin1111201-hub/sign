// 店裡每天要填的：營收報表、清潔表、報廢、入庫，還有老闆看兩間店填了什麼。共用的小工具在 home.js
// 誰能填、能填哪一天都由資料庫決定。清潔項目、報廢品項放資料庫。一天從凌晨 5 點算
'use strict';
const TRIAL = '先試用。正式換過來之前，店裡還是在舊版填。';
const SHF = ['早班', '晚班'], CK = ['每日', '週清', '月清'], WHY = ['煮錯', '打翻', '過期', '其他'];
const RF = { 早班: [['sales', '銷售總額'], ['disc', '總折扣讓'], ['uber', 'UberEats'], ['panda', 'Foodpanda'], ['lp', 'LINE Pay'], ['web', '線上點'], ['exp', '門市支出'], ['note', '支出備註'], ['cash', '實際現有現金'], ['cups', '銷售杯數'], ['inv', '作廢發票張數']],
  晚班: [['sales', '銷售總額'], ['disc', '總折扣讓'], ['uber', 'UberEats'], ['panda', 'Foodpanda'], ['lp', 'LINE Pay'], ['web', '線上點'], ['exp', '門市支出'], ['note', '支出備註'], ['cash', '實際現有現金'], ['pm_rev', '晚班營業額'], ['pm_cups', '晚班杯數'], ['inv', '作廢發票張數']] };
const JMSG = { owner_view: '你在看他們的畫面，沒有存', forbidden: '登入過期，或這件事只有店裡幹部能做', changed: '剛剛有人先送出了，已經換成最新的，請看一下再送', sales_required: '銷售總額要填', note_required: '有門市支出，支出備註要寫買了什麼', number_invalid: '只能填整數', date_invalid: '過了那天，不能再改', not_done: '這一項還沒有人做，不能驗收', reason_invalid: '要選原因', pm_missing: '這天還沒有晚班報表', item_invalid: '這一項已經停用，請重新打開', shift_invalid: '請選早班或晚班' };
const jErr = e => JMSG[e.code] || (e.pg === 'PGRST202' ? '這個功能還沒接好，沒有存' : '沒有存到，網路不穩，再按一次就好');
const hour = () => new Date(Date.now() + 8 * 36e5).getUTCHours(), at = t => when(t).slice(5), sgn = n => (n > 0 ? '+' : '') + f(n);
const num = v => { const s = String(v == null ? '' : v).replace(/[,，\s]/g, '').replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 65248)); return s === '' ? null : /^-?\d{1,8}$/.test(s) ? +s : NaN; };
const nowShift = () => { const r = ((SH.me || {})[today().slice(0, 7)] || {}).v, w = r && r.filter(x => x.date === today()).map(x => parseT(x.time)).filter(Boolean); return w && w.length === 1 ? SHF[w[0].a >= 14 ? 1 : 0] : hour() >= 5 && hour() < 17 ? '早班' : '晚班'; };
const freshJB = () => ({ s: '', r: null, sh: '', k: '每日', ago: 0, rv: {}, wq: {}, w: { i: '', n: '', r: '', t: '' }, wx: [], wkey: newKey(), dd: '', dp: {}, q: Promise.resolve(), pend: 0 });
let JB = null, BD = null;
const jst = (d, k) => { const M = { 每日: d, 週清: addDaysYmd(d, -((dow(d) + 6) % 7)), 月清: d.slice(0, 8) + '01' }; return M[k]; };
const jPrev = k => { const d = JB.r.v.today; return k === '每日' ? addDaysYmd(d, -1) : k === '週清' ? addDaysYmd(jst(d, k), -7) : addMonths(d.slice(0, 7), -1) + '-01'; };
const jPer = k => JB.ago ? jPrev(k) : jst(JB.r.v.today, k), jDay = () => JB.ago ? addDaysYmd(JB.r.v.today, -1) : JB.r.v.today;
const isLead = () => VIEW === '幹部';
const loadJob = () => { const B = JB, s = B.s; return call('job_load', { p_store: s }).then(r => { if (B !== JB || B.pend) return; if (/^j/.test(PAGE) && PAGE !== 'jboss') keep(); B.r = r; Object.keys(B.rv).forEach(k => { if (!B.rv[k].dirty) delete B.rv[k]; }); if (r.v) { const p = r.v.pend || []; if (!p.some(x => x.day === B.dd)) B.dd = p.length ? p[0].day : ''; } if (/^job$|^j(cln|rev|was|dep)$/.test(PAGE)) draw(1); }); };
function openJob() { const s = myStore(); if (!JB || JB.s !== s) { JB = freshJB(); JB.s = s; } JB.sh = JB.sh || nowShift(); JB.ago = 0; if (!JB.r || !JB.r.v) JB.r = null; loadJob(); }
const jTab = (L, cur, k) => `<div class="cs tb n${L.length}">${L.map(([v, t]) => `<button data-j="${k}|${v}" aria-pressed="${v === cur}">${t || v}</button>`).join('')}</div>`;
const jHead = (t, x) => asView() + head(t, x, PAGE === 'job' ? 'home' : 'job');
const jWait = t => { const r = JB && JB.r; return r && r.v ? '' : jHead(t, esc(myStore())) + `<div class="body"><div class="box"><p class="fine" style="margin:0">${!r ? '載入中…' : r.no ? '登入過期了，請重新登入。' : r.soon ? '還沒接，先用舊版。' : '沒讀到，等一下再打開看看。'}</p></div></div>`; };
const jRow = (i, c, t, x, pl, go, red) => row(i, c, t, x, pl, '', red).replace('data-go=""', `data-j="go|${go}"`);

// 一份清單裡有幾項做了。m：那一期的打勾
const jItems = (k, sh) => { const v = JB.r.v, p = jPer(k), M = {}; v.marks.forEach(m => { if (m.p === p) (M[m.i] = M[m.i] || []).push(m); }); const C = {}; v.checks.forEach(c => { if (c.k === k && c.p === p && c.i) C[c.i] = c.n; }); return v.items.filter(x => x.k === k && (!sh || x.s === sh)).map(x => ({ ...x, m: M[x.i] || [], c: C[x.i] })); };
const jDone = L => L.filter(x => x.m.length).length, jVer = sh => { const p = jPer('每日'), c = JB.r.v.checks.find(x => x.k === '每日' && x.p === p && x.s === sh); return c && c.n; };
const jRevOf = (sh, d) => JB.r.v.rev.find(x => x.shift === sh && x.day === (d || jDay()));

// ---------- 今天要填的 / 核對 ----------
function pageJob() {
  const t = isLead() ? '核對' : '今天要填的', w = jWait(t); if (w) return w;
  JB.ago = 0; const v = JB.r.v, mine = nowShift(), lead = isLead(), ws = v.waste.filter(x => x.day === v.today);
  const sec = sh => { const L = jItems('每日', sh), n = jDone(L), ok = jVer(sh), r = jRevOf(sh), left = L.length - n;
    return jRow('broom', 'blue', '每日清潔', left ? `還有 ${left} 項沒做` : lead ? ok ? esc(ok) + ' 驗收過了' : '都做完了，等你驗收' : '都做完了', `${n}／${L.length}`, `jcln|${sh}|每日`, lead && !left && !ok) +
      (sh === '晚班' ? jRow('trash', 'red', '報廢登記', '收班前登記今天倒掉的', ws.length ? ws.length + ' 筆' : '還沒', 'jwas') : '') +
      (x => jRow('clock', 'brown', '填茶湯時間', x ? `${esc(x.by || '')} ${at(x.at)} 填的` : sh === '早班' ? '15:00 前，看桶子上貼的時間' : '23:30 前，下班回拍時填', x ? '填好了' : '還沒', 'fridge'))((D.tea && D.tea.fr || {})[sh]) +
      jRow('coin', 'tea', sh + '營收報表', r ? `${esc(r.who || '')} ${at(r.at)} 填的` : sh === '早班' ? '早班交班算完錢填' : '收班算完錢填', r ? '填好了' : '還沒', `jrev|${sh}`); };
  const wk = sh => CK.slice(1).map(k => { const L = jItems(k, sh), wait = L.filter(x => x.m.length && !x.c).length; return jRow('broom', k === '週清' ? 'sky' : 'yam', (lead ? sh : '') + k, lead && wait ? wait + ' 項等你驗收' : k === '週清' ? `${md(jPer(k))}–${md(addDaysYmd(jPer(k), 6))}，星期一到星期日` : '這個月做完就好', `${jDone(L)}／${L.length}`, `jcln|${sh}|${k}`, lead && wait > 0); }).join('');
  return jHead(t, `${esc(v.store)}・${md(v.today)}（${WD[dow(v.today)]}）${lead ? '' : '・' + mine}`) + `<div class="body">${(lead ? SHF : [mine]).map(sh => `<div class="sec"><h2>${sh}</h2><span>${lead && sh === '晚班' ? '收班才填' : ''}</span></div><div class="list">${sec(sh)}</div>`).join('')}
 <div class="sec"><h2>這週、這個月</h2></div><div class="list">${lead ? SHF.map(wk).join('') : wk(mine)}</div>
 ${lead ? `<div class="sec"><h2>入庫</h2></div><div class="list">${jRow('safe', 'blue', '入庫回報', '晚班報表的錢點過再送', v.pend.length ? v.pend.length + ' 天' : '都入庫了', 'jdep', v.pend.length > 1)}</div>` : ''}
 <p class="fine">早上 5 點以前算前一天。${TRIAL}</p></div>`;
}

// ---------- 清潔表 ----------
function pageJCln() {
  const w = jWait('清潔表'); if (w) return w;
  const { sh, k } = JB, v = JB.r.v, L = jItems(k, sh), lead = isLead(), old = JB.ago && k !== '每日', ver = k === '每日' && jVer(sh), left = L.length - jDone(L);
  const pn = k === '每日' ? [md(v.today) + ' 今天', md(addDaysYmd(v.today, -1)) + ' 昨天'] : k === '週清' ? ['這週', '上週'] : ['這個月', '上個月'];
  return jHead('清潔表', `${esc(v.store)}・打勾就是寫你的名字：${esc(v.me)}`) + `<div class="body">${jTab(SHF.map(x => [x]), sh, 'sh')}${jTab(CK.map(x => { const q = jItems(x, sh); return [x, `${x} ${jDone(q)}／${q.length}`]; }), k, 'k')}
 <div class="cs" style="margin:0 0 12px">${pn.map((t, i) => `<button data-j="ago|${i}" aria-pressed="${JB.ago === i}">${t}</button>`).join('')}</div>
 <p class="fine" style="margin:0 2px 10px">${old ? `上${k === '週清' ? '週' : '個月'}的不能再打勾${lead ? '，可以補驗收' : ''}。` : '做完點一下，再點一下取消。兩個人一起做就兩個人都點。'}</p>
 <div class="list">${L.map(x => `<div class="row cl"><button class="tp" data-j="tick|${x.i}" aria-pressed="${x.m.length > 0}"${old ? ' disabled' : ''}><span class="bx">${ic('tick')}</span><span><b>${esc(x.n)}</b><small>${x.m.length ? `${k === '每日' ? '' : md(x.m[0].d) + '　'}${x.m.map(m => esc(m.n)).join('、')}${x.c ? `・${esc(x.c)} 驗收` : ''}` : esc(x.t || '')}</small></span></button>${lead && k !== '每日' && x.m.length ? `<button class="vf" data-j="vf|${x.i}" aria-pressed="${!!x.c}">${x.c ? '驗收過' : '驗收'}</button>` : ''}</div>`).join('') || '<p class="ld">這一班沒有項目</p>'}</div>
 ${k === '每日' ? `<div class="sec"><h2>${sh}主管驗收</h2></div><div class="box">${ver ? `<div class="okd" style="margin:0">${ic('check')}<span>${esc(ver)} 驗收過了</span></div>` : `<p style="margin:0">還沒驗收${left ? `，還有 ${left} 項沒做` : ''}。</p>`}${lead ? `<button class="cta${ver ? ' g' : ''}" data-j="vd">${ver ? '取消驗收' : '驗收完成'}</button>` : ''}</div>` : ''}</div>`;
}

// ---------- 營收報表 ----------
const jCalc = x => { const g = k => num(x[k]) || 0, a = g('sales') - g('disc'), b = a - g('uber') - g('panda') - g('lp') - g('web') - g('exp'); return [a, b, g('cash') - b]; };
const rvKey = () => jDay() + JB.sh, rvVal = () => JB.rv[rvKey()] || (JB.rv[rvKey()] = (r => r ? { ver: r.ver, ...Object.fromEntries(RF[JB.sh].map(([k]) => [k, k === 'note' ? r.note || '' : r[k] == null ? '' : f(r[k])])) } : { ver: 0 })(jRevOf(JB.sh)));
const jTot = t => `<div><span>營業額</span><b>${f(t[0])}</b></div><div><span>應有現金</span><b>${f(t[1])}</b></div><div><span>短溢</span><b${t[2] ? ' class="w"' : ''}>${sgn(t[2])}</b></div>`;
function pageJRev() {
  const w = jWait('營收報表'); if (w) return w;
  const { sh } = JB, v = JB.r.v, x = rvVal(), r = jRevOf(sh), t = ['今天', '昨天'];
  return jHead('營收報表', `${esc(v.store)}・填表人：${esc(v.me)}`) + `<div class="body">${jTab(SHF.map(s => [s, s + '報表' + (jRevOf(s) ? ' ✓' : '')]), sh, 'sh')}<div class="cs" style="margin:0 0 12px">${t.map((y, i) => `<button data-j="ago|${i}" aria-pressed="${i === JB.ago}">${y} ${md(addDaysYmd(v.today, -i))}</button>`).join('')}</div>
 <div class="box">${r ? `<p class="fine" style="margin:0 0 8px">${esc(r.who || '')} ${at(r.at)} 填過了，改了再送出會蓋掉。</p>` : ''}${sh === '晚班' ? '<p class="fine" style="margin:0 0 8px">晚班報表填全天的數字，只有「晚班營業額」「晚班杯數」填晚班自己的。</p>' : ''}${RF[sh].map(([k, n]) => k === 'note' ? `<label class="fl" style="margin:8px 0">支出備註 <em>有門市支出一定要寫</em><input data-in="j_r_note" maxlength="500" placeholder="例：牛奶 1,230、垃圾袋 718" value="${esc(x.note || '')}"></label>` : `<label class="rv"><span>${n}</span><input data-in="j_r_${k}" inputmode="numeric" autocomplete="off" value="${esc(x[k] || '')}"></label>`).join('')}<div class="tt" id="jTot">${jTot(jCalc(x))}</div></div><div class="err" id="jErr"></div><button class="cta" data-j="rs"${busy ? ' disabled' : ''}>${busy ? '送出中…' : r ? '修改送出' : '送出'}</button></div>`;
}
function sendRev() {
  const v = rvVal(), p = {}; let bad = '';
  RF[JB.sh].forEach(([k, n]) => { if (k === 'note') { p.note = (v.note || '').trim(); return; } const x = num(v[k]); if (Number.isNaN(x)) bad = bad || n + '只能填整數'; p[k] = x; });
  bad = bad || (!(p.sales > 0) ? JMSG.sales_required : p.exp > 0 && !p.note ? JMSG.note_required : '');
  if (bad) { $('jErr').textContent = bad; return; }
  busy = true; draw(1); const K = rvKey(), day = jDay(), sh = JB.sh, B = JB;
  rpc('rev_save', { p_token: ME.token, p_store: B.s, p_day: day, p_shift: sh, p_ver: v.ver, p }).then(r => { busy = false; const R = B.r.v.rev, i = R.findIndex(x => x.day === r.day && x.shift === r.shift); if (i < 0) R.push(r); else R[i] = r; delete B.rv[K]; D.at = 0; draw(1); toast(r.diff ? `送出了。現金${r.diff > 0 ? '多' : '少'} ${f(Math.abs(r.diff))}，再點一次錢。` : '送出了，現金剛好。'); loadJob(); },
    e => { busy = false; if (e.code === 'changed') { if (B.rv[K]) B.rv[K].dirty = 0; loadJob(); } draw(1); const z = $('jErr'); if (z) z.textContent = jErr(e); });
}

// ---------- 報廢 ----------
const wi = i => JB.r.v.wi.find(x => String(x.i) === String(i)) || {};
function pageJWas() {
  const w = jWait('報廢登記'); if (w) return w;
  const v = JB.r.v, z = JB.w, d = jDay(), L = v.waste.filter(x => x.day === d);
  return jHead('報廢登記', `${esc(v.store)}・${md(d)}（${WD[dow(d)]}）`) + `<div class="body"><div class="cs" style="margin:0 0 12px">${['今天', '昨天'].map((y, i) => `<button data-j="ago|${i}" aria-pressed="${i === JB.ago}">${y} ${md(addDaysYmd(v.today, -i))}</button>`).join('')}</div>
 <div class="box"><h3>${JB.ago ? '昨天' : '今天'}沒賣完的</h3><p class="fine" style="margin:2px 0 6px">填實際倒掉的量，沒倒就空白。</p>${v.wi.filter(x => x.d).map(x => `<div class="rv q"><span>${esc(x.n)}<small>${esc(x.h || '')}</small></span><input data-in="j_q_${x.i}" inputmode="numeric" autocomplete="off" aria-label="${esc(x.n)}報廢多少" value="${esc(JB.wq[x.i] || '')}"><span>${esc(x.u)}</span>${x.b ? `<button data-j="w1|${x.i}">＋1 桶</button>` : ''}</div>`).join('')}</div>
 <div class="box" style="margin-top:12px"><h3>其他報廢</h3><p class="fine" style="margin:2px 0 8px">煮錯、打翻、過期</p><div class="two2" style="grid-template-columns:minmax(0,1fr) 110px"><select class="rw" data-in="j_w_i" aria-label="哪一樣"><option value="">選哪一樣</option>${v.wi.map(x => `<option value="${x.i}"${String(x.i) === z.i ? ' selected' : ''}>${esc(x.n)}（${esc(x.u)}）</option>`).join('')}</select><input class="rw" data-in="j_w_n" inputmode="numeric" autocomplete="off" placeholder="多少" aria-label="多少" value="${esc(z.n)}"></div><div class="cs">${WHY.map(y => `<button data-j="wr|${y}" aria-pressed="${z.r === y}">${y}</button>`).join('')}</div><input class="rw" style="margin-top:8px" data-in="j_w_t" maxlength="200" placeholder="備註，例：茶包放錯" aria-label="備註" value="${esc(z.t)}"><button class="cta g" data-j="wa">加入</button>${JB.wx.map((y, i) => `<div class="ln"><span>${esc(wi(y.i).n)} ${f(y.q)} ${esc(wi(y.i).u)}・${y.r}${y.t ? '・' + esc(y.t) : ''}</span><button class="ckb2" data-j="wd|${i}" style="margin:-10px 0">刪掉</button></div>`).join('')}</div>
 <div class="err" id="jErr"></div><button class="cta" data-j="ws"${busy ? ' disabled' : ''}>${busy ? '送出中…' : '送出報廢'}</button>
 ${L.length ? `<div class="sec"><h2>${JB.ago ? '昨天' : '今天'}已登記</h2><span>早晚班都可以加</span></div><div class="box">${L.map(y => `<div class="ln"><span>${esc(wi(y.i).n || '')} ${f(y.q)} ${esc(wi(y.i).u || '')}・${y.r}${y.t ? '・' + esc(y.t) : ''}<small class="tm">${at(y.at)}</small></span>${y.can ? `<button class="ckb2" data-j="wv|${y.id}" style="margin:-6px 0">拿掉</button>` : ''}</div>`).join('')}</div>` : ''}</div>`;
}
function wAdd() {   // 「其他報廢」那一格加進清單
  const z = JB.w, n = num(z.n), m = !z.i ? '先選哪一樣' : !(n > 0) ? '數量要填整數' : !z.r ? '選一個原因：煮錯、打翻、過期、其他' : '';
  if (m) { $('jErr').textContent = ''; toast(m); return 0; } JB.wx.push({ i: +z.i, q: n, r: z.r, t: z.t.trim() }); JB.w = { i: '', n: '', r: '', t: '' }; return 1;
}
function sendWas() {
  const z = JB.w; if (z.i && z.n && !wAdd()) return;
  let bad = ''; const R = Object.keys(JB.wq).map(i => { const q = num(JB.wq[i]); if (Number.isNaN(q) || q < 0) bad = bad || wi(i).n + '只能填整數'; return { i: +i, q, r: '沒賣完' }; }).filter(x => x.q > 0).concat(JB.wx);
  bad = bad || (!R.length ? '還沒填數量，沒有要登記的' : ''); if (bad) { draw(1); $('jErr').textContent = bad; return; }
  busy = true; draw(1); const B = JB;
  rpc('waste_add', { p_token: ME.token, p_store: B.s, p_day: jDay(), p_key: B.wkey, p_rows: R }).then(n => { busy = false; B.wq = {}; B.wx = []; B.wkey = newKey(); D.at = 0; draw(1); toast(`登記好 ${n} 筆`); loadJob(); }, e => { busy = false; draw(1); const z = $('jErr'); if (z) z.textContent = jErr(e); });
}

// ---------- 入庫 ----------
function pageJDep() {
  const w = jWait('入庫回報'); if (w) return w;
  const v = JB.r.v, P = v.pend || [], x = P.find(y => y.day === JB.dd), z = JB.dp[JB.dd] || (JB.dp[JB.dd] = { re: '', mail: '無', note: '' });
  return jHead('入庫回報', `${esc(v.store)}・點過的錢要跟晚班報表一樣`) + `<div class="body"><div class="sec"><h2>還沒入庫</h2><span>${P.length ? P.length + ' 天' : ''}</span></div>${P.length ? `<div class="cs" style="margin:0 0 12px">${P.map(y => `<button data-j="dd|${y.day}" aria-pressed="${y.day === JB.dd}">${md(y.day)}（${WD[dow(y.day)]}）　${money(y.cash)}</button>`).join('')}</div>` : '<div class="box"><p style="margin:0">最近兩週的都入庫了。</p><p class="fine">晚班報表送出之後，這裡才會出現。</p></div>'}
 ${x ? `<div class="box"><p class="fine" style="margin:0 0 4px">從晚班報表帶過來，不用打</p>${[['關帳金額（應有現金）', money(x.should)], ['關帳短溢', sgn(x.diff)], ['員工實際現金', money(x.cash)], ['關帳人員', esc(x.who || '')], ['當日杯數', f((x.am_cups || 0) + (x.pm_cups || 0))]].map(y => `<div class="ln"><span>${y[0]}</span><b>${y[1]}</b></div>`).join('')}<label class="rv" style="margin-top:8px"><span>復點金額，你點的</span><input data-in="j_d_re" inputmode="numeric" autocomplete="off" value="${esc(z.re)}"></label><label class="fl">信件<input data-in="j_d_mail" maxlength="100" value="${esc(z.mail)}"></label><label class="fl">備註 <em>沒有就空白</em><input data-in="j_d_note" maxlength="500" value="${esc(z.note)}"></label></div><div class="err" id="jErr"></div><button class="cta" data-j="ds"${busy ? ' disabled' : ''}>${busy ? '送出中…' : '送出入庫'}</button>` : ''}
 ${v.done && v.done.length ? `<div class="sec"><h2>最近入庫的</h2></div><div class="box">${v.done.map(y => `<div class="ln"><span>${md(y.day)}（${WD[dow(y.day)]}）${esc(y.who || '')}${y.note ? '・' + esc(y.note) : ''}</span><b${y.recount !== y.cash ? ' style="color:var(--red)"' : ''}>${money(y.recount)}</b></div>`).join('')}</div>` : ''}</div>`;
}
function sendDep(sure, over) {
  const B = JB, x = B.r.v.pend.find(y => y.day === B.dd), z = B.dp[B.dd], n = num(z.re);
  if (n === null || Number.isNaN(n) || n < 0) { $('jErr').textContent = '復點金額要填數字'; return; }
  if (!sure && n !== x.cash) { if (!confirm(`員工實際現金是 ${f(x.cash)}，你點的是 ${f(n)}，差 ${sgn(n - x.cash)}。\n確定點了兩次都是這個金額？`)) return; sure = true; }
  busy = true; draw(1);
  rpc('dep_save', { p_token: ME.token, p_store: B.s, p_day: x.day, p_recount: n, p_mail: z.mail, p_note: z.note, p_sure: !!sure, p_over: !!over }).then(() => { busy = false; delete B.dp[x.day]; B.r.v.pend = B.r.v.pend.filter(y => y !== x); B.dd = (B.r.v.pend[0] || {}).day || ''; D.at = 0; draw(1); toast(`${md(x.day)} 入庫好了`); loadJob(); },
    e => { busy = false; draw(1); if (e.code === 'dup') { if (confirm('這天已經有人入庫過了，要蓋掉嗎？')) return sendDep(sure, true); return loadJob(); } const q = $('jErr'); if (q) q.textContent = e.code === 'recount' ? '晚班報表剛剛改過，請重新看一下金額' : jErr(e); if (e.code === 'recount') loadJob(); });
}

// ---------- 老闆：兩間店填了什麼 ----------
const freshBD = () => ({ d: '', r: null, p: '營收報表', sh: '晚班', c: null });
const loadBD = () => { const B = BD, d = B.d || null; return call('job_board', { p_day: d }).then(r => { if (B !== BD || (B.d || null) !== d) return; B.r = r; if (r.v && !B.d) B.d = r.v.day; if (PAGE === 'jboss') draw(1); if (r.v && B.p === '清潔表') loadCnt(); }); };
const loadCnt = () => { const B = BD, m = B.d.slice(0, 7); if (B.c && B.c.m === m) return; Promise.all(STORES.map(s => call('clean_count', { p_store: s, p_month: m }))).then(R => { if (B !== BD) return; B.c = { m, R }; if (PAGE === 'jboss') draw(1); }); };
const pc = (a, b) => (a || 0) + '／' + (b || 0);
function pageJBoss() {
  const r = BD && BD.r, H = head('兩店填的內容', BD && r && r.v ? `${md(BD.d)}（${WD[dow(BD.d)]}），你這邊只看不改` : '你這邊只看不改'); if (!r || !r.v) return H + `<div class="body"><div class="box"><p class="fine" style="margin:0">${!r ? '載入中…' : r.soon ? '還沒接，先看舊版。' : '沒讀到，等一下再打開看看。'}</p></div></div>`;
  const S = r.v.stores, sh = BD.sh, no = '<span class="w">還沒</span>', th = '<thead><tr><th></th><th>熱河</th><th>鳳山中山</th></tr></thead>', td = (t, g) => `<tr><td>${t}</td>${STORES.map(s => `<td>${g(S[s], s)}</td>`).join('')}</tr>`, x = s => s.rev[sh];
  const P = { 營收報表: () => jTab(SHF.map(s => [s, s === '晚班' ? '晚班（全天）' : s]), sh, 'bsh') + `<div class="box"><table class="num">${th}<tbody>${td('填的人', s => x(s) ? esc(x(s).who || '') : no)}${RF[sh].filter(k => k[0] !== 'note').map(([k, n]) => td(n, s => x(s) ? /cups|inv/.test(k) ? f(x(s)[k]) : money(x(s)[k]) : '')).join('')}${td('<b>營業額</b>', s => x(s) ? `<b>${money(x(s).rev)}</b>` : '')}${td('<b>應有現金</b>', s => x(s) ? `<b>${money(x(s).should)}</b>` : '')}${td('<b>短溢</b>', s => x(s) ? x(s).diff ? `<span class="w">${sgn(x(s).diff)}</span>` : '<b>0</b>' : '')}${td('支出買了什麼', s => x(s) ? esc(x(s).note || '') : '')}</tbody></table></div>
   <div class="sec"><h2>最近 7 天營業額</h2><span>照晚班報表</span></div><div class="box"><table class="num">${th}<tbody>${S[STORES[0]].week.map((w, i) => td(`${md(w.d)}（${WD[dow(w.d)]}）`, s => s.week[i].v == null ? '<span class="nd">—</span>' : money(s.week[i].v))).reverse().join('')}</tbody></table></div>`,
    清潔表: () => { const c = s => s.sum.clean || {}; return `<div class="box"><table class="num">${th}<tbody>${SHF.map(h => td(h + '每日', s => pc(...(c(s)[h] || []))) + td(h + '驗收', s => s.sum.check[h] ? esc(s.sum.check[h]) : no)).join('')}${CK.slice(1).map(k => td(k, s => pc(s.per[k].n, s.per[k].t)) + td(k + '還沒驗收', s => s.per[k].n - s.per[k].c + ' 項')).join('')}</tbody></table></div>${STORES.map(s => `<div class="sec"><h2>${s}還沒做的</h2><span>每日</span></div><div class="box">${SHF.map(h => { const L = S[s].undone.filter(u => u.s === h); return L.length ? `<b>${h} ${L.length} 項</b><p class="fine" style="margin:2px 0 8px">${L.map(u => esc(u.n)).join('、')}</p>` : ''; }).join('') || '都做完了。'}</div>`).join('')}
   <div class="sec"><h2>${+BD.d.slice(5, 7)} 月誰做了幾項</h2></div>${!BD.c || BD.c.m !== BD.d.slice(0, 7) ? '<div class="box"><p class="fine" style="margin:0">載入中…</p></div>' : STORES.map((s, i) => `<div class="box" style="margin-bottom:12px"><b>${s}</b>${(BD.c.R[i].v || []).length ? `<table class="num"><thead><tr><th></th><th>每日</th><th>週清</th><th>月清</th><th>共</th></tr></thead><tbody>${BD.c.R[i].v.map(p => `<tr><td>${esc(p.n)}</td><td>${p.d}</td><td>${p.k}</td><td>${p.m}</td><td><b>${p.t}</b></td></tr>`).join('')}</tbody></table>` : `<p class="fine" style="margin:4px 0 0">${BD.c.R[i].v ? '這個月還沒有人打勾。' : '沒讀到。'}</p>`}</div>`).join('')}`; },
    報廢: () => STORES.map(s => `<div class="sec"><h2>${s}</h2><span>${+BD.d.slice(5, 7)} 月煮錯 ${S[s].wrong} 次</span></div><div class="box">${S[s].waste.length ? S[s].waste.map(y => `<div class="ln"><span>${esc(y.n)} ${f(y.q)} ${esc(y.u)}・${y.r}${y.t ? '・' + esc(y.t) : ''}</span><span>${at(y.at).slice(6)}</span></div>`).join('') : '還沒登記。'}</div>`).join('') + '<p class="fine">登記的人不一定是煮錯的人，所以這裡不寫名字。</p>',
    入庫: () => STORES.map(s => `<div class="sec"><h2>${s}</h2><span>${S[s].pend.length ? `還有 ${S[s].pend.length} 天沒入庫` : ''}</span></div><div class="box">${S[s].pend.map(y => `<div class="ln"><span>${md(y.day)}（${WD[dow(y.day)]}）還沒入庫</span><b style="color:var(--red)">${money(y.cash)}</b></div>`).join('')}${S[s].dep.map(y => `<div class="ln"><span>${md(y.day)}（${WD[dow(y.day)]}）${esc(y.who || '')}${y.recount !== y.cash ? `・跟晚班差 ${sgn(y.recount - y.cash)}` : ''}${y.note ? '・' + esc(y.note) : ''}</span><b>${money(y.recount)}</b></div>`).join('')}${S[s].pend.length + S[s].dep.length ? '' : '還沒有入庫紀錄。'}</div>`).join('') };
  return H + `<div class="body"><div class="cs" style="margin:0 0 12px"><button data-j="bd|-1">‹ 前一天</button><button data-j="bd|1"${BD.d >= r.v.today ? ' disabled' : ''}>後一天 ›</button></div>${jTab(Object.keys(P).map(k => [k]), BD.p, 'bp')}${P[BD.p]()}<p class="fine">員工還在舊版填，這裡只有在新版填的。正式的先看舊版。</p></div>`;
}

// ---------- 按鈕 ----------
function jobKeep(k, v) {
  if (!JB) return; const [a, b] = [k[0], k.slice(2)];
  if (a === 'r') { const x = rvVal(); if ((x[b] || '') !== v) { x[b] = v; x.dirty = 1; } } else if (a === 'q') { if (v.trim()) JB.wq[b] = v; else delete JB.wq[b]; } else if (a === 'w') JB.w[b] = v; else if (a === 'd' && JB.dp[JB.dd]) JB.dp[JB.dd][b] = v;
  const t = $('jTot'); if (a === 'r' && t) t.innerHTML = jTot(jCalc(rvVal()));
}
// 打勾、驗收：先顯示，照順序送；沒存到就重新讀
function jSend(fn, a) {
  const B = JB; B.pend++; draw(1);
  B.q = B.q.then(() => rpc(fn, { p_token: ME.token, ...a })).then(() => { B.pend--; D.at = 0; }, e => { B.pend--; toast(jErr(e)); if (!B.pend) loadJob(); else B.bad = 1; }).then(() => { if (!B.pend && B.bad) { B.bad = 0; loadJob(); } });
}
function jobClick(c, b) {
  const [a, x, y] = c.split('|'), v = JB && JB.r && JB.r.v, view = isOwner() && !/^b/.test(a);
  if (c === 'go|fridge') { NEXT = 'fr'; return go('tea'); }
  if (a === 'go') { const P = c.split('|'); if (P[2]) JB.sh = P[2]; JB.k = P[3] || '每日'; return go(P[1]); }
  if (a === 'bd') { const B = BD; B.d = addDaysYmd(B.d, +x); b.disabled = true; return loadBD(); }
  if (a === 'bp') { BD.p = x; draw(1); if (x === '清潔表') loadCnt(); return; }
  if (a === 'bsh') { BD.sh = x; return draw(1); }
  if (a === 'sh') { JB.sh = x; return draw(1); }
  if (a === 'k') { JB.k = x; JB.ago = 0; return draw(1); }
  if (a === 'ago') { JB.ago = +x; return draw(1); }
  if (a === 'dd') { JB.dd = x; return draw(1); }
  if (a === 'w1') { JB.wq[x] = String((num(JB.wq[x]) || 0) + wi(x).b); return draw(1); }
  if (a === 'wr') { JB.w.r = x; return draw(1); }
  if (a === 'wa') { wAdd(); return draw(1); }
  if (a === 'wd') { JB.wx.splice(+x, 1); return draw(1); }
  if (view) return toast(JMSG.owner_view);
  if (a === 'tick') {
    const i = +x, p = jPer(JB.k), m = v.marks.findIndex(q => q.i === i && q.p === p && q.me), on = m < 0;
    if (on) v.marks.push({ i, p, n: v.me, d: v.today, me: true }); else { v.marks.splice(m, 1); if (JB.k !== '每日' && !v.marks.some(q => q.i === i && q.p === p)) v.checks = v.checks.filter(q => !(q.i === i && q.p === p)); }
    return jSend('clean_tick', { p_item: i, p_period: p, p_on: on });
  }
  if (a === 'vf' || a === 'vd') {
    const i = a === 'vf' ? +x : null, p = jPer(JB.k), k = JB.k, sh = JB.sh, same = q => q.k === k && q.p === p && (i ? q.i === i : !q.i && q.s === sh), on = !v.checks.some(same);
    if (a === 'vd' && on) { const left = jItems('每日', sh).filter(q => !q.m.length).length; if (left && !confirm(`還有 ${left} 項沒有人打勾，還是要驗收嗎？`)) return; }
    if (on) v.checks.push({ k, p, s: sh, i, n: v.me }); else v.checks = v.checks.filter(q => !same(q));
    return jSend('clean_check', { p_store: JB.s, p_kind: k, p_period: p, p_shift: sh, p_item: i, p_on: on });
  }
  if (a === 'rs') return sendRev();
  if (a === 'ws') return sendWas();
  if (a === 'ds') return sendDep();
  if (a === 'wv') { const w = v.waste.find(q => String(q.id) === x); if (!confirm(`拿掉「${wi(w.i).n} ${f(w.q)} ${wi(w.i).u}」？`)) return; b.disabled = true; return rpc('waste_void', { p_token: ME.token, p_id: w.id }).then(() => { toast('拿掉了'); D.at = 0; loadJob(); }, e => { toast(jErr(e)); loadJob(); }); }
}
// 首頁那一列：還有什麼沒做。晚班的事晚上 9 點以後才算
function jobLeft() {
  const j = D.job && D.job[myStore()]; if (!j) return null;
  const lead = isLead(), h = hour(), late = h >= 21 || h < 5, sh = lead ? ['早班', ...(late ? ['晚班'] : [])] : [nowShift()], L = [];
  sh.forEach(s => { const c = (j.clean || {})[s] || [0, 0]; if (lead) { if (c[1] && c[0] === c[1] && !j.check[s]) L.push(s + '清潔等你驗收'); if (!j.rev[s]) L.push(s + '營收還沒填'); } else { if (c[1] > c[0]) L.push(`清潔還有 ${c[1] - c[0]} 項`); if (!j.rev[s]) L.push(s + '營收報表'); if (s === '晚班' && !j.waste) L.push('報廢登記'); if (D.tea && !(D.tea.fr || {})[s]) L.push('茶湯時間'); } });
  if (lead && j.dep) L.push(`入庫 ${j.dep} 天`);
  return L;
}
