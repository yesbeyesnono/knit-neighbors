# -*- coding: utf-8 -*-
"""스페인 Valeria Lanas(Valeria di Roma 브랜드의 회사) 공식 사이트(valerialanas.com)의 뜨개실 규격·사진·색 수집.
   목록: /en/wools-and-yarns/<분류>/ 다섯 쪽(robots.txt 가 /page/ 쪽 넘김을 막아 첫 쪽만 — 지금은 쪽 넘김이 없다)
   상세: /en/wools-and-yarns/<분류>/<slug>/ — Specifications 글 + 'Colors. References' 색 칸(Ref. 번호, 이름 없음)
   (valeriadiroma.com 은 403 이라 쓰지 않음)
   결과: resources/yarn_world/world/valeria/yarns.json + img/
   실행: python tools/yarn_world/valeria.py"""
import re, html, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _world import get, txt, save_jpg, color_file, out_dir, write, summary, Blocked
from _tr import fibers_any, rng

KEY, BRAND, BASE = 'valeria', 'Valeria di Roma', 'https://www.valerialanas.com'
CATS = ['autumn-winter', 'spring-summer', 'babys', 'timeless-yarns-and-wools', 'more-wools']


def listing():
    out, seen = [], set()
    for c in CATS:
        s = get('%s/en/wools-and-yarns/%s/' % (BASE, c))
        for cat, sl in re.findall(r'href="https://www\.valerialanas\.com/en/wools-and-yarns/([a-z0-9\-]+)/([a-z0-9\-]+)/"', s):
            if sl not in seen:
                seen.add(sl); out.append((cat, sl))
    return out


def num(pat, s):
    m = re.search(pat, s or '', re.I)
    return float(m.group(1).replace(',', '.')) if m else None


def parse(cat, slug):
    u = '%s/en/wools-and-yarns/%s/%s/' % (BASE, cat, slug)
    s = get(u)
    h1 = re.search(r'<h1[^>]*>(.*?)</h1>', s, re.S)
    if not h1:
        return None, 'no title'
    spec = {}
    i = s.find('Specifications')
    sp = re.search(r'<p>(.*?)</p>', s[i:i + 6000], re.S) if i > 0 else None
    if sp:
        for line in re.split(r'<br\s*/?>', sp.group(1)):
            t = txt(line)
            if ':' in t:
                k, v = t.split(':', 1)
                spec[k.strip()] = v.strip()
    ft = re.search(r'widget-theme-post-featured-image.*?<img[^>]*?src="([^"]+)"', s, re.S)
    dm = re.search(r'data-widget_type="text-editor\.default">\s*<div class="elementor-widget-container">\s*(<p>.*?)</div>', s, re.S)
    desc = txt(dm.group(1)) if dm else ''
    colors, seen = [], set()
    j = s.find('Colors. References')
    if j > 0:
        for img, ref in re.findall(r'background-image: url\(([^)]+)\);"[^>]*></div>.*?<h4[^>]*>\s*(.*?)\s*</h4>', s[j:], re.S):
            ref = txt(ref)
            no = re.sub(r'^Ref\.?\s*:?\s*', '', ref).strip()
            if not no or no in seen:
                continue
            seen.add(no)
            colors.append({'no': no, 'name': '', 'label': ref, 'img': html.unescape(img.strip('\'"')), 'img_file': None})
    og = re.search(r'<meta property="og:image" content="([^"]+)"', s)
    comp = spec.get('Composition')
    if not spec and not colors:
        return None, 'no specifications / colours'
    return {
        'country': 'ES', 'brand': BRAND, 'slug': slug, 'name': txt(h1.group(1)), 'source_url': u,
        'lead': desc.split('. ')[0][:200], 'desc': desc[:900],
        'spec_raw': spec,
        'ball_g': rng(num(r'(\d+(?:[.,]\d+)?)\s*gr', spec.get('Weight')), 5, 1000),
        'ball_m': rng(num(r'(\d+(?:[.,]\d+)?)\s*m\b', spec.get('Dimensions')), 5, 3000),
        'fibers': fibers_any(comp), 'fibers_raw': comp,
        'needle_knit': spec.get('Needles') or spec.get('Needle'), 'needle_crochet': spec.get('Crochet') or spec.get('Hook'),
        'gauge': spec.get('Gauge') or spec.get('Sample'),
        'weight_class_raw': None, 'price_raw': None, 'origin_raw': None, 'discontinued': False, 'category': cat,
        'img_main': html.unescape(ft.group(1)) if ft else (html.unescape(og.group(1)) if og else (colors[0]['img'] if colors else None)), 'img_main_file': None, 'colors': colors,
    }, None


def main():
    d = out_dir(KEY)
    notes, out = [], []
    try:
        lst = listing()
        print(BRAND, 'listed', len(lst), flush=True)
        for i, (cat, sl) in enumerate(lst):
            y, why = parse(cat, sl)
            if not y:
                notes.append('skipped %s (%s)' % (sl, why)); continue
            y['img_main_file'], _ = save_jpg(y['img_main'], d, '%s_main.jpg' % sl)
            used = set()
            for c in y['colors']:
                c['img_file'], _ = save_jpg(c['img'], d, color_file(sl, c['no'], c['name'], used))
            out.append(y)
            write(d, out)
            print('  %d/%d %s | %s g %s m | %s | %d colours | %s' % (i + 1, len(lst), y['name'], y['ball_g'], y['ball_m'], y['fibers'], len(y['colors']), list(y['spec_raw'])), flush=True)
    except Blocked as e:
        notes.append('STOPPED (blocked): %s' % e)
    write(d, out)
    summary(KEY, d, out, notes)


if __name__ == '__main__':
    main()
