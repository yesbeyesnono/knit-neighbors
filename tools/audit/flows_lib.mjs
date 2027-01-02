// flows_photo.mjs · flows_signup.mjs 가 함께 쓰는 것. 자동 검사(tools/ci/run.mjs)의 시험용 서버에서만 돈다 — 운영 서버에 대고 돌리지 못하게 막아 두었다.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
export const URL0 = process.argv[2] || '', PW = process.env.KN_PW, U = JSON.parse(process.env.KN_USERS || '{}'), ROOM = process.env.KN_ROOM;
if (!process.env.KN_CI || !/^http:\/\/127\.0\.0\.1:/.test(URL0)) { console.error('이 시험은 시험용 서버에서만 돕니다: node tools/ci/run.mjs'); process.exit(2); }
export const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH, headless: 'new', args: ['--no-sandbox', '--hide-scrollbars', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'] });
const results = [], dups = new Map(), known = new Set();
// 이미 아는 앱 문제: 실패로 치지 않고 결과에 '아는 문제'로 적는다. 앱에서 고치면 그 줄을 지울 것
const KNOWN_APP = [];
export const ok = (name, pass, note = '') => { results.push({ name, pass: !!pass, note: String(note).slice(0, 220) }); console.log((pass ? '✓ ' : '✗ ') + name + ' ' + String(note).slice(0, 300)); };   // 줄마다 바로 적어 둔다 — 시험이 멈추면 어디서 멈췄는지 보임

// 로그인 직후 앱이 한 번 다시 열리는 계정(작가·테스트 계정)이 있다 → 다시 열린 뒤까지 기다린다. 다시 열리는 순간의 오류는 넘긴다
const ready = async (p, cond, ms = 30000) => {
  let last = ''; for (const t0 = Date.now(); Date.now() - t0 < ms; await wait(150)) { try { if (await p.evaluate(cond)) return true; last = await p.evaluate(() => `화면 ${view} · 로그인 ${!!me} · 회원 정보 ${!!myProfile}`); } catch (e) { last = e.message.split('\n')[0]; } }
  throw new Error('로그인 뒤 첫 화면이 열리지 않음 — ' + last);
};

// native: 휴대폰 앱처럼 보이게(Capacitor 흉내, 'ios'·'android'). Android 뒤로 가기 = CAPL.backButton({}) · 바깥 주소로 연 것 = OPENED · 앱 종료 = EXITED
export async function open(email, { asNew = false, native = '', page = '' } = {}) {
  const ctx = await b.createBrowserContext(), p = await ctx.newPage();
  if (native) await p.evaluateOnNewDocument(pf => { window.Capacitor = { isNativePlatform: () => true, getPlatform: () => pf, Plugins: {
    App: { addListener: (k, f) => { (window.CAPL = window.CAPL || {})[k] = f; return Promise.resolve({ remove() { } }); }, exitApp: () => { window.EXITED = true; }, getInfo: async () => ({ version: '1.0.25', build: '1' }) },
    Browser: { open: async o => { (window.OPENED = window.OPENED || []).push(o.url); }, close: async () => { }, addListener: async () => ({ remove() { } }) } } }; }, native);
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  p.on('dialog', d => { const k = KNOWN_APP.find(x => x[0].test(d.message())); if (k) { known.add(k[1]); return d.accept(); } p.errs.push('휴대폰 기본 창: ' + d.message().slice(0, 60)); d.dismiss(); });
  p.on('response', r => { if (r.status() >= 400 && /\/sb\//.test(r.url())) p.errs.push(r.status() + ' ' + r.url().replace(/^https?:\/\/[^/]+\/sb/, '').slice(0, 90)); });
  await p.goto(URL0, { waitUntil: 'load' });
  await p.waitForFunction(() => typeof sb !== 'undefined' && !document.querySelector('#v-login').hidden, { timeout: 15000 });
  if (!email) return p;
  await p.evaluate(async ([email, password]) => { const { error } = await sb.auth.signInWithPassword({ email, password }); if (error) throw new Error(error.message); }, [email, PW]).catch(e => { if (!/context|navigat|detached/i.test(e.message)) throw e; });   // 로그인하자마자 앱이 한 번 다시 열리는 계정이 있다
  await ready(p, asNew ? () => view === 'onboard' : Object.values(U).some(x => x.pro && x.email === email) || [U.maker?.email, U.boss?.email, U.owner?.email].includes(email) ? () => view === 'map' && !!myProfile && (WEB_PRO || isNative) : () => view === 'map' && !!myProfile);
  await p.evaluate(() => { window.TOASTS = []; const t = window.toast; window.toast = x => { TOASTS.push(String(x)); return t(x); }; });
  await wait(1200); await calm(p); return p;
}
// 앱이 스스로 띄우는 안내 창은 시험에 끼어들지 않게 닫는다
export const calm = p => p.evaluate(() => { try { closeSheet(); } catch (e) { } document.querySelectorAll('#hnpop,#updpop,#fqpop,#fipop').forEach(e => e.remove()); });

// 서버가 거절하는 것이 맞는 시험에서는 그 단계 안에서 p.fine = /^400/ 처럼 적어 오류로 세지 않게 한다
// 한 가지를 해 보고 결과를 적는다. fn 은 참이면 통과, 글자를 돌려주면 그 까닭으로 실패
export async function step(p, name, fn) {
  const e0 = p.errs.length; let r, err = ''; await p.evaluate(() => { if (window.TOASTS) TOASTS.length = 0; }).catch(() => { });
  let tm; try { r = await Promise.race([fn(), new Promise((_, no) => { tm = setTimeout(() => no(new Error('60초 안에 끝나지 않음')), 60e3); })]).finally(() => clearTimeout(tm)); } catch (e) { err = e.message.split('\n')[0]; }
  const last = await p.evaluate(() => (window.TOASTS || []).slice(-2).join(' / ')).catch(() => '');
  const d = await p.evaluate(() => { const c = {}; document.querySelectorAll('[id]').forEach(e => { if (/[0-9a-f]{8}-[0-9a-f]{4}-|\d{4,}$/.test(e.id) && !e.getClientRects().length) return; c[e.id] = (c[e.id] || 0) + 1; }); return Object.keys(c).filter(k => c[k] > 1); }).catch(() => []);
  d.forEach(x => { if (!dups.has(x)) dups.set(x, name); });
  const bad = p.errs.slice(e0).filter(x => !(p.fine && p.fine.test(x))), pass = !err && !bad.length && r === true;
  ok(name, pass, pass ? '' : [err, typeof r === 'string' ? r : '', ...bad, last && '앱 알림: ' + last].filter(Boolean).join(' | '));
  p.fine = null;
  if (!pass) await p.screenshot({ path: path.join(process.env.KN_TMP, `실패_${name.replace(/[^\w가-힣]+/g, '_')}.png`) }).catch(() => { });
  return pass;
}
// 찾았지만 아직 고치지 않은 오류: 실패로 치지 않고 '아는 문제'로 적는다. 고쳐지면 이 시험이 실패로 바뀌니, 그때 bug 를 step 으로 바꿀 것
export async function bug(p, name, fn, what) {
  await step(p, name, fn); const i = results.findLastIndex(x => x.name === name), r = results.splice(i, 1)[0];   // 함께 도는 다른 단계의 결과를 집지 않게 이름으로
  if (r.pass) ok(name, false, '아는 문제가 고쳐진 것 같아요 — 시험의 bug(…)를 step(…)으로 바꿔 주세요'); else known.add(what);
}
// 그때까지 기다린다(정해진 시간만큼 쉬지 않음)
export const until = (p, fn, arg, ms = 8000) => p.waitForFunction(fn, { timeout: ms, polling: 100 }, arg).then(() => true, () => false);
// 글자로 버튼을 찾아 실제로 누른다
export async function tap(p, sel, text = '') {
  const h = await p.waitForFunction((sel, text) => [...document.querySelectorAll(sel)].find(e => e.getClientRects().length && (!text || e.textContent.includes(text))), { timeout: 6000 }, sel, text).catch(() => { throw new Error(`누를 것이 없음: ${text || sel}`); });
  await h.evaluate(e => { e.scrollIntoView({ block: 'center' }); e.click(); });
}
// 회원처럼 사진 칸을 누르고, 뜬 사진첩 창에서 사진을 고른다
export async function pick(p, sel, text, files) {
  const [c] = await Promise.all([p.waitForFileChooser({ timeout: 5000 }).catch(() => { throw new Error('사진첩 창이 뜨지 않음'); }), tap(p, sel, text)]);
  await c.accept([].concat(files)); await wait(150);
}
// 역할 시나리오가 함께 쓰는 것: 칸 채우기 · 확인 창 누르기 · 마지막 알림 줄 · 활동에서 알림 찾기/따라가기
export const type = async (p, sel, v) => { await p.waitForSelector(sel, { visible: true, timeout: 5000 }).catch(() => { throw new Error('칸이 없음: ' + sel); }); await p.$eval(sel, e => { e.value = ''; }); if (v) await p.type(sel, v); };
export const yes = async p => { await p.waitForSelector('#askdlg button.rr', { visible: true, timeout: 4000 }).catch(() => { throw new Error('확인 창이 뜨지 않음'); }); await p.click('#askdlg button.rr'); };
export const said = (p, text, ms) => until(p, t => TOASTS.some(x => x.includes(t)), text, ms).then(async r => r || '알림 줄: ' + await p.evaluate(() => TOASTS.at(-1) || '(없음)'));
export const act = async (p, text) => { await calm(p); await p.evaluate(() => openActivity()); if (!await until(p, t => [...document.querySelectorAll('#actBody .ntf')].some(e => e.textContent.includes(t)), text, 5000)) throw new Error('활동에 알림이 없음: ' + text + ' / 있는 것: ' + await p.evaluate(() => [...document.querySelectorAll('#actBody .ntf .tx')].map(e => e.textContent.slice(0, 40)).join(' · '))); return true; };
export const follow = async (p, text) => { await act(p, text); await tap(p, '#actBody .ntf', text); await until(p, () => document.querySelector('#askdlg button.gg') || view !== 'activity', null, 4000); if (await p.$('#askdlg button.gg')) await p.click('#askdlg button.gg'); await until(p, () => view !== 'activity', null, 4000); await wait(1800); return p.evaluate(() => ({ view, prof: profId, tab: profTab, room: roomId, shop: curShop?.id, sheet: [...document.querySelectorAll('#sheet')].map(e => e.textContent.trim().slice(0, 60)).join(), toast: TOASTS.at(-1) })); };
// 시험용 사진(색 네모) 만들기
export async function photo(name, color) {
  const f = path.join(process.env.KN_TMP, name + '.png'), p = await b.newPage();
  const d = await p.evaluate(c => { const k = document.createElement('canvas'); k.width = 480; k.height = 640; const x = k.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 480, 640); x.fillStyle = '#fff'; x.fillRect(120, 160, 240, 320); return k.toDataURL('image/png'); }, color);
  fs.writeFileSync(f, Buffer.from(d.split(',')[1], 'base64')); await p.close(); return f;
}
// 올라간 사진 주소가 실제 그림을 돌려주는지
export const loads = (p, urls) => p.evaluate(us => Promise.all(us.map(u => new Promise(r => { const i = new Image(); i.onload = () => r(i.naturalWidth > 0); i.onerror = () => r(false); i.src = u; }))).then(a => a.length > 0 && a.every(Boolean)), urls);

export async function finish() {
  ok('모든 화면에서 겹치는 id 가 없음', !dups.size, [...dups].map(([i, n]) => `${i}(${n})`).join(', '));
  for (const k of known) results.push({ name: k, pass: true, known: true });
  await b.close(); fs.writeFileSync(process.env.KN_OUT, JSON.stringify(results));
}
