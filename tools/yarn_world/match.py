# -*- coding: utf-8 -*-
"""다듬은 값(norm/yarns_norm.jsonl)으로 실끼리 얼마나 가까운지 셈하고, 정확도를 잰다.

  python tools/yarn_world/match.py eval        같은 실이 두 출처에 있는 짝(대만 가게의 하마나카·리치모어 ↔ 일본 공식)으로 정확도
  python tools/yarn_world/match.py find <key> [나라]   한 실과 가까운 실 15개

 거리(0 = 같음): 굵기(100g 당 길이) · 게이지(코) · 바늘(mm) · 소재 구성. 없는 값은 비교에서 빼고 작은 벌점만 준다.
"""
import json, math, os, re, sys, itertools

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'resources', 'yarn_world')
from normalize import FAMILY

W = {'m100': 3.0, 'gauge': 2.0, 'needle': 1.5, 'fiber': 2.5}   # eval 로 고른 값
MISS = 0.35


def load():
    return [json.loads(l) for l in open(os.path.join(ROOT, 'norm', 'yarns_norm.jsonl'), encoding='utf-8')]


def mid(v):
    return (v[0] + v[1]) / 2 if v else None


def fam(f):
    o = {}
    for k, v in f.items():
        o[FAMILY.get(k, 'other')] = o.get(FAMILY.get(k, 'other'), 0) + v
    return o


def l1(a, b):
    return sum(abs(a.get(k, 0) - b.get(k, 0)) for k in set(a) | set(b)) / 200.0


def parts(a, b):
    d = {}
    if a.get('m100') and b.get('m100'):
        d['m100'] = min(1.0, abs(math.log(a['m100'] / b['m100'])) / math.log(1.3))
    ga, gb = mid(a.get('gauge_st')), mid(b.get('gauge_st'))
    if ga and gb:
        d['gauge'] = min(1.0, abs(ga - gb) / 5.0)
    na, nb = mid(a.get('needle_mm')), mid(b.get('needle_mm'))
    if na and nb:
        d['needle'] = min(1.0, abs(na - nb) / 1.5)
    fa, fb = a.get('fiber') or {}, b.get('fiber') or {}
    if fa and fb:
        d['fiber'] = min(1.0, 0.65 * l1(fa, fb) + 0.35 * l1(fam(fa), fam(fb)))
    return d


def dist(a, b, w=W, miss=MISS):
    d = parts(a, b)
    if 'm100' not in d:
        return None
    s = sum(w[k] * d.get(k, miss) for k in w)
    return s / sum(w.values())


def nk(s):
    return re.sub(r'[\s\-_・/《》<>＜＞()（）]', '', str(s)).lower()


def twins(rows):
    jp = {}
    for r in rows:
        if r['src'] in ('jp/hamanaka', 'jp/richmore'):
            jp.setdefault(nk(r['name']), []).append(r)
    out = []
    for r in rows:
        if r['src'].startswith('tw/') and str(r.get('brand')) in ('Hamanaka', 'Rich More') and r.get('m100'):
            cands = [r['name']] + re.findall(r'[(（]([^()（）]+)[)）]', str(r['name']))
            hit = None
            for c in cands:
                if nk(c) in jp and len(jp[nk(c)]) == 1:
                    hit = jp[nk(c)][0]
                    break
            if hit and hit.get('m100'):
                out.append((r, hit))
    return out


def evaluate(rows, tw, w=W, miss=MISS, pool=None):
    pool = pool or [r for r in rows if r['src'].startswith('jp/') and r.get('m100')]
    ranks = []
    for q, t in tw:
        ds = sorted(((dist(q, c, w, miss), c['key']) for c in pool), key=lambda x: x[0])
        dt = dist(q, t, w, miss)
        rank = 1 + sum(1 for d, k in ds if d < dt - 1e-9)
        ranks.append(rank)
    n = len(ranks)
    return {'n': n, 'top1': sum(r == 1 for r in ranks) / n, 'top3': sum(r <= 3 for r in ranks) / n,
            'top10': sum(r <= 10 for r in ranks) / n, 'median': sorted(ranks)[n // 2]}, ranks


def main():
    rows = load()
    if sys.argv[1:2] == ['eval']:
        tw = twins(rows)
        pool = [r for r in rows if r['src'].startswith('jp/') and r.get('m100')]
        print('짝', len(tw), '| 일본 실(후보)', len(pool))
        # 두 출처의 값이 실제로 얼마나 같은가
        same = {'m100': 0, 'gauge': 0, 'needle': 0, 'fiber': 0}
        have = dict(same)
        for q, t in tw:
            for k, v in parts(q, t).items():
                have[k] += 1
                same[k] += v < 0.05
        print('짝끼리 값이 같은 비율:', {k: '%d/%d' % (same[k], have[k]) for k in same})
        base, _ = evaluate(rows, tw, {'m100': 1, 'gauge': 0, 'needle': 0, 'fiber': 0}, 0)
        print('굵기만:', base)
        cur, ranks = evaluate(rows, tw)
        print('지금 가중치', W, ':', cur)
        best = None
        for m, g, n, f in itertools.product((2, 3, 4), (0, 1, 2, 3), (0, 1, 1.5, 2.5), (1, 2.5, 4)):
            for ms in (0.2, 0.35, 0.5):
                w = {'m100': m, 'gauge': g, 'needle': n, 'fiber': f}
                r, _ = evaluate(rows, tw, w, ms)
                sc = (r['top1'], r['top3'], r['top10'])
                if best is None or sc > best[0]:
                    best = (sc, w, ms, r)
        print('가장 좋은 가중치:', best[1], 'miss', best[2], best[3])
        bad = sorted(zip(ranks, tw), key=lambda x: -x[0])[:8]
        for rk, (q, t) in bad:
            print('  순위', rk, q['name'][:30], '|', q['m100'], q['gauge_st'], q['needle_mm'], q['fiber'],
                  '↔', t['m100'], t['gauge_st'], t['needle_mm'], t['fiber'])
    elif sys.argv[1:2] == ['find']:
        key = sys.argv[2]; cty = sys.argv[3] if len(sys.argv) > 3 else None
        q = next(r for r in rows if r['key'] == key)
        print(q['brand'], q['name'], q['m100'], q['gauge_st'], q['needle_mm'], q['fiber'])
        c = [(dist(q, r), r) for r in rows if r['key'] != key and r.get('m100') and (not cty or r['country'] == cty)]
        for d, r in sorted(c, key=lambda x: x[0])[:15]:
            print('  %.3f' % d, r['country'], r['brand'], '|', r['name'][:28], '|', r['m100'], r['gauge_st'], r['needle_mm'], r['fiber'])


if __name__ == '__main__':
    main()
