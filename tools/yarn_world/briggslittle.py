# -*- coding: utf-8 -*-
"""캐나다 Briggs & Little 공식 사이트(briggsandlittle.com)의 실 규격·사진·색 견본 수집.
   결과: resources/yarn_world/world/briggslittle/yarns.json + img/ (저장소에 올리지 않음)
   실행: python tools/yarn_world/briggslittle.py [noimg]   — 다시 돌리면 받은 것은 건너뜀
   robots.txt: Crawl-delay 30 → 페이지는 30초에 한 번, 사진 파일은 3초에 한 번."""
import re, os, json, sys, html
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _lys import *

KEY, BASE, DELAY, IMG_DELAY = 'briggslittle', 'https://briggsandlittle.com', 30, 3.0
NOT_YARN = re.compile(r'carded-wool|duragloves|durasox|eucalan|blanket|pattern|book|kit')


def pick(image):
    """800px 이하에서 가장 큰 것(없으면 원본)."""
    if not image: return None
    best = None
    for u, w in re.findall(r'(\S+)\s+(\d+)w', image.get('srcset') or ''):
        w = int(w)
        if w <= 1024 and (best is None or w > best[1]): best = (u, w)
    return best[0] if best else (image.get('full_src') or image.get('url') or image.get('src'))


def parse(slug, s):
    name = txt((re.search(r'<h1[^>]*class="[^"]*product_title[^"]*"[^>]*>(.*?)</h1>', s, re.S) or re.search(r'<h1[^>]*>(.*?)</h1>', s, re.S) or ['', ''])[1])
    dm = re.search(r'id="tab-description[^"]*"[^>]*>(.*?)(?:<h3>Related Patterns|</div>)', s, re.S)
    desc = txt(dm.group(1)) if dm else ''
    desc = re.sub(r'^Description\s+', '', desc)
    line = re.split(r'\s(?=This yarn|Suitable for|Images are)', desc)[0].strip()
    if not re.search(r'\bsts\b|\byds\b|ply', desc): return {'skip': 'no yarn spec in description'}
    spec = {'description': line}
    sku = re.search(r'<span class="sku">(.*?)</span>', s, re.S)
    if sku: spec['SKU'] = txt(sku.group(1))
    for k, v in re.findall(r'<th class="woocommerce-product-attributes-item__label"[^>]*>(.*?)</th>\s*<td[^>]*>(.*?)</td>', s, re.S):
        if txt(k) != 'Colours Available': spec[txt(k)] = txt(v)
    g = rng(num(N + r'\s*(?:g|grams?)\b(?!\w)', line), 5, 1000)
    conv = False
    if g is None:
        oz = num(N + r'\s*(?:oz|ounces?)\b', line)
        if oz is not None: g = rng(round(oz * OZ_G, 1), 5, 1000); conv = True
    m = rng(num(r'\(\s*' + N + r'\s*m\s*\)', line) or num(N + r'\s*(?:m|metres?|meters?)\s*(?:/|per)', line), 5, 3000)
    if m is None:
        yd = num(N + r'\s*(?:yds?|yards?)\b', line)
        if yd is not None: m = rng(round(yd * YD_M, 1), 5, 3000); conv = True
    if conv: spec['_note'] = 'converted from oz/yd'
    fr = (re.search(r'(\d+\s*%[^,]*(?:,\s*\d+\s*%[^,]*)*)', line) or [None, None])[1]
    price = txt((re.search(r'<p class="price">(.*?)</p>', s, re.S) or ['', ''])[1]) or None
    names = dict((v, html.unescape(t).strip()) for v, t in re.findall(r'<option value="([^"]+)"\s*>(.*?)</option>', s))
    colors = []
    vm = re.search(r'data-product_variations="([^"]+)"', s)
    seen = set()
    if vm and vm.group(1) != 'false':
        try: vs = json.loads(html.unescape(vm.group(1)))
        except Exception: vs = []
        for v in vs:
            key = next(iter((v.get('attributes') or {}).values()), '')
            if not key or key in seen: continue
            seen.add(key)
            colors.append({'no': v.get('sku') if v.get('sku') and v.get('sku') != spec.get('SKU') else None, 'name': names.get(key, key),
                           'img': pick(v.get('image')), 'img_title_raw': (v.get('image') or {}).get('title'), 'img_file': None})
    for key, nm in names.items():      # 사진 없이 이름만 있는 색
        if key not in seen and names: colors.append({'no': None, 'name': nm, 'img': None, 'img_file': None})
    og = re.search(r'<meta property="og:image" content="([^"]+)"', s)
    return {
        'country': 'CA', 'brand': 'Briggs & Little', 'slug': slug, 'name': name, 'source_url': '%s/product/%s/' % (BASE, slug),
        'lead': line[:300], 'desc': desc[:800],
        'spec_raw': spec, 'ball_g': g, 'ball_m': m,
        'fibers': fibers_pct(fr), 'fibers_raw': fr,
        'needle_knit': (re.search(r'on\s+([\d.]+\s*mm(?:\s*(?:-|to)\s*[\d.]+\s*mm)?)\s+needles', line) or [None, None])[1], 'needle_crochet': None,
        'gauge': (re.search(r'(\d[\d.\- ]*sts\s*=\s*[^,]+)', line) or [None, None])[1],
        'weight_class_raw': None, 'price_raw': (price + ' CAD') if price else None, 'origin_raw': None,
        'img_main': og.group(1) if og else None, 'img_main_file': None, 'colors': colors,
    }


def main():
    d, cd = setup(KEY)
    noimg = 'noimg' in sys.argv
    out = []
    try:
        slugs, pg = [], 1
        while pg <= 10:
            s = cached(cd, '_cat_%d.html' % pg, BASE + '/product-category/wool-yarns/' + ('page/%d/' % pg if pg > 1 else ''), DELAY)
            new = [x for x in dict.fromkeys(re.findall(r'href="https://briggsandlittle\.com/product/([^"/]+)/"', s)) if x not in slugs]
            if not new: break
            slugs += new; pg += 1
        slugs = [x for x in slugs if not NOT_YARN.search(x)]
        print('yarns', len(slugs), slugs, flush=True)
        for i, slug in enumerate(slugs):
            s = cached(cd, safe(slug) + '.html', '%s/product/%s/' % (BASE, slug), DELAY)
            y = parse(slug, s) if s else {'skip': 'no page'}
            if y.get('skip'): print('  skip', slug, y['skip'], flush=True); continue
            if not noimg:
                y['img_main_file'] = save_jpg(y['img_main'], d, slug + '_main.jpg', IMG_DELAY)
                color_files(y, d, slug, IMG_DELAY)
            out.append(y)
            print(i, len(slugs), y['name'], y['ball_g'], y['ball_m'], len(y['colors']), flush=True)
            finish(KEY, out, d)
    except Blocked as e:
        print('BLOCKED — stopping:', e, flush=True)
    finish(KEY, out, d)


if __name__ == '__main__': main()
