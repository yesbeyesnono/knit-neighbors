# -*- coding: utf-8 -*-
"""미국 Plymouth Yarn 공식 사이트(plymouthyarn.com)의 실 규격·사진·색 견본 수집.
   결과: resources/yarn_world/world/plymouth/yarns.json + img/ (저장소에 올리지 않음)
   실행: python tools/yarn_world/plymouth.py [noimg]   — 다시 돌리면 받은 것은 건너뜀
   robots.txt: Crawl-delay 30 → 페이지는 30초에 한 번, 사진 파일은 1초에 한 번."""
import re, os, json, sys, html
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _lys import *

KEY, BASE, DELAY, IMG_DELAY = 'plymouth', 'https://www.plymouthyarn.com', 30, 1.0


def common_prefix(names):
    """색 줄 제목('ENCORE 10-100g BABY PINK')에서 모든 색에 같은 앞머리 낱말들."""
    if len(names) < 2: return 0
    sp = [n.split(' ') for n in names]
    k = 0
    while all(len(x) > k + 1 for x in sp) and len(set(x[k] for x in sp)) == 1: k += 1
    return k


def parse(path, s):
    h1 = txt((re.search(r'<h1[^>]*id="page-title"[^>]*>(.*?)</h1>', s, re.S) or ['', ''])[1])
    spec = {}
    for k, v in re.findall(r'<div class="field-label">(.*?)</div>\s*<div class="field-items">(.*?)</div>\s*</div>\s*</div>', s, re.S):
        vals = [txt(x) for x in re.findall(r'<div class="field-item[^"]*">(.*?)(?=</div>|$)', v + '</div>', re.S)]
        k = txt(k).rstrip(':').strip()
        if k and k not in spec: spec[k] = ', '.join(x for x in vals if x) or txt(v)
    if not (spec.get('Contents') or spec.get('Yardage') or spec.get('Put Up')): return {'skip': 'no yarn spec'}
    g, _, c1 = putup(spec.get('Put Up'))
    m, c2 = None, False
    yd = spec.get('Yardage') or ''
    if not re.search(r'\d\s*(?:-|to)\s*\d', yd): _, m, c2 = putup(yd)   # 범위로 적힌 길이는 읽지 않는다
    if c1 or c2: spec['_note'] = 'converted from oz/yd'
    desc = txt((re.search(r'field-name-field-yarn-description.*?<div class="field-item even">(.*?)</div>', s, re.S) or ['', ''])[1])
    full = re.search(r'<a href="([^"]+)" rel="lightbox">Click Here To Enlarge Image', s)
    zoom = re.search(r'field-name-field-yarn-image.*?<a href="([^"]+)"', s, re.S)
    raw = []
    for blk in re.findall(r'<td\s+class="col-\d[^"]*">(.*?)</td>', s, re.S):
        im = re.search(r"<img[^>]+src=['\"]([^'\"]+/color-cards/[^'\"]+)['\"]", blk)
        no = re.search(r'views-field-field-color-code">\s*<div class="field-content">(.*?)</div>', blk, re.S)
        ti = re.search(r'views-field-title">\s*<span class="field-content">(.*?)</span>', blk, re.S)
        if not (no or ti): continue
        raw.append((txt(no.group(1)) if no else None, txt(ti.group(1)) if ti else None, html.unescape(im.group(1)) if im else None))
    k = common_prefix([t for _, t, _ in raw if t])
    colors = [{'no': no or None, 'name': re.sub(r'^\d+\s*[-xX]\s*\d+\s*(?:g|gr|gm|oz)\w*\s+(?=\S)', '', ' '.join(t.split(' ')[k:])) if t else None, 'title_raw': t, 'img': im, 'img_file': None} for no, t, im in raw]
    cont = spec.get('Contents') or ''
    ga = spec.get('Gauge')
    return {
        'country': 'US', 'brand': 'Plymouth Yarn', 'slug': path.split('/')[-1], 'name': h1, 'source_url': BASE + path,
        'lead': (re.split(r'(?<=[.!?])\s', desc) or [''])[0][:300], 'desc': desc[:800],
        'spec_raw': spec, 'ball_g': g, 'ball_m': m,
        'fibers': fibers_pct(re.split(r'\s*/\s*(?=Machine|Hand|Dry|Do |Wash|Gentle|Lay|Cool|Cold)', cont, flags=re.I)[0]), 'fibers_raw': cont or None,
        'needle_knit': (re.search(r'/\s*(US\s*[\d./\- ]+|[\d.]+\s*mm)', ga or '') or [None, None])[1], 'needle_crochet': None,
        'gauge': ga, 'weight_class_raw': spec.get('Weight(s)'), 'price_raw': None, 'origin_raw': spec.get('Made In') or spec.get('Origin'),
        'limited_quantities': bool(re.search(r'limited quantit', h1, re.I)),
        'collection_raw': spec.get('Collection/Brand'),
        'img_main': html.unescape((full or zoom).group(1)) if (full or zoom) else None, 'img_main_file': None,
        'colors': colors,
    }


def main():
    d, cd = setup(KEY)
    noimg = 'noimg' in sys.argv
    out = []
    try:
        paths, pg = [], 0
        while pg < 40:
            s = cached(cd, '_list_%d.html' % pg, BASE + '/yarns' + ('?page=%d' % pg if pg else ''), DELAY)
            new = [p for p in dict.fromkeys(re.findall(r'href="(/yarn/[^"#?]+)"', s)) if p not in paths]
            if not new: break
            paths += new; pg += 1
        print('list pages', pg, 'yarns', len(paths), flush=True)
        for i, p in enumerate(paths):
            s = cached(cd, safe(p) + '.html', BASE + p, DELAY)
            if not s: print('  no page', p, flush=True); continue
            y = parse(p, s)
            if y.get('skip'): print('  skip', p, y['skip'], flush=True); continue
            if not noimg:
                y['img_main_file'] = save_jpg(y['img_main'], d, y['slug'][:80] + '_main.jpg', IMG_DELAY)
                color_files(y, d, y['slug'][:80], IMG_DELAY)
            out.append(y)
            if i % 10 == 0: print(i, len(paths), y['name'], y['ball_g'], y['ball_m'], len(y['colors']), flush=True)
            if i % 20 == 0: finish(KEY, out, d)
    except Blocked as e:
        print('BLOCKED — stopping:', e, flush=True)
    finish(KEY, out, d)


if __name__ == '__main__': main()
