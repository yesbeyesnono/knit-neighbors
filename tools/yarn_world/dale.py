# -*- coding: utf-8 -*-
"""노르웨이 Dale Garn — 공식 사이트 dalegarn.no 는 모회사 House of Yarn(houseofyarn.no)로 넘어간다.
   목록: /gb/en/dale-garn (영어 화면, 값은 노르웨이어 그대로)의 상품 칸
   상세: 실 페이지의 Specifications 표 + 색 목록(variant-card: 번호·이름·sku)
   색 사진: 사이트가 쓰는 그림 주소 https://v.imgi.no/houseofyarn-<sku>/large (대표 사진 og:image 와 같은 규칙).
           '사진 없음' 그림(houseofyarn-MissingImage)과 같은 파일이면 저장하지 않는다.
   robots.txt: /ajax?action=… · /admin 만 막음 — 쓰지 않는다.
   결과: resources/yarn_world/world/dale/yarns.json + img/
   실행: python tools/yarn_world/dale.py"""
import re, io, os, sys, hashlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _world import fetch, get, txt, num_g, num_m, color_file, out_dir, write, summary, Blocked

KEY, BRAND, BASE = 'dale', 'Dale Garn', 'https://www.houseofyarn.no'
LIST_URL = BASE + '/gb/en/dale-garn'
IMG = 'https://v.imgi.no/houseofyarn-%s/large'
_missing = [None]


def fibers_no(s):
    out = {}
    for p, n in re.findall(r'(\d+(?:[.,]\d+)?)\s*%\s*([^%\d,.;()]+?)(?=\s*(?:,|\.|;|\(|\bog\b|\bmed\b|\d|$))', s or ''):
        n = n.strip(' -:')
        if n:
            out[n] = float(p.replace(',', '.')) if re.search(r'[.,]', p) else int(p)
    return out


def save(u, d, name):
    """JPEG · 긴 변 800 · 품질 85. 있으면 건너뜀. '사진 없음' 그림이면 None."""
    from PIL import Image
    p = os.path.join(d, 'img', name)
    if os.path.exists(p) and os.path.getsize(p) > 0:
        return 'img/' + name
    code, b = fetch(u)
    if code == '429':
        raise Blocked('%s -> 429' % u)
    if code != '200' or not b or b[:1] == b'<':
        return None
    if hashlib.md5(b).hexdigest() == _missing[0]:
        return None
    try:
        im = Image.open(io.BytesIO(b)); im.load()
        if im.mode in ('RGBA', 'LA', 'P'):
            im = im.convert('RGBA'); bg = Image.new('RGB', im.size, (255, 255, 255)); bg.paste(im, mask=im.split()[-1]); im = bg
        else:
            im = im.convert('RGB')
        im.thumbnail((800, 800), Image.LANCZOS)
        im.save(p, 'JPEG', quality=85)
        return 'img/' + name
    except Exception:
        return None


def parse(u):
    s = get(u)
    if not s:
        return None
    spec = {}
    tab = re.search(r'<div id="tab-specs".*?<!-- END /modules/components/dal-product-specifications-tab -->', s, re.S)
    for k, v in re.findall(r'<tr>\s*<td>(.*?)</td>\s*<td>(.*?)</td>\s*</tr>', tab.group(0) if tab else '', re.S):
        spec[txt(k)] = txt(v)
    wl = spec.get('Weight and length') or ''
    if not wl:
        return None
    h1 = re.search(r'<h1[^>]*>(.*?)</h1>', s, re.S)
    dm = re.search(r'<div itemprop="description">(.*?)</div>', s, re.S)
    desc = txt(dm.group(1)) if dm else ''
    fsent = next((x.strip() for x in re.split(r'(?<=[.!])\s+', desc) if re.search(r'\d\s*%', x)), None)
    og = re.search(r'<meta property="og:image" content="([^"]+)', s)
    lead = re.search(r'<meta property="og:description" content="([^"]*)', s)
    colors = []
    for card in re.split(r'<div class="variant-card"', s)[1:]:
        sku = re.search(r'itemprop="sku" content="([^"]+)"', card)
        nm = re.search(r'class="sku-name"[^>]*>(.*?)</small>', card, re.S)
        full = txt(nm.group(1)) if nm else ''
        m = re.match(r'^([0-9][0-9A-Za-z]*)\s+(.*)$', full)
        colors.append({'no': m.group(1) if m else '', 'name': m.group(2) if m else full,
                       'sku': sku.group(1) if sku else None, 'img': IMG % sku.group(1) if sku else None, 'img_file': None})
    return {
        'country': 'NO', 'brand': BRAND, 'slug': u.rsplit('/', 1)[1], 'name': txt(h1.group(1)) if h1 else '', 'source_url': u,
        'lead': txt(lead.group(1)) if lead else '', 'desc': desc[:700], 'spec_raw': spec,
        'ball_g': num_g(wl.split('=')[0]), 'ball_m': num_m(wl.split('=')[-1]),
        'fibers': fibers_no(fsent), 'fibers_raw': fsent or spec.get('Fibre type'),
        'needle_knit': spec.get('Recommended needle size'), 'needle_crochet': None, 'gauge': spec.get('Knitting gauge'),
        'weight_class_raw': None, 'price_raw': None, 'origin_raw': spec.get('Country of origin'), 'discontinued': False,
        'img_main': og.group(1) if og else None, 'img_main_file': None, 'colors': colors,
    }


def main():
    import html as H
    d = out_dir(KEY)
    notes, out = [], []
    try:
        code, b = fetch('https://v.imgi.no/houseofyarn-MissingImage/large')
        _missing[0] = hashlib.md5(b).hexdigest() if code == '200' else None
        s = get(LIST_URL)
        items = []
        for blk in re.split(r'data-test="wrapper-product"', s)[1:]:
            a = re.search(r'<a class="img" href="([^"]+)"', blk)
            n = re.search(r'<meta itemprop="name" content="([^"]+)"', blk)
            if a and a.group(1) not in [x[0] for x in items]:
                items.append((a.group(1), H.unescape(n.group(1)) if n else ''))
        print(BRAND, 'list', len(items), flush=True)
        for href, nm in items:
            y = parse(BASE + href)
            if not y:
                notes.append('skipped %s "%s" (no weight/length row)' % (href, nm)); continue
            y['img_main_file'] = save(y['img_main'], d, '%s_main.jpg' % y['slug']) if y['img_main'] else None
            used = set()
            for c in y['colors']:
                fn = color_file(y['slug'], c['no'], c['name'], used)
                c['img_file'] = save(c['img'], d, fn) if c['img'] else None
            out.append(y)
            write(d, out)
            print('  %s | %s g %s m | %d colours' % (y['name'], y['ball_g'], y['ball_m'], len(y['colors'])), flush=True)
    except Blocked as e:
        notes.append('STOPPED (blocked): %s' % e)
    notes.append('fibre content has no spec row on this site: fibers_raw is the first sentence of the description that contains a percentage, else the "Fibre type" row (no percentages)')
    write(d, out)
    summary(KEY, d, out, notes)


if __name__ == '__main__':
    main()
