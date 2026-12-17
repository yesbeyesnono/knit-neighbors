// 도시: 광장 · 건물 · 실내(공방·실 가게·카페) · 런웨이 · 꾸밈
import * as THREE from 'three';
import { knitTexture, basaltTexture, thatchTexture, knitMat, yarnBallMat, paveTexture, grassTexture, woodTexture, stripeTexture, signTexture, coverTexture, makeLabel, tone } from './knit.js';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.88, ...o });
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

export function buildWorld(scene, DATA) {
  const W = { colliders: [], boxes: [], zones: [], seats: [], picks: [], interiors: {}, lamps: [], update: [], places: [], houses: [], streets: [], ringTrees: [], allTrees: [], fades: [] };   // fades: 나와 카메라 사이에 끼면 비쳐 보이게 할 것(나무·가로등·큰 트리)
  const add = (geom, mat, parent, x = 0, y = 0, z = 0, cast = true) => { const m = new THREE.Mesh(geom, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m; };
  // 산타 마을에서 감출 것(2026-12-13 [이정표 #1-3] — 트리 · 내 집 · 런웨이만 남김): 이 사이에 만든 것에 표시
  W.xGone = []; const xsnap = () => [W.colliders.length, W.boxes.length, W.zones.length, W.places.length, scene.children.length];
  const xgone = (s, keep) => { for (let i = s[0]; i < W.colliders.length; i++) W.colliders[i].noX = 1; for (let i = s[1]; i < W.boxes.length; i++) W.boxes[i].noX = 1; for (let i = s[2]; i < W.zones.length; i++) W.zones[i].noX = 1; for (let i = s[3]; i < W.places.length; i++) W.places[i].noX = 1; if (!keep) for (let i = s[4]; i < scene.children.length; i++) W.xGone.push(scene.children[i]); };
  W.windowMat = std('#DCEFF6', { roughness: 0.25, emissive: '#FFD27A', emissiveIntensity: 0 });
  W.bulbMat = std('#FFF6DA', { emissive: '#FFD98A', emissiveIntensity: 0.15 });
  // 집의 모습을 지역에 따라 바꾼다(제주: 현무암 벽 + 초가 지붕)
  const TH = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), thatchMat = std('#fff', { map: thatchTexture(), roughness: 1 });
  W.basalt = basaltTexture(); W.basalt.repeat.set(3, 1); const bt2 = basaltTexture(); bt2.repeat.set(3, 2); W.basaltMat = std('#fff', { map: bt2, roughness: 1 });
  W.hedge = grassTexture(); W.hedge.repeat.set(3, 1);
  const reg = (wall, roof, w, d, h, g, y0 = 0) => { const th = add(TH, thatchMat, g, 0, h + y0, 0); th.scale.set(w / 2 + 0.7, Math.min(2.7, w * 0.3), d / 2 + 0.8); th.visible = false; W.houses.push({ wall, roof, thatch: th, mat0: wall.material, rmat0: roof.material }); };
  const STS = DATA.streets.map(s => s.deg * Math.PI / 180);
  const TENT_A = 199.5 * Math.PI / 180;   // 천막 카페 거리(산타 마을) — 이 길 위에는 집·나무를 세우지 않는다
  const nearSt = (a, th) => STS.some(s => Math.abs(Math.atan2(Math.sin(a - s), Math.cos(a - s))) < th) || Math.abs(Math.atan2(Math.sin(a - TENT_A), Math.cos(a - TENT_A))) < Math.max(th, 0.95);
  const inCorrS = (x, z, lat) => STS.some(s => { const sv = x * Math.sin(s) + z * Math.cos(s), l = x * Math.cos(s) - z * Math.sin(s); return sv > 15 && Math.abs(l) < lat; });
  const inCorr = (x, z, lat) => inCorrS(x, z, lat) || (() => { const r = Math.hypot(x, z), d = (Math.atan2(x, z) * 180 / Math.PI + 360) % 360; return d > 146 && d < 253 && (r > 36 || d < 159 || d > 241); })();

  // ---------- 땅 · 광장
  const grass = grassTexture(); grass.repeat.set(40, 40);
  const ground = add(new THREE.CircleGeometry(120, 72), std('#BCD9A4', { map: grass, roughness: 1 }), scene, 0, 0, 0, false); ground.rotation.x = -Math.PI / 2; W.ground = ground; W.hills = [];
  W.sea = add(new THREE.RingGeometry(100, 420, 72), std('#58B4DA', { roughness: 0.22 }), scene, 0, 0.05, 0, false); W.sea.rotation.x = -Math.PI / 2; W.sea.visible = false;
  const pave = paveTexture(); pave.repeat.set(14, 14);
  const plaza = add(new THREE.CircleGeometry(21.5, 72), std('#fff', { map: pave, roughness: 0.95 }), scene, 0, 0.02, 0, false); plaza.rotation.x = -Math.PI / 2; W.plaza = plaza;
  const ring = add(new THREE.RingGeometry(21.5, 22.4, 72), std('#D8CDB6'), scene, 0, 0.025, 0, false); ring.rotation.x = -Math.PI / 2;
  const inner = add(new THREE.RingGeometry(6.2, 6.7, 64), std('#C98F7B', { roughness: 1 }), scene, 0, 0.03, 0, false); inner.rotation.x = -Math.PI / 2;

  // ---------- 가운데: 큰 실타래 분수
  {
    const g = new THREE.Group(); scene.add(g); W.fountain = g;
    add(new THREE.CylinderGeometry(4.3, 4.6, 0.55, 48), std('#E9E1D0'), g, 0, 0.275, 0);
    const water = add(new THREE.CylinderGeometry(3.9, 3.9, 0.12, 48), std('#9FD4E3', { roughness: 0.15, transparent: true, opacity: 0.85 }), g, 0, 0.53, 0, false);
    add(new THREE.CylinderGeometry(1.5, 1.9, 0.9, 32), std('#DDD3BE'), g, 0, 0.9, 0);
    const ball = add(new THREE.SphereGeometry(2.1, 48, 36), yarnBallMat('#C98F7B'), g, 0, 3.2, 0); ball.material = ball.material.clone(); ball.material.map = ball.material.map.clone(); ball.material.map.repeat.set(3, 2); ball.material.map.needsUpdate = true;
    const nm = std('#EBD9B4', { roughness: 0.35 });
    for (const s of [-1, 1]) { const n = add(new THREE.CylinderGeometry(0.09, 0.09, 7.4, 12), nm, g, 0, 3.6, 0); n.rotation.set(0.25 * s, 0, s * 0.85); add(new THREE.SphereGeometry(0.2, 14, 10), std('#3E6B48'), g, -s * 2.78, 3.6 + 2.45, 0.9 * s * -1); }
    W.update.push(t => { ball.rotation.y = t * 0.12; water.position.y = 0.53 + Math.sin(t * 2) * 0.01; });
    W.colliders.push({ x: 0, z: 0, r: 4.9 });
  }

  // ---------- 건물
  function building(def) {
    const { name, sub, x, z, w = 10, d = 7.5, h = 4.4, wall, roof, awn = ['#3E6B48', '#F3F1EA'], sign = '#22362A' } = def;
    const g = new THREE.Group(); g.position.set(x, 0, z); const rot = Math.atan2(-x, -z); g.rotation.y = rot; scene.add(g);
    add(box(w + 0.3, 0.45, d + 0.3), std(tone(wall, -0.18)), g, 0, 0.225, 0);
    const wl = add(box(w, h, d), std(wall), g, 0, h / 2 + 0.2, 0);
    const rh = 2.6, sh = new THREE.Shape(); sh.moveTo(-w / 2 - 0.6, 0); sh.lineTo(w / 2 + 0.6, 0); sh.lineTo(0, rh); sh.closePath();
    const rg = new THREE.ExtrudeGeometry(sh, { depth: d + 1.1, bevelEnabled: false }); rg.translate(0, 0, -(d + 1.1) / 2);
    const rf = add(rg, std(roof, { roughness: 0.8 }), g, 0, h + 0.2, 0); reg(wl, rf, w, d, h, g, 0.2);
    add(box(0.9, 1.6, 0.9), std(tone(wall, -0.1)), g, w * 0.3, h + 1.9, -d * 0.2);
    const fz = d / 2;
    add(box(1.9, 2.75, 0.14), std('#fff'), g, 0, 1.6, fz + 0.01);
    add(box(1.6, 2.5, 0.16), std('#8A6B45', { roughness: 0.6 }), g, 0, 1.5, fz + 0.03);
    add(box(0.9, 0.9, 0.18), W.windowMat, g, 0, 2.0, fz + 0.04, false);
    add(new THREE.SphereGeometry(0.07, 10, 8), std('#E7C873', { roughness: 0.3, metalness: 0.4 }), g, 0.55, 1.35, fz + 0.14);
    for (const sx of [-1, 1]) {
      const wx = sx * w * 0.31;
      add(box(2.3, 2.0, 0.12), std('#fff'), g, wx, 2.3, fz + 0.01);
      add(box(2.0, 1.7, 0.16), W.windowMat, g, wx, 2.3, fz + 0.02, false);
      add(box(0.08, 1.7, 0.2), std('#fff'), g, wx, 2.3, fz + 0.03, false); add(box(2.0, 0.08, 0.2), std('#fff'), g, wx, 2.3, fz + 0.03, false);
      add(box(2.3, 0.3, 0.45), std('#9C7A52'), g, wx, 1.2, fz + 0.2);
      for (let i = 0; i < 5; i++) add(new THREE.SphereGeometry(0.16, 10, 8), std(['#F2A7B5', '#F6D07A', '#fff', '#F2A7B5', '#C8A7E0'][i]), g, wx - 0.85 + i * 0.42, 1.45, fz + 0.22);
    }
    const st = stripeTexture(awn[0], awn[1]); st.repeat.set(2, 1);
    const aw = add(box(w * 0.94, 0.1, 1.7), std('#fff', { map: st, roughness: 0.9 }), g, 0, 3.75, fz + 0.75); aw.rotation.x = 0.3;
    const sg = add(new THREE.PlaneGeometry(w * 0.6, w * 0.6 * 220 / 768), new THREE.MeshStandardMaterial({ map: signTexture(name, sub, sign), roughness: 0.7 }), g, 0, h + 1.15, (d + 1.1) / 2 + 0.03, false);
    add(box(w * 0.6 + 0.2, w * 0.6 * 220 / 768 + 0.2, 0.08), std('#fff'), g, 0, h + 1.15, (d + 1.1) / 2 - 0.02);
    const dir = new THREE.Vector3(Math.sin(rot), 0, Math.cos(rot));
    W.boxes.push({ x, z, rot, hw: w / 2 + 0.3, hd: d / 2 + 0.3 });
    const door = { x: x + dir.x * (d / 2 + 1.9), z: z + dir.z * (d / 2 + 1.9) };
    if (def.live) { const lb = makeLabel(def.live, { bg: '#3E6B48', fg: '#fff', h: 0.62 }); lb.position.set(0, h + rh + 1.25, 0); g.add(lb); W.update.push(t => { lb.position.y = h + rh + 1.25 + Math.sin(t * 2) * 0.08; }); }
    W.zones.push({ id: def.id, x: door.x, z: door.z, r: 2.6, label: def.action, area: 'city' });
    W.places.push({ id: def.id, name, sub: def.desc, x: door.x + dir.x * 1.5, z: door.z + dir.z * 1.5, face: rot + Math.PI });
    return { g, door, dir, rot, sign: sg, def };
  }
  const B = {}, xs1 = xsnap();
  for (const def of DATA.buildings) B[def.id] = building(def);

  // 뒤쪽 동네 집들(멀리 보이는 도시)
  const pastel = ['#F6E3C5', '#F3D4CF', '#DCE8F0', '#E3DDF0', '#DDEBD3', '#FBE9B8'], roofs = ['#C98F7B', '#7FA58C', '#8E9CC0', '#D9A75C', '#B58BB0'];
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * Math.PI * 2 + 0.12, r = 44 + (i % 3) * 7, x = Math.sin(a) * r, z = Math.cos(a) * r, w = 5 + (i % 4), h = 3.4 + (i % 3) * 1.3, d = 5.5;
    if (nearSt(a, 0.36)) continue;
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.atan2(-x, -z); scene.add(g);
    const wl = add(box(w, h, d), std(pastel[i % pastel.length]), g, 0, h / 2, 0);
    const sh = new THREE.Shape(); sh.moveTo(-w / 2 - 0.4, 0); sh.lineTo(w / 2 + 0.4, 0); sh.lineTo(0, 2); sh.closePath();
    const rg = new THREE.ExtrudeGeometry(sh, { depth: d + 0.8, bevelEnabled: false }); rg.translate(0, 0, -(d + 0.8) / 2); const rf = add(rg, std(roofs[i % roofs.length]), g, 0, h, 0); reg(wl, rf, w, d, h, g);
    add(box(1.1, 1.9, 0.1), std('#8A6B45'), g, 0, 0.95, d / 2 + 0.02, false);
    for (const sx of [-1, 1]) add(box(1.1, 1.1, 0.1), W.windowMat, g, sx * w * 0.28, h * 0.62, d / 2 + 0.02, false);
  }
  xgone(xs1);
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, m = add(new THREE.SphereGeometry(30, 24, 16), std(i % 2 ? '#A9CF9A' : '#B7D9A6', { roughness: 1 }), scene, Math.sin(a) * 105, -14, Math.cos(a) * 105, false); m.scale.set(1.6, 0.55, 1); W.hills.push(m); }

  // ---------- 나무(털실 방울 나무) · 가로등 · 벤치 · 깃발 줄
  const treeCols = ['#8FBF8A', '#7FB08A', '#A7CF8F', '#F2B8C6', '#F6D58A'];
  function tree(x, z, s = 1, ci = 0) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); scene.add(g);
    add(new THREE.CylinderGeometry(0.16, 0.22, 1.6, 10), std('#9C7A52'), g, 0, 0.8, 0);
    const m = yarnBallMat(treeCols[ci % treeCols.length]);
    add(new THREE.SphereGeometry(1.15, 20, 16), m, g, 0, 2.3, 0); add(new THREE.SphereGeometry(0.8, 18, 14), m, g, 0.75, 1.9, 0.2); add(new THREE.SphereGeometry(0.7, 18, 14), m, g, -0.7, 2.0, -0.2);
    W.allTrees.push(g); W.fades.push({ g, x, z, r: 1.5 * s, h: 3.6 * s }); W.colliders.push({ x, z, r: 0.5 * s }); return g;
  }
  const xs2 = xsnap();
  const doorAngles = DATA.buildings.map(b => Math.atan2(b.x, b.z));
  for (let i = 0; i < 30; i++) {
    const a = i / 30 * Math.PI * 2 + 0.1; if (doorAngles.some(d => Math.abs(Math.atan2(Math.sin(a - d), Math.cos(a - d))) < 0.33)) continue;
    if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.3) continue;   // 런웨이 쪽
    if (nearSt(a, 0.2)) continue;
    W.ringTrees.push(tree(Math.sin(a) * 24.5, Math.cos(a) * 24.5, 1 + (i % 3) * 0.18, i));
  }
  for (let i = 0; i < 40; i++) { const a = i * 2.4, r = 33 + (i % 5) * 2.6; if (inCorr(Math.sin(a) * r, Math.cos(a) * r, 12.5)) continue; tree(Math.sin(a) * r, Math.cos(a) * r, 1.1 + (i % 4) * 0.2, i + 2); }

  xgone(xs2, true);
  const lampPos = [];
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2 + Math.PI / 8, x = Math.sin(a) * 13, z = Math.cos(a) * 13; lampPos.push([x, z]);
    const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
    add(new THREE.CylinderGeometry(0.09, 0.13, 3.6, 10), std('#3D4A40', { roughness: 0.5 }), g, 0, 1.8, 0);
    add(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 12), std('#3D4A40'), g, 0, 0.06, 0);
    add(new THREE.SphereGeometry(0.34, 16, 12), W.bulbMat, g, 0, 3.8, 0, false);
    add(new THREE.ConeGeometry(0.42, 0.26, 12), std('#3D4A40'), g, 0, 4.16, 0);
    W.colliders.push({ x, z, r: 0.3 }); W.fades.push({ g, x, z, r: 0.55, h: 4.4 });
    if (i % 2 === 0) { const pl = new THREE.PointLight('#FFD08A', 0, 22, 1.6); pl.position.set(x, 3.7, z); scene.add(pl); W.lamps.push(pl); }
  }
  // 깃발 줄
  {
    const pos = [], col = [], cols = ['#C98F7B', '#F6D58A', '#8FBF8A', '#B9A7C9', '#F3F1EA', '#3E6B48'].map(c => new THREE.Color(c));
    const lp = []; let fi = 0;
    for (let i = 0; i < 7; i++) {   // 마지막 줄(런웨이 앞)은 달지 않는다 — 간판을 가림(2026-12-13 대표)
      const [x0, z0] = lampPos[i], [x1, z1] = lampPos[(i + 1) % 8];
      for (let k = 0; k <= 12; k++) {
        const u = k / 12, x = x0 + (x1 - x0) * u, z = z0 + (z1 - z0) * u, y = 3.7 - Math.sin(u * Math.PI) * 0.75; lp.push(x, y, z);
        if (k > 0 && k < 12) { const dx = (x1 - x0) / 12 * 0.34, dz = (z1 - z0) / 12 * 0.34, c = cols[fi++ % cols.length]; pos.push(x - dx, y, z - dz, x + dx, y, z + dz, x, y - 0.5, z); for (let q = 0; q < 3; q++) col.push(c.r, c.g, c.b); }
      }
    }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); bg.computeVertexNormals();
    scene.add(new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 })));
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); scene.add(new THREE.Line(lg, new THREE.LineBasicMaterial({ color: '#6B5B4A' })));
  }
  // 벤치(앉을 수 있음)
  function bench(x, z, rot) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g);
    const wm = std('#C9A473', { roughness: 0.7 });
    add(box(2.2, 0.12, 0.6), wm, g, 0, 0.46, 0); add(box(2.2, 0.55, 0.1), wm, g, 0, 0.85, -0.28);
    for (const sx of [-1, 1]) add(box(0.12, 0.46, 0.55), std('#3D4A40'), g, sx * 0.95, 0.23, 0);
    W.boxes.push({ x, z, rot, hw: 1.15, hd: 0.34 });
    for (const sx of [-0.55, 0.55]) W.seats.push({ area: 'city', x: x + Math.cos(rot) * sx + Math.sin(rot) * 0.05, z: z - Math.sin(rot) * sx + Math.cos(rot) * 0.05, y: 0.06, rot, kind: 'bench', taken: null });
  }
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4; bench(Math.sin(a) * 8.6, Math.cos(a) * 8.6, a + 0); }
  // 꽃밭
  {
    const fm = [std('#F2A7B5'), std('#F6D07A'), std('#fff'), std('#C8A7E0')], gg = new THREE.SphereGeometry(0.14, 8, 6); W.flowers = new THREE.Group(); scene.add(W.flowers);
    for (let i = 0; i < 160; i++) { const a = i * 0.71, r = 22.8 + (i % 7) * 0.35; add(gg, fm[i % 4], W.flowers, Math.sin(a) * r, 0.14, Math.cos(a) * r, false); }
  }
  // 구름 · 열기구
  const clouds = [];
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group(), cm = new THREE.MeshStandardMaterial({ color: '#fff', roughness: 1, transparent: true, opacity: 0.95 });
    for (let k = 0; k < 5; k++) { const m = new THREE.Mesh(new THREE.SphereGeometry(2 + (k % 3), 14, 10), cm); m.position.set(k * 2.4 - 5, (k % 2) * 0.8, (k % 3) - 1); g.add(m); }
    g.position.set(Math.sin(i * 1.9) * 80, 30 + (i % 4) * 5, Math.cos(i * 1.9) * 80); scene.add(g); clouds.push(g);
  }
  const balloon = new THREE.Group(); scene.add(balloon); W.balloon = balloon; W.clouds = clouds;
  { const bm = knitMat({ pattern: 'stripe', c1: '#C98F7B', c2: '#F3F1EA' }, 10, 5); const b = new THREE.Mesh(new THREE.SphereGeometry(4, 32, 24), bm); b.scale.set(1, 1.15, 1); balloon.add(b);
    const bk = new THREE.Mesh(box(1.4, 1.1, 1.4), std('#B08A5A')); bk.position.y = -6.4; balloon.add(bk);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.6, 5), std('#6B5B4A')); r.position.set(sx * 0.9, -4.9, sz * 0.9); r.rotation.set(sz * 0.2, 0, -sx * 0.2); balloon.add(r); } }
  W.update.push(t => { clouds.forEach((c, i) => { c.position.x += 0.004 * (1 + i % 3); if (c.position.x > 110) c.position.x = -110; }); balloon.position.set(Math.sin(t * 0.05) * 46, 24 + Math.sin(t * 0.4) * 1.2, Math.cos(t * 0.05) * 46 - 10); balloon.rotation.y = t * 0.1; });

  // ---------- 런웨이 무대
  {
    const g = new THREE.Group(); g.position.set(0, 0, 29); scene.add(g);
    // 연말 갈라 런웨이(2026-12-13 대표 — 주제 '올해 내가 뜬 옷', 시안 runway_gala_v1): 와인빛 벽 · 금빛 글자 · 빛 커튼 · 레드카펫 · 전구 아치 · 움직이는 조명
    const fm = std('#1D1420', { roughness: 0.35, metalness: 0.2 }), gold = std('#E8C36A', { emissive: '#FFB93A', emissiveIntensity: 0.55, metalness: 0.7, roughness: 0.3 });
    const gA = std('#FFE9A8', { emissive: '#FFC94A', emissiveIntensity: 2.4 }), gB = std('#FFF6E0', { emissive: '#FFF0C0', emissiveIntensity: 1.2 }), gM = [gA, gB];
    add(box(11, 0.5, 5), fm, g, 0, 0.25, 0); add(box(2.6, 0.5, 11), fm, g, 0, 0.25, -7.5);
    add(box(11.1, 0.08, 0.1), gold, g, 0, 0.5, -2.5, false); for (const sx of [-1, 1]) add(box(0.08, 0.08, 10.6), gold, g, sx * 1.3, 0.5, -7.7, false);
    add(box(2.0, 0.02, 10.6), std('#B3121F', { roughness: 1 }), g, 0, 0.51, -7.4, false); for (const sx of [-1, 1]) add(box(0.09, 0.022, 10.6), gold, g, sx * 0.86, 0.512, -7.4, false);
    add(box(4.2, 0.02, 3.4), std('#B3121F', { roughness: 1 }), g, 0, 0.51, -0.6, false);
    add(box(11, 5.8, 0.4), std('#4A0E1C', { roughness: 0.8 }), g, 0, 3.4, 2.3);
    for (const y of [0.62, 6.2]) add(box(11.2, 0.16, 0.5), gold, g, 0, y, 2.3, false); for (const sx of [-1, 1]) add(box(0.16, 5.7, 0.5), gold, g, sx * 5.5, 3.4, 2.3, false);
    { const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 440; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const draw = () => { const c = cv.getContext('2d'), w = 1024, h = 440; const bg = c.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#6A1226'); bg.addColorStop(1, '#2A0710'); c.fillStyle = bg; c.fillRect(0, 0, w, h);
        const gg = c.createLinearGradient(0, 0, 0, h); gg.addColorStop(0, '#FFF3C4'); gg.addColorStop(0.45, '#F2C75C'); gg.addColorStop(0.6, '#C8922E'); gg.addColorStop(1, '#FFE9A0');
        c.strokeStyle = gg; c.lineWidth = 7; c.strokeRect(14, 14, w - 28, h - 28); c.lineWidth = 2; c.strokeRect(28, 28, w - 56, h - 56);
        const star = (x, y, r) => { c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? r * 0.22 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); c.fill(); };
        c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = gg; c.font = '700 44px "Cinzel Decorative","Bodoni Moda",Georgia,serif'; c.fillText('YEAR-END GALA  2026', w / 2, 82);
        c.shadowColor = 'rgba(255,190,70,.9)'; c.shadowBlur = 26; c.font = '700 132px "Gowun Batang","Nanum Myeongjo",serif'; c.fillText('연말 갈라 런웨이', w / 2, 208); c.shadowBlur = 0;
        c.fillStyle = '#FFF6E0'; c.beginPath(); c.roundRect(w / 2 - 250, 300, 500, 76, 38); c.fill(); c.fillStyle = '#7A1226'; c.font = '700 46px "Gowun Batang","Nanum Myeongjo",serif'; c.fillText('올해 내가 뜬 옷', w / 2, 340); tex.needsUpdate = true; };
      draw(); try { Promise.all([document.fonts.load('700 132px "Gowun Batang"', '연말 갈라 런웨이 올해 내가 뜬 옷'), document.fonts.load('700 44px "Cinzel Decorative"', 'YEAR-END GALA 2026')]).then(draw, () => {}); } catch (e) {}
      const sgn = add(new THREE.PlaneGeometry(8.8, 8.8 * 440 / 1024), new THREE.MeshStandardMaterial({ map: tex, emissive: '#fff', emissiveMap: tex, emissiveIntensity: 0.55, roughness: 0.6 }), g, 0, 3.75, 2.08, false); sgn.rotation.y = Math.PI; }
    // 빛 커튼: 간판 둘레로 흘러내리는 금빛 전구 줄
    for (let i = 0; i <= 26; i++) { const x = -5.2 + i * 0.4, side = Math.abs(x) > 4.5; for (let k = 0; k < (side ? 13 : 3); k++) { const y = side ? 5.95 - k * 0.4 : (k < 2 ? 5.95 - k * 0.22 : 1.2 - (i % 2) * 0.24); add(new THREE.SphereGeometry(0.06, 6, 5), gM[(i + k) % 2], g, x, y, 2.06, false); } }
    for (let i = 0; i < 20; i++) for (const sx of [-1, 1]) add(new THREE.SphereGeometry(0.11, 10, 8), gM[i % 2], g, sx * 1.42, 0.58, -2.8 - i * 0.5, false);
    // 금빛 기둥과 붉은 줄(전구 아치는 뺌 — 2026-12-13 대표)
    for (const sx of [-1, 1]) for (let k = 0; k < 5; k++) { const z = -2.9 - k * 2.6 + 1.3; if (k) { add(new THREE.CylinderGeometry(0.05, 0.07, 1.0, 8), gold, g, sx * 2.05, 0.5, z, false); add(new THREE.SphereGeometry(0.1, 10, 8), gold, g, sx * 2.05, 1.05, z, false); }
      if (k && k < 4) { const rp = add(new THREE.CylinderGeometry(0.035, 0.035, 2.6, 6), std('#B3121F', { roughness: 0.9 }), g, sx * 2.05, 0.86, z - 1.3, false); rp.rotation.x = Math.PI / 2; } }
    W.update.push(t => { const k = 0.5 + 0.5 * Math.sin(t * 3.2); gA.emissiveIntensity = 1.2 + 2.2 * k; gB.emissiveIntensity = 1.2 + 2.2 * (1 - k); });
    W.stage = { x0: -1.3, x1: 1.3, z0: 16, z1: 27, back: { x0: -5.5, x1: 5.5, z0: 26.5, z1: 31.5 }, h: 0.5 };
    W.zones.push({ id: 'runway', x: 0, z: 15.0, r: 3, label: '런웨이 걷기', area: 'city' });
    W.places.push({ id: 'runway', name: '런웨이', sub: DATA.runway.sub, x: 0, z: 13.5, face: 0 });
    W.boxes.push({ x: 0, z: 31.4, rot: 0, hw: 5.7, hd: 0.5 });
  }
  W.heightAt = (x, z) => { const s = W.stage; if ((x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1) || (x > s.back.x0 && x < s.back.x1 && z > s.back.z0 && z < s.back.z1)) return s.h; return 0; };

  // ---------- 실내
  function interior(id, cx, opt) {
    const { w = 15, d = 11, wall = '#F4E9D8', floor = '#D9B98C', name } = opt, g = new THREE.Group(); g.position.set(cx, 0, 0); scene.add(g);
    const ft = woodTexture(floor); ft.repeat.set(3, 3);
    const fl = add(new THREE.PlaneGeometry(w, d), std('#fff', { map: ft, roughness: 0.75 }), g, 0, 0, 0, false); fl.rotation.x = -Math.PI / 2;
    const out = add(new THREE.PlaneGeometry(w + 60, d + 60), std('#E9DFCB', { roughness: 1 }), g, 0, -0.05, 0, false); out.rotation.x = -Math.PI / 2;
    const wm = std(wall, { roughness: 0.95 }), H = 4;
    add(box(w + 0.6, H, 0.3), wm, g, 0, H / 2, -d / 2 - 0.15); add(box(0.3, H, d), wm, g, -w / 2 - 0.15, H / 2, 0); add(box(0.3, H, d), wm, g, w / 2 + 0.15, H / 2, 0);
    add(box(w, 0.25, 0.08), std('#fff'), g, 0, 0.125, -d / 2 + 0.04, false);
    const mat = add(box(2.4, 0.04, 1.2), std('#3E6B48', { roughness: 1 }), g, 0, 0.02, d / 2 - 0.9, false);
    const pl = new THREE.PointLight('#FFE2B0', 28, 30, 1.4); pl.position.set(0, 3.6, 1); g.add(pl);
    if (opt.lamps !== false) for (const sx of [-1, 1]) { const lamp = add(new THREE.ConeGeometry(0.5, 0.5, 16, 1, true), std('#F6D58A', { side: THREE.DoubleSide, emissive: '#F6D58A', emissiveIntensity: 0.3 }), g, sx * w * 0.25, 3.3, 0, false); add(new THREE.CylinderGeometry(0.015, 0.015, 1.4, 4), std('#444'), g, sx * w * 0.25, 4.2, 0, false); }
    const I = { id, cx, g, name, light: pl, wallMat: wm, floorMat: fl.material, bounds: { x0: cx - w / 2 + 0.5, x1: cx + w / 2 - 0.5, z0: -d / 2 + 0.6, z1: d / 2 - 0.4 }, spawn: { x: cx, z: d / 2 - 1.8 }, w, d };
    W.interiors[id] = I;
    W.zones.push({ id: 'exit', x: cx, z: d / 2 - 0.8, r: 1.3, label: '거리로 나가기', area: id });
    return I;
  }
  const stool = (g, x, z, color = '#C9A473') => { add(new THREE.CylinderGeometry(0.34, 0.34, 0.1, 18), std(color, { roughness: 0.7 }), g, x, 0.47, z); add(new THREE.CylinderGeometry(0.05, 0.05, 0.44, 8), std('#6B5B4A'), g, x, 0.22, z); add(new THREE.CylinderGeometry(0.26, 0.26, 0.04, 14), std('#6B5B4A'), g, x, 0.02, z); };
  const shelf = (g, x, y, z, w, rows, ry = 0) => { const s = new THREE.Group(); s.position.set(x, y, z); s.rotation.y = ry; g.add(s); const wm = std('#C9A473', { roughness: 0.7 }); add(box(w, rows * 0.72 + 0.1, 0.08), std('#B8935F'), s, 0, rows * 0.36, -0.2); for (let r = 0; r <= rows; r++) add(box(w, 0.07, 0.5), wm, s, 0, r * 0.72, 0); for (const sx of [-1, 1]) add(box(0.07, rows * 0.72, 0.5), wm, s, sx * w / 2, rows * 0.36, 0); return s; };
  const rug = (g, x, z, r, spec) => { const m = add(new THREE.CircleGeometry(r, 40), knitMat(spec, 10, 10), g, x, 0.015, z, false); m.rotation.x = -Math.PI / 2; };

  // 공방: 큰 둥근 탁자, 작가가 여는 모임
  {
    const I = interior('studio', 300, { wall: '#F3E6D3', floor: '#D9B98C', name: DATA.studio.name });
    const g = I.g, tz = -0.6;
    rug(g, 0, tz, 4.4, { pattern: 'stripe', c1: '#DDE8D6', c2: '#F3F1EA' });
    add(new THREE.CylinderGeometry(2.0, 2.0, 0.14, 40), std('#E6C89A', { roughness: 0.55 }), g, 0, 0.86, tz);
    add(new THREE.CylinderGeometry(0.28, 0.5, 0.82, 16), std('#B8935F'), g, 0, 0.41, tz);
    ['#C98F7B', '#8FBF8A', '#F6D58A', '#B9A7C9', '#9FD4E3'].forEach((c, i) => { const m = add(new THREE.SphereGeometry(0.19, 16, 12), yarnBallMat(c), g, Math.sin(i * 1.3) * 0.9, 1.1, tz + Math.cos(i * 1.3) * 0.8); });
    add(new THREE.CylinderGeometry(0.2, 0.16, 0.3, 14), std('#fff'), g, 0, 1.08, tz);
    for (let i = 0; i < 7; i++) {
      const a = Math.PI + i / 7 * Math.PI * 2, x = Math.sin(a) * 2.95, z = tz + Math.cos(a) * 2.95; stool(g, x, z, i === 0 ? '#3E6B48' : '#C9A473');
      W.seats.push({ area: 'studio', x: 300 + x, z, y: 0.08, rot: Math.atan2(-x, tz - z), kind: 'table', idx: i, host: i === 0, taken: null });
    }
    for (let i = 0; i < 13; i++) {   // 바깥 둘레 자리(뒤쪽 선반 앞은 비움) — 작가 자리는 모두 20명
      const a = (-130 + i * 260 / 12) * Math.PI / 180, x = Math.sin(a) * 4.3, z = tz + Math.cos(a) * 4.3; stool(g, x, z, '#DDC7A4');
      W.seats.push({ area: 'studio', x: 300 + x, z, y: 0.08, rot: Math.atan2(-x, tz - z), kind: 'table', idx: 7 + i, host: false, taken: null });
    }
    W.colliders.push({ x: 300, z: tz, r: 2.2, area: 'studio' });
    const s1 = shelf(g, -4.6, 0, -5.1, 4.2, 4), s2 = shelf(g, 4.6, 0, -5.1, 4.2, 4);
    const yc = ['#C98F7B', '#F6D58A', '#8FBF8A', '#B9A7C9', '#9FD4E3', '#F2A7B5', '#F3F1EA', '#3E6B48'];
    for (const s of [s1, s2]) for (let r = 0; r < 4; r++) for (let c = 0; c < 7; c++) add(new THREE.SphereGeometry(0.22, 14, 10), yarnBallMat(yc[(r * 3 + c) % yc.length]), s, -1.7 + c * 0.57, r * 0.72 + 0.27, 0.02, false);
    add(box(3.2, 2.2, 0.1), std('#fff'), g, 0, 2.5, -5.4, false); add(box(2.9, 1.9, 0.12), W.windowMat, g, 0, 2.5, -5.38, false);
    const bd = add(new THREE.PlaneGeometry(3.4, 3.4 * 220 / 768), new THREE.MeshStandardMaterial({ map: signTexture(DATA.studio.board, DATA.studio.boardSub, '#3E6B48') }), g, -7.3, 2.6, -1, false); bd.rotation.y = Math.PI / 2;
    for (let i = 0; i < 3; i++) { const fr = add(box(1.2, 1.5, 0.08), std('#fff'), g, 7.3, 2.5, -3 + i * 2.2); fr.rotation.y = Math.PI / 2; const pc = add(new THREE.PlaneGeometry(1, 1.3), knitMat([{ pattern: 'cable', c1: '#F3EBDD' }, { pattern: 'fairisle', c1: '#3E6B48', c2: '#F3F1EA', c3: '#C98F7B' }, { pattern: 'stripe', c1: '#C98F7B', c2: '#F6D58A' }][i], 2, 2), g, 7.24, 2.5, -3 + i * 2.2, false); pc.rotation.y = -Math.PI / 2; }
  }
  // 실 가게: 벽 가득 실 선반, 집어서 담기
  {
    const I = interior('yarn', 400, { wall: '#EEF1E6', floor: '#E2C79C', name: DATA.yarnShop.name });
    const g = I.g;
    rug(g, 0, 1.2, 3, { pattern: 'check', c1: '#F3F1EA', c2: '#DDE8D6' });
    const bs = shelf(g, 0, 0, -5.1, 13.6, 5);
    DATA.yarns.forEach((y, i) => {
      const r = Math.floor(i / 12), c = i % 12;
      const grp = new THREE.Group(); grp.position.set(-6.2 + c * 1.127, r * 0.72 + 0.34, 0.03); bs.add(grp);
      for (let k = 0; k < 2; k++) { const m = add(new THREE.SphereGeometry(0.27, 16, 12), yarnBallMat(y.color), grp, k * 0.5 - 0.25, 0, k * 0.04, false); m.scale.set(1, 0.92, 1); const band = add(new THREE.CylinderGeometry(0.275, 0.275, 0.16, 18, 1, true), std('#FBF8F0', { side: THREE.DoubleSide }), grp, k * 0.5 - 0.25, 0, k * 0.04, false); band.rotation.z = Math.PI / 2; }
      grp.traverse(o => { o.userData.pick = { type: 'yarn', item: y }; }); W.picks.push(grp);
    });
    // 계산대 · 키트 진열
    add(box(4.2, 1.05, 1.1), std('#C9A473', { roughness: 0.6 }), g, 4.6, 0.525, 1.4); add(box(4.4, 0.08, 1.3), std('#F3EBDD'), g, 4.6, 1.09, 1.4);
    W.boxes.push({ x: 404.6, z: 1.4, rot: 0, hw: 2.3, hd: 0.75, area: 'yarn' });
    W.npcSpots = W.npcSpots || {}; W.npcSpots.keeper = { x: 404.6, z: 0.2, rot: 0 };
    add(box(3.6, 0.9, 1.6), std('#fff'), g, -4.6, 0.45, 1.2); W.boxes.push({ x: 395.4, z: 1.2, rot: 0, hw: 1.95, hd: 0.95, area: 'yarn' });
    DATA.kits.forEach((k, i) => {
      const grp = new THREE.Group(); grp.position.set(-5.8 + i * 1.2, 0.9, 1.2); g.add(grp);
      add(box(0.95, 0.5, 1.1), knitMat(k.tex, 2, 1), grp, 0, 0.25, 0); add(box(0.99, 0.12, 0.3), std('#FBF8F0'), grp, 0, 0.36, 0.3, false);
      add(new THREE.SphereGeometry(0.2, 12, 10), yarnBallMat(k.tex.c1), grp, 0.15, 0.68, -0.15);
      grp.traverse(o => { o.userData.pick = { type: 'kit', item: k }; }); W.picks.push(grp);
    });
    const bd = add(new THREE.PlaneGeometry(5, 5 * 220 / 768), new THREE.MeshStandardMaterial({ map: signTexture(DATA.yarnShop.name, DATA.yarnShop.tag, '#22362A') }), g, 0, 3.55, -5.36, false);
  }
  // 카페: 작은 탁자들, 아무 데나 앉아 함께 뜨기
  {
    const I = interior('cafe', 500, { wall: '#F6E7DC', floor: '#CFAE82', name: DATA.cafe.name });
    const g = I.g, C = W.cafe = { I, top: std('#F3EBDD', { roughness: 0.5 }), stools: [], props: {} };
    [[-4, -1.5], [0, 0.6], [4, -1.5], [-3.6, 2.6], [3.6, 2.6]].forEach(([tx, tz], ti) => {
      add(new THREE.CylinderGeometry(0.85, 0.85, 0.1, 28), C.top, g, tx, 0.84, tz); add(new THREE.CylinderGeometry(0.1, 0.3, 0.8, 10), std('#6B5B4A'), g, tx, 0.4, tz);
      add(new THREE.CylinderGeometry(0.11, 0.09, 0.16, 12), std('#fff'), g, tx + 0.3, 0.97, tz + 0.1, false); add(new THREE.SphereGeometry(0.15, 12, 10), yarnBallMat(['#C98F7B', '#8FBF8A', '#F6D58A', '#B9A7C9', '#9FD4E3'][ti]), g, tx - 0.25, 1.02, tz - 0.1);
      W.colliders.push({ x: 500 + tx, z: tz, r: 0.95, area: 'cafe' });
      for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + ti, x = tx + Math.sin(a) * 1.5, z = tz + Math.cos(a) * 1.5; const n0 = g.children.length; stool(g, x, z, '#E9C9B5'); C.stools.push(g.children[n0].material); W.seats.push({ area: 'cafe', x: 500 + x, z, y: 0.08, rot: Math.atan2(tx - x, tz - z), kind: 'cafe', table: ti, taken: null }); }
    });
    C.counter = std('#B8935F'); add(box(6, 1.1, 1), C.counter, g, 0, 0.55, -4.6); add(box(6.2, 0.08, 1.2), C.top, g, 0, 1.14, -4.6); W.boxes.push({ x: 500, z: -4.6, rot: 0, hw: 3.2, hd: 0.8, area: 'cafe' });
    W.npcSpots = W.npcSpots || {}; W.npcSpots.barista = { x: 500, z: -5.0, rot: 0 };
    const bd = add(new THREE.PlaneGeometry(5, 5 * 220 / 768), new THREE.MeshStandardMaterial({ map: signTexture(DATA.cafe.name, DATA.cafe.tag, '#C98F7B') }), g, 0, 3.4, -5.36, false);
    for (const sx of [-1, 1]) { add(box(2.4, 1.8, 0.1), std('#fff'), g, sx * 5, 2.4, -5.4, false); add(box(2.1, 1.5, 0.12), W.windowMat, g, sx * 5, 2.4, -5.38, false); }
    C.signMat = bd.material;
    const grp = k => { const p = new THREE.Group(); p.visible = false; g.add(p); C.props[k] = p; return p; };
    { // 숲속 온실: 화분과 늘어진 덩굴
      const p = grp('green'), leaf = std('#5E9A5A', { roughness: 1 }), leaf2 = std('#86B97C', { roughness: 1 }), pot = std('#C98F7B', { roughness: 0.9 });
      for (const [x, z, s] of [[-6.9, -4.6, 1.3], [6.9, -4.6, 1.3], [-6.9, 0, 1], [6.9, 0, 1], [-6.9, 3.6, 1.2], [6.9, 3.6, 1.2], [-2, 4.4, 0.7], [2, 4.4, 0.7]]) {
        add(new THREE.CylinderGeometry(0.32 * s, 0.24 * s, 0.5 * s, 12), pot, p, x, 0.25 * s, z);
        for (let i = 0; i < 5; i++) { const a = i * 1.26; add(new THREE.SphereGeometry(0.34 * s, 10, 8), i % 2 ? leaf : leaf2, p, x + Math.sin(a) * 0.25 * s, (0.8 + (i % 3) * 0.32) * s, z + Math.cos(a) * 0.25 * s); }
      }
      for (let i = 0; i < 11; i++) if (Math.abs(-6.5 + i * 1.3) > 2.9) for (let j = 0; j < 2 + i % 3; j++) add(new THREE.SphereGeometry(0.2, 8, 6), (i + j) % 2 ? leaf : leaf2, p, -6.5 + i * 1.3, 3.75 - j * 0.3, -5.1, false);
    }
    { // 한옥 사랑방: 창호 문살과 낮은 등
      const p = grp('hanok'), paper = std('#F7F0DE', { roughness: 1, emissive: '#F7E6B8', emissiveIntensity: 0.25 }), bar = std('#5A4433', { roughness: 0.8 });
      for (const sx of [-1, 1]) for (const z of [-2.6, 1.4]) { const q = new THREE.Group(); q.position.set(sx * 7.3, 2.0, z); q.rotation.y = -sx * Math.PI / 2; p.add(q);
        add(box(3.2, 2.6, 0.06), paper, q, 0, 0, 0, false); for (let i = 0; i <= 4; i++) add(box(0.07, 2.6, 0.09), bar, q, -1.6 + i * 0.8, 0, 0.02, false); for (let i = 0; i <= 3; i++) add(box(3.2, 0.07, 0.09), bar, q, 0, -1.3 + i * 0.866, 0.02, false); }
      add(box(15, 0.3, 0.12), bar, p, 0, 0.9, -5.28, false); add(box(15, 0.2, 0.12), bar, p, 0, 3.9, -5.28, false);
    }
    { // 빈티지 다락: 줄 전구와 둥근 깔개
      const p = grp('vintage'), bulb = std('#FFE2A0', { emissive: '#FFC766', emissiveIntensity: 1.2 });
      for (const z of [-2.2, 2.2]) for (let i = 0; i < 12; i++) add(new THREE.SphereGeometry(0.11, 8, 6), bulb, p, -6.6 + i * 1.2, 3.35 + Math.cos(i * 1.05) * 0.14, z, false);
      [[-4, -1.5, '#A8553F'], [4, -1.5, '#3F6F6A'], [0, 0.6, '#C9973A'], [-3.6, 2.6, '#6B4E71'], [3.6, 2.6, '#A8553F']].forEach(([x, z, c]) => { const m = add(new THREE.CircleGeometry(2.0, 36), std(c, { roughness: 1 }), p, x, 0.012, z, false); m.rotation.x = -Math.PI / 2; });
    }
  }

  // ---------- 내 옷장: 걸어 들어가는 드레스룸(2026-12-12 대표 — "건물 안으로 걸어 들어가고 싶다"). 안의 거울 앞에서 옷장 창을 연다
  {
    const I = interior('closet', 900, { w: 10, d: 8, wall: '#F3E3EC', floor: '#D9B98C', name: '내 옷장' }), g = I.g;
    rug(g, 0.6, -0.4, 2.1, { pattern: 'stripe', c1: '#EBD3E2', c2: '#FBF4F8' });
    // 뒷벽의 옷걸이 봉과 걸린 뜨개 옷
    const wood = std('#B8935F', { roughness: 0.7 }); add(box(5.6, 0.07, 0.07), wood, g, -1.9, 2.25, -3.45, false); for (const x of [-4.6, 0.8]) add(box(0.09, 2.25, 0.09), wood, g, x, 1.125, -3.45);
    [[{ pattern: 'cable', c1: '#F3EBDD' }, 1.15], [{ pattern: 'stripe', c1: '#8FBF8A', c2: '#F3F1EA' }, 0.95], [{ pattern: 'fairisle', c1: '#C8372D', c2: '#FBF8F0' }, 1.05], [{ pattern: 'garter', c1: '#F2B8C6' }, 0.9], [{ pattern: 'stripe', c1: '#3D6FA0', c2: '#DDE8F2' }, 1.2], [{ pattern: 'cable', c1: '#D9A441' }, 1.0]].forEach(([spec, h], i) => { const x = -4.1 + i * 0.88, m = knitMat(spec, 2, 2);
      add(box(0.72, h, 0.16), m, g, x, 2.05 - h / 2, -3.45, false); for (const sx of [-1, 1]) { const sl = add(box(0.2, h * 0.62, 0.14), m, g, x + sx * 0.44, 2.0 - h * 0.31, -3.45, false); sl.rotation.z = sx * 0.16; }
      add(new THREE.TorusGeometry(0.07, 0.014, 6, 12, Math.PI), std('#8A8A8A'), g, x, 2.2, -3.45, false); });
    W.boxes.push({ x: 898.1, z: -3.45, rot: 0, hw: 2.9, hd: 0.4, area: 'closet' });
    // 전신 거울
    add(box(1.7, 2.9, 0.1), std('#fff'), g, 2.9, 1.5, -3.85, false); add(new THREE.PlaneGeometry(1.46, 2.66), new THREE.MeshStandardMaterial({ color: '#E6F0F4', roughness: 0.25, emissive: '#BFD6E0', emissiveIntensity: 0.35 }), g, 2.9, 1.5, -3.79, false);
    for (let i = 0; i < 7; i++) { const b = add(new THREE.SphereGeometry(0.07, 10, 8), std('#FFE9B0', { emissive: '#FFD98A', emissiveIntensity: 1.2 }), g, 2.9 - 0.75 + i * 0.25, 3.02, -3.78, false); }
    // 왼쪽 벽: 모자·목도리 선반
    const hs = shelf(g, -4.72, 0, 0.9, 3, 3, Math.PI / 2); ['#C8372D', '#F6D58A', '#8FBF8A', '#B9A7C9'].forEach((c, i) => { const hat = add(new THREE.SphereGeometry(0.24, 14, 10, 0, 6.283, 0, 1.6), knitMat({ pattern: 'garter', c1: c }, 2, 1), hs, -1.05 + i * 0.7, 1.52, 0.02, false); add(new THREE.SphereGeometry(0.07, 8, 6), std('#fff'), hs, -1.05 + i * 0.7, 1.8, 0.02, false); });
    ['#F2B8C6', '#9FD4E3', '#E07B39'].forEach((c, i) => { const r = add(new THREE.CylinderGeometry(0.2, 0.2, 0.34, 16), knitMat({ pattern: 'stripe', c1: c, c2: '#FBF8F0' }, 3, 1), hs, -0.8 + i * 0.8, 0.94, 0.02, false); r.rotation.z = Math.PI / 2; });
    for (let c = 0; c < 4; c++) add(new THREE.SphereGeometry(0.2, 12, 10), yarnBallMat(['#C98F7B', '#F6D58A', '#8FBF8A', '#B9A7C9'][c]), hs, -1.05 + c * 0.7, 0.28, 0.02, false);
    W.boxes.push({ x: 895.3, z: 0.9, rot: 0, hw: 0.4, hd: 1.6, area: 'closet' });
    // 오른쪽: 동그란 의자와 화분
    stool(g, 3.9, 0.4, '#EBD3E2'); add(new THREE.CylinderGeometry(0.3, 0.24, 0.5, 14), std('#C98F7B'), g, 4.3, 0.25, -2.4); add(new THREE.SphereGeometry(0.5, 14, 12), std('#7FA58C', { roughness: 1 }), g, 4.3, 0.95, -2.4);
    W.zones.push({ id: 'closetIn', x: 900.9, z: -1.2, r: 2.4, label: '옷장 열기', area: 'closet' });
  }

  const xs3 = xsnap();
  // ---------- 도안 서점 앞 진열대(바깥에서도 보이게)
  {
    const b = B.books; const g = new THREE.Group(); g.position.set(b.door.x + b.dir.z * 3.4, 0, b.door.z - b.dir.x * 3.4); g.rotation.y = b.rot; scene.add(g);
    add(box(2.4, 1.0, 0.7), std('#C9A473'), g, 0, 0.5, -1.2);
    DATA.patterns.slice(0, 4).forEach((p, i) => { const m = add(box(0.5, 0.66, 0.05), new THREE.MeshStandardMaterial({ map: coverTexture(p.name, p.tex) }), g, -0.85 + i * 0.57, 1.38, -1.2); m.rotation.x = -0.25; });
    W.colliders.push({ x: g.position.x - b.dir.x * 1.2, z: g.position.z - b.dir.z * 1.2, r: 1.1 });
  }
  // 옷장 가게 앞 마네킹
  {
    const b = B.closet; W.mannequin = { x: b.door.x - b.dir.z * 3.4, z: b.door.z + b.dir.x * 3.4, rot: b.rot };
  }
  // ---------- 거리: 광장에서 뻗어 나가는 길(공방 · 뜨개 카페 · 실 가게 · 우리 집 골목)
  W.wallMat = std('#9CC79A', { map: W.hedge, roughness: 1 });
  const pave2 = paveTexture(); pave2.repeat.set(2, 18);
  const endTex = signTexture('곧 열려요', '가게가 더 들어올 자리', '#8B9285');
  for (const S of DATA.streets) {
    const a = S.deg * Math.PI / 180, dx = Math.sin(a), dz = Math.cos(a), rx = Math.cos(a), rz = -Math.sin(a), g = new THREE.Group(); g.rotation.y = a; scene.add(g);
    const at = (s, l) => [dx * s + rx * l, dz * s + rz * l];
    const pv = add(new THREE.PlaneGeometry(7.6, 67), std('#fff', { map: pave2, roughness: 0.95 }), g, 0, 0.024, 54.5, false); pv.rotation.x = -Math.PI / 2;
    for (const sx of [-1, 1]) { add(new THREE.CylinderGeometry(0.2, 0.24, 4.4, 10), std('#6B5B4A'), g, sx * 4.1, 2.2, 23.5); const [cx, cz] = at(23.5, sx * 4.1); W.colliders.push({ x: cx, z: cz, r: 0.35 }); }
    add(box(9, 2.0, 0.3), std('#fff'), g, 0, 4.9, 23.5); const gt = signTexture(S.name, S.sub, S.col);
    for (const f of [-1, 1]) { const sg = add(new THREE.PlaneGeometry(6.6, 6.6 * 220 / 768), new THREE.MeshStandardMaterial({ map: gt, roughness: 0.7 }), g, 0, 4.9, 23.5 + f * 0.16, false); if (f < 0) sg.rotation.y = Math.PI; }
    const awn = stripeTexture(S.col, '#F3F1EA'); awn.repeat.set(2, 1);
    S.shops.forEach((name, i) => {
      const k = Math.floor(i / 2), side = i % 2 ? 1 : -1, sz = 40 + k * 12, w = 7.4, d = 6, h = 3.5, sg = new THREE.Group(); sg.position.set(side * 6.8, 0, sz); sg.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2; g.add(sg);
      const wl = add(box(w, h, d), std(pastel[(i + S.deg) % pastel.length]), sg, 0, h / 2, 0);
      const sh = new THREE.Shape(); sh.moveTo(-w / 2 - 0.4, 0); sh.lineTo(w / 2 + 0.4, 0); sh.lineTo(0, 1.9); sh.closePath();
      const rgm = new THREE.ExtrudeGeometry(sh, { depth: d + 0.8, bevelEnabled: false }); rgm.translate(0, 0, -(d + 0.8) / 2); const rf = add(rgm, std(roofs[(i + k) % roofs.length]), sg, 0, h, 0); reg(wl, rf, w, d, h, sg);
      add(box(1.3, 2.2, 0.12), std('#8A6B45', { roughness: 0.6 }), sg, -1.6, 1.1, d / 2 + 0.03, false); add(box(2.6, 1.5, 0.12), W.windowMat, sg, 1.4, 1.9, d / 2 + 0.03, false);
      const aw = add(box(w * 0.9, 0.08, 1.3), std('#fff', { map: awn, roughness: 0.9 }), sg, 0, 3.0, d / 2 + 0.55); aw.rotation.x = 0.3;
      const lb = makeLabel(name, name === '내 집' ? { bg: '#3E6B48', fg: '#fff', h: 0.66 } : { h: 0.56 }); lb.position.set(0, h + 0.3, d / 2 + 0.9); sg.add(lb);
      const [bx, bz] = at(sz, side * 6.8); W.boxes.push({ x: bx, z: bz, rot: a + sg.rotation.y, hw: w / 2 + 0.2, hd: d / 2 + 0.2 });
      const [zx, zz] = at(sz - side * 1.6, side * 2.3), shop = { name, type: S.type, st: S.name, x: zx, z: zz, face: a, mine: name === '내 집', now: 2 + (i * 3 + S.deg) % 7, meet: 1 + i % 3 };
      W.zones.push({ id: 'shop', shop, x: zx, z: zz, r: 1.9, label: S.type === 'home' ? (shop.mine ? '내 집 들어가기' : `${name} 문 두드리기`) : `${name} 구경하기`, area: 'city' });
      if (shop.mine) { W.places.push({ id: 'home', name: '내 집', sub: '내 작품으로 꾸민 집', x: zx, z: zz, face: a }); const alt = makeLabel('도토리네', { h: 0.56 }); alt.position.copy(lb.position); alt.visible = false; sg.add(alt); W.myHome = { lb, alt, shop, zone: W.zones[W.zones.length - 1] }; }
    });
    for (const [z0, z1] of [[25.6, 35.6], [44.4, 47.6], [56.4, 59.6], [68.4, 71.6], [80.4, 87]]) for (const sx of [-1, 1]) add(box(0.55, 0.95, z1 - z0), W.wallMat, g, sx * 4.0, 0.475, (z0 + z1) / 2);
    for (const [z, sx] of [[33, -1], [58, 1], [83, -1]]) { add(new THREE.CylinderGeometry(0.07, 0.1, 3.2, 8), std('#3D4A40'), g, sx * 3.75, 1.6, z); add(new THREE.SphereGeometry(0.28, 12, 10), W.bulbMat, g, sx * 3.75, 3.35, z, false); }
    add(box(5.4, 2.3, 0.3), std('#fff'), g, 0, 1.75, 88.6); const es = add(new THREE.PlaneGeometry(5, 5 * 220 / 768), new THREE.MeshStandardMaterial({ map: endTex }), g, 0, 1.75, 88.44, false); es.rotation.y = Math.PI;
    W.streets.push({ id: S.id, name: S.name, a, dx, dz, rx, rz });
    W.places.push({ id: 'st_' + S.id, name: S.name, sub: S.sub, x: dx * 27, z: dz * 27, face: a });
  }
  xgone(xs3);
  // 제주의 나무: 광장 둘레 나무 자리에 야자수(제주에서만 보인다)
  W.palms = new THREE.Group(); W.palms.visible = false; scene.add(W.palms);
  { const pt = std('#9A7B55'), pl = std('#4F9A5A', { side: THREE.DoubleSide, roughness: 1 });
    for (const t of W.ringTrees) { const p = new THREE.Group(); p.position.copy(t.position); W.palms.add(p); const tr = add(new THREE.CylinderGeometry(0.16, 0.26, 4.6, 8), pt, p, 0.2, 2.3, 0); tr.rotation.z = -0.09;
      for (let i = 0; i < 7; i++) { const lf = new THREE.Group(); lf.position.set(0.4, 4.6, 0); lf.rotation.y = i / 7 * 6.283; p.add(lf); const m = add(new THREE.ConeGeometry(0.42, 2.6, 4), pl, lf, 1.15, -0.25, 0); m.rotation.z = -Math.PI / 2 - 0.45; m.scale.z = 0.35; } } }
  { // 내 집: 내 작품과 소품으로 꾸미는 방
    // 내 집(2026-12-12 대표 — 처음부터 다시: 포근하게 쉬는 곳. 탁자 하나 · 소파 하나 · 옷장 · 거울 · 카펫 · 간접 조명 넷. 뜨개 자리가 아니다)
    const I = interior('home', 600, { w: 11, d: 9, wall: '#F3E9E0', floor: '#D9B98C', name: '내 집', lamps: false }), g = I.g, H = W.home = { I, frames: [], props: {} };
    const mk = () => new THREE.MeshStandardMaterial({ color: '#DDE8D6', roughness: 0.9 }), piece = (m, grp, k = 'frame') => H.frames.push({ g: grp || m, m, k });
    const wood = std('#B8935F', { roughness: 0.7 }), dark = std('#6B5B4A'), SX = -0.9;
    // 카펫(무늬는 내 작품에서 고름)
    H.rug = add(new THREE.PlaneGeometry(6.4, 4.0), std('#DDE8D6'), g, SX, 0.016, -0.7, false); H.rug.rotation.x = -Math.PI / 2;
    // 소파 하나(뒷벽 앞, 셋이 앉는 긴 소파) — 앉으면 쉬는 모습만
    const sf = std('#C9B8A6', { roughness: 1 }); add(box(3.6, 0.46, 1.15), sf, g, SX, 0.31, -3.0); add(box(3.6, 1.0, 0.34), sf, g, SX, 0.78, -3.55); for (const sx of [-1, 1]) add(box(0.34, 0.78, 1.15), sf, g, SX + sx * 1.8, 0.5, -3.0);
    for (const lx of [-1.6, 1.6]) for (const lz of [-3.45, -2.55]) add(box(0.1, 0.08, 0.1), dark, g, SX + lx, 0.04, lz, false);
    for (const [cx, c] of [[-1.15, '#E9C9B5'], [1.15, '#B9C7B0']]) { const cu = add(box(0.62, 0.62, 0.2), mk(), g, SX + cx, 0.86, -3.3, false); cu.rotation.x = -0.25; piece(cu, null, 'soft'); }   // 쿠션 = 내 작품
    W.boxes.push({ x: 600 + SX, z: -3.1, rot: 0, hw: 2.0, hd: 0.75, area: 'home' });
    H.guestSeats = []; for (const sx of [-0.95, 0, 0.95]) { W.seats.push({ area: 'home', x: 600 + SX + sx, z: -2.85, y: 0.2, rot: 0, kind: 'sofa', taken: null }); H.guestSeats.push(W.seats[W.seats.length - 1]); }
    // 탁자 하나(소파 앞 낮은 탁자) — 위에 접어 둔 내 작품과 초
    add(box(2.0, 0.08, 1.0), std('#E6C89A', { roughness: 0.55 }), g, SX, 0.5, -1.1); for (const lx of [-0.85, 0.85]) for (const lz of [-0.38, 0.38]) add(box(0.09, 0.46, 0.09), wood, g, SX + lx, 0.23, -1.1 + lz, false);
    for (const [tx, ry] of [[-0.55, 0.2], [0.5, -0.25]]) { const m = add(box(0.5, 0.09, 0.38), mk(), g, SX + tx, 0.585, -1.1, false); m.rotation.y = ry; piece(m, null, 'soft'); }
    const flame = std('#FFF1CF', { emissive: '#FFD58A', emissiveIntensity: 2.2 }); add(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 10), std('#FBF8F0'), g, SX, 0.62, -1.05, false); add(new THREE.SphereGeometry(0.04, 8, 6), flame, g, SX, 0.74, -1.05, false);
    W.boxes.push({ x: 600 + SX, z: -1.1, rot: 0, hw: 1.05, hd: 0.55, area: 'home' });
    // 옷장(오른쪽 뒤 구석) — 한쪽 문이 열려 뜨개 옷이 보인다. 앞에 서면 옷장 창을 연다
    { const wx = 3.35, wz = -3.75, wd = std('#C9A473', { roughness: 0.75 }); add(box(2.6, 3.1, 0.12), wd, g, wx, 1.55, wz - 0.4); add(box(2.6, 0.12, 0.92), wd, g, wx, 3.05, wz); add(box(2.6, 0.14, 0.92), wd, g, wx, 0.07, wz); for (const sx of [-1, 1]) add(box(0.12, 3.1, 0.92), wd, g, wx + sx * 1.24, 1.55, wz);
      add(box(1.2, 2.86, 0.07), wd, g, wx - 0.62, 1.55, wz + 0.44); add(new THREE.SphereGeometry(0.05, 8, 6), dark, g, wx - 0.1, 1.5, wz + 0.5, false);
      const dr = new THREE.Group(); dr.position.set(wx + 1.24, 0, wz + 0.44); dr.rotation.y = 1.25; g.add(dr); add(box(1.2, 2.86, 0.07), wd, dr, -0.6, 1.55, 0); add(new THREE.SphereGeometry(0.05, 8, 6), dark, dr, -1.08, 1.5, 0.06, false);
      add(box(1.1, 0.05, 0.05), dark, g, wx + 0.6, 2.6, wz, false); [-0.32, 0, 0.32].forEach((dx, k) => { const c = add(box(0.26, [1.25, 1.05, 1.4][k], 0.5), mk(), g, wx + 0.6 + dx, 2.55 - [1.25, 1.05, 1.4][k] / 2, wz, false); piece(c, null, 'cloth'); });
      W.boxes.push({ x: 600 + wx, z: wz, rot: 0, hw: 1.35, hd: 0.55, area: 'home' }); W.zones.push({ id: 'closetIn', x: 600 + wx, z: wz + 1.6, r: 1.5, label: '옷장 열기', area: 'home' }); }
    // 거울(왼쪽 뒤, 살짝 비스듬히 선 전신 거울)
    const mr = new THREE.Group(); mr.position.set(-4.35, 0, -3.6); mr.rotation.y = 0.5; g.add(mr); add(box(1.25, 2.7, 0.1), std('#fff'), mr, 0, 1.45, 0, false); add(new THREE.PlaneGeometry(1.05, 2.5), new THREE.MeshStandardMaterial({ color: '#E6F0F4', roughness: 0.25, emissive: '#BFD6E0', emissiveIntensity: 0.12 }), mr, 0, 1.45, 0.06, false);
    W.boxes.push({ x: 595.65, z: -3.6, rot: 0.5, hw: 0.7, hd: 0.25, area: 'home' });
    // 벽의 내 작품: 소파 위 두 줄 + 왼쪽 벽
    const frame = (x, y, z, ry, sz = 1.1) => { const fg = new THREE.Group(); fg.position.set(x, y, z); fg.rotation.y = ry; g.add(fg); add(box(sz, sz, 0.08), std('#fff'), fg, 0, 0, 0, false); piece(add(new THREE.PlaneGeometry(sz - 0.2, sz - 0.2), mk(), fg, 0, 0, 0.05, false), fg); };
    for (const y of [3.05, 1.85]) for (const dx of [-0.62, 0.62, -1.86, 1.86]) frame(SX + dx, y, -4.42, 0);
    for (const z of [-1.4, 0, 1.4]) frame(-5.42, 2.4, z, Math.PI / 2);
    // 간접 조명 넷: ① 천장 몰딩 뒤 빛 줄 ② 소파 옆 스탠드 ③ 옷장 위 빛 ④ 거울 둘레 빛
    const glowM = std('#FFE2B0', { emissive: '#FFC982', emissiveIntensity: 1.7 }), lamp = (x, y, z, k) => { const pl = new THREE.PointLight('#FFC27A', k, 12, 1.5); pl.position.set(x, y, z); g.add(pl); };
    add(box(10.6, 0.07, 0.07), glowM, g, 0, 3.8, -4.4, false);
    { const sl = new THREE.Group(); sl.position.set(SX + 2.5, 0, -3.3);   /* [이정표 #1-37] 갓이 옷장 옆판에 파묻혀 소파 쪽으로 조금 */ g.add(sl); add(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 6), dark, sl, 0, 0.8, 0); add(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 12), dark, sl, 0, 0.02, 0); add(new THREE.CylinderGeometry(0.2, 0.34, 0.46, 18, 1, true), std('#FFE9C4', { emissive: '#FFC982', emissiveIntensity: 1.2, side: THREE.DoubleSide }), sl, 0, 1.75, 0, false); lamp(SX + 2.75, 1.8, -3.0, 16); }
    add(box(2.3, 0.06, 0.06), glowM, g, 3.35, 3.2, -4.3, false); lamp(3.35, 3.5, -3.3, 7);
    const mg = std('#FFE2B0', { emissive: '#FFC982', emissiveIntensity: 0.9 }); for (const sx of [-1, 1]) add(box(0.04, 2.6, 0.04), mg, mr, sx * 0.66, 1.45, 0.02, false); add(box(1.3, 0.04, 0.04), mg, mr, 0, 2.78, 0.02, false); lamp(-3.6, 1.5, -2.2, 5);
    // [이정표 #1-41] 앞벽(문 하나 · 창문 둘) · 천장 · 샹들리에 · 창밖 풍경(2026-12-14 대표 — 한 바퀴 돌며 네 벽을 다 보고, 창으로 거리와 트리가 보이게)
    { const w = I.w, d = I.d, Hh = 4, zf = d / 2 + 0.15, zi = d / 2, wm = I.wallMat, trim = std('#FBF6EE', { roughness: 0.6 }), DW = 0.65, DH = 2.45, WX0 = 1.95, WX1 = 4.05, WY0 = 0.85, WY1 = 2.85;
      const seg = (x0, x1, y0, y1) => add(box(x1 - x0, y1 - y0, 0.3), wm, g, (x0 + x1) / 2, (y0 + y1) / 2, zf);
      const L = -w / 2 - 0.3, R = w / 2 + 0.3;
      seg(L, -WX1, 0, Hh); seg(-WX0, -DW, 0, Hh); seg(DW, WX0, 0, Hh); seg(WX1, R, 0, Hh);   // 기둥
      for (const sx of [-1, 1]) { const a = sx < 0 ? -WX1 : WX0, b = sx < 0 ? -WX0 : WX1; seg(a, b, 0, WY0); seg(a, b, WY1, Hh); }   // 창 아래·위
      seg(-DW, DW, DH, Hh);   // 문 위
      add(box(w, 0.25, 0.08), std('#fff'), g, 0, 0.125, zi - 0.04, false);   // 걸레받이
      // 창문: 흰 틀 · 십자 창살 · 넓은 창턱 · 묶어 둔 커튼
      const cur = std('#EFE3D0', { roughness: 1 }), rod = std('#B08A50', { roughness: 0.4, metalness: 0.5 });
      for (const sx of [-1, 1]) { const cx = sx * (WX0 + WX1) / 2, ww = WX1 - WX0, wh = WY1 - WY0, cy = (WY0 + WY1) / 2, z = zi - 0.02;
        add(box(ww + 0.24, 0.12, 0.12), trim, g, cx, WY1 + 0.06, z, false); add(box(ww + 0.4, 0.1, 0.34), trim, g, cx, WY0 - 0.05, z - 0.1, false);
        for (const e of [-1, 1]) add(box(0.12, wh + 0.24, 0.12), trim, g, cx + e * (ww / 2 + 0.06), cy, z, false);
        add(box(0.06, wh, 0.06), trim, g, cx, cy, zf, false); add(box(ww, 0.06, 0.06), trim, g, cx, cy + 0.15, zf, false);
        add(new THREE.CylinderGeometry(0.025, 0.025, ww + 1.3, 8), rod, g, cx, WY1 + 0.42, z - 0.12, false).rotation.z = Math.PI / 2;
        for (const e of [-1, 1]) { const c = add(new THREE.CylinderGeometry(0.13, 0.3, WY1 + 0.4 - 0.25, 10), cur, g, cx + e * (ww / 2 + 0.38), (WY1 + 0.4 + 0.25) / 2, z - 0.16, false); c.scale.z = 0.45; add(new THREE.TorusGeometry(0.15, 0.03, 6, 14), rod, g, cx + e * (ww / 2 + 0.38), 1.25, z - 0.16, false).rotation.x = Math.PI / 2; } }
      // 문: 문틀 · 네 칸 판넬 · 놋쇠 손잡이
      const dw = std('#8A5A3A', { roughness: 0.55 }), dp = std('#7A4C30', { roughness: 0.6 }), brass = std('#D4A84B', { roughness: 0.3, metalness: 0.7 });
      add(box(0.16, DH + 0.12, 0.16), trim, g, -DW - 0.06, (DH + 0.12) / 2, zi - 0.04, false); add(box(0.16, DH + 0.12, 0.16), trim, g, DW + 0.06, (DH + 0.12) / 2, zi - 0.04, false); add(box(DW * 2 + 0.44, 0.16, 0.16), trim, g, 0, DH + 0.06, zi - 0.04, false);
      add(box(DW * 2, DH, 0.08), dw, g, 0, DH / 2, zf - 0.08);
      for (const px of [-0.3, 0.3]) for (const [py, ph] of [[0.75, 1.0], [1.85, 0.75]]) add(box(0.44, ph, 0.04), dp, g, px, py, zf - 0.14, false);
      add(new THREE.SphereGeometry(0.06, 10, 8), brass, g, 0.48, 1.05, zf - 0.17, false); add(box(0.08, 0.22, 0.02), brass, g, 0.48, 1.05, zf - 0.13, false);
      // 천장(나무 들보 셋)
      const ce = add(new THREE.PlaneGeometry(w + 0.6, d + 0.6), std('#FBF3E6', { roughness: 1 }), g, 0, Hh, 0, false); ce.rotation.x = Math.PI / 2; ce.receiveShadow = false;
      for (const bz of [-2.6, 0.2, 3.0]) add(box(w, 0.22, 0.28), std('#B8935F', { roughness: 0.8 }), g, 0, Hh - 0.11, bz, false);
      // 샹들리에(탁자 위) — 놋쇠 둥근 틀 · 촛불 전구 여섯 · 유리 방울
      { const ch = new THREE.Group(); ch.position.set(SX, 0, -1.1); g.add(ch); const bulb = std('#FFF4DA', { emissive: '#FFD38A', emissiveIntensity: 2.4 }), glass = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.05, metalness: 0.1, emissive: '#FFE7BE', emissiveIntensity: 0.5 });
        add(new THREE.CylinderGeometry(0.012, 0.012, 0.55, 6), brass, ch, 0, Hh - 0.3, 0, false); add(new THREE.CylinderGeometry(0.16, 0.05, 0.08, 14), brass, ch, 0, Hh - 0.04, 0, false);
        add(new THREE.CylinderGeometry(0.05, 0.09, 0.5, 12), brass, ch, 0, Hh - 0.8, 0, false); add(new THREE.SphereGeometry(0.1, 12, 10), brass, ch, 0, Hh - 1.08, 0, false);
        const ring = add(new THREE.TorusGeometry(0.62, 0.025, 8, 36), brass, ch, 0, Hh - 0.92, 0, false); ring.rotation.x = Math.PI / 2;
        for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, x = Math.cos(a) * 0.62, z = Math.sin(a) * 0.62, arm = add(new THREE.CylinderGeometry(0.018, 0.018, 0.62, 6), brass, ch, x / 2, Hh - 0.92, z / 2, false); arm.rotation.z = Math.PI / 2; arm.rotation.y = -a;
          add(new THREE.CylinderGeometry(0.05, 0.035, 0.07, 10), brass, ch, x, Hh - 0.88, z, false); add(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 8), std('#FBF8F0'), ch, x, Hh - 0.79, z, false); add(new THREE.SphereGeometry(0.055, 10, 8), bulb, ch, x, Hh - 0.68, z, false);
          add(new THREE.OctahedronGeometry(0.045), glass, ch, Math.cos(a + 0.52) * 0.55, Hh - 1.05, Math.sin(a + 0.52) * 0.55, false); }
        I.light.position.set(SX, Hh - 1.2, -1.1); H.chand = ch; }
      // 창밖 풍경: 창문 뒤 큰 판에 바깥(내 집 앞에서 트리 쪽)을 비춘 그림을 붙인다 — 그림은 main.js 가 몇 초마다 새로 그림
      //   창마다 판 하나 — 안에서 보아 왼쪽 창(sx 1)은 트리, 오른쪽 창(sx -1)은 그 창이 향한 거리(2026-12-14 대표 "한쪽만 트리, 다른 창은 다른 거리")
      H.viewMs = []; for (const sx of [-1, 1]) { const m = new THREE.MeshBasicMaterial({ color: '#BFD3E6', fog: false }); m.userData.sx = sx; H.viewMs.push(m); const vw = add(new THREE.PlaneGeometry(5.4, 5), m, g, sx * 3.5, 1.9, zf + 0.8, false); vw.rotation.y = Math.PI; }
      I.ceil = Hh; }
    I.light.intensity = 7; I.light.color.set('#FFCF9A');
    H.setFrame = (i, item) => { const m = H.frames[i].m.material;
      if (item.photo) new THREE.TextureLoader().setCrossOrigin('anonymous').load(item.photo, t => { t.colorSpace = THREE.SRGBColorSpace; const ar = t.image.width / t.image.height; if (ar > 1) { t.repeat.set(1 / ar, 1); t.offset.x = (1 - 1 / ar) / 2; } else { t.repeat.set(1, ar); t.offset.y = (1 - ar) / 2; } m.map = t; m.color.set('#fff'); m.needsUpdate = true; });
      else { const t = knitTexture(item.tex).map.clone(); t.repeat.set(2, 2); t.needsUpdate = true; m.map = t; m.color.set('#fff'); m.needsUpdate = true; } };
    H.mq = { x: 600, z: -400, rot: 0 };   // 마네킹은 방에 두지 않는다
  }

  // ---------- 지역마다 다른 풍경(그 지역에서만 보인다)
  W.marks = {};
  const mark = id => { const g = new THREE.Group(); g.visible = false; scene.add(g); W.marks[id] = g; return g; };
  const ringSpots = [0.55, 1.6, 2.65, 3.65, 4.7, 5.75].map(a => [Math.sin(a) * 19.3, Math.cos(a) * 19.3]);
  { // 제주: 돌하르방 · 귤나무 · 멀리 한라산
    const g = mark('jeju'), st = std('#5E5F5C', { roughness: 1 });
    for (const sx of [-1, 1]) { const h = new THREE.Group(); h.position.set(sx * 5.4, 0, 15.2); g.add(h);
      add(new THREE.CylinderGeometry(0.55, 0.68, 1.5, 14), st, h, 0, 0.75, 0); add(new THREE.SphereGeometry(0.62, 16, 12), st, h, 0, 1.92, 0); add(new THREE.CylinderGeometry(0.5, 0.66, 0.36, 14), st, h, 0, 2.5, 0);
      add(new THREE.SphereGeometry(0.14, 8, 6), st, h, 0, 1.86, -0.6); for (const ex of [-1, 1]) add(new THREE.SphereGeometry(0.11, 8, 6), std('#3A3B39'), h, ex * 0.24, 2.05, -0.52, false);
      for (const ex of [-1, 1]) { const arm = add(new THREE.CapsuleGeometry(0.13, 0.5, 4, 8), st, h, ex * 0.45, 0.95, -0.38); arm.rotation.z = ex * 0.9; }
      W.colliders.push({ x: sx * 5.4, z: 15.2, r: 0.85, reg: 'jeju' }); }
    const leaf = std('#5E9A58', { roughness: 1 }), fruit = std('#F59A23', { roughness: 0.6 });
    for (const [x, z] of ringSpots) { const tr = new THREE.Group(); tr.position.set(x, 0, z); g.add(tr); add(new THREE.CylinderGeometry(0.14, 0.2, 1.1, 8), std('#8A6B45'), tr, 0, 0.55, 0); add(new THREE.SphereGeometry(1.0, 16, 12), leaf, tr, 0, 1.7, 0);
      for (let i = 0; i < 9; i++) { const a = i * 2.4, e = 0.2 + (i % 3) * 0.45; add(new THREE.SphereGeometry(0.16, 10, 8), fruit, tr, Math.sin(a) * Math.cos(e) * 0.98, 1.7 + Math.sin(e) * 0.98 - 0.25, Math.cos(a) * Math.cos(e) * 0.98, false); }
      W.colliders.push({ x, z, r: 0.5, reg: 'jeju' }); }
    const mt = add(new THREE.ConeGeometry(70, 30, 40), std('#9DBE93', { roughness: 1 }), g, 0, 14, -135, false); const cap = add(new THREE.ConeGeometry(16, 7, 40), std('#F4F6F2', { roughness: 1 }), g, 0, 25.7, -135, false);
  }
  { // 강릉: 소나무 · 등대 · 커피잔
    const g = mark('gangneung'), pine = std('#3F7A56', { roughness: 1 });
    for (const [x, z] of ringSpots) { const tr = new THREE.Group(); tr.position.set(x, 0, z); g.add(tr); add(new THREE.CylinderGeometry(0.13, 0.2, 1.6, 8), std('#8A5A3A'), tr, 0, 0.8, 0);
      for (let i = 0; i < 3; i++) add(new THREE.ConeGeometry(1.15 - i * 0.28, 1.5, 12), pine, tr, 0, 1.9 + i * 0.85, 0); W.colliders.push({ x, z, r: 0.5, reg: 'gangneung' }); }
    const lh = new THREE.Group(); lh.position.set(22, 0, -98); g.add(lh);
    add(new THREE.CylinderGeometry(4.5, 5.5, 1.2, 20), std('#8C8F92'), lh, 0, 0.6, 0); add(new THREE.CylinderGeometry(1.5, 2.2, 15, 20), std('#FBF8F0'), lh, 0, 8.6, 0, false);
    for (const y of [5, 11]) add(new THREE.CylinderGeometry(1.75 - (y - 5) * 0.045, 1.95 - (y - 5) * 0.045, 2, 20), std('#D8453A'), lh, 0, y, 0, false);
    add(new THREE.CylinderGeometry(1.3, 1.3, 1.8, 16), W.bulbMat, lh, 0, 17, 0, false); add(new THREE.ConeGeometry(1.9, 1.8, 16), std('#D8453A'), lh, 0, 18.8, 0, false);
    const cup = new THREE.Group(); cup.position.set(5.4, 0, 15.2); g.add(cup);
    add(new THREE.CylinderGeometry(0.9, 1.0, 0.3, 24), std('#E9E1D0'), cup, 0, 0.15, 0); add(new THREE.CylinderGeometry(0.75, 0.55, 1.1, 24), std('#FFFFFF', { roughness: 0.4 }), cup, 0, 0.85, 0); add(new THREE.CylinderGeometry(0.68, 0.68, 0.04, 24), std('#6B4A3A', { roughness: 0.3 }), cup, 0, 1.39, 0, false);
    const hd = add(new THREE.TorusGeometry(0.3, 0.07, 8, 18), std('#FFFFFF', { roughness: 0.4 }), cup, 0.8, 0.9, 0); W.colliders.push({ x: 5.4, z: 15.2, r: 1.1, reg: 'gangneung' });
  }

  { // 산타 마을: 눈 · 전나무 · 큰 트리 · 줄 전구 · 눈사람 · 설산 · 오로라 (노르웨이 성탄 마을 느낌)
    const g = mark('santa'), snow = std('#F7FAFD', { roughness: 1 }), fir = std('#2F5E46', { roughness: 1 }), trunk = std('#6B4A32');
    W.snowRoof = std('#F4F8FC', { roughness: 1 });
    const NORD = ['#A8392B', '#C9862F', '#F1EBDD', '#8C2F2A', '#3F5B73', '#D9A441', '#B5472F', '#5E7A5A'];
    W.houses.forEach((h, i) => { h.matX = std(NORD[i % NORD.length], { roughness: 0.95 }); });
    const firAt = (x, z, s = 1) => { const t = new THREE.Group(); t.position.set(x, 0, z); t.scale.setScalar(s); g.add(t); W.fades.push({ g: t, x, z, r: 1.5 * s, h: 5.4 * s }); add(new THREE.CylinderGeometry(0.16, 0.22, 1.0, 8), trunk, t, 0, 0.5, 0);
      for (let i = 0; i < 4; i++) { const r = 1.35 - i * 0.3, y = 1.3 + i * 0.85; add(new THREE.ConeGeometry(r, 1.5, 12), fir, t, 0, y, 0); const c = add(new THREE.ConeGeometry(r * 0.72, 0.62, 12), snow, t, 0, y + 0.48, 0, false); } };
    // 원 밖은 전나무 숲(배경) — 런웨이 뒤쪽은 비움
    for (let i = 0; i < 38; i++) { const a = i / 38 * 6.283 + 0.08, r = 35.5 + (i % 3) * 2.4; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.24) continue; firAt(Math.sin(a) * r, Math.cos(a) * r, 1.15 + (i % 4) * 0.22); }
    { const bank = add(new THREE.TorusGeometry(32.5, 0.55, 8, 96), snow, g, 0, 0, 0, false); bank.rotation.x = Math.PI / 2; bank.scale.z = 0.7; }
    // 큰 트리(광장 가운데)
    const T0 = new THREE.Group(); g.add(T0); W.fades.push({ g: T0, x: 0, z: 0, r: 4.3, h: 14 });
    add(new THREE.CylinderGeometry(4.4, 4.7, 0.5, 48), snow, T0, 0, 0.25, 0); add(new THREE.CylinderGeometry(0.6, 0.8, 2.2, 14), trunk, T0, 0, 1.4, 0);
    const bulbs = [], BC = ['#FF5A4A', '#FFD25A', '#6FD08A', '#6FB8FF', '#FFFFFF'].map(c => std(c, { emissive: c, emissiveIntensity: 2.2, roughness: 0.4 }));
    for (let i = 0; i < 6; i++) { const r = 4.2 - i * 0.62, y = 3.0 + i * 1.75; add(new THREE.ConeGeometry(r, 3.0, 28), fir, T0, 0, y, 0); add(new THREE.ConeGeometry(r * 0.55, 1.0, 28), snow, T0, 0, y + 1.02, 0, false);
      const n = Math.round(r * 5.2); for (let k = 0; k < n; k++) { const a = k / n * 6.283 + i * 0.5, rr = r * 0.72, m = add(new THREE.SphereGeometry(0.16, 10, 8), BC[(k + i) % BC.length], T0, Math.sin(a) * rr, y - 0.72, Math.cos(a) * rr, false); bulbs.push(m); } }
    const star = add(new THREE.OctahedronGeometry(0.85), std('#FFE27A', { emissive: '#FFD23F', emissiveIntensity: 3, roughness: 0.3 }), T0, 0, 14.2, 0, false); star.scale.set(1, 1.35, 0.45);
    const tl = new THREE.PointLight('#FFD9A0', 90, 46, 1.5); tl.position.set(0, 7, 0); T0.add(tl);
    const GC = [['#B8402F', '#F6E3A1'], ['#3E6B48', '#F3F1EA'], ['#F3F1EA', '#B8402F'], ['#3F5B73', '#F6E3A1'], ['#D9A441', '#3E6B48']];
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283 + 0.2, r = 5.4 + (i % 3) * 0.35, s = 0.55 + (i % 4) * 0.14, [c1, c2] = GC[i % GC.length], bx = add(box(s, s, s), std(c1), T0, Math.sin(a) * r, 0.5 + s / 2, Math.cos(a) * r); bx.rotation.y = a; add(box(s + 0.02, s + 0.02, s * 0.2), std(c2), bx, 0, 0, 0, false); add(box(s * 0.2, s + 0.02, s + 0.02), std(c2), bx, 0, 0, 0, false); }
    // 가로등 사이 줄 전구
    for (let i = 0; i < 7; i++) { const [x0, z0] = lampPos[i], [x1, z1] = lampPos[(i + 1) % 8]; for (let k = 1; k < 14; k++) { const u = k / 14; bulbs.push(add(new THREE.SphereGeometry(0.1, 8, 6), BC[(k + i) % BC.length], g, x0 + (x1 - x0) * u, 3.1 - Math.sin(u * Math.PI) * 0.75, z0 + (z1 - z0) * u, false)); } }
    W.update.push(t => { if (!g.visible) return; const k = W.xOn == null ? 1 : W.xOn; star.rotation.y = t * 0.6; star.material.emissiveIntensity = 3 * k; tl.intensity = 90 * k; BC.forEach((m, i) => { m.emissiveIntensity = (1.5 + Math.sin(t * 2.2 + i * 1.7) * 1.1) * k; }); });   // W.xOn: 크리스마스 이벤트 시안 — 지정시간에만 불이 켜짐
    // 화사한 빛(2026-12-12 대표 — 금빛 별 · 반짝임 · 트리에서 광장 가장자리로 뻗는 전구 줄 · 따뜻한 바닥 빛). 평소에도 은은하게 켜 두고, 크리스마스 타임(W.xOn)에 가장 밝다
    { const tex = draw => { const c = document.createElement('canvas'); c.width = c.height = 128; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
      const dotT = tex(x => { const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.22, 'rgba(255,236,180,.9)'); gr.addColorStop(0.55, 'rgba(255,196,96,.28)'); gr.addColorStop(1, 'rgba(255,180,80,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); });
      const flareT = tex(x => { const gr = x.createRadialGradient(64, 64, 0, 64, 64, 40); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,232,170,.7)'); gr.addColorStop(1, 'rgba(255,200,100,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
        x.translate(64, 64); for (let i = 0; i < 8; i++) { const L = i % 2 ? 34 : 62, lg = x.createLinearGradient(0, 0, L, 0); lg.addColorStop(0, 'rgba(255,248,220,.95)'); lg.addColorStop(1, 'rgba(255,220,140,0)'); x.fillStyle = lg; x.beginPath(); x.moveTo(0, -2.6); x.lineTo(L, 0); x.lineTo(0, 2.6); x.fill(); x.rotate(Math.PI / 4); } });
      const pm = (map, size, color = '#fff') => new THREE.PointsMaterial({ map, size, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, sizeAttenuation: true });
      const pts = (arr, mat) => { const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); const p = new THREE.Points(ge, mat); p.frustumCulled = false; g.add(p); return p; };
      const rnd = (i, s) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
      // 전구 줄: 트리 꼭대기 → 가로등 여덟 개 + 그 사이 여덟 줄(광장 가장자리 기둥 없이 지붕 높이에서 끝남)
      const TOP = 13.3, strands = []; for (let i = 0; i < 16; i++) { let x1, z1, y1; if (i % 2 === 0) { [x1, z1] = lampPos[i / 2]; y1 = 3.5; } else { const [ax, az] = lampPos[(i - 1) / 2], [bx, bz] = lampPos[((i + 1) / 2) % 8], a = Math.atan2(ax + bx, az + bz); x1 = Math.sin(a) * 20.5; z1 = Math.cos(a) * 20.5; y1 = 5.2; } strands.push([x1, y1, z1]); }
      const at = (s, u) => { const [x1, y1, z1] = strands[s]; return [x1 * u, TOP + (y1 - TOP) * u - Math.sin(u * Math.PI) * 1.5, z1 * u]; };
      const cA = [], cB = []; strands.forEach(([x1, y1, z1], s) => { const n = Math.round(Math.hypot(x1, z1, TOP - y1) / 0.8); for (let k = 2; k <= n; k++) (k % 2 ? cA : cB).push(...at(s, k / n)); });
      const mA = pm(dotT, 0.62, '#FFE3A6'), mB = pm(dotT, 0.62, '#FFF4DC'); pts(cA, mA); pts(cB, mB);
      // 트리의 흰 전구 가닥(꼭대기에서 아래로 흘러내림)
      const tA = [], tB = []; for (let i = 0; i < 18; i++) { const a0 = i / 18 * 6.283; for (let k = 0; k <= 30; k++) { const u = k / 30, y = 13.4 - u * 11.0, r = 0.35 + u * 3.75 + Math.sin(u * 9 + i) * 0.08, a = a0 + u * 0.55; (k % 2 ? tA : tB).push(Math.sin(a) * r, y, Math.cos(a) * r); } }
      const mT1 = pm(dotT, 0.5, '#FFF6E2'), mT2 = pm(dotT, 0.5, '#FFE9BE'); pts(tA, mT1); pts(tB, mT2);
      // 트리의 빨간·흰 방울
      const red = std('#C8362B', { roughness: 0.35, metalness: 0.2, emissive: '#7A1410', emissiveIntensity: 0.5 }), wht = std('#FBF7EE', { roughness: 0.4, emissive: '#FFF1D6', emissiveIntensity: 0.35 }), gold = std('#F3C14B', { roughness: 0.3, metalness: 0.55, emissive: '#FFB52E', emissiveIntensity: 0.9 });
      for (let i = 0; i < 26; i++) { const u = 0.12 + rnd(i, 1) * 0.82, y = 13.4 - u * 11.0, r = 0.4 + u * 3.8, a = i * 2.39996; add(new THREE.SphereGeometry(0.24 + rnd(i, 2) * 0.14, 14, 10), [red, wht, gold][i % 3], T0, Math.sin(a) * r, y, Math.cos(a) * r, false); }
      // 금빛 별: 전구 줄에 매달려 천천히 돈다
      const sh = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283, r = i % 2 ? 0.42 : 1; sh[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); } sh.closePath();
      const starG = new THREE.ExtrudeGeometry(sh, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.07, bevelSegments: 2 }); starG.translate(0, 0, -0.08);
      const stars = [], glow = new THREE.SpriteMaterial({ map: flareT, color: '#FFE2A0', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), string = new THREE.LineBasicMaterial({ color: '#E8D9B0', transparent: true, opacity: 0.55 });
      for (let i = 0; i < 16; i++) { const u = 0.36 + rnd(i, 3) * 0.5, [x, y, z] = at(i, u), drop = 0.9 + rnd(i, 4) * 1.6, s = 0.42 + rnd(i, 5) * 0.42, h = new THREE.Group(); h.position.set(x, y - drop, z); g.add(h); if (z > 6 && Math.abs(x) < 13) h.scale.setScalar(0);   // 런웨이 앞쪽 하늘에는 별을 달지 않는다(2026-12-13 대표)
       
        const m = add(starG, gold, h, 0, 0, 0, false); m.scale.setScalar(s); const sp = new THREE.Sprite(glow); sp.scale.setScalar(s * 4.2); h.add(sp);
        g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x, y, z), new THREE.Vector3(x, y - drop + s, z)]), string)); stars.push({ m, sp, s, ph: rnd(i, 6) * 6.283 }); }
      // 큰 방울 몇 개(빨강·흰색)도 줄에 매단다
      for (let i = 0; i < 6; i++) { const s = 1 + i * 2.5 | 0, [x, y, z] = at(s % 16, 0.62 + rnd(i, 7) * 0.2), r = 0.42 + rnd(i, 8) * 0.22; add(new THREE.SphereGeometry(r, 18, 14), i % 2 ? wht : red, g, x, y - 1.0 - r, z, false); g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x, y, z), new THREE.Vector3(x, y - 1.0, z)]), string)); }
      // 꼭대기 별의 큰 빛
      const topGlow = new THREE.Sprite(glow.clone()); topGlow.position.set(0, 14.2, 0); topGlow.scale.setScalar(7); T0.add(topGlow);
      // 공중의 반짝임: 네 묶음이 서로 엇갈려 깜빡인다
      const tw = []; for (let q = 0; q < 4; q++) { const arr = []; for (let i = 0; i < 46; i++) { const a = rnd(i, 10 + q) * 6.283, r = 3 + Math.sqrt(rnd(i, 20 + q)) * 21, y = 3.2 + rnd(i, 30 + q) * 10.5 * (1 - r / 40); arr.push(Math.sin(a) * r, y, Math.cos(a) * r); } const m = pm(flareT, 1.15 + q * 0.18, q % 2 ? '#FFF2CF' : '#FFDFA0'); pts(arr, m); tw.push(m); }
      // 바닥에 번지는 따뜻한 빛
      const pool = add(new THREE.CircleGeometry(23, 48), new THREE.MeshBasicMaterial({ map: tex(x => { const gr = x.createRadialGradient(64, 64, 6, 64, 64, 64); gr.addColorStop(0, 'rgba(255,214,140,.95)'); gr.addColorStop(0.5, 'rgba(255,190,110,.45)'); gr.addColorStop(1, 'rgba(255,170,90,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), g, 0, 0.13, 0, false); pool.rotation.x = -Math.PI / 2; pool.receiveShadow = false; pool.renderOrder = 2;
      const warm = new THREE.PointLight('#FFC97A', 0, 60, 1.3); warm.position.set(0, 9, 0); g.add(warm);
      W.update.push(t => { if (!g.visible) return; const k = W.xOn == null ? 1 : W.xOn, n = W.nightK == null ? 1 : W.nightK, b = (0.62 + 0.38 * k) * (0.3 + 0.7 * n);   // b: 밝기(평소 0.62 · 타임 1, 낮에는 줄어듦)
        mA.opacity = b * (0.8 + Math.sin(t * 1.7) * 0.2); mB.opacity = b * (0.8 + Math.sin(t * 1.7 + 3.14) * 0.2); mT1.opacity = b * (0.75 + Math.sin(t * 2.3) * 0.25); mT2.opacity = b * (0.75 + Math.sin(t * 2.3 + 2.1) * 0.25);
        tw.forEach((m, q) => { m.opacity = b * Math.max(0, 0.45 + Math.sin(t * (1.3 + q * 0.37) + q * 1.9) * 0.55); });
        for (const s of stars) { s.m.rotation.y = t * 0.5 + s.ph; s.sp.material.opacity = b * 0.75; s.sp.scale.setScalar(s.s * (4 + Math.sin(t * 2 + s.ph) * 0.6)); }
        gold.emissiveIntensity = 0.5 + b * 1.1; topGlow.material.opacity = b; topGlow.scale.setScalar(6.5 + Math.sin(t * 1.4) * 0.8); { const pk = W.poolK == null ? 1 : W.poolK; pool.material.opacity = b * 0.3 * n * pk; warm.intensity = 85 * b * n * pk; } }); }
    // 눈 더미 · 눈사람
    for (let i = 0; i < 46; i++) { const a = i * 0.83, r = 22.0 + (i % 3) * 0.3, m = add(new THREE.SphereGeometry(0.45 + (i % 3) * 0.18, 12, 8), snow, g, Math.sin(a) * r, 0, Math.cos(a) * r, false); m.scale.y = 0.45; }
    for (const sx of [-1, 1]) { const m = new THREE.Group(); m.position.set(sx * 5.4, 0, 15.2); m.rotation.y = Math.PI - sx * 0.25; g.add(m);
      add(new THREE.SphereGeometry(0.75, 18, 14), snow, m, 0, 0.7, 0); add(new THREE.SphereGeometry(0.55, 18, 14), snow, m, 0, 1.72, 0); add(new THREE.SphereGeometry(0.4, 16, 12), snow, m, 0, 2.5, 0);
      for (const ex of [-1, 1]) add(new THREE.SphereGeometry(0.05, 8, 6), std('#22262B'), m, ex * 0.14, 2.6, 0.36, false); const nose = add(new THREE.ConeGeometry(0.07, 0.36, 8), std('#F08A2E'), m, 0, 2.5, 0.52, false); nose.rotation.x = Math.PI / 2;
      const sc = add(new THREE.TorusGeometry(0.4, 0.11, 8, 20), knitMat({ pattern: 'stripe', c1: sx > 0 ? '#B8402F' : '#3E6B48', c2: '#F3F1EA' }, 6, 1), m, 0, 2.14, 0); sc.rotation.x = Math.PI / 2;
      add(new THREE.CylinderGeometry(0.3, 0.42, 0.42, 14), knitMat({ pattern: 'rib', c1: sx > 0 ? '#3E6B48' : '#B8402F' }, 4, 1), m, 0, 2.95, 0); add(new THREE.SphereGeometry(0.13, 10, 8), snow, m, 0, 3.24, 0);
      W.colliders.push({ x: sx * 5.4, z: 15.2, r: 0.95, reg: 'santa' }); }
    // 원형 천막 마을(2026-12-13 대표 [이정표 #1-3] · 같은 날 고침): 트리를 가운데 두고 원 둘레를 따라 천막 열둘 — 원 밖에는 세우지 않는다. 남는 것은 트리 · 내 집 · 런웨이뿐(다른 건물·거리는 산타 마을에서 감춤, W.xGone).
    // 천막 지붕(2026-12-14 대표 확정 시안 tent_roof_v1 B안 [이정표 #1-9]): 줄무늬 없이 숲 초록·와인 두 색을 번갈아, 지붕 모양은 뾰족 · 둥근 · 이층 · 넓은 넷이 차례로 돈다(옆 천막과 모양이 겹치지 않게). 처마 띠·주름 장식은 크림, 처마 전구는 따뜻한 흰빛 한 가지, 간판은 크림 바탕. 빨강·크림 줄무늬와 색 전구로 되돌리지 말 것.
    // 천막 사이는 전구 두른 전나무 · 선물 더미 · 눈사람 · 가로등으로 나눈다.
    // 천막 하나 = 여덟 명 탁자 하나 = 한 방. 자리마다 김 나는 커피와 디저트, 탁자 가운데에는 실타래와 소품(조합이 탁자마다 달라 탁자끼리 구분된다)
    { const D = Math.PI / 180, RT = 26.6, wood = std('#6B4329'), P = (deg, r) => [Math.sin(deg * D) * r, Math.cos(deg * D) * r], M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), SC = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
      const goldM = std('#E8C36A', { emissive: '#FFB93A', emissiveIntensity: 0.6, metalness: 0.6, roughness: 0.3 }), red = '#C8372D', cream = '#FFF4DC', green = std('#2F6B4A', { roughness: 1 });
      // 같은 모양이 많은 것(전구 · 의자 · 잔 · 접시 · 디저트 · 김)은 한 덩어리로 그린다(휴대폰에서 가볍게)
      const packs = [], pack = (geo, mat, col) => { const a = { geo, mat, col, m: [], c: [] }; packs.push(a); return (x, y, z, s = 1, ry = 0, c) => { Q.setFromAxisAngle(UP, ry); M4.compose(V.set(x, y, z), Q, SC.set(s, s, s)); a.m.push(M4.clone()); if (c) a.c.push(new THREE.Color(c)); return a.m.length - 1; }; };
      const bulbI = BC.map(m => pack(new THREE.SphereGeometry(0.075, 8, 6), m)), stoolTop = pack(new THREE.CylinderGeometry(0.31, 0.31, 0.13, 14), std('#fff'), 1), stoolLeg = pack(new THREE.CylinderGeometry(0.05, 0.07, 0.46, 8), wood);
      const cupI = pack(new THREE.CylinderGeometry(0.085, 0.065, 0.13, 12), std('#fff', { roughness: 0.4 }), 1), cofI = pack(new THREE.CylinderGeometry(0.07, 0.07, 0.012, 12), std('#5A3A26', { roughness: 0.5 })), plateI = pack(new THREE.CylinderGeometry(0.15, 0.12, 0.025, 14), std('#FFFDF6', { roughness: 0.4 }));
      const cakeI = pack(new THREE.CylinderGeometry(0.085, 0.085, 0.09, 12), std('#fff', { roughness: 0.8 }), 1), topI = pack(new THREE.SphereGeometry(0.035, 8, 6), std('#fff', { roughness: 0.5 }), 1);
      const CUPC = ['#C8372D', '#FFFFFF', '#2F6B4A', '#F6D58A'], CAKE = [['#F7E3C0', '#C8372D'], ['#6B4329', '#FFFFFF'], ['#F2B8C6', '#C8372D'], ['#FFF6EC', '#2F6B4A'], ['#E9C27A', '#6B4329']];
      const steam = [];   // 김: 잔마다 두 덩이가 차례로 피어오른다
      const NAMES = ['눈송이', '루돌프', '선물', '리본', '종소리', '별빛', '은하수', '북극성', '호두까기', '진저쿠키', '코코아', '겨우살이'], DEGS = [36, 60, 84, 108, 132, 156, 204, 228, 252, 276, 300, 324];
      const YARN = ['#C8372D', '#F3E6D0', '#2F6B4A', '#E8C36A', '#8CC8EC', '#F2B8C6', '#7B5BD0', '#FFFFFF'], PAIRS = [[0, 1], [2, 3], [4, 5], [0, 3], [1, 4], [2, 5], [0, 5], [1, 2], [3, 4], [0, 2], [1, 5], [3, 5]];
      // 탁자 가운데 소품 여섯 가지 — 탁자마다 둘씩, 조합이 모두 다르다
      const PROP = [
        (t, x, z) => { add(box(0.2, 0.05, 0.2), goldM, t, x, 1.0, z, false); add(new THREE.CylinderGeometry(0.07, 0.07, 0.24, 10), std('#FFE6A8', { emissive: '#FFC766', emissiveIntensity: 2.2 }), t, x, 1.14, z, false); add(box(0.2, 0.04, 0.2), goldM, t, x, 1.29, z, false); const c = add(new THREE.ConeGeometry(0.13, 0.1, 4), goldM, t, x, 1.36, z, false); c.rotation.y = Math.PI / 4; },   // 0 등불
        (t, x, z) => { add(new THREE.CylinderGeometry(0.04, 0.05, 0.08, 8), wood, t, x, 1.01, z, false); add(new THREE.ConeGeometry(0.17, 0.22, 10), green, t, x, 1.15, z, false); add(new THREE.ConeGeometry(0.12, 0.2, 10), green, t, x, 1.3, z, false); add(new THREE.OctahedronGeometry(0.05), goldM, t, x, 1.44, z, false); },   // 1 작은 트리
        (t, x, z) => { add(new THREE.CylinderGeometry(0.17, 0.13, 0.16, 12), std('#C9A473', { roughness: 1 }), t, x, 1.05, z, false); add(new THREE.SphereGeometry(0.12, 10, 8), yarnBallMat('#F3E6D0'), t, x - 0.03, 1.17, z, false); for (const s of [-1, 1]) { const n = add(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 6), std('#E7D2A6'), t, x + s * 0.06, 1.28, z, false); n.rotation.z = s * 0.45; } },   // 2 바늘 꽂힌 바구니
        (t, x, z) => { const b = add(box(0.24, 0.2, 0.24), std('#2F6B4A'), t, x, 1.07, z, false); b.rotation.y = 0.5; add(box(0.25, 0.21, 0.06), goldM, b, 0, 0, 0, false); add(box(0.06, 0.21, 0.25), goldM, b, 0, 0, 0, false); add(new THREE.SphereGeometry(0.05, 8, 6), goldM, b, 0, 0.13, 0, false); },   // 3 선물 상자
        (t, x, z) => { add(new THREE.CylinderGeometry(0.13, 0.15, 0.07, 14), std('#8A3A2A'), t, x, 1.005, z, false); add(new THREE.SphereGeometry(0.15, 16, 12), new THREE.MeshStandardMaterial({ color: '#DFF1FF', roughness: 0.08, transparent: true, opacity: 0.45 }), t, x, 1.17, z, false); add(new THREE.ConeGeometry(0.05, 0.14, 8), green, t, x, 1.13, z, false); add(new THREE.SphereGeometry(0.05, 8, 6), snow, t, x + 0.06, 1.08, z + 0.03, false); },   // 4 스노 글로브
        (t, x, z) => { add(new THREE.CylinderGeometry(0.1, 0.075, 0.13, 12), std('#B5653A', { roughness: 1 }), t, x, 1.035, z, false); const g1 = add(new THREE.SphereGeometry(0.17, 12, 8), green, t, x, 1.14, z, false); g1.scale.y = 0.4; const r1 = add(new THREE.SphereGeometry(0.13, 10, 8), std('#D4222E'), t, x, 1.2, z, false); r1.scale.y = 0.45; add(new THREE.SphereGeometry(0.035, 8, 6), goldM, t, x, 1.25, z, false); }];   // 5 포인세티아 화분
      // 바닥: 광장 바깥 고리(21.5 ~ 31.6)는 다져진 눈길, 그 밖은 눈밭
      { const m = add(new THREE.RingGeometry(21.5, 31.6, 72), std('#E6EDF5', { roughness: 1 }), g, 0, 0.022, 0, false); m.rotation.x = -Math.PI / 2; const rim = add(new THREE.RingGeometry(31.6, 120, 72), snow, g, 0, 0.03, 0, false); rim.rotation.x = -Math.PI / 2; }
      const ROOFC = [{ m: std('#466451', { roughness: 0.9, side: THREE.DoubleSide }), hex: '#466451' }, { m: std('#88403B', { roughness: 0.9, side: THREE.DoubleSide }), hex: '#88403B' }], SHAPES = ['spike', 'dome', 'tier', 'wide'];
      const trimM = std('#F1E8D8', { roughness: 0.9, side: THREE.DoubleSide }), clothM = std('#E6D9C4', { roughness: 0.9, side: THREE.DoubleSide }), rugM = std('#B9A27F', { roughness: 1, transparent: true, opacity: 0.2 });
      const warmI = pack(new THREE.SphereGeometry(0.075, 8, 6), std('#FFE7A8', { emissive: '#FFD98A', emissiveIntensity: 2.2, roughness: 0.4 }));   // 처마·천막 사이 전구는 따뜻한 흰빛 한 가지
      const HW = 2.95, RR = 4.75, EV = RR * 0.7071;   // 기둥 자리 · 지붕 반지름 · 처마까지
      W.tents = [];
      DEGS.forEach((deg, i) => { const name = NAMES[i], [tx, tz] = P(deg, RT), t = new THREE.Group(), ry = Math.atan2(-tx, -tz); t.position.set(tx, 0, tz); t.rotation.y = ry; g.add(t);
        const c0 = Math.cos(ry), s0 = Math.sin(ry), at = (lx, lz) => [tx + lx * c0 + lz * s0, tz - lx * s0 + lz * c0];
        for (const [qx, qz] of [[-HW, -HW], [HW, -HW], [-HW, HW], [HW, HW]]) { add(new THREE.CylinderGeometry(0.08, 0.08, 2.8, 8), wood, t, qx, 1.4, qz); const [cx, cz] = at(qx, qz); W.colliders.push({ x: cx, z: cz, r: 0.13, reg: 'santa' }); }
        // 지붕: 모양 넷이 차례로, 색은 초록·와인 번갈아(처마 높이 2.8)
        const shape = SHAPES[i % 4], rc = ROOFC[i % 2], rm = rc.m, E = 2.8, RE = shape === 'wide' ? 5.2 : 4.6;
        const snowCone = (r, h, y) => add(new THREE.ConeGeometry(r, h, 24), snow, t, 0, y, 0, false);
        let top;
        if (shape === 'spike') { add(new THREE.ConeGeometry(RE, 4.0, 28), rm, t, 0, E + 2.0, 0); snowCone(RE * 0.3 + 0.06, 1.2 + 0.05, E + 4.0 - 0.6 + 0.03); top = E + 4.0; }
        else if (shape === 'dome') { const d = add(new THREE.SphereGeometry(RE, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2), rm, t, 0, E, 0); d.scale.y = 0.78;
          const cap = add(new THREE.SphereGeometry(RE + 0.04, 28, 8, 0, Math.PI * 2, 0, 0.62), snow, t, 0, E, 0, false); cap.scale.y = 0.78;
          add(new THREE.ConeGeometry(0.32, 1.1, 12), rm, t, 0, E + RE * 0.78 + 0.45, 0, false); top = E + RE * 0.78 + 1.0; }
        else if (shape === 'tier') { add(new THREE.CylinderGeometry(2.7, RE, 1.3, 28, 1, true), rm, t, 0, E + 0.65, 0);
          add(new THREE.CylinderGeometry(2.75, 2.95, 0.2, 28), snow, t, 0, E + 1.38, 0, false);
          add(new THREE.ConeGeometry(3.1, 3.0, 28), rm, t, 0, E + 1.15 + 1.5, 0); const tb = add(new THREE.TorusGeometry(3.08, 0.08, 6, 40), trimM, t, 0, E + 1.17, 0, false); tb.rotation.x = Math.PI / 2;
          snowCone(3.1 * 0.3 + 0.06, 0.9 + 0.05, E + 1.15 + 3.0 - 0.45 + 0.03); top = E + 4.15; }
        else { add(new THREE.ConeGeometry(RE, 1.6, 16), rm, t, 0, E + 0.8, 0); snowCone(RE * 0.42 + 0.06, 0.67 + 0.04, E + 1.6 - 0.335 + 0.03);
          add(new THREE.CylinderGeometry(0.04, 0.04, 2.0, 6), wood, t, 0, E + 2.6, 0, false); const fl = add(new THREE.PlaneGeometry(0.9, 0.5), trimM, t, 0.47, E + 3.35, 0, false); fl.rotation.y = 0.3; top = E + 3.6; }
        if (shape !== 'wide') add(new THREE.SphereGeometry(0.16, 12, 10), goldM, t, 0, top + 0.12, 0, false);   // 꼭대기 금빛 구슬
        // 처마: 크림 띠 + 크림 주름 장식 + 따뜻한 흰빛 전구(둥글게 한 바퀴)
        { const band = add(new THREE.TorusGeometry(RE, 0.09, 6, 48), trimM, t, 0, E, 0, false); band.rotation.x = Math.PI / 2;
          const NS = Math.round(RE * 6.2), NB = Math.round(RE * 5);
          for (let k = 0; k < NS; k++) { const a = k / NS * 6.283, m = add(new THREE.CircleGeometry(0.4, 10, Math.PI, Math.PI), trimM, t, Math.sin(a) * (RE - 0.02), E - 0.04, Math.cos(a) * (RE - 0.02), false); m.rotation.y = a; }
          for (let k = 0; k < NB; k++) { const a = (k + 0.5) / NB * 6.283, [bx, bz] = at(Math.sin(a) * (RE + 0.06), Math.cos(a) * (RE + 0.06)); warmI(bx, E - 0.3 - (k % 2) * 0.08, bz); } }
        // 여덟 명 탁자
        add(new THREE.CylinderGeometry(1.7, 1.7, 0.1, 36), std('#FFF6EC'), t, 0, 0.92, 0); add(new THREE.CylinderGeometry(1.76, 1.86, 0.36, 36, 1, true), clothM, t, 0, 0.73, 0); add(new THREE.CylinderGeometry(0.14, 0.22, 0.9, 10), wood, t, 0, 0.45, 0);
        const rug = add(new THREE.CircleGeometry(3.6, 40), rugM, t, 0, 0.034, 0, false); rug.rotation.x = -Math.PI / 2;
        // 가운데: 실타래 셋(색이 탁자마다 다름) + 소품 둘(조합이 탁자마다 다름)
        for (let k = 0; k < 3; k++) { const a = k * 2.094 + i * 0.5; add(new THREE.SphereGeometry(0.17, 12, 10), yarnBallMat(YARN[(i + k * 3) % YARN.length]), t, Math.cos(a) * 0.3, 1.13, Math.sin(a) * 0.3); }
        PROP[PAIRS[i][0]](t, -0.62, 0.12); PROP[PAIRS[i][1]](t, 0.62, -0.12);
        // 천막 아래 조명(2026-12-16 대표 — "어둡다, 예쁜 색 조명"): 천막마다 따뜻한 등 하나 + 지붕 아래 둥글게 매단 색 전구 열 개(분홍·민트·노랑·하늘·연보라)와 가운데 등
        { const pl = new THREE.PointLight('#FFD9A0', 16, 11, 1.4); pl.position.set(0, 2.45, 0); t.add(pl);
          const LC = ['#FF9EB5', '#8FE3C8', '#FFE08A', '#9CCBFF', '#CDB4FF'], NL = 10, RL = 2.75;
          W._tentBulb = W._tentBulb || LC.map(c => [new THREE.MeshBasicMaterial({ color: c }), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false })]);
          W._tentBulbG = W._tentBulbG || [new THREE.SphereGeometry(0.11, 10, 8), new THREE.SphereGeometry(0.26, 10, 8), new THREE.CylinderGeometry(0.008, 0.008, 1, 4)];
          const [gB, gH, gS] = W._tentBulbG, strM = W._tentStr = W._tentStr || new THREE.MeshBasicMaterial({ color: '#5A4A3A' });
          for (let k = 0; k < NL; k++) { const a = (k + 0.5) / NL * 6.283 + i * 0.3, drop = 0.42 + (k % 3) * 0.14, y = E - drop, x = Math.sin(a) * RL, z = Math.cos(a) * RL, [mb, mh] = W._tentBulb[(k + i) % LC.length];
            const st = add(gS, strM, t, x, E - drop / 2 + 0.05, z, false); st.scale.y = drop; add(gB, mb, t, x, y, z, false); add(gH, mh, t, x, y, z, false); }
          const [mb, mh] = W._tentBulb[2]; const st = add(gS, strM, t, 0, E + 0.1, 0, false); st.scale.y = 0.9; const cb = add(gB, mb, t, 0, E - 0.38, 0, false); cb.scale.setScalar(1.7); const ch = add(gH, mh, t, 0, E - 0.38, 0, false); ch.scale.setScalar(1.9); }
        const roofM = new Map(), roof = []; for (const m of t.children) if (m.isMesh && m.position.y >= E - 0.06) { let c = roofM.get(m.material); if (!c) { c = m.material.clone(); roofM.set(m.material, c); } m.material = c; roof.push(m); }   /* 지붕 부품(처마 띠·주름·눈 포함): 가까이 가면 사라지게 천막마다 재질을 따로(2026-12-17 대표 — 천막이 시선을 가림) */
        const lb = makeLabel(name + ' 탁자', { bg: '#FBF7EF', fg: '#22362A', h: 0.54 }); lb.position.set(0, E + 0.45, RE + 0.25); t.add(lb);
        W.colliders.push({ x: tx, z: tz, r: 1.75, reg: 'santa' }); W.tents.push({ name: name + ' 탁자', col: rc.hex, shape, x: tx, z: tz, re: RE, roof, mats: [...roofM.values()] });
        { const [px, pz] = at(0, RE + 1.3); W.places.push({ id: 'tent' + i, name: name + ' 탁자', sub: '천막 탁자 · 여덟 자리', x: px, z: pz, face: Math.atan2(tx - px, tz - pz), reg: 'santa', col: rc.hex, shape }); }   // 마을 지도에서 바로 가는 자리(천막 앞, 광장 쪽)
        for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283 + 0.39, ca = Math.cos(a), sa = Math.sin(a), [x, z] = at(ca * 2.45, sa * 2.45), col = k % 2 ? '#D9CBB5' : '#C9B89D';
          stoolTop(x, 0.5, z, 1, 0, col); stoolLeg(x, 0.23, z);
          W.seats.push({ area: 'city', x, z, y: 0.08, rot: Math.atan2(tx - x, tz - z), kind: 'table', table: 'tent' + i, tname: name + ' 탁자', tcol: rc.hex, reg: 'santa', taken: null });
          // 자리 앞: 김 나는 커피와 디저트
          const [ux, uz] = at(ca * 1.3 - sa * 0.24, sa * 1.3 + ca * 0.24), [dx, dz] = at(ca * 1.28 + sa * 0.26, sa * 1.28 - ca * 0.26), [c1, c2] = CAKE[(k + i) % CAKE.length];
          cupI(ux, 1.068, uz, 1.5, 0, CUPC[(k + i) % CUPC.length]); cofI(ux, 1.16, uz, 1.5); plateI(dx, 0.99, dz, 1.5); cakeI(dx, 1.075, dz, 1.5, 0, c1); topI(dx, 1.16, dz, 1.5, 0, c2);
          steam.push([ux, uz, (k * 0.37 + i * 0.21) % 1], [ux, uz, (k * 0.37 + i * 0.21 + 0.5) % 1]); } });
      // 천막 사이를 나누는 것들: 전구 두른 전나무 · 선물 더미 · 눈사람 · 가로등
      const snowman = (deg, r, col) => { const [x, z] = P(deg, r), m = new THREE.Group(); m.position.set(x, 0, z); m.rotation.y = Math.atan2(-x, -z); g.add(m); add(new THREE.SphereGeometry(0.7, 18, 14), snow, m, 0, 0.65, 0); add(new THREE.SphereGeometry(0.5, 18, 14), snow, m, 0, 1.6, 0); add(new THREE.SphereGeometry(0.36, 16, 12), snow, m, 0, 2.3, 0);
        const nose = add(new THREE.ConeGeometry(0.06, 0.32, 8), std('#F08A2E'), m, 0, 2.3, 0.46, false); nose.rotation.x = Math.PI / 2; for (const ex of [-1, 1]) add(new THREE.SphereGeometry(0.045, 8, 6), std('#22262B'), m, ex * 0.13, 2.4, 0.32, false);
        const sc = add(new THREE.TorusGeometry(0.36, 0.1, 8, 20), knitMat({ pattern: 'stripe', c1: col, c2: '#F3F1EA' }, 6, 1), m, 0, 1.98, 0); sc.rotation.x = Math.PI / 2; add(new THREE.CylinderGeometry(0.26, 0.36, 0.36, 12), knitMat({ pattern: 'rib', c1: col }, 4, 1), m, 0, 2.7, 0); add(new THREE.SphereGeometry(0.11, 8, 6), snow, m, 0, 2.95, 0, false); W.colliders.push({ x, z, r: 0.9, reg: 'santa' }); };
      const gifts = (deg, r, n) => { const [x, z] = P(deg, r); [[0, 0, 0.9, 0], [0.9, 0.3, 0.6, 0], [-0.75, 0.5, 0.55, 0], [0.05, 0, 0.5, 0.9]].forEach(([ox, oz, s, y], k) => { const [c1, c2] = GC[(k + n) % GC.length], bx = add(box(s, s, s), std(c1), g, x + ox, y + s / 2, z + oz); add(box(s + 0.02, s + 0.02, s * 0.2), std(c2), bx, 0, 0, 0, false); add(box(s * 0.2, s + 0.02, s + 0.02), std(c2), bx, 0, 0, 0, false); }); W.colliders.push({ x, z, r: 1.1, reg: 'santa' }); };
      const litFir = (deg, r, s) => { const [x, z] = P(deg, r); firAt(x, z, s); for (let b = 0; b < 14; b++) { const a = b * 2.4, h = 0.5 + b * 0.15, rr = (1.1 - b * 0.07) * s * 1.3; bulbI[b % 5](x + Math.cos(a) * rr, h * s * 2.2, z + Math.sin(a) * rr, 0.9); } W.colliders.push({ x, z, r: 0.5 * s + 0.2, reg: 'santa' }); };
      const lamp = (deg, r) => { const [x, z] = P(deg, r), m = new THREE.Group(); m.position.set(x, 0, z); g.add(m); add(new THREE.CylinderGeometry(0.08, 0.12, 3.3, 10), std('#3D4A40', { roughness: 0.5 }), m, 0, 1.65, 0); add(new THREE.SphereGeometry(0.3, 14, 12), std('#FFF6DA', { emissive: '#FFD98A', emissiveIntensity: 1.6 }), m, 0, 3.5, 0, false); add(new THREE.ConeGeometry(0.38, 0.24, 12), std('#3D4A40'), m, 0, 3.84, 0);
        const w = add(new THREE.TorusGeometry(0.2, 0.06, 6, 14), green, m, 0, 2.5, 0.1, false); add(new THREE.SphereGeometry(0.06, 8, 6), std(red), m, 0, 2.3, 0.14, false); m.rotation.y = Math.atan2(-x, -z); W.colliders.push({ x, z, r: 0.28, reg: 'santa' }); W.fades.push({ g: m, x, z, r: 0.5, h: 4 }); };
      const GAPS = [48, 72, 96, 120, 144, 216, 240, 264, 288, 312];
      GAPS.forEach((deg, k) => { const kind = k % 3;
        if (kind === 0) { litFir(deg, 28.6, 0.95); gifts(deg, 25.0, k); } else if (kind === 1) { snowman(deg, 27.6, k % 2 ? '#C8372D' : '#2F6B4A'); litFir(deg - 2.2, 29.9, 0.6); litFir(deg + 2.4, 29.6, 0.7); } else { litFir(deg, 29.2, 0.8); gifts(deg + 0.6, 26.6, k + 2); }
        lamp(deg, 23.3); });
      litFir(24.5, 27.6, 0.9); litFir(335.5, 27.6, 0.9); gifts(21.5, 24.6, 1); gifts(338.5, 24.6, 3); lamp(26, 23.3); lamp(334, 23.3); litFir(167.5, 29.3, 0.75); litFir(192.5, 29.3, 0.75);
      // 천막에서 천막으로 이어지는 전구 줄(가로등을 거쳐 늘어진다)
      for (let k = 0; k + 1 < DEGS.length; k++) { const d0 = DEGS[k], d1 = DEGS[k + 1]; if (d1 - d0 > 30) continue; for (let q = 1; q < 10; q++) { const v = q / 10, [x, z] = P(d0 + 6.5 + (d1 - d0 - 13) * v, 23.3 + Math.cos((v - 0.5) * Math.PI) * 0.0); warmI(x, 3.25 - Math.sin(v * Math.PI) * 0.0 - Math.abs(Math.sin(v * 2 * Math.PI)) * 0.35, z); } }
      // 내 집(산타 마을): 원 둘레의 통나무 오두막 — 들어가면 지금의 내 집 그대로
      { const [hx, hz] = P(180, 27.3), h = new THREE.Group(); h.position.set(hx, 0, hz); h.rotation.y = Math.atan2(-hx, -hz); g.add(h);
        const wl = std('#8A3A2A', { roughness: 0.95 }), wm = std('#FFE6A8', { emissive: '#FFC766', emissiveIntensity: 1.1 });
        add(box(6.2, 3.3, 4.6), wl, h, 0, 1.65, 0); const sh = new THREE.Shape(); sh.moveTo(-3.6, 0); sh.lineTo(3.6, 0); sh.lineTo(0, 2.2); sh.closePath(); const rg = new THREE.ExtrudeGeometry(sh, { depth: 5.4, bevelEnabled: false }); rg.translate(0, 0, -2.7); add(rg, W.snowRoof, h, 0, 3.3, 0);
        add(box(1.25, 2.15, 0.12), std('#5A3A26', { roughness: 0.6 }), h, 0, 1.08, 2.33, false); add(new THREE.SphereGeometry(0.07, 8, 6), goldM, h, 0.42, 1.05, 2.42, false); for (const sx of [-1, 1]) { add(box(1.25, 1.15, 0.1), wm, h, sx * 2.0, 1.95, 2.33, false); add(box(1.4, 0.1, 0.16), snow, h, sx * 2.0, 1.34, 2.38, false); }
        const wr = add(new THREE.TorusGeometry(0.34, 0.1, 8, 20), std('#2F6B4A', { roughness: 1 }), h, 0, 1.55, 2.47, false); add(new THREE.SphereGeometry(0.09, 8, 6), std('#C8372D'), h, 0, 1.22, 2.53, false); W.home.door = h;   // 화환은 문짝에 — 문틀 둘레는 크리스마스 가랜드·줄 전구 자리(2026-12-14 대표 [이정표 #1-17])
        add(box(0.7, 1.5, 0.7), std('#6B4A3A'), h, 1.9, 4.9, -0.6); add(box(0.86, 0.16, 0.86), snow, h, 1.9, 5.7, -0.6, false);
        for (let k = 0; k <= 12; k++) add(new THREE.SphereGeometry(0.07, 8, 6), BC[1], h, -3.0 + k * 0.5, 3.18, 2.4, false);
        const lb = makeLabel('내 집', { bg: '#3E6B48', fg: '#fff', h: 0.66 }); lb.position.set(0, 3.95, 2.9); h.add(lb);
        const [zx, zz] = P(180, 23.9), face = Math.PI, shop = { name: '내 집', type: 'home', st: '산타 마을', x: zx, z: zz, face, mine: true };
        W.boxes.push({ x: hx, z: hz, rot: h.rotation.y, hw: 3.3, hd: 2.5, reg: 'santa' });
        W.zones.push({ id: 'shop', shop, x: zx, z: zz + 0.6, r: 2.2, label: '내 집 들어가기', area: 'city', reg: 'santa' });
        W.places.push({ id: 'xhome', name: '내 집', sub: '포근하게 쉬는 곳', x: zx, z: zz, face, reg: 'santa' }); }
      // 한 덩어리로 그릴 것들을 실제로 만든다
      for (const a of packs) { if (!a.m.length) continue; const im = new THREE.InstancedMesh(a.geo, a.mat, a.m.length); a.m.forEach((m, k) => { im.setMatrixAt(k, m); if (a.c.length) im.setColorAt(k, a.c[k]); }); im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.castShadow = false; im.receiveShadow = true; im.frustumCulled = false; g.add(im); }
      // 김: 잔 위로 피어올라 커지며 사라진다
      { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d'), gr = c.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(0.5, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, 64, 64); const ft = new THREE.CanvasTexture(cv);
        const N = steam.length, arr = new Float32Array(N * 3), ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.BufferAttribute(arr, 3)); const pm = new THREE.PointsMaterial({ map: ft, size: 0.42, color: '#fff', transparent: true, opacity: 0.8, depthWrite: false, sizeAttenuation: true }), pts = new THREE.Points(ge, pm); pts.frustumCulled = false; g.add(pts);
        W.update.push(t => { if (!g.visible) return; for (let k = 0; k < N; k++) { const s = steam[k], u = (t * 0.45 + s[2]) % 1; arr[k * 3] = s[0] + Math.sin(u * 5 + k) * 0.05; arr[k * 3 + 1] = 1.24 + u * 0.7; arr[k * 3 + 2] = s[1] + Math.cos(u * 4 + k) * 0.05; } ge.attributes.position.needsUpdate = true; });
        // 천막 지붕 높이에 떠 있는 금빛 반짝임(마을 한 바퀴)
        const pa = []; for (let k = 0; k < 260; k++) { const [x, z] = P(28 + (k * 47 % 304), 22 + (k * 31 % 90) / 10); pa.push(x, 3.4 + (k * 17 % 100) / 100 * 4, z); } const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(pa, 3)); const dm = new THREE.PointsMaterial({ map: ft, size: 0.3, color: '#FFD27A', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), dp = new THREE.Points(dg, dm); dp.frustumCulled = false; g.add(dp);
        W.update.push(t => { if (!g.visible) return; dm.opacity = 0.55 + Math.sin(t * 1.7) * 0.3; }); }
      W.xwalk = []; W.xst = [];
    }
    // 멀리 설산
    for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283 + 0.3, r = 150 + (i % 3) * 22, h = 46 + (i % 4) * 16, x = Math.sin(a) * r, z = Math.cos(a) * r; add(new THREE.ConeGeometry(44 + (i % 3) * 12, h, 7), std('#5E6F96', { roughness: 1, flatShading: true }), g, x, h / 2 - 6, z, false); add(new THREE.ConeGeometry(17 + (i % 3) * 4, h * 0.36, 7), std('#EEF3FA', { roughness: 1, flatShading: true }), g, x, h - 6 - h * 0.18 + 0.4, z, false); }
    // 오로라
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const c2 = cv.getContext('2d');
    for (let x = 0; x < 256; x++) { const k = 0.35 + 0.65 * Math.abs(Math.sin(x * 0.09) * Math.sin(x * 0.023 + 1)); const gr = c2.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(120,255,190,0)'); gr.addColorStop(0.45, `rgba(110,255,170,${0.55 * k})`); gr.addColorStop(0.8, `rgba(120,160,255,${0.3 * k})`); gr.addColorStop(1, 'rgba(160,120,255,0)'); c2.fillStyle = gr; c2.fillRect(x, 0, 1, 128); }
    const at = new THREE.CanvasTexture(cv); at.colorSpace = THREE.SRGBColorSpace; at.wrapS = THREE.RepeatWrapping; const auro = [];
    for (let i = 0; i < 3; i++) { const geo = new THREE.PlaneGeometry(420, 70, 60, 1), p = geo.attributes.position; for (let v = 0; v < p.count; v++) { const x = p.getX(v); p.setZ(v, Math.sin(x * 0.018 + i * 2) * 26 + Math.sin(x * 0.05 + i) * 6); }
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: at.clone(), transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.material.map.needsUpdate = true; m.position.set(-40 + i * 50, 118 + i * 16, -230 - i * 30); m.rotation.x = 0.35; g.add(m); auro.push(m); }
    W.update.push(t => { if (!g.visible) return; auro.forEach((m, i) => { m.material.map.offset.x = t * (0.006 + i * 0.003); m.material.opacity = 0.5 + Math.sin(t * 0.3 + i * 2) * 0.25; }); });
  }
  W.B = B;
  return W;
}
