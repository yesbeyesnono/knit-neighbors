# -*- coding: utf-8 -*-
"""네덜란드 Scheepjes 공식 사이트(scheepjes.com, 영어 화면)의 실 규격·사진·색 견본 수집.
   목록: /en/yarn/ + /en/yarn/page-N/ (Colour Pack 등 묶음 상품은 제외)
   색 견본: 상품 화면에 그대로 실린 작은 그림(134px)만 — 큰 그림은 누를 때 불러오는 주소(robots 가 막은 ?a=)라 받지 않음
   결과: resources/yarn_world/world/scheepjes/yarns.json + img/ (저장소에 올리지 않음)
   실행: python tools/yarn_world/scheepjes.py"""
import re, html, json, os, subprocess, time, io
from PIL import Image
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36"
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'resources', 'yarn_world', 'world', 'scheepjes')
BASE = 'https://www.scheepjes.com'
SKIP = re.compile(r'colou?r\s*pack|\bkit\b|\bbundle\b|advent|\bbook\b|\bbox\b', re.I)


def get(u, binary=False):
    for _ in range(3):
        r = subprocess.run(['curl', '-s', '-L', '-m', '60', '-A', UA, '-w', '\n%{http_code}', u], capture_output=True)
        time.sleep(0.4)
        body, _, code = r.stdout.rpartition(b'\n')
        code = code.decode('ascii', 'ignore').strip()
        if code in ('401', '403', '429'):
            raise SystemExit('blocked %s %s - stop' % (code, u))
        if r.returncode == 0 and code == '200' and body:
            return body if binary else body.decode('utf-8', 'ignore')
        if code == '404': break
        time.sleep(2)
    return b'' if binary else ''


def txt(s): return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s or ''))).replace('\u200b', '').strip()
def num(s): return float(s) if '.' in s else int(s)


def save_img(u, name):
    """JPEG, 긴 변 800px 이하, 품질 85. 이미 있으면 건너뜀."""
    p = os.path.join(D, 'img', name)
    if os.path.exists(p) and os.path.getsize(p) > 0: return 'img/' + name
    b = get(u, True)
    if not b: return None
    try:
        im = Image.open(io.BytesIO(b)); im.load()
        if im.mode in ('RGBA', 'LA', 'P'):
            im = im.convert('RGBA'); bg = Image.new('RGB', im.size, (255, 255, 255)); bg.paste(im, mask=im.split()[3]); im = bg
        else: im = im.convert('RGB')
        im.thumbnail((800, 800), Image.LANCZOS)
        im.save(p, 'JPEG', quality=85)
    except Exception as e:
        print('   img fail', u, e); return None
    return 'img/' + name


def fibers(s):
    out = {}
    for p, n in re.findall(r'(\d+(?:\.\d+)?)\s*%\s*([^\dx×,/+%]+?)\s*(?=$|[x×,/+]|\d)', s or ''):
        n = n.strip(' .;')
        if n: out[n] = out.get(n, 0) + num(p)
    return out


def one(pat, s, unit):
    m = re.fullmatch(r'\s*(\d+(?:[.,]\d+)?)\s*(?:%s)\s*' % unit, s or '', re.I)
    return float(m.group(1).replace(',', '.')) if m else None


def list_yarns():
    out, seen, n = [], set(), 1
    while n < 30:
        s = get(BASE + '/en/yarn/' + ('' if n == 1 else 'page-%d/' % n))
        found = re.findall(r'<h2 class="h2"><a href="(/en/[^"]+/)" title="([^"]*)"', s)
        new = [(h, html.unescape(t)) for h, t in found if h not in seen]
        if not new: break
        for h, t in new: seen.add(h); out.append((h, t))
        if '/en/yarn/page-%d/' % (n + 1) not in s: break
        n += 1
    return out


def parse(path, title):
    u = BASE + path
    s = get(u)
    i = s.find('<h1 class="h1"')
    if i < 0 or 'id="attributeData"' not in s: return None
    name = txt(re.search(r'<h1 class="h1">(.*?)</h1>', s, re.S).group(1))
    spec = {}
    tb = re.search(r'<table id="attributeData">(.*?)</table>', s, re.S).group(1)
    for k, v in re.findall(r'<tr><td>.*?</td><td>(.*?)</td><td[^>]*>(.*?)</td></tr>', tb, re.S):
        spec[txt(k).rstrip(': ').strip()] = txt(v)
    g = one('g', spec.get('Ball Weight'), r'grams?|g'); m = one('m', spec.get('Length'), r'metres?|meters?|m')
    if g is not None and not 5 <= g <= 1000: g = None
    if m is not None and not 5 <= m <= 3000: m = None
    info = re.search(r'<h2 class="h2">Information</h2>(.*?)<a class="goBackButton"', s, re.S)
    paras = [txt(p) for p in re.findall(r'<p>(.*?)</p>', info.group(1), re.S)] if info else []
    paras = [p for p in paras if p]
    head = s[:i]
    mainm = re.search(r'id="productImageLargeContainer".*?<a href="(/image/[^"]+)"', head, re.S)
    colors = []
    cc = head[head.find('id="productColorImageContainer"'):] if 'id="productColorImageContainer"' in head else ''
    last = None
    for blk in re.split(r'<a id="linkImageColor', cc)[1:]:
        t = re.search(r'title="Color code:\s*([^"]*)"', blk) or re.search(r'alt="([^"]*)"', blk)
        label = html.unescape(t.group(1)).strip() if t else ''
        mm = re.match(r'(\S+)\s*(.*)$', label)
        no, cname = (mm.group(1), mm.group(2).strip()) if mm else ('', '')
        im = re.search(r'(/image/[^"\s]+/134x134/[^"\s]+\.(?:jpg|png))', blk) or re.search(r'data-src="(/image/[^"]+\.(?:jpg|png))"', blk)
        url = BASE + im.group(1) if im else None
        # 한 색에 그림이 여러 장(볼·뜬 모습)이면 이어서 나온다 — 첫 장만 견본으로, 나머지 주소는 img_more 에
        key = cname or no
        if last and key and key == last[0]:
            if url: colors[-1].setdefault('img_more', []).append(url)
            continue
        last = (key,)
        sm = re.search(r'(/image/[^"\s]+/134x134/[^"\s]+\.webp)', blk)
        colors.append({'no': no, 'name': cname or None, 'img': url, 'img_file': None, '_small': BASE + sm.group(1) if sm else None})
    n1, n2 = spec.get('Needle Size 1'), spec.get('Needle Size 2')
    slug = re.sub(r'-\d+$', '', path.strip('/').split('/')[-1])
    disc = bool(re.search(r'discontinued', name + ' ' + ' '.join(paras), re.I))
    return {
        'country': 'NL', 'brand': 'Scheepjes', 'slug': slug, 'name': name, 'source_url': u,
        'lead': paras[0] if paras else '', 'desc': ' '.join(paras[1:3])[:600] if len(paras) > 1 else '',
        'spec_raw': spec, 'ball_g': g, 'ball_m': m,
        'fibers': fibers(spec.get('Fibre Content')), 'fibers_raw': spec.get('Fibre Content'),
        # 사이트는 바늘을 대바늘·코바늘로 나누지 않고 'Needle Size 1~2' 범위로만 적는다
        'needle_knit': ' - '.join(x for x in (n1, n2) if x) or None, 'needle_crochet': None,
        'gauge': spec.get('Gauge'), 'weight_class_raw': spec.get('Yarn Weight'), 'price_raw': None,
        'discontinued': disc,
        'img_main': BASE + mainm.group(1) if mainm else None, 'img_main_file': None,
        'colors': colors,
    }


def main():
    os.makedirs(os.path.join(D, 'img'), exist_ok=True)
    lst = list_yarns()
    print('list', len(lst), flush=True)
    out, skipped, failed, slugs = [], [], [], set()
    for i, (path, title) in enumerate(lst):
        if SKIP.search(title): skipped.append(title); continue
        y = parse(path, title)
        if not y: failed.append(path); print('  no data', path, flush=True); continue
        if y['slug'] in slugs: y['slug'] = path.strip('/').split('/')[-1]
        slugs.add(y['slug'])
        if y['img_main']: y['img_main_file'] = save_img(y['img_main'], y['slug'] + '_main.jpg')
        used = set()
        for c in y['colors']:
            if not c['img']: continue
            key = re.sub(r'[^0-9A-Za-z]+', '-', c['no']).strip('-') or 'x'
            k, n = key, 2
            while k in used: k = '%s-%d' % (key, n); n += 1
            used.add(k)
            c['img_file'] = save_img(c['img'], '%s_c%s.jpg' % (y['slug'], k))
            if not c['img_file'] and c.get('_small'):   # jpg 주소가 404 인 색은 같은 화면에 실린 webp 주소로
                c['img_file'] = save_img(c['_small'], '%s_c%s.jpg' % (y['slug'], k))
                if c['img_file']: c['img'] = c['_small']
        for c in y['colors']: c.pop('_small', None)
        out.append(y)
        json.dump(out, open(os.path.join(D, 'yarns.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print('  ', i, y['slug'], y['ball_g'], y['ball_m'], len(y['colors']), flush=True)
    imgs = [f for f in os.listdir(os.path.join(D, 'img'))]
    mb = sum(os.path.getsize(os.path.join(D, 'img', f)) for f in imgs) / 1e6
    print('saved', len(out), 'g+m', sum(1 for y in out if y['ball_g'] and y['ball_m']),
          'fibers', sum(1 for y in out if y['fibers']), 'colors', sum(len(y['colors']) for y in out),
          'swatch files', sum(1 for y in out for c in y['colors'] if c['img_file']),
          'main', sum(1 for y in out if y['img_main_file']), 'MB %.1f' % mb)
    print('skipped(packs):', skipped)
    print('failed:', failed)


if __name__ == '__main__': main()
