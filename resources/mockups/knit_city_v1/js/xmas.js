// 뜨개마을 오픈 기념 크리스마스 이벤트 — 시안(2026-12-11, 기획안 '뜨개마을 크리스마스 이벤트 기획안' 그대로)
// 스탬프 5개 · 선물박스 줍줍 · 칭찬쪽지 · 지정시간 이벤트(눈·불·스페셜 박스·산타 게임) · 쿠폰 · 완주 보상
// 시안이라 모두 이 기기(localStorage)에만 적는다 — 서버 저장·추첨·푸시·실제 지급은 없다.
// 켜는 법: 시안 서버(8771)에서는 늘 켜짐, 내 컴퓨터(localhost)에서는 주소에 ?ev=1.
// 앱 마을(docs/town)에서는 내부 테스터에게만(2026-12-13 대표 — 앱이 넘겨 준 KN_TOWN_ME.ev, 서버 town_gate 의 tester). 값이 확정되기 전에는 일반 회원에게 켜지 않는다.
import * as THREE from 'three';
import * as FX from './xmas_fx.js';

// ───────── 임의로 정한 값(기획안에 '확정 필요'였거나 적혀 있지 않던 것) — 바꾸려면 여기만
export const CFG = {
  days: ['12월 21일(월)', '12월 22일(화)', '12월 23일(수)', '12월 24일(목)', '12월 25일(금)', '12월 26일(토)', '12월 27일(일)', '12월 28일(월)', '12월 29일(화)', '12월 30일(수)', '12월 31일(목)', '1월 1일(금)'],
  mainDays: 5,            // 본 행사 12-21~25
  makeupDays: 0,          // 보충 기간은 없다(2026-12-16 대표 — 12-21~25 본 행사만. 되살리지 말 것)
  makeupPerDay: 2,        // 보충 기간에는 하루 스탬프 2개까지
  knitUntilDay: 4,        // 함뜨만 인정하던 연장도 없다(12-25 밤 12시에 추첨)
  announce: '12월 25일 밤 12시', ship: '1월 초', couponUntil: '1월 2일',   // 추첨·발표는 12-25 밤 12시 서버가 한 번(schema 232) — 큰 트리 앞에서 산타가 발표
  wishPerDay: 1,          // 칭찬쪽지는 하루 한 장
  greetNear: 5, greetSec: 90,   // 인사 나누기: 5m 안 이웃에게 손을 흔들고 90초 안에 한마디
  slots: Array.from({ length: 24 }, (_, h) => [h, 0]), slotMin: 10, pushBefore: 10,     // 지정시간: 이벤트 기간 매 정각부터 10분씩(2026-12-14 대표 [이정표 #1-25] "언제까지 기다리게 할 수 없으니까" · [이정표 #1-35] "출현이 5분 인것은 너무 짧다. 10분으로 늘리자." — 하루 2번·30분으로 되돌리지 말 것). 산타·눈·트리 불빛·금빛 선물박스 모두 이 10분. 휴대폰 알림은 보내지 않고 마을 안 띠로만(soonMin 분 전)
  soonMin: 2,
  stampNeed: 5, boxTries: 7, boxWins: 3, santaTries: 3,        // 선물박스는 하루 7번 열고 그중 3번 당첨(2026-12-16 대표 — 다섯 가지가 이틀째에 모이게: 하루에는 못 끝나고 다음 날 다시 와야 함. 그 전 5번·2번 [이정표 #1-14]) · 산타 게임은 하루 3번 중 1번(기획안)
  boxOnMap: 11,           // 마을에 놓이는 선물박스 수(날마다 자리가 바뀜 · 2026-12-16 대표 '박스 갯수를 늘리고' 8 → 11)
  newItemRate: 1,         // 당첨되면 아직 없는 아이템부터(2026-12-16 대표 — 이틀이면 다섯 가지가 꼭 모이게. 다 모은 뒤에는 아무거나 → 뜨친에게 선물)
  knitSec: 600,           // 함뜨 미션: 자리에 앉아 10분(2026-12-14 대표 [이정표 #1-18])
  demoKnitSec: 20,        // 시안에서 확인할 때는 20초
  wishMax: 40, shotRadius: 10, shotAfter: 600, demoShotAfter: 25, demoSlotSec: 120, // 트리 앞 사진 값은 쓰지 않음(아래 [이정표 #1-24])
};
// 선물 배치(2026-12-14 대표 [이정표 #1-26] — "의복이 겹치는 것 같아서"): 일반 선물박스 = 캐릭터 꾸미기 5가지(산타 망토 포함) · 산타 가위바위보를 이기면 = 집 꾸미기 4가지(미니 트리 포함, 아직 없는 것부터) ·
// 금빛 선물박스 = 함께 다니는 친구 3(아기 루돌프 · 아기 강아지 · 아기 양 — 아직 없는 친구부터, 데리고 다니는 것은 한 번에 하나) · 완주 선물은 레벨업쿠션 1만원 할인 1장뿐(2026-12-16 대표 [이정표 #1-49] — 함뜨 30분 연장 쿠폰에서 바꿈, 할인 링크는 1월 4일 발표 때 지기 채팅으로). 옷을 산타·금빛 상자로 되돌리지 말 것
const ITEMS = [
  { id: 'hat', name: '산타 모자', kind: 'wear', c: '#C8362B' }, { id: 'band', name: '루돌프 머리띠', kind: 'wear', c: '#8A5A3A' },
  { id: 'beard', name: '산타 수염', kind: 'wear', c: '#F4F4F0' }, { id: 'mitt', name: '빨간 장갑', kind: 'wear', c: '#C8362B' },
  { id: 'cape', name: '산타 망토', kind: 'wear', c: '#A82A22' },
  { id: 'garland', name: '가랜드', kind: 'room', c: '#3E6B48' }, { id: 'bulbs', name: '줄 전구', kind: 'room', c: '#F6D58A' },
  { id: 'fire', name: '벽난로', kind: 'room', c: '#9A4A38' }, { id: 'tree', name: '미니 트리', kind: 'room', c: '#3E6B48' },
  { id: 'rudolph', name: '아기 루돌프', kind: 'pet', c: '#B9814C', special: true }, { id: 'puppy', name: '아기 강아지', kind: 'pet', c: '#C98A55', special: true },
  { id: 'lamb', name: '아기 양', kind: 'pet', c: '#FBF8F1', special: true },
];
const IT = Object.fromEntries(ITEMS.map(i => [i.id, i])), NORMAL = ITEMS.filter(i => i.kind === 'wear'), DECO = ITEMS.filter(i => i.kind === 'room'), PETS = ITEMS.filter(i => i.kind === 'pet');
const GROUPS = [['wear', '선물박스 · 캐릭터 꾸미기'], ['room', '산타 가위바위보 · 집 꾸미기'], ['pet', '금빛 선물박스 · 함께 다니는 친구']];
// 미션에서 '인사 나누기'는 뺌(2026-12-14 대표 [이정표 #1-13] — 다시 넣지 말 것). 옛 기록의 greet 는 fix 가 걸러 냄
// 스샷 인증 · 내 작품 한 벌 골라 입기 · 친구 초대하기도 뺌(2026-12-14 대표 [이정표 #1-18] — 다시 넣지 말 것). 옛 기록의 shot·closet·invite 도 fix 가 걸러 냄. 옷장 열기와 런웨이의 '내 작품을 입고' 조건은 그대로
const MISSIONS = [
  ['friend', '뜨친 맺기', '12월 21일부터 새로 맺은 뜨친이면 돼요. 마을 안이든 앱 어디서든 상관없고, 상대가 받은 날로 쳐요.'],   // 서버가 확인(2026-12-14 대표 [이정표 #1-40] — 앱 어디서 맺어도, 기존 뜨친은 빼고, schema 228)
  ['wish', '트리에 칭찬쪽지', '큰 트리 앞에서 [칭찬쪽지 달기]'],
  ['runway', '런웨이', '내 작품을 입고 [런웨이 걷기] → 찍힌 표지를 [커뮤니티에 올리기]'],
  ['knit', '온라인 함뜨', '카페·공방 자리나 뜨친과의 함뜨 방에서 10분 함께 뜨기'],
  ['collect', '선물박스', `선물박스에서 ${NORMAL.length}가지 모두 모으기`],
];
const COUPON = { knit30: ['함뜨 30분 연장', '온라인 함뜨 하루 30분에 30분을 더해요'], cushion: ['레벨업쿠션 1만원 할인', '12월 25일 밤 12시 발표 때 지기 채팅으로 할인 링크를 보내 드려요'] };   // 완주 선물(2026-12-16 대표 [이정표 #1-49]) — 가격은 적지 않는다. knit30 은 옛 시험 기록용   // 벽난로 쿠폰은 없앰 — 벽난로는 산타 게임의 집 꾸미기로([이정표 #1-26])
const DAYS_KO = { main: '12.21(월)~25(금)', makeup: '12.26(토)~28(월)', knit: '~12.31(목)' };
const PRIZES = [['완주한 분 중', '추첨 2명', '대바늘 세트'], ['완주한 분 중', '추첨 3명', '레벨업 쿠션'], ['완주한 분 중', '추첨 10명', '실 구매 5천원 이용권'], ['완주한 분 모두', '전원', '레벨업쿠션 1만원 할인']];
const WISHES = [['솜사탕', '첫 스웨터를 끝까지 뜬 나, 정말 장해'], ['모과', '풀고 또 풀어도 포기 안 한 나 칭찬해'], ['보리차', '올해 뜨친을 사귄 용기에 박수'], ['달무리', '아픈 손목 달래 가며 여기까지 왔어'], ['콩떡', '문어발 하나를 드디어 끝냈다, 잘했어'], ['도토리', '엄마 목도리 선물한 나, 기특해'], ['유자', '코 빠뜨려도 웃어넘긴 나 멋져'], ['호두', '바쁜 중에도 매일 몇 단씩 뜬 나'], ['단풍', '처음 배운 꽈배기, 해냈다'], ['모카', '서랍 속 실을 세 볼이나 썼어, 대단해'], ['하루', '도안 없이 모자 하나 완성한 나'], ['여름', '서툴러도 올해 뜨개를 시작한 나 칭찬해'], ['구름', '올 한 해 손이 참 부지런했어, 수고했어']];
const esc = s => String(s).replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c]));
const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, ...o });
const mesh = (geo, mat, par, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; par.add(m); return m; };

export function initXmas(C) {
  const q = new URLSearchParams(location.search);
  let appEv = false; try { appEv = !!(window.parent !== window && window.parent.KN_TOWN_ME && window.parent.KN_TOWN_ME.ev); } catch (e) {}
  if (!(appEv || location.port === '8771' || (q.has('ev') && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)))) return null;
  const { scene, W, S, player, people, ACT, sheet, closeSheet, toast, place, log, burst } = C;
  const KEY = 'xmasEv_v1', blank = () => ({ day: 0, stamps: 0, done: {}, byDay: {}, items: {}, wear: [], coupons: [], wishes: [], wishDay: {}, liked: {}, hide: {}, box: {}, santa: {}, gave: {}, pet: '', complete: false, at: 0, m: { visit: 1, mission: {}, boxOpen: 0, boxWin: 0, santaPlay: 0, santaWin: 0, got: {}, used: {}, again: {}, shotIn: 0, slot: 0, wishLike: 0, wishShot: 0, welcome: 0 } });
  // 저장된 값이 깨졌거나 옛 모양이어도 이벤트가 멈추지 않게, 읽을 때 한 번 바로잡는다
  const fix = raw => { const b = blank(), o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}, obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}), int = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(+v) || 0)), arr = v => (Array.isArray(v) ? v : []);
    b.day = int(o.day, 0, CFG.days.length - 1); b.complete = !!o.complete;
    for (const [k, v] of Object.entries(obj(o.items))) if (IT[k] && int(v, 0, 99) > 0) b.items[k] = int(v, 0, 99);
    for (const [k, v] of Object.entries(obj(o.byDay))) { const d = obj(v); b.byDay[k] = { got: int(d.got, 0, CFG.stampNeed), done: arr(d.done).filter(i => MISSIONS.some(m => m[0] === i)) }; }
    { const seen = new Set(); for (const k of Object.keys(b.byDay).sort((x, y) => x - y)) { const d = b.byDay[k]; let g = 0; for (const i of d.done) if (!seen.has(i)) { seen.add(i); g++; } d.got = g; } b.stamps = Math.min(CFG.stampNeed, seen.size); }   // 스탬프 = 한 번이라도 해 본 미션 가짓수(옛 '하루 하나' 기록도 이 기준으로 다시 셈)
    if (b.stamps < CFG.stampNeed) b.complete = false;
    for (const [k, v] of Object.entries(obj(o.box))) { const d = obj(v); b.box[k] = { n: int(d.n, 0, CFG.boxTries), win: [...new Set((Array.isArray(d.win) ? d.win : [d.win]).map(v => int(v, 0, CFG.boxTries - 1)))].slice(0, CFG.boxWins), opened: arr(d.opened).map(Number).filter(Number.isFinite).slice(0, CFG.boxTries), sp: !!d.sp }; }
    for (const [k, v] of Object.entries(obj(o.santa))) { const d = obj(v); b.santa[k] = { n: int(d.n, 0, CFG.santaTries), win: int(d.win, 0, CFG.santaTries - 1) }; }
    b.done = obj(o.done); b.wishDay = obj(o.wishDay); b.gave = obj(o.gave); if (typeof o.pd === 'string') b.pd = o.pd.slice(0, 10);
    if (b.complete && !b.items.rudolph && !('pet' in o)) { b.items.rudolph = 1; b.items.tree = b.items.tree || 1; b.pet = 'rudolph'; }   // 옛 배치(완주 선물이 루돌프·트리)로 받은 분은 그대로 둔다
    if (arr(o.coupons).some(c => c && c.k === 'deco')) b.items.fire = b.items.fire || 1;   // 옛 벽난로 쿠폰은 벽난로로 바꿔 준다
    if (typeof o.pet === 'string' && IT[o.pet] && IT[o.pet].kind === 'pet' && b.items[o.pet]) b.pet = o.pet;
    b.wear = [...new Set(arr(o.wear))].filter(k => IT[k] && IT[k].kind === 'wear' && b.items[k]); b.coupons = arr(o.coupons).filter(c => c && COUPON[c.k]).map(c => ({ k: c.k, from: String(c.from || ''), day: int(c.day, 0, 99), used: !!c.used }));
    b.wishes = arr(o.wishes).map(w => (typeof w === 'string' ? { t: w } : w)).filter(w => w && typeof w.t === 'string' && w.t.trim()).map(w => ({ t: w.t.slice(0, CFG.wishMax), c: int(w.c, 0, 3), s: int(w.s, 0, 3), day: int(w.day, 0, CFG.days.length - 1), at: +w.at > 0 ? +w.at : Date.now(), a: Number.isFinite(+w.a) ? +w.a : 0.3, seen: int(w.seen, 0, 99) })).slice(0, 30); b.liked = obj(o.liked); b.hide = obj(o.hide);
    b.at = +o.at > 0 ? Math.floor(+o.at) : 0;
    const m = obj(o.m); for (const k of Object.keys(b.m)) b.m[k] = typeof b.m[k] === 'number' ? int(m[k], 0, 1e9) : obj(m[k]); if (m.gift) b.m.gift = int(m.gift, 0, 1e9); return b; };
  let st; try { st = fix(JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { st = blank(); }
  let evQuiet = false, evOnSave = null;   // 서버 것으로 바꿀 때는 조용히(고친 때를 새로 찍지 않고, 다시 올리지도 않음)
  const save = () => { if (!evQuiet) st.at = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* 저장이 막힌 브라우저 */ } if (typeof panel === 'function') try { panel(); } catch (e) { /* 아직 화면이 준비되기 전 */ } if (evOnSave && !evQuiet) try { evOnSave(); } catch (e) { /* 서버 연결 전 */ } };
  // 행동 로그([이정표 #1-28] 2026-12-14 대표 "로그 기록을 자세히 남겨" — 어떤 부분이 좋았는지 보려고). 앱에서만 쌓고, 묶어서 서버로(아래 '서버에 기록 두기'). 쪽지 글 같은 회원이 쓴 글은 넣지 않는다
  const LOGQ = 'xmasEvLog_v1'; let evQ = []; try { evQ = JSON.parse(localStorage.getItem(LOGQ) || '[]'); if (!Array.isArray(evQ)) evQ = []; } catch (e) { evQ = []; }
  let evHook = null; const evLog = (k, v) => { if (!appEv) return; evQ.push({ k, v: v || {}, t: Date.now(), d: st.day }); if (evQ.length > 300) evQ.splice(0, evQ.length - 300); try { localStorage.setItem(LOGQ, JSON.stringify(evQ)); } catch (e) { /* 저장이 막힌 브라우저 */ } if (evHook) evHook(evQ.length); };
  // 이벤트 날(0 = 12월 21일, 한국 시간). 12-21 전에는 null — 그때까지는 시안처럼 [다음 날로]로 넘김
  const liveDay = () => { if (!appEv) return null; const k = new Date(Date.now() + 9 * 3600e3), d = Math.round((Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate()) - Date.UTC(2026, 11, 21)) / 864e5); return d >= 0 ? Math.min(CFG.days.length - 1, d) : null; };
  if (q.get('ev') === 'reset') st = blank();
  if (q.get('evday')) st.day = Math.max(0, Math.min(CFG.days.length - 1, +q.get('evday')));
  st.m.visit++; save(); evLog('visit', {});
  const knitSec = (appEv || q.has('real')) ? CFG.knitSec : CFG.demoKnitSec;   /* 앱에서는 항상 10분(2026-12-17 대표 — 시안의 20초가 앱에도 쓰이고 있었음) */
  const GIFT = !appEv;   /* [뜨친에게 선물]은 꾸민 이웃에게 가는 시안 장치라 앱에서는 감춘다(2026-12-17 대표 — 실제로 보내는 장치를 만들기 전에는 되살리지 말 것) */
  let soonK = -1, slot = null;   // 지정시간 이벤트가 열려 있으면 { t, shot, special }
  let city = false, tab = 'stamp';

  // ───────── 화면(버튼 · 띠)
  const css = document.createElement('style'); css.textContent = `
#bEv{position:relative}#bEv .n{display:grid;background:#C8362B}#bEv .n:empty{display:none}
#xban{position:fixed;left:50%;top:calc(max(14px,max(env(safe-area-inset-top),var(--kst,0px))) + 58px);transform:translate(-50%,-30px);background:#C8362B;color:#fff;border-radius:99px;padding:9px 18px;font-weight:800;font-size:13.5px;box-shadow:0 6px 18px rgba(120,20,10,.35);opacity:0;transition:.35s;pointer-events:none;z-index:45;white-space:nowrap;max-width:92vw;overflow:hidden;text-overflow:ellipsis}
#xban.on{opacity:1;transform:translate(-50%,0)}#xban b{font-size:17px;margin-left:6px}
#xflash{position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:46;transition:opacity .5s}#xflash.on{opacity:.9;transition:none}
.xst{display:flex;gap:8px;justify-content:center;margin:4px 0 12px}.xst i{width:54px;height:54px;border-radius:50%;border:3px dashed #C9B8B0;display:grid;place-items:center;font-weight:800;font-size:13px;font-style:normal;color:#B9A9A0;background:#fff}
.xst i.ok{border:3px solid #C8362B;background:#C8362B;color:#fff;transform:rotate(-8deg);box-shadow:0 4px 0 rgba(120,20,10,.2)}
.xm{display:flex;gap:10px;align-items:center;background:#fff;border-radius:16px;padding:10px 12px;margin-bottom:7px}.xm i{flex:none;width:26px;height:26px;border-radius:50%;background:#E9E4DA;display:grid;place-items:center;font-style:normal;font-weight:800;font-size:13px;color:#fff}
.xm.ok i{background:#3E6B48}.xm b{display:block;font-size:14px}.xm small{display:block;font-size:11.5px;color:#55604F;margin-top:1px;line-height:1.4}.xm .btn{margin-left:auto;height:34px;font-size:12px;flex:none}
.xg{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.xc{background:#fff;border-radius:16px;padding:10px 6px;text-align:center;position:relative}.xc.no{opacity:.45}
.xc u{display:block;width:46px;height:46px;border-radius:50%;margin:0 auto 6px;border:4px solid #fff;box-shadow:0 0 0 2px #E9E4DA}.xc b{display:block;font-size:12px}.xc small{display:block;font-size:11px;color:#55604F}
.xc em{position:absolute;right:6px;top:6px;background:#22362A;color:#fff;border-radius:9px;font-weight:800;font-size:11px;font-style:normal;padding:1px 6px}.xc .btn{height:30px;font-size:11.5px;margin-top:6px;padding:0 8px;box-shadow:none}
.xt{width:100%;border-collapse:collapse;font-size:12.5px;background:#fff;border-radius:14px;overflow:hidden}.xt td{padding:8px 9px;border-bottom:1px solid #F0ECE4;vertical-align:top}.xt td:first-child{font-weight:800;white-space:nowrap}.xt.p3 td:nth-child(2){white-space:nowrap;color:#55604F}
.xh{font-weight:800;font-size:13px;color:#22362A;margin:14px 2px 6px}.xrps{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:10px 0}.xrps .btn{height:74px;font-size:17px}
.xw{background:#fff;border-radius:14px;padding:9px 12px;margin-bottom:6px;font-size:13.5px}.xw small{display:block;color:#55604F;font-size:11px;margin-top:2px}.xw.me{background:#FFF3C4}
#xwish{width:100%;height:46px;border-radius:14px;border:2px solid #DDE8D6;padding:0 12px;font-weight:700;font-size:14px;box-sizing:border-box;margin-bottom:8px}
.xgift{display:flex;gap:10px;align-items:center;background:#FFF3C4;border-radius:16px;padding:10px 12px;margin:0 0 10px}.xgift u{text-decoration:none;font-size:26px;flex:none}.xgift b{display:block;font-size:14px}.xgift small{display:block;font-size:11.5px;color:#55604F;margin-top:1px;line-height:1.4}.xgift.ok{background:#DDE8D6}.xi .tl.one{grid-template-columns:1fr}
#xdraw{position:fixed;inset:0;z-index:51;display:none;align-items:flex-end;justify-content:center;background:linear-gradient(rgba(8,14,30,.2),rgba(8,14,30,.74));padding:14px;box-sizing:border-box;word-break:keep-all;zoom:var(--z,1)}#xdraw.on{display:flex}
#xdraw .pan{width:100%;max-width:392px;max-height:88%;overflow:auto;background:rgba(20,32,52,.93);color:#fff;border-radius:22px;padding:16px 14px 14px;box-sizing:border-box;text-align:center;border:2px solid #E9B93B;margin-bottom:max(env(safe-area-inset-bottom),var(--ksb,0px))}
#xdraw .hd b{display:block;font-size:18px;color:#FFE27A}#xdraw .hd small{display:block;font-size:12px;opacity:.8;margin-top:2px}#xdraw .sb{display:flex;align-items:center;gap:8px;justify-content:center;margin:12px 0 8px;font-weight:800;font-size:14px}#xdraw .sb i{font-style:normal;font-size:30px}
#xdraw .cd{background:#fff;color:#22362A;border-radius:16px;padding:12px 10px;min-height:118px}#xdraw .cd small{display:block;font-size:12px;font-weight:800;color:#C8362B}#xdraw .cd>b{display:block;font-size:20px;margin:2px 0 8px}
#xdraw .nm,#xdraw .dt p{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin:0}#xdraw .nm span,#xdraw .dt span{background:#FFF3C4;border-radius:99px;padding:5px 12px;font-weight:800;font-size:13.5px;color:#22362A;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;box-sizing:border-box}#xdraw .nm span{animation:xpop .5s cubic-bezier(.2,1.7,.4,1) both}
#xdraw .dt{background:rgba(255,255,255,.09);border-radius:14px;padding:10px;margin-top:8px}#xdraw .dt h5{margin:0 0 7px;font-size:13.5px;color:#FFE27A}#xdraw .dt em{font-style:normal;font-size:12px;opacity:.7}
#xdraw .mine{background:#E9B93B;color:#22362A;border-radius:14px;padding:10px;margin-top:10px;font-size:14px}#xdraw .mine small{display:block;font-size:12px;margin-top:2px}#xdraw .ft{font-size:12px;opacity:.8;margin:10px 0}#xdraw .btn{width:100%}
.xdemo{margin-top:14px;padding:10px;border-radius:14px;border:2px dashed #C9B8B0}.xdemo p{margin:0 0 8px;font-size:11.5px;color:#55604F}.xdemo div{display:flex;gap:6px;flex-wrap:wrap}.xdemo .btn{height:34px;font-size:12px;box-shadow:none}`;
  css.textContent += FX.CSS + `
body.xmison #walk{display:none}#xmis{display:none;position:absolute;left:12px;top:calc(max(12px,max(env(safe-area-inset-top),var(--kst,0px))) + 104px);width:206px;background:rgba(255,255,255,.95);border-radius:18px;box-shadow:var(--sh);padding:10px 12px 8px;font-size:12.5px;border:2px solid #C8362B}
body.xmison #xmis{display:block}body.athome #xmis,body.atcafe #xmis{display:none}
#xmis h4{margin:0;font-size:14.500px;display:flex;justify-content:space-between;align-items:center;cursor:pointer;color:#C8362B}#xmis h4 span{display:flex;gap:3px}#xmis h4 span i{width:11px;height:11px;border-radius:50%;border:2px solid #E3B9B4;box-sizing:border-box}#xmis h4 span i.ok{background:#C8362B;border-color:#C8362B}
#xmis p{margin:3px 0 0;font-size:11.500px;font-weight:700;color:#55604F}#xmis ul{list-style:none;margin:7px 0 0;padding:0;display:grid;gap:2px}
#xmis li{display:flex;gap:7px;align-items:center;color:#22362A;font-weight:600;cursor:pointer;min-height:26px}#xmis li i{width:16px;height:16px;border-radius:50%;border:2px solid #B9C4B4;flex:none;box-sizing:border-box}
#xmis li.ok{color:#3E6B48;font-weight:800}#xmis li.ok i{background:#3E6B48;border-color:#3E6B48;box-shadow:inset 0 0 0 2px #fff}
#xmis button{display:block;width:100%;margin-top:5px;border:0;border-top:1px solid #EEE6DA;background:none;padding:7px 0 1px;font-weight:700;font-size:11.500px;color:#55604F;text-align:left;font-family:inherit}
#xmis.fold ul,#xmis.fold button{display:none}#xmis.done{border-color:#3E6B48}#xmis.done h4{color:#3E6B48}#xmis.done h4 span i.ok{background:#3E6B48;border-color:#3E6B48}
@media(max-width:640px){#xmis{font-size:12px}}
/* 첫 입장 안내 창(2026-12-16 대표 "앱에 넣어" [이정표 #1-48] — 시안 resources/mockups/xmas_welcome_v1 A안 네 장) */
#xwel{position:fixed;inset:0;z-index:52;word-break:keep-all;zoom:var(--z,1);display:none;align-items:center;justify-content:center;background:rgba(10,20,30,.45);padding:20px 14px;box-sizing:border-box}#xwel.on{display:flex}
#xwel .pop{width:100%;max-width:392px;max-height:100%;overflow:auto;background:#F3F1EA;border-radius:22px;padding:16px 14px 14px;box-sizing:border-box;box-shadow:0 10px 30px rgba(0,0,0,.35);color:#22362A;touch-action:pan-y;animation:xwin .25s}
@keyframes xwin{from{transform:translateY(14px);opacity:0}}
#xwel .tag{display:inline-block;background:#C8362B;color:#fff;font-weight:800;font-size:12px;border-radius:99px;padding:4px 10px}
#xwel h3{margin:9px 0 4px;font-size:18.5px}#xwel .pop>p{margin:0 0 9px;font-size:13.5px;line-height:1.55}#xwel .tip{margin:8px 2px 0;font-size:12px;color:#55604F;line-height:1.5}
#xwel .vis{background:#fff;border-radius:14px;padding:10px 6px}
#xwel .ch{text-align:center;flex:1;min-width:0}#xwel .ch u{display:block;width:40px;height:40px;margin:0 auto 3px}#xwel .ch u svg{width:100%;height:100%}#xwel .ch small{display:block;font-size:10.5px;font-weight:700;line-height:1.25}
#xwel .ch.big{flex:none;width:72px}#xwel .ch.big u{width:50px;height:50px}#xwel .row5{display:flex;gap:2px}#xwel .flow{display:flex;align-items:center;gap:2px}#xwel .arw{flex:none;font-weight:800;color:#C8362B;font-size:18px}
#xwel .sts{display:inline-flex;gap:3px}#xwel .st{width:15px;height:15px;border-radius:50%;border:2px dashed #C9B8B0;box-sizing:border-box;display:inline-block;background:#fff}#xwel .st.ok{background:#C8362B;border:0;transform:rotate(-8deg)}
#xwel .pz div{display:grid;grid-template-columns:auto 1fr auto;gap:8px;align-items:center;padding:6px 4px;border-bottom:1px solid #EEE6DA}#xwel .pz .sts{min-width:84px}#xwel .pz b{font-size:13px}#xwel .pz small{font-size:11.5px;color:#55604F;font-weight:700}
#xwel .all{margin:8px 4px 2px;font-size:12.5px;line-height:1.5;display:flex;gap:6px;align-items:center;flex-wrap:wrap}#xwel .all .st{width:11px;height:11px}#xwel .cu{margin:2px 4px 2px;font-size:12px;line-height:1.5;color:#55604F}
#xwel .dots{display:flex;justify-content:center;gap:6px;margin:10px 0 0}#xwel .dots i{width:7px;height:7px;border-radius:50%;background:#C9C2B4;transition:.2s}#xwel .dots i.on{background:#3E6B48;width:18px;border-radius:4px}
#xwel .btns{display:grid;grid-template-columns:1fr 1.6fr;gap:8px;margin-top:12px}#xwel .btns button{font:inherit;font-weight:800;font-size:15px;border-radius:14px;padding:12px 0;border:0;cursor:pointer}#xwel .go{background:#3E6B48;color:#fff}#xwel .ghost{background:#E9E4DA;color:#22362A}
/* 안내 탭 그림 카드(2026-12-14 [이정표 #1-27]) */
.xi .cd{background:#fff;border-radius:18px;padding:12px;margin-bottom:10px}.xi .hd{display:flex;gap:8px;align-items:center;margin-bottom:8px}.xi .hd em{flex:none;width:24px;height:24px;border-radius:50%;background:#C8362B;color:#fff;font-style:normal;font-weight:800;font-size:13px;display:grid;place-items:center}.xi .hd b{font-size:15.5px}
.xi .cd>p{margin:8px 2px 0;font-size:13.5px;line-height:1.55}.xi .tip{margin:6px 2px 0!important;font-size:12px!important;color:#55604F;line-height:1.5!important}.xi .vis{background:#F8F6F0;border-radius:14px;padding:10px 6px}
.xi .ch{text-align:center;flex:1;min-width:0}.xi .ch u{display:block;width:44px;height:44px;margin:0 auto 3px}.xi .ch u svg{width:100%;height:100%}.xi .ch small{display:block;font-size:10.5px;font-weight:700;color:#22362A;line-height:1.25}
.xi .ch.big{flex:none;width:66px}.xi .ch.big u{width:54px;height:54px}.xi .ch.pt img{width:60px;height:60px;border-radius:50%;display:block;margin:0 auto 3px;background:#fff;box-shadow:0 0 0 3px #F6D58A}
.xi .row5{display:flex;gap:2px}.xi .row5.sm .ch u{width:34px;height:34px}.xi .row5.sm{flex:1}.xi .flow{display:flex;align-items:center;gap:2px}.xi .arw{flex:none;font-weight:800;color:#C8362B;font-size:18px;padding:0 1px}.xi .arrow{text-align:center;color:#C8362B;font-weight:800;margin:2px 0}.xi .cen{text-align:center}
.xi .rps{flex:none;font-size:15px;writing-mode:vertical-lr;letter-spacing:2px}.xi .sts{display:inline-flex;gap:4px}.xi .st{width:22px;height:22px;border-radius:50%;border:2.5px dashed #C9B8B0;box-sizing:border-box;display:inline-block;background:#fff}.xi .st.ok{background:#C8362B;border:0;transform:rotate(-8deg)}
.xi .tl{display:grid;grid-template-columns:5fr 3fr 3fr;gap:4px}.xi .bar{border-radius:10px;padding:7px 4px;text-align:center;color:#fff}.xi .bar b{display:block;font-size:13px}.xi .bar small{font-size:11px;opacity:.9}.xi .bar.m{background:#C8362B}.xi .bar.u{background:#E0897E}.xi .bar.k{background:#3E6B48}
.xi .tl2{display:flex;justify-content:space-around;margin-top:8px;font-size:12px;font-weight:800}.xi .tl2 span{display:flex;align-items:center;gap:4px}.xi .tl2 svg{width:26px;height:26px}
.xi .pz div{display:grid;grid-template-columns:auto 1fr auto;gap:8px;align-items:center;padding:6px 4px;border-bottom:1px solid #EEE6DA}.xi .pz div:last-child{border:0}.xi .pz .st{width:15px;height:15px}.xi .pz .sts{gap:2px;min-width:85px}.xi .pz b{font-size:13px}.xi .pz small{font-size:12px;color:#55604F;font-weight:700}
/* 메뉴 버튼과 미션 칸 윗선을 맞춤(2026-12-14 대표 확정 [이정표 #1-20] — 메뉴는 조금 내리고 미션 칸은 조금 올림) */
body.xmison #side{top:calc(max(12px,max(env(safe-area-inset-top),var(--kst,0px))) + 20px)!important}body.xmison #xmis{top:calc(max(12px,max(env(safe-area-inset-top),var(--kst,0px))) + 20px)!important}
/* 스탬프 미션 칸(2026-12-14 대표 확정 [이정표 #1-22] v5): 제목 아래 줄에 동그라미 다섯 개 · 테두리는 글자와 동그라미에 맞춤 · 펼치면 미션 다섯 개 */
#xmis{width:auto!important;max-width:calc(100vw - 96px)}#xmis h4{display:block;white-space:nowrap}#xmis h4 span{margin-top:5px}#xmis.fold p{display:none}#xmis li{white-space:nowrap}
.xpaper{position:relative;border-radius:8px 8px 20px 8px;padding:34px 16px 22px;box-shadow:0 4px 0 rgba(0,0,0,.08),inset 0 0 0 1.500px rgba(0,0,0,.05);margin:2px 2px 10px;transform:rotate(-1deg)}
.xpaper::before,.xnote::before{content:"";position:absolute;left:50%;top:10px;width:11px;height:11px;margin-left:-5.500px;border-radius:50%;background:rgba(0,0,0,.2);box-shadow:inset 0 2px 0 rgba(0,0,0,.15)}
.xpaper .sk,.xnote .sk{position:absolute;right:10px;top:8px;width:26px;height:26px;font-style:normal}.xpaper .sk svg,.xnote .sk svg{width:100%;height:100%}
#xwish{display:block;width:100%;height:auto;min-height:58px;border:0;border-bottom:2px dashed rgba(0,0,0,.18);border-radius:0;background:transparent;resize:none;padding:2px 2px 6px;margin:0;font-weight:700;font-size:16.500px;line-height:1.5;color:#22362A;outline:none;box-sizing:border-box;font-family:inherit}
.xpaper small{position:absolute;right:14px;bottom:5px;font-size:11px;color:rgba(0,0,0,.45)}
.xpick{display:flex;align-items:center;gap:7px;margin:0 2px 10px;font-size:12px;color:#55604F;font-weight:700}.xpick button{flex:none;width:30px;height:30px;border-radius:50%;border:0;padding:0;box-shadow:0 0 0 2px #E4DCCB;display:grid;place-items:center;background:#fff}.xpick button svg{width:18px;height:18px}.xpick button.on{box-shadow:0 0 0 3px #3E6B48}
.xhint{display:flex;gap:6px;overflow-x:auto;margin:0 0 10px;padding:2px;scrollbar-width:none}.xhint button{flex:none;border:0;border-radius:14px;height:30px;padding:0 11px;background:#fff;font-weight:700;font-size:12px;color:#55604F;font-family:inherit}
.xboard{display:grid;grid-template-columns:1fr 1fr;gap:12px 10px;padding:4px 3px}.xmine{padding:2px 3px}.xmine.one{max-width:230px;margin:6px auto 10px}
.xnote{position:relative;border-radius:6px 6px 16px 6px;padding:30px 11px 9px;min-height:104px;box-shadow:0 3px 0 rgba(0,0,0,.09),inset 0 0 0 1px rgba(0,0,0,.04);transform:rotate(var(--r,0deg));display:flex;flex-direction:column}
.xnote p{margin:0;font-weight:700;font-size:13.500px;line-height:1.45;color:#22362A;word-break:keep-all;overflow-wrap:anywhere;flex:1}.xnote .ft{display:flex;align-items:center;gap:6px;margin-top:8px}.xnote .ft small{flex:1;font-size:11.500px;color:rgba(0,0,0,.55);font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.xnote.me{box-shadow:0 0 0 3px #E9B93B,0 4px 0 rgba(0,0,0,.09)}
.xlk{flex:none;border:0;border-radius:13px;height:26px;padding:0 9px;background:rgba(255,255,255,.75);color:#B8402F;font-weight:800;font-size:12px;font-family:inherit}.xlk b{font-weight:800}.xlk.on{background:#C8362B;color:#fff}.xlk.got{display:inline-grid;place-items:center}.xlk.pop{animation:xlk .45s cubic-bezier(.2,1.8,.4,1)}@keyframes xlk{40%{transform:scale(1.35)}}
.xrp{flex:none;border:0;background:none;font-size:10.500px;color:rgba(0,0,0,.38);padding:4px 0;font-family:inherit}
.xmy{display:flex;gap:6px;margin:9px 0 14px}.xmy button{flex:1;border:0;border-radius:12px;height:34px;background:#fff;font-weight:700;font-size:12px;color:#22362A;font-family:inherit}
.xnew{font-style:normal;background:#C8362B;color:#fff;border-radius:9px;font-size:11px;padding:2px 7px;margin-left:4px}
.xpol{background:#fff;padding:10px 10px 0;border-radius:14px}.xpol img{border-radius:8px;display:block;width:100%}.xpol .cap{display:flex;align-items:center;gap:8px;padding:10px 4px 12px;font-weight:700;font-size:13.500px;color:#22362A}.xpol .cap svg{flex:none;width:20px;height:20px}
.xpost{background:#fff;border-radius:16px;padding:12px;margin:2px 0 10px}.xpost .who{display:flex;align-items:center;gap:8px;margin-bottom:8px}.xpost .who i{width:32px;height:32px;border-radius:50%;background:#3E6B48;color:#fff;display:grid;place-items:center;font-style:normal;font-weight:800;font-size:13px}.xpost .who b{font-size:14px;color:#22362A}.xpost .who small{font-size:11.500px;color:#55604F;margin-left:auto}.xpost p{margin:0 0 9px;font-size:14px;line-height:1.5;color:#22362A;font-weight:600}.xpost img{display:block;width:100%;border-radius:10px}
#xpeek{position:fixed;left:50%;bottom:calc(max(18px,max(env(safe-area-inset-bottom),var(--ksb,0px))) + 262px);transform:translate(-50%,16px) rotate(-1deg);max-width:min(78vw,320px);display:flex;align-items:center;gap:8px;border:0;border-radius:6px 6px 14px 6px;padding:9px 12px;box-shadow:0 4px 0 rgba(0,0,0,.12),0 10px 24px rgba(0,0,0,.18);opacity:0;pointer-events:none;transition:opacity .25s,transform .25s;z-index:20;font-family:inherit;text-align:left}
#xpeek.on{opacity:1;transform:translate(-50%,0) rotate(-1deg);pointer-events:auto}#xpeek i{flex:none;width:20px;height:20px}#xpeek i svg{width:100%;height:100%}#xpeek span{font-weight:700;font-size:13px;color:#22362A;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}#xpeek b{display:block;font-size:10.500px;color:rgba(0,0,0,.5)}#xpeek em{flex:none;font-style:normal;font-weight:800;font-size:11.500px;color:#B8402F}
`; document.head.append(css);
  const bEv = document.createElement('button'); bEv.className = 'rb'; bEv.id = 'bEv'; bEv.innerHTML = '<span><svg viewBox="0 0 24 24"><path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-2-4-6-3-5 0M12 7c2-4 6-3 5 0"/></svg>이벤트</span><i class="n" id="evN">0</i>';
  document.getElementById('side').prepend(bEv); bEv.onclick = () => { evLog('open', {}); open(); };
  const ban = document.createElement('div'); ban.id = 'xban'; const flash = document.createElement('div'); flash.id = 'xflash'; document.body.append(ban, flash);
  const peek = document.createElement('button'); peek.id = 'xpeek'; document.body.append(peek); peek.onclick = () => openWish();
  let banT; const banner = (html, sec = 5) => { ban.innerHTML = html; ban.classList.add('on'); clearTimeout(banT); if (sec) banT = setTimeout(() => ban.classList.remove('on'), sec * 1000); };
  const badge = () => { document.getElementById('evN').textContent = st.stamps || ''; panel(); };
  // ───────── 오늘의 미션(왼쪽 위 칸 — '오늘의 산책' 자리) : 하나만 해도 오늘 스탬프 1개
  const mis = document.createElement('div'); mis.id = 'xmis'; document.getElementById('walk').after(mis); let misFold = false, misKey = '';
  const EASY = ['wish', 'runway', 'knit', 'friend', 'collect'], ever = id => Object.values(st.byDay).some(x => x && x.done && x.done.includes(id));   // ever = 이 미션 스탬프를 이미 받았는지(어느 날이든)
  function panel() { const ph = phase(), d = today(), need = CFG.stampNeed, fin = st.stamps >= need, left = !fin && ph !== 'end';
    document.body.classList.toggle('xmison', city && ph !== 'end');
    const list = ph === 'knit' ? ['knit'] : EASY, done = list.filter(ever), todo = list.filter(id => !ever(id)), rows = ph === 'knit' ? ['knit'] : EASY;   // 미션이 다섯 개뿐이라 펼치면 모두 보여 줌(2026-12-14 대표 [이정표 #1-22] — '모두 보기' 줄은 뺌)
    const key = [st.day, st.stamps, d.got, d.done.join(), ph].join('|'); if (key !== misKey) { if (misKey && !left) misFold = true; misKey = key; }   // 오늘 스탬프를 받으면 한 줄로 접힌다
    const head = fin ? '스탬프 완주!' : left ? '다섯 가지를 모두 하면 완주' : '';   // '오늘 스탬프 완료!' 줄은 뺌(2026-12-14 대표 [이정표 #1-22])
    mis.className = (misFold ? 'fold ' : '') + (left ? '' : 'done');
    mis.innerHTML = `<h4 class="j" data-m="fold">스탬프 미션<span>${[0, 1, 2, 3, 4].slice(0, need).map(i => `<i class="${i < st.stamps ? 'ok' : ''}"></i>`).join('')}</span></h4>${head ? `<p>${head}</p>` : ''}<ul>${rows.map(id => { const m = MISSIONS.find(x => x[0] === id); return `<li class="${ever(id) ? 'ok' : ''}" data-m="${id}"><i></i>${m[1]}</li>`; }).join('')}</ul>`; }
  mis.addEventListener('click', e => { const el = e.target.closest('[data-m]'); if (!el) return; const k = el.dataset.m; if (k === 'fold') { misFold = !misFold; mis.classList.toggle('fold', misFold); } else if (k === 'all') open('stamp'); else if (k === 'collect') open('item');   // 아이템 다 모으기는 누를 때마다 아이템 창을 연다(2026-12-14 대표 [이정표 #1-15] — 무엇을 받을 수 있는지 보이게)
    else { const m = MISSIONS.find(x => x[0] === k); toast(`${m[1]} · ${m[2].replace(/[\[\]]/g, '')}`); } });

  // ───────── 스탬프
  const phaseAt = d => d < CFG.mainDays ? 'main' : d < CFG.mainDays + CFG.makeupDays ? 'makeup' : d <= CFG.knitUntilDay ? 'knit' : 'end', phase = () => phaseAt(st.day);
  const today = () => (st.byDay[st.day] = st.byDay[st.day] || { got: 0, done: [] });
  const capOf = (ph, id) => ph === 'main' ? 1 : ph === 'makeup' ? CFG.makeupPerDay : ph === 'knit' && (!id || id === 'knit') ? 1 : 0;
  let stampNew = false; const SR = [-8, 6, -4, 9, -6];
  const stampRow = fresh => `<div class="xst">${Array.from({ length: CFG.stampNeed }, (_, i) => i < st.stamps ? `<i class="ok${fresh && i === st.stamps - 1 ? ' new' : ''}" style="--r:${SR[i % 5]}deg">${FX.stampSvg(i)}</i>` : `<i class="${i === st.stamps && phase() !== 'end' ? 'next' : ''}">${i + 1}</i>`).join('')}</div>`;
  function hit(id, srvOk) {
    const ph = phase(); if (ph === 'end') return;   // 끝난 뒤에는 세지 않는다
    const mi = MISSIONS.find(m => m[0] === id); if (!mi) return;   // 없는 미션(뺀 것)은 세지 않는다
    if (id === 'friend' && !srvOk) return;   // 뜨친 맺기는 서버 기록(xmas_friend_days)으로만 — 꾸민 이웃의 자동 수락으로는 세지 않는다([이정표 #1-40])
    const d = today(), first = !d.done.includes(id), had = ever(id), name = mi[1];
    st.m.mission[id] = (st.m.mission[id] || 0) + 1; st.done[id] = (st.done[id] || 0) + 1; if (first) d.done.push(id); evLog('mission', { id, first: first ? 1 : 0 });
    if (st.stamps < CFG.stampNeed && !had) { d.got++; st.stamps++; stampNew = true; evLog('stamp', { n: st.stamps, id }); save(); badge(); burst(player.group.position, 10); FX.confetti(st.stamps >= CFG.stampNeed ? 140 : 70); amb.spark(player.group.position.x, player.group.position.y + 1.6, player.group.position.z, 40, ['#FFE27A', '#FFFFFF', '#FF8A7A'], 3.2, 1.1, 1.5, 1.5); banner(`스탬프 ${st.stamps}개째 · ${name}`, 4);
      if (st.stamps >= CFG.stampNeed && !st.complete) setTimeout(complete, 1800); }
    else { save(); if (first && st.stamps < CFG.stampNeed) toast(`${name} · 이 미션 스탬프는 이미 받았어요, 다른 미션을 해 보세요`); }
  }
  // 서버가 '그날 새 뜨친이 맺어졌다'고 알려 준 날을 인정 — 오늘이면 보통 미션처럼, 지난날(마을에 없을 때 상대가 받은 날)이면 그날 칸에
  function friendOn(dd) { if (dd === st.day) { hit('friend', 1); return; }
    const ph = phaseAt(dd); if (ph === 'end' || dd > st.day) return;
    const b = st.byDay[dd] = st.byDay[dd] || { got: 0, done: [] }; if (b.done.includes('friend')) return;
    const had = ever('friend'); b.done.push('friend'); st.m.mission.friend = (st.m.mission.friend || 0) + 1; st.done.friend = (st.done.friend || 0) + 1; evLog('mission', { id: 'friend', first: 1, day: dd });
    if (st.stamps < CFG.stampNeed && !had) { b.got++; st.stamps++; stampNew = true; evLog('stamp', { n: st.stamps, id: 'friend' }); banner(`스탬프 ${st.stamps}개째 · 뜨친 맺기`, 4); if (st.stamps >= CFG.stampNeed && !st.complete) setTimeout(complete, 1800); }
    save(); badge(); }
  function complete() { st.complete = true; evLog('complete', {}); grantCoupon('cushion', '완주 선물'); save();   // 완주 선물은 레벨업쿠션 1만원 할인 1장뿐(2026-12-16 대표 [이정표 #1-49] — 그 전 함뜨 30분 연장 쿠폰 [이정표 #1-26]. 할인 링크는 1월 4일 대표가 지기 채팅으로 보냄)
    sheet('축하합니다!', '미션 5개를 모두 완료했어요', `${stampRow(false)}<div class="xrew"><div class="ic">${FX.ICON2.gift}</div></div><p class="note" style="font-size:14.5px;text-align:center;color:#22362A;line-height:1.6">미션 5개를 모두 완료했어요.<br><b>레벨업쿠션 1만원 할인 쿠폰</b>은<br><b>12월 25일 밤 12시 발표 때 지기 채팅으로</b> 보내 드려요.</p><button class="btn p big" style="width:100%;margin-top:10px" data-a="close">좋아요</button>`); /* 확정 시안 xmas_coupon_v1 ②(2026-12-16 대표) */ burst(player.group.position, 16); FX.confetti(160); const pp = player.group.position; amb.firework(pp.x, pp.y + 5, pp.z); amb.after(0.5, () => amb.firework(pp.x + 2, pp.y + 6.5, pp.z - 1)); }

  // ───────── 쿠폰
  function grantCoupon(k, from) { st.coupons.push({ k, from, day: st.day, used: false }); st.m.got[k] = (st.m.got[k] || 0) + 1; evLog('coupon_get', { k, from }); save(); }

  // ───────── 마을에 놓는 것
  const G = new THREE.Group(); scene.add(G); G.visible = false;
  const red = std('#C8362B'), white = std('#F6F4EE'), gold = std('#E9B93B', { emissive: '#B98A10', emissiveIntensity: 0.6, roughness: 0.4 }), green = std('#3E6B48');
  const boxes = [];
  // 문 앞·자리 옆에는 놓지 않는다(그 자리의 버튼을 가로채지 않게)
  const nearUse = (x, z) => W.zones.some(o => o.area === 'city' && Math.hypot(o.x - x, o.z - z) < o.r + 1.8) || W.seats.some(o => o.area === 'city' && Math.hypot(o.x - x, o.z - z) < 3.2);
  function layBoxes() { for (const b of boxes) G.remove(b.g); boxes.length = 0; let seed = 97 + st.day * 31; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0, guard = 0; i < CFG.boxOnMap && guard < 200; guard++) { const a = rnd() * 6.283, r = 8.5 + rnd() * 11, x = Math.sin(a) * r, z = Math.cos(a) * r; if ([[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]].some(([ox, oz]) => C.blocked(x + ox, z + oz, 'city')) || (Math.abs(x) < 4 && z > 11) || W.heightAt(x, z) > 0 || nearUse(x, z) || boxes.some(b => Math.hypot(b.x - x, b.z - z) < 4)) continue;
      const g = FX.gift(i + st.day); g.position.set(x, 0, z); G.add(g); boxes.push({ g, x, z, i, open: (st.box[st.day] || { opened: [] }).opened.includes(i) }); i++; }
    for (const b of boxes) { b.g.visible = !b.open; b.opening = null; } }
  const sp = { g: FX.gift(0, 0.95, true), x: 6.5, z: 8.5, opening: null }; sp.g.visible = false; G.add(sp.g);
  function laySp() { for (let i = 0; i < 40; i++) { const a = 0.6 + st.day * 1.3 + i * 0.37, x = Math.sin(a) * 9.5, z = Math.cos(a) * 9.5; if (![[0, 0], [0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]].some(([ox, oz]) => C.blocked(x + ox, z + oz, 'city')) && !(Math.abs(x) < 4 && z > 0) && !nearUse(x, z) && !boxes.some(b => Math.hypot(b.x - x, b.z - z) < 3)) { sp.x = x; sp.z = z; break; } } sp.g.position.set(sp.x, 0, sp.z); }
  const amb = FX.ambience(scene, 14.2);
  // 산타
  const santa = new C.Avatar({ hair: '#F4F4F0', skin: '#F4D3B8', hairStyle: 'bob', pants: '#8C2A22', name: '산타', tag: 'author' });
  santa.setOutfit({ top: { id: 'santa', kind: 'top', type: 'cardigan', fit: { wide: 1, len: 'long' }, tex: { pattern: 'plain', c1: '#C8362B' } } }); scene.add(santa.group); santa.group.visible = false; let santaA = 2.2;   // 들어오는 자리(광장 남쪽)와 겹치지 않는 곳에서 시작
  // 꾸미는 것: 머리·손·등
  const acc = { head: new THREE.Group(), body: new THREE.Group(), hands: [new THREE.Group(), new THREE.Group()] };
  function buildAcc(av, on, a = acc) {
    for (const g of [a.head, a.body, ...a.hands]) while (g.children.length) g.remove(g.children[0]);
    av.head.add(a.head); av.torso.add(a.body); av.armL.add(a.hands[0]); av.armR.add(a.hands[1]);
    FX.accessories(on, a, av);
  }
  buildAcc(santa, ['hat', 'beard', 'mitt'], { head: new THREE.Group(), body: new THREE.Group(), hands: [new THREE.Group(), new THREE.Group()] });
  const santaX = FX.santaExtras(santa);
  // [이정표 #1-34] 산타 가까이 가면 머리 위 말풍선으로 대표가 쓴 문구를 차례로 계속 — 멀어지면 사라짐(다른 말(가위바위보 등) 중에는 끼어들지 않음)
  const SANTA_LINES = ['메리 크리스마스 !', '가위바위보 함께 해요 !', 'Happy New Year !', 'knitup 최고 ! 주변에 많이 알려줘요 ~', '뜨개질 잘하네 ~'];
  let talkI = 0, talkT = 0, talkB = null;
  const dressMe = () => buildAcc(player, st.wear);
  // 따라다니는 친구(완주 보상)
  // 함께 다니는 친구: 데리고 다니는 것은 한 번에 하나(st.pet) — 바꾸면 그 친구의 모양으로 갈아 끼운다
  const pet = new THREE.Group(); scene.add(pet); pet.visible = false; pet.position.set(1, 0, 12); let petM = null, petId = '';
  function applyPet() { const id = st.pet && st.items[st.pet] && FX.PETS[st.pet] ? st.pet : ''; if (id !== petId) { if (petM) pet.remove(petM); petM = id ? FX.PETS[id]() : null; if (petM) { pet.add(petM); const p = player.group.position; pet.position.set(p.x - 0.8, p.y, p.z - 0.8); } petId = id; } pet.visible = !!petM; }
  // 칭찬쪽지(트리 아래 단에 매달림) — 내 쪽지는 금빛 테, 내가 서 있던 쪽 가지에 걸린다
  const tags = new THREE.Group(); G.add(tags);
  const PC = ['#FFFFFF', '#F7D9D2', '#DDE8D6', '#F6E3A1'];
  const tagTex = (c, mine) => { const cv = document.createElement('canvas'); cv.width = 64; cv.height = 96; const g = cv.getContext('2d'); g.fillStyle = c; g.beginPath(); g.roundRect(4, 4, 56, 88, 8); g.fill(); if (mine) { g.strokeStyle = '#E9B93B'; g.lineWidth = 6; g.stroke(); g.fillStyle = '#E9B93B'; g.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? 5 : 12, t = k / 10 * 6.283 - 1.571; g.lineTo(32 + Math.cos(t) * r, 74 + Math.sin(t) * r); } g.closePath(); g.fill(); } g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.arc(32, 16, 5, 0, 7); g.fill(); g.fillStyle = 'rgba(0,0,0,.35)'; for (let i = 0; i < (mine ? 2 : 3); i++) g.fillRect(14, 36 + i * 15, 36 - i * 6, 5); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const TT = PC.map(c => tagTex(c)), TM = PC.map(c => tagTex(c, 1));
  const NB = WISHES.map(([n, t], i) => ({ n, t, c: (i * 3 + 1) % 4, s: i % 4, likes: 3 + (i * 7) % 19, a: i / WISHES.length * 6.283 + 0.3, tier: i % 2 }));
  let nbShown = Math.min(8, NB.length), nbT = 30, fly = null, peekT = 0, peekKey = '';   // 이웃 쪽지는 여덟 장으로 시작해, 마을에 있는 동안 한 장씩 늘어난다
  // 앱 마을에서는 쪽지·응원을 서버에(2026-12-14 대표 [이정표 #1-10], schema 222 xmas_wish_*) — 회원끼리 서로 보이고 예시 쪽지(NB)는 쓰지 않는다.
  // 시안(앱 밖)에서는 지금처럼 이 기기에만 적고 예시 쪽지를 보여 준다.
  let SB = null; try { if (appEv) SB = window.parent.KN_TOWN_SB || null; } catch (e) { SB = null; }
  const SRV = !!SB, LIST_MAX = 400;   // 쪽지는 모두 트리에 한 장씩 매단다(새 것부터 400장까지 받아 옴 — 그 뒤로는 새로 걸린 것만)
  const srv = { mine: [], others: [], total: 0, can: false, ids: null, busy: false, t: 0 };
  const SEENK = 'xmasWishSeen_v1'; let wseen = {}; try { wseen = JSON.parse(localStorage.getItem(SEENK) || '{}') || {}; } catch (e) { wseen = {}; }
  const rpcW = async (fn, args) => { if (!SB) return null; try { const { data, error } = await SB.rpc(fn, args || {}); return error ? null : data; } catch (e) { return null; } };
  const myW = () => (SRV ? srv.mine : st.wishes);
  const nbList = () => (SRV ? srv.others : NB.slice(0, nbShown).filter(w => !st.hide[w.n]));
  const nbKey = w => (SRV ? 'i' + w.id : NB.indexOf(w));
  const nbFind = a => (SRV ? srv.others.find(w => 'i' + w.id === a) : NB[+a]);
  const isLiked = w => (SRV ? !!w.liked : !!st.liked[w.n]);
  const likeN = w => (SRV ? w.likes : w.likes + (st.liked[w.n] ? 1 : 0));
  const canEdit = w => phase() !== 'end' && (SRV ? !!w.today : w.day === st.day);
  async function loadW(flyNew, full) { if (!SRV || srv.busy) return; srv.busy = true; const after = !full && srv.ids && srv.others.length ? srv.others[0].id : null;
    const d = await rpcW('xmas_wish_list', { p_limit: LIST_MAX, p_after: after }); srv.busy = false; if (!d) return;
    const keep = new Map(srv.mine.map(w => [w.id, w]));   // 내 쪽지는 같은 것(매달린 자리·사진)을 그대로 쓴다
    srv.mine = (d.mine || []).map(w => Object.assign(keep.get(w.id) || {}, { id: w.id, t: w.t, c: w.c, s: w.s, a: +w.a || 0, at: Date.parse(w.at) || Date.now(), today: !!w.today, likes: +w.likes || 0, hid: !!w.hid }));
    const got = (d.others || []).map(w => ({ id: w.id, n: w.n, t: w.t, c: w.c, s: w.s, likes: +w.likes || 0, liked: !!w.liked }));
    const old = srv.ids; srv.others = after == null ? got : [...got.filter(w => !old.has(w.id)), ...srv.others].slice(0, LIST_MAX);
    srv.total = +d.total || 0; srv.can = !!d.can;
    const fresh = old && flyNew ? srv.others.filter(w => !old.has(w.id)) : [];
    srv.ids = new Set(srv.others.map(w => w.id));
    if (fresh.length && city && S.area === 'city' && !fly) { const w = fresh[fresh.length - 1], to = posOf(w).p; flyTag(w, new THREE.Vector3(to.x * 1.9, 1.6, to.z * 1.9), to, false, () => { layTags(); if (Math.hypot(player.group.position.x, player.group.position.z) < 16) log('마을', `${w.n} 님이 트리에 칭찬쪽지를 걸었어요`); }); }
    else if (!fly) layTags();
    try { panel(); } catch (e) { /* 화면 준비 전 */ } }
  const whyMsg = r => ({ today: '오늘은 쪽지를 걸었어요 · 내일 또 한 장 걸 수 있어요', bad: '연락처·링크·광고는 쪽지에 적을 수 없어요', empty: '칭찬을 한 줄 적어 주세요', old: '오늘 건 쪽지만 고칠 수 있어요', closed: '지금은 쪽지를 걸 수 없어요' })[r && r.why] || '잠시 뒤 다시 해 주세요';
  const tagAt = (a, tier) => { const r = tier ? 3.2 : 3.75; return new THREE.Vector3(Math.sin(a) * r, tier ? 3.75 : 2.15, Math.cos(a) * r); };
  const SLOTS = (() => { const out = []; for (let i = 0; i < 6; i++) { const r = 4.2 - i * 0.62, y = 3.0 + i * 1.75, R = r * 0.82 + 0.3, n = Math.floor(6.283 * R / 0.3), one = [];   // 큰 트리의 여섯 층(world.js)과 같은 치수
      for (let k = 0; k < n; k++) one.push({ a: (k + (i % 2) * 0.5) / n * 6.283, R, y: y - 0.95 + (k % 2 ? 0.28 : -0.05) });
      one.map((v, j) => [v, (j * 0.6180339887) % 1]).sort((x, z) => x[1] - z[1]).forEach(([v]) => out.push(v)); }   // 한 층 안에서는 고르게 흩어 채운다
    return out; })();
  const slotPos = j => { const v = SLOTS[j % SLOTS.length], lap = Math.floor(j / SLOTS.length), a = v.a + lap * 0.11 / v.R, R = v.R + lap * 0.06; return { a, p: new THREE.Vector3(Math.sin(a) * R, v.y + lap * 0.14, Math.cos(a) * R) }; };   // 자리가 다 차면 살짝 비켜 한 겹 더
  const treeNotes = () => SRV ? [...srv.others, ...srv.mine].sort((x, z) => x.id - z.id) : [...nbList(), ...st.wishes.slice().reverse()];
  let LAY = new Map(); const relay = () => { LAY = new Map(); treeNotes().forEach((w, j) => LAY.set(w, slotPos(j))); };
  const posOf = w => { if (!LAY.has(w)) relay(); return LAY.get(w) || { a: w.a || 0, p: tagAt(w.a || 0, 0) }; };
  const GEO = [new THREE.PlaneGeometry(0.34, 0.5), new THREE.PlaneGeometry(0.44, 0.65)], MAT = [TT, TM].map(ts => ts.map(t => new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide, transparent: true })));
  const tagMesh = (w, mine) => { const m = new THREE.Mesh(GEO[mine ? 1 : 0], MAT[mine ? 1 : 0][w.c % 4]); m.userData = { w, mine, i: (w.id || 0) * 1.7 + (w.a || 0) * 5, xtap: () => { const c = C.camera.position, q = m.getWorldPosition(new THREE.Vector3()); return q.x * c.x + q.z * c.z > 0 && openNote(w, mine); } }; return m; };   // 트리 건너편(가려진) 쪽지는 누르지 않음
  function layTags() { while (tags.children.length) tags.remove(tags.children[0]); relay(); const MY = new Set(myW());
    for (const [w, v] of LAY) { const mine = MY.has(w), m = tagMesh(w, mine); m.position.copy(v.p); m.rotation.y = v.a; if (mine) { m.position.y += 0.05; const gl = FX.glow('#FFE08A', 1.1, 0.45); gl.position.z = -0.05; m.add(gl); } tags.add(m); } }
  if (C.pickables) C.pickables.push(tags);   // 트리를 보다가 쪽지를 누르면 그 쪽지가 열린다(main.js tap)
  // 쪽지가 손에서 트리로 날아가 걸린다
  function flyTag(w, from, to, mine, done) { if (fly) { G.remove(fly.m); const f = fly; fly = null; f.done && f.done(); } const m = tagMesh(w, mine); m.position.copy(from); G.add(m); fly = { m, t: 0, from: from.clone(), to: to.clone(), done }; }
  function flyStep(rdt) { if (!fly) return; fly.t = Math.min(1, fly.t + rdt / 1.15); const k = fly.t, e = k * k * (3 - 2 * k), m = fly.m; m.position.lerpVectors(fly.from, fly.to, e); m.position.y += Math.sin(k * Math.PI) * 2.2; m.rotation.y = Math.atan2(fly.to.x, fly.to.z) + (1 - e) * 9; m.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.9);
    if (Math.random() < 0.6) amb.spark(m.position.x, m.position.y, m.position.z, 1, ['#FFE9A8', '#FFFFFF'], 0.5, 0.7, 0.4);
    if (k >= 1) { const f = fly; fly = null; G.remove(f.m); amb.spark(f.to.x, f.to.y, f.to.z, 44, ['#FFE27A', '#FFFFFF', '#FFC8B8'], 2.4, 1.2, 0.8, 1); f.done && f.done(); } }

  // ───────── 집 꾸미기 아이템
  const H = W.home, hg = H.I.g, hp = FX.homeProps(H.I.w, H.I.d); for (const k of ['garland', 'bulbs', 'fire', 'tree']) { ((k === 'garland' || k === 'bulbs') && H.door ? H.door : hg).add(hp[k]); hp[k].visible = false; }   // 가랜드·줄 전구는 내 집 문 앞(오두막 바깥), 벽난로·트리는 집 안
  const fireBox = { x: H.I.cx + H.I.w / 2 - 0.45, z: 0.6, rot: 0, hw: 0.45, hd: 1.15, area: 'home' }, treeCol = { x: H.I.cx - 4.3, z: 2.2, r: 0.45, area: 'home' };
  const setIn = (arr, o, on) => { const i = arr.indexOf(o); if (on && i < 0) arr.push(o); else if (!on && i >= 0) arr.splice(i, 1); };
  function applyHomeProps() { hp.garland.visible = !!st.items.garland && !rvHold.has('garland'); hp.bulbs.visible = !!st.items.bulbs && !rvHold.has('bulbs'); hp.fire.visible = !!st.items.fire && !rvHold.has('fire'); hp.tree.visible = !!st.items.tree && !rvHold.has('tree'); setIn(W.boxes, fireBox, hp.fire.visible); setIn(W.colliders, treeCol, hp.tree.visible); }
  // ───────── 내 집 장식이 달리는 모습(2026-12-14 대표 [이정표 #1-19]): 처음 받은 순간 화면이 내 집 문 앞(벽난로·미니 트리는 집 안)으로 가서 다가가고,
  // 금빛 반짝임과 함께 장식이 한 조각씩 달린 뒤 원래 화면으로 돌아온다. 그 자리를 지금 보여 줄 수 없으면(다른 마을·집 밖·앉아 있음) 감춰 두었다가 그곳에 가면 보여 준다
  const rvHold = new Set(); let rv = null;
  const RVCFG = { garland: { at: [0, 1.75, 2.4], d: 6.2 }, bulbs: { at: [0, 1.75, 2.4], d: 6.2 }, fire: { d: 4.6, yaw: -Math.PI / 2 }, tree: { d: 5 } };
  const rvHere = k => !!C.cam && !rv && !S.seat && !S.auto && !S.closet && !S.lock && (k === 'garland' || k === 'bulbs' ? city && S.area === 'city' && !!H.door : S.area === 'home');
  function rvChime() { try { const A = rvChime.a = rvChime.a || new (window.AudioContext || window.webkitAudioContext)(), t0 = A.currentTime + 0.02; [1568, 1976, 2349, 2637, 3136, 3951].forEach((f, i) => { const o = A.createOscillator(), g = A.createGain(), t = t0 + i * 0.085; o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.9); o.connect(g).connect(A.destination); o.start(t); o.stop(t + 0.95); }); } catch (e) {} }
  // 받자마자: 지금 보여 줄 수 있으면 연출 뒤에 then(창), 아니면 감춰 두고 then 을 바로
  function reveal(k, then) { if (!rvHere(k)) { rvHold.add(k); applyHomeProps(); return then && then(); } rvStart(k, then); }
  function rvStart(k, then) { const c = C.cam, o = hp[k], cf = RVCFG[k], V = THREE.Vector3; rvHold.delete(k); applyHomeProps(); o.visible = true; o.updateWorldMatrix(true, true);
    let pt, yaw = 0; if (cf.at) { pt = H.door.localToWorld(new V(...cf.at)); const n = H.door.localToWorld(new V(cf.at[0], cf.at[1], cf.at[2] + 1)).sub(pt); yaw = Math.atan2(n.x, n.z); } else { const b = new THREE.Box3().setFromObject(o); pt = b.getCenter(new V()); pt.y = Math.max(0.9, pt.y); yaw = cf.yaw || 0; }   // 벽난로는 오른쪽 벽 — 방 안쪽에서 본다
    yaw = c.yaw + Math.atan2(Math.sin(yaw - c.yaw), Math.cos(yaw - c.yaw));   // 가까운 쪽으로 돈다
    const many = o.children.length > 12, parts = many ? o.children.map(m => ({ m, s: m.scale.clone() })) : [{ m: o, s: o.scale.clone() }];
    for (const q of parts) q.m.scale.setScalar(0.0001);
    rv = { k, t: 0, pt, yaw, d: cf.d, back: { ty: c.ty, tp: c.tp, td: c.td }, parts, then, chimed: false, out: false }; c.show = pt; }
  function rvStep(dt) { const r = rv, c = C.cam; if (!r) return; r.t += Math.min(0.1, dt);
    if (!r.out) { c.show = r.pt; c.ty = r.yaw; c.tp = 0.2; c.td = r.d; }
    const t0 = 1.5, span = 1.3, n = r.parts.length, ease = x => { const a = 1.70158; x -= 1; return 1 + (a + 1) * x * x * x + a * x * x; };
    r.parts.forEach((q, i) => { const st0 = t0 + (n > 1 ? (i / (n - 1)) * span : 0), x = (r.t - st0) / (n > 1 ? 0.32 : 0.8); if (x <= 0) return; const e = x >= 1 ? 1 : Math.max(0.0001, ease(x)); q.m.scale.set(q.s.x * e, q.s.y * e, q.s.z * e);
      if (!q.sp) { q.sp = true; const w = q.m.getWorldPosition(new THREE.Vector3()); if (n > 1) { if (i % 2 === 0) amb.spark(w.x, w.y, w.z, 3, ['#FFE27A', '#FFFFFF', '#FFD25A'], 0.9, 0.9, -0.2); } else amb.spark(r.pt.x, r.pt.y, r.pt.z, 50, ['#FFE27A', '#FFFFFF', '#FFD25A'], 1.6, 1.4, -0.3, 0.4); } });
    if (!r.chimed && r.t >= t0) { r.chimed = true; rvChime(); }
    if (r.t >= t0 + span + 0.45 && !r.burst) { r.burst = true; amb.spark(r.pt.x, r.pt.y + 0.4, r.pt.z, 60, ['#FFE27A', '#FFFFFF', '#FFC8B8', '#FFD25A'], 2.6, 1.3, 0.6, 1); }
    if (r.t >= t0 + span + 1.6 && !r.out) { r.out = true; c.show = null; Object.assign(c, r.back); }
    if (r.t >= t0 + span + 2.1) { for (const q of r.parts) q.m.scale.copy(q.s); rv = null; r.then && r.then(); } }
  // 감춰 둔 장식: 내 집 문 가까이(산타 마을) 또는 집 안에 들어오면
  function rvCheck() { if (rv || !rvHold.size || !C.cam || S.lock) return; const p = player.group.position;
    for (const k of rvHold) { if (!rvHere(k)) continue; if (k === 'garland' || k === 'bulbs') { const w = H.door.getWorldPosition(new THREE.Vector3()); if (Math.hypot(p.x - w.x, p.z - w.z) > 14) continue; } rvStart(k, () => toast({ garland: '가랜드가 내 집 문 앞에 달렸어요', bulbs: '줄 전구가 내 집 문 앞에 달렸어요', fire: '내 집에 벽난로가 놓였어요', tree: '내 집에 미니 트리가 놓였어요' }[k])); return; } }

  // ───────── 선물박스
  const boxWinPick = () => { const a = [...Array(CFG.boxTries).keys()]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, CFG.boxWins); };   // 오늘 당첨될 차례(7번 중 3번)
  const boxDay = () => (st.box[st.day] = st.box[st.day] || { n: 0, win: boxWinPick(), opened: [], sp: false });
  function openBox(b) { const d = boxDay(); if (d.n >= CFG.boxTries) return toast(`오늘은 선물박스를 ${CFG.boxTries}번 다 열었어요 · 내일 또 만나요`);
    const win = d.win.includes(d.n); d.n++; d.opened.push(b.i); b.open = true; b.opening = { t: 0, win }; st.m.boxOpen++;
    if (!win) { evLog('box', { n: d.n }); save(); return later(() => sheet('빈 상자였어요', `오늘 남은 기회 ${CFG.boxTries - d.n}번`, `<div class="xrew dull"><div class="ic">${FX.ICON.empty}</div></div><p class="note" style="font-size:14px">선물박스는 하루 ${CFG.boxTries}번 열 수 있고, 그 가운데 ${CFG.boxWins}번은 꼭 아이템이 나와요.</p><button class="btn p big" style="width:100%;margin-top:10px" data-a="close">다른 상자 찾으러 가기</button>`)); }
    const lack = NORMAL.filter(i => !st.items[i.id]), it = lack.length && Math.random() < CFG.newItemRate ? lack[Math.floor(Math.random() * lack.length)] : NORMAL[Math.floor(Math.random() * NORMAL.length)];
    st.items[it.id] = (st.items[it.id] || 0) + 1; st.m.boxWin++; evLog('box', { n: d.n, item: it.id, dup: st.items[it.id] > 1 ? 1 : 0 }); const first = st.items[it.id] === 1 && RVCFG[it.id]; if (first) rvHold.add(it.id); save(); applyHomeProps(); const left = CFG.boxTries - d.n, show = () => showGain(it.id, st.items[it.id] > 1, `오늘 남은 기회 ${left}번`); later(() => (first ? reveal(it.id, show) : show())); }
  // 상자가 열리는 모습을 본 뒤에 창이 뜬다(결과는 이미 저장됨)
  const later = fn => setTimeout(fn, 780);
  function gain(id, sub) { const dup = !!st.items[id]; st.items[id] = (st.items[id] || 0) + 1; if (!dup && RVCFG[id]) rvHold.add(id); save(); applyHomeProps(); if (!dup && RVCFG[id]) reveal(id, () => showGain(id, dup, sub)); else showGain(id, dup, sub); }
  const roomAt = id => (id === 'garland' || id === 'bulbs' ? '내 집 문 앞에 달렸어요' : '내 집에 놓였어요');
  function showGain(id, dup, sub, top) { const it = IT[id]; if (!dup) FX.confetti(it.special ? 120 : 60);
    const msg = dup ? (!GIFT ? (it.kind === 'pet' ? '같은 친구가 또 왔어요' : '이미 가지고 있는 것이에요') : it.kind === 'pet' ? '같은 친구가 또 왔어요 — 뜨친에게 선물할 수 있어요' : '같은 것이 있어요 — 뜨친에게 선물할 수 있어요') : it.kind === 'room' ? roomAt(id) : it.kind === 'pet' ? (st.pet === id ? '지금부터 마을에서 나를 따라다녀요' : '[아이템]에서 데리고 다닐 친구를 바꿀 수 있어요') : '바로 써 볼 수 있어요';
    const btn = dup ? (GIFT ? `<button class="btn b" data-a="x" data-v="giftPick:${id}">뜨친에게 선물</button>` : '') : it.kind === 'wear' ? `<button class="btn p" data-a="x" data-v="wear:${id}">써 보기</button>` : it.kind === 'pet' && st.pet !== id ? `<button class="btn p" data-a="x" data-v="pet:${id}">데리고 다니기</button>` : '<button class="btn p" data-a="x" data-v="tab:item">모은 아이템 보기</button>';
    sheet(dup ? `${it.name} · 하나 더!` : `${it.name} 획득!`, sub || '', `${top || ''}<div class="xrew"><div class="ic">${FX.ICON[id]}</div>${dup ? `<em>${st.items[id]}개째</em>` : it.special ? '<em>금빛 선물</em>' : ''}</div><p class="note" style="font-size:14px;text-align:center;margin-top:0">${msg}</p><div class="buy">${btn}<button class="btn" data-a="close">닫기</button></div>`);
    if (NORMAL.every(i => st.items[i.id]) && !st.done.collect) setTimeout(() => hit('collect'), 600); }

  // ───────── 산타 가위바위보
  // ───────── 안내 탭 그림 카드(2026-12-14 대표 확정 [이정표 #1-27], 시안 resources/mockups/xmas_info_v1)
  const PETIMG = { rudolph: 'img/xmas_rudolph.png', puppy: 'img/xmas_puppy.png', lamb: 'img/xmas_lamb.png' };
  function infoCards() { const ic = k => FX.ICON2[k] || FX.ICON[k] || '', ch = (k, t, big) => `<div class="ch${big ? ' big' : ''}"><u>${ic(k)}</u><small>${t}</small></div>`,
      pt = k => `<div class="ch pt"><img src="${PETIMG[k]}" alt=""><small>${(ITEMS.find(i => i.id === k) || {}).name || ''}</small></div>`,
      sts = n => '<span class="sts">' + [0, 1, 2, 3, 4].map(i => `<i class="st${i < n ? ' ok' : ''}"></i>`).join('') + '</span>', arw = '<div class="arw">→</div>',
      cd = (no, t, line, vis, more = '') => `<div class="cd"><div class="hd"><em>${no}</em><b>${t}</b></div><div class="vis">${vis}</div><p>${line}</p>${more}</div>`, tip = t => `<p class="tip">${t}</p>`;
    return '<div class="xi">' + [
      cd(1, '언제 하나요', '<b>12월 21일(월)부터 25일(금)까지</b> 닷새 동안이에요.', `<div class="tl one"><div class="bar m"><b>12.21(월) ~ 25(금)</b><small>이벤트 기간</small></div></div><div class="tl2"><span>${ic('gift')}12월 25일 밤 12시 · 트리 앞에서 당첨 발표</span></div>`),
      cd(2, '미션 하나 = 스탬프 1개', '미션은 다섯 가지예요. <b>하나씩 모두</b> 하면 스탬프 5개 완주! 하루에 여러 개 해도 돼요.', `<div class="row5">${ch('note', '트리에 칭찬쪽지')}${ch('runway', '런웨이 걷고 찰칵')}${ch('knit', '온라인 함뜨 10분')}${ch('friend', '뜨친 맺기')}${ch('collect', '선물박스')}</div><div class="arrow">↓</div><div class="cen">${sts(5)}</div>`, tip('같은 미션을 또 해도 스탬프는 한 번만 찍혀요. 뜨친 맺기는 마을 밖에서 맺어도 되고, 12월 21일부터 새로 맺은 뜨친만 쳐요.')),
      cd(3, '마을 곳곳의 선물박스', `하루 <b>${CFG.boxTries}번</b> 열 수 있고 그중 <b>${CFG.boxWins}번</b> 입는 아이템이 나와요. 다섯 가지를 다 모으면 미션 하나 완료!`, `<div class="flow">${ch('box', '선물박스', 1)}${arw}<div class="row5 sm">${NORMAL.map(i => ch(i.id, i.name)).join('')}</div></div>`, tip('아직 없는 것부터 나와서 이틀이면 다섯 가지가 모여요.' + (GIFT ? ' 다 모은 뒤에 또 나오면 뜨친에게 선물할 수 있어요.' : ''))),
      cd(4, `크리스마스 타임 · 매 정각 ${CFG.slotMin}분`, `정각이 되면 ${CFG.slotMin}분 동안 눈이 내리고 트리에 불이 켜져요. <b>산타</b>가 광장을 돌아다니고 <b>금빛 선물박스</b>가 나타나요.`, `<div class="flow">${ch('clock', '매 정각', 1)}${arw}${ch('snow', '눈 · 트리 불빛')}${ch('santa', '산타')}${ch('gold', '금빛 선물박스')}</div>`, tip(`마을에 있으면 정각 ${CFG.soonMin}분 전에 화면 위에 알려 드려요. 휴대폰 알림은 가지 않아요.`)),
      cd(5, '산타와 가위바위보', `산타에게 다가가 가위바위보! <b>이기면 내 집 꾸미기</b>를 하나씩 받아요. 하루 ${CFG.santaTries}판.`, `<div class="flow">${ch('santa', '산타', 1)}<div class="rps">✊ ✌️ ✋</div>${arw}${DECO.map(i => ch(i.id, i.name)).join('')}</div>`, tip('아직 없는 것부터 나와요. 가랜드·줄 전구는 내 집 문 앞에, 벽난로·미니 트리는 집 안에 놓여요.')),
      cd(6, '금빛 선물박스를 열면', '하루 한 번, <b>함께 다니는 친구</b>가 나와요. 금빛 상자를 열면 아기 양이 나올지도!', `<div class="flow">${ch('gold', '금빛 선물박스', 1)}${arw}${PETS.map(i => pt(i.id)).join('')}</div>`, tip('아직 못 만난 친구부터 나와요. 한 번에 한 마리만 데리고 다니고, 아이템 창에서 바꿀 수 있어요.')),
      cd(7, '스탬프 5개 완주 선물', '5개를 다 모으면 모두에게 <b>레벨업쿠션 1만원 할인</b>을 드려요.', `<div class="flow"><div class="cen">${sts(5)}</div>${arw}${ch('gift', '레벨업쿠션<br>할인', 1)}</div>`, tip(`${CFG.announce} 발표 때 지기 채팅으로 할인 링크를 보내 드려요. 그 링크에서 구매하시면 1만원 할인된 가격으로 사실 수 있어요(${CFG.couponUntil}까지).`)),
      cd(8, '경품 추첨', `<b>스탬프 5개를 모두 모은 분</b> 중에서 추첨해요. <b>${CFG.announce}</b>, 큰 트리 앞에서 산타가 발표해요.`, `<div class="pz">${PRIZES.slice(0, 3).map(p => `<div><span>🎁</span><b>${p[2]}</b><small>${p[1].replace('추첨 ', '')}</small></div>`).join('')}</div>`, tip('한 분이 경품 하나만 받아요. 완주한 분이 적으면 있는 만큼만 뽑아요.')),
      cd(9, '당첨 발표', '당첨자는 <b>닉네임으로</b> 발표되고, 당첨된 분께는 지기 채팅으로 안내를 보내 드려요.', `<div class="flow">${ch('santa', '트리 앞 발표', 1)}${arw}${ch('chat', '지기 채팅', 1)}</div>`, tip('그때 못 본 분은 이벤트 창의 [당첨 발표 보기]로 다시 볼 수 있어요.'))
    ].join('') + '</div>'; }
  const RPS = ['가위', '바위', '보'], RE = ['✌️', '✊', '🖐️'], vs = (me, sa, win) => `<div class="xvs"><div class="${win ? 'win' : ''}"><span>${RE[me]}<small>나</small></span></div><b>VS</b><div class="${win ? '' : 'win'}"><span>${RE[sa]}<small>산타</small></span></div></div>`, santaDay = () => (st.santa[st.day] = st.santa[st.day] || { n: 0, win: Math.floor(Math.random() * CFG.santaTries) });
  function openSanta() { const d = santaDay(); santa.wave(); if (d.n >= CFG.santaTries) return santa.say('오늘은 세 판 다 했단다. 내일 또 보자꾸나!', 4);
    sheet('산타와 가위바위보', `오늘 남은 판 ${CFG.santaTries - d.n}번 · 이기면 집 꾸미기`, `<div class="xrps">${RPS.map((r, i) => `<button class="btn line" data-a="x" data-v="rps:${i}"><div><span>${RE[i]}</span>${r}</div></button>`).join('')}</div><p class="note">하루 세 판, 이기면 <b>내 집 꾸미기</b>를 하나 드려요 — ${DECO.map(i => i.name).join(' · ')} 가운데 아직 없는 것부터.</p>`); }
  function rps(v) { const d = santaDay(), win = d.n === d.win, me = +v, sa = win ? (me + 2) % 3 : (me + 1) % 3; d.n++; st.m.santaPlay++; santa.say(RPS[sa] + '!', 3);
    if (!win) { evLog('santa', { r: 'lose', n: d.n }); save(); return sheet('산타가 이겼어요', `나 ${RPS[me]} · 산타 ${RPS[sa]}`, `${vs(me, sa, false)}<p class="note" style="font-size:14px;text-align:center">호호호! 남은 판 ${CFG.santaTries - d.n}번.</p><div class="buy">${d.n < CFG.santaTries ? '<button class="btn p" data-a="x" data-v="santa">한 판 더</button>' : '<button class="btn p" data-a="close">내일 또 만나요</button>'}<button class="btn" data-a="close">닫기</button></div>`); }
    // 이기면 집 꾸미기 하나(2026-12-14 대표 [이정표 #1-26]): 가랜드 · 줄 전구 · 벽난로 · 미니 트리 가운데 아직 없는 것부터, 다 있으면 아무거나(뜨친에게 선물)
    const lack = DECO.filter(i => !st.items[i.id]), it = lack.length ? lack[Math.floor(Math.random() * lack.length)] : DECO[Math.floor(Math.random() * DECO.length)], dup = !!st.items[it.id];
    st.items[it.id] = (st.items[it.id] || 0) + 1; st.m.santaWin++; evLog('santa', { r: 'win', n: d.n, item: it.id, dup: dup ? 1 : 0 }); st.m.got[it.id] = (st.m.got[it.id] || 0) + 1; if (!dup) rvHold.add(it.id); save(); applyHomeProps(); burst(player.group.position, 12); santa.wave();
    const show = () => showGain(it.id, dup, `나 ${RPS[me]} · 산타 ${RPS[sa]} — 이겼어요!`, vs(me, sa, true)); if (dup) show(); else { closeSheet(); reveal(it.id, show); } }

  // ───────── 지정시간 이벤트
  // 크리스마스 타임은 이벤트 기간(12-21~25) 매 정각 10분만(2026-12-15 대표 [이정표 #1-48] "원래 세팅대로" — 12-14 하루 시험용 #1-23 은 뺌)
  const realSlot = () => { const n = new Date(), m = n.getHours() * 60 + n.getMinutes(); return n.getFullYear() === 2026 && n.getMonth() === 11 && n.getDate() >= 21 && n.getDate() <= 25 && CFG.slots.some(([h, mi]) => m >= h * 60 + mi && m < h * 60 + mi + CFG.slotMin); };
  function slotStart(demo) { if (slot) return; slot = { t: 0, demo, shot: false }; cdShown = -1; st.m.slot++; evLog('slot', { demo: demo ? 1 : 0 }); save(); W.xOn = 1; santa.group.visible = city; laySp(); sp.g.visible = !boxDay().sp; sp.opening = null; santa.group.position.set(Math.sin(santaA) * 12.5, 0, Math.cos(santaA) * 12.5);
    banner('지금 큰 트리에 불이 켜졌어요 · 눈이 내려요', 5); if (city && S.area === 'city') amb.lightUp(); setTimeout(() => { if (slot) santa.say('호호호! 메리 크리스마스!', 4); }, 2500); place('크리스마스 타임', '산타가 광장에 왔어요 · 금빛 선물박스를 찾아보세요'); }
  function slotEnd() { if (!slot) return; slot = null; W.xOn = 0.06; santa.group.visible = false; sp.g.visible = false; ban.classList.remove('on'); toast('크리스마스 타임이 끝났어요 · 다음 시간에 또 만나요'); }
  // 트리 앞 단체 사진은 뺌(2026-12-14 대표 [이정표 #1-24] "어디가 앞인지 모르잖아" — 다시 넣지 말 것). 쿠폰은 산타 가위바위보에서만

  // ───────── 경품 추첨 발표(2026-12-16 대표 확정 시안 xmas_draw_v1, schema 232)
  //   추첨은 서버가 12-25 밤 12시에 한 번(xmas_draw_run). 앱은 결과(닉네임만)를 받아 큰 트리 앞에서 산타가 부르는 장면으로 보여 준다 — 이용권 → 쿠션 → 대바늘 순서
  //   그때 마을에 있던 분은 1분 안에 저절로, 못 본 분은 다음에 들어올 때 한 번 + 이벤트 창 [당첨 발표 보기]로 언제든 다시. 테스터에게는 실제 추첨 전까지 리허설 결과가 보인다
  let draw = null, drawOn = false, drawTm = [];
  const DRAWK = 'xmasDrawSeen_v1', DNEED = { needle: '완주한 분 중', cushion: '완주한 분 중', voucher: '완주한 분 중' };
  const dwrap = document.createElement('div'); dwrap.id = 'xdraw'; document.body.appendChild(dwrap);
  const drawKey = () => (draw && draw.test ? 't' : 'r') + (draw && draw.tiers || []).map(t => t.names.join('|')).join('/').length;
  const drawSeen = () => { try { return localStorage.getItem(DRAWK) === drawKey(); } catch (e) { return false; } };
  const drawHd = () => `<div class="hd"><b>🎄 경품 추첨 발표</b><small>크리스마스 이벤트 · ${CFG.announce}${draw.test ? ' · 리허설' : ''}</small></div>`;
  function drawEnd() { drawTm.forEach(clearTimeout); drawTm = []; const mine = draw.mine ? (draw.tiers.find(t => t.k === draw.mine) || {}).prize : '';
    dwrap.innerHTML = `<div class="pan">${drawHd()}${mine ? `<div class="mine">축하해요! <b>${esc(mine)}</b>에 당첨되셨어요<small>지기 채팅을 확인해 주세요</small></div>` : ''}${[...draw.tiers].reverse().map(t => `<div class="dt"><h5>🎁 ${esc(t.prize)} · ${t.names.length}명</h5><p>${t.names.length ? t.names.map(n => `<span>${esc(n)}</span>`).join('') : '<em>해당하는 분이 없어요</em>'}</p></div>`).join('')}<p class="ft">당첨된 분께는 지기 채팅으로 안내를 보내 드려요</p><button class="btn p big" data-d="close">닫기</button></div>`;
    try { localStorage.setItem(DRAWK, drawKey()); } catch (e) { /* 저장이 막힌 브라우저 */ } }
  function drawClose() { drawTm.forEach(clearTimeout); drawTm = []; drawOn = false; dwrap.classList.remove('on'); if (!slot) { W.xOn = 0.06; santa.group.visible = false; } }
  function drawPlay() { if (!draw || !draw.done) return toast(`아직 발표 전이에요 · ${CFG.announce}에 큰 트리 앞에서 만나요`); if (drawOn) return;
    closeSheet(); drawOn = true; dwrap.classList.add('on'); evLog('draw_view', { test: draw.test ? 1 : 0 });
    const inCity = city && S.area === 'city';
    if (inCity) { W.xOn = 1; if (!slot) { const p = player.group.position, a = Math.atan2(p.x, p.z); santa.group.position.set(Math.sin(a) * 6.5, 0, Math.cos(a) * 6.5); santa.group.rotation.y = a; santa.mode = 'idle'; santa.group.visible = true; } santa.wave(); santa.say('호호호! 선물의 주인공을 발표하마!', 5); amb.lightUp(); }
    const seq = draw.tiers.filter(t => t.names.length); let ti = 0; if (!seq.length) return drawEnd();
    const step = () => { if (ti >= seq.length) return drawEnd(); const t = seq[ti++], gap = t.k === 'voucher' ? 650 : 1300;
      dwrap.innerHTML = `<div class="pan">${drawHd()}<div class="sb"><i>🎅</i><span>호호호! ${ti === 1 ? '첫' : ti === seq.length ? '마지막' : '다음'} 선물의 주인공은…</span></div><div class="cd"><small>${DNEED[t.k]} · ${t.names.length}명</small><b>${esc(t.prize)}</b><div class="nm"></div></div><p class="ft">당첨된 분께는 지기 채팅으로 안내를 보내 드려요</p><button class="btn" data-d="skip">건너뛰기</button></div>`;
      const box = dwrap.querySelector('.nm');
      t.names.forEach((n, i) => drawTm.push(setTimeout(() => { const el = document.createElement('span'); el.textContent = n; box.appendChild(el); FX.confetti(t.k === 'needle' ? 90 : 36); if (inCity) { const sp2 = santa.group.position; amb.firework(sp2.x * 0.4, 9 + Math.random() * 4, sp2.z * 0.4); santa.wave(); } }, 1400 + i * gap)));
      drawTm.push(setTimeout(step, 1400 + t.names.length * gap + 1800)); };
    step(); }
  dwrap.addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (!b) return; if (b.dataset.d === 'skip') drawEnd(); else drawClose(); });
  function drawTry() { if (!draw || !draw.done || drawOn || drawSeen()) return; const sw = document.getElementById('sheetWrap'), wl = document.getElementById('xwel');
    if (!city || S.area !== 'city' || (sw && sw.className) || S.seat || S.closet || S.lock || rv || (wl && wl.classList.contains('on'))) return void setTimeout(drawTry, 2500); drawPlay(); }
  async function drawPull() { if (!SRV) return; const r = await rpcW('xmas_draw_get'); if (!r) return; draw = r; if (r.done && !drawSeen()) drawTry(); }
  if (q.has('evdraw')) { draw = { done: true, test: true, mine: q.get('evdraw') || null, tiers: [{ k: 'voucher', prize: '실 구매 5천원 이용권', names: WISHES.slice(0, 10).map(w => w[0]) }, { k: 'cushion', prize: '레벨업 쿠션', names: ['솜사탕', '뜨개하는고양이', 'さくら'] }, { k: 'needle', prize: '대바늘 세트', names: ['감자', 'Youngjae Park'] }] }; setTimeout(drawTry, 1500); }   // 시안 확인용

  // ───────── 이벤트 창
  const tabs = () => `<div class="tabs">${[['stamp', '스탬프'], ['item', '아이템'], ['info', '안내']].map(([k, t]) => `<button class="${tab === k ? 'on' : ''}" data-a="x" data-v="tab:${k}">${t}</button>`).join('')}</div>`;
  function open(t) { if (t) tab = t; if (tab === 'coupon') tab = 'stamp';   // 쿠폰 탭은 뺌(2026-12-16 대표 확정 시안 xmas_coupon_v1 — 선물은 스탬프 탭 맨 위 칸으로)
    const ph = phase(), d = today(); let body;
    if (tab === 'stamp') {
      body = `${draw && draw.done ? '<button class="btn p big" style="width:100%;margin-bottom:10px" data-a="x" data-v="draw">당첨 발표 보기</button>' : ''}${stampRow(stampNew)}<div class="xbar"><b style="width:${st.stamps / CFG.stampNeed * 100}%"></b></div>`; stampNew = false;
      body += st.complete ? `<div class="xgift ok"><u>🎉</u><div><b>완주했어요!</b><small>레벨업쿠션 1만원 할인 쿠폰 · ${draw && draw.done ? '지기 채팅으로 보내 드려요' : CFG.announce + ' 발표 때 지기 채팅으로 보내 드려요'}</small></div></div>` : `<div class="xgift"><u>🎁</u><div><b>5개를 모으면 레벨업쿠션 1만원 할인</b><small>${CFG.announce} 발표 때 지기 채팅으로 보내 드려요</small></div></div>`; body += `
<p class="note" style="margin:0 2px 10px;font-size:13px">${ph === 'end' ? (draw && draw.done ? '이벤트가 끝났어요 · 위의 <b>[당첨 발표 보기]</b>로 발표를 다시 볼 수 있어요' : `이벤트가 끝났어요 · 당첨 발표는 <b>${CFG.announce}</b>, 큰 트리 앞에서 산타가 해요`) : st.complete ? `미션을 모두 마쳤어요 · 추첨 발표는 <b>${CFG.announce}</b>, 큰 트리 앞에서!` : `미션 하나에 스탬프 한 개 — <b>다섯 가지를 모두</b> 하면 완주예요`}</p>`
        + MISSIONS.map(([id, name, how]) => { const ok = ever(id), off = ph === 'end' || (ph === 'knit' && id !== 'knit'); return `<div class="xm ${ok ? 'ok' : ''}" style="${off ? 'opacity:.45' : ''}"><i>${ok ? '✓' : ''}</i><div><b>${name}</b><small>${how}${id === 'collect' ? ` · ${NORMAL.filter(i => st.items[i.id]).length}/${NORMAL.length}` : ''}</small></div>${id === 'collect' ? '<button class="btn b" data-a="x" data-v="tab:item">아이템 보기</button>' : ''}</div>`; }).join('')
        + `<p class="note">하루에 여러 개 해도 돼요. 스탬프 5개를 모두 모은 분 중에서 경품을 추첨해요. 자세한 것은 [안내]에서.</p>`; }
    else if (tab === 'item') { const d2 = boxDay();
      const card = it => { const n = st.items[it.id] || 0, on = it.kind === 'wear' ? st.wear.includes(it.id) : st.pet === it.id; return `<div class="xc ${n ? '' : 'no'}${it.special ? ' sp' : ''}"><u>${FX.ICON[it.id]}</u><b>${it.name}</b><small>${it.kind === 'pet' ? '따라다니는 친구' : it.kind === 'room' ? (it.id === 'garland' || it.id === 'bulbs' ? '내 집 문 앞' : '내 집 안') : '캐릭터'}</small>${n > 1 ? `<em>${n}</em>` : ''}${n && it.kind === 'wear' ? `<button class="btn ${on ? 'p' : 'line'}" data-a="x" data-v="wear:${it.id}">${on ? '쓰는 중' : '쓰기'}</button>` : ''}${n && it.kind === 'pet' ? `<button class="btn ${on ? 'p' : 'line'}" data-a="x" data-v="pet:${it.id}">${on ? '함께 다니는 중' : '데리고 다니기'}</button>` : ''}${GIFT && n > 1 ? `<button class="btn b" data-a="x" data-v="giftPick:${it.id}">선물하기</button>` : ''}</div>`; };
      body = `<p class="note" style="margin:0 2px 10px;font-size:13px">마을 곳곳의 선물박스를 열어 보세요. 오늘 남은 기회 <b>${CFG.boxTries - d2.n}번</b></p>${GROUPS.map(([k, t]) => `<div class="xh"${k === 'wear' ? ' style="margin-top:0"' : ''}>${t}</div><div class="xg">${ITEMS.filter(i => i.kind === k).map(card).join('')}</div>`).join('')}<p class="note">${GIFT ? '같은 것이 또 나오면 <b>뜨친에게 선물</b>할 수 있어요. ' : ''}산타·금빛 선물박스는 크리스마스 타임(매 정각 ${CFG.slotMin}분)에만 나와요. 친구는 한 번에 하나만 데리고 다녀요.</p>`; }
    else body = infoCards();   // 안내 탭은 그림 카드 아홉 장(2026-12-14 대표 확정 [이정표 #1-27] "스크롤이 길더라도 이미지가 들어가 있으면 더 생생하게" — 시안 xmas_info_v1)
    if (!appEv && liveDay() == null) body += `<div class="xdemo"><p>시안 확인용 — 실제 앱에는 없는 버튼이에요 · 지금 <b>${CFG.days[st.day]}</b></p><div><button class="btn" data-a="x" data-v="next">다음 날로</button><button class="btn" data-a="x" data-v="slot">${slot ? '크리스마스 타임 끝내기' : '크리스마스 타임 시작'}</button><button class="btn" data-a="x" data-v="stat">운영 기록</button><button class="btn" data-a="x" data-v="reset">처음으로</button></div></div>`;
    sheet('크리스마스 이벤트', `${CFG.days[st.day]} · 스탬프 ${st.stamps}/${CFG.stampNeed}`, tabs() + body); }
  const SK = [
    '<svg viewBox="0 0 24 24"><path d="M12 2.500l2.900 6.200 6.600.800-4.900 4.600 1.300 6.600L12 17.400 6.100 20.700l1.300-6.600-4.900-4.600 6.600-.800z" fill="#E9B93B"/></svg>',
    '<svg viewBox="0 0 24 24"><path d="M12 21C4.500 15.500 2 11.500 3.500 7.500 5 4 9.500 4 12 7.500 14.500 4 19 4 20.500 7.500 22 11.500 19.500 15.500 12 21z" fill="#C8362B"/></svg>',
    '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round"><circle cx="11" cy="12" r="8" fill="#3E6B48"/><path d="M5 9c4 1 8 4 10 9M4 13c3 0 7 2 9 6M8 5c4 2 8 6 9 11" stroke="#DDE8D6" stroke-width="1.500"/><path d="M17 17c2 1 3 3 5 3" stroke="#3E6B48" stroke-width="2"/></svg>',
    '<svg viewBox="0 0 24 24" fill="none" stroke="#5A8FC8" stroke-width="2" stroke-linecap="round"><path d="M12 2v20M3.300 7l17.400 10M20.700 7L3.300 17M12 6l-2.500-2.500M12 6l2.500-2.500M12 18l-2.500 2.500M12 18l2.500 2.500"/></svg>'];
  const HINT = ['끝까지 완성한 나, 정말 잘했어', '풀고 다시 뜬 끈기 칭찬해', '올해 뜨개를 시작한 나 대견해', '한 해 동안 수고 많았어'];
  const BADW = /(\d[\s.\-]?){8,}|https?:|www\.|\.com|\.kr|@|카톡|오픈\s*채팅|텔레그램|계좌/i;
  const canWish = () => phase() !== 'end' && (SRV ? srv.can : (st.wishDay[st.day] || 0) < CFG.wishPerDay);
  const likesOf = w => SRV ? (w.likes || 0) : Math.min(30, Math.floor((Date.now() - w.at) / 15000) + Math.max(0, st.day - w.day) * 4);   // 시안: 이웃들의 응원이 시간이 갈수록 쌓인다(앱에서는 서버가 센 수)
  let wc = 1, ws = 0, wEdit = -1; let postDraft = null;
  const noteCard = (w, o = {}) => `<div class="xnote${o.me ? ' me' : ''}" style="background:${PC[w.c % 4]};--r:${o.r || 0}deg"><i class="sk">${SK[w.s % 4]}</i><p>${esc(w.t)}</p><div class="ft"><small>${o.me ? '내 쪽지' : esc(w.n)}</small>${o.foot || ''}</div></div>`;
  const composer = (w, idx) => `<div class="xpaper" id="xpaper" style="background:${PC[wc]}"><i class="sk" id="xsk">${SK[ws]}</i><textarea id="xwish" maxlength="${CFG.wishMax}" rows="2" placeholder="올해 수고한 나에게 칭찬 한마디">${w ? esc(w.t) : ''}</textarea><small id="xcnt">${w ? w.t.length : 0}/${CFG.wishMax}</small></div>
<div class="xpick"><span>종이</span>${PC.map((c, i) => `<button class="pc${i === wc ? ' on' : ''}" style="background:${c}" data-a="x" data-v="wc:${i}" aria-label="종이 색 ${i + 1}"></button>`).join('')}<span style="margin-left:8px">장식</span>${SK.map((v, i) => `<button class="ps${i === ws ? ' on' : ''}" data-a="x" data-v="ws:${i}">${v}</button>`).join('')}</div>
${w ? '' : `<div class="xhint">${HINT.map((h, i) => `<button data-a="x" data-v="wx:${i}">${h}</button>`).join('')}</div>`}
<button class="btn p big" style="width:100%" data-a="x" data-v="${w ? 'wsave:' + idx : 'wish'}">${w ? '고친 쪽지 다시 걸기' : '트리에 걸기'}</button>${w ? '<button class="btn" style="width:100%;margin-top:6px" data-a="x" data-v="wboard">그만두기</button>' : ''}`;
  function openNote(w, mine) { if (!G.visible || !city || S.area !== 'city' || S.seat) return false; const i = myW().indexOf(w);
    if (mine) sheet('내 칭찬쪽지', '트리에 걸린 내 쪽지예요', `<div class="xmine one">${noteCard(w, { me: 1, r: -1.5, foot: `<span class="xlk got">♥ ${likesOf(w)}</span>` })}</div><div class="buy">${i >= 0 ? `<button class="btn p" data-a="x" data-v="wshot:${i}">사진으로 남기기</button>` : ''}<button class="btn" data-a="x" data-v="wboard">칭찬 나무 전체 보기</button></div>`);
    else { if (SRV ? !srv.others.includes(w) : !nbList().includes(w)) return false; const key = nbKey(w);
      sheet(`${esc(w.n)} 님의 칭찬쪽지`, '마음에 들면 ♥ 로 박수를 보내 보세요', `<div class="xmine one">${noteCard(w, { r: 1.5, foot: `<button class="xlk${isLiked(w) ? ' on' : ''}" data-a="x" data-v="wl:${key}">♥ <b>${likeN(w)}</b></button><button class="xrp" data-a="x" data-v="wr:${key}">신고</button>` })}</div><div class="buy"><button class="btn" data-a="x" data-v="wboard">칭찬 나무 전체 보기</button></div>`); }
    return true; }
  const seenOf = w => (SRV ? +wseen[w.id] || 0 : w.seen || 0);
  function openWish(edit = -1) { wEdit = edit; if (SRV && Date.now() - srv.t > 8000) { srv.t = Date.now(); loadW(false, true).then(() => { const sh = document.getElementById('sheetWrap'); const inp = document.getElementById('xwish'); if (wEdit < 0 && sh && sh.classList.contains('on') && document.querySelector('#sheet .xboard, #sheet .xempty') && !(inp && inp.value)) openWish(); }); }   // 쓰던 글이 있으면 다시 그리지 않는다
    const MY = myW(), can = canWish(), ew = edit >= 0 ? MY[edit] : null; if (ew) { wc = ew.c; ws = ew.s; }
    const nb = nbList(), total = SRV ? srv.total : nb.length + MY.length, got = MY.reduce((a, w) => a + likesOf(w), 0), fresh = MY.reduce((a, w) => a + Math.max(0, likesOf(w) - seenOf(w)), 0);
    const mine = MY.map((w, i) => noteCard(w, { me: 1, r: i % 2 ? 1.5 : -1.5, foot: `<span class="xlk got">♥ ${likesOf(w)}</span>` }) + `<div class="xmy">${canEdit(w) ? `<button data-a="x" data-v="wedit:${i}">고쳐 쓰기</button>` : ''}<button data-a="x" data-v="wshot:${i}">사진으로 남기기</button><button data-a="x" data-v="wdel:${i}">내리기</button></div>`).join('');
    const others = nb.map((w, i) => noteCard(w, { r: [-2, 1.5, -1, 2.5][i % 4], foot: `<button class="xlk${isLiked(w) ? ' on' : ''}" data-a="x" data-v="wl:${nbKey(w)}">♥ <b>${likeN(w)}</b></button><button class="xrp" data-a="x" data-v="wr:${nbKey(w)}">신고</button>` })).join('');
    sheet(ew ? '쪽지 고쳐 쓰기' : '칭찬 나무', ew ? '오늘 건 쪽지는 오늘 안에 고칠 수 있어요' : `트리에 걸린 쪽지 ${total}장${MY.length ? ` · 내 쪽지에 응원 ${got}개` : ''}`,
      ew ? composer(ew, edit) : `${can ? composer() : `<p class="note" style="font-size:13.5px;margin:0 2px 8px">${phase() === 'end' ? '이벤트가 끝났어요 · 쪽지는 계속 읽을 수 있어요.' : SRV && !srv.ids ? '쪽지를 불러오고 있어요' : '오늘은 쪽지를 걸었어요 · 내일 또 한 장 걸 수 있어요.'}</p>`}${mine ? `<div class="xh">내 쪽지${fresh ? ` <em class="xnew">새 응원 ${fresh}</em>` : ''}</div><div class="xmine">${mine}</div>` : ''}<div class="xh">이웃들의 칭찬 <small style="font-weight:600;color:#55604F">서로의 한 해에 ♥ 박수를 보내 보세요</small></div>${others ? `<div class="xboard">${others}</div>` : `<p class="note xempty" style="text-align:center;margin:10px 0">${SRV && !srv.ids ? '쪽지를 불러오고 있어요' : '아직 걸린 이웃 쪽지가 없어요 · 첫 쪽지를 걸어 보세요'}</p>`}<p class="note">쪽지는 산타 마을의 모든 이웃이 함께 읽어요. 연락처·링크·광고는 적을 수 없어요.</p>`);
    if (SRV) { MY.forEach(w => { wseen[w.id] = likesOf(w); }); try { localStorage.setItem(SEENK, JSON.stringify(wseen)); } catch (e) { /* 저장이 막힌 브라우저 */ } } else { st.wishes.forEach(w => { w.seen = likesOf(w); }); save(); }
    const inp = document.getElementById('xwish'); if (inp) { inp.addEventListener('keydown', e => e.stopPropagation()); inp.addEventListener('input', () => { inp.value = inp.value.replace(/\n/g, ' '); document.getElementById('xcnt').textContent = `${inp.value.length}/${CFG.wishMax}`; }); } }
  const wishText = () => { const inp = document.getElementById('xwish'); if (!inp) return null; const t = (inp.value || '').replace(/\s+/g, ' ').trim().slice(0, CFG.wishMax); if (!t) { toast('칭찬을 한 줄 적어 주세요'); return null; } if (BADW.test(t)) { toast('연락처·링크·광고는 쪽지에 적을 수 없어요'); return null; } return t; };
  async function hangWish(t) { const p = player.group.position; let a = Math.atan2(p.x, p.z); for (let k = 0; k < 12 && myW().some(o => Math.abs(Math.atan2(Math.sin(o.a - a), Math.cos(o.a - a))) < 0.2); k++) a += 0.23;   // 먼저 건 내 쪽지와 겹치지 않게 옆 가지로
    const w = { t, c: wc, s: ws, day: st.day, at: Date.now(), a, seen: 0 };
    if (SRV) { if (srv.putting) return; srv.putting = true; const r = await rpcW('xmas_wish_put', { p_text: t, p_paper: wc, p_deco: ws, p_ang: a }); srv.putting = false;
      if (!r || !r.ok) { if (r && r.why === 'today') srv.can = false; return toast(whyMsg(r)); }
      Object.assign(w, { id: r.id, today: true, likes: 0 }); srv.mine.unshift(w); srv.can = false; srv.total++; wseen[w.id] = 0; }
    else { st.wishes.unshift(w); }
    st.wishDay[st.day] = (st.wishDay[st.day] || 0) + 1; evLog('wish_put', {}); save(); closeSheet(); toast('칭찬쪽지를 걸고 있어요'); hit('wish');
    const here = city && S.area === 'city'; if (!here) { layTags(); return; }
    player.face = Math.atan2(-p.x, -p.z); player.wave();
    flyTag(w, new THREE.Vector3(p.x, p.y + 2.1, p.z), posOf(w).p, true, () => { layTags(); banner('칭찬쪽지가 트리에 걸렸어요', 3); log('마을', '나 님이 트리에 칭찬쪽지를 걸었어요');
      // 가까이 있던 이웃들이 함께 봐 준다
      people.filter(n => !n.staff && !n.mq && n.area === 'city' && n.av.group.visible && n.av.group.position.distanceTo(p) < 9).slice(0, 3).forEach((n, i) => setTimeout(() => { n.av.wave(); n.av.say(['올해 정말 수고했어요!', '저도 박수 보내요 ♥', '와, 예쁜 쪽지네요'][i % 3], 4); }, 500 + i * 900));
      setTimeout(() => { if (document.getElementById('sheetWrap').classList.contains('on') || myW()[0] !== w) return;
        sheet('쪽지를 걸었어요', '이웃들이 트리를 지나며 함께 읽어요', `<div class="xmine one">${noteCard(w, { me: 1, r: -2 })}</div><p class="note" style="text-align:center;font-size:13.5px">응원(♥)이 오면 [칭찬쪽지 보기]에서 알려 드려요.</p><div class="buy"><button class="btn p" data-a="x" data-v="wshot:0">사진으로 남기기</button><button class="btn" data-a="x" data-v="wboard">이웃 칭찬 읽기</button></div>`); }, 1700); }); }
  // 쪽지가 걸린 트리 앞에서 한 장 — 찍은 사진은 [커뮤니티에 올리기]로 이어진다
  function wishShot(i) { const w = myW()[i]; if (!w) return; if (!(city && S.area === 'city')) return toast('산타 마을 트리 앞에서 찍을 수 있어요');
    const pw = posOf(w), a = pw.a, tp = pw.p, up = Math.max(0, tp.y - 2.3), p = player.group.position, A = C.camera.aspect, band = A < 4 / 3 ? A * 3 / 4 : 1, cm = new THREE.PerspectiveCamera(2 * Math.atan(Math.tan(21 * Math.PI / 180) / band) * 180 / Math.PI, A, 0.1, 1500);   // 화면이 세로든 가로든 가운데 4:3 만 잘라 같은 구도로
    const keep = { x: p.x, z: p.z, r: player.group.rotation.y }; p.x = Math.sin(a - 0.13) * 8.3; p.z = Math.cos(a - 0.13) * 8.3;   // 사진 속에서는 내 쪽지 옆에 선다(찍고 나면 제자리로)
    cm.position.set(Math.sin(a + 0.02) * (12.2 + up * 0.5), 1.9 + up * 0.55, Math.cos(a + 0.02) * (12.2 + up * 0.5)); cm.lookAt(tp.x * 0.45 + p.x * 0.55, 1.7 + up * 0.5, tp.z * 0.45 + p.z * 0.55); player.group.rotation.y = Math.atan2(cm.position.x - p.x, cm.position.z - p.z);
    for (const o of [C.sky, C.stars]) if (o) o.position.copy(cm.position); const pk = tags.children.find(m => m.userData.w === w); if (pk) pk.scale.setScalar(2.1);
    // 사진에는 나와 내 쪽지가 가려지지 않게: 선물 상자·이웃의 작품 카드·사진기 앞을 막는 이웃은 잠깐 숨긴다
    const hid = []; const hide = o => { if (o && o.visible) { o.visible = false; hid.push(o); } };
    for (const b of [...boxes, sp]) hide(b.g); for (const n of people) { for (const c of Object.values(n.cards || {})) hide(c); const q2 = n.av.group.position; if (n.area === 'city' && (q2.distanceTo(p) < 3.2 || Math.hypot(q2.x - cm.position.x, q2.z - cm.position.z) < 5.5)) hide(n.av.group); } if (pet.visible) hide(pet);
    player.group.updateMatrixWorld(true); C.renderer.render(scene, cm); const cw = C.canvas.width, ch = C.canvas.height, sw = A < 4 / 3 ? cw : Math.round(ch * 4 / 3), sh = A < 4 / 3 ? Math.round(cw * 3 / 4) : ch, cv = document.createElement('canvas'); cv.width = 960; cv.height = 720;
    cv.getContext('2d').drawImage(C.canvas, (cw - sw) / 2, (ch - sh) / 2, sw, sh, 0, 0, 960, 720); const url = cv.toDataURL('image/jpeg', 0.88); if (pk) pk.scale.setScalar(1); for (const o of hid) o.visible = true; p.x = keep.x; p.z = keep.z; player.group.rotation.y = keep.r;
    flash.classList.add('on'); setTimeout(() => flash.classList.remove('on'), 60); st.m.wishShot++; save();
    sheet('칭찬쪽지 인증샷', '내 쪽지가 걸린 트리 앞에서', `<div class="hero xpol" style="aspect-ratio:auto"><img src="${url}" alt=""><div class="cap">${SK[w.s % 4]}<span>${esc(w.t)}</span></div></div><div class="buy"><button class="btn p" data-a="x" data-v="post">커뮤니티에 올리기</button><button class="btn" data-a="x" data-v="wboard">칭찬 나무로</button></div>`); }
  const friends = () => people.filter(n => C.isBuddy(n.id) && !n.src);

  ACT.x = v => { const [k, a] = String(v).split(':');
    if (k === 'tab') { evLog('tab', { t: a }); open(a); }
    else if (k === 'draw') drawPlay();
    else if (k === 'wear') { const HEAD = ['hat', 'band']; if (st.wear.includes(a)) st.wear = st.wear.filter(x => x !== a); else { if (HEAD.includes(a)) st.wear = st.wear.filter(x => !HEAD.includes(x)); st.wear.push(a); } evLog('wear', { id: a, on: st.wear.includes(a) ? 1 : 0 }); save(); dressMe(); C.spin(); open('item'); }
    else if (k === 'giftPick') { const fs = friends(); sheet(`${IT[a].name} 선물하기`, '뜨친에게만 보낼 수 있어요', fs.length ? fs.map(n => `<div class="xm"><i style="background:${n.look.hair}"></i><div><b>${n.name}</b><small>뜨친 · 뜨개 ${n.lv}단계</small></div><button class="btn p" data-a="x" data-v="gift:${a}|${n.id}">보내기</button></div>`).join('') : '<p class="note" style="text-align:center;padding:24px 0;font-size:13.5px">아직 뜨친이 없어요.<br>마을에서 이웃을 눌러 뜨친 신청을 해 보세요.</p>'); }
    else if (k === 'gift') { const [id, nid] = a.split('|'), n = people.find(p => p.id === nid); if ((st.items[id] || 0) < 2) return; st.items[id]--; st.m.gift = (st.m.gift || 0) + 1; evLog('gift', { id }); closeSheet(); toast(`${n.name}님에게 ${IT[id].name} 선물을 보냈어요`); n.av.wave(); n.av.say('고마워요! 🎁', 4); log(n.name, '선물 고마워요!');
      const lack = NORMAL.filter(i => !st.items[i.id]); if (lack.length && !st.gave[st.day]) { st.gave[st.day] = 1; save(); setTimeout(() => gain(lack[0].id, `${n.name}님이 답례를 보냈어요`), 2600); } else save(); }
    else if (k === 'santa') openSanta(); else if (k === 'rps') rps(a);
    else if (k === 'pet') { if (!st.items[a] || !IT[a] || IT[a].kind !== 'pet') return; st.pet = st.pet === a ? '' : a; evLog('pet', { id: st.pet, tap: a }); save(); applyPet(); toast(st.pet ? `${IT[a].name}와 함께 다녀요` : `${IT[a].name}는 집에서 쉬어요`); open('item'); }
    else if (k === 'use') { const c = st.coupons[+a]; if (!c || c.used) return; c.used = true; st.m.used[c.k] = (st.m.used[c.k] || 0) + 1; evLog('coupon_use', { k: c.k }); save();
      const useSheet = () => sheet(`${COUPON[c.k][0]} 쿠폰을 썼어요`, '다음 온라인 함뜨에서 30분이 더해져요', `<p class="note" style="font-size:14px;color:#22362A"><b>이 기능, 다음에도 쓰고 싶으세요?</b></p>${[['yes', '꼭 쓰고 싶어요'], ['some', '가끔은 쓸 것 같아요'], ['no', '없어도 괜찮아요']].map(([v2, t]) => `<button class="q" data-a="x" data-v="again:${c.k}|${v2}">${t}</button>`).join('')}`); useSheet(); }
    else if (k === 'again') { st.m.again[a] = (st.m.again[a] || 0) + 1; evLog('again', { a }); save(); toast('알려 주셔서 고마워요'); open('stamp'); }
    else if (k === 'wish') { if (!canWish()) return; const t = wishText(); if (t) hangWish(t); }
    else if (k === 'wc') { wc = +a; const el = document.getElementById('xpaper'); if (el) el.style.background = PC[wc]; document.querySelectorAll('#sheet .pc').forEach((b, i) => b.classList.toggle('on', i === wc)); }
    else if (k === 'ws') { ws = +a; const el = document.getElementById('xsk'); if (el) el.innerHTML = SK[ws]; document.querySelectorAll('#sheet .ps').forEach((b, i) => b.classList.toggle('on', i === ws)); }
    else if (k === 'wx') { const inp = document.getElementById('xwish'); if (inp) { inp.value = HINT[+a]; inp.dispatchEvent(new Event('input')); inp.focus(); } }
    else if (k === 'wboard') { evLog('wish_read', {}); openWish(); }
    else if (k === 'wedit') { const w = myW()[+a]; if (w && canEdit(w)) openWish(+a); }
    else if (k === 'wsave') { const w = myW()[+a], t = wishText(); if (!w || !t) return; evLog('wish_edit', {});
      if (SRV) { rpcW('xmas_wish_put', { p_text: t, p_paper: wc, p_deco: ws, p_ang: w.a, p_id: w.id }).then(r => { if (!r || !r.ok) return toast(whyMsg(r)); w.t = t; w.c = wc; w.s = ws; layTags(); toast('쪽지를 고쳐 걸었어요'); openWish(); }); return; }
      w.t = t; w.c = wc; w.s = ws; save(); layTags(); toast('쪽지를 고쳐 걸었어요'); openWish(); }
    else if (k === 'wdel') { const w = myW()[+a]; if (!w) return; sheet('이 쪽지를 내릴까요?', '내린 쪽지는 되돌릴 수 없어요', `<div class="xmine one">${noteCard(w, { me: 1 })}</div><div class="buy"><button class="btn" data-a="x" data-v="wboard">취소</button><button class="btn" style="background:#C8362B;color:#fff" data-a="x" data-v="wdelok:${a}">내리기</button></div>`); }
    else if (k === 'wdelok') { const w = myW()[+a]; if (!w) return; evLog('wish_del', {});
      if (SRV) { rpcW('xmas_wish_del', { p_id: w.id }).then(ok => { if (!ok) return toast('잠시 뒤 다시 해 주세요'); const j = srv.mine.indexOf(w); if (j >= 0) srv.mine.splice(j, 1); srv.total = Math.max(0, srv.total - 1); layTags(); toast('쪽지를 내렸어요'); openWish(); }); return; }
      st.wishes.splice(+a, 1); save(); layTags(); toast('쪽지를 내렸어요'); openWish(); }
    else if (k === 'wshot') { evLog('wish_shot', {}); wishShot(+a); }
    else if (k === 'wl') { const w = nbFind(a); if (!w) return; const on = !isLiked(w); evLog('wish_like', { on: on ? 1 : 0 });
      if (SRV) { w.liked = on; w.likes = Math.max(0, w.likes + (on ? 1 : -1)); if (on) st.m.wishLike++; rpcW('xmas_wish_like', { p_id: w.id, p_on: on }).then(n => { if (typeof n === 'number' && w.liked === on && n >= (on ? 1 : 0)) { w.likes = n; const b2 = document.querySelector(`#sheet .xlk[data-v="wl:${a}"] b`); if (b2) b2.textContent = n; } }); }
      else if (on) { st.liked[w.n] = 1; st.m.wishLike++; } else delete st.liked[w.n];
      save(); const b = document.querySelector(`#sheet .xlk[data-v="wl:${a}"]`); if (b) { b.classList.toggle('on', on); b.querySelector('b').textContent = likeN(w); if (on) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); } } }
    else if (k === 'wr') { const w = nbFind(a); if (!w) return; sheet('이 쪽지를 신고할까요?', '신고한 쪽지는 내 화면에서 바로 가려져요', `<div class="xmine one">${noteCard(w)}</div><div class="buy"><button class="btn" data-a="x" data-v="wboard">취소</button><button class="btn" style="background:#C8362B;color:#fff" data-a="x" data-v="wrok:${a}">신고하기</button></div>`); }
    else if (k === 'wrok') { const w = nbFind(a); if (!w) return; evLog('wish_report', {}); if (SRV) { rpcW('xmas_wish_report', { p_id: w.id }); const j = srv.others.indexOf(w); if (j >= 0) srv.others.splice(j, 1); } else st.hide[w.n] = 1; save(); layTags(); toast('신고가 접수되었어요 · 운영 정책에 따라 확인한 뒤 조치할게요'); openWish(); }
    else if (k === 'invite') { try { navigator.clipboard && navigator.clipboard.writeText('https://app.knitup.co.kr/').catch(() => {}); } catch (e) { /* 복사 권한 없음 */ } toast('초대 링크를 복사했어요 (시안: 친구가 가입한 것으로)'); hit('invite'); open('stamp'); }
    // 커뮤니티에 올리기 = 앱 커뮤니티의 일반 글(2026-12-11 대표). 올리기 전에 글 모양을 한 번 보여 준다. 시안에서는 실제로 올라가지 않음
    else if (k === 'post') { const im = document.querySelector('#sheet .hero img'), cap = document.querySelector('#sheet .xpol .cap span'); if (!im) return; const hp2 = document.querySelector('#sheet .hero[data-post]'); postDraft = { run: !!(hp2 && hp2.dataset.run), img: im.src, text: hp2 ? hp2.dataset.post : cap ? `트리에 칭찬쪽지를 걸었어요\n“${cap.textContent}”` : '뜨개 마을 산타 마을에 다녀왔어요' };
      sheet('커뮤니티에 올리기', '커뮤니티 › 최신에 일반 글로 올라가요', `<div class="xpost"><div class="who"><i>나</i><b>나</b><small>방금 · 뜨개 마을에서</small></div><p>${esc(postDraft.text).replace(/\n/g, '<br>')}</p><img src="${postDraft.img}" alt=""></div><div class="buy"><button class="btn" data-a="close">취소</button><button class="btn p" data-a="x" data-v="postok">올리기</button></div>${postDraft.run ? '<p class="note">올리면 [런웨이] 미션도 함께 돼요.</p>' : ''}`); }
    else if (k === 'postok') { if (!postDraft) return; let app = false; try { app = window.parent !== window && typeof window.parent.townPost === 'function'; if (app) window.parent.townPost(postDraft.img, postDraft.text); } catch (e) { /* 앱 밖(시안) */ } const run = postDraft.run; evLog('post', { run: run ? 1 : 0, app: app ? 1 : 0 }); postDraft = null; closeSheet(); if (!app) toast('커뮤니티 › 최신에 올렸어요 (시안)'); hit(run ? 'runway' : 'shot'); }   // 런웨이 표지는 [런웨이] 미션(2026-12-14 대표 [이정표 #1-16])   // 앱 안: 앱의 글쓰기 화면을 사진·글이 든 채로 연다(올리기는 회원이 누름)
    else if (k === 'next') { st.day = Math.min(CFG.days.length - 1, st.day + 1); save(); slotEnd(); layBoxes(); open('stamp'); }
    else if (k === 'slot') { closeSheet(); if (slot) slotEnd(); else { banner('곧 정각 · 큰 트리 광장에 눈이 내려요', 3.5); setTimeout(() => slotStart(true), 3800); } }
    else if (k === 'reset') { st = blank(); rvHold.clear(); save(); slotEnd(); layBoxes(); nbShown = Math.min(8, NB.length); layTags(); dressMe(); applyHomeProps(); applyPet(); greet = null; badge(); open('stamp'); }
    else if (k === 'stat') { const m = st.m, r = (a2, b) => b ? Math.round(a2 / b * 100) + '%' : '—', row = (a2, b) => `<tr><td>${a2}</td><td>${b}</td></tr>`;
      sheet('운영 기록 (시안)', '이 기기에서 쌓인 숫자 — 실제로는 서버가 모아요', `<table class="xt">${row('마을 방문', m.visit + '번')}${row('스탬프', st.stamps + '개' + (st.complete ? ' · 완주' : ''))}${MISSIONS.map(([id, n]) => row('미션 · ' + n, (m.mission[id] || 0) + '번')).join('')}${row('선물박스', `${m.boxOpen}번 열어 ${m.boxWin}번 당첨`)}${row('뜨친에게 선물', (m.gift || 0) + '번')}${row('칭찬쪽지', `${myW().length}장 · 응원 보냄 ${m.wishLike}번 · 인증샷 ${m.wishShot}번`)}${row('산타 게임', `${m.santaPlay}판 · ${m.santaWin}번 이김`)}${row('크리스마스 타임 참여', m.slot + '번')}${Object.keys(COUPON).map(k2 => row('쿠폰 · ' + COUPON[k2][0], `받음 ${m.got[k2] || 0} · 씀 ${m.used[k2] || 0} (${r(m.used[k2] || 0, m.got[k2] || 0)})`)).join('')}${row('다시 쓰고 싶다', Object.entries(m.again).map(([k2, n]) => `${k2.replace('|', ' ')} ${n}`).join(' · ') || '—')}</table><button class="btn p big" style="width:100%;margin-top:10px" data-a="x" data-v="tab:stamp">돌아가기</button>`); }
  };

  // ───────── 마을과 잇기
  let knitT = 0, knitOk = false, dateOn = false, cdShown = -1, greet = null, lastT = 0;
  const api = {
    on: true, hit, open,
    snow: () => !!slot,
    light: () => !city || slot ? 1 : 0.1,          // 마을 조명(줄 전구·가로등)도 크리스마스 타임에만 환하게
    knit(on) { dateOn = !!on; if (on) knitT = 0; },   // 뜨친과의 온라인 함뜨 방(앱의 대화방에서 들어온 것)
    wave() { const p = player.group.position, n = people.filter(n => !n.staff && !n.mq && n.area === S.area && n.av.group.visible).map(n => [n, n.av.group.position.distanceTo(p)]).filter(x => x[1] < CFG.greetNear).sort((a, b) => a[1] - b[1])[0]; if (!n) return;
      greet = { t: performance.now() }; setTimeout(() => { n[0].av.wave(); }, 500); },
    chat() { if (greet && performance.now() - greet.t < CFG.greetSec * 1000) { greet = null; } },
    region(id) { city = !!(C.regions.find(r => r.id === id) || {}).xmas; panel(); if (!city) { peek.classList.remove('on'); peekKey = ''; } G.visible = city; bEv.style.display = city ? '' : 'none'; if (!city) { santa.group.visible = false; } else { W.xOn = slot ? 1 : 0.06; santa.group.visible = !!slot; layBoxes(); laySp(); if (slot) sp.g.visible = !boxDay().sp; } },
    seat(s) { knitT = 0; knitOk = !!s && s.kind !== 'bench' && s.area !== 'home'; },
    // 이웃에게 보일 내 성탄 장식·친구(2026-12-14 [이정표 #1-29]) — 그리고 받은 이웃의 장식·친구를 그 이웃에게 붙임
    look: () => ({ wear: [...st.wear], pet: petId }),
    peer(P, x) {
      if (!x) { if (P.xpet) { scene.remove(P.xpet); P.xpet = null; } return; }
      P.xwear = x.wear; P.xacc = P.xacc || { head: new THREE.Group(), body: new THREE.Group(), hands: [new THREE.Group(), new THREE.Group()] }; buildAcc(P.av, x.wear, P.xacc);
      if ((P.xpetId || '') !== x.pet) { if (!P.xpet) { P.xpet = new THREE.Group(); scene.add(P.xpet); P.xpet.visible = false; } if (P.xpetM) P.xpet.remove(P.xpetM); P.xpetM = x.pet && FX.PETS[x.pet] ? FX.PETS[x.pet]() : null; if (P.xpetM) { P.xpet.add(P.xpetM); const q = P.av.group.position; P.xpet.position.set(q.x - 0.8, q.y, q.z - 0.8); } P.xpetId = x.pet; }
    },
    peerStep(P, dt, T) {
      if (P.xacc && P.xacc.head.parent !== P.av.head) buildAcc(P.av, P.xwear || [], P.xacc);   // 머리 모양을 바꾸면 몸이 새로 만들어져 다시 붙임
      const g = P.xpet; if (!g || !P.xpetM) return; const q = P.av.group.position, f = P.av.group.rotation.y, sofa = P.seat && P.seat.kind === 'sofa', pb = P.seat ? (sofa ? -0.85 : 0.5) : 0.9, ps = P.seat ? (sofa ? 0.45 : 0.85) : 0.5 /* 소파는 발 앞 바닥(내 강아지와 같은 규칙 — 2026-12-17 대표: 남이 보면 소파에 묻혀 있었음) */, tx = q.x - Math.sin(f) * pb + Math.cos(f) * ps, tz = q.z - Math.cos(f) * pb - Math.sin(f) * ps, dx = tx - g.position.x, dz = tz - g.position.z, d = Math.hypot(dx, dz);
      if (d > 6) g.position.set(tx, q.y, tz); else if (d > 0.15) { const k = Math.min(1, dt * 3.2); g.position.x += dx * k; g.position.z += dz * k; g.rotation.y = Math.atan2(dx, dz); } else { let da = f - g.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da)); g.rotation.y += da * Math.min(1, dt * 3); }
      g.position.y = (P.seat ? 0 : q.y) + (d > 0.2 ? Math.abs(Math.sin(T * 15)) * 0.05 : 0); FX.rudolphStep(P.xpetM, T, dt, d > 0.2, !!P.seat);
    },
    act(p) { if (!city || S.area !== 'city') return null;
      if (slot && Math.hypot(p.x - santa.group.position.x, p.z - santa.group.position.z) < 2.4) return { label: '산타와 가위바위보', fn: openSanta, key: santa };
      // 금빛 선물박스 = 함께 다니는 친구(아기 루돌프 · 아기 강아지 · 아기 양 — 아직 없는 친구부터, 하루 한 번). 데리고 다니는 친구가 없으면 바로 따라다닌다
      if (slot && sp.g.visible && !sp.opening && !boxDay().sp && Math.hypot(p.x - sp.x, p.z - sp.z) < 1.8) return { label: '금빛 선물박스 열기', fn: () => { if (boxDay().sp) return; boxDay().sp = true; sp.opening = { t: 0, win: true }; const lack = PETS.filter(i => !st.items[i.id]), it = (lack.length ? lack : PETS)[Math.floor(Math.random() * (lack.length || PETS.length))], dup = !!st.items[it.id]; st.items[it.id] = (st.items[it.id] || 0) + 1; st.m.got[it.id] = (st.m.got[it.id] || 0) + 1; if (!st.pet) st.pet = it.id; evLog('gold', { item: it.id, dup: dup ? 1 : 0 }); save(); later(() => { applyPet(); showGain(it.id, dup, '크리스마스 타임 · 금빛 선물박스'); }); }, key: sp };
      for (const b of boxes) if (!b.open && Math.hypot(p.x - b.x, p.z - b.z) < 1.7) return { label: '선물박스 열기', fn: () => openBox(b), key: b };
      const d = Math.hypot(p.x, p.z); if (d < 7.6 && d > 4) return { label: canWish() ? '칭찬쪽지 달기' : '칭찬쪽지 보기', fn: () => openWish() };
      return null; },
    step(dt, T) {
      const now = performance.now(), rdt = Math.min(5, (now - (lastT || now)) / 1000); lastT = now;   // 시간 재기는 실제 시간으로(느린 기기에서 화면이 끊겨도 10분은 10분)
      if (acc.head.parent !== player.head) dressMe();
      if ((S.seat && knitOk) || dateOn) { knitT += rdt; if (knitT >= knitSec) { knitOk = false; dateOn = false; hit('knit'); } }
      if (pet.visible) { const p = player.group.position, f = player.face, [pb, ps] = S.seat ? (S.seat.kind === 'sofa' ? [-0.85, 0.45] : [0.5, 0.85]) : [0.9, 0.5] /* 앉았을 때: 소파는 발 앞 바닥, 그 밖의 자리는 옆(뒤에 두면 소파·등받이 속에 묻혔다 — 2026-12-16 대표 사진) */, tx = p.x - Math.sin(f) * pb + Math.cos(f) * ps, tz = p.z - Math.cos(f) * pb - Math.sin(f) * ps, dx = tx - pet.position.x, dz = tz - pet.position.z, d = Math.hypot(dx, dz); if (d > 6) pet.position.set(tx, p.y, tz); else if (d > 0.15) { const k = Math.min(1, dt * 3.2); pet.position.x += dx * k; pet.position.z += dz * k; pet.rotation.y = Math.atan2(dx, dz); } else { let da = player.face - pet.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da)); pet.rotation.y += da * Math.min(1, dt * 3); } pet.position.y = (S.seat ? 0 : p.y) + (d > 0.2 ? Math.abs(Math.sin(T * 15)) * 0.05 : 0); FX.rudolphStep(petM, T, dt, d > 0.2, !!S.seat); }
      rvStep(rdt); if (!document.getElementById('sheetWrap').classList.contains('on')) rvCheck();
      if (S.area === 'home' || hp.bulbs.visible) FX.homeStep(hp, T);
      amb.grp.visible = city && S.area === 'city'; amb.step(T, dt, !!slot && amb.grp.visible, C.camera.position); bEv.classList.toggle('tm', !!slot);
      if (!city) return;
      if (!slot && realSlot()) slotStart(false);
      if (!slot) { const n = new Date(), k = n.getDate() * 100 + n.getHours(); if (n.getFullYear() === 2026 && n.getMonth() === 11 && n.getDate() >= 21 && n.getDate() <= 25 && n.getMinutes() >= 60 - CFG.soonMin && k !== soonK && S.area === 'city') { soonK = k; banner('곧 정각 · 큰 트리 광장에 눈이 내리고 산타가 와요', 8); } }   // 매시간 휴대폰 알림은 보내지 않는다(너무 잦음) — 마을 안 띠로만
      for (const b of [...boxes, sp]) { if (b.opening) { const o = b.opening; o.t += rdt; FX.giftOpen(b.g, Math.min(1, o.t / 0.7)); if (o.t >= 0.7) { b.opening = null; b.g.visible = false; const s2 = b.g.userData.s; amb.spark(b.x, s2 * 1.4, b.z, o.win ? 70 : 14, o.win ? ['#FFE27A', '#FFFFFF', '#FF8A7A', '#9AF0A8'] : ['#E8E2D4', '#FFFFFF'], o.win ? 4.5 : 2, o.win ? 1.3 : 0.7, 3, o.win ? 2.5 : 1); } }
        else if (b.g.visible) FX.giftIdle(b.g, T, b.i || 7); }
      for (const m of tags.children) m.rotation.z = Math.sin(T * 1.6 + m.userData.i) * 0.12;
      flyStep(rdt);
      // 이웃도 이따금 쪽지를 걸러 온다(시안: 정해 둔 쪽지가 한 장씩 늘어남)
      if (SRV) { if (S.area === 'city' && !fly && (nbT -= rdt) <= 0) { nbT = 60; loadW(true, false); } }
      else if (S.area === 'city' && nbShown < NB.length && !fly && (nbT -= rdt) <= 0) { nbT = 45; const w = NB[nbShown++]; if (!st.hide[w.n]) { relay(); const to = posOf(w).p; flyTag(w, new THREE.Vector3(to.x * 1.9, 1.6, to.z * 1.9), to, false, () => { layTags(); if (Math.hypot(player.group.position.x, player.group.position.z) < 16) log('마을', `${w.n} 님이 트리에 칭찬쪽지를 걸었어요`); }); } }
      // 트리 둘레를 걸으면 가장 가까운 쪽지가 한 줄로 떠오른다
      if ((peekT -= rdt) <= 0) { peekT = 0.25; const pp = player.group.position, d = Math.hypot(pp.x, pp.z); let best = null, bd = 1.5;
        if (S.area === 'city' && d > 3.4 && d < 8.2 && !S.seat && !document.getElementById('sheetWrap').classList.contains('on')) for (const m of tags.children) { const R = Math.hypot(m.position.x, m.position.z) || 1, dd = Math.hypot(m.position.x * (d / R) - pp.x, m.position.z * (d / R) - pp.z) + Math.abs(m.position.y - 2.2) * 0.35; if (dd < bd) { bd = dd; best = m.userData; } }
        if (!city) best = null;
        const key = best ? (best.mine ? 'me' : best.w.n) + best.w.t : ''; if (key !== peekKey) { peekKey = key; peek.classList.toggle('on', !!best); if (best) { peek.style.background = PC[best.w.c % 4]; peek.innerHTML = `<i>${SK[best.w.s % 4]}</i><span><b>${best.mine ? '내 쪽지' : esc(best.w.n)}</b>${esc(best.w.t)}</span><em>♥ ${best.mine ? likesOf(best.w) : likeN(best.w)}</em>`; } } }
      if (drawOn && !slot && santa.group.visible) santa.update(dt);
      if (!slot) return;
      slot.t += rdt;
      santaA += dt * 0.11; const sx = Math.sin(santaA) * 12.5, sz = Math.cos(santaA) * 12.5, near = Math.hypot(player.group.position.x - sx, player.group.position.z - sz) < 3;
      if (!near) { santa.group.position.set(sx, 0, sz); santa.group.rotation.y = santaA + Math.PI / 2; santa.mode = 'walk'; santa.speed = 1.4; } else { santaA -= dt * 0.11; santa.mode = 'idle'; santa.group.rotation.y = Math.atan2(player.group.position.x - sx, player.group.position.z - sz); }
      if (S.area === 'city' && Math.hypot(player.group.position.x - sx, player.group.position.z - sz) < 6) { if ((talkT -= rdt) <= 0 && (!santa.bubble || santa.bubble === talkB)) { santa.say(SANTA_LINES[talkI++ % SANTA_LINES.length], 3.4); talkB = santa.bubble; talkT = 3.6; } }
      else { if (talkB && santa.bubble === talkB) santa.bubbleT = Math.min(santa.bubbleT, 0.3); talkB = null; talkT = 0; }
      santa.update(dt); santa.group.visible = S.area === 'city'; const sg = santaX.userData.sackGlow; if (sg) sg.material.opacity = 0.42 + Math.sin(T * 2.4) * 0.12;   // 주머니 빛이 천천히 숨 쉬듯
      if (slot && slot.demo && slot.t > CFG.demoSlotSec) slotEnd();
      else if (slot && !slot.demo && !realSlot()) slotEnd();
    },
  };
  W.xOn = 0.06; layTags(); if (SRV) loadW(false, true); dressMe(); applyHomeProps(); applyPet(); badge();   // 선물박스는 산타 마을이 선 뒤(region)에 놓는다
  // ───────── 서버에 기록 두기([이정표 #1-28] 2026-12-14 대표 "지금 시작해", schema 223)
  //   로그인한 회원은 서버(xmas_ev)가 원본 — 폰을 바꾸거나 앱을 지워도 이어짐. 끊겨 있으면 폰에 두었다가 다시 이어지면 올린다
  //   더 새로 고친 쪽이 이김(다른 폰에서 더 했으면 그쪽으로) · 서버가 하루 한도를 넘었다고 하면 서버 것으로 돌아감
  //   12-21 이 되면 그 전에 쌓인 시험 기록은 버리고 새로 시작한다(서버도 같은 때 새로 시작 — 그 전 기록은 서버의 pre 칸에 남음)
  if (SRV && appEv) {
    const SYNC = 'xmasEvSync_v1'; let evSy = { at: 0, live: 0 }; try { evSy = Object.assign(evSy, JSON.parse(localStorage.getItem(SYNC) || '{}')); } catch (e) { /* 깨진 값 */ }
    const syKeep = () => { try { localStorage.setItem(SYNC, JSON.stringify(evSy)); } catch (e) { /* 저장이 막힌 브라우저 */ } };
    const score = s => (s && s.stamps || 0) * 1000 + Object.keys(s && s.items || {}).length * 10 + (s && s.coupons || []).length;
    let evDayOff = 0, evBusy = false, evPushT = 0, evFlushT = 0, evFlushing = false;
    const evDay = () => { const d = liveDay(); return d == null ? null : Math.max(0, Math.min(CFG.days.length - 1, d + evDayOff)); };
    // 12-21 전 시험 기간에는 이벤트 날이 '첫날'에 멈춰 있어, 며칠 전에 연 상자 5번·산타 3판이 계속 오늘 것으로 세어졌다(2026-12-16 대표)
    //   → 시험 기간에만 한국 날짜가 바뀌면 그날 몫(선물박스·금빛 상자·산타 가위바위보)을 다시 채운다. 12-21 부터는 원래대로 이벤트 날마다
    const preFix = () => { if (liveDay() != null) return; const k = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); if (st.pd === k) return; st.pd = k; delete st.box[st.day]; delete st.santa[st.day]; save(); try { layBoxes(); } catch (e) { /* 화면 준비 전 */ } };
    const dayFix = () => { const d = evDay(); if (d == null || d === st.day) return; st.day = d; save(); layBoxes(); };
    const evAdopt = (s, at) => { st = fix(s); st.at = at; evQuiet = true; save(); evQuiet = false; evSy.at = at; syKeep(); dayFix(); preFix(); try { rvHold.clear(); layBoxes(); layTags(); dressMe(); applyHomeProps(); applyPet(); badge(); } catch (e) { /* 화면 준비 전 */ } };
    const evPush = async () => { clearTimeout(evPushT); if (evBusy) { evPushT = setTimeout(evPush, 3000); return; } evBusy = true;
      const at = st.at, body = JSON.parse(JSON.stringify(st)); delete body.wishes;   // 쪽지는 쪽지 표(xmas_wishes)에 따로 있음
      const r = await rpcW('xmas_ev_put', { p_st: body, p_at: at }); evBusy = false;
      if (!r) { evPushT = setTimeout(evPush, 30000); return; }   // 끊겨 있으면 30초 뒤 또는 다시 이어질 때
      if (r.ok) { if (evSy.at < at) { evSy.at = at; syKeep(); } return; }
      if (r.why === 'closed' || r.why === 'size') return;
      if (r.why === 'future') { const g = await rpcW('xmas_ev_get'); if (g && g.day != null) evDayOff = g.day - (liveDay() ?? g.day); }   // 폰 시계가 어긋난 경우
      if (r.st) evAdopt(r.st, r.at); else { evSy.at = at; syKeep(); } };   // 서버 것이 더 새것이거나 한도를 넘은 기록이면 서버 것으로
    const evPull = async () => { const r = await rpcW('xmas_ev_get'); if (!r) return;
      if (r.day != null) evDayOff = r.day - (liveDay() ?? r.day);
      if (r.day != null && !evSy.live) { evSy.live = 1; evSy.at = 0; syKeep(); if (r.st) evAdopt(r.st, r.at); else { st = blank(); dayFix(); save(); try { rvHold.clear(); layBoxes(); layTags(); dressMe(); applyHomeProps(); applyPet(); badge(); } catch (e) { /* 화면 준비 전 */ } } return; }
      const dirty = st.at > evSy.at, newer = r.at > evSy.at;
      if (!r.st) { evPush(); return; }   // 서버에 아직 없으면 이 폰 기록을 올린다(오늘까지의 시험 기록도 이렇게 옮겨짐)
      if (newer && (!dirty || score(r.st) >= score(st))) { evAdopt(r.st, r.at); return; }   // 다른 폰에서 더 했으면 그쪽으로
      if (dirty || newer) { if (st.at <= r.at) st.at = r.at + 1; evPush(); } };
    evOnSave = () => { clearTimeout(evPushT); evPushT = setTimeout(evPush, 6000); };   // 묶어서 — 고치고 6초 동안 조용하면 한 번
    const evFlush = async () => { clearTimeout(evFlushT); evFlushT = 0; if (evFlushing || !evQ.length) return; evFlushing = true; const part = evQ.slice(0, 100);
      const n = await rpcW('xmas_ev_log_put', { p_rows: part }); evFlushing = false;
      if (typeof n === 'number') { evQ.splice(0, part.length); try { localStorage.setItem(LOGQ, JSON.stringify(evQ)); } catch (e) { /* 저장이 막힌 브라우저 */ } if (evQ.length) evFlushT = setTimeout(evFlush, 2000); }
      else evFlushT = setTimeout(evFlush, 60000); };
    evHook = n => { if (n >= 30) evFlush(); else if (!evFlushT) evFlushT = setTimeout(evFlush, 20000); };   // 20초마다 또는 30줄이 모이면 한 번에
    let evSeen = Date.now();
    const bye = () => { if (!evSeen) return; evLog('leave', { sec: Math.round((Date.now() - evSeen) / 1000) }); evSeen = 0; evFlush(); if (st.at > evSy.at) evPush(); };
    document.addEventListener('visibilitychange', () => { if (document.hidden) bye(); else if (!evSeen) { evSeen = Date.now(); evLog('visit', { back: 1 }); evPull(); } });
    window.addEventListener('pagehide', bye);
    window.addEventListener('online', () => { evFlush(); if (st.at > evSy.at) evPush(); });
    setInterval(() => { dayFix(); preFix(); }, 60000);
    if (evQ.length) evFlushT = setTimeout(evFlush, 5000);
    // 뜨친 맺기: 서버가 기록한 날(12-21 부터 새로 맺은 뜨친, 상대가 받은 날)만 — 들어올 때 · 돌아올 때 · 2분마다 묻는다([이정표 #1-40])
    const evFriend = async () => { const ds = await rpcW('xmas_friend_days'); if (!Array.isArray(ds)) return; for (const dd of ds) if (dd >= 0 && dd <= st.day && !(st.byDay[dd] || { done: [] }).done.includes('friend')) friendOn(dd); };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(evFriend, 3000); });
    setInterval(() => { if (!document.hidden) evFriend(); }, 120000);
    dayFix(); preFix(); evPull().then(evFriend);
    drawPull(); document.addEventListener('visibilitychange', () => { if (!document.hidden && !(draw && draw.done && !draw.test)) drawPull(); });
    setInterval(() => { if (document.hidden || (draw && draw.done && !draw.test)) return; const d = liveDay(), h = new Date(Date.now() + 9 * 3600e3).getUTCHours(); if (d != null && (d >= CFG.mainDays || (d === CFG.mainDays - 1 && h >= 23))) drawPull(); }, 60000);
  }

  // ───────── 첫 입장 안내 창(2026-12-16 대표 "앱에 넣어" [이정표 #1-48] — 시안 resources/mockups/xmas_welcome_v1 A안)
  //   산타 마을에 처음 들어온 분께 한 번: 미션 → 선물 → 내가 뜬 옷 → 온라인 함뜨. 가격은 적지 않는다. [자세히 보기]는 [이벤트] 안내 탭으로
  //   본 것은 계정 기록(st.m.welcome)과 이 기기(xmasWelcome_v1) 두 곳에 — 어느 쪽에든 있으면 다시 띄우지 않음. 이벤트가 켜지는 조건(테스터·12-21)은 위와 같다
  const WELK = 'xmasWelcome_v1', wel = document.createElement('div'); wel.id = 'xwel'; document.body.appendChild(wel); let welP = 0;
  const welSeen = () => { if (q.has('wel')) return false; if (st.m.welcome) return true; try { return !!localStorage.getItem(WELK); } catch (e) { return false; } };
  const WSV = inner => `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" fill="none" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`, WSW = 'M14 18l10-6h16l10 6 6 14-8 3v22H16V35l-8-3z';
  const WPHOTO = WSV(`<rect x="4" y="6" width="56" height="52" rx="6" fill="#fff" stroke="#C9B8B0" stroke-width="2.5"/><path d="${WSW}" transform="translate(6 4) scale(.82)" fill="#C8362B"/><path d="M18 26h28M18 33h28M18 40h28" stroke="#F6D58A" stroke-width="2" transform="translate(0 2)"/><circle cx="50" cy="14" r="5" fill="#E9B93B"/><path d="M47 14l2 2 4-4" stroke="#fff" stroke-width="2"/>`);
  const WCLOSET = WSV('<rect x="10" y="6" width="44" height="54" rx="4" fill="#8A5A3A"/><rect x="14" y="10" width="17" height="46" rx="2" fill="#A97452"/><rect x="33" y="10" width="17" height="46" rx="2" fill="#A97452"/><circle cx="29" cy="34" r="2" fill="#F6D58A"/><circle cx="35" cy="34" r="2" fill="#F6D58A"/>');
  const WAVA = WSV('<circle cx="32" cy="14" r="9" fill="#F4D3B8"/><path d="M23 12c1-7 17-7 18 0" fill="#5A3A2A"/><path d="M18 26l8-4h12l8 4 4 12-6 2v18H20V40l-6-2z" fill="#C8362B"/><path d="M22 34h20M22 40h20M22 46h20" stroke="#F6D58A" stroke-width="2"/><path d="M24 58v4M40 58v4" stroke="#22362A" stroke-width="4"/>');
  function welPages() { const ic = k => FX.ICON2[k] || FX.ICON[k] || '', ch = (k, t, big) => `<div class="ch${big ? ' big' : ''}"><u>${k.startsWith('<svg') ? k : ic(k)}</u><small>${t}</small></div>`, arw = '<div class="arw">→</div>',
      sts = n => '<span class="sts">' + [0, 1, 2, 3, 4].map(i => `<i class="st${i < n ? ' ok' : ''}"></i>`).join('') + '</span>', tip = t => `<p class="tip">${t}</p>`;
    return [
      ['미션을 하면 스탬프를 받아요', '12월 21일부터 25일까지, 미션 다섯 가지를 <b>하나씩 모두</b> 하면 스탬프 5개예요. 하루에 여러 개 해도 돼요.', `<div class="row5">${ch('note', '트리에 칭찬쪽지')}${ch('runway', '런웨이 걷고 찰칵')}${ch('knit', '온라인 함뜨 10분')}${ch('friend', '뜨친 맺기')}${ch('collect', '선물박스')}</div>`, tip('뜨친 맺기는 마을 밖에서 맺어도 돼요.')],
      ['스탬프로 선물 받기', `5개를 다 모은 분 중에서 추첨하고, 모두에게 할인도 드려요. <b>${CFG.announce}</b>, 큰 트리 앞에서 산타가 발표해요.`, `<div class="pz">${PRIZES.slice(0, 3).map(p => `<div><span>🎁</span><b>${p[2]}</b><small>${p[1]}</small></div>`).join('')}</div><p class="all">완주한 분 모두에게 <b>레벨업쿠션 1만원 할인</b></p><p class="cu">발표 때 지기 채팅으로 할인 링크를 보내 드려요</p>`, ''],
      ['내가 뜬 옷을 입고 다녀요', '인증한 <b>옷·모자·목도리·가방</b>이 마을 옷장에 저절로 들어와요. 내 캐릭터가 입고 마을을 걸어요.', `<div class="flow">${ch(WPHOTO, '완성작품 인증', 1)}${arw}${ch(WCLOSET, '마을 옷장에 쏙')}${arw}${ch(WAVA, '입고 산책', 1)}</div>`, tip('사진을 보고 만든 옷이라 똑같지는 않아도, 내 작품 색과 무늬가 살아 있어요. 인증한 작품이 없으면 기본 니트를 입어요.')],
      ['여기서 온라인 함뜨도 해요', '천막 탁자에 앉으면 같은 자리 이웃과 <b>카메라로 함께 떠요</b>. 혼자면 뜨친을 불러도 돼요.', `<div class="flow">${ch('knit', '천막 탁자에 앉기', 1)}${arw}${ch('friend', '이웃과 카메라로')}${ch('chat', '글로 이야기')}</div>`, tip('함께 10분 뜨면 미션 하나 완료예요. 카메라·마이크는 직접 켜야 켜져요.')],
    ]; }
  function welDraw() { const pg = welPages(), [h, p, vis, more] = pg[welP], last = welP === pg.length - 1;
    wel.innerHTML = `<div class="pop" role="dialog" aria-modal="true"><div class="tag">산타 마을에 오신 걸 환영해요</div><h3>${h}</h3><p>${p}</p><div class="vis">${vis}</div>${more}<div class="dots">${pg.map((_, i) => `<i class="${i === welP ? 'on' : ''}"></i>`).join('')}</div>`
      + `<div class="btns"><button class="ghost" data-w="${welP === 0 ? 'skip' : last ? 'info' : 'prev'}">${welP === 0 ? '건너뛰기' : last ? '자세히 보기' : '이전'}</button><button class="go" data-w="${last ? 'done' : 'next'}">${last ? '마을 둘러보기' : '다음'}</button></div></div>`; }
  function welOpen() { welP = 0; st.m.welcome = (st.m.welcome || 0) + 1; save(); try { localStorage.setItem(WELK, '1'); } catch (e) { /* 저장이 막힌 브라우저 */ } evLog('welcome', {}); welDraw(); wel.classList.add('on'); }
  function welClose(how) { wel.classList.remove('on'); evLog('welcome_close', { p: welP, how }); if (how === 'info') open('info'); }
  const welGo = d => { const n = welPages().length, to = Math.max(0, Math.min(n - 1, welP + d)); if (to === welP) return; welP = to; welDraw(); };
  wel.addEventListener('click', e => { const b = e.target.closest('[data-w]'); if (!b) return; const a = b.dataset.w;
    if (a === 'next') welGo(1); else if (a === 'prev') welGo(-1); else welClose(a); });
  let welX = null; wel.addEventListener('pointerdown', e => { welX = e.clientX; }); wel.addEventListener('pointerup', e => { if (welX == null) return; const dx = e.clientX - welX; welX = null; if (Math.abs(dx) > 50) welGo(dx < 0 ? 1 : -1); });
  // 마을에 들어온 뒤(첫 화면을 닫고, 카메라가 내려앉은 다음) 산타 마을 광장에서 다른 창이 없을 때 한 번
  const welTry = () => { if (welSeen()) return; const L = document.getElementById('load'); if (L && !L.classList.contains('off') && L.style.display !== 'none') return void setTimeout(welTry, 600);
    setTimeout(function chk() { if (welSeen() || wel.classList.contains('on')) return; const sw = document.getElementById('sheetWrap');
      if (!city || S.area !== 'city' || (sw && sw.className) || S.seat || S.closet || S.lock || rv || drawOn) return void setTimeout(chk, 1500); welOpen(); }, 3600); };
  setTimeout(welTry, 800);
  window.KN_XMAS = { api, get st() { return st; }, boxes, sp, santa, player, W, S, hp, pet, amb };   // 시안 확인용
  if (q.get('evtab')) setTimeout(() => open(q.get('evtab')), 400);
  if (q.has('evslot')) setTimeout(() => slotStart(true), 600);
  return api;
}
