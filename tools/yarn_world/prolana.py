# -*- coding: utf-8 -*-
"""독일 Pro Lana(Langendorf & Keller — Pro Lana · Woolly Hugs) 공식 사이트(pro-lana.de)의 뜨개실 규격·사진·색 수집.
   (prolana.de 는 인증서 오류로 열리지 않고, 공식 사이트 주소는 pro-lana.de)
   목록: 사이트의 공개 WordPress 목록(/wp-json/wp/v2/product — 이름·주소)
   상세: 상품 페이지 — 규격은 그림 아이콘 옆 글자뿐이라(라벨 없음) 모양으로 구분해 '(icon) …' 이름으로 적는다
         색은 변형(variation) 자료의 사진 + 고르기 목록의 이름
   결과: resources/yarn_world/world/prolana/yarns.json + img/
   실행: python tools/yarn_world/prolana.py"""
import re, html, json, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _world import get, txt, fibers, num_g, num_m, save_jpg, color_file, out_dir, write, summary, Blocked

KEY, BASE = 'prolana', 'https://www.pro-lana.de'
API = BASE + '/wp-json/wp/v2/product?per_page=100&_fields=slug,link,title&page=%d'


def candidates():
    out, page = [], 1
    while page < 20:
        s = get(API % page)
        try: j = json.loads(s) if s else []
        except ValueError: j = []
        if not isinstance(j, list) or not j: break
        out += [(p['slug'], p['link'], html.unescape(p['title']['rendered'])) for p in j]
        if len(j) < 100: break
        page += 1
    return out


def fib(mat):
    """같은 섬유 이름이 두 번 적힌 경우(예: 16% Polyamid, 2% Polyamid)는 합쳐 적는다. 원문은 fibers_raw 에."""
    out = {}
    for p, n in re.findall(r'(\d+(?:[.,]\d+)?)\s*%\s*([^,%]+?)\s*(?=,|$)', re.sub(r'\([^)]*\)', '', mat or '')):
        v = float(p.replace(',', '.'))
        out[n.strip()] = out.get(n.strip(), 0) + (int(v) if v == int(v) else v)
    return out or fibers(mat)


def best_src(im):
    """srcset 에서 800px 이상 중 가장 작은 것, 없으면 원본."""
    c = []
    for part in (im.get('srcset') or '').split(','):
        m = re.match(r'\s*(\S+)\s+(\d+)w', part)
        if m: c.append((int(m.group(2)), m.group(1)))
    big = sorted(x for x in c if x[0] >= 800)
    return big[0][1] if big else (im.get('full_src') or im.get('url'))


def parse(slug, u, title):
    s = get(u)
    if not s: return None, 'no page'
    i = s.find('woocommerce-product-details__short-description')
    j = s.find('elementor-tabs', i if i > 0 else 0)
    head = s[i:j] if i > 0 and j > i else ''
    icons = [txt(a) for a in re.findall(r'<span class="elementor-icon-list-text[^"]*">(.*?)</span>', head, re.S)]
    spec = {}
    for t in icons:
        if re.fullmatch(r'[\d.,]+\s*g', t): spec.setdefault('(icon) Gewicht', t)
        elif re.fullmatch(r'(?:ca\.?\s*)?[\d.,]+\s*m', t): spec.setdefault('(icon) Lauflänge', t)
        elif re.match(r'R\s*:', t) or re.search(r'\bM\s*:', t): spec.setdefault('(icon) Maschenprobe', t)
        elif re.match(r'Art\.?\s*Nr', t): spec.setdefault('Art.Nr.', re.sub(r'^Art\.?\s*Nr\.?\s*', '', t))
        elif re.fullmatch(r'[\d.,]+(\s*[-–]\s*[\d.,]+)?(\s*mm)?', t): spec.setdefault('(icon) Nadelstärke', t)
        elif t: spec.setdefault('(icon) %d' % (len(spec) + 1), t)
    tt = dict(re.findall(r'<div id="elementor-tab-title-(\d+)"[^>]*>(.*?)</div>', s, re.S))
    tc = dict(re.findall(r'<div id="elementor-tab-content-(\d+)"[^>]*>(.*?)</div>', s, re.S))
    tabs = dict((txt(v), tc.get(k, '')) for k, v in tt.items())
    mat = txt(tabs.get('Material', '')).replace('・', ', ').strip(' ,')
    if mat: spec['Material'] = mat
    if tabs.get('Pflege') and txt(tabs['Pflege']): spec['Pflege'] = txt(tabs['Pflege'])
    if '(icon) Lauflänge' not in spec and not ('(icon) Gewicht' in spec and '%' in mat):
        return None, 'no yarn spec (icons: %s)' % ' | '.join(icons)[:120]
    terms = [txt(a) for a in re.findall(r'elementor-post-info__terms-list-item">(.*?)</a>', s)]
    brand = 'Woolly Hugs' if 'Woolly Hugs' in terms else ('Pro Lana' if 'Pro Lana' in terms else (terms[0] if terms else 'Pro Lana'))
    h1 = re.search(r'<h1[^>]*>(.*?)</h1>', s, re.S)
    sd = re.search(r'woocommerce-product-details__short-description">(.*?)</div>', s, re.S)
    sel = re.search(r'<select[^>]*name="attribute_pa_farben".*?</select>', s, re.S)
    opts = [(v, html.unescape(n).strip()) for v, n in re.findall(r'<option value="([^"]+)"[^>]*>(.*?)</option>', sel.group(0))] if sel else []
    lab = dict(opts)
    m = re.search(r'data-product_variations="([^"]*)"', s)
    try: var = json.loads(html.unescape(m.group(1))) if m else []
    except ValueError: var = []
    colors, seen = [], set()

    def add(val, im):
        if val in seen: return
        seen.add(val)
        name = lab.get(val, val)
        no = re.search(r'(\d+[A-Za-z]?)\s*$', name)
        colors.append({'no': no.group(1) if no else '', 'name': name, 'img': im, 'img_file': None})
    for v in var or []:
        val = (v.get('attributes') or {}).get('attribute_pa_farben') or ''
        im = v.get('image') or {}
        add(val, best_src(im) if im.get('url') else None)
    for val, _ in opts: add(val, None)
    og = re.search(r'<meta property="og:image" content="([^"]+)', s)
    gal = re.search(r'woocommerce-product-gallery__image[^>]*>\s*<a href="([^"]+)', s)
    desc = txt(tabs.get('Produktdetails', ''))
    return {
        'country': 'DE', 'brand': brand, 'slug': slug, 'name': title, 'source_url': u,
        'lead': txt(h1.group(1)) if h1 else '', 'desc': (txt(re.sub(r'<a .*?</a>', '', sd.group(1), flags=re.S)) if sd else desc)[:700],
        'spec_raw': spec,
        'ball_g': num_g(spec.get('(icon) Gewicht')), 'ball_m': num_m(spec.get('(icon) Lauflänge')),
        'fibers': fib(mat), 'fibers_raw': mat or None,
        'needle_knit': spec.get('(icon) Nadelstärke'), 'needle_crochet': None,
        'gauge': spec.get('(icon) Maschenprobe'), 'weight_class_raw': None,
        'price_raw': None, 'origin_raw': None, 'discontinued': False, 'category_raw': ', '.join(dict.fromkeys(terms)) or None,
        'img_main': html.unescape((gal or og).group(1)) if (gal or og) else None, 'img_main_file': None, 'colors': colors,
    }, None


def main():
    d = out_dir(KEY)
    notes, out = [], []
    try:
        c = candidates()
        print('Pro Lana products', len(c), flush=True)
        for i, (slug, u, title) in enumerate(c):
            y, why = parse(slug, u, title)
            if not y:
                notes.append('skip %s: %s' % (slug, why)); continue
            y['img_main_file'], _ = save_jpg(y['img_main'], d, slug + '_main.jpg')
            used = set()
            for col in y['colors']:
                col['img_file'], _ = save_jpg(col['img'], d, color_file(slug, col['no'], col['name'], used)) if col['img'] else (None, None)
            out.append(y)
            if i % 10 == 0:
                print('  ', i, y['brand'], y['name'], y['ball_g'], y['ball_m'], len(y['colors']), flush=True)
                write(d, out)
    except Blocked as e:
        notes.append('BLOCKED: %s' % e)
    write(d, out)
    summary(KEY, d, out, notes)


if __name__ == '__main__': main()
