// 관리자 콘솔(docs/admin.html)의 모든 화면을 PC 폭 1280 과 휴대폰 폭 390 에서 열어 본다.  tools/ci/try.sh ../audit/scen_admin_views.mjs
//   보는 것: 화면 오류 · 4xx/5xx · '오류:' 글 · undefined/null/NaN/[object 글자 · 끝나지 않는 '불러오는 중…' · 가로 넘침 · 겹치는 id · 일반 회원은 막히는지
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
const URL0 = (process.argv[2] || '').replace(/[^/]*$/, 'admin.html'), PW = process.env.KN_PW, U = JSON.parse(process.env.KN_USERS || '{}');
if (!process.env.KN_CI || !/^http:\/\/127\.0\.0\.1:/.test(URL0)) { console.error('이 시험은 시험용 서버에서만 돕니다'); process.exit(2); }
const wait = ms => new Promise(r => setTimeout(r, ms)), results = [], ok = (name, pass, note = '') => results.push({ name, pass: !!pass, note: String(note).slice(0, 400) });
const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH, headless: 'new', args: ['--no-sandbox', '--hide-scrollbars', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'] });
async function open(email, width) {
  const ctx = await b.createBrowserContext(), p = await ctx.newPage(); await p.setViewport({ width, height: 860, isMobile: width < 500, hasTouch: width < 500 });
  p.errs = []; p.on('pageerror', e => p.errs.push('화면 오류: ' + e.message.split('\n')[0]));
  p.on('dialog', d => { p.errs.push('창: ' + d.message().slice(0, 60)); d.dismiss(); });
  p.on('response', async r => { if (r.status() >= 400 && /\/sb\//.test(r.url())) { let t = ''; try { t = (await r.text()).slice(0, 140); } catch (e) { } p.errs.push(r.status() + ' ' + r.url().replace(/^https?:\/\/[^/]+\/sb/, '').slice(0, 110) + ' ' + t); } else if (r.status() === 404 && /127\.0\.0\.1/.test(r.url())) p.errs.push('404 ' + r.url().replace(/^https?:\/\/[^/]+/, '').slice(0, 90)); });
  await p.goto(URL0, { waitUntil: 'load' });
  await p.waitForFunction(() => typeof sb !== 'undefined');
  await p.evaluate(async ([email, password]) => { const { error } = await sb.auth.signInWithPassword({ email, password }); if (error) throw new Error(error.message); }, [email, PW]);
  return p;
}
// 일반 회원: 콘솔이 열리지 않고, 관리자 함수·표도 서버가 막는다
{ const p = await open(U.plain.email, 1280); await p.waitForFunction(() => /관리자가 아니에요/.test(document.querySelector('#gateMsg').textContent), { timeout: 8000 }).catch(() => { });
  const r = await p.evaluate(async () => { const o = {}; o.gate = getComputedStyle(document.querySelector('#app')).display === 'none' && /관리자가 아니에요/.test(document.querySelector('#gateMsg').textContent);
    const open = []; for (const f of ['admin_stats', 'admin_logs_list', 'admin_support_inbox', 'admin_app_errors', 'admin_users_export', 'admin_leave_reasons']) { const { data, error } = await sb.rpc(f); if (!error && data && JSON.stringify(data) !== '[]') open.push(f); }
    for (const t of ['admin_logs', 'support_tickets', 'mod_items', 'access_logs', 'ops_schedule', 'author_applications', 'reports', 'jigi_config']) { const { data } = await sb.from(t).select('*').limit(1); if (data && data.length) open.push(t); } o.open = open; return o; });
  ok('일반 회원은 콘솔이 막힘', r.gate && !r.open.length, JSON.stringify(r)); await p.browserContext().close(); }
const only = (process.env.KN_ONLY || '').split(',').filter(Boolean), widths = process.env.KN_W ? [+process.env.KN_W] : [1280, 390], tag = process.env.KN_TAG || '';
for (const w of widths) {
  const p = await open(U.admin.email, w); await p.waitForFunction(() => document.querySelector('#app').style.display === 'grid', { timeout: 10000 }); await wait(600);
  const views = only.length ? only : await p.evaluate(() => [...new Set([...NAV.flatMap(g => g.items.flatMap(i => [i[0], ...(i[2] || []).map(x => x[0])])), ...Object.keys(VIEWS)])]);
  const look = async name => {
    const t0 = Date.now(); let st = ''; while (Date.now() - t0 < 7000) { st = await p.evaluate(() => document.querySelector('#main').innerText + document.querySelector('#panelBody').innerText); if (!/불러오는 중/.test(st)) break; await wait(150); }
    await wait(250);
    const r = await p.evaluate(() => { const m = document.querySelector('#main'), t = m.innerText + '\n' + (document.querySelector('#panel').classList.contains('on') ? document.querySelector('#panelBody').innerText : ''), o = [];
      if (/불러오는 중/.test(t)) o.push("'불러오는 중' 이 끝나지 않음"); if (/^오류: /m.test(t)) o.push(t.match(/^오류: .*/m)[0].slice(0, 120));
      if (!/^#(logs|apperr)/.test(location.hash)) for (const x of t.split('\n')) if (/\bundefined\b|\bnull\b|\bNaN\b|\[object |Invalid Date/.test(x)) { o.push('글자: ' + x.slice(0, 70)); if (o.length > 5) break; }
      if (t.trim().length < 15) o.push('빈 화면');
      const over = document.documentElement.scrollWidth - innerWidth; if (over > 2) { const e = [...document.querySelectorAll('#app *')].filter(e => e.getClientRects().length && e.getBoundingClientRect().right > innerWidth + 2 && ![...function* (x) { while ((x = x.parentElement)) yield x; }(e)].some(x => getComputedStyle(x).overflowX !== 'visible' && x !== document.body && x !== document.documentElement)).slice(-1)[0]; o.push(`가로로 ${over}px 넘침 ${e ? e.tagName + '.' + e.className + ' ' + e.textContent.trim().slice(0, 30) : ''}`); }
      const c = {}; document.querySelectorAll('[id]').forEach(e => c[e.id] = (c[e.id] || 0) + 1); const d = Object.keys(c).filter(k => c[k] > 1); if (d.length) o.push('겹치는 id ' + d.join(','));
      return o; });
    const e = p.errs.splice(0); const pass = !r.length && !e.length; ok(`${w} · ${name}${tag}`, pass, [...r, ...e].join(' | '));
    if (!pass || process.env.KN_SHOT) await p.screenshot({ path: path.join(process.env.KN_TMP, `콘솔_${w}_${name.replace(/[^\w가-힣]+/g, '_')}.png`), fullPage: true }).catch(() => { });
  };
  p.errs.splice(0);
  for (const v of views) {
    await p.evaluate(v => { location.hash = '#' + v; }, v); await wait(150); await look(v);
    // 화면 안의 탭(같은 화면의 다른 묶음)도 하나씩
    const n = await p.evaluate(() => document.querySelectorAll('#main .tabs button, #main .segs button, #main .seg button, #main .mbseg button, #main .tkpills button').length);
    for (let i = 0; i < Math.min(n, 12); i++) { const l = await p.evaluate(i => { const e = document.querySelectorAll('#main .tabs button, #main .segs button, #main .seg button, #main .mbseg button, #main .tkpills button')[i]; if (!e || e.classList.contains('on')) return ''; const t = e.textContent.trim().slice(0, 14); e.click(); return t; }, i).catch(() => ''); if (l) { await wait(150); await look(v + ' › ' + l); } }
  }
  // 상세 창: 자료가 있으면 각 종류를 둘씩 열어 본다
  if (!only.length || only.includes('panel')) for (const [n, t, fn] of [['회원', 'profiles', 'openUserPanel'], ['글', 'posts', 'openPostPanel'], ['모임', 'meetups', 'openMeetupPanel'], ['작품', 'works', 'openWorkPanel'], ['가게', 'shops', 'openShopForm'], ['문의', 'support_tickets', 'openTicket'], ['실', 'yarn_catalog', 'openYarnForm'], ['건', 'mod_items', 'openModItem'], ['도안', 'patterns', 'openPatternForm'], ['이벤트', 'events', 'openEventForm'], ['일정', 'ops_schedule', 'schOpen']]) {
    await p.evaluate(v => { location.hash = '#' + v; }, t === 'ops_schedule' ? 'schedule' : t === 'yarn_catalog' ? 'yarns' : 'kb'); await wait(700);
    const ids = await p.evaluate(async t => ((await sb.from(t).select('id').order('created_at', { ascending: false }).limit(2)).data || []).map(x => x.id), t);
    for (const [i, id] of ids.entries()) { await p.evaluate((fn, id) => window[fn] ? window[fn](id) : eval(fn)(id), fn, id).catch(e => p.errs.push(e.message.split('\n')[0])); await wait(500); if (!await p.evaluate(() => document.querySelector('#panel').classList.contains('on'))) p.errs.push('창이 안 열림'); await look(`상세 창 ${n} ${i + 1}`); await p.evaluate(() => closePanel()); }
  }
  await p.browserContext().close();
}
await b.close(); fs.writeFileSync(process.env.KN_OUT, JSON.stringify(results));
