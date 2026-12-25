# -*- coding: utf-8 -*-
"""Charmkey(上海 Shanghai Charmkey Textile) 공식 사이트 charmkeytextile.com 의 손뜨개실 카탈로그.
   robots.txt: /error404 만 금지. 목록 /category/knitting-yarn,pN.html → 상품 /product/<key>.html
   색 이름·색별 사진은 사이트에 없다(제품 사진만) → colors 는 비움.
   결과: resources/yarn_world/cn/charmkey/yarns.json + img/
   실행: python tools/yarn_world/cn_charmkey.py"""
import re, html, sys, os, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _cn_extra import *

KEY = 'charmkey'
BASE = 'https://www.charmkeytextile.com'
PAGE_PAUSE = 1.0


def page(u):
    s = get(u); time.sleep(PAGE_PAUSE); return s


def main():
    d = out_dir(KEY)
    done = load_done(d)
    urls, n = [], 1
    while n <= 30:
        s = page('%s/category/knitting-yarn,p%d.html?url_key=knitting-yarn' % (BASE, n))
        i = s.find('JS_'); body = s
        new = [u for u in dict.fromkeys(re.findall(r'href="(/product/[^"]+\.html)"', body)) if u not in urls]
        # 옆 칸의 추천 상품은 모든 쪽에 같이 나오므로 새 주소가 없으면 끝
        if not new: break
        urls += new; n += 1
    print('product urls', len(urls), flush=True)
    out, notes = [], []
    try:
        for u in urls:
            slug = slugify(u.split('/product/')[1][:-5])
            if slug in done:
                out.append(done[slug]); continue
            s = page(BASE + u)
            m = re.search(r'(?is)<div class="name">(.*?)</div>', s)
            name = txt(m.group(1)) if m else ''
            cm = re.search(r'(?is)<div class="crumb">(.*?)</div>', s)
            bc = [txt(x) for x in re.findall(r'(?is)<a[^>]+href="/category/[^"]+"[^>]*>(.*?)</a>', cm.group(1) if cm else '')]
            k = s.find('Product description')
            blk = s[k:k + 1500] if k > 0 else ''
            blk = blk.split('Send Inquiry')[0]
            lines = [txt(x) for x in re.split(r'<br\s*/?>|</p>|</div>|</li>', blk)]
            spec = {}
            for ln in lines:
                mm = re.match(r'^([A-Za-z][A-Za-z ]{1,22})\s*[:：]\s*(.+)$', ln)
                if mm and mm.group(1).strip().lower() != 'product description':
                    spec[mm.group(1).strip()] = mm.group(2).strip()
            sku = re.search(r'(?is)<span>Sku:</span>([^<]+)', s)
            if sku: spec['Sku'] = txt(sku.group(1))
            if not name or not spec or bc and not any('yarn' in x.lower() for x in bc):
                notes.append('skipped (no spec / not yarn): ' + u); continue
            y = record('Charmkey', slug, name, BASE + u)
            y['spec_raw'] = spec
            if bc: y['spec_raw']['Category'] = ' > '.join(bc)
            y['ball_g'] = num_g(spec.get('Ball weight') or '')
            y['ball_m'] = num_m(spec.get('Length') or '')
            y['fibers_raw'] = spec.get('Blend')
            f = fibers(spec.get('Blend') or '')
            y['fibers'] = f if f and 99 <= sum(f.values()) <= 101 else {}
            y['needle_knit'] = spec.get('Needle Size') or spec.get('Needle size')
            y['weight_class_raw'] = bc[-1] if bc else None
            im = re.search(r'src="([^"]+/public/)300x300(/product/[^"]+)"', s)
            if im:
                y['img_main_file'], _ = save_jpg([im.group(1) + im.group(2).lstrip('/'), im.group(1) + '300x300' + im.group(2)], d, slug + '_main.jpg')
            out.append(y)
            if len(out) % 10 == 0:
                write(d, out); print(len(out), name, flush=True)
    except Blocked as e:
        notes.append('BLOCKED: %s' % e)
    write(d, out)
    summary(KEY, d, out, notes)


if __name__ == '__main__':
    main()
