# -*- coding: utf-8 -*-
"""지역 세션이 출처와 대조해 찾은 수정을 읽을 때 겹쳐 준다 — 모은 원자료(yarns.json)는 고치지 않는다(다시 수집해도 수정이 남게).

  python tools/yarn_world/fixes.py <fix.json …>   → 각 수정 목록을 resources/yarn_world/fix/<가게 폴더>.json 으로 나눠 담음
 고칠 때의 값(old)이 지금 자료와 다르면 넣지 않고 세어 둔다(그새 다시 모은 줄).
"""
import json, os, re, sys, collections

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'resources', 'yarn_world')
DIR = os.path.join(ROOT, 'fix')
BAD_IMG = re.compile(r'sale-badge|img\.vertouk\.com/500x375/F7F7F7|/(?:ECO_COTTON|ECO_COTTON_XL|IRIS)\.jpg$')   # 색 사진 자리에 든 안내·할인 그림
FIELDS = {'fibers', 'fibers_raw', 'ball_g', 'ball_m', 'needle_knit', 'needle_crochet', 'gauge', 'price_raw'}
stat = collections.Counter()


def split(files):
    os.makedirs(DIR, exist_ok=True)
    where = {}
    for top in ('jp', 'tw', 'cn', 'world'):
        for k in os.listdir(os.path.join(ROOT, top)):
            if os.path.isfile(os.path.join(ROOT, top, k, 'yarns.json')):
                where[k] = top + '/' + k
    by = collections.defaultdict(dict)
    for f in files:
        for x in json.load(open(f, encoding='utf-8')):
            src = where.get(x['src'].split('/')[-1])
            if not src or x['verdict'] not in ('ours', 'source') or x['field'] not in FIELDS | {'_drop', '_merge'}:
                continue
            if x['field'] == 'price_raw' and x.get('new') is None:
                continue                                   # kg 값만 있는 줄은 market.price 가 가려 읽는다
            if x['verdict'] == 'source' and x.get('new') is None and x['field'] not in ('ball_m', 'ball_g'):
                continue                                   # 출처가 그렇게 적은 것
            by[src][(x['slug'], x['field'])] = {k: x.get(k) for k in ('slug', 'field', 'old', 'new', 'verdict', 'evidence')}
    for src, d in by.items():
        json.dump(list(d.values()), open(os.path.join(DIR, src.replace('/', '__') + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print(src, len(d))


def _same(a, b):
    if a in (None, '', {}, []) and b in (None, '', {}, []):
        return True
    return a == b or (not isinstance(a, (dict, list)) and not isinstance(b, (dict, list)) and str(a) == str(b))


def apply(src, rows):
    """한 가게의 줄들에 수정을 겹친다."""
    p = os.path.join(DIR, src.replace('/', '__') + '.json')
    fx = collections.defaultdict(list)
    if os.path.isfile(p):
        for x in json.load(open(p, encoding='utf-8')):
            fx[x['slug']].append(x)
    out = []; slugs = {r.get('slug'): r for r in reversed(rows)}
    for r in rows:
        drop = False
        for x in fx.get(r.get('slug'), ()):
            if x['field'] == '_drop':
                if '모든 칸이 같음' in str(x.get('evidence')) and slugs[r['slug']] is r:
                    continue                               # 똑같은 줄이 둘이면 앞의 것은 남긴다
                drop = True; stat['뺀 줄'] += 1
            elif x['field'] == '_merge':                   # 같은 실이 색마다 한 줄 → 색을 한 줄로 모은다
                t = slugs.get(x['new'])
                if t is not None and t is not r:
                    t['colors'] = (t.get('colors') or []) + (r.get('colors') or [])
                    t['name'] = re.sub(r'\s*\d+$', '', str(t.get('name') or '')) or t.get('name')
                    drop = True; stat['합친 줄'] += 1
            elif _same(r.get(x['field']), x['old']):
                r[x['field']] = x['new']; stat['고침 ' + x['field']] += 1
            elif not _same(r.get(x['field']), x['new']):
                stat['값이 달라 안 고침 ' + x['field']] += 1
        if drop:
            continue
        seen = set()
        for j, c in enumerate(r.get('colors') or []):
            if not isinstance(c, dict):
                continue
            if BAD_IMG.search(str(c.get('img') or '')):
                c['img'] = c['img_file'] = None; stat['색 사진 자리의 안내 그림'] += 1
            k = (str(c.get('no')), c.get('name'), c.get('img_file') or c.get('img'))
            if k in seen and k[2]:
                c['_dup'] = True; stat['같은 색 두 번'] += 1
            seen.add(k)
        if src == 'jp/richmore' and r.get('slug') == '0117':      # 색표를 자를 때 글자 칸이 색으로 들어간 것
            for c in r['colors']:
                if str(c.get('no')) in ('1', '847V'):
                    c['_dup'] = True
        out.append(r)
    return out


if __name__ == '__main__':
    split(sys.argv[1:])
