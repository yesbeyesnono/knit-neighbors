// 뜨개 마을 — 실제 이웃이 서로 보이기(자리·걸음·말풍선). 같은 마을에 있는 사람끼리 위치를 주고받는다.
// 신호는 앱 안에서는 Supabase Realtime(부모 창의 KN_TOWN_SB), 시안에서는 같은 브라우저의 탭끼리(BroadcastChannel).
// 보내는 것: 닉네임 · 있는 곳(건물) · 좌표 · 자세 · 입은 작품 번호 · 겉모습(머리·피부·바지 색, 성탄 장식, 데리고 다니는 친구 — 바뀔 때와 2초 안부 때만). 사진·계정 정보는 보내지 않는다.
import { Avatar } from './avatar.js';

const uid = Math.random().toString(36).slice(2, 10);
/* 같은 계정이 두 곳(휴대폰 + 웹 등)에서 들어와도 '나'가 둘로 보이지 않게(2026-12-21): 계정에서 만든 짧은 표(u)를 함께 보내고, 내 표와 같은 이웃은 그리지 않는다. 계정 번호 자체는 보내지 않는다 */
let acct = ''; function acctSet() { if (acct) return; try { const me = (window.parent !== window && window.parent.KN_TOWN_ME) || null, id = me && me.uid; if (id) { let h = 5381; for (let i = 0; i < id.length; i++) h = ((h << 5) + h + id.charCodeAt(i)) | 0; acct = (h >>> 0).toString(36); } } catch (e) {} }
let awayF = false;
const HAIR = ['#4A3A30', '#6B4A3A', '#2E2A28', '#8A6A4A', '#3A2F2A', '#7A5A44'], STYLE = ['bob', 'long', 'bun', 'pony', 'twin'], PANTS = ['#59657A', '#7A6A5A', '#3F4756', '#4E5A4A', '#6A5A78'];
const clean = (s, n) => String(s == null ? '' : s).replace(/[<>&"'`]/g, '').slice(0, n);
const num = v => (typeof v === 'number' && isFinite(v) ? Math.max(-5000, Math.min(5000, v)) : 0);
const ang = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const HEX = /^#[0-9A-Fa-f]{6}$/, XW = ['hat', 'band', 'beard', 'mitt', 'cape'], XP = ['rudolph', 'puppy', 'lamb'];   // 받은 겉모습은 정해진 값만 쓴다
// 이웃의 겉모습(2026-12-14 [이정표 #1-29]): 머리 모양·색·피부·바지는 몸을 다시 만들고, 성탄 장식·친구는 xmas.js 가 붙인다(o.xpeer)
function look(P, l) {
  if (!l || typeof l !== 'object') return; const k = JSON.stringify(l).slice(0, 300); if (k === P.l) return; P.l = k;
  const L = {}; if (STYLE.includes(l.h)) L.hairStyle = l.h; for (const [a, b] of [['hc', 'hair'], ['sk', 'skin'], ['pa', 'pants']]) if (typeof l[a] === 'string' && HEX.test(l[a])) L[b] = l[a];
  if (Object.keys(L).some(x => P.av.look[x] !== L[x])) { try { P.av.restyle(L); } catch (e) {} }
  const x = { wear: Array.isArray(l.x) ? [...new Set(l.x.filter(v => XW.includes(v)))] : [], pet: XP.includes(l.p) ? l.p : '' };
  if (o.xpeer) { try { o.xpeer(P, x); } catch (e) {} }
}
function par(k) { try { return (window.parent !== window && window.parent[k]) || null; } catch (e) { return null; } }
function openTx(room, recv) {
  const sb = par('KN_TOWN_SB'), me = par('KN_TOWN_ME');
  if (sb) {
    const ch = sb.channel('town:' + (me && me.test ? 'test:' : '') + room, { config: { broadcast: { self: false } } }); let ok = false;
    ch.on('broadcast', { event: 'm' }, e => recv(e.payload)).subscribe(st => { ok = st === 'SUBSCRIBED'; });
    return { kind: 'server', send: m => { if (ok) ch.send({ type: 'broadcast', event: 'm', payload: m }); }, close: () => sb.removeChannel(ch) };
  }
  const bc = new BroadcastChannel('kn-town:' + room); bc.onmessage = e => recv(e.data);
  return { kind: 'tab', send: m => bc.postMessage(m), close: () => bc.close() };
}

let o = null, tx = null, room = null, sendT = 0, beatT = 0, last = '', lastL = '', shard = 1, hi = false, srvT = 0, nearT = 0, entering = 0;
const caps = { gap: 0.4, near: 30, cafe: 20 };   // 서버 값(app_config.town_caps)으로 덮어쓴다 — gap 위치 보내는 간격(초) · near 한 화면에 그리는 이웃 수 · cafe 작가 자리 한도
// 마을 나누기(schema 203): 사람이 많으면 서버가 '산타 마을 2, 3…'으로 나눠 넣는다. 1번은 옛 채널 이름 그대로
async function rpc(fn, args) { const sb = par('KN_TOWN_SB'); if (!sb) return null; try { const { data, error } = await sb.rpc(fn, args || {}); return error ? null : data; } catch (e) { return null; } }
function tune(info) { if (!info) return; if (+info.gap) caps.gap = Math.max(0.2, Math.min(2, +info.gap)); if (+info.near) caps.near = Math.max(5, Math.min(80, +info.near)); if (+info.cafe) caps.cafe = Math.max(2, Math.min(50, +info.cafe)); caps.lock = !!info.lock; }
function open(r, info) { tune(info); shard = (info && (info.shard | 0)) || 1; tx = openTx(r + (shard > 1 ? ':' + shard : ''), recv); beatT = 0.8; sendT = 0; hi = true; srvT = 45; if (o.room) o.room({ shard, n: (info && info.n) || 0 }); }
function shut() { if (tx) { tx.send({ t: 'bye', id: uid }); tx.close(); tx = null; } clear(); last = ''; lastL = ''; }
const peers = new Map();
function drop(P) { if (o.xpeer) { try { o.xpeer(P, null); } catch (e) {} } if (P.seat) { if (P.seat.taken === P) P.seat.taken = null; P.seat = null; } o.scene.remove(P.av.group); peers.delete(P.id); if (o.count) o.count(peers.size); }
function clear() { for (const P of [...peers.values()]) drop(P); }
/* 닉네임을 아직 못 받은 기기는 이름을 '나'로 보낸다 — 이웃 화면에 '나'가 둘로 보이지 않게 '이웃'으로(2026-12-21 대표) */
function pname(n) { const v = clean(n, 20); return (!v || v === '나') ? '이웃' : v; }
/* 옛 앱(1.0.17 까지)은 이웃에게 이름을 늘 '나'로 보낸다 — 서버의 마을 명단(town_who)에서 짝을 찾아 닉네임을 붙인다(2026-12-21 대표 "닉네임 보여지는 오류").
   계정 표(u)가 있으면 그것으로, 없으면 '이름 모르는 이웃 한 명 ↔ 명단에 남은 한 명'일 때만. 헷갈리면 '이웃' 그대로 둔다 */
const fixN = new Map(); let fixT = 4, fixBusy = false;
function tagOf(id) { let h = 5381; id = String(id || ''); for (let i = 0; i < id.length; i++) h = ((h << 5) + h + id.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
async function fixNames() {
  if (fixBusy) return; const un = [...peers.values()].filter(P => P.name === '이웃' && !P.fresh); if (!un.length) return;
  fixBusy = true; try {
    const l = await rpc('town_who'); if (!Array.isArray(l)) return;
    const all = [...peers.values()], left = [], set = (P, x) => { const v = clean(x.n, 20); if (!v || v === '나' || !peers.has(P.id)) return; fixN.set(P.id, v); drop(P); };
    for (const x of l) { if (!x || !x.id || !x.n) continue; const t = tagOf(x.id), nm = clean(x.n, 20);
      const byU = un.find(P => P.u && P.u === t); if (byU) { set(byU, x); continue; }
      if (all.some(P => (P.u && P.u === t) || (P.name !== '이웃' && P.name === nm))) continue; left.push(x); }
    const rest = un.filter(P => peers.has(P.id) && !P.u); if (rest.length === 1 && left.length === 1) set(rest[0], left[0]);
  } finally { fixBusy = false; }
}
function peer(m) {
  let P = peers.get(m.id); if (P) return P;
  if (peers.size >= 90) return null;
  const h = parseInt(m.id, 36) || 0, name = fixN.get(m.id) || pname(m.n);
  const av = new Avatar({ skin: '#FBE3D0', hair: HAIR[h % HAIR.length], hairStyle: STYLE[(h >> 3) % STYLE.length], pants: PANTS[(h >> 6) % PANTS.length], shoes: '#F7F3EA', name, tag: 'real' });
  P = { id: m.id, name, av, a: '', w: '', l: '', spin: 0, eT: 0, seat: null, tx: 0, ty: 0, tz: 0, tr: 0, seen: 0, fresh: true }; av.group.visible = false; av.group.userData.peer = P; o.scene.add(av.group); peers.set(m.id, P); if (o.count) o.count(peers.size);
  return P;
}
function recv(m) {
  if (!o || !m || typeof m.id !== 'string' || m.id === uid || !/^[a-z0-9]{4,12}$/.test(m.id)) return;
  if (acct && m.u === acct) { const G = peers.get(m.id); if (G) drop(G); return; }   /* 다른 기기의 '나' */
  if (typeof m.u === 'string' && m.u && m.t === 'p') { for (const G of [...peers.values()]) if (G.u === m.u && G.id !== m.id) drop(G); }   /* 같은 이웃의 옛 연결은 지운다 */
  if (m.t === 'bye') { const P = peers.get(m.id); if (P) drop(P); return; }
  { const G = peers.get(m.id); if (G && G.name === '이웃' && m.t === 'p' && pname(m.n) !== '이웃') drop(G); }   /* 이름이 뒤늦게 오면 이름표를 새로 */
  const P = peer(m); if (!P) return; P.seen = performance.now(); if (typeof m.u === 'string') P.u = m.u.slice(0, 12);
  if (m.t === 'p') {
    P.a = clean(m.a, 12); P.tx = num(m.x); P.ty = Math.max(-2, Math.min(30, num(m.y))); P.tz = num(m.z); P.tr = num(m.r); P.av.mode = ['idle', 'walk', 'knit', 'sit'].includes(m.m) ? m.m : 'idle';
    const w = JSON.stringify(m.w || {}).slice(0, 400); if (w !== P.w) { P.w = w; try { P.av.setOutfit(o.outfit(m.w || {})); } catch (e) {} }
    if (m.l) look(P, m.l);
    const s = Number.isInteger(m.s) && P.a !== 'home' ? o.seats[m.s] : null;   /* 집은 저마다 자기 집 — 이웃이 자기 집 소파에 앉아도 내 집 자리는 그대로 */
    if (s !== P.seat) { if (P.seat && P.seat.taken === P) P.seat.taken = null; P.seat = s || null; if (s && !s.taken) s.taken = P; }
    if (P.av.setBusy) P.av.setBusy(s && s.kind !== 'bench' ? '함께 뜨는 중' : '');
    if (P.fresh) { P.fresh = false; P.av.group.position.set(P.tx, P.ty, P.tz); P.av.group.rotation.y = P.tr; if (m.hi) send(true); }
  } else if (m.t === 'c') { const t = clean(m.text, 120); if (t && P.a === o.area() && P.a !== 'home') { P.av.say(t); o.log(P.name, t); if (o.heard) { try { o.heard(P, t); } catch (e) {} } } }
  else if (m.t === 'call') { if (m.to === uid && o.called) { try { o.called(P, clean(m.seat, 40), clean(m.where, 24)); } catch (e) {} } }   /* 탁자에 앉은 이웃이 '자리로 부르기'(2026-12-21 시안 town_talk_seated_v1 A) — 나에게 온 것만 */
  else if (m.t === 'e') { const now = performance.now(); if (now - P.eT < 300) return; P.eT = now;   // 너무 자주 오는 동작은 건너뜀
    if (m.e === 'wave') { P.av.wave(); if (P.a === o.area() && P.a !== 'home') P.av.say('안녕하세요 🧶', 2.5); }
    else if (m.e === 'heart') { if (P.a === o.area() && P.a !== 'home' && o.burst) o.burst(P.av.group.position, 6); }
    else if (m.e === 'spin') P.spin = 1.1; }
}
function send(force, hi) {
  if (!tx) return; acctSet(); const s = o.me(), m = { t: 'p', id: uid, u: acct || undefined, n: s.n === '나' ? '' : s.n, a: s.a, x: +s.x.toFixed(2), y: +s.y.toFixed(2), z: +s.z.toFixed(2), r: +s.r.toFixed(2), m: s.m, s: s.s, w: s.w };
  const L = s.l ? JSON.stringify(s.l) : '', lc = L !== lastL;   // 겉모습은 바뀔 때와 2초 안부 때만 싣는다(걸을 때마다 보내지 않음)
  const k = JSON.stringify(m); if (!force && k === last && !lc) return; last = k; lastL = L; if (L && (force || lc)) m.l = s.l; if (hi) m.hi = 1; tx.send(m);
}

export const Net = {
  uid, peers,
  start(opt) { o = opt; addEventListener('pagehide', () => { if (tx) tx.send({ t: 'bye', id: uid }); rpc('town_leave'); }); },
  away() { if (tx && !awayF) { awayF = true; tx.send({ t: 'bye', id: uid }); } },   /* 화면이 꺼지거나 뒤로 갔을 때: 이웃 화면에서 바로 사라진다 */
  tick(dt) {
    if (!o) return; if (awayF) { awayF = false; beatT = 0; hi = true; }
    const r = o.region(); if (r !== room) { shut(); room = r; const k = ++entering; rpc('town_enter', { p_region: r }).then(info => { if (k === entering && room === r && !tx) open(r, info); }); }
    sendT -= dt; beatT -= dt; srvT -= dt; nearT -= dt;
    fixT -= dt; if (tx && fixT <= 0) { fixT = 20; fixNames(); }
    if (tx) { if (beatT <= 0) { beatT = 2; sendT = caps.gap; send(true, hi); hi = false; } else if (sendT <= 0) { sendT = caps.gap; send(false); } }
    if (tx && srvT <= 0) { srvT = 45; rpc('town_beat').then(n => { if (typeof n === 'number' && n > 0 && o.room) o.room({ shard, n }); }); }   // 아직 있어요(서버가 마을 사람 수를 셈)
    const now = performance.now(), area = o.area(), k = 1 - Math.exp(-dt * 6);
    if (nearT <= 0) { nearT = 0.5; const s = o.me(), l = [...peers.values()].filter(P => P.a === area && area !== 'home').map(P => [(P.tx - s.x) ** 2 + (P.tz - s.z) ** 2, P]).sort((a, b) => a[0] - b[0]); l.forEach((e, i) => { e[1].far = i >= caps.near && !e[1].seat; }); }   // 가까운 이웃만 그린다(휴대폰이 버거워하지 않게)
    for (const P of [...peers.values()]) {
      if (now - P.seen > 7000) { drop(P); continue; }
      const g = P.av.group; g.visible = P.a === area && area !== 'home' && !P.far;   /* 내 집에는 나만(2026-12-17 대표: 각자 자기 집에 있는 이웃이 내 집 소파에 함께 보였음) */ if (P.xpet) P.xpet.visible = g.visible && !!P.xpetM; if (!g.visible) continue;
      g.position.x += (P.tx - g.position.x) * k; g.position.y += (P.ty - g.position.y) * k; g.position.z += (P.tz - g.position.z) * k;
      if (P.spin > 0) { P.spin -= dt; g.rotation.y = P.tr + (1.1 - Math.max(0, P.spin)) / 1.1 * Math.PI * 2; } else g.rotation.y = ang(g.rotation.y, P.tr, k);   // 빙글
      P.av.speed = 3.5; P.av.update(dt); if (o.xstep) o.xstep(P, dt, now / 1000);
    }
  },
  chat(text) { if (tx) tx.send({ t: 'c', id: uid, n: o.me().n, text: String(text).slice(0, 120) }); },
  call(to, seat, where) { if (tx) tx.send({ t: 'call', id: uid, n: o.me().n, to, seat: String(seat).slice(0, 40), where: String(where || '').slice(0, 24) }); },
  emote(e) { if (tx) tx.send({ t: 'e', id: uid, n: o.me().n, e }); },
  tag(id) { return tagOf(id); },   /* 계정 표(u)와 같은 계산 — 이름을 못 받은 이웃을 목록에서 찾을 때 */
  who() { return rpc('town_who'); },   // 같은 마을에 지금 있는 사람(닉네임·단계·작품 수·내 뜨친 — schema 231). 눌렀을 때만 묻는다
  here(area) { return area === 'home' ? [] : [...peers.values()].filter(P => P.a === area); },
  caps, get shard() { return shard; },
  rooms() { return rpc('town_rooms', { p_region: room }); },   // 마을 목록(번호 · 사람 수 · 내 뜨친 수)
  move(n) { const r = room; return rpc('town_move', { p_region: r, p_shard: n }).then(info => { if (info && info.ok && room === r) { ++entering; shut(); open(r, info); } return info; }); },
  debug() { return { uid, room, shard, caps, tx: tx && tx.kind, peers: [...peers.values()].map(P => ({ id: P.id, name: P.name, a: P.a, x: P.tx, z: P.tz, m: P.av.mode, seat: P.seat ? o.seats.indexOf(P.seat) : null, vis: P.av.group.visible })) }; },
};
window.__net = Net;
