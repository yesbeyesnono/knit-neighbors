import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-background-timer-throttling', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
let p, errs = [];
// 카메라를 쓴 탭을 다시 쓰면 헤드리스 크롬이 그 탭의 화면 갱신을 멈추는 일이 있어, 장면마다 새 탭을 쓴다
const fresh = async () => { if (p) await p.close().catch(() => {}); p = await b.newPage(); await p.setViewport({ width: 420, height: 860 });
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|net::|Failed to load resource/.test(m.text())) errs.push('console: ' + m.text().slice(0, 200)); }); };
await fresh();
// 헤드리스 크롬은 카메라를 쓴 뒤 화면 갱신(rAF)이 멈출 때가 있다 — 작은 화면 찍기로 계속 깨워 둔다
const kick = setInterval(() => { if (p) p.screenshot({ clip: { x: 0, y: 0, width: 2, height: 2 } }).catch(() => {}); }, 2000);
const w = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (info !== '' ? '  → ' + info : '')); };
const go = async u => { await p.goto('http://127.0.0.1:8771/' + u, { waitUntil: 'domcontentloaded' }); for (let i = 0; i < 40; i++) { if (await p.evaluate(() => !!window.KN_XMAS)) break; await w(500); } await w(1500); await p.evaluate(() => { document.getElementById('load').style.display = 'none'; }); };
const ev = f => p.evaluate(f);
const st = () => ev(() => JSON.parse(JSON.stringify(window.KN_XMAS.st)));
const title = () => ev(() => (document.querySelector('#sheetWrap.on #sheet h3') || {}).textContent || '');
const clickV = v => p.evaluate(v => { const b = [...document.querySelectorAll('#sheet [data-a="x"]')].find(b => b.dataset.v === v || b.dataset.v.startsWith(v)); if (!b) return false; b.click(); return true; }, v);
const closeS = () => ev(() => { const x = document.querySelector('#sheetWrap.on #sheet .x'); if (x) x.click(); });
const nextDay = async () => { await ev(() => window.KN_XMAS.api.open('stamp')); await w(150); await clickV('next'); await w(200); await closeS(); };
const tp = (x, z) => p.evaluate((x, z) => window.KN_XMAS.player.group.position.set(x, 0, z), x, z);
const act = () => ev(() => { const b = document.getElementById('act'); return b.classList.contains('on') ? b.textContent : ''; });
const actIs = async re => { let a = ''; for (let i = 0; i < 30; i++) { a = await act(); if (re.test(a)) return a; await w(300); } return a; };
const toastT = () => ev(() => document.getElementById('toast').textContent);

// ── 1일째: 처음 상태 + 인사는 미션이 아님(2026-12-14 대표 — 인사 나누기 뺌) → 옷장으로 첫 스탬프
await go('?ev=reset&at=n2#go');
ok('이벤트 버튼 보임', await ev(() => document.getElementById('bEv').offsetParent !== null));
ok('평소에는 눈 안 내림 · 불 꺼짐', await ev(() => !window.KN_XMAS.api.snow() && window.KN_XMAS.W.xOn < 0.1 && window.KN_XMAS.api.light() < 0.2));
ok('선물박스 8개', await ev(() => window.KN_XMAS.boxes.length) === 8);
await ev(() => document.querySelector('.em[data-e="wave"]').click()); await w(300);
ok('손만 흔들면 아직 스탬프 없음', (await st()).stamps === 0);
await p.focus('#chatI'); await p.keyboard.type('안녕하세요 반가워요'); await p.keyboard.press('Enter'); await w(500);
let s = await st(); ok('인사 + 한마디 → 스탬프 없음(미션 아님)', s.stamps === 0, JSON.stringify(s.byDay));
await ev(() => { const a = window.KN_XMAS.api; a.hit('shot'); a.hit('closet'); a.hit('invite'); }); await w(300); s = await st(); ok('뺀 미션(스샷·한 벌·초대)은 세지 않음', s.stamps === 0, JSON.stringify(s.byDay));   // 2026-12-14 대표 [이정표 #1-18]
await ev(() => window.KN_XMAS.api.open('stamp')); await w(200); ok('미션은 5개', await ev(() => document.querySelectorAll('#sheet .xm').length) === 5); await closeS();
await ev(() => window.KN_XMAS.api.hit('collect')); await w(300); s = await st(); ok('아이템 다 모으기 → 스탬프 1', s.stamps === 1 && s.byDay[0].done.includes('collect'), JSON.stringify(s.byDay));
// 같은 날 칭찬쪽지: 미션은 되지만 스탬프는 그대로
await p.goto('about:blank'); await go('?ev=1#go');
await tp(0, 6); ok('트리 앞 버튼', (await actIs(/칭찬쪽지/)) === '칭찬쪽지 달기', await act());
await ev(() => document.getElementById('act').click()); await w(300);
await ev(() => { document.getElementById('xwish').value = '<img src=x onerror=alert(1)>올해는 완성'; }); await clickV('wish'); await w(400);
s = await st(); ok('같은 날 두 번째 미션은 스탬프 없음', s.stamps === 1 && s.byDay[0].done.includes('wish') && s.wishes.length === 1, await toastT());
await actIs(/칭찬쪽지/); await ev(() => document.getElementById('act').click()); await w(300);
ok('칭찬쪽지 하루 한 장', await ev(() => !document.getElementById('xwish')));
ok('쪽지 글은 그대로 글자로만 보임', await ev(() => !document.querySelector('#sheet .xw img')));
await closeS();

// ── 선물박스: 다섯 번 중 두 번(2026-12-14 대표)
const got = [];
for (let i = 0; i < 6; i++) { const bx = await ev(() => { const b = window.KN_XMAS.boxes.find(b => !b.open); return b ? { x: b.x, z: b.z } : null; }); await tp(bx.x, bx.z + 0.6); const a = await actIs(/선물박스/); await ev(() => document.getElementById('act').click()); await w(1300); /* 처음 받은 내 집 장식은 문 앞에 달리는 모습을 본 뒤 창이 뜬다([이정표 #1-19]) */ for (let j = 0; i < 3 && j < 20 && !/획득|하나 더|빈 상자/.test(await title()); j++) await w(300); got.push(a + '/' + (i < 3 ? await title() : await toastT())); await closeS(); await w(150); }
s = await st(); const nItems = Object.values(s.items).reduce((a, n) => a + n, 0);
ok('선물박스 5번 · 당첨 2번', s.box[0].n === 5 && nItems === 2, got.join(' | '));
ok('여섯 번째는 막힘', /5번 다/.test(got[5]), got[5]);

// ── 2일째: 옷장에서 입기는 미션이 아님(2026-12-14 대표 [이정표 #1-18]) → 뜨친 미션으로 스탬프
await nextDay();
await ev(() => document.getElementById('bCloset').click()); await w(400);
await ev(() => { const c = [...document.querySelectorAll('#sheet .cell[data-a="wear"]')].find(c => !c.classList.contains('on')); c.click(); }); await w(400);
s = await st(); ok('옷장에서 내 작품 입기는 스탬프 없음', s.stamps === 1, JSON.stringify(s.byDay[1])); await closeS();
await ev(() => window.KN_XMAS.api.hit('friend', 1)); await w(300); s = await st(); ok('뜨친 → 스탬프 2', s.stamps === 2 && s.byDay[1].done.includes('friend'), JSON.stringify(s.byDay[1]));

// ── 3일째: 런웨이
await nextDay(); await tp(0, 15); ok('런웨이 버튼', /런웨이/.test(await actIs(/런웨이/)), await act());
await ev(() => document.getElementById('act').click()); for (let i = 0; i < 90; i++) { if (await ev(() => !!document.querySelector('#sheet [data-v="post"]'))) break; await w(700); }
s = await st(); ok('런웨이만 걸어서는 스탬프 없음', s.stamps === 2);
await ev(() => document.querySelector('#sheet [data-v="post"]').click()); await w(400); await ev(() => document.querySelector('#sheet [data-v="postok"]').click()); await w(400);
s = await st(); ok('런웨이 표지를 커뮤니티에 → 스탬프 3', s.stamps === 3 && s.byDay[2].done.includes('runway')); await w(1800); await closeS();

// ── 4일째: 함뜨(자리에 앉기 20초)
await nextDay(); await p.goto('about:blank'); await go('?ev=1&in=cafe');
const seat = await ev(() => { const K = window.KN_XMAS, s = K.W.seats.find(s => s.area === 'cafe' && !s.taken && s.kind !== 'bench'); return s ? { x: s.x, z: s.z } : null; });
ok('카페 자리 있음', !!seat); if (seat) { await tp(seat.x, seat.z); const a = await actIs(/앉아/); const s0 = (await st()).stamps; await ev(() => document.getElementById('act').click()); await w(10000); ok('10초에는 아직', (await st()).stamps === s0, a); await w(12500); s = await st(); ok('함뜨 20초 → 스탬프 +1', s.stamps === s0 + 1 && s.byDay[3].done.includes('knit'), JSON.stringify(s.byDay[3])); }

await fresh();
// ── 5일째: 뜨친 → 완주
await p.goto('about:blank'); await go('?ev=1&evday=4&fr=1#go'); await w(300);
ok('이웃 창 열림', !!(await title()), await title());
await ev(() => window.KN_XMAS.api.hit('friend', 1)); await w(500);   // 뜨친 맺기는 서버가 알려 준 날만([이정표 #1-40]) — 시험은 서버 대신 직접
s = await st(); ok('뜨친이 되면 스탬프 5', s.stamps === 5 && s.byDay[4].done.includes('friend')); await w(2200);
s = await st(); ok('완주 선물', s.complete && s.coupons.some(c => c.from === '완주 선물') && /완주/.test(await title()), await title());
ok('완주에는 쿠폰만(친구·미니 트리 없음)', await ev(() => { const K = window.KN_XMAS; return !K.pet.visible && !K.hp.tree.visible && !K.hp.fire.visible; }));
await closeS();
// 뜨친에게 선물 → 답례
await ev(() => { const K = window.KN_XMAS; K.st.items.hat = 2; K.api.open('item'); }); await w(300);
ok('겹친 아이템에 선물 버튼', await clickV('giftPick:hat')); await w(300);
ok('뜨친 목록', await clickV('gift:hat|'), await title()); await w(3000);
s = await st(); ok('선물 1개 줄고 답례 받음', s.items.hat === 1 && /답례|획득|하나 더/.test((await title()) + ' '), JSON.stringify(s.items) + ' ' + await title()); await closeS();
// 쓰기
await ev(() => window.KN_XMAS.api.open('item')); await w(200); await clickV('wear:hat'); await w(300);
ok('산타 모자 쓰면 뜬 모자는 가려짐', await ev(() => { const K = window.KN_XMAS; return K.st.wear.includes('hat') && K.player.hatG.visible === false; })); await closeS();

// ── 크리스마스 타임
await ev(() => window.KN_XMAS.api.open('stamp')); await w(200); await clickV('slot'); for (let i = 0; i < 40 && !(await ev(() => window.KN_XMAS.api.snow() && window.KN_XMAS.santa.group.visible)); i++) await w(400); await w(600);
ok('눈 · 불 · 산타', await ev(() => { const K = window.KN_XMAS; return K.api.snow() && K.W.xOn === 1 && K.api.light() === 1 && K.santa.group.visible && Math.hypot(K.santa.group.position.x, K.santa.group.position.z) > 10; }));
for (let i = 0; i < 30 && !(await ev(() => window.KN_XMAS.sp.g.visible && window.KN_XMAS.api.snow())); i++) await w(400);
const spp = await ev(() => ({ x: window.KN_XMAS.sp.x, z: window.KN_XMAS.sp.z, v: window.KN_XMAS.sp.g.visible })); await tp(spp.x, spp.z + 0.7);
ok('금빛 선물박스', spp.v && /금빛/.test(await actIs(/금빛/)), 'act=' + (await act()) + ' ' + await ev(() => { const K = window.KN_XMAS, T = window.__town, p = K.player.group.position; return JSON.stringify({ v: K.sp.g.visible, sp: [K.sp.x, K.sp.z], p: [p.x, p.z], auto: !!T.S.auto, seat: !!T.S.seat, area: T.S.area, snow: K.api.snow(), bsp: K.st.box[K.st.day], sheet: document.getElementById('sheetWrap').className, actTxt: document.getElementById('act').textContent, xact: String((K.api.act(p) || {}).label) }); })); await ev(() => document.getElementById('act').click()); await w(1300);
ok('금빛 선물: 함께 다니는 친구', await (async () => { const t = await st(); return !!t.pet && t.items[t.pet] === 1; })(), await title()); await closeS();
const sa = await ev(() => { const s = window.KN_XMAS.santa.group.position; return { x: s.x, z: s.z }; }); await tp(sa.x * 0.9, sa.z * 0.9);
ok('산타 버튼', /가위바위보/.test(await actIs(/가위바위보/)), await act()); const res = [];
for (let i = 0; i < 3; i++) { await ev(() => document.getElementById('act').click()); await w(300); await clickV('rps:0'); await w(300); res.push(await title()); await closeS(); await w(200); }
s = await st(); ok('세 판 중 한 번만 이김', res.filter(t => /이겼어요!/.test(t)).length === 1 && s.santa[4].n === 3, res.join(' | '));
await ev(() => document.getElementById('act').click()); await w(300); ok('네 번째 판은 없음', !/가위바위보/.test(await title()), await title());
/* 트리 앞 단체 사진은 뺌(2026-12-14 [이정표 #1-24]) */ await tp(1.5, 6.5); let shot = ''; for (let i = 0; i < 30; i++) { shot = await title(); if (/단체 사진/.test(shot)) break; await w(1000); }
ok('트리 앞 단체 사진이 뜨지 않음', !/단체 사진/.test(shot), shot);
// 쿠폰 쓰기 · 다시 쓰고 싶은지
await ev(() => window.KN_XMAS.api.open('coupon')); await w(200); ok('쿠폰 사용', await clickV('use:0')); await w(200); ok('다시 쓰고 싶은지 묻기', await clickV('again:')); await w(200);
s = await st(); ok('사용·의향 기록', s.coupons[0].used && Object.keys(s.m.again).length === 1, JSON.stringify(s.m.again));
await clickV('stat'); await w(200); ok('운영 기록 창', /운영 기록/.test(await title())); await closeS();
await ev(() => window.KN_XMAS.api.open('info')); await w(200); ok('안내 창', await ev(() => document.querySelectorAll('#sheet .xt tr').length >= 9));
await clickV('slot'); await w(300); ok('크리스마스 타임 끝', await ev(() => !window.KN_XMAS.api.snow() && !window.KN_XMAS.santa.group.visible));

await fresh();
// ── 보충 기간(하루 2개) · 함뜨만 · 끝난 뒤
await p.goto('about:blank'); await go('?ev=reset&evday=5#go');
await ev(() => { const a = window.KN_XMAS.api; a.hit('wish'); a.hit('friend', 1); a.hit('runway'); }); await w(200);
s = await st(); ok('보충 기간: 하루 2개까지', s.stamps === 2, 'stamps=' + s.stamps);
await p.goto('about:blank'); await go('?ev=1&evday=8#go'); await ev(() => window.KN_XMAS.api.hit('wish')); s = await st(); ok('12-29: 함뜨 말고는 스탬프 없음', s.stamps === 2);
await ev(() => window.KN_XMAS.api.hit('knit')); s = await st(); ok('12-29: 함뜨는 스탬프', s.stamps === 3);
await p.goto('about:blank'); await go('?ev=1&evday=11&evtab=stamp#go'); await ev(() => window.KN_XMAS.api.hit('knit')); s = await st();
ok('1-1: 끝난 뒤에는 세지 않음', s.stamps === 3 && /끝났어요/.test(await ev(() => document.querySelector('#sheet .body').textContent)));
await closeS(); await tp(0, 6); await actIs(/칭찬쪽지/); await ev(() => document.getElementById('act').click()); await w(300); ok('끝난 뒤 칭찬쪽지는 읽기만', await ev(() => !document.getElementById('xwish')), await title());

await fresh();
// ── 다른 마을에서는 숨김 · 뜨친 함뜨 방
await p.goto('about:blank'); await go('?ev=reset&reg=seoul');
ok('서울 마을: 버튼·상자 숨김', await ev(() => document.getElementById('bEv').offsetParent === null && window.KN_XMAS.api.light() === 1 && window.KN_XMAS.api.act(window.KN_XMAS.player.group.position) === null));
await ev(() => { try { window.KN_DATE.join('test-xm', '시험'); } catch (e) { window.__de = String(e); } }); for (let i = 0; i < 90 && !((await st()).stamps); i++) await w(500);
s = await st(); ok('뜨친 함뜨 방 20초 → 함뜨 미션', s.stamps === 1 && s.byDay[0].done.includes('knit'), JSON.stringify(s.byDay) + ' ' + (await ev(() => window.__de || '')));

console.log(`\n${pass} pass · ${fail} fail`); console.log(errs.length ? 'ERRORS:\n' + [...new Set(errs)].join('\n') : 'no page errors');
clearInterval(kick); await b.close();
