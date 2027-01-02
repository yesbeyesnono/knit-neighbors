// 가입: 로그인 첫 화면 → 동네 → 닉네임 → 준비 → 지도. 구글·애플 창 자체는 바깥 회사 화면이라 보지 못하고, 그쪽으로 넘어가는지만 본다.
import { open, step, until, tap, wait, finish, U } from './flows_lib.mjs';
const L = await open();
for (const [name, text, prov] of [['Google', 'Google로 계속하기', 'google'], ['Apple', 'Apple', 'apple']])
  await step(L, `첫 화면의 ${name} 버튼이 로그인으로 넘어감`, async () => {
    await L.evaluate(() => { window.__p = null; sb.auth.signInWithOAuth = async o => { window.__p = o.provider; return {}; }; });
    await tap(L, '#v-login button', text); return until(L, x => window.__p === x, prov, 3000);
  });
const p = await open(U.newbie.email, { asNew: true });
await step(p, '처음 온 회원에게 동네부터 묻는다', () => until(p, () => document.querySelector('.obs.on')?.dataset.s === '2'));
await step(p, '동네를 안 고르면 다음으로 못 간다', async () => { await tap(p, '#dongNext'); await wait(300); return p.evaluate(() => document.querySelector('.obs.on').dataset.s === '2'); });
await step(p, '동 이름으로 찾아 고르기', async () => {
  await tap(p, '#locStatus button', '동 이름으로 찾기'); await p.waitForSelector('#dongQ'); await p.type('#dongQ', '주엽'); await p.keyboard.press('Enter');
  await tap(p, '#dongRes button', '주엽'); return until(p, () => /주엽/.test(document.querySelector('#locStatus .dname')?.textContent || ''));
});
await step(p, '닉네임 단계로', async () => { await tap(p, '#dongNext'); return until(p, () => document.querySelector('.obs.on')?.dataset.s === '3'); });
await step(p, '약관에 동의하지 않으면 못 넘어간다', async () => { await p.$eval('#f_nick', e => { e.value = ''; }); await p.type('#f_nick', '검사새회원'); await p.$eval('#f_agree', e => { e.checked = false; }); await tap(p, '.obs.on button', '다음'); await wait(500); return p.evaluate(() => document.querySelector('.obs.on').dataset.s === '3'); });
await step(p, '동의하고 저장 → 준비 화면', async () => { await tap(p, '#f_agree'); await tap(p, '.obs.on button', '다음'); return until(p, () => document.querySelector('.obs.on')?.dataset.s === '4'); });
await step(p, '서버에 저장됨(닉네임·동네·동의 · 위치는 격자로 흐림)', () => p.evaluate(async () => {
  const { data: d, error } = await sb.from('profiles').select('nickname,dong_name,onboarded_at,terms_agreed_at,location').eq('id', me.id).single();
  if (error) return error.message; if (!(d.nickname === '검사새회원' && /주엽/.test(d.dong_name) && d.onboarded_at && d.terms_agreed_at)) return JSON.stringify(d);
  const c = parseGeo(d.location); if (!c) return '위치 없음'; return c.lat !== loc.lat || c.lng !== loc.lng || '위치가 흐려지지 않음'; }));
await step(p, '[시작하기] → 지도', async () => { await tap(p, '#obStart'); return until(p, () => view === 'map'); });
await step(p, '앱을 다시 열면 가입을 다시 묻지 않고 지도로', async () => { await p.reload({ waitUntil: 'load' }); return until(p, () => typeof view !== 'undefined' && view === 'map', null, 15000); });
await finish();
