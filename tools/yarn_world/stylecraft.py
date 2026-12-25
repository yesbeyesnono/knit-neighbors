# -*- coding: utf-8 -*-
"""영국 Stylecraft 공식 사이트(stylecraft-yarns.co.uk)의 뜨개실 규격·사진·색 수집.
   목록: /yarns (지금 파는 실) + sitemap.xml 에만 남아 있는 /yarns/<slug>(페이지가 열릴 때만, listed=false)
   상세: /yarns/<slug>?&offset=1000 (색 전체가 한 페이지에)
   결과: resources/yarn_world/world/stylecraft/yarns.json + img/
   실행: python tools/yarn_world/stylecraft.py"""
import re, html, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _world import get, txt, fibers, num_g, num_m, save_jpg, color_file, fix_url, out_dir, write, summary, Blocked

KEY, BRAND, BASE = 'stylecraft', 'Stylecraft', 'https://www.stylecraft-yarns.co.uk'
LIST_URL, SITEMAP = BASE + '/yarns', BASE + '/sitemap.xml'


def listing():
    s = get(LIST_URL)
    out = {}
    for blk in re.split(r'(?=<div class="subsection-item product-item yarn-type")', s)[1:]:
        m = re.search(r'<a href="/yarns/([a-z0-9\-]+)"[^>]*class="img-link"[^>]*>\s*<img src="([^"]+)"', blk)
        if not m:
            continue
        t = re.search(r'<h3>\s*<a[^>]*>(.*?)</a>', blk, re.S)
        w = re.search(r'</h3>\s*<p>(.*?)</p>', blk, re.S)
        icon = re.search(r'class="item-icon[^"]*">(.*?)</div>', blk, re.S)
        out[m.group(1)] = {'img': fix_url(m.group(2), BASE), 'title': txt(t.group(1)) if t else '', 'weight': txt(w.group(1)) if w else '',
                           'icon': txt(icon.group(1)) if icon else ''}
    extra = []
    sm = get(SITEMAP)
    for sl in sorted(set(re.findall(r'<loc>https?://(?:www\.)?stylecraft-yarns\.co\.uk/yarns/([a-z0-9\-]+)</loc>', sm))):
        if sl not in out:
            extra.append(sl)
    return out, extra


def parse(slug, li):
    u = '%s/yarns/%s' % (BASE, slug)
    s = get(u + '?&offset=1000')
    if 'yarn-info-holder' not in s:
        return None, 'no yarn info (page missing)'
    h1 = re.search(r'<h1>(.*?)</h1>', s, re.S)
    name = txt(h1.group(1)) if h1 else (li or {}).get('title') or slug
    d = re.search(r'<h1>.*?</h1>\s*((?:<p>.*?</p>\s*)+)', s, re.S)
    desc = txt(d.group(1)) if d else ''
    spec = {}
    care = re.search(r'<p class="yarn-care">(.*?)</p>', s, re.S)
    if care:
        for k, v in re.findall(r'<strong>\s*(.*?)\s*:?\s*</strong>\s*(.*?)(?=<strong>|$)', care.group(1), re.S):
            if txt(k):
                spec[txt(k).rstrip(':').strip()] = txt(v)
    for v, k in re.findall(r'<p class="yarn-data">(.*?)</p>\s*<p>(.*?)</p>', s, re.S):
        if txt(k):
            spec[txt(k)] = txt(v)
    gauge = next((v for k, v in spec.items() if k.lower().startswith('tension')), None)
    colors = []
    for blk in re.split(r'(?=<div class="subsection-item product-item yarn" )', s)[1:]:
        blk = blk[:3000]
        nm = re.search(r'<h3>(.*?)</h3>', blk, re.S)
        if not nm:
            continue
        head = blk[:nm.start()]
        no = re.search(r'data-product="([^"]*)"', head)
        src = re.search(r'<img[^>]*\ssrc="([^"]+)"', head)
        ep = re.search(r'<img[^>]*\sdata-ep="([^"]+)"', head)
        im = (src.group(1) if src else None, ep.group(1) if ep else None)
        icon = re.search(r'class="item-icon[^"]*">(.*?)</div>', head, re.S)
        lab = re.search(r'</h3>\s*<p>(.*?)</p>', blk, re.S)
        labno = (txt(lab.group(1)).split() or [''])[-1] if lab else ''
        c = {'no': labno if re.search(r'\d', labno) else (no.group(1) if no else '').strip(), 'name': txt(nm.group(1)),
             'label': txt(lab.group(1)) if lab else None,
             'img': fix_url(im[1] or im[0], BASE), 'img_thumb': fix_url(im[0], BASE), 'img_file': None}
        if icon and txt(icon.group(1)):
            c['note'] = txt(icon.group(1))
        colors.append(c)
    og = re.search(r'<meta[^>]+property="og:image"[^>]+content="([^"]+)"', s)
    return {
        'country': 'GB', 'brand': BRAND, 'slug': slug, 'name': name, 'source_url': u,
        'lead': desc.split('. ')[0][:200] if desc else '', 'desc': desc[:700],
        'spec_raw': spec,
        'ball_g': num_g(spec.get('Ball Weight')), 'ball_m': num_m(spec.get('Meterage')),
        'fibers': fibers(spec.get('Composition')), 'fibers_raw': spec.get('Composition'),
        'needle_knit': spec.get('Needle Size'), 'needle_crochet': spec.get('Hook Size'), 'gauge': gauge,
        'weight_class_raw': spec.get('Yarn Weight') or (li or {}).get('weight') or None,
        'price_raw': None, 'discontinued': False, 'listed': li is not None,
        'notice': (li or {}).get('icon') or None,
        'img_main': (li or {}).get('img') or (fix_url(html.unescape(og.group(1)), BASE) if og else None),
        'img_main_file': None, 'colors': colors,
    }, None


def main():
    d = out_dir(KEY)
    notes, out = [], []
    try:
        lst, extra = listing()
        print(BRAND, 'listed', len(lst), 'sitemap-only', len(extra), flush=True)
        todo = [(sl, lst[sl]) for sl in lst] + [(sl, None) for sl in extra]
        for i, (sl, li) in enumerate(todo):
            y, why = parse(sl, li)
            if not y:
                notes.append('skipped %s (%s)' % (sl, why)); continue
            y['img_main_file'], _ = save_jpg(y['img_main'], d, '%s_main.jpg' % sl)
            used = set()
            for c in y['colors']:
                c['img_file'], _ = save_jpg([c['img'], c.pop('img_thumb', None)], d, color_file(sl, c['no'], c['name'], used))
            out.append(y)
            write(d, out)
            print('  %d/%d %s | %s g %s m | %d colours%s' % (i + 1, len(todo), y['name'], y['ball_g'], y['ball_m'], len(y['colors']),
                                                           '' if li else ' | sitemap-only'), flush=True)
    except Blocked as e:
        notes.append('STOPPED (blocked): %s' % e)
    write(d, out)
    summary(KEY, d, out, notes)


if __name__ == '__main__':
    main()
