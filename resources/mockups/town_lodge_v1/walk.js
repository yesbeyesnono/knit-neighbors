// 통나무 카페를 직접 걸어 다니며 보기 — lodge.js 가 만든 장면을 받아 움직임 · 시선 · 앉기만 맡는다
export function start({ THREE, R, sc, cam, cv, W, Z0, Z1, H, tables, people, doors, hp, FX, man, D, fit }) {
  const $ = id => document.getElementById(id), touch = matchMedia('(pointer:coarse)').matches;
  sc.background = new THREE.Color('#BFE0F0'); sc.fog = new THREE.Fog('#DCECF2', 30, 60);
  for (const a of people) if (a.nm) a.setName(a.nm);
  const taken = people.map(a => a.group.position);

  // 움직이지 않는 것은 재질별로 하나로 합친다(그리는 횟수를 줄임). 지붕은 따로 모아 '바닥'을 볼 때 걷는다
  const top = new THREE.Group(), body = new THREE.Group(), keep = new Set([...people.map(a => a.group), hp.fire, hp.tree, ...doors.map(d => d[0])]);
  { sc.updateMatrixWorld(true); const by = new Map(), gone = [], c = new THREE.Vector3();
    const go = o => { if (keep.has(o)) return; if (o.isMesh) { const m = o.material; c.setFromMatrixPosition(o.matrixWorld); if (c.z > Z1 - 0.3 && Math.abs(c.x) < W / 2 + 1) o.castShadow = false; const k = [c.y > H - 0.15 && c.z < Z1 + 3 ? 'T' : 'B', m.type, m.color?.getHex(), m.map?.uuid, m.map ? m.uuid : '', m.emissive?.getHex(), m.emissiveIntensity, m.roughness, m.metalness, m.opacity, m.side, o.castShadow].join(); if (!by.has(k)) by.set(k, []); by.get(k).push(o); gone.push(o); } o.children.forEach(go); };
    sc.children.forEach(go);
    for (const [k, list] of by) { const P = [], N = [], U = []; for (const o of list) { const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld); for (const v of g.attributes.position.array) P.push(v); for (const v of g.attributes.normal.array) N.push(v); for (const v of g.attributes.uv.array) U.push(v); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
      const m = new THREE.Mesh(g, list[0].material); m.castShadow = list[0].castShadow; m.receiveShadow = list[0].receiveShadow; (k[0] === 'T' ? top : body).add(m); }
    for (const o of gone) o.removeFromParent(); sc.add(top, body); }

  // 나
  const me = man('나', D.ME.look, fit('s9', 'h3'), 0, 2.6, Math.PI, 'idle'); me.setName('나', 'me'); me.speed = 2.6; me.group.traverse(o => { o.castShadow = false; });
  const pos = me.group.position, blob = new THREE.Mesh(new THREE.CircleGeometry(0.36, 24), new THREE.MeshBasicMaterial({ color: '#3A2A18', transparent: true, opacity: 0.22, depthWrite: false })); blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03; me.group.add(blob);

  // 부딪히는 것
  const circ = [[-2.35, Z0 + 1.1, 0.8]], rect = [[3.4, 4.5, -7.6, -2.4], [-1.6, 1.6, Z0, Z0 + 1.55], [-2.75, 2.15, -5.6, -4.2], [-5.8, -4.85, 3.1, 5.7], [2.2, 4.2, 6.05, 7], [-4.2, -2.2, 6.05, 7], [4.45, 5.8, 0.8, 3.75]], seats = [];
  for (const T of tables) { if (T.n < 8) circ.push([T.x, T.z, T.rad]); for (const [x, z, ry] of T.seats) { circ.push([x, z, 0.26]); if (!taken.some(q => Math.hypot(q.x - x, q.z - z) < 0.2)) seats.push([x, z, ry]); } }
  for (const z of [-6.7, -5, -3.3]) circ.push([2.9, z, 0.24]); for (const e of [-1, 1]) circ.push([e * 1.8, Z1 + 2.2, 0.15]);
  for (const [x, z] of [[-11, -4], [-13, 3], [10.5, -2], [12, 5], [-9.5, -12], [9, -13], [3, -16]]) circ.push([x, z, 1]);
  const me_r = 0.24, X = W / 2 - 0.4, push = () => { for (let n = 0; n < 3; n++) {
    for (const [x, z, q] of circ) { const dx = pos.x - x, dz = pos.z - z, d = Math.hypot(dx, dz) || 0.001, m = q + me_r; if (d < m) { pos.x = x + dx / d * m; pos.z = z + dz / d * m; } }
    const boxes = [...rect, [-W / 2 - 0.3, -X, Z0, Z1], [X, W / 2 + 0.3, Z0, Z1], [-W / 2, W / 2, Z0 - 0.3, Z0 + 0.4], [-W / 2 - 0.3, -0.98, Z1 - 0.25, Z1 + 0.25], [0.98, W / 2 + 0.3, Z1 - 0.25, Z1 + 0.25]];
    for (const [a, b, c, d] of boxes) { const l = pos.x - (a - me_r), r = b + me_r - pos.x, u = pos.z - (c - me_r), v = d + me_r - pos.z; if (l > 0 && r > 0 && u > 0 && v > 0) { const m = Math.min(l, r, u, v); if (m === l) pos.x -= l; else if (m === r) pos.x += r; else if (m === u) pos.z -= u; else pos.z += v; } }
  } pos.x = Math.max(-18, Math.min(18, pos.x)); pos.z = Math.max(-20, Math.min(20, pos.z)); };

  // 조작: 방향키 · WASD / 끌기 / 바닥 누르기 / 휠
  const keys = new Set(), MAP = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
  let yaw = 0, pitch = 0.2, dist = 5.2, goal = null, view = null, seat = null, back = null, stuck = 0;
  const walkMode = () => { if (view) { view = null; mark(); } }, stand = () => { if (!seat) return; seat = null; pos.copy(back); pos.y = 0; me.mode = 'idle'; };
  addEventListener('keydown', e => { if (e.target === $('say')) { if (e.key === 'Escape') cv.focus(); return; } if (e.key === 'Enter' && e.target === cv) { e.preventDefault(); $('say').focus(); return; } const k = MAP[e.code]; if (!k || e.ctrlKey || e.metaKey) return; e.preventDefault(); keys.add(k); goal = null; walkMode(); stand(); }); addEventListener('keyup', e => keys.delete(MAP[e.code])); addEventListener('blur', () => keys.clear());
  let dn = null; const ray = new THREE.Raycaster(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  cv.addEventListener('pointerdown', e => { if (dn) return; dn = { id: e.pointerId, x: e.clientX, y: e.clientY, m: 0 }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (!dn || e.pointerId !== dn.id) return; const dx = e.clientX - dn.x, dy = e.clientY - dn.y; dn.m += Math.abs(dx) + Math.abs(dy); dn.x = e.clientX; dn.y = e.clientY; if (dn.m > 6) { walkMode(); yaw -= dx * 0.005; pitch = Math.max(-0.75, Math.min(1.1, pitch + dy * 0.004)); } });
  cv.addEventListener('pointercancel', () => { dn = null; });
  cv.addEventListener('pointerup', e => { if (!dn || e.pointerId !== dn.id) return; const tap = dn.m <= 6; dn = null; if (!tap) return; ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), cam); const p = ray.ray.intersectPlane(floor, new THREE.Vector3()); if (p && p.distanceTo(cam.position) < 30) { stand(); goal = p; stuck = 0; walkMode(); } });
  cv.addEventListener('wheel', e => { e.preventDefault(); dist = Math.max(2.2, Math.min(9, dist + e.deltaY * 0.004)); }, { passive: false });

  // 방향별로 바로 보기
  const V = { walk: ['걷기'], front: ['앞', [0, 2.7, 4.6], [0, 2.2, -9]], backw: ['뒤', [0, 2.7, -3.2], [0, 2.4, 7]], left: ['왼쪽', [4.9, 2.9, -0.9], [-5.8, 1.6, -0.9]], right: ['오른쪽', [-5, 2.9, -0.8], [5.8, 1.6, -0.8]], up: ['천장', [0, 1.4, 4], [0, 6.4, -2.6]], down: ['바닥', [0, 23.5, -0.3], [0, 0, -0.4]], out: ['바깥', [-13.5, 6.2, 21], [-0.6, 3.4, 0]] };
  $('views').innerHTML = Object.entries(V).map(([k, v]) => `<button data-v="${k}">${v[0]}</button>`).join('');
  const mark = () => { for (const b of $('views').children) { const on = b.dataset.v === (view || 'walk'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } top.visible = view !== 'down'; };
  $('views').onclick = e => { const k = e.target.dataset.v; if (!k) return; view = k === 'walk' ? null : k; goal = null; snap = true; mark(); cv.focus(); };
  $('help').textContent = touch ? '바닥을 누르면 걸어가요 · 화면을 끌면 둘러봐요' : '방향키로 걷기 · 마우스로 끌어 둘러보기 · 바닥을 눌러 이동 · 엔터로 말하기';
  $('sit').onclick = () => { if (seat) { stand(); return; } const q = near(); if (!q) return; back = pos.clone(); seat = q; goal = null; pos.set(q[0], 0.08, q[1]); me.group.rotation.y = q[2]; me.mode = 'knit'; yaw = q[2] + Math.PI + 0.7; pitch = 0.42; walkMode(); cv.focus(); };
  const near = () => { let b = null, m = 1.05; for (const q of seats) { const d = Math.hypot(q[0] - pos.x, q[1] - pos.z); if (d < m) { m = d; b = q; } } return b; };

  // 말하기: 내 머리 위 말풍선 + 왼쪽 대화 줄. 가까운 꾸민 이웃이 정해 둔 말로 대답한다(시안용 — 어디에도 저장 · 전송하지 않음)
  const line = (n, t) => { const p = document.createElement('p'), b = document.createElement('b'); b.textContent = n; p.append(b, t); $('log').append(p); while ($('log').children.length > 5) $('log').firstChild.remove(); };
  const ANS = ['반가워요! 여기 앉아서 같이 떠요', '저는 지금 목도리를 뜨고 있어요', '벽난로 앞이라 참 따뜻해요', '어떤 실로 뜨고 계세요?', '천천히 떠도 괜찮아요', '색이 정말 곱네요']; let ai = 0;
  $('talk').querySelector('form').onsubmit = e => { e.preventDefault(); const t = $('say').value.trim(); if (!t) return; $('say').value = ''; walkMode(); me.say(t, 6); line('나', t); if (!touch) cv.focus();
    const q = people.filter(a => a.nm && a !== me).map(a => [a.group.position.distanceTo(pos), a]).sort((a, b) => a[0] - b[0])[0]; if (q && q[0] < 4.5) setTimeout(() => { const r = ANS[ai++ % ANS.length]; q[1].say(r, 6); line(q[1].nm, r); }, 1400); };
  if (window.visualViewport) { const kb = () => { $('talk').style.transform = `translateY(-${Math.max(0, innerHeight - visualViewport.height - visualViewport.offsetTop - 70)}px)`; }; visualViewport.addEventListener('resize', kb); visualViewport.addEventListener('scroll', kb); }

  // 카메라가 벽을 뚫지 않게: 안이면 방 안으로, 밖이면 집 밖으로
  const eye = new THREE.Vector3(), see = new THREE.Vector3(), cp = new THREE.Vector3(), cs = new THREE.Vector3(); let snap = true;
  const okCam = (p, ins) => ins ? Math.abs(p.x) < W / 2 - 0.45 && p.z > Z0 + 0.6 && p.z < Z1 - 0.35 && p.y > 0.25 && p.y < H + (1 - Math.abs(p.x) / (W / 2)) * 2.6 - 0.2 : p.y > 0.25 && !(Math.abs(p.x) < W / 2 + 1 && p.z > Z0 - 1 && p.z < Z1 + 0.35 && p.y < 9);
  const fitCam = () => { const w = innerWidth, h = innerHeight; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }; addEventListener('resize', fitCam); fitCam();
  R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = true; mark();

  const clock = new THREE.Clock(); let T = 0;
  const step = dt => { T += dt;
    let mx = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0), mz = (keys.has('d') ? 1 : 0) - (keys.has('u') ? 1 : 0), dir = null;
    if (mx || mz) dir = Math.atan2(mx, mz) + yaw; else if (goal) { const dx = goal.x - pos.x, dz = goal.z - pos.z; if (Math.hypot(dx, dz) < 0.12) goal = null; else dir = Math.atan2(dx, dz); }
    if (!seat) { if (dir !== null) { const x = pos.x, z = pos.z, v = 2.9 * dt; pos.x += Math.sin(dir) * v; pos.z += Math.cos(dir) * v; push(); if (goal && Math.hypot(pos.x - x, pos.z - z) < v * 0.25) { stuck += dt; if (stuck > 0.4) goal = null; } else stuck = 0; let d = dir - me.group.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); me.group.rotation.y += d * Math.min(1, dt * 12); me.mode = 'walk'; } else me.mode = 'idle'; }
    for (const [g, e] of doors) { const on = Math.abs(pos.x) < 1.6 && Math.abs(pos.z - Z1) < 2.2; g.rotation.y += ((on ? e * 1.75 : 0) - g.rotation.y) * Math.min(1, dt * 6); }
    for (const a of people) a.update(dt); FX.homeStep(hp, T);
    const b = $('sit'), q = !view && (seat || (!dir && near())); b.hidden = !q; b.textContent = seat ? '일어나기' : '여기 앉기';
    if (view) { eye.set(...V[view][1]); see.set(...V[view][2]); me.group.visible = true; }
    else { const hy = pos.y + (seat ? 1.05 : 1.45), ins = pos.z < Z1 && pos.z > Z0 && Math.abs(pos.x) < W / 2; see.set(pos.x, hy, pos.z); let d = 0; const c = Math.cos(pitch), full = seat ? Math.min(dist, 4.2) : dist; for (let k = 0.15; k <= full; k += 0.15) { eye.set(pos.x + Math.sin(yaw) * c * k, hy + Math.sin(pitch) * k, pos.z + Math.cos(yaw) * c * k); if (!okCam(eye, ins)) break; d = k; } eye.set(pos.x + Math.sin(yaw) * c * d, hy + Math.sin(pitch) * d, pos.z + Math.cos(yaw) * c * d); see.addScaledVector(new THREE.Vector3(-Math.sin(yaw) * c, -Math.sin(pitch), -Math.cos(yaw) * c), 3); me.group.visible = d > 0.9; }
    const f = snap ? 1 : 1 - Math.exp(-dt * 14); snap = false; cp.lerp(eye, f); cs.lerp(see, f); cam.position.copy(cp); cam.fov = view === 'out' ? 42 : view === 'up' ? 72 : view === 'down' ? 50 : 60; if (cam.aspect < 1) cam.fov = Math.min(88, cam.fov * 1.3); cam.updateProjectionMatrix(); cam.up.set(0, view === 'down' ? 0 : 1, view === 'down' ? -1 : 0); cam.lookAt(cs);
    R.render(sc, cam); };
  const loop = () => { requestAnimationFrame(loop); step(Math.min(0.05, clock.getDelta())); };
  for (let i = 0; i < 40; i++) people.forEach(a => a.update(0.05)); step(0.01); loop(); $('wait').hidden = true; cv.focus({ preventScroll: true });
  window.LG = { step, pos, info: () => R.info.render, keys, get yaw() { return yaw; }, set yaw(v) { yaw = v; } };
}
