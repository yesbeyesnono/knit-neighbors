# -*- coding: utf-8 -*-
"""포르투갈 Rosários 4 공식 사이트(rosarios4.com, WooCommerce)의 뜨개실 규격·사진·색 수집.
   목록: /wp-sitemap-posts-product-1.xml 의 /montra/<slug>/ (도안·키트·바늘·잡지도 섞여 있어
        영어 페이지의 분류 줄과 '색 고르기 + Composition' 이 있는 것만 실로 침)
   상세: /en/montra/<slug>/ (없으면 포르투갈어 페이지). 색은 번호만 있고 이름은 없다.
   본 페이지에서 뽑은 것은 _cache.jsonl 에 쌓아 다시 돌릴 때 건너뛴다.
   결과: resources/yarn_world/world/rosarios4/yarns.json + img/
   실행: python tools/yarn_world/rosarios4.py"""
import re, html, sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _world import get, txt, save_jpg, color_file, out_dir, write, summary, Blocked
from _tr import fibers_any, rng

KEY, BRAND, BASE = 'rosarios4', 'Rosários 4', 'https://rosarios4.com'
SITEMAP = BASE + '/wp-sitemap-posts-product-1.xml'
NOT_YARN = re.compile(r'model|modelo|kit|accessor|acess|needle|agulha|magazin|revista|book|livro|canvas|tela|tear', re.I)


def extract(slug):
    u = '%s/en/montra/%s/' % (BASE, slug)
    s = get(u)
    lang = 'en'
    if 'product_infos' not in s:
        u = '%s/montra/%s/' % (BASE, slug)
        s = get(u); lang = 'pt'
    i = s.find('class="product_infos')
    if i < 0:
        return {'slug': slug, 'none': 'no product block'}
    blk = s[i:i + 200000]
    bc = re.search(r'<nav class="woocommerce-breadcrumb">(.*?)</nav>', blk, re.S)
    crumbs = [txt(x) for x in re.findall(r'<a[^>]*>(.*?)</a>', bc.group(1), re.S)] if bc else []
    h = re.search(r'<h2 class="">(.*?)</h2>', blk, re.S)
    tags = re.search(r'</h2>\s*<h3>(.*?)</h3>', blk, re.S)
    tags = [txt(x) for x in re.findall(r'<a[^>]*>(.*?)</a>', tags.group(1), re.S)] if tags else []
    cols = []
    cs = re.search(r'<ul class="colors_select[^>]*>(.*?)</ul>', blk, re.S)
    if cs:
        for vimg, th, no in re.findall(r'data-vimg="([^"]*)"[^>]*>\s*<p style="background-image: url\(\'([^\']*)\'\)[^>]*></p>\s*<span>(.*?)</span>', cs.group(1), re.S):
            cols.append([txt(no), html.unescape(vimg), html.unescape(th)])
    sd = re.search(r'<div class="woocommerce-product-details__short-description">(.*?)</div>', blk, re.S)
    spec, extra = {}, []
    if sd:
        body = re.sub(r'<noscript>.*?</noscript>', '', sd.group(1), flags=re.S)
        key = None
        for tag, inner in re.findall(r'<(h5|p)[^>]*>(.*?)</\1>', body, re.S):
            t = txt(inner)
            if not t:
                continue
            if tag == 'h5':
                key = t
            elif key:
                spec[key] = (spec[key] + ' | ' + t) if key in spec else t
            else:
                extra.append(t)
    main = re.search(r'<meta property="og:image" content="([^"]+)"', s)
    pdf = re.search(r'<a class="product_id" href="([^"]+\.pdf)"', blk)
    dm = re.search(r'id="tab-description"[^>]*>(.*?)</div>', s, re.S)
    return {'slug': slug, 'url': u, 'lang': lang, 'name': txt(h.group(1)) if h else slug, 'crumbs': crumbs, 'tags': tags,
            'cols': cols, 'spec': spec, 'extra': extra, 'main': html.unescape(main.group(1)) if main else None,
            'pdf': pdf.group(1) if pdf else None, 'desc': txt(dm.group(1))[:900] if dm else ''}


def is_yarn(r):
    if r.get('none') or not r.get('cols'):
        return False
    sp = r.get('spec') or {}
    if not any(k.lower().startswith(('composi', 'composição')) for k in sp):
        return False
    return not NOT_YARN.search(' / '.join((r.get('crumbs') or []) + (r.get('tags') or [])))


def main():
    d = out_dir(KEY)
    cache_p = os.path.join(d, '_cache.jsonl')
    cache = {}
    if os.path.exists(cache_p):
        for l in open(cache_p, encoding='utf-8'):
            try:
                r = json.loads(l); cache[r['slug']] = r
            except Exception:
                pass
    notes, out, skipped = [], [], 0
    try:
        sm = get(SITEMAP)
        slugs = []
        for sl in re.findall(r'<loc>https://rosarios4\.com/montra/([^</]+)/?</loc>', sm):
            if sl not in slugs:
                slugs.append(sl)
        print(BRAND, 'product urls', len(slugs), 'cached', len(cache), flush=True)
        f = open(cache_p, 'a', encoding='utf-8')
        for i, sl in enumerate(slugs):
            r = cache.get(sl)
            if not r:
                r = extract(sl)
                cache[sl] = r
                f.write(json.dumps(r, ensure_ascii=False) + '\n'); f.flush()
            if not is_yarn(r):
                skipped += 1; continue
            spec = r['spec']
            comp = next((v for k, v in spec.items() if k.lower().startswith('composi')), None)
            wt = next((v for k, v in spec.items() if k.lower() in ('weight', 'peso')), '') or ''
            allt = ' | '.join(list(spec.values()) + r.get('extra', []))
            gm = re.search(r'(\d+(?:[.,]\d+)?)\s*gr?s?\.?\s*(?:=|≈|–|-|~)\s*(?:\+/-|±|aprox\.?|approx\.?)?\s*(\d+(?:[.,]\d+)?)\s*m(?:ts?)?\b', allt)
            fs = re.sub(r'[^0-9a-z\-]+', '-', sl.lower()).strip('-')
            colors, used = [], set()
            for no, vimg, th in r['cols']:
                c = {'no': no, 'name': '', 'img': vimg or th, 'img_file': None}
                c['img_file'], _ = save_jpg([vimg, th], d, color_file(fs, no, '', used))
                colors.append(c)
            y = {
                'country': 'PT', 'brand': BRAND, 'slug': fs, 'name': r['name'], 'source_url': r['url'],
                'lead': ' / '.join(r.get('crumbs') or [])[:200], 'desc': r.get('desc') or '',
                'spec_raw': spec,
                'ball_g': rng(float(gm.group(1).replace(',', '.')) if gm else None, 5, 1000),
                'ball_m': rng(float(gm.group(2).replace(',', '.')) if gm else None, 5, 3000),
                'fibers': fibers_any(comp), 'fibers_raw': comp,
                'needle_knit': next((v for k, v in spec.items() if k.lower().startswith(('needle', 'agulha'))), None),
                'needle_crochet': next((v for k, v in spec.items() if k.lower().startswith('crochet')), None),
                'gauge': next((v for k, v in spec.items() if k.lower().startswith(('gauge', 'tension', 'amostra'))), None),
                'weight_class_raw': wt.split(' | ')[0] if wt and '=' not in wt.split(' | ')[0] else None,
                'price_raw': None, 'origin_raw': None, 'discontinued': False,
                'categories': r.get('tags') or r.get('crumbs'), 'pdf': r.get('pdf'),
                'img_main': r.get('main') or (colors[0]['img'] if colors else None), 'img_main_file': None, 'colors': colors,
            }
            y['img_main_file'], _ = save_jpg(y['img_main'], d, '%s_main.jpg' % fs)
            out.append(y)
            write(d, out)
            print('  %d/%d %s | %s g %s m | %s | %d colours' % (i + 1, len(slugs), y['name'], y['ball_g'], y['ball_m'], y['fibers'], len(colors)), flush=True)
        f.close()
        notes.append('product pages %d, not yarn (patterns/kits/tools/no colour list) %d' % (len(slugs), skipped))
    except Blocked as e:
        notes.append('STOPPED (blocked): %s' % e)
    write(d, out)
    summary(KEY, d, out, notes)


if __name__ == '__main__':
    main()
