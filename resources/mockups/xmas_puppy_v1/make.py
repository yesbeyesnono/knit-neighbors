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

def chibi(fur, fur2, face, ear, scarf, earType, tailCurl=False, patch=None, bell=False):   # 아기 강아지: 큰 머리 · 큰 눈 · 짧은 다리
    d = Dog(); BL, PK = '#241A16', '#F5A0A0'
    d.e((0, .25, -.02), (.135, .12, .165), fur); d.e((0, .22, .06), (.09, .075, .09), face)       # 작은 몸 · 배
    for sx in (-1, 1):
        for sz in (1, -1): d.e((sx * .075, .09, sz * .09), (.045, .075, .045), fur); d.e((sx * .075, .025, sz * .095), (.05, .03, .055), face)
    if tailCurl: d.e((0, .36, -.16), (.05, .05, .035), fur2, rot(rx=.6)); d.e((0, .4, -.13), (.032, .032, .03), face)
    else: d.e((.03, .33, -.18), (.03, .075, .03), fur2, rot(rx=.7, rz=-.5))                         # 흔드는 꼬리
    H = np.array([0, .53, .05])
    d.e(H, (.215, .19, .19), fur)                                                                    # 큰 머리
    if patch: d.e(H + [0, .03, .1], (.06, .17, .1), patch)                                           # 얼굴 가운데 흰 줄
    d.e(H + [0, -.07, .14], (.1, .075, .08), face)                                                   # 주둥이
    d.e(H + [0, -.04, .215], (.032, .024, .02), BL, spec=.7)                                          # 작은 코
    d.e(H + [0, -.1, .2], (.03, .012, .015), BL)                                                     # 입
    for sx in (-1, 1):
        d.e(H + [sx * .085, .02, .155], (.042, .05, .03), BL, spec=1)                                 # 크고 동그란 눈
        d.e(H + [sx * .085 + .012, .042, .182], .013, '#FFFFFF'); d.e(H + [sx * .085 - .01, .005, .184], .006, '#FFFFFF')
        d.e(H + [sx * .145, -.045, .13], (.038, .022, .012), PK)                                       # 볼 터치
        if earType == 'flop': d.e(H + [sx * .2, -.03, 0], (.06, .14, .045), ear, rot(rz=sx * .25))     # 늘어진 귀
        elif earType == 'long': d.e(H + [sx * .2, -.07, .01], (.06, .17, .04), ear, rot(rz=sx * .12))
        else: R = rot(rx=-.1, rz=-sx * .3); d.e(H + [sx * .13, .17, 0], (.055, .07, .03), ear, R); d.e(H + [sx * .145, .225, -.005], (.03, .045, .022), ear, R); d.e(H + [sx * .157, .262, -.008], (.014, .022, .014), ear, R); d.e(H + [sx * .133, .175, .016], (.032, .045, .014), PK, R)   # 쫑긋 작은 귀
    for i in range(16):
        a = i / 16 * 2 * math.pi; d.e((.12 * math.cos(a), .34 + .02 * math.sin(a), .03 + .1 * math.sin(a)), .03, scarf)
    if bell: d.e((0, .3, .14), .03, '#E9B93B', spec=.9)
    return d
def pupA(): return chibi('#C98A55', '#B87A45', '#F6E6CE', '#9C6436', '#C8362B', 'flop')                         # 캐러멜 · 빨간 뜨개 목도리
def pupB(): return chibi('#E5A867', '#D9944F', '#FBF1E2', '#E5A867', '#3E6B48', 'up', tailCurl=True)            # 꿀빛(시바) · 초록 목도리
def pupC(): return chibi('#F7F1E8', '#8A5A3A', '#F7F1E8', '#7A4A2C', '#C8362B', 'long', patch=None, bell=True)  # 하얀 몸에 갈색 긴 귀(비글풍) · 금 방울

def chibiLamb(wool, wool2, face, leg, extra, seed=5):   # 아기 양(우리 그림): 몽실한 털 몸 · 진한 얼굴·다리 · 큰 눈 · 옆으로 난 작은 귀
    d = Dog(); BL, PK = '#1E1612', '#F2A0A0'; rng = np.random.default_rng(seed)
    d.e((0, .27, -.02), (.16, .14, .19), wool)
    for _ in range(34):
        a, b = rng.uniform(0, 2 * math.pi), rng.uniform(-.7, .95)
        p = np.array([.16 * math.cos(a) * math.sqrt(1 - b * b), .27 + .14 * b, -.02 + .19 * math.sin(a) * math.sqrt(1 - b * b)])
        d.e(p, .05 + rng.uniform(0, .012), wool if rng.random() < .65 else wool2)
    for sx in (-1, 1):
        for sz in (1, -1): d.e((sx * .08, .09, sz * .1), (.03, .09, .03), leg); d.e((sx * .08, .02, sz * .1), (.036, .022, .04), BL)
    d.e((0, .34, -.21), .045, wool)
    H = np.array([0, .5, .1])
    for _ in range(22):                                                       # 얼굴을 둘러싼 털 모자(뒤·옆)
        a = rng.uniform(math.pi, 2 * math.pi); b = rng.uniform(-.5, .55)          # 뒤통수 쪽에만(앞머리 털 뭉치는 두지 않음)
        d.e(H + [.15 * math.cos(a) * math.sqrt(1 - b * b), .02 + .12 * b, -.02 + .1 * math.sin(a) * math.sqrt(1 - b * b)], .055, wool if rng.random() < .7 else wool2)
    d.e(H + [0, -.01, .05], (.13, .14, .12), face)                             # 진한 얼굴(달걀형)
    d.e(H + [0, -.075, .13], (.075, .055, .055), face)
    d.e(H + [0, -.07, .18], (.022, .016, .012), PK)                             # 분홍 코
    for sx in (-1, 1):
        d.e(H + [sx * .062, .02, .155], (.038, .044, .025), '#FFFFFF')            # 흰자
        d.e(H + [sx * .062, .015, .172], (.026, .032, .015), BL, spec=1)          # 큰 눈
        d.e(H + [sx * .062 + .01, .032, .186], .009, '#FFFFFF')
        d.e(H + [sx * .1, -.055, .14], (.026, .016, .01), PK)
        d.e(H + [sx * .17, -.01, .03], (.075, .03, .04), face, rot(rz=sx * .3)); d.e(H + [sx * .175, -.012, .055], (.05, .018, .018), PK, rot(rz=sx * .3))
    if extra == 'scarf':
        for i in range(16): a = i / 16 * 2 * math.pi; d.e((.11 * math.cos(a), .36 + .02 * math.sin(a), .07 + .09 * math.sin(a)), .03, '#C8362B')
    elif extra == 'bell':
        for i in range(16): a = i / 16 * 2 * math.pi; d.e((.105 * math.cos(a), .36 + .02 * math.sin(a), .07 + .09 * math.sin(a)), .02, '#C8362B')
        d.e((0, .31, .17), .032, '#E9B93B', spec=.9)
    elif extra == 'hat':                                                       # 초록 뜨개 모자 + 방울
        for i in range(18): a = i / 18 * 2 * math.pi; d.e(H + [.15 * math.cos(a), .12, .03 + .12 * math.sin(a)], .035, '#335A3C')
        d.e(H + [0, .18, .03], (.15, .1, .13), '#3E6B48'); d.e(H + [0, .3, .03], .05, '#F6F4EE')
    return d
def lambA(): return chibiLamb('#FBF8F1', '#EFE8DA', '#4A3A34', '#4A3A34', 'scarf', 5)      # 흰 털 · 진한 밤색 얼굴 · 빨간 목도리
def lambB(): return chibiLamb('#F6EEDB', '#E9DDC3', '#8A6E5E', '#8A6E5E', 'bell', 9)       # 크림 털 · 코코아 얼굴 · 금방울
def lambC(): return chibiLamb('#FBF8F1', '#EFE8DA', '#2E2624', '#2E2624', 'hat', 11)       # 흰 털 · 검은 얼굴 · 초록 뜨개 모자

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

import sys
if 'pup' in sys.argv or 'lamb' in sys.argv:
    for nm, dg in ([('pupA', pupA), ('pupB', pupB), ('pupC', pupC)] if 'pup' in sys.argv else [('lambA', lambA), ('lambB', lambB), ('lambC', lambC)]):
        ss([dg()], 300, 300, cam=(1.3, .85, 2.3), look=(0, .36, 0), fov=21).save(nm + '.jpg', quality=90)
        ss([dg()], 160, 160, cam=(1.3, .85, 2.3), look=(0, .36, 0), fov=21, bg='#FFFFFF').save('t_' + nm + '.png')
    print('ok'); sys.exit()
for nm, dg in [('puppy1.jpg', bichon), ('lamb.jpg', lamb), ('rudolph.jpg', rudolph)]:
    ss([dg()], 360, 360, cam=(1.6, 1.0, 2.6), look=(0, .45, 0), fov=27).save(nm, quality=90)
for nm, dg in [('t_puppy1.png', bichon), ('t_lamb.png', lamb), ('t_rudolph.png', rudolph)]:
    ss([dg()], 160, 160, cam=(1.5, 1.0, 2.5), look=(0, .45, 0), fov=27, bg='#FFFFFF').save(nm)
print('ok')
