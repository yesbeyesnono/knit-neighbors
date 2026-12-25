# -*- coding: utf-8 -*-
"""튀르키예 YarnArt 공식 사이트(yarnart.info)의 뜨개실 규격·사진·색 수집.
   목록: sitemap-en.xml 의 /en/products/<분류>/<slug> · 상세: 그 페이지(규격 + 색 카드)
   색 카드는 12개씩 — 나머지는 화면이 쓰는 공개 피드(/catalog-products/<id>?lang=en&page=N)로.
   색: 번호만 있고 이름은 없다.
   결과: resources/yarn_world/world/yarnart/yarns.json + img/
   실행: python tools/yarn_world/yarnart.py"""
import re, html, sys, os, json, urllib.parse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _world import get, txt, num_g, num_m, save_jpg, color_file, fix_url, out_dir, write, summary, Blocked
from _tr import cget, fibers_any

KEY, BRAND, BASE = 'yarnart', 'YarnArt', 'https://yarnart.info'
SITEMAP = BASE + '/sitemap-en.xml'


def listing():
    s = get(SITEMAP)
    seen, out = set(), []
    for l in re.findall(r'<loc>https://yarnart\.info/en/products/([^<]+)</loc>', s):
        p = urllib.parse.unquote(l).strip('/').split('/')
        if len(p) >= 2 and p[1] not in seen:
            seen.add(p[1]); out.append((p[0], p[1]))
    return out


def cards(h):
    out = []
    for blk in re.split(r'(?=<a href="[^"]*" class="ya-color-card)', h)[1:]:
        code = re.search(r'ya-color-card__code">(.*?)</p>', blk, re.S)
        imgs = re.findall(r'<img\s+src="([^"]+)"', blk)
        if not code or not imgs:
            continue
        out.append({'no': txt(code.group(1)), 'name': '', 'img': imgs[0], 'img_detail': imgs[1] if len(imgs) > 1 else None, 'img_file': None})
    return out


def big(u):
    return re.sub(r'/img/\d+x\d+/', '/img/800x800/', u) if u else None


def parse(cat, slug):
    u = '%s/en/products/%s/%s' % (BASE, urllib.parse.quote(cat), urllib.parse.quote(slug))
    s = get(u)
    h1 = re.search(r'<h1 class="ya-catalog__title">(.*?)</h1>', s, re.S)
    if not h1:
        return None, 'no product title'
    spec = {}
    for k, v in re.findall(r'<dt>(.*?)</dt>\s*<dd>(.*?)</dd>', s, re.S):
        if txt(k):
            spec[txt(k)] = txt(v)
    desc = re.search(r'<p class="ya-catalog__desc-text">(.*?)</p>', s, re.S)
    desc = txt(desc.group(1)) if desc else ''
    colors = cards(s)
    cfg = re.search(r'id="ya-catalog-scroll-config">(.*?)</script>', s, re.S)
    if cfg:
        cfg = json.loads(html.unescape(cfg.group(1)))
        page, more = cfg.get('nextPage') or 2, cfg.get('hasMore')
        while more and page < 80:
            b = cget(cfg['feedUrl'] + ('&' if '?' in cfg['feedUrl'] else '?') + 'page=%d' % page, ['-H', 'Accept: application/json'])
            try:
                j = json.loads(b)
            except Exception:
                break
            colors += cards(j.get('html') or '')
            more, page = j.get('hasMore'), j.get('nextPage') or page + 1
    seen, cl = set(), []
    for c in colors:
        if c['no'] in seen:
            continue
        seen.add(c['no']); cl.append(c)
    wl = next((v for k, v in spec.items() if k.lower().startswith('weight')), '')
    mm = re.search(r'(?<![\d.])(\d+(?:\.\d+)?)\s*m(?![a-z])', wl)          # '50g / 1.76oz - 160m / 174yds' · '50 g / 130 m'
    ball_m = float(mm.group(1)) if mm and 5 <= float(mm.group(1)) <= 3000 else None
    og = re.search(r'<meta property="og:image" content="([^"]+)"', s)
    bc = re.search(r'"position":3,"name":"([^"]+)"', s)
    comp = spec.get('Composition') or next((v for k, v in spec.items() if k.lower().startswith('mixture')), None)
    return {
        'country': 'TR', 'brand': BRAND, 'slug': slug, 'name': txt(h1.group(1)), 'source_url': u,
        'lead': desc.split('. ')[0][:200], 'desc': desc[:900],
        'spec_raw': spec,
        'ball_g': num_g(wl), 'ball_m': ball_m,
        'fibers': fibers_any(comp), 'fibers_raw': comp,
        'needle_knit': spec.get('Needle Size'), 'needle_crochet': spec.get('Hook Size'),
        'gauge': spec.get('Gauge (Needle)') or spec.get('Gauge (Hook)'),
        'weight_class_raw': spec.get('Yarn Type'), 'price_raw': None, 'origin_raw': None,
        'discontinued': False, 'category': bc.group(1) if bc else cat,
        'img_main': html.unescape(og.group(1)) if og else None, 'img_main_file': None, 'colors': cl,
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
                notes.append('skipped %s/%s (%s)' % (cat, sl, why)); continue
            fs = re.sub(r'[^0-9a-z\-]+', '-', sl.lower()).strip('-') or 'y%d' % i
            y['img_main_file'], _ = save_jpg(y['img_main'], d, '%s_main.jpg' % fs)
            used = set()
            for c in y['colors']:
                c['img_file'], _ = save_jpg([big(c['img']), c['img']], d, color_file(fs, c['no'], c['name'], used))
                c['img'] = big(c['img'])
            out.append(y)
            write(d, out)
            print('  %d/%d %s | %s g %s m | %s | %d colours' % (i + 1, len(lst), y['name'], y['ball_g'], y['ball_m'], y['fibers'], len(y['colors'])), flush=True)
    except Blocked as e:
        notes.append('STOPPED (blocked): %s' % e)
    write(d, out)
    summary(KEY, d, out, notes)


if __name__ == '__main__':
    main()
