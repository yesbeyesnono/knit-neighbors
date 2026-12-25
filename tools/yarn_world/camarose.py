# -*- coding: utf-8 -*-
"""덴마크 CaMaRose 공식 사이트 — 영어 가게 camarose.store (camarose.dk 의 'English' 단추가 가는 곳)의 뜨개실 규격·사진·색 수집.
   목록: 첫 화면 메뉴 'YARN' 아래 분류(분류 한 개 = 실 한 줄, 색 하나 = 상품 하나)
   규격: 분류 페이지 설명 글의 'Product info' 목록(Materials · Recommended gauge · Recommended needles · Weight / length)
   robots.txt 는 없음(404).
   결과: resources/yarn_world/world/camarose/yarns.json + img/
   실행: python tools/yarn_world/camarose.py"""
import re, html, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _world import get, txt, num_g, num_m, save_jpg, color_file, out_dir, write, summary, fix_url, Blocked

KEY, BRAND, BASE = 'camarose', 'CaMaRose', 'https://camarose.store'
CERT = re.compile(r'\b(RAS|RWS|GOTS|OCS|GRS|RMS)\b')


def fibers_en(s):
    out = {}
    for p, n in re.findall(r'(\d+(?:[.,]\d+)?)\s*%\s*([^%\d,.;()]+?)(?=\s*(?:,|\.|;|\(|\band\b|\d|$))', s or ''):
        n = n.strip(' -:')
        if n:
            out[n] = float(p.replace(',', '.')) if re.search(r'[.,]', p) else int(p)
    return out


def menu(s):
    b = re.sub(r'<script.*?</script>|<style.*?</style>', '', s, flags=re.S)
    links = [(m.group(1), txt(m.group(2))) for m in re.finditer(r'<a[^>]+href="(/shop/[^"#]+)"[^>]*>(.*?)</a>', b, re.S | re.I)]
    out, on = [], False
    for h, t in links:
        if re.search(r'-\d+s\d+\.html$', h):
            on = t.strip().upper() in ('YARN', 'GARN')
            continue
        if on and re.search(r'-\d+c\d+\.html$', h) and h not in [x[0] for x in out]:
            out.append((h, t.lstrip('-').strip()))
    return out


def parse(href, menu_name):
    u = BASE + href
    s = get(u)
    if not s:
        return None, 'page not found'
    b = re.sub(r'<script.*?</script>|<style.*?</style>', '', s, flags=re.S)
    cut = re.search(r'<div CLASS="BackgroundColor\d_Productlist">', b)
    head, plist = (b[:cut.start()], b[cut.start():]) if cut else (b, '')
    i = head.find('Product info')
    spec = {}
    if i >= 0:
        for li in re.findall(r'<li[^>]*>(.*?)</li>', head[i:], re.S | re.I):
            t = txt(li)
            if ':' in t and len(t.split(':')[0]) < 40:
                k, v = t.split(':', 1)
                spec[k.strip()] = v.strip()
            elif t:
                spec.setdefault('(other)', []).append(t)
        if '(other)' in spec:
            spec['(other)'] = ' | '.join(spec['(other)'])
    wl = next((v for k, v in spec.items() if re.search(r'weight|length', k, re.I)), '')
    mat = next((v for k, v in spec.items() if re.search(r'material', k, re.I)), None)
    # 설명 글: 분류 제목 뒤부터 Product info 앞까지
    hm = None
    ds = head.find('class="category_desc"')
    dtext = txt('<' + head[ds: i if i >= 0 else len(head)]) if ds >= 0 else ''
    dtext = re.sub(r'\s*Product info\s*$', '', dtext)
    sents = [x.strip() for x in re.split(r'(?<=[.!])\s+', dtext)]
    if not wl:      # 'Product info' 목록이 없는 실: 설명 글에서 무게와 길이를 함께 적은 문장만
        wl = next((x for x in sents if re.search(r'\d\s*(?:grams?|g)\b', x) and re.search(r'\d\s*(?:meters?|metres?|m)\b', x) and num_g(x) and num_m(x)), '')
        if wl:
            spec['(description: weight/length sentence)'] = wl
            wl = re.sub(r'(\d+)\s*(grams?|g)\b', r'\1 g =', wl, count=1) if re.search(r'\d\s*(?:grams?|g)\b.*\d\s*(?:meters?|metres?|m)\b', wl) else re.sub(r'^(.*?)(\d+\s*(?:grams?|g)\b.*)$', r'\2 = \1', wl)
    if not mat:
        mat = next((x for x in sents if re.search(r'\d\s*%', x)), None)
        if mat:
            spec['(description: fibre sentence)'] = mat
    origin = ' '.join(x.strip() for x in re.split(r'(?<=[.!])\s+', dtext) if re.search(r'\b(produced|spun|made) (by|in)\b|\bis from\b', x))[:400] or None
    colors = []
    for pm in re.finditer(r'<div class="image"><A href="([^"]+)" title="([^"]*)"><IMG[^>]*?src="([^"]+)"', plist, re.S | re.I):
        a, img = pm.group(2), pm.group(3)
        title = html.unescape(a).strip()
        m = re.match(r'^([0-9][0-9A-Za-z]*)\s+(.*)$', title)
        no, rest = (m.group(1), m.group(2)) if m else ('', title)
        certs = ' '.join(CERT.findall(rest))
        name = CERT.sub('', rest)
        yn = re.escape(menu_name.upper())
        name = re.sub(r'\s*\b%s\b.*$' % yn, '', name.upper()).strip() if re.search(r'\b%s\b' % yn, name.upper()) else name.strip()
        name = re.sub(r'\s+', ' ', name).strip(' -')
        t_url = fix_url(html.unescape(img), BASE)
        full = re.sub(r'-t(\.\w+)$', r'\1', t_url)
        c = {'no': no, 'name': name, 'title': title, 'img': full, 'img_thumb': t_url, 'img_file': None}
        if certs:
            c['certs'] = certs
        colors.append(c)
    return {
        'country': 'DK', 'brand': BRAND, 'slug': re.sub(r'c\d+\.html$', '', href.rsplit('/', 1)[1]).strip('-'),
        'name': menu_name, 'source_url': u,
        'lead': (dtext.split('. ')[0] + '.')[:300] if dtext else '', 'desc': dtext[:700], 'spec_raw': spec,
        'ball_g': num_g(wl.split('=')[0]) if '=' in wl else num_g(wl),
        'ball_m': num_m(wl.split('=')[-1]),
        'fibers': fibers_en(mat), 'fibers_raw': mat,
        'needle_knit': next((v for k, v in spec.items() if re.search(r'needle', k, re.I)), None), 'needle_crochet': None,
        'gauge': next((v for k, v in spec.items() if re.search(r'gauge', k, re.I)), None),
        'weight_class_raw': None, 'price_raw': None, 'origin_raw': origin, 'discontinued': False,
        'img_main': None, 'img_main_file': None, 'colors': colors,
    }, None


def main():
    d = out_dir(KEY)
    notes, out = [], []
    try:
        cats = menu(get(BASE + '/shop/frontpage.html'))
        print(BRAND, 'list', len(cats), flush=True)
        for i, (href, nm) in enumerate(cats):
            y, why = parse(href, nm)
            if not y:
                notes.append('skipped %s (%s)' % (href, why)); continue
            if not y['colors']:
                notes.append('skipped %s (no products listed)' % href); continue
            used = set()
            for c in y['colors']:
                c['img_file'], _ = save_jpg([c['img'], c['img_thumb']], d, color_file(y['slug'], c['no'], c['name'], used))
            first = next((c for c in y['colors'] if c['img_file']), None)
            if first:   # 실 줄 대표 사진이 따로 없어 첫 색 사진을 쓴다
                y['img_main'] = first['img']
                y['img_main_file'], _ = save_jpg([first['img'], first['img_thumb']], d, '%s_main.jpg' % y['slug'])
            out.append(y)
            write(d, out)
            print('  %d/%d %s | %s g %s m | %d colours' % (i + 1, len(cats), y['name'], y['ball_g'], y['ball_m'], len(y['colors'])), flush=True)
    except Blocked as e:
        notes.append('STOPPED (blocked): %s' % e)
    notes.append('no separate yarn-line photo on the site: img_main is the first shade photo')
    write(d, out)
    summary(KEY, d, out, notes)


if __name__ == '__main__':
    main()
