# -*- coding: utf-8 -*-
"""벨기에 Veritas 공식 사이트(veritas.be/nl_be)의 자체 브랜드(Atelier Veritas) 뜨개실 규격·사진·색 수집.
   목록: sitemap_nl_be(-1-N).xml 의 상품 주소 가운데 품번이 4562xx·4563xx + 'av'(Atelier Veritas)인 것 — 색 하나가 상품 하나라 품번 앞부분으로 묶는다
         (목록 화면은 스크립트로 그려져 6개만 들어 있음). 페이지의 브랜드가 Atelier Veritas 가 아니면 넣지 않는다.
   상세: 묶음마다 색 한 페이지(규격 + 다른 색들의 이름·견본 사진) + 그 페이지에 안 보인 색은 그 색 페이지.
   결과: resources/yarn_world/world/veritas/yarns.json + img/
   실행: python tools/yarn_world/veritas.py"""
import re, html, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _world import get, txt, fibers, save_jpg, color_file, out_dir, write, summary, Blocked

KEY, BRAND, BASE = 'veritas', 'Atelier Veritas', 'https://www.veritas.be'
SITEMAP = BASE + '/media/sitemap/sitemap_nl_be.xml'
PAT = re.compile(r'/nl_be/([a-z0-9\-]+-456[23]\d\dav\d{4})-([0-9a-z]+)$')
NOT_YARN = re.compile(r'macrame|breipakket|haakpakket|pakket|\bset\b|tas\b|naald', re.I)


def listing():
    idx = get(SITEMAP)
    subs = re.findall(r'<loc>([^<]+\.xml)</loc>', idx) or [SITEMAP]
    groups = {}
    for su in subs:
        s = idx if su == SITEMAP else get(su)
        for u in re.findall(r'<loc>([^<]+)</loc>', s):
            m = PAT.search(u)
            if m and not NOT_YARN.search(m.group(1).replace('-', ' ')):
                groups.setdefault(m.group(1), {})[m.group(2)] = u
    return groups


def nq(u):
    return html.unescape(u).split('?')[0] if u else None


def page(u):
    s = get(u)
    if 'product-details' not in s:
        return None
    b = re.search(r'class="product-item-brand">\s*<a[^>]*>(.*?)</a>', s, re.S)
    h1 = re.search(r'<h1[^>]*>(.*?)</h1>', s, re.S)
    desc = re.search(r'<h6>Product omschrijving</h6>(.*?)</div>', s, re.S)
    spec = {}
    ch = re.search(r'product-details-characteristics">(.*?)</div>', s, re.S)
    for k, v in re.findall(r'<li>\s*<span class="label[^"]*">(.*?)</span>(.*?)</li>', ch.group(1) if ch else '', re.S):
        spec[txt(k)] = txt(v)
    for k, v in re.findall(r'<div class="label[^"]*">(.*?)</div>\s*(<p[^>]*>.*?</p>|<ul>.*?</ul>)', s, re.S):
        if txt(k) and txt(k) != 'Barcode':
            spec[txt(k)] = re.sub(r'\s+', ' ', ' ; '.join(txt(x) for x in re.findall(r'<li>(.*?)</li>', v, re.S)) if v.startswith('<ul') else txt(v))
    pic = [txt(x) for x in re.findall(r'class="icon-label">(.*?)</span>', s, re.S)]
    if pic:
        spec['Pictogram'] = ', '.join(pic)
    care = re.search(r'<h6>Wasvoorschriften</h6>(.*?)</div>', s, re.S)
    if care:
        spec['Wasvoorschriften'] = ', '.join(re.findall(r'alt="([^"]+)"', care.group(1)))
    price = re.search(r'product-info-price.*?<span class="price">(.*?)</span>', s, re.S)
    sw = []
    for cls, href, title, img in re.findall(r'<a class="swatch-option ([^"]*)" href="([^"]+)" title="([^"]*)"[^>]*>\s*<img[^>]*src="([^"]+)"', s, re.S):
        m = PAT.search(href)
        sw.append({'no': m.group(2) if m else '', 'name': html.unescape(title).strip() or None, 'img': nq(img), 'url': href, 'selected': 'selected' in cls})
    og = re.search(r'<meta property="og:image" content="([^"]+)"', s)
    return {'brand': txt(b.group(1)) if b else '', 'h1': txt(h1.group(1)) if h1 else '', 'desc': txt(desc.group(1)) if desc else '',
            'spec': spec, 'price': txt(price.group(1)) if price else None, 'sw': sw, 'main': nq(og.group(1)) if og else None}


def build(base, cols):
    first = sorted(cols)[0]
    p = page(cols[first])
    if not p:
        return None, 'no product page'
    if p['brand'] != 'Atelier Veritas':
        return None, 'brand on page is %r' % p['brand']
    name = p['h1'].split(' - ')[0].strip()
    spec = dict(p['spec'])
    cur = spec.pop('Kleur', None)
    spec.pop('Product code', None)
    colors, seen = [], set()
    for c in p['sw']:
        if c['no'] in seen:
            continue
        seen.add(c['no'])
        colors.append({'no': c['no'], 'name': c['name'], 'img': c['img'], 'url': c['url'], 'img_file': None})
    for code in sorted(cols):                      # 그 페이지에 안 보인 색
        if code in seen:
            continue
        q = page(cols[code])
        if not q:
            continue
        me = next((c for c in q['sw'] if c['selected']), None)
        nm = (q['h1'].split(' - ')[-1].strip() if ' - ' in q['h1'] else None)
        colors.append({'no': code, 'name': (me or {}).get('name') or nm, 'img': (me or {}).get('img') or q['main'], 'url': cols[code], 'img_file': None})
        seen.add(code)
    d = p['desc']
    gs = set(re.findall(r'(\d+(?:[.,]\d+)?)\s*(?:gram|gr\b|g\b)', d))
    ms = set(re.findall(r'(\d+(?:[.,]\d+)?)\s*(?:meter|m\b)', d))
    lg = re.search(r'Lengte:\s*(\d+(?:[.,]\d+)?)', spec.get('Afmeting') or '')
    g = float(gs.pop().replace(',', '.')) if len(gs) == 1 else None
    m = float(ms.pop().replace(',', '.')) if len(ms) == 1 else None      # 'Afmeting › Lengte' 는 단위가 없어 숫자로 쓰지 않는다(spec_raw 에만)
    g = g if g is not None and 5 <= g <= 1000 else None
    m = m if m is not None and 5 <= m <= 3000 else None
    comp = spec.get('Samenstelling')
    f = fibers(comp)
    gauge = ', '.join('%s %s' % (spec[k], k.lower()) for k in ('Steken', 'Rijen') if spec.get(k)) or None
    slug = re.sub(r'-456\d{3}av\d{4}$', '', base)
    return {
        'country': 'BE', 'brand': BRAND, 'slug': slug, 'name': name, 'source_url': cols[first],
        'lead': d.split('. ')[0][:300] if d else '', 'desc': d[:700],
        'spec_raw': spec,
        'ball_g': g, 'ball_m': m,
        'fibers': f if f and abs(sum(f.values()) - 100) <= 1 else {}, 'fibers_raw': comp,
        'needle_knit': spec.get('Naalddikte'), 'needle_crochet': None, 'gauge': gauge,
        'weight_class_raw': None, 'price_raw': p['price'], 'origin_raw': None, 'discontinued': False,
        'sku_base': base.rsplit('-', 1)[-1].upper(), 'retailer': 'Veritas',
        'img_main': p['main'], 'img_main_file': None, 'colors': colors,
    }, None


def main():
    d = out_dir(KEY)
    notes, out = [], []
    try:
        groups = listing()
        print(BRAND, 'lines in sitemap', len(groups), flush=True)
        for i, base in enumerate(sorted(groups)):
            y, why = build(base, groups[base])
            if not y:
                notes.append('skipped %s (%s)' % (base, why)); continue
            sl = y['slug']
            if any(o['slug'] == sl for o in out):
                sl = y['slug'] = sl + '-' + y['sku_base'].lower()
            y['img_main_file'], _ = save_jpg(y['img_main'], d, '%s_main.jpg' % sl)
            used = set()
            for c in y['colors']:
                c['img_file'], _ = save_jpg(c['img'], d, color_file(sl, c['no'], c['name'] or '', used))
            out.append(y)
            write(d, out)
            print('  %d/%d %s | %s g %s m | %s | %d colours (sitemap %d)' % (i + 1, len(groups), y['name'], y['ball_g'], y['ball_m'], y['fibers'],
                                                                             len(y['colors']), len(groups[base])), flush=True)
    except Blocked as e:
        notes.append('STOPPED (blocked): %s' % e)
    write(d, out)
    summary(KEY, d, out, notes)


if __name__ == '__main__':
    main()
