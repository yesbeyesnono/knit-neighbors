# -*- coding: utf-8 -*-
"""덴마크 Filcolana 공식 사이트(filcolana.dk)의 뜨개실 규격·사진·색 수집.
   목록: /garn.html 의 실 메뉴 → 실 페이지(/yarns/<x>.html)의 규격 표(key-val-grid) → 색 페이지(…/farver.html)
   robots.txt 의 Disallow(/*? · /catalog/ 등)에 걸리는 주소는 쓰지 않는다.
   결과: resources/yarn_world/world/filcolana/yarns.json + img/
   실행: python tools/yarn_world/filcolana.py"""
import re, html, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _world import get, txt, num_g, num_m, save_jpg, color_file, out_dir, write, summary, fix_url, Blocked

KEY, BRAND, BASE = 'filcolana', 'Filcolana', 'https://filcolana.dk'
LIST_URL = BASE + '/garn.html'


def fibers_da(s):
    out = {}
    for p, n in re.findall(r'(\d+(?:[.,]\d+)?)\s*%\s*([^%\d,]+?)(?=\s*(?:,|&|\(|\bog\b|\band\b|\d|$))', txt(s)):
        n = n.strip(' -:().')
        if n:
            out[n] = float(p.replace(',', '.')) if re.search(r'[.,]', p) else int(p)
    return out


def parse(u):
    s = get(u)
    if not s:
        return None
    slug = u.rsplit('/', 1)[1][:-5]
    h1 = re.search(r'<h1[^>]*>(.*?)</h1>', s, re.S)
    name = txt(h1.group(1)) if h1 else slug
    spec = {}
    for k, v in re.findall(r'<b class="key"[^>]*>(.*?)</b>\s*<span class="val"[^>]*>(.*?)</span>', s, re.S):
        spec[txt(k)] = txt(v)
    dm = re.search(r'<div class="category-description">(.*?)<ul class="key-val-grid"', s, re.S)
    desc = txt(dm.group(1)) if dm else ''
    lead = desc.split('. ')[0] + '.' if desc else ''
    lm = spec.get('Løbelængde') or ''
    g = num_g(lm) or num_g(spec.get('Oplægning'))
    cm = re.search(r'href="(https://filcolana\.dk/yarns/%s/farver\.html)"' % re.escape(slug), s)
    im = re.search(r'<img src="(/media/catalog/category/[^"]+)"', s)
    y = {
        'country': 'DK', 'brand': BRAND, 'slug': slug, 'name': name, 'source_url': u,
        'lead': lead, 'desc': desc[:700], 'spec_raw': spec,
        'ball_g': g, 'ball_m': num_m(lm),
        'fibers': fibers_da(spec.get('Fiber') or spec.get('Fibre')), 'fibers_raw': spec.get('Fiber') or spec.get('Fibre'),
        'needle_knit': spec.get('Pinde'), 'needle_crochet': None, 'gauge': spec.get('Strikkefasthed'),
        'weight_class_raw': None, 'price_raw': None, 'origin_raw': spec.get('Spundet i'),
        'discontinued': False,
        'img_main': fix_url(im.group(1), BASE) if im else None, 'img_main_file': None,
        'colors_url': cm.group(1) if cm else None, 'colors': [],
    }
    if cm:
        c = get(cm.group(1))
        for it in re.split(r'<li class="item product product-item">', c)[1:]:
            a = re.search(r'class="product-item-link"\s+href="([^"]+)"\s*>(.*?)</a>', it, re.S)
            if not a:
                continue
            full = txt(a.group(2))
            cname = full.split(' - ', 1)[1].strip() if ' - ' in full else full
            is_new = bool(re.match(r'^NEW\s*-\s*', cname))
            cname = re.sub(r'^NEW\s*-\s*', '', cname)
            kv = dict((txt(k), txt(v)) for k, v in re.findall(r'class="key">\s*(.*?)\s*</span>\s*<span>(.*?)</span>', it, re.S))
            img = re.search(r'<img class="product-image-photo"\s+src="([^"]+)"', it)
            img = img.group(1) if img and '/placeholder/' not in img.group(1) else None
            c = {'no': kv.get('Farve', ''), 'name': cname, 'url': a.group(1), 'img': img, 'img_file': None}
            if is_new:
                c['new'] = True
            y['colors'].append(c)
    return y


def main():
    d = out_dir(KEY)
    notes, out = [], []
    try:
        s = get(LIST_URL)
        urls = sorted(set(re.findall(r'href="(https://filcolana\.dk/(?:yarns|garn)/[^"/]+?\.html)"', s)))
        print(BRAND, 'list', len(urls), flush=True)
        for u in urls:
            y = parse(u)
            if not y or not y['spec_raw']:
                notes.append('skipped %s (no spec table)' % u); continue
            y['img_main_file'], _ = save_jpg(y['img_main'], d, '%s_main.jpg' % y['slug'])
            used = set()
            for c in y['colors']:
                fn = color_file(y['slug'], c['no'], c['name'], used)
                if c['img']:
                    c['img_file'], _ = save_jpg(c['img'], d, fn)
            noimg = sum(1 for c in y['colors'] if not c['img'])
            if noimg:
                notes.append('%s: %d colours have only a placeholder picture on the site' % (y['slug'], noimg))
            out.append(y)
            write(d, out)
            print('  %s | %s g %s m | %d colours' % (y['name'], y['ball_g'], y['ball_m'], len(y['colors'])), flush=True)
    except Blocked as e:
        notes.append('STOPPED (blocked): %s' % e)
    write(d, out)
    summary(KEY, d, out, notes)


if __name__ == '__main__':
    main()
