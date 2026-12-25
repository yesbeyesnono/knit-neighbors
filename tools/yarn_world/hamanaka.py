# -*- coding: utf-8 -*-
"""일본 하마나카·리치모어 공식 사이트(hamanaka.jp)의 털실 규격·사진 수집.
   결과: resources/yarn_world/jp/<brand>/yarns.json + img/ (저장소에 올리지 않음)
   실행: python tools/yarn_world/hamanaka.py"""
import re, html, json, os, subprocess, time, sys
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36"
ROOT = os.path.join(os.path.dirname(__file__), '..', '..', 'resources', 'yarn_world', 'jp')
BRANDS = [('hamanaka', 'ハマナカ', 'https://hamanaka.jp/hamanaka/'), ('richmore', 'リッチモア', 'https://hamanaka.jp/richmore/')]

def get(u, binary=False):
    for _ in range(3):
        r = subprocess.run(['curl', '-s', '-L', '-m', '40', '-A', UA, u], capture_output=True)
        if r.returncode == 0 and r.stdout: return r.stdout if binary else r.stdout.decode('utf-8', 'ignore')
        time.sleep(2)
    return b'' if binary else ''

def txt(s): return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()

def fibers(s):
    out = {}
    for n, p in re.findall(r'([^\s、,，（）()%％\d]+?)\s*(\d+(?:\.\d+)?)\s*[%％]', s):
        out[n.strip('・:： ')] = float(p) if '.' in p else int(p)
    return out

def parse(u, slug, brand):
    s = get(u)
    if 'wool_item' not in s: return None
    t = re.search(r'<title>(.*?)</title>', s, re.S)
    name = html.unescape(t.group(1)).split('|')[0].strip() if t else ''
    spec = {}
    for k, v in re.findall(r'<li class="wool_left2">(.*?)</li>\s*<li class="wool_right2">(.*?)</li>', s, re.S):
        spec[txt(k)] = txt(v)
    put = spec.get('仕立', '')
    g = re.search(r'(\d+(?:\.\d+)?)\s*[gｇ]', put); m = re.search(r'約?\s*(\d+(?:\.\d+)?)\s*[mｍ]', put)
    img = lambda cls: (re.search(r'<div class="%s">\s*<img src="([^"]+)"' % cls, s) or [None, None])[1]
    logo = re.search(r'<h3><img src="([^"]+)"', s)
    works = [{'img': a, 'title': txt(b), 'note': txt(c)} for a, b, c in re.findall(
        r'wool_work_box.*?<img src="([^"]+)".*?work_title">(.*?)</p>.*?work_sub">(.*?)</p>', s, re.S)]
    return {
        'country': 'JP', 'brand': brand, 'slug': slug, 'name': name, 'source_url': u,
        'lead': txt((re.search(r'<p class="wool_sub">(.*?)</p>', s, re.S) or ['', ''])[1]),
        'desc': txt((re.search(r'<div class="wool_con">(.*?)</div>', s, re.S) or ['', ''])[1]),
        'spec_raw': spec,
        'ball_g': float(g.group(1)) if g else None, 'ball_m': float(m.group(1)) if m else None,
        'fibers': fibers(spec.get('構成', '')), 'fibers_raw': spec.get('構成'),
        'needle_knit': spec.get('棒針'), 'needle_crochet': spec.get('かぎ針'), 'price_raw': spec.get('価格'),
        'img_logo': logo.group(1) if logo else None, 'img_main': img('wool_p'),
        'img_colors': img('wool_color'), 'img_care': img('wool_material'), 'works': works,
    }

def main():
    for key, brand, listurl in BRANDS:
        d = os.path.join(ROOT, key); os.makedirs(os.path.join(d, 'img'), exist_ok=True)
        s = get(listurl)
        slugs = sorted(set(re.findall(r'hamanaka\.jp/%s/([0-9A-Za-z_\-]+)"' % key, s)))
        print(brand, 'list', len(slugs), flush=True)
        out = []
        for i, sl in enumerate(slugs):
            y = parse('https://hamanaka.jp/%s/%s' % (key, sl), sl, brand)
            time.sleep(0.6)
            if not y: print('  skip', sl); continue
            for f in ('img_main', 'img_colors'):
                if y[f]:
                    ext = os.path.splitext(y[f].split('?')[0])[1] or '.jpg'
                    p = os.path.join(d, 'img', '%s_%s%s' % (sl, f[4:], ext))
                    if not os.path.exists(p):
                        b = get(y[f], True)
                        if b: open(p, 'wb').write(b)
                        time.sleep(0.3)
                    y[f + '_file'] = os.path.relpath(p, d).replace('\\', '/') if os.path.exists(p) else None
            out.append(y)
            if i % 10 == 0: print('  ', i, y['name'], y['ball_g'], y['ball_m'], flush=True)
        json.dump(out, open(os.path.join(d, 'yarns.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        full = sum(1 for y in out if y['ball_g'] and y['ball_m'])
        print(brand, 'saved', len(out), 'g+m', full, 'colors img', sum(1 for y in out if y.get('img_colors_file')), flush=True)

if __name__ == '__main__': main()
