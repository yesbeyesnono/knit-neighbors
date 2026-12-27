// world-img — 해외 실 사전 사진(비공개 Cloudflare R2 보관함 knitup-yarn-world)을 관리자 콘솔에 보여 주기 위한 함수.
//   콘솔이 보관함 안 자리(예: jp/hamanaka/img/3961_main.jpg) 목록을 보내면, 1시간 동안만 열리는 주소를 돌려준다.
//   · 관리자만(is_admin) · 회원 앱·지기 AI 와 잇지 않는다 · 사진을 서버에 복사하지 않는다(주소만 만든다)
//   · 열쇠: R2_ACCOUNT_ID · R2_ACCESS_KEY_ID · R2_SECRET_ACCESS_KEY (Supabase › Edge Functions › Secrets, 대표가 넣음)
//     없으면 { ok:false, why:"nokey" } — 콘솔은 그때 출처 주소를 그대로 쓴다.
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const BUCKET = "knitup-yarn-world";
const EXPIRES = 3600;
const PATH_OK = /^(jp|tw|cn|world)\/[A-Za-z0-9._\-\/%+~()]+\.(jpe?g|png|gif|webp)$/i;
const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const rfc = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());

async function hmac(key: ArrayBuffer | Uint8Array, msg: string): Promise<ArrayBuffer> {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", k, enc.encode(msg));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ok: false, why: "method" }, 405);
  try {
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: adm, error: ae } = await sb.rpc("is_admin");
    if (ae || adm !== true) return json({ ok: false, why: "forbidden" }, 403);

    const acc = Deno.env.get("R2_ACCOUNT_ID"), kid = Deno.env.get("R2_ACCESS_KEY_ID"), sec = Deno.env.get("R2_SECRET_ACCESS_KEY");
    if (!acc || !kid || !sec) return json({ ok: false, why: "nokey" });

    const body = await req.json().catch(() => ({}));
    const paths: string[] = [...new Set((Array.isArray(body?.paths) ? body.paths : []).filter((p: unknown) =>
      typeof p === "string" && p.length < 300 && !p.includes("..") && PATH_OK.test(p)))].slice(0, 400) as string[];

    const host = `${acc}.r2.cloudflarestorage.com`;
    const now = new Date().toISOString().replace(/[-:]|\.\d{3}/g, "");   // 20261227T010203Z
    const day = now.slice(0, 8);
    const scope = `${day}/auto/s3/aws4_request`;
    let k = await hmac(enc.encode("AWS4" + sec), day);
    k = await hmac(k, "auto"); k = await hmac(k, "s3"); k = await hmac(k, "aws4_request");
    const q = `X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=${rfc(kid + "/" + scope)}&X-Amz-Date=${now}&X-Amz-Expires=${EXPIRES}&X-Amz-SignedHeaders=host`;

    const urls: Record<string, string> = {};
    for (const p of paths) {
      const path = "/" + BUCKET + "/" + p.split("/").map(rfc).join("/");
      const canon = `GET\n${path}\n${q}\nhost:${host}\n\nhost\nUNSIGNED-PAYLOAD`;
      const toSign = `AWS4-HMAC-SHA256\n${now}\n${scope}\n${hex(await crypto.subtle.digest("SHA-256", enc.encode(canon)))}`;
      urls[p] = `https://${host}${path}?${q}&X-Amz-Signature=${hex(await hmac(k, toSign))}`;
    }
    return json({ ok: true, urls, ttl: EXPIRES });
  } catch (e) {
    console.error("[world-img] fail", String((e as Error)?.message ?? e).slice(0, 200));
    return json({ ok: false, why: "error" }, 500);
  }
});
