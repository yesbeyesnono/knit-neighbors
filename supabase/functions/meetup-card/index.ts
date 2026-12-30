// meetup-card — 새 모임의 공지 카드 그림을 만든다(2026-12-30 대표 "supabase 에서 한번에", schema 256).
//   · 그 전에는 GitHub 예약 작업이 만들어 몇 시간씩 늦었음 → 크론 meetup-card-img 가 5분마다, 만들 것이 있을 때만 부른다
//   · 그림: 주최자의 모임 글 첫 사진(1020×714 로 맞춤) + 오른쪽 위 반투명 판 · 흰 지도 · 빨간 점 · 지역 이름 / 사진이 없으면 올리브 바탕에 큰 지도
//   · 보관함 posts/meetup/<모임 id>.jpg — 카드(home_notices_v2)의 img 는 meetup_cards_sync 가 이 주소로 넣는다
//   · 한 번에 한 장(처리 시간 한도 — 나머지는 5분 뒤). 실패하면 500 → srv_errors 에 남고 다음 번에 다시. 호출은 x-jigi-secret 으로만
import { createClient } from "jsr:@supabase/supabase-js@2";
import { initWasm, Resvg } from "npm:@resvg/resvg-wasm@2.6.2";
import jpeg from "npm:jpeg-js@0.4.4";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
const ASSET = "https://app.knitup.co.kr/tools/meetup-cards/";   // 지도(kr-provinces.json) · 글꼴(card-font.otf)
const W = 1020, H = 714;
type Job = { id: string; lat: number; lng: number; label: string | null; photo: string | null };
type Prov = { name: string; rings: [number, number][][] };

async function get(url: string): Promise<Uint8Array> {
  const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`${r.status} ${url.split("/").pop()}`);
  return new Uint8Array(await r.arrayBuffer());
}
let ready: Promise<{ prov: Prov[]; font: Uint8Array }> | null = null;
function setup() {
  return ready ??= (async () => {
    const [prov, font] = await Promise.all([get(ASSET + "kr-provinces.json"), get(ASSET + "card-font.otf"), get("https://unpkg.com/@resvg/resvg-wasm@2.6.2/index_bg.wasm").then((w) => initWasm(w))]);
    return { prov: JSON.parse(new TextDecoder().decode(prov)) as Prov[], font };
  })().catch((e) => { ready = null; throw e; });
}
const b64 = (u: Uint8Array) => { let s = ""; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const esc = (s: string) => s.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);
const area = (r: [number, number][]) => Math.abs(r.reduce((t, p, i) => { const q = r[(i || r.length) - 1]; return t + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;

function svg(q: Job, prov: Prov[], photo: string | null): string {
  const inSeoul = q.lng >= 126.76 && q.lng <= 127.19 && q.lat >= 37.42 && q.lat <= 37.71;   // 서울 안이면 서울 지도, 밖이면 전국 지도
  let rings: [number, number][][], B: number[];
  if (inSeoul) {
    rings = prov.filter((p) => p.name.startsWith("서울")).flatMap((p) => p.rings);
    const xs = rings.flat().map((c) => c[0]), ys = rings.flat().map((c) => c[1]);
    B = [Math.min(...xs) - .02, Math.max(...xs) + .02, Math.min(...ys) - .02, Math.max(...ys) + .02];
  } else { rings = prov.flatMap((p) => p.rings).filter((r) => area(r) >= 0.004); B = [124.55, 129.65, 33.05, 38.65]; }
  const [x0, x1, y0, y1] = B, K = Math.cos((y0 + y1) / 2 * Math.PI / 180), ratio = (x1 - x0) * K / (y1 - y0);
  let mw: number, mh: number, ox: number, oy: number, bg: string, label: string;
  const name = esc((q.label || "").trim().slice(0, 14));
  if (photo) {
    if (inSeoul) { mw = 250; mh = Math.round(mw / ratio); } else { mh = 230; mw = Math.round(mh * ratio); }
    const pw = mw + 44, ph = mh + 86, px = W - 22 - pw, py = 22; ox = px + 22; oy = py + 18;
    const im = (x = "") => `<image href="${photo}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice"${x}/>`;
    bg = `<defs><clipPath id="c"><rect x="${px}" y="${py}" width="${pw}" height="${ph}" rx="22"/></clipPath><filter id="b" filterUnits="userSpaceOnUse" x="${px - 45}" y="0" width="${W - px + 45}" height="${py + ph + 45}"><feGaussianBlur stdDeviation="14"/></filter></defs>`
      + im() + `<g clip-path="url(#c)">${im(' filter="url(#b)"')}</g><rect x="${px}" y="${py}" width="${pw}" height="${ph}" rx="22" fill="#1C2414" fill-opacity=".55"/>`;
    const fs = Math.min(25, Math.floor((pw - 24) / Math.max(1, name.length)));
    label = `<text x="${px + pw / 2}" y="${py + ph - 25}" font-size="${fs}" text-anchor="middle"`;
  } else {
    mh = 560; mw = Math.round(mh * ratio); if (mw > 620) { mw = 620; mh = Math.round(mw / ratio); }
    ox = W - 60 - mw; oy = Math.floor((H - mh) / 2) - 20;
    bg = `<rect width="${W}" height="${H}" fill="#3F4F22"/>`; label = `<text x="60" y="${H - 90}" font-size="44"`;
  }
  const xy = (lo: number, la: number) => [ox + (lo - x0) / (x1 - x0) * mw, oy + (y1 - la) / (y1 - y0) * mh];
  const d = rings.map((r) => "M" + r.map((c) => xy(c[0], c[1]).map((n) => n.toFixed(1)).join(" ")).join("L") + "Z").join("");
  const [cx, cy] = xy(q.lng, q.lat), rr = photo ? 11 : 16;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${bg}<path d="${d}" fill="#fff" fill-opacity=".92"${inSeoul ? "" : ' stroke="#BEC8AF" stroke-width=".7"'}/>`
    + `<circle cx="${cx}" cy="${cy}" r="${rr + 4}" fill="#fff"/><circle cx="${cx}" cy="${cy}" r="${rr}" fill="#C8453A"/>${name ? `${label} font-family="Noto Sans CJK KR" font-weight="700" fill="#fff">${name}</text>` : ""}</svg>`;
}

async function make(q: Job) {
  const { prov, font } = await setup();
  let photo: string | null = null;
  if (q.photo) {   // 사진을 못 받으면 그림을 만들지 않고 다음 번에 다시(지도만 있는 그림으로 굳지 않게). 글이 지워져 사진이 없으면(400·404) 지도만
    try { const u = await get(q.photo); photo = `data:image/${u[0] === 0x89 ? "png" : "jpeg"};base64,` + b64(u); }
    catch (e) { if (!/^40[04] /.test((e as Error).message)) throw e; console.error("[meetup-card] 사진 없음", q.id); }
  }
  const r = new Resvg(svg(q, prov, photo), { font: { fontBuffers: [font], loadSystemFonts: false, defaultFontFamily: "Noto Sans CJK KR" } }).render();
  const jpg = jpeg.encode({ data: r.pixels, width: r.width, height: r.height }, 86).data; r.free();
  const { error } = await db.storage.from("posts").upload(`meetup/${q.id}.jpg`, jpg, { contentType: "image/jpeg", upsert: true, cacheControl: "3600" });
  if (error) throw new Error("올리기 실패: " + error.message);
}

Deno.serve(async (req) => {
  const { data: s } = await db.from("jigi_config").select("value").eq("key", "hook_secret").single();
  if (!s?.value || req.headers.get("x-jigi-secret") !== s.value) return json({ error: "no" }, 401);
  const { data, error } = await db.rpc("meetup_card_todo");
  if (error) return json({ error: error.message }, 500);
  const jobs = ((data ?? []) as Job[]).slice(0, 1), bad: string[] = [];
  for (const q of jobs) try { await make(q); } catch (e) { console.error("[meetup-card]", q.id, (e as Error).message); bad.push((e as Error).message); }
  return bad.length ? json({ error: "모임 카드 그림 " + bad[0] }, 500) : json({ ok: true, made: jobs.length });
});
