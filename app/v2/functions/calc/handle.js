// 收到一個動作要做什麼。跟外面連線的兩件事（資料庫、天氣）由 index.ts 給，這樣本機也測得到
import { teaPlan, teaExp, gPlan, gCheck } from './calc.js';
const SKIP = ['可樂', '籃可樂'];   // 老闆自己排的班不算進崗位，照舊版
const clean = x => typeof x === 'string' ? x.slice(0, 200) : '';
export function wxParse(j) {
  if (!j || !j.daily || !j.hourly) return null; const o = {};
  j.daily.time.forEach((t, i) => { const a = j.daily.temperature_2m_max[i], b = j.daily.temperature_2m_min[i]; if (a != null && b != null) o[t] = { hi: Math.round(a), lo: Math.round(b), rh: 0 }; });
  j.hourly.time.forEach((t, i) => { const d = t.slice(0, 10), h = +t.slice(11, 13); if (o[d] && j.hourly.precipitation[i] >= .5 && h >= 10 && h <= 21) o[d].rh++; });
  return Object.keys(o).length ? o : null;
}
// 今天在這間店的人。時段後面有另一間店的字＝去對面支援；對面的人有這間店的字＝過來支援
export function rosterOf(rows, store, am, ov) {
  const seen = {}, L = [];
  rows.forEach(r => { if (SKIP.includes(r.n)) return; const m = /^(\d{4}-\d{4})(.*)$/.exec(r.t || ''); if (!m) return; const S = r.at, T = S === '熱河' ? '鳳山中山' : '熱河', at = m[2].includes(T[0]) && r.home !== T ? T : S; if (at !== store || seen[r.n] || (+m[1].slice(0, 4) < 1400) !== am) return; seen[r.n] = 1; L.push({ name: r.n, t: m[1] }); });
  const off = ov.filter(x => x.off).map(x => x.n), P = L.filter(p => !off.includes(p.name)); ov.filter(x => !x.off && !P.some(p => p.name === x.n)).forEach(x => P.push({ name: x.n, t: x.t })); return P;
}
export async function handle(p, rpc, wx, now) {
  const token = clean(p.token), store = clean(p.store);
  if (p.op === 'tea') {
    const I = await rpc('calc_tea_in', { p_token: token, p_store: store, p_prev: !!p.prev }); let W = null; if (!I.cfg) throw new Error('not_ready');
    if (!I.wx_at || now - Date.parse(I.wx_at) > 36e5 || !I.wx[I.day]) { for (let k = 0; k < 2 && !W; k++) try { W = wxParse(await wx(I.cfg.LOC[store])); } catch { /* 天氣抓不到就用上次的 */ } if (W) Object.assign(I.wx, W); }
    const v = await rpc('calc_tea_out', { p_token: token, p_store: store, p_day: I.day, p_plan: teaPlan(I, I.day), p_wx: W });
    return { ...v, exp: teaExp(I, now) };
  }
  if (p.op === 'duty') {
    const day = clean(p.day), am = !!p.am, redo = !!p.redo || Array.isArray(p.move), I = await rpc('calc_duty_in', { p_token: token, p_store: store, p_day: day, p_am: am, p_lead: redo }); let P;
    if (Array.isArray(p.move)) {   // [第幾段, 名字, 換去哪一站]
      const [b, n, st] = p.move, B = I.plan && I.plan.blocks[+b]; if (!B) throw new Error('not_ready'); const to = B.rows.find(r => r.st === st), from = B.rows.find(r => r.who.some(w => w.name === n)); if (!to || !from) throw new Error('not_found');
      const w = from.who.find(x => x.name === n); from.who = from.who.filter(x => x !== w); to.who.push(w); P = gCheck(I.plan, I.skill);
      const vr = P.visit && P.blocks[0].rows.find(r => r.who.some(x => x.name === P.visit.name)); if (vr) P.visit.st = vr.st;
    } else {
      const roster = rosterOf(I.rows, store, am, I.ov), key = L => L.map(x => x.name + x.t).sort().join(), keep = I.plan && !redo && !(I.fresh && roster.length && key(roster) !== key(I.plan.people || []));
      if (!keep && !roster.length) throw new Error('no_shift');
      P = keep ? I.plan : gPlan({ store, day, am, roster, skill: I.skill, seg: I.seg, visit: I.visit, vcnt: I.vcnt, pdcnt: I.pdcnt });
    }
    return rpc('calc_duty_out', { p_token: token, p_store: store, p_day: day, p_am: am, p_plan: P, p_new: !redo });
  }
  throw new Error('bad_field');
}
