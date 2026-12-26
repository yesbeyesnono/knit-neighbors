# -*- coding: utf-8 -*-
"""가게 상품 페이지에 적힌 후기 수를 모은다 — '많이 팔리는 실'을 가늠하는 바깥 자료.

  python tools/yarn/shop_reviews.py        # fill/list.json 의 실 → fill/reviews.json

· 받아 둔 페이지(fill/<가게>/<id>/page.html)에 후기 수가 있으면 그것을 쓰고, 없을 때만 상품 페이지를 한 번 받는다(2초 간격).
· 정렬 주소(?sort=)는 가게 robots 가 막아 쓰지 않는다 — 상품 페이지에 공개된 숫자만.
· 403·429 가 나오면 그 가게는 멈춘다. 쿠팡·네이버·솜솜뜨개는 읽지 않는다.
· 후기 수는 판매량이 아니다(오래 판 상품·후기 적립금이 큰 가게가 유리) — 가게 안에서의 순서로만 볼 것.
"""
import os, re, json, time, urllib.error
import fill_fetch as F

HOSTS = ['tgesil.com', 'ancalls.com', 'www.sevy.co.kr', 'mimisalon.kr', 'sieunmom.com', 'www.banul.co.kr', 'www.nakyang.store']
OUTF = os.path.join(F.OUT, 'reviews.json')


def count(html, h):
    if h == 'www.banul.co.kr':
        m = re.search(r'\(\s*(\d[\d,]*)\s*개\s*\)', html)
    elif h == 'www.nakyang.store':
        m = re.search(r'상품후기\s*(\d[\d,]*)', html)
    else:
        m = re.search(r'"reviewCount"\s*:\s*"?(\d+)', html) or re.search(r'review-count--(\d+)', html) or re.search(r'data-df-review-count="(\d+)"', html)
    return int(m.group(1).replace(',', '')) if m else None


def main():
    rows = json.load(open(os.path.join(F.OUT, 'list.json'), encoding='utf-8'))
    out = json.load(open(OUTF, encoding='utf-8')) if os.path.exists(OUTF) else {}
    dead = set(); n = 0
    for r in rows:
        h = F.host(r['url'])
        if h not in HOSTS or h in dead or r['id'] in out: continue
        c = None
        pf = os.path.join(F.OUT, h, r['id'], 'page.html')
        if os.path.exists(pf):
            c = count(open(pf, encoding='utf-8').read(), h)
        if c is None:
            try:
                raw = F.get(r['url'])
                html = raw.decode('utf-8', 'ignore')
                c = count(html, h)
            except urllib.error.HTTPError as e:
                print('HTTP', e.code, h, r['product'], flush=True)
                if e.code in (403, 429): dead.add(h); print('막힘 — 멈춤', h, flush=True)
                continue
            except Exception as e:
                print('ERR', r['product'], e, flush=True); continue
            time.sleep(2)
        out[r['id']] = {'shop': h, 'brand': r.get('brand'), 'product': r['product'], 'url': r['url'], 'reviews': c}
        n += 1
        if n % 50 == 0:
            json.dump(out, open(OUTF, 'w', encoding='utf-8'), ensure_ascii=False); print(n, flush=True)
    json.dump(out, open(OUTF, 'w', encoding='utf-8'), ensure_ascii=False)
    print('모음', len(out), '후기 수 있음', sum(1 for v in out.values() if v['reviews'] is not None))


if __name__ == '__main__':
    main()
