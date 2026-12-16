// 캐릭터: 큰 머리의 작은 사람. 옷·모자·목도리·가방은 뜨개 무늬(작품)로 입힌다
import * as THREE from 'three';
import { wearMat, makeLabel, makeBubble, yarnBallMat, tone } from './knit.js';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.82, ...o });
const G = {}, BK = 1.12, BY = 1.2;
const PROF = [[0.2, 0], [0.236, 0.05], [0.242, 0.2], [0.216, 0.34], [0.162, 0.44], [0.104, 0.49]];
const INNER = std('#FBF8F0', { roughness: 0.9 });
function geo() {
  if (G.ok) return G; G.ok = true;
  const pts = [[0, 0], [0.2, 0], [0.236, 0.05], [0.242, 0.2], [0.216, 0.34], [0.162, 0.44], [0.104, 0.49], [0, 0.5]].map(p => new THREE.Vector2(p[0], p[1]));
  G.torso = new THREE.LatheGeometry(pts, 32);
  G.arm = new THREE.CapsuleGeometry(0.072, 0.24, 6, 16);
  G.leg = new THREE.CapsuleGeometry(0.085, 0.2, 6, 14);
  G.head = new THREE.SphereGeometry(0.3, 36, 28);
  G.hand = new THREE.SphereGeometry(0.068, 16, 12);
  G.shoe = new THREE.SphereGeometry(0.1, 16, 12);
  G.eye = new THREE.SphereGeometry(0.036, 14, 12);
  G.dot = new THREE.SphereGeometry(0.012, 8, 8);
  G.brow = new THREE.CapsuleGeometry(0.007, 0.05, 3, 6).rotateZ(Math.PI / 2);
  G.cheek = new THREE.CircleGeometry(0.05, 18);
  G.mouth = new THREE.TorusGeometry(0.03, 0.008, 6, 14, Math.PI);
  G.hairCap = new THREE.SphereGeometry(0.313, 30, 20, 0, Math.PI * 2, 0, Math.PI * 0.52);
  G.bangs = new THREE.SphereGeometry(0.314, 30, 14, 0, Math.PI * 2, 0, Math.PI * 0.3);
  G.ball = new THREE.SphereGeometry(1, 20, 16);
  G.hairBack = new THREE.SphereGeometry(0.322, 28, 20, Math.PI * 0.96, Math.PI * 1.08, 0.25, 2.0);
  G.beanie = new THREE.SphereGeometry(0.327, 30, 18, 0, Math.PI * 2, 0, Math.PI * 0.5);
  G.brim = new THREE.TorusGeometry(0.318, 0.052, 12, 30);
  G.hem = new THREE.TorusGeometry(0.222, 0.036, 10, 30);
  G.collar = new THREE.TorusGeometry(0.108, 0.036, 10, 24);
  G.cuff = new THREE.TorusGeometry(0.07, 0.022, 8, 16);
  G.scarf = new THREE.TorusGeometry(0.15, 0.066, 12, 26);
  G.strap = new THREE.TorusGeometry(0.29, 0.014, 6, 34);
  G.needle = new THREE.CylinderGeometry(0.008, 0.008, 0.42, 6);
  return G;
}
const SKIN = { eye: std('#2B2622', { roughness: 0.3 }), white: std('#ffffff', { roughness: 0.2 }), cheek: new THREE.MeshBasicMaterial({ color: '#F4A9A0', transparent: true, opacity: 0.5 }), mouth: std('#9B5A4E') };

export class Avatar {
  constructor(look = {}) {
    geo();
    this.look = look; this.t = Math.random() * 10; this.ph = 0; this.mode = 'idle'; this.speed = 0; this.waveT = 0;
    this.group = new THREE.Group(); this.group.userData.avatar = true; this.root = new THREE.Group(); this.group.add(this.root);
    this.cur = { ll: 0, lr: 0, alx: 0, arx: 0, alz: -0.18, arz: 0.18, y: 0 };
    this._body(); this.setOutfit(look.outfit || {});
    if (look.name) this.setName(look.name, look.tag);
  }
  _m(geom, mat, parent, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geom, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; }
  _body() {
    const L = this.look, skin = std(L.skin || '#FBE3D0', { roughness: 0.7 }), hair = std(L.hair || '#5B4636', { roughness: 0.9 });
    const pants = std(L.pants || '#5F6B7A'), shoe = std(L.shoes || '#F3F1EA'); this.skin = skin; this.armWear = [];
    this.legL = new THREE.Group(); this.legR = new THREE.Group();
    for (const [lg, sx] of [[this.legL, -1], [this.legR, 1]]) {
      lg.position.set(sx * 0.1, 0.42, 0); this.root.add(lg);
      (this.legMeshes = this.legMeshes || []).push(this._m(G.leg, pants, lg, 0, -0.185, 0)); this.pantsMat = pants;
      const s = this._m(G.shoe, shoe, lg, 0, -0.375, 0.04); s.scale.set(1, 0.62, 1.4);
    }
    this.torso = new THREE.Group(); this.torso.position.y = 0.38; this.root.add(this.torso);
    this.torsoMesh = this._m(G.torso, skin, this.torso); this.torsoMesh.scale.set(BK, BY, BK);
    this.hem = this._m(G.hem, skin, this.torso, 0, 0.04, 0); this.hem.rotation.x = Math.PI / 2; this.hem.scale.setScalar(BK);
    this.collar = this._m(G.collar, skin, this.torso, 0, 0.485 * BY, 0); this.collar.rotation.x = Math.PI / 2; this.collar.scale.setScalar(BK);
    this.armL = new THREE.Group(); this.armR = new THREE.Group(); this.sleeves = []; this.cuffs = [];
    for (const [ar, sx] of [[this.armL, -1], [this.armR, 1]]) {
      ar.position.set(sx * 0.215 * BK, 0.42 * BY, 0); ar.scale.set(1.06, 1.12, 1.06); this.torso.add(ar);
      this.sleeves.push(this._m(G.arm, skin, ar, 0, -0.17, 0));
      const c = this._m(G.cuff, skin, ar, 0, -0.3, 0); c.rotation.x = Math.PI / 2; this.cuffs.push(c);
      this._m(G.hand, skin, ar, 0, -0.365, 0);
    }
    this.head = new THREE.Group(); this.head.position.y = 0.5 * BY + 0.245; this.head.scale.setScalar(0.9); this.torso.add(this.head);
    const hd = this._m(G.head, skin, this.head); hd.scale.set(1, 0.94, 0.96);
    this.eyes = [];
    for (const sx of [-1, 1]) {
      const e = this._m(G.eye, SKIN.eye, this.head, sx * 0.105, -0.02, 0.262); e.scale.set(1, 1.3, 0.6); e.castShadow = false; this.eyes.push(e);
      const br = this._m(G.brow, hair, this.head, sx * 0.105, 0.075, 0.275); br.rotation.z = -sx * 0.12; br.castShadow = false;
      const d = this._m(G.dot, SKIN.white, this.head, sx * 0.105 + 0.013, 0.0, 0.287); d.castShadow = false;
      const c = this._m(G.cheek, SKIN.cheek, this.head, sx * 0.178, -0.09, 0.238); c.rotation.y = sx * 0.62; c.castShadow = false;
    }
    const mo = this._m(G.mouth, SKIN.mouth, this.head, 0, -0.1, 0.282); mo.rotation.z = Math.PI; mo.castShadow = false;
    this.hairG = new THREE.Group(); this.head.add(this.hairG);
    const cap = this._m(G.hairCap, hair, this.hairG); cap.rotation.x = -0.34;
    const bg = this._m(G.bangs, hair, this.hairG); bg.rotation.x = 0.5;
    const st = L.hairStyle || 'bob';
    hair.side = THREE.DoubleSide;
    if (st !== 'long') { const b = this._m(G.hairBack, hair, this.hairG, 0, -0.01, 0); b.scale.set(1, st === 'bob' ? 1.12 : 0.98, 1); }
    if (st === 'long') {   // 긴 머리: 뒤통수는 단발처럼 둥글게 두고, 그 아래로 어깨까지 내려오는 머리 자락을 따로 붙인다(공을 위아래로 늘이면 머리가 뾰족하게 솟아 보였음 — 2026-12-10 대표)
      const b = this._m(G.hairBack, hair, this.hairG, 0, -0.01, 0); b.scale.set(1.02, 1.1, 1.03);
      // 어깨에 닿는 길이, 끝만 바깥으로 살짝 말린 웨이브(2026-12-12 대표 — 보내 주신 머리 사진처럼). 끝자락은 가닥가닥 물결지게
      if (!G.hairWave) { const g = new THREE.LatheGeometry(new THREE.SplineCurve([[0.318, -0.06], [0.317, -0.24], [0.31, -0.38], [0.304, -0.46], [0.308, -0.51], [0.324, -0.548], [0.348, -0.562], [0.37, -0.552], [0.378, -0.528]].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(28), 44, Math.PI - 1.72, 3.44);
        const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.atan2(x, z), k = Math.min(1, Math.max(0, (-y - 0.4) / 0.15)), s = 1 + k * 0.03 * Math.sin(a * 9); P.setXYZ(i, x * s, y + k * 0.014 * Math.sin(a * 9 + 1.3), z * s); } g.computeVertexNormals(); G.hairWave = g; }
      this._m(G.hairWave, hair, this.hairG, 0, 0, -0.005); }
    if (st === 'bun') { this.bun = this._m(G.ball, hair, this.hairG, 0, 0.31, -0.07); this.bun.scale.setScalar(0.12); }
    if (st === 'pony') { const b = this._m(G.ball, hair, this.hairG, 0, 0.02, -0.34); b.scale.set(0.1, 0.16, 0.1); }
    if (st === 'twin') for (const sx of [-1, 1]) { const b = this._m(G.ball, hair, this.hairG, sx * 0.3, -0.12, -0.04); b.scale.set(0.1, 0.15, 0.1); }
    this.wear = new THREE.Group(); this.wear.scale.set(BK, BY, BK); this.torso.add(this.wear);
    this.hatG = new THREE.Group(); this.head.add(this.hatG);
    // 뜨는 손: 바늘 두 개 + 뜨던 편물 + 실타래
    this.knitG = new THREE.Group(); this.knitG.position.y = 0.05; this.knitG.visible = false; this.torso.add(this.knitG);
    const nm = std('#E7D2A8', { roughness: 0.4 });
    this.nd1 = this._m(G.needle, nm, this.knitG, -0.05, 0.23, 0.36); this.nd1.rotation.set(0.5, 0, 0.75);
    this.nd2 = this._m(G.needle, nm, this.knitG, 0.05, 0.23, 0.36); this.nd2.rotation.set(0.5, 0, -0.75);
    this.swatch = this._m(new THREE.PlaneGeometry(0.2, 0.16), skin, this.knitG, 0, 0.13, 0.37); this.swatch.rotation.x = -0.35;
    this.lapBall = this._m(G.ball, skin, this.knitG, 0.16, 0.08, 0.2); this.lapBall.scale.setScalar(0.075);
  }
  setOutfit(o) {
    this.outfit = o;
    for (const g of [this.wear, this.hatG]) while (g.children.length) g.remove(g.children[0]);
    for (const m of this.armWear) m.parent && m.parent.remove(m); this.armWear = [];
    for (const m of this.xtra || []) m.parent && m.parent.remove(m); this.xtra = []; for (const l of this.legMeshes) l.material = this.pantsMat;
    const PLAIN = { tex: { pattern: 'plain', c1: '#F7F3EA' } };
    const top = o.top || PLAIN, base = top.tex, f = top.fit || {};
    const ribMat = wearMat(top, 'rib'), sleeveMat = wearMat(top, 'sleeve');
    // 옷 모양: 길이(crop·reg·long·dress) · 품(wide) · 목(crew·turtle·v·collar) · 소매(long·short·none·puff·bell)
    const len = f.len || 'reg', k = f.wide ? 1.15 : 1.05, neck = f.neck || 'crew', slv = top.type === 'vest' ? 'none' : (f.sleeve || 'long');
    const yTop = f.tube ? 0.37 : 9, y0 = f.y0 != null ? f.y0 : len === 'crop' ? 0.17 : len === 'long' ? -0.14 : len === 'dress' ? -0.3 : 0, flare = len === 'dress' ? 0.5 : 0.3;
    const rAt = y => { if (y <= 0) return 0.2 - y * flare; for (let i = 1; i < PROF.length; i++) if (y <= PROF[i][1]) { const a = PROF[i - 1], b = PROF[i]; return a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]); } return 0.104; };
    this.torsoMesh.material = f.tube ? this.skin : INNER; this.hem.visible = this.collar.visible = false;
    const pts = [new THREE.Vector2(rAt(y0) * k, y0)]; if (y0 < 0) pts.push(new THREE.Vector2(0.2 * k, 0));
    for (const p of PROF) if (p[1] > Math.max(y0, 0) + 0.01 && p[1] < yTop) pts.push(new THREE.Vector2(p[0] * k, p[1]));
    if (f.tube) pts.push(new THREE.Vector2(rAt(yTop) * k, yTop));
    const bodyMat = wearMat(top, 'body'); bodyMat.side = THREE.DoubleSide; this._m(new THREE.LatheGeometry(pts, 36), bodyMat, this.wear);
    const hem = this._m(G.hem, ribMat, this.wear, 0, y0 + 0.03, 0); hem.rotation.x = Math.PI / 2; hem.scale.setScalar(rAt(y0) * k / 0.222 * 0.97);
    // 몸판 위에 덧대는 조각(브이넥 · 앞단)
    const patch = (yA, yB, wFn, off, mat) => { const n = 8, c = 4, pos = [], idx = []; for (let i = 0; i <= n; i++) { const y = yA + (yB - yA) * i / n, r = rAt(y) * k + off, w = Math.min(wFn(y), r * 0.95); for (let j = 0; j <= c; j++) { const x = -w + 2 * w * j / c; pos.push(x, y, Math.sqrt(r * r - x * x)); } } for (let i = 0; i < n; i++) for (let j = 0; j < c; j++) { const a = i * (c + 1) + j, b = a + c + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const m = this._m(g, mat, this.wear); m.castShadow = false; return m; };
    const trim = std(tone(base.c1, -0.12), { roughness: 0.95, side: THREE.DoubleSide });
    const colM = c => std(c, { roughness: 0.95 }), neckMat = top.neckC ? colM(top.neckC) : ribMat, cuffMat = top.cuffC ? colM(top.cuffC) : ribMat;
    const trimM = () => top.photo ? wearMat(top, 'trim') : trim, skinM = () => { const sk = this.skin.clone(); sk.side = THREE.DoubleSide; return sk; };
    if (f.tube) {   // 뷔스티에: 가슴 아래만 감싸고 어깨끈 두 줄
      const t = this._m(G.hem, ribMat, this.wear, 0, yTop, 0); t.rotation.x = Math.PI / 2; t.scale.setScalar(rAt(yTop) * k / 0.222 * 0.9);
      for (const sx of [-1, 1]) for (const zs of [-1, 1]) { const n = 8, pos = [], idx = []; for (let i = 0; i <= n; i++) { const y = yTop + (0.492 - yTop) * i / n, r = rAt(y) + 0.008, cx = sx * (0.085 - 0.03 * i / n); for (const dx of [-0.02, 0.02]) { const x = cx + dx; pos.push(x, y, zs * Math.sqrt(Math.max(0.0004, r * r - x * x))); } } for (let i = 0; i < n; i++) { const p = i * 2; idx.push(p, p + 1, p + 2, p + 2, p + 1, p + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const sm = colM(top.strapC || '#F1E9D8'); sm.side = THREE.DoubleSide; this._m(g, sm, this.wear); }
    }
    else if (neck === 'v') { patch(0.33, 0.492, y => 0.012 + 0.095 * (y - 0.33) / 0.16, 0.004, trimM()); patch(0.36, 0.494, y => 0.078 * (y - 0.36) / 0.134, 0.008, skinM()); }
    else if (neck === 'uv') { const w = (y, a, m) => m * Math.min(1, Math.max(0, (y - a) / 0.11)); patch(0.27, 0.492, y => 0.012 + w(y, 0.27, 0.085), 0.004, trimM()); patch(0.3, 0.494, y => w(y, 0.3, 0.07), 0.008, skinM()); }
    else if (neck === 'round') { const u = (y, a, m) => m * Math.sqrt(Math.max(0, (y - a) / (0.494 - a))); patch(0.385, 0.492, y => 0.014 + u(y, 0.385, 0.098), 0.004, top.neckC ? neckMat : trimM()); patch(0.405, 0.494, y => u(y, 0.405, 0.092), 0.008, skinM()); }
    else if (neck === 'turtle') { const c = this._m(new THREE.TorusGeometry(0.108, 0.058, 12, 26), neckMat, this.wear, 0, 0.5, 0); c.rotation.x = Math.PI / 2; }
    else { const c = this._m(G.collar, neckMat, this.wear, 0, 0.485, 0); c.rotation.x = Math.PI / 2; if (k > 1.1) c.scale.setScalar(1.08); }
    if (neck === 'collar') for (const sx of [-1, 1]) { const w = this._m(new THREE.BoxGeometry(0.12, 0.018, 0.075), neckMat, this.wear, sx * 0.07, 0.468, 0.128); w.rotation.set(0.95, 0, -sx * 0.55); }
    if (f.btn && !window.NOBTN) { const B = f.btn, n = B.n || 3, bm = std(B.c || '#3A3A3A', { roughness: 0.35 }); if (B.band) patch((B.ys ? y0 + 0.02 : B.y0 - 0.035), (B.ys ? 0.47 : B.y1 + 0.035), () => 0.03, 0.005, top.photo ? wearMat(top, 'trim') : trim);
      const YS = B.ys ? B.ys.map(t => 0.455 - t * (0.455 - (y0 + 0.045))) : null; for (let i = 0; i < (YS ? YS.length : n); i++) { const y = YS ? YS[i] : B.y0 + (B.y1 - B.y0) * (n > 1 ? i / (n - 1) : 0.5); const s = this._m(new THREE.SphereGeometry(0.019, 12, 8), bm, this.wear, 0, y, rAt(y) * k + 0.012); s.scale.z = 0.5; } }
    if (f.hood) { const hm = wearMat(top, 'sleeve'); hm.side = THREE.DoubleSide; const hd = this._m(new THREE.SphereGeometry(1, 20, 14), hm, this.wear, 0, 0.455, -0.13); hd.scale.set(0.19, 0.12, 0.13); hd.rotation.x = 0.5;
      const rm = this._m(new THREE.TorusGeometry(0.135, 0.03, 8, 24), neckMat, this.wear, 0, 0.485, -0.02); rm.rotation.x = Math.PI / 2 - 0.25; }
    if (f.pants) for (const l of this.legMeshes) l.material = sleeveMat;
    // 소매
    const aw = (geom, mat, ar, y) => { const m = this._m(geom, mat, ar, 0, y, 0); this.armWear.push(m); return m; };
    [this.armL, this.armR].forEach((ar, i) => {
      const s = this.sleeves[i], c = this.cuffs[i], bare = slv === 'short' || slv === 'none', sk = f.wide && !bare ? 1.3 : 1;
      s.material = bare ? this.skin : sleeveMat; s.scale.set(sk, 1, sk); c.material = cuffMat; c.visible = slv !== 'none' && slv !== 'bell'; c.position.y = slv === 'short' ? -0.15 : -0.3; c.scale.setScalar(slv === 'short' ? 1.25 : sk);
      if (slv === 'short') aw(new THREE.CapsuleGeometry(0.088, 0.07, 6, 16), sleeveMat, ar, -0.07);
      if (slv === 'puff') { const p = aw(G.ball, sleeveMat, ar, -0.07); p.scale.set(0.125, 0.115, 0.125); }
      if (slv === 'bell') { const m = wearMat(top, 'sleeve'); m.side = THREE.DoubleSide; aw(new THREE.CylinderGeometry(0.078, 0.14, 0.18, 18, 1, true), m, ar, -0.27); }
    });
    if (top.type === 'cardigan' && !top.photo) {
      const bm = std(base.c2 || '#F3F1EA', { roughness: 0.35 }), yT = neck === 'v' ? 0.34 : 0.45, yB = y0 + 0.03;
      patch(yB, yT, () => 0.03, 0.005, trim);
      for (let i = 0; i < 3; i++) { const y = yB + (yT - yB) * (0.18 + i * 0.32); this._m(new THREE.SphereGeometry(0.02, 10, 8), bm, this.wear, 0, y, rAt(y) * k + 0.012); }
    }
    if (o.scarf) {
      const s = this._m(G.scarf, wearMat(o.scarf, 'scarf'), this.wear, 0, 0.5, 0.01); s.rotation.x = Math.PI / 2; s.scale.set(1, 0.92, 0.9);
      const tm = wearMat(o.scarf, 'tail');
      const tl = this._m(new THREE.BoxGeometry(0.14, 0.32, 0.05), tm, this.wear, 0.09, 0.32, 0.215); tl.rotation.set(-0.14, 0, -0.08);
      const t2 = this._m(new THREE.BoxGeometry(0.13, 0.2, 0.05), tm, this.wear, -0.02, 0.38, 0.2); t2.rotation.set(-0.16, 0, 0.2);
      for (let i = 0; i < 5; i++) { const f = this._m(new THREE.CylinderGeometry(0.008, 0.008, 0.07, 5), wearMat(o.scarf, 'trim'), this.wear, 0.045 + i * 0.027, 0.135, 0.243); f.rotation.x = -0.14; }
    }
    if (o.bag) {
      const h = new THREE.Group(); h.position.y = 0.3; h.rotation.z = -0.9; this.wear.add(h);
      const st = this._m(G.strap, wearMat(o.bag, 'trim'), h); st.rotation.x = Math.PI / 2; st.scale.set(1, 0.86, 1);
      const bg = new THREE.Group(); bg.position.set(0.25, 0.08, 0.07); bg.rotation.y = -0.35; this.wear.add(bg);
      const bs = (o.bag.fit || {}).bag, body = this._m(bs ? new THREE.SphereGeometry(0.5, 24, 18) : new THREE.BoxGeometry(0.26, 0.24, 0.1, 4, 4, 2), wearMat(o.bag, 'bag'), bg); if (bs) { body.scale.set(0.3, 0.27, 0.22); body.rotation.y = -Math.PI / 2; }
      const pa = body.geometry.attributes.position; if (!bs) for (let i = 0; i < pa.count; i++) { const y = pa.getY(i), k = 1 - Math.max(0, y) * 1.1; pa.setX(i, pa.getX(i) * (y < 0 ? 1 - y * y * 4 : k)); } body.geometry.computeVertexNormals();
      if (bs === 'pouch') { const mm = wearMat(o.bag, 'trim'); mm.side = THREE.DoubleSide; this._m(new THREE.CylinderGeometry(0.085, 0.045, 0.07, 14, 1, true), mm, bg, 0, 0.145, 0); const cd = this._m(new THREE.TorusGeometry(0.05, 0.008, 6, 16), std(o.bag.cordC || '#B5352B'), bg, 0, 0.115, 0); cd.rotation.x = Math.PI / 2; }
      const top2 = this._m(new THREE.TorusGeometry(0.1, 0.012, 6, 20), wearMat(o.bag, 'trim'), bg, 0, 0.12, 0); top2.rotation.x = Math.PI / 2; top2.scale.set(1.05, 0.42, 1); if (bs) top2.visible = false;
    }
    if (o.hat) {
      const hg = new THREE.Group(); hg.rotation.x = -0.2; hg.position.y = 0.02; this.hatG.add(hg);
      const hs = (o.hat.fit || {}).hat || 'beanie';   // 모자 모양: beanie · bucket · pixie
      const hf = o.hat.fit || {};
      if (hs === 'bala') {   // 바라클라바: 머리·귀·목을 감싸고 얼굴만 열림
        hg.rotation.x = 0; hg.position.y = 0; const hm = wearMat(o.hat, 'hat'); hm.side = THREE.DoubleSide;
        this._m(new THREE.SphereGeometry(0.337, 30, 12, 0, Math.PI * 2, 0, Math.PI * 0.36), hm, hg);
        this._m(new THREE.SphereGeometry(0.337, 30, 14, Math.PI / 2 + 0.62, Math.PI * 2 - 1.24, Math.PI * 0.36, Math.PI * 0.46), hm, hg);
        if (o.hat.ring) { const fr = this._m(new THREE.TorusGeometry(0.2, 0.034, 10, 28), wearMat(o.hat, 'brim'), hg, 0, -0.035, 0.245); fr.scale.set(1, 1.08, 0.7); }
        const nk = wearMat(o.hat, 'hat'); nk.side = THREE.DoubleSide; this._m(new THREE.CylinderGeometry(0.2, 0.235, 0.2, 24, 1, true), nk, hg, 0, -0.33, 0);
        if (hf.tails) for (const sx of [-1, 1]) { const t = this._m(new THREE.BoxGeometry(0.13, 0.5, 0.045), wearMat(o.hat, 'tail'), hg, sx * 0.12, -0.6, 0.325); t.rotation.set(0.1, 0, sx * 0.05); }
      } else {
      this._m(G.beanie, wearMat(o.hat, 'hat'), hg);
      if (hs === 'bucket') { const m = wearMat(o.hat, 'brim'); m.side = THREE.DoubleSide; this._m(new THREE.CylinderGeometry(0.325, 0.5, 0.13, 30, 1, true), m, hg, 0, -0.045, 0); }
      else { const br = this._m(G.brim, wearMat(o.hat, 'brim'), hg); br.rotation.x = Math.PI / 2; }
      if (hs === 'pixie') { const c = this._m(new THREE.ConeGeometry(0.22, 0.46, 22), wearMat(o.hat, 'hat'), hg, 0, 0.4, -0.06); c.rotation.x = -0.4; const pp = this._m(G.ball, wearMat(o.hat, 'pom'), hg, 0, 0.6, -0.16); pp.scale.setScalar(0.065); }
      else if (!o.hat.noPom) { const pp = this._m(G.ball, wearMat(o.hat, 'pom'), hg, 0, 0.35, 0); pp.scale.setScalar(0.1); }
      if (hf.strap) {   // 보넷: 귀 옆에서 내려와 턱 아래에서 묶는 끈
        const sm = wearMat(o.hat, 'trim'), line = (a, b) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), m = this._m(new THREE.CylinderGeometry(0.011, 0.011, A.distanceTo(B), 6), sm, this.hatG); m.position.copy(A).add(B).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); };
        const C = [0, -0.315, 0.17]; for (const sx of [-1, 1]) { { const fl = this._m(G.ball, wearMat(o.hat, 'hat'), this.hatG, sx * 0.292, -0.13, 0.02); fl.scale.set(0.022, 0.1, 0.1); } line([sx * 0.275, -0.12, 0.06], C); line(C, [sx * 0.07, -0.43, 0.2]); const lp = this._m(new THREE.TorusGeometry(0.03, 0.009, 6, 12), sm, this.hatG, sx * 0.04, -0.325, 0.185); lp.rotation.z = sx * 0.5; }
        const kn = this._m(G.ball, sm, this.hatG, ...C); kn.scale.setScalar(0.018);
      }
      }
    }
    if (o.legs) for (const lg of [this.legL, this.legR]) {   // 레그워머: 무릎 아래에서 발목까지
      const m = wearMat(o.legs, 'bag'); m.side = THREE.DoubleSide; const w = this._m(new THREE.CylinderGeometry(0.097, 0.108, 0.2, 20, 1, true), m, lg, 0, -0.215, 0); this.xtra.push(w);
      for (const y of [-0.115, -0.315]) { const r = this._m(new THREE.TorusGeometry(y > -0.2 ? 0.095 : 0.106, 0.018, 8, 20), wearMat(o.legs, 'rib'), lg, 0, y, 0); r.rotation.x = Math.PI / 2; this.xtra.push(r); }
    }
    if (o.prop) {   // 입히지 않는 작품: 옆 탁자 위에 올려 둔다
      const g = new THREE.Group(); g.position.set(0.62, 0, 0.1); this.root.add(g); this.xtra.push(g); const wd = std('#C9A77C', { roughness: 0.7 });
      this._m(new THREE.CylinderGeometry(0.3, 0.3, 0.035, 28), wd, g, 0, 0.5, 0); this._m(new THREE.CylinderGeometry(0.035, 0.05, 0.5, 12), wd, g, 0, 0.25, 0); this._m(new THREE.CylinderGeometry(0.17, 0.19, 0.03, 20), wd, g, 0, 0.015, 0);
      const ar = o.prop.ar || 1, H = ar >= 1 ? 0.46 / ar : 0.46, Wd = H * ar, tx = new THREE.TextureLoader().load(o.prop.cut); tx.colorSpace = THREE.SRGBColorSpace;
      const pl = this._m(new THREE.PlaneGeometry(Wd, H), new THREE.MeshBasicMaterial({ map: tx, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, toneMapped: false }), g, 0, 0.518 + H / 2, 0); pl.castShadow = false;
    }
    if (this.bun) this.bun.visible = !o.hat;
    this.swatch.material = wearMat(top, 'swatch'); this.swatch.material.side = THREE.DoubleSide; this.lapBall.material = yarnBallMat(base.c1);
  }
  restyle(look) { Object.assign(this.look, look); this.group.remove(this.root); this.root = new THREE.Group(); this.group.add(this.root); this.bun = null; this._body(); this.setOutfit(this.outfit); }
  setName(name, tag) {
    if (this.label) this.group.remove(this.label);
    this.label = makeLabel(name, tag === 'me' ? { bg: '#3E6B48', fg: '#fff' } : tag === 'author' ? { bg: '#22362A', fg: '#fff' } : tag === 'real' ? { bg: '#B8432F', fg: '#fff' } : {});
    this.label.position.y = 1.86; this.group.add(this.label); this.name = name;
  }
  // 자리에 앉아 영상으로 함께 뜨는 이웃 — 마을에서 건 말을 못 본다는 것을 말 거는 쪽이 알 수 있게(2026-12-10 대표)
  setBusy(text) { text = text || ''; if ((this.busyText || '') === text) return; this.busyText = text; if (this.busy) { this.group.remove(this.busy); this.busy.material.map.dispose(); this.busy = null; } if (text) { this.busy = makeLabel(text, { bg: '#22362A', fg: '#fff', h: 0.22 }); this.busy.position.y = 2.14; this.group.add(this.busy); } }
  say(text, sec = 4.5) {
    if (this.bubble) { this.group.remove(this.bubble); this.bubble.material.map.dispose(); }
    this.bubble = makeBubble(text); this.bubble.position.y = this.busy ? 2.4 : 2.06; this.group.add(this.bubble); this.bubbleT = sec;
  }
  wave() { this.waveT = 1.6; }
  update(dt) {
    this.t += dt; const c = this.cur, t = this.t; let tg;
    this.blink = (this.blink ?? 2 + Math.random() * 3) - dt; if (this.blink < -0.12) this.blink = 2.5 + Math.random() * 3.5; const ey = this.blink < 0 ? 0.15 : 1.3; for (const e of this.eyes) e.scale.y = ey;
    const sitting = this.mode === 'sit' || this.mode === 'knit';
    if (this.mode === 'walk') { this.ph += dt * Math.max(1.2, this.speed) * 5.2; const s = Math.sin(this.ph); tg = { ll: s * 0.75, lr: -s * 0.75, alx: -s * 0.55, arx: s * 0.55, alz: -0.18, arz: 0.18, y: Math.abs(s) * 0.035 }; }
    else if (this.mode === 'knit') tg = { ll: -1.45, lr: -1.45, alx: -1.02 + Math.sin(t * 8) * 0.05, arx: -1.02 + Math.cos(t * 8) * 0.07, alz: 0.38, arz: -0.38, y: 0 };
    else if (this.mode === 'sit') tg = { ll: -1.45, lr: -1.45, alx: -0.3, arx: -0.3, alz: -0.1, arz: 0.1, y: 0 };
    else tg = { ll: 0, lr: 0, alx: Math.sin(t * 1.6) * 0.04, arx: -Math.sin(t * 1.6) * 0.04, alz: -0.18, arz: 0.18, y: Math.sin(t * 1.8) * 0.006 };
    if (this.waveT > 0) { this.waveT -= dt; tg.arx = 0; tg.arz = 2.55 + Math.sin(t * 13) * 0.32; }
    const k = 1 - Math.exp(-dt * 14); for (const key in tg) c[key] += (tg[key] - c[key]) * k;
    this.legL.rotation.x = c.ll; this.legR.rotation.x = c.lr;
    this.armL.rotation.set(c.alx, 0, c.alz); this.armR.rotation.set(c.arx, 0, c.arz);
    this.root.position.y = c.y; this.knitG.visible = this.mode === 'knit';
    if (this.mode === 'knit') { this.nd1.rotation.z = 0.75 + Math.sin(t * 8) * 0.12; this.nd2.rotation.z = -0.75 - Math.cos(t * 8) * 0.12; }
    this.head.rotation.z = sitting ? Math.sin(t * 0.9) * 0.04 : 0; this.head.rotation.x = this.mode === 'knit' ? 0.16 : 0;
    if (this.bubble) { this.bubbleT -= dt; if (this.bubbleT < 0.3) this.bubble.material.opacity = Math.max(0, this.bubbleT / 0.3); if (this.bubbleT <= 0) { this.group.remove(this.bubble); this.bubble = null; } }
  }
}
