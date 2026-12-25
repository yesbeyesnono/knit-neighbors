# -*- coding: utf-8 -*-
"""스웨덴 Järbo Garn 공식 사이트(jarbo.se)의 뜨개실 규격·사진·색 수집.
   목록: robots.txt 에 적힌 사이트맵에서 색 견본 사진(_ruta.jpg)이 달린 상품 + /jgarn 첫 화면의 상품
        (robots.txt 가 ?p= 를 막아 목록의 2쪽부터는 열지 않는다)
   상세: 상품 페이지의 규격 표(product-attribute-specs-table)와 색 자료(jsonConfig · jsonSwatchConfig)
   결과: resources/yarn_world/world/jarbo/yarns.json + img/
   실행: python tools/yarn_world/jarbo.py"""
import re, html, json, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _world import get, txt, fibers, num_g, num_m, save_jpg, color_file, out_dir, write, summary, Blocked

KEY, BRAND, BASE = 'jarbo', 'Järbo Garn', 'https://www.jarbo.se'
SITEMAP = BASE + '/media/sitemap/sitemap_jarbo.xml'
LIST_URL = BASE + '/jgarn'


def jblock(s, key):
    i = s.find('"%s"' % key)
    if i < 0:
        return {}
    try:
        return json.JSONDecoder().raw_decode(s[s.index('{', i):])[0]
    except Exception:
        return {}


def fibers_sv(s):
    out = {}
    for p, n in re.findall(r'(\d+(?:[.,]\d+)?)\s*%\s*([^,%;]+)', s or ''):
        n = n.strip(' .')
        if n:
            out[n] = float(p.replace(',', '.')) if re.search(r'[.,]', p) else int(p)
    return out


def candidates():
    urls = []
    sm = get(SITEMAP)
    for u in re.findall(r'<url>(.*?)</url>', sm, re.S):
        if '_ruta.' in u:
            urls.append(re.search(r'<loc>([^<]+)', u).group(1))
    n_sm = len(urls)
    lists = [LIST_URL] + [x for x in re.findall(r'<loc>(https://www\.jarbo\.se/jgarn/[^<]+)</loc>', sm) if x not in (LIST_URL,)]
    for l in lists:     # 분류 첫 화면만(robots.txt 가 ?p= 를 막음)
        g = get(l)
        for u in re.findall(r'class="product-item-link"\s+href="([^"]+)"', g):
            u = BASE + '/' + u.rstrip('/').rsplit('/', 1)[1]
            if u not in urls:
                urls.append(u)
    return urls, n_sm


def parse(u):
    s = get(u)
    if not s:
        return None, 'page not found'
    spec = {}
    for k, v in re.findall(r'<strong class="col label"[^>]*>(.*?)</strong>\s*<span class="col data"[^>]*>(.*?)</span>', s, re.S):
        spec[txt(k)] = txt(v)
    if not (spec.get('Nystanvikt') or spec.get('Meter per nystan')):
        return None, 'no ball weight/length in spec table'
    h1 = re.search(r'<h1[^>]*>(.*?)</h1>', s, re.S)
    name = txt(h1.group(1)) if h1 else ''
    dm = re.search(r'<div class="description-wrapper">(.*?)</div>', s, re.S)
    desc = txt(re.sub(r'<h3.*?</h3>', '', dm.group(1), flags=re.S)) if dm else ''
    og = re.search(r'<meta property="og:image" content="([^"]+)', s)
    jc, sw = jblock(s, 'jsonConfig'), jblock(s, 'jsonSwatchConfig')
    colors = []
    for aid, a in (jc.get('attributes') or {}).items():
        if a.get('code') != 'garn_color':
            continue
        for o in a.get('options') or []:
            pid = (o.get('products') or [None])[0]
            imgs = (jc.get('images') or {}).get(pid) or []
            main = next((i for i in imgs if i.get('isMain')), imgs[0] if imgs else {})
            swv = ((sw.get(aid) or {}).get(o['id']) or {}).get('value')
            c = {'no': (jc.get('skus') or {}).get(pid, ''), 'name': (o.get('label') or '').strip(),
                 'img': main.get('img') or swv, 'img_swatch': swv if swv and swv.startswith('http') else None, 'img_file': None}
            st = (jc.get('stockInfo') or {}).get(pid)
            if st is not None:
                c['in_stock'] = bool(st.get('is_in_stock'))
            colors.append(c)
    amt = ((jc.get('prices') or {}).get('finalPrice') or {}).get('amount')
    return {
        'country': 'SE', 'brand': BRAND, 'slug': u.rsplit('/', 1)[1], 'name': name, 'source_url': u,
        'lead': desc.split('. ')[0][:200] if desc else '', 'desc': desc[:700], 'spec_raw': spec,
        'ball_g': num_g(spec.get('Nystanvikt')), 'ball_m': num_m(spec.get('Meter per nystan')),
        'fibers': fibers_sv(spec.get('Fiberinnehåll')), 'fibers_raw': spec.get('Fiberinnehåll'),
        'needle_knit': spec.get('Rek. sticka'), 'needle_crochet': spec.get('Rek. virknål'),
        'gauge': spec.get('Stickfasthet'), 'weight_class_raw': spec.get('Garnviktsgrupp'),
        'price_raw': ('%g kr' % amt) if amt else None, 'origin_raw': spec.get('Tillverkningsland') or spec.get('Ursprungsland'),
        'discontinued': bool(re.search(r'utgå', name, re.I)),
        'img_main': og.group(1) if og else None, 'img_main_file': None, 'colors': colors,
    }, None


def main():
    d = out_dir(KEY)
    notes, out = [], []
    try:
        urls, n_sm = candidates()
        print(BRAND, 'candidates', len(urls), '(sitemap %d)' % n_sm, flush=True)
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
    write(d, out)
    summary(KEY, d, out, notes)


if __name__ == '__main__':
    main()
