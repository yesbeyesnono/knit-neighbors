# [이정표 #1-26] 금빛 선물박스 한정 강아지 두 마리 시안 — 마을과 같은 '동글동글한 점토' 모양을 공(타원체)만으로 그려 봄
# 사용: python3 make.py   (numpy · PIL 만 씀, 브라우저 없이 그림)
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import math

def rot(rx=0, ry=0, rz=0):
    cx, sx, cy, sy, cz, sz = math.cos(rx), math.sin(rx), math.cos(ry), math.sin(ry), math.cos(rz), math.sin(rz)
    X = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]); Y = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]); Z = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return Y @ X @ Z

def hexc(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])

class Dog:
    def __init__(s): s.P = []
    def e(s, c, r, col, R=None, spec=0.0):       # 타원체 하나(가운데, 반지름 xyz, 색)
        s.P.append((np.array(c, float), np.array(r if hasattr(r, '__len__') else (r, r, r), float), R if R is not None else np.eye(3), hexc(col), spec))
    def mirror(s, c, r, col, R=None, spec=0.0):
        s.e(c, r, col, R, spec); c2 = (-c[0], c[1], c[2]); R2 = None
        if R is not None: M = np.diag([-1, 1, 1]); R2 = M @ R @ M
        s.e(c2, r, col, R2, spec)
    def shift(s, dx):
        s.P = [(c + np.array([dx, 0, 0]), r, R, col, sp) for c, r, R, col, sp in s.P]; return s

def bichon():          # 강아지 1 — 하얀 몽글몽글 강아지 + 빨간 뜨개 목도리
    d = Dog(); W, W2, BL, PK, RD, RD2 = '#FBF8F1', '#EFE9DD', '#2B211B', '#F2A9A0', '#C8362B', '#A82A22'
    rng = np.random.default_rng(3)
    d.e((0, .33, -.02), (.19, .17, .24), W)                                   # 몸
    for _ in range(26):                                                       # 몸의 몽글몽글 털
        a, b = rng.uniform(0, 2 * math.pi), rng.uniform(-.9, .9)
        p = np.array([.19 * math.cos(a) * math.sqrt(1 - b * b), .33 + .17 * b, -.02 + .24 * math.sin(a) * math.sqrt(1 - b * b)])
        if p[1] > .2: d.e(p, .06, W if rng.random() < .7 else W2)
    for sx in (-1, 1):
        for sz in (1, -1):
            d.e((sx * .1, .12, sz * .13 - .02), (.065, .12, .065), W); d.e((sx * .1, .03, sz * .13), (.07, .04, .08), W2)   # 다리 · 발
    d.e((0, .45, -.27), .075, W); d.e((.02, .5, -.3), .055, W)                # 동그란 꼬리
    H = (0, .6, .17)
    d.e(H, (.19, .175, .17), W)                                               # 머리
    for _ in range(30):
        a, b = rng.uniform(0, 2 * math.pi), rng.uniform(-.4, 1)
        p = np.array([H[0] + .18 * math.cos(a) * math.sqrt(1 - b * b), H[1] + .17 * b, H[2] + .16 * math.sin(a) * math.sqrt(1 - b * b)])
        if p[2] < H[2] + .06 or p[1] > H[1] + .1: d.e(p, .065, W if rng.random() < .75 else W2)
    d.mirror((.17, .57, .14), (.07, .13, .07), W2, rot(rz=-.25))              # 늘어진 귀
    d.e((0, .55, .31), (.085, .07, .06), W)                                    # 주둥이
    d.e((0, .58, .37), (.035, .028, .025), BL, spec=.6)                         # 코
    d.mirror((.07, .64, .31), .03, BL, spec=.8)                                 # 눈
    d.mirror((.082, .652, .336), .009, '#FFFFFF')
    d.mirror((.12, .56, .29), (.03, .02, .012), PK)                             # 볼
    d.e((0, .515, .345), (.025, .012, .01), PK)                                 # 혀
    for i in range(16):                                                       # 빨간 뜨개 목도리(코가 보이게 알알이)
        a = i / 16 * 2 * math.pi; d.e((.15 * math.cos(a), .45 + .02 * math.sin(a), .1 + .14 * math.sin(a)), .045, RD if i % 2 else RD2)
    for k in range(4): d.e((.1, .38 - k * .055, .22 - k * .005), (.04, .03, .02), RD if k % 2 else RD2)   # 목도리 끝
    d.e((.1, .17, .215), .022, '#F6F4EE'); d.e((.09, .165, .225), .018, '#F6F4EE')    # 술
    return d

def corgi():           # 강아지 2 — 귀가 쫑긋한 황금빛 강아지 + 초록 뜨개 조끼
    d = Dog(); OR, OR2, CR, BL, PK, GR, GR2, GD = '#D98B45', '#C47736', '#FBF3E4', '#2B211B', '#F2A9A0', '#3E6B48', '#335A3C', '#E9B93B'
    d.e((0, .3, -.02), (.18, .15, .27), OR)                                    # 몸(길쭉)
    d.e((0, .3, -.02), (.187, .155, .2), GR)                                   # 초록 조끼
    for z in np.linspace(-.17, .13, 6): d.e((0, .3, z), (.19, .158, .022), GR2)    # 조끼의 골(뜨개 고무단)
    for i in range(14):                                                       # 조끼 목둘레 고무단
        a = i / 14 * 2 * math.pi; d.e((.16 * math.cos(a), .33 + .14 * math.sin(a), .19), .03, GR2)
    d.e((0, .27, .1), (.12, .1, .14), CR)                                      # 가슴 흰 털
    for sx in (-1, 1):
        for sz in (1, -1):
            d.e((sx * .1, .11, sz * .16 - .02), (.055, .085, .055), OR); d.e((sx * .1, .03, sz * .16), (.06, .035, .07), CR)   # 짧은 다리 · 흰 발
    d.e((0, .36, -.29), (.08, .07, .07), OR); d.e((0, .39, -.31), (.05, .045, .045), CR)   # 복슬 엉덩이·꼬리
    H = (0, .57, .2)
    d.e(H, (.175, .16, .16), OR)                                               # 머리
    d.e((0, .55, .27), (.11, .12, .11), CR)                                    # 얼굴 가운데 흰 줄무늬
    d.e((0, .66, .27), (.025, .05, .02), CR)
    for sx in (-1, 1):                                                        # 쫑긋 세운 큰 귀(뾰족하게 두 겹)
        R = rot(rx=-.15, rz=-sx * .42)
        d.e((sx * .13, .72, .16), (.075, .085, .035), OR2, R); d.e((sx * .13, .715, .175), (.045, .06, .02), PK, R)
        d.e((sx * .16, .78, .155), (.04, .045, .025), OR2, R); d.e((sx * .18, .82, .152), (.02, .025, .018), OR2, R)
    d.e((0, .52, .34), (.08, .065, .07), CR)                                   # 주둥이
    d.e((0, .545, .405), (.033, .026, .024), BL, spec=.6)                       # 코
    d.mirror((.075, .61, .325), .028, BL, spec=.8)                              # 눈
    d.mirror((.086, .622, .35), .009, '#FFFFFF')
    d.mirror((.12, .53, .3), (.03, .02, .012), PK)
    d.e((0, .48, .4), (.03, .016, .012), PK)                                    # 혀
    d.e((0, .405, .27), .03, GD, spec=.9)                                       # 금빛 방울(금빛 상자에서 나온 표)
    return d


def lamb():            # 아기 양(2027 양띠 해) — 크림색 곱슬 털 · 연한 베이지 얼굴 · 옆으로 누운 귀 · 금빛 방울 리본
    d = Dog(); WO, WO2, FC, FC2, BL, PK, RD, GD = '#F5EEDC', '#E8DEC6', '#E6CDB6', '#D8BBA2', '#3A2A24', '#F2A9A0', '#C8362B', '#E9B93B'
    rng = np.random.default_rng(7)
    d.e((0, .36, -.02), (.2, .17, .25), WO)
    for _ in range(40):                                                       # 곱슬곱슬 털
        a, b = rng.uniform(0, 2 * math.pi), rng.uniform(-.75, .95)
        p = np.array([.2 * math.cos(a) * math.sqrt(1 - b * b), .36 + .17 * b, -.02 + .25 * math.sin(a) * math.sqrt(1 - b * b)])
        d.e(p, .055 + rng.uniform(0, .015), WO if rng.random() < .65 else WO2)
    for sx in (-1, 1):
        for sz in (1, -1): d.e((sx * .1, .13, sz * .14 - .02), (.04, .12, .04), FC); d.e((sx * .1, .025, sz * .14 - .01), (.045, .028, .05), FC2)   # 가는 다리 · 발굽
    d.e((0, .45, -.28), .06, WO)
    H = np.array([0, .58, .2])
    d.e(H, (.13, .14, .14), FC)                                                # 얼굴(작고 갸름)
    d.e(H + [0, -.06, .08], (.085, .07, .08), FC)
    for _ in range(12):                                                       # 머리 위 털 뭉치
        a = rng.uniform(0, 2 * math.pi); d.e(H + [.08 * math.cos(a), .12 + rng.uniform(0, .03), -.02 + .07 * math.sin(a)], .055, WO if rng.random() < .7 else WO2)
    for sx in (-1, 1):
        d.e(H + [sx * .16, .02, -.01], (.085, .035, .045), FC2, rot(rz=sx * .35))   # 옆으로 누운 귀
        d.e(H + [sx * .165, .015, .01], (.06, .02, .02), PK, rot(rz=sx * .35))
        d.e(H + [sx * .06, .02, .125], .026, BL, spec=.8); d.e(H + [sx * .07, .032, .147], .009, '#FFFFFF')
        d.e(H + [sx * .095, -.05, .11], (.026, .018, .01), PK)
    d.e(H + [0, -.06, .155], (.03, .02, .015), PK)                              # 분홍 코
    for i in range(16):                                                       # 빨간 리본 목걸이
        a = i / 16 * 2 * math.pi; d.e((.12 * math.cos(a), .45 + .03 * math.sin(a), .12 + .1 * math.sin(a)), .028, RD)
    d.e((0, .39, .24), .04, GD, spec=.9)                                         # 금빛 방울
    return d

def rudolph():         # 지금의 아기 루돌프(xmas_fx.js rudolph 를 같은 크기·색으로 옮김)
    d = Dog(); FU, CR, DK, BL, PK, RD, GD = '#B9814C', '#F4E6CC', '#6A4A30', '#2B211B', '#F2A9A0', '#C8362B', '#E9B93B'
    d.e((0, .33, 0), (.17, .156, .224), FU); d.e((0, .27, .05), (.117, .091, .15), CR); d.e((0, .4, -.23), .05, CR)
    for sx in (-1, 1):
        for sz in (1, -1): d.e((sx * .085, .14, sz * .13), (.034, .1, .034), FU); d.e((sx * .085, .025, sz * .13), (.037, .025, .037), DK)
    H = np.array([0, .52, .19]); d.e(H, (.165, .155, .165), FU); d.e(H + [0, -.05, .11], (.105, .078, .09), CR)
    d.e(H + [0, -.02, .2], .05, '#F0302A', spec=.9)
    for sx in (-1, 1):
        d.e(H + [sx * .075, .035, .135], .03, BL, spec=.8); d.e(H + [sx * .085, .048, .16], .011, '#FFFFFF'); d.e(H + [sx * .115, -.035, .1], (.03, .021, .012), PK)
        d.e(H + [sx * .15, .085, -.02], (.032, .062, .021), FU, rot(rz=-sx * 1.05))
        d.e(H + [sx * .09, .23, -.03], (.017, .1, .017), DK, rot(rz=-sx * .32)); d.e(H + [sx * .135, .27, -.03], (.013, .05, .013), DK, rot(rz=-sx * 1.15)); d.e(H + [sx * .065, .3, -.03], (.012, .04, .012), DK, rot(rz=sx * .5))
    for i in range(16):
        a = i / 16 * 2 * math.pi; d.e((.115 * math.cos(a), .43 + .06 * math.sin(a), .13 + .1 * math.sin(a)), .036, RD)
    d.e((.085, .34, .2), (.035, .085, .015), RD, rot(rz=-.25)); d.e((0, .385, .215), .026, GD, spec=.9)
    d.P = [(c * 1.25, r * 1.25, R, col, sp) for c, r, R, col, sp in d.P]; return d

def render(dogs, w, h, cam, look, fov=30, bg='#F3F1EA'):
    P = [p for d in dogs for p in d.P]
    cam, look = np.array(cam, float), np.array(look, float); f = look - cam; f /= np.linalg.norm(f)
    r = np.cross(f, [0, 1, 0]); r /= np.linalg.norm(r); u = np.cross(r, f)
    t = math.tan(math.radians(fov) / 2); ys, xs = np.mgrid[0:h, 0:w]
    px = (2 * (xs + .5) / w - 1) * t * w / h; py = (1 - 2 * (ys + .5) / h) * t
    D = px[..., None] * r + py[..., None] * u + f; D /= np.linalg.norm(D, axis=-1, keepdims=True); D = D.reshape(-1, 3); O = np.broadcast_to(cam, D.shape)
    def hit(O, D):
        best = np.full(len(D), np.inf); idx = np.full(len(D), -1); N = np.zeros_like(D)
        for k, (c, rr, R, col, sp) in enumerate(P):
            o = ((O - c) @ R) / rr; dd = (D @ R) / rr
            a = (dd * dd).sum(1); b = 2 * (o * dd).sum(1); cc = (o * o).sum(1) - 1; disc = b * b - 4 * a * cc
            ok = disc > 0; sq = np.sqrt(np.where(ok, disc, 0)); t0 = (-b - sq) / (2 * a); t0 = np.where(t0 > 1e-4, t0, (-b + sq) / (2 * a))
            m = ok & (t0 > 1e-4) & (t0 < best)
            if m.any():
                best[m] = t0[m]; idx[m] = k; pl = o[m] + dd[m] * t0[m, None]; n = (pl / rr) @ R.T; N[m] = n / np.linalg.norm(n, axis=1, keepdims=True)
        return best, idx, N
    tt, idx, N = hit(O, D)
    L = np.array([.45, .85, .55]); L /= np.linalg.norm(L); L2 = np.array([-.6, .3, -.2]); L2 /= np.linalg.norm(L2)
    img = np.tile(hexc(bg), (len(D), 1)).astype(float)
    tg = np.where(D[:, 1] < 0, -O[:, 1] / np.where(D[:, 1] < 0, D[:, 1], -1), np.inf); gm = (tg < tt) & np.isfinite(tg)   # 바닥 그림자
    if gm.any():
        G = O[gm] + D[gm] * tg[gm, None]; acc = np.zeros(gm.sum())
        for jx, jz in [(0, 0), (.06, .02), (-.05, .04), (.03, -.06), (-.04, -.03)]:
            Ls = L + np.array([jx, 0, jz]); Ls /= np.linalg.norm(Ls); s, _, _ = hit(G + Ls * 1e-3, np.broadcast_to(Ls, G.shape)); acc += np.isfinite(s)
        img[gm] *= (1 - .32 * acc / 5)[:, None]
    m = idx >= 0
    if m.any():
        n = N[m]; col = np.array([P[k][3] for k in idx[m]]); sp = np.array([P[k][4] for k in idx[m]]); pos = O[m] + D[m] * tt[m, None]
        s, _, _ = hit(pos + n * 2e-3, np.broadcast_to(L, n.shape)); sh = np.where(np.isfinite(s), .55, 1.0)
        dif = np.clip(n @ L, 0, 1) * sh; fill = np.clip(n @ L2, 0, 1) * .18; amb = .42 + .12 * n[:, 1]
        V = -D[m]; Hh = (L + V); Hh /= np.linalg.norm(Hh, axis=1, keepdims=True); spc = (np.clip((n * Hh).sum(1), 0, 1) ** 40) * sp * sh
        rim = (1 - np.clip((n * V).sum(1), 0, 1)) ** 3 * .12
        img[m] = np.clip(col * (amb + .62 * dif + fill)[:, None] + (spc + rim)[:, None], 0, 1)
    im = Image.fromarray((img.reshape(h, w, 3) * 255).astype(np.uint8)); return im

def ss(dogs, w, h, **k):   # 두 배로 그려 줄여 매끈하게
    return render(dogs, w * 2, h * 2, **k).resize((w, h), Image.LANCZOS)

FONT = '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc'
def label(im, t, sub):
    d = ImageDraw.Draw(im); f = ImageFont.truetype(FONT, 30); f2 = ImageFont.truetype(FONT, 20)
    d.text((24, 22), t, font=f, fill='#22362A', stroke_width=1, stroke_fill='#22362A'); d.text((24, 62), sub, font=f2, fill='#55604F'); return im

for nm, dg in [('puppy1.jpg', bichon), ('lamb.jpg', lamb), ('rudolph.jpg', rudolph)]:
    ss([dg()], 360, 360, cam=(1.6, 1.0, 2.6), look=(0, .45, 0), fov=27).save(nm, quality=90)
for nm, dg in [('t_puppy1.png', bichon), ('t_lamb.png', lamb), ('t_rudolph.png', rudolph)]:
    ss([dg()], 160, 160, cam=(1.5, 1.0, 2.5), look=(0, .45, 0), fov=27, bg='#FFFFFF').save(nm)
print('ok')
