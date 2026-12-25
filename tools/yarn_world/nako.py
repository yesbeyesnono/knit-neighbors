# -*- coding: utf-8 -*-
"""튀르키예 Nako 공식몰(nako.com.tr, IdeaSoft)의 뜨개실 규격·사진·색 수집.
   목록: sitemap.xml → sitemap_product_*.xml 의 /urun/<slug> (장신구·완성품·머리핀은 주소로 먼저 거름,
        규격표에 혼용률·볼 무게 줄이 있는 것만 실로 침)
   상세: 튀르키예어 페이지(쿠키 APP_LANGUAGE=tr — 규격표가 원문 그대로) + 영어 페이지(색 이름 영어, hreflang 주소)
   robots.txt 의 Crawl-delay 30 을 지켜 페이지는 30초에 한 번. 색 견본은 사이트에 64px 칩뿐이다.
   받은 페이지에서 뽑은 것은 _cache.jsonl 에 쌓아 다시 돌릴 때 건너뛴다.
   결과: resources/yarn_world/world/nako/yarns.json + img/
   실행: python tools/yarn_world/nako.py"""
import re, html, sys, os, json, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _world import fetch, txt, save_jpg, color_file, fix_url, out_dir, write, summary, Blocked
from _tr import fibers_any, rng

KEY, BRAND, BASE = 'nako', 'Nako', 'https://www.nako.com.tr'
DELAY = 30
SKIP = re.compile(r'^(bijuteri|satilan-modeller|sac-aksesuari|hediye|kitap|dergi|sis-|tig-)')
_last = [0.0]


def page(u, lang):
    """30초 간격. 403·429 는 막힌 것으로 보고 멈춘다. 502~504 는 잠깐 쉬고 3번까지."""
    for k in range(3):
        w = DELAY - (time.time() - _last[0])
        if w > 0:
            time.sleep(w)
        code, body = fetch(u, ['-b', 'APP_LANGUAGE=%s; AUTOMATIC_REDIRECT=1' % lang])
        _last[0] = time.time()
        if code in ('403', '429'):
            raise Blocked('%s -> %s' % (u, code))
        if code == '200' and len(body) > 5000:
            return body.decode('utf-8', 'ignore')
        if code in ('404', '410'):
            return ''
        time.sleep(30)
    return ''


def table(s):
    m = re.search(r'<div class="product-detail">(.*?)</table>', s, re.S)
    spec = {}
    if m:
        for row in re.findall(r'<tr>(.*?)</tr>', m.group(1), re.S):
            td = [txt(x) for x in re.findall(r'<td[^>]*>(.*?)</td>', row, re.S)]
            td = [x for x in td if x and x != ':']
            if len(td) >= 2:
                spec[td[0].rstrip(' :')] = td[1]
    if not spec:                                   # 표 대신 '<strong>이름 :</strong> 값' 줄로 적은 페이지
        m = re.search(r'<div class="product-detail">(.*?)(?:<div class="product-specs-table">|<div class="product-detail-tab-row|$)', s, re.S)
        for line in re.split(r'</div>|<br\s*/?>|</p>', m.group(1) if m else ''):
            t = txt(line)
            if ':' in t:
                k, v = t.split(':', 1)
                k, v = k.strip(), re.sub(r'^%\s+(\d)', r'%\1', v.strip())
                if 2 < len(k) < 40 and v:
                    spec[k] = v
    return spec


def options(s):
    out = []
    for oid, title, rest in re.findall(r'<span data-option-id="(\d+)" data-option-title="([^"]*)"[^>]*>(.*?)</span>', s, re.S):
        im = re.search(r'<img src="([^"]+)"', rest)
        out.append((oid, html.unescape(title), fix_url(im.group(1), BASE) if im else None))
    return out


LABELS = r'(Karışımı\s*\(Hammaddesi\)|Yumak gramajı|Etiket metrajı|Mevsim|Nerede kullanılabilir|İlgili şiş numaraları|İlgili [Tt]ığ numaraları)\s*:'


def resplit(spec):
    """한 줄에 여러 칸이 붙어 있는 페이지('…Akrilik Yumak gramajı : 100 Etiket metrajı :200 …')를 칸별로 다시 나눈다."""
    if not any(re.search(LABELS, v) for v in spec.values()):
        return spec
    flat = ' '.join('%s : %s' % (k, v) for k, v in spec.items())
    parts = re.split(LABELS, flat)
    out = {}
    for k, v in zip(parts[1::2], parts[2::2]):
        if v.strip():
            out[re.sub(r'\s+', ' ', k).strip()] = v.strip()
    return out or spec


def is_yarn(r):
    """규격표에 혼용률이나 볼 무게 줄이 있는 것만 실로 친다(첫 분류가 '할인 상품'인 실이 있어 분류로는 못 가림)."""
    return any(k.lower().startswith('karışım') or 'gramaj' in k.lower() for k in (r.get('spec') or {}))


def extract(slug):
    u = '%s/urun/%s' % (BASE, slug)
    s = page(u, 'tr')
    if not s:
        return {'slug': slug, 'none': 'no page'}
    cat = re.search(r"<a href='/kategori/([^']+)' title=[^>]*>(.*?)</a>", s, re.S)
    spec = table(s)
    h1 = re.search(r'<h1>(.*?)</h1>', s, re.S)
    main = re.search(r'id="primary-image"[^>]*src="([^"]+)"', s)
    price = re.search(r'<div class="product-price-(?:new|old)">\s*([^<]+?)\s*<', s)
    en = re.search(r'<link rel="alternate" href="([^"]+)" hreflang="en"', s)
    r = {'slug': slug, 'url': u, 'name': txt(h1.group(1)) if h1 else slug, 'cat': cat.group(1) if cat else None,
         'cat_name': txt(cat.group(2)) if cat else None, 'spec': spec, 'opts': options(s),
         'main': fix_url(main.group(1), BASE) if main else None, 'price': txt(price.group(1)) if price else None,
         'url_en': en.group(1) if en else None, 'opts_en': [], 'name_en': None}
    if is_yarn(r) and r['url_en']:
        e = page(r['url_en'], 'en')
        if e:
            r['opts_en'] = options(e)
            h = re.search(r'<h1>(.*?)</h1>', e, re.S)
            r['name_en'] = txt(h.group(1)) if h else None
    return r


def num(v):
    m = re.search(r'(\d+(?:[.,]\d+)?)', v or '')
    return float(m.group(1).replace(',', '.')) if m else None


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
    notes, out, skipped = [], [], []
    try:
        code, b = fetch(BASE + '/sitemap.xml'); _last[0] = time.time()
        if code in ('403', '429'):
            raise Blocked('sitemap -> ' + code)
        slugs = []
        for sm in re.findall(r'<loc>([^<]*sitemap_product_\d+\.xml[^<]*)</loc>', b.decode('utf-8', 'ignore')):
            time.sleep(DELAY - (time.time() - _last[0]) if DELAY > time.time() - _last[0] else 0)
            code, x = fetch(html.unescape(sm)); _last[0] = time.time()
            for sl in re.findall(r'<loc>https://www\.nako\.com\.tr/urun/([^<]+)</loc>', x.decode('utf-8', 'ignore')):
                if sl not in slugs and not SKIP.search(sl):
                    slugs.append(sl)
        print(BRAND, 'candidate products', len(slugs), 'cached', len(cache), flush=True)
        f = open(cache_p, 'a', encoding='utf-8')
        for i, sl in enumerate(slugs):
            r = cache.get(sl)
            if not r:
                r = extract(sl)
                cache[sl] = r
                f.write(json.dumps(r, ensure_ascii=False) + '\n'); f.flush()
            if r.get('none') or not is_yarn(r):
                skipped.append('%s (%s)' % (sl, r.get('none') or r.get('cat_name') or 'no spec table'))
                continue
            spec = resplit(r['spec'])
            comp = next((v for k, v in spec.items() if k.lower().startswith('karışım')), None)
            en = {o[0]: o[1] for o in r.get('opts_en') or []}
            colors, used = [], set()
            for oid, title, img in r['opts']:
                p = title.split('_')
                pe = (en.get(oid) or '').split('_')
                c = {'no': p[0].strip(), 'name': p[1].strip() if len(p) > 1 else '', 'name_en': pe[1].strip() if len(pe) > 1 else None,
                     'label': title, 'img': img, 'img_file': None}
                c['img_file'], _ = save_jpg(img, d, color_file(sl, c['no'], c['name'], used))
                colors.append(c)
            y = {
                'country': 'TR', 'brand': BRAND, 'slug': sl, 'name': r['name'], 'name_en': r.get('name_en'), 'source_url': r['url'],
                'source_url_en': r.get('url_en'),
                'lead': next((v for k, v in spec.items() if k.lower().startswith('nerede')), ''), 'desc': '',
                'spec_raw': spec,
                'ball_g': rng(num(next((v for k, v in spec.items() if 'gramaj' in k.lower()), None)), 5, 1000),
                'ball_m': rng(num(next((v for k, v in spec.items() if 'metraj' in k.lower()), None)), 5, 3000),
                'fibers': fibers_any(comp), 'fibers_raw': comp,
                'needle_knit': next((v for k, v in spec.items() if 'şiş' in k.lower()), None),
                'needle_crochet': next((v for k, v in spec.items() if 'tığ' in k.lower()), None), 'gauge': None,
                'weight_class_raw': None, 'price_raw': r.get('price'), 'origin_raw': None, 'discontinued': False,
                'img_main': r.get('main'), 'img_main_file': None, 'colors': colors,
            }
            y['img_main_file'], _ = save_jpg(y['img_main'], d, '%s_main.jpg' % sl)
            out.append(y)
            write(d, out)
            print('  %d/%d %s | %s g %s m | %s | %d colours' % (i + 1, len(slugs), y['name'], y['ball_g'], y['ball_m'], y['fibers'], len(colors)), flush=True)
        f.close()
    except Blocked as e:
        notes.append('STOPPED (blocked): %s' % e)
    write(d, out)
    if skipped:
        notes.append('not yarn / no spec: %d — %s' % (len(skipped), '; '.join(skipped[:40])))
    summary(KEY, d, out, notes)


if __name__ == '__main__':
    main()
