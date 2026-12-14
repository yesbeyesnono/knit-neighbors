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

def box(new, done, stamps, open_):
    W = MS[2] - MS[0]; pad = px(11); col = GREEN if done else RED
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
    else:                                        # 바꾼 모습: 제목 아래 줄에 큰 동그라미 다섯 개(받은 것은 채움 + 별)
        y += px(25); r = px(12); gap = (W - 2 * pad - 10 * r) / 4
        for i in range(5):
            cx = int(pad + r + i * (2 * r + gap)); cy = y + r
            if i < stamps:
                d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col)
                sf = F(px(13)); d.text((cx, cy + 1), '★', font=sf, fill='white', anchor='mm')
            else:
                d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(227, 185, 180) if not done else (190, 208, 190), width=px(2))
        y += 2 * r + px(4)
    if not new or open_:
        head = ('하나만 해도 스탬프 1개' if open_ else '오늘 스탬프 완료!')
        if not new or open_:
            d.text((pad + 4, y + px(3)), head, font=F(px(12)), fill=MUTE, stroke_width=1, stroke_fill=MUTE); y += px(19)
    if open_:
        y += px(5)
        for k, t in enumerate(['트리에 칭찬쪽지', '런웨이', '온라인 함뜨', '동네 친구맺기']):
            ok = k == 0; cy = y + px(13); r = px(8); cx = pad + r + 2
            if ok: d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=GREEN); d.ellipse([cx - r + px(2), cy - r + px(2), cx + r - px(2), cy + r - px(2)], outline='white', width=px(2))
            else: d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(185, 196, 180), width=px(2))
            c = GREEN if ok else INK; d.text((cx + r + px(7), cy), t, font=F(px(12.5)), fill=c, anchor='lm', stroke_width=1, stroke_fill=c); y += px(26)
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

real = src.crop(MS); rm = Image.new('L', real.size, 0); ImageDraw.Draw(rm).rounded_rectangle([0, 0, real.size[0]-1, real.size[1]-1], 56, fill=255); real.putalpha(rm)   # 지금 = 실제 화면 그대로
panel(real, '지금 · 오늘의 미션 + 오늘 스탬프 완료!').save('s22_fold_now.jpg', quality=88)
panel(box(True, True, 1, False), '바꾼 모습 · 스탬프 미션 + 동그라미 다섯').save('s22_fold_new.jpg', quality=88)
# 펼친 모습(아직 오늘 스탬프 전) — 배경이 길게 필요해 아래로 더 그림
Y1 = 1500
bg2 = src.crop((0, 0, src.size[0], Y1)).copy(); bg2.paste(src.crop((20, 900, 560, 1300)), (20, 315)); bg2.paste(src.crop((880, 360, 1185, 545)), (880, 181))
blur = bg2.filter(ImageFilter.GaussianBlur(18)); blur.paste(src.crop((0, 0, src.size[0], 181)), (0, 0))
def panel2(card, title):
    return panel(card, title)
for nm, c, t in [('s22_open_now.jpg', box(False, False, 1, True), '지금 · 펼친 모습'), ('s22_open_new.jpg', box(True, False, 1, True), '바꾼 모습 · 펼친 모습')]:
    panel(c, t).save(nm, quality=88)
print('ok')
