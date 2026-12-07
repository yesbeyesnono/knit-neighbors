// 함께 뜨기 카메라: 같은 자리에 앉은 사람끼리 영상(과 마이크)을 주고받는다.
// 길은 둘: ① 영상 중계(Cloudflare Realtime SFU, 서버 함수 town-cam) — 열쇠가 들어 있을 때. 여럿이 앉아도 가볍다
//          ② 기기끼리 바로(P2P) — 열쇠가 없거나 시안(탭끼리)일 때
// 연결 신호는 앱 안에서는 Supabase Realtime(부모 창이 넘겨 준 KN_TOWN_SB), 시안에서는 같은 브라우저의 탭끼리(BroadcastChannel).
// 시험: 주소에 ?fakecam 을 붙이면 카메라 대신 그림으로 만든 영상을 보낸다.
const ICE = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
const FAKE = new URLSearchParams(location.search).has('fakecam');
const uid = Math.random().toString(36).slice(2, 10);
let room = null, tx = null, name = '나', cb = {}, box = null, strip, myT, bCam, bFlip, bMic, fakeId = 0;
const peers = new Map(), local = { cam: null, mic: null, facing: 'environment' };

function parentTest() { try { return !!(window.parent !== window && window.parent.KN_TOWN_ME && window.parent.KN_TOWN_ME.test); } catch (e) { return false; } }
function parentSb() { try { return (window.parent !== window && window.parent.KN_TOWN_SB) || null; } catch (e) { return null; } }
function openTx(id, recv, ready) {
  const sb = parentSb();
  if (sb) {
    const ch = sb.channel('town-cam:' + (parentTest() ? 'test:' : '') + id, { config: { broadcast: { self: false } } });
    ch.on('broadcast', { event: 'm' }, e => recv(e.payload)).subscribe(st => { if (st === 'SUBSCRIBED') ready(); });
    return { kind: 'server', send: m => ch.send({ type: 'broadcast', event: 'm', payload: m }), close: () => sb.removeChannel(ch) };
  }
  const bc = new BroadcastChannel('kn-town-cam:' + id); bc.onmessage = e => recv(e.data); setTimeout(ready, 0);
  return { kind: 'tab', send: m => bc.postMessage(m), close: () => bc.close() };
}

const CSS = `#camBox{position:fixed;left:0;right:0;top:calc(max(14px,env(safe-area-inset-top)) + 112px);z-index:30;padding:0 8px;display:none;pointer-events:none;font-family:"Noto Sans KR",sans-serif}
#camBox.on{display:block}#camBox>*{pointer-events:auto}
#camStrip{display:flex;gap:6px;overflow-x:auto;padding:2px 2px 6px;scrollbar-width:none}#camStrip::-webkit-scrollbar{display:none}
.ct{position:relative;flex:none;width:96px;height:128px;border-radius:14px;overflow:hidden;background:#22362A;box-shadow:0 3px 10px rgba(0,0,0,.25);transition:width .2s,height .2s}
.ct.me{outline:2.5px solid #3E6B48}.ct.big{width:210px;height:280px}
.ct video{width:100%;height:100%;object-fit:cover;display:block;background:#22362A}.ct.off video{visibility:hidden}
.ct i{position:absolute;inset:0;display:none;place-items:center;color:#DDE8D6;font:600 11px "Noto Sans KR";font-style:normal;text-align:center}.ct.off i{display:grid}
.ct b{position:absolute;left:5px;bottom:5px;max-width:86px;background:rgba(0,0,0,.5);color:#fff;border-radius:9px;padding:1px 7px;font-size:11px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ct u{position:absolute;right:5px;top:5px;width:18px;height:18px;border-radius:50%;background:#4CC36B;display:none;text-decoration:none}.ct.mic u{display:block}
#camCtl{display:flex;gap:6px}#camCtl button{border:0;border-radius:16px;padding:7px 12px;font:700 12.5px "Noto Sans KR";background:rgba(255,255,255,.95);color:#22362A;box-shadow:0 2px 8px rgba(0,0,0,.18)}
#camCtl button.on{background:#3E6B48;color:#fff}#camNote{margin:6px 2px 0;font-size:11px;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.6)}`;

function ui() {
  if (box) return;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  box = document.createElement('div'); box.id = 'camBox';
  box.innerHTML = '<div id="camStrip"></div><div id="camCtl"><button id="camOn">카메라 켜기</button><button id="camFlip" hidden>앞뒤 바꾸기</button><button id="camMic">마이크 켜기</button></div><p id="camNote">손과 뜨개만 비춰 주세요 · 같은 자리에 앉은 이웃에게만 보여요</p>';
  document.body.appendChild(box);
  for (const ev of ['pointerdown', 'touchstart', 'mousedown', 'keydown']) box.addEventListener(ev, e => e.stopPropagation());
  strip = box.querySelector('#camStrip'); bCam = box.querySelector('#camOn'); bFlip = box.querySelector('#camFlip'); bMic = box.querySelector('#camMic');
  bCam.onclick = () => (local.cam ? camOff() : camOn()); bFlip.onclick = flip; bMic.onclick = () => (local.mic ? micOff() : micOn());
}
function tile(nm, mine) {
  const el = document.createElement('div'); el.className = 'ct off' + (mine ? ' me' : ''); el.innerHTML = '<video playsinline autoplay></video><i>카메라<br>꺼짐</i><u></u><b></b>';
  el.querySelector('b').textContent = nm; const v = el.querySelector('video'); v.muted = !!mine; el.onclick = () => { el.classList.toggle('big'); v.play().catch(() => {}); };
  if (mine) strip.prepend(el); else strip.appendChild(el); return { el, v };
}
const note = t => { if (cb.note) cb.note(t); };
const count = () => { if (cb.count) cb.count(peers.size + 1); };
const sendSt = () => tx && tx.send({ t: 'st', id: uid, cam: !!local.cam, mic: !!local.mic, sid: S.pub && S.pub.ready ? S.pub.sid : null });

function show(P) {
  const s = P.pc ? P.pc.connectionState : P.dead ? 'failed' : (!P.sid || !P.cam) ? 'idle' : (S.sub && P.got && P.sub.cam === 2 ? S.sub.pc.connectionState : 'connecting'), ok = s === 'connected';
  P.T.el.querySelector('i').innerHTML = (ok || s === 'idle') ? '카메라<br>꺼짐' : (s === 'failed' || P.dead) ? '연결이<br>안 돼요' : '연결 중…';
  P.T.el.classList.toggle('off', !(ok && P.cam)); if (ok && P.cam) P.T.v.play().catch(() => {});
}
function retry(P) {   // 연결이 끊기면 건 쪽이 길을 다시 찾는다(두 번까지)
  if (!P.offerer || P.tries >= 2 || !tx) { P.dead = true; show(P); return; }
  P.tries++; P.pc.createOffer({ iceRestart: true }).then(o => P.pc.setLocalDescription(o)).then(() => tx && tx.send({ t: 'offer', id: uid, to: P.id, name, sdp: P.pc.localDescription.sdp })).catch(e => console.warn('[cam] retry', e));
}
function feed(P) {
  if (P.vs) P.vs.replaceTrack(local.cam ? local.cam.getVideoTracks()[0] : null).catch(() => {});
  if (P.as) P.as.replaceTrack(local.mic ? local.mic.getAudioTracks()[0] : null).catch(() => {});
}
function mkPeer(id, nm, offerer) {
  if (peers.has(id)) return peers.get(id);
  const pc = new RTCPeerConnection({ iceServers: ICE }), T = tile(nm || '이웃', false), P = { id, pc, T, vs: null, as: null, ms: new MediaStream(), pend: [], ready: false, cam: false, offerer: !!offerer, tries: 0, dead: false };
  peers.set(id, P); show(P);
  pc.onicecandidate = e => { if (e.candidate && tx) tx.send({ t: 'ice', id: uid, to: id, c: e.candidate.toJSON() }); };
  pc.ontrack = e => { P.ms = new MediaStream([...P.ms.getTracks().filter(t => t !== e.track), e.track]); T.v.srcObject = P.ms; const go = () => T.v.play().catch(() => {}); go(); e.track.onunmute = go; };
  pc.onconnectionstatechange = () => { const s = pc.connectionState; if (s === 'closed') { drop(id); return; } if (s === 'connected') { P.dead = false; sendSt(); } show(P); if (s === 'failed') retry(P); };
  if (offerer) {
    P.vs = pc.addTransceiver('video', { direction: 'sendrecv' }).sender; P.as = pc.addTransceiver('audio', { direction: 'sendrecv' }).sender; feed(P);
    pc.createOffer().then(o => pc.setLocalDescription(o)).then(() => tx && tx.send({ t: 'offer', id: uid, to: id, name, sdp: pc.localDescription.sdp })).catch(e => console.warn('[cam] offer', e));
  }
  count(); return P;
}
function drop(id) { const P = peers.get(id); if (!P) return; peers.delete(id); try { if (P.pc) P.pc.close(); } catch (e) { /* 이미 닫힘 */ } if (P.mids) unsub(P); P.T.el.remove(); count(); }
async function addIce(P, c) { if (!P.ready) { P.pend.push(c); return; } try { await P.pc.addIceCandidate(c); } catch (e) { /* 늦게 온 후보 */ } }
async function flush(P) { P.ready = true; for (const c of P.pend.splice(0)) await addIce(P, c); }

// ── 영상 중계 방식(Cloudflare Realtime SFU) ──────────────────────────────
// 나는 연결을 둘 가진다: 보내는 것(pub) 하나, 받는 것(sub) 하나. 누가 어떤 세션으로 보내는지는 자리 채널(tx)로 알린다.
let mode = 'p2p', gen = 0;
const S = { pub: null, sub: null, q: Promise.resolve(), mid: new Map() };
async function fn(op, body) {
  const { data, error } = await parentSb().functions.invoke('town-cam', { body: Object.assign({ op }, body || {}) });
  if (error) throw error; if (!data || data.error || data.errorCode) throw new Error('town-cam ' + op + ' ' + ((data && (data.error || data.errorCode)) || 'empty'));
  return data;
}
const gathered = pc => (pc.iceGatheringState === 'complete' ? Promise.resolve() : new Promise(r => { const t = setTimeout(r, 2500); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); r(); } }); }));
function peerS(id, nm) {
  let P = peers.get(id); if (P) return P;
  P = { id, T: tile(nm || '이웃', false), ms: new MediaStream(), cam: false, mic: false, sid: null, mids: [], sub: { cam: 0, mic: 0 }, tries: 0, dead: false, got: false };
  peers.set(id, P); show(P); count(); return P;
}
function pubFeed() { const p = S.pub; if (!p) return; p.vs.replaceTrack(local.cam ? local.cam.getVideoTracks()[0] : null).catch(() => {}); p.as.replaceTrack(local.mic ? local.mic.getAudioTracks()[0] : null).catch(() => {}); }
async function pubStart(g) {
  const pc = new RTCPeerConnection({ iceServers: ICE, bundlePolicy: 'max-bundle' });
  const vt = pc.addTransceiver('video', { direction: 'sendonly' }), at = pc.addTransceiver('audio', { direction: 'sendonly' });
  const pub = { pc, vs: vt.sender, as: at.sender, sid: null, key: null, ready: false };
  S.pub = pub; pubFeed();
  pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' && S.pub === pub) { pc.close(); S.pub = null; if (local.cam || local.mic) pubEnsure(); } };
  await pc.setLocalDescription(await pc.createOffer()); await gathered(pc);
  const n = await fn('new'); pub.sid = n.sid; pub.key = n.key;
  const r = await fn('pub', { sid: n.sid, key: n.key, sdp: { type: 'offer', sdp: pc.localDescription.sdp }, tracks: [{ mid: vt.mid, name: 'cam' }, { mid: at.mid, name: 'mic' }] });
  if ((r.tracks || []).some(t => t && t.errorCode)) throw new Error('pub track ' + JSON.stringify(r.tracks));
  await pc.setRemoteDescription(r.sessionDescription);
  try { const q = pub.vs.getParameters(); if (q.encodings && q.encodings[0]) { q.encodings[0].maxBitrate = 400000; await pub.vs.setParameters(q); } } catch (e) { /* 기기가 받아 주지 않으면 그대로 */ }
  if (g !== gen || S.pub !== pub) { pc.close(); return; }
  pub.ready = true; if (tx) tx.send({ t: 'pub', id: uid, name, sid: pub.sid, cam: !!local.cam, mic: !!local.mic });
}
function pubEnsure() {
  if (mode !== 'sfu') return; if (S.pub) { pubFeed(); return; }
  pubStart(gen).catch(e => { console.warn('[cam] pub', e); if (S.pub) { try { S.pub.pc.close(); } catch (x) { /* 닫힘 */ } S.pub = null; } note('영상을 보낼 수 없어요. 잠시 뒤 다시 켜 주세요'); });
}
async function reneg(r) {   // 서버가 새 offer 를 주면 답해 준다
  const sub = S.sub; if (!r || !r.sessionDescription || r.sessionDescription.type !== 'offer') return;
  await sub.pc.setRemoteDescription(r.sessionDescription); await sub.pc.setLocalDescription(await sub.pc.createAnswer()); await gathered(sub.pc);
  await fn('answer', { sid: sub.sid, key: sub.key, sdp: { type: 'answer', sdp: sub.pc.localDescription.sdp } });
}
// 이웃이 켠 것만 받는다(꺼 둔 줄을 달라고 하면 서버가 5초쯤 기다리다 거절한다). P.sub: 0 안 받음 · 1 받는 중 · 2 받음
function want(P) {
  if (!P.sid) return; const names = ['cam', 'mic'].filter(n => P[n] && !P.sub[n]); if (!names.length) return;
  const sid = P.sid, g = gen; names.forEach(n => { P.sub[n] = 1; }); P.dead = false; show(P);
  S.q = S.q.then(async () => {
    if (g !== gen || peers.get(P.id) !== P || P.sid !== sid) return;
    if (!S.sub) {
      const pc = new RTCPeerConnection({ iceServers: ICE, bundlePolicy: 'max-bundle' }), sub = { pc, sid: null, key: null };
      pc.ontrack = e => { const Q = S.mid.get(String(e.transceiver.mid)); if (!Q) return; Q.ms = new MediaStream([...Q.ms.getTracks().filter(t => t.readyState === 'live' && t !== e.track), e.track]); Q.T.v.srcObject = Q.ms; Q.got = true; const go = () => Q.T.v.play().catch(() => {}); go(); e.track.onunmute = go; show(Q); };
      pc.onconnectionstatechange = () => peers.forEach(show);
      const n = await fn('new'); if (g !== gen) { pc.close(); return; } sub.sid = n.sid; sub.key = n.key; S.sub = sub;
    }
    const sub = S.sub, r = await fn('sub', { sid: sub.sid, key: sub.key, tracks: names.map(n => ({ sid, name: n })) });
    if (g !== gen) return; S.last = (r.tracks || []).map(t => ({ n: t.trackName, mid: t.mid, e: t.errorCode, d: t.errorDescription }));
    const bad = [];
    for (const n of names) {
      const t = (r.tracks || []).find(x => x && x.trackName === n);
      if (t && t.mid != null && t.mid !== '' && !t.errorCode) { S.mid.set(String(t.mid), P); P.mids.push(String(t.mid)); P.sub[n] = 2; } else { P.sub[n] = 0; bad.push(n); }
    }
    await reneg(r);
    if (!bad.length) { P.tries = 0; show(P); return; }
    if (P.tries++ < 4) setTimeout(() => { if (g === gen && peers.get(P.id) === P) want(P); }, 2500);   // 이웃이 막 켠 참이면 잠시 뒤 다시
    else if (bad.includes('cam')) { P.dead = true; show(P); }
  }).catch(e => { console.warn('[cam] sub', e); names.forEach(n => { if (P.sub[n] === 1) P.sub[n] = 0; }); if (P.sid === sid) { P.dead = true; show(P); } });
}
function unsub(P) {
  const mids = P.mids.splice(0); if (!mids.length) return; mids.forEach(m => S.mid.delete(m)); const g = gen;
  S.q = S.q.then(async () => { if (g !== gen || !S.sub) return; await reneg(await fn('close', { sid: S.sub.sid, key: S.sub.key, mids })); }).catch(e => console.warn('[cam] close', e));
}
function recvS(m) {
  const mine = S.pub && S.pub.ready ? S.pub.sid : null;
  if (m.t === 'hello') { tx.send({ t: 'here', id: uid, to: m.id, name, sid: mine, cam: !!local.cam, mic: !!local.mic }); peerS(m.id, m.name); }
  else if (m.t === 'here' || m.t === 'pub' || m.t === 'st') {
    const P = m.t === 'st' ? peers.get(m.id) : peerS(m.id, m.name); if (!P) return;
    if (m.sid && P.sid !== m.sid) { if (P.sid) unsub(P); P.sid = m.sid; P.sub = { cam: 0, mic: 0 }; P.got = false; P.tries = 0; }   // 처음 알았거나, 이웃이 다시 연결했다
    P.cam = !!m.cam; P.mic = !!m.mic; P.T.el.classList.toggle('mic', P.mic); if (P.dead && m.t === 'st') { P.dead = false; P.tries = 0; } want(P); show(P);
  }
  else if (m.t === 'chat') { if (cb.chat) cb.chat(String(m.name || '이웃').slice(0, 20), String(m.text || '').slice(0, 80)); }
  else if (m.t === 'bye') drop(m.id);
}
function sfuStop() { gen++; for (const k of ['pub', 'sub']) { if (S[k]) { try { S[k].pc.close(); } catch (e) { /* 닫힘 */ } S[k] = null; } } S.mid.clear(); S.q = Promise.resolve(); }

async function recv(m) {
  if (!room || !m || m.id === uid || (m.to && m.to !== uid)) return;
  if (mode === 'sfu') { try { recvS(m); } catch (e) { console.warn('[cam]', m.t, e); } return; }
  try {
    if (m.t === 'hello') { tx.send({ t: 'here', id: uid, to: m.id, name }); if (uid < m.id) mkPeer(m.id, m.name, true); setTimeout(sendSt, 800); }
    else if (m.t === 'here') { if (uid < m.id) mkPeer(m.id, m.name, true); }
    else if (m.t === 'offer') {
      const P = mkPeer(m.id, m.name, false); await P.pc.setRemoteDescription({ type: 'offer', sdp: m.sdp });
      for (const tr of P.pc.getTransceivers()) { tr.direction = 'sendrecv'; if (tr.receiver.track.kind === 'video') P.vs = tr.sender; else P.as = tr.sender; }
      feed(P); const a = await P.pc.createAnswer(); await P.pc.setLocalDescription(a); tx.send({ t: 'answer', id: uid, to: m.id, sdp: a.sdp }); await flush(P); setTimeout(sendSt, 500);
    }
    else if (m.t === 'answer') { const P = peers.get(m.id); if (P) { await P.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp }); await flush(P); setTimeout(sendSt, 500); } }
    else if (m.t === 'ice') { const P = peers.get(m.id); if (P) await addIce(P, m.c); }
    else if (m.t === 'st') { const P = peers.get(m.id); if (P) { P.cam = !!m.cam; P.T.el.classList.toggle('mic', !!m.mic); show(P); } }
    else if (m.t === 'chat') { if (cb.chat) cb.chat(String(m.name || '이웃').slice(0, 20), String(m.text || '').slice(0, 80)); }
    else if (m.t === 'bye') drop(m.id);
  } catch (e) { console.warn('[cam]', m.t, e); }
}

function fake() {
  const cv = document.createElement('canvas'); cv.width = 240; cv.height = 320; const c = cv.getContext('2d'), hue = parseInt(uid, 36) % 360; let k = 0;
  const draw = () => { k++; c.fillStyle = `hsl(${hue},45%,42%)`; c.fillRect(0, 0, 240, 320); c.fillStyle = '#F3F1EA'; c.beginPath(); c.arc(120 + Math.sin(k / 6) * 60, 150 + Math.cos(k / 9) * 40, 34, 0, 6.3); c.fill(); c.fillStyle = '#fff'; c.font = '700 26px sans-serif'; c.textAlign = 'center'; c.fillText(name, 120, 270); c.font = '16px sans-serif'; c.fillText('시험 영상 ' + k, 120, 300); };
  draw(); fakeId = setInterval(draw, 100); return cv.captureStream(10);
}
function fakeMic() { const ac = new (window.AudioContext || window.webkitAudioContext)(), o = ac.createOscillator(), g = ac.createGain(), d = ac.createMediaStreamDestination(); g.gain.value = 0.001; o.connect(g); g.connect(d); o.start(); return d.stream; }
async function camOn() {
  try { local.cam = FAKE ? fake() : await navigator.mediaDevices.getUserMedia({ video: { facingMode: local.facing, width: { ideal: 480 }, height: { ideal: 640 }, frameRate: { ideal: 15, max: 20 } }, audio: false }); }
  catch (e) { local.cam = null; note('카메라를 켤 수 없어요. 카메라 권한을 확인해 주세요'); return; }
  myT.v.srcObject = local.cam; myT.el.classList.remove('off'); myT.v.play().catch(() => {}); peers.forEach(feed); pubEnsure(); sendSt();
  bCam.textContent = '카메라 끄기'; bCam.classList.add('on'); bFlip.hidden = FAKE;
}
function camOff() { if (!local.cam) return; clearInterval(fakeId); local.cam.getTracks().forEach(t => t.stop()); local.cam = null; myT.v.srcObject = null; myT.el.classList.add('off'); peers.forEach(feed); pubFeed(); sendSt(); bCam.textContent = '카메라 켜기'; bCam.classList.remove('on'); bFlip.hidden = true; }
async function flip() { if (!local.cam || FAKE) return; local.facing = local.facing === 'environment' ? 'user' : 'environment'; local.cam.getTracks().forEach(t => t.stop()); local.cam = null; await camOn(); }
async function micOn() {
  try { local.mic = FAKE ? fakeMic() : await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false }); }
  catch (e) { local.mic = null; note('마이크를 켤 수 없어요. 마이크 권한을 확인해 주세요'); return; }
  peers.forEach(feed); pubEnsure(); sendSt(); myT.el.classList.add('mic'); bMic.textContent = '마이크 끄기'; bMic.classList.add('on');
}
function micOff() { if (!local.mic) return; local.mic.getTracks().forEach(t => t.stop()); local.mic = null; peers.forEach(feed); pubFeed(); sendSt(); myT.el.classList.remove('mic'); bMic.textContent = '마이크 켜기'; bMic.classList.remove('on'); }

export const Cam = {
  get room() { return room; }, get uid() { return uid; },
  join(id, nm, callbacks = {}) {
    if (room === id) return; if (room) Cam.leave();
    if (!window.RTCPeerConnection) { if (callbacks.note) callbacks.note('이 기기에서는 카메라로 함께 뜨기를 쓸 수 없어요'); return; }
    ui(); room = id; name = String(nm || '나').slice(0, 20); cb = callbacks; strip.innerHTML = ''; myT = tile(name, true); box.classList.add('on');
    const go = () => { if (room !== id || tx) return; tx = openTx(id, recv, () => { if (room === id && tx) tx.send({ t: 'hello', id: uid, name, sid: null }); }); };
    mode = 'p2p'; count();
    if (parentSb()) fn('cfg').then(r => { if (room === id) mode = r && r.on ? 'sfu' : 'p2p'; }).catch(() => {}).then(go); else go();
  },
  leave() {
    if (!room) return; try { tx.send({ t: 'bye', id: uid }); } catch (e) { /* 끊긴 뒤 */ }
    camOff(); micOff(); for (const id of [...peers.keys()]) drop(id); sfuStop(); const t = tx; tx = null; room = null; setTimeout(() => { try { t.close(); } catch (e) { /* 이미 닫힘 */ } }, 150); box.classList.remove('on');
  },
  chat(text) { if (room && tx) tx.send({ t: 'chat', id: uid, name, text: String(text).slice(0, 80) }); },
  debug() { return { room, uid, mode, pub: S.pub && { sid: !!S.pub.sid, ready: S.pub.ready, state: S.pub.pc.connectionState }, sub: S.sub && { state: S.sub.pc.connectionState, mids: S.mid.size, last: S.last }, tx: tx && tx.kind, cam: !!local.cam, mic: !!local.mic, peers: [...peers.values()].map(P => ({ id: P.id, state: P.pc ? P.pc.connectionState : 'sfu', ice: P.pc ? P.pc.iceConnectionState : '', sid: !!P.sid, dead: !!P.dead, tracks: P.ms.getTracks().map(t => t.kind + ':' + t.readyState + (t.muted ? ':muted' : '')), w: P.T.v.videoWidth, off: P.T.el.classList.contains('off'), cam: P.cam, tries: P.tries })) }; },
};
addEventListener('pagehide', () => Cam.leave());
window.__cam = Cam;
