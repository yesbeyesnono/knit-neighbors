# -*- coding: utf-8 -*-
"""색 견본 그림 한 장(동그란 실 사진 + 색 번호)을 색 하나씩 잘라 저장.
   실행: python tools/yarn_world/split_colors.py <brand폴더> [slug ...]
   결과: img/<slug>_c<번호>.jpg, yarns.json 의 colors 칸"""
import sys, os, json, re
import cv2, numpy as np
from rapidocr_onnxruntime import RapidOCR
ocr = RapidOCR()

def read(p):
    a = cv2.imdecode(np.fromfile(p, dtype=np.uint8), cv2.IMREAD_UNCHANGED)
    if a is None: return None
    if a.ndim == 2: a = cv2.cvtColor(a, cv2.COLOR_GRAY2BGR)
    if a.shape[2] == 4:
        al = a[:, :, 3:4].astype(float) / 255; a = (a[:, :, :3] * al + 255 * (1 - al)).astype(np.uint8)
    return a

def split(img):
    h, w = img.shape[:2]
    labels = []; boxes = []
    for sc in ((2, 3) if w < 1400 else (1, 2)):
        big = cv2.resize(img, None, fx=sc, fy=sc, interpolation=cv2.INTER_CUBIC) if sc > 1 else img
        res, _ = ocr(big)
        for box, text, conf in (res or []):
            xs = [p[0] / sc for p in box]; ys = [p[1] / sc for p in box]
            boxes.append((int(min(xs)) - 2, int(min(ys)) - 2, int(max(xs)) + 3, int(max(ys)) + 3))
            t = text.strip().replace(' ', '')
            if not re.fullmatch(r'[A-Za-z]?\d{1,4}[A-Za-z]?', t) or conf < 0.6: continue
            cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
            if any(abs(cx - l[1]) < 12 and abs(cy - l[2]) < 12 for l in labels): continue
            labels.append((t, cx, cy, max(ys) - min(ys)))
    if labels:  # 제목의 큰 숫자("12 colors")는 색 번호가 아니다
        mh_ = float(np.median([l[3] for l in labels]))
        labels = [l for l in labels if l[3] < mh_ * 1.6]
    # 실 사진 덩어리: 흰 바탕이 아닌 곳(글자 자리는 지워 사진끼리 이어 붙지 않게)
    diff = 255 - img.min(axis=2)
    sat = img.max(axis=2).astype(int) - img.min(axis=2)
    mask = ((diff > 14) | (sat > 10)).astype(np.uint8) * 255
    for x0, y0, x1, y1 in boxes: mask[max(0, y0):y1, max(0, x0):x1] = 0
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    n, lab, st, cen = cv2.connectedComponentsWithStats(mask, 8)
    blobs = [(st[i][0], st[i][1], st[i][2], st[i][3], st[i][4]) for i in range(1, n)]
    big_ = sorted((b[4] for b in blobs if b[2] > 25 and b[3] > 25), reverse=True)
    if not big_ or not labels: return [], len(labels)
    med = float(np.median(big_[:max(1, len(labels))]))
    sw = [b for b in blobs if med * 0.5 < b[4] < med * 1.8 and 0.7 < b[2] / b[3] < 1.45]
    got, used = {}, set()
    for li, (t, lx, ly, lh) in enumerate(labels):
        best = None
        for k, (x, y, bw, bh, a) in enumerate(sw):
            if k in used: continue
            dx, dy = lx - (x + bw / 2), ly - (y + bh / 2)
            if dy < -bh * 0.25 or dy > bh * 1.0 or abs(dx) > bw * 1.0: continue
            d = (dx * dx + dy * dy) ** 0.5
            if best is None or d < best[0]: best = (d, k)
        if best: used.add(best[1]); got[li] = sw[best[1]]
    out = []
    if got:
        ox = float(np.median([labels[i][1] - (b[0] + b[2] / 2) for i, b in got.items()]))
        oy = float(np.median([labels[i][2] - (b[1] + b[3] / 2) for i, b in got.items()]))
        mw = int(np.median([b[2] for b in got.values()])); mh = int(np.median([b[3] for b in got.values()]))
        for li, (t, lx, ly, lh) in enumerate(labels):
            if li in got: x, y, bw, bh, a = got[li]
            else:  # 옅은 색 등 덩어리를 못 찾은 것은 같은 그림의 다른 색과 같은 자리 규칙으로
                bw, bh = mw, mh; x = int(lx - ox - bw / 2); y = int(ly - oy - bh / 2)
            x = max(0, x); y = max(0, y)
            crop = img[y:y + bh, x:x + bw]
            if crop.size and crop.shape[0] > 20 and crop.shape[1] > 20: out.append((t, crop))
    return out, len(labels)

def main():
    d = sys.argv[1]; only = set(sys.argv[2:])
    ys = json.load(open(os.path.join(d, 'yarns.json'), encoding='utf-8'))
    tot = 0; bad = []
    for y in ys:
        f = y.get('img_colors_file')
        if not f or (only and y['slug'] not in only): continue
        img = read(os.path.join(d, f))
        if img is None: bad.append((y['slug'], 'no image')); continue
        cols, nl = split(img)
        m = re.search(r'(\d+)\s*colors?', ' '.join(t for _, t, _ in (ocr(img)[0] or [])), re.I)
        want = int(m.group(1)) if m else None
        y['colors'] = []
        for no, crop in cols:
            p = os.path.join(d, 'img', '%s_c%s.jpg' % (y['slug'], no))
            cv2.imencode('.jpg', crop, [cv2.IMWRITE_JPEG_QUALITY, 92])[1].tofile(p)
            y['colors'].append({'no': no, 'name': None, 'img_file': 'img/%s_c%s.jpg' % (y['slug'], no)})
        y['colors_expected'] = want
        tot += len(cols)
        if (want and want != len(cols)) or not cols: bad.append((y['slug'], y['name'], 'got %d labels %d want %s' % (len(cols), nl, want)))
    json.dump(ys, open(os.path.join(d, 'yarns.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('colors', tot, 'yarns', sum(1 for y in ys if y.get('colors')), 'check', len(bad))
    for b in bad: print('  ', *b)

if __name__ == '__main__': main()
