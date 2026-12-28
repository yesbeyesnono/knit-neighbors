# -*- coding: utf-8 -*-
"""대만 EasyStore 자사몰 실 가게(TOMO KNIT FEVER · Grandpa Knits · Lucid Islet Knit).
   상품 사이트맵 → 상품 화면에 박혀 있는 상품 JSON 을 읽는다(robots 가 막은 /api · /search 는 쓰지 않음).
   결과: resources/yarn_world/tw/<key>/yarns.json + img/
   실행: python tools/yarn_world/tw_easystore.py <key>"""
import unicodedata, re, sys, os, html, json, time, urllib.parse, difflib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _tw import *

SITES = {
    'tomoknitfever': ('https://www.tomoknitfever.com', 'TOMO KNIT FEVER'),
    'grandpaknits': ('https://www.grandpaknits.com', 'Grandpa Knits'),
    'lucidisletknit': ('https://www.lucidisletknit.com', 'Lucid Islet Knit'),
}
SKIP = re.compile(r'kit|材料包|線材包|配色包|口金包|刺繡布料|組合|套組|線材組|分裝組|福袋|禮物|gift|book|書|雜誌|magazine|needle|棒針|輪針|鉤針|針具|pattern|織圖|button|鈕扣|bag|袋|tote|pin|徽章|扣|剪刀|工具|香皂|洗滌|課|class|workshop|降臨曆|advent', re.I)
PAUSE_PAGE = 1.0


def product_of(s):
    i = s.find('product: {"id"')
    if i < 0:
        return None
    try:
        return json.JSONDecoder().raw_decode(s[i + len('product: '):])[0]
    except Exception:
        return None


def lines_of(h):
    t = re.sub(r'<style.*?</style>|<script.*?</script>', '', h or '', flags=re.S)
    t = re.sub(r'<br\s*/?>|</p>|</li>|</div>|</h\d>|</tr>', '\n', t)
    t = html.unescape(re.sub(r'<[^>]+>', '', t)).replace('\xa0', ' ')
    return [x for x in (re.sub(r'[ \t\r]+', ' ', x).strip() for x in t.split('\n')) if x]


LABEL = re.compile(r'^[^:：\d%]{0,3}(線材成[分份]|纖維成[分份]|成[分份]|材質|Fib(?:er|re)(?: content)?|Content|Composition|每[球絞卷顆]重量\s*/\s*線長|重量\s*/\s*[線长長]度?長?|重量|線長|長度|Weight|Yardage|Length|建議針號[^:：]{0,8}|針號[^:：]{0,8}|棒針|Needles?|密度|織片密度|Gauge|產地|生產地|Origin|線材粗細|粗細)\s*[:：｜|]\s*(.*)$', re.I)


def read_spec(lines):
    spec = {}
    for i, ln in enumerate(lines):
        m = LABEL.match(ln)
        if m:
            v = m.group(2).strip() or (lines[i + 1] if i + 1 < len(lines) else '')
            spec.setdefault(m.group(1).strip(), v)
    return spec


def pick(spec, rx):
    return next((v for k, v in spec.items() if re.search(rx, k, re.I) and v), None)


def made_in(s):
    """만든 곳만 원산지로. '於美國手工染製' 처럼 염색한 곳만 적은 것은 넣지 않는다(원문은 desc 에 남음)."""
    if not s or ('染' in s and not re.search(r'紡|製造|産地|產地', s)):
        return None
    return s


def clean_fibers(f):
    """'BambooHAND' · 'Wool  STANDARD' 처럼 설명 글이 붙은 이름을 뗀다."""
    return {re.sub(r'\s*(?:HAND|STANDARD|OEKO).*$', '', k).strip(): v for k, v in (f or {}).items() if re.sub(r'\s*(?:HAND|STANDARD|OEKO).*$', '', k).strip()}


def brand_of(y):
    for c in y.get('category_raw') or []:
        m = re.match(r'^(?:美國|日本|法國|義大利|德國|英國|丹麥|挪威|冰島|秘魯|瑞士|西班牙|加拿大|澳洲|台灣)(?:巴黎)?\s*([A-Za-z\u00c0-\u024f][A-Za-z0-9\u00c0-\u024f .&\'’\-]{1,40}?)\s*(?:手染線|線材|毛線|系列|$)', c)
        if m:
            return m.group(1).strip()
    return None


def nz(t):
    return re.sub(r'[^0-9a-z\u00c0-\u024f\u4e00-\u9fff]', '', (t or '').lower())


NOTE = re.compile(r'[(（][^()（）]*(?:售價|價格|特價|優惠|缺貨|現貨|預購|到貨|剩|限量|出清|一絞|一球|一顆|SALE)[^()（）]*[)）]', re.I)   # 판매 안내 괄호(굵기·버전 괄호는 남김)


def split_name(y):
    """'색 - 실 이름' → (색, 실 이름, 가게 분류로 확인됐는지). 나눌 수 없으면 None."""
    parts = re.split(r'\s*[-–—]\s+', NOTE.sub('', y['name']).strip())
    if len(parts) != 2 or y['colors'] or not (y['ball_g'] and (y['ball_m'] or y['fibers'])):
        return None
    code = [bool(re.match(r'^(?:Neon\s*)?[A-Z]{0,2}\d{1,5}[A-Z]?(?:\s+[\u4e00-\u9fff]+)?$', x.strip(), re.I)) for x in parts]
    if code[0] != code[1]:
        color, line = (parts[0], parts[1]) if code[0] else (parts[1], parts[0])
        return color.strip(), line.strip(), True
    colls = [nz(c) for c in y.get('category_raw') or []]
    hit = [len(nz(x)) >= 3 and any(nz(x) in c or (len(c) >= 5 and c in nz(x)) for c in colls) for x in parts]
    color, line = (parts[1], parts[0]) if hit[0] and not hit[1] else (parts[0], parts[1])
    return color.strip(), line.strip(), hit[0] != hit[1]


def fold(t):
    return nz(''.join(c for c in unicodedata.normalize('NFKD', t or '') if not 0x300 <= ord(c) <= 0x36f))


def toks(name):
    t = re.sub(r'[(（][^()（）]*[)）]', ' ', NOTE.sub('', name))
    return [x for x in re.split(r'\s*(?:[•·‧]|//|[–—]|-(?=\s)|(?<=\s)-)\s*|\s+', t) if x]


def affix_split(rows):
    """같은 규격 상품끼리 이름의 앞·뒤에 똑같이 붙는 말을 실 이름으로(가게 분류 이름에 그 말이 있을 때만).
       '6 紅 Soft Lino' · 'Mousse • Roussin-Alpaga •' · 'Ulysse Biche 雌鹿' 처럼 색이 앞이나 뒤에 오는 이름."""
    bucket = {}
    for y in rows:
        if not y['colors'] and y['ball_g'] and (y['ball_m'] or y['fibers']):
            bucket.setdefault((y['brand'], y['ball_g'], y['ball_m'], tuple(sorted(nz(c) for c in y.get('category_raw') or []))), []).append(y)
    out = {}
    for g in bucket.values():
        grams = lambda t: [(i, i + n) for n in range(1, len(t)) for i in range(len(t) - n + 1)]
        cnt = {}
        for y in g:
            t = toks(y['name'])
            for a in {tuple(fold(x) for x in t[i:j]) for i, j in grams(t)}:
                cnt[a] = cnt.get(a, 0) + 1
        for y in g:
            t = toks(y['name'])
            colls = [fold(c) for c in y.get('category_raw') or []]
            cands = []
            for i, j in grams(t):
                c = cnt.get(tuple(fold(x) for x in t[i:j]), 0)
                w = fold(' '.join(t[i:j]))
                latin = re.sub(r'[^a-z]', '', w)
                if c >= 2 and any((len(w) >= 3 and w in x) or (len(latin) >= 5 and latin in x) for x in colls):
                    cands.append((c, j - i, ' '.join(t[:i] + t[j:]), ' '.join(t[i:j])))
            if cands:                       # 가장 많이 겹치는 말의 8할 이상 가운데 가장 긴 것
                top = max(c[0] for c in cands)
                best = max((c for c in cands if c[0] >= top * 0.8), key=lambda c: (c[1], c[0]))
                out[y['slug']] = (best[2], best[3], True)
    return out


def group(key):
    """색 하나를 상품 하나로 올린 가게: 같은 실(브랜드·실 이름·무게·길이·소재가 모두 같음. 브랜드가 없으면 가게 분류까지)을
       한 줄 + 색 여럿으로. 상품별 원래 줄은 _products.json 에 남긴다."""
    d = out_dir(key)
    raw_p = os.path.join(d, '_products.json')
    cur = json.load(open(os.path.join(d, 'yarns.json'), encoding='utf-8'))
    if not any(y.get('grouped') for y in cur):
        json.dump(cur, open(raw_p, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    rows = json.load(open(raw_p, encoding='utf-8'))
    groups = {}
    for y in rows:
        y['brand'] = y['brand'] or brand_of(y)
        y['origin_raw'] = made_in(y['origin_raw'])
        y['fibers'] = clean_fibers(y['fibers'])
    affix = affix_split(rows)
    for y in rows:
        sp = split_name(y)
        if not (sp and sp[2]):
            sp = affix.get(y['slug']) or sp
        if sp:
            sp = (sp[0], re.sub(r'\s*[(（]照片[^)）]*[)）]|\s*單[絞球]價格', '', sp[1]).strip(), sp[2])
        sig = ('one', y['slug'])
        if sp:
            sig = (y['brand'], nz(sp[1]), y['ball_g'], y['ball_m'], json.dumps(sorted(y['fibers'].values())),
                   None if y['brand'] else tuple(sorted(nz(c) for c in y.get('category_raw') or [])))
        groups.setdefault(sig, []).append((sp, y))
    # 소재를 못 읽은 색은, 이름·무게·길이가 같은 묶음의 조성이 하나뿐일 때만 그 실에 붙인다(조성이 둘 이상이면 따로)
    joined = 0
    for sig in [x for x in groups if x[0] != 'one' and x[4] == '[]']:
        same = [x for x in groups if x[0] != 'one' and x != sig and x[:4] == sig[:4] and x[5] == sig[5]]
        if len(same) == 1:
            g = groups.pop(sig)
            joined += len(g)
            groups[same[0]] += g
    print('  소재 빈칸인데 같은 이름·무게·길이 묶음에 붙인 색', joined)
    out = []
    for sig, g in groups.items():
        base = dict(max((y for _, y in g), key=lambda y: sum(1 for k in ('fibers', 'needle_knit', 'gauge', 'img_main', 'origin_raw') if y.get(k))))
        base['grouped'] = True
        if not g[0][0] or (len(g) == 1 and not g[0][0][2]):      # 나눌 수 없거나, 혼자인데 어느 쪽이 실 이름인지 모르면 그대로
            out.append(base); continue
        base['name'] = g[0][0][1]
        base['merged_from'] = len(g)
        prices = sorted({y['price_raw'] for _, y in g if y['price_raw']}, key=lambda t: int(re.sub(r'\D', '', t)))
        base['price_raw'] = prices[0] if prices else None
        base['price_note'] = ('색마다 다름: ' + ', '.join(prices)) if len(prices) > 1 else None
        base['colors'] = [{'no': None, 'name': sp[0], 'name_raw': y['name'], 'img': y['img_main'], 'img_file': y['img_main_file'],
                           'url': y['source_url'], 'price_raw': y['price_raw']} for sp, y in g]
        out.append(base)
    fam = re.compile(r'\s*\S{1,4}(?:色系|點系)(?:\s*[（(][^（()）]*[）)])?\s*$')   # 색 계열만 다른 상품('冷藍色系' · '暖紅色系')
    merged, at = [], {}
    for y in out:
        if y['colors'] and fam.search(y['name']) and y['ball_g'] and y['ball_m']:
            line = fam.sub('', y['name']).strip()
            sig = (y['brand'], nz(line), y['ball_g'], y['ball_m'], json.dumps(y['fibers'], sort_keys=True, ensure_ascii=False))
            if sig in at:
                z = at[sig]
                z['name'] = line
                z['merged_from'] = z.get('merged_from', 1) + 1
                z['colors'] = z['colors'] + [dict(c, url=y['source_url']) for c in y['colors']]
                continue
            at[sig] = y = dict(y)
        merged.append(y)
    out = merged
    write(d, out)
    left = [y for y in out if re.search(r'\s*[-–—]\s+', y['name'])]
    print(key, '상품', len(rows), '→ 실', len(out), '| 색', sum(len(y['colors']) for y in out), '| 이름에 " - " 남음', len(left))
    for y in left[:10]:
        print('    남음:', y['name'][:70], '|', y['brand'])
    by = {}
    for y in out:
        if y['ball_g'] and y['ball_m']:
            by.setdefault((y['brand'], y['ball_g'], y['ball_m']), []).append(y['name'])
    pairs = []
    for (br, g_, m_), names in by.items():
        for i, a_ in enumerate(names):
            for b_ in names[i + 1:]:
                x, z = nz(a_), nz(b_)
                if difflib.SequenceMatcher(None, x, z).ratio() >= 0.75:
                    pairs.append((br, a_[:45], b_[:45]))
    print('  같은 브랜드·무게·길이에 이름이 비슷한데 따로 남은 짝', len(pairs))
    for x in pairs[:8]:
        print('    짝:', x)


def parse(p, url, shop):
    title = (p.get('title') or p.get('name') or '').strip()
    body = p.get('description') or p.get('content') or ''
    lines = lines_of(body)
    spec = read_spec(lines)
    one_g = lambda t: len(re.findall(r'\d\s*(?:g|公克|克)(?![a-z])', nk(t), re.I)) == 1
    one_m = lambda t: len(re.findall(r'\d\s*(?:m|公尺|米)(?![a-z])', nk(t), re.I)) == 1
    short = [x for x in lines if len(x) < 140]
    both = [x for x in short if one_g(x) and one_m(x)]                 # '50g / 200m' 한 줄
    wl = pick(spec, r'重量|Weight') or (both[0] if both else None) or ''
    ll = pick(spec, r'線長|長度|Yardage|Length') or (both[0] if both else None) or ''
    fr = pick(spec, r'成|材質|Fib|Content|Composition')
    if not fr:
        cand = [x for x in short if re.search(r'\d\s*%', x) and not re.search(r'off|折|折扣|優惠', x, re.I)]
        fr = cand[0] if len(cand) == 1 else None
    heads = [x for x in short if re.match(r'^\d+(?:\.\d+)?\s*[%％]', x)]     # '60% … 美麗諾' 가 줄마다 적힌 곳
    if len(heads) > 1 and abs(sum(float(re.match(r'^[\d.]+', nk(x)).group(0)) for x in heads) - 100) <= 1:
        fr = ', '.join(heads)
    brand = (p.get('vendor') or '').strip() or None
    if not brand:                                       # 이름 앞 ﹝Nurturing Fibres﹞·【mYak】 처럼 적힌 것만
        m = re.match(r'^\s*[﹝〔\[【]\s*([A-Za-z][^﹞〕\]】]{1,40}?)\s*[﹞〕\]】]', title)
        brand = m.group(1) if m else None
    colls = [c.get('title') or '' for c in (p.get('collections') or [])]
    if not brand:                                       # 가게 분류 이름 '美國 Moondrake Co. 手染線'
        for c in colls:
            m = re.match(r'^(?:美國|日本|法國|義大利|德國|英國|丹麥|挪威|冰島|秘魯|瑞士|西班牙|加拿大|澳洲|台灣)\s*([A-Za-z][A-Za-z0-9 .&\'’\-]{1,40}?)\s*(?:手染線|線材|毛線|系列|$)', c)
            if m:
                brand = m.group(1).strip(); break
    slug = slugify(p.get('handle')) or str(p.get('id'))
    y = base_record(brand, slug, title, url, shop=shop)
    y['imported'] = None
    y['spec_raw'] = spec
    whole = nk(' '.join(lines))                           # 설명이 한 덩어리 글인 곳: '125m/50g' 짝이 하나뿐일 때만
    pairs = {(g_, m_) for m_, g_ in re.findall(r'(\d+(?:\.\d+)?)\s*(?:m|公尺|米)\s*/\s*(\d+(?:\.\d+)?)\s*(?:g|公克|克)(?![a-z])', whole, re.I)}
    pairs |= set(re.findall(r'(\d+(?:\.\d+)?)\s*(?:g|公克|克)\s*/\s*(?:約|约)?\s*(\d+(?:\.\d+)?)\s*(?:m|公尺|米)(?![a-z])', whole, re.I))
    if not (wl and ll) and len(pairs) == 1:
        g_, m_ = next(iter(pairs))
        wl, ll = g_ + 'g', m_ + 'm'
    if not fr:
        full = set(re.findall(r'(?<![\d.])100\s*%\s*([A-Z][A-Za-z]+(?: [A-Z][a-z]+)?)', whole))
        fr = '100% ' + full.pop() if len(full) == 1 else None
    y['ball_g'] = num_g(wl) if one_g(wl) else None
    y['ball_m'] = num_m(ll) if one_m(ll) else None
    y['fibers_raw'] = fr
    ft = re.sub(r'^[^\d]*?(?:由|含有|採用)\s*(?=\d)', '', nk(fr or ''))
    ft = re.split(r'\s*約?\s*\d+(?:\.\d+)?\s*(?:g(?![a-z])|公克|克)', ft)[0]
    fb = {k.strip(' 約,，、'): v for k, v in fibers(re.sub(r'\s*[+＋]\s*', ', ', ft)).items()}
    fb = {k: v for k, v in fb.items() if k and len(k) <= 60 and not re.search(r'[。！？!?]|這|款|我們|其中|組成|混紡', k)}
    y['fibers'] = fb if abs(sum(fb.values()) - 100) <= 1 else {}
    y['needle_knit'] = pick(spec, r'針|Needle')
    y['gauge'] = pick(spec, r'密度|Gauge')
    if not y['needle_knit']:
        for i, x in enumerate(short):
            if re.search(r'針號|棒針|needle', x, re.I):
                t = x if re.search(r'\d', x) else (short[i + 1] if i + 1 < len(short) else '')
                m = re.search(r'(?<![\d.])\d+(?:\.\d+)?\s*(?:mm)?\s*(?:[-~～–]\s*\d+(?:\.\d+)?\s*)?mm', nk(t))
                if m:
                    y['needle_knit'] = m.group(0); break
    if not y['gauge']:
        m = re.search(r'10\s*cm[^。\n]{0,10}?(?<![\d.])\d{1,2}(?:\s*[~～\-–]\s*\d{1,2})?\s*(?:針|sts?(?![a-z]))', ' / '.join(short), re.I)
        y['gauge'] = m.group(0) if m else None
    org = pick(spec, r'產地|Origin')
    if not org:                                         # '於美國手工染製' · '日本製' 처럼 적힌 줄
        m = next((re.search(r'(?:於|在)?(美國|日本|法國|義大利|德國|英國|丹麥|挪威|冰島|秘魯|瑞士|西班牙|台灣|中國|土耳其|烏拉圭)\s*(?:手工染製|手染|紡製|紡紗|製造|製$)', x) for x in short
                  if re.search(r'(?:於|在)?(美國|日本|法國|義大利|德國|英國|丹麥|挪威|冰島|秘魯|瑞士|西班牙|台灣|中國|土耳其|烏拉圭)\s*(?:手工染製|手染|紡製|紡紗|製造|製$)', x) and len(x) < 30), None)
        org = m.group(0) if m else None
    y['origin_raw'] = made_in(org)
    y['weight_class_raw'] = pick(spec, r'粗細')
    y['price_raw'] = ('NT$%s' % format(int(round(float(p['price']))), ',')) if p.get('price') else None
    y['desc'] = '\n'.join(lines) or None
    y['desc_full'] = True
    y['category_raw'] = [c.get('title') for c in (p.get('collections') or []) if c.get('title')][:8]
    fill_blanks(y)
    return y


# ── 저장된 글(desc)만 다시 읽어 빈칸 채우기 ─────────────────────────
PCT = re.compile(r'(\d+(?:\.\d+)?)\s*%\s*([^%\d,，、;；+＋/|。！!？?（(]{1,60}?)(?=\s*(?:[,，、;；+＋/|。！!？?（(]|(?:和|與|及)\s*\d|\d|$|獨家|混紡|組成|製成|紡織|紡製|紡紗|而成|所|構成|精心|完美|巧妙|結合))')
BADNAME = re.compile(r'紡|於|飼養|來自|紡製|編織|打造|這|款|我們|其中|線芯|為主|的|是|可|讓|約|公尺|折|off', re.I)
FIBER = re.compile(r'毛|棉|麻|絲|尼龍|錦綸|羊|駝|纖|海|竹|絨|聚|壓克力|莫代爾|天絲|牛|兔|Wool|Merino|Cotton|Silk|Linen|Alpaca|Mohair|Cashmere|Nylon|Polyamid|Polyester|Acryl|Yak|Viscose|Tencel|Lyocell|Bamboo|Hemp|Rayon|Lurex|Modal|Cupro|Ramie|Paper|Elastan', re.I)
STOPHEAD = re.compile(r'^(?:洗滌|注意|清潔|保養)')


def spec_part(desc, full=False):
    # 글을 줄로 — 600자에서 잘린 글은 마지막 줄을 버린다. '規格' 줄이 있으면 그 아래(洗滌 앞까지)가 규격 칸.
    lines = [x.strip() for x in nk(desc or '').split('\n') if x.strip()]
    cut = not full and len(desc or '') == 600
    if cut and lines:
        lines = lines[:-1]
    at = [i for i, x in enumerate(lines) if re.match(r'^.{0,8}規格\s*[:：]?$', x)]
    sec = None
    if at:
        sec = []
        for x in lines[at[0] + 1:]:
            if STOPHEAD.match(x):
                break
            sec.append(x)
    return lines, sec, cut


def pairs_of(text):
    out = []
    for v, n in PCT.findall(text):
        n = n.strip(' .:：-*~')
        if not n or BADNAME.search(n) or not FIBER.search(n):
            return None
        out.append((n, float(v) if '.' in v else int(v)))
    if len(out) != len(re.findall(r'\d\s*%', text)) or len({n for n, _ in out}) != len(out):
        return None
    return out if out and abs(sum(v for _, v in out) - 100) <= 0.5 else None


def read_fibers(desc, full=False):
    # 적힌 조성 하나만. 합이 100 이 아니거나 서로 다른 조성이 둘 이상이면 빈칸.
    lines, sec, cut = spec_part(desc, full)
    if sec is not None:
        sl = [re.sub(r'^(?:成[分份]|材質|纖維成[分份]|線材成[分份])\s*[:：]?\s*', '', x) for x in sec]
        pl = [x for x in sl if re.match(r'^(?:由\s*)?\d+(?:\.\d+)?\s*%', x)]
        if pl:
            r = pairs_of(', '.join(pl))
            m = re.match(r'^100\s*%\s*[^。，,]*的([^的。，,%]{2,20})$', pl[0]) if not r and len(pl) == 1 else None
            if m:
                r = pairs_of('100% ' + m.group(1).strip())
            return (dict(r), ', '.join(pl)) if r else (None, None)
    found = {}
    heads = [x for x in lines if re.match(r'^\d+(?:\.\d+)?\s*%', x)]
    cands = [', '.join(dict.fromkeys(heads))] if heads else []
    for sent in re.split(r'[。！!？?\n]', '\n'.join(lines)):
        m = re.search(r'\d+(?:\.\d+)?\s*%', sent)
        if m and len(re.findall(r'\d\s*%', sent)) >= 1:
            cands.append(sent[m.start():].strip())
    for c in cands:
        r = pairs_of(c)
        if r:
            found.setdefault(tuple(sorted(v for _, v in r)), (dict(r), c[:200]))
    return next(iter(found.values())) if len(found) == 1 else (None, None)


MM = re.compile(r'(?<![\d.])\d+(?:\.\d+)?\s*(?:mm)?\s*(?:[-~～〜–]\s*\d+(?:\.\d+)?\s*)?mm', re.I)
GA = re.compile(r'10\s*(?:cm|公分)?\s*(?:[x×*]\s*10\s*)?(?:cm|公分)\s*(?:平方)?\s*[）)]?[\s=:：～~為是]*(?:約|约)?\s*(?<![\d.])(\d{1,2}(?:\.\d)?(?:\s*[~～〜\-–]\s*\d{1,2}(?:\.\d)?)?)\s*(?:針|sts?(?![a-z]))(?:\s*[x×*,，、/]?\s*\d{1,2}(?:\s*[~～\-–]\s*\d{1,2})?\s*(?:行|rows?))?', re.I)
LBL = re.compile(r'^(?:使用\s*\d+(?:\.\d+)?\s*mm|(?:建議|適用)?\s*(?:使用)?\s*(?:棒針|針號|針具|needle|gauge|密度|織片|10\s*(?:cm|公分)|[（(]?\s*10\s*[x×*]))', re.I)
MULTI = re.compile(r'[一二三1-3]\s*[股條]')


def spec_lines(desc, full=False):
    lines, sec, cut = spec_part(desc, full)
    if sec is not None:
        return sec, cut
    out = []
    for i, x in enumerate(lines):
        if LBL.match(x):
            out.append(x)
            if not re.search(r'\d', x) and i + 1 < len(lines):
                out.append(lines[i + 1])
    return out, cut


def read_needle(desc, full=False):
    ls, cut = spec_lines(desc, full)
    if cut and any(MULTI.search(x) for x in ls):
        return None
    got = {}
    for x in ls:
        x = re.split(r'鉤針|钩针|crochet', x, flags=re.I)[0]
        if not (re.search(r'針|needle|10\s*(?:cm|公分)|密度|gauge', x, re.I) or MM.match(x)):
            continue
        for m in MM.finditer(x):
            key = tuple(float(v) for v in re.findall(r'\d+(?:\.\d+)?', m.group(0)))
            got.setdefault(key, m.group(0))
    return next(iter(got.values())) if len(got) == 1 else None


def read_gauge(desc, full=False):
    ls, cut = spec_lines(desc, full)
    j = []                                          # '（10 x 10公分）' 만 있는 줄은 다음 줄과 붙임
    for x in ls:
        if j and re.search(r'10\s*(?:cm|公分)\s*[）)]?\s*[:：]?$', j[-1]):
            j[-1] += ' ' + x
        else:
            j.append(x)
    ls = j
    if len({m for x in ls for m in re.findall(r'(?<![\d.])(\d{1,2}(?:\.\d)?)\s*針\s*[x×*]\s*\d', x)}) > 1:
        return None                                 # 바늘별로 게이지가 둘 이상
    if cut and any(MULTI.search(x) for x in ls):
        return None
    got = {}
    for x in ls:
        if re.search(r'鉤|钩|crochet|短針|長針', x, re.I):
            continue
        for m in GA.finditer(x):
            got.setdefault(re.sub(r'\s|~|～|〜|–', lambda a: '' if a.group(0).isspace() else '-', m.group(1)), re.sub(r'\s*[）)]', '', m.group(0)))
    return next(iter(got.values())) if len(got) == 1 else None


JUNK = re.compile(r'^由\s*|(?:所)?(?:混紡而成|紡織而成|混紡|組成|紡織|而成)\s*$|(?:與|和)\s*$')


def mend_fibers(y):
    f = y.get('fibers') or {}
    ok = f and abs(sum(f.values()) - 100) <= 1
    if f and ok:
        g = {}
        for k, v in f.items():
            n = JUNK.sub('', JUNK.sub('', k)).strip()
            g[n] = v
        if len(g) == len(f) and all(g) and all(len(n) <= 30 for n in g):
            y['fibers'] = g
            return 'name' if g.keys() != f.keys() else None
    elif not f:
        return None
    new, _ = read_fibers(y.get('desc'), y.get('desc_full'))
    if not new:                                   # 원문 칸이 '60% A, 20% B, 20% C' 꼴이면 적힌 그대로
        m = [re.match(r'^\s*(\d+(?:\.\d+)?)\s*%\s*(\S.*?)\s*$', x) for x in re.split(r'[,，、]', y.get('fibers_raw') or '')]
        if all(m) and abs(sum(float(x.group(1)) for x in m) - 100) <= 0.5:
            new = {x.group(2): (float(x.group(1)) if '.' in x.group(1) else int(x.group(1))) for x in m}
    y['fibers'] = new or {}
    return 'reread' if new else 'blanked'


def fill_blanks(y):
    done = []
    m = mend_fibers(y)
    if m:
        done.append('mend_' + m)
    if m == 'blanked':
        return done
    if not y.get('fibers'):
        f, raw = read_fibers(y.get('desc'), y.get('desc_full'))
        if f:
            y['fibers'] = f; y['fibers_raw'] = y.get('fibers_raw') or raw; done.append('fibers')
    for k, fn in (('needle_knit', read_needle), ('gauge', read_gauge)):
        if not y.get(k):
            v = fn(y.get('desc'), y.get('desc_full'))
            if v:
                y[k] = v; done.append(k)
    return done


def fill(key):
    d = out_dir(key)
    rows = json.load(open(os.path.join(d, 'yarns.json'), encoding='utf-8'))
    K = ('fibers', 'needle_knit', 'gauge')
    before = {k: sum(1 for y in rows if not y.get(k)) for k in K}
    log = [{'slug': y['slug'], 'filled': f} for y in rows for f in [fill_blanks(y)] if f]
    write(d, rows)
    json.dump(log, open(os.path.join(d, '_filled.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    for k in K:
        left = [y for y in rows if not y.get(k)]
        print(k, '빈칸', before[k], '→', len(left), '| 그중 글이 잘린 줄', sum(1 for y in left if len(y.get('desc') or '') >= 600))
    print('있던 소재 바로잡음:', {k: sum(1 for e in log if k in e['filled']) for k in ('mend_name', 'mend_reread', 'mend_blanked')})
    print('채운 줄', len(log), '| 글이 600자에서 잘린 줄', sum(1 for y in rows if len(y.get('desc') or '') >= 600),
          '| 잘렸고 빈칸 있는 줄', sum(1 for y in rows if len(y.get('desc') or '') >= 600 and any(not y.get(k) for k in K)))


def refetch(key):
    """설명이 600자에서 잘린 상품 가운데, 빈칸이 있는 실의 상품만 글을 다시 받는다(사진 안 받음, 실마다 2~3개).
       묶음은 다시 만들지 않고 있는 줄의 빈칸만 채운다(slug 그대로)."""
    d = out_dir(key)
    jl = lambda n: json.load(open(os.path.join(d, n), encoding='utf-8'))
    dump = lambda n, v: json.dump(v, open(os.path.join(d, n), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    lines, rows = jl('yarns.json'), jl('_products.json')
    for n, v in (('_yarns_before_refetch.json', lines), ('_products_before_refetch.json', rows)):
        if not os.path.exists(os.path.join(d, n)):
            dump(n, v)
    cache = jl('_refetch.json') if os.path.exists(os.path.join(d, '_refetch.json')) else {}
    by_url = {r['source_url']: r for r in rows}
    K = ('fibers', 'needle_knit', 'gauge')
    fn = {'fibers': lambda r: read_fibers(r.get('desc'), r.get('desc_full'))[0],
          'needle_knit': lambda r: read_needle(r.get('desc'), r.get('desc_full')),
          'gauge': lambda r: read_gauge(r.get('desc'), r.get('desc_full'))}
    for u, t in cache.items():
        if u in by_url:
            by_url[u]['desc'], by_url[u]['desc_full'] = t, True

    def values(mem, k):
        got = {}
        for r in mem:
            v = fn[k](r)
            if v:
                got.setdefault(json.dumps(sorted(v.values()) if k == 'fibers' else re.sub(r'[^\d.~～\-]', '', v)), v)
        return got

    log, asked, miss, bad, stop = [], 0, [], 0, None
    for i, y in enumerate(lines):
        blank = [k for k in K if not y.get(k)]
        if not blank:
            continue
        urls = list(dict.fromkeys([y['source_url']] + [c['url'] for c in y['colors'] if c.get('url')]))
        mem = [by_url[u] for u in urls if u in by_url]
        cut = [r for r in mem if not r.get('desc_full') and len(r.get('desc') or '') == 600]
        had = sum(1 for r in mem if r.get('desc_full'))
        for r in cut[:max(0, 3 - had)]:
            if had >= 2 and all(values(mem, k) for k in blank):
                break
            try:
                s = get(urllib.parse.quote(r['source_url'], safe=':/?&=%#')); time.sleep(1.0)
            except Blocked as e:
                stop = str(e); break
            asked += 1
            p = product_of(s) if s else None
            if not p:
                miss.append(r['slug']); bad += 1
                if bad >= 3 or re.search(r'captcha|cf-challenge|challenge-platform', s or '', re.I) and not s.count('product'):
                    stop = '상품 글을 못 받음: ' + r['source_url']; break
                continue
            bad = 0
            t = '\n'.join(lines_of(p.get('description') or p.get('content') or ''))
            r['desc'], r['desc_full'], cache[r['source_url']] = t, True, t
            had += 1
            if asked % 20 == 0:
                dump('_refetch.json', cache); print('  요청', asked, '| 실', i + 1, '/', len(lines), flush=True)
        if stop:
            break
        full = [r for r in mem if r.get('desc_full')] + [r for r in mem if not r.get('desc_full')]
        for k in blank:
            got = values(full, k)
            if len(got) == 1:
                y[k] = next(iter(got.values()))
                src = next(r for r in full if fn[k](r))
                if k == 'fibers':
                    y['fibers_raw'] = read_fibers(src.get('desc'), src.get('desc_full'))[1]
                log.append({'slug': y['slug'], 'field': k, 'value': y[k], 'url': src['source_url']})
        for r in mem:
            if r['source_url'] == y['source_url'] and r.get('desc_full'):
                y['desc'], y['desc_full'] = r['desc'], True
    fixf = os.path.join(ROOT, '..', 'fix', 'tw__%s.json' % key)
    if os.path.exists(fixf):                                  # 원본 세션이 고쳐 둔 값을 원자료에도
        for e in json.load(open(fixf, encoding='utf-8')):
            for r in lines + rows:
                if r['slug'] == e['slug'] and r.get(e['field']) != e['new']:
                    r[e['field']] = e['new']
    for r in rows:                                            # 상품 줄 자체의 빈칸도
        if r.get('desc_full'):
            for k in K:
                if not r.get(k):
                    v = fn[k](r)
                    if v:
                        r[k] = v
    dump('_refetch.json', cache); dump('_products.json', rows); write(d, lines); dump('_refetch_filled.json', log)
    print('요청', asked, '| 못 받음', len(miss), '| 멈춤', stop)
    print('채운 칸', {k: sum(1 for e in log if e['field'] == k) for k in K})
    print('235줄 빈칸', {k: sum(1 for y in lines if not y.get(k)) for k in K})


def is_yarn(y):
    if SKIP.search(y['name']) or re.search(r'共.{1,3}[絞球]一組|分裝組|Mini Skein KIT', y.get('desc') or '', re.I):
        return False
    if re.search(r'布料|服飾|clothing|fabric', ' '.join(y.get('category_raw') or []), re.I):
        return False
    return bool(y['ball_g'] and (y['ball_m'] or y['fibers']))


def media(y, p, d):
    imgs = [(m.get('src') or m.get('img_url')) for m in (p.get('images') or [])]
    y['img_main'] = fix_url(imgs[0]) if imgs and imgs[0] else None
    if y['img_main']:
        y['img_main_file'], _ = save_jpg(y['img_main'] + '?width=800', d, y['slug'] + '_main.jpg')
    used = set()
    if not p.get('has_only_default_variant'):
        for v in p.get('variants') or []:
            name = (v.get('title') or '').strip()
            fi = v.get('featured_image') or {}
            u = fix_url(fi.get('src')) if fi.get('src') else None
            m = re.match(r'^\s*[#＃]?\s*([0-9]{1,4}[A-Za-z]?)(?:\s*[-_.\s]\s*(.*))?$', name)
            no, nm = (m.group(1), (m.group(2) or '').strip() or None) if m else (None, name or None)
            f = None
            if u:
                f, _ = save_jpg(u + '?width=800', d, color_file(y['slug'], no, nm, used))
            y['colors'].append({'no': no, 'name': nm, 'name_raw': name, 'img': u, 'img_file': f})


def main(key):
    base, shop = SITES[key]
    d = out_dir(key)
    raw_p = os.path.join(d, '_products.json')            # 묶은 뒤 다시 돌릴 때는 상품별 원래 줄에서 이어받는다
    done = {y['slug']: y for y in json.load(open(raw_p, encoding='utf-8'))} if os.path.exists(raw_p) else load_done(d)
    urls = []
    idx = get(base + '/sitemap_products.xml')
    subs = re.findall(r'<loc>([^<]*sitemap_products_\d+\.xml)</loc>', idx)
    for s in ([get(html.unescape(u)) for u in subs] if subs else [idx]):
        urls += [html.unescape(u) for u in re.findall(r'<loc>([^<]*/products/[^<]+)</loc>', s)]
    urls = list(dict.fromkeys(urls))
    print(key, 'products', len(urls), flush=True)
    out, skipped, seen = [], [], set()
    try:
        for n, u in enumerate(urls):
            name = urllib.parse.unquote(u.rsplit('/', 1)[-1])
            if re.search(r'-kit\b|材料包|線材包|button|鈕扣|織圖|pattern', name, re.I):
                skipped.append(name); continue
            prev = next((x for x in done.values() if x['source_url'] == u), None)
            if prev:
                out.append(prev); seen.add(prev['slug']); continue
            pu = urllib.parse.quote(u, safe=':/?&=%#')
            s = get(pu); time.sleep(PAUSE_PAGE)
            p = product_of(s) if s else None
            if not p:
                skipped.append(name); continue
            y = parse(p, u, shop)
            if not is_yarn(y):
                skipped.append(name); continue
            if y['slug'] in seen:
                y['slug'] += '-%s' % p.get('id')
            seen.add(y['slug'])
            media(y, p, d)
            out.append(y)
            if len(out) % 20 == 0:
                write(d, out); print('  ', n + 1, '/', len(urls), 'yarns', len(out), flush=True)
    except Blocked as e:
        print('BLOCKED', e)
    write(d, out)
    json.dump(skipped, open(os.path.join(d, '_skipped.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    summary(key, d, out, ['skipped %d' % len(skipped)])


if __name__ == '__main__':
    if sys.argv[2:] == ['group']:
        group(sys.argv[1])
    elif sys.argv[2:] == ['fill']:
        fill(sys.argv[1])
    elif sys.argv[2:] == ['refetch']:
        refetch(sys.argv[1])
    else:
        main(sys.argv[1])
