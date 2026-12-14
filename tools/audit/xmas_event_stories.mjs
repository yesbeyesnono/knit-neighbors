// 크리스마스 이벤트 시안 — 이야기 10개로 끝까지 돌려 보기 (시안 서버 8771 이 켜져 있어야 함)
// 실행: puppeteer-core 가 있는 폴더에서  node <이 파일>
import puppeteer from 'puppeteer-core';
const only = process.argv[2] ? process.argv[2].split(',').map(Number) : null;
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-background-timer-throttling', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
let p, errs = [];
// 카메라를 쓴 탭을 다시 쓰면 헤드리스 크롬이 그 탭의 화면 갱신을 멈추는 일이 있어, 장면마다 새 탭을 쓴다
const fresh = async () => { if (p) await p.close().catch(() => {}); p = await b.newPage(); await p.setViewport({ width: 420, height: 860 });
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|net::|Failed to load resource|WebSocket|supabase/i.test(m.text())) errs.push('console: ' + m.text().slice(0, 240)); }); };
await fresh();
// 헤드리스 크롬은 카메라를 쓴 뒤 화면 갱신(rAF)이 멈출 때가 있다 — 작은 화면 찍기로 계속 깨워 둔다
const kick = setInterval(() => { if (p) p.screenshot({ clip: { x: 0, y: 0, width: 2, height: 2 } }).catch(() => {}); }, 2000);
const w = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0, story = ''; const fails = [];
const ok = (name, cond, info = '') => { if (cond) pass++; else { fail++; fails.push(story + ' — ' + name + (info !== '' ? ' → ' + info : '')); } console.log((cond ? '  ok   ' : '  FAIL ') + name + (!cond && info !== '' ? '  → ' + info : '')); };
const go = async u => { await p.goto('about:blank'); await p.goto('http://127.0.0.1:8771/' + u, { waitUntil: 'domcontentloaded' }); for (let i = 0; i < 60; i++) { if (await p.evaluate(() => !!window.KN_XMAS && !!window.__town)) break; await w(500); } await w(1500); await p.evaluate(() => { document.getElementById('load').style.display = 'none'; }); };
const ev = (f, ...a) => p.evaluate(f, ...a);
const st = () => ev(() => JSON.parse(JSON.stringify(window.KN_XMAS.st)));
const title = () => ev(() => (document.querySelector('#sheetWrap.on #sheet h3') || {}).textContent || '');
const body = () => ev(() => (document.querySelector('#sheetWrap.on #sheet .body') || {}).textContent || '');
const clickX = v => ev(v => { const b = [...document.querySelectorAll('#sheetWrap.on #sheet [data-a="x"]')].find(b => b.dataset.v === v || b.dataset.v.startsWith(v)); if (!b) return false; b.click(); return true; }, v);
const clickA = (a, v) => ev((a, v) => { const b = [...document.querySelectorAll('#sheetWrap.on #sheet [data-a="' + a + '"]')].find(b => v == null || b.dataset.v === v); if (!b) return false; b.click(); return true; }, a, v);
const closeS = () => ev(() => { const x = document.querySelector('#sheetWrap.on #sheet .x'); if (x) x.click(); });
const tp = (x, z) => ev((x, z) => window.KN_XMAS.player.group.position.set(x, 0, z), x, z);
const act = () => ev(() => { const b = document.getElementById('act'); return b.classList.contains('on') ? b.textContent : ''; });
const actIs = async re => { let a = ''; for (let i = 0; i < 40; i++) { a = await act(); if (re.test(a)) return a; await w(300); } return a; };
const doAct = () => ev(() => document.getElementById('act').click());
const leaveCafe = async () => { await p.bringToFront(); await ev(() => { if (window.__town.S.seat) document.getElementById('act').click(); }); await w(900); const z = await ev(() => { const z = window.__town.W.zones.find(z => z.id === 'exit' && z.area === window.__town.S.area); return { x: z.x, z: z.z, r: z.r }; });
  for (const [dx, dz] of [[0, 0], [0, -0.4], [0, 0.4], [0.5, 0], [-0.5, 0], [0, -0.8], [0.8, 0.3], [-0.8, 0.3]]) { await tp(z.x + dx * z.r, z.z + dz * z.r); await w(500); if (/나가기/.test(await act())) { await doAct(); await until(async () => (await area()) === 'city', 12); await w(900); return true; } } return false; };
const toastT = () => ev(() => document.getElementById('toast').textContent);
const evOpen = t => ev(t => window.KN_XMAS.api.open(t), t);
const nextDay = async () => { await evOpen('stamp'); await w(150); await clickX('next'); await w(250); await closeS(); };
const until = async (f, sec = 30) => { for (let i = 0; i < sec * 2; i++) { if (await f()) return true; await w(500); } return false; };
const area = () => ev(() => window.__town.S.area);
const npc = () => ev(() => { const n = window.__town.people.find(n => n.home && !n.mq && !n.staff); const g = n.av.group.position; return { id: n.id, x: g.x, z: g.z }; });
// 언제나 참이어야 하는 것
const inv = async where => { const r = await ev(() => { const K = window.KN_XMAS, s = K.st, T = window.__town, pp = K.player.group.position, sum = Object.values(s.byDay).reduce((a, d) => a + d.got, 0), bad = [];
  if (s.stamps > 5 || s.stamps < 0) bad.push('stamps=' + s.stamps); if (sum !== s.stamps) bad.push(`byDay 합 ${sum} ≠ stamps ${s.stamps}`);
  if (![pp.x, pp.y, pp.z].every(Number.isFinite)) bad.push('내 자리가 숫자가 아님'); if (K.pet.visible && ![K.pet.position.x, K.pet.position.y, K.pet.position.z].every(Number.isFinite)) bad.push('루돌프 자리');
  for (const d of Object.values(s.box)) if (d.n > 3 || d.opened.length > 3) bad.push('상자 3번 넘음'); for (const d of Object.values(s.santa)) if (d.n > 3) bad.push('산타 3판 넘음');
  for (const [k, n] of Object.entries(s.items)) if (!(n >= 0) || n !== Math.floor(n)) bad.push('아이템 수 ' + k + '=' + n);
  if (s.wear.some(k => !s.items[k])) bad.push('없는 아이템을 쓰고 있음 ' + s.wear.join());
  if (s.complete !== (s.stamps >= 5) && !(s.stamps >= 5 && !s.complete)) bad.push('완주 표시');
  const santaOn = K.santa.group.visible, snow = K.api.snow(); if (santaOn && !snow) bad.push('타임 밖인데 산타'); if (T.S.region !== 'santa' && (santaOn || document.getElementById('bEv').offsetParent)) bad.push('다른 마을인데 이벤트가 보임');
  return bad; }); ok('늘 맞아야 하는 것 (' + where + ')', r.length === 0, r.join(' · ')); };
const run = async (n, name, f) => { if (only && !only.includes(n)) return; story = `이야기 ${n}`; await fresh(); errs = []; console.log(`\n■ 이야기 ${n} · ${name}`); try { await f(); } catch (e) { ok('끝까지 돌았는지', false, String(e && e.message || e).slice(0, 300)); } ok('화면 오류 없음', errs.length === 0, [...new Set(errs)].join(' / ').slice(0, 500)); };

await run(1, '처음 온 구경꾼: 둘러보고 → 이웃 옷 입어 보고 → 인사 → 사진 올리기(미션 아님)', async () => {
  await go('?ev=reset#go');
  await ev(() => document.getElementById('bEv').click()); await w(300); ok('이벤트 창', /크리스마스 이벤트/.test(await title()));
  for (const t of ['item', 'coupon', 'info', 'stamp']) { await clickX('tab:' + t); await w(150); } ok('탭 네 개', /하루에 하나/.test(await body())); await closeS();
  const n = await npc(); await ev(id => window.__town.openNpc(window.__town.people.find(n => n.id === id)), n.id); await w(300);
  ok('이웃 창', await clickA('tryAll')); await w(400); ok('입어 보는 중', await ev(() => document.getElementById('try').classList.contains('on')));
  await ev(id => window.__town.openNpc(window.__town.people.find(n => n.id === id)), n.id); await w(300); await clickA('hi'); await w(1400);
  let s = await st(); ok('인사는 미션이 아님 → 스탬프 없음', s.stamps === 0, JSON.stringify(s.byDay));
  await ev(() => document.getElementById('bShot').click()); await w(900); ok('찰칵 창', /찰칵/.test(await title())); ok('올리기 버튼', await clickX('post')); await w(300); ok('글 미리 보기 → 올리기', await clickX('postok')); await w(300);
  s = await st(); ok('사진 올리기는 미션이 아님 → 스탬프 없음', s.stamps === 0, await toastT());   // 스샷 인증은 뺌(2026-12-14 대표 [이정표 #1-18])
  await ev(() => document.getElementById('bTryOff').click()); await w(200);
  await evOpen('stamp'); await w(200); ok('미션 5개 · 체크 없음', await ev(() => document.querySelectorAll('#sheet .xm').length === 5 && document.querySelectorAll('#sheet .xm.ok').length === 0)); await closeS(); await inv('끝');
});

await run(2, '함뜨 카페에 갔다가 → 거리로 나와 → 런웨이', async () => {
  await go('?ev=reset#go');
  await ev(() => window.__town.enter('cafe')); await until(async () => (await area()) === 'cafe', 10); await w(800); ok('카페 안', (await area()) === 'cafe');
  ok('안에서는 이벤트 버튼(칭찬쪽지·상자)이 안 뜸', !/칭찬|선물/.test(await act()), await act());
  const seat = await ev(() => { const s = window.__town.W.seats.find(s => s.area === 'cafe' && !s.taken && s.kind !== 'bench'); return { x: s.x, z: s.z }; });
  await tp(seat.x, seat.z); ok('앉기 버튼', /앉아/.test(await actIs(/앉아/))); await doAct(); await w(21500);
  let s = await st(); ok('20초 함께 뜨기 → 스탬프 1', s.stamps === 1 && s.byDay[0].done.includes('knit'));
  await ev(() => { const t = window.__town; if (t.S.seat) document.getElementById('act').click(); }); await w(1200); ok('일어남', await ev(() => !window.__town.S.seat));
  ok('나가기 버튼', await leaveCafe()); ok('거리로', (await area()) === 'city');
  await tp(0, 15); ok('런웨이 버튼', /런웨이/.test(await actIs(/런웨이/))); await doAct(); ok('런웨이 끝', await until(async () => /표지 모델/.test(await title()), 120)); await ev(() => document.querySelector('#sheet [data-v="post"]').click()); await w(400); await ev(() => document.querySelector('#sheet [data-v="postok"]').click()); await w(400);
  s = await st(); ok('런웨이는 됐지만 오늘 스탬프는 하나', s.stamps === 1 && s.byDay[0].done.includes('runway')); await closeS();
  await nextDay(); await tp(0, 15); await actIs(/런웨이/); await doAct(); await until(async () => ev(() => !!document.querySelector('#sheet [data-v="post"]')), 60); await ev(() => document.querySelector('#sheet [data-v="post"]').click()); await w(400); await ev(() => document.querySelector('#sheet [data-v="postok"]').click()); await until(async () => (await st()).stamps === 2, 20); s = await st(); ok('다음 날 런웨이 → 스탬프 2', s.stamps === 2); await w(1800); await closeS(); await inv('끝');
});

await run(3, '선물 사냥꾼: 닷새 동안 상자 열고 → 쓰고 → 내 집 구경 → 산타 마을로 돌아오기', async () => {
  await go('?ev=reset#go'); let wins = 0;
  for (let d = 0; d < 5; d++) { for (let i = 0; i < 3; i++) { const bx = await ev(() => { const b = window.KN_XMAS.boxes.find(b => !b.open); return b ? { x: b.x, z: b.z } : null; }); if (!bx) { ok('열 상자가 있음', false, `day${d} try${i}`); break; }
      await tp(bx.x, bx.z + 0.5); const a = await actIs(/선물박스|앉|들어|구경|런웨이|칭찬/); if (!/선물박스/.test(a)) { ok('상자 앞 버튼', false, `day${d} (${bx.x.toFixed(1)},${bx.z.toFixed(1)}) → "${a}"`); break; } await doAct(); /* 처음 받은 내 집 장식은 문 앞에 달리는 모습을 본 뒤 창이 뜬다([이정표 #1-19]) */ let tt = ''; for (let j = 0; j < 30; j++) { await w(300); tt = await title(); if (/획득|하나 더|빈 상자/.test(tt)) break; } if (/획득|하나 더/.test(tt)) wins++; await closeS(); await w(150); }
    await inv('상자 ' + (d + 1) + '일째'); if (d < 4) await nextDay(); }
  let s = await st(); ok('닷새 동안 당첨 5번', wins === 5 && Object.values(s.items).reduce((a, n) => a + n, 0) === 5, 'wins=' + wins + ' ' + JSON.stringify(s.items));
  await evOpen('item'); await w(200); const wearable = Object.keys(s.items).filter(k => ['hat', 'band', 'beard', 'mitt'].includes(k)); for (const k of wearable) { await clickX('wear:' + k); await w(250); }
  s = await st(); ok('쓸 수 있는 것은 다 써 봄(머리는 하나만)', s.wear.filter(k => k === 'hat' || k === 'band').length <= 1 && s.wear.length >= Math.min(1, wearable.length), s.wear.join()); await closeS();
  await ev(() => window.__town.ACT.goHome()); await until(async () => await ev(() => window.__town.S.region !== 'santa'), 10); await w(1000);
  ok('내 마을에서는 이벤트 버튼이 숨음', await ev(() => !document.getElementById('bEv').offsetParent)); await inv('내 마을');
  await ev(() => window.__town.enter('home')); await until(async () => (await area()) === 'home', 10); await w(800);
  ok('집에 걸린 것이 가진 것과 같음', await ev(() => { const K = window.KN_XMAS; return K.hp.garland.visible === !!K.st.items.garland && K.hp.bulbs.visible === !!K.st.items.bulbs && !K.hp.tree.visible && !K.hp.fire.visible; }));
  ok('집에서도 쓴 것이 그대로', await ev(() => window.KN_XMAS.st.wear.length === 0 || window.KN_XMAS.player.head.children.some(c => c.children && c.children.length > 0)));
  await ev(() => window.__town.ACT.region('santa')); await until(async () => await ev(() => window.__town.S.region === 'santa' && window.__town.S.area === 'city'), 10); await w(1000);
  ok('산타 마을로 돌아오면 버튼·상자가 다시 보이고 연 상자는 그대로 닫힘', await ev(() => { const K = window.KN_XMAS; return !!document.getElementById('bEv').offsetParent && K.boxes.length === 8 && K.boxes.filter(b => b.open).length === 3; }), await ev(() => window.KN_XMAS.boxes.filter(b => b.open).length + '개 열림'));
  await inv('끝');
});

await run(4, '카페에 앉아 뜨는 동안 크리스마스 타임이 시작됨', async () => {
  await go('?ev=reset#go'); await ev(() => window.__town.enter('cafe')); await until(async () => (await area()) === 'cafe', 10); await w(800);
  const seat = await ev(() => { const s = window.__town.W.seats.find(s => s.area === 'cafe' && !s.taken && s.kind !== 'bench'); return { x: s.x, z: s.z }; }); await tp(seat.x, seat.z); await actIs(/앉아/); await doAct(); await w(1500);
  await evOpen('stamp'); await w(200); await clickX('slot'); await w(4500); ok('타임 시작', await ev(() => window.KN_XMAS.api.snow()));
  await w(28000); ok('앉아 있는 동안 단체 사진 창이 덮지 않음', !/단체 사진/.test(await title()), await title());
  ok('그동안 함뜨 미션은 됨', (await st()).byDay[0].done.includes('knit'));
  ok('카페에서 나옴', await leaveCafe()); await w(600);
  ok('나오면 산타와 눈', await ev(() => window.KN_XMAS.santa.group.visible && window.KN_XMAS.api.snow()));
  await until(() => ev(() => window.KN_XMAS.sp.g.visible), 10); const sp = await ev(() => ({ x: window.KN_XMAS.sp.x, z: window.KN_XMAS.sp.z })); await tp(sp.x, sp.z + 0.7); ok('금빛 상자', /금빛/.test(await actIs(/금빛/)), await act()); await doAct(); await w(1300); ok('망토', (await st()).items.cape === 1);
  ok('바로 써 보기', await clickX('wear:cape')); await w(300); await closeS(); await inv('끝');
});

await run(5, '산타와 가위바위보를 하던 중에 단체 사진 시각이 됨', async () => {
  await go('?ev=reset#go'); await evOpen('stamp'); await w(200); await clickX('slot'); await w(4500);
  const sa = await ev(() => { const s = window.KN_XMAS.santa.group.position; return { x: s.x, z: s.z }; }); await tp(sa.x * 0.9, sa.z * 0.9); ok('산타 버튼', /가위바위보/.test(await actIs(/가위바위보/))); await doAct(); await w(400);
  ok('가위바위보 창', /가위바위보/.test(await title())); await w(27000);
  ok('창을 보는 동안에는 사진 창이 덮지 않음', /가위바위보/.test(await title()), await title());
  ok('대신 띠로 알려 줌', /창을 닫으면/.test(await ev(() => document.getElementById('xban').classList.contains('on') ? document.getElementById('xban').textContent : '')));
  await clickX('rps:1'); await w(400); const r = await title(); ok('판 결과', /이겼어요/.test(r), r); await closeS();
  ok('닫으면 곧 단체 사진', await until(async () => /단체 사진/.test(await title()), 6), await title());
  const s = await st(); ok('찍혔을 때만 쿠폰', (/찍혔어요/.test(await body() + await ev(() => document.querySelector('#sheet h3 small').textContent))) === s.coupons.some(c => c.from === '트리 앞 사진')); await closeS();
  for (let i = 0; i < 2; i++) { await actIs(/가위바위보/); await doAct(); await w(300); await clickX('rps:2'); await w(300); await closeS(); await w(200); }
  const s2 = await st(); ok('세 판에 한 번 이김', s2.santa[0].n === 3 && s2.m.santaWin === 1, JSON.stringify(s2.santa)); await inv('끝');
});

await run(6, '닷새 개근: 날마다 다른 미션 → 완주 → 루돌프와 카페로', async () => {
  await go('?ev=reset#go');
  await tp(0, 6); await actIs(/칭찬쪽지/); await doAct(); await w(300); await ev(() => { document.getElementById('xwish').value = '모두 따뜻한 겨울'; }); await clickX('wish'); await w(400); ok('1일 칭찬쪽지', (await st()).stamps === 1);
  await nextDay(); await ev(() => document.getElementById('bCloset').click()); await w(400); await ev(() => { [...document.querySelectorAll('#sheet .cell[data-a="wear"]')].find(c => !c.classList.contains('on')).click(); }); await w(400); await closeS(); ok('2일 옷장 입기는 미션 아님', (await st()).stamps === 1); await ev(() => window.KN_XMAS.api.hit('collect')); await w(300); ok('2일 아이템 다 모으기', (await st()).stamps === 2);
  await evOpen('stamp'); await w(200); await clickX('slot'); await w(4500); await nextDay(); ok('타임 중에 날이 바뀌면 타임이 끝남', await ev(() => !window.KN_XMAS.api.snow() && !window.KN_XMAS.santa.group.visible));
  await ev(() => window.KN_XMAS.api.hit('runway')); await w(300); ok('3일 런웨이', (await st()).stamps === 3);
  await nextDay(); const n = await npc(); await tp(n.x + 1.2, n.z + 1.2); await w(600); await ev(() => document.querySelector('.em[data-e="wave"]').click()); await w(400); await p.focus('#chatI'); await p.keyboard.type('목도리 예뻐요'); await p.keyboard.press('Enter'); await w(500); ok('4일 인사는 미션 아님', (await st()).stamps === 3); await ev(() => window.KN_XMAS.api.hit('wish')); await w(300); ok('4일 칭찬쪽지', (await st()).stamps === 4, JSON.stringify((await st()).byDay[3]));
  await nextDay(); await ev(id => window.__town.openNpc(window.__town.people.find(n => n.id === id)), n.id); await w(300); await clickA('befriend'); await w(600); await evOpen('stamp'); await w(2300);
  let s = await st(); ok('5일 뜨친 → 스탬프 5', s.stamps === 5); ok('완주 창이 뜸(다른 창을 보고 있어도 놓치지 않음)', await until(async () => /완주/.test(await title()) || (await st()).complete, 8), await title()); await w(2500); await closeS(); await w(300); await closeS();
  s = await st(); ok('완주 선물: 쿠폰 1장 · 루돌프', s.complete && s.coupons.filter(c => c.from === '완주 선물').length === 1 && await ev(() => window.KN_XMAS.pet.visible));
  await evOpen('stamp'); await w(200); await ev(() => window.KN_XMAS.api.hit('runway')); await w(300); s = await st(); ok('완주 뒤에는 스탬프가 더 늘지 않음', s.stamps === 5 && s.coupons.filter(c => c.from === '완주 선물').length === 1); await closeS();
  await ev(() => window.__town.enter('cafe')); await until(async () => (await area()) === 'cafe', 10); await w(2500);
  ok('루돌프가 카페까지 따라옴', await ev(() => { const K = window.KN_XMAS; return K.pet.position.distanceTo(K.player.group.position) < 3; }), await ev(() => window.KN_XMAS.pet.position.distanceTo(window.KN_XMAS.player.group.position).toFixed(1)));
  await ev(() => document.querySelector('.em[data-e="jump"]').click()); await w(900); await inv('끝');
});

await run(7, '늦게 온 사람: 12월 26일에 처음 와서 보충 기간에 완주', async () => {
  await go('?ev=reset&evday=5#go'); await evOpen('stamp'); await w(200); ok('보충 기간 안내', /보충 기간/.test(await body()));
  const hit = ids => ev(ids => ids.forEach(i => window.KN_XMAS.api.hit(i)), ids);
  await closeS(); await hit(['shot', 'closet', 'invite']); let s = await st(); ok('뺀 미션은 세지 않음', s.stamps === 0, 's=' + s.stamps); await hit(['wish', 'friend']); s = await st(); ok('26일 2개', s.stamps === 2, 's=' + s.stamps);
  await nextDay(); await hit(['collect', 'runway', 'wish']); s = await st(); ok('27일 2개(합 4)', s.stamps === 4, 's=' + s.stamps);
  await nextDay(); await hit(['friend']); await w(2300); s = await st(); ok('28일 1개 → 완주', s.stamps === 5 && s.complete, 's=' + s.stamps); await closeS();
  await nextDay(); await hit(['knit', 'knit']); s = await st(); ok('29일 함뜨를 해도 5개 그대로', s.stamps === 5);
  await evOpen('stamp'); await w(200); ok('완주 표시', /완주했어요/.test(await body())); await closeS();
  await go('?ev=reset&evday=7#go'); await hit(['wish', 'runway', 'collect']); s = await st(); ok('28일 하루만 와서는 2개까지', s.stamps === 2);
  await nextDay(); await hit(['wish']); await hit(['knit']); await nextDay(); await hit(['knit']); await nextDay(); await hit(['knit']); s = await st(); ok('29~31일은 함뜨로만 하루 1개(합 5 → 완주)', s.stamps === 5, 's=' + s.stamps); await w(2300); await closeS();
  await nextDay(); await evOpen('stamp'); await w(200); ok('1월 1일: 끝났어요 + 발표일', /끝났어요|완주했어요/.test(await body())); await closeS(); await inv('끝');
});

await run(8, '뜨친과 선물 주고받기', async () => {
  await go('?ev=reset#go'); await ev(() => { const K = window.KN_XMAS; K.st.items.mitt = 2; K.st.items.garland = 3; K.st.wear = ['mitt']; }); await evOpen('item'); await w(300);
  ok('겹친 것에만 선물 버튼', await ev(() => document.querySelectorAll('#sheet [data-v^="giftPick"]').length) === 2);
  await clickX('giftPick:mitt'); await w(300); const nf = await ev(() => document.querySelectorAll('#sheet [data-v^="gift:"]').length); ok('뜨친 목록이 나옴', nf > 0, nf + '명');
  await clickX('gift:mitt|'); await w(3200); let s = await st(); ok('하나 주고 답례로 없는 것 하나', s.items.mitt === 1 && /답례/.test(await ev(() => (document.querySelector('#sheet h3 small') || {}).textContent || '')), JSON.stringify(s.items)); await closeS();
  ok('하나 남은 장갑은 계속 끼고 있음', s.wear.includes('mitt'));
  await evOpen('item'); await w(200); await clickX('giftPick:garland'); await w(200); await clickX('gift:garland|'); await w(3200); s = await st(); ok('같은 날 두 번째 선물에는 답례 없음', s.items.garland === 2 && !/답례/.test(await ev(() => (document.querySelector('#sheetWrap.on #sheet h3 small') || {}).textContent || '')), JSON.stringify(s.items));
  await evOpen('item'); await w(200); ok('한 개뿐인 것은 선물 못 함', await ev(() => !document.querySelector('#sheet [data-v="giftPick:mitt"]')));
  await ev(() => { window.KN_XMAS.st.items.mitt = 1; }); await ev(() => window.__town.ACT.x('gift:mitt|n1')); s = await st(); ok('억지로 보내도 마지막 하나는 안 나감', s.items.mitt === 1); await closeS(); await inv('끝');
});

await run(9, '크리스마스 타임 중에 다른 마을에 다녀오기 · 밤낮 · 음악', async () => {
  await go('?ev=reset#go'); await evOpen('stamp'); await w(200); await clickX('slot'); await w(4500); ok('타임', await ev(() => window.KN_XMAS.api.snow()));
  await ev(() => window.__town.ACT.region('seoul')); await until(async () => await ev(() => window.__town.S.region === 'seoul'), 10); await w(1500);
  ok('서울 마을: 산타·버튼·상자 버튼 없음, 조명 그대로', await ev(() => { const K = window.KN_XMAS; return !K.santa.group.visible && !document.getElementById('bEv').offsetParent && K.api.light() === 1 && K.api.act(K.player.group.position) === null; }));
  await tp(0, 6); await w(800); ok('서울 마을 분수 앞에 칭찬쪽지 버튼이 뜨지 않음', !/칭찬/.test(await act()), await act());
  await ev(() => document.getElementById('bNight').click()); await w(500); await ev(() => document.getElementById('bNight').click()); await w(300);
  await ev(() => window.__town.ACT.region('santa')); await until(async () => await ev(() => window.__town.S.region === 'santa'), 10); await w(1500);
  ok('돌아오면 타임이 이어짐(산타·눈)', await ev(() => { const K = window.KN_XMAS; return K.api.snow() === K.santa.group.visible; }));
  await ev(() => document.getElementById('bMusic').click()); await w(400); await ev(() => document.getElementById('bMusic').click()); await w(200);
  await ev(() => document.getElementById('bNight').click()); await w(500); await inv('밤');
  await evOpen('stamp'); await w(200); await clickX('slot'); await w(500); ok('타임을 끝내면 눈·산타가 사라짐', await ev(() => !window.KN_XMAS.api.snow() && !window.KN_XMAS.santa.group.visible && window.KN_XMAS.W.xOn < 0.1));
  await tp(0, 6); ok('산타 마을 트리 앞은 칭찬쪽지', /칭찬쪽지/.test(await actIs(/칭찬쪽지/))); await inv('끝');
});

await run(10, '하다가 앱을 껐다 켬 · 저장이 깨졌을 때 · 모습 바꾸기', async () => {
  await go('?ev=reset#go');
  for (let i = 0; i < 2; i++) { const bx = await ev(() => { const b = window.KN_XMAS.boxes.find(b => !b.open); return { x: b.x, z: b.z }; }); await tp(bx.x, bx.z + 0.5); await actIs(/선물박스/); await doAct(); await w(1300); await closeS(); await w(150); }
  await ev(() => { const K = window.KN_XMAS; K.st.items.hat = 1; }); await evOpen('item'); await w(200); await clickX('wear:hat'); await w(300); await closeS();
  await tp(0, 6); await actIs(/칭찬쪽지/); await doAct(); await w(300); await ev(() => { document.getElementById('xwish').value = '다시 켜도 남아 있기'; }); await clickX('wish'); await w(400);
  const before = await st(); await go('?ev=1#go'); const after = await st();
  ok('껐다 켜도 스탬프·아이템·쪽지·상자가 그대로', after.stamps === before.stamps && JSON.stringify(after.items) === JSON.stringify(before.items) && after.wishes[0].t === before.wishes[0].t && after.box[0].n === 2, JSON.stringify(after.box));
  ok('연 상자 2개는 닫힌 채 · 모자는 쓴 채', await ev(() => { const K = window.KN_XMAS; return K.boxes.filter(b => b.open).length === 2 && K.st.wear.includes('hat') && K.player.hatG.visible === false; }));
  ok('오늘 남은 기회는 1번', /남은 기회 1번/.test(await (async () => { await evOpen('item'); await w(200); const t = await body(); await closeS(); return t; })()));
  await ev(() => document.getElementById('bCloset').click()); await w(300); await clickA('tab', 'look'); await w(300); await ev(() => { const b = [...document.querySelectorAll('#sheet [data-a="look"]')].find(b => b.dataset.v === 'hairStyle:long'); b.click(); }); await w(600);
  ok('머리 모양을 바꿔도 산타 모자가 남음', await ev(() => { const K = window.KN_XMAS; return K.player.head.children.some(c => c.children && c.children.length >= 3) && K.player.hatG.visible === false; })); await closeS();
  for (const bad of ['{"byDay":null,"items":5,"wear":"x","coupons":{},"m":7}', 'not json', '{"day":99,"stamps":"many"}', '[]']) { await ev(v => localStorage.setItem('xmasEv_v1', v), bad); await go('?ev=1#go');
    const r = await ev(() => { try { const a = window.KN_XMAS.api; a.open('stamp'); a.open('item'); a.open('coupon'); a.hit('wish'); return 'ok ' + window.KN_XMAS.st.stamps; } catch (e) { return 'ERR ' + e.message; } }); ok('깨진 저장으로도 열림: ' + bad.slice(0, 18), /^ok \d/.test(r), r); await closeS(); }
  await inv('끝');
});

console.log(`\n합계 ${pass} 통과 · ${fail} 실패`); if (fails.length) console.log('실패 목록\n- ' + fails.join('\n- '));
clearInterval(kick); await b.close();
