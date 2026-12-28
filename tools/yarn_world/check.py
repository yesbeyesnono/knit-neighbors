# -*- coding: utf-8 -*-
"""실 자료 오류 점검 — 모든 지역 세션이 같은 기준으로 쓰는 도구(읽기만, 원자료는 고치지 않는다).

  python tools/yarn_world/check.py <이름> <yarns.json 이 든 폴더 또는 파일> [더 …] [--sheet] [--out 폴더] [--reread]
    예) python tools/yarn_world/check.py tw resources/yarn_world/tw/no1 resources/yarn_world/tw/muscraft --sheet
        python tools/yarn_world/check.py kr resources/yarn/kr_new/catalog.json

 결과: resources/yarn_world/_check/<이름>/findings.json (걸린 것 전부) · summary.json (종류별 수) ·
       sheet_bad_N.png (이름과 읽은 색이 다른 것) · sheet_rand_N.png (가게마다 고르게 무작위) — --sheet 일 때
 걸린 것은 '의심'이다. 출처와 견주어 진짜 오류인지 사람이(세션이) 가린다.
"""
import collections, json, os, random, re, statistics, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import color_read, kr_std, market, normalize as N  # noqa: E402

ROOT = os.path.abspath(N.ROOT)
# 색 이름 → 계열. 두 계열이 함께 걸리는 이름(blue green 등)은 판단하지 않는다.
NAME = [('블랙', r'\bblack\b|黑|ブラック|黒|schwarz|\bnoir\b|\bnero\b|\bsvart\b|\bmusta\b|블랙|검정'),
        ('화이트·아이보리', r'\bwhite\b|ivory|白|ホワイト|weiss|weiß|\bblanc|ecru|\bhvit|\bhvid|valkoinen|화이트|아이보리|흰'),
        ('그레이', r'\bgr[ae]y\b|灰|グレー|\bgrau\b|\bgris\b|grigio|\bgrå\b|harmaa|그레이|회색'),
        ('레드', r'\bred\b|紅|赤|レッド|\brot\b|\brouge\b|\brojo\b|\brosso\b|\brød\b|\bröd\b|punainen|레드|빨강'),
        ('핑크', r'\bpink\b|粉|ピンク|\brosa\b|핑크|분홍'),
        ('옐로·머스터드', r'yellow|黃|黄|イエロー|\bgelb\b|\bjaune\b|mustard|\bgul\b|keltainen|옐로|노랑|머스타드|머스터드'),
        ('오렌지', r'orange|橘|橙|オレンジ|오렌지|주황'), ('네이비', r'navy|藏青|深藍|紺|ネイビー|네이비|곤색'),
        ('블루·스카이', r'\bblue\b|藍|青|ブルー|\bblau\b|\bbleu\b|\bazul\b|\bblå\b|sininen|블루|파랑|하늘'),
        ('그린', r'\bgreen\b|綠|緑|グリーン|\bgrün\b|\bvert\b|\bverde\b|\bgrønn\b|\bgrön\b|vihreä|그린|초록|녹색'),
        ('퍼플·라벤더', r'purple|violet|lavender|lilac|紫|パープル|\blila\b|퍼플|보라|라벤더'),
        ('브라운', r'\bbrown\b|棕|咖啡|茶|ブラウン|\bbraun\b|chocolate|\bbrun\b|ruskea|브라운|갈색|초코'),
        ('베이지·크림', r'beige|cream|米色|ベージュ|베이지|크림'),
        ('민트·청록', r'\bmint\b|turquoise|\bteal\b|薄荷|ミント|türkis|민트|청록'),
        ('카키·올리브', r'khaki|olive|卡其|カーキ|카키|올리브'), ('와인·버건디', r'\bwine\b|burgundy|bordeaux|酒紅|ワイン|와인|버건디')]
NEAR = {'네이비': '블루·스카이 블랙 퍼플·라벤더 그레이', '블루·스카이': '네이비 민트·청록 그레이 퍼플·라벤더', '레드': '와인·버건디 핑크 오렌지',
        '핑크': '레드 와인·버건디 퍼플·라벤더 베이지·크림 오렌지', '화이트·아이보리': '베이지·크림 그레이',
        '베이지·크림': '화이트·아이보리 브라운 옐로·머스터드 그레이 오렌지', '브라운': '베이지·크림 오렌지 와인·버건디 카키·올리브 블랙 레드 그레이',
        '그린': '카키·올리브 민트·청록', '카키·올리브': '그린 브라운 옐로·머스터드 베이지·크림 그레이', '민트·청록': '그린 블루·스카이',
        '옐로·머스터드': '오렌지 베이지·크림 카키·올리브 브라운', '오렌지': '레드 옐로·머스터드 브라운', '퍼플·라벤더': '와인·버건디 핑크 네이비 블루·스카이 그레이',
        '와인·버건디': '레드 브라운 퍼플·라벤더 핑크 블랙', '그레이': '블랙 화이트·아이보리 베이지·크림 블루·스카이', '블랙': '그레이 네이비 브라운'}
NOTCOLOR = re.compile(r'\d+\s*(?:入|球|顆|個セット|玉セット|balls?\b|pack\b|볼\s*세트)|請備註|加購|運費|배송|옵션|선택|품절|재입고|SOLD ?OUT|缺貨|お選び|選択|choose|select\b|\bkit\b|도안', re.I)
NOTYARN = re.compile(r'needle|\bhook\b|pattern book|\bkit\b|키트|세트|패키지|도안|바늘|棒針|鉤針|材料包|キット|編み針|かぎ針|ボタン|button|gift card|stricknadel|häkelnadel', re.I)
# 상품 이름에 적힌 소재 — 소재 칸에 없으면 의심
NAMEFIB = [('cotton', r'\bcotton\b|棉|コットン|코튼'), ('mohair', r'mohair|モヘア|馬海|모헤어'), ('alpaca', r'alpaca|アルパカ|羊駝|알파카'),
           ('silk', r'\bsilk\b|シルク|蠶絲|실크'), ('cashmere', r'cashmere|カシミヤ|喀什米爾|캐시미어'), ('linen', r'\blinen\b|リネン|亞麻|린넨')]
# 100g 당 길이(m) → 대바늘(mm)로 보아 넓게 잡은 범위. 벗어나면 단위(야드·온스·한 볼/한 팩)를 의심한다.
NEEDLE = [(0, 60, 6, 25), (60, 120, 4.5, 15), (120, 200, 3.25, 8), (200, 250, 2.75, 6), (250, 350, 2.25, 5.5), (350, 600, 1.5, 5.5), (600, 9999, 1.25, 6)]


def fam(n):
    hit = [f for f, rx in NAME if re.search(rx, str(n or '').lower())]
    return hit[0] if len(hit) == 1 else None


def rows(p):
    f = os.path.join(p, 'yarns.json') if os.path.isdir(p) else p
    if not os.path.isfile(f) or os.path.basename(f) not in ('yarns.json', 'catalog.json'):
        return                                    # brands.json · 기록 파일은 건너뜀
    y = json.load(open(f, encoding='utf-8'))
    if isinstance(y, dict):
        y = y.get('yarns') or list(y.values())
    for i, r in enumerate(y):
        if isinstance(r, dict) and r.get('status') not in ('merged', 'excluded') and not r.get('merged_into'):
            r = dict(r)
            r.setdefault('name', r.get('product')); r['_dir'] = os.path.dirname(f); r['_i'] = i
            r['_src'] = os.path.basename(os.path.dirname(f))
            yield r


def read_color(fp):
    """사진 한 장만 보고 읽는다(정리할 때는 같은 실의 사진들을 함께 봐서 더 정확하다)"""
    r = color_read.read(color_read.clusters(fp))
    return ([color_read.unlab(l) for l in r[0]], r[1]) if r else None


def main():
    base = os.path.join(ROOT, '_check')
    if '--out' in sys.argv:                       # 본 폴더에 쓸 수 없는 세션(유럽)용
        i = sys.argv.index('--out'); base = sys.argv[i + 1]; del sys.argv[i:i + 2]
    a = [x for x in sys.argv[1:] if not x.startswith('--')]
    if len(a) < 2:
        print(__doc__); return
    out = os.path.join(base, a[0]); os.makedirs(out, exist_ok=True)
    R = [r for p in a[1:] for r in rows(p)]
    F, cnt, cols = [], collections.Counter(), []

    def hit(r, code, why, **k):
        cnt[code] += 1
        F.append(dict({'code': code, 'src': r['_src'], 'i': r['_i'], 'name': r.get('name'), 'url': r.get('source_url'), 'why': why}, **k))

    price = collections.defaultdict(list)
    for r in R:
        g, m, name = r.get('ball_g'), r.get('ball_m'), str(r.get('name') or '')
        raw = json.dumps(r.get('spec_raw') or r.get('desc') or '', ensure_ascii=False)
        c = r.get('country') or 'KR'
        if not name:
            hit(r, 'A0 이름 없음', '')
        if NOTYARN.search(re.sub(r'바늘이야기|바늘없이|코바늘실|[(（][^)）]*[)）]', '', name)):
            hit(r, 'A1 실이 아닐 수 있음', name)
        # 규격
        if g and not 5 <= g <= (1500 if c == 'KR' else 500):
            hit(r, 'B1 무게가 이상함', '%sg' % g)
        m100 = m / g * 100 if g and m else None
        if m100 and not 12 <= m100 <= 1600:
            hit(r, 'B2 길이가 이상함', '%sg %sm → 100g %dm' % (g, m, m100))
        yd = [float(x.replace(',', '')) for x in re.findall(r'(\d[\d,]*(?:\.\d+)?)\s*(?:yards?|yds?|碼|ヤード)\b', raw, re.I)]
        mt = [float(x.replace(',', '')) for x in re.findall(r'(\d[\d,]*(?:\.\d+)?)\s*(?:m\b|meters?|metres?|公尺|米|メートル)', raw, re.I)]
        if m and any(abs(m - y) < 0.6 for y in yd) and not any(abs(m - y) < 0.6 for y in mt):
            hit(r, 'B3 야드를 미터로 적었을 수 있음', '%sm, 원문 yd %s' % (m, yd))
        # 바늘·게이지 해석은 normalize.py 의 것을 그대로 쓴다
        nk, _ = N.needle(r.get('needle_knit'), c)
        if c == 'KR' and not nk:
            nk = N.rng([float(x) for x in re.findall(r'\d+(?:\.\d+)?', str(r.get('needle_knit') or ''))], 1.5, 25)
        if m100 and nk:
            for lo, hi, a1, b1 in NEEDLE:
                if lo <= m100 < hi and (nk[1] < a1 or nk[0] > b1):
                    hit(r, 'B4 길이와 바늘이 안 맞음', '100g %dm · 바늘 %s-%smm' % (m100, nk[0], nk[1]))
        gs, gr, _ = N.gauge(r.get('gauge'), r.get('needle_knit'))
        if m100 and gs and gs[1] and not 0.55 <= ((gs[0] + gs[1]) / 2) / (1.55 * m100 ** 0.5) <= 1.7:
            hit(r, 'B5 길이와 게이지가 안 맞음', '100g %dm · %s코' % (m100, gs))
        # 소재
        std, un, tot, how = N.fibers(r)
        if r.get('fibers'):
            if how == 'bad-total':
                hit(r, 'C1 소재 합이 100이 아님', '%s · %s' % (tot, str(r.get('fibers_raw'))[:120]))
            if un and c != 'KR':
                hit(r, 'C2 모르는 소재 이름', str(un))
            for f, rx in NAMEFIB:
                if c != 'KR' and std and re.search(rx, name, re.I) and f not in std:
                    hit(r, 'C3 이름의 소재가 소재 칸에 없음', '%s · %s' % (f, std))
        elif r.get('fibers_raw'):
            hit(r, 'C4 원문은 있는데 소재 칸이 빔', str(r['fibers_raw'])[:120])
        # 가격
        p, cur, st = market.price(r.get('price_raw'), name + ' ' + str(r.get('title_raw') or ''), r.get('country'))
        if p and g and not st:
            price[(r['_src'], cur)].append((p / g * 100, r))
        elif r.get('price_raw') and not p:
            hit(r, 'D1 가격을 못 읽음', str(r['price_raw'])[:80])
        # 색
        cs = [x for x in (r.get('colors') or []) if isinstance(x, dict)]
        seen, im = collections.Counter(), collections.defaultdict(set)
        for x in cs:
            nm = x.get('name') or x.get('name_en')
            seen[(str(x.get('no') or ''), str(nm or ''))] += 1
            if x.get('img'):
                im[x['img']].add((str(x.get('no') or ''), str(nm or '')))
            if NOTCOLOR.search(str(nm or '')):
                hit(r, 'E1 색이 아닌 선택지', str(nm)[:80])
            if not nm and not x.get('no'):
                hit(r, 'E2 색 이름·번호 없음', '')
            fp = os.path.join(r['_dir'], x['img_file']) if x.get('img_file') else None
            if fp and not os.path.isfile(fp):
                hit(r, 'E3 색 사진 파일 없음', x['img_file'])
            elif fp:
                cols.append((r, x, nm, fp))
        d = [k for k, v in seen.items() if v > 1 and any(k)]
        if d:
            hit(r, 'E4 같은 색이 두 번', str(d[:5]))
        for u, s in im.items():
            if len(s) >= 3:
                hit(r, 'E5 사진 하나를 여러 색에 씀', '%d색 · %s' % (len(s), u[:120]))
        if r.get('img_main') and len(cs) >= 3 and sum(x.get('img') == r['img_main'] for x in cs) >= 2:
            hit(r, 'E6 대표 사진이 색 사진 자리에', '')
    for (src, cur), v in price.items():
        if len(v) >= 8:
            md = statistics.median(x[0] for x in v)
            for q, r in v:
                if q > md * 8 or q < md / 8:
                    hit(r, 'D2 가격이 동떨어짐(묶음·무게 확인)', '100g %.0f %s (가운데 값 %.0f) · %s · %sg' % (q, cur, md, r.get('price_raw'), r.get('ball_g')))
    # 부풀림: 규격이 모두 같고 이름 앞부분이 같은데 색이 0~1개인 줄이 여럿
    grp = collections.defaultdict(list)
    for r in R:
        if r.get('ball_g') and r.get('ball_m') and len(r.get('colors') or []) <= 1:
            grp[(r['_src'], str(r.get('brand')), r['ball_g'], r['ball_m'], str(r.get('fibers')), re.sub(r'[\s\d#\-_/()]+', ' ', str(r.get('name') or '')).strip()[:12])].append(r)
    for k, v in grp.items():
        if len(v) >= 3:
            hit(v[0], 'F1 색마다 실 한 줄로 부풀었을 수 있음', '%d줄' % len(v), rows=[x.get('name') for x in v[:12]])
    dup = collections.Counter((r['_src'], r.get('source_url')) for r in R if r.get('source_url'))
    for (s, u), n in dup.items():
        if n > 1 and s != 'kr_new':
            r = next(x for x in R if x['_src'] == s and x.get('source_url') == u)
            hit(r, 'F2 같은 주소가 여러 줄', '%d줄' % n)
    # 색 값: 이름이 말하는 계열과 사진에서 읽은 계열
    st, bad = collections.defaultdict(lambda: [0, 0]), []
    hexes = collections.defaultdict(list)
    # 이미 정리한 자료는 저장된 색(서버에 있는 값)을 그대로 본다 — 새 자료만 사진을 읽는다
    kept = {}
    if '--reread' not in sys.argv:
        for l in open(os.path.join(ROOT, 'norm', 'world_colors.jsonl'), encoding='utf-8'):
            q = json.loads(l)
            if q['img'] and q['hex']:
                kept[q['img']] = (q['hex'], q['mode'])
    for r, x, nm, fp in cols:
        res = kept.get(os.path.relpath(fp, ROOT).replace(os.sep, '/')) or read_color(fp)
        if not res:
            hit(r, 'E7 색 사진이 열리지 않음', x['img_file']); continue
        x['_hex'] = res[0]
        hexes[id(r)].append((res[0][0], r))
        f = fam(nm)
        if not f:
            continue
        got = color_read.family([color_read.lab([[int(res[0][0][i:i + 2], 16) for i in (1, 3, 5)]])[0]], 'solid'); ok = got == f or got in NEAR[f]
        st[r['_src']][0] += 1; st[r['_src']][1] += ok
        if not ok:
            bad.append((r, x, nm, fp))
            hit(r, 'E8 색 이름과 읽은 색이 다름', '%s → %s %s' % (nm, res[0][0], got), img=os.path.relpath(fp, ROOT))
    for v in hexes.values():
        h, n = collections.Counter(q[0] for q in v).most_common(1)[0]
        if n >= 4 and n >= len(v) * 0.4:
            hit(v[0][1], 'E9 여러 색이 한 값으로 읽힘(배경·안내 그림 의심)', '%s · %d/%d색' % (h, n, len(v)))
    F.sort(key=lambda x: (x['code'], x['src']))
    acc = {s: '%d/%d (%.0f%%)' % (v[1], v[0], 100 * v[1] / v[0]) for s, v in st.items() if v[0]}
    summ = {'실': len(R), '색': sum(len(r.get('colors') or []) for r in R), '색 사진': len(cols), '걸린 것': dict(sorted(cnt.items())),
            '색 이름과 맞은 비율': acc, '빈칸': {k: sum(1 for r in R if not r.get(k)) for k in ('ball_g', 'ball_m', 'fibers', 'needle_knit', 'gauge', 'price_raw')}}
    json.dump(F, open(os.path.join(out, 'findings.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    json.dump(summ, open(os.path.join(out, 'summary.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    if '--sheet' in sys.argv:
        random.seed(7)
        for k in range(0, min(len(bad), 240), 60):
            sheet(bad[k:k + 60], os.path.join(out, 'sheet_bad_%d.png' % (k // 60 + 1)))
        ok = [c for c in cols if c[1].get('_hex')]
        by = collections.defaultdict(list)          # 가게마다 고르게 — 색 이름이 번호뿐인 곳은 이 그림으로만 확인된다
        for q in ok:
            by[q[0]['_src']].append(q)
        n = max(6, 120 // max(1, len(by)))
        pick = [q for v in by.values() for q in random.sample(v, min(n, len(v)))]
        for k in range(0, len(pick), 60):
            sheet(pick[k:k + 60], os.path.join(out, 'sheet_rand_%d.png' % (k // 60 + 1)))
    sys.stdout.reconfigure(encoding='utf-8')
    print(json.dumps(summ, ensure_ascii=False, indent=1)); print('→', out)


def sheet(items, path):
    """한 칸 = 색 사진 · 읽은 색 · 이름"""
    if not items:
        return
    from PIL import Image, ImageDraw, ImageFont
    try:
        ft = ImageFont.truetype('C:/Windows/Fonts/malgun.ttf', 12)
    except Exception:
        ft = ImageFont.load_default()
    W, H, C = 150, 150, 10
    im = Image.new('RGB', (W * C, H * ((len(items) + C - 1) // C)), 'white'); d = ImageDraw.Draw(im)
    for i, (r, x, nm, fp) in enumerate(items):
        X, Y = i % C * W, i // C * H
        try:
            im.paste(Image.open(fp).convert('RGB').resize((94, 104)), (X + 4, Y + 4))
        except Exception:
            pass
        for j, h in enumerate(x['_hex'][:3]):
            d.rectangle([X + 102, Y + 4 + j * 35, X + 144, Y + 36 + j * 35], fill=h, outline='#888')
        d.text((X + 4, Y + 110), str(nm or x.get('no') or '')[:18], fill='black', font=ft)
        d.text((X + 4, Y + 127), r['_src'][:12] + ' ' + str(r['_i']), fill='#777', font=ft)
    im.save(path)


if __name__ == '__main__':
    main()
