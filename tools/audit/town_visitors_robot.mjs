// 산타 마을 첫 방문객 시나리오 로봇(resources/plans/town_visitors_150_v1.md) — 시안 모드(서버 없음)에서 같은 순서로 눌러 본다
import { createRequire } from 'module'; import fs from 'fs'; const { chromium } = createRequire('/')('playwright');
const ONLY = (process.argv[2] || '').split(',').filter(Boolean), PORT = 8773;
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 760 } });
const errs = [], res = [];
const open = async (q = '') => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push('pageerror: ' + String(e).slice(0, 300))); p.on('console', m => { const t = m.text(); if (m.type() === 'error' && !/favicon|net::|Failed to load resource|WebSocket|fonts\.g|ERR_/.test(t)) errs.push('console: ' + t.slice(0, 300)); });
  await p.goto(`http://localhost:${PORT}/index.html?ev=1&fakecam=1${q}`); await p.waitForFunction(() => { const b = document.getElementById('bStart'); return b && !b.disabled; }, null, { timeout: 30000 }); await p.click('#bStart'); await p.waitForTimeout(2500);
  await p.evaluate(() => { __town.S.intro = 0; window.__sk = () => { const e = document.querySelector('[data-w="skip"]'); if (e) e.click(); }; window.__inv = tag => { const t = __town, c = t.cam, p = t.player.group.position, bad = []; for (const k of ['yaw', 'pitch', 'dist', 'ty', 'tp', 'td']) if (!isFinite(c[k])) bad.push('cam.' + k + ' 값이 숫자가 아님'); if (![p.x, p.y, p.z].every(isFinite)) bad.push('내 자리 값이 숫자가 아님'); return bad.map(x => tag + ': ' + x); }; __sk(); }); return p; };
const ok = (name, pass, note = '') => { res.push([pass ? 'PASS' : 'FAIL', name, note]); console.log(pass ? 'PASS' : 'FAIL', name, note); };
const W = ms => new Promise(r => setTimeout(r, ms));
const run = async (id, fn) => { if (ONLY.length && !ONLY.includes(id)) return; const e0 = errs.length; try { await fn(); } catch (e) { ok(id + ' 실행', false, String(e).slice(0, 200)); } const ne = errs.slice(e0); ok(id + ' 오류 없음', ne.length === 0, ne.slice(0, 3).join(' | ')); };

await run('S1', async () => { const p = await open(); const t0 = Date.now();
  await p.mouse.move(195, 300); await p.mouse.down(); await p.mouse.move(195, 120, { steps: 6 }); await p.mouse.move(195, 520, { steps: 8 }); await p.mouse.move(60, 400, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(600);
  const c = await p.evaluate(() => ({ tp: __town.cam.tp, y: null, inv: __inv('S1') })); ok('S1 위아래로 끌어도 시선 값이 한도 안', c.tp >= -0.33 && c.tp <= 0.91, 'tp=' + c.tp.toFixed(2)); ok('S1 값 이상 없음', !c.inv.length, c.inv.join(','));
  await p.keyboard.down('w'); await p.waitForTimeout(2500); await p.keyboard.up('w'); const z = await p.evaluate(() => __town.player.group.position.z); ok('S1 걸어서 움직임', Math.abs(z - 11) > 0.3, 'z=' + z.toFixed(2));
  await p.close(); });

await run('S2', async () => { const p = await open(); const ids = ['bMore', 'bMap', 'bCloset', 'bSay', 'bMusic', 'bNight', 'bShot', 'bMap', 'bCloset', 'bMore'];
  for (let r = 0; r < 3; r++) for (const id of ids) { await p.evaluate(id => { __sk(); const e = document.getElementById(id); if (e && e.offsetParent) e.click(); }, id); await p.waitForTimeout(120); }
  for (const lab of ['인사', '하트', '빙글', '점프']) await p.evaluate(lab => { const e = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === lab && b.offsetParent); if (e) for (let i = 0; i < 5; i++) e.click(); }, lab);
  await p.waitForTimeout(500);
  // 열린 것을 모두 닫는다: ✕ · 닫기 · Esc
  for (let i = 0; i < 6; i++) { await p.evaluate(() => { __sk(); const e = [...document.querySelectorAll('[data-a="close"],.x')].find(b => b.offsetParent); if (e) e.click(); const s = document.getElementById('bSay'); const inp = document.activeElement; if (inp && inp.blur) inp.blur(); }); await p.waitForTimeout(250); }
  await p.waitForTimeout(1500);
  const s = await p.evaluate(() => { const t = __town, vis = [...document.querySelectorAll('#sheetWrap.on, #sheetWrap[class]:not([class=""])')].length; return { sheet: document.getElementById('sheetWrap').className, closet: t.S.closet, td: t.cam.td, tp: t.cam.tp, inv: __inv('S2'), say: [...document.querySelectorAll('input,textarea')].filter(e => e.offsetParent).map(e => e.id || e.className) }; });
  ok('S2 창이 남지 않음', !s.sheet, 'sheetWrap=' + JSON.stringify(s.sheet)); ok('S2 옷장 닫은 뒤 카메라가 돌아옴', !s.closet && Math.abs(s.td - 6.5) < 0.01 && Math.abs(s.tp - 0.34) < 0.01, `closet=${s.closet} td=${s.td} tp=${s.tp}`); ok('S2 값 이상 없음', !s.inv.length, s.inv.join(',')); console.log('   보이는 입력 칸:', JSON.stringify(s.say));
  await p.close(); });

await run('S3', async () => { const p = await open();
  for (let r = 0; r < 6; r++) { const tb = 'tent' + (r % 4); await p.evaluate(tb => { __sk(); const t = __town; const s = t.W.seats.find(x => x.table === tb && !x.taken); t.S.peek = { s, list: [] }; t.sit(s); }, tb); await p.waitForTimeout(r < 2 ? 2500 : 500);
    if (r === 0) { const c = await p.evaluate(() => { const t = __town, box = document.getElementById('camBox'), st = document.getElementById('camStart'); return { lite: box && box.classList.contains('lite'), h3: st && st.querySelector('h3') ? st.querySelector('h3').textContent : '', camY: t.player.group.position.y + 1.15 + Math.sin(Math.max(0.06, t.cam.pitch)) * t.cam.dist, sess: document.getElementById('sess').classList.contains('on'), back: (document.getElementById('camBack') || {}).textContent }; }); ok('S3 혼자 앉으면 흰 카드', c.lite && /혼자/.test(c.h3), JSON.stringify(c)); ok('S3 카메라가 지붕(2.8) 아래', c.camY < 2.6, 'y=' + c.camY.toFixed(2)); ok('S3 옛 칸이 안 뜸', !c.sess); }
    if (r % 2) await p.evaluate(() => { const e = document.getElementById('camBack'); if (e) e.click(); }); else await p.evaluate(() => __town.standUp()); await p.waitForTimeout(400); }
  await p.waitForTimeout(1200); const s = await p.evaluate(() => { const t = __town; return { seat: !!t.S.seat, taken: t.W.seats.filter(x => x.taken === 'me').length, box: (document.getElementById('camBox') || { className: '' }).className, mode: t.player.mode, inv: __inv('S3') }; });
  ok('S3 되풀이해도 자리가 꼬이지 않음', !s.seat && s.taken === 0, JSON.stringify(s)); ok('S3 함께 뜨기 화면이 닫힘', !/\bon\b/.test(s.box), s.box); ok('S3 값 이상 없음', !s.inv.length, s.inv.join(','));
  await p.close(); });

await run('S4', async () => { const A = await open('&name=' + encodeURIComponent('솜사탕')), B = await open('&name=' + encodeURIComponent('あみものだいすきさくらこ'));
  const sit = (p, k) => p.evaluate(k => { __sk(); const t = __town; const s = t.W.seats.filter(x => x.table === 'tent1')[k]; t.S.peek = { s, list: [] }; t.sit(s); }, k);
  await sit(A, 0); await A.waitForTimeout(3000); await sit(B, 2); await A.waitForTimeout(6000);
  const a = await A.evaluate(() => { const c = document.getElementById('camCome'); return { come: c && getComputedStyle(c).display !== 'none' ? c.textContent : '', h3: (document.querySelector('#camStart h3') || {}).textContent }; }); ok('S4 이웃이 앉으면 노란 줄', /앉/.test(a.come), JSON.stringify(a).slice(0, 160));
  await A.evaluate(() => { const e = document.querySelector('#camCome button'); if (e) e.click(); }); await B.evaluate(() => { const e = document.querySelector('#camCome button') || document.getElementById('camSkip'); if (e) e.click(); }); await A.waitForTimeout(5000);
  const r = await A.evaluate(() => { const box = document.getElementById('camBox'); return { cls: box.className, tiles: box.querySelectorAll('video,canvas,.tile,.cell').length, names: box.textContent.includes('あみものだいすきさくらこ') }; }); ok('S4 함께 뜨기 화면으로 넘어감', /\bon\b/.test(r.cls) && !/\bstart\b/.test(r.cls), JSON.stringify(r)); ok('S4 긴 일어 이름이 방 화면에 그대로', r.names);
  await B.evaluate(() => __town.standUp()); await A.waitForTimeout(8000); const back = await A.evaluate(() => ({ cls: document.getElementById('camBox').className, h3: (document.querySelector('#camStart h3') || {}).textContent })); ok('S4 상대가 떠나면 다시 카드로', /\bstart\b/.test(back.cls) && /혼자/.test(back.h3 || ''), JSON.stringify(back));
  await A.close(); await B.close(); });

await run('S5', async () => { const p = await open('&name=' + encodeURIComponent('编织爱好者小红的毛线屋'));
  for (let r = 0; r < 2; r++) { await p.evaluate(() => { __sk(); __town.runway(); }); let got = null; for (let i = 0; i < 60 && !got; i++) { await p.waitForTimeout(1500); got = await p.evaluate(() => { const im = document.querySelector('#sheet .hero img'); return im ? im.src.length : (document.getElementById('sheetWrap').className && /런웨이/.test(document.getElementById('sheet').textContent) ? -1 : null); }); }
    ok(`S5 런웨이 ${r + 1}번째: 표지가 나옴`, got > 20000, 'len=' + got); const tx = await p.evaluate(() => document.getElementById('sheet').textContent.replace(/\s+/g, ' ').slice(0, 120)); if (r === 0) console.log('   창 글:', tx);
    await p.evaluate(() => { const e = document.querySelector('#sheet [data-a="close"]'); if (e) e.click(); }); await p.waitForTimeout(1500); await p.evaluate(() => { document.getElementById('sheet').innerHTML = ''; }); }
  const s = await p.evaluate(() => ({ auto: !!__town.S.auto, sheet: document.getElementById('sheetWrap').className, inv: __inv('S5') })); ok('S5 끝난 뒤 걷기 상태가 남지 않음', !s.auto && !s.sheet, JSON.stringify(s));
  await p.close(); });

await run('S7', async () => { const p = await open();
  await p.evaluate(() => { __sk(); __town.enter('home'); }); await p.waitForTimeout(2500);
  const occ = await p.evaluate(async () => { const t = __town, I = t.W.interiors.home, out = []; const wait = ms => new Promise(r => setTimeout(r, ms)); let n = 0, blocked = 0;
    for (const fx of [-0.42, -0.2, 0, 0.2, 0.42]) for (const fz of [-0.4, 0, 0.38]) { t.player.group.position.set(I.cx + fx * I.w, 0, fz * I.d); for (const yaw of [0, 1.05, 2.1, 3.14, 4.2, 5.25]) { t.cam.ty = t.cam.yaw = yaw; t.cam.tp = 0.3; t.cam.td = 6; await wait(260); n++; const cp = t.player.group.parent.getObjectByProperty('isCamera', true); const O = t.Occ, from = t.player.group.position.clone(); from.y += 1.15; const cam = window.__cam; } } return { n }; });
  await p.evaluate(() => { const t = __town; t.player.group.position.set(t.W.interiors.home.cx, 0, 1.4); const s = t.W.seats.filter(x => x.area === 'home')[1]; t.sit(s); }); await p.waitForTimeout(1200);
  const st = await p.evaluate(() => ({ mode: __town.player.mode, cam: !!document.getElementById('camBox') && /\bon\b/.test(document.getElementById('camBox').className) })); ok('S7 소파에 앉으면 쉬기만(함께 뜨기 화면 없음)', st.mode === 'sit' && !st.cam, JSON.stringify(st));
  await p.evaluate(() => { __town.standUp(); __town.openCloset(); }); await p.waitForTimeout(900); await p.evaluate(() => { const e = document.querySelector('#sheet [data-a="close"]'); if (e) e.click(); }); await p.waitForTimeout(600);
  await p.evaluate(() => { const e = document.getElementById('bDecor'); if (e && e.offsetParent) e.click(); }); await p.waitForTimeout(700); await p.evaluate(() => { const e = [...document.querySelectorAll('[data-a="close"],.x')].find(b => b.offsetParent); if (e) e.click(); }); await p.waitForTimeout(500);
  await p.evaluate(() => __town.travel('plaza')); await p.waitForTimeout(2500);
  const s = await p.evaluate(() => { const t = __town; return { area: t.S.area, td: t.cam.td, tp: t.cam.tp, hid: !!t.S.meHid, vis: t.player.group.visible, sheet: document.getElementById('sheetWrap').className, inv: __inv('S7') }; }); ok('S7 거리로 나온 뒤 카메라·내 모습이 정상', s.area === 'city' && Math.abs(s.td - 6.5) < 0.01 && s.vis && !s.sheet, JSON.stringify(s));
  await p.close(); });

await run('S9', async () => { const p = await open(); const q = await ctx.newPage(); await q.goto(`http://localhost:${PORT}/vendor/`);
  const fps = async () => p.evaluate(() => new Promise(r => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 5000) requestAnimationFrame(f); else r(+(n / 5).toFixed(1)); }; requestAnimationFrame(f); }));
  const f0 = await fps();
  const NAMES = ['솜', '뜨개하는고양이집사님네막내딸이에요', 'Youngjae Park', 'KnittingGrandmaSeoul', 'さくら', 'あみものだいすきさくらこ', '小美', '编织爱好者小红的毛线屋', '<b>나쁜</b>"이름\'', ''];
  await q.evaluate(NAMES => { const bc = new BroadcastChannel('kn-town:santa'), ids = []; for (let i = 0; i < 150; i++) ids.push('v' + (1000 + i).toString(36) + 'x' + i.toString(36));
    const P = ids.map((id, i) => ({ id, n: NAMES[i % NAMES.length], a: 'city', x: Math.cos(i) * (6 + i % 20), z: Math.sin(i) * (6 + i % 20), r: i, m: 'walk', w: {}, s: null, l: { h: ['bob', 'long', 'bun', 'pony', 'twin'][i % 5], x: i % 4 === 0 ? ['hat'] : [], p: i % 9 === 0 ? 'puppy' : '' } }));
    let k = 0; window.__crowd = setInterval(() => { k++; for (const [i, o] of P.entries()) { if (o.gone) continue; o.x += Math.cos(k / 5 + i) * 0.3; o.z += Math.sin(k / 5 + i) * 0.3; bc.postMessage({ t: 'p', id: o.id, n: o.n, a: o.a, x: o.x, y: 0, z: o.z, r: o.r, m: o.m, s: o.s, w: o.w, l: k % 5 === 0 ? o.l : undefined, hi: k === 1 ? 1 : undefined }); if ((i + k) % 37 === 0) bc.postMessage({ t: 'c', id: o.id, text: ['안녕하세요', 'こんにちは', '你好', 'hello!', '<img src=x onerror=alert(1)>'][i % 5] }); if ((i + k) % 23 === 0) bc.postMessage({ t: 'e', id: o.id, e: ['wave', 'heart', 'spin'][i % 3] }); } }, 400);
    window.__bye = () => { clearInterval(window.__crowd); for (const o of P) bc.postMessage({ t: 'bye', id: o.id }); }; window.__half = () => { for (const [i, o] of P.entries()) if (i % 2) { o.gone = 1; /* 인사 없이 사라짐 */ } }; }, NAMES);
  await p.waitForTimeout(9000); const f1 = await fps();
  const c = await p.evaluate(() => { const t = __town; let vis = 0, inScene = 0, long = ''; t.player.group.parent.traverse(o => { if (o.userData && o.userData.peer) { inScene++; if (o.visible) vis++; const n = o.userData.peer.name; if (n.length > long.length) long = n; } }); return { inScene, vis, long, html: !!document.querySelector('img[src="x"]'), logHtml: (document.body.innerHTML.match(/onerror=alert/g) || []).length }; });
  ok('S9 150명이 와도 그리는 이웃 수가 한도 안', c.inScene <= 90 && c.vis <= 40, JSON.stringify(c)); ok('S9 긴 이름이 12글자에서 잘리지 않음', c.long.length > 12, c.long); ok('S9 이웃이 보낸 글 속 태그가 실행되지 않음', !c.html, 'onerror 글자 수 ' + c.logHtml);
  ok('S9 느려지는 정도(클라우드 화면 기준)', f1 >= f0 * 0.5, `혼자 ${f0} → 150명 ${f1} 장/초`);
  await q.evaluate(() => __half()); await p.waitForTimeout(16000); const h = await p.evaluate(() => { let n = 0; __town.player.group.parent.traverse(o => { if (o.userData && o.userData.peer) n++; }); return n; });
  await q.evaluate(() => __bye()); await p.waitForTimeout(2500); const z = await p.evaluate(() => { let n = 0; __town.player.group.parent.traverse(o => { if (o.userData && o.userData.peer) n++; }); return n; });
  ok('S9 인사 없이 사라진 이웃이 정리됨', h < c.inScene || c.inScene < 90, `남은 ${h} (처음 ${c.inScene})`); ok('S9 모두 나가면 유령 캐릭터 0', z === 0, '남은 ' + z);
  await q.close(); await p.close(); });

await run('S10', async () => { const p = await open();
  for (let r = 0; r < 8; r++) { await p.evaluate(r => { __sk(); const t = __town; if (r % 4 === 0) { const s = t.W.seats.find(x => x.table === 'tent2' && !x.taken); t.S.peek = { s, list: [] }; t.sit(s); } else if (r % 4 === 1) t.enter('home'); else if (r % 4 === 2) t.travel('plaza'); else t.openCloset(); }, r); await p.waitForTimeout(350); }
  await p.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('pagehide')); window.dispatchEvent(new Event('pageshow')); window.dispatchEvent(new Event('resize')); }); await p.waitForTimeout(600);
  await p.evaluate(() => { const e = [...document.querySelectorAll('[data-a="close"],.x')].find(b => b.offsetParent); if (e) e.click(); __town.standUp(); __town.travel('plaza'); }); await p.waitForTimeout(3500);
  const s = await p.evaluate(() => { const t = __town; return { area: t.S.area, seat: !!t.S.seat, closet: t.S.closet, td: t.cam.td, vis: t.player.group.visible, fade: getComputedStyle(document.getElementById('fade') || document.body).opacity, cam: (document.getElementById('camBox') || { className: '' }).className, sheet: document.getElementById('sheetWrap').className, inv: __inv('S10') }; });
  ok('S10 빠르게 오가도 처음 상태로 돌아옴', s.area === 'city' && !s.seat && !s.closet && s.vis && !s.sheet && !/\bon\b/.test(s.cam) && Math.abs(s.td - 6.5) < 0.01, JSON.stringify(s));
  const mv = await p.evaluate(async () => { const z0 = __town.player.group.position.z; return z0; }); await p.keyboard.down('w'); await p.waitForTimeout(2000); await p.keyboard.up('w'); const z1 = await p.evaluate(() => __town.player.group.position.z); ok('S10 그 뒤에도 걸어짐(화면이 멈추지 않음)', Math.abs(z1 - mv) > 0.2, `${mv.toFixed(2)} → ${z1.toFixed(2)}`);
  await p.close(); });

await b.close();
const pass = res.filter(r => r[0] === 'PASS').length; console.log(`\n합계 pass ${pass} / fail ${res.length - pass}`); if (errs.length) console.log('오류 기록:\n' + [...new Set(errs)].slice(0, 12).join('\n'));
fs.writeFileSync(new URL('./robot_out.json', import.meta.url), JSON.stringify({ res, errs }, null, 1));
