# -*- coding: utf-8 -*-
"""네덜란드 Durable 공식 사이트(durableyarn.com)의 뜨개실 규격·사진·색 수집.
   목록: /garens (메뉴의 /garens/<slug>)  ·  상세: /garens/<slug> (규격 표 + 색 전체가 한 페이지에) · 색 사진은 원본(/uploads/images/yarn/original/)을 받아 줄여 저장
   한 페이지에 실이 둘(규격 표가 둘)이면 g·m 은 비우고 spec_raw 에 표 제목과 함께 그대로 둔다.
   결과: resources/yarn_world/world/durable/yarns.json + img/
   실행: python tools/yarn_world/durable.py"""
import re, html, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _world import get, txt, fibers, num_g, num_m, save_jpg, color_file, fix_url, out_dir, write, summary, Blocked

KEY, BRAND, BASE = 'durable', 'Durable', 'https://durableyarn.com'
LIST_URL = BASE + '/garens'
NOT_KNIT = {'durable-latch-hook-yarn'}          # 뜨개·코바늘 실이 아님(러그 훅 실)


def listing():
    s = get(LIST_URL)
    out = []
    for sl, nm in re.findall(r'href="https://durableyarn\.com/garens/([a-z0-9\-]+)"[^>]*>([^<]*)</a>', s):
        if sl not in [x[0] for x in out]:
            out.append((sl, txt(nm)))
    return out


def parse(slug, menu_name):
    u = '%s/garens/%s' % (BASE, slug)
    s = get(u)
    i = s.find('<h1')
    if i < 0:
        return None, 'no h1'
    h1 = re.search(r'<h1[^>]*>(.*?)</h1>', s[i:], re.S)
    name = txt(h1.group(1)) or menu_name
    body = s[i + h1.end():]
    for stop in ('<b>Patronen', '<!-- Media -->', 'class="row no-print"'):
        j = body.find(stop)
        if j > 0:
            body = body[:j]
    paras = [txt(p) for p in re.findall(r'<p[^>]*>(.*?)</p>', re.sub(r'<table.*?</table>', '', body, flags=re.S), re.S)]
    paras = [p for p in paras if p and not p.lower().startswith('specificaties')]
    tables = []
    for m in re.finditer(r'<table.*?</table>', body, re.S):
        heads = [txt(x) for x in re.findall(r'<h[2-5][^>]*>(.*?)</h[2-5]>', body[:m.start()], re.S)]
        heads = [x for x in heads if x]
        strong = [re.sub(r'(?i)^specificaties\s*', '', txt(x)).strip(' :') for x in re.findall(r'<strong>(.*?)</strong>', body[:m.start()], re.S)]
        title = (strong[-1] if strong and strong[-1] else '') or (heads[-1] if heads else '') or 'tabel %d' % (len(tables) + 1)
        rows = {}
        for k, v in re.findall(r'<tr[^>]*>\s*<td[^>]*>(.*?)</td>\s*<td[^>]*>(.*?)</td>', m.group(0), re.S):
            if txt(k):
                rows[txt(k).rstrip(':').strip()] = txt(v)
        if rows:
            tables.append((title, rows))
    if not tables:                              # 표 없이 'Gewicht: 100 gram<br>Looplengte: …' 로 적은 페이지
        for p in re.findall(r'<p[^>]*>(.*?)</p>', body, re.S):
            rows = {}
            for line in re.split(r'<br\s*/?>', p):
                kv = re.match(r'\s*([A-Za-z][A-Za-z ]{2,30}):\s*(.+)$', txt(line))
                if kv:
                    rows[kv.group(1).strip()] = kv.group(2).strip()
            if any(k.lower().startswith(('gewicht', 'looplengte')) for k in rows):
                tables.append(('', rows)); break
    multi = len(tables) > 1
    spec = {}
    for title, rows in tables:
        for k, v in rows.items():
            spec[('%s / %s' % (title, k)) if multi else k] = v
    one = tables[0][1] if len(tables) == 1 else {}
    pick = lambda *keys: next((v for k, v in one.items() if any(k.lower().startswith(x) for x in keys)), None)
    comp = pick('samenstelling')
    if multi:                                   # 두 실의 혼용률이 똑같이 적혀 있을 때만 채운다
        cs = {v for _, rows in tables for k, v in rows.items() if k.lower().startswith('samenstelling')}
        comp = cs.pop() if len(cs) == 1 else None
    md = re.search(r'<meta name="description" content="([^"]*)"', s)
    md = txt(md.group(1)) if md else ''
    g, mtr, src = num_g(pick('gewicht')), num_m(pick('looplengte')), 'table' if one else None
    if not tables and md:                       # 규격 칸이 없는 페이지: 사이트가 적어 둔 페이지 설명 글에서(값이 하나뿐일 때만)
        gs = set(re.findall(r'(\d+)\s*gram', md)); ms = set(re.findall(r'(\d+)\s*meter', md))
        if len(gs) == 1 and len(ms) == 1:
            g, mtr, src = num_g(gs.pop() + ' g'), num_m(ms.pop() + ' m'), 'meta description'
            spec['meta description'] = md
        if not comp and re.search(r'\d\s*%', md):
            f = fibers(' '.join(re.findall(r'\d+\s*%\s*[a-z ]+?(?=\s*(?:,|\.|$)|\s+en\b)', md)))
            if f and abs(sum(f.values()) - 100) < 1:
                comp = ', '.join('%s%% %s' % (v, k) for k, v in f.items())
                spec.setdefault('meta description', md)
    colors = []
    for a, title in re.findall(r'<div class="yarn-item">\s*(.*?)<p class="yarn-title[^"]*">(.*?)</p>', s[:i], re.S):
        t = txt(title)
        if not t:
            continue
        big = re.search(r'<a href="([^"]+)"[^>]*fancyBoxLink', a)
        small = re.search(r'data-src="([^"]+)"', a)
        m = re.match(r'((?:No\.\s*\d+\s+)?[A-Z]?\d[0-9A-Za-z\-/.]*)(?:\s+(.*))?$', t)
        colors.append({'no': m.group(1) if m else '', 'name': ((m.group(2) or '').strip() or None) if m else t,
                       'img': fix_url(big.group(1) if big else (small.group(1) if small else None), BASE),
                       'img_thumb': fix_url(small.group(1), BASE) if small else None, 'img_file': None})
    og = re.search(r'<meta property="og:image" content="([^"]+)"', s)
    main = html.unescape(og.group(1)) if og else None
    desc = ' '.join(paras)
    needle = pick('advies naalddikte', 'naalddikte', 'advies')
    y = {
        'country': 'NL', 'brand': BRAND, 'slug': slug, 'name': name, 'source_url': u,
        'lead': paras[0][:300] if paras else '', 'desc': desc[:700],
        'spec_raw': spec,
        'ball_g': g, 'ball_m': mtr, 'spec_source': src,
        'fibers': fibers(comp), 'fibers_raw': comp,
        'needle_knit': needle, 'needle_crochet': None, 'gauge': pick('stekenverhouding', 'proeflap'),
        'weight_class_raw': None, 'price_raw': None, 'origin_raw': None, 'discontinued': False,
        'multi_line_page': multi,
        'img_main': main, 'img_main_alt': main.replace('/crop_small/', '/detail/') if main else None,
        'img_main_file': None, 'colors': colors,
    }
    return y, None


def main():
    d = out_dir(KEY)
    notes, out = [], []
    try:
        lst = listing()
        print(BRAND, 'list', len(lst), flush=True)
        for i, (sl, nm) in enumerate(lst):
            if sl in NOT_KNIT:
                notes.append('not collected (not a knitting/crochet yarn): %s' % sl); continue
            y, why = parse(sl, nm)
            if not y:
                notes.append('skipped %s (%s)' % (sl, why)); continue
            alt = y.pop('img_main_alt')
            y['img_main_file'], got = save_jpg([alt.replace('/detail/', '/original/') if alt else None, alt, y['img_main']], d, '%s_main.jpg' % sl)
            if got:
                y['img_main'] = got
            used = set()
            for c in y['colors']:
                c['img_file'], got = save_jpg([c['img'].replace('/crop_large/', '/original/') if c['img'] else None, c['img'], c.pop('img_thumb', None)], d, color_file(sl, c['no'], c['name'] or '', used))
                if got:
                    c['img'] = got
            out.append(y)
            write(d, out)
            print('  %d/%d %s | %s g %s m | %s | %d colours%s' % (i + 1, len(lst), y['name'], y['ball_g'], y['ball_m'], y['fibers'], len(y['colors']),
                                                               ' | multi' if y['multi_line_page'] else ''), flush=True)
    except Blocked as e:
        notes.append('STOPPED (blocked): %s' % e)
    write(d, out)
    summary(KEY, d, out, notes)


if __name__ == '__main__':
    main()
