# -*- coding: utf-8 -*-
"""다시 받은 쪽(wide 표시가 있는 폴더)의 좁은 그림 조각을 두 배로 키운다 — 작은 글씨(앵콜스 규격 줄)를 읽히게.

  python tools/yarn/fill_upscale.py        # 한 번 키운 폴더는 건너뜀(up 표시)
그다음 ocr_dir.ps1 → fill_parse.py
"""
import os, glob
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'resources', 'yarn', 'fill')
n = 0
for w in glob.glob(os.path.join(OUT, '*', '*', 'wide')):
    d = os.path.dirname(w)
    if os.path.exists(os.path.join(d, 'up')): continue
    for f in glob.glob(os.path.join(d, 'i*.png')):
        im = Image.open(f)
        if im.width < 1000:
            im.resize((im.width * 2, im.height * 2), Image.LANCZOS).save(f); n += 1
            t = f[:-4] + '.txt'
            if os.path.exists(t): os.remove(t)
    open(os.path.join(d, 'up'), 'w').write('ok')
print('키운 조각', n)
