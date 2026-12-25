# -*- coding: utf-8 -*-
"""덴마크 Knitting for Olive 공식 사이트(knittingforolive.com, 영어 가게)의 뜨개실 규격·사진·색 수집.
   목록: /products.json (Shopify 공개 목록) — 이 가게는 색 하나가 상품 하나, 실 줄은 product_type 으로 묶인다.
   규격: 실 줄마다 상품 페이지 한 장의 'Product information' 표(table.yarn-info)
   결과: resources/yarn_world/world/kfo/yarns.json + img/
   실행: python tools/yarn_world/kfo.py"""
import re, html, json, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _world import get, txt, fibers, num_g, num_m, save_jpg, color_file, out_dir, write, summary, slugify, Blocked

KEY, BRAND, BASE = 'kfo', 'Knitting for Olive', 'https://knittingforolive.com'
LIST_URL = BASE + '/products.json?limit=250&page=%d'


def all_products():
    out, page = [], 1
    while True:
        s = get(LIST_URL % page)
        ps = json.loads(s).get('products', []) if s else []
        if not ps:
            break
        out += ps
        page += 1
    return out


def yarn_info(handle):
    u = '%s/products/%s' % (BASE, handle)
    s = get(u)
    m = re.search(r'<table class="yarn-info">(.*?)</table>', s, re.S)
    spec = {}
    if m:
        for row in re.findall(r'<tr[^>]*>(.*?)</tr>', m.group(1), re.S):
            cells = [txt(re.sub(r'<svg.*?</svg>', '', c, flags=re.S)) for c in re.findall(r'<td[^>]*>(.*?)</td>', row, re.S)]
            line = ' '.join(c for c in cells if c)
            if ':' in line:
                k, v = line.split(':', 1)
                spec[k.strip()] = v.strip()
    cur = re.search(r'property="(?:og|product):price:currency" content="([^"]+)"', s)
    amt = re.search(r'property="(?:og|product):price:amount" content="([^"]+)"', s)
    return u, spec, ('%s %s' % (amt.group(1), cur.group(1)) if cur and amt else None)


def main():
    d = out_dir(KEY)
    notes, out = [], []
    try:
        prods = all_products()
        groups = {}
        for p in prods:
            groups.setdefault(p.get('product_type') or '', []).append(p)
        print(BRAND, 'products', len(prods), 'types', len(groups), flush=True)
        for t, ps in groups.items():
            if not t:
                continue
            u, spec, price = yarn_info(ps[0]['handle'])
            if not spec.get('Length'):
                notes.append('type "%s" (%d products): no yarn table → not a yarn' % (t, len(ps))); continue
            line = ps[0]['title'].split(' - ')[0].strip()
            slug = slugify(line)
            body = txt(ps[0].get('body_html'))
            om = re.search(r'[^.]*\bproduced in\b[^.]*\.', body)
            length = spec.get('Length', '')
            y = {
                'country': 'DK', 'brand': BRAND, 'slug': slug, 'name': line, 'source_url': u,
                'lead': '', 'desc': '', 'spec_raw': spec,
                'ball_g': num_g(spec.get('Weight')), 'ball_m': num_m(length.split('|')[0]),
                'fibers': fibers(spec.get('Quality')), 'fibers_raw': spec.get('Quality'),
                'needle_knit': spec.get('Needle size'), 'needle_crochet': None, 'gauge': spec.get('Density'),
                'weight_class_raw': length.split('|', 1)[1].strip() if '|' in length else None,
                'price_raw': price, 'origin_raw': om.group(0).strip() if om else None, 'discontinued': False,
                'img_main': None, 'img_main_file': None, 'colors': [],
            }
            used = set()
            for p in ps:
                name = p['title'].split(' - ', 1)[1].strip() if ' - ' in p['title'] else p['title']
                img = p['images'][0]['src'] if p.get('images') else None
                c = {'no': '', 'name': name, 'url': '%s/products/%s' % (BASE, p['handle']),
                     'sku': (p['variants'][0].get('sku') if p.get('variants') else None),
                     'available': any(v.get('available') for v in p.get('variants', [])),
                     'img': img, 'img_file': None}
                if img:
                    c['img_file'], _ = save_jpg(img.split('?')[0] + '?width=800', d, color_file(slug, '', name, used))
                y['colors'].append(c)
            first = next((c for c in y['colors'] if c['img']), None)
            if first:
                y['img_main'] = first['img']
                y['img_main_file'], _ = save_jpg(first['img'].split('?')[0] + '?width=800', d, '%s_main.jpg' % slug)
            out.append(y)
            write(d, out)
            print('  %s | %s g %s m | %d colours' % (line, y['ball_g'], y['ball_m'], len(y['colors'])), flush=True)
    except Blocked as e:
        notes.append('STOPPED (blocked): %s' % e)
    write(d, out)
    summary(KEY, d, out, notes)


if __name__ == '__main__':
    main()
