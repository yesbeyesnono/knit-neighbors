// 크리스마스 이벤트 시안 — 보이는 것만 모은 파일(모델 · 빛 · 효과 · 그림). 규칙·저장은 xmas.js
import * as THREE from 'three';

const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, ...o });
const add = (geo, mat, par, x = 0, y = 0, z = 0, sh = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = sh; par.add(m); return m; };
const tex = cv => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; };
const canvas = (w, h = w) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return [cv, cv.getContext('2d')]; };

// ───────── 그림(텍스처)
export const glowTex = (() => { const [cv, g] = canvas(128); const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.55)'); r.addColorStop(0.6, 'rgba(255,255,255,.12)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return tex(cv); })();
export const starTex = (() => { const [cv, g] = canvas(128); g.translate(64, 64); const r = g.createRadialGradient(0, 0, 0, 0, 0, 60); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(-64, -64, 128, 128);
  g.fillStyle = 'rgba(255,255,255,.95)'; for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); g.beginPath(); g.moveTo(0, -3.2); g.quadraticCurveTo(22, 0, 62, 0); g.quadraticCurveTo(22, 0, 0, 3.2); g.fill(); } return tex(cv); })();
const flakeTex = (() => { const [cv, g] = canvas(64); g.translate(32, 32); const r = g.createRadialGradient(0, 0, 0, 0, 0, 30); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.45, 'rgba(255,255,255,.75)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(-32, -32, 64, 64); return tex(cv); })();
function paper(kind, base, ink) { const [cv, g] = canvas(128); g.fillStyle = base; g.fillRect(0, 0, 128, 128); g.fillStyle = ink; g.strokeStyle = ink;
  if (kind === 'dot') for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.beginPath(); g.arc(16 + x * 32 + (y % 2) * 16, 16 + y * 32, 6, 0, 7); g.fill(); }
  else if (kind === 'stripe') { g.lineWidth = 12; for (let i = -4; i < 8; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32 + 128, 128); g.stroke(); } }
  else if (kind === 'star') { for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) { const cx = 22 + x * 43 + (y % 2) * 20, cy = 22 + y * 43; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 4 : 10; g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } g.fill(); } }
  else if (kind === 'tree') { for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) { const cx = 22 + x * 43 + (y % 2) * 20, cy = 24 + y * 43; g.beginPath(); g.moveTo(cx, cy - 12); g.lineTo(cx + 9, cy + 6); g.lineTo(cx - 9, cy + 6); g.fill(); g.fillRect(cx - 2, cy + 6, 4, 5); } }
  const t = tex(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2.4, 2.4); return t; }

// ───────── 모양
export function roundBox(w, h, d, b = 0.05, seg = 3) {
  const hw = w / 2 - b, hh = h / 2 - b, r = Math.min(b, hw, hh) * 0.98, s = new THREE.Shape();
  s.moveTo(-hw + r, -hh); s.lineTo(hw - r, -hh); s.quadraticCurveTo(hw, -hh, hw, -hh + r); s.lineTo(hw, hh - r); s.quadraticCurveTo(hw, hh, hw - r, hh); s.lineTo(-hw + r, hh); s.quadraticCurveTo(-hw, hh, -hw, hh - r); s.lineTo(-hw, -hh + r); s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, d - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: seg, curveSegments: 4 }); g.translate(0, 0, -(d - 2 * b) / 2); return g; }
export const glow = (color, size, op = 0.8, map = glowTex) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); s.scale.setScalar(size); s.userData.op = op; return s; };

// 선물 상자: 포장지 무늬 · 따로 열리는 뚜껑 · 리본 · 바닥의 빛
const PAPERS = [['#C8362B', '#F6F4EE', 'dot', '#F6F4EE'], ['#2F5E3E', '#E9B93B', 'star', '#E9B93B'], ['#F4EFE4', '#C8362B', 'stripe', '#C8362B'], ['#27425E', '#F6F4EE', 'tree', '#F6F4EE'], ['#B8862B', '#C8362B', 'dot', '#F8E7B0'], ['#7A2C3E', '#E9B93B', 'stripe', '#93384E']];
const paperMats = {};
export function gift(i, s = 0.62, special = false) {
  const [c1, c2, kind, ink] = special ? ['#E9B93B', '#C8362B', 'star', '#FFF1B8'] : PAPERS[i % PAPERS.length], key = c1 + kind;
  const pm = paperMats[key] = paperMats[key] || std('#ffffff', { map: paper(kind, c1, ink), roughness: 0.62, ...(special ? { emissive: '#B98A10', emissiveIntensity: 0.45, metalness: 0.25, roughness: 0.35 } : {}) }), rb = std(c2, { roughness: 0.4 });
  const g = new THREE.Group(), inner = new THREE.Group(), body = new THREE.Group(), lid = new THREE.Group(); g.add(inner); inner.add(body, lid);
  const bh = s * 0.74; add(roundBox(s, bh, s, s * 0.07), pm, body, 0, bh / 2, 0); add(new THREE.BoxGeometry(s * 1.012, bh * 0.98, s * 0.16), rb, body, 0, bh / 2, 0, false); add(new THREE.BoxGeometry(s * 0.16, bh * 0.98, s * 1.012), rb, body, 0, bh / 2, 0, false);
  lid.position.y = bh; const lh = s * 0.2; add(roundBox(s * 1.1, lh, s * 1.1, s * 0.055), pm, lid, 0, lh / 2, 0); add(new THREE.BoxGeometry(s * 1.112, lh * 1.03, s * 0.16), rb, lid, 0, lh / 2, 0, false); add(new THREE.BoxGeometry(s * 0.16, lh * 1.03, s * 1.112), rb, lid, 0, lh / 2, 0, false);
  for (const sx of [-1, 1]) { const b = add(new THREE.TorusGeometry(s * 0.15, s * 0.055, 8, 16), rb, lid, sx * s * 0.17, lh + s * 0.12, 0); b.rotation.z = -sx * 0.62; b.scale.set(1.15, 0.78, 1.9); const t = add(roundBox(s * 0.11, s * 0.3, s * 0.03, s * 0.012, 1), rb, lid, sx * s * 0.2, lh + s * 0.01, s * 0.16, false); t.rotation.set(-1.1, 0, -sx * 0.55); }
  add(new THREE.SphereGeometry(s * 0.085, 12, 10), rb, lid, 0, lh + s * 0.07, 0);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(s * 3.4, s * 3.4), new THREE.MeshBasicMaterial({ map: glowTex, color: special ? '#FFD86A' : '#FFE9B0', transparent: true, opacity: special ? 0.75 : 0.42, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); halo.rotation.x = -Math.PI / 2; halo.position.y = 0.04; g.add(halo);
  const sparks = []; for (let k = 0; k < (special ? 5 : 3); k++) { const sp = glow(special ? '#FFE28A' : '#FFF6D8', s * 0.5, 0.9, starTex); g.add(sp); sparks.push(sp); }
  g.userData = { inner, body, lid, halo, sparks, s, special, lidY: bh }; return g; }
// 가만히 있을 때: 둥실 · 이따금 폴짝 · 반짝이가 돈다
export function giftIdle(g, T, ph) { const u = g.userData, cyc = (T * 0.55 + ph * 0.37) % 4, hop = cyc < 0.5 ? Math.sin(cyc / 0.5 * Math.PI) : 0;
  u.inner.position.y = 0.05 + hop * 0.26 + Math.sin(T * 2 + ph) * 0.025; u.inner.rotation.y = Math.sin(T * 0.7 + ph) * 0.35 + ph; u.inner.rotation.z = hop ? Math.sin(cyc / 0.5 * Math.PI * 4) * 0.12 : 0;
  u.inner.scale.set(1 + hop * -0.06, 1 + hop * 0.1, 1 + hop * -0.06); u.lid.position.y = u.lidY + hop * 0.05; u.lid.rotation.set(0, 0, 0); u.lid.position.x = 0;
  u.halo.material.opacity = (u.special ? 0.6 : 0.34) + Math.sin(T * 2.4 + ph) * 0.12;
  u.sparks.forEach((sp, k) => { const a = T * (0.9 + k * 0.23) + k * 2.1 + ph, r = u.s * (0.75 + 0.2 * Math.sin(T * 1.3 + k)); sp.position.set(Math.cos(a) * r, u.s * (0.55 + 0.45 * Math.sin(a * 1.3 + k)), Math.sin(a) * r); const tw = Math.max(0, Math.sin(T * 3.1 + k * 1.9 + ph)); sp.material.opacity = tw * 0.95; sp.scale.setScalar(u.s * (0.25 + tw * 0.45)); }); }
// 열릴 때(k 0→1): 움찔 → 뚜껑이 튀어 오름 → 빛이 새어 나옴
export function giftOpen(g, k) { const u = g.userData, sq = k < 0.3 ? Math.sin(k / 0.3 * Math.PI) : 0, up = Math.max(0, (k - 0.3) / 0.7), e = 1 - (1 - up) * (1 - up);
  u.inner.position.y = 0.05; u.inner.rotation.z = 0; u.inner.scale.set(1 + sq * 0.14, 1 - sq * 0.16, 1 + sq * 0.14);
  u.lid.position.y = u.lidY + e * u.s * 2.2 - up * up * u.s * 0.6; u.lid.position.x = e * u.s * 0.7; u.lid.rotation.set(e * 2.6, 0, -e * 1.9);
  u.halo.material.opacity = 0.4 + e * 0.6; u.halo.scale.setScalar(1 + e * 0.9); u.sparks.forEach((sp, i) => { const a = i * 2.4 + k * 5; sp.position.set(Math.cos(a) * u.s * e * 1.2, u.s * (0.8 + e * 1.3), Math.sin(a) * u.s * e * 1.2); sp.material.opacity = 1 - up * 0.3; sp.scale.setScalar(u.s * (0.4 + e * 0.5)); }); }

// 아기 루돌프
export function rudolph() {
  const g = new THREE.Group(), fur = std('#B9814C'), cream = std('#F4E6CC'), dk = std('#6A4A30'), blk = std('#2B211B', { roughness: 0.25 }), wht = new THREE.MeshBasicMaterial({ color: '#ffffff' }), pink = std('#F2A9A0'), red = std('#C8362B'), S = (r, a = 14, b = 12) => new THREE.SphereGeometry(r, a, b);
  const body = add(S(0.17, 18, 14), fur, g, 0, 0.33, 0); body.scale.set(1, 0.92, 1.32); const belly = add(S(0.13), cream, g, 0, 0.27, 0.05, false); belly.scale.set(0.9, 0.7, 1.15);
  const tail = add(S(0.05), cream, g, 0, 0.4, -0.23, false);
  const legs = []; for (const sx of [-1, 1]) for (const sz of [1, -1]) { const l = new THREE.Group(); l.position.set(sx * 0.085, 0.24, sz * 0.13); g.add(l); add(new THREE.CylinderGeometry(0.036, 0.03, 0.2, 10), fur, l, 0, -0.1, 0); add(new THREE.CylinderGeometry(0.035, 0.038, 0.05, 10), dk, l, 0, -0.215, 0, false); legs.push(l); }
  const head = new THREE.Group(); head.position.set(0, 0.52, 0.19); g.add(head);
  const hm = add(S(0.165, 20, 16), fur, head); hm.scale.set(1, 0.94, 1); const mz = add(S(0.1), cream, head, 0, -0.05, 0.11, false); mz.scale.set(1.05, 0.78, 0.9);
  const nose = add(S(0.05), std('#E7322A', { emissive: '#FF2A1E', emissiveIntensity: 1.6, roughness: 0.3 }), head, 0, -0.02, 0.2, false), ng = glow('#FF5A3A', 0.42, 0.75); ng.position.set(0, -0.02, 0.22); head.add(ng);
  const eyes = []; for (const sx of [-1, 1]) { const e = add(S(0.03, 12, 10), blk, head, sx * 0.075, 0.035, 0.135, false); const h = new THREE.Mesh(S(0.011, 8, 6), wht); h.position.set(sx * 0.075 + 0.01, 0.048, 0.16); head.add(h); eyes.push(e, h);
    const ck = add(S(0.03, 10, 8), pink, head, sx * 0.115, -0.035, 0.1, false); ck.scale.set(1, 0.7, 0.4);
    const ear = add(S(0.065), fur, head, sx * 0.15, 0.085, -0.02); ear.scale.set(0.5, 0.95, 0.32); ear.rotation.z = -sx * 1.05; ear.userData.sx = sx; const ei = add(S(0.04, 10, 8), pink, head, sx * 0.152, 0.083, -0.008, false); ei.scale.set(0.4, 0.8, 0.25); ei.rotation.z = -sx * 1.05;
    const a1 = add(new THREE.CylinderGeometry(0.013, 0.02, 0.19, 8), dk, head, sx * 0.075, 0.23, -0.03); a1.rotation.z = -sx * 0.32; const a2 = add(new THREE.CylinderGeometry(0.011, 0.014, 0.09, 6), dk, head, sx * 0.125, 0.27, -0.03, false); a2.rotation.z = -sx * 1.15; const a3 = add(new THREE.CylinderGeometry(0.01, 0.013, 0.07, 6), dk, head, sx * 0.06, 0.3, -0.03, false); a3.rotation.z = sx * 0.5;
    for (const [x, y] of [[0.105, 0.32], [0.165, 0.29], [0.045, 0.335]]) add(S(0.014, 8, 6), dk, head, sx * x, y, -0.03, false); }
  const sc = add(new THREE.TorusGeometry(0.115, 0.036, 10, 20), red, g, 0, 0.43, 0.13); sc.rotation.x = Math.PI / 2 - 0.55; sc.scale.set(1, 1, 1.15); const st = add(roundBox(0.07, 0.17, 0.03, 0.012, 1), red, g, 0.085, 0.34, 0.2, false); st.rotation.set(0.25, 0, -0.25);
  add(S(0.026, 10, 8), std('#E9B93B', { emissive: '#B98A10', emissiveIntensity: 0.6, metalness: 0.4, roughness: 0.3 }), g, 0, 0.385, 0.215, false);
  g.scale.setScalar(1.25); g.userData = { legs, head, tail, body, ears: head.children.filter(c => c.userData.sx), ng, eyes, blink: 0 }; return g; }
// 걸을 때는 종종걸음, 서 있을 때는 숨 쉬고 꼬리를 흔들고 이따금 눈을 깜빡인다
export function rudolphStep(g, T, dt, moving, sit) { const u = g.userData, m = moving ? 1 : 0; u.mv = (u.mv || 0) + (m - (u.mv || 0)) * Math.min(1, dt * 8);
  u.legs.forEach((l, i) => { l.rotation.x = Math.sin(T * 15 + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.75 * u.mv + (sit ? (i % 2 ? 1.2 : -1.2) : 0) * (1 - u.mv); });
  u.head.rotation.x = Math.sin(T * 15) * 0.06 * u.mv + Math.sin(T * 1.3) * 0.05 * (1 - u.mv); u.head.rotation.z = Math.sin(T * 0.8) * 0.12 * (1 - u.mv); u.head.rotation.y = Math.sin(T * 0.5) * 0.25 * (1 - u.mv);
  u.tail.position.x = (u.tx || 0) + Math.sin(T * (moving ? 18 : 7)) * 0.022; u.body.scale.y = (u.by || 0.92) * (1 + Math.sin(T * 2.2) * 0.022 * (1 - u.mv));
  u.ears.forEach(e => { e.rotation.x = Math.sin(T * 3.3 + e.userData.sx) > 0.94 ? 0.5 : 0; });
  if (u.ng) u.ng.material.opacity = 0.55 + Math.sin(T * 3.2) * 0.25; const bl = (T % 3.7) < 0.12; u.eyes.forEach(e => { e.scale.y = (e.userData.sy || 1) * (bl ? 0.15 : 1); }); }

// 아기 강아지 · 아기 양(금빛 선물박스의 친구들, 2026-12-14 대표 [이정표 #1-26] — 강아지 '가'(캐러멜·늘어진 귀·빨간 뜨개 목도리) · 아기 양 '다'(흰 털·검은 얼굴·초록 뜨개 모자))
// 움직임은 rudolphStep 을 같이 쓴다(legs · head · tail · body · ears · eyes 같은 이름). 아기 양은 남의 캐릭터를 따라 그리지 않은 우리 모양 — 앞머리 털 뭉치를 두지 말 것
const ell = (par, mat, x, y, z, rx, ry = rx, rz = rx, sh = false) => { const m = add(new THREE.SphereGeometry(1, 16, 12), mat, par, x, y, z, sh); m.scale.set(rx, ry, rz); return m; };
function petEyes(head, blk, wht, H, ex, ey, ez, er) { const eyes = []; for (const sx of [-1, 1]) { const e = ell(head, blk, sx * ex, ey, ez, er[0], er[1], er[2]); const h = ell(head, wht, sx * ex + 0.012, ey + 0.022, ez + er[2] * 0.9, 0.013); eyes.push(e, h); } for (const e of eyes) e.userData.sy = e.scale.y; return eyes; }
export function puppy() {
  const g = new THREE.Group(), fur = std('#C98A55'), fur2 = std('#B87A45'), face = std('#F6E6CE'), ear = std('#9C6436'), blk = std('#241A16', { roughness: 0.25 }), wht = new THREE.MeshBasicMaterial({ color: '#ffffff' }), pink = std('#F5A0A0'), red = std('#C8362B');
  const body = ell(g, fur, 0, 0.25, -0.02, 0.135, 0.12, 0.165, true); ell(g, face, 0, 0.22, 0.06, 0.09, 0.075, 0.09);
  const legs = []; for (const sx of [-1, 1]) for (const sz of [1, -1]) { const l = new THREE.Group(); l.position.set(sx * 0.075, 0.165, sz * 0.09); g.add(l); ell(l, fur, 0, -0.075, 0, 0.045, 0.075, 0.045, true); ell(l, face, 0, -0.14, 0.005, 0.05, 0.03, 0.055); legs.push(l); }
  const tail = ell(g, fur2, 0.03, 0.33, -0.18, 0.03, 0.075, 0.03); tail.rotation.set(0.7, 0, -0.5);
  const head = new THREE.Group(); head.position.set(0, 0.53, 0.05); g.add(head);
  ell(head, fur, 0, 0, 0, 0.215, 0.19, 0.19, true); ell(head, face, 0, -0.07, 0.14, 0.1, 0.075, 0.08); ell(head, blk, 0, -0.04, 0.215, 0.032, 0.024, 0.02); ell(head, blk, 0, -0.1, 0.2, 0.03, 0.012, 0.015);
  const eyes = petEyes(head, blk, wht, 0, 0.085, 0.02, 0.155, [0.042, 0.05, 0.03]);
  for (const sx of [-1, 1]) { ell(head, pink, sx * 0.145, -0.045, 0.13, 0.038, 0.022, 0.012); const e = ell(head, ear, sx * 0.2, -0.03, 0, 0.06, 0.14, 0.045); e.rotation.z = sx * 0.25; e.userData.sx = sx; }
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; ell(g, red, 0.12 * Math.cos(a), 0.34 + 0.02 * Math.sin(a), 0.03 + 0.1 * Math.sin(a), 0.03); }
  g.scale.setScalar(1.25); g.userData = { legs, head, tail, body, ears: head.children.filter(c => c.userData.sx), eyes, blink: 0, by: 0.12, tx: 0.03 }; return g; }
export function lamb() {
  const g = new THREE.Group(), wool = std('#FBF8F1', { roughness: 1 }), wool2 = std('#EFE8DA', { roughness: 1 }), face = std('#2E2624'), blk = std('#1E1612', { roughness: 0.25 }), wht = new THREE.MeshBasicMaterial({ color: '#ffffff' }), pink = std('#F2A0A0'), hatC = std('#3E6B48'), hatR = std('#335A3C');
  let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const body = ell(g, wool, 0, 0.27, -0.02, 0.16, 0.14, 0.19, true);
  for (let i = 0; i < 34; i++) { const a = rnd() * Math.PI * 2, b = -0.7 + rnd() * 1.65, k = Math.sqrt(1 - b * b); ell(body, rnd() < 0.65 ? wool : wool2, (0.16 * Math.cos(a) * k) / 0.16, (0.14 * b) / 0.14, (0.19 * Math.sin(a) * k) / 0.19, (0.05 + rnd() * 0.012) / 0.16, (0.05 + rnd() * 0.012) / 0.14, (0.05 + rnd() * 0.012) / 0.19); }
  const legs = []; for (const sx of [-1, 1]) for (const sz of [1, -1]) { const l = new THREE.Group(); l.position.set(sx * 0.08, 0.17, sz * 0.1); g.add(l); ell(l, face, 0, -0.08, 0, 0.03, 0.09, 0.03, true); ell(l, blk, 0, -0.15, 0, 0.036, 0.022, 0.04); legs.push(l); }
  const tail = ell(g, wool, 0, 0.34, -0.21, 0.045);
  const head = new THREE.Group(); head.position.set(0, 0.5, 0.1); g.add(head);
  for (let i = 0; i < 22; i++) { const a = Math.PI + rnd() * Math.PI, b = -0.5 + rnd() * 1.05, k = Math.sqrt(1 - b * b); ell(head, rnd() < 0.7 ? wool : wool2, 0.15 * Math.cos(a) * k, 0.02 + 0.12 * b, -0.02 + 0.1 * Math.sin(a) * k, 0.055); }   // 뒤통수 쪽 털만
  ell(head, face, 0, -0.01, 0.05, 0.13, 0.14, 0.12, true); ell(head, face, 0, -0.075, 0.13, 0.075, 0.055, 0.055); ell(head, pink, 0, -0.07, 0.18, 0.022, 0.016, 0.012);
  const eyes = []; for (const sx of [-1, 1]) { const w = ell(head, wht, sx * 0.062, 0.02, 0.155, 0.038, 0.044, 0.025), e = ell(head, blk, sx * 0.062, 0.015, 0.172, 0.026, 0.032, 0.015), h = ell(head, wht, sx * 0.062 + 0.01, 0.032, 0.186, 0.009); eyes.push(w, e, h); for (const o of [w, e, h]) o.userData.sy = o.scale.y;
    ell(head, pink, sx * 0.1, -0.055, 0.14, 0.026, 0.016, 0.01); const ea = ell(head, face, sx * 0.17, -0.01, 0.03, 0.075, 0.03, 0.04); ea.rotation.z = sx * 0.3; ea.userData.sx = sx; const ei = ell(head, pink, sx * 0.175, -0.012, 0.055, 0.05, 0.018, 0.018); ei.rotation.z = sx * 0.3; }
  for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; ell(head, hatR, 0.15 * Math.cos(a), 0.12, 0.03 + 0.12 * Math.sin(a), 0.035); }   // 초록 뜨개 모자 + 흰 방울
  ell(head, hatC, 0, 0.18, 0.03, 0.15, 0.1, 0.13, true); ell(head, wool, 0, 0.3, 0.03, 0.05, 0.05, 0.05, true);
  g.scale.setScalar(1.25); g.userData = { legs, head, tail, body, ears: head.children.filter(c => c.userData.sx), eyes, blink: 0, by: 0.14 }; return g; }
export const PETS = { rudolph, puppy, lamb };

// 산타 꾸밈: 허리띠 · 털 단 · 선물 자루
export function santaExtras(av) { const g = new THREE.Group(), blk = std('#231C1A', { roughness: 0.4 }), gold = std('#E9B93B', { metalness: 0.5, roughness: 0.3, emissive: '#B98A10', emissiveIntensity: 0.4 }), fur = std('#F8F6F0', { roughness: 1 }), sack = std('#8A5F3C', { roughness: 0.95 });
  const b = add(new THREE.TorusGeometry(0.262, 0.036, 10, 28), blk, g, 0, 0.17, 0); b.rotation.x = Math.PI / 2; b.scale.set(1, 1, 1.5); add(roundBox(0.12, 0.11, 0.04, 0.012, 1), gold, g, 0, 0.17, 0.275, false);
  const h = add(new THREE.TorusGeometry(0.3, 0.05, 10, 28), fur, g, 0, -0.02, 0); h.rotation.x = Math.PI / 2;
  const c = add(new THREE.TorusGeometry(0.15, 0.05, 10, 24), fur, g, 0, 0.5, 0, false); c.rotation.x = Math.PI / 2;
  const s = add(new THREE.SphereGeometry(0.27, 16, 14), sack, g, -0.12, 0.3, -0.33); s.scale.set(1, 1.15, 0.9); const n = add(new THREE.CylinderGeometry(0.05, 0.11, 0.14, 10), sack, g, -0.12, 0.62, -0.31, false); n.rotation.z = 0.2; const t = add(new THREE.TorusGeometry(0.075, 0.018, 6, 14), gold, g, -0.12, 0.57, -0.31, false); t.rotation.x = Math.PI / 2;
  av.torso.add(g); return g; }

// 꾸미기 아이템(머리·손·등)
export function accessories(on, parts, av) { const red = std('#C8362B'), dred = std('#A82A22', { side: THREE.DoubleSide }), white = std('#F8F6F0', { roughness: 1 }), br = std('#8A5A3A'), gold = std('#E9B93B', { metalness: 0.4, roughness: 0.3, emissive: '#B98A10', emissiveIntensity: 0.5 }), S = (r, a = 12, b = 10) => new THREE.SphereGeometry(r, a, b);
  const { head, body, hands } = parts;
  if (on.includes('hat')) { const h = new THREE.Group(); h.position.set(0.02, 0.2, -0.03); h.rotation.z = -0.16; head.add(h);
    const rim = add(new THREE.TorusGeometry(0.245, 0.062, 10, 26), white, h, 0, 0, 0); rim.rotation.x = Math.PI / 2;
    const c1 = add(new THREE.CylinderGeometry(0.15, 0.245, 0.22, 20), red, h, 0, 0.13, 0), c2 = add(new THREE.CylinderGeometry(0.075, 0.15, 0.2, 16), red, h, 0.035, 0.32, 0), c3 = add(new THREE.ConeGeometry(0.075, 0.2, 14), red, h, 0.115, 0.44, 0); c2.rotation.z = -0.35; c3.rotation.z = -1.15; add(S(0.068, 14, 12), white, h, 0.215, 0.44, 0); void c1; }
  else if (on.includes('band')) { const t = add(new THREE.TorusGeometry(0.29, 0.022, 8, 24, Math.PI), br, head, 0, 0.02, 0, false);
    for (const sx of [-1, 1]) { const a1 = add(new THREE.CylinderGeometry(0.02, 0.028, 0.24, 8), br, head, sx * 0.17, 0.37, 0); a1.rotation.z = -sx * 0.3; const a2 = add(new THREE.CylinderGeometry(0.016, 0.02, 0.11, 6), br, head, sx * 0.235, 0.42, 0, false); a2.rotation.z = -sx * 1.15; const a3 = add(new THREE.CylinderGeometry(0.014, 0.018, 0.09, 6), br, head, sx * 0.16, 0.47, 0, false); a3.rotation.z = sx * 0.45; for (const [x, y] of [[0.205, 0.485], [0.285, 0.445], [0.14, 0.51]]) add(S(0.02, 8, 6), br, head, sx * x, y, 0, false);
      const e = add(S(0.06), br, head, sx * 0.275, 0.2, 0, false); e.scale.set(0.9, 0.55, 0.3); e.rotation.z = -sx * 0.5; }
    add(S(0.05), std('#E7322A', { emissive: '#FF2A1E', emissiveIntensity: 1.3, roughness: 0.3 }), head, 0, -0.045, 0.305, false); const ng = glow('#FF5A3A', 0.3, 0.6); ng.position.set(0, -0.045, 0.33); head.add(ng); void t; }
  if (on.includes('beard')) { const b = add(S(0.2, 18, 14), white, head, 0, -0.2, 0.17, false); b.scale.set(1.08, 0.95, 0.6); for (const [x, y, r] of [[-0.13, -0.12, 0.085], [0.13, -0.12, 0.085], [-0.07, -0.3, 0.08], [0.07, -0.3, 0.08], [0, -0.35, 0.07]]) add(S(r), white, head, x, y, 0.2, false); for (const sx of [-1, 1]) { const m = add(S(0.06), white, head, sx * 0.055, -0.085, 0.3, false); m.scale.set(1.5, 0.6, 0.6); m.rotation.z = sx * 0.3; } }
  if (on.includes('mitt')) for (const h of hands) { const m = add(S(0.068, 14, 12), red, h, 0, -0.375, 0); m.scale.set(1, 1.15, 1); add(S(0.03, 10, 8), red, h, 0.055, -0.36, 0.02, false); const c = add(new THREE.TorusGeometry(0.058, 0.026, 8, 16), white, h, 0, -0.3, 0, false); c.rotation.x = Math.PI / 2; }
  if (on.includes('cape')) { const c = add(new THREE.CylinderGeometry(0.2, 0.37, 0.66, 22, 1, true, Math.PI * 0.5, Math.PI), dred, body, 0, 0.17, -0.03); const f = add(new THREE.TorusGeometry(0.37, 0.042, 8, 22, Math.PI), white, body, 0, -0.16, -0.03, false); f.rotation.x = Math.PI / 2; f.rotation.z = Math.PI; const col = add(new THREE.TorusGeometry(0.2, 0.045, 8, 22), white, body, 0, 0.5, -0.01, false); col.rotation.x = Math.PI / 2; add(S(0.035), gold, body, 0, 0.47, 0.2, false); void c; }
  if (av.hatG) av.hatG.visible = !(on.includes('hat') || on.includes('band')); }

// 집 소품: 벽난로(불꽃이 일렁임) · 미니 트리 · 가랜드 · 줄 전구
export function homeProps(w, d) { const red = std('#C8362B'), white = std('#F8F6F0'), green = std('#3E6B48'), dgreen = std('#2F5E3E'), S = (r, a = 10, b = 8) => new THREE.SphereGeometry(r, a, b), z = -d / 2 + 0.18, hp = { garland: new THREE.Group(), bulbs: new THREE.Group(), fire: new THREE.Group(), tree: new THREE.Group() };
  const BC = ['#FF5A4A', '#FFD25A', '#6FD08A', '#6FB8FF'].map(c => std(c, { emissive: c, emissiveIntensity: 1.8 })); hp.BC = BC;
  // 가랜드·줄 전구는 내 집 문 앞에(2026-12-14 대표 [이정표 #1-17]) — 오두막 앞면 기준 좌표: 문 가운데 x 0, 앞벽 z 2.3, 문 높이 2.15
  const arch = (hw, top, hh, y0, n) => { const side = top - y0, arc = Math.PI * (hw + hh) / 2, L = side * 2 + arc, pts = []; for (let i = 0; i <= n; i++) { let t = i / n * L; if (t < side) pts.push([-hw, y0 + t]); else if (t < side + arc) { const th = Math.PI - (t - side) / arc * Math.PI; pts.push([Math.cos(th) * hw, top + Math.sin(th) * hh]); } else pts.push([hw, top - (t - side - arc)]); } return pts; };
  const gz = 2.5; arch(0.86, 2.3, 0.74, 0.12, 44).forEach(([x, y], i) => { const s = add(S(0.13 + (i % 3) * 0.018), i % 2 ? green : dgreen, hp.garland, x, y, gz + (i % 3) * 0.02, false); s.scale.set(1.1, 1.1, 0.8); if (i % 5 === 2) add(S(0.075), red, hp.garland, x, y, gz + 0.13, false); if (i % 5 === 4) add(S(0.055), std('#E9B93B', { metalness: 0.5, roughness: 0.3 }), hp.garland, x, y, gz + 0.13, false); });
  for (const sx of [-1, 1]) { const bw = new THREE.Group(); bw.position.set(sx * 0.86, 2.3, gz + 0.16); hp.garland.add(bw); for (const tx of [-1, 1]) { const l = add(new THREE.TorusGeometry(0.1, 0.04, 8, 14), red, bw, tx * 0.11, 0, 0, false); l.scale.set(1.2, 0.8, 1.5); l.rotation.z = -tx * 0.5; const t = add(roundBox(0.08, 0.26, 0.03, 0.01, 1), red, bw, tx * 0.07, -0.17, 0, false); t.rotation.z = tx * 0.25; } add(S(0.055), red, bw, 0, 0, 0.02, false); }
  hp.lamps = []; arch(0.67, 2.25, 0.58, 0.3, 24).forEach(([x, y], i) => { const s = add(S(0.075), BC[i % 4].clone(), hp.bulbs, x, y, gz + 0.04, false); s.scale.y = 1.25; hp.lamps.push(s); const gl = glow(BC[i % 4].color, 0.45, 0.5); gl.position.copy(s.position); gl.position.z += 0.05; hp.bulbs.add(gl); s.userData.gl = gl; });
  { const f = hp.fire, brick = std('#9A4A38'), brick2 = std('#86402F'), stone = std('#E9DFCB'); f.position.set(2.2, 0, -d / 2 + 0.45);
    add(roundBox(2.1, 1.75, 0.72, 0.04), brick, f, 0, 0.875, 0); for (let r = 0; r < 6; r++) for (let c2 = 0; c2 < 5; c2++) { const x = -0.84 + c2 * 0.42 + (r % 2) * 0.21, y = 0.2 + r * 0.27; if (Math.abs(x) < 0.62 && y < 1.02) continue; if (x > 0.95) continue; add(roundBox(0.38, 0.22, 0.04, 0.012, 1), (r + c2) % 3 ? brick2 : brick, f, x, y, 0.36, false); }
    add(roundBox(2.4, 0.16, 0.92, 0.04), stone, f, 0, 1.83, 0); add(roundBox(2.3, 0.14, 1.05, 0.03), stone, f, 0, 0.07, 0.12, false); add(new THREE.BoxGeometry(1.16, 0.98, 0.3), std('#1C1412'), f, 0, 0.55, 0.22, false);
    for (const [x, r] of [[-0.2, 0.3], [0.2, -0.3]]) { const lg = add(new THREE.CylinderGeometry(0.075, 0.075, 0.62, 8), std('#5A3B26'), f, x * 0.4, 0.2, 0.36, false); lg.rotation.set(0, r, Math.PI / 2); }
    hp.flames = []; for (const [x, s, c2] of [[0, 1, '#FF8A2A'], [-0.17, 0.7, '#FFB13A'], [0.17, 0.75, '#FFB13A'], [0, 0.55, '#FFE27A']]) { const fl = add(new THREE.ConeGeometry(0.19 * s, 0.6 * s, 10), new THREE.MeshBasicMaterial({ color: c2, transparent: true, opacity: 0.92, fog: false }), f, x, 0.26 + 0.3 * s, 0.37 + (c2 === '#FFE27A' ? 0.03 : 0), false); fl.userData = { s, y: 0.26 + 0.3 * s, x }; hp.flames.push(fl); }
    hp.fireGlow = glow('#FF9A3A', 2.6, 0.55); hp.fireGlow.position.set(0, 0.6, 0.6); f.add(hp.fireGlow); hp.fireLight = new THREE.PointLight('#FF9A4A', 14, 9, 1.6); hp.fireLight.position.set(0, 0.8, 1); f.add(hp.fireLight);
    for (const [x, c2] of [[-0.7, red], [0, green], [0.7, white]]) { const sk = new THREE.Group(); sk.position.set(x, 1.52, 0.42); f.add(sk); add(roundBox(0.2, 0.36, 0.07, 0.03), c2, sk, 0, -0.06, 0, false); const ft = add(roundBox(0.2, 0.15, 0.07, 0.03), c2, sk, 0.07, -0.25, 0, false); void ft; add(roundBox(0.24, 0.1, 0.09, 0.03), c2 === white ? red : white, sk, 0, 0.14, 0, false); }
    for (const [x, c2] of [[-0.85, '#F8F6F0'], [0.9, '#C8362B']]) { add(new THREE.CylinderGeometry(0.045, 0.05, 0.3, 10), std(c2), f, x, 2.06, 0, false); const cf = add(new THREE.ConeGeometry(0.03, 0.1, 8), new THREE.MeshBasicMaterial({ color: '#FFD86A' }), f, x, 2.27, 0, false); hp.flames.push(Object.assign(cf, { userData: { s: 0.3, y: 2.27, x } })); const cg = glow('#FFC86A', 0.6, 0.6); cg.position.set(x, 2.28, 0.05); f.add(cg); } }
  { const t = hp.tree; t.position.set(-4.3, 0, 2.2); add(new THREE.CylinderGeometry(0.34, 0.26, 0.42, 16), std('#C98F7B'), t, 0, 0.21, 0); add(new THREE.TorusGeometry(0.34, 0.035, 8, 20), std('#B67D69'), t, 0, 0.42, 0, false).rotation.x = Math.PI / 2; add(new THREE.CylinderGeometry(0.06, 0.07, 0.3, 8), std('#6A4A30'), t, 0, 0.55, 0, false);
    for (let i = 0; i < 4; i++) { const c2 = add(new THREE.ConeGeometry(0.7 - i * 0.15, 0.62, 16), i % 2 ? green : dgreen, t, 0, 0.9 + i * 0.36, 0); c2.rotation.y = i; const sn = add(new THREE.TorusGeometry((0.7 - i * 0.15) * 0.9, 0.035, 6, 18), white, t, 0, 0.64 + i * 0.36, 0, false); sn.rotation.x = Math.PI / 2; }
    hp.treeLamps = []; for (let i = 0; i < 16; i++) { const a = i * 2.4, y = 0.72 + i * 0.085, r = 0.62 - i * 0.03; const s = add(S(0.05), BC[i % 4].clone(), t, Math.sin(a) * r, y, Math.cos(a) * r, false); hp.treeLamps.push(s); }
    const star = add(new THREE.OctahedronGeometry(0.12), std('#FFE27A', { emissive: '#FFD23F', emissiveIntensity: 2 }), t, 0, 2.36, 0, false); hp.treeStar = star; const sg = glow('#FFE08A', 0.9, 0.8, starTex); sg.position.set(0, 2.36, 0); t.add(sg); hp.treeStarGlow = sg;
    [[0.55, 0.2, 0, 0.3], [-0.5, 0.35, 1, 0.24], [0.1, 0.6, 3, 0.2]].forEach(([x, zz, i, s]) => { const gf = gift(i, s); gf.remove(gf.userData.halo); gf.userData.sparks.forEach(sp => gf.remove(sp)); gf.position.set(x, 0, zz); gf.rotation.y = i; t.add(gf); }); }
  return hp; }
export function homeStep(hp, T) { for (const fl of hp.flames) { const u = fl.userData, n = Math.sin(T * 11 + u.x * 9) * 0.5 + Math.sin(T * 17.3 + u.s * 5) * 0.5; fl.scale.set(1 + n * 0.12, 1 + n * 0.22, 1 + n * 0.12); fl.position.y = u.y + n * 0.03 * u.s; fl.rotation.z = Math.sin(T * 7 + u.x * 4) * 0.12; }
  const fk = 0.8 + Math.sin(T * 13) * 0.1 + Math.sin(T * 7.3) * 0.1; hp.fireLight.intensity = 14 * fk; hp.fireGlow.material.opacity = 0.5 * fk;
  hp.lamps.forEach((s, i) => { const k = 1.2 + Math.sin(T * 2.4 + i * 1.3) * 0.9; s.material.emissiveIntensity = k; s.userData.gl.material.opacity = 0.18 + k * 0.16; });
  hp.treeLamps.forEach((s, i) => { s.material.emissiveIntensity = 1.3 + Math.sin(T * 3 + i * 2.1) * 1.1; }); hp.treeStar.rotation.y = T; hp.treeStarGlow.material.opacity = 0.6 + Math.sin(T * 2.6) * 0.25; hp.treeStarGlow.material.rotation = T * 0.3; }

// ───────── 마을의 분위기(크리스마스 타임): 오로라 · 큰 눈송이 · 트리의 빛 · 불꽃
export function ambience(scene, treeTopY = 9.4) {
  const A = {}, grp = new THREE.Group(); scene.add(grp); A.grp = grp;
  // 오로라(북쪽 하늘의 커튼)
  const au = new THREE.Mesh(new THREE.CylinderGeometry(330, 330, 150, 96, 1, true, Math.PI - 1.5, 3.0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, uniforms: { t: { value: 0 }, a: { value: 0 } },
    vertexShader: 'varying vec2 vUv; uniform float t; void main(){ vUv = uv; vec3 p = position; p.y += sin(uv.x * 26.0 + t * 0.35) * 9.0 * uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
    fragmentShader: 'varying vec2 vUv; uniform float t; uniform float a; void main(){ float x = vUv.x; float c = sin(x * 60.0 + t * 0.5 + sin(x * 9.0 - t * 0.23) * 4.0) * 0.5 + 0.5; float c2 = sin(x * 23.0 - t * 0.31 + sin(x * 5.0 + t * 0.17) * 3.0) * 0.5 + 0.5; float band = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.3, vUv.y); float edge = smoothstep(0.0, 0.12, x) * smoothstep(1.0, 0.88, x); vec3 col = mix(vec3(0.25, 1.0, 0.62), vec3(0.55, 0.38, 1.0), smoothstep(0.25, 0.95, vUv.y)); float v = band * edge * (0.18 + 0.55 * c * c + 0.35 * c2) * a; gl_FragColor = vec4(col * v, v); }' }));
  au.position.y = 150; au.renderOrder = -1; grp.add(au); A.aurora = au;
  // 가까이 내리는 큰 눈송이
  const N = 260, pos = new Float32Array(N * 3); for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 34; pos[i * 3 + 1] = Math.random() * 16; pos[i * 3 + 2] = (Math.random() - 0.5) * 34; }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const flakes = new THREE.Points(fg, new THREE.PointsMaterial({ map: flakeTex, size: 0.34, transparent: true, opacity: 0, depthWrite: false, fog: false, sizeAttenuation: true })); flakes.frustumCulled = false; grp.add(flakes); A.flakes = flakes;
  // 트리의 빛
  A.starGlow = glow('#FFE7A0', 7, 0, starTex); A.starGlow.position.set(0, treeTopY, 0); grp.add(A.starGlow);
  A.treeGlow = glow('#FFD9A0', 22, 0); A.treeGlow.position.set(0, treeTopY * 0.5, 0); grp.add(A.treeGlow);
  A.floor = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), new THREE.MeshBasicMaterial({ map: glowTex, color: '#FFCF8A', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); A.floor.rotation.x = -Math.PI / 2; A.floor.position.y = 0.06; grp.add(A.floor);
  A.twinkles = []; for (let i = 0; i < 26; i++) { const s = glow(['#FFF3C8', '#FFD0C8', '#C8F0FF', '#D8FFD0'][i % 4], 0.6, 0, starTex), h = 1.2 + (i / 26) * (treeTopY - 2.2), r = (1 - h / treeTopY) * 4.4 + 0.3, a = i * 2.4; s.position.set(Math.sin(a) * r, h, Math.cos(a) * r); grp.add(s); A.twinkles.push(s); }
  // 불꽃·색종이(한 묶음의 점)
  const M = 900, pp = new Float32Array(M * 3), pc = new Float32Array(M * 3), pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pg.setAttribute('color', new THREE.BufferAttribute(pc, 3)); for (let i = 0; i < M; i++) pp[i * 3 + 1] = -99;
  const pts = new THREE.Points(pg, new THREE.PointsMaterial({ map: glowTex, size: 0.5, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); pts.frustumCulled = false; scene.add(pts); A.pts = pts;
  const P = Array.from({ length: M }, () => ({ life: 0, vx: 0, vy: 0, vz: 0, max: 1, r: 1, g: 1, b: 1, drag: 1, grav: 1 })); let cur = 0; const col = new THREE.Color();
  A.spark = (x, y, z, n, colors, speed = 4, life = 1.2, grav = 3.2, up = 0) => { for (let i = 0; i < n; i++) { const p = P[cur], k = cur * 3; cur = (cur + 1) % M; const th = Math.random() * 6.283, ph = Math.acos(2 * Math.random() - 1), sp = speed * (0.55 + Math.random() * 0.6); p.vx = Math.sin(ph) * Math.cos(th) * sp; p.vy = Math.cos(ph) * sp + up; p.vz = Math.sin(ph) * Math.sin(th) * sp; p.life = p.max = life * (0.6 + Math.random() * 0.7); p.grav = grav; col.set(colors[i % colors.length]); p.r = col.r; p.g = col.g; p.b = col.b; pp[k] = x; pp[k + 1] = y; pp[k + 2] = z; } };
  A.firework = (x, y, z, c) => A.spark(x, y, z, 90, c || [['#FFD86A', '#FFF3C8'], ['#FF8A7A', '#FFD0C8'], ['#8AD8FF', '#E0F6FF'], ['#9AF0A8', '#E6FFE0']][Math.floor(Math.random() * 4)], 9, 1.7, 2.2);
  let k = 0, fwT = 0; A.queue = [];
  A.step = (T, dt, on, cam) => { k += ((on ? 1 : 0) - k) * Math.min(1, dt * (on ? 0.9 : 1.6)); A.k = k;
    au.visible = k > 0.01; au.material.uniforms.t.value = T; au.material.uniforms.a.value = k * 0.9;
    flakes.visible = k > 0.01; if (flakes.visible) { flakes.material.opacity = k * 0.9; const a = fg.attributes.position; for (let i = 0; i < N; i++) { let y = a.getY(i) - dt * (0.9 + (i % 7) * 0.16); if (y < 0) y += 16; a.setY(i, y); a.setX(i, a.getX(i) + Math.sin(T * 0.9 + i * 1.7) * dt * 0.5); } a.needsUpdate = true; flakes.position.set(cam.x, 0, cam.z); }
    A.starGlow.material.opacity = k * (0.8 + Math.sin(T * 2.3) * 0.18); A.starGlow.material.rotation = T * 0.15; A.starGlow.scale.setScalar(7 + Math.sin(T * 1.7) * 0.8); A.treeGlow.material.opacity = k * 0.3; A.floor.material.opacity = k * 0.3;
    A.twinkles.forEach((s, i) => { const tw = Math.max(0, Math.sin(T * (1.7 + (i % 5) * 0.4) + i * 2.3)); s.material.opacity = k * tw * tw; s.scale.setScalar(0.35 + tw * 0.7); });
    for (let i = A.queue.length - 1; i >= 0; i--) { const qd = A.queue[i]; qd.t -= dt; if (qd.t <= 0) { A.queue.splice(i, 1); qd.fn(); } }
    if (on) { fwT -= dt; if (fwT <= 0) { fwT = 5 + Math.random() * 6; const a = Math.random() * 6.283; A.firework(Math.sin(a) * (6 + Math.random() * 8), 13 + Math.random() * 6, Math.cos(a) * (6 + Math.random() * 8)); } }
    let alive = false; for (let i = 0; i < M; i++) { const p = P[i]; if (p.life <= 0) continue; alive = true; const j = i * 3; p.life -= dt; p.vy -= p.grav * dt; const dr = Math.max(0, 1 - dt * 1.4); p.vx *= dr; p.vy *= dr; p.vz *= dr; pp[j] += p.vx * dt; pp[j + 1] += p.vy * dt; pp[j + 2] += p.vz * dt; const f = Math.max(0, p.life / p.max), tw = 0.75 + 0.25 * Math.sin(T * 30 + i); pc[j] = p.r * f * tw; pc[j + 1] = p.g * f * tw; pc[j + 2] = p.b * f * tw; if (p.life <= 0) pp[j + 1] = -99; }
    if (alive || A._was) { pg.attributes.position.needsUpdate = true; pg.attributes.color.needsUpdate = true; } A._was = alive; };
  A.after = (t, fn) => A.queue.push({ t, fn });
  // 불 켜는 순간: 아래에서 위로 반짝임이 올라가고 별에서 터진다
  A.lightUp = () => { for (let i = 0; i < 9; i++) A.after(i * 0.16, () => { const h = 1 + i, r = (1 - h / treeTopY) * 4.6 + 0.4; for (let j = 0; j < 6; j++) { const a = j * 1.05 + i; A.spark(Math.sin(a) * r, h, Math.cos(a) * r, 5, ['#FFE9A8', '#FFFFFF'], 1.6, 0.9, 0.6); } }); A.after(1.6, () => A.firework(0, treeTopY + 0.4, 0, ['#FFE27A', '#FFFFFF', '#FFC86A'])); A.after(2.3, () => A.firework(-7, 15, -3)); A.after(2.8, () => A.firework(8, 17, 2)); A.after(3.4, () => A.firework(1, 19, -8)); };
  return A; }

// ───────── 화면 위 효과(색종이 · 큰 숫자)
const CONF = ['#C8362B', '#E9B93B', '#3E6B48', '#F6F4EE', '#F2A9A0', '#6FB8FF'];
let cv2, ctx2, parts = [], raf = 0;
export function confetti(n = 70, y0 = 0.35) { if (!cv2) { cv2 = document.createElement('canvas'); cv2.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:70'; document.body.append(cv2); ctx2 = cv2.getContext('2d'); }
  const w = cv2.width = innerWidth, h = cv2.height = innerHeight; for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, sp = 5 + Math.random() * 9; parts.push({ x: w / 2 + (Math.random() - 0.5) * w * 0.3, y: h * y0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 3, r: Math.random() * 6.283, vr: (Math.random() - 0.5) * 0.4, s: 5 + Math.random() * 6, c: CONF[i % CONF.length], life: 1, k: Math.random() < 0.3 }); }
  if (parts.length > 320) parts = parts.slice(-320);
  if (!raf) { let last = performance.now(); const tick = now => { const dt = Math.min(0.05, (now - last) / 1000) * 60; last = now; ctx2.clearRect(0, 0, cv2.width, cv2.height); parts = parts.filter(p => p.life > 0 && p.y < cv2.height + 30);
      for (const p of parts) { p.vy += 0.28 * dt; p.vx *= 0.985; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; p.life -= 0.006 * dt; ctx2.save(); ctx2.translate(p.x, p.y); ctx2.rotate(p.r); ctx2.globalAlpha = Math.min(1, p.life * 3); ctx2.fillStyle = p.c; if (p.k) { ctx2.beginPath(); ctx2.arc(0, 0, p.s * 0.45, 0, 7); ctx2.fill(); } else ctx2.fillRect(-p.s / 2, -p.s * 0.3 * Math.abs(Math.cos(p.r * 2)) - 1, p.s, p.s * 0.6 * Math.abs(Math.cos(p.r * 2)) + 2); ctx2.restore(); }
      raf = parts.length ? requestAnimationFrame(tick) : 0; if (!raf) ctx2.clearRect(0, 0, cv2.width, cv2.height); }; raf = requestAnimationFrame(tick); } }
export function bigCount(n) { let el = document.getElementById('xcount'); if (!el) { el = document.createElement('div'); el.id = 'xcount'; document.body.append(el); } el.textContent = n; el.classList.remove('go'); void el.offsetWidth; el.classList.add('go'); }

// ───────── 아이템 · 스탬프 그림(SVG)
const svg = (inner, vb = '0 0 64 64') => `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" fill="none" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
export const ICON = {
  hat: svg('<path d="M14 44c2-16 10-30 24-32 6-1 12 2 15 8l-9 3c6 6 8 14 8 21z" fill="#C8362B"/><path d="M38 12c6-1 12 2 15 8l-9 3" fill="#A82A22"/><rect x="9" y="42" width="46" height="12" rx="6" fill="#F8F6F0"/><circle cx="54" cy="21" r="6" fill="#F8F6F0"/><path d="M9 48c0-3 3-6 6-6h34c3 0 6 3 6 6" stroke="#E4DFD2" stroke-width="2"/>'),
  band: svg('<path d="M12 50c0-14 9-24 20-24s20 10 20 24" stroke="#8A5A3A" stroke-width="5"/><path d="M20 30c-2-6-3-12-2-18m0 8c-3-1-6-3-8-6m10 3c3-2 5-5 6-9M44 30c2-6 3-12 2-18m0 8c3-1 6-3 8-6m-10 3c-3-2-5-5-6-9" stroke="#8A5A3A" stroke-width="4.5"/><circle cx="32" cy="50" r="8" fill="#E7322A"/><circle cx="29.5" cy="47.500" r="2.500" fill="#FF9A90"/>'),
  beard: svg('<path d="M10 20c0 22 9 36 22 36s22-14 22-36c-5 5-10 6-14 3-3 3-13 3-16 0-4 3-9 2-14-3z" fill="#F8F6F0" stroke="#E4DFD2" stroke-width="2"/><path d="M20 26c4 4 9 4 12 0 3 4 8 4 12 0-1 8-6 11-12 7-6 4-11 1-12-7z" fill="#fff" stroke="#E4DFD2" stroke-width="2"/><path d="M27 38c3 3 7 3 10 0" stroke="#C8362B" stroke-width="3"/>'),
  mitt: svg('<path d="M18 30c0-11 7-18 15-18s14 7 14 17v3c4-3 9-2 10 2s-2 8-8 11c-3 6-8 9-16 9-9 0-15-6-15-15z" fill="#C8362B"/><rect x="15" y="46" width="34" height="12" rx="6" fill="#F8F6F0" stroke="#E4DFD2" stroke-width="2"/><path d="M26 24l3 3 3-3 3 3 3-3" stroke="#F8F6F0" stroke-width="2.500"/>'),
  garland: svg('<path d="M4 16c8 16 20 16 28 2 8 14 20 14 28-2" stroke="#2F5E3E" stroke-width="11"/><path d="M4 16c8 16 20 16 28 2 8 14 20 14 28-2" stroke="#3E6B48" stroke-width="6" stroke-dasharray="3 7"/><circle cx="18" cy="31" r="5" fill="#C8362B"/><circle cx="46" cy="31" r="5" fill="#C8362B"/><circle cx="32" cy="21" r="4" fill="#E9B93B"/><path d="M26 40l6 5 6-5v12l-6-4-6 4z" fill="#C8362B"/>'),
  bulbs: svg('<path d="M4 14c10 10 18 10 28 2 10 8 18 8 28-2" stroke="#55604F" stroke-width="2.500"/><g stroke="#55604F" stroke-width="2"><ellipse cx="13" cy="30" rx="5.500" ry="8" fill="#FF5A4A"/><ellipse cx="27" cy="34" rx="5.500" ry="8" fill="#FFD25A"/><ellipse cx="41" cy="33" rx="5.500" ry="8" fill="#6FD08A"/><ellipse cx="54" cy="28" rx="5.500" ry="8" fill="#6FB8FF"/></g><g fill="#fff" opacity=".7"><circle cx="11" cy="27" r="1.800"/><circle cx="25" cy="31" r="1.800"/><circle cx="39" cy="30" r="1.800"/><circle cx="52" cy="25" r="1.800"/></g>'),
  cape: svg('<path d="M22 12h20l12 38c-7 5-15 7-22 7s-15-2-22-7z" fill="#A82A22"/><path d="M22 12h20l5 16c-5 3-10 4-15 4s-10-1-15-4z" fill="#C8362B"/><path d="M10 50c7 5 15 7 22 7s15-2 22-7" stroke="#F8F6F0" stroke-width="7"/><rect x="19" y="8" width="26" height="9" rx="4.500" fill="#F8F6F0"/><circle cx="32" cy="19" r="3.500" fill="#E9B93B"/><path d="M50 8l1.500 4 4 1.500-4 1.500-1.500 4-1.500-4-4-1.500 4-1.500z" fill="#E9B93B"/>'),
  pet: svg('<ellipse cx="32" cy="38" rx="17" ry="15" fill="#B9814C"/><ellipse cx="32" cy="44" rx="10" ry="7" fill="#F4E6CC"/><circle cx="32" cy="43" r="5" fill="#E7322A"/><circle cx="30.500" cy="41.500" r="1.600" fill="#FF9A90"/><circle cx="25" cy="34" r="2.600" fill="#2B211B"/><circle cx="39" cy="34" r="2.600" fill="#2B211B"/><path d="M22 24c-2-5-3-9-2-14m0 6c-3-1-5-2-7-5M42 24c2-5 3-9 2-14m0 6c3-1 5-2 7-5" stroke="#6A4A30" stroke-width="3.500"/><ellipse cx="14" cy="32" rx="5" ry="3" fill="#B9814C" transform="rotate(-25 14 32)"/><ellipse cx="50" cy="32" rx="5" ry="3" fill="#B9814C" transform="rotate(25 50 32)"/>'),
  puppy: svg('<path d="M14 54c0-6 8-10 18-10s18 4 18 10" fill="#C98A55"/><path d="M15 50c5 4 11 5 17 5s12-1 17-5" stroke="#C8362B" stroke-width="6"/><circle cx="32" cy="30" r="17" fill="#C98A55"/><ellipse cx="13" cy="32" rx="6" ry="12" fill="#9C6436" transform="rotate(14 13 32)"/><ellipse cx="51" cy="32" rx="6" ry="12" fill="#9C6436" transform="rotate(-14 51 32)"/><ellipse cx="32" cy="38" rx="8.500" ry="6.500" fill="#F6E6CE"/><ellipse cx="32" cy="35.500" rx="3" ry="2.200" fill="#241A16"/><path d="M30 40.500q2 1.500 4 0" stroke="#241A16" stroke-width="1.300"/><ellipse cx="24.500" cy="29" rx="3.400" ry="4" fill="#241A16"/><ellipse cx="39.500" cy="29" rx="3.400" ry="4" fill="#241A16"/><circle cx="25.600" cy="27.400" r="1.200" fill="#fff"/><circle cx="40.600" cy="27.400" r="1.200" fill="#fff"/><ellipse cx="20" cy="36" rx="3" ry="1.800" fill="#F5A0A0"/><ellipse cx="44" cy="36" rx="3" ry="1.800" fill="#F5A0A0"/>'),
  lamb: svg('<g fill="#FBF8F1" stroke="#E6DECD" stroke-width="1.200"><circle cx="17" cy="34" r="7"/><circle cx="47" cy="34" r="7"/><circle cx="19" cy="45" r="7"/><circle cx="45" cy="45" r="7"/><circle cx="32" cy="50" r="8"/><circle cx="24" cy="52" r="6"/><circle cx="40" cy="52" r="6"/></g><ellipse cx="12" cy="34" rx="7" ry="3" fill="#2E2624" transform="rotate(18 12 34)"/><ellipse cx="52" cy="34" rx="7" ry="3" fill="#2E2624" transform="rotate(-18 52 34)"/><ellipse cx="32" cy="36" rx="12" ry="14" fill="#2E2624"/><ellipse cx="27" cy="34" rx="3.600" ry="4.200" fill="#fff"/><ellipse cx="37" cy="34" rx="3.600" ry="4.200" fill="#fff"/><ellipse cx="27.300" cy="34.800" rx="2.300" ry="3" fill="#1E1612"/><ellipse cx="37.300" cy="34.800" rx="2.300" ry="3" fill="#1E1612"/><circle cx="28.200" cy="33.400" r=".900" fill="#fff"/><circle cx="38.200" cy="33.400" r=".900" fill="#fff"/><ellipse cx="32" cy="42" rx="2.400" ry="1.600" fill="#F2A0A0"/><ellipse cx="23" cy="40" rx="2.300" ry="1.400" fill="#F2A0A0"/><ellipse cx="41" cy="40" rx="2.300" ry="1.400" fill="#F2A0A0"/><path d="M19 26c0-9 6-14 13-14s13 5 13 14z" fill="#3E6B48"/><rect x="17" y="23" width="30" height="6" rx="3" fill="#335A3C"/><circle cx="32" cy="10" r="4.500" fill="#F6F4EE"/>'),
  tree: svg('<path d="M32 8l11 14h-6l10 13h-7l11 14H13l11-14h-7l10-13h-6z" fill="#3E6B48"/><rect x="28" y="49" width="8" height="8" rx="2" fill="#8A5A3A"/><circle cx="27" cy="30" r="2.500" fill="#E9B93B"/><circle cx="37" cy="40" r="2.500" fill="#C8362B"/><circle cx="25" cy="43" r="2.500" fill="#6FB8FF"/><path d="M32 3l1.500 3.500L37 8l-3.500 1.500L32 13l-1.500-3.500L27 8l3.500-1.500z" fill="#E9B93B"/>'),
  fire: svg('<rect x="8" y="14" width="48" height="42" rx="4" fill="#9A4A38"/><rect x="4" y="9" width="56" height="8" rx="3" fill="#E9DFCB"/><rect x="18" y="28" width="28" height="28" rx="3" fill="#1C1412"/><path d="M32 33c5 5 8 9 8 14a8 8 0 01-16 0c0-3 2-5 3-7 1 2 2 3 3 3-1-4 0-7 2-10z" fill="#FF8A2A"/><path d="M32 43c2 2 3.500 4 3.500 6a3.500 3.500 0 01-7 0c0-2 1.500-4 3.500-6z" fill="#FFE27A"/>'),
  coupon: svg('<path d="M6 20a4 4 0 014-4h44a4 4 0 014 4v7a5 5 0 000 10v7a4 4 0 01-4 4H10a4 4 0 01-4-4v-7a5 5 0 000-10z" fill="#E9B93B"/><path d="M24 18v28" stroke="#fff" stroke-width="2.500" stroke-dasharray="3 5"/><path d="M41 24l2.500 5.500 6 .700-4.500 4 1.300 6-5.300-3-5.300 3 1.300-6-4.500-4 6-.700z" fill="#fff"/>'),
  empty: svg('<path d="M12 30h40v22a4 4 0 01-4 4H16a4 4 0 01-4-4z" fill="#EDE6D8"/><path d="M8 30l6-12h36l6 12z" fill="#F6F1E6" stroke="#D9D0BE" stroke-width="2"/><path d="M12 30h40" stroke="#D9D0BE" stroke-width="2"/><circle cx="26" cy="42" r="2" fill="#B9AE98"/><circle cx="38" cy="42" r="2" fill="#B9AE98"/><path d="M27 49c3-2 7-2 10 0" stroke="#B9AE98" stroke-width="2.500"/><path d="M46 10c2 2 2 4 0 6M52 8c3 3 3 7 0 10" stroke="#D9D0BE" stroke-width="2.500"/>'),
};
ICON.rudolph = ICON.pet;   // 아기 루돌프(금빛 선물박스의 친구)는 옛 그림 이름 pet 과 같은 그림

// 스탬프 다섯 개: 날마다 다른 도장
const SIN = 'stroke="#fff" stroke-width="3.200"', STAMP = [
  `<path d="M32 12l9 12h-5l8 11h-6l9 12H17l9-12h-6l8-11h-5z" ${SIN}/><path d="M32 47v6" ${SIN}/>`,
  `<path d="M32 10l6.500 14 15 1.800-11 10.500 2.800 15L32 44l-13.300 7.300 2.800-15-11-10.500 15-1.800z" ${SIN}/>`,
  `<rect x="13" y="28" width="38" height="24" rx="3" ${SIN}/><path d="M10 20h44v8H10zM32 20v32M32 20c-4-9-14-8-10-2 2 3 6 2 10 2zm0 0c4-9 14-8 10-2-2 3-6 2-10 2z" ${SIN}/>`,
  `<path d="M32 10v44M13 21l38 22M51 21L13 43M32 18l-5-5m5 5l5-5M32 46l-5 5m5-5l5 5M20 25l-7 1m7-1l-2-7M44 39l7-1m-7 1l2 7M44 25l7 1m-7-1l2-7M20 39l-7-1m7 1l-2 7" ${SIN}/>`,
  `<path d="M32 52C16 41 11 32 14 24c3-7 13-7 18 1 5-8 15-8 18-1 3 8-2 17-18 28z" ${SIN}/>`];
export const stampSvg = i => svg(STAMP[i % STAMP.length]);
export const CSS = `
.xst{display:flex;gap:7px;justify-content:center;margin:6px 0 14px}.xst i{position:relative;width:56px;height:56px;border-radius:50%;border:2.500px dashed #CFC3B4;display:grid;place-items:center;font-weight:800;font-size:15px;font-style:normal;color:#C4B8A8;background:#FBF8F1}
.xst i svg{width:38px;height:38px}.xst i.ok{border:none;background:radial-gradient(circle at 35% 30%,#DC4A3E,#B92C22);box-shadow:0 0 0 3px #fff,0 0 0 5px #C8362B,0 6px 0 rgba(120,20,10,.18);transform:rotate(var(--r,-8deg))}
.xst i.ok.new{animation:xstamp .6s cubic-bezier(.2,1.6,.4,1) both}@keyframes xstamp{0%{transform:scale(2.6) rotate(18deg);opacity:0}55%{transform:scale(.88) rotate(var(--r,-8deg));opacity:1}100%{transform:scale(1) rotate(var(--r,-8deg))}}
.xst i.ok.new::after{content:"";position:absolute;inset:-6px;border-radius:50%;border:3px solid #C8362B;animation:xring .7s .25s ease-out both}@keyframes xring{from{transform:scale(.8);opacity:.9}to{transform:scale(1.9);opacity:0}}
.xst i.next{border-color:#C8362B;color:#C8362B;animation:xnext 1.6s ease-in-out infinite}@keyframes xnext{50%{transform:scale(1.07)}}
.xbar{height:8px;border-radius:4px;background:#EDE6D8;margin:-4px 6px 12px;overflow:hidden}.xbar b{display:block;height:100%;border-radius:4px;background:linear-gradient(90deg,#E9B93B,#C8362B);transition:width .6s}
.xc u{display:grid;place-items:center;width:58px;height:58px;border-radius:18px;margin:0 auto 6px;background:#FBF6EC;border:none;box-shadow:inset 0 0 0 2px #F0E8D8;text-decoration:none}.xc u svg{width:42px;height:42px}.xc.no u{filter:grayscale(1);opacity:.4}.xc.no{opacity:1}.xc.no b,.xc.no small{opacity:.45}
.xc.sp u{background:linear-gradient(135deg,#FFF3C8,#FBE2A0);box-shadow:inset 0 0 0 2px #E9B93B}
.xrew{position:relative;display:grid;place-items:center;height:170px;margin:2px 0 8px;overflow:hidden;border-radius:22px;background:radial-gradient(circle at 50% 55%,#FFF6DC,#F6E9C8 55%,#F1E2BE)}
.xrew::before{content:"";position:absolute;width:420px;height:420px;background:repeating-conic-gradient(rgba(255,255,255,.75) 0 12deg,transparent 12deg 30deg);animation:xrays 14s linear infinite;border-radius:50%;-webkit-mask:radial-gradient(circle,#000 20%,transparent 68%);mask:radial-gradient(circle,#000 20%,transparent 68%)}@keyframes xrays{to{transform:rotate(360deg)}}
.xrew .ic{position:relative;width:112px;height:112px;animation:xpop .7s cubic-bezier(.2,1.7,.4,1) both,xfloat 2.6s 0.7s ease-in-out infinite}.xrew .ic svg{width:100%;height:100%;filter:drop-shadow(0 8px 0 rgba(120,90,30,.14))}@keyframes xpop{0%{transform:scale(0) rotate(-30deg)}100%{transform:scale(1) rotate(0)}}@keyframes xfloat{50%{transform:translateY(-7px) rotate(3deg)}}
.xrew.dull{background:#F4EFE6}.xrew.dull::before{display:none}.xrew.dull .ic{animation:xshake .6s both}@keyframes xshake{20%{transform:rotate(-9deg)}45%{transform:rotate(7deg)}70%{transform:rotate(-4deg)}}
.xrew em{position:absolute;right:12px;top:12px;background:#C8362B;color:#fff;border-radius:12px;font-weight:800;font-size:12px;font-style:normal;padding:4px 10px}
.xrps .btn{height:92px;display:grid;place-items:center;font-size:15px;border-radius:20px}.xrps .btn span{font-size:36px;line-height:1;display:block;margin-bottom:2px}
.xvs{display:flex;align-items:center;justify-content:center;gap:14px;margin:6px 0 10px}.xvs div{width:104px;height:104px;border-radius:26px;background:#fff;display:grid;place-items:center;font-size:54px;animation:xpop .5s cubic-bezier(.2,1.7,.4,1) both}.xvs div span{display:block;line-height:1}.xvs div small{display:block;font-style:normal;font-weight:800;font-size:11px;color:#55604F;margin-top:4px}.xvs div.win{box-shadow:0 0 0 4px #E9B93B}.xvs b{font-weight:800;font-size:15px;color:#C4B8A8}
#xcount{position:fixed;left:50%;top:38%;transform:translate(-50%,-50%);font-weight:900;font-size:150px;line-height:1;color:#fff;text-shadow:0 6px 0 rgba(200,54,43,.9),0 0 40px rgba(255,220,150,.9);pointer-events:none;z-index:45;opacity:0}#xcount.go{animation:xcnt .95s ease-out both}@keyframes xcnt{0%{transform:translate(-50%,-50%) scale(2.2);opacity:0}18%{transform:translate(-50%,-50%) scale(1);opacity:1}75%{opacity:1}100%{transform:translate(-50%,-50%) scale(.8);opacity:0}}
#xban{background:linear-gradient(90deg,#B92C22,#D64A3A);box-shadow:0 6px 0 rgba(120,20,10,.18),0 10px 24px rgba(120,20,10,.25)}
#bEv.tm{animation:xbev 1.2s ease-in-out infinite}@keyframes xbev{50%{transform:scale(1.08);box-shadow:0 0 0 6px rgba(233,185,59,.45)}}
`;
