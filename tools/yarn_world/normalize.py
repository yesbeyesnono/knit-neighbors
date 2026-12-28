# -*- coding: utf-8 -*-
"""해외 실 자료를 비교할 수 있는 값으로 다듬는다(원본 yarns.json 은 고치지 않는다).

  python tools/yarn_world/normalize.py            → resources/yarn_world/norm/yarns_norm.jsonl
                                                     resources/yarn_world/norm/report.json

 다듬는 것
  - 소재: 나라마다 다른 이름 → 표준 소재(std) · 못 읽은 이름은 unmapped 에 그대로
  - 바늘: 号·US·mm → mm 범위
  - 게이지: 10cm(4인치) 당 코·단 범위 — 메리야스(대바늘) 것만
  - 굵기 분류: 원문 → 0(레이스)~7(점보)
 규격 값 자체는 출처에 적힌 것만 쓴다. 100g 당 길이(m100)는 무게·길이로 셈한 값이다.
"""
import json, os, re, sys, collections
import fixes

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'resources', 'yarn_world')
SKIP = {'shangdrok', 'charmkey', 'tomoknitfever'}      # tomoknitfever: 수집이 끝난 뒤 넣는다(2026-12-28)

# ---------- 소재 ----------
# 순서가 중요하다: 면(Baumwolle·bomuld·bomull)을 울보다 먼저, 특수 동물섬유를 울(毛)보다 먼저.
FIBERS = [
    ('cotton', ['baumwolle', 'bomuld', 'bomull', 'katoen', 'cotton', 'coton', 'cotone', 'algod', 'pamuk', '綿', '棉',
                'コットン', 'puuvilla', 'bawełna', 'koton']),
    ('metallic', ['metal', 'metaal', 'paillet', 'payette', 'sequin', '亮片', '蔥', 'lurex', 'ラメ', '金蔥', '金屬', '金属', 'glitter', 'simli', 'sim ', 'metalize', 'pailet', ' met ']),
    ('acrylic', ['acryl', '丙烯酸', 'acril', 'acríl', 'akril', 'akryl', 'アクリル', '亞克力', '亚克力', '壓克力', '压克力', '腈', 'dralon', 'アクリ']),
    ('nylon', ['nylon', 'polyamid', 'polymide', 'tactel', 'tacter', 'poliamid', 'poliammid', 'ナイロン', 'ポリアミド', '尼龍', '尼龙', '聚醯胺', '聚酰胺', 'naylon', '錦綸', '锦纶']),
    ('elastane', ['elast', 'lycra', 'likra', 'spandex', 'ポリウレタン', '彈性', '弹性', '氨綸', '氨纶', 'polyureth', 'pbt']),
    ('polypropylene', ['polyprop', 'poliprop', 'ポリプロピレン', '聚丙烯']),
    ('polyester', ['polyest', 'poliest', 'polyster', '聚脂', 'ポリエステル', '聚酯', '滌綸', '涤纶', 'polyéster', 'pes']),
    ('viscose', ['viscos', 'viskon', 'cupra', '銅氨', 'wood pulp', '木漿', 'milk', '牛奶', '人造纖維', 'viskos', 'viskoz', 'rayon', 'レーヨン', '嫘縈', '人造絲', '人造丝', 'bamboo', 'bambu', 'bambus',
                 '竹', 'tencel', 'lyocell', 'liyosel', 'modal', 'テンセル', '天絲', '天丝', '莫代爾', 'cupro', 'キュプラ',
                 'acetat', 'アセテート', '黏膠', '粘胶', '粘膠', 'viscose', 'viccose', 'ecovero', 'bamboe', 'ビスコース', 'リヨセル']),
    ('linen', ['linen', 'leinen', 'lino', 'hør', 'keten', 'リネン', '亞麻', '亚麻', 'flax', 'lin ', 'linho', 'pellava', 'lin', '麻',
               'hemp', 'hanf', 'ヘンプ', 'ramie', 'ラミー', 'jute', 'ジュート', 'canapa', 'kenevir']),
    ('paper', ['paper', '和紙', '紙', 'papier', 'raffia', 'ラフィア', 'rafia', 'kağıt']),
    ('alpaca', ['alpa', 'アルパカ', '羊駝', '羊驼', '阿爾帕卡', 'llama', 'lama ', 'suri']),
    ('mohair', ['mohair', 'モヘア', 'モヘヤ', 'tiftik', '馬海', '马海', '毛海', 'moher', 'mohér']),
    ('cashmere', ['cashmere', 'kaschmir', 'kashmir', 'kasjmier', 'kasjmir', 'カシミヤ', 'カシミア', '喀什米爾', '羊絨', '羊绒', '山羊絨',
                  'cachemir', 'kaşmir', 'cachem']),
    ('angora', ['angora', 'アンゴラ', '安哥拉', '兔毛']),
    ('yak', ['yak', ' jak ', 'ヤク', '氂牛', '犛牛', '牦牛']),
    ('camel', ['camel', 'kamel', 'キャメル', '駱駝', '骆驼', '駝毛']),
    ('silk', ['silk', 'seide', 'soie', 'seta', 'seda', 'ipek', 'シルク', '絹', '蠶絲', '蚕丝', '絲', '丝', 'zijde']),
    ('wool', ['wool', 'wolle', 'uld', 'ull', 'lana', 'laine', 'yün', 'yun', 'ウール', '羊毛', '毛', 'lã', 'merino', 'メリノ',
              '美麗諾', '美丽诺', '美利奴', '美麗奴', 'lambs', 'shetland', 'villa', 'wełna', 'wol', 'bfl', 'corriedale',
              'highland', 'schurw', 'yapağı', 'yapagi', 'superwash', 'ラムウール', 'ラム']),
    ('microfiber', ['microf', 'mikrof', 'micro']),
    ('other', ['other', 'polylactid', 'glasfaser', '分類外', '指定外', '其他', 'ポリエチレン', 'andere', 'altre', 'autres', 'diğer']),
]
FAMILY = {'wool': 'wool', 'alpaca': 'hair', 'mohair': 'hair', 'cashmere': 'hair', 'angora': 'hair', 'yak': 'hair',
          'camel': 'hair', 'silk': 'silk', 'cotton': 'plant', 'linen': 'plant', 'paper': 'plant', 'viscose': 'regen',
          'acrylic': 'synth', 'nylon': 'synth', 'polyester': 'synth', 'polypropylene': 'synth', 'elastane': 'synth',
          'microfiber': 'synth', 'metallic': 'synth'}


def fiber_std(name):
    n = ' ' + str(name).strip(' .:·•˙‧\u0307').lower() + ' '
    for std, kws in FIBERS:
        for k in kws:
            if k in n:
                return std
    return None


def fibers(r):
    f = r.get('fibers')
    std, un = {}, {}
    if isinstance(f, dict):
        for k, v in f.items():
            try:
                v = float(v)
            except Exception:
                continue
            s = fiber_std(k)
            if s:
                std[s] = round(std.get(s, 0) + v, 1)
            else:
                un[str(k)] = v
    tot = sum(std.values()) + sum(un.values())
    how = 'dict'
    if not 97 <= tot <= 103 or un:
        # 수집 때 잘못 나뉜 것: 원문(fibers_raw)을 다시 읽어 합이 100 이 되면 그것을 쓴다
        s2, u2, t2 = reparse(r.get('fibers_raw'))
        if s2 and not u2 and 97 <= t2 <= 103:
            return s2, u2, round(t2, 1), 'reparsed'
        if not 97 <= tot <= 103:
            how = 'bad-total'      # 비교에 쓰지 않는다
    return std, un, round(tot, 1), how


def reparse(raw):
    if not raw:
        return {}, {}, 0
    s = clean(raw).replace('％', '%').replace('\n', ' , ')
    s = re.split(r'／|//|\bcol\.\s*2|Nepp shades|Tweed:', s)[0]
    s = re.sub(r'^\s*(?:col\.\s*1|Plain shades:?)', ' ', s)
    s = re.sub(r'\([^()]*\)', ' ', s)
    s = re.sub(r'\(.*$', ' ', s)
    if re.match(r'\s*%?\s*\d', s):
        pairs = [(n, v) for v, n in re.findall(r'%?\s*(\d+(?:\.\d+)?)\s*%?\s*([^\d%,、|/・]+)', s)]
    else:
        pairs = re.findall(r'([^\d%,、|/・.…:]+?)[\s.…:]*(\d+(?:\.\d+)?)\s*%?', s)
    std, un = {}, {}
    for n, v in pairs:
        n = n.strip(' -–.')
        if not n:
            continue
        k = fiber_std(n)
        if k:
            std[k] = round(std.get(k, 0) + float(v), 1)
        else:
            un[n] = float(v)
    return std, un, sum(std.values()) + sum(un.values())


# ---------- 바늘 ----------
JP_KNIT = {0: 2.1, 1: 2.4, 2: 2.7, 3: 3.0, 4: 3.3, 5: 3.6, 6: 3.9, 7: 4.2, 8: 4.5, 9: 4.8, 10: 5.1, 11: 5.4, 12: 5.7,
           13: 6.0, 14: 6.3, 15: 6.6}
JP_HOOK = {2: 2.0, 3: 2.3, 4: 2.5, 5: 3.0, 6: 3.5, 7: 4.0, 7.5: 4.5, 8: 5.0, 9: 5.5, 10: 6.0}
US_KNIT = {0: 2.0, 1: 2.25, 1.5: 2.5, 2: 2.75, 2.5: 3.0, 3: 3.25, 4: 3.5, 5: 3.75, 6: 4.0, 7: 4.5, 8: 5.0, 9: 5.5,
           10: 6.0, 10.5: 6.5, 10.75: 7.0, 11: 8.0, 13: 9.0, 15: 10.0, 17: 12.0, 19: 15.0, 35: 19.0, 50: 25.0}
NUM = r'(\d+(?:\.\d+)?)'


def clean(s):
    if isinstance(s, (list, tuple)):
        s = ' , '.join(str(x) for x in s)
    s = str(s)
    for a, b in (('１', '1'), ('２', '2'), ('３', '3'), ('４', '4'), ('５', '5'), ('６', '6'), ('７', '7'), ('８', '8'),
                 ('９', '9'), ('０', '0'), ('／', '/'), ('．', '.'), ('（', '('), ('）', ')'), ('：', ':'), ('　', ' ')):
        s = s.replace(a, b)
    s = s.replace('ミリ', 'mm').replace('㎜', 'mm').replace('ｍｍ', 'mm')
    s = re.sub(r'(?<=[MmSs目針])\s*[xX×]\s*(?=\d)', ' x ', s)
    s = re.sub(r'(\d)\s*½', r'\1.5', s).replace('½', '0.5')
    s = re.sub(r'(\d)\s+1/2(?!\d)', r'\1.5', s)
    s = re.sub(r'(\d),(\d)', r'\1.\2', s)
    s = re.sub(r'\s*[～〜~–—−‐]\s*', '-', s)
    s = re.sub(r'(\d)\s+-\s+(\d)', r'\1-\2', s)
    s = re.sub(r'(\d)\s+to\s+(\d)', r'\1-\2', s, flags=re.I)
    return s


def rng(vals, lo, hi):
    vals = [v for v in vals if lo <= v <= hi]
    return [min(vals), max(vals)] if vals else None


def needle(raw, country, hook=False):
    """→ ([min_mm, max_mm] | None, how)"""
    if not raw:
        return None, None
    s = clean(raw)
    # 1) mm 가 적혀 있으면 그것만
    mm = []
    for m in re.finditer(NUM + r'(?:\s*mm)?(?:\s*-\s*' + NUM + r')?\s*mm', s, re.I):
        mm += [float(x) for x in m.groups() if x]
    if mm:
        return rng(mm, 0.5, 30), 'mm'
    if re.search(r'\bEl\b|parmak|finger knit|arm knit|手指', s, re.I):
        return None, 'hand'
    # 2) 일본·대만 호수
    if re.search(r'レース', s):
        return None, 'lace-hook'
    if re.search(r'[号號]', s) or (hook and re.search(r'\d\s*/\s*0', s)) or (country in ('JP', 'TW') and re.search(r'[棒勾鉤]針', s)):
        if not re.search(r'[号號]', s):
            s = re.sub(r'(\d)(?![\d./\-])', r'\1號', s, count=0)
        head = re.split(r'\d[\d.\-]*\s*[目針针]', s)[0]
        vals = []
        for m in re.finditer(NUM + r'\s*/\s*0', head):
            v = JP_HOOK.get(float(m.group(1)))
            if v:
                vals.append(v)
        if hook:
            # 대만: "勾針5-6號" 처럼 /0 없이 쓰기도 한다 → 코바늘 호수로 읽음
            if not vals:
                for m in re.finditer(NUM + r'(?:-' + NUM + r')?\s*[号號]', head):
                    for x in m.groups():
                        if x and float(x) in JP_HOOK:
                            vals.append(JP_HOOK[float(x)])
            return rng(vals, 0.5, 30), 'jp-hook'
        if vals and not re.search(r'棒', head):
            # 대바늘 칸에 코바늘 호수만 적힌 경우
            return None, 'hook-in-knit'
        vals = []
        h2 = re.sub(NUM + r'\s*/\s*0\s*[号號]?', ' ', head)
        for m in re.finditer(NUM + r'(?:\s*[号號])?(?:-' + NUM + r')?\s*[号號]', h2):
            for x in m.groups():
                if x and float(x) in JP_KNIT:
                    vals.append(JP_KNIT[float(x)])
        return rng(vals, 0.5, 30), 'jp'
    # 3) US 호수
    m = re.search(r'US\s*' + NUM + r'(?:\s*-\s*' + NUM + r')?', s, re.I)
    if m and not hook:
        vals = [US_KNIT[float(x)] for x in m.groups() if x and float(x) in US_KNIT]
        return rng(vals, 0.5, 30), 'us'
    # 4) 단위 없는 숫자 — 일본·대만 밖에서는 mm
    if country not in ('JP', 'TW', 'CN'):
        vals = [float(x) for x in re.findall(r'(?<![\d.])' + NUM + r'(?![\d.]|\s*(?:ply|US|UK))', s)]
        r_ = rng(vals, 1.0, 25)
        if r_ and r_[1] <= max(4 * r_[0], r_[0] + 6):
            return r_, 'bare-mm'
    return None, 'unread'


# ---------- 게이지 ----------
ST = r'(?:目|針|针|sts?\b|stitch(?:es)?\b|maschen\b|masker\b|maskor\b|steken\b|ilmek\b|malhas\b|maglie\b|m\b(?!\s*m)|M\b|S\b)'
RW = r'(?:段|行|rows?\b|reihen\b|rijen\b|naalden\b|sıra\b|sira\b|omg\b|pinde\b|varv\b|carreiras\b|ferri\b|R\b|r\b|v\b|p\b)'
RNG = NUM + r'(?:\s*-\s*' + NUM + r')?'


def _pair(m):
    a = float(m.group(1)); b = float(m.group(2)) if m.group(2) else a
    return [min(a, b), max(a, b)]


def gauge(raw, needle_raw=None):
    """→ (sts[min,max] | None, rows[min,max] | None, how) — 10cm(4인치) 기준"""
    src = raw
    if isinstance(raw, dict):
        src = raw.get('knit')
    if not src and needle_raw and re.search(r'[目針]', str(needle_raw)) and re.search(r'[号號]', str(needle_raw)):
        src = needle_raw          # 하마나카: 바늘 칸에 게이지가 같이 적혀 있다
    if not src:
        return None, None, None
    s = clean(src)
    if re.search(r'長編|长针|長針|crochet|かぎ|鉤針|钩针|細編', s) and not re.search(r'棒針|knit', s, re.I):
        return None, None, 'crochet'
    s = re.split(r'[|／]|鉤針|かぎ針', s)[0] if '棒針' in s else s.split('|')[0]
    if re.search(r'=\s*1\s*(?:"|″|”|in)', s) and re.search(r'=\s*4\s*(?:"|″|”|in)', s):
        s = next((q for q in re.split(r'/\s*(?=\d)|;|,\s+', s) if re.search(r'=\s*4\s*(?:"|″|”|in)', q) and re.search(ST, q)), s)
    mul = 1.0
    seg = s
    if re.search(r'=\s*4\s*(?:"|″|”|in)|per\s*4\s*(?:"|″|”|in)|10\s*(?:x|×|\*)?\s*(?:10)?\s*cm', s, re.I):
        parts = [p for p in re.split(r',\s*', s) if re.search(r'4\s*(?:"|″|”|in)|10\s*cm|cm', p, re.I)]
        seg = parts[0] if parts and re.search(ST, parts[0]) else s
        seg = re.sub(r'10\s*(?:x|×|\*)\s*10\s*cm|10\s*cm|4\s*(?:x|×)\s*4\s*in\w*|4\s*(?:"|″|”|inch\w*|in\b)', ' ', seg, flags=re.I)
    elif re.search(r'=\s*1\s*(?:"|″|”|in)', s, re.I):
        mul = 4.0
        seg = re.sub(r'1\s*(?:"|″|”|inch\w*|in\b).*$', ' ', s, flags=re.I)
    seg = re.sub(NUM + r'(?:\s*-\s*' + NUM + r')?\s*mm', ' ', seg, flags=re.I)
    seg = re.sub(r'US\s*' + NUM, ' ', seg, flags=re.I)
    seg = re.sub(r'(?:pinne|needle|nadel|naald|şiş|sis)\w*\s*(?:no\.?)?\s*' + NUM, ' ', seg, flags=re.I)
    st = rw = None
    m = re.search(RNG + r'\s*' + ST, seg) or re.search(r'(?:M|目数|針數)\s*:\s*' + RNG, seg)
    if m:
        st = _pair(m)
    m = re.search(RNG + r'\s*' + RW, seg) or re.search(r'(?:R|段数|行數)\s*:\s*' + RNG, seg)
    if m:
        rw = _pair(m)
    if not st and not rw:
        # 라우마: "24 m, 25 m, 26 m" 는 위에서 첫 값만 잡힌다 → 전부 모아 범위로
        return None, None, 'unread'
    allst = [float(x) for x in re.findall(NUM + r'\s*m\b(?!\s*m)', seg)]
    if st and len(allst) >= 2 and not rw:
        st = [min(allst), max(allst)]
    if st:
        st = [round(v * mul, 1) for v in st]
    if rw:
        rw = [round(v * mul, 1) for v in rw]
    # 메리야스가 아닌 게이지(무늬·코바늘)를 거른다: 보통 단 수가 코 수보다 많다
    if st and not (4 <= st[0] and st[1] <= 50):
        st = None
    if rw and not (4 <= rw[0] and rw[1] <= 80):
        rw = None
    if st and rw and rw[1] < st[0] * 0.85:
        return None, None, 'not-stockinette'
    return st, rw, 'ok' if (st or rw) else 'range'


# ---------- 굵기 분류 ----------
WC = [(7, ['jumbo']), (6, ['super bulky', 'super chunky', 'superbulky', 'superchunky', 'roving']),
      (5, ['bulky', 'chunky']), (4, ['worsted', 'aran', 'medium', 'afghan', '10ply', '10 ply']),
      (3, ['dk', 'double knitting', 'light worsted', '8ply', '8 ply', 'light']),
      (2, ['sport', 'baby', '5ply', '5 ply', 'fine']),
      (1, ['fingering', 'sock', '4ply', '4 ply', 'super fine', 'superfine', '3ply', '3 ply']),
      (0, ['lace', 'cobweb', 'thread', '2ply', '2 ply', '1ply'])]


def wclass(raw):
    if not raw:
        return None
    s = str(raw).lower()
    m = re.search(r'(?:^|[\[(])\s*([0-7])\s*(?:[\])]|\s*-\s*[a-z]|\s+[a-zçö])', s)
    if m:
        return [int(m.group(1))] * 2
    s2 = s.replace('super fine', 'sf_').replace('superfine', 'sf_')
    found = []
    for n, kws in WC:
        for k in kws:
            k2 = 'sf_' if k in ('super fine', 'superfine') else k
            if re.search(r'(?<![a-z])' + re.escape(k2) + r'(?![a-z])', s2):
                found.append(n)
                s2 = s2.replace(k2, ' ')
                break
    return [min(found), max(found)] if found else None


def load():
    for top in ('jp', 'tw', 'cn', 'world'):
        base = os.path.join(ROOT, top)
        for k in sorted(os.listdir(base)):
            p = os.path.join(base, k, 'yarns.json')
            if k.startswith(('_', '.')) or k in SKIP or not os.path.isfile(p):
                continue
            y = json.load(open(p, encoding='utf-8'))
            if isinstance(y, dict):
                y = y.get('yarns') or list(y.values())
            for i, r in enumerate(y):
                if isinstance(r, dict):
                    r['_i'] = i
            for r in fixes.apply(top + '/' + k, [r for r in y if isinstance(r, dict)]):
                yield top, k, r['_i'], r


def norm_one(top, k, i, r):
    c = r.get('country')
    std, un, tot, f_how = fibers(r)
    nk, nk_how = needle(r.get('needle_knit'), c)
    nh, nh_how = needle(r.get('needle_crochet'), c, hook=True)
    gs, gr, g_how = gauge(r.get('gauge'), r.get('needle_knit'))
    g, m = r.get('ball_g'), r.get('ball_m')
    o = {'key': '%s/%s/%s' % (top, k, r.get('slug') or i), 'src': top + '/' + k, 'country': c, 'brand': r.get('brand'),
         'name': r.get('name'), 'ball_g': g, 'ball_m': m, 'm100': round(m / g * 100, 1) if g and m else None,
         'fiber': std if f_how != 'bad-total' else {}, 'fiber_unmapped': un, 'fiber_total': tot, 'fiber_how': f_how,
         'needle_mm': nk, 'needle_how': nk_how, 'hook_mm': nh, 'hook_how': nh_how,
         'gauge_st': gs, 'gauge_row': gr, 'gauge_how': g_how, 'wclass': wclass(r.get('weight_class_raw')),
         'discontinued': bool(r.get('discontinued')), 'n_colors': len(r.get('colors') or []),
         'img': r.get('img_main_file'), 'source_url': r.get('source_url')}
    return o


def main():
    out = os.path.join(ROOT, 'norm')
    os.makedirs(out, exist_ok=True)
    rep = collections.Counter()
    unm = collections.Counter()
    bad = collections.defaultdict(list)
    per = collections.defaultdict(collections.Counter)
    with open(os.path.join(out, 'yarns_norm.jsonl'), 'w', encoding='utf-8') as f:
        for top, k, i, r in load():
            o = norm_one(top, k, i, r)
            f.write(json.dumps(o, ensure_ascii=False) + '\n')
            b = per[o['src']]
            rep['yarns'] += 1; b['yarns'] += 1
            for name, has, raw in (('m100', o['m100'], r.get('ball_g') and r.get('ball_m')),
                                   ('needle', o['needle_mm'], r.get('needle_knit')),
                                   ('hook', o['hook_mm'], r.get('needle_crochet')),
                                   ('gauge', o['gauge_st'], r.get('gauge') or (o['gauge_how'] and r.get('needle_knit'))),
                                   ('wclass', o['wclass'], r.get('weight_class_raw'))):
                if raw:
                    rep[name + '_raw'] += 1; b[name + '_raw'] += 1
                if has:
                    rep[name] += 1; b[name] += 1
                elif raw and len(bad[name]) < 400:
                    bad[name].append([o['src'], json.dumps(raw, ensure_ascii=False)[:90],
                                      o.get(name + '_how') if name in ('needle', 'hook', 'gauge') else None])
            if isinstance(r.get('fibers'), dict) and r['fibers']:
                rep['fiber_raw'] += 1; b['fiber_raw'] += 1
                rep['fiber_' + o['fiber_how']] += 1
                if o['fiber'] and not o['fiber_unmapped'] and 97 <= o['fiber_total'] <= 103:
                    rep['fiber_full'] += 1; b['fiber_full'] += 1
                elif o['fiber']:
                    rep['fiber_part'] += 1
            for n in o['fiber_unmapped']:
                unm[n] += 1
    json.dump({'total': rep, 'by_source': per, 'unmapped_fibers': unm.most_common(), 'unread': bad},
              open(os.path.join(out, 'report.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(dict(rep))
    print('unmapped fiber names:', len(unm), 'top:', unm.most_common(40))
    for name in ('needle', 'hook', 'gauge', 'wclass'):
        c = collections.Counter((x[0], x[2]) for x in bad[name])
        print('--', name, 'unread by source:', c.most_common(12))
        for x in bad[name][::max(1, len(bad[name]) // 14)][:14]:
            print('    ', x)


if __name__ == '__main__':
    main()
