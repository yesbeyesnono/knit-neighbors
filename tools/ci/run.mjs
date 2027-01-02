// 누름 시험을 시험용 서버에서 돌린다.   node tools/ci/run.mjs [--app <docs 폴더>] [--only flows,screens,photo,signup]
//   먼저: cd tools/ci && npm ci && npx supabase start
// 운영 서버로 나가는 길은 두 겹으로 막는다: ① 내주는 화면의 서버 주소를 바꿈 ② 브라우저가 127.0.0.1 말고는 어디에도 접속하지 못함
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildDb } from './build-db.mjs';
import { seed } from './seed.mjs';
import { serve, rewrite } from './server.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const app = path.resolve(arg('app', path.join(ROOT, 'docs')));
const t0 = Date.now(), sec = () => ((Date.now() - t0) / 1000).toFixed(0) + '초';
const die = m => { console.error('멈춤: ' + m); process.exit(2); };

const raw = execFileSync(path.join(HERE, 'node_modules/.bin/supabase'), ['status', '-o', 'json'], { cwd: HERE, stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, DO_NOT_TRACK: '1', SUPABASE_TELEMETRY_DISABLED: '1' } }).toString();
const st = JSON.parse(raw.slice(raw.indexOf('{')));
if (!/^http:\/\/127\.0\.0\.1:/.test(st.API_URL) || !/@127\.0\.0\.1:/.test(st.DB_URL)) die('시험용 서버(127.0.0.1)가 아닙니다');
const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8'), rw = rewrite(html, 'http://127.0.0.1:1', 'x');
if (!rw.n || /api\.knitup\.co\.kr|\.supabase\.co/.test(rw.out.replace(/\/\/[^\n]*/g, ''))) die('앱의 서버 주소를 시험용으로 바꾸지 못했습니다(주소 적는 방식이 바뀌었으면 tools/ci/server.mjs 를 고칠 것)');

// 새 데이터베이스: 이미 세워져 있으면 비우고 다시(시험용 서버 안에서만)
const { db, fails } = await buildDb(st.DB_URL);
// 표를 새로 만들면 실시간 기능이 새 표를 1분에 한 번만 찾아본다 → 다시 켜서 바로 알아차리게(그 전에는 채팅 검사가 가끔 헛실패)
try { execFileSync('docker', ['restart', 'supabase_realtime_knitup-ci'], { stdio: 'ignore' });
  for (let i = 0; i < 40; i++) { if (execFileSync('docker', ['inspect', '-f', '{{.State.Health.Status}}', 'supabase_realtime_knitup-ci']).toString().trim() === 'healthy') break; await new Promise(r => setTimeout(r, 500)); }
} catch (e) { console.log('실시간 기능을 다시 켜지 못함 — 채팅 검사가 헛실패할 수 있음:', e.message); }
const KNOWN = [/shop_claim_active/, /238절/, /256절/, /259절/];   // 저장소에 본문이 없거나 운영 자료가 있어야 하는 것 — 앱 화면과 상관없음
const odd = fails.filter(f => !KNOWN.some(k => k.test(f.where)));
// 앱이 부르는 서버 함수가 시험용 서버에 모두 있는지
const names = [...new Set([...html.matchAll(/\.rpc\(\s*['"](\w+)['"]/g)].map(m => m[1]))];
const have = new Set((await db.query(`select proname from pg_proc where pronamespace = 'public'::regnamespace`)).rows.map(r => r.proname));
const missing = names.filter(n => !have.has(n));
const s = await seed(db, st.API_URL, st.SERVICE_ROLE_KEY || st.SECRET_KEY);
console.log(`시험용 서버 준비 ${sec()} · 서버 함수 ${names.length}개 중 ${names.length - missing.length}개 있음`);
if (odd.length) { console.log('⚠ 시험용 서버에 넣지 못한 새 SQL (기록과 실제가 다를 수 있음):'); odd.forEach(f => console.log(`  - [${f.where}] ${f.msg}`)); }
if (missing.length) console.log('⚠ 저장소 기록에 없는 서버 함수: ' + missing.join(', '));

const run = path.join(HERE, '.run'); fs.mkdirSync(run, { recursive: true });
const chrome = process.env.CHROME_PATH || ['/opt/pw-browsers/chromium', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(f => fs.existsSync(f)) || die('Chrome 을 찾지 못했습니다(CHROME_PATH)');
const SUITES = { flows: ['flows.mjs', 8767, { KN_PART: '1' }], screens: ['flows.mjs', 8766, { KN_PART: '2', KN_USERS: JSON.stringify({ a: s.users.c, b: s.users.d }) }], photo: ['flows_photo.mjs', 8768], signup: ['flows_signup.mjs', 8769],
  author: ['flows_role_author.mjs', 8770], shop: ['flows_role_shop.mjs', 8771], meetup: ['flows_role_meetup.mjs', 8772], member: ['flows_role_member.mjs', 8773], admin: ['flows_role_admin.mjs', 8774], more: ['flows_role_more.mjs', 8775] };
const only = arg('only', Object.keys(SUITES).join(',')).split(',');
const results = await Promise.all(only.map(async k => {
  const [file, port, more] = SUITES[k]; fs.copyFileSync(path.join(ROOT, 'tools/audit', file), path.join(run, file));   // 부품(puppeteer)이 있는 폴더에서 돌도록
  for (const f of ['flows_lib.mjs']) fs.copyFileSync(path.join(ROOT, 'tools/audit', f), path.join(run, f));
  const srv = await serve({ app, port, api: st.API_URL, anonKey: st.ANON_KEY || st.PUBLISHABLE_KEY });
  const out = path.join(run, k + '.json'); fs.rmSync(out, { force: true });
  const p = spawn(process.execPath, [path.join(run, file), `http://127.0.0.1:${port}/knit.html`], { cwd: run, env: { PATH: process.env.PATH, HOME: os.homedir(), CHROME_PATH: chrome, KN_CI: '1', KN_OUT: out, KN_TMP: run, KN_USERS: JSON.stringify(s.users), KN_PW: s.password, KN_ROOM: s.room, KN_SHOP: s.shop, KN_SHOP2: s.shop2, ...more } });
  let log = ''; p.stdout.on('data', d => { log += d; if (process.env.KN_LIVE) process.stdout.write(d); }); p.stderr.on('data', d => log += d);
  const timer = setTimeout(() => p.kill('SIGKILL'), 6 * 60e3);
  const code = await new Promise(r => p.on('close', r)); clearTimeout(timer); srv.closeAllConnections?.(); srv.close();
  const res = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out)) : [{ name: '시험이 끝까지 돌지 못함', pass: false, note: (/\w*Error:[^\n]*/.exec(log)?.[0] || '') + ' … ' + log.slice(-300) }];
  return { k, code, res, at: sec() };
}));
await db.end();
const clean = t => String(t).split(s.password).join('***').replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+|sb_(secret|publishable)_\w+/g, '***');
let bad = 0, total = 0, md = '';
const TITLE = { flows: '기존 누름 시험 ① 글·댓글·뜨친·채팅', screens: '기존 누름 시험 ② 화면 열기', photo: '사진 첨부 · 완성작품 인증 · 클래스', signup: '가입', author: '작가(신청·클래스·수강생)', shop: '공방·가게(등록·관리·소식·삭제)', meetup: '모임(여는 분·참가자)·단체방', member: '차단·신고·정지·탈퇴·서포터즈', admin: '관리자 콘솔', more: '새로 찾은 오류 63가지' };
for (const { k, res, at } of results) {
  const kn = res.filter(r => r.known); res.splice(0, res.length, ...res.filter(r => !r.known));
  const f = res.filter(r => !r.pass); bad += f.length; total += res.length;
  console.log(`\n■ ${TITLE[k]} — ${res.length}개 중 ${res.length - f.length}개 통과 (${at})`); md += `\n### ${f.length ? '❌' : '✅'} ${TITLE[k]} — ${res.length}개 중 ${res.length - f.length}개 통과\n`;
  for (const r of res) console.log((r.pass ? '  통과 ' : '  실패 ') + r.name + (r.note ? '  — ' + clean(r.note) : ''));
  for (const r of kn) { console.log('  아는 앱 문제: ' + r.name); md += `- ⚠ 아는 앱 문제: ${r.name}\n`; }
  for (const r of f) md += `- **${r.name}** — ${clean(r.note).replace(/[<>|`]/g, ' ')}\n`;
}
console.log(`\n모두 ${total}개 · 실패 ${bad}개 · ${sec()}`);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## 누름 시험: ${bad ? `실패 ${bad}개` : '모두 통과'} (${total}개, ${sec()})\n${md}${missing.length ? `\n저장소 기록에 없는 서버 함수: ${missing.join(', ')}\n` : ''}${odd.length ? `\n시험용 서버에 못 넣은 SQL ${odd.length}개 — 실행 기록을 볼 것\n` : ''}`);
process.exit(bad ? 1 : 0);
