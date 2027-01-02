// 뜨개 마을 '카메라로 함께 뜨기' — 영상 중계(Cloudflare Realtime SFU)를 대신 불러 주는 창구(2026-12-07 대표: 한 자리에 열 명도 서로 보이게).
// 앱은 영상을 Cloudflare 로 보내고 받는다. 그 연결을 만드는 요청(세션 만들기 · 내 영상 올리기 · 이웃 영상 받기)만 이 함수를 거친다.
// 영상·소리는 이 함수를 지나가지 않고, 어디에도 저장하지 않는다.
// 환경변수(선택): CF_TURN_KEY_ID · CF_TURN_KEY_TOKEN (Cloudflare › Realtime › TURN 서버) — 통신사 망처럼 바로 이어지지 않는 기기를 위한 중계 길. 없으면 { iceServers:null }.
// 환경변수: CF_RTC_APP_ID · CF_RTC_APP_TOKEN (Cloudflare › Realtime › SFU 앱). 값은 어디에도 내보내지 않는다. 없으면 { on:false } — 앱은 기기끼리 바로 잇는 옛 방식으로 돈다.
// 세션은 만든 사람만 다룬다: 만들 때 서버가 서명한 key 를 함께 주고, 그 뒤 요청마다 확인한다(세션 번호는 같은 자리 이웃에게 알려지기 때문).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const SID = /^[A-Za-z0-9_-]{8,128}$/;
const NAMES = new Set(["cam", "mic"]);
const MAX_SDP = 120_000, MAX_TRACKS = 24;
// 한 회원이 하루에 부를 수 있는 횟수(2027-01-02) — 함께 뜨는 시간과는 상관없다. 보통 쓰는 양보다 훨씬 넉넉하다
const DAY = { ice: 100, new: 600, sub: 3000 };

async function sign(secret: string, text: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(text)));
  return [...sig].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function sdpOf(v: unknown, type: "offer" | "answer") {
  const d = v as { type?: string; sdp?: string } | null;
  if (!d || d.type !== type || typeof d.sdp !== "string" || d.sdp.length < 20 || d.sdp.length > MAX_SDP) return null;
  return { type, sdp: d.sdp };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const appId = Deno.env.get("CF_RTC_APP_ID") ?? "", appToken = Deno.env.get("CF_RTC_APP_TOKEN") ?? "";
    const body = await req.json().catch(() => ({}));
    const on = !!(appId && appToken);
    if (body.op === "cfg") return json({ on });
    if (!on) return json({ error: "not_ready" }, 503);

    const url = Deno.env.get("SUPABASE_URL")!;
    const sb = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const { data: u } = await sb.auth.getUser();
    const uid = u?.user?.id;
    if (!uid) return json({ error: "auth" }, 401);

    const room = async (k: "ice" | "new" | "sub") => {   // 세지 못하면 막지 않는다
      const { data: ok } = await sb.rpc("rate_hit", { p_key: `cam_${k}`, p_limit: DAY[k], p_window_sec: 86400 });
      if (ok !== false) return true;
      console.error("[town-cam] limit", k);
      try { await createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!).rpc("srv_err_put", { p_src: "limit", p_key: "함께 뜨기 영상", p_msg: "한 회원이 하루 한도를 넘음" }); } catch (_e) { /* 기록 실패는 넘어감 */ }
      return false;
    };
    const cf = async (method: string, path: string, payload?: unknown) => {
      const t0 = Date.now();
      const r = await fetch(`https://rtc.live.cloudflare.com/v1/apps/${appId}${path}`, {
        method, headers: { Authorization: `Bearer ${appToken}`, "Content-Type": "application/json" },
        body: payload === undefined ? undefined : JSON.stringify(payload),
      });
      const j = await r.json().catch(() => null);
      // 실패 기록(2026-12-21 대표 — 원인을 알 수 있게): 어떤 요청이 몇 초 만에 무슨 답으로 실패했는지만. 세션 번호·회원·영상 내용은 적지 않는다
      const bad = Array.isArray(j?.tracks) ? j.tracks.filter((t: { errorCode?: string }) => t?.errorCode).map((t: { errorCode?: string; errorDescription?: string; trackName?: string }) => `${t.trackName ?? ""}:${t.errorCode}:${String(t.errorDescription ?? "").slice(0, 120)}`) : [];
      if (!r.ok || j?.errorCode || bad.length) {
        console.error("[town-cam] fail", JSON.stringify({ op: String(body.op ?? ""), call: path.replace(/\/sessions\/[^/]+/, "/sessions/*"), status: r.status, ms: Date.now() - t0,
          code: j?.errorCode ?? null, desc: String(j?.errorDescription ?? "").slice(0, 200), tracks: bad.slice(0, 6), n: Array.isArray((payload as { tracks?: unknown[] })?.tracks) ? (payload as { tracks: unknown[] }).tracks.length : 0 }));
      }
      return { ok: r.ok, status: r.status, j };
    };

    if (body.op === "ice") {         // 연결 길 목록(STUN + 잠깐 쓰는 TURN 자격). 열쇠 자체는 내보내지 않는다
      const tid = Deno.env.get("CF_TURN_KEY_ID") ?? "", ttok = Deno.env.get("CF_TURN_KEY_TOKEN") ?? "";
      if (!tid || !ttok || !(await room("ice"))) return json({ iceServers: null });
      const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${tid}/credentials/generate-ice-servers`, {
        method: "POST", headers: { Authorization: `Bearer ${ttok}`, "Content-Type": "application/json" }, body: JSON.stringify({ ttl: 21600 }),
      });
      const j = await r.json().catch(() => null);
      if (!r.ok || !Array.isArray(j?.iceServers)) { console.error("[town-cam] ice", r.status); return json({ iceServers: null }); }
      const list = j.iceServers.map((s: { urls?: string | string[]; username?: string; credential?: string }) => ({
        ...s, urls: (Array.isArray(s.urls) ? s.urls : [String(s.urls ?? "")]).filter((u) => u && !/:53(\?|$)/.test(u)),   // 53번은 브라우저가 막는다
      })).filter((s: { urls: string[] }) => s.urls.length);
      return json({ iceServers: list });
    }

    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const fresh = async () => {      // 새 세션(정지·탈퇴 회원은 못 만든다)
      if (!(await room("new"))) return { res: json({ error: "rate" }, 429) };
      const { data: prof } = await admin.from("profiles").select("suspended_at, deleted_at").eq("id", uid).maybeSingle();
      if (!prof || prof.suspended_at || prof.deleted_at) return { res: json({ error: "forbidden" }, 403) };
      const r = await cf("POST", "/sessions/new");
      const sid = String(r.j?.sessionId ?? "");
      if (!r.ok || !SID.test(sid)) return { res: json({ error: "cf_new", status: r.status }, 502) };
      return { sid, key: await sign(appToken, `${sid}.${uid}`) };
    };
    if (body.op === "new") {
      const n = await fresh();
      return n.res ?? json({ sid: n.sid, key: n.key });
    }

    // 세션 번호 없이 온 'pub' 은 세션 만들기와 올리기를 한 번에(2026-12-17 — 켜고 보이기까지의 왕복을 줄임). 답에 sid·key 를 함께 준다
    let made: { sid: string; key: string } | null = null;
    if (body.op === "pub" && (body.sid === undefined || body.sid === null)) {
      const n = await fresh();
      if (n.res) return n.res;
      made = { sid: n.sid!, key: n.key! };
    }

    // 여기부터는 내가 만든 세션만
    const sid = made ? made.sid : String(body.sid ?? "");
    if (!SID.test(sid)) return json({ error: "bad_sid" }, 400);
    if (!made && String(body.key ?? "") !== await sign(appToken, `${sid}.${uid}`)) return json({ error: "forbidden" }, 403);

    if (body.op === "pub") {          // 내 카메라·마이크 올리기: 내 offer + 올릴 줄(mid)
      const offer = sdpOf(body.sdp, "offer");
      const tracks = Array.isArray(body.tracks) ? body.tracks.slice(0, 2) : [];
      if (!offer || !tracks.length) return json({ error: "bad_request" }, 400);
      const list = [];
      for (const t of tracks) {
        const mid = String(t?.mid ?? ""), name = String(t?.name ?? "");
        if (!/^[A-Za-z0-9]{1,16}$/.test(mid) || !NAMES.has(name)) return json({ error: "bad_track" }, 400);
        list.push({ location: "local", mid, trackName: name });
      }
      const put = async () => {      // 누가 만든 연결인지 적어 둔다(schema 269)
        const arg = { p_sid: sid, p_me: uid, p_strict: Number(body.v) >= 2 };
        let { error } = await admin.rpc("cam_put", arg);
        if (error) ({ error } = await admin.rpc("cam_put", arg));
        if (error) console.error("[town-cam] put", error.code ?? "", error.message);
      };
      const [r] = await Promise.all([cf("POST", `/sessions/${sid}/tracks/new`, { sessionDescription: offer, tracks: list }), put()]);
      return json(made && r.ok && r.j ? { ...r.j, sid: made.sid, key: made.key } : (r.j ?? { error: "cf" }), r.ok ? 200 : 502);
    }
    if (body.op === "sub") {          // 이웃의 영상 받기: 이웃 세션 번호 + 줄 이름
      const tracks = Array.isArray(body.tracks) ? body.tracks.slice(0, MAX_TRACKS) : [];
      if (!tracks.length) return json({ error: "bad_request" }, 400);
      const list = [], had = new Set<string>();
      for (const t of tracks) {
        const from = String(t?.sid ?? ""), name = String(t?.name ?? "");
        if (!SID.test(from) || from === sid || !NAMES.has(name)) return json({ error: "bad_track" }, 400);
        if (had.has(`${from}/${name}`)) continue;
        had.add(`${from}/${name}`); list.push({ location: "remote", sessionId: from, trackName: name });
      }
      const can = async () => {      // 지금 같은 자리에 있는 이웃의 것만(schema 269)
        const arg = { p_me: uid, p_sids: [...new Set(list.map((t) => t.sessionId))] };
        let { data, error } = await admin.rpc("cam_can", arg);
        if (error) ({ data, error } = await admin.rpc("cam_can", arg));
        if (error) console.error("[town-cam] can", error.code ?? "", error.message);
        return new Set<string>(Array.isArray(data) ? data : []);
      };
      const [free, ok] = await Promise.all([room("sub"), can()]);
      if (!free) return json({ error: "rate" }, 429);
      // 아직 아닌 것은 줄마다 알려 준다 — 앱은 잠시 뒤 다시 묻는다(막 앉은 참일 수 있다)
      const wait = list.filter((t) => !ok.has(t.sessionId)).map((t) => ({ sessionId: t.sessionId, trackName: t.trackName, errorCode: "seat", errorDescription: "not at the same seat" }));
      const go = list.filter((t) => ok.has(t.sessionId));
      if (!go.length) return json({ tracks: wait });
      const r = await cf("POST", `/sessions/${sid}/tracks/new`, { tracks: go });
      return json(r.j ? (wait.length ? { ...r.j, tracks: [...(r.j.tracks ?? []), ...wait] } : r.j) : { error: "cf" }, r.ok ? 200 : 502);
    }
    if (body.op === "answer") {       // 서버가 준 offer 에 대한 내 answer
      const answer = sdpOf(body.sdp, "answer");
      if (!answer) return json({ error: "bad_request" }, 400);
      const r = await cf("PUT", `/sessions/${sid}/renegotiate`, { sessionDescription: answer });
      return json(r.j ?? { ok: r.ok }, r.ok ? 200 : 502);
    }
    if (body.op === "close") {        // 그만 받을 줄 닫기
      const mids = (Array.isArray(body.mids) ? body.mids : []).map((m: unknown) => String(m)).filter((m: string) => /^[A-Za-z0-9]{1,16}$/.test(m)).slice(0, MAX_TRACKS);
      if (!mids.length) return json({ error: "bad_request" }, 400);
      const r = await cf("PUT", `/sessions/${sid}/tracks/close`, { tracks: mids.map((mid: string) => ({ mid })), force: true });
      return json(r.j ?? { ok: r.ok }, r.ok ? 200 : 502);
    }
    return json({ error: "bad_op" }, 400);
  } catch (e) {
    console.error("[town-cam]", e);
    return json({ error: "server" }, 500);
  }
});
