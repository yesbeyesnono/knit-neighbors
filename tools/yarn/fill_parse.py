# -*- coding: utf-8 -*-
"""한국 실 사전 빈칸 채우기 2단계 — 상세 그림에서 읽은 글(.txt)을 값으로 바꾼다.

  python tools/yarn/fill_parse.py            # fill/fills.json(넣을 값) · fill/look.json(사람·AI 가 그림을 봐야 하는 것) + 정확도
  python tools/yarn/fill_parse.py put        # fills.json 을 서버에(빈칸에만, 기록 남음)

원칙: 출처에 적힌 것만. 글자 읽기가 애매하면(합이 100 이 아님·값이 둘 이상·모르는 소재 이름) 넣지 않고 look.json 으로.
정확도는 이미 값이 있는 실로 잰다(읽은 값 = 사전 값 인지).
"""
import sys, os, re, json, glob
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fill_fetch as F

OUT = F.OUT
FIB = [  # (읽힌 글, 사전 이름) — 긴 것 먼저
    (r'super\s*wash\s*merino|슈퍼워시\s*메리노', '슈퍼워시 메리노울'), (r'super\s*wash\s*wo+[l1이]|슈퍼워시\s*울', '슈퍼워시 울'),
    (r'baby\s*alpaca|베이비\s*알파카', '베이비알파카'), (r'kid\s*mohair|키드\s*모헤어', '키드모헤어'),
    (r'merino|메리노', '메리노울'), (r'alpaca|알파카', '알파카'), (r'mohair|모헤어', '모헤어'), (r'cashmere|캐시미어|케시미어', '캐시미어'),
    (r'angora|앙고라', '앙고라'), (r'silk|실크', '실크'), (r'linen|린넨|리넨', '린넨'), (r'ramie|라미', '라미'), (r'tencel|텐셀', '텐셀'), (r'modal|모달', '모달'),
    (r'bamboo|대나무|밤부', '대나무'), (r'viscose|비스코스', '비스코스'), (r'rayon|레이온', '레이온'),
    (r'이집트\s*면|egypt\w*\s*cotton|organic\s*cotton|cotton|코튼|순면|면', '면'),
    (r'acryl\w*|아크릴|아크릭', '아크릴'), (r'polyamide|폴리아미드|폴리아마이드', '폴리아미드'), (r'nylon|나일론', '나일론'),
    (r'polyurethane|폴리우레탄', '폴리우레탄'), (r'spandex|스판덱스|스판', '스판'), (r'polypropylene|폴리프로필렌|pp', '폴리프로필렌'),
    (r'polyester|poly|폴리에스테르|폴리에스터|폴리', '폴리에스터'), (r'wo+[l1]|울|양모|모', '울'),
    (r'지정외\s*[섬성]유\s*\(?\s*종이\s*\)?|종이|paper', '종이'), (r'한지', '한지'), (r'metal\w*|메탈릭|메탈', '메탈릭'),
]
USE = [('의류', r'의류|의로|의루|옷|가디건|스웨터|니트|조끼|베스트|원피스'), ('방한 소품', r'모자|목도리|모도리|머플러|장갑|넥워머|워머|비니'),
       ('여름 의류·소품', r'여름|썸머|서머'), ('가방·바구니', r'가방|바구니|파우치|네트백|백\b'), ('인형', r'인형|인명|아미구루미'),
       ('블랭킷·쿠션', r'블랭[킷켓]|담요|쿠션|방석'), ('코스터·매트', r'코스터|매트|러그|티매트|받침'), ('수세미', r'수세미'),
       ('아기용품', r'아기|베이비|유아')]
SPEC = re.compile(r'재[지질]\s*[:：]|성분|혼용|중량|길이|기이\s*[:：]|추천\s*바늘|대바[늘느]|코바[늘느]')


WC = ['초극태', '극태(Bulky)', '병태(Worsted)', '합태(DK)', '중세(Sport)', '합세(Fingering)', '레이스·극세']


def wc_of(per):
    return WC[sum(per >= x for x in (60, 120, 200, 250, 350, 600))]


def m_ok(m, g, wc):
    """읽은 길이가 사전의 굵기 단계와 한 단계 안에서 맞는가(굵기 단계가 없으면 확인 못 함 → False)."""
    if not (m and g and wc in WC): return False
    return abs(WC.index(wc_of(m / g * 100)) - WC.index(wc)) <= 1


def num(s):
    return float(s) if '.' in s else int(s)


def fibers(lines):
    """'Cotton 35%, Polyester 65%' → {'면':35,'폴리에스터':65}. 합이 100 이고 이름을 모두 알 때만."""
    for l in lines:
        l = re.sub(r'(\d{1,3})\s*0/0', r'\1%', l); l = re.sub(r'(\d{1,3})\s*(?:96|9/6)(?!\d)', r'\1%', l) if '%' in l else l
        if not re.search(r'\d\s*%', l): continue
        l2 = re.sub(r'재[지질]\s*[:：]?|성분( 및 혼용률)?|혼용률?\s*[:：]?', ' ', l)
        parts = re.findall(r'([A-Za-z가-힣()\s]+?)\s*(\d{1,3})\s*%', l2)
        if not parts: continue
        d = {}; ok = True
        for nm, p in parts:
            nm = nm.strip(' ,/·').lower()
            for rx, kr in FIB:
                if re.fullmatch(r'(?:%s)' % rx, nm, re.I) or re.fullmatch(r'(?:고급|최고급|천연|순)?\s*(?:%s)\s*(?:사|섬유)?' % rx, nm, re.I):
                    d[kr] = d.get(kr, 0) + int(p); break
            else:
                ok = False
        if ok and d and sum(d.values()) == 100: return d
    return None


def length(lines):
    vals = set(); g = set()
    for l in lines:
        if re.search(r'작품|사이즈|끈|더 길|대비|완성|소요|사용량|둘레|가로|세로|오차|일반적|이상|무료|배송', l): continue
        l2 = re.sub(r'(\d)\s*(rnm|mm|cm|㎜)', r'\1 MM', l, flags=re.I)
        def tol(pos):   # '210m±10m' · '50g±5g' 의 뒤 숫자(오차)인가
            pre = l2[:pos].rstrip()
            return pre.endswith(('士', '±')) and bool(re.search(r'\d\s*[gmM]?$', pre[:-1].rstrip()))
        for m in re.finditer(r'(?<![\d.])(\d{2,5})\s*[mM](?![A-Za-z])', l2):
            if not tol(m.start()): vals.add(int(m.group(1)))
        for m in re.finditer(r'(?<![\d.])(\d{2,4})\s*g\b', l2):
            if not tol(m.start()): g.add(int(m.group(1)))
    return vals, g


def needles(lines):
    k = c = None
    for l in lines:
        l2 = re.sub(r'rnm|㎜', 'mm', l); l2 = re.sub(r'(\d)\s*[N—–∼]\s*(\d)', r'\1~\2', l2)
        m = re.search(r'(?:대바[늘느]|CH바[늘느])\s*(?:\d호)?\s*[:：]?\s*(\d{1,2}(?:\.\d)?)\s*(?:mm)?\s*(?:[~\-]\s*(\d{1,2}(?:\.\d)?))?\s*mm', l2)
        if m and not k:
            a = num(m.group(1)); b = num(m.group(2)) if m.group(2) else None
            if 1 <= a <= 25 and (b is None or a < b <= 30): k = ('%s~%smm' % (m.group(1), m.group(2))) if b else '%smm' % m.group(1)
        m = re.search(r'코바[늘느]\s*(?:모사\w?)?\s*[:：]?\s*(\d{1,2}/0)\s*호?\s*(?:[~\-]\s*(\d{1,2}/0))?\s*호', l2)
        if m and not c:
            c = ('%s~%s호' % (m.group(1), m.group(2))) if m.group(2) else '%s호' % m.group(1)
        m = re.search(r'코바[늘느]\s*[:：]?\s*(\d{1,2}(?:\.\d)?)\s*(?:[~\-]\s*(\d{1,2}(?:\.\d)?))?\s*mm', l2)
        if m and not c:
            c = ('%s~%smm' % (m.group(1), m.group(2))) if m.group(2) else '%smm' % m.group(1)
    return k, c


def gauge(lines):
    for l in lines:
        m = re.search(r'(\d{1,2}(?:\.\d)?)\s*코\s*[x×X,/]?\s*(\d{1,2}(?:\.\d)?)\s*단', l)
        if m and 4 <= float(m.group(1)) <= 60 and 4 <= float(m.group(2)) <= 90: return '%s코 %s단' % (m.group(1), m.group(2))
    return None


def uses(lines):
    best = []
    for l in lines:
        if not re.search(r',|·|/', l) and '용도' not in l: continue
        t = [u for u, rx in USE if re.search(rx, l)]
        if len(t) > len(best): best = t
    return best if len(best) >= 2 else []


def read_dir(d):
    """규격이 적힌 조각(tile)과 그 줄들."""
    tiles = []
    for f in sorted(glob.glob(os.path.join(d, '*.txt'))):
        ls = [x.strip() for x in open(f, encoding='utf-8-sig').read().split('\n') if x.strip()]
        sc = sum(1 for x in ls if SPEC.search(x))
        if sc >= 2 or any(re.search(r'\d\s*g\s*/\s*[士±]?\s*\d+\s*m', x) for x in ls): tiles.append((sc, f, ls))
    tiles.sort(key=lambda t: -t[0])
    return tiles


def main():
    rows = json.load(open(os.path.join(OUT, 'list.json'), encoding='utf-8'))
    fills, look = [], []
    acc = {'ball_m': [0, 0], 'ball_g': [0, 0], 'fibers': [0, 0]}; bad = []
    st = {'pages': 0, 'spec': 0}
    for r in rows:
        h = F.host(r['url']); d = os.path.join(OUT, h, r['id'])
        if not os.path.exists(os.path.join(d, 'done')): continue
        st['pages'] += 1
        tl = read_dir(d)
        if not tl:
            if os.path.exists(os.path.join(d, 'meta.json')) and json.load(open(os.path.join(d, 'meta.json')))['tiles']:
                look.append({'id': r['id'], 'product': r['product'], 'why': 'no-spec-tile', 'dir': d})
            continue
        st['spec'] += 1
        ls = tl[0][2]
        # 규격 줄 앞뒤만(같은 조각의 작품 설명은 뺌)
        idx = [i for i, x in enumerate(ls) if SPEC.search(x) or re.search(r'\d\s*g\s*/|\d\s*%', x)]
        blk = ls[max(0, min(idx) - 1): max(idx) + 4] if idx else ls
        fb = fibers(blk); ms, gs = length(blk); nk, nc = needles(blk); us = uses(blk); ga = gauge(blk)
        m = list(ms)[0] if len(ms) == 1 else None
        g = list(gs)[0] if len(gs) == 1 else None
        # 정확도: 사전에 이미 있는 값과 비교
        if m and r.get('ball_m'):
            acc['ball_m'][1] += 1; ok = abs(m - float(r['ball_m'])) < 0.6; acc['ball_m'][0] += ok
            if not ok: bad.append((r['product'], 'm', m, r['ball_m']))
        if g and r.get('ball_g'):
            acc['ball_g'][1] += 1; ok = abs(g - float(r['ball_g'])) < 0.6; acc['ball_g'][0] += ok
            if not ok: bad.append((r['product'], 'g', g, r['ball_g']))
        if fb and r.get('fibers'):
            acc['fibers'][1] += 1; ok = sorted(fb.values()) == sorted(int(float(v)) for v in r['fibers'].values()); acc['fibers'][0] += ok
            if not ok: bad.append((r['product'], 'fib', fb, r['fibers']))
        f = {'id': r['id'], 'src': 'page-img:' + h}
        gg = g or (float(r['ball_g']) if r.get('ball_g') else None)
        m_sure = m and m_ok(m, gg, r.get('weight_class'))
        if not r.get('ball_m') and m and m_sure: f['ball_m'] = m
        if not r.get('ball_g') and g: f['ball_g'] = g
        if not r.get('fibers') and fb: f['fibers'] = fb
        if not r.get('needle_knit') and nk: f['needle_knit'] = nk
        if not r.get('needle_crochet') and nc: f['needle_crochet'] = nc
        if not r.get('use_tags') and us: f['use_tags'] = us
        if not r.get('gauge') and ga: f['gauge'] = ga
        if len(f) > 2: f['_p'] = r['product']; fills.append(f)
        need = []
        if not r.get('ball_m') and m and not m_sure: need.append('ball_m?%s' % m)
        if not r.get('ball_m') and not m and (len(ms) > 1 or any(re.search(r'길이|기이|\dm\b', x) for x in blk)): need.append('ball_m')
        if not r.get('fibers') and not fb and any(re.search(r'\d\s*%|재[지질]|성분', x) for x in blk): need.append('fibers')
        if not r.get('ball_g') and not g: need.append('ball_g')
        if need: look.append({'id': r['id'], 'product': r['product'], 'why': need, 'tile': tl[0][1].replace('.txt', '.png'), 'ocr': blk[:14]})
    json.dump(fills, open(os.path.join(OUT, 'fills.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    json.dump(look, open(os.path.join(OUT, 'look.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    from collections import Counter
    c = Counter(k for f in fills for k in f if k not in ('id', 'src', '_p'))
    print(st, 'fills', len(fills), dict(c), 'look', len(look))
    print('정확도(읽은 값 = 사전 값):', {k: '%d/%d' % tuple(v) for k, v in acc.items()})
    for b in bad[:40]: print('  다름', b)


def put():
    fills = json.load(open(os.path.join(OUT, 'fills.json'), encoding='utf-8'))
    key = open(F.KEYF).read().strip()
    for i in range(0, len(fills), 300):
        rows = [{k: v for k, v in f.items() if k != '_p'} for f in fills[i:i + 300]]
        print(F.rpc('yarn_fill_put', {'p_key': key, 'p_rows': rows}))


if __name__ == '__main__':
    put() if sys.argv[1:] == ['put'] else main()
