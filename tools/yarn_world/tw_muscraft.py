# -*- coding: utf-8 -*-
"""대만 毛線球牧場 MU/s craft(muscraft.tw) 자사몰의 실 — 사이트 화면이 쓰는 공개 목록(JSON)을 읽는다.
   결과: resources/yarn_world/tw/muscraft/yarns.json + img/
   실행: python tools/yarn_world/tw_muscraft.py"""
import re, html, sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _tw import *

KEY = 'muscraft'
BASE = 'https://www.muscraft.tw'
HOUSE = '毛線球牧場 MU/s craft'
SKIP = ('塑形線', '熱固定', '作品集', '材料包')
# 사이트의 공급처 표시(vendor) → 수입 여부. 브랜드 이름은 상품 이름에 적힌 것만 쓴다.
BRAND_HINT = [('Katia', 'Katia'), ('Paume', 'Hamanaka'), ('Hamanaka', 'Hamanaka'), ('DARUMA', 'DARUMA')]


def api(path):
    s = get(BASE + path)
    try:
        return json.loads(s)
    except Exception:
        return {}


def lines_of(h):
    t = re.sub(r'<br\s*/?>|</p>|</div>', '\n', h or '')
    t = html.unescape(re.sub(r'<[^>]+>', '', t)).replace('\xa0', ' ')
    return [re.sub(r'\s+', ' ', x).strip() for x in t.split('\n')]


def spec_from(h):
    """본문에서 '成分｜100% 純棉' 꼴의 줄만. 값이 다음 줄로 이어지면(｜ 없는 줄) 붙인다 — 빈 줄에서 끊음."""
    spec, last = {}, None
    for ln in lines_of(h):
        # 한 줄에 여러 칸이 붙어 있는 경우(成分｜…產地｜…長度｜…)
        parts = re.split(r'(成分|材質|產地|重量|長度|線型|粗細|針號|密度|洗滌|規格|線長)\s*[｜|]', ln)
        if len(parts) > 1:
            for k, v in zip(parts[1::2], parts[2::2]):
                spec[k] = re.sub(r'\s+', ' ', v).strip(' -')
                last = k
        elif not ln or ln.startswith(('-', '/', '（', '(')):
            last = None
        elif last and len(ln) < 40:
            spec[last] = (spec[last] + ' ' + ln).strip()
    return spec


def main():
    d = out_dir(KEY)
    idx = api('/api/web/product/product/for_index?_method=GET&product_keywords=')
    try:
        L = json.loads(idx['msg']['original']['lists'])
    except Exception:
        print('list failed'); return
    out = []
    try:
        for p in L:
            kw = p.get('product_keywords') or ''
            name = (p.get('product_name') or '').strip()
            if p.get('product_comb_tag') != '1' or '精選線材' not in kw or any(x in name for x in SKIP):
                continue
            pid = p['product_id']
            vendor = p.get('vendor_id_dsp') or ''
            brand, imported = HOUSE, False
            for k, b in BRAND_HINT:
                if k.lower() in name.lower():
                    brand, imported = b, True
            y = base_record(brand, 'mu' + pid, name, '%s/product/product/show/%s' % (BASE, pid),
                            shop=HOUSE if imported else None, imported=imported)
            spec = spec_from(p.get('product_content_1'))
            if p.get('product_content_2'): spec['材質(標籤)'] = txt(p['product_content_2'])
            if p.get('product_content_3'): spec['標籤'] = txt(p['product_content_3'])
            if p.get('product_search_keywords'): spec['搜尋關鍵字'] = p['product_search_keywords']
            if vendor: spec['vendor'] = vendor
            y['supplier_raw'] = vendor or None          # 가게가 붙인 공급처 표시(HHC = 자사, JP_hamanaka 등)
            if 'hamanaka' in vendor.lower() and not imported:
                y['imported'] = True; y['shop'] = HOUSE
            y['spec_raw'] = spec
            tag = spec.get('標籤', '')
            wsrc = spec.get('重量') or tag
            lsrc = spec.get('長度') or spec.get('線長') or tag
            # 표기가 여러 벌(예: 50g / 100g)이면 읽지 않는다
            y['ball_g'] = num_g(wsrc) if len(re.findall(r'\d\s*(?:g|克)', wsrc, re.I)) == 1 else None
            y['ball_m'] = num_m(lsrc) if len(re.findall(r'\d\s*(?:m|公尺)(?![a-z])', lsrc, re.I)) == 1 else None
            fr = spec.get('成分') or spec.get('材質') or spec.get('材質(標籤)')
            y['fibers_raw'] = fr; y['fibers'] = fibers(fr or '')
            nd = spec.get('針號') or ''
            mk = re.search(r'棒針\s*[\d.~～\-– ]+\s*mm[^／/鉤]*', nd); mc = re.search(r'鉤針\s*[\d.~～\-– ]+\s*mm', nd)
            y['needle_knit'] = mk.group(0).strip() if mk else None
            y['needle_crochet'] = mc.group(0).strip() if mc else None
            y['needle_raw'] = nd or None
            y['gauge'] = spec.get('密度')
            y['weight_class_raw'] = spec.get('粗細')
            y['origin_raw'] = spec.get('產地')
            if y['origin_raw'] and '台灣' not in y['origin_raw'] and not imported:
                y['imported'] = True; y['shop'] = HOUSE          # 자사 이름으로 파는 수입 실
            y['price_raw'] = 'NT$%s' % p['product_real_price'] if p.get('product_real_price') else None
            y['lead'] = txt((p.get('product_content_6') or '').replace('\r\n', ' ')) or None
            y['img_main'] = (p.get('product_image4index_dsp') or '').replace('muscraft.tw//', 'muscraft.tw/') or None
            if y['img_main']:
                y['img_main_file'], _ = save_jpg(y['img_main'], d, y['slug'] + '_main.jpg')
            # 색(품목) — 한 번에 100개씩
            used, page = set(), 1
            while page:
                it = api('/api/web/product/product_item/%s?_method=GET&page=%d' % (pid, page))
                try:
                    o = json.loads(it['msg']['original']['lists'])
                except Exception:
                    break
                for i in o.get('data', []):
                    if i.get('item_delete') != '0': continue
                    nm = (i.get('item_name') or '').strip()
                    m = re.match(r'^#?\s*([0-9A-Za-z\-]+)[\s._、]*(.*)$', nm) if re.match(r'^#?\s*\d', nm) else None
                    no, cname = (m.group(1), m.group(2).strip()) if m else (None, nm)
                    img = (i.get('item_image_gen_dsp') or '').replace('muscraft.tw//', 'muscraft.tw/') or None
                    c = {'no': no, 'name': cname or nm, 'name_raw': nm, 'img': img, 'img_file': None}
                    if img and i.get('item_image'):
                        c['img_file'], _ = save_jpg(img, d, color_file(y['slug'], no, cname or nm, used))
                    else:
                        c['img'] = None
                    y['colors'].append(c)
                page = page + 1 if o.get('next_page_url') else 0
            out.append(y)
            print(' ', pid, name, y['ball_g'], y['ball_m'], len(y['colors']), flush=True)
            write(d, out)
    except Blocked as e:
        print('BLOCKED', e)
    write(d, out)
    summary(KEY, d, out)


if __name__ == '__main__':
    main()
