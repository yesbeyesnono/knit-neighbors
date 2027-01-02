// 앱을 켜는 순간 서버가 한 번 거절하거나(휴대폰 시계가 어긋남 — 'JWT issued at future') 연결이 잠깐 끊겼을 때, 기존 회원에게 무엇이 보이는지
import { open, step, until, wait, calm, finish, photo, pick, U } from './flows_lib.mjs';
import { execFileSync } from 'node:child_process';
const sql = s => execFileSync('psql', ['-h', '127.0.0.1', '-p', '54322', '-U', 'postgres', '-Atc', s], { env: { ...process.env, PGPASSWORD: 'postgres' } }).toString().trim();
const p = await open(U.a.email);   // 이 시험은 계정 a 로만
const breakOnce = async (kind, times) => { let n = 0; await p.setRequestInterception(true); const h = r => { if (/\/rest\/v1\/profiles\?select=\*&id=eq/.test(r.url()) && r.method() === 'GET' && n < times) { n++; return kind === 'net' ? r.abort('internetdisconnected') : r.respond({ status: 401, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: '{"code":"PGRST303","message":"JWT issued at future","details":null,"hint":null}' }); } r.continue(); }; p.on('request', h); return async () => { p.off('request', h); await p.setRequestInterception(false); return n; }; };
const before = sql(`select nickname||'|'||coalesce(dong_name,'')||'|'||(avatar_url is null) from profiles where id='${U.a.id}'`);
for (const [kind, times, label] of [['401', 1, '서버가 한 번 거절(시계 어긋남)'], ['net', 99, '연결이 끊김']]) {
  await step(p, `[오류] 기존 회원이 앱을 켤 때 ${label} → 가입 화면이 뜨면 안 됨`, async () => {
    const off = await breakOnce(kind, times); await p.reload({ waitUntil: 'load' }); await wait(9000); const v = await p.evaluate(() => ({ view, prof: !!myProfile, nick: document.querySelector('#obNick')?.value })); await p.screenshot({ path: `login_${kind}.png` }); const n = await off(); p.errs.length = 0;
    return v.view !== 'onboard' || `가입 화면이 뜸 ${JSON.stringify(v)} 거절 ${n}번`; });
}
await step(p, '그 화면에서 연결이 돌아온 뒤', async () => { await wait(1000); return p.evaluate(() => view + '|' + document.querySelector('#v-onboard')?.innerText.slice(0, 300)); });
console.log(before); await finish();
