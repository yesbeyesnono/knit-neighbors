// 뜨개 도시 시안 — 뜨개 무늬·간판·이름표 그림을 코드로 만든다(그림 파일 없음)
import * as THREE from 'three';

const texCache = new Map();
export const tone = (hex, dl = 0, ds = 0) => {
  const c = new THREE.Color(hex), h = {}; c.getHSL(h);
  c.setHSL(h.h, Math.min(1, Math.max(0, h.s + ds)), Math.min(1, Math.max(0, h.l + dl)));
  return '#' + c.getHexString();
};
const FONT = '"Pretendard","Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif';

function stitch(g, b, x, y, sw, sh, color) {
  g.fillStyle = tone(color, -0.1); g.fillRect(x, y, sw + 1, sh + 1);
  for (const s of [-1, 1]) {
    for (const [ctx, fill, hi] of [[g, color, tone(color, 0.07)], [b, '#d8d8d8', '#ffffff']]) {
      ctx.save(); ctx.translate(x + sw / 2 + s * sw * 0.22, y + sh / 2); ctx.rotate(s * 0.38);
      ctx.beginPath(); ctx.ellipse(0, 0, sw * 0.2, sh * 0.62, 0, 0, 7); ctx.fillStyle = fill; ctx.fill();
      ctx.beginPath(); ctx.ellipse(-s * sw * 0.03, -sh * 0.12, sw * 0.08, sh * 0.34, 0, 0, 7); ctx.fillStyle = hi; ctx.fill();
      ctx.restore();
    }
  }
}
function ridge(g, b, x, y, sw, sh, color) {   // 가터뜨기: 가로 이랑
  g.fillStyle = tone(color, -0.12); g.fillRect(x, y, sw + 1, sh + 1);
  for (const [ctx, fill, hi] of [[g, color, tone(color, 0.08)], [b, '#cfcfcf', '#ffffff']]) {
    ctx.beginPath(); ctx.ellipse(x + sw / 2, y + sh * 0.5, sw * 0.52, sh * 0.34, 0, 0, 7); ctx.fillStyle = fill; ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + sw / 2, y + sh * 0.4, sw * 0.34, sh * 0.13, 0, 0, 7); ctx.fillStyle = hi; ctx.fill();
  }
}

// spec = { pattern: plain|stripe|fairisle|garter|cable|check|net, c1, c2, c3 }
export function knitTexture(spec) {
  const key = JSON.stringify(spec); if (texCache.has(key)) return texCache.get(key);
  const { pattern = 'plain', c1 = '#C98F7B', c2 = '#F3F1EA', c3 = '#3E6B48' } = spec;
  const S = 256, cv = document.createElement('canvas'), bp = document.createElement('canvas');
  cv.width = cv.height = bp.width = bp.height = S;
  const g = cv.getContext('2d'), b = bp.getContext('2d');
  b.fillStyle = '#5a5a5a'; b.fillRect(0, 0, S, S);
  const cols = 16, rows = 16, sw = S / cols, sh = S / rows;
  const colorAt = (r, c) => {
    if (pattern === 'stripe') return Math.floor(r / 4) % 2 ? c2 : c1;
    if (pattern === 'check') return (Math.floor(r / 2) + Math.floor(c / 2)) % 2 ? c2 : c1;
    if (pattern === 'fairisle') {
      const k = r % 8;
      if (k === 1 || k === 5) return c3;
      if (k === 2 || k === 4) return (c % 4 === 1 || c % 4 === 3) ? c2 : c1;
      if (k === 3) return (c % 4 === 2) ? c1 : c2;
      if (k === 7) return (c % 2 === 0) ? c2 : c1;
      return c1;
    }
    return c1;
  };
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (pattern === 'garter' && r % 2 === 0) ridge(g, b, c * sw, r * sh, sw, sh, colorAt(r, c));
    else stitch(g, b, c * sw, r * sh, sw, sh, colorAt(r, c));
  }
  if (pattern === 'cable') {
    for (const cx of [S * 0.25, S * 0.75]) {
      const cw = S * 0.2;
      g.fillStyle = tone(c1, -0.16); g.fillRect(cx - cw / 2 - 3, 0, cw + 6, S);
      b.fillStyle = '#3c3c3c'; b.fillRect(cx - cw / 2 - 3, 0, cw + 6, S);
      const strand = (ctx, k, col, hi, from, to) => {
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        for (const [w, st] of [[cw * 0.44, col], [cw * 0.16, hi]]) {
          ctx.beginPath();
          for (let y = from; y <= to; y += 2) { const x = cx + Math.sin(y / S * Math.PI * 4 + k * Math.PI) * cw * 0.27; y === from ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
          ctx.lineWidth = w; ctx.strokeStyle = st; ctx.stroke();
        }
      };
      for (const [ctx, col, hi] of [[g, tone(c1, 0.02), tone(c1, 0.1)], [b, '#e6e6e6', '#ffffff']]) {
        strand(ctx, 0, col, hi, -4, S + 4); strand(ctx, 1, col, hi, -4, S + 4);
        for (let seg = 0; seg < 4; seg++) { const y0 = seg * S / 4 + S / 16, y1 = y0 + S / 8; strand(ctx, seg % 2, col, hi, y0, y1); }
      }
    }
  }
  if (pattern === 'net') {   // 네트 백: 구멍 무늬
    g.globalCompositeOperation = 'source-over';
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const x = c * S / 8 + (r % 2 ? S / 16 : 0) + S / 16, y = r * S / 8 + S / 16;
      g.beginPath(); g.ellipse(x, y, S / 30, S / 24, 0, 0, 7); g.fillStyle = tone(c1, -0.3); g.fill();
      b.beginPath(); b.ellipse(x, y, S / 30, S / 24, 0, 0, 7); b.fillStyle = '#1a1a1a'; b.fill();
    }
  }
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace;
  const bump = new THREE.CanvasTexture(bp);
  for (const t of [map, bump]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; }
  const out = { map, bump, canvas: cv }; texCache.set(key, out); return out;
}
export function knitThumb(spec) { return knitTexture(spec).canvas.toDataURL('image/jpeg', 0.8); }
export function knitMat(spec, rx = 4, ry = 3) {
  const t = knitTexture(spec), map = t.map.clone(), bump = t.bump.clone();
  for (const x of [map, bump]) { x.repeat.set(rx, ry); x.needsUpdate = true; }
  return new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 2.2, roughness: 0.96, metalness: 0 });
}

// 실타래: 감긴 실 무늬
const ballCache = new Map();
export function yarnBallMat(color) {
  if (ballCache.has(color)) return ballCache.get(color);
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d');
  g.fillStyle = tone(color, -0.08); g.fillRect(0, 0, S, S);
  for (let i = 0; i < 150; i++) {
    const y = (i * 37) % S, sl = ((i * 53) % 90) - 45, l = ((i * 29) % 14 - 7) / 100;
    g.strokeStyle = tone(color, l); g.lineWidth = 4 + (i % 3);
    g.beginPath(); g.moveTo(-10, y); g.bezierCurveTo(S * 0.3, y + sl, S * 0.7, y - sl, S + 10, y + sl * 0.4); g.stroke();
    g.beginPath(); g.moveTo(-10, y - S); g.bezierCurveTo(S * 0.3, y + sl - S, S * 0.7, y - sl - S, S + 10, y + sl * 0.4 - S); g.stroke();
  }
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(2, 1);
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.95 }); ballCache.set(color, m); return m;
}

// 글자 두께가 섞이지 않게(2026-12-14 대표 [이정표 #1-21]): 한글 웹폰트(Jua·Noto Sans KR)는 글자 묶음마다 따로 받는다.
// 화면의 글(DOM)은 필요한 묶음을 브라우저가 알아서 받지만, 캔버스에 그리는 글은 받으라고 하지 않아
// 아직 안 받은 묶음의 글자('리' 등)만 기기 기본 글꼴로 그려진다 → 그린 글자를 기억해 두었다가 그 묶음을 받은 뒤 한 번 다시 그린다
function fontTrack(g) { const used = [], f = g.fillText; g.fillText = function (s, ...a) { used.push([this.font, String(s)]); return f.call(this, s, ...a); }; return used; }
function afterFonts(used, redo) {
  const fs = typeof document !== 'undefined' && document.fonts; if (!fs || !fs.load || !used.length) return;
  const need = new Map(); for (const [f, s] of used) { let ok = true; try { ok = fs.check(f, s); } catch (e) {} if (!ok) need.set(f, (need.get(f) || '') + s); }
  if (!need.size) return;
  Promise.all([...need].map(([f, s]) => fs.load(f, s).catch(() => {}))).then(() => { try { redo(); } catch (e) {} });
}
function canvasTex(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'), used = fontTrack(g); draw(g, w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  afterFonts(used, () => { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.shadowBlur = 0; g.shadowColor = 'rgba(0,0,0,0)'; g.clearRect(0, 0, w, h); draw(g, w, h); t.needsUpdate = true; });
  return t;
}
export function paveTexture() {
  const t = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#CFC3AB'; g.fillRect(0, 0, w, h);
    const n = 8, s = w / n;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const off = r % 2 ? s / 2 : 0, l = (((r * 7 + c * 13) % 9) - 4) / 90;
      g.fillStyle = tone('#E6DCC8', l); g.beginPath(); g.roundRect((c * s + off) % w + 2, r * s + 2, s - 4, s - 4, 7); g.fill();
      if ((c * s + off) + s > w) { g.beginPath(); g.roundRect((c * s + off) - w + 2, r * s + 2, s - 4, s - 4, 7); g.fill(); }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
export function grassTexture() {
  const t = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#BCD9A4'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { const x = (i * 97) % w, y = (i * 61 + (i * i) % 37) % h; g.fillStyle = i % 3 ? 'rgba(160,200,140,.55)' : 'rgba(205,228,180,.6)'; g.fillRect(x, y, 3, 5); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
export function woodTexture(base = '#D9B98C') {
  const t = canvasTex(512, 512, (g, w, h) => {
    const n = 8, s = h / n;
    for (let r = 0; r < n; r++) {
      g.fillStyle = tone(base, ((r * 5) % 7 - 3) / 90); g.fillRect(0, r * s, w, s);
      g.fillStyle = 'rgba(90,60,30,.18)'; g.fillRect(0, r * s, w, 2);
      const jx = (r * 173) % w; g.fillRect(jx, r * s, 2, s);
      for (let k = 0; k < 5; k++) { g.fillStyle = 'rgba(120,85,45,.06)'; g.fillRect(0, r * s + 8 + k * 9, w, 2); }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
export function stripeTexture(a, b2) {
  const t = canvasTex(256, 64, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? a : b2; g.fillRect(i * w / 8, 0, w / 8, h); } });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
export function signTexture(title, sub, bg = '#22362A', fg = '#fff') {
  return canvasTex(768, 220, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 6; g.beginPath(); g.roundRect(12, 12, w - 24, h - 24, 26); g.stroke();
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `400 ${sub ? 96 : 112}px "Jua",${FONT}`; g.fillText(title, w / 2, sub ? h * 0.4 : h * 0.52);
    if (sub) { g.font = `700 42px ${FONT}`; g.globalAlpha = 0.85; g.fillText(sub, w / 2, h * 0.76); }
  });
}
export function coverTexture(title, spec) {   // 도안 책 표지
  const k = knitTexture(spec).canvas;
  return canvasTex(256, 340, (g, w, h) => {
    g.drawImage(k, 0, 0, w, h * 0.68); g.fillStyle = '#FBF8F0'; g.fillRect(0, h * 0.64, w, h * 0.36);
    g.fillStyle = '#22362A'; g.textAlign = 'center'; g.font = `800 30px ${FONT}`; g.fillText(title, w / 2, h * 0.82, w - 20);
    g.font = `600 18px ${FONT}`; g.fillStyle = '#55604F'; g.fillText('knitup 도안', w / 2, h * 0.93);
  });
}

// 이름표·말풍선(스프라이트)
// 카메라 바로 앞을 지나가는 이웃의 말풍선·이름표가 화면을 덮지 않게(2026-12-27 대표 화면 — 말풍선이 아래 절반을 하얗게 가림): 화면에서 차지하는 크기가 mw(너비)·mh(높이) 비율을 넘으면 그만큼만 줄여 그린다. 평소 거리에서는 그대로
const capV = new THREE.Vector3();
export function capSize(sp, mw, mh) {
  sp.onBeforeRender = (r, s, cam) => {
    if (!cam.isPerspectiveCamera) return; const e = sp.matrixWorld.elements, d = -capV.setFromMatrixPosition(sp.matrixWorld).applyMatrix4(cam.matrixWorldInverse).z; if (d <= 0) return;
    const vh = 2 * d * Math.tan(cam.fov * Math.PI / 360) / cam.zoom, vw = vh * cam.aspect, w = Math.hypot(e[0], e[1], e[2]), h = Math.hypot(e[4], e[5], e[6]), k = Math.min(1, mw * vw / w, mh * vh / h);
    if (k < 1) for (let i = 0; i < 11; i++) e[i] *= k;   // 세계 행렬은 매 장 다시 계산되므로 다음 장에는 원래 크기부터
  };
  return sp;
}
export function makeLabel(text, { bg = 'rgba(255,255,255,.94)', fg = '#22362A', h = 0.3, bold = 800 } = {}) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d'), used = fontTrack(g), fs = 46, LF = `400 ${fs}px "Jua",${FONT}`, H = 72; let W = 0;
  const draw = () => {
    g.font = LF; W = Math.ceil(g.measureText(text).width) + 48; cv.width = W; cv.height = H;
    g.font = LF; g.fillStyle = bg; g.beginPath(); g.roundRect(0, 0, W, H, 36); g.fill();
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, W / 2, H / 2 + 3);
  };
  draw();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true }));
  sp.scale.set(h * W / H, h, 1); sp.renderOrder = 5; capSize(sp, 0.6, 0.07);
  afterFonts(used, () => { draw(); reTex(sp, cv); sp.scale.x = sp.scale.y * W / H; });
  return sp;
}
// 글꼴을 받아 다시 그리면 캔버스 너비가 바뀔 수 있어 그림을 새로 만들어 바꿔 끼운다
function reTex(sp, cv) { const m = sp.material, old = m.map; if (!old) return; const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; m.map = t; m.needsUpdate = true; old.dispose(); }
export function makeBubble(text) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d'), used = fontTrack(g), fs = 40, BF = `600 ${fs}px ${FONT}`; let W = 0, H = 0, hh = 0;
  const draw = () => {
    g.font = BF; const lines = []; let cur = '';
    for (const ch of text) { if (g.measureText(cur + ch).width > 420) { lines.push(cur); cur = ch; } else cur += ch; }
    if (cur) lines.push(cur);
    const tw = Math.max(...lines.map(l => g.measureText(l).width)); W = Math.ceil(tw) + 56; H = lines.length * (fs + 10) + 38 + 22;
    cv.width = W; cv.height = H; g.font = BF;
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(0, 0, W, H - 22, 30); g.fill();
    g.beginPath(); g.moveTo(W / 2 - 16, H - 24); g.lineTo(W / 2, H); g.lineTo(W / 2 + 16, H - 24); g.fill();
    g.fillStyle = '#22362A'; g.textAlign = 'center'; g.textBaseline = 'top';
    lines.forEach((l, i) => g.fillText(l, W / 2, 20 + i * (fs + 10)));
    hh = 0.22 * lines.length + 0.26;
  };
  draw();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true, depthTest: false }));
  sp.scale.set(hh * W / H, hh, 1); sp.center.set(0.5, 0); sp.renderOrder = 9; capSize(sp, 0.62, 0.14);
  afterFonts(used, () => { const k = sp.scale.y / hh; draw(); reTex(sp, cv); sp.scale.set(k * hh * W / H, k * hh, 1); });
  return sp;
}

// ---------- 작품 → 아이템: 인증 사진에서 편물 부분을 잘라 그대로 입힌다(무늬·색·질감이 진짜)
const imgCache = new Map(), cropCache = new Map();
function getImg(url) {
  if (!imgCache.has(url)) imgCache.set(url, new Promise((res, rej) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = rej; im.src = url; }));
  return imgCache.get(url);
}
// rect = [x, y, w, h] — 사진 가운데 정사각형 기준 0~1
// 이어 붙여도 이음매가 안 보이게: 가장자리를 맞은편과 섞어 겹친다(뒤집지 않음)
function seamless(cv, g) {
  const W = cv.width, H = cv.height, bx = Math.round(W * 0.16), by = Math.round(H * 0.16), s = g.getImageData(0, 0, W, H).data, W2 = W - bx, H2 = H - by, o = new ImageData(W2, H2), d = o.data;
  const px = (x, y, c) => { let v = s[(y * W + x) * 4 + c]; if (x < bx) { const t = x / bx; v = t * v + (1 - t) * s[(y * W + x + W2) * 4 + c]; } return v; };
  for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) for (let c = 0; c < 3; c++) { let v = px(x, y, c); if (y < by) { const t = y / by; v = t * v + (1 - t) * px(x, y + H2, c); } d[(y * W2 + x) * 4 + c] = v; }
  for (let i = 3; i < d.length; i += 4) d[i] = 255; cv.width = W2; cv.height = H2; cv.getContext('2d').putImageData(o, 0, 0);
}
function cropTex(item, rect, key) {
  const k = item.id + ':' + key; if (cropCache.has(k)) return cropCache.get(k);
  const p = getImg(item.photo).then(im => {
    const W = im.naturalWidth, H = im.naturalHeight, side = Math.min(W, H), ox = (W - side) / 2, oy = (H - side) / 2;
    const cw = 512, ch = Math.max(128, Math.min(1024, Math.round(512 * rect[3] / rect[2])));
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const g = cv.getContext('2d');
    g.drawImage(im, ox + rect[0] * side, oy + rect[1] * side, rect[2] * side, rect[3] * side, 0, 0, cw, ch);
    if (key === 'mainp') seamless(cv, g);
    const d = g.getImageData(0, 0, cv.width, cv.height).data; let r = 0, gg = 0, b = 0, n = 0;
    for (let i = 0; i < d.length; i += 4 * 97) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; }
    const avg = new THREE.Color(r / n / 255, gg / n / 255, b / n / 255); avg.convertSRGBToLinear();
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = key === 'mainp' ? THREE.RepeatWrapping : THREE.MirroredRepeatWrapping; tex.anisotropy = 8;
    return { tex, avg, canvas: cv };
  });
  cropCache.set(k, p); return p;
}
const sub = (r, fx, fy, fw, fh) => [r[0] + r[2] * fx, r[1] + r[3] * fy, r[2] * fw, r[3] * fh];
function photoMat(item, part) {
  const m = new THREE.MeshStandardMaterial({ color: item.base || '#D8CFC0', roughness: 0.97 });
  const crop = item.crop || [0.2, 0.2, 0.6, 0.6];
  const use = (rect, key, rx, ry, ox = 0, bump = 1.6, oy = 0) => cropTex(item, rect, key).then(({ tex }) => {
    const t = tex.clone(); t.repeat.set(rx, ry); t.offset.set(ox, oy); t.needsUpdate = true;
    m.map = t; m.bumpMap = t; m.bumpScale = bump; m.color.set('#ffffff'); m.needsUpdate = true;
  }).catch(() => {});
  const tint = (dl = 0) => cropTex(item, item.ribCrop || sub(crop, 0.2, 0.86, 0.6, 0.12), 'rib').then(({ avg }) => { m.color.copy(avg); if (dl) m.color.offsetHSL(0, 0, dl); }).catch(() => {});
  if (part === 'body') { const ps = item.ps || 1; if (ps === 1) use(crop, 'main', 2, 1, 0.5); else { const rx = ps >= 3 ? 8 : ps >= 2 ? 6 : 4, w = 2 * ps / rx, hh = 0.6, ry = ps / hh; use(sub(crop, (1 - w) / 2, 0.22, w, hh), 'mainp', rx, ry, 0.5, 1.6, 1 - ry); } }
  else if (part === 'hat') use(crop, 'main', (item.rep || [2, 1])[0], (item.rep || [2, 1])[1], 0);
  else if (part === 'sleeve' || part === 'swatch') use(item.crop2 || sub(crop, 0.25, 0.3, 0.5, 0.45), 'sl', item.ps || 1, item.ps || 1, 0, item.redo ? 0.4 : 1.6);
  else if (part === 'scarf') use(item.crop2 || crop, 'sc', 3, 1);
  else if (part === 'tail' || part === 'bag') use(crop, 'main', 1, 1);
  else if (part === 'brim' && item.brim) use(item.brim, 'brim', 4, 1);
  else if (part === 'rib' || part === 'brim') { const t = knitTexture({ pattern: 'garter', c1: '#f4f4f4' }); const a = t.map.clone(), b2 = t.bump.clone(); for (const x of [a, b2]) { x.repeat.set(part === 'brim' ? 14 : 10, 1); x.needsUpdate = true; } m.map = a; m.bumpMap = b2; m.bumpScale = 2.2; tint(-0.02); }
  else if (part === 'pom') { const y = yarnBallMat('#f2f2f2'); m.map = y.map; if (item.pom) m.color.set(item.pom); else tint(0.04); }
  else tint(-0.1);
  return m;
}
// 아이템의 부위별 재질. 사진이 있으면 사진에서, 없으면 그려 낸 무늬로
export function wearMat(item, part) {
  if (item.photo) return photoMat(item, part);
  const t = item.tex;
  if (part === 'body') return knitMat(t, 7, 3);
  if (part === 'sleeve') return knitMat(t, 3, 2);
  if (part === 'rib') return knitMat({ pattern: 'garter', c1: tone(t.c1, -0.03) }, 10, 1);
  if (part === 'brim') return knitMat({ pattern: 'garter', c1: tone(t.c2 && t.pattern !== 'plain' ? t.c2 : t.c1, -0.04) }, 14, 1);
  if (part === 'hat' || part === 'scarf') return knitMat(t, 8, 2);
  if (part === 'tail') return knitMat(t, 1, 2);
  if (part === 'bag') return knitMat(t, 2, 2);
  if (part === 'swatch') return knitMat(t, 1, 1);
  if (part === 'pom') return yarnBallMat(t.c2 || t.c1);
  return new THREE.MeshStandardMaterial({ color: tone(t.c1, -0.14), roughness: 0.95 });
}
export function itemThumb(item) { return item.photo || knitThumb(item.tex); }

// 가까이 가면 머리 위에 뜨는 작품 사진 카드(진짜 사진이 디테일을 보여 준다)
export const CARD_R = 346 / 256;
export function makeCard(item) {
  const W = 256, H = 346, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), used = fontTrack(g); let last = null;
  const draw = im => { last = im;
    g.clearRect(0, 0, W, H); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(0, 0, W, H - 20, 28); g.fill();
    g.beginPath(); g.moveTo(W / 2 - 16, H - 22); g.lineTo(W / 2, H); g.lineTo(W / 2 + 16, H - 22); g.fill();
    g.save(); g.beginPath(); g.roundRect(10, 10, 236, 236, 20); g.clip(); g.fillStyle = '#DDE8D6'; g.fillRect(10, 10, 236, 236);
    if (im) { const w = im.naturalWidth || im.width, h = im.naturalHeight || im.height, s = Math.min(w, h); g.drawImage(im, (w - s) / 2, (h - s) / 2, s, s, 10, 10, 236, 236); }
    g.restore(); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#22362A'; g.font = `800 24px ${FONT}`; g.fillText(item.name, W / 2, 271, 234);
    g.fillStyle = '#3E6B48'; g.font = `700 17px ${FONT}`; g.fillText(`♥ ${item.likes} · 눌러서 입어 보기`, W / 2, 302, 234);
  };
  draw(null); const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  getImg(itemThumb(item)).then(im => { draw(im); tex.needsUpdate = true; }).catch(() => {});
  afterFonts(used, () => { draw(last); tex.needsUpdate = true; });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }));
  sp.center.set(0.5, 0); sp.renderOrder = 6; sp.visible = false; return capSize(sp, 0.5, 0.3);
}

// 제주: 현무암 돌담 · 초가 지붕(새끼줄 그물)
export function basaltTexture() {
  const t = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#2E2F31'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) { const x = (i * 71) % w, y = (i * 113 + (i % 5) * 9) % h, rx = 16 + (i * 7) % 14, ry = 12 + (i * 5) % 10, l = 0.3 + ((i * 13) % 10) / 60;
      for (const [ox, oy] of [[0, 0], [-w, 0], [0, -h], [-w, -h]]) { g.fillStyle = `hsl(210,3%,${Math.round(l * 100)}%)`; g.beginPath(); g.ellipse(x + ox, y + oy, rx, ry, (i % 7) * 0.4, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.07)'; g.beginPath(); g.ellipse(x + ox - 3, y + oy - 4, rx * 0.55, ry * 0.4, 0, 0, 7); g.fill(); } }
    for (let i = 0; i < 260; i++) { g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc((i * 37) % w, (i * 91) % h, 1 + (i % 3) * 0.6, 0, 7); g.fill(); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
export function thatchTexture() {
  const t = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#CDAE62'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) { g.strokeStyle = i % 2 ? 'rgba(150,118,52,.35)' : 'rgba(236,214,150,.4)'; g.lineWidth = 1.4; const x = (i * 53) % w, y = (i * 29) % h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 3, y + 16); g.stroke(); }
    g.strokeStyle = '#7A6234'; g.lineWidth = 5; for (let k = -4; k < 8; k++) { g.beginPath(); g.moveTo(k * 64, 0); g.lineTo(k * 64 + 256, 256); g.stroke(); g.beginPath(); g.moveTo(k * 64 + 256, 0); g.lineTo(k * 64, 256); g.stroke(); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 2); return t;
}
