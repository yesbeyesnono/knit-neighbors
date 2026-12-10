// 뜨개 소식 수집 자료(radar)를 받는 창구 (2026-12-10 대표, schema 210).
// 비공개 저장소 yesbeyesnono/knitup-radar 의 자동 작업만 부른다 — 요청마다 연결 열쇠(x-radar-key)를 확인한다.
// 서버에는 열쇠의 해시만 둔다(jigi_config.radar_key_hash). 열쇠 값은 어디에도 내보내지 않는다.
//   ① JSON { day, data, sources, images } → radar_ingest (소식·출처를 쌓고, 아직 없는 사진 목록 need 를 돌려줌)
//   ② ?img=<images/이름>&sha=<지문> + 사진 바이트 → 비공개 보관함 radar 에 넣고 radar_image_done
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
const MAX_JSON = 8 * 1024 * 1024, MAX_IMG = 1024 * 1024;
const TYPES: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

async function sha256(s: string): Promise<string> {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
function same(a: string, b: string): boolean {   // 길이가 같은 두 해시를 끝까지 견줌
  if (a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
async function keyOk(req: Request): Promise<boolean> {
  const k = req.headers.get("x-radar-key") ?? "";
  if (k.length < 32 || k.length > 200) return false;
  const { data } = await db.from("jigi_config").select("value").eq("key", "radar_key_hash").maybeSingle();
  const want = String(data?.value ?? "");
  if (want.length !== 64) return false;
  return same(await sha256(k), want);
}

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST") return json({ error: "method" }, 405);
    if (!(await keyOk(req))) return json({ error: "forbidden" }, 403);
    const u = new URL(req.url);
    const img = u.searchParams.get("img");
    if (img) {
      const sha = (u.searchParams.get("sha") ?? "").toLowerCase();
      const m = /^images\/[A-Za-z0-9._\-]{1,120}\.(jpg|jpeg|png|webp)$/i.exec(img);
      if (!m || !/^[0-9a-f]{40}$/.test(sha)) return json({ error: "bad image name" }, 400);
      const buf = new Uint8Array(await req.arrayBuffer());
      if (!buf.length || buf.length > MAX_IMG) return json({ error: "image size" }, 413);
      const ext = m[1].toLowerCase();
      const path = `i/${sha}.${ext === "jpeg" ? "jpg" : ext}`;
      const up = await db.storage.from("radar").upload(path, buf, { contentType: TYPES[ext], upsert: true });
      if (up.error) return json({ error: "store", detail: up.error.message }, 500);
      const done = await db.rpc("radar_image_done", { p_image: img, p_sha: sha, p_path: path });
      if (done.error) return json({ error: "mark", detail: done.error.message }, 500);
      return json({ ok: true, path, items: done.data });
    }
    const text = await req.text();
    if (text.length > MAX_JSON) return json({ error: "too large" }, 413);
    const b = JSON.parse(text);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(b?.day ?? "")) || typeof b?.data !== "object" || !b.data) return json({ error: "bad body" }, 400);
    const r = await db.rpc("radar_ingest", { p_day: b.day, p_data: b.data, p_sources: Array.isArray(b.sources) ? b.sources : [], p_images: b.images && typeof b.images === "object" ? b.images : {} });
    if (r.error) return json({ error: "ingest", detail: r.error.message }, 500);
    return json(r.data);
  } catch (e) {
    return json({ error: "fail", detail: String((e as Error)?.message ?? e).slice(0, 200) }, 500);
  }
});
