// 캐릭터: 큰 머리의 작은 사람. 옷·모자·목도리·가방은 뜨개 무늬(작품)로 입힌다
import * as THREE from 'three';
import { wearMat, makeLabel, makeBubble, yarnBallMat, tone } from './knit.js';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.82, ...o });
const G = {}, BK = 1.12, BY = 1.2;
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
    this.group = new THREE.Group(); this.root = new THREE.Group(); this.group.add(this.root);
    this.cur = { ll: 0, lr: 0, alx: 0, arx: 0, alz: -0.18, arz: 0.18, y: 0 };
    this._body(); this.setOutfit(look.outfit || {});
    if (look.name) this.setName(look.name, look.tag);
  }
  _m(geom, mat, parent, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geom, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; }
  _body() {
    const L = this.look, skin = std(L.skin || '#FBE3D0', { roughness: 0.7 }), hair = std(L.hair || '#5B4636', { roughness: 0.9 });
    const pants = std(L.pants || '#5F6B7A'), shoe = std(L.shoes || '#F3F1EA');
    this.legL = new THREE.Group(); this.legR = new THREE.Group();
    for (const [lg, sx] of [[this.legL, -1], [this.legR, 1]]) {
      lg.position.set(sx * 0.1, 0.42, 0); this.root.add(lg);
      this._m(G.leg, pants, lg, 0, -0.185, 0);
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
    if (st === 'long') { const b = this._m(G.hairBack, hair, this.hairG, 0, -0.02, 0); b.scale.set(1.02, 1.55, 1.04); }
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
    const PLAIN = { tex: { pattern: 'plain', c1: '#F7F3EA' } };
    const top = o.top || PLAIN, base = top.tex, vest = top.type === 'vest';
    const ribMat = wearMat(top, 'rib'), sleeveMat = vest ? wearMat(PLAIN, 'sleeve') : wearMat(top, 'sleeve');
    this.torsoMesh.material = wearMat(top, 'body'); this.hem.material = ribMat; this.collar.material = ribMat;
    this.sleeves.forEach(s => s.material = sleeveMat); this.cuffs.forEach(c => c.material = vest ? sleeveMat : ribMat);
    if (top.type === 'cardigan' && !top.photo) {
      const pm = std(tone(base.c1, -0.12), { roughness: 0.95 }), bm = std(base.c2 || '#F3F1EA', { roughness: 0.35 });
      const pl = this._m(new THREE.BoxGeometry(0.055, 0.42, 0.02), pm, this.wear, 0, 0.24, 0.222); pl.rotation.x = -0.2;
      [[0.1, 0.248], [0.22, 0.228], [0.34, 0.2]].forEach(([y, z]) => this._m(new THREE.SphereGeometry(0.02, 10, 8), bm, this.wear, 0, y, z));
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
      const body = this._m(new THREE.BoxGeometry(0.26, 0.24, 0.1, 4, 4, 2), wearMat(o.bag, 'bag'), bg);
      const pa = body.geometry.attributes.position; for (let i = 0; i < pa.count; i++) { const y = pa.getY(i), k = 1 - Math.max(0, y) * 1.1; pa.setX(i, pa.getX(i) * (y < 0 ? 1 - y * y * 4 : k)); } body.geometry.computeVertexNormals();
      const top2 = this._m(new THREE.TorusGeometry(0.1, 0.012, 6, 20), wearMat(o.bag, 'trim'), bg, 0, 0.12, 0); top2.rotation.x = Math.PI / 2; top2.scale.set(1.05, 0.42, 1);
    }
    if (o.hat) {
      const hg = new THREE.Group(); hg.rotation.x = -0.2; hg.position.y = 0.02; this.hatG.add(hg);
      this._m(G.beanie, wearMat(o.hat, 'hat'), hg);
      const br = this._m(G.brim, wearMat(o.hat, 'brim'), hg); br.rotation.x = Math.PI / 2;
      if (!o.hat.noPom) { const pp = this._m(G.ball, wearMat(o.hat, 'pom'), hg, 0, 0.35, 0); pp.scale.setScalar(0.1); }
    }
    if (this.bun) this.bun.visible = !o.hat;
    this.swatch.material = wearMat(top, 'swatch'); this.swatch.material.side = THREE.DoubleSide; this.lapBall.material = yarnBallMat(base.c1);
  }
  restyle(look) { Object.assign(this.look, look); this.group.remove(this.root); this.root = new THREE.Group(); this.group.add(this.root); this.bun = null; this._body(); this.setOutfit(this.outfit); }
  setName(name, tag) {
    if (this.label) this.group.remove(this.label);
    this.label = makeLabel(name, tag === 'me' ? { bg: '#3E6B48', fg: '#fff' } : tag === 'author' ? { bg: '#22362A', fg: '#fff' } : {});
    this.label.position.y = 1.86; this.group.add(this.label); this.name = name;
  }
  say(text, sec = 4.5) {
    if (this.bubble) { this.group.remove(this.bubble); this.bubble.material.map.dispose(); }
    this.bubble = makeBubble(text); this.bubble.position.y = 2.06; this.group.add(this.bubble); this.bubbleT = sec;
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
