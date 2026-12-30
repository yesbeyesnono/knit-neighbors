# -*- coding: utf-8 -*-
"""해외 실을 '시장 자료'로 쓰기 위한 다듬기 — kr_std.py 가 부른다(2026-12-27 대표: 대만부터).

 까닭: ① 그 나라 회원에게 도안에 맞는 실 + 살 곳 ② 내 실함에 그 나라 유통 실 ③ 구매 통계(가격대) ④ 시장 자료
  - shop       파는 곳(가게·공식몰 이름) — 출처에 적힌 것
  - origin     원산지 — 출처에 적힌 것만(없으면 빈칸, 짐작하지 않는다)
  - price_*    price_raw 에서 읽은 금액·통화 · 묶음 상품이면 price_set · 한 볼 값과 무게가 있으면 100g 당 값
  - brand_std  브랜드 표기를 하나로(瑞士LANG·LANG → LANG) · 브랜드가 비었는데 이름에 아는 브랜드가 있으면 채움(brand_est)
  - grp·grp_n  같은 나라 안에서 같은 실(브랜드 + 이름 + 무게·길이가 같음)을 묶은 이름표와 그 묶음의 파는 곳 수
               줄은 지우지 않는다 — '실 하나 + 파는 곳 여럿'으로 보여 주기 위한 표시
"""
import re, collections

ORIGIN = [('대만', r'台灣|臺灣|taiwan'), ('일본', r'日本|japan'), ('중국', r'中國|中国|china'), ('이탈리아', r'義大利|意大利|italy|italia'),
          ('튀르키예', r'土耳其|turkey|türkiye'), ('독일', r'德國|germany'), ('스위스', r'瑞士|switzerland'), ('페루', r'秘魯|peru'),
          ('영국', r'英國|united kingdom|\buk\b'), ('미국', r'美國|usa|united states'), ('프랑스', r'法國|france'), ('아일랜드', r'愛爾蘭|ireland'),
          ('덴마크', r'丹麥|denmark'), ('노르웨이', r'挪威|norway'), ('우루과이', r'烏拉圭|uruguay'), ('인도', r'印度|india'), ('유럽', r'歐洲|europe')]
CUR = [('CAD', r'\bCAD\b'), ('NOK', r'\bNOK\b'), ('DKK', r'\bDKK\b'), ('SEK', r'\bSEK\b'), ('TRY', r'₺|\bTRY\b|\bTL\b'), ('CZK', r'\bCZK\b|Kč'), ('CHF', r'\bCHF\b'), ('PLN', r'\bPLN\b|zł'), ('HUF', r'\bHUF\b|\bFt\b'), ('ISK', r'\bISK\b'), ('KRW', r'₩|원'), ('TWD', r'NT\$|元'), ('JPY', r'¥|￥|\\|円'), ('EUR', r'€|EUR'), ('GBP', r'£|GBP'), ('USD', r'\$|USD')]
PACK = re.compile(r'(\d+)\s*(?:顆|球|入|捲|卷|粒|玉|個|balls?|pack)\s*(?:組|/包|セット|set)|買\s*\d+\s*送\s*\d+|セット|\bset of\b|(\d+)\s*(?:顆|球)組', re.I)
PREFIX = re.compile(r'^(?:瑞士|英國|德國|義大利|日本|法國|美國|牧童牌)+')


def origin(raw):
    if not raw:
        return None
    s = str(raw).lower()
    for kr, rx in ORIGIN:
        if re.search(rx, s):
            return kr
    return None


def _num(t):
    """'10,99' 은 10.99 · '1,430' 은 1430 · '1.299,00'·'1 299,00'·'1.299' 은 1299 (쉼표나 점 뒤가 두 자리면 소수, 세 자리면 천 단위)"""
    t = re.sub(r'\s', '', t).strip('.,')
    if re.fullmatch(r'\d{1,3}(?:\.\d{3})+', t):
        t = t.replace('.', '')
    if re.fullmatch(r'\d{1,3}(?:\.\d{3})+,\d{1,2}|\d+,\d{1,2}', t):
        t = t.replace('.', '').replace(',', '.')
    return float(t.replace(',', ''))


def price(raw, name='', country=None):
    """(금액, 통화, 묶음 여부) — 세금 포함 값, 범위면 낮은 쪽. kg 당 값만 적힌 줄은 금액 없음(per_kg 로)."""
    if not raw:
        return None, None, False
    s = str(raw).replace('\xa0', ' ')
    cur = next((c for c, rx in CUR if re.search(rx, s, re.I)), None)
    if cur is None and re.search(r'\bkr\b', s, re.I):
        cur = {'NO': 'NOK', 'SE': 'SEK', 'DK': 'DKK', 'IS': 'ISK'}.get(country)
    if cur == 'JPY' and country == 'CN':
        cur = 'CNY'
    m = re.search(r'税込\s*[¥￥\\]?\s*([\d,]+(?:\.\d+)?)', s)
    if m:
        nums = [m.group(1)]
    else:
        t = re.split(r'\|', s)[0]
        if re.match(r'\s*Inhalt', t):
            return None, cur, False
        t = re.sub(r'[〈<(（]?\s*税[別抜][^〉>)）]*[〉>)）]?', ' ', t)       # 세금 뺀 값은 보지 않는다
        t = re.sub(r'/\s*\d+(?:[.,]\d+)?\s*(?:g|m|kg)\b.*$', ' ', t)     # '€ 9,45 / 50 g' 의 무게
        nums = re.findall(r'(?<![\d.,])\d{1,3}(?: \d{3})+(?:[.,]\d{1,2})?(?![\d])|\d[\d.,]*', t)     # '1 299,00 kr' 은 한 숫자
    vals = [v for v in (_num(n) for n in nums) if v > 0]
    if not vals or not cur:
        return None, cur, False
    return min(vals), cur, bool(PACK.search(name or ''))


def per_kg(raw):
    """독일 가게가 적어 둔 1kg 값('( 97,80 € / 1 kg)') → 100g 값"""
    m = re.search(r'([\d.,]+)\s*€\s*\*?\s*/\s*1\s*(?:kg|Kilogramm)', str(raw or ''))
    return round(_num(m.group(1)) / 10, 2) if m else None


def brand_key(b):
    """브랜드 표기 → 비교용 열쇠와 보여 줄 이름."""
    if not b:
        return '', None
    b = str(b).strip()
    s = PREFIX.sub('', b) or ('KID' if b == '牧童牌' else b)     # 머리말만 있는 브랜드는 그대로
    lat = re.sub(r'\([^)]*\)', '', s)                 # 'Isager (DK)' 의 나라 표시는 뺀다
    k = re.sub(r'[^A-Za-z0-9]', '', lat).upper()
    if k in ('ONLINIE', 'ONLINE'):
        k = 'ONLINE'
    if not k:                                          # 한자·가나만 있는 브랜드
        k = re.sub(r'\s', '', s)
    return k, (re.sub(r'\s+', ' ', lat).strip() or s)


def name_keys(y, r):
    """같은 실인지 볼 이름 열쇠(영문 이름 · 브랜드 머리말을 뗀 현지 이름)."""
    ks = set()
    en = r.get('name_en')
    if en:
        k = re.sub(r'[^A-Za-z0-9]', '', str(en)).upper()
        if len(k) >= 3:
            ks.add('E:' + k)
    n = str(y.get('name') or '')
    n = re.sub(r'【[^】]*】|\[[^\]]*\]|[(（][^)）]*[)）]', '', n)
    n = n.split('-', 1)[1] if '-' in n and len(n.split('-', 1)[1]) >= 2 else n
    lat = re.sub(r'[^A-Za-z0-9]', '', n).upper()
    cjk = re.sub(r'[^\u3040-\u30ff\u4e00-\u9fff]', '', n)
    cjk = re.sub(r'毛線$|線$', '', cjk)
    if len(lat) >= 4:
        ks.add('E:' + lat)
    if len(cjk) >= 2:
        ks.add('C:' + cjk)
    return ks


def apply(yarns, raws):
    """yarns(서버로 갈 줄)와 같은 순서의 원자료 raws 를 받아 시장 칸을 채운다."""
    known = collections.Counter()
    for y in yarns:
        k, disp = brand_key(y.get('brand'))
        y['_bk'], y['brand_std'], y['brand_est'] = k, disp, False
        if k and re.fullmatch(r'[A-Z0-9]{3,}', k):
            known[(k, disp)] += 1
    best = {}                                          # 같은 브랜드의 보여 줄 이름은 가장 많이 쓰인 하나로(鑽石DIA·DIA → 하나)
    for (k, disp), n in known.items():
        if n > best.get(k, ('', 0))[1]:
            best[k] = (disp, n)
    for y in yarns:
        if y['_bk'] in best:
            y['brand_std'] = best[y['_bk']][0]
    tokens = sorted({kd for kd, n in known.items() if n >= 3 and len(kd[0]) >= 4}, key=lambda x: -len(x[0]))
    for y, r in zip(yarns, raws):
        y['shop'] = (str(r.get('shop')).strip()[:80] if r.get('shop') else None)
        y['origin'] = origin(r.get('origin_raw'))
        y['origin_raw'] = (str(r.get('origin_raw'))[:120] if r.get('origin_raw') else None)
        p, cur, st = price(y.get('price_raw'), str(y.get('name') or '') + ' ' + str(r.get('title_raw') or ''), y.get('country'))
        y['price_num'], y['price_cur'], y['price_set'] = p, cur, st
        y['price_100g'] = round(p / y['ball_g'] * 100, 1) if p and not st and y.get('ball_g') else per_kg(y.get('price_raw'))
        if not y['_bk']:                                # 브랜드가 빈 줄: 이름에 아는 브랜드가 통째로 들어 있을 때만
            up = re.sub(r'[^A-Za-z0-9]', ' ', str(y.get('name') or '')).upper().split()
            for k, disp in tokens:
                if k in up:
                    y['_bk'], y['brand_std'], y['brand_est'] = k, disp, True
                    break
    # 같은 실 묶기 — 같은 나라 · 같은 브랜드 · 무게와 길이가 같고 · 이름 열쇠가 하나라도 같음
    parent = {}
    def find(a):
        while parent.setdefault(a, a) != a:
            parent[a] = parent[parent[a]]; a = parent[a]
        return a
    # 한 가게 안의 두 줄은 묶지 않는다(무지·혼색처럼 규격이 같은 다른 실) · 현지 이름(C:)이 같은 짝부터, 그다음 영문 이름(E:)
    srcs = {}
    sigs = collections.defaultdict(list)
    for y, r in zip(yarns, raws):
        srcs[find(y['key'])] = {y['src']}
        if not y['_bk'] or not y.get('ball_g') or not y.get('ball_m'):
            continue
        for nk in name_keys(y, r):
            sigs[(nk[0], y['country'], y['_bk'], nk, round(float(y['ball_g'])), round(float(y['ball_m'])))].append(y['key'])
    for sig in sorted(sigs):
        ks = sigs[sig]
        for k in ks[1:]:
            for a in ks:
                ra, rk = find(a), find(k)
                if ra != rk and not (srcs[ra] & srcs[rk]):
                    parent[rk] = ra; srcs[ra] |= srcs[rk]
    groups = collections.defaultdict(list)
    for y in yarns:
        groups[find(y['key'])].append(y)
    for root, ys in groups.items():
        gid = min(y['key'] for y in ys)
        shops = len({y['src'] for y in ys})
        for y in ys:
            y['grp'], y['grp_n'] = gid, shops
    for y in yarns:
        y.pop('_bk', None)
    return yarns


def color_name(n):
    """색 이름에서 재고·용량 메모를 뗀다. 색이 아닌 선택지(행사·용량만 적힌 것)는 None, True 로 알린다."""
    if n is None:
        return None, False
    s = str(n)
    if re.search(r'活動|請備註|加購|贈品|運費|補差|^[一二兩三四五]絞|合計', s):
        return None, True
    s = re.sub(r'[(（][^)）]*(?:缺貨|到貨|剩|絕版|預購|現貨|售完|斷貨)[^)）]*[)）]', '', s)
    s = re.sub(r'\s*/\s*\d+\s*g\b|\s+\d{2,4}\s*g\b', '', s, flags=re.I).strip(' -/')
    return (s[:120] or None), False
