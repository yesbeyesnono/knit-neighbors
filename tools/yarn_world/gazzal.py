# -*- coding: utf-8 -*-
"""튀르키예 Gazzal 공식몰(shop.gazzal.net — gazzal.net 이 여기로 넘어감, T-Soft)의 뜨개실 규격·사진·색 수집.
   이 몰은 색 하나가 상품 하나다. 목록: /xml/sitemap/product.xml · 상세: 색 상품 페이지의 ld+json(Product)
   → 분류(category 의 마지막 칸 = 실 이름)로 묶어 실 하나에 색 여러 개로 만든다. 묶음(5'li·4 yumak 세트) 상품은 뺀다.
   robots.txt 가 '자동 도구는 사실대로 밝힌 User-Agent' 를 요구해 이 사이트만 따로 적은 UA 를 쓴다.
   받은 상품 정보는 _cache.jsonl 에 쌓아 다시 돌릴 때 건너뛴다.
   결과: resources/yarn_world/world/gazzal/yarns.json + img/
   실행: python tools/yarn_world/gazzal.py"""
import re, html, sys, os, json, time, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _world
from _world import txt, save_jpg, color_file, slugify, out_dir, write, summary, Blocked
from _tr import cget, fibers_any, rng

_world.UA = 'yarn-catalog-collector/1.0 (automated script; curl)'
KEY, BRAND, BASE = 'gazzal', 'Gazzal', 'https://shop.gazzal.net'
SITEMAP = BASE + '/xml/sitemap/product.xml'
PACK = re.compile(r"\b\d+\s*['’]?\s*l[iıuü]\b|\b\d+\s*yumak\b|\bset\b|\bpaket\b|\bkutu\b|\bkit\b", re.I)


def product(u):
    s = cget(u)
    for m in re.findall(r'<script type="application/ld\+json">(.*?)</script>', s, re.S):
        try:
            j = json.loads(m)
        except Exception:
            continue
        for p in (j.get('@graph') or [j]):
            if isinstance(p, dict) and p.get('@type') == 'Product':
                body = re.search(r'<div class="text-body"><div[^>]*>(.*?)</div></div>', s, re.S)
                o = p.get('offers') or {}
                return {'url': u, 'name': html.unescape(p.get('name') or ''), 'images': p.get('image') or [],
                        'category': html.unescape(p.get('category') or ''), 'sku': p.get('sku'), 'gtin13': p.get('gtin13'),
                        'price': o.get('price'), 'currency': o.get('priceCurrency'), 'avail': (o.get('availability') or '').split('/')[-1],
                        'body': body.group(1) if body else '', 'desc': html.unescape(p.get('description') or '')}
    return {'url': u, 'name': '', 'none': True}


def specs(body):
    """'- İçerik: …<br>- Yumak ağırlığı: 50 g' 줄들을 {label: value} 로."""
    out = {}
    for line in re.split(r'<br\s*/?>|</p>|</li>|<p[^>]*>|<li[^>]*>', body or ''):
        t = txt(line)
        m = re.match(r'^[-–•·]?\s*([^:]{2,40}):\s*(.+)$', t)
        if m and t[:1] in '-–•·':
            out[m.group(1).strip()] = m.group(2).strip()
    return out


def pick(spec, *keys):
    for k, v in spec.items():
        kl = k.replace('İ', 'i').replace('I', 'ı').lower()
        if any(x in kl for x in keys):
            return v
    return None


def num(pat, s):
    m = re.search(pat, s or '', re.I)
    return float(m.group(1).replace(',', '.')) if m else None


def main():
    d = out_dir(KEY)
    cache_p = os.path.join(d, '_cache.jsonl')
    cache = {}
    if os.path.exists(cache_p):
        for l in open(cache_p, encoding='utf-8'):
            try:
                r = json.loads(l); cache[r['url']] = r
            except Exception:
                pass
    notes, out = [], []
    try:
        sm = cget(SITEMAP)
        urls = [u for u in re.findall(r'<url>\s*<loc>(https://shop\.gazzal\.net/[^<]+)</loc>', sm) if not re.search(r'net/en-', u)]
        print(BRAND, 'product urls', len(urls), 'cached', len(cache), flush=True)
        f = open(cache_p, 'a', encoding='utf-8')
        for i, u in enumerate(urls):
            if u in cache:
                continue
            r = product(u)
            cache[u] = r
            f.write(json.dumps(r, ensure_ascii=False) + '\n'); f.flush()
            if i % 50 == 0:
                print('  page %d/%d %s | %s' % (i + 1, len(urls), r.get('name'), r.get('category')), flush=True)
        f.close()
        groups, skipped, gone = {}, 0, 0
        for u in urls:
            r = cache.get(u) or {}
            if r.get('none') or not r.get('name'):
                gone += 1; continue
            line = r['category'].split('>')[-1].strip()
            if PACK.search(r['name']) or PACK.search(line) or not line:
                skipped += 1; continue
            groups.setdefault(line, []).append(r)
        notes.append('sitemap product urls %d: no product data (404/removed) %d, packs/sets not used %d' % (len(urls), gone, skipped))
        for gi, (line, rs) in enumerate(sorted(groups.items())):
            sl = slugify(line.replace('ı', 'i').replace('ş', 's').replace('ö', 'o').replace('ü', 'u').replace('ç', 'c').replace('ğ', 'g')) or 'g%d' % gi
            first = next((r for r in rs if specs(r['body'])), rs[0])
            spec = specs(first['body'])
            comp = pick(spec, 'içerik', 'icerik', 'karışım')
            colors, used, seen = [], set(), set()
            for r in rs:
                nm = r['name']
                m = re.search(r'\s([0-9][0-9A-Za-z\-]*(?: L\d?)?)\s*(?:\((.*)\))?\s*$', nm)
                no, cname = (m.group(1), m.group(2) or '') if m else ('', nm)
                if (no, cname) in seen:
                    continue
                seen.add((no, cname))
                img = (r['images'] or [None])[0]
                c = {'no': no, 'name': cname, 'label': nm, 'source_url': r['url'], 'sku': r.get('sku'), 'gtin13': r.get('gtin13'),
                     'in_stock': r.get('avail') == 'InStock', 'img': img, 'img_file': None}
                c['img_file'], _ = save_jpg([img, re.sub(r'-O\.jpg$', '-B.jpg', img or '') or None], d, color_file(sl, no, cname, used))
                colors.append(c)
            prices = sorted(set('%s %s' % (r['price'], r['currency']) for r in rs if r.get('price')))
            name = re.sub(r'\s+[0-9][0-9A-Za-z\-]*(?: L\d?)?\s*(?:\(.*\))?\s*$', '', first['name']).strip() or line
            dtxt = txt(re.split(r'<p>\s*-', first['body'])[0]) if first['body'] else ''
            y = {
                'country': 'TR', 'brand': BRAND, 'slug': sl, 'name': name, 'source_url': first['url'],
                'lead': dtxt.split('. ')[0][:200], 'desc': dtxt[:900],
                'spec_raw': spec,
                'ball_g': rng(num(r'(\d+(?:[.,]\d+)?)\s*g', pick(spec, 'ağırlı', 'agirli', 'gramaj')), 5, 1000),
                'ball_m': rng(num(r'(\d+(?:[.,]\d+)?)\s*m(?![a-z])', pick(spec, 'metraj', 'uzunlu')), 5, 3000),
                'fibers': fibers_any(comp), 'fibers_raw': comp,
                'needle_knit': pick(spec, 'şiş'), 'needle_crochet': pick(spec, 'tığ'), 'gauge': pick(spec, 'örgü ölçüsü', 'ölçü'),
                'weight_class_raw': pick(spec, 'kalınlı'), 'price_raw': ', '.join(prices[:3]) or None, 'origin_raw': None,
                'discontinued': False, 'category_raw': first['category'],
                'img_main': colors[0]['img'] if colors else None, 'img_main_file': colors[0]['img_file'] if colors else None,
                'colors': colors,
            }
            out.append(y)
            write(d, out)
            print('  %d/%d %s | %s g %s m | %s | %d colours' % (gi + 1, len(groups), y['name'], y['ball_g'], y['ball_m'], y['fibers'], len(colors)), flush=True)
    except Blocked as e:
        notes.append('STOPPED (blocked): %s' % e)
    write(d, out)
    summary(KEY, d, out, notes)


if __name__ == '__main__':
    main()
