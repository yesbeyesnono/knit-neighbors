# -*- coding: utf-8 -*-
"""덴마크 Isager 공식 사이트(isagerstrik.dk, 영어 화면 /en/)의 뜨개실 규격·사진·색 수집.
   목록: /en/product-category/isager-yarn/ (+ /page/N/)
   상세: 상품 페이지 — 제목 아래 혼용률·'Meterage' 줄, GAUGE·SPECIFICATIONS 묶음, 색 단추(color-filter-button)
   robots.txt 의 Disallow(add-to-cart · wp-admin 등)에 걸리는 주소는 쓰지 않는다.
   결과: resources/yarn_world/world/isager/yarns.json + img/
   실행: python tools/yarn_world/isager.py"""
import re, html, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _world import get, txt, fibers, num_g, num_m, save_jpg, color_file, out_dir, write, summary, Blocked

KEY, BRAND, BASE = 'isager', 'Isager', 'https://isagerstrik.dk'
LIST_URL = BASE + '/en/product-category/isager-yarn/'


def listing():
    urls, page = [], 1
    while page <= 20:
        s = get(LIST_URL if page == 1 else '%spage/%d/' % (LIST_URL, page))
        if not s:
            break
        found = re.findall(r'href="(https://isagerstrik\.dk/en/product/[^"#?]+)"', s)
        new = []
        for u in found:
            if u not in urls:
                urls.append(u); new.append(u)
        if not new or ('/page/%d/' % (page + 1)) not in s:
            break
        page += 1
    return urls


def parse(u):
    s = get(u)
    if not s:
        return None, 'page not found'
    b = re.sub(r'<script.*?</script>|<style.*?</style>', '', s, flags=re.S)
    h1 = re.search(r'<h1 class="product_title[^"]*">(.*?)</h1>', b, re.S)
    comp = re.search(r"class='entry-summary__text-below-title'>(.*?)</p>", b, re.S)
    extra = re.search(r"class='entry-summary__extra-info'>(.*?)</div>", b, re.S)
    comp, extra = txt(comp.group(1)) if comp else '', txt(extra.group(1)) if extra else ''
    spec = {}
    if comp: spec['(below title)'] = comp
    if extra: spec['(extra info)'] = extra
    secs = re.split(r"<p class='product-description__title'>\s*(.*?)\s*</p>", b)
    desc = ''
    for i in range(1, len(secs) - 1, 2):
        title, body = txt(secs[i]), secs[i + 1]
        body = re.split(r'<div class=product-description__accordions>|</div>\s*</div>\s*</div>', body)[0]
        if title.upper() == 'SPECIFICATIONS':
            lis = [txt(x) for x in re.findall(r'<li[^>]*>(.*?)</li>', body, re.S)]
            spec[title] = ' | '.join(lis) if lis else txt(body)
        elif title.upper() == 'PRODUCT DESCRIPTION':
            desc = txt(body)
        else:
            spec[title] = txt(re.sub(r'<br\s*/?>', ' | ', body))
    if 'eterage' not in extra.lower() and 'eterage' not in spec.get('SPECIFICATIONS', '').lower():
        if not (re.search(r'\d\s*%', comp) and 'color-filter-button' in b):
            return None, 'no meterage → not a yarn'
    lis = (spec.get('SPECIFICATIONS') or '').split(' | ')
    origin = ' | '.join(x for x in lis if re.search(r'\b(spun|dyed|made|produced|from)\b', x, re.I)) or None
    wclass = next((x.split('–')[0].split(' - ')[0].strip() for x in lis if re.search(r'\bweight\b', x, re.I)), None)
    gauge = spec.get('GAUGE')
    nd = re.search(r'(\d+(?:[.,]\d+)?(?:\s*-\s*\d+(?:[.,]\d+)?)?\s*mm)', gauge or '')
    price = re.search(r'<p class="price">(.*?)</p>', b, re.S)
    og = re.search(r'<meta property="og:image" content="([^"]+)', s)
    colors = []
    seen = set()
    for btn in re.findall(r'<button[^>]*class="color-filter-button[^>]*>', b):
        a = dict((k, html.unescape(v)) for k, v in re.findall(r'(data-[a-z\-]+)="([^"]*)"', btn))
        val = a.get('data-value')
        if not val or val in seen:
            continue
        seen.add(val)
        t = (a.get('data-title') or '').strip()
        is_no = bool(re.search(r'\d', t))
        c = {'no': t if is_no else '', 'name': '' if is_no else t,
             'img': a.get('data-full-src') or a.get('data-image'), 'img_swatch': a.get('data-image'), 'img_file': None}
        if a.get('data-instock') == '0':
            c['in_stock'] = False
        colors.append(c)
    m_src = extra if 'eterage' in extra.lower() else next((x for x in lis if 'eterage' in x.lower()), '')
    m_src = re.sub(r'/\s*\d+\s*(?:yds?|yards?)\b.*$', '', m_src)
    return {
        'country': 'DK', 'brand': BRAND, 'slug': u.rstrip('/').rsplit('/', 1)[1], 'name': txt(h1.group(1)) if h1 else '', 'source_url': u,
        'lead': (desc.split('. ')[0] + '.')[:300] if desc else '', 'desc': desc[:700], 'spec_raw': spec,
        'ball_g': num_g(m_src), 'ball_m': num_m(m_src),
        'fibers': fibers(comp), 'fibers_raw': comp or None,
        'needle_knit': nd.group(1) if nd else None, 'needle_crochet': None, 'gauge': gauge,
        'weight_class_raw': wclass, 'price_raw': txt(price.group(1)) if price else None, 'origin_raw': origin,
        'discontinued': False,
        'img_main': og.group(1) if og else None, 'img_main_file': None, 'colors': colors,
    }, None


def main():
    d = out_dir(KEY)
    notes, out = [], []
    try:
        urls = listing()
        print(BRAND, 'list', len(urls), flush=True)
        for i, u in enumerate(urls):
            y, why = parse(u)
            if not y:
                notes.append('skipped %s (%s)' % (u, why)); continue
            y['img_main_file'], _ = save_jpg(y['img_main'], d, '%s_main.jpg' % y['slug'])
            used = set()
            for c in y['colors']:
                c['img_file'], _ = save_jpg([c['img'], c['img_swatch']], d, color_file(y['slug'], c['no'], c['name'], used))
            out.append(y)
            write(d, out)
            print('  %d/%d %s | %s g %s m | %d colours' % (i + 1, len(urls), y['name'], y['ball_g'], y['ball_m'], len(y['colors'])), flush=True)
    except Blocked as e:
        notes.append('STOPPED (blocked): %s' % e)
    notes.append('Isager shades are codes only (e.g. E2s, 47): the code is in "no", "name" is empty unless the shade is a word')
    write(d, out)
    summary(KEY, d, out, notes)


if __name__ == '__main__':
    main()
