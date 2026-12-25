# -*- coding: utf-8 -*-
"""튀르키예 Himalaya 공식 사이트(himalaya.com.tr)의 뜨개실 규격·사진·색 수집.
   목록: /el-orgu-ipligi.html (+ 2_ · 3_ · … 쪽) · 상세: /<slug>.html (PRODUCT FEATURES + 색 목록)
   색 사진은 작은 것(165px)과 원본뿐이라 원본을 받아 800px 로 줄여 저장한다.
   (himalayayarn.com 은 이 브랜드의 사이트가 아니라 쓰지 않음)
   결과: resources/yarn_world/world/himalaya/yarns.json + img/
   실행: python tools/yarn_world/himalaya.py"""
import re, html, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _world import get, txt, save_jpg, color_file, fix_url, out_dir, write, summary, Blocked
from _tr import fibers_any, rng

KEY, BRAND, BASE = 'himalaya', 'Himalaya', 'https://www.himalaya.com.tr'
LIST = 'el-orgu-ipligi.html'


def listing():
    out, seen, page = [], set(), 1
    while page <= 12:
        s = get('%s/%s%s' % (BASE, '' if page == 1 else '%d_' % page, LIST))
        new = 0
        for href, img, cnt, nm in re.findall(
                r'<div class="product_item">\s*<a href="([^"]+\.html)">.*?<img src="([^"]+)".*?class="count-color"[^>]*>(.*?)</div>\s*<h1>(.*?)</h1>', s, re.S):
            sl = href[:-5]
            if sl in seen:
                continue
            seen.add(sl); new += 1
            out.append((sl, txt(nm), txt(cnt), img))
        if not new or ('%d_%s' % (page + 1, LIST)) not in s:
            break
        page += 1
    return out


def num(pat, s):
    m = re.search(pat, s or '', re.I)
    return float(m.group(1).replace(',', '.')) if m else None


def parse(slug, lname, lcount):
    u = '%s/%s.html' % (BASE, slug)
    s = get(u)
    i = s.find('class="product-features"')
    if i < 0:
        return None, 'no product features'
    j = s.find('class="product-description"', i)
    spec = {}
    for k, v in re.findall(r'<strong>(.*?)</strong>\s*<span>(.*?)</span>', s[i:j if j > 0 else i + 8000], re.S):
        k, v = txt(k), re.sub(r'^:\s*', '', txt(v))
        if k and v:
            spec[k] = v
    t = re.search(r'<title>(.*?)</title>', s, re.S)
    main = re.search(r'data-zoom-image="([^"]+)"', s)
    colors = []
    for th, lab in re.findall(r'<a href="javascript:urun_resim\(\d+\)">.*?<img src="([^"]+)"[^>]*>\s*</a>\s*<p class="text-center">(.*?)</p>', s, re.S):
        lab = txt(lab)
        m = re.match(r'^(\S+)\s*(?:\((.*)\))?\s*$', lab)
        no, nm = (m.group(1), m.group(2) or '') if m else (lab, '')
        colors.append({'no': no, 'name': nm, 'label': lab, 'img': fix_url(BASE + '/' + th.replace('/thumb_', '/', 1)),
                       'img_thumb': fix_url(BASE + '/' + th), 'img_file': None})
    # 칸 이름이 페이지마다 엇갈려 있어(혼용률이 'Product Content' 에 있기도 함) 값의 모양으로 찾는다
    comp = next((v for v in spec.values() if re.search(r'%\s*\d|\d\s*%', v)), None)
    tn = next((v for v in spec.values() if re.search(r'10\s*x\s*10', v, re.I)), None)
    return {
        'country': 'TR', 'brand': BRAND, 'slug': slug, 'name': (re.split(r'\s+-\s+Himalaya', txt(t.group(1)))[0] if t else '') or lname, 'source_url': u,
        'lead': spec.get('Possible Projects') or '', 'yarn_group_raw': next((v for k, v in spec.items() if k in ('Stitch Info', 'Mixture ( Materials )') and v not in (comp, tn)), None), 'desc': '',
        'spec_raw': spec,
        'ball_g': rng(num(r'(\d+(?:[.,]\d+)?)\s*g', spec.get('Weight of Ball')), 5, 1000),
        'ball_m': rng(num(r'(\d+(?:[.,]\d+)?)\s*m', spec.get('Length of Ball')), 5, 3000),
        'fibers': fibers_any(comp), 'fibers_raw': comp,
        'needle_knit': spec.get('Needle Size'), 'needle_crochet': spec.get('Crochet Size'),
        'gauge': tn,
        'weight_class_raw': spec.get('Tickness') or spec.get('Thickness'), 'price_raw': None, 'origin_raw': None,
        'discontinued': False, 'colors_listed_raw': lcount or None,
        'img_main': fix_url(BASE + '/' + main.group(1)) if main else None, 'img_main_file': None, 'colors': colors,
    }, None


def main():
    d = out_dir(KEY)
    notes, out = [], []
    try:
        lst = listing()
        print(BRAND, 'listed', len(lst), flush=True)
        for i, (sl, nm, cnt, img) in enumerate(lst):
            y, why = parse(sl, nm, cnt)
            if not y:
                notes.append('skipped %s (%s)' % (sl, why)); continue
            y['img_main_file'], _ = save_jpg([y['img_main'], fix_url(BASE + '/' + img)], d, '%s_main.jpg' % sl)
            used = set()
            for c in y['colors']:
                c['img_file'], _ = save_jpg([c['img'], c.pop('img_thumb', None)], d, color_file(sl, c['no'], c['name'], used))
            out.append(y)
            write(d, out)
            print('  %d/%d %s | %s g %s m | %s | %d colours' % (i + 1, len(lst), y['name'], y['ball_g'], y['ball_m'], y['fibers'], len(y['colors'])), flush=True)
    except Blocked as e:
        notes.append('STOPPED (blocked): %s' % e)
    write(d, out)
    summary(KEY, d, out, notes)


if __name__ == '__main__':
    main()
