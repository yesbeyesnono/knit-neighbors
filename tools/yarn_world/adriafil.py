# -*- coding: utf-8 -*-
"""이탈리아 Adriafil 공식몰(shop.adriafil.com — adriafil.com 의 '카탈로그'가 여기, WooCommerce)의 뜨개실 규격·사진·색 수집.
   목록: /product-sitemap.xml 의 /negozio/<분류>/…/<slug>/ (잡지·도안·바늘 분류는 뺌)
   상세: 이탈리아어 상품 페이지(robots.txt 가 /en/ 등 번역 주소를 막아 이탈리아어만) — 추가 정보 표 + 색 견본
   결과: resources/yarn_world/world/adriafil/yarns.json + img/
   실행: python tools/yarn_world/adriafil.py"""
import re, html, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _world import get, txt, num_g, num_m, save_jpg, color_file, out_dir, write, summary, Blocked
from _tr import fibers_any

KEY, BRAND, BASE = 'adriafil', 'Adriafil', 'https://shop.adriafil.com'
SITEMAP = BASE + '/product-sitemap.xml'
NOT_YARN = ('dritto-rovescio', 'scheda-maglie', 'ferri-e-uncinetti', 'modelli', 'accessori', 'kit')


def listing():
    s = get(SITEMAP)
    out = []
    for u in re.findall(r'<loc>(?:<!\[CDATA\[)?(https://shop\.adriafil\.com/negozio/[^<\]]+)', s):
        p = u.rstrip('/').split('/')[4:]
        if len(p) >= 2 and p[0] not in NOT_YARN and u not in [x[0] for x in out]:
            out.append((u, p[-1], '/'.join(p[:-1])))
    return out


def parse(u, slug, cat):
    s = get(u)
    h1 = re.search(r'<h1 class="product_title[^>]*>(.*?)</h1>', s, re.S)
    if not h1:
        return None, 'no product title'
    spec = {}
    sd = re.search(r'<div class="woocommerce-product-details__short-description">(.*?)</div>', s, re.S)
    short = txt(sd.group(1)) if sd else ''
    if sd:
        for k, v in re.findall(r'<strong>\s*([^<:]+):?\s*</strong>\s*:?\s*([^<]+)', sd.group(1)):
            if txt(k) and txt(v):
                spec[txt(k).rstrip(':').strip()] = txt(v)
    tb = re.search(r'<table class="woocommerce-product-attributes[^>]*>(.*?)</table>', s, re.S)
    if tb:
        for k, v in re.findall(r'<th[^>]*>(.*?)</th>\s*<td[^>]*>(.*?)</td>', tb.group(1), re.S):
            if txt(k) and txt(k) != 'Colore':
                spec[txt(k)] = txt(v)
    colors, seen = [], set()
    for val, title, img in re.findall(
            r'class="select-option swatch-wrapper"[^>]*data-value="([^"]*)"[^>]*>\s*<a[^>]*title="([^"]*)"[^>]*>\s*<img[^>]*?src="([^"]+)"', s, re.S):
        if val in seen:
            continue
        seen.add(val)
        t = html.unescape(title).strip()
        m = re.match(r'^(\S*\d\S*)\s+(.*)$', t)
        no, nm = (m.group(1), m.group(2)) if m else ('', t)
        full = re.sub(r'-\d+x\d+(\.[a-z]+)$', r'\1', img)
        colors.append({'no': no, 'name': nm, 'label': t, 'img': full, 'img_thumb': img, 'img_file': None})
    if not colors and not spec.get('Peso'):
        return None, 'no colours / weight (not a yarn page)'
    dm = re.search(r'id="tab-description"[^>]*>(.*?)</div>', s, re.S)
    desc = txt(dm.group(1)) if dm else ''
    og = re.search(r'<meta property="og:image" content="([^"]+)"', s)
    price = re.search(r'<p class="price">(.*?)</p>', s, re.S)
    comp = spec.get('Composizione')
    ferri = spec.get('Ferri')
    return {
        'country': 'IT', 'brand': BRAND, 'slug': slug, 'name': txt(h1.group(1)), 'source_url': u,
        'lead': short[:200], 'desc': desc[:900],
        'spec_raw': spec,
        'ball_g': num_g(spec.get('Peso')), 'ball_m': num_m(spec.get('Dimensioni')),
        'fibers': fibers_any(comp), 'fibers_raw': comp,
        'needle_knit': ferri, 'needle_crochet': spec.get('Uncinetto'), 'gauge': spec.get('Campione'),
        'weight_class_raw': (re.search(r'\(([^)]*)\)', ferri).group(1) if ferri and '(' in ferri else None),
        'price_raw': txt(price.group(1)) if price else None, 'origin_raw': None,
        'discontinued': False, 'category': cat,
        'img_main': html.unescape(og.group(1)) if og and not og.group(1).endswith('.svg') else None, 'img_main_file': None, 'colors': colors,
    }, None


def main():
    d = out_dir(KEY)
    notes, out = [], []
    try:
        lst = listing()
        print(BRAND, 'listed', len(lst), flush=True)
        for i, (u, sl, cat) in enumerate(lst):
            y, why = parse(u, sl, cat)
            if not y:
                notes.append('skipped %s (%s)' % (sl, why)); continue
            y['img_main_file'], _ = save_jpg(y['img_main'], d, '%s_main.jpg' % sl)
            used = set()
            for c in y['colors']:
                c['img_file'], _ = save_jpg([c['img'], c.pop('img_thumb', None)], d, color_file(sl, c['no'], c['name'], used))
            if not y['img_main_file'] and y['colors']:      # og:image 가 로고뿐인 페이지 — 첫 색 사진을 대표로
                y['img_main'] = y['colors'][0]['img']
                y['img_main_file'], _ = save_jpg(y['img_main'], d, '%s_main.jpg' % sl)
            out.append(y)
            write(d, out)
            print('  %d/%d %s | %s g %s m | %s | %d colours' % (i + 1, len(lst), y['name'], y['ball_g'], y['ball_m'], y['fibers'], len(y['colors'])), flush=True)
    except Blocked as e:
        notes.append('STOPPED (blocked): %s' % e)
    write(d, out)
    summary(KEY, d, out, notes)


if __name__ == '__main__':
    main()
