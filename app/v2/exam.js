// 考試：員工在自己的手機上考；幹部（含儲備）和老闆開考、看成績。題庫、批改都在資料庫，這裡拿不到答案
'use strict';
let XM = null, XQ = null, XB = null, XL = 0;
const XMSG = { self: '不能幫自己開', owner_only: '幹部的考試只有可樂能開', passed: '這個已經考過了，要重考請勾「重考」', late: '超過時間了，請幹部重新開考', not_found: '這場考試已經不在了，請幹部重新開考', not_ready: '題庫還沒放好', forbidden: '登入過期了，請重新登入', answer_invalid: '沒有交成功，再按一次' };
const xErr = e => XMSG[e.code] || (e.pg === 'PGRST202' ? '這個功能還沒接好' : '網路不穩，再按一次就好');
const xKey = () => 'v2_ex_' + XQ.id, xSave = () => localStorage.setItem(xKey(), JSON.stringify({ a: XQ.a, n: XQ.n }));
const loadXM = () => call('exam_my').then(r => { XM = r; const c = r.v && r.v.cur; if (c && c.state === '作答中' && !XQ) return xStart(c.id); if (PAGE === 'exam') { keep(); draw(1); } });
function xStart(id) {
  busy = true; return rpc('exam_start', { p_token: ME.token, p_id: id }).then(r => {
    busy = false; XQ = { ...r, a: r.qs.map(() => ({})), n: r.leaves || 0 };
    try { const s = JSON.parse(localStorage.getItem(xKey()) || 'null'); if (s && s.a.length === r.qs.length) { XQ.a = s.a; XQ.n = Math.max(XQ.n, s.n || 0); } } catch (e) { }
    if (PAGE === 'exam') { draw(); scrollTo(0, 0); }
  }, e => { busy = false; toast(xErr(e)); XM = null; call('exam_my').then(r => { XM = r; if (PAGE === 'exam') draw(1); }); });
}
// 考試中切出去（LINE、相簿）記一次，幹部看得到
document.addEventListener('visibilitychange', () => {
  if (!XQ || !ME) return;
  if (document.hidden) { XQ.n++; xSave(); rpc('exam_leave', { p_token: ME.token, p_id: XQ.id, p_n: XQ.n }).catch(() => {}); }
  else toast(`離開 App 已經記下來了（第 ${XQ.n} 次）`);
});
const xNeed = q => XQ.kind === '果汁' ? [] : ['tea', ...(q.type ? ['type'] : []), ...(q.sugar ? ['sugar'] : []), ...q.extras.map((_, i) => 'x' + i)];
const xOk = (q, a) => XQ.kind === '果汁' ? ['果汁', '多多', '燕麥奶'].some(k => a[k]) : xNeed(q).every(k => a[k]);
const xLeft = () => XQ.qs.reduce((t, q, i) => t + (xOk(q, XQ.a[i]) ? 0 : 1), 0);
const xIn = (i, k, l, ph, num) => `<label class="rv"><span>${esc(l)}</span><input data-in="e_${i}_${k}" autocomplete="off" autocapitalize="off"${num ? ' inputmode="decimal"' : ''} maxlength="60" placeholder="${ph || ''}" value="${esc(XQ.a[i][k] || '')}"></label>`;
const xOne = (q, i) => {
  const a = XQ.a[i], B = (L, k) => `<div class="cs xb">${L.map(x => `<button data-e="${k}|${i}|${esc(k === 'add' && /^\d/.test(x) ? `(${x})` : x)}"${k === 'ty' ? ` aria-pressed="${a.type === x}"` : ''}>${esc(x)}</button>`).join('')}</div>`, T = XQ.types || [];
  return `<div class="box xq" id="x-${i}"><small>第 ${i + 1} 題${q.series ? '・' + esc(q.series) : ''}</small><h3>${esc(q.title)}</h3><p>${esc(q.spec)}</p>${XQ.kind === '果汁' ? ['果汁', '多多', '燕麥奶'].map(k => xIn(i, k, k, '', 1)).join('')
    : `${q.type ? '<div class="fl">哪一種茶</div>' + B(T, 'ty') : ''}${q.type ? xIn(i, 'tea', '茶湯', '幾 cc', 1) : `<label class="fl">茶湯<input data-in="e_${i}_tea" autocomplete="off" maxlength="60" placeholder="茶按下面的，數字自己打" value="${esc(a.tea || '')}"></label>`}${q.type ? '' : B([...T, '水', '＋', '至'], 'add')}${q.sugar ? xIn(i, 'sugar', '糖', '', 1) : ''}${q.extras.map((x, n) => xIn(i, 'x' + n, x, '', 0)).join('')}`}</div>`;
};
const xWrong = L => (L || []).map(w => { const no = !w.k, K = w.k || {}, A = w.a || {}, j = (...x) => x.filter(Boolean).join('、');
  const right = K.tea !== undefined ? j('茶湯 ' + String(K.tea).split('|')[0], K.sugar && '糖 ' + K.sugar.split('|')[0], ...(K.extras || []).map(x => x[0] + ' ' + String(x[1]).split('|')[0])) : j(...['果汁', '多多', '燕麥奶'].map(k => K[k] && k + ' ' + String(K[k]).split('|')[0]));
  const mine = no ? j(...Object.keys(A).filter(k => A[k] && k !== 'type').sort().map(k => ({ tea: '茶湯 ' + (A.type || '') + A.tea, sugar: '糖 ' + A.sugar })[k] || (/^x\d$/.test(k) ? A[k] : k + ' ' + A[k]))) || '空白' : K.tea !== undefined ? j('茶湯 ' + ((A.type || '') + (A.tea || '') || '空白'), K.sugar && '糖 ' + (A.sugar || '空白'), ...(K.extras || []).map((x, i) => x[0] + ' ' + (A['x' + i] || '空白'))) : j(...['果汁', '多多', '燕麥奶'].map(k => A[k] && k + ' ' + A[k])) || '空白';
  return `<div class="xw"><b>${esc(w.t)}　${esc(w.s || '')}</b>${no ? '' : `<small>答案：${esc(right)}</small>`}${w.a ? `<small class="w">寫的：${esc(mine)}</small>` : ''}</div>`; }).join('');
const xRec = (x, who) => `<div class="row slr"><span><b>${who ? esc(x.n) + '　' : ''}${x.kind}　${x.score} 分</b><small>${when(x.done)}・${x.pass ? '通過' : '沒過'}，對 ${x.right}／${x.total} 題${x.leaves ? `・離開 App ${x.leaves} 次` : ''}${who && x.by ? '・' + esc(x.by) + ' 開的' : ''}</small>${x.wrong && x.wrong.length ? `<details><summary>看錯的 ${x.wrong.length} 題</summary>${xWrong(x.wrong)}</details>` : ''}</span></div>`;
function pageExam() {
  const H = t => asView() + head('考試', t), B = x => `<div class="body">${x}</div>`, P = t => `<div class="box"><p class="fine" style="margin:0">${t}</p></div>`;
  if (XQ) { const n = xLeft(); return H(`${XQ.kind}，${XQ.qs.length} 題，${XQ.pass} 分過`) + B(`<div class="xs" id="xs">${n ? `還有 ${n} 題沒寫` : '都寫好了'}</div><p class="fine" style="margin:0 2px 12px">寫到哪會自己存著。考試中切去別的 App 會記下來，幹部看得到。${XQ.kind === '果汁' ? '沒有加的空白就好。' : ''}</p>${XQ.qs.map(xOne).join('')}<div class="err" id="xErr"></div><button class="cta" data-e="send"${busy ? ' disabled' : ''}>${busy ? '交卷中…' : '交卷'}</button>`); }
  const v = XM && XM.v; if (!v) return H('') + B(P(!XM ? '載入中…' : `${fail(XM)}，等一下再打開看看。`));
  const c = v.cur, R = v.rec;
  return H('到店裡請幹部幫你開') + B((c && c.state === '待考' ? `<div class="box"><h3>${c.kind}考試開好了</h3><p style="margin:4px 0 0">${c.left} 分鐘內要開始，${c.pass} 分過。</p><p class="fine">要在店裡考。考試中切去 LINE、相簿會記下來，幹部看得到。</p><button class="cta" data-e="go|${c.id}"${busy ? ' disabled' : ''}>開始考</button></div>`
    : P(c && c.state === '過期' ? `${c.kind}考試超過時間了，請幹部重新開。` : '現在沒有考試。到店裡請幹部幫你開。')) + (XL && R[0] && R[0].id === XL ? `<div class="okd">${ic(R[0].pass ? 'check' : 'pen')}<span>${R[0].kind} ${R[0].score} 分，${R[0].pass ? '過了' : '這次沒過，看一下錯的題目再考'}</span></div>` : '') + `<div class="sec"><h2>考過的</h2></div><div class="list">${R.map(x => xRec(x)).join('') || '<p class="ld">還沒有考過</p>'}</div>${R.some(x => x.wrong && x.wrong.length) ? '<p class="fine">錯的題目問幹部，他那邊看得到答案。</p>' : ''}`);
}
function examKeep(k, v) { if (!XQ) return; const m = /^(\d+)_(.+)$/.exec(k); if (!m || (XQ.a[m[1]][m[2]] || '') === v) return; XQ.a[m[1]][m[2]] = v; xSave(); const e = $('xs'), n = xLeft(); if (e) e.textContent = n ? `還有 ${n} 題沒寫` : '都寫好了'; }

// ---------- 開考試、成績（幹部、老闆）----------
const freshXB = () => ({ r: null, who: '', kind: '茶譜', again: false, err: '', all: false });
const loadXB = () => { const B = XB; return call('exam_board').then(r => { if (B !== XB) return; if (r.v || !B.r) B.r = r; if (PAGE === 'exams') { keep(); draw(1); clearTimeout(loadXB.t); if (r.v && r.v.open.some(x => /待考|作答中/.test(x.state))) loadXB.t = setTimeout(() => { if (PAGE === 'exams' && B === XB) loadXB(); }, 20000); } }); };
function pageExams() {
  const H = head('開考試', '要在現場、在你面前考', VIEW === '老闆' ? 'add' : 'home'), v = XB.r && XB.r.v, o = VIEW === '老闆';
  if (!v) return asView() + H + `<div class="body"><div class="box"><p class="fine" style="margin:0">${!XB.r ? '載入中…' : fail(XB.r) + '，等一下再打開看看。'}</p></div></div>`;
  const p = v.staff.find(x => x.id === XB.who), k = XB.kind === '茶譜' ? 'tea' : 'juice', was = p && p[k], R = XB.all ? v.rec : v.rec.slice(0, 8);
  return asView() + H + `<div class="body"><div class="box"><label class="fl" style="margin:0">誰要考<select data-in="x_who"><option value="">選人</option>${STORES.map(s => { const L = v.staff.filter(x => x.store === s && x.can); return L.length ? `<optgroup label="${s}">${L.map(x => `<option value="${esc(x.id)}"${x.id === XB.who ? ' selected' : ''}>${esc(x.n)}</option>`).join('')}</optgroup>` : ''; }).join('')}</select></label><div class="fl">考哪一種<div class="cs">${['茶譜', '果汁'].map(x => `<button data-e="kind|${x}" aria-pressed="${x === XB.kind}">${x === '果汁' ? '果汁比例' : x}</button>`).join('')}</div></div>${was ? `<p class="fine">${esc(p.n)} ${was.replace(/-/g, '/')} 已經考過${XB.kind}。</p><div class="cs"><button data-e="again" aria-pressed="${XB.again}">這次是重考</button></div>` : ''}${v.ready[XB.kind] ? '' : '<p class="fine w">這個題庫還沒放好。</p>'}<div class="err">${esc(XB.err)}</div><button class="cta" data-e="open"${busy || (was && !XB.again) ? ' disabled' : ''}>${busy ? '開考中…' : '開考'}</button><p class="fine">開了他的 App 會出現考試，30 分鐘內要開始。${o ? '幹部的考試只有你能開。' : '幹部的考試只有可樂能開。'}</p></div>
 ${v.open.length ? `<div class="sec"><h2>今天開的</h2></div><div class="list">${v.open.map(x => `<div class="row slr"><span><b>${esc(x.n)}　${x.kind}</b><small>${when(x.at).slice(5)} ${esc(x.by || '')} 開的・${x.state === '待考' ? '還沒開始' : x.state}${x.leaves ? `・離開 App ${x.leaves} 次` : ''}</small>${/待考|作答中/.test(x.state) ? `<span class="cs"><button class="del" data-e="off|${x.id}">取消</button></span>` : ''}</span></div>`).join('')}</div>` : ''}
 ${o && v.trial.length ? `<div class="sec"><h2>轉正考核</h2><span>果汁過了 30 天後</span></div><div class="list">${v.trial.map(x => `<div class="row td"><span class="dot" style="--c:${x.due <= today() ? C.red : C.sky}">${ic('star')}</span><span><b>${esc(x.n)}　${x.store}</b><small>${md(x.on)} 果汁過，${md(x.due)} 可以考核</small></span><button class="ckb" data-e="trial|${esc(x.id)}">考核完了</button></div>`).join('')}</div>` : ''}
 ${o && v.bonus.length ? `<div class="sec"><h2>茶譜獎金名單</h2><span>12/1 以後考過的</span></div><div class="box">${v.bonus.map(x => `<div class="ln"><span>${esc(x.n)}<small class="tm">${x.store}・${+x.from.slice(5)} 月起${x.amt ? '' : '・試用中，先不發'}</small></span><b>${money(x.amt)}</b></div>`).join('')}</div>` : ''}
 <div class="sec"><h2>成績</h2><span>${o ? '兩店' : esc(myStore())}</span></div><div class="list">${R.map(x => xRec(x, 1)).join('') || '<p class="ld">還沒有人考過</p>'}</div>${v.rec.length > R.length ? '<button class="more" data-e="all">看更多</button>' : ''}</div>`;
}
function examsKeep(k, v) { if (k === 'who' && XB.who !== v) { XB.who = v; XB.again = false; XB.err = ''; } }
function examClick(c, b) {
  const [a, x, y] = c.split('|');
  if (a === 'go') { b.disabled = true; XL = 0; return xStart(+x); }
  if (a === 'ty') { const z = XQ.a[x]; z.type = z.type === y ? '' : y; xSave(); [...b.parentNode.children].forEach(e => e.setAttribute('aria-pressed', e === b && !!z.type)); const n = xLeft(); $('xs').textContent = n ? `還有 ${n} 題沒寫` : '都寫好了'; return; }
  if (a === 'add') { const e = document.querySelector(`[data-in="e_${x}_tea"]`); e.value += y; keep(); if (y !== '至') e.focus(); return; }
  if (a === 'send') {
    const n = xLeft(); if (!confirm(n ? `還有 ${n} 題沒寫，確定要交卷？` : '確定交卷？交了就不能改。')) return;
    const Q = XQ; busy = true; b.disabled = true; b.textContent = '交卷中…';
    return rpc('exam_submit', { p_token: ME.token, p_id: Q.id, p_answers: Q.a }).then(r => { busy = false; localStorage.removeItem(xKey()); XL = r.id; XQ = null; XM = null; draw(); scrollTo(0, 0); D.at = 0; loadXM(); loadHome(); },
      e => { busy = false; b.disabled = false; b.textContent = '交卷'; if (e.code === 'not_found' || e.code === 'late') { XQ = null; XM = null; loadXM(); draw(); toast(xErr(e)); } else $('xErr').textContent = '沒有交成功，寫的都還在，再按一次就好'; });
  }
  if (a === 'kind') { XB.kind = x; XB.again = false; XB.err = ''; return draw(1); }
  if (a === 'again') { XB.again = !XB.again; return draw(1); }
  if (a === 'all') { XB.all = true; return draw(1); }
  if (a === 'open') {
    if (!XB.who) { XB.err = '請選誰要考'; return draw(1); }
    const n = XB.r.v.staff.find(z => z.id === XB.who).n; busy = true; XB.err = ''; draw(1);
    return rpc('exam_open', { p_token: ME.token, p_employee: XB.who, p_kind: XB.kind, p_again: XB.again }).then(() => { busy = false; XB.who = ''; XB.again = false; toast(`開好了，請${n}打開 App`); D.at = 0; draw(1); loadXB(); }, e => { busy = false; XB.err = xErr(e); draw(1); });
  }
  if (a === 'off' && !confirm('取消這場考試？')) return;
  if (a === 'trial' && !confirm('這位轉正考核完了？會從名單拿掉。')) return;
  b.disabled = true;
  return (a === 'off' ? rpc('exam_cancel', { p_token: ME.token, p_id: +x }) : rpc('exam_trial_done', { p_token: ME.token, p_employee: x })).then(() => { toast(a === 'off' ? '取消了' : '記好了'); D.at = 0; loadXB(); }, e => { toast(xErr(e)); loadXB(); });
}
