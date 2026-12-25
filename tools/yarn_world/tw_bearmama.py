# -*- coding: utf-8 -*-
"""대만 小熊媽媽 Bear Mama(타이베이 수예 재료점, 자사몰 bearmama.com.tw · Cyberbiz)의 실.
   목록·상품은 사이트가 내주는 공개 JSON(/collections/<이름>.json · /products/<이름>.json)을 읽는다.
   결과: resources/yarn_world/tw/bearmama/yarns.json + img/
   실행: python tools/yarn_world/tw_bearmama.py"""
import re, html, sys, os, json, urllib.parse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _tw import *

KEY = 'bearmama'
BASE = 'https://www.bearmama.com.tw'
SHOP = '小熊媽媽 Bear Mama'
COLLS = ['毛線-秋冬', '毛線-春夏', '毛線-紙線', '毛線-麻線']
SKIP = ('材料包', '工具', '書', '鉤針組', '棒針', '輪針', '福袋', '組合包')
# 이름에 적혀 있는 제조사 표기(적힌 것만 브랜드로 옮긴다)
KNOWN = ['DARUMA', 'PUPPY', 'ADRIAFIL', 'YarnArt', 'Austermann', 'mondial', 'Hamanaka', 'LANG', 'Katia', 'THE SAVILE', 'DMC', 'Alize', 'Schachenmayr', 'Olympus', 'Lana Grossa', 'Rowan']
EXTRA = 5          # 대표 사진 말고 더 받아 두는 상품 사진 수(색 견본 그림이 여기에 섞여 있음)


def jget(u):
    s = get(u)
    try:
        return json.loads(s)
    except Exception:
        return None


def brief_spec(h):
    """상품 소개의 'X：Y' 줄들."""
    spec = {}
    h = re.sub(r'<br\s*/?>|</li>|</p>', '\n', h or '')
    for ln in html.unescape(re.sub(r'<[^>]+>', '', h)).replace('\xa0', ' ').split('\n'):
        ln = re.sub(r'\s+', ' ', ln).strip()
        m = re.match(r'^([^：:]{1,10})[：:]\s*(.+)$', ln)
        if m and not ln.startswith(('►', '【', 'http')) and 'http' not in m.group(1):
            k = m.group(1).strip()
            if k not in spec: spec[k] = m.group(2).strip()
    return spec


def main():
    d = out_dir(KEY)
    done = load_done(d)
    out, seen = [], set()
    try:
        sm = get(BASE + '/sitemap.xml')
        cand = []
        for loc in re.findall(r'<loc>([^<]+/products/[^<]+)</loc>', sm):
            h = urllib.parse.unquote(loc.split('/products/')[-1])
            if re.search(r'毛線|夏紗|紙線|麻線|花線|素紗', h) and h not in cand: cand.append(h)
        print('sitemap candidates', len(cand), flush=True)
        groups = []
        for coll in COLLS:
            L = jget('%s/collections/%s.json' % (BASE, urllib.parse.quote(coll))) or []
            groups.append((coll, [{'url': urllib.parse.unquote(x['url']), 'title': x.get('title')} for x in L if x.get('url')], False))
        groups.append(('sitemap', [{'url': '/products/' + h, 'title': h} for h in cand], True))
        for coll, items, strict in groups:
            print(coll, len(items), flush=True)
            for it in items:
                handle = it['url'].split('/products/')[-1]
                if handle in seen: continue
                seen.add(handle)
                if any(x in (it.get('title') or '') for x in SKIP): continue
                p = jget('%s/products/%s.json' % (BASE, urllib.parse.quote(handle)))
                if not p: print('  skip', handle); continue
                title = (p.get('title') or '').strip()
                if any(x in title for x in SKIP): continue
                slug = 'bm%s' % p['id']
                if slug in done:
                    out.append(done[slug]); continue
                sup = re.match(r'^[(（]([^)）\]]{1,4})[\])）]+\s*', title)        # 맨 앞 괄호 = 가게의 공급처 표시
                name = title[sup.end():] if sup else title
                y = base_record(None, slug, name, BASE + '/products/' + urllib.parse.quote(handle), shop=SHOP, imported=None)
                for b in KNOWN:
                    if b.lower() in name.lower(): y['brand'] = b; y['imported'] = True; break
                y['title_raw'] = title; y['supplier_mark_raw'] = sup.group(1) if sup else None
                y['category_raw'] = coll if not strict else None; y['tags_raw'] = p.get('tags')
                spec = brief_spec(p.get('brief'))
                if strict and not ('毛線' in (p.get('tags') or '') and spec.get('材質') and re.search(r'\d\s*(?:g|克)', spec.get('數量', '') + spec.get('尺寸', ''), re.I)):
                    continue
                y['spec_raw'] = spec
                qty = spec.get('數量') or spec.get('重量') or ''
                size = spec.get('尺寸') or spec.get('長度') or spec.get('規格') or ''
                if len(re.findall(r'\d\s*(?:g|克|公克)', qty, re.I)) == 1: y['ball_g'] = num_g(qty)
                elif not re.search(r'\d\s*(?:g|克)', qty, re.I) and len(re.findall(r'\d\s*(?:g|克|公克)', size, re.I)) == 1: y['ball_g'] = num_g(size)
                msrc = re.sub(r'[(（][^)）]*[)）]', '', size)          # '(M=1米，1米=100公分)' 같은 풀이 괄호는 뺀다
                if len(re.findall(r'\d\s*(?:m|公尺|米)(?![a-z])', msrc, re.I)) == 1: y['ball_m'] = num_m(msrc)
                fr = spec.get('材質') or spec.get('成份') or spec.get('成分')
                y['fibers_raw'] = fr; y['fibers'] = fibers(fr or '')
                tool = spec.get('適用工具尺寸') or spec.get('適用工具') or spec.get('適用針號') or ''
                mk = re.search(r'棒針[^；;，,、。]*', tool); mc = re.search(r'[勾鉤鈎]針[^；;，,、。]*', tool)
                y['needle_knit'] = mk.group(0).strip() if mk else None
                y['needle_crochet'] = mc.group(0).strip() if mc else None
                y['needle_raw'] = tool or None
                y['weight_class_raw'] = (re.search(r'約?\s*[\d.]+\s*mm', size) or [None])[0]
                y['origin_raw'] = spec.get('產地')
                if y['origin_raw']: y['imported'] = '台灣' not in y['origin_raw']
                y['price_raw'] = 'NT$%s' % int(p['price']) if p.get('price') else None
                photos = [fix_url(x.get('grande') or x.get('large') or x.get('original'), BASE) for x in (p.get('photo_urls') or [])]
                photos = [x for x in photos if x]
                y['img_main'] = photos[0] if photos else None
                if y['img_main']: y['img_main_file'], _ = save_jpg(y['img_main'], d, slug + '_main.jpg')
                y['imgs'] = photos[1:1 + EXTRA]; y['imgs_files'] = []
                for i, u in enumerate(y['imgs']):
                    f, _ = save_jpg(u, d, '%s_p%d.jpg' % (slug, i + 2))
                    y['imgs_files'].append(f)
                used = set()
                opt = (p.get('options') or [''])[0]
                y['color_option_raw'] = opt
                for v in p.get('variants') or []:
                    nm = (v.get('option1') or v.get('title') or '').strip()
                    if not nm or nm in ('Default Title', '預設'): continue
                    m = re.match(r'^#?\s*([0-9A-Za-z\-]+)[\s._、\-]*(.*)$', nm) if re.match(r'^#?\s*[0-9A-Za-z]{1,6}\b', nm) else None
                    no, cname = (m.group(1), m.group(2).strip() or None) if m else (None, nm)
                    c = {'no': no, 'name': cname, 'name_raw': nm, 'img': None, 'img_file': None}
                    vp = v.get('photos') or []
                    if vp:
                        ph = vp[0].get('photo', vp[0]) if isinstance(vp[0], dict) else {}
                        uid = ph.get('product_image_uid')
                        # 색별 사진이 달려 있으면(일부 상품만) 그것을 받는다
                        for x in (p.get('photo_urls') or []):
                            pass
                        c['img_uid'] = uid
                    y['colors'].append(c)
                out.append(y)
                if len(out) % 10 == 0:
                    print('  ', len(out), name, y['ball_g'], y['ball_m'], len(y['colors']), flush=True); write(d, out)
            write(d, out)
    except Blocked as e:
        print('BLOCKED', e)
    write(d, out)
    summary(KEY, d, out, ['색은 옵션 번호·이름뿐(색별 사진 없음) — 색 견본은 상품 사진(imgs_files)에 섞여 있음', '제조사 표기 없음: brand=None, 제목 앞 괄호(공급처 표시)는 supplier_mark_raw'])


if __name__ == '__main__':
    main()
