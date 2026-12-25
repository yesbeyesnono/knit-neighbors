# -*- coding: utf-8 -*-
"""대만 我愛手藝(iocraft.com.tw · 毛線·十字繡 전문점 자사몰, Shopline)의 실 — 자사 취급(蘇菲亞·EXCEL 등) + 수입(LANG·DIA·ROWAN 등).
   결과: resources/yarn_world/tw/iocraft/yarns.json + img/
   실행: python tools/yarn_world/tw_iocraft.py   (robots 의 Crawl-delay 5초를 지켜 느림)"""
import re, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _tw_shopline import *

KEY = 'iocraft'
BASE = 'https://www.iocraft.com.tw'
SHOP = '我愛手藝 iocraft'
CATS = ['yarn', 'winteryarn', 'summeryarn', 'springsummer-new', '手鉤紗', 'cleanyarns', 'babyyarns', 'saleyarns']
SKIP = ('材料包', '工具', '書', '針組', '套組', '圖稿', '福袋', '禮物盒', '切斷手鉤紗', '1包')
FOREIGN = ('日本', '瑞士', '義大利', '法國', '英國', '德國', '歐洲', '土耳其', '美國', '進口')


def main():
    d = out_dir(KEY)
    done = load_done(d)
    out, seen = [], set()
    try:
        for cat in CATS:
            urls = list_products(BASE, cat)
            print(cat, len(urls), flush=True)
            for u in urls:
                handle = u.rsplit('/', 1)[-1]
                slug = slugify(handle) or handle
                if slug in seen: continue
                seen.add(slug)
                if slug in done:
                    done[slug]['fibers'] = fibers((done[slug]['spec_raw'].get('成份') or '').replace(' / ', ', '))
                    y = done[slug]
                    if any(x in y['name'] for x in SKIP): continue
                    if y.get('brand'): y['brand'] = re.sub(r'^【[^】]*】\s*', '', y['brand']).replace('進口', '').strip() or None
                    out.append(y); continue
                s = page(u)
                p = product_json(s)
                if not p: print('  skip', handle); continue
                title = tr(p.get('title_translations'))
                if any(x in title for x in SKIP): continue
                summ = tr(p.get('summary_translations'))
                desc = description(s)
                # 브랜드: 제목의 '-' 앞(日本DIA-DDV毛線 → 日本DIA). 없으면 상품의 brand 칸
                bm = re.match(r'^([^\-－–]{2,14})[\-－–]\s*(.+)$', re.sub(r'^【[^】]*】\s*', '', title))
                brand = (p.get('brand') or '').strip() or (bm.group(1).strip() if bm else None)
                y = base_record(brand, slug, title, u, shop=SHOP,
                                imported=(any(k in (brand or title) for k in FOREIGN) or None) if brand else None)
                y['name_en'] = (p.get('title_translations') or {}).get('en') or None
                y['category_raw'] = cat
                spec = {}
                if summ: spec['簡介'] = summ
                lines = [x.strip() for x in summ.split('\n') if x.strip()]
                if lines and re.match(r'^[A-Z0-9][A-Z0-9\-]{2,14}$', lines[0]): spec['產品編號'] = lines[0]
                put = [x for x in lines if re.search(r'\d\s*g\b.*\d\s*m\b', x, re.I)]
                if put: spec['重量-長度'] = put[0]
                fl = [x for x in lines if re.search(r'\d\s*%', x)]
                if fl: spec['成份'] = ' / '.join(fl)
                kn = [x for x in lines if x.startswith('棒針')]; cr = [x for x in lines if re.match(r'^[鉤鈎勾]針', x)]
                if kn: spec['棒針'] = kn[0]
                if cr: spec['鉤針'] = cr[0]
                y['spec_raw'] = spec
                if len(put) == 1 and len(re.findall(r'\d\s*g\b', put[0], re.I)) == 1:
                    y['ball_g'] = num_g(put[0]); y['ball_m'] = num_m(put[0])
                y['fibers_raw'] = spec.get('成份'); y['fibers'] = fibers((spec.get('成份') or '').replace(' / ', ', '))
                y['needle_knit'] = spec.get('棒針'); y['needle_crochet'] = spec.get('鉤針')
                y['price_raw'] = (p.get('price') or {}).get('label') or None
                ps = (p.get('price_sale') or {}).get('label')
                if ps: y['price_sale_raw'] = ps
                y['desc'] = desc[:600] or None
                om = re.search(r'(?:產地|製造)\s*[:：]\s*([^\n]{1,20})', summ + '\n' + desc)
                y['origin_raw'] = om.group(1).strip() if om else None
                fill_media(y, p, d)
                out.append(y)
                if len(out) % 10 == 0:
                    print('  ', len(out), title, y['ball_g'], y['ball_m'], len(y['colors']), flush=True); write(d, out)
            write(d, out)
    except Blocked as e:
        print('BLOCKED', e)
    write(d, out)
    summary(KEY, d, out)


if __name__ == '__main__':
    main()
