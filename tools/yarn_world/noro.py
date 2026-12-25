# -*- coding: utf-8 -*-
"""일본 野呂英作(NORO) 공식 사이트의 털실 규격·사진 수집.
   목록·규격·색 번호·색 견본표 = 공식 온라인숍 shop.eisakunoro.com 의 '毛糸' 묶음,
   영문 이름·컬렉션 쪽 규격 = eisakunoro.com/collections.
   색마다의 사진은 사이트에 없고 색 견본표 한 장만 있다 → img_colors.
   결과: resources/yarn_world/jp/noro/yarns.json + img/ (저장소에 올리지 않음)
   실행: python tools/yarn_world/noro.py"""
import re, html, json, os, sys, io
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import get, txt, nk, fibers, num_g, num_m, ext_of, save_img, ROOT, Blocked

SHOP = 'https://shop.eisakunoro.com'
LIST = SHOP + '/products/list?category_id=75'      # 毛糸
COLL = 'https://eisakunoro.com/collections'
# 색 견본표가 몇 번째 사진인지(1부터, 여러 장이면 모두) — [] = 견본표 없음. 여기 없는 새 상품만 자동 판별
CHART = {'575': [3], '354': [3], '576': [4], '358': [2], '435': [3], '925': [4], '924': [3], '820': [4], '926': [2],
         '774': [4], '928': [2], '834': [], '929': [3, 4], '927': [4, 5], '887': [2], '760': [3], '721': [2], '907': [3],
         '902': [3], '759': [5], '851': [4], '574': [2], '830': [4]}   # 2026-12-25 눈으로 확인(번호가 적힌 견본표·타래 사진)


def key(s):
    s = nk(s).lower()
    s = re.sub(r'new|\d+\s*g\s*玉.*$', '', s)
    return re.sub(r'[\s\-ー―‐－]+', '', s)


def collections():
    out = {}
    s = get(COLL)
    for u, en, ja in re.findall(r'<a href="([^"]+)" class="collection-card__link">.*?collection-card__title">(.*?)</h4>\s*<p class="collection-card__sub-title">(.*?)</p>', s, re.S):
        p = get(u); spec = {}
        for li in re.findall(r'<li>(.*?)</li>', (re.search(r'<ul class="wp-block-list">(.*?)</ul>', p, re.S) or ['', ''])[1], re.S):
            m = re.match(r'(.+?)[：:]\s*(.+)', txt(li))
            if m: spec[re.sub(r'\s+', '', m.group(1))] = m.group(2).strip()
        out[key(txt(ja))] = {'name_en': txt(en), 'collection_url': u, 'collection_name': txt(ja), 'spec': spec}
    return out


def white_ratio(b):
    """색 견본표는 순백 바탕, 상품 사진은 옅은 회색 바탕 — 순백 화소 비율로 가린다."""
    try:
        from PIL import Image
        im = Image.open(io.BytesIO(b)).convert('RGB'); im.thumbnail((200, 200))
        w, h = im.size; px = im.load()
        return sum(1 for x in range(w) for y in range(h) if min(px[x, y]) >= 250) / float(w * h)
    except Exception:
        return 0.0


def parse(pid, coll):
    u = '%s/products/detail/%s' % (SHOP, pid)
    s = get(u)
    nm = re.search(r'id="detail_description_box__name"[^>]*>(.*?)</h3>', s, re.S)
    if not nm: return None, None
    raw = txt(nm.group(1))
    name = re.sub(r'^new\s+', '', raw, flags=re.I)
    name = re.sub(r'\s*\d+\s*[gｇ]\s*玉.*$', '', name).strip()
    dm = re.search(r'class="item_comment">(.*?)</p>', s, re.S)
    lines = [txt(x) for x in re.split(r'<br\s*/?>', dm.group(1))] if dm else []
    spec, para = {}, []
    for ln in lines:
        m = re.match(r'((?:[^：:＊※・\s]\s*){1,8})[：:]\s*(.+)$', ln)
        if m: spec.setdefault(re.sub(r'\s+', '', m.group(1)), m.group(2).strip())
        elif ln and not spec and len(para) < 6 and key(ln) != key(name) and not re.match(r'[＊※*]', ln): para.append(ln)
    c = coll.get(key(name)) or {}
    cs = c.get('spec', {})
    g = num_g(spec.get('形状', '')) or num_g(cs.get('形状', ''))
    m_ = num_m(spec.get('糸長', '')) or num_m(cs.get('糸長', ''))
    fib = spec.get('品質') or cs.get('品質')
    price = re.search(r'class="price02_default">(.*?)</span>', s, re.S)
    sel = re.search(r'<select\s+id="classcategory_id1"[^>]*>(.*?)</select>', s, re.S)
    cols = []
    if sel:
        for v, t in re.findall(r'<option value="(\d+)">([^<]*)', sel.group(1)):
            t = html.unescape(t).strip()
            cols.append({'no': re.sub(r'^col\.?\s*', '', t, flags=re.I), 'name': None, 'img': None, 'img_file': None})
    slides = [SHOP + x for x in re.findall(r'id="detail_image_box__item--\d+"><img src="([^"]+)"', s)]
    desc = para
    y = {
        'country': 'JP', 'brand': '野呂英作', 'slug': 'p' + pid, 'name': name, 'name_raw': raw,
        'name_en': c.get('name_en'), 'source_url': u, 'collection_url': c.get('collection_url'),
        'lead': desc[0] if desc else '', 'desc': ' '.join(desc),
        'spec_raw': spec, 'spec_raw_collection': cs or None,
        'ball_g': g, 'ball_m': m_,
        'fibers': fibers(fib), 'fibers_raw': fib,
        'needle_knit': spec.get('棒針') or cs.get('棒針'), 'needle_crochet': spec.get('かぎ針') or cs.get('かぎ針'),
        'gauge': spec.get('標準ゲージ') or cs.get('標準ゲージ'),
        'price_raw': (txt(price.group(1)) + ' 税込') if price else cs.get('本体価格'),
        'img_main': slides[0] if slides else None, 'colors': cols,
    }
    return y, slides


def main():
    d = os.path.join(ROOT, 'noro'); os.makedirs(os.path.join(d, 'img'), exist_ok=True)
    try:
        coll = collections()
        print('collections', len(coll), flush=True)
        ids, page = [], 1
        while page <= 10:
            s = get('%s&pageno=%d' % (LIST, page))
            got = [x for x in re.findall(r'id="result_list__item--(\d+)"', s) if x not in ids]
            if not got: break
            ids += got; page += 1
        print('shop list', len(ids), flush=True)
        out = []
        for pid in ids:
            y, slides = parse(pid, coll)
            if not y: print('  skip', pid); continue
            if re.search(r'キット|セット|福袋', y['name_raw']): print('  skip kit', y['name_raw']); continue
            sl = y['slug']
            if y['img_main']:
                y['img_main_file'] = save_img(y['img_main'], d, '%s_main%s' % (sl, ext_of(y['img_main'])))
            # 색 견본표 찾기: 적어 둔 번호가 있으면 그것, 없으면 앞 6장 중 순백 바탕이 가장 넓은 것
            idx = CHART.get(pid)
            if idx is None:
                best = (0.0, None)
                for k, im in enumerate(slides[:12]):
                    bb = get(im, True)
                    r = white_ratio(bb) if bb else 0
                    if r > best[0]: best = (r, k)
                idx = [best[1] + 1] if best[0] >= 0.20 else []
                y['img_colors_auto'] = round(best[0], 2)
                print('  !! 새 상품 — 견본표 자동 판별(눈으로 확인해 CHART 에 적을 것):', pid, idx, flush=True)
            idx = [k for k in idx if k <= len(slides)]
            y['img_colors'] = slides[idx[0] - 1] if idx else None
            y['img_colors_file'] = save_img(y['img_colors'], d, '%s_colors%s' % (sl, ext_of(y['img_colors']))) if idx else None
            y['img_colors_more'] = [{'img': slides[k - 1], 'img_file': save_img(slides[k - 1], d, '%s_colors%d%s' % (sl, n + 2, ext_of(slides[k - 1])))} for n, k in enumerate(idx[1:])]
            out.append(y)
            print('  ', pid, y['name'], y['name_en'], y['ball_g'], y['ball_m'], len(y['colors']), 'chart#', idx, flush=True)
    except Blocked as e:
        print('BLOCKED', e); return
    json.dump(out, open(os.path.join(d, 'yarns.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('saved', len(out), 'g+m', sum(1 for y in out if y['ball_g'] and y['ball_m']),
          'fibers', sum(1 for y in out if y['fibers']), 'chart', sum(1 for y in out if y.get('img_colors_file')), flush=True)


if __name__ == '__main__': main()
