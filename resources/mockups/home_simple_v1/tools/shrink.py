# 그림 용량 줄이기(색 256개): python3 tools/shrink.py  — 시안 폴더의 png 를 그 자리에서 바꿈
import glob, os
from PIL import Image
for p in glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '*.png')):
    im = Image.open(p)
    if im.mode == 'P': continue
    im.convert('RGB').quantize(256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG).save(p, optimize=True)
