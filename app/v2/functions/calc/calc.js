// 留茶湯、排崗位的計算，照舊版機器人同一套算法搬過來。只算，不碰資料庫。
// 店裡的用量、基本量這些數字放資料庫（calc_cfg），這裡不寫。
// 時間一律用「台北時間往前挪 8 小時當 UTC」的 Date，所以全部用 getUTC…
const H8 = 288e5, DAY = 864e5, HR = 36e5;
export const tw = ms => new Date(ms + H8);
export const ymd = d => d.toISOString().slice(0, 10);
export const at = (s, h = 0, m = 0) => new Date(Date.parse(s + 'T00:00:00Z') + h * HR + m * 6e4);
const addD = (s, n) => ymd(new Date(Date.parse(s + 'T00:00:00Z') + n * DAY)), dowOf = s => at(s).getUTCDay();
export const TEA = ['和茶', '307', '308', '紅茶', '505', '406'];
const WDN = '日一二三四五六', clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const near = cc => Math.max(0, Math.round(cc / 5000) * 5000);
// 凌晨 5 點前都算前一天（常常半夜才改）
export const teaDay = now => { const d = tw(now); return d.getUTCHours() < 5 ? addD(ymd(d), -1) : ymd(d); };

// 某天的倍數（1＝平常日、26 度以上、沒下雨）
function teaF(I, d) {
  const c = I.cfg, w = (I.wx || {})[d], hol = (I.hol || {})[d], W = c.WDF[I.store], base = (W[2] + W[3] + W[4]) / 3, wk = dowOf(d), why = {};
  const fd = hol ? c.HOLF[I.store] : W[wk] / base; let fc = 1, fr = 1;
  why.day = hol || '星期' + WDN[wk]; why.dayp = Math.round((fd - 1) * 100);
  if (w) {
    for (const r of c.COLD[I.store]) if (w.hi >= r[0]) { fc = r[1]; break; }
    const R = c.RAIN[I.store], rh = w.rh; fr = rh >= 6 ? R[2] : rh >= 3 ? R[1] : rh >= 1 ? R[0] : 1;
    why.hi = w.hi; why.lo = w.lo; why.rh = rh; why.cold = Math.round((1 - fc) * 100); why.rain = Math.round((1 - fr) * 100);
  }
  return { f: fd * fc * fr, why };
}
// 幹部最近 14 天每天最後決定的量取中位數；少於 3 天的用原本給的
function teaBase(I, tmr) {
  const from = addD(tmr, -14), day = {}, out = {};
  (I.adj || []).forEach(r => { if (r.part !== 'night' || r.for < from || r.for >= tmr) return; const o = day[r.item] = day[r.item] || {}; if (r.v === null) delete o[r.for]; else o[r.for] = Number(r.v); });
  Object.keys(day).forEach(t => { const a = Object.values(day[t]).sort((p, q) => p - q), n = a.length; if (n >= 3 && (TEA.includes(t) || t === '厚奶')) out[t] = n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2; });
  return out;
}
// 今天早班（收班後看全天）杯數跟最近 4 週同一天比，差的一半算進去，限制 −20%～+15%
function teaPerf(I, d) {
  const C = I.cups || {}, t = C[d] || {}; if (!(t.am > 0)) return null;
  const am = [], all = []; for (let w = 1; w <= 4; w++) { const r = C[addD(d, -7 * w)] || {}; if (r.am > 0) am.push(r.am); if (r.am > 0 && r.pm > 0) all.push(r.am + r.pm); }
  const avg = a => a.reduce((s, x) => s + x, 0) / a.length, f = r => clamp(1 + (r - 1) * .5, .8, 1.15); if (am.length < 2) return null;
  const ra = t.am / avg(am), o = { cups: t.am, avg: Math.round(avg(am)), r: ra, f: f(ra) };
  if (t.pm > 0 && all.length >= 2) { const n = t.am + t.pm, rd = n / avg(all); o.day = { cups: n, avg: Math.round(avg(all)), r: rd, f: f(rd) }; o.f = o.day.f; }
  return o;
}
// 算出來的量（還沒套手動改的）。桶的單位是桶，不是 cc
export function teaPlan(I, d) {
  const c = I.cfg, tmr = addD(d, 1), Fm = teaF(I, tmr), tr = I.trend || [1, 1, 1, 1, 1, 1], PF = teaPerf(I, d), pf = PF ? PF.f : 1, pk = clamp(pf, .9, 1.1), mf = PF && PF.day ? PF.day.f : 1, B = teaBase(I, tmr);
  const night = {}, morn = {};
  TEA.forEach((t, i) => { night[t] = near((B[t] != null ? B[t] * 10000 : c.NIGHT[i]) * Fm.f * pk) / 10000; morn[t] = near(c.MORN[i] * Fm.f * tr[i] * mf - c.MACHINE[i]) / 10000; });
  night.厚奶 = Math.max(1, Math.round((B.厚奶 != null ? B.厚奶 : c.MILK_NIGHT) * Fm.f * pk)); morn.厚奶 = Math.max(1, Math.round(c.MILK_MORN * Fm.f));
  night.琥珀糖 = Math.max(c.SUGAR_NIGHT, Math.round(c.SUGAR_NIGHT * Fm.f * pf)); morn.琥珀糖 = Math.max(c.SUGAR_MORN, Math.round(c.SUGAR_MORN * Fm.f * mf));
  night.白玉 = Fm.f >= .9 ? 2000 : 1500;
  return { day: d, tmr, f: Fm.f, why: Fm.why, trend: tr, perf: PF, night, morn };
}

// ---------- 冰箱每一桶什麼時候到期、會不會剩 ----------
const weOf = (I, d) => { const w = dowOf(d); return w === 5 || w === 6 || w === 0 || !!(I.hol || {})[d]; };
function rate(I, i, t, tr) {
  const h = t.getUTCHours() + t.getUTCMinutes() / 60, S = I.cfg.SEG[I.store][weOf(I, ymd(t)) ? 'we' : 'wd'];
  return h >= 9.5 && h < 11 ? S[0][i] / 1.5 * tr : h >= 11 && h < 16 ? S[1][i] / 5 * tr : h >= 16 && h < 22.5 ? S[2][i] / 6.5 * tr : 0;
}
const xrate = (I, x, t) => { const h = t.getUTCHours() + t.getUTCMinutes() / 60; if (h < 9.5 || h >= 22.5) return 0; return ((I.cfg.XUSE[I.store] || {})[x.k] || [0, 0])[weOf(I, ymd(t)) ? 1 : 0] * x.cap / 13; };
export const expAt = (t, ms) => { if (t !== '505') return ms + 24 * HR; const d = tw(ms), close = at(ymd(d), 22, 30).getTime() - H8; return Math.min(ms + 12 * HR, close > ms ? close : ms + 12 * HR); };
function sim(B, now, use) {   // 先用最早的那桶，每 15 分鐘走一格，到期還剩的就是會倒掉的
  let waste = 0; const end = B[B.length - 1].exp;
  for (let t = now; t < end;) {
    const nx = t + 9e5; let u = use(tw(t)) / 4;
    B.forEach(x => { if (!x.done && x.exp <= nx && x.exp > t) { waste += x.left; x.waste = x.left; x.left = 0; x.done = 1; } });
    for (const x of B) { if (u <= 0) break; if (x.done || x.left <= 0) continue; const y = Math.min(u, x.left); x.left -= y; u -= y; if (x.left <= 0) x.done = 1; }
    t = nx;
  }
  return waste;
}
export function teaExp(I, now) {
  const fr = I.fridge; if (!fr || !fr.b) return [];
  const tr = I.trend || [1, 1, 1, 1, 1, 1], d0 = ymd(tw(now)), out = [];
  const one = (k, u, cap, B, use, gap, r) => { if (!B.length) return; const w = sim(B, now, use), first = B[0].exp, same = B.filter(x => Math.abs(x.exp - first) < HR).length; out.push({ k, u, cap, n: B.reduce((s, x) => s + x.s, 0), first, same, after: B.length - same, gap, waste: r(w), list: B.map(x => ({ t: x.t, e: x.exp, s: x.s, w: r(x.waste || 0) })) }); };
  TEA.forEach((t, i) => { let du = 0; for (let h = 0; h < 24; h++) du += rate(I, i, at(d0, h, 30), tr[i]);
    one(t, '桶', 10000, (fr.b[t] || []).map(x => ({ t: x.t, s: x.s, exp: expAt(t, x.t), left: x.s * 10000 })).sort((a, b) => a.t - b.t), x => rate(I, i, x, tr[i]), du > 0 ? Math.max(1, Math.round(10000 / (du / 13))) : 0, w => Math.round(w / 500) * 500); });
  I.cfg.X.forEach(x => { const du = ((I.cfg.XUSE[I.store] || {})[x.k] || [0, 0])[0];
    one(x.k, x.u, x.cap, (fr.b[x.k] || []).map(y => ({ t: y.t, s: 1, exp: y.t + x.h * HR, left: x.cap })).sort((a, b) => a.t - b.t), t => xrate(I, x, t), du > 0 ? Math.max(1, Math.round(13 / du)) : 0, w => Math.round(w / x.cap * 2) / 2 * x.cap); });
  return out;
}

// ---------- 排崗位 ----------
// 崗位：櫃台、吧台、煮茶、調飲，第 5 個是出餐（不用職能）。職能：0 不會、1 學習中、2 可獨立、3 可帶人
export const GW = { ST: ['櫃台', '吧台', '煮茶', '調飲', '出餐'], W: [1, 1, 1.3, 1.5, .6], POS: [0, 1, 3, 2, .5], BLOCKS: [['18:00', '20:30'], ['20:30', '23:00']], UP: 8 };
const min = t => { t = String(t).replace(':', ''); return +t.slice(0, t.length - 2) * 60 + +t.slice(-2); };
const gPos = idx => idx.reduce((a, k) => a + GW.POS[k], 0) / idx.length;
const gRand = seed => { let x = 0; for (let i = 0; i < seed.length; i++) x = (x * 31 + seed.charCodeAt(i)) % 2147483647; return () => { x = (x * 48271) % 2147483647; return x / 2147483647; }; };
export function gNear(lvOf, rows, ri) {   // 隔壁（含同崗位）有沒有人能帶
  let best = '', bd = 9; const p0 = gPos(rows[ri].idx);
  rows.forEach(r => { const d = Math.abs(gPos(r.idx) - p0); if (d > 1) return; r.who.forEach(w => { const l = lvOf(w.name); if (l && rows[ri].idx.every(k => l[k] >= 3) && d < bd) { bd = d; best = w.name; } }); });
  return best;
}
function gSolve(people, prev, rnd, topK) {
  const n = people.length; if (!n) return topK ? [{ rows: [], sc: 0 }] : [];
  if (n > 8) throw new Error('too_many');
  const st = n >= 5 ? [[0], [4], [1], [2], [3]] : n >= 4 ? [[0], [1], [2], [3]] : n === 3 ? [[0, 1], [2], [3]] : [[0, 1], [2, 3]];
  const label = st.map(g => g.map(k => GW.ST[k]).join('／')), J = st.length;
  const LV = people.map(p => st.map(g => Math.min(...g.map(k => p.lv[k])))), SEG = people.map(p => st.map(g => Math.max(...g.map(k => p.seg[k])))), TCH = people.map(p => st.map(g => g.every(x => p.lv[x] >= 3)));
  const WJ = st.map(g => Math.max(...g.map(k => GW.W[k]))), PJ = st.map(gPos), BAR = st.map(g => g.includes(1)), STRONG = people.map(p => p.lv.filter(v => v >= 3).length >= 2);
  const PREV = people.map(p => st.map((g, j) => !!(prev && prev[p.name] === label[j]))), hasT = people.some(p => p.lv.some(v => v >= 3)), noise = people.map(() => st.map(() => rnd() * 6));
  let best = null, bs = -1e9; const a = new Array(n), all = [], keep = topK && topK > 1, cnt = new Array(J), top = new Array(J);
  (function rec(i) {
    if (i === n) {
      let sc = 0, learners = 0, k, j, q;
      for (j = 0; j < J; j++) { cnt[j] = 0; top[j] = -1; }
      for (k = 0; k < n; k++) { j = a[k]; cnt[j]++; if (LV[k][j] > top[j]) top[j] = LV[k][j]; }
      for (j = 0; j < J; j++) { if (!cnt[j]) { sc -= 500 * WJ[j]; continue; } if (top[j] >= 2) sc += 100 * WJ[j]; else if (top[j] === 1) { sc += 80 * WJ[j]; learners++; } }
      for (k = 0; k < n; k++) { if (LV[k][a[k]] !== 1) continue; let ok = false; for (q = 0; q < n && !ok; q++) if (q !== k && Math.abs(PJ[a[q]] - PJ[a[k]]) <= 1 && TCH[q][a[k]]) ok = true; if (!ok) sc -= 400; }
      for (k = 0; k < n; k++) if (BAR[a[k]] && STRONG[k]) sc += 30;
      if (learners > 1) sc -= 70 * (learners - 1);
      for (k = 0; k < n; k++) { j = a[k]; const lv = LV[k][j]; if (lv === 0) sc -= 1000; if (lv === 1 && hasT) sc += 25 + Math.max(0, GW.UP - SEG[k][j]); if (cnt[j] > 1) sc += lv === 1 ? 5 : -15; if (PREV[k][j]) sc -= 600; sc += noise[k][j]; }
      if (keep) all.push({ a: a.slice(), sc });
      if (sc > bs) { bs = sc; best = a.slice(); }
      return;
    }
    for (let jj = 0; jj < J; jj++) { a[i] = jj; rec(i + 1); }
  })(0);
  const build = asg => label.map((l, j) => ({ st: l, idx: st[j], who: people.map((p, k) => asg[k] === j ? { name: p.name, learn: LV[k][j] === 1 } : null).filter(Boolean) })).sort((x, y) => gPos(x.idx) - gPos(y.idx));
  if (topK === 1) return [{ rows: build(best), sc: bs }];
  if (topK) return all.sort((x, y) => y.sc - x.sc).slice(0, topK).map(x => ({ rows: build(x.a), sc: x.sc }));
  return build(best);
}
const gVRow = rows => rows.find(r => r.idx.includes(4)) || rows.find(r => r.idx.includes(2)) || null, gVWho = rows => { const r = gVRow(rows); return r && r.who[0] ? r.who[0].name : ''; };
const gFew = (cand, cnt, rnd) => { let best = [], bn = 1e9; cand.forEach(n => { const c = cnt[n] || 0; if (c < bn) { bn = c; best = [n]; } else if (c === bn) best.push(n); }); return best.length ? best[Math.floor(rnd() * best.length)] : ''; };
const gPd = (I, cand, rnd) => gFew(cand, I.pdcnt || {}, rnd);
// I：{store, day, am, roster:[{name, t:'1800-2300'}], skill:{名字:[4]}, seg:{名字:[4]}, visit:{loc, route}|null, vcnt, pdcnt}
export function gPlan(I) {
  const key = I.day.replace(/-/g, ''), R = I.roster.map(p => { const m = /^(\d{3,4})-(\d{3,4})/.exec(p.t || ''); return m ? { name: p.name, t: p.t, s: min(m[1]), e: min(m[2]) } : null; }).filter(Boolean);
  const people = R.map(p => ({ name: p.name, t: p.t })), unknown = I.am ? [] : R.filter(p => !I.skill[p.name]).map(p => p.name);
  if (I.am) {
    const rnd = gRand(key + I.store + 'am'); let visit = null; if (!R.length) return { am: true, people, visit, pd: '', pdCand: [], blocks: [], unknown };
    if (I.visit) { const vs = /13[:：]?30/.test(I.visit.route || '') ? 810 : 870, ve = 960; let vc = R.filter(p => p.s <= vs && p.e >= ve).map(p => p.name); if (!vc.length) vc = R.map(p => p.name); visit = { name: gFew(vc, I.vcnt || {}, rnd), loc: I.visit.loc, route: I.visit.route || '', t: Math.floor(vs / 60) + ':' + String(vs % 60).padStart(2, '0') + '–16:00', cand: vc }; }
    let pc = R.filter(p => p.s <= 840 && p.e >= 960).map(p => p.name); if (!pc.length) pc = R.map(p => p.name);
    return { am: true, people, visit, pd: gPd(I, visit && pc.length > 1 ? pc.filter(n => n !== visit.name) : pc, rnd), pdCand: pc, blocks: [], unknown };
  }
  const rnd = gRand(key + I.store), vp = I.visit, pick = ([a, b]) => R.filter(p => p.s <= min(a) + 30 && p.e >= min(b) - 60).map(p => ({ name: p.name, lv: [...(I.skill[p.name] || [0, 0, 0, 0]), 2], seg: [...((I.seg || {})[p.name] || [0, 0, 0, 0]), 0] }));
  const p1 = pick(GW.BLOCKS[0]), p2 = pick(GW.BLOCKS[1]); let r1, r2, bt = -1e9; const tot = [];
  // 兩段一起算：第一段挑前幾名，各自配最好的第二段，取總分最高的
  const cands = p1.length <= 6 ? gSolve(p1, null, rnd, p1.length >= 6 ? 12 : 40) : [{ rows: gSolve(p1, null, rnd), sc: 0 }];
  cands.forEach(c => { const pv = {}; c.rows.forEach(r => r.who.forEach(w => { pv[w.name] = r.st; })); const s2 = p2.length ? gSolve(p2, pv, rnd, 1)[0] : { sc: 0, rows: [] }; tot.push({ t: c.sc + s2.sc, rows: c.rows, r2: s2.rows }); if (c.sc + s2.sc > bt) { bt = c.sc + s2.sc; r1 = c.rows; r2 = s2.rows; } });
  if (vp && tot.length > 1) { const tol = Math.max(.5, Math.abs(bt) * .05); let bv = 1e9, b2 = -1e9; tot.forEach(x => { if (x.t < bt - tol) return; const w = gVWho(x.rows), c = w ? (I.vcnt || {})[w] || 0 : 99; if (c < bv || (c === bv && x.t > b2)) { bv = c; b2 = x.t; r1 = x.rows; r2 = x.r2; } }); }
  const blocks = [[GW.BLOCKS[0], p1, r1], [GW.BLOCKS[1], p2, r2]].map(([b, p, rows]) => ({ t: b.join('–'), people: p.map(x => x.name), rows: rows || [] }));
  const last = blocks[1].people.length ? blocks[1].people : blocks[0].people, vr = vp && gVRow(blocks[0].rows);
  const P = { am: false, people, blocks, pd: gPd(I, last, rnd), pdCand: last, visit: vr && vr.who[0] ? { name: vr.who[0].name, loc: vp.loc, route: vp.route || '', t: blocks[0].t, st: vr.st, cand: blocks[0].people } : null, unknown };
  return gCheck(P, I.skill);
}
// 重新標學習中、誰帶、提醒（換過人之後也要跑）
export function gCheck(P, skill) {
  const lvOf = n => skill[n] ? [...skill[n], 2] : null; P.warn = [];
  (P.blocks || []).forEach(b => b.rows.forEach((r, ri) => {
    if (!r.who.length && b.people.length) P.warn.push(`${b.t} ${r.st}沒人`);
    r.who.forEach(w => { const s = lvOf(w.name), lv = s ? Math.min(...r.idx.map(k => s[k])) : 0; w.learn = lv === 1; w.by = w.learn ? gNear(lvOf, b.rows, ri) : ''; if (lv === 0) P.warn.push(`${b.t} ${w.name}不會${r.st}`); if (lv === 1 && !w.by) P.warn.push(`${b.t} ${w.name}學${r.st}，旁邊沒有會帶的人`); });
  }));
  return P;
}
