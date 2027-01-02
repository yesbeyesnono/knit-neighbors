// 검사용 웹 서버: docs/ 를 그대로 보여 주되, 앱이 부르는 운영 서버 주소만 시험용 서버로 바꿔 내준다(파일은 고치지 않는다).
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url);
const libDir = n => { let d = path.dirname(req.resolve(n)); while (!fs.existsSync(path.join(d, 'package.json')) || JSON.parse(fs.readFileSync(path.join(d, 'package.json'))).name !== n) d = path.dirname(d); return d; };
const LIBS = { 'supabase.js': path.join(libDir('@supabase/supabase-js'), 'dist/umd/supabase.js'), 'leaflet.js': path.join(libDir('leaflet'), 'dist/leaflet.js'), 'leaflet.css': path.join(libDir('leaflet'), 'dist/leaflet.css') };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const LIVE = /https:\/\/(api\.knitup\.co\.kr|thfcrodfaitzrzlrxyir\.supabase\.co)/g;
// 서버 함수(Edge)는 바깥 서비스(AI·주소 검색·푸시)를 부르는 것이라 돌리지 않고 정해진 빈 답만 준다
const FN = { 'juso-search': { rows: [] }, 'push-send': { ok: true }, 'friend-want': { ok: true }, 'read-band': {}, 'town-cam': {} };

export function rewrite(html, base, anonKey) {
  const n = (html.match(LIVE) || []).length;
  let out = html.replace(LIVE, base + '/sb')
    .replace(/(const SB_KEY\s*=\s*)'[^']*'/, `$1'${anonKey}'`)
    .replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2[^"']*/g, '/_lib/supabase.js')
    .replace(/https:\/\/(?:unpkg\.com|cdn\.jsdelivr\.net\/npm)\/leaflet@[\d.]+\/dist\/leaflet\.(js|css)/g, '/_lib/leaflet.$1');
  return { out, n };
}

export function serve({ app, port, api, anonKey, calls = [] }) {
  const base = `http://127.0.0.1:${port}`, up = new URL(api);
  const srv = http.createServer((q, r) => {
    const url = new URL(q.url, base); let p = decodeURIComponent(url.pathname);
    if (p.startsWith('/sb/functions/v1/')) {
      const name = p.split('/')[4]; calls.push(name); q.resume();
      r.writeHead(200, { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' }); return r.end(JSON.stringify(FN[name] || {}));
    }
    if (p.startsWith('/sb/')) {
      const o = http.request({ host: up.hostname, port: up.port, method: q.method, path: q.url.slice(3), headers: { ...q.headers, host: up.host } }, x => { r.writeHead(x.statusCode, x.headers); x.pipe(r); });
      o.on('error', () => { r.writeHead(502); r.end(); }); return q.pipe(o);
    }
    if (p === '/' || p === '/knit.html') p = '/index.html';
    const file = p.startsWith('/_lib/') ? LIBS[p.slice(6)] : path.join(app, path.normalize(p));
    if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) { r.writeHead(404); return r.end(); }
    let body = fs.readFileSync(file); if (/\.html$/.test(file)) body = rewrite(body.toString('utf8'), base, anonKey).out;
    r.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(body);
  });
  srv.on('upgrade', (q, s, head) => {   // 실시간(채팅) 연결
    const c = net.connect(+up.port, up.hostname, () => { c.write(`${q.method} ${q.url.replace(/^\/sb/, '')} HTTP/1.1\r\n` + Object.entries({ ...q.headers, host: up.host }).map(([k, v]) => `${k}: ${v}`).join('\r\n') + '\r\n\r\n'); c.write(head); c.pipe(s); s.pipe(c); });
    c.on('error', () => s.destroy()); s.on('error', () => c.destroy());
  });
  return new Promise(ok => srv.listen(port, '127.0.0.1', () => ok(srv)));
}
