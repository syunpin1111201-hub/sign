// 幹部週報：幹部、儲備寫，只有自己和老闆看得到（sql/weekly.sql）。員工表現會放進那個人的紀錄，打考核時看得到
'use strict';
let WR = null, WB = null;
const WSEC = [['yj', '業績檢討', '原因是什麼、下週怎麼做'], ['rs', '人事狀況', '例：晚班週三有人請假，有找到人代班'], ['zs', '自身狀況', '自己這週做了什麼、哪裡想改進'], ['dw', '店務狀況', '例：設備、缺貨、流程'], ['gk', '門市顧客狀況', '例：客訴、客人常問的'], ['ws', '外送狀況', '例：大單、漏送、外送員'], ['qj', '清潔狀況', '例：哪一項常漏、週清做到哪'], ['bz', '需要公司協助的', '寫這裡的，可樂會先看到']];
const WMSG = { week_over: '這一週已經不能再交了', need_yj: '連續三天比上週少，業績檢討要寫', empty: '還沒寫內容', bad_field: '有一格太長或沒寫完，請再看一次', not_found: '這篇剛剛變動了，請重新打開', owner_view: '你在看他們的畫面，沒有存' };
const wErr = e => WMSG[e.code] || (e.code === 'forbidden' ? '登入過期了，請重新登入' : '沒有存到，網路不穩，再按一次就好');
const wT = w => `${md(addDaysYmd(w, -6))}–${md(w)}`, NONE = '沒有', nl = t => esc(t).replace(/\n/g, '<br>');
const freshWR = () => ({ r: null, t: {}, pf: [], n: '', g: null, x: '', tab: 0, dirty: false, st: '' });
const loadWR = () => { const W = WR; return call('week_load').then(r => { if (W !== WR || W.dirty) return; W.r = r; if (r.v) { W.t = { ...r.v.t }; W.pf = r.v.pf.slice(); } if (PAGE === 'week') draw(1); }); };
const wLow = () => { const L = WR.r.v.nums.low; return L && L.length ? L : null; }, wList = () => WSEC.filter(x => x[0] !== 'yj' || wLow()), wCnt = () => { const L = wList(); return `寫了 ${L.filter(x => (WR.t[x[0]] || '').trim()).length}／${L.length} 格`; };
function wNums(n) {
  if (!n) return ''; const p = n.was > 0 ? Math.round((n.rev / n.was - 1) * 100) : null, c = n.clean;
  return [['營收', n.rev ? `${money(n.rev)}${p === null ? '' : `，比上週${p < 0 ? '少' : '多'} ${Math.abs(p)}%`}${n.days < 7 ? `（${n.days} 天）` : ''}` : '還沒有報表'], ['外送', n.dl ? `${f(n.dl[0])} 單、${f(n.dl[1])} 杯` : '還沒有資料'], ['清潔完成率', c ? SHF.filter(s => c[s] != null).map(s => `${s} ${c[s]}%`).join('、') : '還沒有資料']].map(x => `<div class="ln"><span style="flex:none">${x[0]}</span><b style="white-space:normal;text-align:end">${x[1]}</b></div>`).join('');
}
const wPf = L => L.map(y => `<div>${esc(y.n)}・${y.g ? '優良' : '待改善'}：${nl(y.x)}</div>`).join(''), wHas = (x, k) => x.t[k] && x.t[k] !== NONE;
const wDl = (x, who) => x.old ? `<p style="white-space:pre-wrap;margin:8px 0 0">${esc(x.old)}</p>` : `<dl style="margin:0">${WSEC.filter(y => wHas(x, y[0])).map(y => `<dt>${y[1]}</dt><dd>${nl(x.t[y[0]])}</dd>`).join('')}${x.pf.length ? `<dt>員工表現${who || ''}</dt><dd>${wPf(x.pf)}</dd>` : ''}</dl>`;
const wNo = x => { if (x.old) return ''; const L = WSEC.filter(y => y[0] !== 'yj' && !wHas(x, y[0])).map(y => y[1]); return L.length ? `<p class="fine">這週沒有：${L.join('、')}</p>` : ''; };
function pageWeek() {
  const W = WR, v = W.r && W.r.v, H = asView() + head('週報', `${esc(ME.store)}・${esc(ME.name)}`) + '<div class="body">';
  if (isOwner()) return H + '<div class="box"><p class="fine" style="margin:0">這裡是幹部寫自己的週報。你看的在「更多」裡的幹部週報。</p></div></div>';
  if (!v) return H + `<div class="box"><p class="fine" style="margin:0">${!W.r ? '載入中…' : fail(W.r) + '，等一下再打開看看。'}</p></div></div>`;
  const T = `<div class="cs tb n2"><button data-w="tab|0" aria-pressed="${!W.tab}">${v.over ? '上週' : '這週'} ${wT(v.week)}</button><button data-w="tab|1" aria-pressed="${!!W.tab}">以前寫的</button></div>`;
  if (W.tab) return H + T + (v.old.map(x => `<details class="wb"${x === v.old[0] ? ' open' : ''}><summary><span><b>${wT(x.week)}</b><small>${x.at ? when(x.at) + ' 交的' : ''}${x.late ? '・晚交' : ''}${x.reply ? '・可樂回了' : ''}</small></span><span class="ic0">${ic('add')}</span></summary>${x.reply ? `<div class="rp"><b>可樂回你</b><br>${nl(x.reply)}</div>` : ''}${wDl(x)}${wNo(x)}</details>`).join('') || '<div class="box"><p class="fine" style="margin:0">新版還沒有以前寫的週報。</p></div>') + '</div>';
  const low = wLow();
  return H + T + `<div class="box wk"><h3>這週的數字，不用打</h3>${wNums(v.nums)}${low ? '' : '<p class="fine">沒有連續三天比上週同一天少，這週不用寫業績檢討。</p>'}</div><p class="fine" style="margin:0 2px 10px">懶得打字可以按鍵盤的麥克風用講的。寫到一半離開也會存著。</p>
 ${wList().map(([k, t, h]) => `<div class="box wk${k === 'yj' ? ' sec1' : ''}"><div class="wh"><h3>${t}</h3>${k === 'yj' ? '' : `<button data-w="no|${k}">這週沒有</button>`}</div>${k === 'yj' ? `<p class="fine" style="margin:2px 0 0">${md(low[0])} 到 ${md(low[1])} 連續比上週同一天少，所以要寫。</p>` : ''}<textarea data-in="w_${k}" maxlength="3000" aria-label="${t}" placeholder="${h}">${esc(W.t[k] || '')}</textarea></div>`).join('')}
 <div class="box wk"><h3>員工表現</h3><p class="fine" style="margin:2px 0 0">可樂和你們店的幹部看得到，會放進那個人的考核紀錄。沒有就不用寫。</p><div class="cs">${v.staff.map(x => `<button data-w="n|${esc(x.id)}" aria-pressed="${W.n === x.id}">${esc(x.n)}</button>`).join('')}</div><div class="cs">${[['1', '優良'], ['0', '待改善']].map(x => `<button data-w="g|${x[0]}" aria-pressed="${W.g === x[0]}">${x[1]}</button>`).join('')}</div><input class="rw" style="margin-top:8px" data-in="w_x" maxlength="500" aria-label="做了什麼" placeholder="做了什麼" value="${esc(W.x)}"><button class="cta g" data-w="add">加入</button>${W.pf.map((y, i) => `<div class="ln"><span>${esc((v.staff.find(s => s.id === y.id) || {}).n || '')}・${y.g ? '優良' : '待改善'}：${esc(y.x)}</span><button class="ckb2" data-w="del|${i}">刪掉</button></div>`).join('')}</div>
 <p class="fine" style="text-align:center"><span id="wCnt">${wCnt()}${W.st}</span>，空白的會當成這週沒有</p><div class="err" id="wErr"></div><button class="cta" data-w="send"${busy ? ' disabled' : ''}>${busy ? '送出中…' : v.sent_at ? '修改送出' : '送出週報'}</button><p class="fine">${v.sent_at ? `${when(v.sent_at)} 交了。改了要再按一次送出，可樂才看得到新的。` : v.over ? '過了星期日，現在交會標晚交，星期二以前都還收。' : '星期日 23:59 截止，沒交會算進幹部考核。'}</p><p class="fine">先試用。正式換過來之前，還是在舊的地方交。</p></div>`;
}
// 打字停 1.5 秒就存草稿
let wTm = 0;
function weekKeep(k, v) { if (!WR || !WR.r || !WR.r.v) return; if (k === 'x') { WR.x = v; return; } if ((WR.t[k] || '') === v) return; WR.t[k] = v; wDraft(); }
function wDraft() { const W = WR; W.dirty = true; W.st = '，還沒存'; const e = $('wCnt'); if (e) e.textContent = wCnt() + W.st; clearTimeout(wTm); wTm = setTimeout(() => wSave(false).catch(() => {}), 1500); }
function wSave(send) {
  const W = WR, v = W.r.v, T = JSON.stringify(W.t); clearTimeout(wTm);
  return rpc('week_save', { p_token: ME.token, p_week: v.week, p_t: W.t, p_pf: W.pf, p_send: send }).then(r => { if (JSON.stringify(W.t) === T) { W.dirty = false; W.st = '，存好了'; } v.saved_at = r.saved_at; v.sent_at = r.sent_at; D.at = 0; const e = $('wCnt'); if (e && PAGE === 'week' && W === WR) e.textContent = wCnt() + W.st; return r; }, e => { W.st = '，沒有存到'; const z = $('wCnt'); if (z && !send) z.textContent = wCnt() + W.st; throw e; });
}
function weekClick(c, b) {
  const [a, x] = c.split('|');
  if (PAGE === 'weekb') return wbClick(a, x, b);
  const W = WR;
  if (a === 'tab') { W.tab = +x; draw(); return scrollTo(0, 0); }
  if (a === 'no') { W.t[x] = NONE; draw(1); return wDraft(); }
  if (a === 'n') { W.n = W.n === x ? '' : x; return draw(1); } if (a === 'g') { W.g = x; return draw(1); }
  if (a === 'add') { const m = !W.n ? '先選是誰' : W.g === null ? '選優良或待改善' : !W.x.trim() ? '寫一下做了什麼' : ''; if (m) return toast(m); W.pf.push({ id: W.n, g: W.g === '1', x: W.x.trim() }); W.n = W.x = ''; W.g = null; draw(1); return wDraft(); }
  if (a === 'del') { W.pf.splice(+x, 1); draw(1); return wDraft(); }
  if (a === 'send') {
    if (wLow() && !(W.t.yj || '').trim()) { $('wErr').textContent = WMSG.need_yj; return; }
    if (W.x.trim() && !confirm('員工表現那一格還沒按「加入」，直接送出就不會算進去。要送出嗎？')) return;
    busy = true; draw(1); return wSave(true).then(r => { busy = false; draw(1); toast(r.late ? '交了，標晚交' : '交了，星期日 23:59 前都可以改'); }, e => { busy = false; draw(1); const z = $('wErr'); if (z) z.textContent = wErr(e); });
  }
}
// ---------- 老闆看全部 ----------
const freshWB = () => ({ w: null, r: null, t: {} });
const loadWB = () => { const W = WB, w = W.w; return call('week_board', { p_week: w }).then(r => { if (W !== WB || W.w !== w) return; W.r = r; if (r.v) { if (!w && !r.v.rows.length && [0, 1, 2, 3, 4, 5, 6].includes(dow(today())) && dow(today()) !== 0) { W.w = addDaysYmd(r.v.this, -7); return loadWB(); } W.w = r.v.week; } if (PAGE === 'weekb') { keep(); draw(1); } }); };
const wbBox = (x, ph) => x.reply ? `<div class="rp"><b>你回了</b><br>${nl(x.reply)}</div>` : x.old ? '' : `<textarea data-in="w_r${x.id}" maxlength="1000" aria-label="回${esc(x.n)}" placeholder="${ph}">${esc(WB.t[x.id] || '')}</textarea><button class="cta" data-w="rep|${x.id}">回給${esc(x.n)}</button>`;
function pageWeekB() {
  const W = WB, v = W.r && W.r.v, H = head('幹部週報', '幹部和儲備幹部') + '<div class="body">';
  if (!v) return H + `<div class="box"><p class="fine" style="margin:0">${!W.r ? '載入中…' : fail(W.r) + '，等一下再打開看看。'}</p></div></div>`;
  const P = addDaysYmd(v.this, -7), late = v.week < v.this, help = [...v.rows.filter(x => wHas(x, 'bz')), ...v.left].sort((a, b) => !!a.reply - !!b.reply), ks = x => `<small>${x.s}・${x.k}${x.week !== v.week ? '・' + wT(x.week) : ''}</small>`;
  return H + `<div class="cs tb n2">${[[v.this, '這週'], [P, '上週']].map(x => `<button data-w="wk|${x[0]}" aria-pressed="${x[0] === v.week}">${x[1]} ${wT(x[0])}</button>`).join('')}</div>${v.week < P ? `<p class="fine">現在看 ${wT(v.week)}</p>` : ''}
 <div class="box" style="margin-bottom:22px">${v.ppl.map(p => { const x = v.rows.find(r => r.e === p.id); return `<div class="ln" style="align-items:center"><span>${esc(p.n)}<small style="color:var(--mute)">　${p.s}・${p.k}</small></span>${x ? `<b>${when(x.at).slice(5)} 交了${x.late ? '，晚交' : ''}</b>` : late ? `<button class="ckb2" data-cp="${esc(p.n)}，${wT(v.week)} 的週報還沒交，打開「我喜歡上班」的週報補一下，星期二以前都可以補。">沒交，複製提醒</button>` : '<span>還沒交</span>'}</div>`; }).join('')}</div>
 ${help.length ? `<div class="sec"><h2>要你處理的</h2><span>${help.filter(x => !x.reply).length} 件還沒回</span></div>${help.map(x => `<div class="wb"><div class="nm">${esc(x.n)}${ks(x)}</div><p class="hl">${nl(x.t.bz)}</p>${wbBox(x, '怎麼處理，直接回')}</div>`).join('')}` : ''}
 ${v.rows.length ? `<div class="sec"><h2>每個人寫的</h2><span>點開看</span></div>${v.rows.map(x => `<details class="wb"${W['o' + x.id] ? ' open' : ''}><summary data-wo="${x.id}"><span><b>${esc(x.n)}</b>${ks(x)}</span><span class="ic0">${ic('add')}</span></summary>${x.nums ? `<div style="margin-top:6px">${wNums(x.nums)}</div>` : ''}${wDl(x, '，會進考核紀錄')}${wNo(x)}${help.includes(x) ? '' : wbBox(x, '想回什麼，不回也可以')}</details>`).join('')}<button class="cta g" data-w="copy">複製這週全部</button>` : `<p class="fine">${late ? '這週沒有人在新版寫。' : '這週還在寫，星期日 23:59 截止。有人交了這裡就看得到。'}</p>`}
 <div class="cs"><button data-w="wk|${addDaysYmd(v.week, -7)}">看更早一週</button></div></div>`;
}
const wText = v => `幹部週報 ${wT(v.week)}\n` + v.rows.map(x => { const n = x.nums || {}, p = n.was > 0 ? Math.round((n.rev / n.was - 1) * 100) : null; return `\n【${x.n}】${x.s}・${x.k}${x.late ? '・晚交' : ''}\n` + (x.old || [n.rev ? `營收 ${f(n.rev)}${p === null ? '' : `（比上週 ${p > 0 ? '+' : ''}${p}%）`}` : '', ...WSEC.filter(y => wHas(x, y[0])).map(y => `${y[1]}：${x.t[y[0]]}`), ...x.pf.map(y => `員工表現：${y.n}（${y.g ? '優良' : '待改善'}）${y.x}`), x.reply ? '可樂回：' + x.reply : ''].filter(Boolean).join('\n')) + '\n'; }).join('');
function wbClick(a, x, b) {
  const W = WB;
  if (a === 'wk') { W.w = x; W.r = null; draw(); return loadWB(); }
  if (a === 'copy') return copyTx(wText(W.r.v), '複製好了');
  if (a === 'rep') { const t = (W.t[x] || '').trim(); if (!t) return toast('先寫要回什麼'); b.disabled = true; return rpc('week_reply', { p_token: ME.token, p_id: +x, p_text: t }).then(r => { [W.r.v.rows, W.r.v.left].forEach(L => { const i = L.findIndex(y => y.id === r.id); if (i >= 0) L[i] = r; }); delete W.t[x]; D.at = 0; draw(1); toast('回好了，打開週報就看得到'); }, e => { b.disabled = false; toast(wErr(e)); }); }
}
const wbKeep = (k, v) => { if (WB && k[0] === 'r') WB.t[k.slice(1)] = v; };
