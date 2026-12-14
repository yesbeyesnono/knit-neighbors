// [이정표 #13] 인증한 작품이 저절로 옷이 된다(2026-12-14 대표 "바로 넣어" · "기본 니트로")
// 서버 town_wear 에는 '옷 만드는 법'(어느 부분을 몸판·소매·고무단으로 쓸지)만 있고, 옷감 그림(768×768)은 여기서 인증 사진을 잘라 그때그때 만든다.
// 그림 배치는 wear2(내 옷 확인 페이지)와 같다: 왼쪽 512×768 몸판 · 오른쪽 위 256×512 소매 조각 · 오른쪽 아래 256×256 고무단.
// 사진은 우리 보관함 주소만 쓴다. 회원 사진·주소는 저장소에 두지 않는다(서버에서 읽기만).
const T23 = 2 / 3, T13 = 1 / 3;
const CROP = [0, 0, T23, 1], CROP2 = [T23, 0, T13, T23], RIB = [T23 + 0.03, T23 + 0.03, T13 - 0.06, T13 - 0.06];
const OK = /^https:\/\/(api\.knitup\.co\.kr|thfcrodfaitzrzlrxyir\.supabase\.co)\/storage\/v1\/object\/public\//;
const KINDS = ['top', 'hat', 'scarf', 'bag', 'legs'];

const imgs = new Map();
function load(url) {
  if (!imgs.has(url)) imgs.set(url, new Promise((res, rej) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = rej; im.src = url; }));
  return imgs.get(url);
}
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
// PIL rotate(deg, expand=True) 와 같게: 시계 반대 방향, 바깥은 검정
function rotate(src, deg) {
  const a = deg * Math.PI / 180, W = src.width, H = src.height, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  const o = canvas(W * c + H * s, W * s + H * c), g = o.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, o.width, o.height); g.translate(o.width / 2, o.height / 2); g.rotate(-a); g.drawImage(src, -W / 2, -H / 2);
  return o;
}
// build.py rect() 와 같은 테두리 처리
function rect(r, W, H, mn = 0.04) {
  if (!Array.isArray(r) || r.length !== 4 || r.some(v => typeof v !== 'number' || !isFinite(v))) return null;
  let [x, y, w, h] = r; x = Math.min(Math.max(x, 0), 1 - mn); y = Math.min(Math.max(y, 0), 1 - mn); w = Math.min(Math.max(w, mn), 1 - x); h = Math.min(Math.max(h, mn), 1 - y);
  const x0 = Math.floor(x * W), y0 = Math.floor(y * H); return [x0, y0, Math.max(Math.floor((x + w) * W), x0 + 8) - x0, Math.max(Math.floor((y + h) * H), y0 + 8) - y0];
}
function cut(src, R, rot2) {
  let c = canvas(R[2], R[3]); c.getContext('2d').drawImage(src, R[0], R[1], R[2], R[3], 0, 0, R[2], R[3]);
  if (rot2) c = rotate(c, rot2);   // AI 가 정한 것: 자른 뒤에 바로 세움
  return c;
}
// 그림자·조명 얼룩 줄이기(build.py flat 과 같은 생각 — 흐린 밝기로 나눔). 흐림은 작게 줄였다 키워서
function flat(c) {
  const W = c.width, H = c.height, k = Math.max(W, H) / 9 / 2, s = canvas(Math.max(2, W / k), Math.max(2, H / k)), b = canvas(W, H);
  s.getContext('2d').drawImage(c, 0, 0, s.width, s.height); const bg = b.getContext('2d'); bg.imageSmoothingQuality = 'high'; bg.drawImage(s, 0, 0, W, H);
  const g = c.getContext('2d'), d = g.getImageData(0, 0, W, H), bl = bg.getImageData(0, 0, W, H).data, L = i => 0.299 * d.data[i] + 0.587 * d.data[i + 1] + 0.114 * d.data[i + 2];
  let m = 0; for (let i = 0; i < d.data.length; i += 4) m += L(i); m /= d.data.length / 4;
  for (let i = 0; i < d.data.length; i += 4) { const q = m / Math.max(8, 0.299 * bl[i] + 0.587 * bl[i + 1] + 0.114 * bl[i + 2]); for (let j = 0; j < 3; j++) d.data[i + j] = Math.min(255, d.data[i + j] * q); }
  g.putImageData(d, 0, 0); return c;
}
const mirror = (src, w, h, vert) => { const c = canvas(w, h), g = c.getContext('2d'); if (vert) { g.translate(0, h); g.scale(1, -1); } else { g.translate(w, 0); g.scale(-1, 1); } g.drawImage(src, 0, 0, w, h); return c; };
function mean(c) { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < d.length; i += 4 * 7) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; } return '#' + [r, g, b].map(v => Math.round(v / n).toString(16).padStart(2, '0')).join('').toUpperCase(); }

async function compose(photo, r) {
  const im = await load(photo); let src = canvas(im.naturalWidth, im.naturalHeight); src.getContext('2d').drawImage(im, 0, 0);
  for (const d of Array.isArray(r.rot) ? r.rot : []) if (typeof d === 'number' && d) src = rotate(src, d);
  const W = src.width, H = src.height, b = rect(r.body, W, H); if (!b) return null;
  const pa = rect(r.patch, W, H) || b, ri = rect(r.rib, W, H) || pa;
  const A = canvas(768, 768), g = A.getContext('2d');
  let bd = cut(src, b, r.rot2); if (r.flat) bd = flat(bd);
  const sd = rect(r.side, W, H);
  if (sd) {   // 가운데(가슴) 무늬는 가운데에, 옆 무늬는 양옆에(오른쪽은 뒤집어)
    const cwp = Math.floor(512 * (+r.cw || 0.4)), sw = Math.floor((512 - cwp) / 2), hh = r.vmir ? 384 : 768, row = canvas(512, hh), rg = row.getContext('2d');
    let sp = cut(src, sd, r.rot2); if (r.flat) sp = flat(sp); if (r.flip) sp = mirror(sp, sp.width, sp.height);
    rg.drawImage(sp, 0, 0, sw, hh); rg.drawImage(bd, sw, 0, 512 - 2 * sw, hh); rg.drawImage(mirror(sp, sw, hh), 512 - sw, 0, sw, hh);
    g.drawImage(row, 0, 0); if (r.vmir) g.drawImage(mirror(row, 512, 384, true), 0, 384);
  } else if (r.vmir) { g.drawImage(bd, 0, 0, 512, 384); g.drawImage(mirror(bd, 512, 384, true), 0, 384); }
  else g.drawImage(bd, 0, 0, 512, 768);
  const pc = cut(src, pa, r.rot2), rc = cut(src, ri, r.rot2);
  g.drawImage(pc, 512, 0, 256, 512); g.drawImage(rc, 512, 512, 256, 256);
  const blob = await new Promise(res => A.toBlob(res, 'image/jpeg', 0.85)); if (!blob) return null;
  return { url: URL.createObjectURL(blob), base: mean(rc), pm: mean(pc) };
}

// 서버 한 줄 {id, name, photo, r} → 마을 아이템(옷감 그림이 준비된 뒤에 돌려줌, 못 만들면 null)
const made = new Map();
export function wearItem(row) {
  if (!row || !row.id || !row.r || !OK.test(row.photo || '') || !KINDS.includes(row.r.kind)) return Promise.resolve(null);
  const id = 'w_' + row.id;
  if (!made.has(id)) made.set(id, (async () => {
    const r = row.r, c = await compose(row.photo, r).catch(() => null); if (!c) return null;
    const it = { id, kind: r.kind, name: String(row.name || '내 작품').slice(0, 24), maker: '회원', took: '', yarn: '', lv: 3, pat: 0, kit: 0, likes: 0,
      tex: { pattern: 'plain', c1: c.base }, photo: c.url, thumbSrc: row.photo, crop: CROP, crop2: CROP2, ribCrop: RIB, base: c.base, auto: 1 };
    if (r.kind === 'top') {
      const f = r.fit || {}; it.type = ['sweater', 'cardigan', 'vest'].includes(r.type) ? r.type : 'sweater';
      it.fit = { neck: f.neck || 'crew', sleeve: f.sleeve || 'long', len: f.len || 'reg', wide: !!f.wide };
      for (const k of ['btn', 'hood', 'tube', 'y0', 'pants']) if (k in f && f[k] !== 'none') it.fit[k] = f[k];
      if (it.fit.btn === 'tex') delete it.fit.btn;
      if (r.ps && r.ps !== 1) it.ps = r.ps;
      for (const k of ['neckC', 'cuffC']) if (r[k]) it[k] = r[k] === 'patch' ? c.pm : r[k];
      if (r.strapC) it.strapC = r.strapC;
    } else if (r.kind === 'hat') {
      const f = r.fit || {}; it.fit = { hat: ['beanie', 'bucket', 'pixie', 'bala'].includes(f.hat) ? f.hat : 'beanie' };
      for (const k of ['strap', 'tails']) if (f[k]) it.fit[k] = true;
      if (Array.isArray(r.rep)) it.rep = r.rep; else if (r.ps && r.ps !== 1) it.rep = [2 * r.ps, r.ps];
      if (r.noPom) it.noPom = true;
    } else if (r.kind === 'bag' && r.fit && r.fit.bag) it.fit = { bag: r.fit.bag };
    return it;
  })());
  return made.get(id);
}

// 인증 작품이 없는 회원의 기본 니트 — 같은 모양, 빨강·초록·크림(이름으로 하나를 골라 늘 같은 색). 이웃 화면에서도 같은 색이 보이게 번호를 붙인다
const BASIC = [['#B8433A', '빨강'], ['#3E6B48', '초록'], ['#EFE6D3', '크림']];
export function basicKnits() {
  return BASIC.map(([c], i) => ({ id: 'basic' + i, kind: 'top', name: '기본 니트', maker: 'knitup', took: '', yarn: '', lv: 1, pat: 0, kit: 0, likes: 0, tex: { pattern: 'plain', c1: c }, type: 'sweater', fit: { neck: 'crew', sleeve: 'long', len: 'reg', wide: false }, basic: 1 }));
}
export function basicPick(seed) { let h = 0; for (const ch of String(seed || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return 'basic' + (h % BASIC.length); }

// 내 옷장: 서버에 물어 만든 옷을 받고, 아직 만드는 중이면 조금 뒤 다시 묻는다(onMore 로 새 옷을 알려 줌)
export async function myWear(sb, onMore) {
  const ask = async () => { const { data, error } = await sb.rpc('town_wear_mine'); if (error || !data) return { items: [], wait: 0 }; const its = (await Promise.all((data.items || []).map(wearItem))).filter(Boolean); return { items: its, wait: +data.wait || 0, ai: !!data.ai }; };
  const first = await ask().catch(() => ({ items: [], wait: 0 }));
  if (first.wait && first.ai && onMore) { let n = 0; const seen = new Set(first.items.map(i => i.id)); const again = async () => { n++; const x = await ask().catch(() => null); if (!x) return; const nw = x.items.filter(i => !seen.has(i.id)); nw.forEach(i => seen.add(i.id)); if (nw.length) onMore(nw); if (x.wait && n < 3) setTimeout(again, n === 1 ? 35000 : 60000); }; setTimeout(again, 25000); }
  return first;
}

// 이웃이 입은 내가 모르는 작품: 서버에서 한 번에 12개까지 받아 둔다
const asked = new Set();
export async function peerWear(sb, ids) {
  const want = [...new Set(ids)].filter(id => typeof id === 'string' && /^w_[0-9a-f-]{36}$/.test(id) && !asked.has(id)).slice(0, 12);
  if (!want.length) return [];
  want.forEach(id => asked.add(id));
  const { data } = await sb.rpc('town_wear_of', { p_ids: want.map(id => id.slice(2)) }).catch(() => ({ data: null }));
  return (await Promise.all((Array.isArray(data) ? data : []).map(wearItem))).filter(Boolean);
}
