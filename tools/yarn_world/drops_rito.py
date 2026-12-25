# -*- coding: utf-8 -*-
"""DROPS(Garnstudio, NO) 실 규격·사진·색 견본 — 공식 판매처 Rito 의 영어 사이트(rito.com)에서.
   garnstudio.com 은 자동 접속을 막으므로 건드리지 않는다.
   결과: resources/yarn_world/world/drops/yarns.json + img/ (저장소에 올리지 않음)
   실행: python tools/yarn_world/drops_rito.py
   규칙: rito.com 과 그 페이지가 가리키는 그림 주소(assets1.rito.link)만 · robots.txt 가 허락한 길만 ·
         차례로 한 번씩(페이지 1.5초, 그림 0.5초 쉼) · 403/429/확인 화면이 나오면 그 자리에서 전부 멈춤.
   다시 돌리면 받아 둔 페이지(_cache/)와 있는 그림은 건너뛴다."""
import re, html, os, io, json, subprocess, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _world import UA, txt, fibers, color_file, out_dir, write, summary

BASE = 'https://rito.com'
LIST = BASE + '/99-drops-garnstudio'
IMG_HOSTS = ('https://assets1.rito.link/',)
SKIP = re.compile(r'yarn-packs?|assort|kit|bundle|pattern|needle|book', re.I)
LB = 453.59237
LOG = []            # (code, url, what happened next)


class Stop(Exception):
    pass


def fetch(u, pause):
    r = subprocess.run(['curl', '-s', '-L', '-m', '90', '-A', UA, '-w', '\n%{http_code}', u], capture_output=True)
    time.sleep(pause)
    body, _, code = r.stdout.rpartition(b'\n')
    return code.decode('ascii', 'ignore').strip(), body


def challenge(body):
    head = body[:6000].decode('utf-8', 'ignore').lower()
    return any(k in head for k in ('just a moment', 'verifying your connection', 'verify you are human',
                                   'attention required', 'cf-challenge', 'captcha-delivery', 'access denied'))


def page(u, d):
    """rito.com 페이지 한 장. 받아 둔 것이 있으면 그것을 쓴다."""
    assert u.startswith(BASE + '/') and '?' not in u, u
    p = os.path.join(d, '_cache', u.rsplit('/', 1)[1] + '.html')
    if os.path.exists(p) and os.path.getsize(p) > 20000:
        return open(p, encoding='utf-8').read()
    for i in range(3):
        code, body = fetch(u, 1.6)
        if code in ('403', '429') or (body and challenge(body)):
            LOG.append((code, u, 'stopped the whole run'))
            raise Stop('%s -> %s' % (u, code))
        if code == '200' and body:
            s = body.decode('utf-8', 'ignore')
            open(p, 'w', encoding='utf-8').write(s)
            return s
        LOG.append((code or 'network error', u, 'skipped' if code in ('404', '410') else 'try %d of 3' % (i + 1)))
        if code in ('404', '410'):
            return ''
        if code and code != '000' and not code.startswith('5'):
            return ''                       # 다른 응답은 다시 묻지 않는다
        time.sleep(3)
    return ''


def save_jpg(urls, d, name):
    from PIL import Image
    p = os.path.join(d, 'img', name)
    if os.path.exists(p) and os.path.getsize(p) > 0:
        return 'img/' + name
    for u in [x for x in urls if x]:
        if not u.startswith(IMG_HOSTS):
            continue
        for i in range(3):
            code, b = fetch(u, 0.55)
            if code in ('403', '429'):
                LOG.append((code, u, 'stopped the whole run'))
                raise Stop('%s -> %s' % (u, code))
            if code == '200' and b and b[:1] != b'<':
                try:
                    im = Image.open(io.BytesIO(b)); im.load()
                    if im.mode in ('RGBA', 'LA', 'P'):
                        im = im.convert('RGBA')
                        bg = Image.new('RGB', im.size, (255, 255, 255)); bg.paste(im, mask=im.split()[-1]); im = bg
                    else:
                        im = im.convert('RGB')
                    im.thumbnail((800, 800), Image.LANCZOS)
                    im.save(p, 'JPEG', quality=85)
                    return 'img/' + name
                except Exception:
                    LOG.append((code, u, 'not a readable image - tried next address'))
                    break
            LOG.append((code or 'network error', u, 'try %d of 3' % (i + 1) if code in ('', '000') else 'tried next address'))
            if code not in ('', '000'):
                break
            time.sleep(2)
    return None


def num(s):
    m = re.search(r'\d+(?:[.,]\d+)?', s or '')
    return float(m.group(0).replace(',', '.')) if m else None


def parse(s, slug, u):
    if 'class="product-data"' not in s:
        return None
    h1 = re.search(r'<h1[^>]*>(.*?)</h1>', s, re.S)
    name = txt(h1.group(1)) if h1 else slug
    spec = {}
    blk = re.search(r'<ul class="product-data">(.*?)</ul>', s, re.S).group(1)
    for li in re.findall(r'<li>(.*?)</li>', blk, re.S):
        t = txt(li)
        k, sep, v = t.partition(': ')
        if not sep:
            k, v = t.rstrip(':'), ''
        spec[k] = v
    dm = re.search(r'<div class="product-description[^"]*"[^>]*>(.*?)</div>', s, re.S)
    desc_full = txt(re.sub(r'</(p|h\d|li)>', ' / ', dm.group(1))) if dm else ''
    desc_full = re.sub(r'(\s*/\s*)+', ' / ', desc_full).strip(' /')
    lead = re.search(r'<meta name="description" content="([^"]*)"', s)
    lead = html.unescape(html.unescape(lead.group(1))).strip() if lead else ''

    # 길이
    ball_m = None
    L = spec.get('Length', '')
    if re.fullmatch(r'\d+(?:[.,]\d+)?\s*m', L):
        ball_m = num(L)
    if ball_m is not None and not 5 <= ball_m <= 3000:
        ball_m = None
    # 무게: g 로 적혀 있으면 그대로, lb/oz 뿐이면 바꿔서 반올림
    ball_g = None
    W = spec.get('Weight', '')
    if re.fullmatch(r'\d+(?:[.,]\d+)?\s*(g|grams?)', W, re.I):
        ball_g = num(W)
    elif re.fullmatch(r'\d+(?:[.,]\d+)?\s*(lbs?|oz)', W, re.I):
        v = num(W)
        g_exact = v * LB if 'lb' in W.lower() else v * LB / 16
        unit = 'lb' if 'lb' in W.lower() else 'oz'
        # 설명 글에 g 숫자가 있고, 그 값이 적힌 lb 와 맞으면(같은 자리까지 반올림해 같으면) 그쪽을 쓴다
        cands = set(float(x) for x in re.findall(r'(?<![\d.,])(\d{2,4})\s*(?:g|gr|grams?)\b(?!\s*/\s*m)', desc_full))
        dec = len(W.split()[0].replace(',', '.').partition('.')[2])
        ok = [c for c in cands if round(c / (LB if unit == 'lb' else LB / 16), dec) == round(v, dec)]
        if len(ok) == 1:
            ball_g = ok[0]
            spec['_note'] = 'weight in grams read from the product description (Weight line is in %s)' % unit
        else:
            ball_g = float(round(g_exact))
            spec['_note'] = 'weight converted from %s' % unit
    if ball_g is None and not W and ball_m:
        # 무게 줄이 없고 'Metres per 50 g' 만 있을 때: 길이로 계산(계산값이라고 적어 둠)
        mp = re.fullmatch(r'(\d+(?:[.,]\d+)?)\s*m\s*/\s*50\s*g', spec.get('Metres per 50 g', ''))
        if mp and num(mp.group(1)):
            ball_g = float(round(ball_m / num(mp.group(1)) * 50))
            spec['_note'] = 'no Weight line; weight computed from Length and Metres per 50 g'
    if ball_g is not None and not 5 <= ball_g <= 1000:
        ball_g = None

    price = re.search(r'id="our_price_display">([^<]+)<', s)
    cur = re.search(r'itemprop="priceCurrency"[^>]*>([^<]*)<', s)
    price_raw = txt(price.group(1)) if price else None
    if price_raw and cur and cur.group(1).strip() == '$' and price_raw.startswith('$'):
        price_raw = price_raw + ' (USD, rito.com)'

    main = re.search(r'data-img-original="([^"]+)"', s)
    main2 = re.search(r'itemprop="image" content="([^"]+)"', s)

    # 색: 화면의 'Choose variant' 칸(번호)과 페이지 안 variantProducts(이름·그림)를 상품 번호로 짝지음
    vp = {}
    m = re.search(r'var variantProducts\s*=\s*', s)
    if m:
        try:
            vp = json.JSONDecoder().raw_decode(s, m.end())[0]
        except Exception:
            vp = {}
    a, b = s.find('Choose variant'), s.find('<p class="h4">Product data')
    tiles = re.findall(r'data-product-id="(\d+)">\s*<img[^>]*src="([^"]+)" alt="([^"]*)">\s*<p class="product-variant-name">([^<]*)</p>', s[a:b]) if a > 0 else []
    colors, unpaired = [], 0
    for pid, thumb, alt, no in tiles:
        no = txt(no)
        title = html.unescape(alt).strip()
        v = vp.get(pid) or {}
        if v.get('name'):
            title = v['name'].strip()
        # 'Drops Snow Yarn Unicolour 01 Natur' → 종류 'Unicolour', 이름 'Natur'
        cname, kind = None, None
        mm = re.search(r'^(.*?)[\s,]+0*%s\b[\s,:]+(.+)$' % re.escape(no.lstrip('0') or '0'), title) if no else None
        if mm:
            cname = mm.group(2).strip()
            k = re.search(r'\bYarn[\s,]+(.+)$', mm.group(1), re.I)
            kind = k.group(1).strip() if k else None
        elif no and title.endswith(' ' + no):
            cname = None
        img = v.get('originalImageSrc') or v.get('imageSrc')
        imgs = [v.get('originalImageSrc'), v.get('imageSrc')]
        if not img:
            unpaired += 1
            img, imgs = thumb, [thumb]
        colors.append({'no': no or None, 'name': cname, 'kind': kind, 'title_raw': title, 'rito_id': pid,
                       'ref': v.get('reference'), 'img': img, '_try': imgs})
    return {
        'country': 'NO', 'brand': 'DROPS', 'shop': 'Rito (rito.com)', 'source': 'retailer',
        'slug': slug, 'name': name, 'source_url': u,
        'lead': lead, 'desc': desc_full[:600],
        'spec_raw': spec,
        'ball_g': ball_g, 'ball_m': ball_m,
        'fibers': fibers(spec.get('Material', '')), 'fibers_raw': spec.get('Material') or None,
        'needle_knit': spec.get('Recommended needles') or None,
        'needle_crochet': spec.get('Recommended crochet hook') or None,
        'gauge': spec.get('Knitting gauge') or None,
        'weight_class_raw': spec.get('Yarn weight') or None,
        'yarn_group_raw': spec.get('Yarn group (Drops)') or None,
        'price_raw': price_raw,
        'img_main': (main or main2).group(1) if (main or main2) else None,
        '_main_try': [x.group(1) for x in (main, main2) if x],
        'img_main_file': None,
        'colors': colors, '_unpaired': unpaired, '_tiles': len(tiles), '_vp': len(vp),
    }


def main():
    d = out_dir('drops')
    os.makedirs(os.path.join(d, '_cache'), exist_ok=True)
    out, notes = [], []
    try:
        s = page(LIST, d)
        cats = re.findall(r'<a href="(/\d+-[^"?]+)" title="([^"]*)" class="card card-product-category"', s)
        print('list', len(cats), flush=True)
        for href, title in cats:
            slug = href.strip('/')
            if SKIP.search(slug) or SKIP.search(title):
                notes.append('skipped (not a single yarn line): %s' % slug); continue
            u = BASE + href
            y = parse(page(u, d), slug, u)
            if not y:
                notes.append('no product data block: %s' % slug); continue
            out.append(y)
            y['img_main_file'] = save_jpg(y.pop('_main_try'), d, '%s_main.jpg' % slug)
            used = set()
            for c in y['colors']:
                f = color_file(slug, c['no'], c['name'] or c['title_raw'], used)
                c['img_file'] = save_jpg(c.pop('_try'), d, f)
            if y['_unpaired']:
                notes.append('%s: %d colours had no entry in the page data, small thumbnail used' % (slug, y['_unpaired']))
            if y['_tiles'] != y['_vp']:
                notes.append('%s: %d colour tiles vs %d entries in page data' % (slug, y['_tiles'], y['_vp']))
            for k in ('_unpaired', '_tiles', '_vp'):
                y.pop(k)
            write(d, out)
            print('  %-45s g %s m %s colours %d swatches %d' % (slug, y['ball_g'], y['ball_m'], len(y['colors']),
                  sum(1 for c in y['colors'] if c.get('img_file'))), flush=True)
    except Stop as e:
        print('STOPPED:', e, flush=True)
        notes.append('STOPPED: %s' % e)
        for y in out:
            for k in ('_main_try', '_unpaired', '_tiles', '_vp'):
                y.pop(k, None)
            for c in y['colors']:
                c.pop('_try', None); c.setdefault('img_file', None)
    write(d, out)
    summary('drops', d, out, notes)
    print('non-200 / retries:', len(LOG))
    for x in LOG:
        print('  ', x)
    json.dump(LOG, open(os.path.join(d, '_cache', 'access_log.json'), 'w'), indent=1)


if __name__ == '__main__':
    main()
