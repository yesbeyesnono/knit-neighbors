// knitup town 시안 — 걷기 · 이웃 · 가게 · 옷장 · 공방 모임 · 런웨이
import * as THREE from 'three';
import { Avatar } from './avatar.js';
import { buildWorld } from './world.js';
import { Cam } from './cam.js';
import { Net } from './net.js';
import { itemThumb, knitThumb, makeCard, CARD_R, signTexture, wearMat } from './knit.js';
import { myWear, peerWear, basicKnits, basicPick } from './wear.js';
import { ITEMS, I, ME, NPCS, STUDIO_NPCS, CAFE_NPCS, QNA, CHAT_REPLY, WORLD, CHARGE, REGIONS, REGIONS_SOON, CAFE_STYLES } from './data.js';

try { await Promise.race([document.fonts.load('40px Jua', '뜨개 마을'), new Promise(r => setTimeout(r, 2500))]); } catch (e) {}
try { const m = await import('./works.local.js'); for (const it of ITEMS) if (m.PHOTOS[it.id]) it.photo = m.PHOTOS[it.id]; } catch (e) { /* 사진 없이도 돈다 */ }
// [이정표 #1-33] 시험(2026-12-14 대표): 회원이 인증한 옷·모자·목도리·가방을 서버에서 읽어 옷장에 넣는다 — 서버 표 town_wear_trial 에 든 계정만(지금 대표 계정), 빼면 꺼짐. 사진은 서버 주소만(저장소에 두지 않음). 다른 기기는 이 번호를 몰라 그리지 않는다
const TRIAL = [];
try { const sb = window.parent !== window && window.parent.KN_TOWN_SB; if (sb) { const { data } = await sb.rpc('town_wear_trial'); for (const r of (Array.isArray(data) ? data : [])) { if (!r || !r.id || !r.photo || !['top', 'hat', 'scarf', 'bag'].includes(r.kind)) continue; const nm = String(r.name || '회원 작품'), it = { id: 'w_' + r.id, kind: r.kind, name: nm, maker: '회원', took: '', yarn: '', lv: 3, pat: 0, kit: 0, likes: 0, tex: { pattern: 'plain', c1: '#D8D2C8' }, crop: [0.2, 0.2, 0.6, 0.6], photo: r.photo, trial: 1 }; if (r.kind === 'top') it.type = /가디건|카디건|cardigan/i.test(nm) ? 'cardigan' : 'sweater'; if (r.kind === 'hat' && /버킷/.test(nm)) it.fit = { hat: 'bucket' }; I[it.id] = it; TRIAL.push(it); } } } catch (e) { /* 시험 작품 없이도 돈다 */ }
// [이정표 #13] 앱(2026-12-14 대표 "바로 넣어" · "기본 니트로"): 인증해 승인된 내 작품이 저절로 옷이 되어 옷장에 들어온다 — 만드는 법은 서버 town_wear(새 작품은 서버가 사진을 보고 만듦), 옷감 그림은 wear.js 가 인증 사진을 잘라 기기에서 만든다
// 인증 작품이 없으면 기본 니트(빨강·초록·크림)를 입고 시작 · 꾸민 예시 옷은 앱에서 기본으로 주지 않는다(시안에서만)
const SB = (() => { try { return (window.parent !== window && window.parent.KN_TOWN_SB) || null; } catch (e) { return null; } })();
const APPW = { items: [], wait: 0, more: null };
if (SB) {
  for (const b of basicKnits()) I[b.id] = b;
  try { const r = await myWear(SB, nw => APPW.more && APPW.more(nw)); APPW.wait = r.ai ? r.wait : 0; for (const it of r.items) { I[it.id] = it; APPW.items.push(it); } } catch (e) { /* 옷 없이도 돈다 */ }
  const got = new Set(APPW.items.map(i => i.id)); for (let i = TRIAL.length - 1; i >= 0; i--) if (got.has(TRIAL[i].id)) TRIAL.splice(i, 1);   // 시험 목록과 겹치면 새 방식 옷으로
}

const $ = id => document.getElementById(id), won = n => n.toLocaleString('ko-KR') + '원';
const S = { coins: ME.coins, area: 'city', mine: new Set(SB ? [] : ME.mine), pats: new Set(), cart: [], worn: SB ? {} : { ...ME.outfit }, tryOn: {}, night: false, seat: null, voice: false, region: 'seoul', room: 2, rows: 0, sessT: 0, auto: null, walk: new Set(), lock: false };
for (const it of TRIAL) S.mine.add(it.id);
const BASIC_ID = SB ? basicPick(new URLSearchParams(location.search).get('name') || ME.name) : null;
if (SB) {   // 처음 입는 옷: 가장 최근 인증한 윗옷, 없으면 기본 니트 + 최근 모자·목도리·가방
  for (const it of APPW.items) S.mine.add(it.id); S.mine.add(BASIC_ID);
  const by = k => APPW.items.concat(TRIAL).find(i => i.kind === k), top = by('top');
  S.worn.top = top ? top.id : BASIC_ID; if (!top) for (const k of ['hat', 'scarf', 'bag']) { const x = by(k); if (x) S.worn[k] = x.id; }
}
const myCount = () => [...S.mine].filter(id => I[id] && !I[id].basic).length;

// ---------- 화면
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
const scene = new THREE.Scene(); scene.fog = new THREE.Fog('#D5E9F3', 55, 170);
const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 700);
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 62 : 46; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

function skyTex(stops) { const cv = document.createElement('canvas'); cv.width = 4; cv.height = 256; const g = cv.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256); stops.forEach(([o, c]) => gr.addColorStop(o, c)); g.fillStyle = gr; g.fillRect(0, 0, 4, 256); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; }
const SKY = { day: skyTex([[0, '#6FB7E6'], [0.38, '#A9D6EE'], [0.5, '#E4F1F2'], [0.56, '#F3EEDC'], [1, '#F3EEDC']]), night: skyTex([[0, '#131B3A'], [0.36, '#2E3A68'], [0.5, '#8A6C8E'], [0.56, '#E7A27A'], [1, '#3A3550']]) };
// 산타 마을의 낮·밤(2026-12-12 대표 확정 시안 town_daynight_v1 B안 — 노을 지는 오후 / 깊은 남색 밤. 다른 안은 주소 ?dn=a|c)
function auroraTex() { const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256; const g = cv.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256); [[0, '#03061A'], [0.4, '#081030'], [0.52, '#121C48'], [0.57, '#1C2450'], [1, '#141830']].forEach(([o, c]) => gr.addColorStop(o, c)); g.fillStyle = gr; g.fillRect(0, 0, 1024, 256);
  g.globalCompositeOperation = 'lighter'; for (let b = 0; b < 3; b++) for (let x = 0; x < 1024; x += 2) { const a = x / 1024 * 6.283, y = 62 + b * 20 + Math.sin(a * 2 + b * 1.7) * 14 + Math.sin(a * 5 + b) * 6, h = 34 + Math.sin(a * 3 + b * 2) * 14, k = 0.5 + 0.5 * Math.sin(a * 4 + b * 2.3), v = g.createLinearGradient(0, y - h, 0, y + 10); v.addColorStop(0, 'rgba(120,90,255,0)'); v.addColorStop(0.55, `rgba(${b === 1 ? '90,255,190' : '60,240,150'},${0.10 + 0.22 * k})`); v.addColorStop(1, 'rgba(60,240,150,0)'); g.fillStyle = v; g.fillRect(x, y - h, 2, h + 10); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; }
const DEEP = [[0, '#03061A'], [0.4, '#081030'], [0.52, '#141E4A'], [0.57, '#20285A'], [1, '#141830']];
const DN = ({
  a: () => ({ dayT: skyTex([[0, '#4F9FE0'], [0.36, '#9CCFF0'], [0.5, '#E6F3F8'], [0.56, '#F7F6F0'], [1, '#F7F6F0']]), dayFog: '#DDECF4', dayK: 0, sunC: '#FFF6E4', nightT: skyTex(DEEP), nightFog: '#0C1230', sunN: 0.16, hemiN: 0.2, pool: 0.55 }),
  b: () => ({ dayT: skyTex([[0, '#4E74BE'], [0.28, '#A893C8'], [0.44, '#F2A886'], [0.53, '#FFD6A0'], [0.57, '#FFE9C8'], [1, '#FBE7CF']]), dayFog: '#F3CDB2', dayK: 0.1, sunC: '#FFBE82', nightT: skyTex(DEEP), nightFog: '#0C1230', sunN: 0.16, hemiN: 0.2, pool: 0.55 }),
  c: () => ({ dayT: skyTex([[0, '#BFCEDD'], [0.4, '#DFE7EE'], [0.55, '#F6F7F7'], [1, '#F6F7F7']]), dayFog: '#EAEFF3', dayK: 0.04, sunC: '#FFFFFF', nightT: auroraTex(), nightFog: '#0B1632', sunN: 0.2, hemiN: 0.24, pool: 0.5 }),
})[new URLSearchParams(location.search).get('dn') || 'b']?.() || null;
const fogC = () => DN && S.xmas ? (S.night ? DN.nightFog : DN.dayFog) : S.night ? '#3A3F63' : (S.xmas ? '#46557E' : '#D5E9F3');
const skyM = () => DN && S.xmas ? (S.night ? DN.nightT : DN.dayT) : S.night ? SKY.night : SKY.day;
const sky = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 20), new THREE.MeshBasicMaterial({ map: SKY.day, side: THREE.BackSide, fog: false, depthWrite: false })); scene.add(sky);
const stars = (() => { const p = []; for (let i = 0; i < 500; i++) { const a = Math.random() * 6.283, e = Math.random() * 1.2 + 0.15; p.push(Math.cos(a) * Math.cos(e) * 400, Math.sin(e) * 400, Math.sin(a) * Math.cos(e) * 400); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const m = new THREE.Points(g, new THREE.PointsMaterial({ color: '#fff', size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false })); scene.add(m); return m; })();
const snowP = (() => { const N = 1400, p = new Float32Array(N * 3); for (let i = 0; i < N; i++) { p[i * 3] = (Math.random() - 0.5) * 70; p[i * 3 + 1] = Math.random() * 34; p[i * 3 + 2] = (Math.random() - 0.5) * 70; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const cv = document.createElement('canvas'); cv.width = cv.height = 32; const c = cv.getContext('2d'), gr = c.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, 32, 32); const m = new THREE.Points(g, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(cv), size: 0.34, transparent: true, opacity: 0.95, depthWrite: false, fog: false })); m.visible = false; m.frustumCulled = false; scene.add(m); return m; })();
// 캐럴(오르골 소리로 직접 만든다 — 저작권이 끝난 곡 '고요한 밤')
const Carol = { on: false, ctx: null, i: 0, t: 0, id: 0,
  seq: (() => { const A = [['G4', 3], ['A4', 1], ['G4', 2], ['E4', 6]], Bq = [['A4', 4], ['A4', 2], ['C5', 3], ['B4', 1], ['A4', 2]]; return [...A, ...A, ['D5', 4], ['D5', 2], ['B4', 6], ['C5', 4], ['C5', 2], ['G4', 6], ...Bq, ...A, ...Bq, ...A, ['D5', 4], ['D5', 2], ['F5', 3], ['D5', 1], ['B4', 2], ['C5', 6], ['E5', 6], ['C5', 2], ['G4', 2], ['E4', 2], ['G4', 3], ['F4', 1], ['D4', 2], ['C4', 12], [null, 6]]; })(),
  hz: n => { const k = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[n[0]] + (+n[1] - 4) * 12; return 261.63 * Math.pow(2, k / 12); },
  tick() { const c = Carol.ctx, U = 0.3; while (Carol.t < c.currentTime + 0.4) { const [n, d] = Carol.seq[Carol.i++ % Carol.seq.length]; if (n) for (const [mul, vol] of [[2, 0.07], [4, 0.025], [1, 0.03]]) { const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = Carol.hz(n) * mul; g.gain.setValueAtTime(0, Carol.t); g.gain.linearRampToValueAtTime(vol, Carol.t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, Carol.t + Math.max(1.2, d * U * 1.6)); o.connect(g).connect(c.destination); o.start(Carol.t); o.stop(Carol.t + Math.max(1.3, d * U * 1.7)); } Carol.t += d * U; } },
  start() { if (Carol.on) return; Carol.ctx = Carol.ctx || new (window.AudioContext || window.webkitAudioContext)(); Carol.ctx.resume(); Carol.on = true; Carol.t = Carol.ctx.currentTime + 0.1; Carol.id = setInterval(Carol.tick, 120); },
  stop() { Carol.on = false; clearInterval(Carol.id); } };
// 라디오(2026-12-10 대표): 산타 마을의 음악 버튼은 Jazz24(jazz24.org, 미국 공영 재즈 방송)의 공개 방송을 그대로 튼다 — 파일을 받아 두지 않고 그 방송국 주소에서 바로. 못 틀면 오르골로
const Radio = { on: false, a: null, vol: 0.45, url: 'https://knkx-live-a.edge.audiocdn.com/6285_128k',
  start() { if (Radio.on) return; Radio.on = true; Radio.mute = false; Radio.cz = false; if (!Radio.a) { Radio.a = new Audio(); Radio.a.preload = 'none'; Radio.a.addEventListener('error', () => { if (Radio.on && !Radio.mute) { toast('라디오가 연결되지 않아 오르골을 틀어요'); Carol.start(); } }); }
    Radio.a.src = Radio.url; Radio.a.volume = Radio.vol; const p = Radio.a.play(); if (p && p.catch) p.catch(() => {}); toast('♪ Jazz24 라디오 · jazz24.org'); },
  stop() { Radio.on = false; if (Radio.a) { Radio.a.pause(); Radio.a.removeAttribute('src'); Radio.a.load(); } Carol.stop(); },
  duck(q) { Radio.q = !!q; Radio.mix(); },
  hide(h) { Radio.h = !!h; Radio.mix(); },   // 2026-12-20 서포터즈 후기: 마을 화면을 나가면 음악을 멈추고, 돌아오면 다시 튼다(앱 show → KN_TOWN_VIS)
  mix() { const q = !!(Radio.q || Radio.h); if (!Radio.on || q === !!Radio.mute) return; Radio.mute = q;
    if (q) { Radio.cz = Carol.on; Carol.stop(); if (Radio.a) { Radio.a.pause(); Radio.a.removeAttribute('src'); Radio.a.load(); /* 마이크를 켤 때 소리 길을 완전히 비워 둔다 */ } }
    else if (Radio.cz) Carol.start(); else if (Radio.a) { Radio.a.src = Radio.url; const p = Radio.a.play(); if (p && p.catch) p.catch(() => {}); } } };   // 함께 뜨기 방(마을 자리·대화방 함뜨)에 들어가면 음악을 멈추고, 나오면 다시 튼다(2026-12-10 대표: 마을을 돌아다닐 때만 들리게)
const hemi = new THREE.HemisphereLight('#F4F8FF', '#D9DFC4', 1.15); scene.add(hemi);
const sun = new THREE.DirectionalLight('#FFF0D2', 2.7); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 90 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04; scene.add(sun, sun.target);

const W = buildWorld(scene, WORLD);

// ---------- 사람들
const outfitOf = ids => { const o = {}; for (const k of ['top', 'hat', 'scarf', 'bag', 'legs']) if (ids[k]) o[k] = typeof ids[k] === 'string' ? I[ids[k]] : ids[k]; return o; };
const player = new Avatar({ ...ME.look, name: ME.name, tag: 'me' }); scene.add(player.group); player.group.position.set(0, 0, 11); player.face = Math.PI;
function dress() { const ids = { ...S.worn, ...S.tryOn }; for (const k in ids) if (!ids[k]) delete ids[k]; player.setOutfit(outfitOf(ids)); $('try').classList.toggle('on', Object.values(S.tryOn).some(Boolean)); }
dress();
const people = [], pickables = [...W.picks];
function addNpc(def, area) { const av = new Avatar({ ...def.look, name: def.name, tag: def.tag }); av.setOutfit(def.outfit || {}); const n = { ...def, av, area, wait: Math.random() * 4, sayT: 4 + Math.random() * 10 }; av.group.userData.npc = n; scene.add(av.group); people.push(n); pickables.push(av.group); return n; }
for (const d of NPCS) { const n = addNpc(d, 'city'); n.av.group.position.set(d.at[0], 0, d.at[1]); n.av.group.rotation.y = Math.random() * 6; n.home = d.at; }
function seatNpc(def, area, seats) { const n = addNpc(def, area), s = seats[def.seat]; s.taken = n; n.av.group.position.set(s.x, s.y, s.z); n.av.group.rotation.y = s.rot; n.av.mode = 'knit'; n.fixed = true; return n; }
const studioSeats = W.seats.filter(s => s.area === 'studio'), cafeSeats = W.seats.filter(s => s.area === 'cafe');
const studioPpl = STUDIO_NPCS.map(d => seatNpc(d, 'studio', studioSeats)), author = studioPpl[0];
const cafePpl = CAFE_NPCS.map(d => seatNpc(d, 'cafe', cafeSeats));
for (const [spot, name, top] of [[W.npcSpots.keeper, '점원', 's9'], [W.npcSpots.barista, '바리스타', 's8']]) { const n = addNpc({ id: name, name, lv: 3, look: { hair: '#4A3A30', hairStyle: 'bun', pants: '#4E5A4A' }, outfit: outfitOf({ top }), staff: true }, 'in'); n.fixed = true; n.av.group.position.set(spot.x, 0, spot.z); }
{ // 옷장 가게 앞 마네킹: 이번 주 인기 코디
  const m = W.mannequin, n = addNpc({ id: 'mq', name: '이번 주 인기 코디', lv: 0, look: { skin: '#EFE6D8', hair: '#EFE6D8', hairStyle: 'bob', pants: '#EFE6D8', shoes: '#EFE6D8' }, outfit: outfitOf({ top: 's6', hat: 'h5', scarf: 'c5', bag: 'b1' }), mq: true }, 'city'); n.fixed = true;
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 0.3, 28), new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.6 })); ped.position.set(m.x, 0.15, m.z); ped.castShadow = ped.receiveShadow = true; scene.add(ped);
  n.av.group.position.set(m.x, 0.3, m.z); n.av.group.rotation.y = m.rot; W.colliders.push({ x: m.x, z: m.z, r: 0.9, noX: 1 }); W.mq = [n.av.group, ped]; W.update.push(t => { n.av.group.rotation.y = m.rot + Math.sin(t * 0.5) * 0.5; });
}

{ // 거리를 오가는 이웃 · 내 집의 마네킹
  const WN = ['도토리', '호두', '살구', '모카번', '단추', '보리', '누룽지', '앙금'];
  W.streets.forEach((s, i) => { for (let j = 0; j < 2; j++) { const d = NPCS[(i * 2 + j) % NPCS.length], n = addNpc({ id: 'w' + i + j, name: WN[i * 2 + j], lv: 2 + (i + j) % 4, look: d.look, outfit: rndFit(), lines: ['이 거리 가게 구경 중이에요', '저 가게 모임이 좋대요', '오늘은 실 사러 나왔어요'] }, 'city'); n.st = n.stX = s; n.stI = j; const t = 32 + j * 34 + i * 3, l = j ? 1.6 : -1.6; n.av.group.position.set(s.dx * t + s.rx * l, 0, s.dz * t + s.rz * l); } });
  const m = W.home.mq, n = addNpc({ id: 'hmq', name: '내 작품', lv: 0, look: { skin: '#EFE6D8', hair: '#EFE6D8', hairStyle: 'bob', pants: '#EFE6D8', shoes: '#EFE6D8' }, outfit: outfitOf(SB ? { ...S.worn } : { top: 's9', hat: 'h3', scarf: 'c4', bag: 'b4' }), mq: true, note: '내가 떠서 인증한 작품들이에요' }, 'home'); n.fixed = true; n.av.group.position.set(m.x, 0, m.z); n.av.group.rotation.y = m.rot;
}

{ // 연말 갈라 런웨이의 기본 손님(2026-12-13 대표): 런웨이 양옆 한 줄씩 금빛 의자 — 광장 쪽 두 자리씩은 취재진(매체 이름), 무대 쪽 네 자리씩은 셀럽. 모두 꾸민 인물이고 이름은 실제 매체·인물을 살짝 비튼 장난 이름
  const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, ...o }), gold = M('#E8C36A', { emissive: '#FFB93A', emissiveIntensity: 0.4, metalness: 0.7, roughness: 0.3 }), vel = M('#8E1626', { roughness: 0.9 }), dark = M('#16181C', { roughness: 0.25, metalness: 0.3 }), white = M('#FAFAF5');
  const mk = (geo, mat, par, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = false; par.add(m); return m; };
  const shades = (h, big, mat = dark) => { for (const ex of [-1, 1]) { const l = mk(new THREE.SphereGeometry(big ? 0.105 : 0.085, 14, 10), mat, h, ex * 0.108, -0.015, 0.262); l.scale.set(1.05, big ? 0.95 : 0.8, 0.4); } mk(new THREE.BoxGeometry(0.07, 0.016, 0.016), mat, h, 0, 0.0, 0.292); for (const ex of [-1, 1]) { const tp = mk(new THREE.BoxGeometry(0.014, 0.016, 0.26), mat, h, ex * 0.2, 0.0, 0.16); tp.rotation.y = ex * 0.42; } };
  const hat = (h, c, bowler) => { const m = M(c, { roughness: 0.8 }); mk(new THREE.CylinderGeometry(0.4, 0.4, 0.025, 28), m, h, 0, 0.2, 0); if (bowler) { const d = mk(new THREE.SphereGeometry(0.25, 20, 12, 0, 6.283, 0, 1.571), m, h, 0, 0.2, 0); d.scale.y = 1.05; } else { mk(new THREE.CylinderGeometry(0.22, 0.25, 0.2, 24), m, h, 0, 0.31, 0); mk(new THREE.CylinderGeometry(0.255, 0.255, 0.05, 24), white, h, 0, 0.235, 0); } };
  const SK = '#FBE3D0', top = (c1, fit = {}, pattern = 'plain') => ({ top: { tex: { pattern, c1 }, fit } });
  const CELEB = [   // [이름, 머리 색, 머리 모양, 옷, 바지, 꾸밈]
    ['오드리 햅뜬', '#1E1A18', 'bun', top('#141417', { len: 'dress', sleeve: 'none' }), '#141417', n => { shades(n.av.head, true); const p = mk(new THREE.TorusGeometry(0.125, 0.022, 8, 24), white, n.av.wear, 0, 0.47, 0); p.rotation.x = Math.PI / 2; mk(new THREE.TorusGeometry(0.07, 0.014, 6, 16, Math.PI), gold, n.av.head, 0, 0.27, 0.02); if (n.av.bun) n.av.bun.scale.setScalar(0.15); }],
    ['주윤뜨', '#15151A', 'short', top('#2B2B30', { len: 'dress', neck: 'collar', wide: true }), '#1B1B20', n => { shades(n.av.head); const s = mk(new THREE.TorusGeometry(0.13, 0.04, 8, 22), white, n.av.wear, 0, 0.46, 0); s.rotation.x = Math.PI / 2; mk(new THREE.BoxGeometry(0.07, 0.34, 0.03), white, n.av.wear, 0.06, 0.28, 0.2); }],
    ['안나 윈뜨개', '#B98A5A', 'bob', top('#B5325A', { len: 'dress', sleeve: 'short' }, 'rib'), '#2A2A30', n => { shades(n.av.head, true); }],
    ['칼 라거뜨', '#F4F4F2', 'pony', top('#141416', { neck: 'turtle' }), '#141416', n => { shades(n.av.head); const c = mk(new THREE.CylinderGeometry(0.115, 0.12, 0.09, 20, 1, true), white, n.av.wear, 0, 0.53, 0); c.material = M('#FAFAF5', { side: THREE.DoubleSide }); }],
    ['마릴린 먼실', '#F3E3A6', 'bob', top('#FAFAF5', { len: 'dress', sleeve: 'none', neck: 'v' }), '#FAFAF5', n => { shades(n.av.head, false, M('#FAFAF5', { roughness: 0.3 })); for (const ex of [-1, 1]) for (let k = 0; k < 3; k++) { const b = mk(new THREE.SphereGeometry(0.09, 10, 8), n.av.hairG.children[0].material, n.av.hairG, ex * (0.27 - k * 0.03), -0.12 + k * 0.11, 0.08 - k * 0.03); } }],
    ['엘비스 프레실리', '#17171C', 'short', top('#FFFFFF', { neck: 'collar', wide: true }), '#FFFFFF', n => { shades(n.av.head, false, gold); const q = mk(new THREE.SphereGeometry(0.15, 14, 10), n.av.hairG.children[0].material, n.av.hairG, 0, 0.27, 0.14); q.scale.set(1.25, 0.85, 1.1); for (const ex of [-1, 1]) mk(new THREE.BoxGeometry(0.03, 0.16, 0.06), n.av.hairG.children[0].material, n.av.head, ex * 0.285, -0.06, 0.1); }],
    ['마이클 잭실', '#17171C', 'short', top('#B3121F', { neck: 'collar' }), '#141416', n => { shades(n.av.head); hat(n.av.head, '#141416'); }],
    ['찰리 채플뜨', '#17171C', 'short', top('#1C1C20', { neck: 'collar' }), '#3A3A40', n => { hat(n.av.head, '#141416', true); mk(new THREE.BoxGeometry(0.075, 0.035, 0.02), dark, n.av.head, 0, -0.085, 0.285); const tie = mk(new THREE.BoxGeometry(0.12, 0.05, 0.03), dark, n.av.wear, 0, 0.44, 0.135); }]];
  const PRESS = ['KNN', 'VOGYARN', 'BAZAARN', 'KNITIONAL GEOGRAPHIC'], fl = []; let ci = 0, pi = 0;
  for (let r = 0; r < 6; r++) for (const sx of [-1, 1]) { const z = 17.3 + r * 1.55, x = sx * 2.95, rot = sx > 0 ? -Math.PI / 2 : Math.PI / 2, photo = r < 2;
    const ch = new THREE.Group(); ch.position.set(x, 0, z); ch.rotation.y = rot; scene.add(ch); mk(new THREE.BoxGeometry(0.72, 0.12, 0.7), vel, ch, 0, 0.44, 0); mk(new THREE.BoxGeometry(0.72, 0.85, 0.09), vel, ch, 0, 0.9, -0.36); mk(new THREE.BoxGeometry(0.8, 0.07, 0.1), gold, ch, 0, 1.35, -0.36);
    for (const lx of [-0.3, 0.3]) for (const lz of [-0.3, 0.3]) mk(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 6), gold, ch, lx, 0.2, lz);
    let n; if (photo) { const d = NPCS[pi % NPCS.length]; n = addNpc({ id: 'gp' + pi, name: PRESS[pi], lv: 3, look: { ...d.look, pants: '#2B2F36' }, outfit: top(['#3F5B73', '#2F3A34', '#5A4A6A', '#6B4329'][pi], {}, 'rib'), gala: 'photo', lines: ['이쪽 한 번 봐 주세요!', '오늘의 표지는 누가 될까요', '찰칵, 찰칵'] }, 'city'); pi++;
      const c = new THREE.Group(); c.position.set(0, -0.03, 0.34); n.av.head.add(c); mk(new THREE.BoxGeometry(0.36, 0.24, 0.16), dark, c, 0, 0, 0); const ln = mk(new THREE.CylinderGeometry(0.09, 0.1, 0.16, 12), dark, c, 0, 0, 0.14); ln.rotation.x = Math.PI / 2;
      const fm = new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#fff', emissiveIntensity: 0 }); mk(new THREE.BoxGeometry(0.16, 0.09, 0.1), fm, c, 0, 0.17, 0); const gl = mk(new THREE.SphereGeometry(0.5, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }), c, 0, 0.17, 0.1); fl.push([fm, gl, fl.length]); }
    else { const [name, hair, hairStyle, outfit, pants, deco] = CELEB[ci++]; n = addNpc({ id: 'gc' + ci, name, lv: 5, look: { skin: SK, hair, hairStyle, pants, shoes: pants }, outfit, gala: 'celeb', lines: ['올해 뜬 옷 중에 뭐가 제일 마음에 들어요?', '런웨이 걸어 보세요, 박수 쳐 드릴게요', '그 옷 직접 뜨신 거죠? 멋져요'] }, 'city'); try { deco(n); } catch (e) { console.warn('[gala]', name, e); } }
    n.fixed = true; n.av.mode = 'sit'; n.av.group.position.set(x, 0.08, z); n.av.group.rotation.y = rot; }
  W.update.push(t => { for (const [fm, gl, i] of fl) { const on = Math.sin(t * (S.auto ? 9 : 2.3) + i * 1.9) > (S.auto ? 0.86 : 0.992); fm.emissiveIntensity = on ? 6 : 0; gl.material.opacity = on ? 0.75 : 0; } });
}

// ---------- 부딪힘
function blocked(x, z, area) {
  if (area === 'city') { if (S.xmas) { if (x * x + z * z > 32 * 32 && !(Math.abs(x) < 3.2 && z > 0 && z < 41)) return true; }   // 산타 마을: 원형 천막 마을 안에서만
    else if (x * x + z * z > 41 * 41 && !W.streets.some(s => { const sv = x * s.dx + z * s.dz, l = x * s.rx + z * s.rz; return sv > 20 && sv < 87.6 && Math.abs(l) < 3.4; }) && !(W.xwalk || []).some(f => f(x, z, S.region))) return true; }
  else { const b = W.interiors[area].bounds; if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) return true; }
  for (const c of W.colliders) { if ((c.area || 'city') !== area || (c.reg && c.reg !== S.region) || (c.noX && S.xmas)) continue; const dx = x - c.x, dz = z - c.z, r = c.r + 0.32; if (dx * dx + dz * dz < r * r) return true; }
  for (const b of W.boxes) { if ((b.area || 'city') !== area || (b.reg && b.reg !== S.region) || (b.noX && S.xmas)) continue; const dx = x - b.x, dz = z - b.z, cs = Math.cos(b.rot), sn = Math.sin(b.rot), lx = dx * cs - dz * sn, lz = dx * sn + dz * cs; if (Math.abs(lx) < b.hw + 0.3 && Math.abs(lz) < b.hd + 0.3) return true; }
  return false;
}

// ---------- 조작
const D0 = () => innerWidth < innerHeight ? 11.5 : 9.5;
const cam = { yaw: 0, pitch: 0.34, dist: D0(), ty: 0, tp: 0.34, td: D0() }; cam.ty = cam.yaw;
const inp = { x: 0, y: 0, keys: {} };
{ const joy = $('joy'), knob = joy.firstElementChild; let id = null;
  let sx = 0, sy = 0; const mv = e => { const z = window.__z || 1, m = 36 * z; let dx = e.clientX - sx, dy = e.clientY - sy; const d = Math.hypot(dx, dy); if (d > m) { dx *= m / d; dy *= m / d; } knob.style.transform = `translate(${dx / z}px,${dy / z}px)`; inp.x = dx / m; inp.y = -dy / m; };
  joy.addEventListener('pointerdown', e => { id = e.pointerId; sx = e.clientX; sy = e.clientY; joy.setPointerCapture(id); joy.classList.add('on'); mv(e); e.stopPropagation(); });
  joy.addEventListener('pointermove', e => { if (e.pointerId === id) mv(e); });
  const up = e => { if (e.pointerId === id) { id = null; inp.x = inp.y = 0; knob.style.transform = ''; joy.classList.remove('on'); } }; joy.addEventListener('pointerup', up); joy.addEventListener('pointercancel', up); }
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; inp.keys[e.code] = true; if (e.code === 'Space' || e.code === 'KeyE') { e.preventDefault(); doAct(); } });
addEventListener('keyup', e => { inp.keys[e.code] = false; });
{ const pts = new Map(); let moved = 0, t0 = 0, pinch = 0;
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; t0 = performance.now(); if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } document.activeElement && document.activeElement.blur(); });
  canvas.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY;
    if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); cam.td *= pinch / d; pinch = d; return; }
    moved += Math.abs(dx) + Math.abs(dy); cam.ty -= dx * 0.0062; cam.tp += dy * 0.0042; });
  const up = e => { const had = pts.delete(e.pointerId); if (had && moved < 8 && performance.now() - t0 < 400) tap(e.clientX, e.clientY); };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', e => pts.delete(e.pointerId));
  canvas.addEventListener('wheel', e => { cam.td *= 1 + Math.sign(e.deltaY) * 0.1; }, { passive: true }); }
const ray = new THREE.Raycaster();
function tap(cx, cy) {
  if (S.lock) return; ray.setFromCamera(new THREE.Vector2(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1), camera);
  for (const h of ray.intersectObjects(pickables, true)) { let o = h.object; if (o.userData.cardItem) { if (!o.visible) continue; walk('look'); return openItem(o.userData.cardItem); } while (o) { if (o.userData.xtap) { if (o.userData.xtap()) return; break; } if (o.userData.npc) { const n = o.userData.npc; if (n.area !== 'in' && n.area !== S.area) break; return n.staff ? n.av.say('천천히 둘러보세요 :)') : openNpc(n); } if (o.userData.pick) return S.area === 'yarn' ? openGoods(o.userData.pick) : null; o = o.parent; } }
}

// ---------- 창 · 알림
let toastT; function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2400); }
function sheet(title, sub, body, opt = {}) { $('sheet').innerHTML = `<header><h3 class="j">${title}${sub ? `<small>${sub}</small>` : ''}</h3><button class="x" data-a="close">✕</button></header><div class="body">${body}</div>`; $('sheetWrap').className = 'on' + (opt.side ? ' side' : ''); const pf = S.sheetClose; S.sheetClose = opt.onClose || null; if (pf && !opt.onClose) pf(); }
function closeSheet() { $('sheetWrap').className = ''; const f = S.sheetClose; S.sheetClose = null; if (f) f(); }
$('sheetWrap').addEventListener('click', e => { if (e.target === $('sheetWrap')) return closeSheet(); const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a, v = b.dataset.v; ACT[a] && ACT[a](v, b); });
function place(b, s) { $('placeB').textContent = b; $('placeS').textContent = s || ''; $('place').classList.add('on'); clearTimeout(place.t); place.t = setTimeout(() => $('place').classList.remove('on'), 2600); }
/* 대화 줄은 쌓인다(2026-12-21 대표 확정 시안 town_talk_log_v1): 새 말은 맨 아래, 다섯 줄쯤만 보이고 아래로 끌면 지난 말 · 최근 50줄 · 다른 곳으로 옮기면 비움 · 저장하지 않음 */
const TalkLog = (() => {
  let box, inn, nb, fresh = 0, idle = 0, quiet = 0;
  const atEnd = () => box.scrollHeight - box.clientHeight - box.scrollTop < 6;
  const end = () => { box.scrollTop = box.scrollHeight; };
  function shut() { clearTimeout(idle); box.classList.remove('open'); fresh = 0; nb.classList.remove('on'); end(); }
  function wake() { clearTimeout(idle); idle = setTimeout(shut, 6000); }   // 손을 떼고 6초면 다시 다섯 줄로
  function calm() { box.classList.remove('dim'); clearTimeout(quiet); quiet = setTimeout(() => { if (!box.classList.contains('open')) box.classList.add('dim'); }, 60000); }
  function init() {
    box = $('log'); inn = document.createElement('div'); inn.id = 'logIn'; nb = document.createElement('button'); nb.id = 'logNew'; nb.type = 'button'; box.append(inn, nb);
    nb.onclick = e => { e.stopPropagation(); shut(); };
    box.addEventListener('scroll', () => {
      if (!box.classList.contains('open')) { if (!atEnd()) { const gap = box.scrollHeight - box.clientHeight - box.scrollTop; box.classList.add('open'); box.classList.remove('dim'); box.scrollTop = Math.max(0, box.scrollHeight - box.clientHeight - gap); wake(); } return; }
      wake(); if (atEnd() && fresh) { fresh = 0; nb.classList.remove('on'); }
    });
    ['wheel', 'pointerdown', 'touchstart', 'touchmove'].forEach(k => box.addEventListener(k, e => { e.stopPropagation(); calm(); if (box.classList.contains('open')) wake(); }, { passive: true }));
  }
  return {
    add(who, text) {
      if (!box) init(); const d = document.createElement('div'), b = document.createElement('b'); b.textContent = who; d.append(b, text); inn.append(d);
      while (inn.children.length > 50) inn.firstChild.remove(); box.classList.add('has'); calm();
      if (box.classList.contains('open') && !atEnd()) { fresh++; nb.textContent = '↓ 새 말 ' + fresh; nb.classList.add('on'); } else end();
    },
    clear() { if (!box) return; inn.textContent = ''; box.classList.remove('has', 'open', 'dim'); fresh = 0; nb.classList.remove('on'); clearTimeout(idle); clearTimeout(quiet); }
  };
})();
function log(who, text) { TalkLog.add(who, text); }
function setCoins(n) { const from = S.coins; S.coins = n; const t0 = performance.now(); $('coin').classList.remove('bump'); void $('coin').offsetWidth; $('coin').classList.add('bump'); (function f() { const k = Math.min(1, (performance.now() - t0) / 600); $('coinN').textContent = Math.round(from + (n - from) * k); if (k < 1) requestAnimationFrame(f); })(); }
// 2026-12-10 대표: 구매(실타래·바구니·도안 사기·실 가게·도안 서점)는 나중에 보여 준다 — 지금은 숨김. 시안에서 다시 보려면 주소에 ?shop=1
const SHOP = new URLSearchParams(location.search).has('shop'); if (!SHOP) document.documentElement.classList.add('noshop');
const WALK = [['look', '이웃이 입은 작품 구경하기'], ['try', '마음에 드는 작품 입어 보기'], ['pat', '도안 하나 사 보기'], ['knit', '공방에서 함께 뜨기'], ['yarn', '실 가게에서 실 담기'], ['run', '런웨이 걷기']].filter(w => SHOP || (w[0] !== 'pat' && w[0] !== 'yarn'));
function walk(k) { if (k) S.walk.add(k); $('walkN').textContent = `${S.walk.size}/${WALK.length}`; $('walkL').innerHTML = WALK.map(([id, t]) => `<li class="${S.walk.has(id) ? 'ok' : ''}"><i></i>${t}</li>`).join(''); if (k && !$('walk').hidden && S.walk.size === WALK.length && !S.walkDone) { S.walkDone = true; setTimeout(() => { toast('마을을 한 바퀴 다 도셨어요 🧶'); burst(player.group.position, 14); }, 900); } }
walk(); $('walk').querySelector('h4').onclick = () => $('walk').classList.toggle('fold'); if (innerWidth < 640) $('walk').classList.add('fold');

// ---------- 작품 · 구매
const thumb = it => it.thumbSrc || itemThumb(it), kindKo = { top: '옷', hat: '모자', scarf: '목도리', bag: '가방', legs: '레그워머' };
const itRow = (it, sub) => `<div class="it" data-a="item" data-v="${it.id}"><img src="${thumb(it)}" alt=""><div><b>${it.name}</b><small>${sub || `${it.maker}님이 뜬 ${kindKo[it.kind]} · ${it.took}`}</small>${SHOP ? `<span class="tg">도안 🧶 ${it.pat}</span>` : ''}</div><span class="go">›</span></div>`;
function focusOn(n) { const g = n.av.group; S.focus = n; n.wait = 99; const p = player.group.position; g.rotation.y = Math.atan2(p.x - g.position.x, p.z - g.position.z); n.av.wave(); }
S.friends = new Set(); S.asked = new Set();
function openNpc(n) {
  if (n.gala) { n.av.say(n.lines[Math.floor(Math.random() * n.lines.length)], 3.5); return; }   // 갈라 손님은 말만 한다(작품 창 없음)
  const its = Object.values(n.av.outfit).filter(Boolean); if (!n.fixed) focusOn(n); walk('look');
  sheet(n.name, n.mq ? (n.note || '이웃들이 가장 많이 입어 본 조합') : `뜨개 ${n.lv}단계 · 입고 있는 인증 작품 ${its.length}개`, its.map(it => itRow(it, `${kindKo[it.kind]} · 걸린 시간 ${it.took} · ♥ ${it.likes}`)).join('') + `<div class="buy"><button class="btn line" data-a="tryAll" data-v="${n.id}">통째로 입어 보기</button>${n.mq ? '<button class="btn" data-a="close">닫기</button>' : `<button class="btn p" data-a="hi" data-v="${n.id}">인사하기</button>`}</div>${n.mq ? '' : `<div class="buy" style="margin-top:8px">${S.friends.has(n.id) ? `<button class="btn b" style="flex:1" data-a="dm" data-v="${n.id}">knitup 채팅으로 이어가기</button>` : ''}</div>`}<p class="note">입고 있는 옷은 모두 그 이웃이 직접 떠서 <b>완성작품 인증</b>을 받은 작품이에요.</p>`, { onClose: () => { if (S.focus) { S.focus.wait = 1; S.focus = null; } } });
}
function openItem(id) {
  const it = I[id], mine = S.mine.has(id), has = S.pats.has(id), on = S.worn[it.kind] === id, trying = S.tryOn[it.kind] === id, zc = it.crop || [0.3, 0.3, 0.4, 0.4];
  const zoom = it.photo ? `<div class="zl">편물 가까이</div><div class="zoom" style="background-image:url('${it.photo}');background-size:${Math.round(100 / (zc[2] * 0.45))}%;background-position:${Math.round((zc[0] + zc[2] / 2) * 100)}% ${Math.round((zc[1] + zc[3] / 2) * 100)}%"></div>` : '';
  const buyHtml = SHOP ? `<div class="buy"><button class="btn p" data-a="buyPat" data-v="${id}" ${has ? 'disabled' : ''}>${has ? '도안 보유 중' : `도안 사기<b>🧶 ${it.pat}</b>`}</button><button class="btn" data-a="addKit" data-v="${id}">키트 담기 (실+도안)<b>${won(it.kit)}</b></button></div>
    <p class="note">옷 자체는 살 수 없어요. <b>도안이나 키트를 사서 직접 뜨고 인증하면</b> 내 옷장에 들어와요. 도안은 실타래로 바로, 키트는 집으로 배송돼요.</p>` : '<p class="note">직접 뜨고 인증하면 내 옷장에 들어와요.</p>';
  sheet(it.name, mine ? '내가 인증한 작품' : `${it.maker}님의 인증 작품`, `<div class="hero"><img src="${thumb(it)}" alt=""><div class="lk">♥ ${it.likes}</div>${zoom}</div>
    <div class="meta"><div><small>걸린 시간</small>${it.took}</div><div><small>난이도</small>뜨개 ${it.lv}단계</div><div style="grid-column:1/3"><small>쓴 실</small>${it.yarn}</div></div>
    ${mine ? `<button class="btn p big" style="width:100%" data-a="wear" data-v="${id}">${on ? '벗기' : '입기'}</button><p class="note">내가 인증한 작품이라 언제든 입을 수 있어요.${SHOP ? ' 이웃이 이 작품의 도안·키트를 사면 수익이 쌓여요.' : ''}</p>`
      : `<button class="btn ${trying ? '' : 'b'} big" style="width:100%" data-a="try" data-v="${id}">${trying ? '입어 보기 끝내기' : '내 캐릭터에 입어 보기'}</button>
    ${buyHtml}`}`);
}
const ACT = {
  seatGo() { const P = S.peek; if (!P) return closeSheet(); closeSheet(); S.peek = P; sit(P.s); },
  seatWho(v) { const P = S.peek, x = P && P.list[+v]; if (!x) return; const lv = lvTx(x);
    sheet('', '', `<div class="sjp"><i>${hx([...String(x.n)][0] || '')}</i><b>${hx(x.n)}</b>${lv ? `<small>${lv}</small>` : ''}<div class="sjc"><span>완성작품 ${+x.w || 0}</span><span>뜨는 중 ${+x.k || 0}</span></div></div>`
      + (x.f ? '<p class="note sjh">내 뜨친이에요</p>' : appFn('requestFriend') ? `<button class="btn b big sjb" data-a="seatFr" data-v="${+v}">뜨친 신청</button>` : '')
      + (appFn('openProfile') ? `<button class="btn line big sjb" data-a="seatProf" data-v="${+v}">프로필 전체 보기</button>` : '')
      + `<button class="btn big sjb" data-a="seatBack">‹ ${hx(P.s.tname || '탁자')}로 돌아가기</button>`); },
  seatFr(v) { const P = S.peek, x = P && P.list[+v], f = appFn('requestFriend'); if (!x || !f) return; try { f(String(x.id)); } catch (e) { toast('뜨친 신청을 열지 못했어요'); } },
  seatProf(v) { const P = S.peek, x = P && P.list[+v], f = appFn('openProfile'); if (!x || !f) return; closeSheet(); try { f(String(x.id)); } catch (e) { toast('프로필을 열지 못했어요'); } },
  seatBack() { seatSheet(); },
  close: closeSheet, item: openItem,
  hi(id) { const n = people.find(p => p.id === id); closeSheet(); player.wave(); player.say('안녕하세요!'); log('나', '안녕하세요!'); setTimeout(() => { n.av.wave(); const l = n.lines[Math.floor(Math.random() * n.lines.length)]; n.av.say(l); log(n.name, l); X.hit('greet'); }, 700); },
  try(id) { const it = I[id]; S.tryOn[it.kind] = S.tryOn[it.kind] === id ? null : id; dress(); walk('try'); spinShow(); toast(S.tryOn[it.kind] ? `${it.name} 입어 봤어요` : '원래 옷으로 돌아왔어요'); openItem(id); },
  tryAll(id) { const n = people.find(p => p.id === id); for (const [k, it] of Object.entries(n.av.outfit)) if (it && !S.mine.has(it.id)) S.tryOn[k] = it.id; dress(); walk('try'); closeSheet(); spinShow(); toast(`${n.mq ? '인기 코디' : n.name + '님 코디'}를 입어 봤어요`); },
  wear(id) { const it = I[id]; S.worn[it.kind] = S.worn[it.kind] === id ? null : id; delete S.tryOn[it.kind]; dress(); spinShow(); if (S.worn[it.kind]) X.hit('closet'); if (S.closet) openCloset(S.closet); else openItem(id); },
  buyPat(id) { const it = I[id]; if (S.coins < it.pat) { toast('실타래가 모자라요'); return openCharge(it.pat - S.coins); } setCoins(S.coins - it.pat); S.pats.add(id); walk('pat'); burst(player.group.position, 8); toast('도안을 샀어요 · knitup 앱의 내 도안에 담겼어요'); openItem(id); },
  addKit(id) { const it = I[id]; addCart({ id: 'kit_' + id, name: it.name + ' 키트', sub: it.yarn + ' + 도안', price: it.kit, img: thumb(it) }); },
  tab(v) { openCloset(v); }, charge() { openCharge(); }, web() { openWeb(); }, cart() { openCart(); },
  pay() { const total = S.cart.reduce((a, c) => a + c.price * c.n, 0); S.cart = []; cartBadge(); burst(player.group.position, 12); sheet('주문했어요', '집으로 배송돼요', `<div class="step"><i>✓</i><span>${won(total)} 결제 완료 (시안)</span></div><div class="step"><i>✓</i><span>knitup 앱의 주문 내역에 담겼어요</span></div><p class="note">실물(실·키트)은 일반 결제로, 도안 같은 디지털 상품은 실타래로 사는 구조예요.</p><button class="btn p big" style="width:100%;margin-top:12px" data-a="close">계속 구경하기</button>`); },
  qty(v) { S.q = Math.max(1, Math.min(20, S.q + +v)); $('qN').textContent = S.q; $('qT').textContent = won(S.q * S.goods.item.price); },
  addGoods() { const g = S.goods.item; addCart({ id: g.id, name: g.name, sub: g.spec || g.desc, price: g.price, color: g.color, img: g.tex ? knitThumb(g.tex) : null, n: S.q }); walk('yarn'); closeSheet(); },
  rm(v) { S.cart = S.cart.filter(c => c.id !== v); cartBadge(); openCart(); },
  ask(v) { const q = QNA[+v]; closeSheet(); player.say(q.q); log('나', q.q); setTimeout(() => { author.av.say(q.a, 9); log(author.name, q.a); }, 1300); },
  go(v) { closeSheet(); travel(v); },
  save() { const a = document.createElement('a'); a.href = S.shot; a.download = 'knitup-town.png'; a.click(); },
};
function addCart(c) { const e = S.cart.find(x => x.id === c.id); if (e) e.n += c.n || 1; else S.cart.push({ n: 1, ...c }); cartBadge(); toast(`바구니에 담았어요 · ${c.name}`); }
function cartBadge() { const n = S.cart.reduce((a, c) => a + c.n, 0), b = $('cartN'); b.textContent = n; b.style.display = n ? 'grid' : 'none'; }
function openCart() {
  if (!S.cart.length) return sheet('바구니', '실 · 키트 (집으로 배송)', `<p class="note" style="text-align:center;padding:30px 0">아직 담은 것이 없어요.<br>실 가게에서 실을 집거나, 이웃 작품의 키트를 담아 보세요.</p><button class="btn p big" style="width:100%" data-a="go" data-v="yarn">실 가게로 가기</button>`);
  const total = S.cart.reduce((a, c) => a + c.price * c.n, 0);
  sheet('바구니', '실 · 키트 (집으로 배송)', S.cart.map(c => `<div class="it" style="cursor:default">${c.img ? `<img src="${c.img}" alt="">` : `<div class="sw" style="width:74px;height:74px;margin:0;flex:none;border-radius:14px;background:${c.color}"></div>`}<div><b>${c.name}</b><small>${c.sub || ''}</small><small><b style="display:inline;font-size:13px;color:#22362A">${won(c.price)}</b> × ${c.n}</small></div><button class="x" style="margin-left:auto" data-a="rm" data-v="${c.id}">✕</button></div>`).join('') +
    `<div class="sum"><span>합계</span><span>${won(total)}</span></div><div class="step"><i>1</i><span>배송지 · knitup 앱에 저장한 주소 그대로</span></div><div class="step"><i>2</i><span>결제 · 카드 / 간편결제</span></div><button class="btn p big" style="width:100%;margin-top:8px" data-a="pay">${won(total)} 결제하기</button>`);
}
function openGoods(pick) {
  const g = pick.item; S.goods = pick; S.q = pick.type === 'yarn' ? 2 : 1;
  const head = pick.type === 'yarn' ? `<div class="sw" style="background:${g.color}"></div>` : `<div class="sw" style="background:url('${knitThumb(g.tex)}') center/60%"></div>`;
  sheet(g.name, pick.type === 'yarn' ? g.spec : g.desc, `${head}<div class="qty"><button data-a="qty" data-v="-1">−</button><b class="j" id="qN">${S.q}</b><button data-a="qty" data-v="1">＋</button></div><div class="sum"><span>${pick.type === 'yarn' ? '볼' : '세트'}당 ${won(g.price)}</span><span id="qT">${won(g.price * S.q)}</span></div><button class="btn p big" style="width:100%" data-a="addGoods">바구니에 담기</button><p class="note">선반에서 집은 실은 바구니에 담겼다가, 결제하면 집으로 배송돼요. 산 실은 knitup 앱의 <b>실함</b>에도 자동으로 들어가요.</p>`);
}
function openCharge(need) {
  sheet('실타래', `지금 🧶 ${S.coins}개`, `${need ? `<p class="note" style="margin:0 2px 10px;color:#C0503A;font-weight:700">실타래가 ${need}개 모자라요.</p>` : ''}<div class="step"><i>1</i><span>충전은 knitup 웹에서 (더 싸게)</span></div><div class="step"><i>2</i><span>충전한 실타래는 계정에 바로 들어와요</span></div><div class="step"><i>3</i><span>마을·앱 어디서나 도안을 살 때 사용</span></div><button class="btn p big" style="width:100%;margin-top:10px" data-a="web">웹에서 충전하기 ↗</button><p class="note">실타래는 도안·디지털 꾸미기에만 쓰여요. 실·키트 같은 실물은 일반 결제예요.</p>`);
}
function openWeb() {
  closeSheet(); const w = $('web'); let sel = 2;
  const draw = done => { w.innerHTML = `<div class="bar"><button id="wX">✕</button><div class="url">🔒 <b>https://</b>knitup.co.kr/charge</div></div><div class="pg">${done ? `<h2 class="j">충전했어요 🧶</h2><p>실타래 ${done}개가 계정에 들어왔어요.<br>이제 마을로 돌아가 사용하세요.</p><button class="btn p big" style="width:100%" id="wBack">마을로 돌아가기</button>` : `<h2 class="j">실타래 충전</h2><p>knitup 계정으로 로그인되어 있어요.<br>웹에서 충전하면 앱·마을에서 바로 쓸 수 있어요.</p>${CHARGE.map((c, i) => `<div class="pk ${i === sel ? 'best' : ''}" data-i="${i}" style="${i === sel ? '' : 'border-color:#EEF1EA'}">${c.best ? '<span class="bt">가장 많이 골라요</span>' : ''}<div class="b"></div><div><b class="j">${c.n.toLocaleString()}</b>${c.bonus ? `<small>+${c.bonus} 더</small>` : ''}</div><em>${won(c.won)}</em></div>`).join('')}<div class="pay"><button class="btn p big" style="width:100%" id="wPay">${won(CHARGE[sel].won)} 결제하기</button></div><p style="margin-top:12px;font-size:12px">시안 화면이에요. 실제 결제는 일어나지 않아요.</p>`}</div>`;
    $('wX').onclick = () => w.classList.remove('on');
    if (done) $('wBack').onclick = () => { w.classList.remove('on'); setCoins(S.coins + done); burst(player.group.position, 12); toast(`실타래 ${done}개가 들어왔어요`); };
    else { w.querySelectorAll('.pk').forEach(p => p.onclick = () => { sel = +p.dataset.i; draw(); }); $('wPay').onclick = () => { $('wPay').textContent = '결제 중…'; $('wPay').disabled = true; setTimeout(() => draw(CHARGE[sel].n + (CHARGE[sel].bonus || 0)), 900); }; } };
  draw(); w.classList.add('on');
}
// 옷장 카메라: 캐릭터 앞이 장식·건물에 가리면 막히지 않은 쪽으로 돌려 세운다(가장 덜 도는 방향부터)
function closetYaw() {
  const p = player.group.position, wide = innerWidth >= 900, td = wide ? 5.4 : 6.4, ox = wide ? 1.15 : 0, oy = wide ? 0 : -1.55, ms = [];
  scene.traverseVisible(o => { if (o.isMesh && o !== sky) { for (let q = o; q; q = q.parent) if (q === player.group) return; ms.push(o); } });
  const a = new THREE.Vector3(), c = new THREE.Vector3(); let best = player.face, bn = 9;
  for (const d of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, Math.PI]) {
    const y = player.face + d, tx = p.x + Math.cos(y) * ox, tz = p.z - Math.sin(y) * ox; let n = 0;
    c.set(tx + Math.sin(y) * Math.cos(0.14) * td, Math.max(p.y + 0.45, p.y + 1.15 + oy + Math.sin(0.14) * td), tz + Math.cos(y) * Math.cos(0.14) * td);
    for (const h of [0.25, 0.85, 1.5]) { a.set(p.x, p.y + h, p.z); const L = a.distanceTo(c); ray.near = 0; ray.far = L + 0.6; ray.set(a, c.clone().sub(a).normalize()); let hit = ray.intersectObjects(ms, false).length; if (!hit) { ray.far = L - 0.35; ray.set(c, a.sub(c).normalize()); hit = ray.intersectObjects(ms, false).length; } if (hit) n++; }   // 캐릭터→카메라(카메라가 상자 안에 든 경우까지) · 카메라→캐릭터
    for (const sd of [-1.1, 1.1]) { a.set(p.x, p.y + 0.85, p.z); const t = c.clone(); t.x += Math.cos(y) * sd; t.z -= Math.sin(y) * sd; ray.near = 0; ray.far = a.distanceTo(t) + 0.6; ray.set(a, t.sub(a).normalize()); if (ray.intersectObjects(ms, false).length) n++; }   // 카메라 바로 옆에 상자·기둥이 붙은 자리도 피한다
    for (const up of [1.3, 2.8]) { a.set(p.x, p.y + 1.6, p.z); const t = c.clone(); t.y += up; ray.near = 0; ray.far = a.distanceTo(t) + 0.6; ray.set(a, t.sub(a).normalize()); if (ray.intersectObjects(ms, false).length) n++; }   // 카메라 위쪽이 나뭇가지·지붕 밑인 자리도 피한다
    ray.far = Infinity; if (n < bn) { bn = n; best = y; } if (!n) break;
  }
  return best;
}
function openCloset(tab = 'mine') {
  if (!S.closet) { cam.y0 = cam.ty; player.face = closetYaw(); } S.closet = tab; cam.ty = player.face; cam.td = innerWidth < 900 ? 6.4 : 5.4; cam.tp = 0.14;
  const cur = { ...S.worn, ...S.tryOn }, slot = k => `<div>${kindKo[k]}<b>${cur[k] && I[cur[k]] ? I[cur[k]].name : '—'}</b></div>`;
  const cell = (it, cls = '') => `<div class="cell ${cur[it.kind] === it.id ? 'on' : ''} ${cls}" data-a="${S.mine.has(it.id) ? 'wear' : 'item'}" data-v="${it.id}"><img src="${thumb(it)}" alt="" loading="lazy"><b>${it.name}</b>${S.mine.has(it.id) || !SHOP ? '' : `<small>${S.pats.has(it.id) ? '도안 보유' : '🧶 ' + it.pat}</small>`}</div>`;
  let body;
  if (tab === 'mine') body = `<div class="grid">${ITEMS.concat(TRIAL, APPW.items, BASIC_ID ? [I[BASIC_ID]] : []).filter(i => S.mine.has(i.id)).map(i => cell(i)).join('')}</div>` + (SB && !myCount() ? '<p class="note"><b>인증하면 내가 뜬 작품이 옷이 돼요.</b> 그때까지는 기본 니트를 입어요.</p>' : '<p class="note">옷장에는 <b>내가 떠서 인증한 작품</b>만 들어와요. 인증할 때 올린 사진의 무늬·색이 그대로 옷이 돼요.</p>') + (APPW.wait ? '<p class="note">새로 인증한 작품을 옷으로 만들고 있어요. 다 되면 옷장에 저절로 들어와요.</p>' : '');
  else if (tab === 'pat') body = S.pats.size ? `<div class="grid">${[...S.pats].map(id => cell(I[id], 'lock')).join('')}</div><p class="note">도안을 가진 작품이에요. 다 뜨고 인증하면 '내 작품'으로 옮겨져요.</p>` : `<p class="note" style="text-align:center;padding:26px 0">아직 산 도안이 없어요.<br>이웃이 입은 작품을 눌러 도안을 구해 보세요.</p>`;
  else if (tab === 'look') { const L = player.look, row = (t, k, arr, f) => `<p class="note" style="margin:10px 2px 6px;font-weight:800;color:#22362A">${t}</p><div style="display:flex;gap:8px;flex-wrap:wrap">${arr.map(v => f(v, L[k] === v[0])).join('')}</div>`;
    const chip = k => (v, on) => `<button class="btn ${on ? 'p' : 'line'}" data-a="look" data-v="${k}:${v[0]}">${v[1]}</button>`, dot = k => (v, on) => `<button data-a="look" data-v="${k}:${v[0]}" style="width:44px;height:44px;border-radius:50%;border:4px solid ${on ? '#3E6B48' : '#fff'};background:${v[0]};cursor:pointer;box-shadow:0 3px 0 rgba(34,54,42,.12)"></button>`;
    body = row('머리 모양', 'hairStyle', [['bob', '단발'], ['long', '긴 머리'], ['bun', '똥머리'], ['pony', '묶음'], ['twin', '양갈래']], chip('hairStyle')) + row('머리 색', 'hair', ['#2E2A28', '#4A3A30', '#6B4A3A', '#8A6A4A', '#B98B5A', '#A85A4A', '#7A6A9A'].map(c => [c]), dot('hair')) + row('피부', 'skin', ['#FBE3D0', '#F4D3B8', '#E3B894', '#B98566'].map(c => [c]), dot('skin')) + row('바지', 'pants', ['#59657A', '#3F4756', '#7A6A5A', '#4E5A4A', '#B9A7C9', '#E9DFCB'].map(c => [c]), dot('pants')) + '<p class="note">얼굴·머리는 자유롭게, 옷은 <b>내가 뜬 작품</b>으로. 그래서 마을의 모든 옷에는 이야기가 있어요.</p>'; }
  else body = people.filter(p => p.home).map(n => `<div class="it" data-a="tryAll" data-v="${n.id}">${Object.values(n.av.outfit).filter(Boolean).slice(0, 2).map(it => `<img src="${thumb(it)}" style="width:58px;height:58px" alt="">`).join('')}<div><b>${n.name}님 코디</b><small>${Object.values(n.av.outfit).filter(Boolean).map(i => i.name).join(' + ')}</small><span class="tg">통째로 입어 보기</span></div></div>`).join('');
  sheet('내 옷장', SHOP ? `인증 작품 ${myCount()}개 · 도안 ${S.pats.size}개` : `인증 작품 ${myCount()}개`, `<div class="slots">${['top', 'hat', 'scarf', 'bag'].concat([...S.mine].some(id => I[id] && I[id].kind === 'legs') ? ['legs'] : []).map(slot).join('')}</div><div class="tabs"><button class="${tab === 'mine' ? 'on' : ''}" data-a="tab" data-v="mine">내 작품</button>${SHOP ? `<button class="${tab === 'pat' ? 'on' : ''}" data-a="tab" data-v="pat">뜨는 중·도안</button>` : ''}<button class="${tab === 'fit' ? 'on' : ''}" data-a="tab" data-v="fit">이웃 코디</button><button class="${tab === 'look' ? 'on' : ''}" data-a="tab" data-v="look">모습</button></div>${body}`, { side: true, onClose: () => { S.closet = null; cam.td = D0(); cam.tp = 0.34; if (cam.y0 != null) { cam.ty = cam.y0; cam.y0 = null; } } });
}
ACT.look = v => { const [k, val] = v.split(':'); player.restyle({ [k]: val }); openCloset('look'); };
ACT.newWork = () => toast('knitup 앱의 완성작품 인증으로 이어져요');
function openBooks() { sheet('도안 서점', '이웃의 인증 작품을 도안으로', `<div class="grid">${ITEMS.filter(i => !S.mine.has(i.id)).sort((a, b) => b.likes - a.likes).map(it => `<div class="cell" data-a="item" data-v="${it.id}"><img src="${thumb(it)}" alt=""><b>${it.name}</b><small>${S.pats.has(it.id) ? '보유 중' : '🧶 ' + it.pat}</small></div>`).join('')}</div><p class="note">도안이 팔리면 작품을 뜬 이웃과 도안 작가에게 수익이 나뉘어요(구조는 협의 필요).</p>`); }
// 산타 마을 지도(2026-12-14 대표 [이정표 #1-11]): 산타 마을 특집이라 '다른 지역' 줄을 빼고, 큰 트리 광장 · 런웨이 · 내 집 · 천막 탁자 열두 곳만 보인다
// 지도 목록의 작은 그림(2026-12-14 대표 [이정표 #1-31] "색상으로 된 네모 말고, 실제 모양") — 트리 · 런웨이 · 집 · 천막(지붕 모양·색 그대로)
const mapIco = (k, col) => { const v = b => `<svg viewBox="0 0 40 40" width="40" height="40" style="display:block">${b}</svg>`;
  if (k === 'tree') return v('<polygon points="20,6 29,18 25,18 32,27 26,27 34,35 6,35 14,27 8,27 15,18 11,18" fill="#2F6B4A"/><rect x="18" y="35" width="4" height="3" fill="#6B4329"/><circle cx="16" cy="23" r="1.6" fill="#C8372D"/><circle cx="24" cy="29" r="1.6" fill="#C8372D"/><circle cx="23" cy="17" r="1.4" fill="#F6D58A"/><circle cx="13" cy="31" r="1.4" fill="#F6D58A"/><polygon points="20,2 21.2,5 24.4,5 21.8,6.9 22.8,10 20,8.1 17.2,10 18.2,6.9 15.6,5 18.8,5" fill="#E8C36A"/>');
  if (k === 'runway') return v('<polygon points="16,8 24,8 33,36 7,36" fill="#C8372D"/><polygon points="17.5,8 22.5,8 28,36 12,36" fill="#E04A3C"/><rect x="11" y="5" width="18" height="3" rx="1" fill="#E8C36A"/><circle cx="6" cy="14" r="2" fill="#F6D58A"/><circle cx="34" cy="14" r="2" fill="#F6D58A"/><circle cx="5" cy="24" r="2" fill="#F6D58A"/><circle cx="35" cy="24" r="2" fill="#F6D58A"/>');
  if (k === 'home') return v('<rect x="9" y="19" width="22" height="16" fill="#F3E4CC"/><polygon points="5,20 20,7 35,20" fill="#6A4A6A"/><rect x="26" y="9" width="4" height="7" fill="#6A4A6A"/><rect x="17" y="25" width="6" height="10" rx="1" fill="#8A5A3A"/><rect x="11" y="23" width="4" height="4" fill="#F6D58A"/><rect x="25" y="23" width="4" height="4" fill="#F6D58A"/><path d="M5 20 L20 7 L35 20" fill="none" stroke="#fff" stroke-width="1.6"/>');
  const c = col || '#466451', base = '<rect x="9" y="24" width="22" height="11" fill="#FFF4DC" stroke="#D9C9A8" stroke-width="0.8"/><rect x="17" y="27" width="6" height="8" fill="#6B4329"/>', val = (x1, x2, y) => { let d = `M${x1} ${y}`; const n = 5, w = (x2 - x1) / n; for (let i = 0; i < n; i++) d += ` q${w / 2} 3 ${w} 0`; return `<path d="${d}" fill="none" stroke="#FFF4DC" stroke-width="1.6"/>`; };
  const roof = { spike: `<polygon points="20,3 33,24 7,24" fill="${c}"/>${val(7, 33, 24)}`, dome: `<path d="M6 24 A14 14 0 0 1 34 24 Z" fill="${c}"/><circle cx="20" cy="9.5" r="1.6" fill="#E8C36A"/>${val(6, 34, 24)}`,
    tier: `<polygon points="14,6 26,6 30,14 10,14" fill="${c}"/><polygon points="11,14 29,14 34,24 6,24" fill="${c}"/><rect x="10" y="13.4" width="20" height="1.4" fill="#FFF4DC"/>${val(6, 34, 24)}`,
    wide: `<polygon points="20,10 38,24 2,24" fill="${c}"/>${val(2, 38, 24)}` }[k] || `<polygon points="20,3 33,24 7,24" fill="${c}"/>`;
  return v(base + roof); };
function openXmasMap() { const row = (id, nm, sub, ico) => `<div class="mapi" data-a="go" data-v="${id}"><i style="background:#EEF3EA;overflow:hidden">${ico}</i><div><b class="j">${nm}</b><small>${sub || ''}</small></div></div>`, pl = id => W.places.find(p => p.id === id && !p.noX);
  const rw = pl('runway'), hm = pl('xhome');
  sheet('마을 지도', RG().name + ' · 누르면 바로 이동해요', row('plaza', RG().plaza, '마을 한가운데', mapIco('tree')) + (rw ? row('runway', rw.name, rw.sub, mapIco('runway')) : '') + (hm ? row('xhome', hm.name, hm.sub, mapIco('home')) : '')
    + '<div style="font-size:12.5px;font-weight:800;color:var(--mut);margin:12px 4px 6px">천막 탁자</div>' + W.places.filter(p => /^tent\d+$/.test(p.id)).map(p => row(p.id, p.name, p.sub, mapIco(p.shape, p.col))).join('')); }
function openMap() { if (S.xmas) return openXmasMap(); const live = { studio: '모임 중', cafe: '7명' }, col = Object.fromEntries(WORLD.buildings.map(b => [b.id, b.roof])); sheet('마을 지도', RG().name + ' · 누르면 바로 이동해요', `<div class="mapi" data-a="regions" style="background:#22362A;color:#fff"><i style="background:#F6D58A"></i><div><b class="j">다른 지역 · 다른 방으로</b><small style="color:#DDE8D6">제주 · 강릉 … 지역마다 공방·카페·모임이 달라요</small></div></div>` + (S.region === HOME_REG || S.xmas ? '' : `<div class="mapi" data-a="goHome"><i style="background:#6A4A6A"></i><div><b class="j">내 집</b><small>${REGIONS.find(r => r.id === HOME_REG).name}에 있어요${ME.dong ? ' · ' + ME.dong : ''}</small></div><em style="background:#3E6B48">가기</em></div>`) + [...W.places.filter(p => p.id !== 'closet' && (p.id !== 'home' || S.region === HOME_REG) && !(p.noX && S.xmas) && !(p.reg && p.reg !== S.region)), { id: 'plaza', name: RG().plaza, sub: '마을 한가운데' }].map(p => `<div class="mapi" data-a="go" data-v="${p.id}"><i style="background:${col[p.id] || (p.id === 'runway' ? '#F6D58A' : '#C98F7B')}"></i><div><b class="j">${p.name}</b><small>${p.sub || ''}</small></div>${live[p.id] ? `<em>${live[p.id]}</em>` : ''}</div>`).join('')); }

// ---------- 이동 · 드나들기
function fade(fn) { S.lock = true; $('fade').classList.add('on'); setTimeout(() => { fn(); setTimeout(() => { $('fade').classList.remove('on'); S.lock = false; }, 120); }, 300); }
// 일어날 자리 — 앞부터 옆·뒤 순서로, 가까운 빈 자리를 넓혀 가며 찾는다(소파처럼 앞이 탁자로 막혀도 갇히지 않게, 이정표 #1-44)
function standOut(s, p) { for (const d of [1.05, 1.4, 1.8, 2.2, 2.6, 3.0, 3.5]) for (const a of [0, 0.8, -0.8, 1.57, -1.57, 2.3, -2.3, 3.14]) { const t = s.rot + a, x = s.x + Math.sin(t) * d, z = s.z + Math.cos(t) * d; if (!blocked(x, z, S.area)) { p.set(x, 0, z); return; } } }
function standUp() { if (!S.seat) return; const s = S.seat, p = player.group.position; s.taken = null; S.seat = null; Cam.leave(); Radio.duck(false); player.mode = 'idle'; standOut(s, p); p.y = 0; $('sess').classList.remove('on'); cam.td = S.area === 'city' ? D0() : 9; }
function setArea(a) { if (a !== S.area) TalkLog.clear(); S.area = a; document.body.classList.toggle('athome', a === 'home'); document.body.classList.toggle('atcafe', a === 'cafe'); const inn = a !== 'city'; sky.visible = !inn; stars.visible = !inn; scene.background = inn ? new THREE.Color('#EADFCB') : null; scene.fog.near = inn ? 40 : 55; scene.fog.far = inn ? 120 : 170; scene.fog.color.set(inn ? '#EADFCB' : fogC()); }
function enter(id, back) { standUp(); S.back = back || null; fade(() => { const it = W.interiors[id]; setArea(id); if (id === 'home') applyHome(); player.group.position.set(it.spawn.x, 0, id === 'home' ? 1.4 : it.spawn.z); player.face = Math.PI; cam.yaw = cam.ty = 0; cam.tp = id === 'home' ? 0.3 : 0.46; cam.td = id === 'home' ? 6 : 9; const b = WORLD.buildings.find(b => b.id === id) || { name: '내 집', sub: '내 작품으로 꾸민 집' }; place(back && back.type !== 'home' ? back.name : b.name, back && back.type !== 'home' ? back.st : b.sub); if (id === 'studio') setTimeout(() => { author.av.wave(); author.av.say('어서 오세요! 빈자리에 앉아 같이 떠요 🧶', 6); log(author.name, '어서 오세요! 빈자리에 앉아 같이 떠요'); }, 900); }); }
function travel(id) { standUp(); fade(() => { setArea('city'); const p = id === 'plaza' ? { x: 0, z: 11, face: Math.PI } : W.places.find(p => p.id === id); player.group.position.set(p.x, 0, p.z); player.face = p.face; cam.yaw = cam.ty = p.face + Math.PI + 0.35; cam.tp = 0.34; cam.td = D0(); place(id === 'plaza' ? RG().plaza : p.name, p.sub); }); }
// 함께 뜨기 화면에서 카메라를 끈 칸에 넣을 캐릭터 전신(멈춘 그림). 작은 화면을 따로 두고 한 번 그려 그림으로 돌려준다(같은 옷이면 다시 그리지 않음)
const Snap = { r: null, sc: null, cm: null, memo: new Map() };
function snapAvatar(src, sig) {
  if (Snap.memo.has(sig)) return Snap.memo.get(sig);
  try {
    if (!Snap.r) {
      const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(360, 480, false); r.outputColorSpace = renderer.outputColorSpace; r.toneMapping = renderer.toneMapping; r.toneMappingExposure = renderer.toneMappingExposure;
      const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight('#F4F8FF', '#D9DFC4', 1.3)); const d = new THREE.DirectionalLight('#FFF0D2', 2.2); d.position.set(2.5, 4, 3.5); sc.add(d);
      const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.3, 0.44, 24), new THREE.MeshStandardMaterial({ color: '#C9A37A', roughness: 0.9 })); stool.position.y = 0.22; sc.add(stool);
      const cm = new THREE.PerspectiveCamera(28, 3 / 4, 0.1, 40); Snap.r = r; Snap.sc = sc; Snap.cm = cm;
    }
    const av = new Avatar({ ...(src.look || {}), name: '', tag: '' }); av.setOutfit(src.outfit || {}); av.mode = 'knit'; for (let i = 0; i < 40; i++) av.update(0.05);
    av.group.position.set(0, 0.08, 0); av.group.rotation.y = 0.4; Snap.sc.add(av.group);
    Snap.cm.position.set(0, 1.15, 4.6); Snap.cm.lookAt(0, 0.8, 0); Snap.r.render(Snap.sc, Snap.cm);
    const url = Snap.r.domElement.toDataURL('image/png'); Snap.sc.remove(av.group);
    if (Snap.memo.size > 60) Snap.memo.clear(); Snap.memo.set(sig, url); return url;
  } catch (e) { console.warn('[snap]', e); return null; }
}
const camPic = id => { if (id === 'me') return snapAvatar(player, 'me|' + JSON.stringify(S.worn) + JSON.stringify(S.tryOn)); const P = Net.peers.get(id); return P ? snapAvatar(P.av, id + '|' + P.w) : null; };
// [이정표 #1-36] 탁자를 누르면 앉기 전에 누가 앉아 있는지 보는 창(2026-12-14 대표 "화면만 시안대로" — 시안 town_seat_join_v1). 들어가는 조건은 그대로 — 뜨친이 없어도 누구나 함께 뜬다
//   서버 town_seat_peek(schema 225)는 보기만 하고 나를 앉히지 않는다. 이름을 누르면 프로필 요약 + [뜨친 신청](앱의 신청 창) · [프로필 전체 보기](앱의 프로필 화면)
const seatId = s => S.region + ':' + s.area + (s.table != null ? ':' + s.table : '');
const hx = t => String(t == null ? '' : t).replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' })[c]);
const lvTx = x => x.kn >= x.cr && x.kn > 0 ? '대바늘 ' + x.kn + '단계' : x.cr > 0 ? '코바늘 ' + x.cr + '단계' : '';
const appFn = f => { try { return window.parent !== window && typeof window.parent[f] === 'function' ? window.parent[f] : null; } catch (e) { return null; } };
async function seatPeek(s) {
  let sb = null; try { sb = window.parent !== window && window.parent.KN_TOWN_SB; } catch (e) { /* 시안 */ }
  if (!sb || s.area === 'studio') return sit(s);   // 시안(앱 밖)·작가 자리는 그대로 바로 앉는다
  let list = []; try { const r = await sb.rpc('town_seat_peek', { p_seat: seatId(s) }); if (!r.error && Array.isArray(r.data)) list = r.data.filter(x => x && x.n).slice(0, 30); } catch (e) { /* 끊겨 있으면 빈 탁자처럼 */ }
  S.peek = { s, list }; seatSheet();
}
function seatSheet() { const P = S.peek; if (!P) return; const { s, list } = P;
  const rows = list.map((x, i) => `<div class="sjr" data-a="seatWho" data-v="${i}"><i>${hx([...String(x.n)][0] || '')}</i><div><b>${hx(x.n)}</b>${lvTx(x) ? `<small>${lvTx(x)}</small>` : ''}</div>${x.f ? '<em>내 뜨친</em>' : ''}<u>›</u></div>`).join('');
  sheet(hx(s.tname || '함께 뜨는 자리'), list.length ? `지금 ${list.length}명이 함께 뜨고 있어요` : '아직 아무도 없어요',
    list.length ? `<div class="sjl">${rows}</div><button class="btn p big sjb" data-a="seatGo">함께 뜨기</button><p class="note sjh">카메라와 마이크는 꺼진 채로 시작해요</p>`
      : `<div class="sjn">먼저 앉아 계시면 이웃이 찾아와 함께 뜰 수 있어요.</div><button class="btn p big sjb" data-a="seatGo">앉아서 뜨기</button>`);
}
window.KN_TOWN_VIS = on => Radio.hide(!on);
window.KN_SEAT_GO = id => {   // [이정표 #1-39] 대화방 초대 카드의 [함께 뜨러 가기] → 그 탁자 앞으로 가서 탁자 창(앉는 것은 회원이 [함께 뜨기])
  const [reg, area, tb] = String(id || '').split(':');
  const s = REGIONS.some(r => r.id === reg) && (area === 'city' || area === 'cafe') && W.seats.find(x => x.area === area && x.kind !== 'bench' && x.table != null && String(x.table) === tb && (!x.reg || x.reg === reg));
  if (!s) { toast('그 탁자를 찾지 못했어요'); return false; }
  closeSheet(); if (S.seat) standUp(); S.back = null;
  fade(() => {
    if (reg !== S.region) { setArea('city'); applyRegion(reg); regUi(); }
    if (S.area !== area) setArea(area);
    const p = player.group.position; p.set(s.x, 0, s.z + 1.6);
    for (const [f, r] of [[-1.2, 0], [0, 1.2], [0, -1.2], [1.2, 0]]) { const x = s.x + Math.sin(s.rot) * f + Math.cos(s.rot) * r, z = s.z + Math.cos(s.rot) * f - Math.sin(s.rot) * r; if (!blocked(x, z, area)) { p.set(x, 0, z); break; } }
    player.face = s.rot; player.mode = 'idle'; cam.yaw = cam.ty = 0; cam.td = area === 'city' ? D0() : 9;
    if (area === 'cafe') { const b = WORLD.buildings.find(b => b.id === 'cafe'); if (b) place(b.name, b.sub); } else { const R = RG(); place(R.name, `${R.plaza} · ${R.sub}`); }
  });
  setTimeout(() => seatPeek(s), 600);
  return true;
};
function sit(s) { S.seat = s; s.taken = 'me'; X.seat(s); player.group.position.set(s.x, s.y, s.z); player.face = s.rot; player.group.rotation.y = s.rot; player.mode = 'knit'; S.sessT = 0; S.rows = 0; $('rowN').textContent = 0; cam.td = 7; cam.tp = 0.5;
  if (s.area === 'home') { player.mode = 'sit'; toast('소파에 앉아 쉬어요'); return; }   // 집은 쉬는 곳 — 뜨개·카메라 없음(2026-12-12 대표)
  if (s.kind === 'bench') { toast('벤치에 앉아 한 단 떠요'); return; }
  Radio.duck(true);
  const pk = S.peek && S.peek.s === s ? S.peek : null; S.peek = null;
  Cam.join(S.region + ':' + s.area + (s.table != null ? ':' + s.table : ''), new URLSearchParams(location.search).get('name') || ME.name, { seat: true, quick: s.area !== 'studio' && !!pk, now: !!(pk && pk.list.length), /* 탁자에서 나눈 글은 마을 대화 줄에 옮겨 적지 않는다 — 일어난 뒤에도 마을 화면에 남았음(2026-12-27 대표) */ note: toast, leave: standUp, nid: Net.uid, pic: camPic, title: s.area === 'studio' ? '숲길 작가의 모임' : s.tname ? s.tname : '함께 뜨는 자리', invite: s.area !== 'studio' && appFn('tsInvite') ? () => { const f = appFn('tsInvite'); if (f) f(seatId(s), s.tname || (s.area === 'cafe' ? `카페 ${(+s.table || 0) + 1}번 탁자` : '')); } : null,   /* [이정표 #1-39] 혼자 기다릴 때 [뜨친 초대하기] — 고르기 창은 앱이 띄움 */ cap: s.area === 'studio' ? Net.caps.cafe : 0, host: s.area === 'studio' && (() => { try { return !!(window.parent !== window && window.parent.KN_TOWN_ME && window.parent.KN_TOWN_ME.author); } catch (e) { return false; } })() });   /* 카메라 방 이름에는 마을 번호를 넣지 않는다 — 어느 마을에서 들어와도 같은 카페. 작가 자리는 20명까지, 작가는 처음부터 큰 칸 */   // 같은 자리에 앉은 이웃과 카메라로 함께 뜨기
  walk('knit'); const st = s.area === 'studio', ppl = st ? studioPpl : cafePpl.filter(n => cafeSeats[n.seat].table === s.table);
  $('sessT').textContent = st ? '숲길 작가의 모임' : ppl.length ? '함께 뜨는 자리' : '혼자 뜨는 자리'; $('bAsk').style.display = st ? '' : 'none';
  $('sessP').innerHTML = ppl.map(n => `<span class="${n.tag === 'author' ? 'host' : ''}"><i></i>${n.name}</span>`).join('') + '<span><i></i>나</span>'; $('sess').classList.add('on'); $('sess').classList.toggle('voice', S.voice);
  if (st) setTimeout(() => { author.av.say('소매 코 줍는 중이에요. 막히면 물어보세요!', 6); log(author.name, '소매 코 줍는 중이에요. 막히면 물어보세요!'); }, 1200);
}
$('bRow').onclick = () => { S.rows++; $('rowN').textContent = S.rows; if (S.rows % 5 === 0) { burst(player.group.position, 5); toast(`${S.rows}단! 잘하고 있어요`); } };
$('bAsk').onclick = () => sheet('작가에게 질문', '모임 중에는 바로 답해 줘요', QNA.map((q, i) => `<button class="q" data-a="ask" data-v="${i}">${q.q}</button>`).join('') + '<p class="note">직접 적어서 묻거나, 음성을 켜고 말로 물어볼 수도 있어요.</p>');
$('bVoice').onclick = () => { S.voice = !S.voice; $('bVoice').textContent = S.voice ? '음성 끄기' : '음성 켜기'; $('bVoice').classList.toggle('p', S.voice); $('sess').classList.toggle('voice', S.voice); toast(S.voice ? '음성 방에 들어왔어요 (시안: 소리는 나지 않아요)' : '음성을 껐어요'); };
setInterval(() => { if (!S.voice) return; const sp = [...$('sessP').children]; sp.forEach(s => s.classList.remove('talk')); sp[Math.floor(Math.random() * sp.length)]?.classList.add('talk'); }, 1400);

// ---------- 지역 · 방: 지역마다 마을이 있고, 방에 인원 한도는 없다(붐비면 방이 늘어난다)
function RG() { return REGIONS.find(r => r.id === S.region); }
const SKYD = Object.fromEntries(REGIONS.map(r => [r.id, skyTex(r.sky)]));
function regUi() { const R = RG(); $('regT').textContent = `${R.short}${S.shard > 1 ? ' ' + S.shard : ''} · ${S.hereN || R.online}명`; }
function reshuffle(names) {
  const by = k => ITEMS.filter(i => i.kind === k && !ME.mine.includes(i.id)), pick = a => a[Math.floor(Math.random() * a.length)];
  people.filter(p => p.home).forEach((n, i) => { const o = { top: pick(by('top')) }; if (Math.random() < 0.5) o.hat = pick(by('hat')); if (Math.random() < 0.5) o.scarf = pick(by('scarf')); if (Math.random() < 0.4) o.bag = pick(by('bag'));
    n.av.setOutfit(o); for (const id in (n.cards || {})) n.av.group.remove(n.cards[id]); n.cards = {}; n.cI = 0;
    if (names) { n.name = names[i % names.length]; n.av.setName(n.name); }
    for (let k = 0; k < 8; k++) { const a = Math.random() * 6.283, r = 6 + Math.random() * 11, x = Math.sin(a) * r, z = Math.cos(a) * r; if (!blocked(x, z, 'city')) { n.av.group.position.set(x, 0, z); n.home = [x, z]; n.tgt = null; n.wait = Math.random() * 3; break; } } });
}
const NAMES0 = NPCS.map(n => n.name);
const HOME_REG = ME.homeReg || 'seoul';
function applyRegion(id) {
  S.region = id; const R = RG(); S.room = R.join;
  { const mh = id === HOME_REG, H = W.myHome; H.lb.visible = mh; H.alt.visible = !mh; H.shop.mine = mh; H.shop.name = mh ? '내 집' : '도토리네'; H.zone.label = mh ? '내 집 들어가기' : '도토리네 문 두드리기'; }   // 내 집은 내 핀이 있는 동네의 마을에만
  for (const k in R.b) { const b = W.B[k], [nm, sub] = R.b[k]; b.def.name = nm; b.def.sub = sub; b.sign.material.map = signTexture(nm, sub, b.def.sign); b.sign.material.needsUpdate = true; const p = W.places.find(p => p.id === k); if (p) p.name = nm; }
  const jj = id === 'jeju'; for (const h of W.houses) { h.wall.material = jj ? W.basaltMat : h.mat0; h.roof.visible = !jj; h.thatch.visible = jj; }
  W.wallMat.map = jj ? W.basalt : W.hedge; W.wallMat.color.set(jj ? '#ffffff' : '#9CC79A'); W.wallMat.needsUpdate = true; W.ringTrees.forEach(t => t.visible = !jj); W.palms.visible = jj;
  { const xm = !!R.xmas; S.xmas = xm; document.body.classList.toggle('xmas', xm); W.fountain.visible = !xm; W.flowers.visible = !xm; W.balloon.visible = !xm; W.clouds.forEach(c => c.visible = !xm); W.allTrees.forEach(t => t.visible = !xm); W.xGone.forEach(o => o.visible = !xm); W.mq.forEach(o => o.visible = !xm);
    people.forEach(n => { if (!n.stX) return; if (xm) { n.st = null; n.home = [0, 12]; } else if (!n.st) { const s = n.st = n.stX; n.home = null; n.tgt = null; n.av.group.position.set(s.dx * 34 + s.rx * 1.6, 0, s.dz * 34 + s.rz * 1.6); } });   // 산타 마을에는 거리가 없다 — 거리 이웃은 광장으로
    if (xm) W.ringTrees.forEach(t => t.visible = false); else W.ringTrees.forEach(t => t.visible = !jj);
    if (xm) for (const h of W.houses) { h.wall.material = h.matX; h.roof.visible = true; h.thatch.visible = false; } for (const h of W.houses) h.roof.material = xm ? W.snowRoof : h.rmat0;
    W.hills.forEach(h => { h._c = h._c || '#' + h.material.color.getHexString(); h.material.color.set(xm ? '#E6EDF5' : h._c); }); snowP.visible = xm && S.area === 'city'; W.plaza.material.color.set(xm ? '#C9D6EA' : '#ffffff');
    if (S.area === 'city') scene.fog.color.set(fogC()); $('bMusic').style.display = xm ? '' : 'none'; if (!xm) { Radio.stop(); $('musicT').textContent = '음악'; } }
  for (const k in W.marks) W.marks[k].visible = k === id; W.sea.visible = !!R.sea; W.hills.forEach(h => h.visible = !R.sea); W.ground.material.color.set(R.ground);
  SKY.day = SKYD[id]; sky.material.map = skyM();
  reshuffle(R.names || NAMES0); regUi(); X.region(id);
}
const REG_AT = { santa: [56, 7], seoul: [35, 22], gangneung: [71, 21], jeju: [33, 91], '부산 마을': [79, 66], '전주 마을': [37, 58], '대구 마을': [66, 50] };
// 방(서버)은 화면에 보이지 않는다 — 사람이 많으면 서버가 알아서 나눠 넣는다. 화면에는 지금 열린 곳·진행 중인 모임만
const BUSY = 160, satCol = p => p >= 0.9 ? '#D9644E' : p >= 0.4 ? '#E2A93B' : '#4FA36B', satWord = p => p >= 0.9 ? '북적여요' : p >= 0.4 ? '활발해요' : '한적해요';
const regSat = r => Math.min(1, r.online / BUSY);
function openRegion(pick) {
  const P = REGIONS.find(r => r.id === (pick || S.regPick || S.region)); S.regPick = P.id; const here = P.id === S.region, ps = regSat(P);
  const pin = (r, soon) => { const at = REG_AT[soon ? r : r.id], on = !soon && r.id === P.id, p = soon ? 0 : regSat(r), c = soon ? '#B9C2B4' : satCol(p);
    return `<div ${soon ? '' : `data-a="regPick" data-v="${r.id}"`} style="position:absolute;left:${at[0]}%;top:${at[1]}%;transform:translate(-50%,-50%);text-align:center;cursor:${soon ? 'default' : 'pointer'};opacity:${soon ? .75 : 1};z-index:${on ? 3 : 1}">
      <div style="width:${on ? 58 : 48}px;height:${on ? 58 : 48}px;margin:0 auto;border-radius:50%;background:conic-gradient(${c} ${Math.round(p * 360)}deg,#fff 0);padding:5px;box-shadow:0 3px 0 rgba(34,54,42,.18)${on ? ',0 0 0 4px #22362A' : ''};${soon ? 'border:2px dashed #9AA394;background:#EEF1E8;' : ''}"><div style="width:100%;height:100%;border-radius:50%;background:${soon ? '#EEF1E8' : r.col};color:#fff;display:grid;place-items:center;font-weight:800;font-size:${on ? 15 : 13}px;line-height:1">${soon ? '<span style="color:#7C8676;font-size:10px">준비</span>' : `<span>${r.meets}<small style="font-size:9px;font-weight:700;display:block;margin-top:1px">모임</small></span>`}</div></div>
      <div style="margin-top:4px;background:${on ? '#22362A' : '#fff'};color:${on ? '#fff' : '#22362A'};border-radius:99px;padding:3px 9px;font-size:11.5px;font-weight:800;white-space:nowrap;box-shadow:0 2px 0 rgba(34,54,42,.12)">${soon ? r.replace(' 마을', '') : r.short.replace(' 마을', '')}${soon ? '' : ` <span style="font-weight:600;opacity:.75">${r.online}명</span>`}</div>${!soon && r.id === HOME_REG ? '<div style="position:absolute;left:50%;top:-9px;margin-left:12px;background:#6A4A6A;color:#fff;border-radius:99px;padding:2px 7px;font-size:10px;font-weight:800;white-space:nowrap;box-shadow:0 2px 0 rgba(34,54,42,.2)">내 집</div>' : ''}</div>`; };
  const map = `<div style="position:relative;width:100%;aspect-ratio:300/330;max-height:46vh;margin:0 auto;border-radius:22px;overflow:hidden;background:linear-gradient(#CFE7F1,#DDEFF3)">
    <svg viewBox="0 0 300 330" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%"><path d="M95 40 140 28 185 22 205 45 222 85 240 130 252 180 245 225 215 248 180 255 150 268 115 262 88 270 75 240 85 205 70 175 85 150 72 120 95 105 80 75Z" fill="#E4EFD8" stroke="#fff" stroke-width="7" stroke-linejoin="round"/><ellipse cx="100" cy="302" rx="30" ry="12" fill="#E4EFD8" stroke="#fff" stroke-width="6"/><path d="M150 40 165 90 175 150 190 215" fill="none" stroke="#D3E3C4" stroke-width="5" stroke-linecap="round" stroke-dasharray="2 9"/></svg>
    ${REGIONS_SOON.map(n => pin(n, true)).join('')}${REGIONS.map(r => pin(r)).join('')}
    <div style="position:absolute;right:10px;bottom:9px;display:flex;gap:9px;font-size:10.5px;font-weight:700;color:#55604F;background:rgba(255,255,255,.85);border-radius:99px;padding:4px 10px">${[['#4FA36B', '한적'], ['#E2A93B', '활발'], ['#D9644E', '북적']].map(([c, t]) => `<span><i style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${c};margin-right:4px"></i>${t}</span>`).join('')}</div></div>`;
  const stat = (n, t) => `<div style="flex:1;background:#F3F1EA;border-radius:14px;padding:10px 4px;text-align:center"><b class="j" style="display:block;font-size:20px;color:#22362A">${n}</b><small style="font-size:11.5px;color:#55604F">${t}</small></div>`;
  const KI = { cafe: ['☕', '뜨개 카페'], studio: ['🧶', '공방'], yarn: ['🧵', '실 가게'] };
  sheet('마을 옮기기', `지금 ${RG().name}`, map
    + `<div style="background:#fff;border-radius:18px;padding:14px 14px 12px;margin:12px 0 10px"><div style="display:flex;align-items:center;gap:10px"><i style="width:14px;height:14px;border-radius:50%;background:${P.col};flex:none"></i><b class="j" style="font-size:18px;flex:1">${P.name}</b><em style="font-style:normal;font-weight:800;font-size:12px;color:#fff;background:${satCol(ps)};border-radius:99px;padding:4px 10px">${satWord(ps)}</em></div>
      <div style="display:flex;gap:7px;margin-top:10px">${stat(P.online, '지금 이웃')}${stat(P.meets, '진행 중 모임')}${stat(P.cafes, '열린 카페')}${stat(P.studios, '공방')}</div></div>`
    + (P.id === HOME_REG ? `<div class="mapi" data-a="goHome"><i style="background:#6A4A6A;display:grid;place-items:center;font-style:normal;font-size:20px">🏠</i><div style="flex:1"><b class="j">내 집이 있는 마을</b><small>${ME.dong ? ME.dong + ' · ' : ''}우리 집 골목</small></div><em style="background:#3E6B48">내 집으로</em></div>` : '')
    + '<p class="note" style="margin:2px 2px 6px;font-weight:800;color:#22362A">지금 진행 중</p>'
    + P.live.map(l => `<div class="mapi" style="cursor:default"><i style="background:#DDE8D6;display:grid;place-items:center;font-style:normal;font-size:20px">${KI[l[0]][0]}</i><div style="flex:1;min-width:0"><b class="j">${l[1]}</b><small>${KI[l[0]][1]} · ${l[2]}</small></div><em style="background:#3E6B48">${l[3]}명</em></div>`).join('')
    + (here ? '<div id="roomList"></div>' : '')
    + `<div class="buy">${here ? '<button class="btn" style="flex:1" data-a="close">지금 여기에 있어요</button>' : `<button class="btn p" style="flex:1" data-a="region" data-v="${P.id}">${P.short}로 가기</button>`}</div>`
    + '<p class="note">사람이 많아도 <b>따로 고를 것 없이</b> 들어가면 돼요. 뜨친·같은 동네 이웃과는 늘 같은 곳에서 만나요. 지역 마을에는 그 지역의 실제 공방·카페가 들어와요.</p>');
}
ACT.regPick = id => openRegion(id);
{ const f = openRegion; openRegion = function (p) { f(p); roomList(); }; }
ACT.goHome = () => { closeSheet(); standUp(); fade(() => { setArea('city'); if (S.region !== HOME_REG) applyRegion(HOME_REG); const p = W.places.find(p => p.id === 'home'); player.group.position.set(p.x, 0, p.z); player.face = p.face; cam.yaw = cam.ty = p.face + Math.PI + 0.35; cam.tp = 0.34; cam.td = D0(); place('내 집', RG().name); }); };
ACT.regions = () => { S.regPick = null; openRegion(); };
ACT.room = v => { const n = +v; closeSheet(); if (n === (S.shard || 1)) return; standUp(); Net.move(n).then(r => { if (r && r.ok) toast(`${RG().short} ${n}(으)로 옮겼어요`); else toast(r && r.full ? '그 마을은 지금 가득 찼어요' : '지금은 옮길 수 없어요'); }); };   // 마을 번호 옮기기(schema 203)
function roomList() { const R = RG(); Net.rooms().then(l => { const e = $('roomList'); if (!e || !Array.isArray(l) || l.length < 2) return;
  e.innerHTML = '<p class="note" style="margin:10px 2px 6px;font-weight:800;color:#22362A">' + R.short + ' 안의 마을</p>' + l.map(x => { const here = x.shard === (S.shard || 1);
    return `<div class="mapi" ${here || x.full ? 'style="cursor:default"' : `data-a="room" data-v="${x.shard | 0}"`}><i style="background:${R.col};display:grid;place-items:center;font-style:normal;font-weight:800;color:#fff">${x.shard | 0}</i><div style="flex:1;min-width:0"><b class="j">${R.short} ${x.shard | 0}</b><small>이웃 ${x.n | 0}명${x.friends ? ' · 뜨친 ' + (x.friends | 0) + '명' : ''}</small></div><em style="background:${here ? '#22362A' : x.full ? '#9AA394' : '#3E6B48'}">${here ? '지금 여기' : x.full ? '가득 찼어요' : '옮기기'}</em></div>`; }).join(''); }); }
ACT.region = id => { closeSheet(); if (id === S.region) return; standUp(); fade(() => { setArea('city'); applyRegion(id); player.group.position.set(0, 0, 11); player.face = Math.PI; cam.yaw = cam.ty = 0; cam.tp = 0.34; cam.td = D0(); const R = RG(); place(R.name, `${R.plaza} · ${R.sub}`); }); };
$('reg').onclick = () => ACT.regions(); regUi();

// ---------- 거리의 가게 · 내 집
function rndFit() { const by = k => ITEMS.filter(i => i.kind === k && !ME.mine.includes(i.id)), pick = a => a[Math.floor(Math.random() * a.length)], o = { top: pick(by('top')) }; if (Math.random() < 0.5) o.hat = pick(by('hat')); if (Math.random() < 0.5) o.scarf = pick(by('scarf')); if (Math.random() < 0.4) o.bag = pick(by('bag')); return o; }
const KIND = { studio: '공방', yarn: '실 가게', cafe: '뜨개 카페' };
function openShop(sh) {
  if (sh.type === 'home') return sh.mine ? enter('home', sh) : toast(`${sh.name} · 뜨친이 초대하면 들어갈 수 있어요`);
  S.shop = sh; sheet(sh.name, `${sh.st} · ${KIND[sh.type]}`, `<div class="meta"><div><small>지금</small>${sh.now}명 뜨는 중</div><div><small>오늘 모임</small>${sh.meet}개</div></div><div class="buy"><button class="btn p" data-a="shopIn">들어가기</button><button class="btn" data-a="shopFollow">소식 받기</button></div><p class="note">이 자리에는 <b>그 지역의 실제 ${KIND[sh.type]}</b>가 들어와요. ${SHOP ? '가게마다 모임을 열고, 실·도안·키트를 팔 수 있어요.' : '가게마다 모임을 열 수 있어요.'}</p>`);
}
ACT.shopIn = () => { const sh = S.shop; closeSheet(); enter(sh.type, sh); };
ACT.shopFollow = () => toast('새 모임이 열리면 알려 드릴게요');
function leave() { const b = S.back; if (!b) return travel(S.area); standUp(); fade(() => { setArea('city'); player.group.position.set(b.x, 0, b.z); player.face = b.face; cam.yaw = cam.ty = b.face + Math.PI; cam.tp = 0.34; cam.td = D0(); place(b.st, b.name); S.back = null; }); }
const HOME = { walls: ['#F3E9E0', '#E3EDD9', '#F6DDE4', '#DCE5F2'], floors: ['#FFFFFF', '#E6CFAE', '#BFA98E'], props: {} };
S.home = { wall: 0, floor: 0, rug: 's9', hang: new Set(ME.mine), props: {} };
function myWorks() { try { const m = window.parent !== window && window.parent.KN_TOWN_ME; return m ? (Array.isArray(m.works) ? m.works : []) : null; } catch (e) { return null; } }   // 앱 안: 내가 인증해 승인된 작품 사진(최근 것부터). 시안(앱 밖)에서는 null
function applyHome() { const H = W.home; H.I.wallMat.color.set(HOME.walls[S.home.wall]); H.I.floorMat.color.set(HOME.floors[S.home.floor]); H.rug.material = wearMat(I[S.home.rug], 'bag');
  { const real = myWorks(), demo = ME.mine.concat(ITEMS.map(it => it.id).filter(id => !ME.mine.includes(id))), rank = { frame: 0, soft: 1, cloth: 2 }; let n = 0;   // 앱: 인증 작품만(액자 → 탁자·쿠션 순, 모자라면 액자를 감춤) · 시안: 꾸민 무늬로 채움
    H.frames.map((f, i) => i).sort((a, b) => rank[H.frames[a].k] - rank[H.frames[b].k]).forEach(i => { const f = H.frames[i];
      if (real && f.k !== 'cloth') { const u = real[n++]; if (f.k === 'frame') f.g.visible = !!u; if (u && f.src !== u) { f.src = u; H.setFrame(i, { photo: u }); } }
      else { const id = demo[i % demo.length]; if (!real) f.g.visible = !ME.mine.includes(id) || S.home.hang.has(id); if (!f.set) { f.set = 1; H.setFrame(i, I[id]); } } }); }
  for (const k in H.props) H.props[k].visible = !!S.home.props[k]; }
function openHome() {
  const hd = t => `<p class="note" style="margin:10px 2px 6px;font-weight:800;color:#22362A">${t}</p>`, dots = (arr, k) => `<div style="display:flex;gap:8px">${arr.map((c, i) => `<button data-a="home" data-v="${k}:${i}" style="width:44px;height:44px;border-radius:50%;border:4px solid ${S.home[k] === i ? '#3E6B48' : '#fff'};background:${c === '#FFFFFF' ? '#D9B98C' : c};cursor:pointer;box-shadow:0 3px 0 rgba(34,54,42,.12)"></button>`).join('')}</div>`;
  sheet('집 꾸미기', '내 작품과 소품으로', hd('벽지') + dots(HOME.walls, 'wall') + hd('바닥') + dots(HOME.floors, 'floor')
    + hd('카펫 · 내 작품 무늬로') + `<div class="grid" style="grid-template-columns:repeat(4,1fr)">${ME.mine.map(id => `<div class="cell hm ${S.home.rug === id ? 'on' : ''}" data-a="home" data-v="rug:${id}" style="padding:4px"><img src="${thumb(I[id])}" alt=""></div>`).join('')}</div>`
    + (myWorks() ? '<p class="note">벽·탁자·쿠션에는 <b>내가 인증한 작품 사진</b>이 최근 것부터 놓여요.</p>' : hd('벽에 걸 작품') + `<div style="display:flex;gap:7px;flex-wrap:wrap">${ME.mine.map(id => `<button class="btn ${S.home.hang.has(id) ? 'p' : 'line'}" data-a="home" data-v="hang:${id}">${I[id].name}</button>`).join('')}</div>`)
    + (Object.keys(HOME.props).length ? hd('소품') : '') + `<div style="display:flex;gap:7px;flex-wrap:wrap">${Object.entries(HOME.props).map(([k, t]) => `<button class="btn ${S.home.props[k] ? 'p' : 'line'}" data-a="home" data-v="prop:${k}">${t}</button>`).join('')}</div>`
    + '<p class="note">집에 놓는 것은 <b>내가 떠서 인증한 작품</b>과 내 소품이에요. 담요·쿠션·인형처럼 옷이 아닌 작품도 여기에 놓여요.</p>', { side: true });
}
ACT.home = v => { const [k, val] = v.split(':'), h = S.home; if (k === 'wall' || k === 'floor') h[k] = +val; else if (k === 'rug') h.rug = val; else if (k === 'hang') h.hang.has(val) ? h.hang.delete(val) : h.hang.add(val); else if (k === 'prop') h.props[val] = !h.props[val]; applyHome(); openHome(); };
// 집 초대: 뜨친만, 한 번에 세 명까지 (카페·공방 같은 건물의 모임은 작가·공방만 연다)
const BUDDY = new Set(NPCS.slice(0, 4).map(n => n.id)), MAXG = 3; S.guests = [];
const isBuddy = id => BUDDY.has(id) || S.friends.has(id);
ACT.invite = () => { const full = S.guests.length >= MAXG, face = n => `<div style="width:52px;height:52px;flex:none;border-radius:50%;background:${n.look.hair};border:4px solid ${n.look.skin}"></div>`;
  const row = n => { const g = S.guests.find(x => x.src === n.id), ok = isBuddy(n.id); return `<div class="it" style="cursor:default;${ok ? '' : 'opacity:.55'}">${face(n)}<div><b>${n.name}</b><small>${ok ? `뜨친 · 뜨개 ${n.lv}단계` : '아직 뜨친이 아니에요'}</small></div>${g ? `<button class="btn line" style="margin-left:auto" data-a="inviteOut" data-v="${n.id}">배웅하기</button>` : ok ? `<button class="btn p" style="margin-left:auto" data-a="inviteGo" data-v="${n.id}" ${full ? 'disabled' : ''}>${full ? '자리 없음' : '초대'}</button>` : ''}</div>`; };
  sheet('뜨친 초대하기', `함께 뜨는 자리 ${S.guests.length}/${MAXG}`, NPCS.filter(n => isBuddy(n.id)).map(row).join('') + NPCS.filter(n => !isBuddy(n.id)).slice(0, 2).map(row).join('') + '<p class="note">내 집에는 <b>뜨친만, 한 번에 세 명까지</b> 초대할 수 있어요. 마을에서 만난 이웃과 뜨친이 되면 여기에 나타나요.<br>카페·공방처럼 누구나 들어오는 모임은 <b>작가·공방</b>이 엽니다.</p>'); };
ACT.inviteGo = id => { const d = NPCS.find(n => n.id === id); if (!isBuddy(id) || S.guests.length >= MAXG || S.guests.some(g => g.src === id)) return; const seat = W.home.guestSeats.find(s => !s.taken); if (!seat) return toast('앉을 자리가 없어요');
  const gs = addNpc({ id: 'guest_' + id, name: d.name, lv: d.lv, look: d.look, outfit: d.outfit, lines: d.lines }, 'home'); gs.src = id; gs.fixed = true; gs.seatRef = seat; seat.taken = gs; gs.av.group.visible = false; S.guests.push(gs); toast(`${d.name}님에게 초대장을 보냈어요`); ACT.invite();
  setTimeout(() => { if (!S.guests.includes(gs)) return; gs.av.group.visible = true; gs.av.group.position.set(seat.x, seat.y, seat.z); gs.av.group.rotation.y = seat.rot; gs.av.mode = 'knit'; if (S.area === 'home') { gs.av.wave(); gs.av.say('초대해 줘서 고마워요! 같이 떠요 🧶', 5); log(d.name, '초대해 줘서 고마워요! 같이 떠요'); } }, 1600); };
ACT.inviteOut = id => { const gs = S.guests.find(g => g.src === id); if (!gs) return; S.guests = S.guests.filter(g => g !== gs); gs.seatRef.taken = null; scene.remove(gs.av.group); people.splice(people.indexOf(gs), 1); const pi = pickables.indexOf(gs.av.group); if (pi >= 0) pickables.splice(pi, 1); toast(`${gs.name}님을 배웅했어요`); ACT.invite(); };
// 마을에서 만난 이웃 → 앱의 뜨친·채팅으로 이어짐(시안: 신청하면 잠시 뒤 수락한 것으로)
// 꾸민 이웃에게 보내는 [뜨친 신청]과 2초 뒤 자동 수락은 뺐다(2026-12-14 대표 [이정표 #1-40] — 뜨친 맺기 미션은 실제 뜨친만, 서버가 확인)
ACT.dm = id => { const n = people.find(p => p.id === id), b = (me, s) => `<div style="display:flex;justify-content:${me ? 'flex-end' : 'flex-start'};margin:6px 0"><div style="max-width:76%;padding:9px 13px;border-radius:16px;font-size:14px;line-height:1.45;background:${me ? '#3E6B48' : '#fff'};color:${me ? '#fff' : '#22362A'}">${s}</div></div>`;
  sheet(n.name, 'knitup 채팅 · 앱과 같은 대화방', `<div style="text-align:center;margin:2px 0 8px"><span style="font-size:12px;background:#DDE8D6;color:#22362A;border-radius:99px;padding:4px 10px">${RG().name}에서 만났어요</span></div>` + b(0, '아까 거리에서 반가웠어요!') + b(1, '저도요 🧶 입고 계신 옷 정말 예뻤어요') + b(0, '도안 이름 알려 드릴게요. 다음에 카페 거리에서 같이 떠요') + '<div style="display:flex;gap:8px;margin-top:12px"><div style="flex:1;background:#fff;border-radius:99px;padding:11px 14px;color:#55604F;font-size:14px">메시지 보내기</div><button class="btn p" data-a="close">보내기</button></div><p class="note">마을에서 주고받은 말풍선은 지나가면 사라져요. <b>뜨친이 되면 앱의 채팅방으로 이어지고</b>, 마을을 나가도 대화가 남아요. 앱에서 보낸 메시지도 여기서 그대로 보여요.</p>'); };
// 카페 컨셉(주인장이 고름)
S.cafe = 0;
function applyCafe() { const c = CAFE_STYLES[S.cafe], C = W.cafe; C.I.wallMat.color.set(c.wall); C.I.floorMat.color.set(c.floor); C.top.color.set(c.top); C.counter.color.set(c.counter); C.stools.forEach(m => m.color.set(c.stool)); C.I.light.color.set(c.light); for (const k in C.props) C.props[k].visible = k === c.id; }
function openCafe() { sheet('카페 컨셉 고르기', '주인장 화면 · 미리 보기', CAFE_STYLES.map((c, i) => `<div class="it" data-a="cafe" data-v="${i}" style="${S.cafe === i ? 'outline:3px solid #3E6B48' : ''}"><div style="width:58px;height:58px;flex:none;border-radius:16px;background:linear-gradient(135deg,${c.wall} 0 50%,${c.floor === '#FFFFFF' ? '#CFAE82' : c.floor} 50% 100%);border:4px solid ${c.stool}"></div><div><b>${c.name}</b><small>${c.sub}</small></div>${S.cafe === i ? '<span class="btn p" style="margin-left:auto;pointer-events:none">쓰는 중</span>' : ''}</div>`).join('') + '<p class="note">카페를 연 <b>주인장</b>이 컨셉을 고르면 벽·바닥·가구·소품이 한꺼번에 바뀌어요. 간판 이름과 벽에 거는 작품은 가게마다 따로 정해요.</p>', { side: true }); }
ACT.cafe = v => { S.cafe = +v; applyCafe(); openCafe(); };
$('bCafe').onclick = openCafe; applyCafe();
$('bDecor').onclick = openHome; $('bInvite').onclick = () => ACT.invite(); applyHome();

// ---------- 가까이 가면 뜨는 버튼
let curAct = null;
function findAct() {
  if (S.auto) return null; if (S.seat) return { label: '일어나기', fn: standUp, g: true };
  const p = player.group.position; let best = null, bd = 1.5;
  for (const s of W.seats) { if (s.area !== S.area || s.taken || (s.reg && s.reg !== S.region)) continue; const d = Math.hypot(p.x - s.x, p.z - s.z); if (d < bd) { bd = d; best = s; } }
  // 문 앞에 서 있으면 [나가기]가 먼저 — 문 옆 빈자리 때문에 나가는 버튼이 가려지지 않게
  if (best && W.zones.some(z => z.id === 'exit' && z.area === S.area && Math.hypot(p.x - z.x, p.z - z.z) < Math.min(z.r, bd))) best = null;
  if (best) return { label: best.area === 'home' ? '소파에 앉아 쉬기' : best.kind === 'bench' ? '벤치에 앉기' : best.tname ? best.tname + '에 앉아 함께 뜨기' : '앉아서 함께 뜨기', fn: () => best.area === 'home' || best.kind === 'bench' ? sit(best) : seatPeek(best), key: best };
  const xa = X.act(p); if (xa) return xa;
  for (const z of W.zones) { if (z.area !== S.area || Math.hypot(p.x - z.x, p.z - z.z) > z.r) continue; if ((z.noX && S.xmas) || (z.reg && z.reg !== S.region)) continue; if (!SHOP && (z.id === 'yarn' || z.id === 'books')) continue;
    const fn = z.id === 'exit' ? leave : z.id === 'shop' ? () => openShop(z.shop) : z.id === 'books' ? openBooks : z.id === 'closetIn' ? () => openCloset() : z.id === 'runway' ? runway : () => enter(z.id);
    return { label: z.label, fn, key: z, g: z.id === 'exit' }; }
  return null;
}
function doAct() { if (curAct && !S.lock) curAct.fn(); }
$('act').onclick = doAct;

// ---------- 하트 · 반짝이
const fx = [], heartTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'); g.fillStyle = '#F0607A'; g.font = '54px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('♥', 32, 36); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })();
// 시야를 가리는 것 비치게: 카메라와 나 사이에 낀 나무·가로등·큰 트리는 흐리게 했다가, 지나가면 되돌린다
const _shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
function fadeStep(dt, inn) {
  const c = camera.position, dx = v3.x - c.x, dz = v3.z - c.z, dy = v3.y - c.y, L2 = dx * dx + dz * dz || 1;
  for (const f of W.fades) {
    let hit = false;
    if (!inn && _shown(f.g)) { const t = ((f.x - c.x) * dx + (f.z - c.z) * dz) / L2; if (t > 0.03 && t < 0.96 && c.y + dy * t < f.h) { const px = c.x + dx * t - f.x, pz = c.z + dz * t - f.z; hit = px * px + pz * pz < f.r * f.r; } }
    const to = hit ? 0.16 : 1; if (f.o === undefined) f.o = 1; if (f.o === to) continue;
    f.o += (to - f.o) * Math.min(1, dt * 9); if (Math.abs(f.o - to) < 0.02) f.o = to;
    if (!f.ms) { f.ms = []; f.g.traverse(m => { if (m.isMesh && m.material && m.material.clone) { const k = m.material.clone(); k.transparent = true; f.ms.push([m, m.material, k, m.castShadow]); } }); }
    if (f.o >= 1) { for (const [m, orig, k, sh] of f.ms) { m.material = orig; m.castShadow = sh; k.dispose(); } f.ms = null; continue; }
    for (const [m, orig, k] of f.ms) { m.material = k; k.opacity = f.o; k.depthWrite = f.o > 0.6; m.castShadow = false; if (orig.emissiveIntensity !== undefined) k.emissiveIntensity = orig.emissiveIntensity; }
  }
}
function heart(x, y, z, big = 1) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTex, transparent: true, depthWrite: false })); s.position.set(x, y, z); s.scale.setScalar(0.4 * big); scene.add(s); fx.push({ s, t: 0, vx: (Math.random() - 0.5) * 0.6, vy: 1.3 + Math.random() * 0.8 }); }
function burst(p, n) { for (let i = 0; i < n; i++) setTimeout(() => heart(p.x + (Math.random() - 0.5) * 1.6, p.y + 1.2 + Math.random() * 0.8, p.z + (Math.random() - 0.5) * 1.6), i * 60); }
function spinShow() { S.spin = 1.1; }
let vy = 0, jumpY = 0;
document.querySelectorAll('.em').forEach(b => b.onclick = () => { const e = b.dataset.e, p = player.group.position; if (e === 'wave') { player.wave(); player.say('안녕하세요 🧶', 2.5); Net.emote('wave'); X.wave(); } if (e === 'heart') { burst(p, 6); Net.emote('heart'); } if (e === 'spin') { spinShow(); Net.emote('spin'); } if (e === 'jump' && !S.seat && jumpY === 0) vy = 5.2; });

// ---------- 런웨이
function runway() {
  S.auto = { pts: [[0, 26.2], [0, 17.4]], i: 0, hearts: 0, t: 0 }; fade(() => { player.group.position.set(0, 0.5, 28.6); player.face = Math.PI; cam.ty = cam.yaw = Math.PI; cam.td = 8.5; cam.tp = 0.22; place('연말 갈라 런웨이', '주제 · 올해 내가 뜬 옷 — 걸으면 이웃들이 하트를 보내요'); });
  // 걷는 이웃은 런웨이로 다가오지 않는다 — 앞줄에 앉은 손님만 축하(2026-12-14 대표 [이정표 #1-8]). 런웨이·앞줄 자리에 서 있던 이웃은 옆으로 비켜 둔다
  people.forEach(n => { const q = n.av.group.position; if (n.home && !n.fixed && onRw(q.x, q.z)) { q.x = (q.x < 0 ? -1 : 1) * 4.4; n.tgt = null; n.wait = 1 + Math.random() * 2; } });
}
function onRw(x, z) { const s = W.stage; if (!s) return false; return (Math.abs(x) < 3.7 && z > s.z0 - 0.6 && z < s.z1) || (x > s.back.x0 - 0.3 && x < s.back.x1 + 0.3 && z > s.back.z0 - 0.3 && z < s.back.z1); }   // 런웨이 + 앞줄 의자 + 무대
function runwayEnd() { const a = S.auto; S.auto = null; walk('run'); const rwOk = Object.values(S.worn).some(id => id && S.mine.has(id) && !(I[id] && I[id].basic)); if (X.on) toast(rwOk ? '표지를 커뮤니티에 올리면 런웨이 미션이 돼요' : '내 작품을 입고 걸어야 런웨이 미션이 돼요'); player.wave(); burst(player.group.position, 14); people.forEach(n => { delete n.rw; if (n.gala === 'celeb' && Math.random() < 0.6) n.av.say(['브라보!', '멋져요!', '올해의 옷이네요'][Math.floor(Math.random() * 3)], 3); });
  setTimeout(() => { const url = coverShot(a.hearts), names = Object.values(S.worn).filter(id => id && I[id]).map(id => I[id].name).join(' · ');
    sheet('연말 갈라 런웨이', '올해 내가 뜬 옷 · 표지 한 장이 남아요', `<div class="hero" style="aspect-ratio:auto;background:none"${rwOk ? ' data-run="1"' : ''} data-post="런웨이를 걸었어요 · 이번 주 주제 ‘겨울 모자’${names ? '\n입은 작품 — ' + names : ''}"><img src="${url}" alt="" style="border-radius:12px;display:block;width:100%"></div><div class="meta"><div><small>받은 하트</small>♥ ${a.hearts}</div><div><small>이번 주 순위</small>12위 / 86명</div></div><div class="buy">${X.on ? '<button class="btn p" data-a="x" data-v="post">커뮤니티에 올리기</button>' : ''}<button class="btn${X.on ? '' : ' p'}" data-a="close">좋아요</button></div><p class="note">매주 주제가 바뀌어요. 주제에 맞는 <b>인증 작품</b>을 입고 걸으면 이웃들이 하트를 보내고, 많이 받은 코디는 옷장 가게 앞 마네킹에 걸려요.</p>`); }, 1500); cam.td = 9.5; cam.tp = 0.34; }
// 런웨이 표지: 걸은 사람을 모델처럼 한 장 찍어 잡지 표지로 꾸민다(잡지 이름은 우리 것 — knitup town)
// 표지는 열 가지(2026-12-11 대표 — 런웨이를 걸을 때마다 다른 구도·자세·글 자리. 글이 몸을 가리지 않게 표지마다 글 자리를 따로 잡음)
// 시안에서 하나만 보려면 주소에 ?cover=1~10
const KF = '"Noto Sans KR","Noto Sans CJK KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif', SF = 'Georgia,"Times New Roman",serif', JF = '"Jua",' + KF;
const COVER_POSE = {   // 팔·다리 각도(자세) — 찍는 순간에만 잡고, 그 뒤에는 평소 움직임으로 스르르 돌아감
  stand: { alz: -0.16, arz: 0.16 }, a: { alz: -0.5, arz: 0.5 }, wave: { arz: 2.6 }, hurray: { alz: -2.5, arz: 2.5 }, point: { arz: 1.55, alz: -0.3 },
  walk: { ll: 0.5, lr: -0.5, alx: -0.45, arx: 0.45 }, step: { ll: -0.32, lr: 0.22, alx: 0.3, arx: -0.3, alz: -0.3, arz: 0.3 }, tilt: { alz: -0.34, arz: 0.34, hz: 0.14 } };
// 런웨이 쇼장 배경(AI로 한 번 만든 고정 그림 — 회원마다 다시 만들지 않음, 2026-12-12 대표)
const COVER_BG = new Image(); COVER_BG.src = 'img/cover_runway.jpg';
['Gowun Batang', 'Cinzel Decorative', 'Pinyon Script', 'Cormorant Garamond', 'Bodoni Moda', 'Anton', 'Shrikhand', 'Abril Fatface', 'Italiana'].forEach(f => { try { document.fonts.load(`80px "${f}"`); document.fonts.load(`italic 500 80px "${f}"`); document.fonts.load(`800 80px "${f}"`); document.fonts.load(`700 80px "${f}"`); } catch (e) {} });
const COVER_BGS = Object.fromEntries(['snow', 'red', 'yarn', 'alley', 'award', 'flower', 'hotel', 'limo', 'yacht', 'fansign', 'backstage', 'blossom'].map(k => { const im = new Image(); im.src = `img/cover_${k}.jpg`; return [k, im]; }));
const COVERS = [   // d 거리 · fv 세로 시야 · ly 바라보는 높이 · h 카메라 높이 · ang 옆으로 돈 각 · mx 모델을 화면에서 옆으로 민 만큼(＋ 오른쪽) · walk 걷던 방향을 봄 · r 사진이 들어갈 칸
  { k: 'gala', d: 5.9, fv: 30, ly: 0.76, h: 0.8, pose: 'stand' },
  { k: 'award', d: 5.8, fv: 30, ly: 0.76, h: 0.8, ang: 0, pose: 'hurray' },
  { k: 'flower', d: 5.8, fv: 30, ly: 0.76, h: 0.8, ang: -0.25, pose: 'wave' },
  { k: 'hotel', d: 5.8, fv: 30, ly: 0.76, h: 0.8, ang: 0.35, pose: 'a' },
  { k: 'limo', d: 5.8, fv: 30, ly: 0.76, h: 0.8, ang: -0.3, pose: 'wave' },
  { k: 'yacht', d: 5.8, fv: 30, ly: 0.76, h: 0.8, ang: 0.25, pose: 'hurray' },
  { k: 'fansign', d: 5.8, fv: 30, ly: 0.76, h: 0.8, ang: 0, pose: 'point' },
  { k: 'backstage', d: 5.8, fv: 30, ly: 0.76, h: 0.8, ang: -0.2, pose: 'tilt' },
  { k: 'blossom', d: 5.8, fv: 30, ly: 0.76, h: 0.8, ang: 0.3, pose: 'wave' },
  { k: 'snowst', d: 5.4, fv: 30, ly: 0.76, h: 0.8, ang: -0.35, pose: 'wave' },
  { k: 'redcarpet', d: 5.9, fv: 30, ly: 0.76, h: 0.8, pose: 'a' },
  { k: 'alley', d: 6.2, fv: 30, ly: 0.76, h: 0.9, ang: 0.45, walk: 1, pose: 'walk' },
  { k: 'yarnshop', d: 5.6, fv: 30, ly: 0.76, h: 0.8, ang: 0.3, pose: 'point' },
  { k: 'classic', d: 5.9, fv: 30, ly: 0.76, h: 0.8, pose: 'stand' },
  { k: 'bust', d: 3.1, fv: 30, ly: 0.93, h: 1.0, ang: -0.16, pose: 'tilt' },
  { k: 'right', d: 4.8, fv: 30, ly: 0.8, h: 0.9, mx: 0.4, ang: 0.2, pose: 'a' },
  { k: 'low', d: 4.5, fv: 34, ly: 0.95, h: 0.22, mx: -0.36, ang: -0.22, pose: 'hurray' },
  { k: 'polaroid', d: 3.95, fv: 30, ly: 0.85, h: 0.9, pose: 'wave', r: [60, 60, 600, 640] },
  { k: 'face', d: 2.25, fv: 30, ly: 1.12, h: 1.15, ang: 0.3, pose: 'stand' },
  { k: 'side', d: 5.4, fv: 30, ly: 0.72, h: 0.85, ang: 0.72, mx: 0.3, walk: 1, pose: 'walk' },
  { k: 'band', d: 3.85, fv: 30, ly: 0.85, h: 0.9, ang: 0.12, pose: 'point', r: [0, 0, 720, 690] },
  { k: 'snap', d: 4.4, fv: 30, ly: 0.8, h: 0.75, ang: -0.6, walk: 1, pose: 'step', r: [0, 150, 720, 660] },
  { k: 'circle', d: 3.9, fv: 30, ly: 0.8, h: 0.9, pose: 'wave', r: [80, 200, 560, 560] }];
let coverN = -1;
function coverPick() { const q = +new URLSearchParams(location.search).get('cover'); if (q >= 1 && q <= COVERS.length) return q - 1;
  if (coverN < 0) { try { coverN = +localStorage.getItem('kc_cover_n') || 0; } catch (e) { coverN = 0; } } const i = coverN % COVERS.length; coverN++; try { localStorage.setItem('kc_cover_n', coverN); } catch (e) {} return i; }
// 표지 모델 컷: 캐릭터만 배경 없이 따로 그린다(작은 화면 하나를 두고 다시 씀). 정면 위 주광 + 뒤에서 테두리 빛
const Cov = { r: null };
function coverCut(cm0, C, r) {
  const w = r[2], h = r[3], p = player.group.position;
  if (!Cov.r) { const R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); R.setPixelRatio(1); R.outputColorSpace = renderer.outputColorSpace; R.toneMapping = renderer.toneMapping;
    const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight('#FFF8F0', '#B9B2A4', 1.25)); const k = new THREE.DirectionalLight('#FFF3E0', 2.5), rim = new THREE.DirectionalLight('#DCE6FF', 1.7); sc.add(k, k.target, rim, rim.target); Object.assign(Cov, { r: R, sc, k, rim }); }
  const cm = new THREE.PerspectiveCamera(C.fv, w / h, 0.1, 60); cm.position.copy(cm0.position); cm.quaternion.copy(cm0.quaternion); cm.updateMatrixWorld(true);
  const v = new THREE.Vector3().subVectors(cm.position, p).setY(0).normalize(), L = new THREE.Vector3(v.z, 0, -v.x);
  Cov.k.position.copy(p).addScaledVector(v, 5).addScaledVector(L, 2.4).add(new THREE.Vector3(0, 4.5, 0)); Cov.k.target.position.copy(p);
  Cov.rim.position.copy(p).addScaledVector(v, -5).addScaledVector(L, -2).add(new THREE.Vector3(0, 3, 0)); Cov.rim.target.position.copy(p);
  Cov.r.setSize(w, h, false); Cov.r.toneMappingExposure = renderer.toneMappingExposure * 1.25; Cov.r.setClearColor(0x000000, 0);
  const par = player.group.parent; Cov.sc.add(player.group); player.group.updateMatrixWorld(true); Cov.r.render(Cov.sc, cm); if (par) par.add(player.group);
  const f = p.clone().project(cm);
  return { cv: Cov.r.domElement, fx: (f.x + 1) / 2 * w, fy: (1 - f.y) / 2 * h };
}
// 런웨이 쇼장(그림으로 그림): 어두운 객석 · 반짝이는 무대 바닥 · 위에서 떨어지는 조명 · 객석 카메라 플래시
function coverRunway(g, W, H) { let sd = 7; const R = () => (sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296;
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#09090d'); bg.addColorStop(.5, '#16121b'); bg.addColorStop(1, '#0c0a0e'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const wall = g.createRadialGradient(W * .5, H * .36, 10, W * .5, H * .36, W * .55); wall.addColorStop(0, 'rgba(255,214,170,.35)'); wall.addColorStop(1, 'rgba(255,214,170,0)'); g.fillStyle = wall; g.fillRect(0, 0, W, H);
  const vy = H * .44;
  for (let side = 0; side < 2; side++) for (let row = 0; row < 5; row++) { const t = row / 4, y = vy + H * (.03 + t * .5), xin = W * (side ? .58 + t * .2 : .42 - t * .2), xout = side ? W * 1.05 : -W * .05, n = 6 + row * 3;
    for (let i = 0; i < n; i++) { const x = xin + (xout - xin) * (i + .5) / n, s = W * (.012 + t * .03); g.fillStyle = 'rgba(4,4,6,.92)'; g.beginPath(); g.arc(x, y - s * 1.6, s, 0, 7); g.fill(); g.beginPath(); g.ellipse(x, y + s * .6, s * 1.7, s * 1.4, 0, Math.PI, 0); g.fill(); g.fillRect(x - s * 1.7, y + s * .6, s * 3.4, H); } }
  g.save(); g.beginPath(); g.moveTo(W * .43, vy); g.lineTo(W * .57, vy); g.lineTo(W * 1.08, H); g.lineTo(-W * .08, H); g.closePath(); const fl = g.createLinearGradient(0, vy, 0, H); fl.addColorStop(0, '#3a3036'); fl.addColorStop(1, '#6b5a5e'); g.fillStyle = fl; g.fill(); g.clip();
  const shn = g.createLinearGradient(W * .35, 0, W * .65, 0); shn.addColorStop(0, 'rgba(255,255,255,0)'); shn.addColorStop(.5, 'rgba(255,240,225,.22)'); shn.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = shn; g.fillRect(0, vy, W, H); g.restore();
  const sp = g.createRadialGradient(W * .5, H * .86, 10, W * .5, H * .86, W * .42); sp.addColorStop(0, 'rgba(255,246,230,.55)'); sp.addColorStop(1, 'rgba(255,246,230,0)'); g.save(); g.translate(W * .5, H * .86); g.scale(1, .32); g.translate(-W * .5, -H * .86); g.fillStyle = sp; g.beginPath(); g.arc(W * .5, H * .86, W * .42, 0, 7); g.fill(); g.restore();
  g.save(); g.globalCompositeOperation = 'lighter'; const cone = g.createLinearGradient(0, 0, 0, H * .9); cone.addColorStop(0, 'rgba(255,240,220,.16)'); cone.addColorStop(1, 'rgba(255,240,220,0)'); g.fillStyle = cone; g.beginPath(); g.moveTo(W * .46, 0); g.lineTo(W * .54, 0); g.lineTo(W * .78, H * .92); g.lineTo(W * .22, H * .92); g.fill();
  for (let i = 0; i < 26; i++) { const x = R() * W, y = H * (.05 + R() * .4), rr = W * (.008 + R() * .03), b = g.createRadialGradient(x, y, 0, x, y, rr); b.addColorStop(0, 'rgba(255,200,140,.35)'); b.addColorStop(1, 'rgba(255,200,140,0)'); g.fillStyle = b; g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill(); }
  for (let i = 0; i < 16; i++) { const side = i % 2, t = R(), y = vy + H * t * .3, x = side ? W * (.68 + t * .12 + R() * .2) : W * (.32 - t * .12 - R() * .2), rr = W * (.02 + R() * .04), q = g.createRadialGradient(x, y, 0, x, y, rr);
    q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.18, 'rgba(235,245,255,.8)'); q.addColorStop(1, 'rgba(200,220,255,0)'); g.fillStyle = q; g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = Math.max(1, rr * .05); g.beginPath(); g.moveTo(x - rr * 1.6, y); g.lineTo(x + rr * 1.6, y); g.moveTo(x, y - rr * 1.2); g.lineTo(x, y + rr * 1.2); g.stroke(); }
  g.restore(); const vg = g.createRadialGradient(W * .5, H * .55, W * .3, W * .5, H * .55, W * .85); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.55)'); g.fillStyle = vg; g.fillRect(0, 0, W, H); }
function coverShot(hearts, idx) { const C = COVERS[idx == null ? coverPick() : idx], p = player.group.position, f = player.face, A = camera.aspect, W_ = 720, H_ = 960;
  const r = C.r || [0, 0, W_, H_], t = r[2] / r[3], fv = C.fv * Math.PI / 180, cm = new THREE.PerspectiveCamera((A > t ? fv : 2 * Math.atan(Math.tan(fv / 2) * t / A)) * 180 / Math.PI, A, 0.1, 1500);
  const a = f + (C.ang || 0), sx = -(C.mx || 0), ox = Math.cos(a) * sx, oz = -Math.sin(a) * sx;
  cm.position.set(p.x + Math.sin(a) * C.d + ox, p.y + C.h, p.z + Math.cos(a) * C.d + oz); cm.lookAt(p.x + ox, p.y + C.ly, p.z + oz);
  const hid = []; for (const n of people) { const g = n.av.group; if (g.visible && g.position.distanceTo(p) < 3.2) { g.visible = false; hid.push(g); } for (const c of Object.values(n.cards || {})) if (c.visible) { c.visible = false; hid.push(c); } } if (player.label && player.label.visible) { player.label.visible = false; hid.push(player.label); } for (const e of fx) if (e.s && e.s.visible) { e.s.visible = false; hid.push(e.s); } const xp = window.KN_XMAS && window.KN_XMAS.pet; if (xp && xp.visible) { xp.visible = false; hid.push(xp); }
  const keep = player.group.rotation.y; player.group.rotation.y = C.walk ? f : Math.atan2(cm.position.x - p.x, cm.position.z - p.z) - 0.18; for (const o of [sky, stars]) if (o) o.position.copy(cm.position);
  const P = { ll: 0, lr: 0, alx: 0, arx: 0, alz: -0.18, arz: 0.18, hz: 0, ...COVER_POSE[C.pose] }, c = player.cur, hk = player.head.rotation.z; player.waveT = 0;
  Object.assign(c, { ll: P.ll, lr: P.lr, alx: P.alx, arx: P.arx, alz: P.alz, arz: P.arz }); player.legL.rotation.x = P.ll; player.legR.rotation.x = P.lr; player.armL.rotation.set(P.alx, 0, P.alz); player.armR.rotation.set(P.arx, 0, P.arz); player.head.rotation.z = P.hz;
  const ex = renderer.toneMappingExposure; renderer.toneMappingExposure = ex * 1.35; player.group.updateMatrixWorld(true); renderer.render(scene, cm); renderer.toneMappingExposure = ex; const cut = coverCut(cm, C, r); player.group.rotation.y = keep; player.head.rotation.z = hk; for (const o of hid) o.visible = true;
  const cw = canvas.width, ch = canvas.height, sw = A > t ? Math.round(ch * t) : cw, sh = A > t ? ch : Math.round(cw / t), cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = W_; cv.height = H_;
  const name = $('meName') ? $('meName').textContent : '나', worn = Object.values(S.worn).filter(id => id && I[id]).map(id => I[id].name).slice(0, 3), THEME = '겨울 모자', ISSUE = 'DECEMBER 2026';
  const photo = () => g.drawImage(canvas, (cw - sw) / 2, (ch - sh) / 2, sw, sh, r[0], r[1], r[2], r[3]);
  const T = (s, x, y, font, col, al) => { g.font = font; g.fillStyle = col || '#fff'; g.textAlign = al || 'left'; g.fillText(s, x, y); };
  const shade = (y0, y1, a0, a1, col = '20,28,22') => { const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, `rgba(${col},${a0})`); gr.addColorStop(1, `rgba(${col},${a1})`); g.fillStyle = gr; g.fillRect(0, Math.min(y0, y1), W_, Math.abs(y1 - y0)); };
  const shadeX = (x0, x1, a0, a1) => { const gr = g.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, `rgba(20,28,22,${a0})`); gr.addColorStop(1, `rgba(20,28,22,${a1})`); g.fillStyle = gr; g.fillRect(Math.min(x0, x1), 0, Math.abs(x1 - x0), H_); };
  const frame = (col = 'rgba(255,255,255,.9)') => { g.strokeStyle = col; g.lineWidth = 3; g.strokeRect(22, 22, W_ - 44, H_ - 44); };
  const sp = s => s.split('').join(' '), soft = on => { g.shadowColor = on ? 'rgba(0,0,0,.45)' : 'transparent'; g.shadowBlur = on ? 14 : 0; };
  const YEL = '#FFE08A', PINK = '#FF9A8A', DG = '#22362A', GR = '#3E6B48', CREAM = '#F3F1EA';
  const list = (x, y, font, col, al, gap, pre = '— ') => worn.forEach((s, i) => T(pre + s, x, y + i * gap, font, col, al));
  // 표지 모델만 따로 찍은 그림(배경 없음) — 잡지처럼 단색 스튜디오·쇼장 위에 올리고, 머리가 제호를 살짝 가리게 (2026-12-12 대표)
  const av = () => g.drawImage(cut.cv, r[0], r[1], r[2], r[3]);
  const foot = (a = .34) => { const fx = r[0] + cut.fx * r[2] / cut.cv.width, fy = r[1] + cut.fy * r[3] / cut.cv.height, rw = r[2] * .2; g.save(); g.translate(fx, fy); g.scale(1, .2); const gr = g.createRadialGradient(0, 0, 2, 0, 0, rw); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rw, 0, 7); g.fill(); g.restore(); };
  const studio = (col, hx = .5, hy = .42, R = r) => { g.fillStyle = col; g.fillRect(R[0], R[1], R[2], R[3]); const gr = g.createRadialGradient(R[0] + R[2] * hx, R[1] + R[3] * hy, 20, R[0] + R[2] / 2, R[1] + R[3] / 2, Math.max(R[2], R[3]) * .8); gr.addColorStop(0, 'rgba(255,255,255,.24)'); gr.addColorStop(1, 'rgba(0,0,0,.2)'); g.fillStyle = gr; g.fillRect(R[0], R[1], R[2], R[3]); };
  const town = () => { const sm = document.createElement('canvas'); sm.width = 72; sm.height = 96; sm.getContext('2d').drawImage(canvas, (cw - sw) / 2, (ch - sh) / 2, sw, sh, 0, 0, 72, 96); g.imageSmoothingEnabled = true; g.drawImage(sm, r[0], r[1], r[2], r[3]); g.fillStyle = 'rgba(14,18,30,.35)'; g.fillRect(r[0], r[1], r[2], r[3]); };
  const DID = '"Didot","Bodoni 72","Bodoni MT",Georgia,"Times New Roman",serif';
  const mast = (x, y, size, col, al = 'center', maxW = W_ * .9) => { g.font = `700 ${size}px ${DID}`; const m = g.measureText('knitup').width; if (m > maxW) size = size * maxW / m; T('knitup', x, y, `700 ${size}px ${DID}`, col, al); };
  const PL = (BG, o = {}) => { o = { th: .53, fy: .79, refl: .22, glow: '255,214,150', mc: '#F3E3C3', ac: '#E8C27A', spk: 9, snow: 0, ...o };   // 쇼장 사진 배경 + 내 캐릭터 + 금빛 반사·반짝이 — 글: 제호 · 날짜·호수 · 닉네임 · 입은 작품 · 작품에 적은 글 · 도안 · 앱 소개
      if (BG.complete && BG.naturalWidth) g.drawImage(BG, 0, 0, W_, H_); else coverRunway(g, W_, H_);
      const cc = cut.cv, cw2 = cc.width, ch2 = cc.height, dat = cc.getContext ? null : null; let bx0 = cw2, by0 = ch2, bx1 = 0, by1 = 0;
      { const tc = document.createElement('canvas'); tc.width = cw2; tc.height = ch2; const tg = tc.getContext('2d'); tg.drawImage(cc, 0, 0); const d = tg.getImageData(0, 0, cw2, ch2).data; if (o.tint) { tg.globalCompositeOperation = 'source-atop'; tg.fillStyle = o.tint; tg.fillRect(0, 0, cw2, ch2); tg.globalCompositeOperation = 'source-over'; }
        for (let y = 0; y < ch2; y += 2) for (let x = 0; x < cw2; x += 2) if (d[(y * cw2 + x) * 4 + 3] > 40) { if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
        const th = H_ * o.th, k = th / Math.max(1, by1 - by0), dw = (bx1 - bx0) * k, dx = W_ / 2 - dw / 2, dy = H_ * o.fy - th;
        const glowA = g.createRadialGradient(W_ / 2, dy + th * .45, 20, W_ / 2, dy + th * .45, th * .75); glowA.addColorStop(0, `rgba(${o.glow},.35)`); glowA.addColorStop(1, `rgba(${o.glow},0)`); g.fillStyle = glowA; g.fillRect(0, 0, W_, H_);
        if (!o.film) { soft(1); if (o.mf) { let fs = o.ms || 200; const F = sz => `${o.mst || ''} ${o.mw || 400} ${sz}px ${o.mf}`; g.font = F(fs); const mw = g.measureText('knitup').width; if (mw > W_ * .9) fs *= W_ * .9 / mw; T('knitup', W_ / 2, o.my || 198, F(fs), o.mc, 'center'); } else mast(W_ / 2, 198, 228, o.mc); soft(0); if (!o.mf) { g.save(); g.globalCompositeOperation = 'lighter'; mast(W_ / 2, 198, 228, 'rgba(255,220,160,.18)'); g.restore(); }
        T(sp(ISSUE + ' · No.' + (S.runN || 37)), 50, 240, `600 14px ${SF}`, o.mc); }
        g.save(); g.translate(0, (dy + th) * 2); g.scale(1, -1); g.globalAlpha = o.refl; g.drawImage(tc, bx0, by0, bx1 - bx0, by1 - by0, dx, dy, dw, th); g.restore();
        const fade = g.createLinearGradient(0, dy + th, 0, dy + th * 1.45); fade.addColorStop(0, 'rgba(10,8,12,0)'); fade.addColorStop(1, 'rgba(10,8,12,.85)'); g.fillStyle = fade; g.fillRect(0, dy + th, W_, H_);
        g.save(); g.translate(W_ / 2, dy + th - 4); g.scale(1, .16); const sh = g.createRadialGradient(0, 0, 4, 0, 0, dw * .7); sh.addColorStop(0, 'rgba(0,0,0,.6)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sh; g.beginPath(); g.arc(0, 0, dw * .7, 0, 7); g.fill(); g.restore();
        g.save(); g.shadowColor = 'rgba(255,205,130,.55)'; g.shadowBlur = 34; g.drawImage(tc, bx0, by0, bx1 - bx0, by1 - by0, dx, dy, dw, th); g.restore();
        g.save(); g.globalCompositeOperation = 'lighter'; let sd = 11; const R = () => (sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296;
        for (let i = 0; i < o.spk; i++) { const x = W_ * (.12 + R() * .76), y = H_ * (.3 + R() * .5), rr = 10 + R() * 22; if (Math.abs(x - W_ / 2) < dw * .62 && y > dy - 20 && y < dy + th + 20) continue;
          const q = g.createRadialGradient(x, y, 0, x, y, rr); q.addColorStop(0, 'rgba(255,250,235,1)'); q.addColorStop(.25, 'rgba(255,225,170,.6)'); q.addColorStop(1, 'rgba(255,200,120,0)'); g.fillStyle = q; g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill();
          g.strokeStyle = 'rgba(255,240,210,.75)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x - rr * 1.8, y); g.lineTo(x + rr * 1.8, y); g.moveTo(x, y - rr * 1.8); g.lineTo(x, y + rr * 1.8); g.stroke(); }
        g.restore(); }
      if (o.snow) { let sd2 = 5; const R2 = () => (sd2 = (sd2 * 1664525 + 1013904223) >>> 0) / 4294967296; for (let i = 0; i < o.snow; i++) { const x = R2() * W_, y = R2() * H_, rr = .8 + R2() * R2() * 4; g.fillStyle = `rgba(255,255,255,${.35 + R2() * .55})`; g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill(); } }
      const it = Object.values(S.worn).map(id => id && I[id]).filter(Boolean), top = it.find(x => x.kind === 'top') || it[0], note = (top && (top.note || top.say)) || '처음으로 끝까지 뜬 옷이에요. 올겨울 내내 입을래요!';
      if (o.film) { o.film(top, note); return; }
      const bt = g.createLinearGradient(0, H_ - 300, 0, H_); bt.addColorStop(0, 'rgba(8,6,10,0)'); bt.addColorStop(1, 'rgba(8,6,10,.82)'); g.fillStyle = bt; g.fillRect(0, H_ - 300, W_, 300);
      soft(1); T('COVER STAR', 50, 330, `700 15px ${SF}`, o.ac); T(name, 50, 384, `800 50px ${KF}`, '#fff');
      if (top) { T(top.name, 50, H_ - 186, `700 38px "Gowun Batang",${KF}`, '#F3E3C3'); T(`도안 ${top.maker} · ${top.yarn}`, 50, H_ - 150, `600 18px ${KF}`, 'rgba(255,255,255,.82)'); }
      g.font = `500 21px ${KF}`; let ln = '“' + note + '”'; while (g.measureText(ln).width > W_ - 100 && ln.length > 4) ln = ln.slice(0, -2) + '…'; T(ln, 50, H_ - 108, `500 21px ${KF}`, '#fff');
      soft(0); g.fillStyle = o.ac; g.fillRect(50, H_ - 74, W_ - 100, 1.5);
      T('뜨개동네', 50, H_ - 40, `800 20px ${KF}`, o.ac); T('직접 뜬 옷으로 나도 런웨이에 · knitup.co.kr', W_ - 50, H_ - 40, `500 16px ${KF}`, 'rgba(255,255,255,.8)', 'right'); };
  const D = {
    gala() { PL(COVER_BG); },
    snowst() { PL(COVER_BGS.snow, { th: .42, fy: .79, refl: 0, glow: '255,220,170', mc: '#FFF6E6', ac: '#F4C46B', spk: 4, snow: 160 }); },
    redcarpet() { PL(COVER_BGS.red, { th: .48, fy: .79, refl: .12, glow: '255,190,150', mc: '#FFF1DC', ac: '#E9B86A', spk: 8 }); },
    alley() { PL(COVER_BGS.alley, { th: .33, fy: .73, refl: .1, glow: '255,170,90', spk: 0, tint: 'rgba(120,50,30,.16)', film: (top, note) => {   // 영화 한 장면 — 위아래 검은 띠, 가운데 자막
      g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 0, W_, H_); let sd3 = 9; const R3 = () => (sd3 = (sd3 * 1664525 + 1013904223) >>> 0) / 4294967296;
      for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(255,240,220,${R3() * .07})`; g.fillRect(R3() * W_, R3() * H_, 1.5, 1.5); }
      g.fillStyle = '#060506'; g.fillRect(0, 0, W_, 104); g.fillRect(0, H_ - 196, W_, 196);
      T('knitup', W_ / 2, 76, `italic 400 60px ${DID}`, '#E9D9BC', 'center'); T(sp(ISSUE + ' · No.' + (S.runN || 37)), W_ / 2, 98, `500 11px ${SF}`, 'rgba(233,217,188,.7)', 'center');
      g.font = `500 24px ${KF}`; let ln = note; while (g.measureText(ln).width > W_ - 120 && ln.length > 4) ln = ln.slice(0, -2) + '…'; g.save(); g.shadowColor = 'rgba(0,0,0,.9)'; g.shadowBlur = 6; T(ln, W_ / 2, H_ - 222, `500 24px ${KF}`, '#F6EFC8', 'center'); g.restore();
      T('COVER STAR', 50, H_ - 150, `600 13px ${SF}`, '#C9A56A'); T(name, 50, H_ - 108, `800 38px ${KF}`, '#F3E9D6');
      if (top) { T(top.name, W_ - 50, H_ - 136, `700 30px "Gowun Batang",${KF}`, '#E9D9BC', 'right'); T(`도안 ${top.maker} · ${top.yarn}`, W_ - 50, H_ - 106, `500 16px ${KF}`, 'rgba(243,233,214,.75)', 'right'); }
      g.fillStyle = 'rgba(201,165,106,.6)'; g.fillRect(50, H_ - 76, W_ - 100, 1);
      T('뜨개동네', 50, H_ - 40, `800 18px ${KF}`, '#C9A56A'); T('직접 뜬 옷으로 나도 런웨이에 · knitup.co.kr', W_ - 50, H_ - 40, `500 15px ${KF}`, 'rgba(243,233,214,.75)', 'right'); } }); },
    award() { PL(COVER_BGS.award, { th: .42, fy: .78, refl: .15, glow: '255,210,120', mf: '"Cinzel Decorative",serif', mw: 700, ms: 150, my: 170, mc: '#FFE7A8', ac: '#F2C760', spk: 8 }); },
    flower() { PL(COVER_BGS.flower, { th: .42, fy: .79, refl: 0, glow: '255,220,220', mf: '"Pinyon Script",cursive', ms: 210, my: 200, mc: '#C2477A', ac: '#E07FA4', spk: 3 }); },
    hotel() { PL(COVER_BGS.hotel, { th: .42, fy: .8, refl: .12, glow: '255,235,200', mf: '"Cormorant Garamond",serif', mst: 'italic', mw: 500, ms: 210, my: 190, mc: '#5E4314', ac: '#C9A15A', spk: 2 }); },
    limo() { PL(COVER_BGS.limo, { th: .4, fy: .8, refl: 0, glow: '255,210,150', mf: '"Bodoni Moda",serif', mw: 800, ms: 210, my: 190, mc: '#FFFFFF', ac: '#F2C760', spk: 5 }); },
    yacht() { PL(COVER_BGS.yacht, { th: .42, fy: .8, refl: .1, glow: '255,245,220', mf: 'Anton,Impact,sans-serif', ms: 230, my: 210, mc: '#FFFFFF', ac: '#7FD3E8', spk: 4 }); },
    fansign() { PL(COVER_BGS.fansign, { th: .4, fy: .8, refl: 0, glow: '255,230,190', mf: 'Shrikhand,cursive', ms: 180, my: 190, mc: '#FF6F61', ac: '#FF9A7A', spk: 3 }); },
    backstage() { PL(COVER_BGS.backstage, { th: .44, fy: .8, refl: .06, glow: '255,250,240', mf: '"Abril Fatface",serif', ms: 220, my: 200, mc: '#141414', ac: '#C9A15A', spk: 2 }); },
    blossom() { PL(COVER_BGS.blossom, { th: .4, fy: .8, refl: 0, glow: '255,225,235', mf: 'Italiana,serif', ms: 220, my: 195, mc: '#B8336A', ac: '#F7A8C4', spk: 3, snow: 0 }); },
    yarnshop() { PL(COVER_BGS.yarn, { th: .43, fy: .79, refl: .08, glow: '255,200,140', mc: '#FFF3DE', ac: '#F0B866', spk: 3 }); },
    classic() { coverRunway(g, W_, H_); mast(W_ / 2, 196, 220, '#F3E6CC'); T(sp(ISSUE), 54, 240, `600 15px ${SF}`, '#F3E6CC'); foot(.5); av();   // 런웨이 쇼장 — 객석 플래시가 터지는 순간
      soft(1); T('RUNWAY', 54, H_ - 150, `700 74px ${DID}`, '#fff'); T(THEME, 54, H_ - 104, `italic 400 34px ${SF}`, '#F3E6CC'); T(worn.join(' · '), 54, H_ - 66, `600 19px ${KF}`, 'rgba(255,255,255,.88)');
      T('COVER MODEL', W_ - 54, H_ - 148, `700 16px ${KF}`, YEL, 'right'); T(name, W_ - 54, H_ - 100, `800 46px ${KF}`, '#fff', 'right'); T('♥ ' + hearts, W_ - 54, H_ - 60, `800 30px ${KF}`, PINK, 'right'); soft(0); },
    bust() { studio('#F1D3D8'); mast(W_ / 2, 200, 230, '#C2185B'); T(sp(ISSUE), 54, 244, `700 15px ${SF}`, '#C2185B'); av();   // 한 색 모노톤 — 상반신, 옷의 무늬가 크게
      soft(1); T('손으로 뜬 겨울', 54, H_ - 200, `700 22px ${KF}`, '#fff'); T(name, 54, H_ - 138, `800 62px ${KF}`, '#fff'); T('이번 주 런웨이 · ' + THEME, 54, H_ - 92, `700 25px ${KF}`, '#fff'); list(54, H_ - 56, `600 20px ${KF}`, 'rgba(255,255,255,.95)', 'left', 28); T('♥ ' + hearts, W_ - 54, H_ - 138, `800 34px ${KF}`, '#fff', 'right'); soft(0); },
    right() { studio('#E9E3DA', .62); mast(54, 168, 170, '#1d1d1d', 'left', W_ * .62); T(sp('TOWN'), 58, 204, `600 16px ${SF}`, '#1d1d1d'); foot(); av();   // 모델은 오른쪽, 글은 왼쪽 기둥
      T(ISSUE, 54, 330, `700 15px ${SF}`, '#8A6A3A'); T('이번 주', 54, 386, `italic 400 34px ${SF}`, '#1d1d1d'); T('런웨이', 54, 444, `800 54px ${KF}`, '#1d1d1d'); T(THEME, 54, 502, `800 54px ${KF}`, '#B5443A');
      g.fillStyle = '#1d1d1d'; g.fillRect(54, 536, 60, 4); T('COVER MODEL', 54, 588, `700 16px ${KF}`, '#8A6A3A'); T(name, 54, 636, `800 44px ${KF}`, '#1d1d1d');
      list(54, 684, `600 19px ${KF}`, '#3a3a3a', 'left', 30); T('♥ ' + hearts, 54, H_ - 70, `800 34px ${KF}`, '#E0705E'); },
    low() { studio('#2F6FD6'); g.fillStyle = '#fff'; g.textAlign = 'center'; let fs = 260; g.font = `400 ${fs}px "Anton","Impact","Noto Sans KR",sans-serif`; const mw = g.measureText('KNITUP').width; fs = fs * Math.min(1, W_ * .92 / mw); T('KNITUP', W_ / 2, 236, `900 ${fs}px "Impact","Anton","Noto Sans KR",sans-serif`, '#fff', 'center'); T(ISSUE, 40, 268, `700 15px ${KF}`, '#fff'); foot(.28); av();   // 굵은 고딕 + 아래서 올려다본 만세
      soft(1); T('완성!', W_ - 54, 420, `800 76px ${KF}`, YEL, 'right'); T('손으로 뜬 겨울', W_ - 54, 466, `700 26px ${KF}`, '#fff', 'right');
      T('COVER MODEL', 54, H_ - 140, `700 16px ${KF}`, YEL); T(name, 54, H_ - 92, `800 46px ${KF}`); T('런웨이 · ' + THEME, 54, H_ - 54, `700 22px ${KF}`); T('♥ ' + hearts, W_ - 54, H_ - 60, `800 34px ${KF}`, PINK, 'right'); soft(0); },
    polaroid() { g.fillStyle = '#FBF9F3'; g.fillRect(0, 0, W_, H_); studio('#B9C6D2'); mast(r[0] + 30, r[1] + 92, 84, '#fff', 'left', 300); foot(.25); av(); g.strokeStyle = 'rgba(34,54,42,.12)'; g.lineWidth = 2; g.strokeRect(r[0], r[1], r[2], r[3]);   // 즉석 사진 — 글은 흰 여백에
      T(name + '의 런웨이', 64, 780, `400 50px ${JF}`, DG); T(`${THEME} 주간 · ${worn.join(' · ')}`, 64, 826, `500 21px ${KF}`, '#55604F');
      T('knitup town · 2026. 12', 64, 900, `600 18px ${SF}`, GR); T('♥ ' + hearts, W_ - 64, 900, `800 30px ${KF}`, '#E0705E', 'right'); },
    face() { studio('#C7A98B'); mast(W_ / 2, 206, 240, '#1d1d1d'); T(sp('TOWN · ' + ISSUE), W_ / 2, 246, `600 15px ${SF}`, '#1d1d1d', 'center'); av(); shade(H_ - 300, H_, 0, .55, '40,26,14');   // 얼굴 가까이 — 머리가 제호를 가림
      soft(1); T('모자 특집', 54, H_ - 190, `700 24px ${KF}`, YEL); T('올겨울, ' + THEME, 54, H_ - 120, `800 62px ${KF}`); T(`${name} · ${worn.join(' · ')}`, 54, H_ - 66, `600 21px ${KF}`, 'rgba(255,255,255,.94)'); T('♥ ' + hearts, W_ - 54, H_ - 190, `800 32px ${KF}`, PINK, 'right'); soft(0); },
    side() { studio('#2D3B33', .6); g.save(); g.translate(150, H_ - 230); g.rotate(-Math.PI / 2); T('knitup', 0, 0, `700 160px ${DID}`, '#E8D9B0'); T(sp('TOWN · ' + ISSUE), 8, 36, `600 15px ${SF}`, '#E8D9B0'); g.restore(); foot(.45); av();   // 걷는 옆모습 — 제호는 세로로
      T('RUNWAY', W_ - 54, 86, `700 22px ${DID}`, YEL, 'right'); T('이번 주 · ' + THEME, W_ - 54, 120, `700 22px ${KF}`, '#fff', 'right');
      T(name, 220, H_ - 100, `800 48px ${KF}`, '#fff'); T(worn.join(' · '), 220, H_ - 58, `600 20px ${KF}`, 'rgba(255,255,255,.9)'); T('♥ ' + hearts, W_ - 54, H_ - 100, `800 32px ${KF}`, PINK, 'right'); },
    band() { studio('#CFD9C4'); mast(W_ / 2, 190, 220, '#22362A'); T(sp('TOWN · ' + ISSUE), W_ / 2, 230, `600 15px ${SF}`, '#22362A', 'center'); av(); g.fillStyle = DG; g.fillRect(0, 690, W_, 270); g.fillStyle = YEL; g.fillRect(0, 690, W_, 6);   // 아래 녹색 띠 — 글은 띠 안에만
      T('COVER MODEL', 54, 750, `700 17px ${KF}`, YEL); T(name, 54, 808, `800 54px ${KF}`); T('이번 주 런웨이 · ' + THEME, 54, 852, `700 24px ${KF}`); T(worn.join(' · '), 54, 900, `600 20px ${KF}`, 'rgba(255,255,255,.85)'); T('♥ ' + hearts, W_ - 54, 808, `800 38px ${KF}`, PINK, 'right'); },
    snap() { g.fillStyle = '#141a16'; g.fillRect(0, 0, W_, H_); town(); foot(.4); av();   // 거리 사진 — 뒤 마을은 흐리게, 위아래 검은 띠에 글
      mast(44, 112, 96, '#fff', 'left', 360); T('STREET SNAP', W_ - 44, 70, `700 20px ${DID}`, YEL, 'right'); T(sp('TOWN · ' + ISSUE), W_ - 44, 102, `600 14px ${SF}`, '#fff', 'right');
      T(name, 44, 880, `800 44px ${KF}`); T(`런웨이 가는 길 · ${THEME} 주간`, 44, 920, `600 21px ${KF}`, 'rgba(255,255,255,.85)'); T('♥ ' + hearts, W_ - 44, 880, `800 34px ${KF}`, PINK, 'right'); T(worn.join(' · '), W_ - 44, 920, `600 18px ${KF}`, 'rgba(255,255,255,.7)', 'right'); },
    circle() { g.fillStyle = CREAM; g.fillRect(0, 0, W_, H_); mast(W_ / 2, 150, 150, DG); T(sp('TOWN · ' + ISSUE), W_ / 2, 184, `600 15px ${SF}`, GR, 'center'); g.save(); g.beginPath(); g.arc(360, 480, 280, 0, Math.PI * 2); g.clip(); studio('#E8C7B5', .5, .4, [80, 200, 560, 560]); av(); g.restore(); g.strokeStyle = GR; g.lineWidth = 6; g.beginPath(); g.arc(360, 480, 286, 0, Math.PI * 2); g.stroke(); frame(GR);   // 동그란 창 — 글은 바탕에
      T('이번 주의 얼굴', W_ / 2, 822, `700 20px ${KF}`, GR, 'center'); T(name, W_ / 2, 874, `800 48px ${KF}`, DG, 'center'); T(`${THEME} · ${worn.join(' · ')}`, W_ / 2, 912, `600 19px ${KF}`, '#55604F', 'center');
      T('♥ ' + hearts, W_ - 70, 250, `800 30px ${KF}`, '#E0705E', 'right'); } };
  D[C.k](); return cv.toDataURL('image/jpeg', 0.9); }

// ---------- 버튼
$('coin').onclick = () => openCharge(); $('side').onclick = e => { const b = e.target.closest('.rb'); if (!b) return; if (b.id === 'bMore') $('side').classList.toggle('fold'); else if (b.id !== 'bNight' && b.id !== 'bMusic') $('side').classList.add('fold'); };
$('bMap').onclick = openMap; $('bCloset').onclick = () => openCloset(); $('bCart').onclick = openCart;
$('bTryOff').onclick = () => { S.tryOn = {}; dress(); toast('원래 옷으로 돌아왔어요'); };
$('bMusic').onclick = () => { if (Radio.on) { Radio.stop(); $('musicT').textContent = '음악'; } else { Radio.start(); $('musicT').textContent = '끄기'; } };
$('bNight').onclick = () => { S.night = !S.night; $('nightT').textContent = S.night ? '낮' : '밤'; sky.material.map = skyM(); if (S.area === 'city') scene.fog.color.set(fogC()); };
{ const h = (new Date().getUTCHours() + 9) % 24; if (h >= 18 || h < 7) $('bNight').click(); }   // 들어온 때가 한국 시간 저녁 6시~아침 7시면 밤 풍경으로 시작(버튼으로 바꿀 수 있음, 2026-12-09 대표)
$('bShot').onclick = () => { document.body.classList.add('shot'); setTimeout(() => { renderer.render(scene, camera); S.shot = canvas.toDataURL('image/png'); document.body.classList.remove('shot'); sheet('찰칵!', '내 코디를 사진으로', `<div class="hero" style="aspect-ratio:auto"><img src="${S.shot}" alt=""></div><div class="buy"><button class="btn p" data-a="save">사진 저장</button><button class="btn" data-a="close">닫기</button></div>${X.on ? '<button class="btn b big" style="width:100%;margin-top:8px" data-a="x" data-v="post">커뮤니티에 올리기</button>' : ''}<p class="note">찍은 사진은 knitup 앱 커뮤니티에 바로 올릴 수 있게 이어져요.</p>`); }, 280); };
$('bSay').onclick = () => { $('chat').classList.add('on'); $('chatI').focus(); }; $('chatI').addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== $('chatI')) $('chat').classList.remove('on'); }, 150));
$('chatI').addEventListener('keydown', e => { e.stopPropagation(); if (e.key !== 'Enter') return; const v = e.target.value.trim(); if (!v) return; e.target.value = ''; e.target.blur(); player.say(v); log('나', v); Net.chat(v); X.chat(v);
  const p = player.group.position, near = people.filter(n => !n.staff && !n.mq && (n.area === S.area) && n.av.group.position.distanceTo(p) < 9)[0]; if (near) setTimeout(() => { const l = CHAT_REPLY[Math.floor(Math.random() * CHAT_REPLY.length)]; near.av.say(l); log(near.name, l); }, 1100 + Math.random() * 600); });

// ---------- 매 프레임
const clock = new THREE.Clock(), v3 = new THREE.Vector3(); let T = 0, night = 0;
const angLerp = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
function stepCard(n, dt) {   // 가까이 가면 입은 작품의 사진이 머리 위에 뜬다(여러 개면 번갈아) — 거리에서만(2026-12-10 대표: 건물 안에서는 산만함)
  if (n.staff || n.gala) return; const its = Object.values(n.av.outfit).filter(Boolean); if (!its.length) return;
  const g = n.av.group, near = S.area === 'city' && n.area === S.area && !S.auto && !n.av.bubble && g.position.distanceTo(player.group.position) < 6.5;
  n.cT = (n.cT || 0) + dt; if (n.cT > 3 && its.length > 1) { n.cT = 0; n.cI = ((n.cI || 0) + 1) % its.length; n.cA = Math.min(n.cA || 0, 0.5); }
  const it = its[(n.cI || 0) % its.length]; n.cards = n.cards || {};
  if (!n.cards[it.id] && near) { const sp = n.cards[it.id] = makeCard(it); sp.position.y = 2.04; sp.userData.cardItem = it.id; g.add(sp); }
  n.cA = (n.cA || 0) + ((near ? 1 : 0) - (n.cA || 0)) * Math.min(1, dt * 7);
  for (const id in n.cards) { const c = n.cards[id], on = id === it.id; c.material.opacity = on ? n.cA : 0; c.visible = on && n.cA > 0.03; const s = 0.9 + 0.12 * n.cA; c.scale.set(s, s * CARD_R, 1); }
}
function stepNpc(n, dt) {
  stepCard(n, dt);
  const g = n.av.group; if (n.fixed) { if (n.gala && S.auto && S.auto.t > 0.7 && Math.random() < dt * 1.5) { heart(g.position.x, 1.6, g.position.z, 0.8); S.auto.hearts++; }   // 앞줄에 앉은 손님이 자리에서 하트
    if (n.area === S.area && !n.staff && !n.mq && !n.gala) { n.sayT -= dt; if (n.sayT < 0) { n.sayT = 14 + Math.random() * 16; if (n !== author && Math.random() < 0.5) n.av.say(['한 단만 더…', '여기 무늬 예쁘다', '코 수 세는 중 🧶', '실 색 고민돼요'][Math.floor(Math.random() * 4)], 3.5); } } n.av.update(dt); return; }
  const tgt = n.rw || n.tgt;
  if (n.wait > 0 && !n.rw) { n.wait -= dt; n.av.mode = 'idle'; if (n.wait <= 0 && n !== S.focus) { if (n.st) { const s = n.st, t = (n.stI++ % 2) ? 27 + Math.random() * 10 : 68 + Math.random() * 16, l = (Math.random() - 0.5) * 4.4; n.tgt = [s.dx * t + s.rx * l, s.dz * t + s.rz * l]; } else for (let k = 0; k < 6; k++) { const a = Math.random() * 6.283, r = 2 + Math.random() * 6, x = n.home[0] + Math.sin(a) * r, z = n.home[1] + Math.cos(a) * r; if (!blocked(x, z, 'city') && Math.hypot(x, z) < 20 && !onRw(x, z)) { n.tgt = [x, z]; break; } } } }
  else if (tgt) { const dx = tgt[0] - g.position.x, dz = tgt[1] - g.position.z, d = Math.hypot(dx, dz), sp = n.rw ? 3 : 1.25;
    if (d < 0.25) { if (n.rw) { n.av.mode = 'idle'; g.rotation.y = angLerp(g.rotation.y, Math.atan2(-g.position.x, player.group.position.z - g.position.z), 0.1); } else { n.tgt = null; n.wait = 2 + Math.random() * 5; } }
    else { const nx = g.position.x + dx / d * sp * dt, nz = g.position.z + dz / d * sp * dt; if (!n.rw && (blocked(nx, nz, 'city') || (onRw(nx, nz) && !onRw(g.position.x, g.position.z)))) { n.tgt = null; n.wait = 0.6; } else { g.position.x = nx; g.position.z = nz; g.rotation.y = angLerp(g.rotation.y, Math.atan2(dx, dz), 1 - Math.exp(-dt * 8)); n.av.mode = 'walk'; n.av.speed = sp; } } }
  else n.wait = 1;
  n.sayT -= dt; if (n.sayT < 0 && !n.rw) { n.sayT = 12 + Math.random() * 18; if (S.area === 'city' && g.position.distanceTo(player.group.position) < 13) n.av.say(n.lines[Math.floor(Math.random() * n.lines.length)], 4); }
  if (n.rw && S.auto && Math.random() < dt * 0.9) { heart(g.position.x, 1.9, g.position.z, 0.8); S.auto.hearts++; }
  n.av.update(dt);
}
// 크리스마스 이벤트 시안(js/xmas.js) — 파일이 없거나 꺼져 있으면 아무 일도 하지 않는다
let X = { on: false, hit() {}, seat() {}, knit() {}, wave() {}, chat() {}, act() { return null; }, step() {}, snow() { return true; }, light() { return 1; }, region() {} };
try { const m = await import('./xmas.js'); X = m.initXmas({ scene, W, S, player, people, ACT, sheet, closeSheet, toast, place, log, burst, blocked, isBuddy, Avatar, camera, renderer, canvas, sky, stars, regions: REGIONS, spin: spinShow, pickables, cam }) || X; } catch (e) { console.warn('[xmas]', e); }
// [이정표 #1-41] 내 집 창밖: 창마다 내 집 바깥의 그 창 자리에서 비춘 그림을 창문 뒤 판에 붙인다 — 왼쪽 창은 트리, 오른쪽 창은 거리(1.25초마다 한 창씩, 바깥의 낮·밤 그대로)
const HV = { rts: [], cam: new THREE.PerspectiveCamera(58, 5.4 / 5, 0.5, 600), t: -99, k: 0 };
function homeView(T) {
  const H = W.home; if (!H || !H.viewMs) return;
  if (!HV.rts.length) for (const m of H.viewMs) { const rt = new THREE.WebGLRenderTarget(640, 592); rt.texture.colorSpace = THREE.SRGBColorSpace; m.map = rt.texture; m.color.set('#fff'); m.needsUpdate = true; HV.rts.push(rt); }
  const first = HV.t < 0; if (T - HV.t < 1.25 && !first) return; HV.t = T; const jobs = first ? [0, 1] : [HV.k = 1 - HV.k];
  const p = (S.region === 'santa' && W.places.find(q => q.id === 'xhome')) || W.places.find(q => q.id === 'home'); if (!p) return;
  const fa = p.face + Math.PI, fx = Math.sin(fa), fz = Math.cos(fa), lx = Math.cos(fa), lz = -Math.sin(fa), c = HV.cam;
  const f = scene.fog, sv = { sk: sky.visible, st: stars.visible, so: stars.material.opacity, bg: scene.background, fn: f.near, ff: f.far, fc: f.color.getHex(), si: sun.intensity, hi: hemi.intensity, sc: sun.color.getHex(), sp: sun.position.clone(), tp: sun.target.position.clone(), kp: sky.position.clone(), rp: stars.position.clone(), nv: snowP.visible, np: snowP.position.clone(), nk: W.nightK };
  const nn = night, d = DN && S.xmas ? DN : null;
  sky.visible = stars.visible = true; stars.material.opacity = nn; scene.background = null; f.near = 55; f.far = 170; f.color.set(fogC());
  sun.intensity = 2.1 - nn * (d ? 2.1 - d.sunN : 1.75); sun.color.set(nn > 0.5 ? '#9FB4FF' : d ? d.sunC : '#FFF0D2'); hemi.intensity = 1.15 - nn * (d ? 1.15 - d.hemiN : 0.6);
  W.nightK = nn; for (const u of W.update) u(T);
  for (const i of jobs) { const sx = H.viewMs[i].userData.sx;
    c.position.set(p.x + fx * 0.6 + lx * sx * 2.0, 1.7, p.z + fz * 0.6 + lz * sx * 2.0);
    if (sx > 0 && S.region === 'santa') c.lookAt(0, 5.2, 0); else { const a = fa + (sx > 0 ? 0.45 : -0.95); c.lookAt(c.position.x + Math.sin(a) * 20, 2.6, c.position.z + Math.cos(a) * 20); }
    sun.position.set(c.position.x + 14, 26, c.position.z + 11); sun.target.position.copy(c.position); sun.target.updateMatrixWorld(); sky.position.copy(c.position); stars.position.copy(c.position);
    if (S.xmas && X.snow()) { snowP.visible = true; snowP.position.set(c.position.x, 0, c.position.z); }
    renderer.setRenderTarget(HV.rts[i]); renderer.render(scene, c); }
  renderer.setRenderTarget(null);
  sky.visible = sv.sk; stars.visible = sv.st; stars.material.opacity = sv.so; scene.background = sv.bg; f.near = sv.fn; f.far = sv.ff; f.color.setHex(sv.fc); sun.intensity = sv.si; hemi.intensity = sv.hi; sun.color.setHex(sv.sc);
  sun.position.copy(sv.sp); sun.target.position.copy(sv.tp); sun.target.updateMatrixWorld(); sky.position.copy(sv.kp); stars.position.copy(sv.rp); snowP.visible = sv.nv; snowP.position.copy(sv.np); W.nightK = sv.nk; for (const u of W.update) u(T);
}
// [이정표 #1-47] 내 집 창밖에 걷는 이웃 — 정해 둔 이웃 여섯이 창 밖 길을 오가며 걷는다(실제 이웃·서버와 무관, 집 안에 있을 때만 움직임 · 눈발 한 겹)
const HW = { list: [], mats: [], snow: null };
function homeWalkInit() {
  const H = W.home; if (!H || HW.list.length) return; const g = H.I.g, zf = H.I.d / 2 + 0.15;
  const lanes = [{ z: zf + 0.34, k: 0.6 }, { z: zf + 0.58, k: 0.47 }];
  NPCS.slice(0, 6).forEach((d, i) => {
    const sx = i % 2 ? 1 : -1, ln = lanes[(i >> 1) % 2], av = new Avatar({ ...d.look }); av.setOutfit(d.outfit || {});
    av.group.traverse(o => { if (!o.isMesh) return; o.castShadow = false; if (o.material && o.material.isMeshStandardMaterial) { o.material = o.material.clone(); o.material.emissive.copy(o.material.color); HW.mats.push(o.material); } });
    av.group.scale.setScalar(ln.k); g.add(av.group);
    const a = sx * 1.35, b = sx * 4.65, lo = Math.min(a, b), hi = Math.max(a, b), x = lo + Math.random() * (hi - lo), dir = Math.random() < 0.5 ? -1 : 1;
    HW.list.push({ av, z: ln.z, lo, hi, x, dir, sp: 0.55 + Math.random() * 0.4, pause: i * 0.9, waved: false });
    av.group.position.set(x, 0.8, ln.z);
  });
  const N = 160, pp = new Float32Array(N * 3); for (let i = 0; i < N; i++) { pp[i * 3] = (Math.random() - 0.5) * 9.6; pp[i * 3 + 1] = 0.8 + Math.random() * 2.2; pp[i * 3 + 2] = zf + 0.25 + Math.random() * 0.5; }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  HW.snow = new THREE.Points(sg, new THREE.PointsMaterial({ map: snowP.material.map, size: 0.07, transparent: true, opacity: 0.9, depthWrite: false, fog: false })); g.add(HW.snow);
}
function homeWalk(dt) {
  if (!HW.list.length) homeWalkInit();
  const glow = 0.5 - night * 0.3; for (const m of HW.mats) m.emissiveIntensity = glow;
  for (const w of HW.list) {
    const av = w.av;
    if (w.pause > 0) { w.pause -= dt; av.mode = 'idle'; av.speed = 0; if (w.look) { av.group.rotation.y = angLerp(av.group.rotation.y, Math.PI, 1 - Math.exp(-dt * 6)); if (!w.waved && w.pause < 1.4) { w.waved = true; av.wave(); } } }
    else { w.look = false; w.x += w.dir * w.sp * dt; if (w.x > w.hi) { w.x = w.hi; w.dir = -1; w.pause = 0.6 + Math.random() * 2.2; } else if (w.x < w.lo) { w.x = w.lo; w.dir = 1; w.pause = 0.6 + Math.random() * 2.2; }
      else if (Math.random() < dt * 0.05) { w.pause = 2.4 + Math.random() * 1.5; w.look = true; w.waved = false; }   // 가끔 멈춰 창 안을 보고 손을 흔든다
      av.mode = 'walk'; av.speed = w.sp * 1.6; av.group.rotation.y = angLerp(av.group.rotation.y, w.dir > 0 ? Math.PI / 2 : -Math.PI / 2, 1 - Math.exp(-dt * 8)); }
    av.group.position.x = w.x; av.update(dt);
  }
  const a = HW.snow.geometry.attributes.position, n = a.count; for (let i = 0; i < n; i++) { let y = a.getY(i) - dt * (0.35 + (i % 4) * 0.08); if (y < 0.8) y += 2.2; a.setY(i, y); a.setX(i, a.getX(i) + Math.sin(T * 0.7 + i) * dt * 0.06); } a.needsUpdate = true;
}
function frame() {
  const dt = Math.min(0.05, clock.getDelta()); T += dt; const p = player.group.position;
  // 움직임
  let ix = inp.x + (inp.keys.KeyD || inp.keys.ArrowRight ? 1 : 0) - (inp.keys.KeyA || inp.keys.ArrowLeft ? 1 : 0), iy = inp.y + (inp.keys.KeyW || inp.keys.ArrowUp ? 1 : 0) - (inp.keys.KeyS || inp.keys.ArrowDown ? 1 : 0);
  const il = Math.hypot(ix, iy); if (il > 1) { ix /= il; iy /= il; }
  if (S.auto) { const a = S.auto, t = a.pts[a.i], dx = t[0] - p.x, dz = t[1] - p.z, d = Math.hypot(dx, dz); a.t += dt; if (a.t < 0.7) { player.mode = 'idle'; } else if (d < 0.15) { if (++a.i >= a.pts.length) runwayEnd(); } else { p.x += dx / d * 2.3 * dt; p.z += dz / d * 2.3 * dt; player.face = Math.atan2(dx, dz); player.mode = 'walk'; player.speed = 2.3; } }
  else if (S.seat) { if (il > 0.5 && !S.lock) standUp(); }
  else if (il > 0.08 && !S.lock && !cam.show) { const fx_ = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw), rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw), dx = fx_ * iy + rx * ix, dz = fz * iy + rz * ix, sp = 4.4 * Math.min(1, il);
    const nx = p.x + dx * sp * dt, nz = p.z + dz * sp * dt, stk = blocked(p.x, p.z, S.area); if (stk || !blocked(nx, p.z, S.area)) p.x = nx; if (stk || !blocked(p.x, nz, S.area)) p.z = nz; player.face = Math.atan2(dx, dz); player.mode = 'walk'; player.speed = sp; }
  else if (!S.seat) player.mode = 'idle';
  if (!S.seat) { const gy = S.area === 'city' ? W.heightAt(p.x, p.z) : 0; if (vy !== 0 || jumpY > 0) { vy -= 16 * dt; jumpY += vy * dt; if (jumpY <= 0) { jumpY = 0; vy = 0; } } S.gy = (S.gy || 0) + (gy - (S.gy || 0)) * Math.min(1, dt * 12); p.y = S.gy + jumpY; }
  if (S.spin > 0) { S.spin -= dt; player.group.rotation.y = player.face + (1.1 - Math.max(0, S.spin)) / 1.1 * Math.PI * 2; } else player.group.rotation.y = angLerp(player.group.rotation.y, player.face, 1 - Math.exp(-dt * 12));
  player.update(dt); if (S.seat && S.seat.area !== 'city') { S.sessT += dt; $('sessTime').textContent = `함께 뜬 시간 ${Math.floor(S.sessT / 60)}:${String(Math.floor(S.sessT % 60)).padStart(2, '0')}`; }
  Net.tick(dt); X.step(dt, T);
  for (const n of people) { stepNpc(n, dt); if (n.av.label) n.av.label.visible = n.av.group.position.distanceTo(camera.position) > 3.2; }
  // 버튼
  const a = findAct(), key = a && (a.key || a.label); if (key !== (curAct && (curAct.key || curAct.label))) { const b = $('act'); b.classList.remove('on'); if (a) { b.textContent = a.label; b.classList.toggle('g', !!a.g); void b.offsetWidth; b.classList.add('on'); } } curAct = a;
  // 카메라
  const inn = S.area !== 'city'; if (inn && S.area !== 'home') { cam.ty = Math.max(-0.75, Math.min(0.75, cam.ty)); }   // [이정표 #1-41] 집은 한 바퀴 돌며 네 벽을 다 본다
  // 산타 마을 바깥에서는 시선을 높인다(2026-12-14 대표 [이정표 #1-12] — 트리 꼭대기·하늘이 보이게): 평소에도 조금 위를 보고, 화면을 더 끌어내리면 고개를 들어 하늘까지 본다
  const homeV = S.area === 'home' && !S.seat && !S.closet && !S.auto && !cam.show, xsU = (S.xmas && !inn && !S.seat && !S.closet && !S.auto && !cam.show) || homeV;
  cam.tp = Math.max(xsU ? (homeV ? -0.3 : -0.45) : 0.1, Math.min(1.2, cam.tp)); cam.td = Math.max(3.2, Math.min(inn ? 11 : 17, cam.td));
  if (S.intro > 0) S.intro -= dt; // cam.show: 잠깐 다른 곳(내 집 장식이 달리는 문 앞 등)을 비춘다 — 그동안은 천천히 옮겨 가고 걷지 않는다(2026-12-14 [이정표 #1-19])
  if (cam.show) cam.sv = cam.show; cam.sb = (cam.sb || 0) + ((cam.show ? 1 : 0) - (cam.sb || 0)) * (1 - Math.exp(-dt * 2.6)); if (!cam.show && cam.sb < 0.002) cam.sb = 0;
  const k = 1 - Math.exp(-dt * (S.intro > 0 ? 1.7 : cam.show || cam.sb > 0.02 ? 2.6 : 9)); cam.yaw += (cam.ty - cam.yaw) * k; cam.pitch += (cam.tp - cam.pitch) * k; cam.dist += (cam.td - cam.dist) * k;
  cam.lu = (cam.lu || 0) + ((xsU ? (homeV ? 0.08 : 0.26) + Math.max(0, 0.06 - cam.pitch) * 1.2 : 0) - (cam.lu || 0)) * k; const pc = Math.max(0.06, cam.pitch);
  if (S.closet && !$('sheetWrap').className) { S.closet = null; cam.td = D0(); cam.tp = 0.34; if (cam.y0 != null) { cam.ty = cam.y0; cam.y0 = null; } }   // 옷장 창이 닫혔는데 옷장용 카메라가 남지 않게
  const wide = innerWidth >= 900, ox = S.closet && wide ? 1.15 : 0, oy = S.closet && !wide ? -1.55 : 0; cam.ox = (cam.ox || 0) + (ox - (cam.ox || 0)) * k; cam.oy = (cam.oy || 0) + (oy - (cam.oy || 0)) * k;
  v3.set(p.x + Math.cos(cam.yaw) * cam.ox, p.y + 1.15 + cam.oy, p.z - Math.sin(cam.yaw) * cam.ox); if (cam.sb && cam.sv) v3.lerp(cam.sv, cam.sb * cam.sb * (3 - 2 * cam.sb)); const ux = Math.sin(cam.yaw) * Math.cos(pc), uy = Math.sin(pc), uz = Math.cos(cam.yaw) * Math.cos(pc); let cd = cam.dist;
  if (S.area === 'home') { const I = W.interiors.home, m = 0.3, lim = (v, u, lo, hi) => u > 1e-4 ? (hi - v) / u : u < -1e-4 ? (lo - v) / u : 1e9; cd = Math.max(0.35, Math.min(cd, lim(v3.x, ux, I.cx - I.w / 2 + m, I.cx + I.w / 2 - m), lim(v3.z, uz, -I.d / 2 + m, I.d / 2 - m), lim(v3.y, uy, 0.2, (I.ceil || 4) - m))); }   // [이정표 #1-41]
  { const hid = S.area === 'home' && cd < 0.95; if (hid !== !!S.meHid) { S.meHid = hid; player.group.visible = !hid; } }
  camera.position.set(v3.x + ux * cd, v3.y + uy * cd, v3.z + uz * cd); if (camera.position.y < p.y + 0.45) camera.position.y = p.y + 0.45;   /* 가까이 당겨도 바닥을 뚫지 않게 */ camera.lookAt(v3.x, v3.y + uy * cd + Math.cos(pc) * cd * Math.tan(cam.lu - pc), v3.z);
  fadeStep(dt, inn);
  sky.position.copy(camera.position); stars.position.copy(camera.position);
  if (snowP.visible) { snowP.visible = !inn && X.snow(); const a = snowP.geometry.attributes.position, n = a.count; for (let i = 0; i < n; i++) { let y = a.getY(i) - dt * (1.1 + (i % 5) * 0.22); if (y < 0) y += 34; a.setY(i, y); a.setX(i, a.getX(i) + Math.sin(T * 0.6 + i) * dt * 0.25); } a.needsUpdate = true; snowP.position.set(camera.position.x, 0, camera.position.z); } else if (S.xmas && !inn && X.snow()) snowP.visible = true;
  // 낮밤
  night += ((S.night ? 1 : S.xmas ? (DN ? DN.dayK : 0.25) : 0) - night) * Math.min(1, dt * 2.5); const nn = inn ? 0 : night;
  { const d = DN && S.xmas ? DN : null; sun.intensity = 2.1 - nn * (d ? 2.1 - d.sunN : 1.75); sun.color.set(nn > 0.5 ? '#9FB4FF' : d ? d.sunC : '#FFF0D2'); hemi.intensity = 1.15 - nn * (d ? 1.15 - d.hemiN : 0.6); W.poolK = d ? d.pool : 1; } stars.material.opacity = nn;
  W.windowMat.emissiveIntensity = night * 1.5; { const xl = X.light(); W.bulbMat.emissiveIntensity = (0.15 + night * 2.2) * xl; for (const l of W.lamps) l.intensity = night * 60 * (0.3 + 0.7 * xl); }
  if (S.area === 'home') { sun.intensity = 0.55; hemi.intensity = 0.62; }   // 집 안은 어둑하게 — 간접 조명이 살도록
  sun.position.set(p.x + 14, p.y + 26, p.z + 11); sun.target.position.copy(p);
  W.nightK = nn; for (const f of W.update) f(T);
  for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i]; f.t += dt; f.s.position.y += f.vy * dt; f.s.position.x += f.vx * dt; f.s.material.opacity = Math.max(0, 1 - f.t / 1.6); if (f.t > 1.6) { scene.remove(f.s); f.s.material.dispose(); fx.splice(i, 1); } }
  if (S.area === 'home') { homeView(T); homeWalk(dt); }
  renderer.render(scene, camera); requestAnimationFrame(frame);
}
frame();
setTimeout(() => { const b = $('bStart'); b.disabled = false; b.textContent = '마을 들어가기'; b.onclick = () => { $('load').classList.add('off'); cam.dist = 46; cam.pitch = 1.0; cam.yaw = cam.ty + 1.5; S.intro = 3.4; setTimeout(() => place(RG().plaza, '이웃을 눌러 입은 작품을 구경해 보세요'), 1800); setTimeout(() => toast(innerWidth < 900 ? '조이스틱으로 걷고, 화면을 끌어 둘러보세요' : 'WASD·조이스틱으로 걷고, 화면을 끌어 둘러보세요'), 5200); }; }, 900);
if (location.hash === '#go') { $('load').classList.add('off'); }
// 실제 이웃이 서로 보이기: 같은 마을에 있는 사람끼리 위치·자세·말풍선을 주고받는다(js/net.js)
// 이웃에게 보이는 내 모습(2026-12-14 [이정표 #1-29]): 입어 보는 옷까지 · 머리 모양·색·피부·바지 · 성탄 장식·친구(이벤트가 켜진 사람만)
APPW.more = nw => { let top = null; for (const it of nw) { I[it.id] = it; APPW.items.unshift(it); S.mine.add(it.id); if (it.kind === 'top' && !top) top = it; } APPW.wait = 0;
  if (top && S.worn.top === BASIC_ID && !S.tryOn.top) { S.worn.top = top.id; dress(); }
  toast(`새로 인증한 작품 ${nw.length}개가 옷장에 들어왔어요`); if (S.closet) openCloset(S.closet); };
const wornNow = () => { const w = { ...S.worn, ...S.tryOn }; for (const k in w) if (!w[k]) delete w[k]; return w; };
const lookNow = () => { const L = player.look, x = X.look ? X.look() : null; return { h: L.hairStyle || 'bob', hc: L.hair || '', sk: L.skin || '', pa: L.pants || '', x: x ? x.wear : [], p: x ? x.pet : '' }; };
Net.start({ scene, seats: W.seats, room: v => { S.shard = v.shard; S.hereN = v.n; regUi(); }, region: () => S.region, area: () => S.area, log: (n, t) => log(n.replace(/[<>&"']/g, ''), t),
  outfit: w => { const ids = {}, miss = []; for (const k of ['top', 'hat', 'scarf', 'bag', 'legs']) { const v = w[k]; if (typeof v !== 'string') continue; if (I[v]) ids[k] = v; else if (SB && v.startsWith('w_')) miss.push(v); } if (miss.length) peerWear(SB, miss).then(its => { if (!its.length) return; for (const it of its) if (!I[it.id]) I[it.id] = it; for (const P of Net.peers.values()) P.w = ''; }).catch(() => {}); return outfitOf(ids); },
  me: () => { const p = player.group.position; return { n: new URLSearchParams(location.search).get('name') || ME.name, a: S.area, x: p.x, y: p.y, z: p.z, r: player.face, m: player.mode, s: S.seat ? W.seats.indexOf(S.seat) : null, w: wornNow(), l: lookNow() }; },
  burst, xpeer: (P, x) => X.peer && X.peer(P, x), xstep: (P, dt, T) => X.peerStep && X.peerStep(P, dt, T) });
{ // 화면 갈무리용: ?at=n4&yaw=0.5&dist=5 — 그 이웃 옆에 서서 시작
  const q = new URLSearchParams(location.search); if (q.get('reg')) { applyRegion(q.get('reg')); $('load').style.display = 'none'; if (q.get('sheet')) openRegion(q.get('pick') || undefined); if (q.get('yaw')) cam.ty = cam.yaw = +q.get('yaw'); } else applyRegion('santa');   // 성탄절 타운: 처음 들어오면 산타 마을(2026-12-07)
  if (q.get('st')) { const s = W.streets.concat(W.xst || []).find(x => x.id === q.get('st')), d = +(q.get('s') || 30); $('load').style.display = 'none'; player.group.position.set(s.dx * d, 0, s.dz * d); player.face = s.a; cam.ty = cam.yaw = s.a + Math.PI + +(q.get('dy') || 0); cam.tp = cam.pitch = +(q.get('pitch') || 0.3); }
  if (q.get('fr')) { const n = people.find(p => !p.mq && !p.fixed && !p.src); if (q.get('fr') === '2') { S.friends.add(n.id); ACT.dm(n.id); } else { if (q.get('fr') === '3') S.friends.add(n.id); openNpc(n); } }
  if (q.get('in')) { const id = q.get('in'), it = W.interiors[id]; $('load').style.display = 'none'; setArea(id); player.group.position.set(it.spawn.x, 0, it.spawn.z - 2); player.face = Math.PI; cam.yaw = cam.ty = 0; cam.tp = cam.pitch = 0.42; cam.td = cam.dist = 9; if (q.get('decor')) openHome(); if (q.get('cs')) { S.cafe = +q.get('cs'); applyCafe(); if (q.get('pick')) openCafe(); } if (q.get('guest')) ACT.inviteGo('n1'); }
  const n = people.find(p => p.id === q.get('at'));
  if (n) { $('load').style.display = 'none'; const g = n.av.group.position, yaw = +(q.get('yaw') || 0.4), d = +(q.get('dist') || 5); n.fixed = n.fixed || 'hold'; n.av.mode = n.av.mode === 'knit' ? 'knit' : 'idle'; n.av.group.rotation.y = yaw;
    player.group.position.set(g.x + Math.cos(yaw) * 1.1 + Math.sin(yaw) * 0.6, 0, g.z - Math.sin(yaw) * 1.1 + Math.cos(yaw) * 0.6); player.face = yaw; cam.ty = cam.yaw = yaw; cam.td = cam.dist = d; cam.tp = cam.pitch = +(q.get('pitch') || 0.18); if (q.get('night')) $('bNight').click(); } }
// 온라인 함뜨(앱의 뜨친 대화방 › 약속 카드 › 입장하기): 마을을 걷지 않고 바로 그 약속의 방으로. 두 사람만 아는 번호의 방이라 다른 이웃은 들어오지 못한다
window.KN_DATE = { join(id, peer, g) { g = g && g.group ? g : null;   /* g: 단체방 함뜨(방장의 뜨친 여럿, schema 201) */ standUp(); const up = f => { try { if (window.parent !== window && window.parent[f]) return window.parent[f]; } catch (e) { /* 시안 */ } return () => {}; };
  Radio.duck(true); X.knit(true);
  Cam.join((g ? 'gdate:' : 'date:') + id, ME.name, { date: true, group: !!g, warn: g ? String(g.warn || '').slice(0, 60) : '', peer: g ? '' : String(peer || '').slice(0, 20), title: g ? String(peer || '함뜨 방').slice(0, 20) : '함뜨 방', note: toast, nid: Net.uid, pic: camPic, leave: () => { Cam.leave(); Radio.duck(false); X.knit(false); up('kdLeft')(); }, report: lines => up('kdReport')(lines), block: g ? null : () => up('kdBlock')(), save: t => { const r = up('kdSay')(t); return r === undefined ? true : r; } }); } };
// 작가 카페 시안(?acafe=1): 공방을 한 작가의 카페로 — 간판 · 문 옆 얼굴 · 입간판 · 안쪽 벽 액자. 작가 사진 주소는 acafe.local.js(저장소에 올리지 않음)
function photoMat(url, w, h) { const m = new THREE.MeshStandardMaterial({ color: '#E9DFCB', roughness: 0.9 }); new THREE.TextureLoader().setCrossOrigin('anonymous').load(url, t => { t.colorSpace = THREE.SRGBColorSpace; const ar = t.image.width / t.image.height, fr = w / h; if (ar > fr) { t.repeat.set(fr / ar, 1); t.offset.x = (1 - fr / ar) / 2; } else { t.repeat.set(1, ar / fr); t.offset.y = (1 - ar / fr) / 2; } m.map = t; m.color.set('#fff'); m.needsUpdate = true; }); return m; }
function authorCafe(A) {
  const b = W.B.studio, bg = b.sign.parent, g = W.interiors.studio.g, white = new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.8 }), wood = new THREE.MeshStandardMaterial({ color: '#8A6B45', roughness: 0.7 });
  const mk = (geo, mat, par, x, y, z, ry) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (ry) m.rotation.y = ry; par.add(m); return m; };
  const sign = (t, sub, col, w) => mk(new THREE.PlaneGeometry(w, w * 220 / 768), new THREE.MeshStandardMaterial({ map: signTexture(t, sub, col), roughness: 0.7 }), new THREE.Group(), 0, 0, 0);
  // 밖: 간판 · 문 옆 작가 얼굴 · 입간판(대표 사진 + 오늘 함께 뜨는 것)
  b.def.name = A.name; b.def.sub = A.sub; b.sign.material.map = signTexture(A.name, A.sub, A.col); b.sign.material.needsUpdate = true; const pl = W.places.find(p => p.id === 'studio'); if (pl) { pl.name = A.name; pl.sub = A.sub; }
  const fz = b.sign.position.z - 0.58;
  mk(new THREE.CircleGeometry(0.6, 40), white, bg, -1.42, 2.45, fz + 0.2); mk(new THREE.CircleGeometry(0.52, 40), photoMat(A.avatar, 1, 1), bg, -1.42, 2.45, fz + 0.22);
  { const st = new THREE.Group(); st.position.set(2.15, 0, fz + 2.3); st.rotation.y = -0.32; bg.add(st);
    mk(new THREE.BoxGeometry(1.5, 2.1, 0.1), wood, st, 0, 1.08, 0); mk(new THREE.PlaneGeometry(1.3, 1.3), photoMat(A.cover, 1, 1), st, 0, 1.38, 0.06);
    const s2 = sign(A.today, '오늘 함께 뜨는 것', A.col, 1.3); s2.position.set(0, 0.42, 0.06); st.add(s2); }
  // 안: 뒷벽 가운데 대표 사진 + 이름 · 오른쪽 벽 작품 액자 3 · 왼쪽 벽 '오늘 함께 뜨는 것' + 액자 2
  mk(new THREE.BoxGeometry(3.3, 2.3, 0.06), white, g, 0, 2.3, -5.34); mk(new THREE.PlaneGeometry(3.0, 2.0), photoMat(A.cover, 3, 2), g, 0, 2.3, -5.3);
  { const s1 = sign(A.name, A.sub, A.col, 3.3); s1.position.set(0, 3.55, -5.3); g.add(s1); }
  A.works.slice(0, 3).forEach((u, i) => { mk(new THREE.BoxGeometry(0.06, 1.75, 1.45), white, g, 7.24, 2.5, -3 + i * 2.2); mk(new THREE.PlaneGeometry(1.25, 1.55), photoMat(u, 1.25, 1.55), g, 7.2, 2.5, -3 + i * 2.2, -Math.PI / 2); });
  { const s3 = sign(A.today, '오늘 함께 뜨는 것', '#3E6B48', 3.4); s3.position.set(-7.22, 2.6, -1); s3.rotation.y = Math.PI / 2; g.add(s3); }
  A.works.slice(3, 5).forEach((u, i) => { const z = i ? 2.2 : -3.9; mk(new THREE.BoxGeometry(0.06, 1.75, 1.45), white, g, -7.24, 2.5, z); mk(new THREE.PlaneGeometry(1.25, 1.55), photoMat(u, 1.25, 1.55), g, -7.2, 2.5, z, Math.PI / 2); });
  // 누를 수 있는 작품의 표식 = 꼬리표(시안 cafe_tag_v1): 벽의 옷 3 + 탁자의 소품 3. 움직이지 않는다
  const tagTex = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 160; const x = c.getContext('2d'); x.fillStyle = '#F6D58A'; x.beginPath(); x.moveTo(40, 6); x.lineTo(236, 6); x.quadraticCurveTo(250, 6, 250, 20); x.lineTo(250, 140); x.quadraticCurveTo(250, 154, 236, 154); x.lineTo(40, 154); x.lineTo(6, 80); x.closePath(); x.fill(); x.lineWidth = 5; x.strokeStyle = '#B98A2E'; x.stroke(); x.fillStyle = '#fff'; x.beginPath(); x.arc(46, 80, 13, 0, 7); x.fill(); x.stroke(); x.fillStyle = '#3A2A08'; x.font = '800 62px "Noto Sans KR","Malgun Gothic",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('보기', 152, 84); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const tagMat = new THREE.MeshBasicMaterial({ map: tagTex, transparent: true, side: THREE.DoubleSide }), strMat = new THREE.MeshBasicMaterial({ color: '#8A6B45' });
  const tag = (x, y, z, ry, k) => { const pv = new THREE.Group(); pv.position.set(x, y, z); pv.rotation.y = ry || 0; g.add(pv); const sw = new THREE.Group(); pv.add(sw);
    mk(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 4), strMat, sw, 0, -0.08, 0); const t = mk(new THREE.PlaneGeometry(0.46, 0.29), tagMat, sw, 0.17, -0.24, 0.02); t.rotation.z = -0.42;
    sw.rotation.z = 0.06 * (k % 2 ? 1 : -1); };   // 흔들지 않는다(2026-12-10 대표: 계속 딸랑거리면 거슬림)
  // 2026-12-10 대표: 이번에는 함뜨에 집중 — 판매·바깥 주소 연결(꼬리표·탁자 소품)은 내년. A.shop 일 때만 그린다
  if (A.shop) [0, 1, 2].forEach(i => tag(7.1, 2.5 - 0.55, -3 + i * 2.2 - 0.62, -Math.PI / 2, i));
  const soft = c => new THREE.MeshStandardMaterial({ color: c, roughness: 1 }), tz = -0.6, ty = 0.93;
  if (A.shop) [-0.72, 0, 0.72].forEach((an, i) => { const x = Math.sin(an) * 1.42, z = tz + Math.cos(an) * 1.42, o = new THREE.Group(); o.position.set(x, ty, z); o.rotation.y = an; g.add(o);
    if (i === 0) { mk(new THREE.BoxGeometry(0.5, 0.4, 0.2), soft('#C98F7B'), o, 0, 0.2, 0); const h = mk(new THREE.TorusGeometry(0.16, 0.025, 8, 20, Math.PI), soft('#8A5A3A'), o, 0, 0.4, 0); mk(new THREE.BoxGeometry(0.5, 0.07, 0.21), soft('#F3EBDD'), o, 0, 0.3, 0); }
    if (i === 1) { mk(new THREE.SphereGeometry(0.27, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), soft('#3E6B48'), o, 0, 0, 0); mk(new THREE.CylinderGeometry(0.285, 0.285, 0.1, 20), soft('#F3EBDD'), o, 0, 0.05, 0); mk(new THREE.SphereGeometry(0.08, 12, 10), soft('#F3EBDD'), o, 0, 0.3, 0); }
    if (i === 2) { mk(new THREE.SphereGeometry(0.19, 16, 12), soft('#E9D2B0'), o, 0, 0.19, 0); mk(new THREE.SphereGeometry(0.15, 16, 12), soft('#E9D2B0'), o, 0, 0.47, 0); for (const sx of [-1, 1]) mk(new THREE.SphereGeometry(0.055, 10, 8), soft('#C9A473'), o, sx * 0.11, 0.6, 0); mk(new THREE.TorusGeometry(0.13, 0.035, 8, 16), soft('#8A2F25'), o, 0, 0.35, 0).rotation.x = Math.PI / 2; }
    tag(x + Math.cos(an) * 0.34, ty + 0.62, z - Math.sin(an) * 0.34 + 0.05, an, 3 + i); mk(new THREE.CylinderGeometry(0.012, 0.012, 0.62, 5), strMat, o, 0.34, 0.31, 0.05); });
  // 분위기(작가가 채팅으로 말한 것): 외벽 색 · 안쪽 벽/바닥/가구 색 · 허리벽. 값이 없으면 기본 공방 그대로
  if (A.theme) { const T = A.theme, near = (c, hex, d) => { const k = new THREE.Color(hex); return Math.abs(c.r - k.r) + Math.abs(c.g - k.g) + Math.abs(c.b - k.b) < (d || 0.3); };
    if (T.out) { const wc = '#' + bg.children[1].material.color.getHexString(), hit = []; bg.traverse(o => { const c = o.isMesh && o.material && !o.material.map && o.material.color; if (c && near(c, wc, 0.22)) hit.push(o); });   // 산타 마을이 입힌 벽 색(빨강)을 찾아 바꾼다
      hit.forEach(o => { o.material = o.material.clone(); o.material.color.set(T.out); }); const base = bg.children[0]; base.material = base.material.clone(); base.material.color.set(T.out).multiplyScalar(0.82); }
    const I = W.interiors.studio; if (T.wall) I.wallMat.color.set(T.wall); if (T.floor) I.floorMat.color.set(T.floor);
    if (T.wood) g.traverse(o => { const c = o.isMesh && o.material && !o.material.map && o.material.color; if (!c) return; for (const [hex, k] of [['#E6C89A', 1.15], ['#B8935F', 0.8], ['#C9A473', 1], ['#DDC7A4', 1.25], ['#8A6B45', 0.9]]) if (near(c, hex, 0.06)) { o.material = o.material.clone(); o.material.color.set(T.wood).multiplyScalar(k); break; } });
    if (T.band) { mk(new THREE.BoxGeometry(I.w, 1.25, 0.05), new THREE.MeshStandardMaterial({ color: T.band, roughness: 0.9 }), g, 0, 0.75, -I.d / 2 + 0.05); for (const sx of [-1, 1]) mk(new THREE.BoxGeometry(0.05, 1.25, I.d), new THREE.MeshStandardMaterial({ color: T.band, roughness: 0.9 }), g, sx * (I.w / 2 - 0.03), 0.75, 0); }
    if (T.light) I.light.color.set(T.light); }
  author.name = A.nick; author.av.setName(A.nick);
}
if (new URLSearchParams(location.search).get('acafe')) import('./acafe.local.js').then(m => authorCafe(m.ACAFE)).catch(e => console.warn('[acafe]', e));
window.__town = { S, player, people, W, cam, travel, enter, sit, openNpc, openItem, openCloset, runway, ACT, coverShot, COVERS };
