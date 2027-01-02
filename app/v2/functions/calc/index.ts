// 留茶湯的量、崗位安排。登入和權限都在資料庫判斷（calc_tea_in、calc_duty_in），這裡只拿來算、算完存回去。
// 職能和店裡的用量只在這裡用，不會傳到手機。
import { handle } from "./handle.js";
const URL_ = Deno.env.get("SUPABASE_URL")!, KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, SITE = "https://syunpin1111201-hub.github.io";
const H = { "Access-Control-Allow-Origin": SITE, "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Methods": "POST", "Access-Control-Max-Age": "86400", "Vary": "Origin", "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
const out = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: H });
const rpc = async (fn: string, a: unknown) => {
  const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json" }, body: JSON.stringify(a) });
  const j = await r.json().catch(() => null); if (!r.ok) throw Object.assign(new Error((j && j.message) || "rpc"), { code: (j && j.code) || "" }); return j;
};
const wx = async (loc: number[]) => { const c = new AbortController(), t = setTimeout(() => c.abort(), 5000); try { const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${loc[0]}&longitude=${loc[1]}&daily=temperature_2m_max,temperature_2m_min&hourly=precipitation&timezone=Asia%2FTaipei&forecast_days=3`, { signal: c.signal }); return await r.json(); } finally { clearTimeout(t); } };
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: H });
  const o = req.headers.get("origin"); if (req.method !== "POST" || (o && o !== SITE)) return out({ code: "forbidden" }, 403);
  let p: Record<string, unknown>; try { const t = await req.text(); if (t.length > 20000) return out({ code: "bad_field" }, 413); p = JSON.parse(t); } catch { return out({ code: "bad_field" }, 400); }
  try { return out(await handle(p, rpc, wx, Date.now())); }
  catch (e) { const m = String((e as Error).message || ""); const ok = /^[a-z_]{3,30}$/.test(m); if (!ok) console.error(m.slice(0, 300)); return out({ code: ok ? m : "busy" }, 400); }
});
