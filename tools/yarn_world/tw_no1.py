# -*- coding: utf-8 -*-
"""대만 第一手編物(no1-handknitting.com.tw) 자사몰의 실 — Hamanaka·Rich More(수입) + Sea Queen·Home Made 등.
   규격 표 + 색별 견본 사진이 있다.
   결과: resources/yarn_world/tw/no1/yarns.json + img/
   실행: python tools/yarn_world/tw_no1.py"""
import re, html, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _tw import *

KEY = 'no1'
BASE = 'https://www.no1-handknitting.com.tw'
SHOP = '第一手編物'
# (c_sn, 사이트 카테고리 이름, 브랜드, 수입 여부) — 브랜드가 카테고리 이름에 없는 곳은 None
CATS = [
    (21, 'Hamanaka 秋冬毛線', 'Hamanaka', True), (18, 'Hamanaka 春夏紗', 'Hamanaka', True),
    (17, 'Rich More 秋冬毛線', 'Rich More', True), (16, 'Rich More 春夏紗', 'Rich More', True),
    (20, 'Sea Queen 春夏紗', 'Sea Queen', None), (27, 'Home Made 秋冬毛線', 'Home Made', None),
    (23, '紙線˙手藝線˙紙藤', None, None), (101, '抗菌防臭線・手藝線', None, None), (44, '玩偶˙洗碗刷用線材', None, None),
    (99, '手染線材、用品', None, None),
    (58, '特價春夏紗', None, None), (59, '秋冬特價毛線', None, None), (40, '特價出清夏紗', None, None), (42, '特價出清毛線', None, None),
]
SKIP = ('材料包', '作品集', '棒針', '輪針', '鉤針組', '染料', '手冊', '書', '本 ', 'ECO CRAFT', 'Best Cold', 'Best Fix', '套組', '流蘇', '助剤', '定着剤')


def ids_of(c):
    ids, pg = [], 1
    while pg <= 40:
        s = get('%s/pro.php?pg=%d&c_sn=%d' % (BASE, pg, c))
        new = []
        for i in re.findall(r'pro_1\.php\?i_sn=(\d+)', s):
            if i not in ids and i not in new: new.append(i)
        if not new: break
        ids += new
        if 'pg=%d&c_sn=%d' % (pg + 1, c) not in s: break
        pg += 1
    return ids


def parse(i, cat, brand, imp, d):
    u = '%s/pro_1.php?i_sn=%s' % (BASE, i)
    s = get(u)
    t = re.search(r'<span class="t1">(.*?)</span>', s, re.S)
    if not t: return None
    title = txt(t.group(1))
    m = re.match(r'^([0-9A-Za-z\-]{2,10})\s+(.+)$', title)
    code, name = (m.group(1), m.group(2)) if m and re.search(r'\d', m.group(1)) else (None, title)
    y = base_record(brand, 'n' + i, name, u, shop=SHOP, imported=imp)
    y['code'] = code; y['title_raw'] = title; y['category_raw'] = cat
    spec = {}
    info = re.search(r'<div class="info">(.*?)</div>', s, re.S)
    last = None
    for k, v in re.findall(r'<li[^>]*>\s*<h3>(.*?)</h3>\s*<p>(.*?)</p>', info.group(1) if info else '', re.S):
        k, v = txt(k), txt(v)
        if not k and last:                                   # 제목 없는 줄은 앞 칸에 이어진 것
            spec[last] = (spec[last] + ' ' + v).strip()
        elif k:
            spec[k] = v; last = k
    y['spec_raw'] = spec
    both = spec.get('重量長度', '')
    wg, ln = spec.get('重量', '') or both, spec.get('長度', '') or both
    if len(re.findall(r'\d\s*(?:g|克)', nk(wg), re.I)) == 1: y['ball_g'] = num_g(wg)
    if len(re.findall(r'\d\s*(?:m|公尺|米)(?![a-z])', nk(ln), re.I)) == 1 and not re.search(r'寬|幅', ln): y['ball_m'] = num_m(ln)
    fr = spec.get('材質')
    y['fibers_raw'] = fr
    # '毛(Wool..63%・Mohair..5%)..68%' 처럼 괄호 안에 풀이가 있으면 바깥 값만 읽는다(_tw.fibers 가 괄호를 뺌)
    y['fibers'] = fibers(re.sub(r'[.．…‥]{2,}', ' ', nk(fr or '')).replace('・', ', ').replace('˙', ', ').replace('·', ', '))
    nd = spec.get('適用針') or spec.get('使用工具') or ''
    alt = spec.get('(密度)') or ''
    mk = re.search(r'棒針[^、，,；;・/(（]*', nd + ' ' + alt); mc = re.search(r'[鉤鈎勾]針[^、，,；;・(（]*', nd + ' ' + alt + ' ' + (spec.get('密度') or ''))
    y['needle_knit'] = mk.group(0).strip() if mk else None
    y['needle_crochet'] = mc.group(0).strip() if mc else None
    y['needle_raw'] = ' / '.join(x for x in (nd, alt) if x) or None
    g = [x for x in (spec.get('密度'), re.search(r'[(（]([^)）]*目[^)）]*)[)）]', nd) and re.search(r'[(（]([^)）]*目[^)）]*)[)）]', nd).group(1)) if x]
    y['gauge_all'] = g
    y['gauge'] = g[-1] if nd.startswith('棒針') and len(g) > 1 else (g[0] if g else None)
    y['price_raw'] = ('NT$' + re.sub(r'[^\d]', '', spec['會員價'])) if spec.get('會員價') else None
    mi = re.search(r'<div class="proinfo">\s*<div class="pic">.*?<a href="([^"]+)"', s, re.S)
    y['img_main'] = fix_url(mi.group(1).lstrip('.'), BASE) if mi else None
    if y['img_main']: y['img_main_file'], _ = save_jpg(y['img_main'], d, y['slug'] + '_main.jpg')
    used = set()
    for img, lab in re.findall(r'<div class="pica"><img src="([^"]+)"[^>]*/?></div>\s*<p><label[^>]*>(.*?)</label>', s, re.S):
        nm = txt(lab)
        m2 = re.match(r'^#?\s*([0-9A-Za-z\-]*\d[0-9A-Za-z\-]*)[\s._、:：]*(.*)$', nm)
        no, cname = (m2.group(1), m2.group(2).strip() or None) if m2 else (None, nm)
        c = {'no': no, 'name': cname, 'name_raw': nm, 'img': fix_url(img.lstrip('.'), BASE), 'img_file': None}
        c['img_file'], _ = save_jpg(c['img'], d, color_file(y['slug'], no, cname or nm, used))
        y['colors'].append(c)
    ex = re.search(r'<div class="explain">(.*?)</div>', s, re.S)
    if ex:
        y['imgs'] = [fix_url(x, BASE) for x in re.findall(r'<img[^>]+src="([^"]+)"', ex.group(1))][:2]
        if y['imgs'] and not y['colors']:
            y['img_colors'] = y['imgs'][0]
            y['img_colors_file'], _ = save_jpg(y['img_colors'], d, y['slug'] + '_colors.jpg')
    return y


def main():
    d = out_dir(KEY)
    done = load_done(d)
    out, seen = [], set()
    try:
        for c, cat, brand, imp in CATS:
            ids = ids_of(c)
            print(cat, len(ids), flush=True)
            for i in ids:
                if i in seen: continue
                seen.add(i)
                y = done.get('n' + i) or parse(i, cat, brand, imp, d)
                if not y: print('  skip', i); continue
                if any(x in (y.get('title_raw') or '') for x in SKIP): continue
                out.append(y)
            write(d, out)
    except Blocked as e:
        print('BLOCKED', e)
    write(d, out)
    summary(KEY, d, out)


if __name__ == '__main__':
    main()
