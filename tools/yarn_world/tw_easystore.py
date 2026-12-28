# -*- coding: utf-8 -*-
"""대만 EasyStore 자사몰 실 가게(TOMO KNIT FEVER · Grandpa Knits · Lucid Islet Knit).
   상품 사이트맵 → 상품 화면에 박혀 있는 상품 JSON 을 읽는다(robots 가 막은 /api · /search 는 쓰지 않음).
   결과: resources/yarn_world/tw/<key>/yarns.json + img/
   실행: python tools/yarn_world/tw_easystore.py <key>"""
import re, sys, os, html, json, time, urllib.parse, difflib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _tw import *

SITES = {
    'tomoknitfever': ('https://www.tomoknitfever.com', 'TOMO KNIT FEVER'),
    'grandpaknits': ('https://www.grandpaknits.com', 'Grandpa Knits'),
    'lucidisletknit': ('https://www.lucidisletknit.com', 'Lucid Islet Knit'),
}
SKIP = re.compile(r'kit|材料包|線材包|配色包|組合|套組|線材組|分裝組|福袋|禮物|gift|book|書|雜誌|magazine|needle|棒針|輪針|鉤針|針具|pattern|織圖|button|鈕扣|bag|袋|tote|pin|徽章|扣|剪刀|工具|香皂|洗滌|課|class|workshop|降臨曆|advent', re.I)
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
        sp = split_name(y)
        sig = ('one', y['slug'])
        if sp:
            sig = (y['brand'], nz(sp[1]), y['ball_g'], y['ball_m'], json.dumps(y['fibers'], sort_keys=True, ensure_ascii=False),
                   None if y['brand'] else tuple(sorted(nz(c) for c in y.get('category_raw') or [])))
        groups.setdefault(sig, []).append((sp, y))
    out = []
    for sig, g in groups.items():
        base = dict(g[0][1])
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
    y['desc'] = '\n'.join(lines)[:600] or None
    y['category_raw'] = [c.get('title') for c in (p.get('collections') or []) if c.get('title')][:8]
    return y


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
    else:
        main(sys.argv[1])
