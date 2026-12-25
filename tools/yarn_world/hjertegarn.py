# -*- coding: utf-8 -*-
"""덴마크 Hjertegarn 공식 사이트(hjertegarn.dk)의 뜨개실 규격·사진·색 수집.
   목록: 첫 화면 메뉴 'Garn Kvaliteter' 아래 실 줄(분류 한 개 = 실 한 줄, 색 하나 = 상품 하나)
   규격: 분류 페이지 머리의 설명 글(혼용률 · Vægt · Pinde · Strikkefasthed · Løbelængde · Vask)
   색: 사이트 화면이 쓰는 상품 목록(/json/products?field=categoryId&id=<분류>)
   robots.txt: /framework/* · /actions/* 만 막음 — 쓰지 않는다.
   결과: resources/yarn_world/world/hjertegarn/yarns.json + img/
   실행: python tools/yarn_world/hjertegarn.py"""
import re, json, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _world import get, txt, num_g, num_m, save_jpg, color_file, out_dir, write, summary, Blocked

KEY, BRAND, BASE = 'hjertegarn', 'Hjertegarn', 'https://hjertegarn.dk'
API = BASE + '/json/products?field=categoryId&id=%s&page=%d&limit=200'


def menu_leaves(s):
    """'Garn Kvaliteter' 메뉴 아래의 맨 끝 항목(실 줄)들."""
    i = s.find('href="/shop/99-garn-kvaliteter/"')
    if i < 0:
        return []
    out, depth, group = [], 0, ''
    for m in re.finditer(r'<ul\b|</ul>|<a class="menu__item-link" href="(/shop/(\d+)-[^"]*)">(.*?)</a>', s[i + 10:], re.S):
        t = m.group(0)
        if t.startswith('<ul'):
            depth += 1
        elif t == '</ul>':
            depth -= 1
            if depth <= 0:
                break
        elif depth == 1:
            group = txt(m.group(3))
        elif depth >= 2:
            out.append((m.group(1), m.group(2), txt(m.group(3)), group))
    return out


def fibers_da(s):
    out = {}
    for p, n in re.findall(r'(\d+(?:[.,]\d+)?)\s*%\s*([^\d%]+?)(?=\s*(?:\d+(?:[.,]\d+)?\s*%|,|\bog\b|$))', s or ''):
        n = n.strip(' -:,.')
        if n:
            out[n] = float(p.replace(',', '.')) if re.search(r'[.,]', p) else int(p)
    return out


def parse(href, cid, menu_name, group):
    u = BASE + href
    s = get(u, enc='cp1252')
    if not s:
        return None, 'page not found'
    h1 = re.search(r'<h1 class="category-headline">(.*?)</h1>', s, re.S)
    dm = re.search(r'<div class="category-description[^"]*">(.*?)<div class="modules angular-productlist">', s, re.S)
    dhtml = dm.group(1) if dm else ''
    lines = [txt(x) for x in re.split(r'</p>|<br\s*/?>|</div>|</li>|</h\d>', dhtml)]
    lines = [re.sub(r'^Se Opskrifter\s*', '', x).strip() for x in lines]
    lines = [x for x in lines if x]
    spec, fibs, free = {}, [], []
    KEYS = r'(Vægt|Pinde|Strikkefasthed|Løbelængde|Vask|Hæklenål)'
    for ln in lines:
        kv = re.findall(KEYS + r'\s*[.:]?\s*(.*?)(?=\s*' + KEYS + r'\s*[.:]?\s|$)', ln, re.I)
        if kv and re.match(r'^\s*' + KEYS, ln, re.I):
            for m in kv:
                if m[1].strip():
                    spec.setdefault(m[0].capitalize(), m[1].strip())
        elif re.match(r'^\d+(?:[.,]\d+)?\s*%', ln):
            fibs.append(ln)
        else:
            free.append(ln)
    fib = ', '.join(fibs) or next((x for x in free if re.search(r'\d\s*%', x)), None)
    if fib: spec['(fiber line)'] = fib
    img = re.search(r'<img[^>]+src="([^"]+)"', dhtml)
    colors = []
    page = 1
    while page <= 10:
        j = get(API % (cid, page))
        try:
            d = json.loads(j) if j else {}
        except Exception:
            d = {}
        ps = d.get('products') or []
        for p in ps:
            title = re.sub(r'\s+', ' ', p.get('Title') or '').strip()
            m = re.search(r'\b(?:fv|farve|col|nr)\.?\s*([0-9][0-9A-Za-z\-/]*)\s*(.*)$', title, re.I)
            item = str(p.get('ItemNumber') or '')
            thumb = (p.get('Images') or [None])[0]
            full = re.sub(r'/_thumbs/(.+?)\.w\d+\.h\d+\.crop(\.\w+)$', r'/\1\2', thumb) if thumb else None
            c = {'no': m.group(1) if m else item, 'name': (m.group(2).strip(' -') if m else ''), 'title': title, 'sku': item,
                 'url': BASE + p['Handle'] if p.get('Handle') else None,
                 'img': BASE + full if full else None, 'img_thumb': BASE + thumb if thumb else None, 'img_file': None}
            if p.get('Soldout'):
                c['soldout'] = True
            colors.append(c)
        if len(colors) >= int(d.get('amount') or 0) or not ps:
            break
        page += 1
    price = None
    return {
        'country': 'DK', 'brand': BRAND, 'slug': href.strip('/').split('/')[-1], 'name': txt(h1.group(1)) if h1 else menu_name, 'source_url': u,
        'lead': ' '.join(free)[:300], 'desc': ' '.join(free)[:700], 'spec_raw': spec,
        'ball_g': num_g(spec.get('Vægt')), 'ball_m': num_m(spec.get('Løbelængde')),
        'fibers': fibers_da(fib), 'fibers_raw': fib,
        'needle_knit': spec.get('Pinde'), 'needle_crochet': spec.get('Hæklenål'), 'gauge': spec.get('Strikkefasthed'),
        'weight_class_raw': None, 'price_raw': price, 'origin_raw': None, 'discontinued': False,
        'menu_group': group,
        'img_main': img.group(1) if img else None, 'img_main_file': None, 'colors': colors,
    }, None


def main():
    d = out_dir(KEY)
    notes, out = [], []
    try:
        leaves = menu_leaves(get(BASE + '/', enc='cp1252'))
        print(BRAND, 'list', len(leaves), flush=True)
        for i, (href, cid, nm, group) in enumerate(leaves):
            y, why = parse(href, cid, nm, group)
            if not y:
                notes.append('skipped %s (%s)' % (href, why)); continue
            if not y['colors'] and not y['spec_raw']:
                notes.append('skipped %s (no spec text and no products)' % href); continue
            y['img_main_file'], _ = save_jpg(y['img_main'], d, '%s_main.jpg' % y['slug'])
            used = set()
            for c in y['colors']:
                c['img_file'], _ = save_jpg([c['img'], c['img_thumb']], d, color_file(y['slug'], c['no'], c['name'], used))
            out.append(y)
            write(d, out)
            print('  %d/%d %s | %s g %s m | %d colours' % (i + 1, len(leaves), y['name'], y['ball_g'], y['ball_m'], len(y['colors'])), flush=True)
    except Blocked as e:
        notes.append('STOPPED (blocked): %s' % e)
    write(d, out)
    summary(KEY, d, out, notes)


if __name__ == '__main__':
    main()
