# -*- coding: utf-8 -*-
"""노르웨이 Sandnes Garn 공식 사이트(sandnes-garn.com, 영어 화면)의 털실 규격·사진·색별 사진 수집.
   결과: resources/yarn_world/world/sandnes/yarns.json + img/ (저장소에 올리지 않음)
   실행: python tools/yarn_world/sandnes.py
   - robots.txt: 물음표가 든 주소(/*?)는 쓰지 않는다 → 목록은 /yarn 한 장, 사진은 물음표 뒤를 뗀 원본 주소.
   - robots.txt 의 Crawl-delay 10 → 페이지는 10초 간격, 사진 파일은 2초 간격.
   - 색 이름은 사이트맵(media/sitemap_b2cint.xml)의 사진 제목에서."""
import re, html, json, os, io, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import get, txt, Blocked
from PIL import Image

BASE = 'https://www.sandnes-garn.com'
LIST = BASE + '/yarn'
SITEMAP = BASE + '/media/sitemap_b2cint.xml'
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'resources', 'yarn_world', 'world', 'sandnes')
PAGE_PAUSE, IMG_PAUSE = 10, 2


def noq(u):
    return html.unescape(u or '').split('?')[0] or None


def jafter(s, key):
    i = s.find(key)
    if i < 0: return None
    try: return json.JSONDecoder().raw_decode(s[i + len(key):].lstrip())[0]
    except Exception: return None


def save_jpg(u, name):
    """JPEG · 긴 변 800 · 품질 85. 이미 있으면 다시 받지 않는다."""
    p = os.path.join(D, 'img', name)
    if os.path.exists(p) and os.path.getsize(p) > 0: return 'img/' + name
    b = get(u, True, pause=IMG_PAUSE)
    if not b or b[:1] == b'<': return None
    try:
        im = Image.open(io.BytesIO(b))
        if im.mode in ('RGBA', 'LA', 'P'):
            im = im.convert('RGBA'); bg = Image.new('RGB', im.size, (255, 255, 255)); bg.paste(im, mask=im.split()[3]); im = bg
        else:
            im = im.convert('RGB')
        im.thumbnail((800, 800), Image.LANCZOS)
        im.save(p, 'JPEG', quality=85)
    except Exception as e:
        print('   img fail', u, e, flush=True); return None
    return 'img/' + name


def fibers(s):
    out = {}
    for p, n in re.findall(r'(\d+(?:[.,]\d+)?)\s*%\s*([A-Za-z][A-Za-z \-]*?)(?=\s*(?:,|\band\b|&|\d|$|\.|\())', s or ''):
        v = float(p.replace(',', '.')); n = n.split(' - ')[0].strip()
        if n in out: continue
        out[n] = v if v != int(v) else int(v)
        if sum(out.values()) >= 100: break   # 첫 구성만(뒤에 다른 실·덧붙인 설명의 퍼센트가 이어지는 페이지가 있음)
    return out


def rng(v, lo, hi):
    return v if v is not None and lo <= v <= hi else None


def color_names():
    """사이트맵: 사진 파일 이름 → 사진 제목('SISU Natural 1012')."""
    s = get(SITEMAP, pause=PAGE_PAUSE)
    m = {}
    for loc, title in re.findall(r'<image:loc>([^<]+)</image:loc>\s*<image:title>([^<]*)</image:title>', s):
        b = os.path.basename(noq(loc)).lower(); t = html.unescape(html.unescape(title)).strip()
        m[b] = t
        d = re.match(r'\d{6,}', b)   # 품번+색번호(예 11081012) — 파일 이름이 72dpi/300dpi 로 달라도 찾게
        if d: m.setdefault(d.group(0), t)
    return m


def name_of(names, *urls):
    for u in urls:
        b = os.path.basename(u or '').lower()
        if b in names: return names[b]
    for u in urls:
        d = re.match(r'\d{6,}', os.path.basename(u or ''))
        if d and d.group(0) in names: return names[d.group(0)]
    return None


def file_name(u):
    """사이트맵에 제목이 없을 때만: 사진 파일 이름의 색 이름 부분(11084202_lotus_300dpi… → lotus)."""
    m = re.match(r'\d+_([a-z0-9\-]+?)_', os.path.basename(u or '').lower())
    return m.group(1).replace('-', ' ') if m else None


def cname(title, yarn, no):
    if not title: return None
    t = re.sub(r'\s*\b%s\b\s*$' % re.escape(no), '', title).strip()
    t = re.sub(r'^(sandnes garn\s+)?%s\s+' % re.escape(yarn), '', t, flags=re.I).strip()
    return t or None


def parse(u, slug, names):
    s = get(u, pause=PAGE_PAUSE)
    if 'catalog-product-view' not in s: return None
    name = txt((re.search(r'<h1 class="page-title"[^>]*>(.*?)</h1>', s, re.S) or ['', ''])[1])
    lead = txt((re.search(r'<div class="product attribute short-description">(.*?)</div>\s*</div>', s, re.S) or ['', ''])[1])
    desc = txt((re.search(r'<div class="product attribute description">(.*?)</div>\s*</div>', s, re.S) or ['', ''])[1])
    spec = {}
    box = re.search(r'<div class="info-box">(.*?)</ul>', s, re.S)
    if box:
        for k, v in re.findall(r'<span class="label">(.*?)</span>\s*<span class="value">(.*?)</span>', box.group(1), re.S):
            spec[txt(k).rstrip(':').strip()] = txt(v)
    yd = spec.get('Yardage', '')
    m = re.search(r'(\d+(?:[.,]\d+)?)\s*(?:meters?|metres?|m)\b', yd, re.I)
    g = re.search(r'(\d+(?:[.,]\d+)?)\s*(?:grams?|g)\b', yd, re.I)
    f = lambda x: float(x.group(1).replace(',', '.')) if x else None
    og = re.search(r'<meta property="og:image"\s+content="([^"]+)"', s)
    pa = re.search(r'product:price:amount" content="([^"]+)"', s); pc = re.search(r'product:price:currency"\s+content="([^"]+)"', s)
    sku = re.search(r'data-product-sku="([^"]+)"', s)
    y = {
        'country': 'NO', 'brand': 'Sandnes Garn', 'slug': slug, 'name': name, 'source_url': u,
        'lead': lead or None, 'desc': desc or None, 'spec_raw': spec, 'sku': sku.group(1) if sku else None,
        'ball_g': rng(f(g), 5, 1000), 'ball_m': rng(f(m), 5, 3000),
        'fibers': fibers(lead), 'fibers_raw': lead or None,
        'needle_knit': spec.get('Knitting Needles'), 'needle_crochet': spec.get('Crochet Hook') or spec.get('Crochet hook'),
        'gauge': spec.get('Knitting tension'), 'weight_class_raw': None,
        'price_raw': ('%s %s' % (pc.group(1), pa.group(1))) if pa and pc else None,
        'discontinued': None, 'made_in': None, 'raw_material_origin': spec.get('Origin of raw material'),
        'img_main': noq(og.group(1)) if og else None, 'img_main_file': None, 'colors': [],
    }
    jc = jafter(s, '"jsonConfig":') or {}
    sw = jafter(s, '"jsonSwatchConfig":') or {}
    attr = next((a for a in (jc.get('attributes') or {}).values() if a.get('code') == 'color'), None)
    swc = sw.get(attr['id'], {}) if attr else {}
    for o in (attr or {}).get('options', []):
        no = str(o.get('label', '')).strip()
        img = None
        for pid in o.get('products', []):
            ims = (jc.get('images') or {}).get(pid) or []
            ims = sorted(ims, key=lambda x: (not x.get('isMain'), int(x.get('position') or 99)))
            if ims: img = noq(ims[0].get('full') or ims[0].get('img')); break
        close = noq((swc.get(o.get('id')) or {}).get('thumb')) if isinstance(swc.get(o.get('id')), dict) else None
        if close and not re.search(r'\.(jpe?g|png|webp)$', close, re.I): close = None
        title = name_of(names, img, close)
        nm = cname(title, name, no)
        src = 'sitemap_title' if nm else None
        if not nm:
            nm = file_name(img or close); src = 'image_filename' if nm else None
        y['colors'].append({'no': no, 'name': nm, 'name_src': src, 'title_raw': title, 'img': img or close,
                            'img_closeup': close, 'img_file': None})
    return y


def main():
    os.makedirs(os.path.join(D, 'img'), exist_ok=True)
    cache = os.path.join(D, '_pages.json')
    pages = json.load(open(cache, encoding='utf-8')) if os.path.exists(cache) else {}
    try:
        names = color_names()
        print('sitemap image titles', len(names), flush=True)
        s = get(LIST, pause=PAGE_PAUSE)
        urls = []
        for u in re.findall(r'<a href="(%s/[a-z0-9\-]+)"\s+class="product-item-info"' % re.escape(BASE), s):
            if u not in urls: urls.append(u)
        print('yarn list', len(urls), flush=True)
        out = []
        for i, u in enumerate(urls):
            slug = u.rsplit('/', 1)[1]
            y = pages.get(slug)
            if not y:
                y = parse(u, slug, names)
                if not y: print('  skip', slug, flush=True); continue
                pages[slug] = y
                json.dump(pages, open(cache, 'w', encoding='utf-8'), ensure_ascii=False)
            out.append(y)
            print('  page', i, slug, y['ball_g'], y['ball_m'], len(y['colors']), flush=True)
        save = lambda: json.dump(out, open(os.path.join(D, 'yarns.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        save()
        for y in out:
            if y['img_main']: y['img_main_file'] = save_jpg(y['img_main'], '%s_main.jpg' % y['slug'])
            for c in y['colors']:
                if c['img'] and c['no']:
                    c['img_file'] = save_jpg(c['img'], '%s_c%s.jpg' % (y['slug'], re.sub(r'[^0-9A-Za-z]+', '-', c['no'])))
            save()
            print('  img', y['slug'], sum(1 for c in y['colors'] if c['img_file']), '/', len(y['colors']), flush=True)
    except Blocked as e:
        print('BLOCKED - stop:', e, flush=True); return
    nc = sum(len(y['colors']) for y in out); ni = sum(1 for y in out for c in y['colors'] if c['img_file'])
    mb = sum(os.path.getsize(os.path.join(D, 'img', f)) for f in os.listdir(os.path.join(D, 'img'))) / 1e6
    print('saved', len(out), 'g+m', sum(1 for y in out if y['ball_g'] and y['ball_m']), 'fibers', sum(1 for y in out if y['fibers']),
          'colors', nc, 'color img', ni, 'MB %.1f' % mb, flush=True)


if __name__ == '__main__': main()
