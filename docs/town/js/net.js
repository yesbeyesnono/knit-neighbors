// 뜨개 마을 — 실제 이웃이 서로 보이기(자리·걸음·말풍선). 같은 마을에 있는 사람끼리 위치를 주고받는다.
// 신호는 앱 안에서는 Supabase Realtime(부모 창의 KN_TOWN_SB), 시안에서는 같은 브라우저의 탭끼리(BroadcastChannel).
// 보내는 것: 닉네임 · 있는 곳(건물) · 좌표 · 자세 · 입은 작품 번호. 사진·계정 정보는 보내지 않는다.
import { Avatar } from './avatar.js';

const uid = Math.random().toString(36).slice(2, 10);
const HAIR = ['#4A3A30', '#6B4A3A', '#2E2A28', '#8A6A4A', '#3A2F2A', '#7A5A44'], STYLE = ['bob', 'long', 'bun', 'pony', 'twin'], PANTS = ['#59657A', '#7A6A5A', '#3F4756', '#4E5A4A', '#6A5A78'];
const clean = (s, n) => String(s == null ? '' : s).replace(/[<>&"'`]/g, '').slice(0, n);
const num = v => (typeof v === 'number' && isFinite(v) ? Math.max(-5000, Math.min(5000, v)) : 0);
const ang = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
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

let o = null, tx = null, room = null, sendT = 0, beatT = 0, last = '';
const peers = new Map();
function drop(P) { if (P.seat) { if (P.seat.taken === P) P.seat.taken = null; P.seat = null; } o.scene.remove(P.av.group); peers.delete(P.id); if (o.count) o.count(peers.size); }
function clear() { for (const P of [...peers.values()]) drop(P); }
function peer(m) {
  let P = peers.get(m.id); if (P) return P;
  if (peers.size >= 40) return null;
  const h = parseInt(m.id, 36) || 0, name = clean(m.n, 12) || '이웃';
  const av = new Avatar({ skin: '#FBE3D0', hair: HAIR[h % HAIR.length], hairStyle: STYLE[(h >> 3) % STYLE.length], pants: PANTS[(h >> 6) % PANTS.length], shoes: '#F7F3EA', name, tag: 'real' });
  P = { id: m.id, name, av, a: '', w: '', seat: null, tx: 0, ty: 0, tz: 0, tr: 0, seen: 0, fresh: true }; av.group.visible = false; o.scene.add(av.group); peers.set(m.id, P); if (o.count) o.count(peers.size);
  return P;
}
function recv(m) {
  if (!o || !m || typeof m.id !== 'string' || m.id === uid || !/^[a-z0-9]{4,12}$/.test(m.id)) return;
  if (m.t === 'bye') { const P = peers.get(m.id); if (P) drop(P); return; }
  const P = peer(m); if (!P) return; P.seen = performance.now();
  if (m.t === 'p') {
    P.a = clean(m.a, 12); P.tx = num(m.x); P.ty = Math.max(-2, Math.min(30, num(m.y))); P.tz = num(m.z); P.tr = num(m.r); P.av.mode = ['idle', 'walk', 'knit', 'sit'].includes(m.m) ? m.m : 'idle';
    const w = JSON.stringify(m.w || {}).slice(0, 120); if (w !== P.w) { P.w = w; try { P.av.setOutfit(o.outfit(m.w || {})); } catch (e) {} }
    const s = Number.isInteger(m.s) ? o.seats[m.s] : null;
    if (s !== P.seat) { if (P.seat && P.seat.taken === P) P.seat.taken = null; P.seat = s || null; if (s && !s.taken) s.taken = P; }
    if (P.fresh) { P.fresh = false; P.av.group.position.set(P.tx, P.ty, P.tz); P.av.group.rotation.y = P.tr; if (m.hi) send(true); }
  } else if (m.t === 'c') { const t = clean(m.text, 120); if (t && P.a === o.area()) { P.av.say(t); o.log(P.name, t); } }
  else if (m.t === 'e') { if (m.e === 'wave') { P.av.wave(); if (P.a === o.area()) P.av.say('안녕하세요 🧶', 2.5); } }
}
function send(force, hi) {
  if (!tx) return; const s = o.me(), m = { t: 'p', id: uid, n: s.n, a: s.a, x: +s.x.toFixed(2), y: +s.y.toFixed(2), z: +s.z.toFixed(2), r: +s.r.toFixed(2), m: s.m, s: s.s, w: s.w };
  const k = JSON.stringify(m); if (!force && k === last) return; last = k; if (hi) m.hi = 1; tx.send(m);
}

export const Net = {
  uid, peers,
  start(opt) { o = opt; addEventListener('pagehide', () => { if (tx) tx.send({ t: 'bye', id: uid }); }); },
  tick(dt) {
    if (!o) return;
    const r = o.region(); if (r !== room) { if (tx) { tx.send({ t: 'bye', id: uid }); tx.close(); } clear(); room = r; last = ''; tx = openTx(r, recv); beatT = 0.8; sendT = 0; this._hi = true; }
    sendT -= dt; beatT -= dt;
    if (beatT <= 0) { beatT = 2; sendT = 0.2; send(true, this._hi); this._hi = false; } else if (sendT <= 0) { sendT = 0.2; send(false); }
    const now = performance.now(), area = o.area(), k = 1 - Math.exp(-dt * 10);
    for (const P of [...peers.values()]) {
      if (now - P.seen > 7000) { drop(P); continue; }
      const g = P.av.group; g.visible = P.a === area; if (!g.visible) continue;
      g.position.x += (P.tx - g.position.x) * k; g.position.y += (P.ty - g.position.y) * k; g.position.z += (P.tz - g.position.z) * k; g.rotation.y = ang(g.rotation.y, P.tr, k); P.av.speed = 3.5; P.av.update(dt);
    }
  },
  chat(text) { if (tx) tx.send({ t: 'c', id: uid, n: o.me().n, text: String(text).slice(0, 120) }); },
  emote(e) { if (tx) tx.send({ t: 'e', id: uid, n: o.me().n, e }); },
  here(area) { return [...peers.values()].filter(P => P.a === area); },
  debug() { return { uid, room, tx: tx && tx.kind, peers: [...peers.values()].map(P => ({ id: P.id, name: P.name, a: P.a, x: P.tx, z: P.tz, m: P.av.mode, seat: P.seat ? o.seats.indexOf(P.seat) : null, vis: P.av.group.visible })) }; },
};
window.__net = Net;
