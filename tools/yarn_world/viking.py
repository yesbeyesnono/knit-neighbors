# -*- coding: utf-8 -*-
"""노르웨이 Viking Garn 공식 사이트(viking-garn.no — 옛 주소 vikinggarn.no 는 410)의 뜨개실 규격·사진·색 수집.
   목록: /garn/viking-garn · /garn/snorre-collection · /garn/snorre-exclusive-collection 의 실 링크
   상세: 실 페이지에 실려 오는 상품 자료(umwAssets['uc…-productview']) — 기호 칸(customFields)·색 변형·사진
   robots.txt 의 Disallow(/sok · /handlekurv · /min-side 등)에 걸리는 주소는 쓰지 않는다.
   결과: resources/yarn_world/world/viking/yarns.json + img/
   실행: python tools/yarn_world/viking.py"""
import re, json, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _world import get, txt, num_g, num_m, save_jpg, color_file, out_dir, write, summary, fix_url, slugify, Blocked

KEY, BRAND, BASE = 'viking', 'Viking Garn', 'https://www.viking-garn.no'
LISTS = ['/garn/viking-garn', '/garn/snorre-collection', '/garn/snorre-exclusive-collection']


def fibers_no(s):
    out = {}
    for p, n in re.findall(r'(\d+(?:[.,]\d+)?)\s*%\s*([^%\d,.;()]+?)(?=\s*(?:,|\.|;|\(|\bog\b|\bmed\b|\d|$))', s or ''):
        n = n.strip(' -:')
        if n:
            out[n] = float(p.replace(',', '.')) if re.search(r'[.,]', p) else int(p)
    return out


def parse(href):
    u = BASE + href
    s = get(fix_url(u))
    m = re.search(r"w\.umwAssets\['uc\d+-productview'\] = ", s)
    if not m:
        return None, 'no product data'
    try:
        p = json.JSONDecoder().raw_decode(s[m.end():])[0][0]
    except Exception:
        return None, 'product data unreadable'
    spec = {}
    for c in p.get('customFields') or []:
        v = c.get('guiFriendlyValue')
        if v not in (None, '', '-') and c.get('alias') != 'farge':
            spec[c.get('label') or c.get('alias')] = str(v).strip()
    ll = (spec.get('Løpelengde') or '').replace('gr', 'g')
    if not ll and not spec.get('Strikkepinne'):
        return None, 'no yarn fields (length/needle)'
    desc = txt(p.get('content'))
    fsent = next((x.strip() for x in re.split(r'(?<=[.!])\s+', desc) if re.search(r'\d\s*%', x)), None)
    rel = p.get('relatedImages') or []
    by_pid = dict((vp['productId'], vp) for vp in p.get('variantProducts') or [])
    vid_pid = {}
    for vp in p.get('variantProducts') or []:
        for vid in vp.get('variants') or []:
            vid_pid.setdefault(vid, vp['productId'])
    colors = []
    for vt in p.get('variantTypes') or []:
        if (vt.get('name') or '').lower() != 'farge':
            continue
        for v in vt.get('variants') or []:
            vp = by_pid.get(vid_pid.get(v['id'])) or {}
            no = str(v.get('name') or '').strip()
            sw = next((r.get('fullSizeUrl') for r in rel if re.search(r'[ _]%s[ ._]' % re.escape(no), r.get('title') or '')), None) if no else None
            c = {'no': no, 'name': (v.get('altName') or '').strip(),
                 'img': fix_url(vp.get('imageUrl'), BASE) if vp.get('imageUrl') else (fix_url(sw, BASE) if sw else None),
                 'img_swatch': fix_url(sw, BASE) if sw else None, 'img_file': None}
            mm = re.match(r'^(\d+[A-Za-z]?)\s+(.+)$', c['no'])     # 번호 칸에 '500 Hvit' 처럼 이름까지 든 실
            if mm:
                c['no'], c['name'] = mm.group(1), mm.group(2)
            c['name'] = c['name'].strip(' -')
            if vp and vp.get('isAvailable') is False:
                c['available'] = False
            colors.append(c)
    mi = (p.get('mainImage') or {}).get('fullSizeUrl')
    return {
        'country': 'NO', 'brand': BRAND, 'slug': slugify(href.split('/garn/', 1)[1]), 'name': (p.get('title') or '').strip(), 'source_url': u,
        'lead': (desc.split('. ')[0] + '.')[:300] if desc else '', 'desc': desc[:700], 'spec_raw': spec,
        'ball_g': num_g(ll.split('=')[0]) if '=' in ll else num_g(ll), 'ball_m': num_m(ll.split('=')[-1]),
        'fibers': fibers_no(fsent), 'fibers_raw': fsent,
        'needle_knit': spec.get('Strikkepinne'), 'needle_crochet': spec.get('Heklenål'), 'gauge': spec.get('Strikkefasthet'),
        'weight_class_raw': None, 'price_raw': (p.get('sellPrice') or {}).get('formatted'), 'origin_raw': None,
        'discontinued': False,
        'prodno': p.get('prodno'),
        'img_main': fix_url(mi, BASE) if mi else None, 'img_main_file': None, 'colors': colors,
    }, None


def main():
    d = out_dir(KEY)
    notes, out = [], []
    try:
        hrefs = []
        for l in LISTS:
            s = get(BASE + l)
            s = re.sub(r'<script.*?</script>', '', s, flags=re.S)
            for h in re.findall(r'href="(%s/[^"#?]+)"' % re.escape(l), s):
                if h not in hrefs:
                    hrefs.append(h)
        print(BRAND, 'list', len(hrefs), flush=True)
        for i, h in enumerate(hrefs):
            y, why = parse(h)
            if not y:
                notes.append('skipped %s (%s)' % (h, why)); continue
            y['img_main_file'], _ = save_jpg(y['img_main'], d, '%s_main.jpg' % y['slug'])
            used = set()
            for c in y['colors']:
                c['img_file'], _ = save_jpg([c['img'], c['img_swatch']], d, color_file(y['slug'], c['no'], c['name'], used))
            out.append(y)
            write(d, out)
            print('  %d/%d %s | %s g %s m | %d colours' % (i + 1, len(hrefs), y['name'], y['ball_g'], y['ball_m'], len(y['colors'])), flush=True)
    except Blocked as e:
        notes.append('STOPPED (blocked): %s' % e)
    notes.append('fibre content has no field on this site: fibers_raw is the first sentence of the description that contains a percentage')
    write(d, out)
    summary(KEY, d, out, notes)


if __name__ == '__main__':
    main()
