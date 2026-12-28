# -*- coding: utf-8 -*-
"""실 사진에서 실 색을 읽는다(2026-12-28 — 여섯 지역 세션이 눈으로 본 정답으로 맞춘 방식). kr_std.py 가 부른다.

 1) 사진을 비슷한 색 무리로 나눈다(clusters)
 2) 뺄 것: 가장자리를 차지한 배경 · 같은 실의 여러 색 사진에 똑같이 나오는 무리(띠지·받침·배경 — 색마다 바뀌는 것이 실이다)
 3) 남은 무리에서 실 색(그늘이 아닌 밝은 쪽)과 여러 색 여부
 4) 색 계열은 color_model.json(정답으로 맞춘 경계). 다시 맞추기: color_fit.py
"""
import json, os
import numpy as np
import cv2

N = 96
MULTI = -.5        # 여러 색으로 볼 문턱(정답에서 가장 덜 틀리는 자리)
cv2.setNumThreads(1)


def lab(rgb):
    a = np.asarray(rgb, np.float32).reshape(-1, 1, 3) / 255
    return cv2.cvtColor(a, cv2.COLOR_RGB2LAB).reshape(-1, 3)


def unlab(l):
    a = cv2.cvtColor(np.asarray(l, np.float32).reshape(1, 1, 3), cv2.COLOR_LAB2RGB).reshape(3)
    return '#%02x%02x%02x' % tuple(int(round(min(1, max(0, v)) * 255)) for v in a)


yy, xx = np.mgrid[0:N, 0:N]
RING = ((xx < 5) | (yy < 5) | (xx >= N - 5) | (yy >= N - 5)).ravel()
CORE = ((xx > N * .15) & (xx < N * .85) & (yy > N * .12) & (yy < N * .88)).ravel()


def clusters(path, k=9):
    """무리 목록: [L,a,b, 전체 몫, 가운데 몫, 가장자리 몫, 밝은 쪽 L,a,b]"""
    try:
        buf = np.fromfile(path, np.uint8)
        im = cv2.imdecode(buf, cv2.IMREAD_UNCHANGED)
        if im is None:
            from PIL import Image
            im = np.asarray(Image.open(path).convert('RGBA'))[:, :, [2, 1, 0, 3]]
        if im.dtype != np.uint8:
            im = (im / 257).astype(np.uint8)
        if im.ndim == 2:
            im = cv2.cvtColor(im, cv2.COLOR_GRAY2BGR)
        if im.shape[2] == 4:                       # 투명한 바탕은 흰색으로
            al = im[:, :, 3:].astype(np.float32) / 255
            im = (im[:, :, :3] * al + 255 * (1 - al)).astype(np.uint8)
        im = cv2.resize(im, (N, N), interpolation=cv2.INTER_AREA)
    except Exception:
        return None
    px = lab(im[:, :, ::-1])
    cv2.setRNGSeed(7)
    _, lb, ct = cv2.kmeans(px, k, None, (3, 20, 0.5), 1, cv2.KMEANS_PP_CENTERS)
    lb = lb.ravel(); out = []
    for i in range(k):
        m = lb == i
        n = int(m.sum())
        if n < N * N * 0.004:
            continue
        p = px[m]
        out.append([*(float(v) for v in np.median(p, 0)), n / (N * N), float((m & CORE).sum() / CORE.sum()), float((m & RING).sum() / RING.sum())])
    return out


def dist(a, b):
    """색 거리 — 밝기 차이는 조금 덜 본다(그늘)"""
    return (((a[0] - b[0]) * .8) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2) ** .5


def common(group):
    """같은 실의 사진들(무리 목록들) → 여러 색에 똑같이 나오는 무리의 비율을 내는 함수"""
    g = [c for c in group if c]
    if len(g) < 4:
        return lambda c: 0.0
    pts = np.array([x[:3] for c in g for x in c if x[3] >= .012], np.float32)
    own = np.array([i for i, c in enumerate(g) for x in c if x[3] >= .012])

    def rate(c):
        d = np.sqrt(((pts[:, 0] - c[0]) * .8) ** 2 + (pts[:, 1] - c[1]) ** 2 + (pts[:, 2] - c[2]) ** 2)
        return (len(np.unique(own[d < 9])) - 1) / (len(g) - 1)
    return rate


def keep_yarn(cl, rate=None):
    """배경·띠지를 뺀 실 무리들과 그 몫"""
    top = max(cl, key=lambda c: c[5])
    near = [c for c in cl if dist(c, top) < 14]
    keep = list(cl)
    if sum(c[5] for c in near) > .55:              # 가장자리가 한 가지 색 = 배경이 있는 사진
        bg = [c for c in near if c[5] > c[4] * 1.15 or c[5] > .5]
        rest = [c for c in cl if c not in bg]
        if sum(c[4] for c in rest) >= .10 and bg and sum(c[5] for c in bg) > sum(c[4] for c in bg) * 1.15:
            keep = rest
    if rate and keep:
        fr = [rate(c) for c in keep]
        own = sum(c[4] for c, f in zip(keep, fr) if f < .10)      # 이 색에만 나오는 무리 = 분명한 실
        rest = [c for c, f in zip(keep, fr) if f < (.20 if own >= .12 else .42)]
        if sum(c[4] for c in rest) >= .10:
            keep = rest
        elif min(fr) >= .42:                                      # 모두 흔한 색(흰 실 + 띠지): 가장 넓은 무리가 실
            big = max(keep, key=lambda c: c[4])
            keep = [c for c in keep if dist(c, big) < 14]
    w = np.array([c[4] + .15 * c[3] for c in keep])
    return np.array([c[:3] for c in keep]), w / w.sum()


def hd(a, b):
    d = np.abs(a - b) % 360
    return np.minimum(d, 360 - d)


def mfeat(P, w):
    """여러 색 실인지 볼 값: 색도의 퍼짐 · 색상의 퍼짐 · 밝기의 퍼짐 · 서로 먼 두 무리의 몫"""
    C = np.hypot(P[:, 1], P[:, 2]); H = np.degrees(np.arctan2(P[:, 2], P[:, 1])) % 360
    m = (P * w[:, None]).sum(0)
    sab = np.sqrt((w * ((P[:, 1] - m[1]) ** 2 + (P[:, 2] - m[2]) ** 2)).sum())
    sl = np.sqrt((w * (P[:, 0] - m[0]) ** 2).sum())
    cw = w * np.minimum(C, 30); cs = cw.sum() + 1e-6
    z = (cw * np.exp(1j * np.radians(H))).sum() / cs
    hs = np.sqrt(max(0, 1 - abs(z)))                # 색상의 퍼짐(0 = 한 색상)
    far = 0
    for i in range(len(P)):
        for j in range(i):
            dab = np.hypot(P[i, 1] - P[j, 1], P[i, 2] - P[j, 2])
            if dab > 18 and hd(H[i], H[j]) > 28 and min(C[i], C[j]) > 8:
                far = max(far, min(w[i], w[j]))
    return [1, sab / 15, sl / 15, hs * 3, hs * min(cs / 15, 1) * 3, far * 5, cs / 20, len(P) / 9]


def read(cl, rate=None):
    """→ (대표 색 Lab 목록, 'solid'|'multi') | None"""
    if not cl:
        return None
    P, w = keep_yarn(cl, rate)
    C = np.hypot(P[:, 1], P[:, 2]); H = np.degrees(np.arctan2(P[:, 2], P[:, 1])) % 360
    col = np.where((C > 11) & (P[:, 0] > 10))[0]

    def rep(ix):
        """그늘을 빼고 밝은 쪽 70% 를 평균"""
        ix = sorted(ix, key=lambda i: -P[i, 0]); lim = w[ix].sum() * .7; acc = 0; v = np.zeros(3)
        for i in ix:
            t = min(w[i], lim - acc)
            if t <= 0:
                break
            v += P[i] * t; acc += t
        return v / acc
    groups = []; left = sorted(col, key=lambda i: -w[i] * min(C[i], 40))
    while left:
        g = [i for i in left if hd(H[i], H[left[0]]) < 32]
        groups.append(g); left = [i for i in left if i not in g]
    groups.sort(key=lambda g: -w[g].sum())
    if len(col) and w[col].sum() >= .30:
        main = rep(groups[0])
    else:
        ix = [i for i in range(len(P)) if i not in col] or list(range(len(P)))
        main = rep(max(([i for i in ix if P[i, 0] < 42], [i for i in ix if 42 <= P[i, 0] < 80], [i for i in ix if P[i, 0] >= 80]),
                       key=lambda q: w[q].sum() if q else 0))
    if float(np.dot(mfeat(P, w), model()['multi'])) > MULTI:
        cand = sorted(range(len(P)), key=lambda i: -w[i]); reps = [main]
        for i in cand:
            if len(reps) < 3 and w[i] > .08 and all(dist(P[i], r) > 16 for r in reps):
                reps.append(P[i])
        return reps, 'multi'
    return [main], 'solid'


# ---------- 색 계열 ----------
MODEL = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'color_model.json')
_m = None


def feat(l):
    l = np.atleast_2d(np.asarray(l, float))
    L, a, b = l[:, 0] / 50 - 1, l[:, 1] / 40, l[:, 2] / 40
    C = np.sqrt(a * a + b * b); H = np.arctan2(b, a); s = np.minimum(1, C / .25)
    return np.stack([np.ones_like(L), L, a, b, C, L * L, a * a, b * b, a * b, L * a, L * b, L * C, C * C,
                     s * np.cos(H), s * np.sin(H), s * np.cos(2 * H), s * np.sin(2 * H), s * np.cos(3 * H), s * np.sin(3 * H),
                     L * s * np.cos(H), L * s * np.sin(H), L * s * np.cos(2 * H), L * s * np.sin(2 * H), s], 1)


def model():
    global _m
    if _m is None:
        _m = json.load(open(MODEL, encoding='utf-8'))
    return _m


def family(labs, mode):
    if mode == 'multi':
        return '멀티·믹스'
    m = model()
    return m['families'][int((feat(labs[0]) @ np.array(m['w'])).argmax())]
