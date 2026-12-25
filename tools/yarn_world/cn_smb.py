# -*- coding: utf-8 -*-
"""SMB yarn(上海 Shanghai Shingmore Bridge Imports & Exports) 공식 사이트 smbyarn.com 의 실 카탈로그(B2B).
   robots.txt: 회원·검색·필터 주소만 금지. sitemap.xml 의 상품 화면만 읽는다.
   규격은 상품 이름에 적힌 길이/무게뿐(혼용률 표 없음 · 색 이름 없음) → fibers·colors 는 비움.
   결과: resources/yarn_world/cn/smb/yarns.json + img/
   실행: python tools/yarn_world/cn_smb.py"""
import re, html, sys, os, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _cn_extra import *

KEY = 'smb'
BASE = 'https://www.smbyarn.com'


def main():
    d = out_dir(KEY)
    done = load_done(d)
    sm = get(BASE + '/sitemap.xml'); time.sleep(1)
    urls = [html.unescape(u) for u in re.findall(r'<loc>([^<]+)</loc>', sm) if u.rstrip('/') != BASE]
    print('sitemap urls', len(urls), flush=True)
    out, notes = [], []
    try:
        for u in urls:
            s = get(u); time.sleep(1)
            m = re.search(r'(?is)<div class="product-name"[^>]*>\s*<h1[^>]*>(.*?)</h1>', s)
            if not m: continue                         # 분류 화면
            name = txt(m.group(1))
            if 'yarn' not in name.lower() and 'fiber' not in name.lower():
                notes.append('not yarn: ' + name); continue
            mo = re.search(r'Model No:\s*([^<]+)<', s)
            slug = slugify(mo.group(1)) if mo and slugify(mo.group(1)) else slugify(name)[:60]
            if slug in done and done[slug].get('img_main_file'):
                out.append(done[slug]); continue
            y = record('SMB', slug, name, u)
            y['spec_raw'] = {'title': name}
            if mo: y['spec_raw']['Model No'] = mo.group(1).strip()
            for k in ('minimum order', 'Country of Origin'):
                mm = re.search(r'(?is)%s\s*:\s*</[^>]+>\s*(?:<[^>]+>\s*)*([^<]+)' % k, s)
                if mm and txt(mm.group(1)): y['spec_raw'][k] = txt(mm.group(1))
            t = nk(name)
            gs = set(re.findall(r'(?<![\d.])(\d+(?:\.\d+)?)\s*(?:g|grams?)(?![a-z])', t, re.I))
            ms = set(re.findall(r'(?<![\d.])(\d+(?:\.\d+)?)\s*(?:meters?|metres?|m)(?![a-z])', t, re.I))
            if len(gs) == 1:
                g = float(gs.pop()); y['ball_g'] = g if 5 <= g <= 1000 else None
            if len(ms) == 1:
                mt = float(ms.pop()); y['ball_m'] = mt if 5 <= mt <= 3000 else None
            fr = re.search(r'\d+\s*%[^/]*', t)
            if fr:
                f = {k.split()[0]: v for k, v in fibers(fr.group(0)).items()}      # 'Wool Iceland Yarn' → 'Wool' (이름 꼬리는 섬유 이름이 아님)
                y['fibers_raw'] = fr.group(0).strip()
                y['fibers'] = f if f and 99 <= sum(f.values()) <= 101 else {}
            k = s.find('carousel-content')
            im = re.search(r'<img src="(https://[^"?]+cdn\.site\.joinf\.com/[^"?]+\.(?:jpg|jpeg|png|webp))', s[k:] if k > 0 else '')
            if im:
                y['img_main_file'], _ = save_jpg([im.group(1) + '?imageMogr2/thumbnail/800x800', im.group(1)], d, slug + '_main.jpg')
            out.append(y)
            print(len(out), name[:70], y['ball_g'], y['ball_m'], flush=True)
            write(d, out)
    except Blocked as e:
        notes.append('BLOCKED: %s' % e)
    write(d, out)
    summary(KEY, d, out, notes)


if __name__ == '__main__':
    main()
