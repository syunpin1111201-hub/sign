// 群組點單的唯一入口。只認這幾個動作，價格、截單、權限都在資料庫函式 drink_api 裡判斷。
const URL_ = Deno.env.get("SUPABASE_URL")!, KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SITE = "https://syunpin1111201-hub.github.io";
const OK = new Set(["load","poll","send","cancel","s_info","s_in","o_in","s_out","s_load","s_poll","s_time","s_close","s_reopen","s_next","s_done","s_all","s_tick","s_stop","s_def","o_get","o_pw","o_spots","o_bot","o_phone","o_spot","o_skip","bot","bot_done"]);
const H = { "Access-Control-Allow-Origin": SITE, "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Methods": "POST", "Access-Control-Max-Age": "86400", "Vary": "Origin", "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
const out = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: H });
const no = (m: string, s = 200) => out({ ok: false, m }, s);
// 不存 IP 本身，只存加鹽後的雜湊，用來擋亂送
async function who(req: Request) {
  const ip = req.headers.get("cf-connecting-ip") || (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "?";
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(KEY), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const s = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode("ip:" + ip)));
  return [...s.slice(0, 12)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: H });
  if (req.method !== "POST") return no("不能這樣開", 405);
  const o = req.headers.get("origin");
  if (o && o !== SITE) return no("不能從這裡開", 403);
  let p: Record<string, unknown>;
  try {
    const t = await req.text();
    if (t.length > 60000) return no("資料太大了", 413);
    p = JSON.parse(t);
  } catch { return no("資料格式不對", 400); }
  if (!p || typeof p !== "object" || Array.isArray(p) || !OK.has(String(p.a))) return no("不能做這個", 400);
  try {
    const r = await fetch(URL_ + "/rest/v1/rpc/drink_api", { method: "POST", headers: { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json" }, body: JSON.stringify({ p, p_ip: await who(req) }) });
    if (!r.ok) { console.error("rpc", r.status, (await r.text()).slice(0, 300)); return no("系統忙，請再試一次", 502); }
    return out(await r.json());
  } catch (e) { console.error(String(e)); return no("系統忙，請再試一次", 502); }
});
