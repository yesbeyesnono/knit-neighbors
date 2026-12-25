# -*- coding: utf-8 -*-
"""대만 織物學 Ting Knitting(타이베이 실 가게 자사몰 shop.tingknitting.design, Shopline)의 실 —
   대만 손염색 玄染 Sevenfold + 수입 인디 브랜드. 브랜드별 카테고리를 돈다.
   결과: resources/yarn_world/tw/tingknitting/yarns.json + img/
   실행: python tools/yarn_world/tw_tingknitting.py   (Crawl-delay 5초)"""
import re, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _tw_shopline import *

KEY = 'tingknitting'
BASE = 'https://shop.tingknitting.design'
SHOP = '織物學 Ting Knitting'
# (카테고리, 사이트에 적힌 브랜드 이름)
BRANDS = [
    ('sevenfold', 'Sevenfold 玄染 (TW)'), ('amirisu-jp', 'Amirisu (JP)'), ('chappy-yarn', 'Chappy Yarn (JP)'),
    ('habu-textile', 'Habu Textile'), ('harrisville-designs', 'Harrisville Designs (US)'), ('isager', 'Isager (DK)'),
    ('itobatake', 'Itobatake (JP)'), ('itoito', 'itoito'), ('jill-draper-make-stuff-us', 'Jill Draper Make Stuff (U.S.)'),
    ('la-bien-aimee', 'La Bien Aimée'), ('mominoki', 'Mominoki'), ('nomadnoos', 'Nomadnoos'), ('olann-mills', 'Olann Mills'),
    ('pascuali', 'Pascuali'), ('qing-fibre', 'Qing Fibre'), ('urth-yarns', 'Urth Yarns'), ('spincycle', 'Spincycle'),
    ('swy', 'Sweet Georgia Yarns'), ('walk-collection-1', 'Walk Collection'), ('walcot', 'Walcot'),
    ('the-wandering-flock', 'The Wandering Flock (NY)'), ('the-wee-yarn-company', 'The Wee Yarn Company'), ('woolfolk', 'Woolfolk'),
]
SKIP = re.compile(r'kit|材料包|配色包|book|書|needle|針|pattern|織圖|button|鈕扣|bag|袋|tote|pin|徽章|magazine|雜誌|gift|禮', re.I)


def derive(y):
    """spec_raw 에서 숫자·소재를 다시 읽는다(이미 모은 기록에도 쓴다)."""
    spec = y['spec_raw']
    one_g = lambda t: len(re.findall(r'\d\s*(?:g|克|公克)(?![a-z])', nk(t), re.I)) == 1
    one_m = lambda t: len(re.findall(r'\d\s*(?:m|公尺|米)(?![a-z])', nk(t), re.I)) == 1
    y['ball_g'] = y['ball_m'] = None
    psrc = spec.get('重量/長度(敘述)') or ''
    wsrc = spec.get('重量') or psrc
    lsrc = spec.get('長度') or spec.get('Length') or spec.get('Yardage') or psrc
    if wsrc and one_g(wsrc): y['ball_g'] = num_g(wsrc)
    if lsrc and one_m(lsrc): y['ball_m'] = num_m(lsrc)
    fr = spec.get('成分') or spec.get('材質') or spec.get('Fiber') or spec.get('Fibre') or spec.get('成分(敘述)')
    y['fibers_raw'] = fr
    ft = (fr or '')
    if psrc and psrc in ft: ft = ft.replace(psrc, '')
    y['fibers'] = fibers(re.sub(r'\s+/\s+', ', ', ft))


def main():
    d = out_dir(KEY)
    done = load_done(d)
    out, seen = [], set()
    try:
        for cat, brand in BRANDS:
            urls = list_products(BASE, cat)
            print(brand, len(urls), flush=True)
            for u in urls:
                handle = u.rsplit('/', 1)[-1]
                slug = slugify(handle) or handle
                if slug in seen: continue
                seen.add(slug)
                if slug in done:
                    derive(done[slug]); out.append(done[slug]); continue
                s = page(u)
                p = product_json(s)
                if not p: print('  skip', handle); continue
                title = tr(p.get('title_translations'))
                if SKIP.search(title): continue
                desc = description(s)
                summ = tr(p.get('summary_translations'))
                text = (summ + '\n' + desc).strip()
                lines = [x.strip() for x in text.split('\n') if x.strip()]
                y = base_record(brand, slug, title, u, shop=SHOP, imported='(TW)' not in brand)
                y['name_en'] = (p.get('title_translations') or {}).get('en') or None
                spec = {}
                fl = [x for x in lines if re.search(r'\d\s*%', x) and len(x) < 160]
                put = [x for x in lines if re.search(r'\d\s*(?:g|克)\b', x, re.I) and re.search(r'\d\s*(?:m|公尺|米)\b', x, re.I) and len(x) < 120]
                if fl: spec['成分(敘述)'] = fl[0]
                if put: spec['重量/長度(敘述)'] = put[0]
                for ln in lines:
                    m = re.match(r'^(成分|材質|重量|長度|針號|建議針號|密度|織片密度|產地|粗細|Weight|Gauge|Needle|Fiber|Fibre|Length|Yardage)\s*[:：｜|]\s*(.+)$', ln, re.I)
                    if m and m.group(1) not in spec: spec[m.group(1)] = m.group(2).strip()
                if not fl and not put and not spec:
                    continue                                 # 규격 글이 전혀 없는 것(소품 등)은 실로 보지 않는다
                y['spec_raw'] = spec
                derive(y)
                nd = spec.get('針號') or spec.get('建議針號') or spec.get('Needle')
                y['needle_knit'] = nd; y['gauge'] = spec.get('密度') or spec.get('織片密度') or spec.get('Gauge')
                y['weight_class_raw'] = spec.get('粗細') or spec.get('Weight')
                y['origin_raw'] = spec.get('產地')
                y['price_raw'] = (p.get('price') or {}).get('label') or None
                y['desc'] = desc[:600] or None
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
