# -*- coding: utf-8 -*-
"""해외 실을 한국 실 사전(yarn_catalog)과 같은 칸으로 옮긴다 — 기준은 하나.

  python tools/yarn_world/kr_std.py            → norm/world_yarns.jsonl (실) · norm/world_colors.jsonl (색)
  python tools/yarn_world/kr_std.py --no-img   색 사진을 열지 않음(색 값 없이)

 한국 사전과 같은 것: 굵기 7단계(100g 당 길이 기준 — yarn_weight_from_spec 과 같은 경계) · 소재 한국어 이름 ·
 촉감 8종 · 맞는 작품 9종 · 시즌 · 색 17계열.
 촉감·맞는 작품·시즌·색 계열은 이름·소재·사진에서 추정한 값이다(est=true). 규격(g·m·바늘·게이지)은 출처 그대로.
"""
import json, os, re, sys, colorsys
from concurrent.futures import ThreadPoolExecutor
from normalize import ROOT, load, norm_one, clean
import market

KR = {'wool': '울', 'cotton': '면', 'acrylic': '아크릴', 'nylon': '나일론', 'polyester': '폴리에스터', 'viscose': '레이온',
      'linen': '린넨', 'silk': '실크', 'alpaca': '알파카', 'mohair': '모헤어', 'cashmere': '캐시미어', 'angora': '앙고라',
      'metallic': '메탈릭', 'paper': '종이', 'elastane': '스판', 'polypropylene': '폴리프로필렌', 'yak': '야크',
      'camel': '카멜', 'microfiber': '극세사', 'other': '기타'}
PLANT = {'면', '린넨', '레이온', '종이'}
ANIMAL = {'울', '알파카', '모헤어', '캐시미어', '앙고라', '야크', '카멜'}


def kr_weight(m100):
    if not m100:
        return None
    return ('레이스·극세' if m100 >= 600 else '합세(Fingering)' if m100 >= 350 else '중세(Sport)' if m100 >= 250 else
            '합태(DK)' if m100 >= 200 else '병태(Worsted)' if m100 >= 120 else '극태(Bulky)' if m100 >= 60 else '초극태')


WC_KR = ['레이스·극세', '합세(Fingering)', '중세(Sport)', '합태(DK)', '병태(Worsted)', '극태(Bulky)', '초극태', '초극태']

TEX = [
    ('수세미사', r'scrub|スクラブ|たわし|タワシ|洗碗|菜瓜布|bulaşık|schwamm|creative bubble'),
    ('모헤어·헤일로', r'mohair|モヘア|モヘヤ|馬海|马海|毛海|tiftik|angora|アンゴラ|brushed|halo|kid ?silk|キッドシルク|suri|silk ?haze|hår|fluff'),
    ('부클·퍼', r'boucl|ブークレ|\bfur\b|ファー|teddy|テディ|curly|\bloop|ループ|圈圈|毛圈|皮草|feather|フェザー|eyelash|kürk|pelz|sherpa|fake ?fur|faux|ポンポン|pompon'),
    ('셔닐·벨벳·수면사', r'chenill|velvet|velour|samt|kadife|シェニール|ベルベット|モール|雪尼爾|雪尼尔|天鵝絨|絲絨|plush|fleece|フリース|softy|puffy|marshmallow|マシュマロ|dolphin baby|baby snuggle'),
    ('테이프·라피아·페이퍼', r'raffia|rafia|ラフィア|paper|papier|和紙|紙線|紙|\btape\b|テープ|ribbon|リボン|bändchen|拉菲|エコアンダリヤ|andaria|leather|レザー'),
    ('패브릭얀·코드', r't-?shirt|fabric|zpagetti|macram|マクラメ|\bcord\b|コード|\brope\b|ロープ|\btube\b|チューブ|spaghetti|trapillo|編織繩|布條|kordon|maccheroni|ribbon ?xl|jersey ?yarn|makrome'),
]


def texture(name, fk, extra=''):
    n = (str(name) + ' ' + str(extra)).lower()
    for t, pat in TEX:
        if re.search(pat, n, re.I):
            return t
    if fk.get('모헤어', 0) + fk.get('앙고라', 0) >= 20:
        return '모헤어·헤일로'
    if fk.get('종이', 0) >= 50:
        return '테이프·라피아·페이퍼'
    if fk.get('메탈릭', 0) >= 30:
        return '메탈릭'
    if fk.get('극세사', 0) >= 50:
        return '셔닐·벨벳·수면사'
    return '일반사'


def season(fk, name):
    if re.search(r'summer|sommer|サマー|夏|yaz\b|été|verano|estate', str(name), re.I):
        return '여름'
    if re.search(r'winter|ウィンター|冬|kış|hiver|invierno|inverno', str(name), re.I):
        return '겨울'
    if not fk:
        return None
    main = max(fk.items(), key=lambda x: x[1])[0]
    return '여름' if main in PLANT else '겨울' if main in ANIMAL else '사계절'


def uses(name, tex, se, fk, extra=''):
    s = (str(name) + ' ' + str(extra)).lower()
    u = set()
    if tex == '수세미사':
        return ['수세미']
    if tex == '패브릭얀·코드':
        u |= {'가방·바구니', '코스터·매트'}
    elif tex == '테이프·라피아·페이퍼':
        u |= {'가방·바구니', '여름 의류·소품'}
    elif tex == '셔닐·벨벳·수면사':
        u |= {'블랭킷·쿠션', '인형', '아기용품'}
    elif tex == '부클·퍼':
        u |= {'방한 소품', '인형'}
    elif tex == '모헤어·헤일로':
        u |= {'의류', '방한 소품'}
    else:
        u |= {'여름 의류·소품'} if se == '여름' else {'의류', '방한 소품'}
    if re.search(r'sock|ソックス|靴下|襪|strømpe|sokk|çorap|calz|strumpf', s):
        u.add('방한 소품')
    if re.search(r'baby|ベビー|赤ちゃん|寶寶|宝宝|bebe|bébé|bebek', s):
        u.add('아기용품')
    if re.search(r'amigurumi|あみぐるみ|玩偶|娃娃|toy', s):
        u.add('인형')
    if re.search(r'\bbag\b|バッグ|包包|çanta|tasche', s):
        u.add('가방·바구니')
    if re.search(r'blanket|ブランケット|毯|decke|battaniye', s):
        u.add('블랭킷·쿠션')
    return sorted(u)


def family(hexes):
    if len(hexes) > 1:
        return '멀티·믹스'
    r, g, b = (int(hexes[0][i:i + 2], 16) / 255 for i in (1, 3, 5))
    h, s, v = colorsys.rgb_to_hsv(r, g, b)
    h *= 360
    if v < 0.17:
        return '블랙'
    if s < 0.10:
        return '화이트·아이보리' if v > 0.85 else '블랙' if v < 0.25 else '그레이'
    if s < 0.30 and v > 0.72 and 15 <= h <= 75:
        return '화이트·아이보리' if s < 0.14 and v > 0.88 else '베이지·크림'
    if s < 0.20 and v < 0.72 and not (15 <= h <= 75):
        return '그레이'
    if h < 15 or h >= 345:
        return '와인·버건디' if v < 0.5 else '핑크' if s < 0.5 and v > 0.7 else '레드'
    if h < 40:
        return '브라운' if v < 0.6 else '베이지·크림' if s < 0.4 else '오렌지'
    if h < 65:
        return ('브라운' if h < 50 else '카키·올리브') if v < 0.5 else '베이지·크림' if s < 0.35 else '옐로·머스터드'
    if h < 95:
        return '카키·올리브' if (v < 0.6 or s < 0.45) else '그린'
    if h < 160:
        return '그린'
    if h < 195:
        return '민트·청록'
    if h < 250:
        return '네이비' if v < 0.42 else '블루·스카이'
    if h < 320:
        return '와인·버건디' if (h > 300 and v < 0.45) else '퍼플·라벤더'
    return '와인·버건디' if v < 0.5 else '핑크'


def img_color(path):
    """실 색 1~3개(hex)와 단색/멀티. 실뭉치 사진은 배경(가장자리 색)과 라벨(흰 종이)을 빼고 읽는다.
    (2026-12-27: 가운데 절반의 중간값을 쓰던 방식은 회색 배경·흰 라벨을 실 색으로 읽어 회색이 부풀었음)"""
    try:
        from PIL import Image
        im = Image.open(path).convert('RGB').resize((64, 64))
        px = list((im.get_flattened_data() if hasattr(im, 'get_flattened_data') else im.getdata()))
    except Exception:
        return None
    N = 64
    def med(ps):
        return tuple(sorted(c[i] for c in ps)[len(ps) // 2] for i in range(3))
    def hx(c):
        return '#%02x%02x%02x' % c
    ring = [px[y * N + x] for y in range(N) for x in range(N) if x < 4 or y < 4 or x >= N - 4 or y >= N - 4]
    bg = med(ring)
    dev = sorted(max(abs(p[i] - bg[i]) for i in range(3)) for p in ring)
    spread = dev[int(len(dev) * 0.8)]
    flat = spread < 60                      # 가장자리가 한 가지 색 = 배경이 있는 사진(아니면 편물·실 확대 사진)
    tol = max(30, spread * 1.6)
    core = [(x, y) for y in range(int(N * .14), int(N * .70)) for x in range(int(N * .2), int(N * .8))]
    cand = [px[y * N + x] for x, y in core]
    if flat:
        fg = [p for p in cand if max(abs(p[i] - bg[i]) for i in range(3)) > tol]
        if len(fg) < len(cand) * 0.10:      # 실이 배경과 같은 색(회색 배경의 회색 실 등)
            fg = cand
    else:
        fg = cand
    hs = [colorsys.rgb_to_hsv(r / 255, g / 255, b / 255) for r, g, b in fg]
    chrom = [(p, h) for p, (h, s, v) in zip(fg, hs) if s > 0.16 and v > 0.16]
    if len(chrom) >= len(fg) * 0.28:
        bins = [[] for _ in range(12)]
        for p, h in chrom:
            bins[int(h * 12) % 12].append(p)
        top = sorted(range(12), key=lambda i: -len(bins[i]))
        # 이웃한 색상 칸은 한 색으로 본다
        main = bins[top[0]] + bins[(top[0] + 1) % 12] + bins[(top[0] - 1) % 12]
        far = [i for i in top[1:4] if len(bins[i]) > len(chrom) * 0.20 and min(abs(i - top[0]), 12 - abs(i - top[0])) >= 3]
        if far:
            return [hx(med(main))] + [hx(med(bins[i])) for i in far[:2]], 'multi'
        return [hx(med(main))], 'solid'
    # 무채색 실(흰·회·검정): 밝은 무리와 어두운 무리 가운데 큰 쪽 — 흰 라벨이 작은 쪽으로 빠진다
    lum = [(0.3 * p[0] + 0.59 * p[1] + 0.11 * p[2], p) for p in fg]
    lo = [p for l, p in lum if l < 110]; hi = [p for l, p in lum if l >= 200]; mid = [p for l, p in lum if 110 <= l < 200]
    grp = max((lo, mid, hi), key=len)
    return [hx(med(grp or fg))], 'solid'


def main():
    out = os.path.join(ROOT, 'norm')
    os.makedirs(out, exist_ok=True)
    no_img = '--no-img' in sys.argv
    yarns, jobs, seen, raws = [], [], set(), []
    for top, k, i, r in load():
        o = norm_one(top, k, i, r)
        if o['key'] in seen:
            o['key'] += '~%d' % i      # 같은 가게 안에서 이름표(slug)가 겹치는 실
        seen.add(o['key'])
        fk = {}
        for a, v in (o['fiber'] or {}).items():
            fk[KR.get(a, a)] = round(fk.get(KR.get(a, a), 0) + v, 1)
        extra = ' '.join(str(r.get(x) or '') for x in ('category', 'categories', 'weight_class_raw', 'lead'))[:300]
        tex = texture(o['name'], fk, extra)
        se = season(fk, o['name'])
        wc = kr_weight(o['m100'])
        wc_est = False
        if not wc and o['wclass']:
            wc = WC_KR[o['wclass'][0]]; wc_est = True
        def raw(x):
            v = r.get(x)
            return None if v in (None, '', [], {}) else (v if isinstance(v, str) else json.dumps(v, ensure_ascii=False))[:400]
        base = top + '/' + k + '/'
        y = {'key': o['key'], 'src': o['src'], 'country': o['country'], 'brand': o['brand'], 'name': o['name'],
             'source_url': o['source_url'], 'ball_g': o['ball_g'], 'ball_m': o['ball_m'], 'm_per_100g': o['m100'],
             'weight_class': wc, 'weight_est': wc_est, 'weight_class_raw': raw('weight_class_raw'),
             'fibers': fk or None, 'fiber_main': max(fk.items(), key=lambda x: x[1])[0] if fk else None,
             'fibers_raw': raw('fibers_raw'), 'texture': tex, 'use_tags': uses(o['name'], tex, se, fk, extra), 'season': se,
             'est': True,
             'needle_min': o['needle_mm'][0] if o['needle_mm'] else None, 'needle_max': o['needle_mm'][1] if o['needle_mm'] else None,
             'hook_min': o['hook_mm'][0] if o['hook_mm'] else None, 'hook_max': o['hook_mm'][1] if o['hook_mm'] else None,
             'gauge_st_min': o['gauge_st'][0] if o['gauge_st'] else None, 'gauge_st_max': o['gauge_st'][1] if o['gauge_st'] else None,
             'gauge_row_min': o['gauge_row'][0] if o['gauge_row'] else None, 'gauge_row_max': o['gauge_row'][1] if o['gauge_row'] else None,
             'needle_raw': raw('needle_knit'), 'hook_raw': raw('needle_crochet'), 'gauge_raw': raw('gauge'),
             'price_raw': raw('price_raw'), 'discontinued': o['discontinued'], 'n_colors': o['n_colors'],
             'img': (base + r['img_main_file']) if r.get('img_main_file') else None, 'img_url': r.get('img_main')}
        yarns.append(y); raws.append(r)
        for j, c in enumerate(r.get('colors') or []):
            if not isinstance(c, dict):
                continue
            cno = str(c.get('no') or '')[:60] or None
            cname, promo = market.color_name(c.get('name') or c.get('name_en'))
            if promo or (not cno and not cname):      # 색이 아닌 선택지(행사 문구 · 용량만 적힌 것)
                continue
            jobs.append({'yarn_key': o['key'], 'ord': j, 'no': cno,
                         'name': cname,
                         'img': (base + c['img_file']) if c.get('img_file') else None, 'img_url': c.get('img'),
                         '_p': os.path.join(ROOT, top, k, c['img_file']) if c.get('img_file') else None})

    market.apply(yarns, raws)

    # --keep-color: 사진은 다시 읽지 않고 앞서 읽은 색을 그대로(묶기·가격만 고칠 때)
    kept = {}
    if '--keep-color' in sys.argv:
        for l in open(os.path.join(out, 'world_colors.jsonl'), encoding='utf-8'):
            c = json.loads(l); kept[c['img']] = (c['hex'], c['mode'], c['family'])

    def work(c):
        p = c.pop('_p')
        c['hex'] = c['mode'] = c['family'] = None
        if c['img'] and c['img'] in kept:
            c['hex'], c['mode'], c['family'] = kept[c['img']]
            return c
        if p and not no_img and os.path.isfile(p):
            res = img_color(p)
            if res:
                c['hex'], c['mode'] = res
                c['family'] = family(res[0])
        return c
    with ThreadPoolExecutor(8) as ex:
        cols = list(ex.map(work, jobs))
    with open(os.path.join(out, 'world_yarns.jsonl'), 'w', encoding='utf-8') as f:
        for y in yarns:
            f.write(json.dumps(y, ensure_ascii=False) + '\n')
    with open(os.path.join(out, 'world_colors.jsonl'), 'w', encoding='utf-8') as f:
        for c in cols:
            f.write(json.dumps(c, ensure_ascii=False) + '\n')
    import collections
    print('yarns', len(yarns), 'colors', len(cols), 'with hex', sum(1 for c in cols if c['hex']))
    for fld in ('weight_class', 'texture', 'season', 'fiber_main'):
        print(fld, collections.Counter(y[fld] for y in yarns).most_common(12))
    print('uses', collections.Counter(u for y in yarns for u in y['use_tags']).most_common())
    print('family', collections.Counter(c['family'] for c in cols).most_common())
    tw = [y for y in yarns if y['country'] == 'TW']
    print('TW', len(tw), '묶음', len({y['grp'] for y in tw}), '가격', sum(1 for y in tw if y['price_num']), '100g값', sum(1 for y in tw if y['price_100g']),
          '원산지', collections.Counter(y['origin'] for y in tw).most_common(8), '브랜드 채움', sum(1 for y in tw if y['brand_est']),
          '브랜드 없음', sum(1 for y in tw if not y['brand_std']))


if __name__ == '__main__':
    main()
