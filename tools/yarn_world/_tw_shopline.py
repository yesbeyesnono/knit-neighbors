# -*- coding: utf-8 -*-
"""대만 Shopline 자사몰(카테고리 화면 + 상품 화면에 박혀 있는 상품 JSON) 공통 읽기.
   robots.txt 의 Crawl-delay 5 를 지킨다(페이지 요청 사이 5초). /api/ 는 쓰지 않는다."""
import re, html, json, time
from _tw import *

PAGE_PAUSE = 5.0


def page(u):
    s = get(u)
    time.sleep(PAGE_PAUSE)
    return s


def list_products(base, cat, max_pages=40):
    """카테고리의 상품 주소(차례대로)."""
    urls, n = [], 1
    while n <= max_pages:
        s = page('%s/categories/%s?limit=72&page=%d' % (base, cat, n))
        i = s.find('ProductList-list'); i = i if i > 0 else s.find('productList')
        body = s[i:] if i > 0 else s
        new = []
        for u in re.findall(r'href="((?:https?://[^"/]+)?/products/[^"{?#]+)"', body):
            u = u if u.startswith('http') else base + u
            if u not in urls and u not in new: new.append(u)
        if not new: break
        urls += new; n += 1
    return urls


def product_json(s):
    m = re.search(r"app\.value\('product', JSON\.parse\('(.*?)'\)\);", s, re.S)
    if not m: return None
    try:
        return json.loads(json.loads('"' + m.group(1).replace("\\'", "'") + '"'))
    except Exception:
        return None


def tr(d):
    """번역 묶음에서 번체 중국어 먼저."""
    if not isinstance(d, dict): return d or ''
    return (d.get('zh-hant') or d.get('zh-tw') or d.get('en') or next(iter(d.values()), '') or '').strip()


def description(s):
    i = s.find('ProductDetail-description')
    if i < 0: return ''
    body = re.sub(r'<script.*?</script>|<style.*?</style>', '', s[i:i + 60000], flags=re.S)
    body = re.sub(r'<br\s*/?>|</p>|</li>|</div>|</h\d>', '\n', body)
    t = html.unescape(re.sub(r'<[^>]+>', '', body.split('>', 1)[-1])).replace('\xa0', ' ')
    for stop in ('這個商品沒有更多資訊', '送貨方式', '付款方式', '顧客評價', '您可能喜歡', '相關產品'):
        k = t.find(stop)
        if k >= 0: t = t[:k]
    lines = [re.sub(r'[ \t]+', ' ', x).strip() for x in t.split('\n')]
    return '\n'.join(x for x in lines if x)


def img_url(m):
    """미디어 하나 → 800px 주소(없으면 사이트가 준 주소)."""
    if not m: return None
    u = m.get('detail_image_url') or m.get('default_image_url') or ((m.get('images') or {}).get('original') or {}).get('url')
    if u and 'shoplineimg.com' in u:
        u = re.sub(r'/\d+x\.(jpg|jpeg|png|webp)\??.*$', r'/800x.\1', u)
    return u


def fill_media(y, p, d, extra=5):
    """대표 사진 + 상품 사진 몇 장 + 색(옵션)별 사진."""
    media = p.get('media') or []
    by_id = {m.get('_id'): m for m in media}
    y['img_main'] = img_url(media[0]) if media else None
    if y['img_main']:
        y['img_main_file'], _ = save_jpg([y['img_main'], (media[0].get('default_image_url') or None)], d, y['slug'] + '_main.jpg')
    y['imgs'] = [img_url(m) for m in media[1:1 + extra]]; y['imgs_files'] = []
    for i, u in enumerate(y['imgs']):
        f, _ = save_jpg(u, d, '%s_p%d.jpg' % (y['slug'], i + 2))
        y['imgs_files'].append(f)
    opt_media = {}
    for o in p.get('variant_options') or []:
        if o.get('type') in (None, 'color') or True:
            opt_media[tr(o.get('name_translations'))] = o.get('media') or by_id.get(o.get('media_id'))
    used, seen = set(), set()
    ft = p.get('field_titles') or []
    y['color_option_raw'] = tr(ft[0].get('name_translations')) if ft else None
    for v in p.get('variations') or []:
        f = (v.get('fields_translations') or {})
        nm = ((f.get('zh-hant') or f.get('en') or [''])[0] or '').strip()
        en = ((f.get('en') or [''])[0] or '').strip()
        if not nm or nm in seen: continue
        seen.add(nm)
        m = re.match(r'^#?\s*([0-9A-Za-z\-]*\d[0-9A-Za-z\-]*)[\s._、:：\-]*(.*)$', nm)
        no, cname = (m.group(1), m.group(2).strip() or None) if m else (None, nm)
        med = v.get('media') or by_id.get(v.get('media_id')) or opt_media.get(nm)
        c = {'no': no, 'name': cname, 'name_raw': nm, 'name_en': en if en and en != nm else None,
             'img': img_url(med), 'img_file': None}
        if c['img']:
            c['img_file'], _ = save_jpg(c['img'], d, color_file(y['slug'], no, cname or nm, used))
        y['colors'].append(c)
    if len(y['colors']) == 1 and not y['colors'][0]['name_raw']:
        y['colors'] = []
