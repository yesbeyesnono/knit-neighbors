# -*- coding: utf-8 -*-
"""일본 DARUMA(横田株式会社) 공식 사이트(daruma-ito.co.jp)의 손뜨개 실·레이스 실 규격·사진 수집.
   목록: products/yarn.html (Kit 묶음 제외) · products/crochet.html
   결과: resources/yarn_world/jp/daruma/yarns.json + img/ (저장소에 올리지 않음)
   실행: python tools/yarn_world/daruma.py"""
import re, html, json, os, subprocess, time
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36"
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'resources', 'yarn_world', 'jp', 'daruma')
BASE = 'https://www.daruma-ito.co.jp/products/'
LISTS = [('yarn', BASE + 'yarn.html'), ('crochet', BASE + 'crochet.html')]
SKIP_GROUPS = ('Kit',)
BLOCKED = []

def get(u, binary=False):
    for _ in range(3):
        r = subprocess.run(['curl', '-s', '-L', '-m', '40', '-A', UA, '-w', '\n%{http_code}', u], capture_output=True)
        body, _, code = r.stdout.rpartition(b'\n')
        code = code.decode('ascii', 'ignore').strip()
        if code in ('401', '403', '429'):
            BLOCKED.append((u, code)); raise SystemExit('blocked %s %s - stop' % (code, u))
        if r.returncode == 0 and code == '200' and body:
            return body if binary else body.decode('utf-8', 'ignore')
        if code == '404': break
        time.sleep(2)
    return b'' if binary else ''

def txt(s): return re.sub(r'[\s\u3000]+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()
def num(s): return float(s) if '.' in s else int(s)
def has_jp(s): return bool(re.search(r'[\u3040-\u30ff\u4e00-\u9fff]', s))

def fibers(s):
    s = re.sub(r'[（(][^（()）]*[)）]', '', s or '')
    out = {}
    for n, p in re.findall(r'([^\s、,，・/／%％\d.]+)\s*(\d+(?:\.\d+)?)\s*[%％]', s):
        out[n.strip(':： ')] = num(p)
    return out

def speclist(ul):
    d, notes = {}, []
    for li in re.findall(r'<li>(.*?)</li>', ul, re.S):
        li = re.sub(r'<script[^>]*>\s*zeiPriceEn\(\);\s*</script>', 'Price (JPY)', li)
        li = re.sub(r'<script[^>]*>\s*zeiPrice\(\);\s*</script>', '価格', li)
        t = txt(li)
        if not t: continue
        m = re.match(r'([^：:]{1,20})[：:]\s*(.*)$', t)
        if m and not t.startswith('※'): d[m.group(1).strip()] = m.group(2).strip()
        else: notes.append(t)
    return d, notes

def absu(u):
    u = u.strip()
    if u.startswith('./'): u = BASE + u[2:]
    elif not u.startswith('http'): u = BASE + u
    return re.sub(r'(?<!:)//+', '/', u)

def parse_page(page, cat, season, list_name):
    url = BASE + page
    s = get(url)
    if not s: return []
    out = []
    groups = re.split(r'<div class="group">', s)[1:]
    for gi, g in enumerate(groups):
        g = g.split('<!-- コンテンツ / -->')[0]
        imgs = []
        mi = re.search(r'<div class="img">(.*?)</div>', g, re.S)
        alt = ''
        if mi:
            for src, a in re.findall(r'<img src="([^"]+)"(?:[^>]*alt="([^"]*)")?', mi.group(1)):
                imgs.append(absu(src)); alt = alt or html.unescape(a or '')
        head = g.split('<!-- COLOR -->')[0]
        titles = [txt(t) for t in re.findall(r'<div class="title">(.*?)</div>', head, re.S)]
        uls = re.findall(r'<ul>(.*?)</ul>', head, re.S)
        paras = [txt(p) for p in re.findall(r'<p>(.*?)</p>', head, re.S)]
        if not uls: continue
        spec, notes = speclist(uls[0])
        spec_en = speclist(uls[1])[0] if len(uls) > 1 else {}
        if not ('品質表示' in spec or '量目' in spec): continue
        jp_titles = [t for t in titles if has_jp(t)]; en_titles = [t for t in titles if t and not has_jp(t)]
        name = jp_titles[0] if jp_titles else (alt if has_jp(alt) else (titles[0] if titles else (alt or list_name)))
        name_en = en_titles[0] if en_titles else None
        if name_en == name: name_en = None
        code = re.search(r'\d{2}-\d{3}[0-9A-Z]{1,2}', spec.get('商品コード', ''))
        slug = code.group(0) if code else '%s_%d' % (page.replace('.php', ''), gi + 1)
        put = spec.get('量目', '') or spec.get('糸長', '')
        g_ = re.search(r'(\d+(?:\.\d+)?)\s*[gｇ]', put); m_ = re.search(r'(\d+(?:\.\d+)?)\s*[mｍ](?![mｍ])', put)
        bg = float(g_.group(1)) if g_ else None; bm = float(m_.group(1)) if m_ else None
        if bg is not None and not 5 <= bg <= 1000: bg = None
        if bm is not None and not 5 <= bm <= 3000: bm = None
        nd = spec.get('使用針', '')
        nk = re.search(r'棒針\s*([^・、]+)', nd); nc = re.search(r'(?:かぎ針|レース針)\s*([^・、]+)', nd)
        colors = []
        mc = re.search(r'<!-- COLOR -->(.*?)<!-- COLOR / -->', g, re.S)
        if mc:
            for src, dd in re.findall(r'<dl><dt><img src="([^"]+)"[^>]*/?></dt><dd>(.*?)</dd></dl>', mc.group(1), re.S):
                dd = re.sub(r'<span class="new">.*?</span>', '', dd, flags=re.S)
                parts = [txt(x) for x in re.split(r'<br\s*/?>', dd)]; parts = [x for x in parts if x]
                first = parts[0] if parts else ''
                m = re.match(r'([0-9A-Za-z\-]+)\s*(.*)$', first)
                no, nm = (m.group(1), m.group(2).strip() or None) if m else (first, None)
                c = {'no': no, 'name': nm, 'img': absu(src)}
                if len(parts) > 1: c['name_en'] = parts[1]
                colors.append(c)
        store = re.search(r'href="(https?://daruma-store\.jp/[^"]*)"', g)
        out.append({
            'country': 'JP', 'brand': 'ダルマ', 'brand_en': 'DARUMA', 'maker': '横田株式会社', 'slug': slug,
            'name': name, 'name_en': name_en, 'source_url': url, 'category': cat, 'season': season,
            'lead': None, 'desc': paras[0] if paras else '', 'desc_en': next((p for p in paras[1:] if p and not has_jp(p)), None),
            'spec_raw': spec, 'spec_raw_en': spec_en, 'notes': notes,
            'ball_g': bg, 'ball_m': bm,
            'fibers': fibers(spec.get('品質表示', '')), 'fibers_raw': spec.get('品質表示'),
            'needle_knit': ('棒針' + nk.group(1).strip()) if nk else None,
            'needle_crochet': nc.group(0).strip() if nc else None, 'needle_raw': nd or None,
            'gauge': spec.get('標準ゲージ'), 'price_raw': spec.get('価格'),
            'color_count_raw': spec.get('色数'), 'made_in': spec.get('生産国'), 'store_url': store.group(1) if store else None,
            'img_main': imgs[0] if imgs else None, 'imgs': imgs, 'colors': colors,
        })
    return out

def dl(u, name):
    ext = os.path.splitext(u.split('?')[0])[1].lower() or '.jpg'
    p = os.path.join(D, 'img', name + ext)
    if not os.path.exists(p) or os.path.getsize(p) == 0:
        b = get(u, True); time.sleep(0.5)
        if b and not b.lstrip()[:1] == b'<': open(p, 'wb').write(b)
    return 'img/' + name + ext if os.path.exists(p) else None

def main():
    os.makedirs(os.path.join(D, 'img'), exist_ok=True)
    pages = []
    for cat, lu in LISTS:
        s = get(lu); time.sleep(0.5)
        for grp in re.split(r'<div class="group">', s)[1:]:
            t = re.search(r'<div class="title">(.*?)</div>', grp, re.S)
            season = txt(t.group(1)) if t else None
            if season in SKIP_GROUPS: continue
            for href, nm in re.findall(r'<a href="([^"]+\.php)"><dl><dt><img[^>]*></dt><dd>(.*?)</dd>', grp, re.S):
                if href not in [p[0] for p in pages]: pages.append((href, cat, season, txt(nm)))
    print('pages', len(pages), flush=True)
    out, seen = [], set()
    for page, cat, season, nm in pages:
        ys = parse_page(page, cat, season, nm); time.sleep(0.5)
        if not ys: print('  no yarn group:', page, nm, flush=True)
        for y in ys:
            if y['slug'] in seen: y['slug'] += '_' + page.replace('.php', '')
            seen.add(y['slug'])
            y['img_main_file'] = dl(y['img_main'], y['slug'] + '_main') if y['img_main'] else None
            for c in y['colors']:
                c['img_file'] = dl(c['img'], '%s_c%s' % (y['slug'], re.sub(r'[^0-9A-Za-z\-]', '', c['no']) or 'x'))
            out.append(y)
            print('  ', y['slug'], y['name'], y['ball_g'], y['ball_m'], len(y['colors']), flush=True)
            json.dump(out, open(os.path.join(D, 'yarns.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('saved', len(out), 'g+m', sum(1 for y in out if y['ball_g'] and y['ball_m']),
          'fibers', sum(1 for y in out if y['fibers']),
          'swatches', sum(1 for y in out for c in y['colors'] if c.get('img_file')), flush=True)

if __name__ == '__main__': main()
