# -*- coding: utf-8 -*-
"""영국 King Cole 공식 사이트(kingcole.com)의 뜨개실 규격·사진·색 수집.
   목록: /product-category/yarn/ (+ ?page=N) 페이지에 실린 목록 자료(woo_filter_js.filter_results)
   굵기 분류: /product_yarn_yarn_weight/<굵기>/ (+ ?page=N) 페이지의 같은 자료
   상세: /product/<slug>/ 페이지(규격 칸 · 색 옵션 · 색 견본)
   robots.txt 가 막은 /wp- (wp-json · admin-ajax)는 쓰지 않는다(사진이 있는 /wp-content/uploads/ 는 허용).
   결과: resources/yarn_world/world/kingcole/yarns.json + img/
   실행: python tools/yarn_world/kingcole.py"""
import re, html, json, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _world import get, txt, fibers, num_g, num_m, save_jpg, color_file, fix_url, out_dir, write, summary, Blocked

KEY, BRAND, BASE = 'kingcole', 'King Cole', 'https://www.kingcole.com'
LIST_URL = BASE + '/product-category/yarn/'
SKIP = re.compile(r'\b(kit|pack|bundle|book|pattern|needles?|hooks?)\b', re.I)


def embedded(s):
    """페이지에 실린 목록 자료. (posts, max_pages)"""
    i = s.find('var woo_filter_js = ')
    if i < 0:
        return [], 0
    try:
        o, _ = json.JSONDecoder().raw_decode(s[i + len('var woo_filter_js = '):])
        fr = json.loads(o['filter_results'])
        return fr.get('posts') or [], int(fr.get('max_num_pages') or 1)
    except Exception:
        return [], 0


def walk(url):
    posts, pages = embedded(get(url))
    out = list(posts)
    for p in range(2, pages + 1):
        ps, _ = embedded(get('%s?page=%d' % (url, p)))
        out += ps
    return out


def weight_map(first_html):
    """굵기 분류 페이지들을 돌아 상품 주소 → 굵기 이름"""
    m = {}
    terms = list(dict.fromkeys(re.findall(r'href="https://www\.kingcole\.com/product_yarn_yarn_weight/([a-z0-9\-]+)/"[^>]*>([^<]+)<', first_html)))
    for slug, label in terms:
        for p in walk('%s/product_yarn_yarn_weight/%s/' % (BASE, slug)):
            m.setdefault(p.get('url'), [])
            if html.unescape(label).strip() not in m[p['url']]:
                m[p['url']].append(html.unescape(label).strip())
    return m, len(terms)


def big(u):
    """작게 줄인 주소(-100x100)에서 원본 주소"""
    return re.sub(r'-\d{2,4}x\d{2,4}(\.[A-Za-z]+)$', r'\1', u or '') or None


def parse(post, wmap):
    u = post['url']
    slug = u.rstrip('/').split('/')[-1]
    s = get(u)
    if 'product_title' not in s:
        return None, 'no product page'
    if 'product_cat-yarn' not in s:
        return None, 'not in yarn category'
    h1 = re.search(r'<h1 class="product_title[^"]*">(.*?)</h1>', s, re.S)
    name = txt(h1.group(1)) if h1 else post.get('name') or slug
    body = s[h1.end():] if h1 else s
    cut = re.search(r'<form class="variations_form|<div class="product__meta"|<form class="cart"', body)
    intro = body[:cut.start()] if cut else ''
    paras = [txt(x) for x in re.findall(r'<p(?![^>]*class="price")[^>]*>(.*?)</p>', intro, re.S)]
    paras = [x for x in paras if x]
    spec = {}
    for k, v in re.findall(r'<div class="product__meta__content">\s*<h3>(.*?)</h3>\s*<p>(.*?)</p>', s, re.S):
        if txt(k) and txt(v):
            spec[txt(k)] = txt(v)
    # 색: 옵션(이름·색번호) + 견본 그림(옵션 값으로 맞춤) + 사진 묶음의 '번호 - 이름' 사진
    sw = {}
    for blk in re.findall(r"<div class='swatchly-swatch[^>]*>", s):
        v = re.search(r"data-attr_value='([^']*)'", blk)
        im = re.search(r'background-image:\s*url\(\s*([^)\s]+)\s*\)', blk)
        if v and im:
            sw[html.unescape(v.group(1))] = fix_url(im.group(1), BASE)
    gal = {}
    for href, cap in re.findall(r'<a href="([^"]+)"><img[^>]*data-caption="([^"]*)"', s):
        code = html.unescape(cap).split(' - ')[0].strip()
        if code and re.search(r'_1(?:_WEB)?(?:-scaled)?\.', href):       # 볼 하나만 찍은 사진
            gal.setdefault(code, fix_url(href, BASE))
    colors = []
    sel = re.search(r'<select id="pa_colour".*?</select>', s, re.S)
    for val, code, nm in re.findall(r'<option value="([^"]+)"(?:\s+data-colour-code="([^"]*)")?\s*[^>]*>(.*?)</option>', sel.group(0) if sel else '', re.S):
        val = html.unescape(val)
        small = sw.get(val)
        cands = [big(small), small, gal.get((code or '').strip())]
        cands = list(dict.fromkeys(x for x in cands if x))
        colors.append({'no': (code or '').strip(), 'name': txt(nm), 'img': cands[0] if cands else None, 'img_alt': cands[1:], 'img_file': None})
    og = re.search(r'<meta property="og:image" content="([^"]+)"', s)
    im0 = (post.get('images') or [{}])[0]
    img_main = fix_url(html.unescape(og.group(1)), BASE) if og else (fix_url('/wp-content/uploads/' + im0['file'], BASE) if im0.get('file') else None)
    pr = re.search(r'<p class="price">(.*?)</p>', s, re.S)
    price = txt(pr.group(1)) if pr else None
    if price and re.fullmatch(r'[^\d]*0+(?:\.0+)?', price):
        price = None                                        # 가격을 싣지 않는 사이트(£0.00)
    wl = wmap.get(u) or []
    return {
        'country': 'GB', 'brand': BRAND, 'slug': slug, 'name': name, 'source_url': u,
        'lead': paras[0][:300] if paras else '', 'desc': ' '.join(paras)[:700],
        'spec_raw': spec,
        'ball_g': num_g(spec.get('Ball Weight')), 'ball_m': num_m(spec.get('Size')),
        'fibers': fibers(spec.get('Contains')), 'fibers_raw': spec.get('Contains'),
        'needle_knit': spec.get('Needles'), 'needle_crochet': next((v for k, v in spec.items() if 'hook' in k.lower() or 'crochet' in k.lower()), None),
        'gauge': next((v for k, v in spec.items() if 'tension' in k.lower() or 'gauge' in k.lower()), None),
        'weight_class_raw': ' / '.join(wl) if wl else None,
        'price_raw': price, 'discontinued': bool(re.search(r'discontinued', intro, re.I)),
        'img_main': img_main, 'img_main_file': None, 'colors': colors,
    }, None


def main():
    d = out_dir(KEY)
    notes, out = [], []
    try:
        first = get(LIST_URL)
        posts, pages = embedded(first)
        for p in range(2, pages + 1):
            ps, _ = embedded(get('%s?page=%d' % (LIST_URL, p)))
            posts += ps
        seen, todo = set(), []
        for p in posts:
            if p.get('url') and p['url'] not in seen:
                seen.add(p['url']); todo.append(p)
        wmap, nt = weight_map(first)
        print(BRAND, 'listed', len(todo), 'pages', pages, 'weight terms', nt, 'mapped', len(wmap), flush=True)
        for i, p in enumerate(todo):
            if SKIP.search(p.get('name') or ''):
                notes.append('skipped %s (name looks like a non-yarn item)' % p['url']); continue
            y, why = parse(p, wmap)
            if not y:
                notes.append('skipped %s (%s)' % (p['url'], why)); continue
            y['img_main_file'], _ = save_jpg(y['img_main'], d, '%s_main.jpg' % y['slug'])
            used = set()
            for c in y['colors']:
                c['img_file'], got = save_jpg([c['img']] + c.pop('img_alt', []), d, color_file(y['slug'], c['no'], c['name'], used))
                if got:
                    c['img'] = got
            out.append(y)
            write(d, out)
            print('  %d/%d %s | %s g %s m | %s | %d colours' % (i + 1, len(todo), y['name'], y['ball_g'], y['ball_m'], y['weight_class_raw'], len(y['colors'])), flush=True)
    except Blocked as e:
        notes.append('STOPPED (blocked): %s' % e)
    write(d, out)
    summary(KEY, d, out, notes)


if __name__ == '__main__':
    main()
