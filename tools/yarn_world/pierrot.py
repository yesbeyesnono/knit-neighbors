# -*- coding: utf-8 -*-
"""일본 毛糸ピエロ(ごしょう産業) 공식 스토어(gosyo-shop.jp · 회사 사이트 gosyo.co.jp 의 'オフィシャルストアー')의
   자사 브랜드 털실 규격·색 사진 수집.
   결과: resources/yarn_world/jp/pierrot/yarns.json + img/ (저장소에 올리지 않음)
   실행: python tools/yarn_world/pierrot.py"""
import re, html, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import get, txt, fibers, num_g, num_m, ext_of, save_img, slugify, ROOT, Blocked

BASE = 'https://gosyo-shop.jp'
LIST = BASE + '/shopbrand/ct5/'            # 取り扱い商品 전체(毛糸ピエロ♪ 묶음 ct6 에는 새 상품이 빠져 있음) — 이름에 '毛糸ピエロ'가 있는 낱개 실만
ENC = 'euc_jp'
SKIP = re.compile(r'キット|KIT|HAPPY|福袋|パック|カタログ|BOOK|手織り|カード巻|見本|セット')


def listing():
    items, page = [], 1
    while page <= 12:
        s = get(LIST if page == 1 else '%spage%d/recommend/' % (LIST, page), enc=ENC)
        got = re.findall(r'urbancode">商品コード:([^<]*)</p>\s*<p class="name"><a href="/shopdetail/(\d+)[^"]*">([^<]*)<', s)
        new = [g for g in got if g[1] not in {i[1] for i in items}]
        if not new: break
        items += new; page += 1
    return [(c.strip(), i, html.unescape(n).strip()) for c, i, n in items]


def clean_name(n):
    n = re.sub(r'^.*?【[^】]*】', '', n)                       # 세일·안내 머리말과 품번
    n = re.split(r'\s+1\s*(?:玉|カセ|本|袋|個)', n)[0]
    return n.strip()


def parse(code, pid, rawname):
    u = '%s/shopdetail/%s/' % (BASE, pid)
    s = get(u, enc=ENC)
    if 'product-info-table' not in s: return None
    spec = {}
    tb = re.search(r'<table class="product-info-table">(.*?)</table>', s, re.S)
    for k, v in re.findall(r'<th[^>]*>(.*?)</th>\s*<td[^>]*>(.*?)</td>', tb.group(1), re.S):
        spec[txt(k)] = txt(re.sub(r'</p>', ' | ', v)).strip(' |')
    put = next((v for k, v in spec.items() if '重量' in k or '糸長' in k), '')
    fib = next((v for k, v in spec.items() if '法定表示' in k or '品質' in k or '素材' in k), None)
    ndl = next((v for k, v in spec.items() if '使用針' in k), '')
    kn = re.search(r'棒針\s*(.+?)\s*(?=\||かぎ針|レース針|$)', ndl); cr = re.search(r'(?:かぎ針|レース針)\s*(.+?)\s*(?=\||棒針|$)', ndl)
    gauge = next((v for k, v in spec.items() if 'ゲージ' in k), None)
    og = re.search(r'property="og:description" content="(.*?)">\s*<meta', s, re.S)
    desc = ''
    if og:
        d = html.unescape(og.group(1))
        d = d.split('商品説明', 1)[-1]
        d = re.split(r'使用作品|【|※|商品情報に関する|＞＞＞|\[BRANDGROUP\]', d)[0]
        desc = txt(d)
    main = re.search(r'property="og:image" content="([^"]+)"', s)
    price = re.search(r'property="product:price:amount" content="(\d+)"', s)
    opts = []
    sel = re.search(r'<select name="spcode"[^>]*>(.*?)</select>', s, re.S)
    if sel:
        for v, t in re.findall(r'<option value="(\d+)"\s*>([^<]*)', sel.group(1)):
            if v == '0': continue
            t = re.sub(r'\s*[（(]品切れ[)）]\s*$', '', html.unescape(t)).strip()
            m = re.match(r'(\S+)\s+(.*)', t)
            opts.append({'no': m.group(1) if m else t, 'name': m.group(2) if m else None})
    imgs = re.findall(r'id="image_main_\d+"><img src="([^"?]+)', s)
    y = {
        'country': 'JP', 'brand': '毛糸ピエロ', 'slug': slugify(code) or pid, 'code': code,
        'name': clean_name(rawname), 'name_raw': rawname, 'source_url': u,
        'lead': desc.split('。')[0] + '。' if '。' in desc else desc, 'desc': desc,
        'spec_raw': spec,
        'ball_g': num_g(put), 'ball_m': num_m(put),
        'fibers': fibers(fib), 'fibers_raw': fib,
        'needle_knit': kn.group(1).strip() if kn else None, 'needle_crochet': cr.group(1).strip() if cr else None,
        'gauge': gauge, 'weight_class': spec.get('太さ'),
        'price_raw': (price.group(1) + '円(税込)') if price else None,
        'img_main': main.group(1) if main else None,
        'colors': opts, '_imgs': imgs,
    }
    return y


def main():
    d = os.path.join(ROOT, 'pierrot'); os.makedirs(os.path.join(d, 'img'), exist_ok=True)
    try:
        items = listing()
    except Blocked as e:
        print('BLOCKED', e); return
    keep = [it for it in items if '毛糸ピエロ' in it[2] and not SKIP.search(it[2]) and re.search(r'1\s*(?:玉|カセ|本|袋)', it[2])]
    print('list', len(items), 'yarn', len(keep), flush=True)
    out, skipped, seen = [], [], set()
    for i, (code, pid, name) in enumerate(keep):
        try:
            y = parse(code, pid, name)
        except Blocked as e:
            print('BLOCKED', e); break
        if not y: skipped.append((code, name)); print('  skip(no spec table)', code, name); continue
        if y['slug'] in seen: y['slug'] += '-' + pid.lstrip('0')
        seen.add(y['slug']); sl = y['slug']
        if y['img_main']:
            y['img_main_file'] = save_img(y['img_main'], d, '%s_main%s' % (sl, ext_of(y['img_main'])))
        imgs = y.pop('_imgs')
        # 색 사진은 색 고르기 목록과 같은 순서로 놓여 있다 — 개수가 같을 때만 짝지음
        if imgs and len(imgs) == len(y['colors']):
            for c, im in zip(y['colors'], imgs):
                c['img'] = im
                c['img_file'] = save_img(im, d, '%s_c%s%s' % (sl, slugify(c['no']) or 'x', ext_of(im)), pause=0.3)
            y['colors_paired'] = True
        elif imgs and len(imgs) == 2 * len(y['colors']):
            # 색마다 두 장(실타래 · 뜬 조각)이 차례로 놓인 상품
            for k, c in enumerate(y['colors']):
                for im, key, suf in ((imgs[2 * k], 'img', ''), (imgs[2 * k + 1], 'img2', 'b')):
                    c[key] = im
                    c[key + '_file'] = save_img(im, d, '%s_c%s%s%s' % (sl, slugify(c['no']) or 'x', suf, ext_of(im)), pause=0.3)
            y['colors_paired'] = True
        else:
            y['colors_paired'] = False
            y['color_imgs_unpaired'] = [{'img': im, 'img_file': save_img(im, d, '%s_v%02d%s' % (sl, k + 1, ext_of(im)), pause=0.3)} for k, im in enumerate(imgs)]
        out.append(y)
        if i % 10 == 0: print('  ', i, y['name'], y['ball_g'], y['ball_m'], len(y['colors']), len(imgs), flush=True)
    json.dump(out, open(os.path.join(d, 'yarns.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('saved', len(out), 'g+m', sum(1 for y in out if y['ball_g'] and y['ball_m']),
          'fibers', sum(1 for y in out if y['fibers']),
          'swatches', sum(1 for y in out for c in y['colors'] if c.get('img_file')),
          'unpaired yarns', sum(1 for y in out if not y['colors_paired']), 'skipped', len(skipped), flush=True)


if __name__ == '__main__': main()
