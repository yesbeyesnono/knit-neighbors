from PIL import Image, ImageDraw, ImageFilter, ImageFont
import sys
src = Image.open(sys.argv[1]).convert('RGBA'); TAG = sys.argv[2]; print(src.size)
FONT = '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc'
Y0, Y1 = 0, 900
def rmask(size, r, dot=None):
    m = Image.new('L', size, 0); d = ImageDraw.Draw(m); d.rounded_rectangle([0, 0, size[0]-1, size[1]-1], r, fill=255)
    if dot: d.ellipse(dot, fill=255)
    return m
# widgets (original px)
MB = (1000, 184, 1152, 338); MS = (39, 326, 540, 506)
menu = src.crop((MB[0], MB[1] - 18, MB[2] + 18, MB[3])); mm = Image.new('L', menu.size, 0); dm = ImageDraw.Draw(mm); dm.rounded_rectangle([0, 18, MB[2]-MB[0]-1, menu.size[1]-1], 52, fill=255)
mis = src.crop(MS); ms = rmask(mis.size, 56)
bg = src.crop((0, Y0, src.size[0], Y1)).copy()
bg.paste(src.crop((20, 520, 560, 720)), (20, 315))     # 미션 칸 자리를 바로 아래 풍경으로 덮음
bg.paste(src.crop((880, 360, 1185, 545)), (880, 181))  # 메뉴 자리(분홍 빛 포함)를 아래 풍경으로 덮음
blur = bg.filter(ImageFilter.GaussianBlur(18)); top = src.crop((0, 0, src.size[0], 181)); blur.paste(top, (0, 0))   # 상태바는 그대로
def panel(my, sy, title, guide):
    im = blur.copy(); d = ImageDraw.Draw(im)
    im.paste(menu, (MB[0], my - 18), mm); im.paste(mis, (MS[0], sy), ms); d = ImageDraw.Draw(im); cx, cy = MB[2] - 14, my + 6; d.ellipse([cx - 22, cy - 22, cx + 22, cy + 22], fill=(200, 54, 43, 255), outline=(255, 255, 255, 255), width=6)
    if guide:
        d = ImageDraw.Draw(im)
        for x in range(20, im.size[0] - 20, 28): d.line([(x, guide), (x + 14, guide)], fill=(200, 54, 43, 255), width=4)
    f = ImageFont.truetype(FONT, 54); w = d.textlength(title, font=f)
    d.rounded_rectangle([40, Y1 - 120, 40 + w + 60, Y1 - 40], 40, fill=(34, 54, 42, 235)); d.text((70, Y1 - 80), title, font=f, fill='white', anchor='lm')
    return im.convert('RGB')
T = 241
panel(MB[1], MS[1], '지금 · 메뉴는 위에 붙고 미션은 아래로', None).resize((600, 456)).save(f'now{TAG}.jpg', quality=88)
panel(T, T, '바꾼 모습 · 두 칸의 윗선을 맞춤', T).resize((600, 456)).save(f'new{TAG}.jpg', quality=88)
print('ok')
