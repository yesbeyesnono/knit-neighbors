# -*- coding: utf-8 -*-
"""네덜란드 Lammy Yarns 공식 사이트(lammyyarns.com — lammy.nl 은 다른 가게로 넘어감)의 뜨개실 규격·사진·색 수집.
   목록: 공개 상점 API 의 분류 목록(/wp-json/wc/store/v1/products/categories) — 실 묶음 5개(Fantasie·Haakkatoen·Katoenen·Klassieke·Aanbiedingen)의 하위 분류 = 실 하나
   상세: /product-categorie/<묶음>/<slug>/ 페이지에 든 window.lammyYarnsData (규격 + 색 전체). 색 이름은 없고 번호뿐. 가격은 로그인 뒤에만 보여 읽지 않음.
   결과: resources/yarn_world/world/lammy/yarns.json + img/
   실행: python tools/yarn_world/lammy.py"""
import re, html, sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _world import get, txt, fibers, num_g, num_m, save_jpg, color_file, out_dir, write, summary, Blocked

KEY, BRAND, BASE = 'lammy', 'Lammy Yarns', 'https://lammyyarns.com'
CATS_URL = BASE + '/wp-json/wc/store/v1/products/categories?per_page=100&page=%d'
TOPS = ['klassieke-garens', 'katoenen-garens', 'fantasie-garens', 'haakkatoen', 'aanbiedingen']
NOT_YARN = re.compile(r'naald|aig-|draagtas|patronenboek', re.I)


def listing():
    cats = []
    for page in (1, 2, 3):
        b = get(CATS_URL % page)
        try:
            d = json.loads(b) if b else []
        except Exception:
            d = []
        cats += d
        if len(d) < 100:
            break
    top = {c['id']: c for c in cats if c['parent'] == 0 and c['slug'] in TOPS}
    out = []
    for t in TOPS:
        for c in cats:
            if c['parent'] in top and top[c['parent']]['slug'] == t and c.get('count') and not NOT_YARN.search(c['slug']):
                out.append((t, top[c['parent']]['name'], c))
    return out


def big(u):
    """i0.wp.com 주소의 크기 꼬리를 긴 변 800 으로."""
    return (u.split('?')[0] + '?w=800&ssl=1') if u and 'wp.com/' in u else u


def parse(top_slug, top_name, c):
    u = '%s/product-categorie/%s/%s/' % (BASE, top_slug, c['slug'])
    s = get(u)
    m = re.search(r'lammyYarnsData\s*=\s*', s)
    if not m:
        return None, 'no page data'
    try:
        d, _ = json.JSONDecoder().raw_decode(s[m.end():])
    except Exception:
        return None, 'page data unreadable'
    cat = d.get('category') or {}
    sp = cat.get('specs') or {}
    labels = [('gewicht', 'Gewicht'), ('lengte', 'Lengte'), ('materiaal', 'Materiaal'), ('naalddikte', 'Naalddikte')]
    spec = {lab: txt(sp.get(k)) for k, lab in labels if txt(sp.get(k))}
    comp = re.sub(r'\s*•\s*', ' ', spec.get('Materiaal') or '').strip() or None
    desc = txt(cat.get('description_html') or cat.get('description') or c.get('description'))
    slug = c['slug'] if top_slug != 'aanbiedingen' else 'aanbieding-' + c['slug']
    hero = (cat.get('hero') or {}).get('image') or cat.get('image') or ((c.get('image') or {}).get('src'))
    colors = []
    for p in d.get('products') or []:
        nm = txt(p.get('name'))
        isno = bool(re.match(r'^[0-9A-Za-z][0-9A-Za-z\-./ ]{0,11}$', nm)) and bool(re.search(r'\d', nm))
        colors.append({'no': nm if isno else '', 'name': None if isno else nm, 'img': big(p.get('image')), 'img_thumb': p.get('image'), 'img_file': None})
    g, mt = num_g(spec.get('Gewicht')), num_m(spec.get('Lengte'))
    f = fibers(comp)
    if f and abs(sum(f.values()) - 100) > 1:
        f = {}
    return {
        'country': 'NL', 'brand': BRAND, 'slug': slug, 'name': txt(cat.get('name') or c.get('name')), 'source_url': u,
        'lead': desc.split('. ')[0][:300] if desc else '', 'desc': desc[:700],
        'spec_raw': spec,
        'ball_g': g, 'ball_m': mt,
        'fibers': f, 'fibers_raw': spec.get('Materiaal'),
        'needle_knit': spec.get('Naalddikte'), 'needle_crochet': None, 'gauge': None,
        'weight_class_raw': None, 'price_raw': None, 'origin_raw': None, 'discontinued': False,
        'section_raw': top_name, 'clearance': top_slug == 'aanbiedingen',
        'img_main': big(hero), 'img_main_alt': hero, 'img_main_file': None, 'colors': colors,
    }, None


def main():
    d = out_dir(KEY)
    notes, out = [], []
    try:
        lst = listing()
        print(BRAND, 'list', len(lst), flush=True)
        for i, (ts, tn, c) in enumerate(lst):
            y, why = parse(ts, tn, c)
            if not y:
                notes.append('skipped %s/%s (%s)' % (ts, c['slug'], why)); continue
            sl = y['slug']
            y['img_main_file'], _ = save_jpg([y['img_main'], y.pop('img_main_alt')], d, '%s_main.jpg' % sl)
            used = set()
            for col in y['colors']:
                col['img_file'], _ = save_jpg([col['img'], col.pop('img_thumb', None)], d, color_file(sl, col['no'], col['name'] or '', used))
            out.append(y)
            write(d, out)
            print('  %d/%d %s | %s g %s m | %s | %d colours%s' % (i + 1, len(lst), y['name'], y['ball_g'], y['ball_m'], y['fibers'], len(y['colors']),
                                                               ' | aanbieding' if y['clearance'] else ''), flush=True)
    except Blocked as e:
        notes.append('STOPPED (blocked): %s' % e)
    write(d, out)
    notes.append('colour names: site lists numbers only; prices only after login (not read)')
    summary(KEY, d, out, notes)


if __name__ == '__main__':
    main()
