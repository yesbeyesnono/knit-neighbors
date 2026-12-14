# [이정표 #1-22] 미션 칸: '오늘의 미션' → '스탬프 미션' + 아래 줄에 동그라미 다섯 개, '오늘 스탬프 완료!' 줄 삭제
# 사용: python3 make22.py <아이폰 화면(트리 앞)>   — 배경·메뉴는 make.py(#1-20 높이 맞춤)와 같은 방법
from PIL import Image, ImageDraw, ImageFilter, ImageFont
import sys
src = Image.open(sys.argv[1]).convert('RGBA')
FONT = '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc'
Y1 = 900; S = 2.91                     # 화면 1px(CSS) = 사진 2.91px
MB = (1000, 184, 1152, 338); MS = (39, 326, 540, 506); T = 241
RED, GREEN, INK, MUTE = (200, 54, 43), (62, 107, 72), (34, 54, 42), (85, 96, 79)
menu = src.crop((MB[0], MB[1] - 18, MB[2] + 18, MB[3])); mm = Image.new('L', menu.size, 0); ImageDraw.Draw(mm).rounded_rectangle([0, 18, MB[2]-MB[0]-1, menu.size[1]-1], 52, fill=255)
bg = src.crop((0, 0, src.size[0], Y1)).copy()
bg.paste(src.crop((20, 520, 560, 720)), (20, 315)); bg.paste(src.crop((880, 360, 1185, 545)), (880, 181))
blur = bg.filter(ImageFilter.GaussianBlur(18)); blur.paste(src.crop((0, 0, src.size[0], 181)), (0, 0))
def F(px): return ImageFont.truetype(FONT, int(px))
def px(v): return int(round(v * S))

ALL5 = ['트리에 칭찬쪽지', '런웨이', '온라인 함뜨', '동네 친구맺기', '크리스마스 아이템 다 모으기']   # 미션 5개 — 바꾼 모습은 펼치면 다 보임(2026-12-14 대표 "'미션5개 모두 보기'는 삭제, 5개를 그냥 보여주는 걸로")
def box(new, done, stamps, open_):
    W = MS[2] - MS[0]; pad = px(11); col = GREEN if done else RED
    if new:                                      # 바꾼 모습: 칸 너비를 글자·동그라미에 맞춤(2026-12-14 대표 "테두리는 글자와 동그라미에 맞춰서")
        ms = ImageDraw.Draw(Image.new('L', (1, 1)))
        ws = [ms.textlength('스탬프 미션', font=F(px(14.5))) + 6, 5 * px(11) + 4 * px(3)]
        if open_: ws += [ms.textlength('하나만 해도 스탬프 1개', font=F(px(12))) + 4] + [px(16) + px(7) + ms.textlength(t, font=F(px(12.5))) + 6 for t in ALL5]
        W = int(2 * pad + 8 + max(ws))
    H = 2000; im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    y = pad; tf = F(px(14.5))
    title = '스탬프 미션' if new else '오늘의 미션'
    rows = []                                    # 나중에 그릴 것들
    d.text((pad + 4, y), title, font=tf, fill=col, stroke_width=2, stroke_fill=col)
    if not new:                                  # 지금: 제목 오른쪽 작은 동그라미
        r = px(5.5); x = W - pad - 5 * (2 * r + px(3)) + px(3)
        for i in range(5):
            cx = x + i * (2 * r + px(3)) + r; cy = y + px(8.5)
            if i < stamps: d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col)
            else: d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(227, 185, 180), width=px(2))
        y += px(22)
    else:                                        # 바꾼 모습: 같은 크기의 작은 동그라미 다섯 개를 제목 아래 줄로(2026-12-14 대표 "기존 크기와 동일하게, 아래 줄로만")
        y += px(21); r = px(5.5)
        for i in range(5):
            cx = pad + 4 + r + i * (2 * r + px(3)); cy = y + r
            if i < stamps: d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col)
            else: d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(227, 185, 180), width=px(2))
        y += 2 * r + px(2)
    if not new or open_:
        head = ('하나만 해도 스탬프 1개' if open_ else '오늘 스탬프 완료!')
        if not new or open_:
            d.text((pad + 4, y + px(3)), head, font=F(px(12)), fill=MUTE, stroke_width=1, stroke_fill=MUTE); y += px(19)
    if open_:
        y += px(5)
        for k, t in enumerate(ALL5 if new else ['트리에 칭찬쪽지', '런웨이', '온라인 함뜨', '동네 친구맺기']):
            ok = k == 0; cy = y + px(13); r = px(8); cx = pad + r + 2
            if ok: d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=GREEN); d.ellipse([cx - r + px(2), cy - r + px(2), cx + r - px(2), cy + r - px(2)], outline='white', width=px(2))
            else: d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(185, 196, 180), width=px(2))
            c = GREEN if ok else INK; d.text((cx + r + px(7), cy), t, font=F(px(12.5)), fill=c, anchor='lm', stroke_width=1, stroke_fill=c); y += px(26)
        if not new:                              # 지금만: 아래 '미션 5개 모두 보기' 줄(바꾼 모습에서는 뺌)
            y += px(4); d.line([(pad, y), (W - pad, y)], fill=(238, 230, 218), width=3); y += px(7)
            d.text((pad + 2, y), '미션 5개 모두 보기 >', font=F(px(11.5)), fill=MUTE, stroke_width=1, stroke_fill=MUTE); y += px(14)
    H = y + pad
    card = Image.new('RGBA', (W, H), (0, 0, 0, 0)); cd = ImageDraw.Draw(card)
    cd.rounded_rectangle([0, 0, W - 1, H - 1], px(18), fill=(255, 255, 255, 242), outline=col, width=px(2))
    card.alpha_composite(im.crop((0, 0, W, H)))
    return card

def panel(card, title):
    im = blur.copy()
    sh = Image.new('RGBA', im.size, (0, 0, 0, 0)); ImageDraw.Draw(sh).rounded_rectangle([MS[0] + 4, T + 14, MS[0] + card.size[0] + 4, T + card.size[1] + 14], px(18), fill=(0, 0, 0, 70))
    im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(14)))
    im.paste(menu, (MB[0], T - 18), mm); d = ImageDraw.Draw(im); cx, cy = MB[2] - 14, T + 6
    d.ellipse([cx - 22, cy - 22, cx + 22, cy + 22], fill=RED + (255,), outline=(255, 255, 255, 255), width=6)
    im.alpha_composite(card, (MS[0], T)); d = ImageDraw.Draw(im)
    f = ImageFont.truetype(FONT, 54); w = d.textlength(title, font=f)
    d.rounded_rectangle([40, Y1 - 120, 40 + w + 60, Y1 - 40], 40, fill=(34, 54, 42, 235)); d.text((70, Y1 - 80), title, font=f, fill='white', anchor='lm')
    return im.convert('RGB').resize((600, round(im.size[1] * 600 / im.size[0])))

def fold_new():                               # 실제 화면의 칸 그대로(크기·글자 크기·동그라미 같음), 제목 글만 바꾸고 동그라미를 아래 줄로
    c0 = src.crop(MS); WH = (253, 252, 250, 255)
    tw = ImageDraw.Draw(c0).textlength('스탬프 미션', font=F(37)) + 4; Wn = int(39 + max(tw, 196) + 37)   # 칸 너비 = 글자·동그라미 + 양쪽 여백(왼쪽 여백과 같게)
    c = Image.new('RGBA', (Wn, c0.size[1])); c.paste(c0.crop((0, 0, Wn - 70, c0.size[1])), (0, 0)); c.paste(c0.crop((c0.size[0] - 70, 0, c0.size[0], c0.size[1])), (Wn - 70, 0))
    d = ImageDraw.Draw(c)
    pix = [c.getpixel((x, y)) for x in range(40, 215) for y in range(42, 75)]; ink = (62, 104, 72)
    dots = c0.crop((258, 36, 470, 82))
    d.rectangle([22, 28, Wn - 15, 152], fill=WH)
    d.text((39, 58), '스탬프 미션', font=F(37), fill=ink, anchor='lm', stroke_width=1, stroke_fill=ink)
    c.paste(dots, (39 - 8, 118 - 23))
    m = Image.new('L', c.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, c.size[0]-1, c.size[1]-1], 56, fill=255); c.putalpha(m); return c
real = src.crop(MS); rm = Image.new('L', real.size, 0); ImageDraw.Draw(rm).rounded_rectangle([0, 0, real.size[0]-1, real.size[1]-1], 56, fill=255); real.putalpha(rm)   # 지금 = 실제 화면 그대로
panel(real, '지금 · 오늘의 미션 + 오늘 스탬프 완료!').save('s22_fold_now.jpg', quality=88)
panel(fold_new(), '바꾼 모습 · 동그라미를 아래 줄로').save('s22_fold_new.jpg', quality=88)
# 펼친 모습(아직 오늘 스탬프 전) — 배경이 길게 필요해 아래로 더 그림
Y1 = 1500
bg2 = src.crop((0, 0, src.size[0], Y1)).copy(); bg2.paste(src.crop((20, 900, 560, 1300)), (20, 315)); bg2.paste(src.crop((880, 360, 1185, 545)), (880, 181))
blur = bg2.filter(ImageFilter.GaussianBlur(18)); blur.paste(src.crop((0, 0, src.size[0], 181)), (0, 0))
def panel2(card, title):
    return panel(card, title)
for nm, c, t in [('s22_open_now.jpg', box(False, False, 1, True), '지금 · 펼친 모습'), ('s22_open_new.jpg', box(True, False, 1, True), '바꾼 모습 · 펼친 모습')]:
    panel(c, t).save(nm, quality=88)
print('ok')
