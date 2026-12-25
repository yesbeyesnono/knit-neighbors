# -*- coding: utf-8 -*-
"""우루과이 Malabrigo 공식 사이트(malabrigoyarn.com)의 실 규격·사진·색 견본 수집.
   실 페이지(/yarns/<이름>)에 실려 오는 화면 자료(__PRELOADED_STATE__)만 읽는다 — 사이트의 API 는 따로 부르지 않음.
   결과: resources/yarn_world/world/malabrigo/yarns.json + img/ (저장소에 올리지 않음)
   실행: python tools/yarn_world/malabrigo.py [noimg]   — 다시 돌리면 받은 것은 건너뜀"""
import re, os, json, sys, html
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _lys import *

KEY, BASE = 'malabrigo', 'https://malabrigoyarn.com'
LABELS = [('yarn_weight', 'Yarn Weight'), ('yarn_texture', 'Yarn Texture'), ('yardage_meters', 'Yardage/Meters'), ('skein_weight', 'Skein Weight'),
          ('gauge', 'Gauge'), ('needle_size', 'Needle Size'), ('hook_size', 'Hook Size'), ('content', 'Content'), ('care', 'Care')]


def state(s):
    k = 'window.__PRELOADED_STATE__ = eval(('
    i = s.find(k)
    if i < 0: return None
    try: return json.JSONDecoder().raw_decode(s[i + len(k):])[0]
    except Exception: return None


def rt(v):
    """Prismic 글 조각 목록 → 글."""
    if isinstance(v, str): return v.strip()
    if isinstance(v, list): return ' '.join((x.get('text') or '').strip() for x in v if isinstance(x, dict)).strip()
    return ''


def img(o, w=800):
    u = (o or {}).get('url') if isinstance(o, dict) else None
    if not u: return None
    return u + ('&' if '?' in u else '?') + 'w=%d' % w


def parse(uid, s):
    st = state(s)
    try: c = st['requestResponses'][0]['response']['value']['content']
    except Exception: return {'skip': 'no state'}
    yd = (c.get('yarn') or {}).get('data') or {}
    if not yd: return {'skip': 'no yarn data'}
    spec = {}
    for k, lab in LABELS:
        v = rt(yd.get(k))
        if v: spec[lab] = v
    if yd.get('standard_yarn_weight_number'): spec['Standard Yarn Weight Number'] = str(yd['standard_yarn_weight_number'])
    if (spec.get('Yarn Weight') or '').strip().lower() == 'roving': return {'skip': 'spinning fibre (Roving), not a yarn'}
    g, _, c1 = putup(spec.get('Skein Weight')); _, m, c2 = putup(spec.get('Yardage/Meters'))
    if c1 or c2: spec['_note'] = 'converted from oz/yd'
    paras = [(x.get('text') or '').strip() for x in (yd.get('yarn_description') or []) if isinstance(x, dict)]
    paras = [p for p in paras if p]
    colors, seen = [], set()
    for col in c.get('collections') or []:
        cn = col.get('collectionName')
        for x in col.get('colors') or []:
            dd = x.get('data') or {}
            sku, name = rt(dd.get('sku')), rt(dd.get('color_name'))
            if not (sku or name) or (sku, name) in seen: continue
            seen.add((sku, name))
            colors.append({'no': sku or None, 'name': name or None, 'collection': cn if col.get('hasCollection') else None,
                           'industrially_dyed': name.endswith('*') or None, 'img': img(dd.get('image')), 'img_file': None})
    return {
        'country': 'UY', 'brand': 'Malabrigo', 'slug': uid, 'name': rt(yd.get('yarn_title')) or uid, 'source_url': '%s/yarns/%s' % (BASE, uid),
        'lead': paras[0][:300] if paras else '', 'desc': ' '.join(paras[:2])[:800],
        'spec_raw': spec, 'ball_g': g, 'ball_m': m,
        'fibers': fibers_pct(spec.get('Content')), 'fibers_raw': spec.get('Content'),
        'needle_knit': spec.get('Needle Size'), 'needle_crochet': spec.get('Hook Size'),
        'gauge': spec.get('Gauge'), 'weight_class_raw': spec.get('Yarn Weight'), 'price_raw': None, 'origin_raw': None,
        'img_main': img(yd.get('yarn_preview')), 'img_main_file': None, 'colors': colors,
    }


def main():
    d, cd = setup(KEY)
    noimg = 'noimg' in sys.argv
    out = []
    try:
        s = cached(cd, '_yarns.html', BASE + '/yarns')
        uids = list(dict.fromkeys(re.findall(r'href="/yarns/([^"#?/]+)"', s)))
        print('yarns', len(uids), flush=True)
        for i, uid in enumerate(uids):
            s = cached(cd, safe(uid) + '.html', '%s/yarns/%s' % (BASE, uid))
            y = parse(uid, s) if s else {'skip': 'no page'}
            if y.get('skip'): print('  skip', uid, y['skip'], flush=True); continue
            slug = safe(uid).lower()
            y['slug'] = slug
            if not noimg:
                y['img_main_file'] = save_jpg(y['img_main'], d, slug + '_main.jpg')
                color_files(y, d, slug)
            out.append(y)
            print(i, len(uids), y['name'], y['ball_g'], y['ball_m'], len(y['colors']), flush=True)
    except Blocked as e:
        print('BLOCKED — stopping:', e, flush=True)
    finish(KEY, out, d)


if __name__ == '__main__': main()
