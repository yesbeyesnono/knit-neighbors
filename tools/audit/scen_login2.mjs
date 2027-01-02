// 위 가입 화면에서 기존 회원이 시키는 대로 끝까지 가면 원래 프로필이 어떻게 되는지
import { open, step, until, wait, tap, finish, U } from './flows_lib.mjs';
import { execFileSync } from 'node:child_process';
const sql = s => execFileSync('psql', ['-h', '127.0.0.1', '-p', '54322', '-U', 'postgres', '-Atc', s], { env: { ...process.env, PGPASSWORD: 'postgres' } }).toString().trim();
const id = U.testauthor.id, look = () => sql(`select json_build_object('nick',nickname,'dong',dong_name,'bio',bio,'mbti',mbti,'avail',available,'exp',experience,'on',onboarded_at::date) from profiles where id='${id}'`);
sql(`update profiles set bio='코바늘 가방을 자주 떠요', mbti='INFP', available='{평일 낮}', dong_name='연희동', dong_code='서울특별시|서대문구|연희동' where id='${id}'`);
const p = await open(U.testauthor.email), before = look();
await step(p, '[오류] 가입 화면을 끝까지 가도 원래 소개·동네가 지워지지 않음', async () => {
  let n = 0; await p.setRequestInterception(true); p.on('request', r => { if (/\/rest\/v1\/profiles\?select=\*&id=eq/.test(r.url()) && r.method() === 'GET' && n < 1) { n++; return r.respond({ status: 401, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"code":"PGRST303","message":"JWT issued at future"}' }); } r.continue(); });
  await p.reload({ waitUntil: 'load' }); if (!await until(p, () => view === 'onboard', null, 12000)) return '가입 화면이 뜨지 않음(고쳐진 것)' && true;
  await p.evaluate(() => { loc = { lat: 37.5, lng: 127.03, dong_name: '역삼1동', dong_code: '서울특별시|강남구|역삼1동', manual: true }; renderDong(); obGo(3); });   // 동네를 고른 것과 같게(주소 검색은 시험용 서버에 없음)
  await p.type('#f_nick', '처음온듯'); await p.evaluate(() => { document.querySelector('#f_agree').checked = true; }); await wait(800); await p.evaluate(() => obGo(4)); await wait(2500);
  const after = look(); p.errs.length = 0; console.log(before + '\n→ ' + after); return before === after || after; });
await finish();
