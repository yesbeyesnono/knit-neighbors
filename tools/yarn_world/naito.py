# -*- coding: utf-8 -*-
"""일본 内藤商事 의 털실 규격·사진 수집.
   회사 사이트 naitoshoji.co.jp 의 '毛糸ページはこちら'가 가리키는 공식 상품 사이트 craft-nsk.com/yarn/ 에서 읽는다
   (秋冬毛糸 /yarn/aw/ · 春夏毛糸 /yarn/ss/). robots.txt 의 Crawl-Delay 5초를 지킨다.
   색마다의 사진은 없고 사진 묶음 안에 색 견본표 한 장이 있다 → img_colors(몇 번째인지는 눈으로 보고 적은 CHART).
   단종(廃盤商品) 표시가 있는 실도 discontinued=true 로 함께 담는다.
   결과: resources/yarn_world/jp/naito/yarns.json + img/ (저장소에 올리지 않음)
   실행: python tools/yarn_world/naito.py"""
import re, html, json, os, sys, io, urllib.parse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import get, txt, nk, fibers, num_g, num_m, save_img, slugify, ROOT, Blocked

BASE = 'https://www.craft-nsk.com'
LISTS = [('aw', BASE + '/yarn/aw/'), ('ss', BASE + '/yarn/ss/')]
DELAY = 5
KEYS = '品番|品質|形状|色数|棒針|かぎ針|レース針|ゲージ|太さ|仕立|糸長|重量|価格|アフガン針'
# 사진 묶음에서 색 견본표가 몇 번째인지(1부터) — 눈으로 확인해 적은 것. 0 = 견본표 없음. 없으면 자동 판별
CHART = {'n-123': 3, 'n-125': 3, 'n-124': 3, 'n-115': 3, 'n-53': 2, 'n-118': 3, 'n-116': 3, 'n-117': 3, 'n-109': 2,
         'n-108': 2, 'n-100': 2, 'n-101': 2, 'n-113': 2, 'n-69': 3, 't-3': 2, 't-4': 2, 't-1': 2, 'w-32': 2, 'w-60': 2,
         'w-61': 2, 'f-10': 2, 'f-59': 2, 'n-121': 2, 'n-122': 2, 'f-64': 2, 'n-107': 2, 'r-15': 2, 'r-16': 2,
         'f-65': 2, 'f-24': 2, 'f-25': 2, 'gz-2': 2, 'n-57': 3, 'n-112': 2, 'f-60': 2, 'n-21': 2, 'n-22': 2}


def parse(path, season):
    u = BASE + urllib.parse.quote(path)
    s = get(u, pause=DELAY)
    m = re.search(r'id="content_area"', s)
    if not m: return []
    b = s[m.start():]; b = b[:b.find('</section>')]
    imgs = list(dict.fromkeys(re.findall(r'data-href="([^"]+)"', b)))
    mods = re.findall(r'class="j-module n j-text ">(.*?)</div>', b, re.S)
    if not mods: return []
    raw = [html.unescape(re.sub(r'<[^>]+>', '', x)).replace('\xa0', ' ') for x in re.split(r'</p>|<br\s*/?>', ' '.join(mods))]
    raw = [x.strip('\r\n\t ') for x in raw]
    raw = [x for x in raw if x.strip('\u3000 ')]
    disc = False
    if raw and '廃盤' in raw[0]: disc = True; raw = raw[1:]
    if not raw: return []
    name = txt(raw[0])
    spec, para, made, last = {}, [], None, None
    for r in raw[1:]:
        ln = txt(r)
        found = re.findall(r'(%s)\s*[：:]\s*(.*?)(?=\s+(?:%s)\s*[：:]|$)' % (KEYS, KEYS), ln)
        if found:
            for k, v in found: spec.setdefault(k, v.strip()); last = k
        elif r[:1] == '\u3000' and last: spec[last] += ' / ' + ln          # 들여 쓴 이어지는 줄
        elif re.search(r'製$', ln) and len(ln) <= 12: made = ln
        elif not spec: para.append(ln)
    if '品質' not in spec and '形状' not in spec: return []
    # 한 화면에 품번이 둘(예: R-15(#20)、R-16(#40))이면 실 두 개로 나눈다 — 값 뒤의 (R-15) 표시로 가름
    codes = re.findall(r'([A-Z]+-\d+)\s*(?:[（(]([^）)]*)[）)])?', nk(spec.get('品番', '')))
    variants = codes if len(codes) > 1 else [(nk(spec.get('品番', '')) or None, None)]
    out = []
    for code, tag in variants:
        sp = {}
        for k, v in spec.items():
            parts = [x.strip() for x in v.split(' / ')]
            if len(variants) > 1 and k != '品番' and any(re.search(r'[（(]\s*[A-Z]+-\d+\s*[）)]', nk(x)) for x in parts):
                mine = [x for x in parts if code in nk(x)]
                sp[k] = mine[0] if mine else v
            else: sp[k] = v
        if len(variants) > 1: sp['品番'] = code + ('(%s)' % tag if tag else '')
        put = sp.get('形状', '') + ' ' + sp.get('糸長', '')
        y = {
            'country': 'JP', 'brand': '内藤商事', 'slug': slugify(code or path.strip('/').split('/')[-1]) or slugify(path),
            'code': code, 'name': name + (' ' + tag if tag else ''), 'source_url': BASE + path, 'season': season,
            'discontinued': disc,
            'lead': para[0] if para else '', 'desc': ' '.join(para),
            'spec_raw': dict(sp, **({'生産国': made} if made else {})),
            'ball_g': num_g(put), 'ball_m': num_m(put),
            'fibers': fibers(sp.get('品質')), 'fibers_raw': sp.get('品質'),
            'needle_knit': sp.get('棒針'), 'needle_crochet': sp.get('かぎ針') or sp.get('レース針'),
            'gauge': sp.get('ゲージ'), 'weight_class': sp.get('太さ'), 'made_in': made,
            'color_count': int(nk(sp['色数'])) if re.fullmatch(r'\d+', nk(sp.get('色数', ''))) else None,
            'price_raw': sp.get('価格'),
            'img_main': imgs[0] if imgs else None, 'colors': [], '_imgs': imgs,
        }
        out.append(y)
    return out


def main():
    d = os.path.join(ROOT, 'naito'); os.makedirs(os.path.join(d, 'img'), exist_ok=True)
    out, seen, bad = [], set(), []
    try:
        paths = []
        for season, lu in LISTS:
            s = get(lu, pause=DELAY)
            m = re.search(r'id="content_area"', s); b = s[m.start():] if m else ''
            for h in re.findall(r'href="(/yarn/(?:aw|ss|all|am)/[^"]+/)"', b):
                h = urllib.parse.unquote(h)
                if h not in [p for p, _ in paths]: paths.append((h, season))
        print('list', len(paths), flush=True)
        for path, season in paths:
            ys = parse(path, season)
            if not ys: bad.append(path); print('  skip(no spec)', path, flush=True); continue
            for y in ys:
                imgs = y.pop('_imgs')
                if y['slug'] in seen: y['slug'] += '-' + str(len(out))
                seen.add(y['slug']); sl = y['slug']
                gal = [{'img': im, 'img_file': save_img(im, d, '%s_g%d.jpg' % (sl, k + 1))} for k, im in enumerate(imgs)]
                y['gallery'] = gal
                y['img_main_file'] = gal[0]['img_file'] if gal else None
                idx = CHART.get(sl, 0)
                if idx > len(gal): idx = 0
                if sl not in CHART: print('  !! 색 견본표 번호 없음(CHART 에 적을 것):', sl, flush=True)
                y['img_colors'] = gal[idx - 1]['img'] if idx else None
                y['img_colors_file'] = gal[idx - 1]['img_file'] if idx else None
                y['img_colors_index'] = idx or None
                out.append(y)
                print('  ', sl, y['name'], y['ball_g'], y['ball_m'], 'imgs', len(imgs), 'chart#', idx, flush=True)
    except Blocked as e:
        print('BLOCKED', e)
        if not out: return
    json.dump(out, open(os.path.join(d, 'yarns.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('saved', len(out), 'g+m', sum(1 for y in out if y['ball_g'] and y['ball_m']),
          'fibers', sum(1 for y in out if y['fibers']), 'chart', sum(1 for y in out if y.get('img_colors_file')), 'bad', bad, flush=True)


if __name__ == '__main__': main()
