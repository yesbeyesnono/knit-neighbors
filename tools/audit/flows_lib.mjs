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
const KNOWN_APP = [[/^작성 중인 (클래스를|소식을) 버릴까요/, '클래스·가게 소식 쓰기에서 [취소]를 누르면 휴대폰 기본 창이 뜸(창 규칙은 가운데 작은 창 askOk)']];
export const ok = (name, pass, note = '') => results.push({ name, pass: !!pass, note: String(note).slice(0, 220) });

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
  await ready(p, asNew ? () => view === 'onboard' : Object.values(U).some(x => x.pro && x.email === email) || email === U.maker?.email ? () => view === 'map' && !!myProfile && (WEB_PRO || isNative) : () => view === 'map' && !!myProfile);
  await p.evaluate(() => { window.TOASTS = []; const t = window.toast; window.toast = x => { TOASTS.push(String(x)); return t(x); }; });
  await wait(1200); await calm(p); return p;
}
// 앱이 스스로 띄우는 안내 창은 시험에 끼어들지 않게 닫는다
export const calm = p => p.evaluate(() => { try { closeSheet(); } catch (e) { } document.querySelectorAll('#hnpop,#updpop,#fqpop,#fipop').forEach(e => e.remove()); });

// 한 가지를 해 보고 결과를 적는다. fn 은 참이면 통과, 글자를 돌려주면 그 까닭으로 실패
export async function step(p, name, fn) {
  const e0 = p.errs.length; let r, err = '';
  try { r = await fn(); } catch (e) { err = e.message.split('\n')[0]; }
  const last = await p.evaluate(() => (window.TOASTS || []).slice(-2).join(' / ')).catch(() => '');
  const d = await p.evaluate(() => { const c = {}; document.querySelectorAll('[id]').forEach(e => { if (/[0-9a-f]{8}-[0-9a-f]{4}-|\d{4,}$/.test(e.id) && !e.getClientRects().length) return; c[e.id] = (c[e.id] || 0) + 1; }); return Object.keys(c).filter(k => c[k] > 1); }).catch(() => []);
  d.forEach(x => { if (!dups.has(x)) dups.set(x, name); });
  const bad = p.errs.slice(e0), pass = !err && !bad.length && r === true;
  ok(name, pass, pass ? '' : [err, typeof r === 'string' ? r : '', ...bad, last && '앱 알림: ' + last].filter(Boolean).join(' | '));
  if (!pass) await p.screenshot({ path: path.join(process.env.KN_TMP, `실패_${name.replace(/[^\w가-힣]+/g, '_')}.png`) }).catch(() => { });
  return pass;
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
