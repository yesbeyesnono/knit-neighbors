# -*- coding: utf-8 -*-
"""미국 Berroco 공식 사이트(berroco.com)의 실 규격·사진·색 견본 수집 — Berroco 실(/yarns/…)만 — Amano 페이지는 규격이 없는 소개 화면이라 건너뜀
   (같은 사이트의 Lang · West Yorkshire Spinners · Lopi · Wooladdicts 는 남의 브랜드라 읽지 않음).
   결과: resources/yarn_world/world/berroco/yarns.json + img/ (저장소에 올리지 않음)
   실행: python tools/yarn_world/berroco.py [noimg]   — 다시 돌리면 받은 것은 건너뜀
   robots.txt: Crawl-delay 10 → 페이지는 10초에 한 번. 사진은 BigCommerce CDN(다른 호스트)."""
import re, os, json, sys, html
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _lys import *

KEY, BASE, DELAY = 'berroco', 'https://berroco.com', 10


def parse(path, s):
    spec = {}
    for k, v in re.findall(r'<span class="info-name">(.*?)</span>\s*<span class="info-value">(.*?)</span>', s, re.S):
        k = txt(k).rstrip(':')
        if k and k not in spec: spec[k] = txt(v)
    if not spec: return {'skip': 'no yarn spec'}
    name = txt((re.search(r'<h1 class="product-details-title">(.*?)</h1>', s, re.S) or ['', ''])[1])
    # 옛 페이지는 표기가 다르다: 'Ball:' = 'Length:, 159 yds / 145 m' · 'Needle Size'
    wt = spec.get('Ball Weight') or next((v for k, v in spec.items() if re.search(r'weight', k, re.I) and k != 'Yarn Weight' and re.search(r'\d\s*(?:oz|g)\b', v)), None)
    ln = spec.get('Ball Length') or next((v for k, v in spec.items() if re.search(r'length|^ball$|yardage', k, re.I) and re.search(r'\d\s*(?:yds?|yards?|m)\b', v)), None)
    g, _, c1 = putup(wt); _, m, c2 = putup(ln)
    if c1 or c2: spec['_note'] = 'converted from oz/yd'
    desc = txt((re.search(r'<div class="product-details-description[^"]*"[^>]*>(.*?)</div>', s, re.S) or ['', ''])[1])
    main = re.search(r'(https://cdn11\.bigcommerce\.com/[^"\s]+/images/stencil/)1280w(/products/[^"\s]+)', s)
    og = re.search(r'<meta property="og:image" content="([^"]+)"', s)
    colors = []
    for lab, img, cn, no in re.findall(
            r'data-swatch-value="([^"]*)".*?background-image:\s*url\(\'([^\']+)\'\).*?<span class="swatch-name">(.*?)</span>\s*<span class="swatch-number">(.*?)</span>', s, re.S):
        colors.append({'no': txt(no) or None, 'name': txt(cn) or html.unescape(lab), 'img': img.split('?')[0], 'img_file': None})
    gk = [spec[k] for k in spec if k.startswith('Knitting Gauge') or k == 'Gauge']
    gc = spec.get('Crochet Gauge')
    on = lambda t, w: (re.search(r'on size (.+?) ' + w, t or '') or [None, None])[1]
    slug = path.strip('/').split('/')[-1]
    return {
        'country': 'US', 'brand': 'Amano' if slug.startswith('amano-') else 'Berroco', 'slug': slug, 'name': name, 'source_url': BASE + path,
        'lead': (re.split(r'(?<=[.!?])\s', desc) or [''])[0][:300], 'desc': desc[:800],
        'spec_raw': spec, 'ball_g': g, 'ball_m': m,
        'fibers': fibers_pct(spec.get('Yarn Fiber Info')), 'fibers_raw': spec.get('Yarn Fiber Info'),
        'needle_knit': (on(gk[0], 'needles') if gk else None) or spec.get('Needle Size'), 'needle_crochet': on(gc, 'hook') or spec.get('Hook Size'),
        'gauge': {'knit': gk, 'crochet': gc} if (gk or gc) else None,
        'weight_class_raw': spec.get('Yarn Weight'), 'price_raw': None, 'origin_raw': spec.get('Made In'),
        'img_main': (main.group(1) + '1280w' + main.group(2)) if main else (og.group(1) if og else None), 'img_main_file': None,
        'colors': colors,
    }


def main():
    d, cd = setup(KEY)
    noimg = 'noimg' in sys.argv
    out = []
    try:
        sm = cached(cd, '_sitemap_products.xml', BASE + '/xmlsitemap.php?type=products&page=1', DELAY)
        paths = sorted(set(p for p in re.findall(r'<loc>https://berroco\.com(/[^<]+)</loc>', sm) if p.startswith('/yarns/') or p.startswith('/amano-')))
        # 지금 파는 실 목록(/yarn/?page=N) — 여기 없는 것은 current=False 로만 적는다(사이트가 '단종'이라고 적지는 않음)
        cur, pg = set(), 1
        while pg <= 30:
            s = cached(cd, '_cat_%d.html' % pg, BASE + '/yarn/?page=%d' % pg, DELAY)
            new = set(re.findall(r'href="https://berroco\.com(/(?:yarns/[a-z0-9\-]+|amano-[a-z0-9\-]+)/)"', s)) - cur
            if not new: break
            cur |= new; pg += 1
        print('sitemap yarn pages', len(paths), 'current listing', len(cur), flush=True)
        for i, p in enumerate(paths):
            s = cached(cd, safe(p) + '.html', BASE + p, DELAY)
            if not s: print('  no page', p, flush=True); continue
            y = parse(p, s)
            if y.get('skip'): print('  skip', p, y['skip'], flush=True); continue
            y['in_current_listing'] = p in cur
            if not noimg:
                y['img_main_file'] = save_jpg(y['img_main'], d, y['slug'] + '_main.jpg')
                color_files(y, d, y['slug'])
            out.append(y)
            if i % 10 == 0: print(i, len(paths), y['name'], y['ball_g'], y['ball_m'], len(y['colors']), flush=True)
    except Blocked as e:
        print('BLOCKED — stopping:', e, flush=True)
    finish(KEY, out, d)


if __name__ == '__main__': main()
