# -*- coding: utf-8 -*-
"""대만 智廣實業(Excelcraft · SO EASY手藝世界) 공식 사이트의 실 — 자사(蘇菲亞·EXCEL·MIT羊媽媽) + 수입(LANG·ROWAN·DIA 등).
   결과: resources/yarn_world/tw/excelcraft/yarns.json + img/
   실행: python tools/yarn_world/tw_excelcraft.py"""
import re, html, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _tw import *

KEY = 'excelcraft'
BASE = 'https://www.excelcraft.com.tw'
SHOP = '智廣實業 Excelcraft'
# (카테고리 id, 사이트에 적힌 카테고리 이름, 브랜드, 수입 여부)
CATS = [
    ('62ceeec8', '蘇菲亞毛線', '蘇菲亞', False), ('507a6fff', '蘇菲亞夏紗', '蘇菲亞', False),
    ('807e8c9c', 'MIT羊媽媽', '羊媽媽', False),
    ('43d0847a', 'EXCEL優質夏紗', 'EXCEL', False), ('1fb082ba', '手鉤紗 EXCEL', 'EXCEL', False),
    ('fb99301d', '瑞士LANG毛線', 'LANG', True), ('3c4c0559', '瑞士進口LANG夏紗', 'LANG', True),
    ('158dafd9', '瑞士WoolAddicts毛線', 'WoolAddicts', True),
    ('5172b7ce', '義大利新雅毛線', '新雅', True), ('94cc7da8', '義大利進口新雅夏紗', '新雅', True),
    ('ed134453', '義大利蝴蝶牌毛線', '蝴蝶牌', True),
    ('802308da', '日本鑽石DIA毛線', '鑽石DIA', True), ('0910eee5', '日本進口鑽石DIA夏紗', '鑽石DIA', True),
    ('af606d16', '義大利法爾拉毛線', '法爾拉', True), ('e9f134b0', '義大利白貓毛線', '白貓', True),
    ('3911031c', '義大利KID毛線', 'KID', True), ('b33ac39f', '義大利進口KID夏紗', 'KID', True),
    ('d6522b3e', '法國進口DMC毛線', 'DMC', True), ('93f34399', '法國進口DMC夏紗', 'DMC', True),
    ('b3b68511', '法國飛爾達毛線', '飛爾達', True),
    ('ee41cfe6', '英國ROWAN毛線', 'ROWAN', True), ('bfa27557', '英國名牌ROWAN夏紗', 'ROWAN', True),
    ('1d3e8fd2', '德國ON linie毛線', 'ON line', True), ('5029cfa7', '德國MEZ毛線', 'MEZ', True),
    ('cf74de23', '手鉤紗 日本進口', None, True),
    ('9fd324b4', 'SALE特價毛線', None, None), ('750b2293', 'SALE特價夏紗', None, None),
]


def norm_key(k):
    return re.sub(r'[\s\u3000]+', '', k)


def parse(pid, cat, brand, imported):
    u = '%s/products/%s.php' % (BASE, pid)
    s = get(u)
    if '產品編號' not in s:
        return None
    m = re.search(r'產品編號.*?</div>', s, re.S)
    lines = [txt(x) for x in re.split(r'<br\s*/?>', re.sub(r'<!--.*?-->', '', m.group(0), flags=re.S))]
    spec, last = {}, None
    for ln in lines:
        if not ln: continue
        km = re.match(r'^([^:：]{1,12}?)\s*[:：]\s*(.*)$', ln)
        if km and not re.match(r'^\d', ln):
            last = norm_key(km.group(1)); spec[last] = km.group(2).strip()
        elif last:
            spec[last] = (spec[last] + ' / ' + ln).strip(' /')
    code, zh, en = spec.get('產品編號', ''), spec.get('中文名稱', ''), spec.get('英名名稱', '')
    y = base_record(brand, pid, zh or en or code, u, shop=SHOP, imported=imported)
    y['name_en'] = en or None; y['code'] = code or None; y['category_raw'] = cat
    icons = [t for t in re.findall(r'thumb_[^"]+"[^>]*title="([^"]*)"', s) if t.strip()]
    if icons: spec['圖示'] = ' | '.join(icons)
    y['spec_raw'] = spec
    y['ball_g'] = num_g(spec.get('重量', '')); y['ball_m'] = num_m(spec.get('長度', ''))
    fr = spec.get('成份') or spec.get('成分')
    y['fibers_raw'] = fr; y['fibers'] = fibers((fr or '').replace(' / ', ', '))
    y['needle_knit'] = spec.get('棒針'); y['needle_crochet'] = spec.get('鉤針') or spec.get('鈎針')
    g = [t for t in icons if re.search(r'\d+\s*M\s*[Xx×]\s*\d+\s*R', t)]
    y['gauge'] = g[0] if g else None
    y['color_count_raw'] = spec.get('顏色')
    y['origin_raw'] = spec.get('產地')
    mi = re.search(r'name="main_image" src="([^"]+)"', s)
    y['img_main'] = fix_url(mi.group(1), BASE) if mi else None
    desc = re.search(r'<div class="product_detail_text1">(.*?)</div>\s*<div style="width: 100%; text-align: left; border', s, re.S)
    y['desc'] = (txt(desc.group(1)) or None) if desc else None
    ci = s.find('色樣參考')
    cj = s.find('編織作品參考', ci)
    y['img_colors_all'] = [fix_url(x, BASE) for x in re.findall(r'<img src="([^"]+)"', s[ci:cj])] if ci > 0 else []
    y['img_colors'] = y['img_colors_all'][0] if y['img_colors_all'] else None
    return y


def main():
    d = out_dir(KEY)
    done = load_done(d)
    out, seen = [], set()
    try:
        for cid, cat, brand, imp in CATS:
            s = get('%s/cat/%s.php' % (BASE, cid))
            body = s[s.find('products_category_div'):] if 'products_category_div' in s else ''
            ids = []
            for p in re.findall(r'/products/([0-9a-f_]+)\.php', body):
                if p not in ids: ids.append(p)
            print(cat, len(ids), flush=True)
            for pid in ids:
                if pid in seen: continue
                seen.add(pid)
                y = done.get(pid) or parse(pid, cat, brand, imp)
                if not y: print('  skip', pid); continue
                if re.search(r'針|切斷手鉤紗|工具|組$', y['name']): continue      # 실이 아닌 것
                if not brand and y['brand'] in (None, cat): y['brand'] = None       # SALE 묶음은 브랜드 표기 없음
                y['fibers'] = fibers((y.get('fibers_raw') or '').replace(' / ', ', '))
                if y['img_main'] and not y.get('img_main_file'):
                    y['img_main_file'], _ = save_jpg(y['img_main'], d, pid + '_main.jpg')
                files = []
                for i, cu in enumerate(y.get('img_colors_all') or []):
                    f, _ = save_jpg(cu, d, '%s_colors%s.jpg' % (pid, '' if i == 0 else str(i + 1)))
                    files.append(f)
                y['img_colors_file'] = files[0] if files else None
                y['img_colors_files'] = files
                out.append(y)
            write(d, out)
    except Blocked as e:
        print('BLOCKED', e); write(d, out)
    write(d, out)
    summary(KEY, d, out, ['색은 색 견본 그림 한 장(img_colors)뿐 — 색별 사진·색 이름 목록이 사이트에 없음'])


if __name__ == '__main__':
    main()
