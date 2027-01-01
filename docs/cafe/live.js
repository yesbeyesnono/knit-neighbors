// knitup cafe — 실제 이웃(schema 262, 2027-01-01 대표 "서버 기능부터"). walk.js 의 장면에 서버를 잇는다.
//  · 말 · 뜨친 · 채팅은 서버가 정한다(cafe_say 가 같은 자리 분을 고르고, 내 길 cafe-u:<나> 로만 온다). 걷는 모습만 기기끼리 주고받는다(cafe:<r|t>:<번호>)
//  · 이웃은 이번 방문에만 쓰는 표(k)로만 안다 — 회원 번호 · 위치 · 사진첩은 오가지 않는다. 서버 명단(who)에 없는 표는 그리지 않는다(차단한 분은 명단에서 빠진다)
const SEAT = /^t[0-7]:[0-5]$/, HEX = /^#[0-9A-Fa-f]{6}$/, HAIR = ['bob', 'long', 'bun', 'pony', 'twin'], GIFTS = ['hat', 'band', 'beard', 'mitt', 'cape'], MODE = ['idle', 'walk', 'knit'];
const clean = (s, n) => String(s ?? '').slice(0, n), num = (v, m) => typeof v === 'number' && isFinite(v) ? Math.max(-m, Math.min(m, v)) : 0, tab = s => s ? s.slice(0, 2) : '';
export async function connect(C) {
  const { THREE, D, FX, $, L = C.HOST.live, me, pos, people, seats, tables, tip, line, mk, head, sheet, shut, face } = C;
  if (!L.ok) return; let first; try { first = await L.rpc('cafe_beat'); } catch { return; } if (!first || first.open === false) return;   // 서버가 아직이거나 닫혀 있음 → 예시 그대로

  const peers = new Map(), who = new Map(); let k = null, mine = null, hall = null, entering = null, in_ = false, want = false, shown = true, hideT = 0, grant = null, busy = false, sendT = 0, beatT = 0, last = '', askT = 0, ansT = 0, deal = false;
  const early = new Map(), seatOf = s => seats.find(q => q[4] === s), my = () => C.seat ? C.seat[4] : null, LB = s => { const t = tables[+s[1]]; return s[1] === '0' ? '긴 탁자' : t.win ? '창가 소파' : t.n + '인 자리'; };

  // ── 이웃 그리기
  const LOOK = [D.ME.look, ...people.filter(a => a !== me && a.look).map(a => a.look)];
  const drop = P => { if (!P) return; if (P.pet) C.sc.remove(P.pet); P.av.group.removeFromParent(); const i = people.indexOf(P.av); if (i >= 0) people.splice(i, 1); peers.delete(P.k); };
  const make = (key, w) => { let h = 0; for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0; const q = LOOK[h % LOOK.length], av = C.man(w.n, { skin: q.skin, hair: q.hair, hairStyle: q.hairStyle, pants: q.pants }, {}, 0, 6.2, Math.PI, 'idle'); av.setName(w.n); av.group.traverse(o => { o.castShadow = false; }); const P = { k: key, av, x: 0, z: 6.2, r: Math.PI, seat: null, sig: '', pet: null, petId: '', eT: 0, at: 0, acc: { head: new THREE.Group(), body: new THREE.Group(), hands: [new THREE.Group(), new THREE.Group()] } }; av.group.visible = true; peers.set(key, P); return P; };
  const wear = (P, m) => { const sig = JSON.stringify([m.w, m.g, m.p, m.l]).slice(0, 500); if (sig === P.sig) return; P.sig = sig; const av = P.av, l = m.l || {}, lk = {}; if (HAIR.includes(l.h)) lk.hairStyle = l.h; for (const [a, b] of [['c', 'hair'], ['s', 'skin'], ['p', 'pants']]) if (HEX.test(l[a])) lk[b] = l[a];
    if (Object.keys(lk).some(x => av.look[x] !== lk[x])) { for (const g of [P.acc.head, P.acc.body, ...P.acc.hands]) g.removeFromParent(); av.restyle(lk); av.setName(who.get(P.k)?.n || '이웃'); }
    const o = {}; for (const t of ['top', 'hat', 'scarf', 'bag']) { const id = m.w && m.w[t]; if (typeof id === 'string' && Object.hasOwn(D.I, id) && D.I[id].kind === t) o[t] = D.I[id]; } av.setOutfit(o);
    for (const g of [P.acc.head, P.acc.body, ...P.acc.hands]) g.clear(); av.head.add(P.acc.head); av.torso.add(P.acc.body); av.armL.add(P.acc.hands[0]); av.armR.add(P.acc.hands[1]); FX.accessories(Array.isArray(m.g) ? GIFTS.filter(x => m.g.includes(x)) : [], P.acc, av);
    const id = Object.hasOwn(FX.PETS, m.p || '') ? m.p : ''; if (id !== P.petId) { if (P.pet) C.sc.remove(P.pet); P.petId = id; P.pet = id ? FX.PETS[id]() : null; if (P.pet) { P.pet.position.set(P.x + 0.7, 0, P.z); C.sc.add(P.pet); } } };
  const place = (P, s) => { if (s === P.seat) return; P.seat = s; const q = s && seatOf(s); if (q) { P.x = q[0]; P.z = q[1]; P.r = q[2]; P.av.mode = 'knit'; P.av.group.position.set(q[0], 0.08, q[1]); P.av.group.rotation.y = q[2]; } else { P.av.mode = 'idle'; P.av.group.position.y = 0; } around(); };
  const list = w => { const now = new Set(); let fresh = false; for (const x of w || []) { if (!x || typeof x.k !== 'string') continue; now.add(x.k); who.set(x.k, { n: clean(x.n, 20) || '이웃', f: !!x.f }); if (!peers.has(x.k)) fresh = true; const P = peers.get(x.k) || make(x.k, who.get(x.k)); place(P, SEAT.test(x.seat || '') ? x.seat : null); } for (const x of [...who.keys()]) if (!now.has(x)) { who.delete(x); drop(peers.get(x)); } around(); if (fresh) { put(true); for (const m of [...early.values()]) walkIn(m); early.clear(); } };

  // ── 같은 자리 사람
  const mates = () => my() ? [...peers.values()].filter(P => P.seat && tab(P.seat) === tab(my())) : [];
  const around = () => { C.whoDraw(); const s = my(), M = mates(); C.mates = M.map(P => P.av); if (!s) { $('deal').hidden = true; return; } $('who').hidden = false; $('who').textContent = `${LB(s)} · ` + (M.length ? `함께 앉은 ${M.length + 1}명만 보여요` : '아직 혼자예요'); $('deal').hidden = deal || !M.some(P => !who.get(P.k)?.f); };

  // ── 들어가기 · 나가기
  const enter = () => { want = true; return entering ||= (async () => { try { const r = await L.rpc('cafe_enter'); if (!r || !r.open) { tip('카페가 잠시 쉬고 있어요'); return; } mine?.close(); hall?.close(); k = r.k; in_ = true; last = ''; sendT = 0; beatT = 20;
      list(r.who); mine = L.open(r.u, hear); hall = L.open(r.room, walkIn, st => { if (st === 'SUBSCRIBED') put(true); });
      if (r.fresh?.length && sheet.hidden) bye(r.fresh, []); } catch (e) { tip(e.message); } finally { entering = null; } })(); };
  const gone = () => { in_ = false; if (C.seat) C.stand(); mine?.close(); hall?.close(); mine = hall = null; for (const P of [...peers.values()]) drop(P); who.clear(); C.whoDraw(); };
  const leave = () => { if (!in_) return; hall?.send({ t: 'bye', k }); gone(); L.rpc('cafe_leave').catch(() => {}); };
  const beat = async () => { beatT = 20; if (!in_) return; try { const r = await L.rpc('cafe_beat'); if (r.open === false) { gone(); tip('카페가 잠시 쉬고 있어요'); return; } if (r.gone) { gone(); if (want) await enter(); return; } if (r.seat !== my() && !busy && C.seat && !r.seat) C.stand(); list(r.who); } catch {} };
  // 신호는 가끔 사라진다: 모습을 아직 못 받은 이웃이 있으면 다시 묻는다
  setInterval(() => { if (in_ && [...peers.values()].some(P => !P.at)) hall?.send({ t: 'ask', k }); if ((beatT -= 5) <= 0) beat(); if (!shown && in_ && Date.now() - hideT > 180000) leave(); }, 5000);   // 다른 탭(채팅 등)을 보는 3분까지는 자리를 지킨다
  addEventListener('pagehide', leave);

  // ── 주고받기
  const put = force => { if (!hall || !in_) return; const s = my(), lk = me.look, m = { t: 'p', k, x: +pos.x.toFixed(2), z: +pos.z.toFixed(2), r: +me.group.rotation.y.toFixed(2), m: me.mode, s, w: C.worn, g: [...C.gifts], p: C.petId || '', l: { h: lk.hairStyle, c: lk.hair, s: lk.skin, p: lk.pants } }, j = JSON.stringify(m); if (!force && j === last) return; last = j; hall.send(m); };
  const walkIn = m => { if (!m || typeof m.k !== 'string' || m.k === k) return; if (!who.has(m.k)) { if (m.t === 'p' && early.size < 60) early.set(m.k, m); if (m.t === 'p' && Date.now() > askT) { askT = Date.now() + 3000; beat(); } return; } const P = peers.get(m.k) || make(m.k, who.get(m.k));
    if (m.t === 'ask') { if (Date.now() > ansT) { ansT = Date.now() + 2000; put(true); } return; }
    if (m.t === 'bye') { who.delete(m.k); drop(P); around(); return; }
    if (m.t === 'p') { const s = SEAT.test(m.s || '') ? m.s : null; place(P, s); if (!s) { P.x = num(m.x, 20); P.z = num(m.z, 22); P.r = num(m.r, 100); P.av.mode = MODE.includes(m.m) && m.m !== 'knit' ? m.m : 'idle'; if (!P.at) P.av.group.position.set(P.x, 0, P.z); } if (!P.at) put(true); P.at = Date.now(); wear(P, m); }
    else if (m.t === 'd') { if (!P.seat || tab(P.seat) !== tab(my())) P.av.say('· · ·', 2.6); }
    else if (m.t === 'e' && Date.now() - P.eT > 300) { P.eT = Date.now(); if (m.e === 'wave') { P.av.wave(); P.av.say('안녕하세요', 2.5); } } };
  const hear = async m => { if (!m) return; if (m.t === 'friend') { for (const w of who.values()) if (w.n === m.n) w.f = true; deal = true; around(); tip(`${clean(m.n, 20)} 님과 뜨친이 되었어요`); return; }
    if (m.t !== 'say' || !who.has(m.k) || m.s && !C.seat) return; const P = peers.get(m.k), n = who.get(m.k).n, t = clean(m.b, 200); if (!m.p) { P?.av.say(t, 6); line(n, t); return; } const u = await L.photo(m.p); if (!u) return; line(n, t, u); if (P) { const b = await fetch(u).then(r => r.blob()).catch(() => null); if (b) { const o = URL.createObjectURL(b); C.hold(P.av, o, t).finally(() => URL.revokeObjectURL(o)); } } };

  // ── 일어날 때: 새 뜨친 안내 · [빼기]
  const bye = (F, R) => { const out = new Set(), draw = () => { const on = F.filter(x => !out.has(x.id)), names = on.length > 2 ? `${on[0].n} 님 외 ${on.length - 1}명` : on.map(x => x.n + ' 님').join(', '), go = mk('button', 'buy', '채팅 보기'); go.onclick = () => { shut(); L.room(R.length === 1 ? R[0] : null); }; sheet.hidden = false;
      sheet.replaceChildren(head(on.length ? '새 뜨친이 생겼어요' : '뜨친을 맺지 않았어요'), mk('p', 'nt', on.length ? `오늘 ${names}과 뜨친이 되었어요. 나눈 이야기는 채팅에 남아 있어요.` : '빼신 분과의 대화는 내 채팅 목록에서도 빠졌어요.'),
        ...F.map(x => { const off = out.has(x.id), b = mk('button', off ? 'on' : '', off ? '되돌리기' : '빼기'); b.setAttribute('aria-label', x.n + ' 님 ' + b.textContent); b.onclick = async () => { b.disabled = true; try { await L.rpc('cafe_pair', { p_id: x.id, p_on: off }); off ? out.delete(x.id) : out.add(x.id); draw(); } catch (e) { b.disabled = false; tip(e.message); } }; return mk('div', 'pal' + (off ? ' off' : ''), face(x.n), mk('b', '', x.n), b); }), go); }; draw(); };

  // ── 이웃을 누르면: 이름 · 신고 · 차단
  const WHY = [['harassment', '괴롭힘 · 불쾌한 말'], ['inappropriate', '부적절한 내용'], ['spam', '스팸 · 광고'], ['fake', '사칭'], ['other', '기타']];
  const card = (P, from) => { const w = who.get(P.k); if (!w) return; const done = async (why, text) => { try { await L.rpc('cafe_report', { p_k: P.k, p_reason: why, p_detail: text || null, p_block: true }); if (C.seat) C.stand(); shut(); who.delete(P.k); drop(P); around(); tip(why ? '신고가 접수되었어요. 이제 서로 보이지 않아요' : '차단했어요. 이제 서로 보이지 않아요'); } catch (e) { tip(e.message); } };
    const rep = mk('button', 'buy line', '신고하기'), blk = mk('button', 'buy line', '차단하기'); sheet.hidden = false; const bk = from ? [mk('button', 'back', '목록으로')] : []; if (from) bk[0].onclick = from; sheet.replaceChildren(head(w.n + ' 님'), ...bk, mk('p', 'nt', (w.f ? '내 뜨친이에요. ' : '') + (P.seat ? LB(P.seat) + '에서 뜨는 중이에요.' : '카페를 둘러보는 중이에요.')), rep, blk);
    blk.onclick = () => { const ok = mk('button', 'buy', '차단하기'); ok.onclick = () => done(null); sheet.replaceChildren(head('차단할까요?'), mk('p', 'nt', `${w.n} 님과 서로 보이지 않고, 말도 전해지지 않아요. 상대에게는 알리지 않아요.`), ok); };
    rep.onclick = () => { let why = ''; const ta = mk('textarea'); ta.rows = 3; ta.maxLength = 500; ta.placeholder = '자세한 내용 (선택)'; ta.setAttribute('aria-label', '자세한 내용'); const ok = mk('button', 'buy', '신고하기'); ok.disabled = true; ok.onclick = () => { ok.disabled = true; done(why, ta.value).finally(() => { ok.disabled = false; }); };
      const ch = mk('div', 'chips', ...WHY.map(([v, t]) => { const b = mk('button', 'chip', t); b.onclick = () => { why = v; ok.disabled = false; for (const x of ch.children) x.classList.toggle('on', x === b); }; return b; })); sheet.replaceChildren(head('신고하기'), mk('p', 'nt', '같은 자리에서 그분이 한 말이 함께 전달돼요. 신고하면 차단도 함께 돼요.'), ch, ta, ok); }; };

  const NET = { peers, who, get in() { return in_; }, fresh: () => beat(),
    list: () => [...who].map(([key, w]) => { const P = peers.get(key); return { n: w.n, f: w.f, at: P?.seat ? LB(P.seat) : '', card: back => P && peers.has(key) ? card(P, back) : back() }; }),
    full: q => [...peers.values()].some(P => P.seat === q[4]),
    ask(q) { if (grant === q) { grant = null; return true; } if (busy) return false; if (!in_) { enter(); tip('카페에 들어가는 중이에요'); return false; } busy = true; L.rpc('cafe_sit', { p_seat: q[4] }).then(r => { grant = q; deal = false; $('sit').onclick(); grant = null; list(r.who); put(true); }).catch(e => { tip(e.message); beat(); }).finally(() => { busy = false; }); return false; },
    stood() { around(); put(true); if (!in_) return; L.rpc('cafe_sit', { p_seat: null }).then(r => { L.dot(); if (r.fresh.length) bye(r.fresh, r.rooms); else if (r.rooms.length) tip('나눈 이야기는 채팅에 남았어요'); }).catch(e => tip(e.message)); },
    async say(t, img) { const s = my(); if (!in_) { tip('카페에 들어가는 중이에요. 잠시 뒤 다시 보내 주세요'); enter(); $('say').value = t; return; } try { const path = img ? await L.put(img) : null, r = await L.rpc('cafe_say', { p_body: t || null, p_photo: path }); if (my() !== s) return; if (img) { me.say(' ', 0); C.hold(me, img, t); } else me.say(t, 6); line('나', t, img); if (s) { hall?.send({ t: 'd', k }); if (r.room) { deal = true; around(); } } else if (!r.n) tip('지금은 카페에 혼자 있어요'); } catch (e) { tip(e.message); if (!$('say').value) $('say').value = t; if (img) C.pend(img); $('chat').hidden = false; } },
    emote(e) { if (e === 'wave') hall?.send({ t: 'e', k, e }); },
    tap(ray) { const A = [...peers.values()].filter(P => P.av.group.visible), h = ray.intersectObjects(A.map(P => P.av.group), true)[0]; if (!h || h.distance > 14) return false; let o = h.object; while (o && !A.some(P => P.av.group === o)) o = o.parent; const P = A.find(x => x.av.group === o); if (!P) return false; card(P); return true; },
    chats: () => L.room(null), enter,
    vis(on) { shown = on; if (!on) hideT = Date.now(); else if (want && !in_) enter(); else if (in_) beat(); },
    tick(dt, T) { if ((sendT -= dt) <= 0) { sendT = 0.2; put(false); } const f = 1 - Math.exp(-dt * 9); for (const P of peers.values()) { const g = P.av.group; if (!P.seat) { const dx = P.x - g.position.x, dz = P.z - g.position.z; if (Math.hypot(dx, dz) > 4) g.position.set(P.x, 0, P.z); else { g.position.x += dx * f; g.position.z += dz * f; } const a = P.r - g.rotation.y; g.rotation.y += Math.atan2(Math.sin(a), Math.cos(a)) * f; }
        if (P.pet) { const q = P.pet, r = g.rotation.y, x = g.position.x - Math.sin(r) * 0.5 + Math.cos(r) * 0.8, z = g.position.z - Math.cos(r) * 0.5 - Math.sin(r) * 0.8, dx = x - q.position.x, dz = z - q.position.z, run = Math.hypot(dx, dz) > 0.18, e = Math.min(1, dt * 3.4); if (run) { q.position.x += dx * e; q.position.z += dz * e; q.rotation.y = Math.atan2(dx, dz); } else q.rotation.y = r; q.position.y = run ? Math.abs(Math.sin(T * 15)) * 0.05 : 0; FX.rudolphStep(q, T, dt, run, !!P.seat); } } } };
  C.clear(); $('ex').hidden = true; C.use(NET); if (C.wait.hidden) enter();
}
