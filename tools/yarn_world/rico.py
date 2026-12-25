# -*- coding: utf-8 -*-
"""독일 Rico Design 공식 사이트(rico-design.com)의 뜨개실 규격·사진·색 수집(실만 — 세트·도안·용품 제외).
   목록: 상품 사이트맵(product-sitemap) 가운데 주소가 '…-50g-125m' 꼴인 것 + '모든 실' 분류와 그 하위 분류의 첫 화면
         (robots.txt 가 '/?…' 를 막아 쪽 넘김 주소는 쓰지 않는다)
   상세: 상품 페이지의 'Produktinformation' 표 · 색 고르기(번호·이름·사진)
   결과: resources/yarn_world/world/rico/yarns.json + img/
   실행: python tools/yarn_world/rico.py"""
import re, html, gzip, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _world import get, fetch, txt, fibers, num_g, save_jpg, color_file, out_dir, write, summary, Blocked

KEY, BASE = 'rico', 'https://www.rico-design.com'
CAT = BASE + '/stricken-haekeln/alle-garne/'
SKIP = re.compile(r'(strickset|haekelset|stickpackung|anleitung|-set-|^set-|buch|heft|nadel)', re.I)


def candidates():
    s = get(BASE + '/sitemap.xml')
    sm = re.search(r'<loc>\s*([^<]*product-sitemap[^<]*)', s)
    slugs, src = {}, []
    if sm:
        code, b = fetch(sm.group(1).strip())
        if code in ('403', '429'): raise Blocked(sm.group(1) + ' -> ' + code)
        try: x = gzip.decompress(b).decode('utf-8', 'ignore')
        except Exception: x = b.decode('utf-8', 'ignore')
        for u in re.findall(r'<loc>\s*([^<\s]+)', x):
            sl = u.rstrip('/').split('/')[-1]
            if re.search(r'\d+(?:-\d+)?g-\d+(?:-\d+)?m$', sl) and not SKIP.search(sl):
                slugs[sl] = 'sitemap'
        src.append(sm.group(1).strip())
    n_sm = len(slugs)
    seen, todo = set(), [CAT]
    while todo:
        c = todo.pop(0)
        if c in seen: continue
        seen.add(c)
        p = get(c)
        for sl in re.findall(r'href="%s/([^"/?#]+)/\d+"' % re.escape(BASE), p):
            if not SKIP.search(sl): slugs.setdefault(sl, 'category')
        for u in re.findall(r'href="(%s[^"?#]+/)"' % re.escape(CAT), p):
            if u not in seen: todo.append(u)
    return slugs, n_sm, sorted(seen), src


def parse(sl, base=BASE, brand='Rico Design'):
    u = '%s/%s' % (base, sl)
    s = get(u)
    if not s: return None, 'no page'
    spec = {}
    for k, v in re.findall(r'<dt class="emz-expanded-description-title">(.*?)</dt>\s*<dd class="emz-expanded-description-text">(.*?)</dd>', s, re.S):
        k = txt(k).rstrip(':').strip()
        val = txt(v) or ', '.join(html.unescape(a) for a in re.findall(r'<img[^>]*title="([^"]*)"', v))
        if k and val: spec[k] = val
    bc = [txt(x) for x in re.findall(r'<li class="breadcrumb-item"[^>]*>(.*?)</li>', s, re.S)]
    bc = [re.sub(r'\s*Pfeil.*$', '', b) for b in bc if b]
    if 'Lauflänge in m' not in spec and 'Grammatur' not in spec:
        return None, 'no yarn spec (%s)' % ' > '.join(bc)
    if base == BASE and 'Alle Garne' not in bc:      # 자수·매듭(Knüpfen)용 실 등은 뜨개실이 아니다
        return None, 'not in the knitting-yarn category (%s)' % ' > '.join(bc)
    h1 = re.search(r'<h1[^>]*itemprop="name"[^>]*>(.*?)</h1>', s, re.S)
    parts = [txt(x) for x in re.split(r'<br\s*/?>', h1.group(1))] if h1 else []
    name = parts[0] if parts else sl
    colors, used = [], set()
    for blk in re.findall(r'<div class="product-detail-configurator-option[ "].*?(?=<div class="product-detail-configurator-option[ "]|</form>)', s, re.S):
        no = re.search(r'option-colour-number">(.*?)</span>', blk, re.S)
        nm = re.search(r'option-name">(.*?)</span>', blk, re.S) or re.search(r'<label[^>]*title="([^"]*)"', blk)
        im = re.search(r'<img[^>]*src="([^"]+)"', blk)
        im8 = re.search(r'(https://[^\s",]+_800x800\.[a-zA-Z]+)', blk)
        if not (no or nm): continue
        c = {'no': txt(no.group(1)) if no else '', 'name': txt(nm.group(1)) if nm else '',
             'img': html.unescape(im.group(1)) if im else None, 'img_800': html.unescape(im8.group(1)) if im8 else None, 'img_file': None}
        k = (c['no'], c['name'])
        if k in used: continue
        used.add(k); colors.append(c)
    g = re.search(r'gallery-slider-image[^>]*data-full-image="([^"]+)"', s) or re.search(r'data-full-image="([^"]+)"', s)
    pr = re.search(r'<p class="product-detail-price"[^>]*>(.*?)</p>', s, re.S)
    unit = re.search(r'<div class="product-detail-price-unit">(.*?)</div>', s, re.S)
    d = re.search(r'emz-description-box">(.*?)</div>', s, re.S)
    lm = re.sub(r'\s', '', spec.get('Lauflänge in m', '')).replace(',', '.')
    try: m = float(lm) if re.fullmatch(r'\d+(\.\d+)?', lm) else None
    except ValueError: m = None
    if m is not None and not 5 <= m <= 3000: m = None
    og = re.search(r'Made in [A-Z][A-Za-z]+(?: [A-Z][A-Za-z]+)?', txt(d.group(1))) if d else None
    wc = None
    for key in ('nach Garnstärke',):
        if key in bc and bc.index(key) + 1 < len(bc):
            wc = bc[bc.index(key) + 1]
    return {
        'country': 'DE', 'brand': brand, 'slug': sl, 'name': name, 'source_url': u,
        'lead': parts[1] if len(parts) > 1 else '', 'desc': txt(d.group(1))[:700] if d else '',
        'spec_raw': spec,
        'ball_g': num_g(spec.get('Grammatur')), 'ball_m': m,
        'fibers': fibers(spec.get('Material')), 'fibers_raw': spec.get('Material'),
        'needle_knit': spec.get('Nadelstärke in mm'), 'needle_crochet': None,
        'gauge': spec.get('Maschenprobe'), 'weight_class_raw': wc,
        'price_raw': ' | '.join(x for x in [txt(pr.group(1)) if pr else '', txt(unit.group(1)) if unit else ''] if x) or None,
        'origin_raw': og.group(0) if og else None, 'discontinued': False, 'category_raw': ' > '.join(bc) or None,
        'img_main': html.unescape(g.group(1)) if g else None, 'img_main_file': None, 'colors': colors,
    }, None


def main():
    d = out_dir(KEY)
    notes, out = [], []
    try:
        slugs, n_sm, cats, src = candidates()
        print('Rico candidates', len(slugs), '(sitemap g-m', n_sm, ', categories read', len(cats), ')', flush=True)
        for i, sl in enumerate(sorted(slugs)):
            y, why = parse(sl)
            if not y:
                notes.append('skip %s: %s' % (sl, why)); continue
            y['img_main_file'], _ = save_jpg([re.sub(r'/media/(.*)\.(\w+)$', r'/thumbnail/\1_800x800.\2', y['img_main'] or ''), y['img_main']] if y['img_main'] else None, d, sl + '_main.jpg')
            used = set()
            for c in y['colors']:
                c['img_file'], _ = save_jpg([c.pop('img_800'), c['img']], d, color_file(sl, c['no'], c['name'], used))
            out.append(y)
            if i % 10 == 0:
                print('  ', i, y['name'], y['ball_g'], y['ball_m'], len(y['colors']), flush=True)
                write(d, out)
    except Blocked as e:
        notes.append('BLOCKED: %s' % e)
    write(d, out)
    summary(KEY, d, out, notes)


if __name__ == '__main__': main()
