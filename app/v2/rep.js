// 老闆月報表：淨利、人員、營收、來客數和客單價、柚香307、熱銷商品、耗損、支出。只有老闆看得到（資料庫擋）。
// 來客數、客單價在這裡填；其他從原本的檔案同步進來。沒有的就寫「還沒有資料」，不補 0。
'use strict';
const freshRP = () => ({ r: null, to: addMonths(today().slice(0, 7), -1), i: 4, s: 2, k: 0, all: 0, wa: 0, demo: 0, ed: null });
let RP = null;
// 一次看 4 個月，第一次打開停在最近一個有營收的月份
const loadRep = () => { const t = RP.to; return call('report_load', { p_to: t }).then(r => {
  if (!RP || RP.to !== t) return;
  if (r.v && !RP.r) for (let i = 4; i > 0; i--) if (STORES.some(s => r.v.months[i].stores[s].revenue != null)) { RP.i = i; break; }
  RP.r = r; if (PAGE === 'rep') draw(1);
}); };
const JP = ['淨利', '人員', '營收', '來客數', '柚香307', '熱銷商品', '耗損', '支出'], HK = ['賣最好', '賣最差', '毛利率高', '賺最多'];

// 假數字，只用來看排版。不會存進資料庫，也不是真的
function repDemo() {
  const M = [{ rev: [952000, 1064000], net: [71400, 86300], lab: [326400, 354700], los: [18600, 22400], ppl: [15, 15], hr: [1890, 2010], kh: [86, 84], g: [9850, 11700], mv: [[1, 0], [0, 0]], cu: [3120, 3340] },
    { rev: [918000, 1046000], net: [62400, 71800], lab: [323500, 358600], los: [17200, 20800], ppl: [15, 14], hr: [1870, 2040], kh: [85, 86], g: [9620, 11580], mv: [[0, 0], [0, 1]], cu: [2980, 3250] },
    { rev: [884000, 1012000], net: [38500, 52300], lab: [319900, 356600], los: [21900, 24700], ppl: [15, 14], hr: [1850, 2020], kh: [83, 85], g: [9400, 11200], mv: [[1, 1], [0, 0]], cu: [2810, 3060] },
    { rev: [896000, 1038000], net: [41000, 55000], lab: [324200, 365800], los: [19400, 23100], ppl: [15, 14], hr: [1860, 2050], kh: [84, 85], g: [9310, 11390], mv: [[1, 1], [1, 1]], cu: [2890, 3180], no: '還缺總部請款單、勞健保，數字還會變少' }];
  const HT = [['八曜和茶', 3020, 2910, 35, .74], ['和風308', 1150, 990, 60, .55], ['505清香', 960, 1010, 35, .72], ['明日清爽茶', 880, 790, 50, .66], ['柚香菌', 720, 860, 65, .58], ['極上307清香', 540, 510, 35, .7], ['牧場505茶乳', 430, 360, 60, .49], ['覺醒奶茶', 310, 350, 55, .57], ['八曜雙Ｃ', 170, 150, 70, .51], ['樂多308', 120, 90, 60, .53], ['冬戀奶茶', 75, 80, 65, .46], ['明日樂多', 60, 70, 60, .5]];
  const to = addMonths(today().slice(0, 7), -1), ym = i => addMonths(to, i - 4), WT = [['鮮奶', .5], ['白玉', .38], ['檸檬汁', .12]], hot = [];
  const months = [{ month: ym(0), days: 30, stores: {} }, ...M.map((x, j) => ({ month: ym(j + 1), days: +monthEnd(ym(j + 1)).slice(8), stores: Object.fromEntries(STORES.map((s, k) => {
    const rate = [12, 10][k], pay = Math.round(x.cu[k] * 67 * rate / 100 * .3 * .95);
    hot.push([ym(j + 1), s, '柚香覺醒307', x.cu[k], 65, 40], ...HT.map((h, n) => [ym(j + 1), s, h[0], Math.round(h[k + 1] * [1.07, 1.04, .97, 1][j] * (1 + ((n * 7 + j * 3 + k) % 5 - 2) * .03)), h[3], Math.round(h[3] * h[4])]));
    return [s, { revenue: x.rev[k], rev_net: Math.round(x.rev[k] / 1.05), labor: x.lab[k], net: x.net[k], hours: x.hr[k], waste: x.los[k], expense: Math.round(x.rev[k] * .021 / 100) * 100, advance: k ? 0 : 1200, closed: !x.no, missing: x.no || null,
      guests: x.g[k], ticket: null, ppl: x.ppl[k], joined: x.mv[k][0], gone: x.mv[k][1], score: x.kh[k], app_exp: null,
      citrus: { cups: x.cu[k], rate, cut: 100, rows: (k ? [['幹部丙', '幹部', 100], ['儲備丁', '儲備', 90]] : [['幹部甲', '幹部', 100]]).map(r => ({ n: r[0], k: r[1], c: r[2], p: Math.round(pay * r[2] / 100) })) },
      wtop: WT.map(w => ({ n: w[0], a: Math.round(x.los[k] * w[1]) })) }];
  })) }))];
  return { months, hot };
}
const rData = () => RP.demo ? RP.demo : RP.r && RP.r.v;
const two = (x, k) => STORES.map(s => { const v = (x.stores[s] || {})[k]; return v == null ? null : +v; }), plus = a => a[0] == null || a[1] == null ? null : a[0] + a[1], all3 = a => [...a, plus(a)];
const nd = '<span class="nd">—</span>', cell = (v, g) => v == null || !isFinite(v) ? nd : g(v), pct1 = (a, b) => a == null || !b ? null : a / b * 100;
const diff = (a, b, d) => a.map((v, i) => v == null || b[i] == null ? null : +(v - b[i]).toFixed(d || 0)), dfx = n => n === 0 ? '一樣' : `<span${n < 0 ? ' class="w"' : ''}>${n > 0 ? '多' : '少'} ${f(Math.abs(n))}</span>`;
const rTab = (R, only2) => { const L = R.filter(r => r[1].some(v => v != null)); return L.length ? `<table class="num"><thead><tr><th></th><th>熱河</th><th>鳳山中山</th>${only2 ? '' : '<th>兩店</th>'}</tr></thead><tbody>${L.map(([t, a, g]) => `<tr><td>${t}</td>${(only2 ? a.slice(0, 2) : a).map(v => `<td>${cell(v, g)}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '<p class="fine">還沒有資料。</p>'; };
const ticketOf = x => { const g = two(x, 'guests'), t = two(x, 'ticket'), r = two(x, 'revenue'), c = [0, 1].map(i => t[i] ?? (g[i] && r[i] != null ? r[i] / g[i] : null)), s = plus(g); return [...c, s && c[0] != null && c[1] != null ? (c[0] * g[0] + c[1] * g[1]) / s : null]; };
const mn = m => +m.slice(5) + ' 月';
const UN = ['cc', 'g', '個'];
// 報廢表：只有數量，兩店同一項放一列，cc、g、個分開排
function repWaste(x) {
  const o = {}; STORES.forEach((s, i) => x.stores[s].wtop.forEach(w => { if (w.q == null) return; (o[w.n] = o[w.n] || { n: w.n, u: w.u, v: [null, null] }).v[i] = +w.q; }));
  const L = Object.values(o).sort((a, b) => UN.indexOf(a.u) - UN.indexOf(b.u) || (b.v[0] + b.v[1]) - (a.v[0] + a.v[1]));
  if (!L.length) return '';
  return `<div style="margin-top:8px">${rTab((RP.wa ? L : L.slice(0, 6)).map(z => [`${esc(z.n)}（${z.u}）`, [...z.v, (z.v[0] || 0) + (z.v[1] || 0)], f]))}</div>${L.length > 6 ? `<button class="more" data-r="wa">${RP.wa ? '只看前 6 項' : `看全部 ${L.length} 項`}</button>` : ''}<p class="fine">照兩店報廢表加起來的，表上只有數量，沒有金額。</p>`;
}

function repHot(x, p) {
  const { s, k } = RP, S = s === 2 ? STORES : [STORES[s]], A = (m) => { const o = {}; rData().hot.forEach(h => { if (h[0] === m && S.includes(h[1])) { const z = o[h[2]] || (o[h[2]] = { n: h[2], c: 0, price: h[4], pf: h[5] }); z.c += h[3]; } }); return o; };
  const now = A(x.month), was = p ? A(p.month) : {}, v = z => k === 2 ? (z.price && z.pf != null ? z.pf / z.price * 100 : null) : k === 3 ? (z.pf == null ? null : z.pf * z.c) : z.c;
  const L = Object.values(now).filter(z => z.c > 0 && v(z) != null).sort((a, b) => k === 1 ? v(a) - v(b) : v(b) - v(a));
  if (!Object.keys(now).length) return '<p class="fine">還沒有資料。</p>';
  return `<div class="cs">${['熱河', '鳳山中山', '兩店'].map((t, i) => `<button data-r="s|${i}" aria-pressed="${i === s}">${t}</button>`).join('')}</div><div class="cs" style="margin-bottom:10px">${HK.map((t, i) => `<button data-r="k|${i}" aria-pressed="${i === k}">${t}</button>`).join('')}</div>${(RP.all ? L : L.slice(0, 5)).map((z, i) => `<div class="hot"><i>${i + 1}</i><span>${esc(z.n)}<small>${k === 2 ? `一杯賺 ${Math.round(z.pf)} 元，賣 ${f(z.c)} 杯` : k === 3 ? `賣 ${f(z.c)} 杯` : was[z.n] ? `比 ${mn(p.month)}${dfx(z.c - was[z.n].c)}${z.c === was[z.n].c ? '' : ' 杯'}` : ''}</small></span><b>${k === 2 ? v(z).toFixed(0) + '%' : k === 3 ? money(Math.round(v(z))) : f(z.c) + ' 杯'}</b></div>`).join('') || '<p class="fine">還沒有售價和成本，算不出來。</p>'}${L.length > 5 ? `<button class="more" data-r="all">${RP.all ? '只看前 5 名' : `看全部 ${L.length} 項`}</button>` : ''}`;
}
function pageRep() {
  if (!RP) RP = freshRP();
  const d = rData(), H = head('月報表', '選月份，兩店一起看，只有你看得到');
  if (!d) return H + `<div class="body"><div class="box"><p class="fine" style="margin:0">${RP.r ? kBad(RP.r) : '載入中…'}</p></div></div>`;
  const M = d.months, x = M[RP.i], p = M[RP.i - 1], net = two(x, 'net'), t = plus(net), sh = M.slice(1), N = sh.map(y => plus(two(y, 'net'))), hi = Math.max(1, ...N.map(v => v || 0)), rev = two(x, 'revenue'), rn = two(x, 'rev_net');
  const done = y => STORES.every(s => (y.stores[s] || {}).closed), has = y => plus(two(y, 'net')) != null, wait = y => !has(y) && STORES.some(s => (y.stores[s] || {}).missing), q = p && plus(two(p, 'net')), miss = STORES.map(s => x.stores[s].missing ? (RP.demo ? '' : s + '：') + x.stores[s].missing : '').filter((v, i, a) => v && a.indexOf(v) === i).join('；');
  const lab = two(x, 'labor'), g = two(x, 'guests'), pg = p && p.stores[STORES[0]] ? two(p, 'guests') : [null, null], tk = ticketOf(x), ptk = p && p.stores[STORES[0]] ? ticketOf(p) : [null, null, null];
  const cu = [0, 1].map(i => x.stores[STORES[i]].citrus), cc = cu.map(c => c && c.cups != null ? c.cups : null), pc = p && p.stores[STORES[0]] ? STORES.map(s => { const c = p.stores[s].citrus; return c && c.cups != null ? c.cups : null; }) : [null, null];
  const ws = two(x, 'waste'), mv = STORES.map(s => { const y = x.stores[s], a = [y.joined ? `新進 ${y.joined} 位` : '', y.gone ? `離職 ${y.gone} 位` : ''].filter(Boolean); return `${s}${a.length ? a.join('、') : '沒有新進和離職'}`; }).join('，');
  const ap = two(x, 'app_exp'), empty = !RP.demo && !M.some(y => STORES.some(s => (y.stores[s] || {}).revenue != null)), i1 = n => f(Math.round(n)), m1 = n => money(Math.round(n)), E = RP.ed;
  const wt = STORES.map(s => x.stores[s].wtop.some(w => w.a != null) ? `${s}最多的是${x.stores[s].wtop.slice(0, 3).map(w => `${esc(w.n)} ${money(Math.round(w.a))}`).join('、')}` : '').filter(Boolean).join('；');
  return H + `<div class="body">${RP.demo ? '<div class="box dm"><b>這些是假數字，只給你看排版。</b><button class="cta g" data-r="real">看真的</button></div>' : empty ? '<div class="box dm"><b>損益、柚香、熱銷、耗損、支出還沒搬進來。</b><p class="fine">人數和考核是新版現在有的資料。來客數可以先填。</p><button class="cta g" data-r="demo">用假數字看排版</button></div>' : ''}
 <div class="box money"><div class="net1"><span>${x.month.slice(0, 4)} 年 ${mn(x.month)}兩店淨利</span><i class="${(has(x) || wait(x)) && !done(x) ? 'no' : ''}">${wait(x) ? '還沒結完' : !has(x) ? '還沒有資料' : done(x) ? '帳都齊了' : '還沒結完'}</i></div><div class="net2">${t == null ? '—' : money(Math.round(t))}</div><div class="net3">${miss ? esc(miss) : t != null && q != null ? (t === q ? `跟 ${mn(p.month)}一樣` : `比 ${mn(p.month)}${t < q ? '少' : '多'} ${m1(Math.abs(t - q))}`) : '點下面的月份可以換'}</div>
 <div class="mon">${sh.map((y, i) => `<button class="${(has(y) || wait(y)) && !done(y) ? 'no' : ''}" data-r="i|${i + 1}" aria-pressed="${i + 1 === RP.i}"><u style="height:${N[i] > 0 ? Math.max(4, Math.round(N[i] / hi * 62)) : 2}px"></u>${mn(y.month)}<small>${wait(y) ? '還沒結完' : !has(y) ? '沒有資料' : done(y) ? '' : '還沒結完'}</small></button>`).join('')}</div>${RP.demo ? '' : `<div class="two2 eq" style="margin-top:10px"><button class="cta g" data-r="to|-4"${d.first && sh[0].month <= d.first ? ' disabled' : ''}>‹ 更早的</button><button class="cta g" data-r="to|4"${RP.to >= addMonths(today().slice(0, 7), -1) ? ' disabled' : ''}>比較新的 ›</button></div>`}</div>
 <div class="jump" style="margin-top:12px">${JP.map((n, i) => `<button data-r="jp|${i}">${n}</button>`).join('')}</div><div class="box rep">
 <h3 id="rp0">淨利</h3>${rTab([['淨利', all3(net), m1], ['淨利率', [...[0, 1].map(i => pct1(net[i], rn[i])), pct1(t, plus(rn))], v => v.toFixed(1) + '%']])}
 <h3 id="rp1">人員</h3>${rTab([['人事成本', all3(lab), m1], ['人事率', [...[0, 1].map(i => pct1(lab[i], rn[i])), pct1(plus(lab), plus(rn))], v => v.toFixed(1) + '%'], ['在職', all3(two(x, 'ppl')), v => f(v) + ' 位'], ['總工時', all3(two(x, 'hours')), i1], ['平均考核', [...two(x, 'score'), null], v => v + ' 分']])}<p class="fine">${mv}。</p>
 <h3 id="rp2">營收</h3>${rTab([['營收', all3(rev), m1], ['一天平均', all3(rev).map(v => v == null ? null : v / x.days), m1]])}
 <h3 id="rp3">來客數、客單價</h3>${E ? `<div class="rted">${STORES.map((s, i) => `<b>${s}</b>${inp('r_g' + i, '來客數', E['g' + i], 'inputmode="numeric" placeholder="例：9300"')}${inp('r_t' + i, '客單價', E['t' + i], 'inputmode="decimal" placeholder="例：118.5"', 1)}`).join('')}</div><p class="fine">照收銀機關帳紀錄的數字填。客單價空著就用營收除來客數。來客數清空就是刪掉那個月的。</p><div class="err" id="rpErr"></div><div class="two2 eq"><button class="cta g" data-r="noed">不改了</button><button class="cta" data-r="save"${busy ? ' disabled' : ''}>${busy ? '存檔中…' : '儲存'}</button></div>`
      : `${rTab([['來客數', all3(g), i1], [`比 ${p ? mn(p.month) : ''}`, diff(all3(g), all3(pg)), dfx], ['客單價', tk, v => `<span class="amt">${v.toFixed(1)}</span>`], [`比 ${p ? mn(p.month) : ''}`, diff(tk, ptk, 1), dfx]])}${RP.demo ? '' : `<button class="cta g" data-r="edit">${g.some(v => v != null) ? '改來客數' : '填來客數'}</button>`}<p class="fine">只有你能填，員工不用填也看不到。</p>`}
 <h3 id="rp4">柚香覺醒307</h3>${rTab([['杯數', all3(cc), i1], [`比 ${p ? mn(p.month) : ''}`, diff(all3(cc), all3(pc)), dfx], ['獎金比例', [...cu.map(c => c && c.rate != null ? +c.rate : null), null], v => v + '%'], ['缺失發放比例', [...cu.map(c => c && c.cut != null ? +c.cut : null), null], v => v + '%']])}${cu.some(c => c && c.rows.length) ? `<div style="margin-top:8px">${cu.map((c, i) => c ? c.rows.map(r => `<div class="ln"><span>${esc(r.n)}　${STORES[i]}・${esc(r.k)}${r.c != null ? `・考核係數 ${r.c}%` : ''}${r.a != null ? `・實發 ${f(r.a)}` : ''}</span><b>${money(r.p)}</b></div>`).join('') : '').join('')}</div>` : ''}${RP.demo || !cc.some(v => v != null) ? '' : '<p class="fine">照柚香獎金檔的杯數，跟下面熱銷商品的杯數本來就不一樣。</p>'}
 <h3 id="rp5">熱銷商品</h3>${repHot(x, p)}
 <h3 id="rp6">耗損</h3>${ws.some(v => v != null) || !x.stores[STORES[0]].wtop.concat(x.stores[STORES[1]].wtop).length ? rTab([['耗損', all3(ws), m1], ['佔營收', [...[0, 1].map(i => pct1(ws[i], rev[i])), pct1(plus(ws), plus(rev))], v => v.toFixed(1) + '%']]) : ''}${repWaste(x)}${wt ? `<p class="fine">${wt}。</p>` : ''}
 <h3 id="rp7">支出</h3>${rTab([['支出', all3(two(x, 'expense')), m1], ['墊付款', all3(two(x, 'advance')), m1]])}${ap.some(v => v) ? `<p class="fine">新版試打的：熱河 ${money(ap[0] || 0)}、鳳山中山 ${money(ap[1] || 0)}。</p>` : ''}<p class="fine">新版打的支出還沒有接回支出表，不會算進上面的支出和淨利。${d.exp_from && d.exp_from.slice(0, 7) === x.month ? `支出表從 ${md(d.exp_from)} 才開始記，這個月不完整。` : ''}</p><button class="cta g" data-go="exp">打一筆支出</button></div>
 <p class="fine">清潔要等清潔表搬到新版才有。${d.asof ? `損益、柚香、熱銷、報廢是照 ${d.asof.replace(/-/g, '/')} 的檔案搬來的，檔案之後改了，這裡還不會跟著變。` : ''}</p></div>`;
}
const repKeep = (k, v) => { if (RP && RP.ed) RP.ed[k] = v; };
function repClick(c) {
  const [a, y] = c.split('|');
  if (a === 'jp') { $('rp' + y).scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
  if (a === 'demo') { RP = { ...freshRP(), to: RP.to, r: RP.r, demo: repDemo() }; draw(); scrollTo(0, 0); return; }
  if (a === 'real') { RP = { ...freshRP(), to: RP.to, r: RP.r }; draw(); scrollTo(0, 0); return; }
  if (a === 'i') { if (RP.ed && !confirm('來客數還沒存，要換月份嗎？')) return; RP.ed = null; RP.i = +y; RP.all = 0; draw(1); return; }
  if (a === 's' || a === 'k') { RP[a] = +y; draw(1); return; }
  if (a === 'wa') { RP.wa = RP.wa ? 0 : 1; draw(1); return; }
  if (a === 'to') { if (RP.ed && !confirm('來客數還沒存，要換月份嗎？')) return; RP.ed = null; RP.to = addMonths(RP.to, +y); loadRep(); return; }
  if (a === 'all') { RP.all = RP.all ? 0 : 1; draw(1); return; }
  if (a === 'edit') { const x = rData().months[RP.i]; RP.ed = {}; STORES.forEach((s, i) => { RP.ed['g' + i] = x.stores[s].guests ?? ''; RP.ed['t' + i] = x.stores[s].ticket ?? ''; }); draw(1); return; }
  if (a === 'noed') { RP.ed = null; draw(1); return; }
  if (a === 'save') {
    const x = rData().months[RP.i], n = v => String(v).trim() === '' ? null : Number(String(v).replace(/[,\s]/g, '')), E = STORES.map((s, i) => [s, n(RP.ed['g' + i]), n(RP.ed['t' + i])]);
    const bad = E.find(([, g, t]) => g !== null && !(Number.isInteger(g) && g > 0 && g <= 200000) || t !== null && !(t >= 1 && t <= 2000) || g === null && t !== null);
    if (bad) { $('rpErr').textContent = bad[1] === null ? `${bad[0]}的來客數還沒填` : `${bad[0]}的數字不對，再看一次`; return; }
    const ch = E.filter(([s, g, t]) => g !== (x.stores[s].guests ?? null) || t !== (x.stores[s].ticket == null ? null : +x.stores[s].ticket)); if (!ch.length) { RP.ed = null; draw(1); return; }
    busy = true; draw(1);
    ch.reduce((q, [s, g, t]) => q.then(() => rpc('report_traffic_set', { p_token: ME.token, p_store: s, p_month: x.month, p_guests: g, p_ticket: t })).then(v => { RP.r.v.months[RP.i] = v; }), Promise.resolve())
      .then(() => { busy = false; RP.ed = null; draw(1); toast('存好了'); }, e => { busy = false; draw(1); const z = $('rpErr'); if (z) z.textContent = e.code === 'forbidden' ? '登入過期了，請重新登入' : e.code === 'amount_invalid' ? '數字不對，再看一次' : '沒有存到，網路不穩，再按一次就好'; });
  }
}
