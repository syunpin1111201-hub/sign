// 幹部獎金：柚香＋淨利分紅＋老闆填的多發。算法在資料庫（sql/lead_bonus.sql）。老闆送出之後，本人才看得到自己的
'use strict';
let BN = null, BM = null;
const BMSG = { data_missing: '柚香或分紅還沒有數字，先不能送', number_invalid: '多發要填整數，沒有就空白', changed: '數字剛剛變了，已經換成最新的，請看一下再送', not_found: '這一期還沒有打完的幹部考核' };
const mo = p => +p.slice(5) + ' 月', bpc = v => v == null ? '<span class="nd">—</span>' : +(+v).toFixed(1) + '%', bn = v => v == null ? '<span class="nd">還沒有</span>' : money(v);
const freshBN = p => ({ p: p || today().slice(0, 7), r: null, x: {}, ed: 0 });
const loadBN = () => { const B = BN; return call('lead_bonus_load', { p_period: B.p }).then(r => { if (B !== BN) return; B.r = r; if (PAGE === 'lbon') { keep(); draw(1); } }); };
const loadBM = () => call('lead_bonus_my').then(r => { BM = r; if (PAGE === 'lbmy') draw(1); });
const bEx = x => num(BN.x[x.id]), bSum = x => x.citrus == null || x.div == null ? null : x.citrus + x.div + (bEx(x) || 0);
function bFoot() {
  const r = BN.r.v, sent = r.sent && !BN.ed, L = sent ? r.rows : r.list; let all = 0, bad = false;
  const T = STORES.map(s => { const P = L.filter(x => x.store === s); if (!P.length) return ''; const q = k => P.reduce((t, x) => t + (k === 'extra' && !sent ? bEx(x) || 0 : x[k] || 0), 0), t = q('citrus') + q('div') + q('extra'); all += t; if (P.some(x => x.citrus == null || x.div == null)) bad = true;
    const v = r.rev[s] || {}, n = v.now, p = v.prev, d = n && p ? Math.round((n - p) / p * 100) : null;
    return `<div class="bst"><div class="ln"><b>${s} 合計</b><b>${money(t)}</b></div><small>柚香 ${money(q('citrus'))}・分紅 ${money(q('div'))}・多發 ${money(q('extra'))}</small><small>${mo(r.mon)}營業額 ${n == null ? '還沒有' : money(n)}${d == null ? '' : `（${mo(r.dmon)} ${money(p)}，${d >= 0 ? '+' : ''}${d}%）`}${n ? `・發出去占營業額 ${(t / n * 100).toFixed(1)}%` : ''}</small></div>`; }).join('');
  return T + `<div class="tt"><div><span>兩間總共</span><b>${money(all)}</b></div></div>${bad ? '<p class="fine">還有沒算出來的，合計先不算進去。</p>' : ''}`;
}
const bHow = (x, sent) => `<small>柚香 ${bn(x.citrus)}${x.kind === '儲備' ? `（${esc(x.down || '全額')}）・儲備沒有分紅` : `・分紅 ${bn(x.div)}（${x.score == null ? '沒有總分' : n1(x.score) + ' 分'}應得 ${x.due == null ? '—' : n1(x.due)}%、實發 ${n1(x.pct)}%；淨利 ${bn(x.pre)} × ${n1(x.pct)}%${x.this ? '，上一期沒有考核，先用這一期的 %' : ''}）`}</small><small>上個月：${x.last == null ? '總額沒有紀錄' : '總共發 ' + money(x.last)}${x.last_cit == null ? '' : `・${mo(BN.r.v.dmon)}柚香 ${money(x.last_cit)}`}</small>${sent ? `<small>多發 ${money(x.extra)}</small>` : ''}`;
function pageLBon() {
  const now = today().slice(0, 7), r = BN && BN.r, H = head('幹部獎金', r && r.v ? `${mo(r.v.mon)}柚香＋${mo(r.v.dmon)}分紅` : '', 'add');
  const ps = r && r.v && r.v.first ? [0, -1, -2, -3].map(i => addMonths(now, i)).filter(p => p >= r.v.first || p === now) : [now], M = `<div class="cs" style="margin:0 0 12px">${ps.map(p => `<button data-b="p|${p}" aria-pressed="${p === BN.p}">${mo(p)}期</button>`).join('')}</div>`, B = t => H + `<div class="body">${BN ? M : ''}<div class="box"><p class="fine" style="margin:0">${t}</p></div></div>`;
  if (!r) return B('載入中…'); if (!r.v) return B(r.soon ? '還沒接，先用舊版。' : '沒讀到，等一下再打開看看。');
  const v = r.v, sent = v.sent && !BN.ed, L = sent ? v.rows : v.list;
  if (!L.length) return B(`${mo(BN.p)}期的幹部考核還沒有打完的，打完這裡就會出現。`);
  const miss = STORES.filter(s => L.some(x => x.store === s && x.kind === '幹部' && x.pre == null)), mc = STORES.filter(s => L.some(x => x.store === s && x.citrus == null));
  return H + `<div class="body">${M}${sent ? `<div class="okd" style="margin:0 0 12px">${ic('check')}<span>${at(v.sent)} 送出了，他們各自看得到自己的</span></div>` : `<p class="fine" style="margin:0 2px 10px">填好多發按送出，幹部和儲備才看得到，而且只看得到自己的。</p>`}
 ${sent ? '' : (mc.length ? `<p class="fine w">${mc.join('、')} ${mo(v.mon)}的柚香獎金還沒有數字。</p>` : '') + (miss.length ? `<p class="fine w">${miss.join('、')} ${mo(v.dmon)}的淨利還沒有數字，分紅算不出來。</p>` : '')}
 <div class="box its">${L.map(x => `<div class="it bn"><b>${esc(x.name)}</b><span class="v" id="b_${esc(x.id)}">${sent ? money(x.total) : bn(bSum(x))}</span>${bHow(x, sent)}${sent ? '' : `<label class="rv"><span>多發</span><input data-in="b_${esc(x.id)}" inputmode="numeric" autocomplete="off" value="${esc(BN.x[x.id] || '')}"></label>`}</div>`).join('')}</div>
 <div class="box" id="bFoot" style="margin-top:12px">${bFoot()}</div><div class="err" id="bErr"></div>${sent ? '<button class="cta g" data-b="ed">要改，重新送出</button>' : `<button class="cta" data-b="send"${busy || miss.length || mc.length ? ' disabled' : ''}>${busy ? '送出中…' : v.sent ? '重新送出' : '送出'}</button>`}
 <p class="fine">新版不會發 LINE，他們要打開 App 才看得到。還沒換新版之前，正式的先在舊版送。</p><p class="fine">責任獎金和茶譜獎金不在這裡。</p></div>`;
}
const bonusKeep = (k, v) => {
  if (!BN || !BN.r || !BN.r.v || BN.r.v.sent && !BN.ed) return; BN.x[k] = v;
  const x = BN.r.v.list.find(y => y.id === k), e = $('b_' + k), t = $('bFoot'); if (e && x) e.innerHTML = bn(bSum(x)); if (t) t.innerHTML = bFoot();
};
function bonusClick(c) {
  const [a, x] = c.split('|');
  if (a === 'p') { BN = freshBN(x); draw(1); return loadBN(); }
  if (a === 'all') { BM.all = 1; return draw(1); }
  if (a === 'ed') { const v = BN.r.v; BN.ed = 1; BN.x = Object.fromEntries(v.rows.map(r => [r.id, r.extra ? f(r.extra) : ''])); return draw(1); }
  if (a === 'send') {
    const v = BN.r.v, X = {}; let t = 0, bad = '';
    v.list.forEach(r => { const n = bEx(r); if (Number.isNaN(n) || Math.abs(n) > 999999) bad = bad || r.name; X[r.id] = n || 0; t += bSum(r); });
    if (bad) { $('bErr').textContent = bad + '的多發要填整數'; return; }
    if (!confirm(`${v.sent ? '重新送出' : '送出'} ${mo(BN.p)}期幹部獎金，兩間總共 ${f(t)} 元？\n送出後每個人看得到自己的。`)) return;
    busy = true; draw(1); const B = BN;
    rpc('lead_bonus_send', { p_token: ME.token, p_period: B.p, p_x: X, p_seen: t }).then(r => { busy = false; B.r = { v: r }; B.ed = 0; B.x = {}; draw(1); toast('送出了'); }, e => { busy = false; draw(1); if (e.code === 'changed') loadBN(); const z = $('bErr'); if (z) z.textContent = BMSG[e.code] || (e.code === 'forbidden' ? '登入過期了，請重新登入' : '沒有送出，網路不穩，再按一次就好'); });
  }
}
// 幹部、儲備自己的
function bCard(c, open) {
  const a = mo(addMonths(c.period, -1)), d = mo(addMonths(c.period, -2)), i = c.info || {}, l = (t, v) => `<div class="ln"><span>${t}</span><b>${v}</b></div>`;
  return `<div class="box" style="margin-bottom:12px"><h3>${mo(c.period)}期　${money(c.total)} 元</h3><p class="fine" style="margin:2px 0 6px">${at(c.at)} 公告</p>${l(`${a}柚香獎金${c.kind === '儲備' ? `（${esc(c.down || '全額')}）` : ''}`, money(c.citrus))}${c.kind === '儲備' ? '' : l(`${d}淨利分紅（${n1(c.pct)}%）`, money(c.div))}${c.extra ? l('多發', money(c.extra)) : ''}
 <details class="gd2"${open ? ' open' : ''}><summary>怎麼算的</summary><div class="dh">柚香獎金（${esc(c.store)}）</div>${l('營業額', bn(i.rev))}${l('柚香覺醒307 杯數', i.cups == null ? '—' : f(i.cups))}${l('人事成本占比', bpc(i.labor))}${l('門市巡查', bpc(i.chk))}${l('缺失', bpc(i.miss))}${c.kind === '儲備' ? `<div class="fine">儲備沒有淨利分紅，柚香照考核：${esc(c.down || '全額')}</div>` : `<div class="dh">淨利分紅</div>${l(d + '淨利（分紅前）', bn(c.pre))}${l('考核總分，應得', `${c.score == null ? '—' : n1(c.score) + ' 分'}，${c.due == null ? '—' : n1(c.due) + '%'}`)}${l(`分紅＝淨利 × ${n1(c.pct)}%`, money(c.div))}`}</details></div>`;
}
function pageLBmy() {
  const H = asView() + head('我的獎金公告', '只有你和可樂看得到', 'more'), B = t => H + `<div class="body"><div class="box"><p class="fine" style="margin:0">${t}</p></div></div>`;
  if (isOwner()) return B('你送出之後，幹部和儲備會在這裡看到自己的那一份。'); if (!BM) return B('載入中…'); if (!BM.v) return B('沒讀到，等一下再打開看看。');
  if (!BM.v.length) return B('可樂送出之後，這裡才會出現。'); const L = BM.all ? BM.v : BM.v.slice(0, 1);
  return H + `<div class="body">${L.map((c, i) => bCard(c, !i)).join('')}${BM.v.length > L.length ? '<button class="more" data-b="all">看以前的</button>' : ''}</div>`;
}
