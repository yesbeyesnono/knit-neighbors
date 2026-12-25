# -*- coding: utf-8 -*-
"""미국 Juniper Moon Farm 공식 사이트(junipermoonfarmyarn.com)의 실 규격·색 목록 수집.
   결과: resources/yarn_world/world/junipermoon/yarns.json (+ img/) (저장소에 올리지 않음)
   실행: python tools/yarn_world/junipermoon.py [img]
   사진은 knittingfever.com 에 있는데 그 호스트의 robots.txt 가 Anthropic 에이전트(ClaudeBot·Claude-Web·anthropic-ai)를
   Disallow: / 로 막아 두어 기본으로는 받지 않고 주소만 적는다('img' 를 붙여 사람이 직접 돌릴 때만 받음)."""
import re, os, json, sys, html
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _lys import *

KEY, BASE = 'junipermoon', 'https://junipermoonfarmyarn.com'


def parse(code, s):
    name = txt((re.search(r'<div class="yarn-name">(.*?)</div>', s, re.S) or ['', ''])[1])
    if not name: return {'skip': 'no yarn name'}
    comp = re.search(r'<div class="yarn-composition">(.*?)</div>', s, re.S)
    fib = {}
    if comp:
        for p, n in re.findall(r'<span class="fiber-amount">([\d.]+)</span>.*?<span class="fiber-name">(.*?)</span>', comp.group(1), re.S):
            fib[txt(n)] = float(p) if '.' in p else int(p)
    fr = txt(comp.group(1)).replace(' %', '%') if comp else None
    pu = txt((re.search(r'<div class="yarn-putup">(.*?)</div>', s, re.S) or ['', ''])[1])
    gauges = [txt(x) for x in re.findall(r'<div class="yarn-gauge">(.*?)</div>', s, re.S)]
    care = re.search(r'<ul class="yarn-care" title="([^"]*)"', s)
    spec = {}
    if fr: spec['composition'] = fr
    if pu: spec['put-up'] = pu
    for i, x in enumerate(gauges): spec['gauge %d' % (i + 1)] = x
    if care: spec['care'] = html.unescape(care.group(1))
    g, m, conv = putup(pu)
    if conv: spec['_note'] = 'converted from oz/yd'
    desc = txt((re.search(r'<div class="yarnline-descr">(.*?)</div>', s, re.S) or ['', ''])[1])
    main = re.search(r'<img src="([^"]+)" class="yarn-img"', s)
    colors = []
    for blk in re.findall(r'<li class="swatch"[^>]*>(.*?)</li>', s, re.S):
        im = re.search(r'<img src="([^"]+)"', blk)
        no = re.search(r'<div class="num">(.*?)</div>', blk, re.S)
        nm = re.search(r'<div class="name">(.*?)</div>', blk, re.S)
        colors.append({'no': txt(no.group(1)).lstrip('# ').strip() if no else None, 'name': txt(nm.group(1)) if nm else None,
                       'img': im.group(1) if im else None, 'img_file': None})
    return {
        'country': 'US', 'brand': 'Juniper Moon Farm', 'slug': code.lower(), 'name': name, 'source_url': '%s/yarn/%s' % (BASE, code),
        'lead': (re.split(r'(?<=[.!?])\s', desc) or [''])[0][:300], 'desc': desc[:800],
        'spec_raw': spec, 'ball_g': g, 'ball_m': m,
        'fibers': fib, 'fibers_raw': fr,
        'needle_knit': None, 'needle_crochet': None,
        'gauge': {'knit': next((x for x in gauges if 'knit' in x), None), 'crochet': next((x for x in gauges if 'crochet' in x), None)} if gauges else None,
        'weight_class_raw': None, 'price_raw': None, 'origin_raw': None,
        'img_main': main.group(1) if main else None, 'img_main_file': None, 'colors': colors,
    }


def main():
    d, cd = setup(KEY)
    img = 'img' in sys.argv
    out = []
    try:
        s = cached(cd, '_home.html', BASE + '/')
        codes = list(dict.fromkeys(re.findall(r'href="/yarn/([^"#?/]+)"', s)))
        print('yarns', len(codes), flush=True)
        for i, code in enumerate(codes):
            s = cached(cd, safe(code) + '.html', '%s/yarn/%s' % (BASE, code))
            y = parse(code, s) if s else {'skip': 'no page'}
            if y.get('skip'): print('  skip', code, y['skip'], flush=True); continue
            if img:
                y['img_main_file'] = save_jpg(y['img_main'], d, y['slug'] + '_main.jpg')
                color_files(y, d, y['slug'])
            out.append(y)
            print(i, len(codes), y['name'], y['ball_g'], y['ball_m'], len(y['colors']), flush=True)
    except Blocked as e:
        print('BLOCKED — stopping:', e, flush=True)
    finish(KEY, out, d)


if __name__ == '__main__': main()
