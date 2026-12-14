"""산타 마을 천막 지붕 시안 v1 — 앞에서 본 천막 네 채씩을 그림으로 그린다(PIL, 3배로 그려 줄임)."""
import math, os, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter

OUT = sys.argv[1]
W, H = 420, 210          # 1배 크기(휴대폰 폭)
SS = 6                    # 그릴 때 배율
FINAL = 2                 # 저장 배율(840x420)
FONT = '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc'

def hexc(h, a=255):
    h = h.lstrip('#'); return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)

class Pic:
    def __init__(s):
        s.im = Image.new('RGB', (W * SS, H * SS)); s.d = ImageDraw.Draw(s.im, 'RGBA'); s.tf = None
    def T(s, x, y):
        if not s.tf: return x, y
        cx, k = s.tf; return cx + (x - cx) * k, BASE + (y - BASE) * k
    def K(s): return s.tf[1] if s.tf else 1
    def P(s, pts): return [(s.T(x, y)[0] * SS, s.T(x, y)[1] * SS) for x, y in pts]
    def poly(s, pts, fill, outline=None, w=0): s.d.polygon(s.P(pts), fill=hexc(fill) if isinstance(fill, str) else fill, outline=hexc(outline) if outline else None, width=int(w * SS))
    def ell(s, cx, cy, rx, ry, fill, outline=None, w=0):
        cx, cy = s.T(cx, cy); rx, ry = rx * s.K(), ry * s.K(); s.d.ellipse([(cx - rx) * SS, (cy - ry) * SS, (cx + rx) * SS, (cy + ry) * SS], fill=hexc(fill) if isinstance(fill, str) else fill, outline=hexc(outline) if outline else None, width=int(w * SS))
    def line(s, pts, col, w): s.d.line(s.P(pts), fill=hexc(col) if isinstance(col, str) else col, width=max(1, int(w * s.K() * SS)), joint='curve')
    def rect(s, x0, y0, x1, y1, fill, r=0, outline=None, w=0):
        x0, y0 = s.T(x0, y0); x1, y1 = s.T(x1, y1); r *= s.K(); s.d.rounded_rectangle([x0 * SS, y0 * SS, x1 * SS, y1 * SS], radius=r * SS, fill=hexc(fill), outline=hexc(outline) if outline else None, width=int(w * SS))
    def text(s, cx, cy, t, size, col):
        cx, cy = s.T(cx, cy); size *= s.K()
        f = ImageFont.truetype(FONT, int(size * SS)); s.d.text((cx * SS, cy * SS), t, font=f, fill=hexc(col), anchor='mm')
    def save(s, path):
        im = s.im.resize((W * FINAL, H * FINAL), Image.LANCZOS).convert('RGB'); im.save(path, quality=92); return im

EAVE, BASE = 118, 188

def background(p):
    for y in range(H):   # 늦은 오후 하늘(앱 마을의 낮)
        k = y / 150
        a, b = hexc('#C9D7E6'), hexc('#F6E9DA')
        c = tuple(int(a[i] + (b[i] - a[i]) * min(1, k)) for i in range(3)) + (255,)
        p.d.rectangle([0, y * SS, W * SS, (y + 1) * SS], fill=c)
    # 멀리 산
    for i, (x, h) in enumerate([(30, 40), (120, 55), (230, 45), (330, 60), (410, 42)]):
        p.poly([(x - 70, 150), (x, 150 - h), (x + 70, 150)], '#A9B5CB')
        p.poly([(x - 18, 150 - h + 13), (x, 150 - h), (x + 18, 150 - h + 13)], '#EEF3FA')
    p.d.rectangle([0, 150 * SS, W * SS, H * SS], fill=hexc('#F3F6FA'))
    p.d.rectangle([0, 176 * SS, W * SS, H * SS], fill=hexc('#E6EDF5'))

def fir(p, x, y, s):
    for k, (w, t) in enumerate([(13, 0), (10, -10), (7, -19)]):
        p.poly([(x - w * s, y + t * s), (x, y + (t - 16) * s), (x + w * s, y + t * s)], '#4E6B58')
    p.rect(x - 1.5 * s, y, x + 1.5 * s, y + 5 * s, '#6B4329')
    p.poly([(x - 3 * s, y - 33 * s), (x, y - 37 * s), (x + 3 * s, y - 33 * s)], '#FFFFFF')

def under(p, cx, sch):
    p.ell(cx, BASE, 50, 6, (150, 165, 185, 70))                  # 그림자
    p.ell(cx, BASE - 2, 40, 9, (255, 214, 150, 60))              # 바닥에 비친 불빛
    # 탁자와 의자
    for dx in (-30, 30): p.ell(cx + dx, 176, 6, 2.4, sch['stool'][0]); p.rect(cx + dx - 1, 176, cx + dx + 1, 186, '#6B4329')
    p.rect(cx - 3, 160, cx + 3, 186, '#6B4329')
    p.poly([(cx - 29, 160), (cx + 29, 160), (cx + 31, 170), (cx - 31, 170)], sch['cloth'])
    p.ell(cx, 160, 29, 4.5, '#FFF6EC')
    for k, c in enumerate(sch['yarn']): p.ell(cx - 10 + k * 10, 156.5, 3.6, 3.4, c)
    for dx in (-16, 16): p.ell(cx + dx * 1.3, 182, 6, 2.4, sch['stool'][1]); p.rect(cx + dx * 1.3 - 1, 182, cx + dx * 1.3 + 1, 188, '#6B4329')
    for dx in (-36, 36): p.rect(cx + dx - 1.4, EAVE, cx + dx + 1.4, BASE, '#6B4329')

def scallops(p, cx, hw, y, cols, n=8, r=None):
    r = r or hw / n
    for k in range(n):
        x = cx - hw + r + k * 2 * r
        (X, Y), R = p.T(x, y), r * p.K()
        p.d.pieslice([(X - R) * SS, (Y - R) * SS, (X + R) * SS, (Y + R) * SS], 0, 180, fill=hexc(cols[k % len(cols)]))

def bulbs(p, cx, hw, y, cols):
    n = 11
    for k in range(n):
        x = cx - hw + k * 2 * hw / (n - 1); yy = y + 3 + math.sin(k / (n - 1) * math.pi) * 2.5
        c = cols[k % len(cols)]; p.ell(x, yy, 2.6, 2.6, (*hexc(c)[:3], 90)); p.ell(x, yy, 1.4, 1.4, c)

def label(p, cx, name, sch):
    t = name + ' 탁자'; w = 7.0 * len(t) + 4
    p.rect(cx - w / 2, 131, cx + w / 2, 144, sch['lab_bg'], r=3, outline=sch.get('lab_line'), w=0.6 if sch.get('lab_line') else 0)
    p.text(cx, 137.6, t, 7.6, sch['lab_fg'])

def shade_halves(p, apex, left, right, mid, light, dark):
    p.poly([apex, left, mid], light); p.poly([apex, mid, right], dark)

# ---- 지붕 모양 ----
def roof_pyramid(p, cx, c, stripes=None):
    apex, l, r = (cx, 62), (cx - 48, EAVE), (cx + 48, EAVE)
    if stripes:
        n = 8
        for k in range(n):
            x0 = cx - 48 + k * 96 / n; x1 = x0 + 96 / n
            p.poly([apex, (x0, EAVE), (x1, EAVE)], stripes[k % 2])
        p.poly([apex, (cx + 18, EAVE), r], (0, 0, 0, 28))
    else:
        p.poly([apex, l, r], c['mid']); p.poly([apex, (cx + 16, EAVE), r], c['dark']); p.poly([apex, l, (cx - 16, EAVE)], c['light'])
    p.poly([(cx - 13, 76), (cx, 62), (cx + 13, 76), (cx + 8, 79), (cx + 2, 76), (cx - 4, 80), (cx - 9, 77)], '#FFFFFF')
    return 62

def roof_spike(p, cx, c):
    apex = (cx, 34); arc = [(cx + 44 * math.cos(t), EAVE + 5 * math.sin(t)) for t in [i / 20 * math.pi for i in range(21)]]
    p.poly([apex] + arc, c['mid'])
    p.poly([apex] + [pt for pt in arc if pt[0] >= cx + 12], c['dark'])
    p.poly([apex] + [pt for pt in arc if pt[0] <= cx - 18], c['light'])
    p.poly([(cx - 10, 58), (cx, 34), (cx + 10, 58), (cx + 6, 61), (cx + 1, 57), (cx - 4, 62), (cx - 8, 58)], '#FFFFFF')
    return 34

def roof_dome(p, cx, c):
    pts = [(cx - 47 * math.cos(t), EAVE - 52 * math.sin(t) ** 0.85) for t in [i / 40 * math.pi for i in range(41)]]
    p.poly(pts, c['mid'])
    p.poly([pt for pt in pts if pt[0] >= cx + 14] + [(cx + 14, EAVE)], c['dark'])
    p.poly([(cx - 47, EAVE)] + [pt for pt in pts if pt[0] <= cx - 22] + [(cx - 22, EAVE)], c['light'])
    cap = [pt for pt in pts if pt[1] < EAVE - 44]
    p.poly(cap + [(cx + 14, 76), (cx + 5, 73), (cx - 3, 77), (cx - 12, 74)], '#FFFFFF')
    p.poly([(cx - 4, 67), (cx, 52), (cx + 4, 67)], c['dark'])
    return 52

def roof_tier(p, cx, c):
    p.poly([(cx - 48, EAVE), (cx - 28, 94), (cx + 28, 94), (cx + 48, EAVE)], c['mid'])
    p.poly([(cx + 14, 94), (cx + 28, 94), (cx + 48, EAVE), (cx + 22, EAVE)], c['dark'])
    p.poly([(cx - 28, 94), (cx - 16, 94), (cx - 26, EAVE), (cx - 48, EAVE)], c['light'])
    p.poly([(cx - 28, 94), (cx + 28, 94), (cx + 26, 97), (cx - 26, 97)], '#FFFFFF')
    apex = (cx, 46)
    p.poly([apex, (cx - 32, 98), (cx + 32, 98)], c['mid']); p.poly([apex, (cx + 10, 98), (cx + 32, 98)], c['dark']); p.poly([apex, (cx - 32, 98), (cx - 12, 98)], c['light'])
    scallops(p, cx, 32, 98, [c['trim']], n=6)
    p.poly([(cx - 9, 66), (cx, 46), (cx + 9, 66), (cx + 4, 68), (cx - 1, 65), (cx - 6, 69)], '#FFFFFF')
    return 46

def roof_wide(p, cx, c):
    apex = (cx, 82); l, r = (cx - 54, EAVE), (cx + 54, EAVE)
    p.poly([apex, l, r], c['mid']); p.poly([apex, (cx + 20, EAVE), r], c['dark']); p.poly([apex, l, (cx - 22, EAVE)], c['light'])
    p.poly([(cx - 20, 95), (cx, 82), (cx + 20, 95), (cx + 12, 97), (cx + 3, 94), (cx - 6, 98), (cx - 14, 95)], '#FFFFFF')
    p.rect(cx - 0.8, 60, cx + 0.8, 82, '#6B4329')
    p.poly([(cx + 0.8, 60), (cx + 15, 64.5), (cx + 0.8, 69)], c['flag'])
    return 60

ROOFS = {'spike': roof_spike, 'dome': roof_dome, 'tier': roof_tier, 'wide': roof_wide, 'pyramid': roof_pyramid}

def finial(p, cx, top, col):
    p.ell(cx, top - 2.5, 2.6, 2.6, col)

def star(p, cx, y, r, col):
    pts = []
    for k in range(10):
        a = -math.pi / 2 + k * math.pi / 5; rr = r if k % 2 == 0 else r * 0.45
        pts.append((cx + rr * math.cos(a), y + rr * math.sin(a)))
    p.poly(pts, col)

# ---- 꼭대기 장식(시안 C) ----
def top_snowflake(p, cx, y):
    for k in range(3):
        a = k * math.pi / 3; dx, dy = 9 * math.cos(a), 9 * math.sin(a)
        p.line([(cx - dx, y - dy), (cx + dx, y + dy)], '#7FA3C4', 1.8)
        for sgn in (-1, 1):
            bx, by = cx + sgn * dx * 0.6, y + sgn * dy * 0.6
            for t in (a + 2.4, a - 2.4):
                p.line([(bx, by), (bx + sgn * 3.2 * math.cos(t), by + sgn * 3.2 * math.sin(t))], '#7FA3C4', 1.4)

def top_antler(p, cx, y):
    for s in (-1, 1):
        p.line([(cx + s * 2, y + 6), (cx + s * 7, y - 4), (cx + s * 10, y - 11)], '#7A5236', 2.2)
        p.line([(cx + s * 6, y - 2), (cx + s * 12, y - 3)], '#7A5236', 2)
        p.line([(cx + s * 8.5, y - 7), (cx + s * 4.5, y - 12)], '#7A5236', 2)
    p.ell(cx, y + 6, 3.8, 3.8, '#B8402F')

def top_gift(p, cx, y):
    p.rect(cx - 8, y - 6, cx + 8, y + 7, '#8E3B34'); p.rect(cx - 9, y - 8, cx + 9, y - 4, '#9C4B47')
    p.rect(cx - 1.5, y - 8, cx + 1.5, y + 7, '#E3BD62')
    p.ell(cx - 4, y - 10, 4, 2.6, None, '#E3BD62', 1.5); p.ell(cx + 4, y - 10, 4, 2.6, None, '#E3BD62', 1.5)

def top_bell(p, cx, y):
    pts = [(cx - 9, y + 7), (cx - 7, y + 2), (cx - 6, y - 4), (cx - 3, y - 8), (cx + 3, y - 8), (cx + 6, y - 4), (cx + 7, y + 2), (cx + 9, y + 7)]
    p.poly(pts, '#D9B04F'); p.poly([(cx + 2, y - 8), (cx + 3, y - 8), (cx + 6, y - 4), (cx + 7, y + 2), (cx + 9, y + 7), (cx + 4, y + 7)], '#C29A3E')
    p.ell(cx, y + 8.5, 2.4, 2.4, '#C29A3E'); p.ell(cx, y - 9.5, 2, 2, '#C29A3E')

TOPS = {'눈송이': top_snowflake, '루돌프': top_antler, '선물': top_gift, '종소리': top_bell}

NAMES = ['눈송이', '루돌프', '선물', '종소리']
XS = [62, 164, 266, 368]

def tent(p, cx, name, shape, c, sch, extra=None):
    p.tf = (cx, 0.84)
    under(p, cx, sch)
    hw = 54 if shape == 'wide' else 48
    if shape == 'pyramid' and sch.get('stripes'):
        top = roof_pyramid(p, cx, c, sch['stripes'])
    else:
        top = ROOFS[shape](p, cx, c)
    if sch.get('band'): p.rect(cx - hw, EAVE - 1.6, cx + hw, EAVE + 1.6, sch['band'])
    scallops(p, cx, hw, EAVE + 1, sch['scal'], n=8)
    bulbs(p, cx, hw, EAVE + 3, sch['bulbs'])
    if sch.get('star'): star(p, cx, top - 6, 6.5, '#FFD54A')
    elif not extra: finial(p, cx, top, sch['finial'])
    if extra: extra(p, cx, top - 12)
    label(p, cx, name, sch)
    p.tf = None

def scene(path, plan, sch):
    p = Pic(); background(p)
    for x in (113, 215, 317): fir(p, x, 176, 0.9)
    for cx, name, (shape, c) in zip(XS, NAMES, plan):
        tent(p, cx, name, shape, c, sch, TOPS[name] if sch.get('tops') else None)
    return p.save(path)

CREAM = dict(mid='#E9DCC6', light='#F5EDDF', dark='#D3C2A6', trim='#EDE3D2', flag='#8E3B34')
GREEN = dict(mid='#466451', light='#557661', dark='#37503F', trim='#F1E8D8', flag='#F1E8D8')
WINE = dict(mid='#88403B', light='#9A504A', dark='#6F332F', trim='#F1E8D8', flag='#F1E8D8')
REDP = dict(mid='#C8372D', light='#C8372D', dark='#C8372D')

CALM = dict(cloth='#E6D9C4', stool=['#D9CBB5', '#C9B89D'], yarn=['#E8DCC8', '#8E3B34', '#6E8B73'], bulbs=['#FFE7A8'], finial='#D9B04F',
            lab_bg='#FBF7EF', lab_fg='#22362A', lab_line='#CDBFA8')

imgs = {}
# 지금: 모두 같은 네모 지붕 · 빨강·크림 줄무늬 · 초록 띠 · 색 전구 · 금별
NOW = dict(cloth='#C8372D', stool=['#C8372D', '#2F6B4A'], yarn=['#C8372D', '#E8C36A', '#8CC8EC'], bulbs=['#E8423A', '#3FB06A', '#FFD54A', '#5AA8F0', '#F27FB0'],
           stripes=['#C8372D', '#FFF4DC'], band='#2F6B4A', scal=['#C8372D', '#FFF4DC'], star=True, lab_bg='#C8372D', lab_fg='#FFFFFF')
imgs['now'] = scene(f'{OUT}/tent_roof_v1_now.jpg', [('pyramid', REDP)] * 4, NOW)
# A: 크림 한 색 · 지붕 모양 넷
A = dict(CALM, scal=['#EDE3D2'], band='#8E3B34')
imgs['a'] = scene(f'{OUT}/tent_roof_v1_a.jpg', [('spike', CREAM), ('dome', CREAM), ('tier', CREAM), ('wide', CREAM)], A)
# B: 초록·와인 두 색 번갈아 · 지붕 모양 넷
B = dict(CALM, scal=['#F1E8D8'], band='#F1E8D8')
imgs['b'] = scene(f'{OUT}/tent_roof_v1_b.jpg', [('spike', GREEN), ('dome', WINE), ('tier', GREEN), ('wide', WINE)], B)
# C: 모양은 하나 · 크림 · 꼭대기 장식이 이름대로
C = dict(CALM, scal=['#EDE3D2'], band='#8E3B34', tops=True)
imgs['c'] = scene(f'{OUT}/tent_roof_v1_c.jpg', [('pyramid', CREAM)] * 4, C)

# 세로로 쌓은 한 장(제목 포함) — 저장소 보관용
SEC = [('now', '지금', '열두 곳이 모두 같은 모양 · 빨강·크림 줄무늬 · 색 전구'),
       ('a', 'A안 · 크림 한 색, 지붕 모양 넷', '뾰족 · 둥근 · 이층 · 넓은 지붕이 차례로 돌아가요'),
       ('b', 'B안 · 초록·와인 번갈아, 지붕 모양 넷', 'A안 모양 그대로, 색만 차분한 성탄 두 색'),
       ('c', 'C안 · 모양 하나, 꼭대기 장식이 이름대로', '눈송이 · 루돌프 뿔 · 선물 · 종을 지붕 위에')]
head = 110
full = Image.new('RGB', (W * FINAL, (H + 64) * FINAL * 4 + head), '#F3F1EA'); dd = ImageDraw.Draw(full)
f1, f2, f3 = ImageFont.truetype(FONT, 34), ImageFont.truetype(FONT, 26), ImageFont.truetype(FONT, 22)
dd.text((28, 30), '산타 마을 천막 지붕 시안 v1', font=f1, fill='#22362A'); dd.text((28, 74), '2026-12-14 · 앞에서 본 천막 네 채', font=f3, fill='#55604F')
y = head
for k, t1, t2 in SEC:
    dd.text((28, y + 18), t1, font=f2, fill='#22362A'); dd.text((28, y + 56), t2, font=f3, fill='#55604F')
    full.paste(imgs[k], (0, y + 128 - 0)); y += (H + 64) * FINAL
full.save(f'{OUT}/tent_roof_v1.png')
print('ok')
