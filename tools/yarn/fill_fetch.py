# -*- coding: utf-8 -*-
"""한국 실 사전 빈칸 채우기 1단계 — 가게 상세 페이지와 상세 그림을 받아 조각낸다.

  python tools/yarn/fill_fetch.py list            # 빈칸 있는 실 목록을 서버에서 받아 fill/list.json
  python tools/yarn/fill_fetch.py fetch [host…]   # 페이지·상세 그림 받기(받은 것은 건너뜀)
그다음: powershell -File tools/yarn/ocr_dir.ps1 <조각 폴더> → fill_parse.py

지키는 것: robots 가 막은 곳은 읽지 않는다 · 403·429 가 한 번 나오면 그 가게는 멈춘다 · 페이지 사이 2초.
받은 그림은 남의 것이라 올리지 않는다(resources/yarn/fill/ — .gitignore).
"""
import sys, os, re, json, time, io, urllib.request, urllib.parse, urllib.error

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'resources', 'yarn', 'fill')
KEYF = os.path.join(ROOT, 'resources', 'yarn_world', '.dbkey')
API = 'https://api.knitup.co.kr/rest/v1/rpc/'
UA = 'knitup-yarn-dictionary/1.0'
# robots 를 읽어 상품 페이지가 허용된 가게만(somsomknit.cafe24.com 은 전체 금지라 뺌, 쿠팡·네이버는 열지 않음)
HOSTS = ['tgesil.com', 'ancalls.com', 'www.sevy.co.kr', 'mimisalon.kr', 'sieunmom.com']
SKIP_IMG = re.compile(r'review|notice|event|commom|common|delivery|banner|coupon|icon|btn|/skin|guide|info_|exchange|tit_|logo|\.gif', re.I)
TILE, LAP = 2000, 200


def pub():
    s = open(os.path.join(ROOT, 'tools', 'yarn_world', 'db_put.py'), encoding='utf-8').read()
    return re.search(r"PUB = '([^']+)'", s).group(1)


def rpc(fn, body):
    p = pub()
    rq = urllib.request.Request(API + fn, data=json.dumps(body).encode(), headers={
        'apikey': p, 'Authorization': 'Bearer ' + p, 'Content-Type': 'application/json'})
    return json.loads(urllib.request.urlopen(rq, timeout=120).read())


def get(url, ref=None):
    u = urllib.parse.quote(url, safe=':/?&=%#+~,;@()')
    h = {'User-Agent': UA}
    if ref: h['Referer'] = urllib.parse.quote(ref, safe=':/?&=%#+~,;@()')
    r = urllib.request.urlopen(urllib.request.Request(u, headers=h), timeout=60)
    return r.read()


def host(u):
    return urllib.parse.urlparse(u).netloc


def detail_imgs(html, base):
    i = html.find('prdDetail')
    if i < 0: i = html.find('detailArea')
    seg = html[i:] if i > 0 else html
    ends = [seg.find(k, 200) for k in ('id="prdInfo"', 'id="prdReview"', 'id="prdQnA"', 'id="prdRelated"', 'xans-product-additional')]
    ends = [e for e in ends if e > 0]
    if ends: seg = seg[:min(ends) if min(ends) > 3000 else max(ends)]
    def pick(src):
        out = []
        for m in re.finditer(r'<img[^>]+?(?:ec-data-src|data-src|src)\s*=\s*["\']([^"\']+)["\']', src):
            s = m.group(1).strip().replace('&amp;', '&')
            if 'facebook.com' in s or s.startswith('data:') or SKIP_IMG.search(s) or '/web/product/' in s: continue
            s = urllib.parse.urljoin(base, s)
            if s not in out: out.append(s)
        return out
    out = pick(seg)
    if not out:            # 상세 영역을 못 찾은 가게(앵콜스 등)는 페이지 전체에서
        seg = html; out = pick(html)
    return seg, out


def tiles(raw, dst, name):
    from PIL import Image
    Image.MAX_IMAGE_PIXELS = None
    im = Image.open(io.BytesIO(raw)).convert('RGB')
    W, H = im.size
    if W < 300 or H < 200: return 0
    if W > 1400:
        H = H * 1400 // W; im = im.resize((1400, H)); W = 1400
    n = 0
    for y in range(0, H, TILE):
        im.crop((0, y, W, min(H, y + TILE + LAP))).save(os.path.join(dst, '%s_%02d.png' % (name, n)))
        n += 1
        if n >= 14: break
    return n


def fetch(hosts):
    rows = json.load(open(os.path.join(OUT, 'list.json'), encoding='utf-8'))
    dead = set()
    for h in hosts:
        todo = [r for r in rows if host(r['url']) == h]
        print(h, len(todo), flush=True)
        for k, r in enumerate(todo):
            if h in dead: break
            d = os.path.join(OUT, h, r['id'])
            if os.path.exists(os.path.join(d, 'done')): continue
            os.makedirs(d, exist_ok=True)
            pf = os.path.join(d, 'page.html')
            if os.path.exists(pf) and os.path.getsize(pf) > 200000:   # 이미 받은 페이지(전체)는 다시 받지 않음
                html = open(pf, encoding='utf-8').read()
            else:
                try:
                    html = get(r['url']).decode('utf-8', 'ignore')
                except urllib.error.HTTPError as e:
                    print('  HTTP', e.code, r['product'], flush=True)
                    if e.code in (403, 429): dead.add(h); print('  막힘 — 이 가게는 멈춤', flush=True)
                    else: open(os.path.join(d, 'done'), 'w').write(str(e.code))
                    continue
                except Exception as e:
                    print('  ERR', r['product'], e, flush=True); continue
            seg, imgs = detail_imgs(html, r['url'])
            open(os.path.join(d, 'page.html'), 'w', encoding='utf-8').write(seg)
            nt = 0
            for j, u in enumerate(imgs[:8]):
                if nt >= 30: break
                try:
                    raw = get(u, r['url'])
                    if len(raw) > 15_000_000: continue
                    nt += tiles(raw, d, 'i%02d' % j)
                except urllib.error.HTTPError as e:
                    if e.code in (403, 429): dead.add(host(u)); break
                except Exception:
                    pass
                time.sleep(0.5)
            json.dump({'imgs': imgs[:8], 'tiles': nt}, open(os.path.join(d, 'meta.json'), 'w'))
            open(os.path.join(d, 'done'), 'w').write('ok')
            if k % 20 == 0: print('  ', k, r['product'], nt, flush=True)
            time.sleep(2)


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    os.makedirs(OUT, exist_ok=True)
    if cmd == 'list':
        rows = rpc('yarn_fill_list', {'p_key': open(KEYF).read().strip()})
        json.dump(rows, open(os.path.join(OUT, 'list.json'), 'w', encoding='utf-8'), ensure_ascii=False)
        from collections import Counter
        print(len(rows), Counter(host(r['url']) for r in rows).most_common(12))
    elif cmd == 'fetch':
        fetch(sys.argv[2:] or HOSTS)
    else:
        print(__doc__)
