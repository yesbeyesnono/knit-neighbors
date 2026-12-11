// 뜨개마을 오픈 기념 크리스마스 이벤트 — 시안(2026-12-11, 기획안 '뜨개마을 크리스마스 이벤트 기획안' 그대로)
// 스탬프 5개 · 선물박스 줍줍 · 소원쪽지 · 지정시간 이벤트(눈·불·트리 앞 사진·스페셜 박스·산타 게임) · 쿠폰 · 완주 보상
// 시안이라 모두 이 기기(localStorage)에만 적는다 — 서버 저장·추첨·푸시·실제 지급은 없다.
// 켜는 법: 시안 서버(8771)에서는 늘 켜짐, 그 밖에서는 주소에 ?ev=1. docs/town 에는 아직 복사하지 않는다(값이 확정된 뒤).
import * as THREE from 'three';

// ───────── 임의로 정한 값(기획안에 '확정 필요'였거나 적혀 있지 않던 것) — 바꾸려면 여기만
export const CFG = {
  days: ['12월 21일(월)', '12월 22일(화)', '12월 23일(수)', '12월 24일(목)', '12월 25일(금)', '12월 26일(토)', '12월 27일(일)', '12월 28일(월)', '12월 29일(화)', '12월 30일(수)', '12월 31일(목)'],
  mainDays: 5,            // 본 행사 12-21~25
  makeupDays: 3,          // 보충 기간 12-26~28 (놓친 미션)
  makeupPerDay: 2,        // 보충 기간에는 하루 스탬프 2개까지
  knitUntilDay: 10,       // 온라인 함뜨 미션만 12-31까지 인정
  announce: '12월 30일(수)', ship: '1월 4일 주', couponUntil: '1월 10일',
  slots: [[12, 30], [21, 0]], slotMin: 30, pushBefore: 10,     // 지정시간: 하루 2번(낮 12:30 · 밤 9:00) 30분씩, 10분 전 알림
  stampNeed: 5, boxTries: 3, santaTries: 3,                    // 하루 3번, 그중 1번만 당첨(기획안)
  boxOnMap: 8,            // 마을에 놓이는 선물박스 수(날마다 자리가 바뀜)
  newItemRate: 0.7,       // 당첨됐을 때 아직 없는 아이템이 나올 확률
  knitSec: 300,           // 함뜨 미션: 자리에 앉아 5분
  demoKnitSec: 20,        // 시안에서 확인할 때는 20초
  wishMax: 40, shotRadius: 10, shotAfter: 25, demoSlotSec: 120, // 트리 앞 사진: 시작 25초 뒤(시안) · 실제로는 시작 10분 뒤
  couponRate: { knit30: 0.6, deco: 0.4 },
};
const ITEMS = [
  { id: 'hat', name: '산타 모자', kind: 'wear', c: '#C8362B' }, { id: 'band', name: '루돌프 머리띠', kind: 'wear', c: '#8A5A3A' },
  { id: 'beard', name: '산타 수염', kind: 'wear', c: '#F4F4F0' }, { id: 'mitt', name: '빨간 장갑', kind: 'wear', c: '#C8362B' },
  { id: 'garland', name: '가랜드', kind: 'room', c: '#3E6B48' }, { id: 'bulbs', name: '줄 전구', kind: 'room', c: '#F6D58A' },
  { id: 'cape', name: '산타 망토', kind: 'wear', c: '#A82A22', special: true },
];
const IT = Object.fromEntries(ITEMS.map(i => [i.id, i])), NORMAL = ITEMS.filter(i => !i.special);
const MISSIONS = [
  ['friend', '동네 친구맺기', '이웃을 눌러 [뜨친 신청] — 상대가 받으면 인정'],
  ['greet', '인사 나누기', '이웃을 눌러 [인사하기] — 이웃이 답하면 인정'],
  ['shot', '스샷 인증', '[사진]으로 찍고 [커뮤니티에 올리기]'],
  ['wish', '트리에 소원쪽지', '큰 트리 앞에서 [소원쪽지 달기]'],
  ['closet', '옷장에 옷 등록하기', '[옷장]에서 인증 작품을 한 벌 골라 입기'],
  ['runway', '런웨이', '등록한 옷을 입고 무대에서 [런웨이 걷기]'],
  ['knit', '온라인 함뜨', '카페·공방 자리에 앉아 함께 뜨기 (5분)'],
  ['invite', '친구 초대하기', '초대 링크를 보내기 — 친구가 가입하면 인정'],
  ['collect', '크리스마스 아이템 다 모으기', `선물박스에서 ${NORMAL.length}가지 모두 모으기`],
];
const COUPON = { knit30: ['함뜨 30분 연장', '온라인 함뜨 하루 30분에 30분을 더해요'], deco: ['방꾸미기 · 벽난로', '내 집에 벽난로를 놓아요'] };
const PRIZES = [['스탬프 5개 (완주)', '추첨 2명', '대바늘 세트'], ['스탬프 4개', '추첨 3명', '레벨업 쿠션'], ['스탬프 3개', '추첨 10명', '실 구매 1만원 이용권'], ['완주한 분 모두', '전원', '아기 루돌프(따라다니는 친구) · 벽난로 · 함뜨 30분 연장 쿠폰 1장']];
const WISHES = [['솜사탕', '올해는 스웨터 완성하게 해 주세요'], ['모과', '실값이 조금만 내리길'], ['보리차', '우리 동네에도 뜨친이 생기길'], ['달무리', '손목아 버텨 줘'], ['콩떡', '문어발 그만하고 하나만 끝내기'], ['도토리', '엄마 목도리 성탄 전에 완성!'], ['유자', '코 빠뜨리지 않게 해 주세요'], ['감귤', '내년엔 가디건 도전'], ['포근', '다 같이 건강한 겨울'], ['라떼', '뜨개방에 햇살 가득'], ['밤톨', '첫 양말 성공 기원'], ['하늘', '선물 받는 사람이 좋아하길']];
const esc = s => String(s).replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c]));
const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, ...o });
const mesh = (geo, mat, par, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; par.add(m); return m; };

export function initXmas(C) {
  const q = new URLSearchParams(location.search);
  if (!(q.has('ev') || location.port === '8771')) return null;
  const { scene, W, S, player, people, ACT, sheet, closeSheet, toast, place, log, burst } = C;
  const KEY = 'xmasEv_v1', blank = () => ({ day: 0, stamps: 0, done: {}, byDay: {}, items: {}, wear: [], coupons: [], wishes: [], box: {}, santa: {}, gave: {}, complete: false, m: { visit: 1, mission: {}, boxOpen: 0, boxWin: 0, santaPlay: 0, santaWin: 0, got: {}, used: {}, again: {}, shotIn: 0, slot: 0 } });
  let st; try { st = { ...blank(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; st.m = { ...blank().m, ...st.m }; } catch (e) { st = blank(); }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* 저장이 막힌 브라우저 */ } };
  if (q.get('ev') === 'reset') st = blank();
  if (q.get('evday')) st.day = Math.max(0, Math.min(CFG.days.length - 1, +q.get('evday')));
  st.m.visit++; save();
  const knitSec = q.has('real') ? CFG.knitSec : CFG.demoKnitSec;
  let slot = null;   // 지정시간 이벤트가 열려 있으면 { t, shot, special }
  let city = false, tab = 'stamp';

  // ───────── 화면(버튼 · 띠)
  const css = document.createElement('style'); css.textContent = `
#bEv{position:relative}#bEv .n{display:grid;background:#C8362B}
#xban{position:fixed;left:50%;top:calc(max(14px,env(safe-area-inset-top)) + 58px);transform:translate(-50%,-30px);background:#C8362B;color:#fff;border-radius:99px;padding:9px 18px;font:800 13.5px inherit;box-shadow:0 6px 18px rgba(120,20,10,.35);opacity:0;transition:.35s;pointer-events:none;z-index:45;white-space:nowrap;max-width:92vw;overflow:hidden;text-overflow:ellipsis}
#xban.on{opacity:1;transform:translate(-50%,0)}#xban b{font-size:17px;margin-left:6px}
#xflash{position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:46;transition:opacity .5s}#xflash.on{opacity:.9;transition:none}
.xst{display:flex;gap:8px;justify-content:center;margin:4px 0 12px}.xst i{width:54px;height:54px;border-radius:50%;border:3px dashed #C9B8B0;display:grid;place-items:center;font:800 13px inherit;font-style:normal;color:#B9A9A0;background:#fff}
.xst i.ok{border:3px solid #C8362B;background:#C8362B;color:#fff;transform:rotate(-8deg);box-shadow:0 4px 0 rgba(120,20,10,.2)}
.xm{display:flex;gap:10px;align-items:center;background:#fff;border-radius:16px;padding:10px 12px;margin-bottom:7px}.xm i{flex:none;width:26px;height:26px;border-radius:50%;background:#E9E4DA;display:grid;place-items:center;font-style:normal;font-weight:800;font-size:13px;color:#fff}
.xm.ok i{background:#3E6B48}.xm b{display:block;font-size:14px}.xm small{display:block;font-size:11.5px;color:#55604F;margin-top:1px;line-height:1.4}.xm .btn{margin-left:auto;height:34px;font-size:12px;flex:none}
.xg{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.xc{background:#fff;border-radius:16px;padding:10px 6px;text-align:center;position:relative}.xc.no{opacity:.45}
.xc u{display:block;width:46px;height:46px;border-radius:50%;margin:0 auto 6px;border:4px solid #fff;box-shadow:0 0 0 2px #E9E4DA}.xc b{display:block;font-size:12px}.xc small{display:block;font-size:11px;color:#55604F}
.xc em{position:absolute;right:6px;top:6px;background:#22362A;color:#fff;border-radius:9px;font:800 11px inherit;font-style:normal;padding:1px 6px}.xc .btn{height:30px;font-size:11.5px;margin-top:6px;padding:0 8px;box-shadow:none}
.xt{width:100%;border-collapse:collapse;font-size:12.5px;background:#fff;border-radius:14px;overflow:hidden}.xt td{padding:8px 9px;border-bottom:1px solid #F0ECE4;vertical-align:top}.xt td:first-child{font-weight:800;white-space:nowrap}
.xh{font:800 13px inherit;color:#22362A;margin:14px 2px 6px}.xrps{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:10px 0}.xrps .btn{height:74px;font-size:17px}
.xw{background:#fff;border-radius:14px;padding:9px 12px;margin-bottom:6px;font-size:13.5px}.xw small{display:block;color:#55604F;font-size:11px;margin-top:2px}.xw.me{background:#FFF3C4}
#xwish{width:100%;height:46px;border-radius:14px;border:2px solid #DDE8D6;padding:0 12px;font:700 14px inherit;box-sizing:border-box;margin-bottom:8px}
.xdemo{margin-top:14px;padding:10px;border-radius:14px;border:2px dashed #C9B8B0}.xdemo p{margin:0 0 8px;font-size:11.5px;color:#55604F}.xdemo div{display:flex;gap:6px;flex-wrap:wrap}.xdemo .btn{height:34px;font-size:12px;box-shadow:none}`;
  document.head.append(css);
  const bEv = document.createElement('button'); bEv.className = 'rb'; bEv.id = 'bEv'; bEv.innerHTML = '<span><svg viewBox="0 0 24 24"><path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-2-4-6-3-5 0M12 7c2-4 6-3 5 0"/></svg>이벤트</span><i class="n" id="evN">0</i>';
  document.getElementById('side').prepend(bEv); bEv.onclick = () => open();
  const ban = document.createElement('div'); ban.id = 'xban'; const flash = document.createElement('div'); flash.id = 'xflash'; document.body.append(ban, flash);
  let banT; const banner = (html, sec = 5) => { ban.innerHTML = html; ban.classList.add('on'); clearTimeout(banT); if (sec) banT = setTimeout(() => ban.classList.remove('on'), sec * 1000); };
  const badge = () => { document.getElementById('evN').textContent = st.stamps; };

  // ───────── 스탬프
  const phase = () => st.day < CFG.mainDays ? 'main' : st.day < CFG.mainDays + CFG.makeupDays ? 'makeup' : st.day <= CFG.knitUntilDay ? 'knit' : 'end';
  const today = () => (st.byDay[st.day] = st.byDay[st.day] || { got: 0, done: [] });
  function hit(id) {
    const ph = phase(), d = today(); st.m.mission[id] = (st.m.mission[id] || 0) + 1; st.done[id] = (st.done[id] || 0) + 1;
    if (!d.done.includes(id)) d.done.push(id);
    const cap = ph === 'main' ? 1 : ph === 'makeup' ? CFG.makeupPerDay : ph === 'knit' && id === 'knit' ? 1 : 0, name = MISSIONS.find(m => m[0] === id)[1];
    if (st.stamps < CFG.stampNeed && d.got < cap) { d.got++; st.stamps++; save(); badge(); burst(player.group.position, 10); banner(`스탬프 ${st.stamps}개째 · ${name}`, 4);
      if (st.stamps >= CFG.stampNeed && !st.complete) setTimeout(complete, 1800); }
    else { save(); if (st.stamps < CFG.stampNeed && d.done.length === d.got + 1 && cap) toast(`${name} 완료 · 오늘 스탬프는 이미 받았어요`); }
  }
  function complete() { st.complete = true; grantCoupon('knit30', '완주 선물'); st.m.got.pet = 1; save(); applyHomeProps(); pet.visible = true;
    sheet('스탬프 5개 완주!', '완주한 분 모두에게 드리는 선물', `<div class="xst">${'<i class="ok">완료</i>'.repeat(5)}</div><div class="step"><i>1</i><span>아기 루돌프 — 마을에서 나를 따라다녀요</span></div><div class="step"><i>2</i><span>벽난로 — 내 집에 놓였어요</span></div><div class="step"><i>3</i><span>함뜨 30분 연장 쿠폰 1장</span></div><p class="note">경품 추첨 결과는 <b>${CFG.announce}</b>에 지기 채팅으로 알려 드려요.</p><button class="btn p big" style="width:100%;margin-top:10px" data-a="close">좋아요</button>`); burst(player.group.position, 16); }

  // ───────── 쿠폰
  function grantCoupon(k, from) { st.coupons.push({ k, from, day: st.day, used: false }); st.m.got[k] = (st.m.got[k] || 0) + 1; save(); }
  const pickCoupon = () => Math.random() < CFG.couponRate.knit30 ? 'knit30' : 'deco';

  // ───────── 마을에 놓는 것
  const G = new THREE.Group(); scene.add(G); G.visible = false;
  const red = std('#C8362B'), white = std('#F6F4EE'), gold = std('#E9B93B', { emissive: '#B98A10', emissiveIntensity: 0.6, roughness: 0.4 }), green = std('#3E6B48');
  const giftMesh = (c1, c2, s = 0.62) => { const g = new THREE.Group(); mesh(new THREE.BoxGeometry(s, s, s), c1, g, 0, s / 2, 0); mesh(new THREE.BoxGeometry(s + 0.03, s + 0.03, s * 0.2), c2, g, 0, s / 2, 0); mesh(new THREE.BoxGeometry(s * 0.2, s + 0.03, s + 0.03), c2, g, 0, s / 2, 0);
    for (const sx of [-1, 1]) { const b = mesh(new THREE.TorusGeometry(s * 0.16, s * 0.05, 6, 12), c2, g, sx * s * 0.16, s + s * 0.12, 0); b.rotation.y = Math.PI / 2; } return g; };
  const boxes = [];
  function layBoxes() { for (const b of boxes) G.remove(b.g); boxes.length = 0; let seed = 97 + st.day * 31; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0, guard = 0; i < CFG.boxOnMap && guard < 200; guard++) { const a = rnd() * 6.283, r = 8.5 + rnd() * 11, x = Math.sin(a) * r, z = Math.cos(a) * r; if (C.blocked(x, z, 'city') || (Math.abs(x) < 3 && z > 11) || boxes.some(b => Math.hypot(b.x - x, b.z - z) < 4)) continue;
      const g = giftMesh(i % 2 ? red : green, i % 2 ? white : gold); g.position.set(x, 0, z); G.add(g); boxes.push({ g, x, z, i, open: (st.box[st.day] || { opened: [] }).opened.includes(i) }); i++; }
    for (const b of boxes) b.g.visible = !b.open; }
  const sp = { g: giftMesh(gold, red, 0.9), x: 6.5, z: 8.5 }; for (let i = 0; i < 40; i++) { const a = 0.6 + i * 0.37, x = Math.sin(a) * 9.5, z = Math.cos(a) * 9.5; if (!C.blocked(x, z, 'city') && !C.blocked(x + 0.8, z, 'city') && !C.blocked(x - 0.8, z, 'city') && !C.blocked(x, z + 0.8, 'city')) { sp.x = x; sp.z = z; break; } } sp.g.position.set(sp.x, 0, sp.z); sp.g.visible = false; G.add(sp.g);
  // 산타
  const santa = new C.Avatar({ hair: '#F4F4F0', skin: '#F4D3B8', hairStyle: 'bob', pants: '#8C2A22', name: '산타', tag: 'author' });
  santa.setOutfit({ top: { id: 'santa', kind: 'top', type: 'cardigan', fit: { wide: 1, len: 'long' }, tex: { pattern: 'plain', c1: '#C8362B' } } }); scene.add(santa.group); santa.group.visible = false; let santaA = 0;
  // 꾸미는 것: 머리·손·등
  const acc = { head: new THREE.Group(), body: new THREE.Group(), hands: [new THREE.Group(), new THREE.Group()] };
  function buildAcc(av, on, a = acc) {
    for (const g of [a.head, a.body, ...a.hands]) while (g.children.length) g.remove(g.children[0]);
    av.head.add(a.head); av.torso.add(a.body); av.armL.add(a.hands[0]); av.armR.add(a.hands[1]);
    if (on.includes('hat')) { const c = mesh(new THREE.ConeGeometry(0.25, 0.44, 20), red, a.head, 0.03, 0.4, -0.03); c.rotation.z = -0.28; const r = mesh(new THREE.TorusGeometry(0.245, 0.055, 10, 26), white, a.head, 0, 0.19, -0.01); r.rotation.x = Math.PI / 2 - 0.12; mesh(new THREE.SphereGeometry(0.075, 12, 10), white, a.head, 0.11, 0.6, -0.03); }
    else if (on.includes('band')) { const br = std('#8A5A3A'), t = mesh(new THREE.TorusGeometry(0.29, 0.02, 8, 24, Math.PI), br, a.head, 0, 0.02, 0);
      for (const sx of [-1, 1]) { const h = mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.2, 6), br, a.head, sx * 0.15, 0.36, 0); h.rotation.z = -sx * 0.35; const k = mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.11, 6), br, a.head, sx * 0.21, 0.4, 0); k.rotation.z = -sx * 1.1; }
      mesh(new THREE.SphereGeometry(0.045, 12, 10), std('#E0312A', { emissive: '#E0312A', emissiveIntensity: 0.8 }), a.head, 0, -0.045, 0.3); t.castShadow = false; }
    if (on.includes('beard')) { const b = mesh(new THREE.SphereGeometry(0.2, 16, 12), white, a.head, 0, -0.2, 0.17); b.scale.set(1.05, 0.95, 0.6); for (const sx of [-1, 1]) { const m = mesh(new THREE.SphereGeometry(0.06, 10, 8), white, a.head, sx * 0.07, -0.075, 0.29); m.scale.set(1.4, 0.7, 0.6); } }
    if (on.includes('mitt')) for (const h of a.hands) { mesh(new THREE.SphereGeometry(0.062, 12, 10), red, h, 0, -0.37, 0); const c = mesh(new THREE.TorusGeometry(0.048, 0.02, 8, 16), white, h, 0, -0.31, 0); c.rotation.x = Math.PI / 2; }
    if (on.includes('cape')) { const c = mesh(new THREE.CylinderGeometry(0.2, 0.34, 0.62, 20, 1, true, Math.PI * 0.5, Math.PI), std('#A82A22', { side: THREE.DoubleSide }), a.body, 0, 0.18, -0.03); const f = mesh(new THREE.TorusGeometry(0.34, 0.035, 8, 20, Math.PI), white, a.body, 0, -0.13, -0.03); f.rotation.x = Math.PI / 2; f.rotation.z = Math.PI; c.castShadow = true; }
    if (av.hatG) av.hatG.visible = !(on.includes('hat') || on.includes('band'));
  }
  buildAcc(santa, ['hat', 'beard', 'mitt'], { head: new THREE.Group(), body: new THREE.Group(), hands: [new THREE.Group(), new THREE.Group()] });
  const dressMe = () => buildAcc(player, st.wear);
  // 따라다니는 친구(완주 보상)
  const pet = new THREE.Group(); { const br = std('#A9764A'), dk = std('#6B4A30'); mesh(new THREE.BoxGeometry(0.2, 0.2, 0.36), br, pet, 0, 0.3, 0); const h = mesh(new THREE.SphereGeometry(0.13, 14, 12), br, pet, 0, 0.47, 0.2); mesh(new THREE.SphereGeometry(0.04, 10, 8), std('#E0312A', { emissive: '#E0312A', emissiveIntensity: 1 }), pet, 0, 0.45, 0.33);
    for (const sx of [-1, 1]) { for (const sz of [-1, 1]) mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.22, 6), dk, pet, sx * 0.07, 0.11, sz * 0.12); const a = mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.16, 5), dk, pet, sx * 0.07, 0.64, 0.17); a.rotation.z = -sx * 0.4; mesh(new THREE.SphereGeometry(0.018, 8, 6), std('#22201E'), pet, sx * 0.05, 0.5, 0.31); }
    mesh(new THREE.SphereGeometry(0.04, 8, 6), white, pet, 0, 0.34, -0.2); h.castShadow = true; } scene.add(pet); pet.visible = false; pet.position.set(1, 0, 12);
  // 소원쪽지(트리 아래 단에 매달림)
  const tags = new THREE.Group(); G.add(tags);
  const tagTex = (c, mark) => { const cv = document.createElement('canvas'); cv.width = 64; cv.height = 96; const g = cv.getContext('2d'); g.fillStyle = c; g.beginPath(); g.roundRect(4, 4, 56, 88, 8); g.fill(); g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.arc(32, 16, 5, 0, 7); g.fill(); g.fillStyle = 'rgba(0,0,0,.35)'; for (let i = 0; i < 3; i++) g.fillRect(14, 36 + i * 15, mark ? 36 : 30 - i * 5, 5); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const TT = ['#FFFFFF', '#F7D9D2', '#DDE8D6', '#F6E3A1'].map(c => tagTex(c)), TME = tagTex('#FFD84A', 1);
  function layTags() { while (tags.children.length) tags.remove(tags.children[0]); const all = WISHES.length + st.wishes.length;
    for (let i = 0; i < all; i++) { const me = i >= WISHES.length, a = i / all * 6.283 + 0.3, tier = i % 2, y = tier ? 3.75 : 2.15, r = tier ? 3.2 : 3.75, m = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.5), new THREE.MeshBasicMaterial({ map: me ? TME : TT[i % 4], side: THREE.DoubleSide, transparent: true }));
      m.position.set(Math.sin(a) * r, y, Math.cos(a) * r); m.rotation.y = a; m.userData.a = a; m.userData.i = i; tags.add(m); } }

  // ───────── 집 꾸미기 아이템
  const H = W.home, hg = H.I.g, hp = { garland: new THREE.Group(), bulbs: new THREE.Group(), fire: new THREE.Group() }; for (const k in hp) { hg.add(hp[k]); hp[k].visible = false; }
  { const z = -H.I.d / 2 + 0.18, w = H.I.w - 1; for (let i = 0; i <= 26; i++) { const u = i / 26, x = -w / 2 + w * u, y = 3.75 - Math.abs(Math.sin(u * Math.PI * 3)) * 0.4; const s = mesh(new THREE.SphereGeometry(0.17, 10, 8), green, hp.garland, x, y, z); s.castShadow = false; if (i % 4 === 2) mesh(new THREE.SphereGeometry(0.09, 10, 8), red, hp.garland, x, y - 0.12, z + 0.1); }
    const BC = ['#FF5A4A', '#FFD25A', '#6FD08A', '#6FB8FF'].map(c => std(c, { emissive: c, emissiveIntensity: 1.8 })); for (let i = 0; i <= 22; i++) { const u = i / 22, s = mesh(new THREE.SphereGeometry(0.08, 8, 6), BC[i % 4], hp.bulbs, -w / 2 + w * u, 3.15 - Math.sin(u * Math.PI) * 0.35, z + 0.05); s.castShadow = false; }
    const f = hp.fire, brick = std('#9A4A38'); f.position.set(2.2, 0, -H.I.d / 2 + 0.45); mesh(new THREE.BoxGeometry(2.0, 1.7, 0.7), brick, f, 0, 0.85, 0); mesh(new THREE.BoxGeometry(2.3, 0.14, 0.86), std('#E9DFCB'), f, 0, 1.77, 0); mesh(new THREE.BoxGeometry(1.1, 0.9, 0.1), std('#2A1E1A'), f, 0, 0.5, 0.33);
    const fl = mesh(new THREE.ConeGeometry(0.28, 0.6, 10), std('#FF9A3A', { emissive: '#FF7A1A', emissiveIntensity: 2.4 }), f, 0, 0.42, 0.36); fl.castShadow = false; hp.flame = fl; const l = new THREE.PointLight('#FF9A4A', 14, 9, 1.6); l.position.set(0, 0.8, 1); f.add(l);
    for (const [x, c] of [[-0.6, red], [0, green], [0.6, white]]) mesh(new THREE.BoxGeometry(0.22, 0.4, 0.05), c, f, x, 1.45, 0.37); }
  function applyHomeProps() { hp.garland.visible = !!st.items.garland; hp.bulbs.visible = !!st.items.bulbs; hp.fire.visible = st.complete || st.coupons.some(c => c.k === 'deco' && c.used); }

  // ───────── 선물박스
  const boxDay = () => (st.box[st.day] = st.box[st.day] || { n: 0, win: Math.floor(Math.random() * CFG.boxTries), opened: [], sp: false });
  function openBox(b) { const d = boxDay(); if (d.n >= CFG.boxTries) return toast('오늘은 선물박스를 세 번 다 열었어요 · 내일 또 만나요');
    const win = d.n === d.win; d.n++; d.opened.push(b.i); b.open = true; b.g.visible = false; st.m.boxOpen++; burst({ x: b.x, y: 0.2, z: b.z }, 6);
    if (!win) { save(); return sheet('빈 상자였어요', `오늘 남은 기회 ${CFG.boxTries - d.n}번`, `<p class="note" style="font-size:14px">선물박스는 하루 세 번 열 수 있고, 그 가운데 한 번은 꼭 아이템이 나와요.</p><button class="btn p big" style="width:100%;margin-top:10px" data-a="close">다른 상자 찾으러 가기</button>`); }
    const lack = NORMAL.filter(i => !st.items[i.id]), it = lack.length && Math.random() < CFG.newItemRate ? lack[Math.floor(Math.random() * lack.length)] : NORMAL[Math.floor(Math.random() * NORMAL.length)];
    gain(it.id, `오늘 남은 기회 ${CFG.boxTries - d.n}번`); st.m.boxWin++; save(); }
  function gain(id, sub) { const it = IT[id], dup = !!st.items[id]; st.items[id] = (st.items[id] || 0) + 1; save(); applyHomeProps();
    sheet(dup ? `${it.name} · 하나 더!` : `${it.name} 획득!`, sub || '', `<div class="xg" style="grid-template-columns:1fr"><div class="xc"><u style="background:${it.c};width:76px;height:76px"></u><b style="font-size:15px">${it.name}</b><small>${it.kind === 'room' ? '내 집에 걸렸어요' : dup ? '같은 것이 있어요 — 뜨친에게 선물할 수 있어요' : '바로 써 볼 수 있어요'}</small></div></div><div class="buy">${it.kind === 'wear' && !dup ? `<button class="btn p" data-a="x" data-v="wear:${id}">써 보기</button>` : dup ? `<button class="btn b" data-a="x" data-v="giftPick:${id}">뜨친에게 선물</button>` : '<button class="btn p" data-a="x" data-v="tab:item">모은 아이템 보기</button>'}<button class="btn" data-a="close">닫기</button></div>`);
    if (NORMAL.every(i => st.items[i.id]) && !st.done.collect) setTimeout(() => hit('collect'), 600); }

  // ───────── 산타 가위바위보
  const RPS = ['가위', '바위', '보'], santaDay = () => (st.santa[st.day] = st.santa[st.day] || { n: 0, win: Math.floor(Math.random() * CFG.santaTries) });
  function openSanta() { const d = santaDay(); santa.wave(); if (d.n >= CFG.santaTries) return santa.say('오늘은 세 판 다 했단다. 내일 또 보자꾸나!', 4);
    sheet('산타와 가위바위보', `오늘 남은 판 ${CFG.santaTries - d.n}번 · 이기면 쿠폰`, `<div class="xrps">${RPS.map((r, i) => `<button class="btn line" data-a="x" data-v="rps:${i}">${r}</button>`).join('')}</div><p class="note">하루 세 판, 이기면 앞으로 나올 기능을 먼저 써 보는 <b>체험 쿠폰</b>을 드려요.</p>`); }
  function rps(v) { const d = santaDay(), win = d.n === d.win, me = +v, sa = win ? (me + 2) % 3 : (me + 1) % 3; d.n++; st.m.santaPlay++; santa.say(RPS[sa] + '!', 3);
    if (!win) { save(); return sheet('산타가 이겼어요', `나 ${RPS[me]} · 산타 ${RPS[sa]}`, `<p class="note" style="font-size:14px">호호호! 남은 판 ${CFG.santaTries - d.n}번.</p><div class="buy">${d.n < CFG.santaTries ? '<button class="btn p" data-a="x" data-v="santa">한 판 더</button>' : '<button class="btn p" data-a="close">내일 또 만나요</button>'}<button class="btn" data-a="close">닫기</button></div>`); }
    const k = pickCoupon(); grantCoupon(k, '산타 게임'); st.m.santaWin++; save(); burst(player.group.position, 12);
    sheet('이겼어요!', `나 ${RPS[me]} · 산타 ${RPS[sa]}`, `<div class="xw me"><b>${COUPON[k][0]} 쿠폰</b><small>${COUPON[k][1]} · ${CFG.couponUntil}까지</small></div><div class="buy"><button class="btn p" data-a="x" data-v="tab:coupon">쿠폰함 보기</button><button class="btn" data-a="close">닫기</button></div>`); }

  // ───────── 지정시간 이벤트
  const realSlot = () => { const n = new Date(), m = n.getHours() * 60 + n.getMinutes(); return n.getFullYear() === 2026 && n.getMonth() === 11 && n.getDate() >= 21 && n.getDate() <= 25 && CFG.slots.some(([h, mi]) => m >= h * 60 + mi && m < h * 60 + mi + CFG.slotMin); };
  function slotStart(demo) { if (slot) return; slot = { t: 0, demo, shot: false, cd: -1 }; st.m.slot++; save(); W.xOn = 1; santa.group.visible = city; sp.g.visible = !boxDay().sp;
    banner('지금 큰 트리에 불이 켜졌어요 · 눈이 내려요', 5); place('크리스마스 타임', '산타가 광장에 왔어요 · 금빛 선물박스를 찾아보세요'); }
  function slotEnd() { if (!slot) return; slot = null; W.xOn = 0.06; santa.group.visible = false; sp.g.visible = false; ban.classList.remove('on'); toast('크리스마스 타임이 끝났어요 · 다음 시간에 또 만나요'); }
  function treeShot() { const a = Math.random() * 6.283, cm = new THREE.PerspectiveCamera(58, C.camera.aspect, 0.1, 400); cm.position.set(Math.sin(a) * 19, 2.4, Math.cos(a) * 19); cm.lookAt(0, 3.4, 0);
    const inFrame = p => { const d = Math.hypot(p.x, p.z); return d < CFG.shotRadius && d > 3 && (p.x * Math.sin(a) + p.z * Math.cos(a)) / d > 0.2; };
    flash.classList.add('on'); setTimeout(() => flash.classList.remove('on'), 60); document.body.classList.add('shot'); C.renderer.render(scene, cm); const url = C.canvas.toDataURL('image/jpeg', 0.85); document.body.classList.remove('shot');
    const me = S.area === 'city' && inFrame(player.group.position), others = people.filter(n => n.area === 'city' && n.av.group.visible && inFrame(n.av.group.position)).map(n => n.name).slice(0, 8);
    if (me) { grantCoupon('knit30', '트리 앞 사진'); st.m.shotIn++; save(); }
    sheet('트리 앞 단체 사진', me ? '사진에 찍혔어요 · 쿠폰을 받았어요' : '이번에는 사진 밖에 있었어요', `<div class="hero" style="aspect-ratio:auto"><img src="${url}" alt=""></div><p class="note" style="font-size:13px"><b>찍힌 이웃</b> · ${[me ? '나' : null, ...others].filter(Boolean).map(esc).join(', ') || '아무도 없었어요'}</p>${me ? `<div class="xw me"><b>${COUPON.knit30[0]} 쿠폰</b><small>${CFG.couponUntil}까지</small></div>` : '<p class="note">카메라는 매번 다른 쪽에서 찍어요. 다음 시간에는 트리 가까이에 서 보세요.</p>'}<button class="btn p big" style="width:100%;margin-top:10px" data-a="close">좋아요</button>`); }

  // ───────── 이벤트 창
  const tabs = () => `<div class="tabs">${[['stamp', '스탬프'], ['item', '아이템'], ['coupon', '쿠폰'], ['info', '안내']].map(([k, t]) => `<button class="${tab === k ? 'on' : ''}" data-a="x" data-v="tab:${k}">${t}</button>`).join('')}</div>`;
  function open(t) { if (t) tab = t; const ph = phase(), d = today(); let body;
    if (tab === 'stamp') { const cap = ph === 'main' ? 1 : ph === 'makeup' ? CFG.makeupPerDay : ph === 'knit' ? 1 : 0;
      body = `<div class="xst">${Array.from({ length: CFG.stampNeed }, (_, i) => `<i class="${i < st.stamps ? 'ok' : ''}">${i < st.stamps ? '완료' : i + 1}</i>`).join('')}</div>
<p class="note" style="margin:0 2px 10px;font-size:13px">${st.complete ? '<b>완주했어요!</b> 선물이 도착했어요.' : ph === 'main' ? `미션을 <b>하루에 하나</b> 하면 스탬프 한 개 — 오늘 ${d.got ? '받았어요' : '아직이에요'}` : ph === 'makeup' ? `<b>보충 기간</b> — 놓친 스탬프를 하루 ${CFG.makeupPerDay}개까지 채울 수 있어요 (오늘 ${d.got}개)` : ph === 'knit' ? '지금은 <b>온라인 함뜨</b> 미션만 스탬프가 돼요' : '이벤트가 끝났어요'}</p>`
        + MISSIONS.map(([id, name, how]) => { const ok = d.done.includes(id), off = ph === 'knit' && id !== 'knit'; return `<div class="xm ${ok ? 'ok' : ''}" style="${off ? 'opacity:.45' : ''}"><i>${ok ? '✓' : ''}</i><div><b>${name}</b><small>${how}${id === 'collect' ? ` · ${NORMAL.filter(i => st.items[i.id]).length}/${NORMAL.length}` : ''}</small></div>${id === 'invite' && !ok ? '<button class="btn b" data-a="x" data-v="invite">초대 링크</button>' : ''}</div>`; }).join('')
        + `<p class="note">스탬프 3개부터 경품 추첨 대상이에요. 자세한 것은 [안내]에서.</p>`; }
    else if (tab === 'item') { const d2 = boxDay();
      body = `<p class="note" style="margin:0 2px 10px;font-size:13px">마을 곳곳의 선물박스를 열어 보세요. 오늘 남은 기회 <b>${CFG.boxTries - d2.n}번</b></p><div class="xg">${ITEMS.map(it => { const n = st.items[it.id] || 0, on = st.wear.includes(it.id); return `<div class="xc ${n ? '' : 'no'}"><u style="background:${it.c}"></u><b>${it.name}</b><small>${it.special ? '크리스마스 타임 한정' : it.kind === 'room' ? '집 꾸미기' : '캐릭터'}</small>${n > 1 ? `<em>${n}</em>` : ''}${n && it.kind === 'wear' ? `<button class="btn ${on ? 'p' : 'line'}" data-a="x" data-v="wear:${it.id}">${on ? '쓰는 중' : '쓰기'}</button>` : ''}${n > 1 ? `<button class="btn b" data-a="x" data-v="giftPick:${it.id}">선물하기</button>` : ''}</div>`; }).join('')}</div><p class="note">같은 아이템이 또 나오면 <b>뜨친에게 선물</b>할 수 있어요. 가랜드·줄 전구는 내 집에 걸려요.</p>`; }
    else if (tab === 'coupon') { body = st.coupons.length ? st.coupons.map((c, i) => `<div class="xm ${c.used ? 'ok' : ''}"><i>${c.used ? '✓' : ''}</i><div><b>${COUPON[c.k][0]}</b><small>${COUPON[c.k][1]} · ${c.from} · ${CFG.couponUntil}까지</small></div>${c.used ? '' : `<button class="btn p" data-a="x" data-v="use:${i}">사용하기</button>`}</div>`).join('') : '<p class="note" style="text-align:center;padding:26px 0;font-size:13.5px">아직 쿠폰이 없어요.<br>크리스마스 타임에 산타와 가위바위보를 하거나<br>트리 앞 단체 사진에 찍혀 보세요.</p>';
      body += '<p class="note">쿠폰은 앞으로 나올 기능을 먼저 써 보는 체험권이에요.</p>'; }
    else body = `<div class="xh" style="margin-top:0">경품</div><table class="xt">${PRIZES.map(p => `<tr><td>${p[0]}</td><td>${p[1]}</td><td>${p[2]}</td></tr>`).join('')}</table>
<div class="xh">일정</div><table class="xt"><tr><td>12.21(월)~25(금)</td><td>매일 미션 · 선물박스 · 크리스마스 타임</td></tr><tr><td>12.26(토)~28(월)</td><td>놓친 미션 보충 기간</td></tr><tr><td>~12.31(목)</td><td>온라인 함뜨 미션 연장</td></tr><tr><td>${CFG.announce}</td><td>당첨자 발표 (지기 채팅)</td></tr><tr><td>${CFG.ship}</td><td>경품 발송</td></tr></table>
<div class="xh">크리스마스 타임</div><p class="note" style="margin-top:0;font-size:13px">매일 <b>${CFG.slots.map(([h, m]) => `${h < 12 ? '오전' : h === 12 ? '낮' : '밤'} ${h > 12 ? h - 12 : h}시${m ? ' ' + m + '분' : ''}`).join(' · ')}</b>부터 ${CFG.slotMin}분 동안 눈이 내리고 트리에 불이 켜져요. 산타와 가위바위보, 금빛 선물박스, 트리 앞 단체 사진이 이때만 열려요. 시작 ${CFG.pushBefore}분 전에 알림을 보내 드려요.</p>
<div class="xh">규칙</div><p class="note" style="margin-top:0;font-size:13px">선물박스와 산타 게임은 하루 ${CFG.boxTries}번씩. 당첨된 분께는 경품을 보낼 주소를 지기 채팅으로 따로 여쭤봐요.</p>`;
    body += `<div class="xdemo"><p>시안 확인용 — 실제 앱에는 없는 버튼이에요 · 지금 <b>${CFG.days[st.day]}</b></p><div><button class="btn" data-a="x" data-v="next">다음 날로</button><button class="btn" data-a="x" data-v="slot">${slot ? '크리스마스 타임 끝내기' : '크리스마스 타임 시작'}</button><button class="btn" data-a="x" data-v="stat">운영 기록</button><button class="btn" data-a="x" data-v="reset">처음으로</button></div></div>`;
    sheet('크리스마스 이벤트', `${CFG.days[st.day]} · 스탬프 ${st.stamps}/${CFG.stampNeed}`, tabs() + body); }
  function openWish() { const mine = st.wishes.length;
    sheet('소원쪽지', `트리에 달린 쪽지 ${WISHES.length + 28 + mine}장`, `<input id="xwish" maxlength="${CFG.wishMax}" placeholder="올해의 뜨개 소원을 적어 보세요 (${CFG.wishMax}자)"><button class="btn p big" style="width:100%" data-a="x" data-v="wish">트리에 달기</button><div class="xh">이웃들의 소원</div>${st.wishes.map(w => `<div class="xw me">${esc(w)}<small>나</small></div>`).join('')}${WISHES.map(([n, w]) => `<div class="xw">${w}<small>${n}</small></div>`).join('')}<p class="note">쪽지는 마을의 모든 이웃이 볼 수 있어요. 연락처·광고는 적지 말아 주세요.</p>`); const i = document.getElementById('xwish'); if (i) i.addEventListener('keydown', e => e.stopPropagation()); }
  const friends = () => people.filter(n => C.isBuddy(n.id) && !n.src);

  ACT.x = v => { const [k, a] = String(v).split(':');
    if (k === 'tab') open(a);
    else if (k === 'wear') { const HEAD = ['hat', 'band']; if (st.wear.includes(a)) st.wear = st.wear.filter(x => x !== a); else { if (HEAD.includes(a)) st.wear = st.wear.filter(x => !HEAD.includes(x)); st.wear.push(a); } save(); dressMe(); C.spin(); open('item'); }
    else if (k === 'giftPick') { const fs = friends(); sheet(`${IT[a].name} 선물하기`, '뜨친에게만 보낼 수 있어요', fs.length ? fs.map(n => `<div class="xm"><i style="background:${n.look.hair}"></i><div><b>${n.name}</b><small>뜨친 · 뜨개 ${n.lv}단계</small></div><button class="btn p" data-a="x" data-v="gift:${a}|${n.id}">보내기</button></div>`).join('') : '<p class="note" style="text-align:center;padding:24px 0;font-size:13.5px">아직 뜨친이 없어요.<br>마을에서 이웃을 눌러 뜨친 신청을 해 보세요.</p>'); }
    else if (k === 'gift') { const [id, nid] = a.split('|'), n = people.find(p => p.id === nid); if ((st.items[id] || 0) < 2) return; st.items[id]--; st.m.gift = (st.m.gift || 0) + 1; closeSheet(); toast(`${n.name}님에게 ${IT[id].name} 선물을 보냈어요`); n.av.wave(); n.av.say('고마워요! 🎁', 4); log(n.name, '선물 고마워요!');
      const lack = NORMAL.filter(i => !st.items[i.id]); if (lack.length && !st.gave[st.day]) { st.gave[st.day] = 1; save(); setTimeout(() => gain(lack[0].id, `${n.name}님이 답례를 보냈어요`), 2600); } else save(); }
    else if (k === 'santa') openSanta(); else if (k === 'rps') rps(a);
    else if (k === 'use') { const c = st.coupons[+a]; c.used = true; st.m.used[c.k] = (st.m.used[c.k] || 0) + 1; save(); applyHomeProps();
      sheet(`${COUPON[c.k][0]} 쿠폰을 썼어요`, c.k === 'knit30' ? '다음 온라인 함뜨에서 30분이 더해져요' : '내 집에 벽난로가 놓였어요', `<p class="note" style="font-size:14px;color:#22362A"><b>이 기능, 다음에도 쓰고 싶으세요?</b></p>${[['yes', '꼭 쓰고 싶어요'], ['some', '가끔은 쓸 것 같아요'], ['no', '없어도 괜찮아요']].map(([v2, t]) => `<button class="q" data-a="x" data-v="again:${c.k}|${v2}">${t}</button>`).join('')}`); }
    else if (k === 'again') { st.m.again[a] = (st.m.again[a] || 0) + 1; save(); toast('알려 주셔서 고마워요'); open('coupon'); }
    else if (k === 'wish') { const t = (document.getElementById('xwish').value || '').trim().slice(0, CFG.wishMax); if (!t) return toast('소원을 한 줄 적어 주세요'); st.wishes.unshift(t); save(); layTags(); closeSheet(); burst({ x: 0, y: 3, z: 4 }, 10); toast('소원쪽지를 트리에 달았어요'); hit('wish'); }
    else if (k === 'invite') { try { navigator.clipboard && navigator.clipboard.writeText('https://app.knitup.co.kr/').catch(() => {}); } catch (e) { /* 복사 권한 없음 */ } toast('초대 링크를 복사했어요 (시안: 친구가 가입한 것으로)'); hit('invite'); open('stamp'); }
    else if (k === 'post') { closeSheet(); toast('커뮤니티에 올렸어요 (시안)'); hit('shot'); }
    else if (k === 'next') { st.day = Math.min(CFG.days.length - 1, st.day + 1); save(); slotEnd(); layBoxes(); open(); }
    else if (k === 'slot') { closeSheet(); if (slot) slotEnd(); else { banner(`알림 · ${CFG.pushBefore}분 뒤 큰 트리 광장에 눈이 내려요`, 3.5); setTimeout(() => slotStart(true), 3800); } }
    else if (k === 'reset') { st = blank(); save(); slotEnd(); layBoxes(); layTags(); dressMe(); applyHomeProps(); pet.visible = false; badge(); open('stamp'); }
    else if (k === 'stat') { const m = st.m, r = (a2, b) => b ? Math.round(a2 / b * 100) + '%' : '—', row = (a2, b) => `<tr><td>${a2}</td><td>${b}</td></tr>`;
      sheet('운영 기록 (시안)', '이 기기에서 쌓인 숫자 — 실제로는 서버가 모아요', `<table class="xt">${row('마을 방문', m.visit + '번')}${row('스탬프', st.stamps + '개' + (st.complete ? ' · 완주' : ''))}${MISSIONS.map(([id, n]) => row('미션 · ' + n, (m.mission[id] || 0) + '번')).join('')}${row('선물박스', `${m.boxOpen}번 열어 ${m.boxWin}번 당첨`)}${row('산타 게임', `${m.santaPlay}판 · ${m.santaWin}번 이김`)}${row('크리스마스 타임 참여', m.slot + '번 · 사진에 찍힘 ' + m.shotIn + '번')}${Object.keys(COUPON).map(k2 => row('쿠폰 · ' + COUPON[k2][0], `받음 ${m.got[k2] || 0} · 씀 ${m.used[k2] || 0} (${r(m.used[k2] || 0, m.got[k2] || 0)})`)).join('')}${row('다시 쓰고 싶다', Object.entries(m.again).map(([k2, n]) => `${k2.replace('|', ' ')} ${n}`).join(' · ') || '—')}</table><button class="btn p big" style="width:100%;margin-top:10px" data-a="x" data-v="tab:stamp">돌아가기</button>`); }
  };

  // ───────── 마을과 잇기
  let knitT = 0, knitOk = false, cdShown = -1;
  const api = {
    on: true, hit, open,
    snow: () => !!slot,
    region(id) { city = !!(C.regions.find(r => r.id === id) || {}).xmas; G.visible = city; bEv.style.display = city ? '' : 'none'; if (!city) { santa.group.visible = false; } else { W.xOn = slot ? 1 : 0.06; santa.group.visible = !!slot; } },
    seat(s) { knitT = 0; knitOk = !!s && s.kind !== 'bench' && s.area !== 'home'; },
    act(p) { if (!city || S.area !== 'city') return null;
      if (slot && Math.hypot(p.x - santa.group.position.x, p.z - santa.group.position.z) < 2.4) return { label: '산타와 가위바위보', fn: openSanta, key: santa };
      if (slot && sp.g.visible && Math.hypot(p.x - sp.x, p.z - sp.z) < 1.8) return { label: '금빛 선물박스 열기', fn: () => { boxDay().sp = true; sp.g.visible = false; burst({ x: sp.x, y: 0.3, z: sp.z }, 14); gain('cape', '크리스마스 타임 한정 · 스페셜 착장'); }, key: sp };
      for (const b of boxes) if (!b.open && Math.hypot(p.x - b.x, p.z - b.z) < 1.7) return { label: '선물박스 열기', fn: () => openBox(b), key: b };
      const d = Math.hypot(p.x, p.z); if (d < 7.6 && d > 4) return { label: '소원쪽지 달기', fn: openWish, key: tags };
      return null; },
    step(dt, T) {
      if (acc.head.parent !== player.head) dressMe();
      if (S.seat && knitOk) { knitT += dt; if (knitT >= knitSec) { knitOk = false; hit('knit'); } }
      if (pet.visible) { const p = player.group.position, f = player.face, tx = p.x - Math.sin(f) * 0.9 + Math.cos(f) * 0.5, tz = p.z - Math.cos(f) * 0.9 - Math.sin(f) * 0.5, dx = tx - pet.position.x, dz = tz - pet.position.z, d = Math.hypot(dx, dz); if (d > 6) pet.position.set(tx, p.y, tz); else if (d > 0.15) { const k = Math.min(1, dt * 3.2); pet.position.x += dx * k; pet.position.z += dz * k; pet.rotation.y = Math.atan2(dx, dz); } pet.position.y = (S.seat ? 0 : p.y) + (d > 0.2 ? Math.abs(Math.sin(T * 9)) * 0.07 : 0); }
      if (hp.flame) hp.flame.scale.y = 1 + Math.sin(T * 9) * 0.18;
      if (!city) return;
      if (!slot && realSlot()) slotStart(false);
      for (const b of boxes) if (!b.open) { b.g.position.y = 0.12 + Math.sin(T * 2.2 + b.i) * 0.09; b.g.rotation.y = T * 0.6 + b.i; }
      for (const m of tags.children) m.rotation.z = Math.sin(T * 1.6 + m.userData.i) * 0.12;
      if (!slot) return;
      slot.t += dt; sp.g.rotation.y = T * 1.4; sp.g.position.y = 0.2 + Math.sin(T * 3) * 0.12;
      santaA += dt * 0.11; const sx = Math.sin(santaA) * 12.5, sz = Math.cos(santaA) * 12.5, near = Math.hypot(player.group.position.x - sx, player.group.position.z - sz) < 3;
      if (!near) { santa.group.position.set(sx, 0, sz); santa.group.rotation.y = santaA + Math.PI / 2; santa.mode = 'walk'; santa.speed = 1.4; } else { santaA -= dt * 0.11; santa.mode = 'idle'; santa.group.rotation.y = Math.atan2(player.group.position.x - sx, player.group.position.z - sz); }
      santa.update(dt); santa.group.visible = S.area === 'city';
      if (!slot.shot) { const left = Math.ceil(CFG.shotAfter - slot.t); if (left <= 10 && left > 0 && left !== cdShown) { cdShown = left; banner(`트리 앞 단체 사진 · 트리 가까이 모이세요<b>${left}</b>`, 0); } if (left <= 0) { slot.shot = true; ban.classList.remove('on'); treeShot(); } }
      if (slot && slot.demo && slot.t > CFG.demoSlotSec) slotEnd();
      else if (slot && !slot.demo && !realSlot()) slotEnd();
    },
  };
  W.xOn = 0.06; layBoxes(); layTags(); dressMe(); applyHomeProps(); pet.visible = st.complete; badge();
  window.KN_XMAS = { api, get st() { return st; }, boxes, sp, santa, player };   // 시안 확인용
  if (q.get('evtab')) setTimeout(() => open(q.get('evtab')), 400);
  if (q.has('evslot')) setTimeout(() => slotStart(true), 600);
  return api;
}
