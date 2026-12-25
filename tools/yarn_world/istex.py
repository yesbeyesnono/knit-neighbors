# -*- coding: utf-8 -*-
"""아이슬란드 Ístex(Lopi) 공식 사이트(istex.is, 영어 화면 /en/)의 뜨개실 규격·사진·색 수집.
   목록: 영어 첫 화면 메뉴의 Lopi(/en/vorur/<실>/)와 Other products(/en/other-products/<실>/) — 규격 글에 무게·길이가 없는 것은 건너뜀
   상세: 실 페이지 머리의 규격 글(<strong>이름</strong>: 값)과 색 카드(elementor-post: 사진·색 이름·번호)
   robots.txt 의 Disallow(/wp-admin/ 등)에 걸리는 주소는 쓰지 않는다.
   결과: resources/yarn_world/world/istex/yarns.json + img/
   실행: python tools/yarn_world/istex.py"""
import re, html, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _world import get, txt, fibers, num_g, num_m, save_jpg, color_file, out_dir, write, summary, Blocked

KEY, BRAND, BASE = 'istex', 'Ístex (Lopi)', 'https://istex.is'
LIST_URL = BASE + '/en/'


def cards(s):
    out = []
    for art in re.split(r'<article class="elementor-post', s)[1:]:
        art = art.split('</article>')[0]
        t = re.search(r'<h3 class="elementor-post__title">\s*<a href="([^"]+)"[^>]*>(.*?)</a>', art, re.S)
        if not t:
            continue
        ex = re.search(r'<div class="elementor-post__excerpt">(.*?)</div>', art, re.S)
        im = re.search(r'<img[^>]*?data-lazy-src="([^"]+)"', art) or re.search(r'<img[^>]*?\ssrc="(https?://[^"]+)"', art)
        out.append({'no': txt(ex.group(1)) if ex else '', 'name': txt(t.group(2)), 'url': t.group(1),
                    'img': html.unescape(im.group(1)) if im else None, 'img_file': None})
    return out


def parse(u):
    s = get(u)
    if not s:
        return None, 'page not found'
    b = re.sub(r'<script.*?</script>|<style.*?</style>', '', s, flags=re.S)
    h1 = re.search(r'<h1[^>]*>(.*?)</h1>', b, re.S)
    spec = {}
    for k, v in re.findall(r'<strong>([^<]{2,40})</strong>\s*:?\s*(.*?)(?=<br\s*/?>|</p>)', b, re.S):
        k, v = txt(k).strip(' :'), txt(v).lstrip(': ').strip()
        if v and k not in spec:
            spec[k] = v
    ball = next((v for k, v in spec.items() if re.search(r'ball|skein|plate|hank|cone|wheel', k, re.I)), '')
    if not (num_g(ball) or num_m(ball)):
        return None, 'no ball weight/length in the spec text'
    mat = next((v for k, v in spec.items() if re.search(r'material', k, re.I)), None)
    dm = re.search(r'<strong>[^<]*</strong>.*?</p>\s*((?:<p>.*?</p>\s*)+)', b, re.S)
    desc = txt(dm.group(1)) if dm else ''
    colors, seen, page = [], set(), 1
    cur = b
    while True:
        new = [c for c in cards(cur) if c['url'] not in seen]
        for c in new:
            seen.add(c['url']); colors.append(c)
        page += 1
        nxt = '%spage/%d/' % (u, page)
        if not new or nxt not in cur or page > 15:
            break
        cur = get(nxt)
    og = re.search(r'<meta property="og:image" content="([^"]+)', s)
    return {
        'country': 'IS', 'brand': BRAND, 'slug': u.rstrip('/').rsplit('/', 1)[1], 'name': txt(h1.group(1)) if h1 else '', 'source_url': u,
        'lead': (desc.split('. ')[0] + '.')[:300] if desc else '', 'desc': desc[:700], 'spec_raw': spec,
        'ball_g': num_g(ball.split('~')[0]) or num_g(ball), 'ball_m': num_m(ball.split('~')[-1]),
        'fibers': fibers(mat), 'fibers_raw': mat,
        'needle_knit': next((v for k, v in spec.items() if re.search(r'needle', k, re.I)), None), 'needle_crochet': None,
        'gauge': next((v for k, v in spec.items() if re.search(r'gauge', k, re.I)), None),
        'weight_class_raw': None, 'price_raw': None, 'origin_raw': None, 'discontinued': False,
        'img_main': og.group(1) if og else None, 'img_main_file': None, 'colors': colors,
    }, None


def main():
    d = out_dir(KEY)
    notes, out = [], []
    try:
        s = get(LIST_URL)
        urls = []
        for u in re.findall(r'href="(https://istex\.is/en/(?:vorur|other-products)/[^"/#?]+/)"', s):
            if u not in urls:
                urls.append(u)
        print(BRAND, 'list', len(urls), flush=True)
        for i, u in enumerate(urls):
            y, why = parse(u)
            if not y:
                notes.append('skipped %s (%s)' % (u, why)); continue
            y['img_main_file'], _ = save_jpg(y['img_main'], d, '%s_main.jpg' % y['slug'])
            used = set()
            for c in y['colors']:
                c['img_file'], _ = save_jpg(c['img'], d, color_file(y['slug'], c['no'], c['name'], used))
            out.append(y)
            write(d, out)
            print('  %d/%d %s | %s g %s m | %d colours' % (i + 1, len(urls), y['name'], y['ball_g'], y['ball_m'], len(y['colors'])), flush=True)
    except Blocked as e:
        notes.append('STOPPED (blocked): %s' % e)
    write(d, out)
    summary(KEY, d, out, notes)


if __name__ == '__main__':
    main()
