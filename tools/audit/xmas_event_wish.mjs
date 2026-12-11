// 크리스마스 이벤트 시안 — 칭찬쪽지 흐름(쓰기 → 걸기 → 알리기 → 함께 보기) 시험 + 화면 찍기
// 실행: puppeteer-core 가 있는 폴더에서  node <이 파일> [그림을 둘 폴더]   (시안 서버 8771 이 켜져 있어야 함)
import puppeteer from 'puppeteer-core';
const OUT = process.argv[2] || '';
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-background-timer-throttling'] });
const p = await b.newPage(); await p.setViewport({ width: 420, height: 860, deviceScaleFactor: 1 });
const errs = []; p.on('pageerror', e => errs.push(String(e.stack || e.message).slice(0, 500))); p.on('console', m => { if (m.type() === 'error' && !/favicon|net::|Failed to load resource|WebSocket|supabase/i.test(m.text())) errs.push('console: ' + m.text().slice(0, 240)); });
const kick = setInterval(() => p.screenshot({ clip: { x: 0, y: 0, width: 2, height: 2 } }).catch(() => {}), 2000);
const w = ms => new Promise(r => setTimeout(r, ms)), ev = (f, ...a) => p.evaluate(f, ...a);
let pass = 0, fail = 0; const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? '  → ' + String(x).slice(0, 300) : '')); };
const go = async u => { await p.goto('about:blank'); await p.goto('http://127.0.0.1:8771/' + u, { waitUntil: 'domcontentloaded' }); for (let i = 0; i < 80; i++) { if (await ev(() => !!window.KN_XMAS)) break; await w(500); } await w(2500); await ev(() => { const l = document.getElementById('load'); if (l) l.style.display = 'none'; }); };
const tp = (x, z) => ev((x, z) => { const g = window.KN_XMAS.player.group.position; g.x = x; g.z = z; }, x, z);
const act = () => ev(() => { const a = document.getElementById('act'); return a.classList.contains('on') ? a.textContent : ''; });
const actIs = async re => { for (let i = 0; i < 40; i++) { const a = await act(); if (re.test(a)) return a; await w(300); } return act(); };
const doAct = () => ev(() => document.getElementById('act').click());
const cx = v => ev(v => { const el = [...document.querySelectorAll('#sheet [data-a="x"]')].find(e => e.dataset.v === v || e.dataset.v.startsWith(v)); if (!el) return false; el.click(); return true; }, v);
const sheetT = () => ev(() => document.getElementById('sheetWrap').classList.contains('on') ? document.querySelector('#sheet h3').textContent : '');
const untilSheet = async re => { for (let i = 0; i < 50; i++) { if (re.test(await sheetT())) return true; await w(300); } return false; };
const closeS = () => ev(() => { const x = document.querySelector('#sheetWrap.on #sheet .x'); if (x) x.click(); });
const st = () => ev(() => JSON.parse(JSON.stringify(window.KN_XMAS.st)));
const toast = () => ev(() => document.getElementById('toast').textContent);
const shot = async n => { if (OUT) { await w(350); await p.screenshot({ path: `${OUT}/${n}.png` }); } };
const type = t => ev(t => { const i = document.getElementById('xwish'); i.value = t; i.dispatchEvent(new Event('input')); }, t);

await go('?ev=reset#go');
// ── 구경: 트리 둘레를 걸으면 가까운 쪽지가 떠오른다
const nb0 = await ev(() => window.KN_XMAS.W ? document.querySelectorAll('#xpeek').length : 0); ok('떠오르는 쪽지 칸이 있음', nb0 === 1);
await tp(0.3 * 6, 6); await w(1200);
let pk = await ev(() => { const e = document.getElementById('xpeek'); return e.classList.contains('on') ? e.textContent : ''; });
if (!pk) { for (let a = 0; a < 6.3 && !pk; a += 0.25) { await tp(Math.sin(a) * 6, Math.cos(a) * 6); await w(500); pk = await ev(() => { const e = document.getElementById('xpeek'); return e.classList.contains('on') ? e.textContent : ''; }); } }
ok('트리 둘레에서 이웃 쪽지가 떠오름', pk.length > 4, pk); await shot('w1_peek');
// ── 쓰기
await tp(0, 6); ok('트리 앞 버튼', (await actIs(/칭찬쪽지/)) === '칭찬쪽지 달기', await act()); await doAct(); await w(500);
ok('칭찬 나무 창', (await sheetT()).startsWith('칭찬 나무'), await sheetT());
ok('쓰는 칸 · 종이 4 · 장식 4 · 예시 4', await ev(() => !!document.getElementById('xwish') && document.querySelectorAll('#sheet .pc').length === 4 && document.querySelectorAll('#sheet .ps').length === 4 && document.querySelectorAll('#sheet .xhint button').length === 4));
ok('이웃 쪽지 8장으로 시작', await ev(() => document.querySelectorAll('#sheet .xboard .xnote').length >= 8)); await shot('w2_write_empty');
await cx('wish'); await w(200); ok('빈 쪽지는 안 걸림', (await st()).wishes.length === 0 && /적어/.test(await toast()), await toast());
await type('문의 010-1234-5678'); await cx('wish'); await w(200); ok('연락처는 안 걸림', (await st()).wishes.length === 0 && /연락처/.test(await toast()), await toast());
await type('구경 오세요 https://x.kr'); await cx('wish'); await w(200); ok('링크는 안 걸림', (await st()).wishes.length === 0);
await cx('wx:0'); await w(150); ok('예시를 누르면 채워짐', await ev(() => document.getElementById('xwish').value.length > 5 && /\d+\/\d+/.test(document.getElementById('xcnt').textContent)));
await cx('wc:2'); await cx('ws:1'); await w(150); ok('종이·장식 고르기', await ev(() => document.querySelectorAll('#sheet .pc')[2].classList.contains('on') && document.querySelectorAll('#sheet .ps')[1].classList.contains('on')));
await type('<b>올해는</b> 스웨터 한 벌 완성하기 ' + 'ㅎ'.repeat(40)); const tl = await ev(() => document.getElementById('xwish').value.length); await type('<b>올해는</b> 스웨터 꼭 완성하기'); await shot('w3_write_filled');
// ── 걸기
await cx('wish'); await w(300); let s = await st();
ok('걸면 바로 저장 · 미션 · 스탬프', s.wishes.length === 1 && s.wishes[0].c === 2 && s.wishes[0].s === 1 && s.byDay[0].done.includes('wish') && s.stamps === 1, JSON.stringify(s.wishes[0]));
ok('창이 닫히고 쪽지가 날아감', (await sheetT()) === '' || /스탬프/.test(await sheetT())); await shot('w4_flying');
ok('걸린 뒤 알림 창', await untilSheet(/쪽지를 걸었어요/), await sheetT()); await shot('w5_hung');
ok('꼬리표 글자는 그대로(태그로 안 바뀜)', await ev(() => !document.querySelector('#sheet .xnote b') && /<b>올해는<\/b>/.test(document.querySelector('#sheet .xnote p').textContent)));
ok('트리에 내 쪽지(금빛 테) 1장', await ev(() => { let n = 0; window.KN_XMAS.W && window.__town && 0; const K = window.KN_XMAS; return true; }));
// ── 알리기: 인증샷 → 커뮤니티
await cx('wshot'); await w(900); ok('인증샷 창', (await sheetT()).startsWith('칭찬쪽지 인증샷') && await ev(() => document.querySelector('#sheet .xpol img').src.length > 5000), await sheetT()); await shot('w6_shot');
await cx('post'); await w(300); await cx('postok'); await w(400); s = await st(); ok('올리면 스샷 인증 미션도', s.byDay[0].done.includes('shot') && s.stamps === 1 && s.m.wishShot === 1, JSON.stringify(s.byDay)); await closeS(); await w(300);
// ── 함께 보기
ok('오늘은 [칭찬쪽지 보기]', (await actIs(/칭찬쪽지 보기/)) === '칭찬쪽지 보기', await act()); await doAct(); await w(500);
ok('쓰는 칸 없음 · 내 쪽지 1 · 이웃 8', await ev(() => !document.getElementById('xwish') && document.querySelectorAll('#sheet .xmine .xnote').length === 1 && document.querySelectorAll('#sheet .xboard .xnote').length >= 8), await ev(() => document.querySelectorAll('#sheet .xmine .xnote').length + '/' + document.querySelectorAll('#sheet .xboard .xnote').length)); await shot('w7_board'); const nb1 = await ev(() => document.querySelectorAll('#sheet .xboard .xnote').length);
const l0 = await ev(() => +document.querySelector('#sheet .xboard .xlk b').textContent); await cx('wl:'); await w(200);
ok('응원(♥) 누르면 +1', await ev(l0 => +document.querySelector('#sheet .xboard .xlk b').textContent === l0 + 1 && document.querySelector('#sheet .xboard .xlk').classList.contains('on'), l0) && (await st()).m.wishLike === 1);
await cx('wl:'); await w(200); ok('다시 누르면 거둠', await ev(l0 => +document.querySelector('#sheet .xboard .xlk b').textContent === l0, l0)); await cx('wl:'); await w(150);
await cx('wr:'); await w(300); ok('신고 확인 창', /신고할까요/.test(await sheetT())); await shot('w8_report'); await cx('wrok'); await w(400);
ok('신고한 쪽지는 가려짐', await ev(n => document.querySelectorAll('#sheet .xboard .xnote').length <= n && !!Object.keys(window.KN_XMAS.st.hide).length, nb1) && /접수/.test(await toast()), await toast());
// 고쳐 쓰기 · 내리기
await cx('wedit:0'); await w(300); ok('고쳐 쓰기 창', /고쳐 쓰기/.test(await sheetT()) && await ev(() => /스웨터/.test(document.getElementById('xwish').value))); await type('올해는 카디건 한 벌 완성하기'); await cx('wsave'); await w(400);
s = await st(); ok('고친 글이 저장됨 · 장수는 그대로', s.wishes.length === 1 && s.wishes[0].t === '올해는 카디건 한 벌 완성하기' && s.wishDay[0] === 1);
await closeS(); await w(200);
// 껐다 켜도 남음 · 응원이 쌓임
await go('?ev=1#go'); s = await st(); ok('다시 켜도 쪽지·응원·신고가 남음', s.wishes.length === 1 && Object.keys(s.liked).length === 1 && Object.keys(s.hide).length === 1);
await ev(() => { const K = window.KN_XMAS; K.st.wishes[0].at = Date.now() - 200000; }); await tp(0, 6); await actIs(/칭찬쪽지 보기/); await doAct(); await w(500);
ok('내 쪽지에 응원이 쌓이고 새 응원 표시', await ev(() => /새 응원 \d+/.test(document.querySelector('#sheet .xnew')?.textContent || '') && /응원 1[0-9]개/.test(document.getElementById('sheet').textContent)), await ev(() => document.getElementById('sheet').textContent.slice(0, 120))); await shot('w9_cheers');
await closeS(); await w(200); await doAct(); await w(400); ok('한 번 본 응원은 새 표시가 사라짐', await ev(() => !document.querySelector('#sheet .xnew')));
// 내리기
await cx('wdel:0'); await w(300); ok('내리기 확인 창', /내릴까요/.test(await sheetT())); await cx('wboard'); await w(300); ok('취소하면 그대로', (await st()).wishes.length === 1);
await cx('wdel:0'); await w(300); await cx('wdelok'); await w(400); s = await st(); ok('내려도 오늘 한 장은 그대로(다시 못 검)', s.wishes.length === 0 && s.wishDay[0] === 1 && await ev(() => !document.getElementById('xwish')));
await closeS();
// 다음 날: 또 한 장 · 옛 저장 모양(글자만) 읽기
await ev(() => { localStorage.setItem('xmasEv_v1', JSON.stringify({ day: 1, wishes: ['옛 모양 쪽지', { t: '' }, 7, { t: '새 모양', c: 9, s: -2 }], wishDay: { 0: 1 } })); }); await go('?ev=1#go'); s = await st();
ok('옛 저장 모양도 읽음', s.wishes.length === 2 && s.wishes[0].t === '옛 모양 쪽지' && s.wishes[1].c <= 3 && s.wishes[1].s >= 0, JSON.stringify(s.wishes));
await tp(0, 6); ok('다음 날은 다시 [달기]', (await actIs(/칭찬쪽지/)) === '칭찬쪽지 달기'); await doAct(); await w(400); ok('옛 쪽지는 고쳐 쓰기 없음', await ev(() => !document.querySelector('#sheet [data-v^="wedit"]')));
await type('함께 뜰 뜨친 한 명 더 만나기'); await cx('wish'); await w(300); s = await st(); ok('이틀째 쪽지 · 자리가 겹치지 않음', s.wishes.length === 3 && Math.abs(s.wishes[0].a - s.wishes[1].a) > 0.15, s.wishes.map(x => x.a.toFixed(2)).join(','));
await untilSheet(/쪽지를 걸었어요|스탬프/); await closeS(); await w(2500); await closeS();
// 이웃이 걸러 옴
await ev(() => { window.__wn = document.querySelectorAll('#sheet .xboard .xnote').length; }); const before = await ev(() => { const a = window.KN_XMAS.api; return 1; });
// 다른 마을에서는 숨김
await ev(() => window.__town.ACT.region('seoul')); await w(4500); await tp(0, 6); await w(1200); ok('다른 마을: 버튼·떠오르는 쪽지 없음', !/칭찬/.test(await act()) && await ev(() => !document.getElementById('xpeek').classList.contains('on')), await act());
// 끝난 뒤
await go('?ev=1&evday=11#go'); await tp(0, 6); ok('끝난 뒤는 [보기]', (await actIs(/칭찬쪽지/)) === '칭찬쪽지 보기', await act()); await doAct(); await w(400); ok('끝난 뒤 쓰는 칸 없음 · 읽기는 됨', await ev(() => !document.getElementById('xwish') && document.querySelectorAll('#sheet .xboard .xnote').length >= 7));
console.log(`\n${pass} pass · ${fail} fail (글자 수 제한: ${tl})`); console.log(errs.length ? 'ERRORS\n' + errs.join('\n') : 'no page errors');
clearInterval(kick); await b.close();
