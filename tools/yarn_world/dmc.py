# -*- coding: utf-8 -*-
"""프랑스 DMC 공식 사이트(dmc.com/FR/fr) 뜨개실 — **수집 안 함(막힌 것으로 표시)**.
   처음 만든 목록 길이 페이지 속 검색 열쇠로 검색 색인을 부르는 방식이라 규칙에 어긋나 자료를 지우고 멈춤(listing 참고).
   상세 읽기(parse)는 /FR/fr/products/<slug> 페이지만 쓴다. 색 이름·대부분의 색 사진은 /FR/fr/api/quilt/… 에서만 와서 읽지 않는다.
   실행해도 지금은 아무것도 받지 않는다."""
import re, html, sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _world import get, txt, fibers, save_jpg, color_file, out_dir, write, summary, Blocked

KEY, BRAND, BASE = 'dmc', 'DMC', 'https://www.dmc.com/FR/fr'
LIST_URL = BASE + '/yarn/all-yarn'
SKIP = re.compile(r'mod[èe]le|patron|pattern|\bkit\b|coffret|\bpack\b|bo[îi]te|livre|amigurumi|assortiment|feutrage|mouliné|broder', re.I)


def listing():
    """쓰지 않음(2026-12-25): 목록을 얻던 길이 페이지에 적힌 검색 열쇠로 검색 색인(Algolia)을 부르는 것이어서 수집 규칙에 어긋남.
       그 길로 받은 자료는 지웠다. 다시 모으려면 열쇠 없이 얻는 목록(예: robots.txt 에 적힌 공개 sitemap 의 /FR/fr/products/…)으로 바꿔야 한다."""
    return []


def cell(s):
    s = re.sub(r'<br\s*/?>|</p>|</li>|</div>', ' | ', s or '')
    return re.sub(r'(\s*\|\s*)+', ' | ', txt(s)).strip(' |')


def one(pat, s):
    """글 안에 서로 다른 값이 하나뿐일 때만 숫자를 돌려준다(여러 굵기가 한 페이지에 있으면 None)."""
    vals = {float(x.replace(',', '.')) for x in re.findall(pat, s or '', re.I)}
    return vals.pop() if len(vals) == 1 else None


def parse(h):
    slug = h['slug']
    u = '%s/products/%s' % (BASE, slug)
    s = get(u)
    if 'pdp-layout' not in s:
        return None, 'no product layout'
    h1 = re.search(r'<h1[^>]*>(.*?)</h1>', s, re.S)
    name = txt(h1.group(1)) if h1 else h.get('name')
    sub = re.search(r'product-form-header__breadcrumb--last"[^>]*>(.*?)</a>', s, re.S)
    lead = re.search(r'product-form-header__first-line"[^>]*>(.*?)</h2>', s, re.S)
    sku = re.search(r'product-form-header__sku">\s*SKU:\s*(.*?)</p>', s, re.S)
    spec = {}
    for k, v in re.findall(r'technical-property__title">(.*?)</h4>\s*<p class="technical-property__description">(.*?)</p>', s, re.S):
        if txt(k):
            spec[txt(k)] = cell(v)
    about = re.search(r'id="product-about".*?accordion__content">(.*?)</details>', s, re.S)
    if sku:
        spec['SKU'] = txt(sku.group(1))
    put = spec.get('Poids de la pelote') or ''
    comp = spec.get('Composition') or ''
    desc = txt(h.get('description') or '')
    NUM = r'(?<![\d.,])(\d+(?:[.,]\d+)?)'
    nomm = lambda t: re.sub(r'\d+(?:[.,]\d+)?\s*(?:(?:-|à|–|to)\s*\d+(?:[.,]\d+)?\s*)?mm', ' ', t)
    src_gm = put if re.search(NUM + r'\s*g(?:r|rammes?)?(?![a-z])', put) else desc
    g = one(NUM + r'\s*g(?:r|rammes?)?(?![a-z])', src_gm)
    m = one(NUM + r'\s*m(?:[èe]tres?)?(?![a-zé])', nomm(src_gm))
    g = g if g is not None and 5 <= g <= 1000 else None
    m = m if m is not None and 5 <= m <= 3000 else None
    putups = sorted({'%s g / %s m' % (a_, b_) for a_, b_ in re.findall(NUM + r'\s*g(?:r|rammes?)?\s*(?:/|-|et|,)?\s*' + NUM + r'\s*m(?![a-zé])', nomm(put + ' ; ' + desc))})
    multi = len(putups) > 1 or (g is None) != (m is None) and len(putups) > 0
    if len(putups) > 1:
        g = m = None
    fib = {}
    for pc, n in re.findall(r'(\d+(?:[.,]\d+)?)\s*%\s*(?:de\s+|d\')?([A-Za-zéèêàïîôûç][A-Za-zéèêàïîôûç \-]*?)(?=\s*(?:[,;/.|&()]|\bet\b|\d|$))', comp):
        n = n.strip(' -')
        if n and n not in fib:
            fib[n] = float(pc.replace(',', '.')) if re.search('[.,]', pc) else int(pc)
    if not fib or abs(sum(fib.values()) - 100) > 1 or len(re.findall(r'\d\s*%', comp)) != len(fib):
        if fib:
            multi = True
        fib = {}
    kn = re.search(r'aiguilles?[^|]*?(\d+(?:[.,]\d+)?(?:\s*(?:-|à|–)\s*\d+(?:[.,]\d+)?)?\s*mm)', src_gm + ' ' + desc, re.I)
    cr = re.search(r'crochets?[^|]*?(\d+(?:[.,]\d+)?(?:\s*(?:-|à|–)\s*\d+(?:[.,]\d+)?)?\s*mm)', src_gm + ' ' + desc, re.I)
    gauge = re.search(r'[ÉEée]chantillon[^.]*?\d+\s*mailles?[^.|]*', desc + ' | ' + put)
    origin = re.search(r'(?:fabriqu[ée]e?s?|produite?s?|filée?s?)\s+(?:en|au|aux)\s+([A-ZÉ][\wéèô\-]+)', desc + ' ' + txt(about.group(1) if about else ''))
    imgs = []
    mi = re.search(r'data-images="([^"]*)"', s)
    if mi:
        try:
            imgs = json.loads(html.unescape(mi.group(1)))
        except Exception:
            imgs = []
    src = lambda i: (i.get('srcset') or {}).get('768w') or (i.get('srcset') or {}).get('512w') or next(iter((i.get('srcset') or {}).values()), None)
    main = next((src(i) for i in imgs if i.get('type') != 'skein'), None) or next((src(i) for i in imgs), None)
    colors, seen = [], {}
    for i in imgs:
        a = re.search(r'for\s+(\S+)\s*$', i.get('alt') or '')
        if i.get('type') != 'skein' or not a:
            continue
        code = a.group(1)
        if i.get('variantId') in seen:
            continue
        seen[i.get('variantId')] = 1
        no = re.split(r'[_]', code)[-1] if '_' in code else code.split('-')[-1]
        colors.append({'no': no, 'name': None, 'sku': code, 'img': src(i), 'img_file': None})
    have = {c['sku'] for c in colors}
    nos = {c['no'] for c in colors}
    for code in h.get('sku') or []:          # 사진 없는 색(번호만). 같은 번호의 다른 포장(…S-번호)은 다시 넣지 않는다
        no = code.split('_')[-1] if '_' in code else code.split('-')[-1]
        if code not in have and re.search(r'_\w+$|S-\w+$', code) and no not in nos:
            nos.add(no)
            colors.append({'no': no, 'name': None, 'sku': code, 'img': None, 'img_file': None})
    y = {
        'country': 'FR', 'brand': BRAND, 'slug': slug, 'name': name, 'source_url': u,
        'lead': txt(lead.group(1))[:300] if lead else desc.split('. ')[0][:300], 'desc': desc[:700],
        'spec_raw': spec,
        'ball_g': g, 'ball_m': m,
        'fibers': fib, 'fibers_raw': comp or None,
        'needle_knit': kn.group(1) if kn and not multi else None, 'needle_crochet': cr.group(1) if cr and not multi else None,
        'putups_raw': putups,
        'gauge': gauge.group(0).strip() if gauge else None,
        'weight_class_raw': h.get('shopYarnByWeight'),
        'price_raw': None, 'origin_raw': origin.group(0) if origin else None, 'discontinued': False,
        'subtitle': txt(sub.group(1)) if sub else None,
        'fiber_group_raw': h.get('shopYarnByFibre'), 'collection_raw': h.get('shopYarnByCollection'),
        'multi_line_page': multi,
        'img_main': main, 'img_main_file': None, 'colors': colors,
    }
    return y, None


def main():
    d = out_dir(KEY)
    notes, out = [], []
    try:
        lst = listing()
        print(BRAND, 'list', len(lst), flush=True)
        for i, h in enumerate(lst):
            y, why = parse(h)
            if not y:
                notes.append('skipped %s (%s)' % (h['slug'], why)); continue
            sl = y['slug']
            y['img_main_file'], _ = save_jpg(y['img_main'], d, '%s_main.jpg' % sl)
            used = set()
            for c in y['colors']:
                fn = color_file(sl, c['sku'] if sum(1 for x in y['colors'] if x['no'] == c['no']) > 1 else c['no'], '', used)
                if c['img']:
                    c['img_file'], _ = save_jpg(c['img'], d, fn)
            out.append(y)
            write(d, out)
            print('  %d/%d %s | %s g %s m | %d colours (%d img)%s' % (i + 1, len(lst), y['name'], y['ball_g'], y['ball_m'], len(y['colors']),
                  sum(1 for c in y['colors'] if c['img_file']), ' | multi' if y['multi_line_page'] else ''), flush=True)
    except Blocked as e:
        notes.append('STOPPED (blocked): %s' % e)
    write(d, out)
    notes.append('colour names not read (only served by /FR/fr/api/quilt/…; robots.txt disallows /api/)')
    summary(KEY, d, out, notes)


if __name__ == '__main__':
    main()
