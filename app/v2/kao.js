// 新版第二批：考核、公告簽名。比 home.js 先載入，共用的小工具（head、row、money、openSign…）都在 home.js。
// 看得到什麼由資料庫決定；這裡拿到什麼就畫什麼。項目名稱、上限、給分標準也從資料庫來，不寫在這裡。
'use strict';
// ---------- 考核 ----------
// 一期用 YYYY-MM 記：2027-01＝12/21–1/20。面談的是剛結束那一期，打分數的是這個月這一期
const kPd = p => { const a = addMonths(p, -1); return `${+a.slice(5)}/21–${+p.slice(5)}/20`; };
const kMon = p => +p.slice(5) + ' 月';
const kNow = () => today().slice(0, 7), kTalk = () => +today().slice(8) > 20 ? kNow() : addMonths(kNow(), -1);
const freshK = () => ({ m: kTalk(), n: '', list: {}, one: null, d: null, cash: {} });
let K = null, KL = null, KM = null;
const KMSG = { changed: '分數剛剛又改過，已經換成最新的，再看一次', locked: '已經鎖住，不能再改', incomplete: '還有項目沒打分數', already_signed: '已經簽過了', not_found: '這張已經變動，請重新打開看看', sign_invalid: '請在框內簽名', not_signed: '考核還沒簽名', amount_invalid: '金額要大於 0', score_invalid: '分數不對，再選一次', period_invalid: '這個月還不能打' };
const kErr = e => KMSG[e.code] || (e.code === 'forbidden' ? '登入過期了，請重新登入' : e.pg === 'PGRST202' ? '這個功能還沒接好，資料沒有存' : '沒有送出，網路不穩，再按一次就好');
const kFin = x => x.b ?? x.a;
const kSum = L => { const v = L.map(x => x[1]).filter(x => x != null); return { n: v.length, total: v.length === 11 ? Math.round(v.reduce((a, b) => a + b, 0) / 11 * 10) / 10 : null, auto: Math.round(L.reduce((t, [cap, s]) => t + cap * (s || 0) / 100, 0)) }; };
const kGuide = g => { const k = Object.keys(g || {}).filter(x => g[x]).sort((a, b) => b - a); return k.length ? `<details class="gd2"><summary>給分標準</summary>${k.map(x => `<p><b>${x}</b>${esc(g[x])}</p>`).join('')}</details>` : ''; };
const kNote = (k, v, p, l) => `<textarea class="nt" data-in="${k}" rows="${Math.min(6, Math.max(1, String(v || '').split('\n').reduce((t, x) => t + Math.max(1, Math.ceil(x.length / 18)), 0)))}" maxlength="1000" placeholder="${p}" aria-label="${esc(l)}紀錄">${esc(v || '')}</textarea>`;
// 打分時看的紀錄：同一個人、同一項、同樣是優良或待改善，意思差不多的合成一條，點開看原始的。只當參考，不扣分
const kBi = t => { const c = String(t).replace(/[^\u4e00-\u9fffA-Za-z0-9]/g, ''), o = new Set(); for (let i = 0; i < c.length - 1; i++) o.add(c.slice(i, i + 2)); return o; };
const kAlike = (a, b) => { const x = kBi(a), y = kBi(b); let n = 0; x.forEach(k => { if (y.has(k)) n++; }); return x.size + y.size > 0 && 2 * n / (x.size + y.size) >= .5; };
const kWhen = L => { const o = {}; L.forEach(r => { const k = md(r.d) + (r.src === '週報' ? ' 週報' : ''); o[k] = (o[k] || 0) + 1; }); return Object.keys(o).map(k => k + (o[k] > 1 ? '×' + o[k] : '')).join('、'); };
const kRecs = (R, i) => {
  const G = []; (R || []).filter(r => r.i === i).forEach(r => { const z = G.find(g => g.g === r.g && (g.x && r.x ? g.x === r.x : g.L.some(q => kAlike(q.t, r.t)))); if (z) { z.L.push(r); z.x = z.x || r.x; } else G.push({ g: r.g, x: r.x, L: [r] }); });
  const by = r => [r.src, r.by].filter(Boolean).join('・');
  return G.length ? `<div class="rcs">${G.sort((a, b) => (a.g === false ? 0 : 1) - (b.g === false ? 0 : 1)).map(z => { const n = z.L.length, t = n > 1 && z.x || z.L.reduce((a, r) => r.t.length > a.length ? r.t : a, ''); return `<div class="rc${z.g === false ? ' b' : ''}"><i>${z.g === false ? '待改善' : z.g ? '優良' : '紀錄'}</i><span>${esc(t)}${n > 1 ? `　<b>${n} 次</b>` : ''}<em>${n > 1 ? kWhen(z.L) : md(z.L[0].d) + '　' + esc(by(z.L[0]))}</em>${n > 1 ? `<details><summary>看原始的 ${n} 筆</summary>${z.L.map(r => `<p>${md(r.d)}　${esc(by(r))}<br>${esc(r.t)}</p>`).join('')}</details>` : ''}</span></div>`; }).join('')}</div>` : '';
};
const kRecAt = v => v.rec_at ? `<p class="fine">每日回報和週報更新到 ${when(v.rec_at)}。紀錄只當參考，不會自動扣分。</p>` : '';
const kLoad = m => '<div class="body"><div class="box"><p class="fine" style="margin:0">' + m + '</p></div></div>';
const kBad = r => `${r.soon ? '還沒接' : r.no ? '登入過期了，請重新登入' : '沒讀到'}，等一下再打開看看。`;

// 面談表：跟舊版同一張正式考核表。版面放在資料庫（公司文件），{{…}} 由這裡填
const kRed = (a, b, t) => `<span class="chg"><s class="old">${a}</s> → <span class="new">${b}${t || ''}</span></span>`, kBr = t => esc(t).replace(/\n/g, '<br>');
const kDay = d => d ? `${+d.slice(0, 4)}　年　${+d.slice(5, 7)}　月　${+d.slice(8, 10)}　日` : '年　　　　月　　　　日', kSl = d => String(d).slice(0, 10).replace(/-/g, '/');
function kForm(r, draft) {
  if (!r.form) return '<div class="ld">考核表的版面沒有讀到，回名單再打開一次。</div>';
  const O = r.form.opts, full = r.category === '正職', cat = full ? '月薪' : '計時', E = r.from_old ? { code: r.facts.code, hire: r.facts.hire, reg: r.facts.reg, old: 1 } : r.facts || {}, lv = E.lv;
  const y = +r.period.slice(0, 4), m = +r.period.slice(5), q = addMonths(r.period, -1), N = { on: '■', no: '□' }, ck = x => x ? N.on : N.no;
  const unit = (v, n) => full ? `${ck(v)}每月□每小時${n}` : `□每月${ck(v)}每小時${n}`, blank = '□每月□每小時_________元', mon = (d, k) => { const a = addMonths(d.slice(0, 7), k); return `${+a.slice(0, 4)}年${+a.slice(5)}月`; };
  const v = r.items.map(kFin), cnt = x => v.filter(z => z === x).length, all = r.total != null, sum = r.items.reduce((t, x) => t + x.cap, 0), stop = O.stop[r.category];
  const C0 = r.cash_at ? r.cash.map(c => [c.title, c.amount]) : (draft || []).map(c => [c.t, c.a]), pick = k => C0.filter(c => c[0].includes(k)).reduce((t, c) => t + c[1], 0), known = !!(r.cash_at || draft);
  const low = v.slice(6, 9).some(x => x != null && x <= O.low), few = all && r.pay <= stop, cup = pick('杯數獎金') || (known || low || few ? 0 : null), duty = pick('職務加給') || (known ? 0 : null);
  const S = { title: full ? '八曜和茶正式員工考核表（正職）' : '八曜和茶正式計時員工考核表', y, m, span: `${kSl(q + '-21').replace('/0', '/')}～${kSl(r.period + '-20').replace('/0', '/')}`, store: esc(r.store), name: esc(r.name), code: esc(E.code),
    rank: (w => `□儲備幹部<br>${full ? N.on : N.no}正式月薪夥伴${full ? ' ' + w : '___等'}<br>${full ? N.no : N.on}正式計時夥伴${full ? '___等' : ' ' + w}`)(lv == null ? '___等' : lv ? lv + '等' : '試用'),
    hire: kDay(E.hire), reg: kDay(E.reg), regline: E.reg ? `轉正日期：${kSl(E.reg)}${E.next ? '　下次調薪日：' + kSl(E.next) : ''}` : E.old ? '' : '尚未轉正',
    a1: ck(full && lv), a2: full && lv ? mon(E.reg, 17) : '___年___月', a3: ck(lv && E.next),
    a4: full && lv && E.next ? `■正式月薪夥伴 ${lv} 等轉正式月薪夥伴 ${lv + 1} 等（預計升等日 ${kSl(E.next)}）<br>${mon(E.next, -1)}1日至15日可遞交申請進行評估(表2-1日期加11個月)` : '□正式月薪夥伴___等轉正式月薪夥伴___等<br>___年___月1日至15日可遞交申請進行評估(表2-1日期加11個月)',
    a5: !full && lv && E.next ? `■正式計時夥伴 ${lv} 等轉正式計時夥伴 ${lv + 1} 等（預計升等日 ${kSl(E.next)}）　${mon(E.next, -1)}1日至15日可遞交申請` : '□正式計時夥伴___等轉正式計時夥伴___等',
    a6: ck(lv === 0), a7: lv === 0 && E.hire ? (a => `${+a.slice(0, 4)}年${+a.slice(5, 7)}月${+E.hire.slice(8, 10)}日`)(addMonths(E.hire.slice(0, 7), 3)) : '＿＿＿年＿＿月＿＿日',
    u0: ck(lv != null && !E.up), u1: ck(E.up), pay: E.pay ? unit(1, ` ${f(E.pay)} 元`) : blank, up: E.up ? '■升等（見上欄）<br>' : '', uf: E.up ? unit(1, ` ${f(E.pay)} 元`) : blank, ut: E.up ? unit(1, ` ${f(E.up)} 元`) : blank, ud: E.up ? ` ${+E.next.slice(0, 4)} 年 ${+E.next.slice(5, 7)} 月` : '___年___月',
    total: all ? `合計 ${(+r.total).toFixed(1)} 分` : '合計＿＿分', low: all && r.total < O.pass ? `當月總考核評分未達${O.pass}分，應安排面談並填具「員工面談紀錄表」` : '', c100: cnt(100), c80: cnt(80), c60: cnt(60), c40: cnt(40), c20: cnt(20), c0: cnt(0),
    base: E.pay ? unit(1, `共 ${f(E.pay)} 元`) : '□每月□每小時共＿＿＿＿＿＿＿＿元', p1: ck(all), full: f(sum), payx: !all ? '＿＿＿＿＿＿元' : (w => r.pay !== r.auto ? kRed(f(r.auto), f(r.pay), '元' + w) : f(r.pay) + '元' + w)(r.pay_note ? `（說明：${esc(r.pay_note)}）` : ''),
    cu1: ck(cup > 0), cup: cup == null ? '＿＿＿＿＿＿＿＿' : f(cup), cy: +q.slice(0, 4) - 1911, cm: +q.slice(5), cd: new Date(Date.UTC(y, m - 1, 0)).getUTCDate(), cat: r.category, cupx: `${ck(cup > 0)}:共${cup > 0 ? f(cup) : '＿＿＿＿'}元<br>${ck(cup === 0)}:該月未核算杯數獎金`,
    w1: ck(few && cup === 0), w2: ck(low && cup === 0), stop: f(stop), d1: ck(duty > 0), duty: duty == null ? '＿＿＿＿＿＿＿＿' : f(duty), lw: kBr(r.lead_word || ''), ow: kBr(r.word || ''), ln: esc(r.lead || (r.kind === '儲備' ? '老闆' : '')),
    sg: r.signed_at ? r.img ? `<img src="${esc(r.img)}" alt="簽名">` : '✔ 已簽名' : '', sd: r.signed_at ? (t => `${+t.slice(0, 4)}年${+t.slice(5, 7)}月${+t.slice(8, 10)}日${r.from_old ? '' : ' ' + t.slice(11, 16)}`)(when(r.signed_at)) : '　　　年　　　月　　　日' };
  const put = (t, o) => t.replace(/\{\{(\w+)\}\}/g, (_, k) => o[k] ?? '');
  return '<div class="fmw">' + put(r.form.html.replace(/<!--r-->([\s\S]*?)<!--\/r-->/, (_, t) => r.items.map((x, n) => { const g = (r.defs.find(z => z.i === x.i) || {}).guide || {}, w = kFin(x);
    return put(t, { i: esc(O.names[n]), g: Object.keys(g).filter(k => g[k]).sort((a, b) => b - a).map(k => `${k}分：${esc(g[k])}`).join('<br>'), o: [...r.defs.find(z => z.i === x.i).opts].sort((a, b) => b - a).join('／') + '分', s: w == null ? '評分：____' : x.a != null && x.b != null && x.a !== x.b ? kRed(x.a, x.b) : w, f: (x.an ? '<br>' + kBr(x.an) : '') + (x.bn ? '<br>老闆：' + kBr(x.bn) : ''), x: f(x.cap), p: w == null ? '應發：____元' : `應發：${f(Math.round(x.cap * w / 100))}元` }); }).join('')), S) + '</div>';
}

// 老闆
const KST = r => r.from_old ? r.signed ? ['✓ 已簽名', 2] : ['未簽名', 1] : r.cash ? ['✓ 已簽收', 2] : r.signed ? ['✓ 已簽名', 2] : r.asked ? ['要重簽', 1] : r.sent || r.sum && r.sum.total != null ? ['還沒談', 1] : r.n ? [`打到 ${r.n}／10`, 0] : ['還沒打', 0];
const kGet = p => call('review_list', { p_period: p }).then(r => { K.list[p] = r; });
const loadKao = () => Promise.all([...new Set([K.m, kNow()])].map(kGet)).then(() => { if (PAGE === 'kao' && !SIGN && !K.d) { keep(); draw(1); } });
const openOne = (id, p) => { K.n = id; K.m = p; K.one = null; K.d = null; K.cash = {}; K.cf = 0; K.ink = {}; draw(); scrollTo(0, 0); return call('review_get', { p_period: p, p_employee: id }).then(r => { K.one = r; if (r.v && !r.v.ver && r.v.kind === '儲備') kEdit(80); if (PAGE === 'kao' && !SIGN) draw(1); }); };
const kEdit = def => { const r = K.one.v; K.d = { s: Object.fromEntries(r.items.map(x => [x.i, kFin(x) ?? def ?? null])), n: Object.fromEntries(r.items.map(x => [x.i, x.bn || ''])), pay: r.pay_set ? String(r.pay) : '', pn: r.pay_note || '', word: r.word || '' }; };
function pageKao() {
  if (VIEW === '幹部') return pageLead();
  if (!K) K = freshK();
  if (K.n) return kOne();
  const L = K.list[K.m], now = kNow(), N = K.list[now], ms = [0, -1, -2, -3].map(i => addMonths(now, i));
  const H = head('考核', `${kMon(K.m)}・${kPd(K.m)}`) + `<div class="body"><div class="jump">${ms.map(p => `<button data-k="m|${p}" aria-pressed="${p === K.m}">${kMon(p)}</button>`).join('')}</div>`;
  if (!L) return H + '<div class="box"><p class="fine" style="margin:0">載入中…</p></div></div>';
  if (!L.v) return H + `<div class="box"><p class="fine" style="margin:0">${kBad(L)}</p></div></div>`;
  const O = L.v.people.filter(x => x.from_old), P = O.length ? O : L.v.people, live = K.m >= kTalk(), ok = P.filter(x => x.signed).length, old0 = !P.some(x => x.n || x.sum);
  const R = N && N.v ? N.v.people.filter(x => x.kind === '儲備') : [], A = N && N.v ? N.v.people.filter(x => x.kind === '員工') : [];
  const rw = (x, p) => { const [t, red] = KST(x), s = x.sum; return `<button class="row" data-k="one|${esc(x.id)}|${p}"><span class="dot" style="--c:${x.store === '熱河' ? C.tea : C.blue};font-size:18px;font-weight:900">${esc(x.name.slice(-1))}</span><span><b>${esc(x.name)}${s && s.total != null ? `　${s.total} 分` : ''}</b><small>${x.store}・${x.category}${x.kind === '儲備' ? '・儲備' : ''}</small></span><span class="pill${['', ' red', ' ok'][red]}">${t}</span></button>`; };
  return H + `<div class="sec"><h2>${K.m === kTalk() ? '員工面談' : kMon(K.m) + '考核'}</h2><span>${K.m === kTalk() ? `${+addMonths(K.m, 1).slice(5)}/5 前談完・` : ''}已簽 ${ok}／${P.length} 位</span></div>
 ${old0 ? `<p class="fine" style="margin:0 0 10px">${live ? '這一期新版裡還沒有分數，正式的先看舊版。' : '這個月的考核在舊版，還沒搬過來。'}</p>` : ''}${live && N && N.v && (N.v.miss || []).length ? `<div class="box" style="margin-bottom:12px"><b>${N.v.miss.length} 筆紀錄沒有放進來</b>${N.v.miss.map(x => `<p class="fine">${esc([x.d || '沒寫日期', x.s, x.n, x.by && x.by + '寫的'].filter(Boolean).join('・'))}（${esc(x.why)}）</p>`).join('')}<p class="fine">要去原本的檔案補好日期或名字，這裡才會出現。</p></div>` : ''}${old0 && !live ? '' : `<div class="list">${P.map(x => rw(x, K.m)).join('') || '<p class="ld">沒有名單</p>'}</div>`}
 ${live ? `<div class="sec"><h2>我要打的</h2><span>${kMon(now)}期，${+now.slice(5)}/18 開始</span></div><div class="list">${R.map(x => rw(x, now)).join('')}<button class="row" data-go="kaolead"><span class="dot" style="--c:${C.blue}">${ic('star')}</span><span><b>幹部考核</b><small>${kMon(now < L0 ? L0 : now)}期，打完談完他們才看得到</small></span><span class="go">${ic('go')}</span></button></div>
 <div class="sec"><h2>幹部打到哪</h2><span>${kMon(now)}期，${+now.slice(5)}/23 前</span></div><div class="prog">${STORES.map(s => { const a = A.filter(x => x.store === s), k = a.filter(x => x.sent || x.asked).length; return `<span style="display:block"><span>${s}<em style="font-style:normal">${k}／${a.length} 位</em></span><span class="bar"><i style="width:${a.length ? Math.round(k / a.length * 100) : 0}%"></i></span></span>`; }).join('')}</div>` : ''}</div>`;
}
const CASH = ['杯數獎金', '紅榜獎金', '拜訪獎金', '職務加給', '其他獎金', '國定假日獎金', '茶譜獎金'];
const kTot = L => L.reduce((t, c) => t + c[1], 0);
function kOne() {
  const H = (t, x) => `<div class="kh"><button class="bk" data-k="list">‹ 回名單</button><h2>${t}</h2><p>${x || ''}${kMon(K.m)}考核・${kPd(K.m)}</p></div>`;
  if (!K.one) return H('面談') + kLoad('載入考核表…'); if (!K.one.v) return H('面談') + kLoad(kBad(K.one));
  const r = K.one.v, d = K.d, lock = r.from_old || r.cash_at, all = r.total != null, sc = (t, x) => `<div class="tks">${t}</div><div class="tkb">${x}</div>`;
  const pad = (k, t) => `<canvas class="pad" id="kPad${k}"></canvas><div class="two2"><button class="cta g" data-k="clr|${k}">重寫</button><button class="cta" data-k="${k === 1 ? 'sign1' : 'sign2'}"${busy ? ' disabled' : ''}>${t}</button></div>`, done = (img, t) => `${img ? `<img class="sgi" src="${esc(img)}" alt="簽名">` : ''}<p class="fine">${t}</p>`;
  const top = d ? kEd(r, d) : `<div class="box tke"><span>總分 <b>${all ? r.total : r.n + '／11 項'}</b></span><span>考核獎金 <b>${f(r.pay)}</b></span>${lock ? `<small>${r.from_old ? '舊檔案搬來的，只能看' : '獎金已簽收，不能改分數'}</small>` : `<button data-k="edit">${r.n ? '改分數' : '打分數'}</button>`}</div>`;
  const s1 = sc('被考核者簽名確認', `<p>本人已與考核人員逐項確認本月考核內容。</p>${r.from_old ? done('', r.signed_at ? `已簽名 ${when(r.signed_at).slice(0, 10)}，簽名圖在舊檔案。` : '舊檔案裡這張沒有簽名。') : r.signed_at ? done(r.img, `簽名時間：${when(r.signed_at)}`) : d ? '<p class="fine">分數還在改，存好才能簽。</p>' : all ? pad(1, '確認簽名') : `<p class="fine">十一項都有分數才能簽，現在有 ${r.n} 項。${r.kind === '員工' && !r.submitted_at ? '幹部還沒送出。' : ''}</p>`}`);
  const L = r.cash_at ? r.cash.map(c => [c.title, c.amount]) : (r.cash_draft || []).map(c => [c.t, c.a]), low = r.items.some(x => x.i >= 7 && x.i <= 9 && kFin(x) != null && kFin(x) <= 20), ask = !r.cash_at && (K.cf || !r.cash_draft);
  const sheet = `<div class="sgl">${L.map(c => `<span>${esc(c[0])}</span><b>${f(c[1])}</b>`).join('')}<span><b>合計</b></span><b class="tt">${f(kTot(L))}</b></div><p>本人已領取上述獎金，共新台幣 <b>${f(kTot(L))}</b> 元。</p><p class="fine">※ 考核獎金 ${f(r.pay)} 元隨薪資發放，不在此簽收。</p>`;
  const s2 = r.from_old ? '' : sc('獎金簽收單（當日現金發放）', ask ? `${low ? '<p class="fine">三站技能有一項在 20 分以下，這個月不發杯數獎金。</p>' : ''}<div class="csh">${CASH.map((c, i) => `<label><span>${c}</span><input data-in="k_c${i}" value="${esc(low && !i ? '' : K.cash[i] || '')}" inputmode="numeric" placeholder="0"${low && !i ? ' disabled' : ''}></label>`).join('')}</div><p class="fine">金額照你算好的填，新版還沒有自動帶。</p><div class="err" id="kErr"></div><button class="cta" data-k="cash"${busy || !r.id ? ' disabled' : ''}>金額填好了</button><button class="cta g" data-k="nocash"${busy || !r.id ? ' disabled' : ''}>這個月沒有現金獎金</button>`
    : r.cash_at ? L.length ? sheet + done(r.cash_img, `簽收時間：${when(r.cash_at)}`) : `<p>這個月沒有現金獎金，不用簽收。</p><p class="fine">已結束 ${when(r.cash_at)}</p>`
    : (L.length ? sheet : '<p>這個月沒有現金獎金，不用簽收。</p>') + (!r.signed_at ? '<p class="fine">上面的考核先簽名，才能簽收。</p>' : L.length ? pad(2, '確認簽收') : `<button class="cta" data-k="end"${busy ? ' disabled' : ''}>結束，這張鎖住</button>`) + '<button class="cta g" data-k="recash">改金額</button>');
  return H(esc(r.name) + ' 面談', r.store + '・') + `<div class="body">${top}${r.from_old ? '<p class="fine">等級、薪資、升等和杯數獎金這幾欄還在舊檔案，這裡先空白。</p>' : ''}<div class="tkp">${kForm(r, r.cash_draft)}${s1}${s2}</div></div>`;
}
// 改分數：只有老闆。平常收起來，面談時員工看到的只有下面那張表
const kEd = (r, d) => {
  const q = kSum(r.items.map(x => [x.cap, d.s[x.i]])), ch = r.items.filter(x => d.s[x.i] !== (kFin(x) ?? null)).length, other = kRecs(r.records, null), cut = h => h && `<details class="gd2"><summary>看紀錄</summary>${h}</details>`;
  return `<div class="box its ked"><div class="sgl"><span><b>改分數</b><small>改了 ${ch} 項，總分 ${q.total ?? q.n + '／11 項'}</small></span><b>${f(q.auto)} 元</b></div>${r.items.map(x => { const v = d.s[x.i], g = r.defs.find(z => z.i === x.i); return `<div class="it${v !== (kFin(x) ?? null) ? ' on' : ''}"><b>${esc(x.name)}</b><div class="pm"><button data-k="pm|${x.i}|-1" aria-label="${esc(x.name)}減分">−</button><span class="v">${v ?? '—'}</span><button data-k="pm|${x.i}|1" aria-label="${esc(x.name)}加分">＋</button></div>${v !== (kFin(x) ?? null) && kFin(x) != null ? `<small>原本 ${kFin(x)}</small>` : ''}${kNote('k_n' + x.i, d.n[x.i], '要寫在表上的話', x.name)}${cut(kRecs(r.records, x.i))}${kGuide(g && g.guide)}</div>`; }).join('')}${other ? `<div class="it">${cut(other).replace('看紀錄', '看其他紀錄')}</div>` : ''}</div>
  <div class="box">${inp('k_pay', '實發考核獎金', d.pay, `inputmode="numeric" placeholder="不填就照分數：${f(q.auto)}"`)}${inp('k_pn', '跟分數不一樣的原因', d.pn, 'maxlength="200" placeholder="例：依出勤比例發放"', 1)}<label class="fl">部門主管評語<textarea data-in="k_word" maxlength="1000">${esc(d.word)}</textarea></label><div class="err" id="kErr"></div>${r.signed_at ? '<p class="fine">他已經簽過名，有改的話要重新簽。</p>' : ''}<button class="cta" data-k="save"${busy ? ' disabled' : ''}>${busy ? '存檔中…' : '儲存'}</button><button class="cta g" data-k="noedit">不改了</button></div>`;
};
// 畫完之後：面談表在電腦上放寬，簽名板接上去
function kaoAfter() {
  $('home').classList.toggle('wide', PAGE === 'kao' && VIEW === '老闆' && !!(K && K.n));
  if (PAGE !== 'kao' || !K || !K.n) return;
  K.ink = {}; [1, 2].forEach(k => { const cv = $('kPad' + k); if (cv) K.ink[k] = padOn(cv); });
}
const kFix = e => { busy = false; const m = kErr(e); if (e.code === 'changed') { K.d = null; openOne(K.n, K.m); toast(m); return; } draw(1); const z = $('kErr'); if (z) z.textContent = m; else toast(m); };
const kRe = () => { D.at = 0; const id = K.n, p = K.m; return call('review_get', { p_period: p, p_employee: id }).then(r => { if (K.n !== id || K.m !== p) return; K.one = r; K.cf = 0; if (PAGE === 'kao') draw(1); }); };

// 幹部打分：點一下就存，送出前都可以改
const loadLead = () => call('review_lead_load', { p_store: myStore(), p_period: KL.p }).then(r => { KL.r = r; if (r.v) { const P = r.v.people; if (!P.some(x => x.id === KL.n)) KL.n = (P.find(x => !x.sent) || P[0] || {}).id || ''; } if (PAGE === 'kao' && !SIGN) { keep(); draw(1); } });
function pageLead() {
  if (!KL) KL = { p: kNow(), n: '', r: null };
  const now = kNow(), early = +today().slice(8) <= 5, r = KL.r, H = (x) => asView() + head('打員工考核', `${kMon(KL.p)}・${kPd(KL.p)}${x || ''}`);
  const ms = early ? `<div class="cs" style="margin:0 0 12px">${[now, addMonths(now, -1)].map(p => `<button data-k="lm|${p}" aria-pressed="${p === KL.p}">${kMon(p)}期</button>`).join('')}</div>` : '';
  const mine = `<div class="sec"><h2>我的幹部考核</h2></div>${line('chart', '看可樂打的分數', '可樂送出後就看得到', 'kaomy')}`;
  if (!r) return H() + `<div class="body">${ms}<div class="box"><p class="fine" style="margin:0">載入中…</p></div></div>`;
  if (!r.v) return H() + `<div class="body">${ms}<div class="box"><p class="fine" style="margin:0">${kBad(r)}</p></div></div>`;
  const P = r.v.people, x = P.find(y => y.id === KL.n);
  if (!x) return H() + `<div class="body">${ms}<div class="box"><p class="fine" style="margin:0">這一期沒有要打的人。</p></div>${mine}</div>`;
  const s = x.s || {}, n = x.n || {}, c = Object.keys(s).length;
  return H(`，已送 ${P.filter(y => y.sent).length}／${P.length} 位`) + `<div class="body">${ms}<div class="jump">${P.map(y => `<button data-k="lp|${esc(y.id)}" class="${y.sent ? 'ok' : ''}" aria-pressed="${y.id === x.id}">${esc(y.name)}</button>`).join('')}</div>
 <div class="box"><div class="sum"><div class="pt" style="font-size:36px">${c}/10</div><div><b>${esc(x.name)}</b><small>${x.sent ? '已送給可樂' : c === 10 ? '都打好了，可以送出' : '點了就會存，打到一半離開也會留著'}</small></div></div></div>
 <div class="box its">${r.v.defs.map(d => `<div class="it"><b>${esc(d.name)}</b><span class="v">${s[d.i] ?? ''}</span>${kRecs(r.v.records.filter(z => z.e === x.id), d.i)}<div class="seg">${d.opts.map(v => `<button data-k="sc|${d.i}|${v}" aria-pressed="${s[d.i] === v}"${x.sent ? ' disabled' : ''}>${v}</button>`).join('')}</div>${x.sent ? (n[d.i] ? `<small>${esc(n[d.i])}</small>` : '') : kNote('k_l' + d.i, n[d.i], '發生什麼事，寫日期和事情', d.name)}${kGuide(d.guide)}</div>`).join('')}</div>${kRecAt(r.v)}
 ${x.sent ? (x.word ? `<div class="sec"><h2>整體的話</h2></div><div class="box wd">${esc(x.word)}</div>` : '') : `<div class="box"><label class="fl">整體的話 <em>可以不填</em><textarea data-in="k_lw" maxlength="1000">${esc(x.word || '')}</textarea></label></div>`}
 <p class="fine">出勤由可樂打。儲備的考核也是可樂打，這裡不會出現。</p><div class="err" id="kErr"></div><button class="cta" data-k="send"${c < 10 || x.sent || busy ? ' disabled' : ''}>${x.sent ? '已送出' : busy ? '送出中…' : '送出給可樂'}</button>${mine}</div>`;
}
const leadP = () => KL.r.v.people.find(y => y.id === KL.n);
const PREV = () => { if (isOwner() && VIEW !== '老闆') { toast('這是看排版，不會存'); return 1; } return 0; };
const leadSet = (x, i) => rpc('review_lead_set', { p_token: ME.token, p_period: KL.p, p_employee: x.id, p_item: i, p_score: (x.s || {})[i] ?? null, p_note: (x.n || {})[i] || null });

// 幹部自己的幹部考核。一般員工和儲備的考核是面對面談、在老闆手機上簽，員工 App 沒有這一頁
const loadKM = () => call('lead_rev_my').then(l => { LM = { v: l.v || [], img: {} }; KM = { ...l, p: KM && KM.p || '' }; if (PAGE === 'kaomy' && !SIGN) draw(1); });
function pageKaoMy() {
  const H = (x) => asView() + head('我的幹部考核', `${x ? x + '，' : ''}只有你和可樂看得到`);
  if (!KM) return H() + kLoad('載入中…'); if (!KM.v) return H() + kLoad(kBad(KM));
  const L = [...LM.v].sort((a, b) => a.period < b.period ? 1 : -1);
  if (!L.length) return H() + kLoad('可樂送出之後，分數會出現在這裡。以前的先看舊版。');
  const r = L.find(x => x.period === KM.p) || L.find(x => !x.signed_at) || L[0];
  return H(`${kMon(r.period)}・${kPd(r.period)}`) + `<div class="body"><div class="jump">${L.map(x => `<button data-k="my|${x.period}" aria-pressed="${x === r}">${kMon(x.period)}</button>`).join('')}</div>${lSee(r)}<div class="sec"><h2>考核簽名</h2><span>${r.signed_at ? '已簽名' : '還沒簽'}</span></div><div class="box">${r.signed_at ? lSigned(r, LM) : `<p style="margin:0">看過沒問題再簽。有問題先不要簽，跟可樂說。</p><button class="cta" data-l="sign|${r.id}">簽名</button>`}</div></div>`;
}
function kaoKeep(k, v) {
  if (k[0] === 'n' && K && K.d) K.d.n[k.slice(1)] = v; else if (k[0] === 'c') { if (K) K.cash[k.slice(1)] = v; }
  else if (k === 'lw') { const x = KL && KL.r && KL.r.v && leadP(); if (x) x.word = v; }
  else if (k[0] === 'l') { const x = KL && KL.r && KL.r.v && leadP(); if (x) { x.n = x.n || {}; x.n[k.slice(1)] = v; } }
  else if (K && K.d) K.d[k] = v;
}
function kaoChange(k) {   // 幹部寫完一句離開欄位就存
  const m = /^l(\d+)$/.exec(k); if (!m || PREV()) return; const x = leadP();
  leadSet(x, +m[1]).catch(e => toast('這句沒有存到：' + kErr(e)));
}
function kaoClick(c, b) {
  const [a, x, y] = c.split('|');
  if (a === 'm') { K.m = x; draw(1); if (!K.list[x] || !K.list[x].v) kGet(x).then(() => { if (PAGE === 'kao') draw(1); }); return; }
  if (a === 'one') return openOne(x, y);
  if (a === 'list') { if (K.d && !confirm('改到一半還沒存，要離開嗎？')) return; K.n = ''; K.one = K.d = null; draw(); scrollTo(0, 0); return loadKao(); }
  if (a === 'edit') { kEdit(); draw(); scrollTo(0, 0); return; }
  if (a === 'clr') { const z = K.ink[x]; if (z) z.clear(); return; }
  if (a === 'noedit') { K.d = null; if (!K.one.v.ver) K.n = ''; draw(); scrollTo(0, 0); return; }
  if (a === 'pm') { const O = [...K.one.v.defs.find(z => z.i === +x).opts].sort((p, q) => p - q), v = K.d.s[x], i = v == null ? O.indexOf(80) : Math.min(O.length - 1, Math.max(0, O.indexOf(v) + +y)); K.d.s[x] = O[i]; draw(1); return; }
  if (a === 'save') {
    const r = K.one.v, d = K.d, pay = d.pay.trim() === '' ? null : Number(d.pay.replace(/[,\s]/g, ''));
    if (pay !== null && !(Number.isInteger(pay) && pay >= 0 && pay <= 1e5)) { $('kErr').textContent = '實發金額請填整數'; return; }
    const it = r.items.filter(z => d.s[z.i] !== (kFin(z) ?? null) || d.n[z.i].trim() !== (z.bn || '')).map(z => ({ i: z.i, s: d.s[z.i], n: d.n[z.i] }));
    busy = true; draw(1);
    rpc('review_owner_save', { p_token: ME.token, p_period: r.period, p_employee: r.employee_id, p_ver: r.ver, p_items: it, p_pay: pay, p_pay_note: d.pn || null, p_word: d.word || null })
      .then(v => { busy = false; K.one = { v }; K.d = null; D.at = 0; toast(r.signed_at && !v.signed_at ? '存好了，要請他重新簽名' : '存好了'); draw(); scrollTo(0, 0); }, kFix);
    return;
  }
  const go = (fn, args, t) => { busy = true; const B = document.querySelectorAll('.tkp .cta'); B.forEach(z => { z.disabled = true; }); return rpc(fn, { p_token: ME.token, p_id: K.one.v.id, ...args }).then(() => { busy = false; toast(t); kRe(); }, kFix); };
  if (a === 'sign1' || a === 'sign2') {
    const r = K.one.v, z = K.ink[a === 'sign1' ? 1 : 2]; if (!z || z.ink < 30) { toast('請先簽名'); return; }
    if (!confirm(a === 'sign1' ? '確認考核內容並簽名？' : '確認已領取獎金並簽收？簽收後這張就鎖住，不能再改。')) return;
    return a === 'sign1' ? go('review_sign_here', { p_ver: r.ver, p_image: z.png() }, '簽好了') : go('review_cash', { p_rows: r.cash_draft, p_image: z.png() }, '簽收好了');
  }
  if (a === 'cash' || a === 'nocash') {
    const r = K.one.v, R = a === 'nocash' ? [] : CASH.map((t, i) => ({ t: kMon(r.period) + t, a: String(K.cash[i] || '').replace(/[,\s]/g, '') })).filter(z => z.a !== '' && z.a !== '0').map(z => ({ ...z, a: Number(z.a) }));
    if (a === 'cash' && !R.length) { $('kErr').textContent = '先填金額；沒有的話按「這個月沒有現金獎金」'; return; }
    if (R.some(z => !(Number.isInteger(z.a) && z.a > 0 && z.a <= 1e6))) { $('kErr').textContent = '金額請填整數'; return; }
    busy = true; draw(1); return rpc('review_cash_set', { p_token: ME.token, p_id: r.id, p_rows: R }).then(() => { busy = false; r.cash_draft = R; K.cf = 0; draw(1); }, kFix);
  }
  if (a === 'recash') { const r = K.one.v; K.cash = {}; (r.cash_draft || []).forEach(c => { const i = CASH.findIndex(t => c.t.endsWith(t)); if (i >= 0) K.cash[i] = String(c.a); }); K.cf = 1; draw(1); return; }
  if (a === 'end') { if (!confirm('按確定之後，這張考核會鎖住不能再改。')) return; return go('review_cash', { p_rows: [], p_image: null }, '鎖住了'); }
  if (a === 'lm') { KL = { p: x, n: '', r: null }; draw(); return loadLead(); }
  if (a === 'lp') { KL.n = x; draw(); scrollTo(0, 0); return; }
  if (a === 'sc') { if (PREV()) return; const p = leadP(), i = +x, was = (p.s || {})[i]; p.s = p.s || {}; p.s[i] = +y; draw(1); leadSet(p, i).catch(e => { if (was == null) delete p.s[i]; else p.s[i] = was; draw(1); toast('這項沒有存到：' + kErr(e)); }); return; }
  if (a === 'send') {
    if (PREV()) return; const p = leadP(); if (!confirm(`${p.name}的考核送給可樂？送出之後就不能改。`)) return;
    busy = true; draw(1);
    rpc('review_lead_submit', { p_token: ME.token, p_period: KL.p, p_employee: p.id, p_word: p.word || null }).then(() => { busy = false; p.sent = true; D.at = 0; toast('送出了'); const q = KL.r.v.people.find(z => !z.sent); if (q) KL.n = q.id; draw(); scrollTo(0, 0); }, e => { busy = false; draw(1); const z = $('kErr'); if (z) z.textContent = kErr(e); });
    return;
  }
  if (a === 'my') { KM.p = x; draw(1); return; }
}

// ---------- 公告 ----------
const AKIND = ['總部公告', '薪資福利'];
const freshAF = () => ({ key: newKey(), kind: AKIND[0], title: '', body: '', files: [], to: '兩店', own: {} });
let A = null, AF = null;
const AMSG = { ...KMSG, name_required: '請填名稱', body_required: '放 PDF、照片，或是打內容', own_required: '有人的內容還沒填', people_required: '沒有選到人', not_found: '這則已經變動或結束，請重新打開看看', already_signed: '已經有人簽了，不能這樣改' };
const aErr = e => AMSG[e.code] || kErr(e);
const loadAnn = () => call('ann_load').then(r => { A.r = r; if (PAGE === 'ann' && !SIGN && !AF && !A.id) draw(1); });
const openAnn = (id, who) => { A.id = id; A.who = who || ''; A.one = null; draw(); scrollTo(0, 0); return call('ann_open', { p_id: +id, p_employee: who || null }).then(r => { if (A.id !== id) return; A.one = r; if (PAGE === 'ann' && !SIGN) draw(1); if (r.v && r.v.files) loadDoc(id, r.v.files); }); };
// PDF 和照片畫好之後留著，重畫頁面直接放回去
function loadDoc(id, n) {
  A.doc = A.doc || {}; if (A.doc[id]) return; const el = A.doc[id] = document.createElement('div'); el.className = 'pdf'; el.innerHTML = '<p class="fine">公告載入中…</p>'; annAfter();
  const bad = () => { delete A.doc[id]; el.innerHTML = '<p class="fine">沒有讀到，回上一頁再打開一次。</p>'; };
  (async () => {
    const F = []; for (let i = 1; i <= n; i++) { const r = await call('ann_file', { p_id: +id, p_n: i }); if (!r.v) return bad(); F.push(r.v); }
    el.innerHTML = '';
    for (const x of F) {
      if (x.mime !== 'application/pdf') { const im = new Image(); im.alt = '公告內容'; im.src = `data:${x.mime};base64,${x.data}`; el.appendChild(im); continue; }
      const P = await pdfLib(), doc = await P.getDocument({ data: Uint8Array.from(atob(x.data), c => c.charCodeAt(0)), isEvalSupported: false }).promise, w = el.clientWidth || Math.min(innerWidth, 480) - 40, k = Math.min(3, (devicePixelRatio || 1) * 1.5);
      for (let i = 1; i <= doc.numPages; i++) { const pg = await doc.getPage(i), v = pg.getViewport({ scale: w / pg.getViewport({ scale: 1 }).width * k }), cv = document.createElement('canvas'); cv.width = v.width; cv.height = v.height; el.appendChild(cv); await pg.render({ canvasContext: cv.getContext('2d'), viewport: v }).promise; }
    }
  })().catch(bad);
}
const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
const pdfLib = () => window.pdfjsLib ? Promise.resolve(window.pdfjsLib) : new Promise((ok, no) => { const s = document.createElement('script'); s.src = PDFJS + 'pdf.min.js'; s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js'; ok(window.pdfjsLib); }; s.onerror = no; document.head.appendChild(s); });
const annAfter = () => { const h = $('annDoc'), d = A && A.doc && A.doc[A.id]; if (h && d && d.parentNode !== h) h.replaceChildren(d); };
const aDate = t => { const d = when(t); return +d.slice(5, 7) + '/' + +d.slice(8, 10); };
const aRow = (x, sub, pl, red) => `<button class="row" data-an="open|${x.id}"><span class="dot" style="--c:${x.kind === AKIND[0] ? C.sky : C.tea}">${ic(x.kind === AKIND[0] ? 'note' : 'coin')}</span><span><b>${esc(x.title)}</b><small>${sub}</small></span><span class="pill${red ? ' red' : ''}">${pl}</span></button>`;
const aNo = x => x.people.filter(p => !p.signed_at && !p.left);
const aSec = (t, u, L, none) => `<div class="sec"><h2>${t}</h2><span>${u}</span></div>${L.length ? `<div class="list">${L.join('')}</div>` : `<div class="box"><p class="fine" style="margin:0">${none}</p></div>`}`;
const aNames = L => `<div class="who">${L.map(n => `<span>${esc(n)}</span>`).join('')}</div>`;
function pageAnn() {
  if (!A) A = { r: null, id: '', one: null };
  if (AF) return pageAnnNew(); if (A.id) return pageAnnOne();
  const o = VIEW === '老闆', H = asView() + head('公告', o ? '誰還沒簽、簽過的內容都在這裡' : '簽完不會不見，隨時可以回來看'), r = A.r;
  if (!r) return H + kLoad('載入中…'); if (!r.v) return H + kLoad(kBad(r));
  if (o) {
    const L = r.v.all || [], un = L.filter(x => !x.closed && aNo(x).length), ok = L.filter(x => !un.includes(x));
    const sub = x => STORES.map(s => `${s} ${aNo(x).filter(p => p.store === s).length} 位`).join('・') + '沒簽', cnt = x => `${x.people.filter(p => p.signed_at).length}／${x.people.length}`;
    return H + `<div class="body"><button class="cta" style="margin-top:0" data-an="new">發公告</button>${aSec('還有人沒簽', `${un.length} 則`, un.map(x => aRow(x, sub(x), cnt(x), 1)), '沒有在等簽名的公告。')}${aSec('簽完和結束的', '內容和簽名都留著', ok.map(x => aRow(x, `${x.kind}・${aDate(x.at)} 發${x.closed && aNo(x).length ? '・已結束' : ''}`, cnt(x))), '還沒有。以前的公告還在舊版，沒有搬過來。')}</div>`;
  }
  const M = r.v.mine, un = M.filter(x => !x.signed_at), ok = M.filter(x => x.signed_at), sh = r.v.shop || [];
  return H + `<div class="body">${aSec('還沒簽', `${un.length} 則`, un.map(x => aRow(x, `${x.kind}・${aDate(x.at)} 發`, '去簽名', 1)), '都簽完了。')}${aSec('簽過的', `${ok.length} 則，點進去可以再看`, ok.map(x => aRow(x, `${x.kind}・${aDate(x.signed_at)} 簽名`, '再看一次')), '還沒有。以前簽的先看舊版。')}
 ${VIEW === '幹部' && sh.length ? `<div class="sec"><h2>店裡誰還沒簽</h2><span>${esc(myStore())}</span></div><div class="box">${sh.map(x => `<b>${esc(x.title)}</b><div style="margin-bottom:14px">${aNames(x.no)}</div>`).join('')}<button class="cta g" style="margin-top:0" data-an="remind">複製提醒訊息</button></div>` : ''}</div>`;
}
function pageAnnOne() {
  const o = VIEW === '老闆', it = o && A.r && A.r.v && (A.r.v.all || []).find(x => String(x.id) === String(A.id)), r = A.one;
  const H = (t, x) => asView() + `<div class="kh"><button class="bk" data-an="${A.who ? 'open|' + A.id : 'list'}">‹ ${A.who ? '回這則公告' : '公告'}</button><h2>${t}</h2><p>${x || ''}</p></div>`;
  if (!r) return H('公告') + kLoad('載入中…'); if (!r.v) return H('公告') + kLoad(r.err === 'not_found' ? '這則公告已經不在了。' : kBad(r));
  const v = r.v, own = v.own && `<div class="paper"><h3>${esc(v.name)}的${esc(v.title)}</h3>${v.own.split('\n').filter(x => x.trim()).map(x => { const m = /^([^：:]{1,20})[：:]\s*(.+)$/.exec(x.trim()); return m ? `<div class="ln"><span>${esc(m[1])}</span><b>${esc(m[2])}</b></div>` : `<p class="wd" style="margin:8px 0">${esc(x.trim())}</p>`; }).join('')}<p>${o ? '只有你和他看得到。' : '只有你和可樂看得到。'}</p></div>`;
  const body = `${v.body ? `<div class="paper wd${v.files || own ? ' mb' : ''}">${esc(v.body)}</div>` : ''}${v.files ? `<div id="annDoc" class="${own ? 'mb' : ''}"></div>` : ''}${own || ''}`;
  const sg = v.name && `<div class="sec"><h2>${o ? esc(v.name) + '的簽名' : v.signed_at ? '我的簽名' : '看完簽名'}</h2><span>${v.signed_at ? '隨時可以回來看' : '還沒簽'}</span></div><div class="box">${v.signed_at ? `<div class="okd" style="margin-top:0">${v.image ? `<img src="${esc(v.image)}" alt="簽名">` : ic('check')}<span>${esc(v.name)} 已簽名<br>${when(v.signed_at)}</span></div>` : o ? '<p class="fine" style="margin:0">還沒簽。</p>' : '<p style="margin:0">我已經看過上面的公告。</p><button class="cta" data-an="sign">簽名</button>'}</div>`;
  if (!o || A.who) return H(esc(v.title), `${v.kind}・${aDate(v.at)} 發`) + `<div class="body">${body}${sg || ''}</div>`;
  const P = it ? it.people : [], any = P.some(p => p.signed_at);
  return H(esc(v.title), `${v.kind}・${aDate(v.at)} 發${v.closed ? '・已結束簽名' : ''}`) + `<div class="body">${body || ''}${v.kind === AKIND[1] ? '<div class="box"><p style="margin:0">這種公告每個人的內容不一樣。點名字看他那一份，員工只看得到自己的。</p></div>' : ''}
 ${STORES.filter(s => P.some(p => p.store === s)).map(s => { const Q = P.filter(p => p.store === s), N = Q.filter(p => !p.signed_at); return `<div class="sec"><h2>${s}</h2><span>已簽 ${Q.length - N.length}／${Q.length}</span></div><div class="box">${N.length ? `<b>還沒簽</b><div class="who">${N.map(p => `<button data-an="who|${esc(p.id)}">${esc(p.name)}${p.left ? '（離職）' : ''}</button>`).join('')}</div>` : '<b>都簽完了</b>'}${Q.length > N.length ? `<details class="gd2"><summary>簽過的 ${Q.length - N.length} 位，點名字看簽名</summary><div class="who">${Q.filter(p => p.signed_at).map(p => `<button data-an="who|${esc(p.id)}">${esc(p.name)}　${aDate(p.signed_at)}</button>`).join('')}</div></details>` : ''}</div>`; }).join('')}
 ${!v.closed && it && aNo(it).length ? '<button class="cta" data-an="remind">複製提醒訊息</button>' : ''}<button class="cta g" data-an="set|${v.closed ? 'open' : 'close'}">${v.closed ? '重新開放簽名' : '結束簽名'}</button>${any ? '' : '<button class="cta g" data-an="set|void">發錯了，作廢</button>'}</div>`;
}
const aTo = () => (SL.ppl || []).filter(x => x.status === '在職' && (AF.to === '兩店' || x.store === AF.to));
const aOwn = x => AF.own[x.id] ?? `職等：${x.grade || ''}\n目前薪資：${x.current_salary ? f(x.current_salary) + ' 元' : ''}`;
function pageAnnNew() {
  const v = AF, sal = v.kind === AKIND[1], P = aTo();
  return `<div class="kh"><button class="bk" data-an="nonew">‹ 公告</button><h2>發公告</h2><p>發出去，他們的 App 就會出現</p></div><div class="body"><div class="box"><div class="fl">種類<div class="cs">${AKIND.map(k => `<button data-an="kind|${k}" aria-pressed="${k === v.kind}">${k}</button>`).join('')}</div><p class="fine" style="margin:6px 0 0">${sal ? '每個人一份自己的內容，員工只看得到自己的。' : '大家看同一份，可以放總部的 PDF 或照片。'}</p></div>${inp('a_title', '名稱', v.title, 'maxlength="80" placeholder="例：1 月出勤規定"')}<div class="fl">給誰<div class="cs">${['兩店', ...STORES].map(k => `<button data-an="to|${k}" aria-pressed="${k === v.to}">${k}</button>`).join('')}</div><p class="fine" style="margin:6px 0 0">${SL.ppl ? `在職的 ${P.length} 位，含幹部。` : '名單載入中…'}</p></div>
 <div class="fl">PDF 或照片${sal ? ' <em>可以不放</em>' : ''}<label class="cta g up">選檔案<input type="file" id="aFile" accept="application/pdf,image/*" multiple></label>${v.files.map((x, i) => `<div class="ln"><span>${esc(x.name)}</span><button class="ckb2" data-an="rmf|${i}">拿掉</button></div>`).join('')}</div><label class="fl">${sal ? '共同的說明' : '內容'} <em>${sal ? '可以不填' : '有放檔案可以不填'}</em><textarea data-in="a_body" maxlength="20000">${esc(v.body)}</textarea></label></div>
 ${sal ? `<div class="sec"><h2>每個人自己的內容</h2><span>${P.length} 位</span></div><p class="fine" style="margin:0 0 10px">一行一項，寫成「項目：內容」。先帶了現在的職等和薪資，要改就直接改。</p>${P.map(x => `<div class="box"><label class="fl">${esc(x.name)} <em>${x.store}</em><textarea class="sm" data-in="a_o${esc(x.id)}" maxlength="4000">${esc(aOwn(x))}</textarea></label></div>`).join('')}` : ''}
 <div class="err" id="aErr"></div><button class="cta" data-an="post"${busy ? ' disabled' : ''}>${busy ? '發布中…' : `發給 ${P.length} 位`}</button></div>`;
}
const annKeep = (k, v) => { if (!AF) return; if (k[0] === 'o') AF.own[k.slice(1)] = v; else AF[k] = v; };
// 照片縮到 1600 px；PDF 原樣，一個最多 7 MB
const readFile = x => new Promise((ok, no) => {
  const r = new FileReader(); r.onerror = no;
  r.onload = () => { const u = r.result; if (x.type === 'application/pdf') return ok({ name: x.name, mime: x.type, data: u.split(',')[1] }); const im = new Image(); im.onerror = no; im.onload = () => { const k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); ok({ name: x.name, mime: 'image/jpeg', data: c.toDataURL('image/jpeg', .85).split(',')[1] }); }; im.src = u; };
  r.readAsDataURL(x);
});
function annFile(el) {
  const L = [...el.files]; keep(); el.value = '';
  if (L.some(x => x.type !== 'application/pdf' && !/^image\//.test(x.type))) { toast('只能放 PDF 或照片'); return; }
  if (L.some(x => x.type === 'application/pdf' && x.size > 7e6)) { toast('PDF 太大，一個最多 7 MB'); return; }
  if (AF.files.length + L.length > 10) { toast('最多放 10 個'); return; }
  Promise.all(L.map(readFile)).then(R => { AF.files.push(...R); keep(); draw(1); }, () => toast('有檔案讀不到，換一個試試'));
}
function annClick(c, b) {
  const [a, x] = c.split('|'), o = VIEW === '老闆';
  if (a === 'list') { A.id = A.who = ''; A.one = null; draw(); scrollTo(0, 0); return loadAnn(); }
  if (a === 'open') return openAnn(x);
  if (a === 'who') return openAnn(A.id, x);
  if (a === 'new') { AF = freshAF(); draw(); scrollTo(0, 0); if (!SL.ppl) call('staff_master', { p_store: null, p_show_inactive: true, p_q: null }).then(r => { if (r.v) SL.ppl = r.v.filter(z => z.system_role !== '老闆' && (z.status !== '離職' || (z.leave_date && z.leave_date > addDaysYmd(today(), -90)))); if (AF && PAGE === 'ann') { keep(); draw(1); } }); return; }
  if (a === 'nonew') { if ((AF.title || AF.body || AF.files.length) && !confirm('還沒發出去，要離開嗎？')) return; AF = null; draw(); scrollTo(0, 0); return; }
  if (a === 'kind') { AF.kind = x; draw(1); return; }
  if (a === 'to') { AF.to = x; draw(1); return; }
  if (a === 'rmf') { AF.files.splice(+x, 1); draw(1); return; }
  if (a === 'remind') {
    const L = o ? [A.r.v.all.find(z => String(z.id) === String(A.id))].map(z => ({ title: z.title, no: aNo(z).map(p => p.name) })) : A.r.v.shop;
    const t = L.map(z => `「${z.title}」還沒簽名：${z.no.join('、')}`).join('\n') + '\n請打開我喜歡上班 App，在公告裡簽名。';
    navigator.clipboard.writeText(t).then(() => toast('複製好了，貼到 LINE 就可以'), () => toast('這支手機不能自動複製')); return;
  }
  if (a === 'set') {
    if (!confirm({ close: '結束簽名？還沒簽的人就不用簽了，內容還看得到。', open: '重新開放簽名？還沒簽的人會再看到。', void: '作廢這則公告？大家都會看不到。' }[x])) return; b.disabled = true;
    rpc('ann_set', { p_token: ME.token, p_id: +A.id, p_act: x }).then(() => { D.at = 0; toast(x === 'void' ? '作廢了' : x === 'close' ? '結束了' : '重新開放了'); if (x === 'void') annClick('list'); else loadAnn().then(() => openAnn(A.id)); }, e => { b.disabled = false; toast(aErr(e)); }); return;
  }
  if (a === 'sign') { const v = A.one.v; if (PREV()) return; return openSign({ title: '公告簽名', sub: v.title, name: ME.name, store: ME.store, body: '', say: `我已經看過「${v.title}」的內容。`, go: img => rpc('ann_sign', { p_token: ME.token, p_id: v.id, p_image: img }), done: () => { D.at = 0; openAnn(A.id); loadAnn(); }, err: aErr }); }
  if (a === 'post') {
    const v = AF, sal = v.kind === AKIND[1], P = aTo(), miss = !v.title.trim() ? '請填名稱' : !P.length ? '名單還沒讀到，等一下再按' : !sal && !v.files.length && !v.body.trim() ? '放 PDF、照片，或是打內容' : sal && P.some(z => !aOwn(z).trim()) ? '有人的內容還沒填' : '';
    if (miss) { $('aErr').textContent = miss; return; } if (!confirm(`「${v.title.trim()}」發給 ${P.length} 位？`)) return;
    busy = true; draw(1);
    rpc('ann_create', { p_token: ME.token, p_key: v.key, p_kind: v.kind, p_title: v.title, p_body: v.body || null, p_files: v.files.map(z => ({ mime: z.mime, data: z.data })), p_people: P.map(z => ({ id: z.id, own: sal ? aOwn(z) : null })) })
      .then(() => { busy = false; AF = null; D.at = 0; toast('發出去了'); A.r = null; draw(); scrollTo(0, 0); loadAnn(); }, e => { busy = false; draw(1); const z = $('aErr'); if (z) z.textContent = aErr(e); });
  }
}
