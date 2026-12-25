# -*- coding: utf-8 -*-
"""일본 올림푸스(オリムパス製絲) 공식 사이트(olympus-thread.com)의 손뜨개 실·레이스실 규격·사진 수집.
   결과: resources/yarn_world/jp/olympus/yarns.json + img/ (저장소에 올리지 않음)
   실행: python tools/yarn_world/olympus.py"""
import re, html, json, os, subprocess, time, sys
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36"
BASE = 'https://www.olympus-thread.com'
D = os.path.join(os.path.dirname(__file__), '..', '..', 'resources', 'yarn_world', 'jp', 'olympus')
CATS = ['knitting_yarn', 'lace_yarn', 'tatting_lace_yarn']
BRAND = 'オリムパス'

class Blocked(Exception): pass

def get(u, binary=False):
    for _ in range(3):
        r = subprocess.run(['curl', '-s', '-L', '-m', '60', '-A', UA, '-w', '\n%{http_code}', u], capture_output=True)
        body, _, code = r.stdout.rpartition(b'\n')
        if code in (b'403', b'429'): raise Blocked(u + ' ' + code.decode())
        if r.returncode == 0 and code == b'200' and body:
            return body if binary else body.decode('utf-8', 'ignore')
        time.sleep(2)
    return b'' if binary else ''

def txt(s, sep='\n'):
    """태그를 떼고 <br> 은 줄바꿈으로 남긴다(값 안에 '6/0' 같은 빗금이 있어 빗금으로 잇지 않는다)."""
    s = re.sub(r'<br\s*/?>', '\x00', re.sub(r'\s+', ' ', s))
    lines = [re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', x))).strip() for x in s.split('\x00')]
    return sep.join(x for x in lines if x)

def fibers(s):
    s = re.sub(r'[（(][^（()）]*[）)]', '', s or '')
    out = {}
    for n, p in re.findall(r'([^\s、,，/・%％\d]+?)\s*(\d+(?:\.\d+)?)\s*[%％]', s):
        out[n.strip(':： ')] = float(p) if '.' in p else int(p)
    return out

def num(pat, s, lo, hi):
    m = re.search(pat, s or '')
    if not m: return None
    v = float(m.group(1).replace(',', ''))
    return v if lo <= v <= hi else None

def save(url, name):
    """이미지를 받아 img/ 에 저장하고 상대 경로를 돌려준다."""
    ext = os.path.splitext(url.split('?')[0])[1].lower() or '.jpg'
    p = os.path.join(D, 'img', name + ext)
    if not os.path.exists(p):
        b = get(url, True); time.sleep(0.5)
        if b: open(p, 'wb').write(b)
    return 'img/' + name + ext if os.path.exists(p) else None

def parse(cat, pid):
    u = '%s/lineup/%s/%s/' % (BASE, cat, pid)
    s = get(u)
    m = re.search(r'<h3 class="st_det">(.*?)</h3>', s, re.S)
    if not m: return None
    name = txt(m.group(1))
    spec = {}
    for k, v in re.findall(r'<th>(.*?)</th>\s*<td>(.*?)</td>', s, re.S):
        spec[txt(k).strip('<>＜＞')] = txt(v)
    put = spec.get('仕立', '')
    if name.upper().startswith('COLOR SAMPLE') or not (spec.get('品質構成') and put): return None   # 색 견본첩·키트·책
    needle = spec.get('使用針', '')
    nk = re.search(r'棒針[：:\s]*(.+?)(?=\s*(?:かぎ針|レース針|\n|$))', needle)
    nc = re.search(r'((?:レース針[^\n]*?)?かぎ針[^\n]+|レース針[^\n]+)', needle)
    slug = '%s_%s' % (cat.split('_')[0], pid)
    main = re.search(r'js-popupGallery">.*?<a href="([^"]+)"', s, re.S)
    cols = []
    cb = re.search(r'<div class="con_color">(.*?)<!-- /.con_color -->', s, re.S)
    for a, obj, body in re.findall(r'<a href="([^"]+)"[^>]*data-obj=\'([^\']*)\'[^>]*>(.*?)</a>', cb.group(1) if cb else '', re.S):
        try: o = json.loads(html.unescape(obj))
        except Exception: o = {}
        th = re.search(r'data-src="(/datas/cache/[^"]+)"', body)
        cols.append({'no': (o.get('num') or '').strip(), 'name': (o.get('txt') or '').strip() or None,
                     'img': BASE + a, 'img_thumb': BASE + th.group(1) if th else None})
    return {
        'country': 'JP', 'brand': BRAND, 'slug': slug, 'name': name, 'source_url': u,
        'category': [txt(x) for x in re.findall(r'<li>(.*?)</li>', (re.search(r'<ul class="txt_cate">(.*?)</ul>', s, re.S) or ['', ''])[1], re.S)],
        'lead': '', 'desc': txt((re.search(r'<div class="tmp_text">(.*?)</div>', s, re.S) or ['', ''])[1], ' '),
        'spec_raw': spec,
        'ball_g': num(r'(\d+(?:\.\d+)?)\s*[gｇ]', put, 5, 1000), 'ball_m': num(r'約?\s*([\d,]+(?:\.\d+)?)\s*[mｍ]', put, 5, 3000),
        'fibers': fibers(spec.get('品質構成')), 'fibers_raw': spec.get('品質構成'),
        'needle_knit': nk.group(1).strip() if nk else None, 'needle_crochet': nc.group(1).strip() if nc else None,
        'needle_raw': needle or None, 'gauge': spec.get('メリヤス編ゲージ') or next((v for k, v in spec.items() if 'ゲージ' in k), None),
        'price_raw': txt((re.search(r'<dl class="txt_pri">(.*?)</dl>', s, re.S) or ['', ''])[1], ' ') or None,
        'img_main': BASE + main.group(1) if main else None, 'colors': cols,
    }

def main():
    os.makedirs(os.path.join(D, 'img'), exist_ok=True)
    ids = []
    for cat in CATS:
        for page in range(1, 30):
            s = get('%s/lineup/%s/?page=%d' % (BASE, cat, page)); time.sleep(0.5)
            found = [(cat, p) for p in re.findall(r'href="/lineup/%s/(\d+)/"' % cat, s.split('con_related')[0])]
            new = [x for x in found if x not in ids]
            if not new: break
            ids += new
        print(cat, 'list', sum(1 for c, _ in ids if c == cat), flush=True)
    out, skipped = [], []
    for i, (cat, pid) in enumerate(ids):
        y = parse(cat, pid); time.sleep(0.5)
        if not y: skipped.append('%s/%s' % (cat, pid)); continue
        y['img_main_file'] = save(y['img_main'], y['slug'] + '_main') if y['img_main'] else None
        for c in y['colors']:
            no = re.sub(r'[^0-9A-Za-z_-]', '', c['no']) or str(y['colors'].index(c) + 1)
            c['img_file'] = save(c['img_thumb'] or c['img'], '%s_c%s' % (y['slug'], no))
        out.append(y)
        json.dump(out, open(os.path.join(D, 'yarns.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print('  ', i, y['slug'], y['ball_g'], y['ball_m'], len(y['colors']), flush=True)
    print('saved', len(out), 'g+m', sum(1 for y in out if y['ball_g'] and y['ball_m']),
          'fibers', sum(1 for y in out if y['fibers']), 'swatches', sum(1 for y in out for c in y['colors'] if c.get('img_file')),
          'skipped', skipped, flush=True)

if __name__ == '__main__':
    try: main()
    except Blocked as e: print('BLOCKED - stop:', e); sys.exit(2)
