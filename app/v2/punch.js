// 打卡補正：老闆貼核對考勤的公告，名單上的人首頁看得到，送完風行申覆自己按「已送出」（sql/punch.sql）
'use strict';
let PF = null;
const freshPF = () => ({ r: null, tx: '', due: addDaysYmd(today(), 2), dry: null, err: '' });
const loadPF = () => call('punch_board').then(r => { PF.r = r; if (PAGE === 'punch') { keep(); draw(1); } });
const PMSG = { date_invalid: '截止日不對，要今天以後', nothing: '沒有一個名字對得到員工資料', bad_field: '讀不到名單，每人一行「姓名｜內容」', not_found: '這一筆已經變了，請重新打開' };
const pErr = e => PMSG[e.code] || (e.code === 'forbidden' ? '登入過期了，請重新登入' : '沒有存到，網路不穩，再按一次就好');
const pParse = t => ({ title: ((t.match(/【([^】]+)】/) || [])[1] || '').replace(/\s*打卡異常申覆\s*/, '').trim(), rows: t.replace(/\r/g, '').split('\n').map(l => l.match(/^\s*([^\s｜|]{2,5})\s*[｜|]\s*(.+?)\s*$/)).filter(Boolean).map(m => ({ n: m[1], t: m[2] })) });
function pagePunch() {
  const P = PF, v = P.r && P.r.v, d = P.dry;
  return head('考勤', '打卡補正，貼核對考勤的公告', 'add') + `<div class="body"><div class="box">${d ? `<h3>${d.rows.filter(x => x.s).length} 筆要請 ${d.people} 位補</h3><p class="fine">${esc(pParse(P.tx).title || '打卡補正')}，${md(P.due)} 前送出。看過沒問題再發。</p>${d.rows.map(x => `<div class="ln"><span>${esc(x.n)}<small class="tm">${x.s || ''}</small></span><b class="lvn">${x.s ? esc(x.t) : '<span class="rd">員工資料找不到，不會發</span>'}</b></div>`).join('')}<div class="err">${esc(P.err)}</div><button class="cta" data-p="save"${busy ? ' disabled' : ''}>${busy ? '發送中…' : '發給他們'}</button><button class="cta g" data-p="back">回去改</button>` : `<label class="fl">公告<textarea data-in="p_tx" placeholder="把核對考勤的公告整段貼上，每人一行「姓名｜內容」">${esc(P.tx)}</textarea></label><label class="fl">哪天以前要送出<input type="date" data-in="p_due" value="${P.due}"></label><div class="err">${esc(P.err)}</div><button class="cta" data-p="dry"${busy ? ' disabled' : ''}>${busy ? '對名字中…' : '先看對到誰'}</button><p class="fine">只有名單上的人看得到自己的那幾筆。</p>`}</div>
 ${!P.r ? '<p class="fine">載入中…</p>' : !v ? `<p class="fine">${fail(P.r)}，等一下再打開看看。</p>` : v.map(g => { const L = g.rows.filter(x => !x.done), N = [...new Set(L.map(x => x.n))]; return `<div class="sec"><h2>${esc(g.title || md(when(g.at).slice(0, 10).replace(/\//g, '-')) + ' 的公告')}</h2><span>${md(g.due)} 前${N.length ? `・還有 ${N.length} 位` : '・都送了'}</span></div><div class="box">${g.rows.map(x => `<div class="ln"><span>${esc(x.n)}<small class="tm">${x.s}・${esc(x.t)}</small></span>${x.done ? `<b>${when(x.done).slice(5)} 送了</b>` : `<button class="ckb2" data-p="void|${x.id}">不用補了</button>`}</div>`).join('')}</div>${N.length ? `<button class="cta g" data-p="remind|${esc(g.b)}">複製提醒，${N.length} 位還沒送</button>` : ''}`; }).join('')}<p class="fine">遲到早退在下一批做，先用舊版。${TRIAL}</p></div>`;
}
const punchKeep = (k, v) => { if (!PF) return; if (k === 'tx') PF.tx = v; if (k === 'due') PF.due = v; };
// 員工首頁收起來的那一塊
const punchHome = () => { const L = D.punch; if (isOwner() || !L || !L.length) return ''; const td = today(), red = L.some(g => g.due <= td); return `<details class="wb pfx"><summary><span><b>打卡要補正</b><small${red ? ' class="rd"' : ''}>${L.map(g => `${md(g.due)} 前送出`).join('、')}</small></span><span class="pill${red ? ' red' : ''}">${L.reduce((t, g) => t + g.L.length, 0)} 筆</span></summary>${L.map(g => `<p class="fine">${esc(g.title || '')}</p>${g.L.map(t => `<div class="ln"><span>${esc(t)}</span></div>`).join('')}<button class="cta" data-p="done|${esc(g.b)}">我已經送出申覆了</button>`).join('')}<p class="fine">到風行送「打卡申覆」，送完再按。</p></details>`; };
function punchClick(c, b) {
  const [a, x] = c.split('|'), P = PF;
  if (a === 'done') { b.disabled = true; return rpc('punch_done', { p_token: ME.token, p_batch: x }).then(r => { D.punch = r; draw(1); toast('好，記下來了'); }, e => { toast(pErr(e)); loadHome(); }); }
  if (a === 'back') { P.dry = null; P.err = ''; return draw(1); }
  if (a === 'dry' || a === 'save') {
    const q = pParse(P.tx), sv = a === 'save'; if (!q.rows.length) { P.err = PMSG.bad_field; return draw(1); } if (!P.due) { P.err = '請選哪天以前'; return draw(1); }
    busy = true; P.err = ''; draw(1);
    return rpc('punch_post', { p_token: ME.token, p_title: q.title, p_due: P.due, p_rows: q.rows, p_save: sv }).then(r => { busy = false; if (sv) { PF = freshPF(); toast(`發好了，${r.people} 位首頁看得到`); D.at = 0; loadPF(); } else P.dry = r; draw(1); scrollTo(0, 0); }, e => { busy = false; P.err = pErr(e); draw(1); });
  }
  if (a === 'void') { const r = P.r.v.flatMap(g => g.rows).find(y => String(y.id) === x); if (!confirm(`${r.n}「${r.t}」不用補了？他的首頁會拿掉。`)) return; b.disabled = true; return rpc('punch_void', { p_token: ME.token, p_id: +x }).then(() => { toast('拿掉了'); D.at = 0; loadPF(); }, e => { toast(pErr(e)); loadPF(); }); }
  if (a === 'remind') { const g = P.r.v.find(y => y.b === x), L = g.rows.filter(y => !y.done), N = [...new Set(L.map(y => y.n))]; return copyTx(`打卡補正還沒送出的：\n${N.map(n => `${n}｜${L.filter(y => y.n === n).map(y => y.t).join('、')}`).join('\n')}\n${md(g.due)} 前到風行送「打卡申覆」，送完回「我喜歡上班」按一下。`, '複製好了，貼到 LINE 就可以'); }
}
