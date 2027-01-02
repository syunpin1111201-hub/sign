// 發班表：第一次按發布；發布過的日子在 Google 班表改了，30 分鐘沒再動就自動更新，並列出誰改了什麼（資料庫 sql/shift_auto.sql）
'use strict';
let PB = null, PT = 0;
// 兩週一期，從 2027/1/3 開始算
const period = d => { const n = Math.floor((Date.parse(d + 'T00:00:00Z') - Date.parse('2027-01-03T00:00:00Z')) / 864e5 / 14), a = addDaysYmd('2027-01-03', n * 14); return [a, addDaysYmd(a, 13)]; };
const freshPB = () => { const [a, b] = period(today()); return { st: '兩店', pe: 0, a, b, r: null, err: '' }; };
// '1000-1800鳳' → '10:00-18:00（鳳）'
const shTx = t => t == null ? '沒排班' : t.split('＋').map(x => { const m = /^(\d\d)(\d\d)-(\d\d)(\d\d)(.*)$/.exec(x); return m ? `${m[1]}:${m[2]}-${m[3]}:${m[4]}${m[5] ? `（${m[5]}）` : ''}` : x; }).join('、');
const shLn = x => `${md(x.d)}（${WD[dow(x.d)]}）${x.n}：${shTx(x.a)} 改成 ${shTx(x.b)}`;
const shMsg = x => `【${x.store}班表有改】\n${x.rows.map(shLn).join('\n')}\n其他人照原本的班`;
const PBMSG = { changed: '班表剛剛又變了，已經換成最新的，請看一下再按', day_gone: '有一天整天讀不到班，先看一下 Google 班表', date_invalid: '日期不對，請再看一次（一次最多兩個月）' };
const pbErr = e => PBMSG[e.code] || (e.code === 'forbidden' ? '登入過期了，請重新登入' : '沒有送出，網路不穩，再按一次就好');
const mins = t => Math.max(0, Math.ceil((Date.parse(t) - Date.now()) / 6e4));
function loadPB() {
  const B = PB; clearTimeout(PT);
  return call('shift_state').then(r => {
    if (B !== PB) return;
    const was = B.r && B.r.v, v = r.v; if (v || !was) B.r = r;
    // 剛發好或剛自動更新，把班表重新讀一次
    if (was && v && STORES.some(s => was.stores[s] && v.stores[s] && was.stores[s].done_at !== v.stores[s].done_at)) { const bad = STORES.filter(s => (v.stores[s] || {}).done_at !== (was.stores[s] || {}).done_at && v.stores[s] && v.stores[s].done && !v.stores[s].done.ok); STORES.forEach(s => { SH[s] = {}; }); toast(bad.length ? bad.join('、') + '這段日子讀不到班' : '班表發好了'); loadHome(); }
    if (PAGE === 'pub') { keep(); draw(1); PT = setTimeout(() => { if (PAGE === 'pub' && B === PB) loadPB(); }, v && STORES.some(s => (v.stores[s] || {}).want || (v.stores[s] || {}).quick) ? 15000 : 60000); }
  });
}
function pbStore(s, x) {
  if (!x || !x.read_at) return `<div class="box pbx"><h3>${s}</h3><p class="fine">還沒讀到 Google 班表。</p></div>`;
  const late = Date.now() - Date.parse(x.read_at) > 20 * 6e4, n = x.diff.length, m = mins(x.due);
  return `<div class="box pbx"><h3>${s}</h3>${x.want ? '<p class="fine"><b>班表還沒讀到，讀到就發，這頁可以先關掉。</b></p>' : x.quick ? `<p class="fine"><b>發出去了，用的是 ${when(x.read_at).slice(11)} 讀到的班表。</b>你剛剛才改的，5 分鐘內會自己補上。</p>` : ''}${late || x.error ? `<p class="fine w">${late ? `從 ${when(x.read_at).slice(5)} 之後就沒讀到班表了` : '剛剛一次沒讀到班表'}，會自己再試。</p>` : ''}${n ? `<p class="fine"><b>改了 ${n} 格，員工還看不到。</b>${x.hold === 'day_gone' ? '有一天整天讀不到班，所以先不自動更新，請看一下 Google 班表。' : x.hold ? '一次改很多，先不自動更新，確定好了再按下面。' : m ? `${m} 分鐘內沒再動就自動更新。` : '幾分鐘內就會自動更新。'}</p><ul class="pbl">${x.diff.slice(0, 40).map(y => `<li>${esc(shLn(y))}</li>`).join('')}</ul>${n > 40 ? `<p class="fine">還有 ${n - 40} 格</p>` : ''}${x.hold === 'day_gone' ? '' : `<button class="cta g" data-pb="push|${s}"${busy ? ' disabled' : ''}>不等了，現在更新</button>`}` : x.want ? '' : `<p class="fine">${x.done && x.done.ok ? `${md(x.done.from)}–${md(x.done.to)} 發布過了。` : ''}${when(x.read_at).slice(11)} 看過，發布過的日子都跟 Google 班表一樣。</p>`}</div>`;
}
function pagePub() {
  const now = period(today()), nx = period(addDaysYmd(now[1], 1)), v = PB || (PB = freshPB()), T = [`這一期 ${md(now[0])}–${md(now[1])}`, `下一期 ${md(nx[0])}–${md(nx[1])}`, '自己選日期'], r = v.r && v.r.v, wait = r && STORES.some(s => (r.stores[s] || {}).want);
  return head('發班表', '發過以後改班會自動更新', 'add') + `<div class="body"><div class="box"><div class="fl">門市${chips('pst', ['兩店', ...STORES], v.st)}</div><div class="fl">哪一期${chips('pe', T, T[v.pe])}</div>${v.pe === 2 ? inp('pa', '從哪天', v.a, 'type="date"') + inp('pb', '到哪天', v.b, 'type="date"') : ''}<div class="err" id="pbErr">${esc(v.err)}</div><button class="cta" data-pub="1"${busy || wait ? ' disabled' : ''}>${busy ? '發布中…' : wait ? '等班表讀到就發' : '發布'}</button><p class="fine">按了馬上發出去。之後在 Google 班表改，30 分鐘沒再動就自動換成新的；30 分鐘內改回來就當沒改過。</p><p class="fine">員工現在看的還是舊版，所以舊版也要照原本的方式發。</p></div>
 ${!v.r ? '<p class="ld">載入中…</p>' : !r ? `<p class="ld">${fail(v.r)}，等一下再打開看看</p>` : `<div style="height:12px"></div>${STORES.map(s => pbStore(s, r.stores[s])).join('')}${r.log.length ? `<div class="sec"><h2>改過的班</h2><span>複製了貼到門市大群</span></div>${r.log.map(x => `<div class="box pbx"><h3>${x.store}　${when(x.at).slice(5)}</h3><p class="fine">${x.auto ? '自動更新' : '你按的'}${x.copied_at ? '・名單複製過了' : ''}</p><ul class="pbl">${x.rows.map(y => `<li>${esc(shLn(y))}</li>`).join('')}</ul><button class="cta${x.copied_at ? ' g' : ''}" data-pb="cp|${x.id}">複製名單</button></div>`).join('')}` : ''}`}</div>`;
}
function sendPub() {
  const v = PB, now = period(today()), [a, b] = v.pe === 0 ? now : v.pe === 1 ? period(addDaysYmd(now[1], 1)) : [v.a, v.b];
  v.err = !a || !b || b < a || Date.parse(b) - Date.parse(a) > 62 * 864e5 ? PBMSG.date_invalid : '';
  if (v.err) { $('pbErr').textContent = v.err; return; }
  busy = true; draw(1);
  Promise.all((v.st === '兩店' ? STORES : [v.st]).map(s => rpc('shift_ask', { p_token: ME.token, p_store: s, p_from: a, p_to: b }))).then(R => { busy = false; if (R.every(x => x.done)) { toast('發出去了，員工看得到了'); STORES.forEach(s => { SH[s] = {}; }); loadHome(); } loadPB(); }, e => { busy = false; v.err = pbErr(e); draw(1); loadPB(); });
}
function pubClick(c) {
  const [a, x] = c.split('|'), r = PB.r.v;
  if (a === 'cp') {
    const g = r.log.find(y => String(y.id) === x); if (!g) return;
    return navigator.clipboard.writeText(shMsg(g)).then(() => { toast(`複製好了，貼到${g.store}門市大群`); rpc('shift_copied', { p_token: ME.token, p_id: g.id }).then(() => { loadPB(); loadHome(); }, () => {}); }, () => toast('這支手機不能自動複製'));
  }
  if (a === 'push') {
    if (!confirm(`${x}現在就更新 ${r.stores[x].diff.length} 格？員工馬上看得到。`)) return;
    busy = true; draw(1);
    rpc('shift_push', { p_token: ME.token, p_store: x, p_n: r.stores[x].diff.length }).then(() => { busy = false; PB.err = ''; STORES.forEach(s => { SH[s] = {}; }); toast('更新好了'); loadPB(); loadHome(); }, e => { busy = false; PB.err = pbErr(e); draw(1); loadPB(); });
  }
}
