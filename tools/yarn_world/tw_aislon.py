# -*- coding: utf-8 -*-
"""대만 愛絲龍 Aislon(黃合成, 鹿港 공장 직영 · MIT) 공식몰 twaislon.com 의 실.
   결과: resources/yarn_world/tw/aislon/yarns.json + img/
   실행: python tools/yarn_world/tw_aislon.py"""
import re, html, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _tw import *

KEY = 'aislon'
BASE = 'https://www.twaislon.com'
SHOPDIR = BASE + '/ec99/rwd1079/'
CATS = [(61, '春夏線材'), (62, '秋冬線材'), (63, '娃娃線材'), (96, '筒紗 線紗'), (98, '特價毛線')]


def ids_of(cid):
    ids, page = [], 1
    while page <= 30:
        s = get('%scategory.asp?category_id=%d&mode=&pageno=%d' % (SHOPDIR, cid, page))
        new = [p for p in re.findall(r"product\.asp\?prodid=([^'\"&<> ]+)", s) if p not in ids]
        # 머리의 공지 줄(HeadLine)에 있는 상품 링크는 빼고 카드만
        cards = re.findall(r'<a href="product\.asp\?prodid=([^"&]+)"', s)
        new = [p for p in cards if p not in ids]
        if not new: break
        ids += new
        if 'pageno=%d' % (page + 1) not in s: break
        page += 1
    return ids


def parse(pid, cat):
    u = '%sproduct.asp?prodid=%s' % (SHOPDIR, pid)
    s = get(u)
    t = re.search(r'<title>(.*?)</title>', s, re.S)
    if not t: return None
    title = html.unescape(t.group(1)).split('|')[0].strip()
    y = base_record('愛絲龍 Aislon', slugify(pid) or pid, title, u)
    y['code'] = pid; y['category_raw'] = cat
    spec = {}
    d0 = s.find('id="pd_descr"')
    body = s[d0:s.find('buf_space1', d0)] if d0 > 0 else ''
    tb = re.search(r'<table.*?</table>', body, re.S)
    if tb:
        rows = [[txt(c) for c in re.findall(r'<td[^>]*>(.*?)</td>', r, re.S)] for r in re.findall(r'<tr[^>]*>(.*?)</tr>', tb.group(0), re.S)]
        rows = [r for r in rows if any(r)]
        if len(rows) >= 2 and len(rows[0]) == len(rows[1]):
            for k, v in zip(rows[0], rows[1]):
                if k: spec[k] = v
            if len(rows) > 2:
                spec['其他列'] = ' || '.join(' | '.join(r) for r in rows[2:])
    lead = re.search(r'<meta name="description" content="([^"]*)"', s)
    y['lead'] = (html.unescape(lead.group(1)).strip() or None) if lead else None
    # 표가 없는 실(手染線 등)은 소개 글의 '材質:… 線徑:… 重量長度:100g/220m' 를 읽는다
    if not spec:
        for k, v in re.findall(r'(材質|線徑|重量長度|成份|規格)\s*[:：]\s*(\S+(?:\s\S+)?)', y['lead'] or ''):
            if len(v) <= 30: spec.setdefault(k + '(簡介)', v.strip())
    y['spec_raw'] = spec
    y['title_raw'] = title
    nm = re.sub(r'\s*\d+\s*元\s*(/\s*\S+)?\s*$', '', title).strip()
    nm2 = re.sub(r'^[A-Za-z]{0,3}\d[0-9A-Za-z\-]*\s*[-－]?\s*', '', nm).strip()
    y['name'] = nm2 or nm
    put = spec.get('規格') or spec.get('重量長度(簡介)') or ''
    # '70G±5G ≒184M±2M(線徑:1MM)' → 허용 오차·線徑 풀이는 빼고 적힌 기준값만
    pc = re.sub(r'[±+\-]\s*\d+(?:\.\d+)?\s*[GgMm]', '', re.sub(r'[(（]?線徑.*$', '', nk(put)))
    one = len(re.findall(r'\d\s*(?:g|克)', pc, re.I)) == 1 and len(re.findall(r'\d\s*(?:m|公尺|米)(?![a-z])', pc, re.I)) <= 1
    y['ball_g'] = num_g(pc) if one else None
    y['ball_m'] = num_m(pc) if one else None
    wd = re.search(r'線徑\s*[:：]?\s*([\d.]+\s*(?:MM|mm|公分|cm))', put)
    fr = spec.get('成份') or spec.get('材質(簡介)')
    y['fibers_raw'] = fr
    ft = nk(fr or '').strip()
    if ft and not re.match(r'^\d', ft):                      # 이름이 먼저(ACRYLIC85% WOOL15%)일 때만 사이를 끊어 준다
        ft = re.sub(r'(%)\s*(?=[A-Za-z\u4e00-\u9fff])', r'\1, ', ft)
    y['fibers'] = fibers(ft)
    tool = spec.get('適合工具') or ''
    mk = re.search(r'棒針[^；;，,、]*', tool); mc = re.search(r'[勾鉤鈎]針[^；;，,、]*', tool)
    y['needle_knit'] = mk.group(0).strip() if mk else None
    y['needle_crochet'] = mc.group(0).strip() if mc else None
    y['needle_raw'] = tool or None
    y['color_count_raw'] = spec.get('顏色')
    y['weight_class_raw'] = spec.get('線徑(簡介)') or (wd.group(1) if wd else None)
    pr = re.search(r'建議售價\s*</[^>]+>\s*<[^>]+>\s*\$?\s*([\d,]+)', s) or re.search(r'建議售價[^$<]{0,40}\$\s*([\d,]+)', txt(s))
    y['price_raw'] = spec.get('建議售價') or ('NT$' + pr.group(1) if pr else None)
    y['origin_raw'] = '台灣製造' if re.search(r'MIT|台灣製', title + (y['lead'] or '') + txt(body)) else None
    mi = re.search(r'id="zoom_01"[^>]*src="([^"]+)"', s)
    y['img_main'] = fix_url(mi.group(1), BASE) if mi else None
    y['imgs'] = []
    for x in re.findall(r"<img src=['\"]([^'\"]+)['\"]", body):
        fx = fix_url(x, BASE)
        if fx and fx not in y['imgs']: y['imgs'].append(fx)
    y['img_colors'] = y['imgs'][0] if y['imgs'] else None
    nos = []
    for v in re.findall(r"value='色號,([^']+)'", s):
        if v not in nos: nos.append(v)
    y['colors'] = [{'no': v, 'name': None, 'img': None, 'img_file': None} for v in nos]
    return y


def main():
    d = out_dir(KEY)
    done = load_done(d)
    out, seen = [], set()
    try:
        for cid, cat in CATS:
            ids = ids_of(cid)
            print(cat, len(ids), flush=True)
            for pid in ids:
                if pid.lower() in seen: continue
                seen.add(pid.lower())
                y = done.get(slugify(pid)) or parse(pid, cat)
                if not y: print('  skip', pid); continue
                if '公告' in (y.get('title_raw') or y['name']): continue      # 공지 글(상품 아님)
                if y['img_main']:
                    y['img_main_file'], _ = save_jpg(y['img_main'], d, y['slug'] + '_main.jpg')
                if y['img_colors']:
                    y['img_colors_file'], _ = save_jpg(y['img_colors'], d, y['slug'] + '_colors.jpg')
                out.append(y)
            write(d, out)
    except Blocked as e:
        print('BLOCKED', e)
    write(d, out)
    summary(KEY, d, out, ['색은 번호(色號)만 — 색별 사진·색 이름 없음. 본문 첫 그림을 색 견본(img_colors)으로 저장'])


if __name__ == '__main__':
    main()
