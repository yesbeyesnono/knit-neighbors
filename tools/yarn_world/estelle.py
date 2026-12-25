# -*- coding: utf-8 -*-
"""캐나다 Estelle Yarns 공식 사이트(estelleyarns.com)의 자사 브랜드 실(Estelle Yarns · Sock · Blank) 규격·색 목록 수집.
   (같은 사이트의 Cascade · Lang · King Cole 등 수입 브랜드는 읽지 않음)
   목록은 사이트의 실 화면이 스스로 부르는 inc/get.yarn_search_results.php, 실은 /items/<번호>.
   결과: resources/yarn_world/world/estelle/yarns.json (+ img/) (저장소에 올리지 않음)
   실행: python tools/yarn_world/estelle.py [img]
   사진은 모두 /adminnew/uploads/ 아래인데 robots.txt 가 /adminnew/ 를 Disallow 해 두어 기본으로는 받지 않고 주소만 적는다."""
import re, os, json, sys, html, subprocess, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _lys import *

KEY, BASE = 'estelle', 'https://www.estelleyarns.com'
CATS = [('1', 'Estelle Yarns'), ('38', 'Estelle Sock Yarns'), ('39', 'Estelle Blank Yarns')]
WEIGHTS = ['Thread', 'Lace', 'Fingering', 'Sock', 'Sport', 'DK', 'Worsted', 'Aran', 'Chunky', 'Super Bulky', 'Jumbo', 'Roving']


def listing(cd, yc):
    p = os.path.join(cd, '_list_%s.html' % yc)
    if os.path.exists(p) and os.path.getsize(p) > 0: return open(p, encoding='utf-8', errors='ignore').read()
    data = 'yarn_category_id=0,%s&weight_id=0&fibre_id=0&clearance=0&start=1&pagination_start=1&show_all=Y' % yc
    r = subprocess.run(['curl', '-s', '-L', '-m', '90', '-A', UA, '-X', 'POST', '-d', data, '-w', '\n%{http_code}',
                        BASE + '/inc/get.yarn_search_results.php'], capture_output=True)
    time.sleep(0.6)
    body, _, code = r.stdout.rpartition(b'\n')
    code = code.decode('ascii', 'ignore').strip()
    if code in ('403', '429'): raise Blocked('listing %s -> %s' % (yc, code))
    s = body.decode('utf-8', 'ignore') if code == '200' else ''
    if s: open(p, 'w', encoding='utf-8').write(s)
    return s


def parse(item, s, cat):
    name = txt((re.search(r'<h1[^>]*>(.*?)</h1>', s, re.S) or ['', ''])[1])
    if not name: return {'skip': 'no title'}
    if re.search(r'\b(Patterns?|Kits?|Display|Sign|Colour Pack|Anniversary Pack|Pack)\b', name, re.I): return {'skip': 'not a yarn line: ' + name}
    spec = {}
    for k, v in re.findall(r'<li><strong>(.*?)</strong>(.*?)</li>', s, re.S):
        k = txt(k).rstrip(':')
        if k in ('Min Qty', 'Colours'): continue
        if k and txt(v): spec[k] = txt(v)
    if not (spec.get('Meters Per Ball') or spec.get('Yards Per Ball') or spec.get('Pack Size')): return {'skip': 'no yarn spec'}
    dm = re.search(r'<div class="clearfix"></div><hr>\s*<p>(.*?)<div class="col-md-12 col-lg-6 noPad"><ul class="yarn-specs">', s, re.S)
    paras = [txt(x) for x in re.findall(r'<p>(.*?)</p>', dm.group(1), re.S)] if dm else []
    paras = [p for p in paras if p]
    fr = next((p for p in paras if re.search(r'\d\s*%', p)), None)
    if fr: spec['fibre (from description)'] = fr
    g, _, c1 = putup(spec.get('Pack Size'))
    _, m, c2 = putup(spec.get('Meters Per Ball') or spec.get('Yards Per Ball'))
    if c1 or c2: spec['_note'] = 'converted from oz/yd'
    cats = [x.strip() for x in (spec.get('Categories') or '').split(',') if x.strip()]
    nt = spec.get('Needle Size/Tension') or ''
    main = re.search(r'<img class="featured[^"]*" src="([^"]+)"', s)
    colors = []
    for blk in re.findall(r'<li class="swatch-row">(.*?)</li>', s, re.S):
        full = re.search(r"showImage\('([^']+)'", blk)
        nm = txt((re.search(r'<span class="swatch-name">(.*?)</span>\s*<br>', blk, re.S) or ['', ''])[1])
        code = txt((re.search(r'<span class="swatch-code">(.*?)</span>', blk, re.S) or ['', ''])[1])
        oos = bool(re.search(r'\s-\s*O/S$', nm))
        colors.append({'no': code or None, 'name': re.sub(r'\s-\s*O/S$', '', nm) or None, 'out_of_stock': oos or None,
                       'new': True if re.search(r'class="new-flash active', blk) else None,
                       'img': (BASE + full.group(1)) if full else None, 'img_file': None})
    return {
        'country': 'CA', 'brand': 'Estelle Yarns', 'slug': 'item-%s-%s' % (item, safe(name).lower()), 'name': name, 'source_url': '%s/items/%s' % (BASE, item),
        'lead': paras[0][:300] if paras else '', 'desc': ' '.join(paras)[:800],
        'spec_raw': spec, 'ball_g': g, 'ball_m': m,
        'fibers': fibers_pct(fr), 'fibers_raw': fr,
        'needle_knit': nt.split('|')[0].strip() or None, 'needle_crochet': None,
        'gauge': nt.split('|')[1].strip() if '|' in nt else None,
        'weight_class_raw': ', '.join(c for c in cats if c in WEIGHTS) or None, 'price_raw': None, 'origin_raw': None,
        'category_raw': cat,
        'img_main': (BASE + main.group(1)) if main else None, 'img_main_file': None, 'colors': colors,
    }


def main():
    d, cd = setup(KEY)
    img = 'img' in sys.argv
    out, seen = [], set()
    try:
        items = []
        for yc, cat in CATS:
            s = listing(cd, yc)
            ids = list(dict.fromkeys(re.findall(r'href="/items/(\d+)"', s)))
            print(cat, len(ids), flush=True)
            items += [(i, cat) for i in ids if i not in seen]; seen.update(ids)
        for i, (item, cat) in enumerate(items):
            s = cached(cd, 'item_%s.html' % item, '%s/items/%s' % (BASE, item), 0.6)
            y = parse(item, s, cat) if s else {'skip': 'no page'}
            if y.get('skip'): print('  skip', item, y['skip'], flush=True); continue
            if img:
                y['img_main_file'] = save_jpg(y['img_main'], d, y['slug'] + '_main.jpg')
                color_files(y, d, y['slug'])
            out.append(y)
            if i % 10 == 0: print(i, len(items), y['name'], y['ball_g'], y['ball_m'], len(y['colors']), flush=True)
    except Blocked as e:
        print('BLOCKED — stopping:', e, flush=True)
    finish(KEY, out, d)


if __name__ == '__main__': main()
