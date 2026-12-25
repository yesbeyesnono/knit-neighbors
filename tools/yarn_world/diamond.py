# -*- coding: utf-8 -*-
"""일본 다이아 모사(ダイヤ毛糸, diakeito.co.jp) 공식 사이트의 손뜨개 실 수집.
   이 사이트는 실마다 '그림 한 장'(규격 글 + 색 견본표)뿐이라 글로 된 규격이 없다.
   → 이름은 페이지 제목에서, 사진은 볼 사진(img_main)과 색 견본표(img_colors)를 받고,
     규격은 그 견본표 그림을 눈으로 읽어 옮긴 표(diamond_specs.json, spec_from_image=true)를 붙인다.
   결과: resources/yarn_world/jp/diamond/yarns.json + img/ (저장소에 올리지 않음)
   실행: python tools/yarn_world/diamond.py"""
import re, html, json, os, subprocess, time, sys
from urllib.parse import urljoin, quote
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36"
HERE = os.path.dirname(__file__)
D = os.path.join(HERE, '..', '..', 'resources', 'yarn_world', 'jp', 'diamond')
LISTS = [('AW', 'https://www.diakeito.co.jp/diakeito/14aw/15awcollection.html'),
         ('SS', 'https://www.diakeito.co.jp/diakeito/15ss/15sscoiiection.html')]
BRAND = 'ダイヤモンド毛糸'

class Blocked(Exception): pass

def enc(u): return quote(u, safe=':/%?=&')

def get(u, binary=False):
    for _ in range(3):
        r = subprocess.run(['curl', '-s', '-L', '-m', '60', '-A', UA, '-w', '\n%{http_code}', enc(u)], capture_output=True)
        body, _, code = r.stdout.rpartition(b'\n')
        if code in (b'403', b'429'): raise Blocked(u + ' ' + code.decode())
        if r.returncode == 0 and code == b'200' and body:
            return body if binary else body.decode('utf-8', 'ignore')
        time.sleep(2)
    return b'' if binary else ''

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
    ext = os.path.splitext(url.split('?')[0])[1].lower() or '.jpg'
    p = os.path.join(D, 'img', name + ext)
    if not os.path.exists(p):
        b = get(url, True); time.sleep(0.5)
        if b: open(p, 'wb').write(b)
    return 'img/' + name + ext if os.path.exists(p) else None

def main():
    os.makedirs(os.path.join(D, 'img'), exist_ok=True)
    sp = os.path.join(HERE, 'diamond_specs.json')
    SPECS = json.load(open(sp, encoding='utf-8')) if os.path.exists(sp) else {}
    items, seen = [], set()
    for season, lu in LISTS:
        s = get(lu); time.sleep(0.5)
        for ball, page in re.findall(r'<img src="([^"]+)"[^>]*MM_openBrWindow\(\'([^\']+)\'', s):
            u = urljoin(lu, page)
            if u in seen: continue
            seen.add(u); items.append((season, u, urljoin(lu, ball)))
    print('list', len(items), flush=True)
    out = []
    for i, (season, u, ball) in enumerate(items):
        s = get(u); time.sleep(0.5)
        if not s: print('  skip', u); continue
        slug = re.sub(r'\d+$', '', os.path.splitext(os.path.basename(u))[0])
        if any(y['slug'] == slug for y in out): slug += '_' + season.lower()
        t = re.search(r'<title>(.*?)</title>', s, re.S)
        name = re.sub(r'[\s　]*ダイヤモンド毛糸.*$', '', html.unescape(t.group(1)).strip()) if t else ''
        chart = re.search(r'<img src="([^"]+)"', s)
        chart = urljoin(u, chart.group(1)) if chart else None
        x = SPECS.get(slug, {})
        spec = x.get('spec_raw', {})
        put = spec.get('仕立', '') + ' ' + spec.get('糸長', '')
        y = {
            'country': 'JP', 'brand': BRAND, 'slug': slug, 'name': x.get('name') or name, 'name_title': name,
            'name_en': x.get('name_en'), 'code': x.get('code'), 'season': season, 'source_url': u,
            'lead': x.get('lead', ''), 'desc': '',
            'spec_raw': spec, 'spec_from_image': bool(spec),
            'ball_g': num(r'(\d+(?:\.\d+)?)\s*[gｇ]', spec.get('仕立', ''), 5, 1000),
            'ball_m': num(r'約?\s*([\d,]+(?:\.\d+)?)\s*[mｍ]', spec.get('糸長', ''), 5, 3000),
            'fibers': fibers(spec.get('品質')), 'fibers_raw': spec.get('品質'),
            'needle_knit': spec.get('棒針'), 'needle_crochet': spec.get('かぎ針'), 'gauge': spec.get('ゲージ'),
            'price_raw': spec.get('価格'),
            'img_main': ball, 'img_main_file': save(ball, slug + '_main'),
            'img_colors': chart, 'img_colors_file': save(chart, slug + '_colors') if chart else None,
            'colors': [{'no': n, 'name': None, 'img': None, 'img_file': None} for n in x.get('color_nos', [])],
        }
        out.append(y)
        print('  ', i, slug, y['name'], y['ball_g'], y['ball_m'], flush=True)
    json.dump(out, open(os.path.join(D, 'yarns.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('saved', len(out), 'g+m', sum(1 for y in out if y['ball_g'] and y['ball_m']),
          'fibers', sum(1 for y in out if y['fibers']), 'charts', sum(1 for y in out if y['img_colors_file']), flush=True)

if __name__ == '__main__':
    try: main()
    except Blocked as e: print('BLOCKED - stop:', e); sys.exit(2)
