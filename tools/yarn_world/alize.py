# -*- coding: utf-8 -*-
"""튀르키예 Alize 공식 사이트(alize.gen.tr — alizeyarns.com 도 여기로 넘어감)의 뜨개실 규격·사진·색 수집.
   목록: /el-orgu-iplik-koleksiyonu · 상세: /yumak/<slug> (영어 화면은 /lang/en 이 주는 쿠키로)
   색: 번호만 있고 이름은 없다. 색마다 단면 사진(kesit)을 받고, 볼 사진 주소는 img_ball 에 적어 둔다.
   결과: resources/yarn_world/world/alize/yarns.json + img/
   실행: python tools/yarn_world/alize.py"""
import re, html, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _world import fetch, txt, save_jpg, color_file, fix_url, out_dir, write, summary, Blocked
from _tr import cget, fibers_any, rng

KEY, BRAND, BASE = 'alize', 'Alize', 'https://www.alize.gen.tr'
LIST_URL = BASE + '/el-orgu-iplik-koleksiyonu'
JAR = None


def get(u):
    return cget(u, ['-b', JAR, '-c', JAR])


def listing():
    s = get(LIST_URL)
    out = []
    for sl, nm, rest in re.findall(r'href="https://www\.alize\.gen\.tr/yumak/([^" ]+) ?"[^>]*>\s*([^<]+)</a>(.*?)</li>', s, re.S):
        if sl not in [x[0] for x in out]:
            out.append((sl, txt(nm), txt(rest)))
    return out


def parse(slug, lname, tag):
    u = '%s/yumak/%s' % (BASE, slug)
    s = get(u)
    i = s.find('id="t_teknik"')
    if i < 0:
        return None, 'no technical tab'
    spec = {}
    for k, v in re.findall(r'<h5[^>]*>(.*?)</h5>\s*<p[^>]*>(.*?)</p>', s[i:i + 12000], re.S):
        k, v = txt(k), txt(v)
        if k and v and k != 'Warning':
            spec[k] = v
    h = re.search(r'<h2 class="font-36"[^>]*>(.*?)</h2>', s, re.S)
    name = txt(h.group(1)) if h else lname
    lead = re.search(r'<ol class="breadcrumb[^>]*>\s*<li><a[^>]*>(.*?)<br', s, re.S)
    ln = spec.get('Lenght') or spec.get('Length') or ''
    g = re.search(r'(\d+(?:[.,]\d+)?)\s*g', ln)
    m = re.search(r'(\d+(?:[.,]\d+)?)\s*m(?![a-z])', ln)
    main = re.search(r'id="my_image"\s+src="([^"]+)"', s)
    colors, seen = [], set()
    for href, no, ball, thumb in re.findall(
            r'<a href="([^"]*)" id="kesit_resim"\s*data-bilgi="([^"]*)"\s*data-id="([^"]*)"\s*>\s*<img src="([^"]*)"', s, re.S):
        no = no.strip()
        if (no, href) in seen:
            continue
        seen.add((no, href))
        colors.append({'no': no, 'name': '', 'img': fix_url(href, BASE), 'img_thumb': fix_url(thumb, BASE),
                       'img_ball': (BASE + '/uploads/' + ball.strip()) if ball.strip() else None, 'img_file': None})
    comp = spec.get('Content')
    return {
        'country': 'TR', 'brand': BRAND, 'slug': slug, 'name': name, 'source_url': u,
        'lead': txt(lead.group(1)) if lead else '', 'desc': '',
        'spec_raw': spec,
        'ball_g': rng(float(g.group(1).replace(',', '.')) if g else None, 5, 1000),
        'ball_m': rng(float(m.group(1).replace(',', '.')) if m else None, 5, 3000),
        'fibers': fibers_any(comp), 'fibers_raw': comp,
        'needle_knit': spec.get('Knitting Needle'), 'needle_crochet': spec.get('Crochet Needle'), 'gauge': None,
        'weight_class_raw': spec.get('Yarn Type'), 'price_raw': None, 'origin_raw': None,
        'discontinued': False, 'notice': tag or None,
        'img_main': fix_url(main.group(1), BASE) if main else None, 'img_main_file': None, 'colors': colors,
    }, None


def main():
    global JAR
    d = out_dir(KEY)
    JAR = os.path.join(d, '_cookies.txt')
    notes, out = [], []
    try:
        fetch(BASE + '/lang/en', ['-c', JAR, '-o', os.devnull])
        lst = listing()
        print(BRAND, 'listed', len(lst), flush=True)
        for i, (sl, nm, tag) in enumerate(lst):
            y, why = parse(sl, nm, tag)
            if not y:
                notes.append('skipped %s (%s)' % (sl, why)); continue
            y['img_main_file'], _ = save_jpg(y['img_main'], d, '%s_main.jpg' % sl)
            used = set()
            for c in y['colors']:
                c['img_file'], _ = save_jpg([c['img'], c.pop('img_thumb', None)], d, color_file(sl, c['no'], c['name'], used))
            out.append(y)
            write(d, out)
            print('  %d/%d %s | %s g %s m | %s | %d colours' % (i + 1, len(lst), y['name'], y['ball_g'], y['ball_m'], y['fibers'], len(y['colors'])), flush=True)
    except Blocked as e:
        notes.append('STOPPED (blocked): %s' % e)
    write(d, out)
    if os.path.exists(JAR):
        os.remove(JAR)
    summary(KEY, d, out, notes)


if __name__ == '__main__':
    main()
