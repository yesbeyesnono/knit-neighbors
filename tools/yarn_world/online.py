# -*- coding: utf-8 -*-
"""독일 ONline Garne(ONline-Klaus-Koch) 공식 쇼핑몰(shop.online-garne.de)의 뜨개실 규격·사진·색 수집.
   목록: 사이트맵의 '/linie-…' 상품 주소(도안 'strickanleitung-…' 제외)
   상세: 상품 페이지(Zusammensetzung · Lauflänge · Nadelstärke · 색 고르기 — 색은 번호만 있고 이름은 없음)
   결과: resources/yarn_world/world/online/yarns.json + img/
   실행: python tools/yarn_world/online.py"""
import re, html, gzip, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _world import get, fetch, txt, fibers, num_g, num_m, save_jpg, color_file, out_dir, write, summary, Blocked

KEY, BASE = 'online', 'https://shop.online-garne.de'


def candidates():
    s = get(BASE + '/sitemap_index.xml')
    urls = []
    for sm in re.findall(r'<loc>\s*([^<\s]+)', s):
        code, b = fetch(sm)
        if code in ('403', '429'): raise Blocked(sm + ' -> ' + code)
        try: x = gzip.decompress(b).decode('utf-8', 'ignore')
        except Exception: x = b.decode('utf-8', 'ignore')
        urls += [u for u in re.findall(r'<loc>\s*([^<\s]+)', x) if re.match(re.escape(BASE) + r'/linie-[^/]+$', u)]
    return sorted(set(urls))


def parse(u):
    s = get(u)
    if not s: return None, 'no page'
    sl = u.rstrip('/').split('/')[-1]
    spec = {}
    for k, v in re.findall(r'<strong class="entry--label">(.*?)</strong>(.*?)</li>', s, re.S):
        k = txt(k).rstrip(':').strip()
        if k and txt(v): spec[k] = txt(v)
    for k, v in re.findall(r'product--properties-label[^>]*>(.*?)</td>\s*<td class="product--properties-value">(.*?)</td>', s, re.S):
        k = txt(k).rstrip(':').strip()
        if k and txt(v): spec.setdefault('Eigenschaft ' + k, txt(v))
    if 'Lauflänge' not in spec and 'Zusammensetzung' not in spec:
        return None, 'no yarn spec'
    h1 = re.search(r'<h1 class="product--title"[^>]*>(.*?)</h1>', s, re.S)
    name = txt(h1.group(1)) if h1 else sl
    colors, seen = [], set()
    for no, blk in re.findall(r'<div class="variant--option[^"]*">\s*<b>(.*?)</b>(.*?)</div>', s, re.S):
        no = txt(no)
        if no in seen: continue
        seen.add(no)
        ims = re.findall(r'(https://[^\s",]+)', (re.search(r'srcset="([^"]+)"', blk) or ['', ''])[1])
        big = [x for x in ims if '@2x' in x]
        colors.append({'no': no, 'name': '', 'img': (big or ims or [None])[0], 'img_small': ims[0] if ims else None, 'img_file': None})
    gal = re.findall(r'data-img-large="([^"]+)"[^>]*data-alt="([^"]*)"', s)
    # 실 타래 전체 사진(색 번호가 붙지 않은 것)을 대표 사진으로, 없으면 첫 사진
    main = next((a for a, alt in gal if 'Farbe' not in alt), gal[0][0] if gal else None)
    pr = re.search(r'<span class="price--content content--default">(.*?)</span>', s, re.S)
    unit = re.search(r"<div class='product--price price--unit'>(.*?)</div>", s, re.S)
    d = re.search(r'<div class="product--description"[^>]*>(.*?)</div>', s, re.S)
    bc = [txt(x) for x in re.findall(r'class="breadcrumb--title"[^>]*>(.*?)</', s, re.S)]
    lauf = spec.get('Lauflänge', '')
    return {
        'country': 'DE', 'brand': 'ONline', 'slug': sl, 'name': name, 'source_url': u,
        'lead': txt(d.group(1))[:200] if d else '', 'desc': txt(d.group(1))[:700] if d else '',
        'spec_raw': spec,
        'ball_g': num_g(lauf), 'ball_m': num_m(lauf),
        'fibers': fibers(re.sub(r'\([^)]*\)', '', spec.get('Zusammensetzung', ''))), 'fibers_raw': spec.get('Zusammensetzung'),
        'needle_knit': spec.get('Nadelstärke'), 'needle_crochet': None,
        'gauge': spec.get('Maschenprobe'), 'weight_class_raw': None,
        'price_raw': ' | '.join(x for x in [txt(pr.group(1)) if pr else '', txt(unit.group(1)) if unit else ''] if x) or None,
        'origin_raw': None, 'discontinued': any('SALE' in b for b in bc), 'category_raw': ' > '.join(bc) or None,
        'img_main': main, 'img_main_file': None, 'colors': colors,
    }, None


def main():
    d = out_dir(KEY)
    notes, out = [], []
    try:
        urls = candidates()
        print('ONline candidates', len(urls), flush=True)
        for i, u in enumerate(urls):
            y, why = parse(u)
            if not y:
                notes.append('skip %s: %s' % (u, why)); continue
            sl = re.sub(r'[^0-9a-z\-]', '-', y['slug'].lower())
            y['img_main_file'], _ = save_jpg(y['img_main'], d, sl + '_main.jpg')
            used = set()
            for c in y['colors']:
                c['img_file'], _ = save_jpg([c['img'], c['img_small']], d, color_file(sl, c['no'], c['name'], used))
            out.append(y)
            if i % 10 == 0:
                print('  ', i, y['name'], y['ball_g'], y['ball_m'], len(y['colors']), flush=True)
                write(d, out)
    except Blocked as e:
        notes.append('BLOCKED: %s' % e)
    write(d, out)
    summary(KEY, d, out, notes)


if __name__ == '__main__': main()
