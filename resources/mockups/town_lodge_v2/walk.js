// 뜨개 카페를 직접 걸어 다니며 보기 — lodge.js 가 만든 장면을 받아 움직임 · 시선 · 앉기만 맡는다
export function start({ THREE, R, sc, cam, cv, W, Z0, Z1, H, IX, bench, tables, boxes, plants, board: BD, people, doors, man, D, fit, outT }) {
  const $ = id => document.getElementById(id), touch = matchMedia('(pointer:coarse)').matches;
  sc.background = new THREE.Color('#CBE6F0'); sc.fog = new THREE.Fog('#DDEBE4', 32, 66);
  for (const a of people) if (a.nm) a.setName(a.nm);
  const taken = people.map(a => a.group.position);

  // 움직이지 않는 것은 재질별로 하나로 합친다(그리는 횟수를 줄임). 지붕은 따로 모아 '바닥'을 볼 때 걷는다
  const top = new THREE.Group(), body = new THREE.Group(), keep = new Set([...people.map(a => a.group), ...doors.map(d => d[0])]);
  { sc.updateMatrixWorld(true); const by = new Map(), gone = [], c = new THREE.Vector3();
    const go = o => { if (keep.has(o)) return; if (o.isMesh) { const m = o.material; c.setFromMatrixPosition(o.matrixWorld); if (c.z > Z1 - 0.3 && Math.abs(c.x) < W / 2 + 1) o.castShadow = false; const k = [c.y > H - 0.25 && c.z < Z1 + 3 ? 'T' : 'B', m.type, m.color?.getHex(), m.map?.uuid, m.map ? m.uuid : '', m.emissive?.getHex(), m.emissiveIntensity, m.roughness, m.metalness, m.opacity, m.blending, m.side, o.castShadow].join(); if (!by.has(k)) by.set(k, []); by.get(k).push(o); gone.push(o); } o.children.forEach(go); };
    sc.children.forEach(go);
    for (const [k, list] of by) { const P = [], N = [], U = []; for (const o of list) { const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld); for (const v of g.attributes.position.array) P.push(v); for (const v of g.attributes.normal.array) N.push(v); for (const v of g.attributes.uv.array) U.push(v); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
      const m = new THREE.Mesh(g, list[0].material); m.castShadow = list[0].castShadow; m.receiveShadow = list[0].receiveShadow; (k[0] === 'T' ? top : body).add(m); }
    for (const o of gone) o.removeFromParent(); sc.add(top, body); }

  // 창밖: 이른 봄 — 언덕과 꽃나무가 흔들리고 꽃잎이 날린다(창문 모두가 이 그림 하나를 함께 씀)
  const win = (() => { const c = outT.image, S = 512, g = c.getContext('2d'), bg = document.createElement('canvas'); bg.width = bg.height = S; const b = bg.getContext('2d');
    const gr = b.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, '#A9D6EA'); gr.addColorStop(0.6, '#EEF6EE'); b.fillStyle = gr; b.fillRect(0, 0, S, S);
    for (const [y, a, col] of [[300, 40, '#BCD3B4'], [335, 28, '#A8C598'], [380, 16, '#97B982']]) { b.fillStyle = col; b.beginPath(); b.moveTo(0, S); for (let x = 0; x <= S; x += 8) b.lineTo(x, y - Math.sin(x / S * 6.283 + a) * a); b.lineTo(S, S); b.fill(); }
    b.fillStyle = '#D8C7A8'; b.beginPath(); b.moveTo(215, S); b.quadraticCurveTo(300, 430, 262, 360); b.lineTo(280, 360); b.quadraticCurveTo(345, 430, 300, S); b.fill();
    const tree = (x, y, h, sw, col) => { g.save(); g.translate(x, y); g.transform(1, 0, sw, 1, 0, 0); g.fillStyle = '#7A5A42'; g.fillRect(-h * 0.03, -h * 0.5, h * 0.06, h * 0.5); for (const [a, d, q, k] of [[-0.2, -0.55, 0.19, 0], [0.2, -0.57, 0.2, 0], [0, -0.78, 0.23, 1], [0.02, -0.55, 0.2, 1]]) { g.fillStyle = col[k]; g.beginPath(); g.arc(a * h, d * h, q * h, 0, 7); g.fill(); } g.restore(); }, PK = ['#EDB9C4', '#F6D3DA'], GN = ['#86A96C', '#9DBD80'];
    const cl = (x, y, k) => { g.fillStyle = 'rgba(255,255,255,.85)'; for (const [a, d, q] of [[0, 0, 20], [24, 4, 15], [-24, 5, 14], [8, -10, 16]]) { g.beginPath(); g.arc(x + a * k, y + d * k, q * k, 0, 7); g.fill(); } };
    const fl = Array.from({ length: 34 }, (_, i) => [Math.random() * S, Math.random() * S, 1.6 + (i % 3)]); let last = -1;
    return t => { if (t - last < 0.066) return; const dt = last < 0 ? 0 : t - last; last = t; g.drawImage(bg, 0, 0); cl((t * 5 + 90) % (S + 120) - 60, 90, 1.2); cl((t * 3 + 380) % (S + 120) - 60, 150, 0.9); const w = Math.sin(t * 0.9) * 0.02; tree(70, 372, 130, w, GN); tree(200, 356, 100, w * 1.2, PK); tree(430, 372, 140, w, PK); tree(120, 500, 260, w * 1.4, PK); tree(440, 512, 230, w * 1.3, GN);
      g.fillStyle = '#FBE3E8'; for (const f of fl) { f[1] += dt * (14 + f[2] * 8); f[0] += dt * 12 + Math.sin(t * 1.2 + f[2] * 9 + f[1] * 0.02) * 0.7; if (f[1] > S) { f[1] = -4; f[0] = Math.random() * S; } g.beginPath(); g.ellipse((f[0] + S) % S, f[1], f[2] * 1.5, f[2] * 0.8, t + f[2] * 5, 0, 7); g.fill(); } outT.needsUpdate = true; }; })();

  // 모임 일정 칠판 — 누르면 목록, 하나를 누르면 자세히
  let meets = [{ title: '금요일 낮 뜨개 모임', place: '동네 빵집', at: '2027-01-08T11:30', n: 3, cap: 6, dur: 120 }, { title: '토요일 뜨개 모임', place: '골목 카페', at: '2027-01-09T14:00', n: 2, cap: 4, dur: 120 }, { title: '처음 뜨는 코바늘', place: '작은 공방', at: '2027-01-16T13:00', n: 4, cap: 8, dur: 90 }], real = false;
  const bc = document.createElement('canvas'); bc.width = 854; bc.height = 512; const bT = new THREE.CanvasTexture(bc); bT.colorSpace = THREE.SRGBColorSpace; bT.anisotropy = 4;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(BD.w, BD.h), new THREE.MeshBasicMaterial({ map: bT })); board.position.set(IX - 0.06, BD.y + 0.1, BD.z); board.rotation.y = -Math.PI / 2; sc.add(board);
  const when = m => { const d = new Date(m.at), w = '일월화수목금토'[d.getDay()], h = d.getHours(), mi = d.getMinutes(); return { d, md: `${d.getMonth() + 1}월 ${d.getDate()}일`, w, tm: `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}시${mi ? ` ${mi}분` : ''}` }; };
  const cut = (g, t, w) => { while (g.measureText(t).width > w) t = t.slice(0, -2) + '…'; return t; };
  const drawBoard = () => { const g = bc.getContext('2d'); g.fillStyle = '#22362A'; g.fillRect(0, 0, 854, 512); g.strokeStyle = '#A9825A'; g.lineWidth = 14; g.strokeRect(0, 0, 854, 512); const F = 'Jua,"Noto Sans KR","Noto Sans CJK KR",sans-serif'; g.textAlign = 'center'; g.fillStyle = '#F6D58A'; g.font = '58px ' + F; g.fillText('다가오는 모임', 427, 92); g.textAlign = 'left';
    meets.slice(0, 3).forEach((m, i) => { const q = when(m), y = 184 + i * 110; g.fillStyle = '#F6D58A'; g.font = '46px ' + F; g.fillText(`${q.d.getMonth() + 1}/${q.d.getDate()} ${q.w}`, 52, y); g.fillStyle = '#fff'; g.fillText(cut(g, m.title, 560), 250, y); g.fillStyle = '#C9D8C4'; g.font = '33px ' + F; g.fillText(cut(g, `${q.tm} · ${m.place}`, 560), 250, y + 44); }); if (meets.length < 3) { g.textAlign = 'center'; g.fillStyle = '#F6D58A'; g.font = '32px ' + F; g.fillText('눌러서 자세히 보기', 427, 452); } bT.needsUpdate = true; };
  const mk = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; }, sheet = $('sheet');
  const head = t => { const x = mk('button', '', '닫기'); x.onclick = () => { sheet.hidden = true; cv.focus(); }; return mk('header', '', mk('h2', '', t), x); };
  const list = () => { sheet.hidden = false; sheet.replaceChildren(head('다가오는 모임')); for (const m of meets) { const q = when(m), b = mk('button', 'mt', mk('i', '', `${q.d.getMonth() + 1}월`, mk('b', '', String(q.d.getDate())), `${q.w}요일`), mk('span', '', m.title, mk('em', '', `${q.tm} · ${m.place}`))); b.onclick = () => one(m); sheet.append(b); } if (!meets.length) sheet.append(mk('p', 'nt', '아직 잡힌 모임이 없어요.')); if (!real) sheet.append(mk('p', 'nt', '보기로 넣은 일정이에요.')); };
  const one = m => { const q = when(m), b = mk('button', 'back', '목록으로'), dl = mk('dl'); b.onclick = list; const row = (a, c) => dl.append(mk('dt', '', a), mk('dd', '', c)); row('날짜', `${q.md} ${q.w}요일`); row('시간', q.tm + (m.dur ? `부터 ${m.dur % 60 ? m.dur + '분' : m.dur / 60 + '시간'}` : '')); row('장소', m.place); row('함께', `${m.n}명 참여 중` + (m.cap ? ` · ${m.cap}명까지` : '')); sheet.replaceChildren(head('모임 안내'), b, mk('h3', '', m.title), dl); };
  $('meet').onclick = () => sheet.hidden ? list() : (sheet.hidden = true); drawBoard(); document.fonts?.load('40px Jua', '모임').then(drawBoard, () => {});
  fetch('meets.json').then(r => r.ok ? r.json() : null).then(j => { if (j) { meets = j.filter(m => new Date(m.at) > Date.now()); real = true; drawBoard(); } }).catch(() => {});

  // 나
  const me = man('나', D.ME.look, fit('s9', 'h3'), 0, 2.9, Math.PI, 'idle'); me.setName('나', 'me'); me.speed = 2.6; me.group.traverse(o => { o.castShadow = false; });
  const pos = me.group.position, blob = new THREE.Mesh(new THREE.CircleGeometry(0.36, 24), new THREE.MeshBasicMaterial({ color: '#3A2A18', transparent: true, opacity: 0.22, depthWrite: false })); blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03; me.group.add(blob);

  // 부딪히는 것
  const circ = plants.map(p => [p[0], p[1], 0.3]), rect = [...boxes.map(b => b.slice(1)), [bench.x0, bench.x1, bench.z0, bench.z1]], tall = boxes.filter(b => b[0] === '나눔 선반' || b[0] === '그림 벽').map(b => b.slice(1)), seats = [];
  for (const T of tables) { rect.push([T.x - T.hx, T.x + T.hx, T.z - T.hz, T.z + T.hz]); for (const [x, z, ry] of T.seats) { if (x < bench.x0) circ.push([x, z, T.long ? 0.28 : 0.46]); if (!taken.some(q => Math.hypot(q.x - x, q.z - z) < 0.2)) seats.push([x, z, ry, T]); } }
  for (const e of [-1, 1]) circ.push([e * 1.8, Z1 + 2.2, 0.15]);
  for (const [x, z] of [[-11, -4], [-13, 3], [10.5, -2], [12, 5], [-9.5, -12], [9, -13], [3, -16]]) circ.push([x, z, 0.5]);
  const me_r = 0.24, X = W / 2 - 0.36, push = () => { for (let n = 0; n < 3; n++) {
    for (const [x, z, q] of circ) { const dx = pos.x - x, dz = pos.z - z, d = Math.hypot(dx, dz) || 0.001, m = q + me_r; if (d < m) { pos.x = x + dx / d * m; pos.z = z + dz / d * m; } }
    const boxes = [...rect, [-W / 2 - 0.3, -X, Z0, Z1], [X, W / 2 + 0.3, Z0, Z1], [-W / 2, W / 2, Z0 - 0.3, Z0 + 0.4], [-W / 2 - 0.3, -0.98, Z1 - 0.25, Z1 + 0.25], [0.98, W / 2 + 0.3, Z1 - 0.25, Z1 + 0.25]];
    for (const [a, b, c, d] of boxes) { const l = pos.x - (a - me_r), r = b + me_r - pos.x, u = pos.z - (c - me_r), v = d + me_r - pos.z; if (l > 0 && r > 0 && u > 0 && v > 0) { const m = Math.min(l, r, u, v); if (m === l) pos.x -= l; else if (m === r) pos.x += r; else if (m === u) pos.z -= u; else pos.z += v; } }
  } pos.x = Math.max(-18, Math.min(18, pos.x)); pos.z = Math.max(-20, Math.min(20, pos.z)); };

  // 모임 공지 벽: 가까이 가면 [모임 보기], 멀리서 누르면 걸어가서 연다
  let open = false; const atBoard = () => !seat && pos.z < Z1 && Math.hypot(pos.x - BD.x, pos.z - BD.z) < 2.9;

  // 조작: 방향키 · WASD / 끌기 / 바닥 누르기 / 휠
  const keys = new Set(), MAP = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
  let yaw = 0, pitch = 0.2, dist = 5.2, goal = null, view = null, seat = null, back = null, stuck = 0, mates = [];
  const walkMode = () => { if (view) { view = null; mark(); } }, stand = () => { if (!seat) return; seat = null; pos.copy(back); pos.y = 0; me.mode = 'idle'; tableTalk(false); };
  addEventListener('keydown', e => { if (e.target === $('say')) { if (e.key === 'Escape') cv.focus(); return; } if (e.key === 'Enter' && e.target === cv) { e.preventDefault(); $('say').focus(); return; } const k = MAP[e.code]; if (!k || e.ctrlKey || e.metaKey) return; e.preventDefault(); $('help').style.opacity = 0; keys.add(k); goal = null; walkMode(); stand(); }); addEventListener('keyup', e => keys.delete(MAP[e.code])); addEventListener('blur', () => keys.clear());
  let dn = null; const ray = new THREE.Raycaster(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  cv.addEventListener('pointerdown', e => { if (dn) return; dn = { id: e.pointerId, x: e.clientX, y: e.clientY, m: 0 }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (!dn || e.pointerId !== dn.id) return; const dx = e.clientX - dn.x, dy = e.clientY - dn.y; dn.m += Math.abs(dx) + Math.abs(dy); dn.x = e.clientX; dn.y = e.clientY; if (dn.m > 6) { $('help').style.opacity = 0; walkMode(); yaw -= dx * 0.005; pitch = Math.max(-0.75, Math.min(1.1, pitch + dy * 0.004)); } });
  cv.addEventListener('pointercancel', () => { dn = null; });
  cv.addEventListener('pointerup', e => { if (!dn || e.pointerId !== dn.id) return; const tap = dn.m <= 6; dn = null; if (!tap) return; const q = cv.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - q.left) / q.width * 2 - 1, 1 - (e.clientY - q.top) / q.height * 2), cam); if (!sheet.hidden) { sheet.hidden = true; return; } if (ray.intersectObject(board).length && pos.z < Z1) { if (view || atBoard()) list(); else { stand(); walkMode(); goal = new THREE.Vector3(BD.x - 1.5, 0, BD.z); stuck = 0; open = true; } return; } const p = ray.ray.intersectPlane(floor, new THREE.Vector3()); if (p && p.distanceTo(cam.position) < 30) { stand(); goal = p; stuck = 0; open = false; walkMode(); } });
  cv.addEventListener('wheel', e => { e.preventDefault(); dist = Math.max(2.2, Math.min(9, dist + e.deltaY * 0.004)); }, { passive: false });

  // 방향별로 바로 보기
  const V = { walk: ['걷기'], meet: ['모임 벽', [1.2, 2.3, 4.4], [5.5, 2.0, 2.9]], front: ['안쪽', [-0.9, 2.55, 5.9], [0.5, 1.6, -9]], backw: ['입구 쪽', [2.9, 2.9, -7.6], [-0.4, 1.3, 7]], left: ['왼쪽', [4.9, 2.8, -0.6], [-5.8, 1.3, -1.6]], right: ['오른쪽', [-4.9, 2.9, -0.2], [5.8, 1.5, -0.4]], down: ['위에서', [0, 23.5, -0.8], [0, 0, -0.9]], out: ['바깥', [-13.5, 6.2, 21], [-0.6, 3.1, 0]] };
  $('views').innerHTML = Object.entries(V).map(([k, v]) => `<button data-v="${k}">${v[0]}</button>`).join('');
  const mark = () => { for (const b of $('views').children) { const on = b.dataset.v === (view || 'walk'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } top.visible = view !== 'down'; };
  $('views').onclick = e => { const k = e.target.dataset.v; if (!k) return; view = k === 'walk' ? null : k; goal = null; snap = true; mark(); cv.focus(); };
  $('help').textContent = touch ? '바닥을 눌러 걷고, 끌어서 둘러봐요' : '방향키로 걷고, 끌어서 둘러봐요';
  $('sit').onclick = () => { if (seat) { stand(); return; } const q = near(); if (!q) { if (atBoard()) list(); return; } back = pos.clone(); seat = q; goal = null; pos.set(q[0], 0.08, q[1]); me.group.rotation.y = q[2]; me.mode = 'knit'; pos.x += Math.sin(q[2]) * (q[3].long ? 0 : 0.06); pos.z += Math.cos(q[2]) * (q[3].long ? 0 : 0.06); yaw = q[2] + Math.PI + (q[0] > bench.x0 ? 1.35 : 0.45); pitch = 0.55; walkMode(); tableTalk(true); cv.focus(); };
  const near = () => { let b = null, m = 1.05; for (const q of seats) { const d = Math.hypot(q[0] - pos.x, q[1] - pos.z) - (q[0] > bench.x0 ? 0.2 : 0); if (d < m) { m = d; b = q; } } return b; };

  // 앉으면 같은 탁자 사람끼리만: 다른 탁자의 말은 '· · ·' 로만 보이고, 일어나면 탁자 대화는 비운다
  const tableTalk = on => { $('log').replaceChildren(); $('talk').classList.toggle('tb', on); $('who').hidden = !on; mates = on ? people.filter(a => a !== me && a.nm && seat[3].seats.some(s => Math.hypot(s[0] - a.group.position.x, s[1] - a.group.position.z) < 0.2)) : []; $('who').textContent = on ? (mates.length ? `${seat[3].label} 탁자 · 함께 앉은 ${mates.length + 1}명만 보여요` : `${seat[3].label} 탁자 · 아직 혼자예요`) : ''; $('say').placeholder = on ? '탁자에서 이야기하기' : '하고 싶은 말을 적어 주세요'; amb = 1.6; };
  let amb = 3, bi = 0; const CH = ['소매가 드디어 끝났어요', '코 줍는 거 매번 헷갈려요', '저는 이 실이 참 부드럽더라고요', '오늘은 여기까지만 떠야겠어요', '무늬가 예쁘게 나오네요', '차 한 잔 더 하실래요?'];
  const ambient = dt => { if ((amb -= dt) > 0) return; amb = seat && mates.length ? 6.5 : 3.2; bi++; const far = people.filter(a => a.nm && a !== me && !mates.includes(a)); if (seat && mates.length && bi % 2) { const a = mates[(bi >> 1) % mates.length], t = CH[(bi >> 1) % CH.length]; a.say(t, 5); line(a.nm, t); } else far[bi * 5 % far.length].say('· · ·', 2.6); };

  // 말하기: 내 머리 위 말풍선 + 왼쪽 대화 줄. 가까운 꾸민 이웃이 정해 둔 말로 대답한다(시안용 — 어디에도 저장 · 전송하지 않음)
  const line = (n, t) => { const p = document.createElement('p'), b = document.createElement('b'); b.textContent = n; p.append(b, t); $('log').append(p); while ($('log').children.length > 5) $('log').firstChild.remove(); };
  const ANS = ['반가워요! 여기 앉아서 같이 떠요', '저는 지금 목도리를 뜨고 있어요', '이 소파 참 폭신해요', '어떤 실로 뜨고 계세요?', '천천히 떠도 괜찮아요', '색이 정말 곱네요']; let ai = 0;
  $('talk').querySelector('form').onsubmit = e => { e.preventDefault(); const t = $('say').value.trim(); if (!t) return; $('say').value = ''; walkMode(); me.say(t, 6); line('나', t); if (!touch) cv.focus();
    if (seat && mates.length) amb = 8; const q = (seat ? mates : people.filter(a => a.nm && a !== me)).map(a => [a.group.position.distanceTo(pos), a]).sort((a, b) => a[0] - b[0])[0]; if (q && q[0] < 4.5) setTimeout(() => { const r = ANS[ai++ % ANS.length]; q[1].say(r, 6); line(q[1].nm, r); }, 1400); };
  if (window.visualViewport) { const kb = () => { $('talk').style.transform = `translateY(-${Math.max(0, innerHeight - visualViewport.height - visualViewport.offsetTop - 70)}px)`; }; visualViewport.addEventListener('resize', kb); visualViewport.addEventListener('scroll', kb); }

  // 카메라가 벽을 뚫지 않게: 안이면 방 안으로, 밖이면 집 밖으로
  const eye = new THREE.Vector3(), see = new THREE.Vector3(), cp = new THREE.Vector3(), cs = new THREE.Vector3(); let snap = true;
  const okCam = (p, ins) => ins ? Math.abs(p.x) < W / 2 - 0.45 && p.z > Z0 + 0.7 && p.z < Z1 - 0.6 && p.y > 0.25 && p.y < H - 0.3 && !tall.some(b => p.x > b[0] - 0.15 && p.x < b[1] + 0.15 && p.z > b[2] - 0.15 && p.z < b[3] + 0.15) : p.y > 0.25 && !(Math.abs(p.x) < W / 2 + 1 && p.z > Z0 - 1 && p.z < Z1 + 0.35 && p.y < 9);
  const fitCam = () => { const w = $('v').clientWidth, h = $('v').clientHeight; if (!w || !h) return; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }; new ResizeObserver(fitCam).observe($('v')); const setMode = m => { $('stage').classList.toggle('phone', m === 'phone'); document.body.classList.toggle('ph', m === 'phone'); for (const b of $('mode').children) { b.classList.toggle('on', b.dataset.m === m); b.setAttribute('aria-pressed', b.dataset.m === m); } fitCam(); }; $('mode').onclick = e => { if (e.target.dataset.m) { setMode(e.target.dataset.m); cv.focus(); } }; setMode(innerWidth > innerHeight && innerWidth < 1000 && touch ? 'wide' : 'phone');
  R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = true; mark();

  const clock = new THREE.Clock(); let T = 0;
  const step = (dt, quiet) => { T += dt;
    let mx = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0), mz = (keys.has('d') ? 1 : 0) - (keys.has('u') ? 1 : 0), dir = null;
    if (mx || mz) dir = Math.atan2(mx, mz) + yaw; else if (goal) { const dx = goal.x - pos.x, dz = goal.z - pos.z; if (Math.hypot(dx, dz) < 0.12) { goal = null; if (open) { open = false; me.group.rotation.y = Math.PI / 2; yaw = -Math.PI / 2; list(); } } else dir = Math.atan2(dx, dz); }
    if (!seat) { if (dir !== null) { const x = pos.x, z = pos.z, v = 2.9 * dt; pos.x += Math.sin(dir) * v; pos.z += Math.cos(dir) * v; push(); if (goal && Math.hypot(pos.x - x, pos.z - z) < v * 0.25) { stuck += dt; if (stuck > 0.4) goal = null; } else stuck = 0; let d = dir - me.group.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); me.group.rotation.y += d * Math.min(1, dt * 12); me.mode = 'walk'; } else me.mode = 'idle'; }
    for (const [g, e] of doors) { const on = Math.abs(pos.x) < 1.6 && Math.abs(pos.z - Z1) < 2.2; g.rotation.y += ((on ? e * 1.75 : 0) - g.rotation.y) * Math.min(1, dt * 6); }
    for (const a of people) a.update(dt); if (view !== 'out') ambient(dt); if (pos.z < Z1 + 1 || view) win(T);
    const b = $('sit'), q = !view && (seat || (dir === null && (near() || (sheet.hidden && atBoard())))); b.hidden = !q; $('stage').classList.toggle('cansit', !!q); b.textContent = seat ? '일어나기' : near() ? '여기 앉기' : '모임 보기';
    if (view) { eye.set(...V[view][1]); see.set(...V[view][2]); if (view === 'out' && cam.aspect < 1) eye.sub(see).multiplyScalar(1.45).add(see); me.group.visible = Math.hypot(eye.x - pos.x, eye.z - pos.z) > 2.6 || view === 'down'; }
    else { const hy = pos.y + (seat ? 1.05 : 1.45), ins = pos.z < Z1 && pos.z > Z0 && Math.abs(pos.x) < W / 2; const o = seat ? (() => { const x = seat[3].x - pos.x, z = seat[3].z - pos.z, l = Math.min(1, 1.25 / Math.hypot(x, z)); return [pos.x + x * l, pos.z + z * l]; })() : [pos.x, pos.z]; see.set(o[0], hy, o[1]); let d = 0; const c = Math.cos(pitch), full = seat ? Math.min(dist, cam.aspect < 1 ? 5 : 4.4) : dist; for (let k = 0.15; k <= full; k += 0.15) { eye.set(o[0] + Math.sin(yaw) * c * k, hy + Math.sin(pitch) * k, o[1] + Math.cos(yaw) * c * k); if (!okCam(eye, ins)) break; d = k; } eye.set(o[0] + Math.sin(yaw) * c * d, hy + Math.sin(pitch) * d, o[1] + Math.cos(yaw) * c * d); see.addScaledVector(new THREE.Vector3(-Math.sin(yaw) * c, -Math.sin(pitch), -Math.cos(yaw) * c), 3); me.group.visible = d > 0.9; }
    const f = snap ? 1 : 1 - Math.exp(-dt * 14); snap = false; cp.lerp(eye, f); cs.lerp(see, f); cam.position.copy(cp); cam.fov = view === 'out' ? 42 : view === 'down' ? 50 : 60; if (cam.aspect < 1) cam.fov = Math.min(88, cam.fov * 1.3); if (seat && !view && cam.aspect < 1) { const w = cv.clientWidth, h = cv.clientHeight; cam.setViewOffset(w, h, 0, h * 0.17, w, h); } else if (cam.view) cam.clearViewOffset(); cam.updateProjectionMatrix(); cam.up.set(0, view === 'down' ? 0 : 1, view === 'down' ? -1 : 0); cam.lookAt(cs);
    if (!quiet) R.render(sc, cam); };
  const loop = () => { requestAnimationFrame(loop); step(Math.min(0.05, clock.getDelta())); };
  for (let i = 0; i < 40; i++) people.forEach(a => a.update(0.05)); step(0.01); loop(); $('wait').hidden = true; cv.focus({ preventScroll: true });
  window.LG = { board: BD, cam, V3: THREE.Vector3, near, atBoard, set view(v) { view = v; snap = true; mark(); }, step, list, one: i => one(meets[i]), pos, info: () => R.info.render, keys, get yaw() { return yaw; }, set yaw(v) { yaw = v; } };
}
