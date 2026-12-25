# -*- coding: utf-8 -*-
"""노르웨이 Rauma Garn 공식 사이트(raumagarn.no)의 뜨개실 규격·사진·색 수집.
   목록: 실 목록 화면은 브라우저에서만 채워져서(서버가 준 글에 없음) 다음 두 곳의 실 이름으로 주소를 만든다 —
        '/nb-NO/strikkefasthet-og-garnkvaliteter'(게이지 표)와 각 실 페이지의 '조합·대체 실' 글. 없는 주소(404)는 건너뜀.
   상세: 실 페이지(/nb-NO/<uri>)에 실려 오는 상품 자료(product — 규격·색 변형·사진)
   robots.txt 는 없음(404).
   결과: resources/yarn_world/world/rauma/yarns.json + img/
   실행: python tools/yarn_world/rauma.py"""
import re, json, sys, os, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _world import fetch, get, txt, fibers, num_g, num_m, save_jpg, color_file, out_dir, write, summary, Blocked

KEY, BRAND, BASE = 'rauma', 'Rauma Garn', 'https://www.raumagarn.no/nb-NO'
GAUGE_URL = BASE + '/strikkefasthet-og-garnkvaliteter'
SEED = ['finull', 'fivel', 'lamull', 'vams', 'vandre', '2-traads-gammelserie', '3-traads-strikkegarn']   # 첫 화면에 걸린 실


def slug_no(name):
    s = name.lower().replace('å', 'aa').replace('ø', 'o').replace('æ', 'ae').replace('é', 'e')
    return re.sub(r'[^0-9a-z]+', '-', s).strip('-')


def names_in(text):
    out = []
    text = re.sub(r'\d+(?:[.,]\d+)?\s*mm', '\n', text)
    for part in re.split(r'[\n+]|\bx\s*\d|:|\d+\s*m\s*=|–|- | -', text):
        n = part.strip(' .,()-')
        if 2 <= len(n) <= 28 and re.match(r'^[0-9A-ZÆØÅ]', n) and not re.search(r'cm|strikke|Garn|Husk|pinne|Veiledende', n):
            out.append(n)
    return out


def page(u):
    for _ in range(3):
        code, b = fetch(u, ['--compressed', '-m', '400'])
        if code in ('403', '429'):
            raise Blocked('%s -> %s' % (u, code))
        if code == '200' and b:
            return b.decode('utf-8', 'ignore')
        if code in ('404', '410'):
            return ''
        time.sleep(2)
    return ''


def product(s):
    f = ''.join(json.loads(m.group(1)) for m in re.finditer(r'self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)', s))
    i = f.find('"className":"pdp-page"')
    if i < 0:
        return None
    try:
        return json.JSONDecoder().raw_decode(f[f.index('"product":{', i) + 10:])[0]
    except Exception:
        return None


def val(x):
    return None if x is None or (isinstance(x, str) and x.startswith('$')) else x


def parse(uri):
    u = '%s/%s' % (BASE, uri)
    s = page(u)
    if not s:
        return None, 'not found', ''
    p = product(s)
    if not p:
        return None, 'no product data', ''
    if p.get('type') != 'yarn' and p.get('productType') != 'yarn':
        return None, 'type=%s' % p.get('type'), ''
    v0 = (p.get('variants') or [{}])[0]
    pick = lambda k: val(p.get(k)) if val(p.get(k)) is not None else val(v0.get(k))
    needle, gauge = pick('needleSize') or [], pick('knittingGauge') or []
    spec = {}
    for k in ('yarnLengthAndWeight', 'weight', 'length', 'composition', 'yarnMaterials', 'washGuide', 'production', 'combinations'):
        if pick(k):
            spec[k] = pick(k)
    if needle: spec['needleSize'] = ', '.join(needle)
    if gauge: spec['knittingGauge'] = ', '.join(gauge)
    if pick('yarnType'): spec['yarnType'] = ', '.join(pick('yarnType'))
    care = [c.get('text') for c in (pick('care') or []) if isinstance(c, dict) and c.get('text')]
    if care: spec['care'] = ', '.join(care)
    price = None
    for pl in (val(p.get('pricelist')) or {}).values():
        if isinstance(pl, dict) and str(pl.get('price', '')).endswith('NOK'):
            price = pl['price']
    colors = []
    for v in p.get('variants') or []:
        vn = val(v.get('variantName')) or ''
        m = re.match(r'^(.*?)\s*-\s*([0-9A-Za-z]+)$', vn)
        media = val(v.get('media')) or []
        img = media[0].get('href') if media and isinstance(media[0], dict) else None
        c = {'no': m.group(2) if m else '', 'name': m.group(1) if m else vn, 'sku': val(v.get('sku')), 'img': img, 'img_file': None}
        if val(v.get('archive')): c['archive'] = True
        if v.get('isPermanentOutOfStock') is True: c['discontinued'] = True
        colors.append(c)
    media = val(p.get('media')) or []
    desc = (val(p.get('description')) or '').replace('\r', '')
    y = {
        'country': 'NO', 'brand': BRAND, 'slug': uri, 'name': val(p.get('name')) or uri, 'source_url': u,
        'lead': txt(val(p.get('metaDescription')) or '')[:300], 'desc': txt(desc)[:700], 'spec_raw': spec,
        'ball_g': num_g((spec.get('weight') or '').replace('gr', 'g')), 'ball_m': num_m(spec.get('length')),
        'fibers': fibers(spec.get('composition') or spec.get('yarnMaterials')),
        'fibers_raw': spec.get('composition') or spec.get('yarnMaterials'),
        'needle_knit': spec.get('needleSize'), 'needle_crochet': None, 'gauge': spec.get('knittingGauge'),
        'weight_class_raw': None, 'price_raw': price, 'origin_raw': spec.get('production'),
        'discontinued': bool(val(p.get('archive'))) or p.get('isPermanentOutOfStock') is True,
        'img_main': media[0].get('href') if media and isinstance(media[0], dict) else None, 'img_main_file': None,
        'colors': colors,
    }
    return y, None, spec.get('combinations') or ''


def main():
    d = out_dir(KEY)
    notes, out, missing = [], [], []
    try:
        g = get(GAUGE_URL)
        body = txt(re.sub(r'<script.*?</script>|<style.*?</style>', '', g, flags=re.S))
        i = body.find('Våre strikkefastheter')
        names = names_in(body[i:] if i >= 0 else '')
        queue = list(SEED)
        for n in names:
            if slug_no(n) not in queue:
                queue.append(slug_no(n))
        print(BRAND, 'candidates from gauge page + front page:', len(queue), flush=True)
        done = set()
        while queue:
            uri = queue.pop(0)
            if uri in done:
                continue
            done.add(uri)
            y, why, comb = parse(uri)
            if not y:
                missing.append('%s (%s)' % (uri, why)); continue
            for n in names_in(comb):
                sl = slug_no(n)
                if sl not in done and sl not in queue:
                    queue.append(sl)
            y['img_main_file'], _ = save_jpg(y['img_main'], d, '%s_main.jpg' % y['slug'])
            used = set()
            for c in y['colors']:
                c['img_file'], _ = save_jpg(c['img'], d, color_file(y['slug'], c['no'], c['name'], used))
            out.append(y)
            write(d, out)
            print('  %s | %s g %s m | %d colours | queue %d' % (y['name'], y['ball_g'], y['ball_m'], len(y['colors']), len(queue)), flush=True)
    except Blocked as e:
        notes.append('STOPPED (blocked): %s' % e)
    if missing:
        notes.append('names with no yarn page at the guessed address: ' + '; '.join(missing))
    notes.append('yarn list is built from yarn names on the gauge page and in each yarn\'s combination text — a yarn mentioned in neither is not collected')
    write(d, out)
    summary(KEY, d, out, notes)


if __name__ == '__main__':
    main()
