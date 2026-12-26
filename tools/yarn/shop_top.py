# -*- coding: utf-8 -*-
"""가게별 후기 수 상위 실의 자세한 자료 — 가격·색 수·품절 색·최근 후기 흐름·후기 글.

  python tools/yarn/shop_top.py fetch    # fill/_top/top.json 의 실: 상품 페이지(없으면) + 후기 흐름
  python tools/yarn/shop_top.py report   # fill/_top/report.json

· 상품 페이지에 공개된 것만 읽는다. 후기 쪽 넘기기(page_4=)는 robots 가 허용한 청송만 — 쎄비·앵콜스는 막혀 있어
  후기 게시판 첫 쪽(15건)만, 바늘이야기는 상품 페이지에 실린 10건만.
· 그래서 '최근 6개월 후기 수'는 청송만 실제로 센 값이고 나머지는 최근 N건이 며칠 사이였는지로 어림한 값(est)이다.
"""
import sys, os, re, json, time, datetime, urllib.error
import fill_fetch as F

D = os.path.join(F.OUT, '_top')
TODAY = datetime.date(2026, 12, 26)
CUT = (TODAY - datetime.timedelta(days=183)).isoformat()
BAD = re.compile(r'끊어|끊김|매듭|보풀|털\s*빠|빠짐|갈라|냄새|불량|아쉬|아쉽|별로|실망|다르|달라|얇|거칠|까슬|따가|엉킴|엉켜|풀림|늦|누락|오배송|적어|모자라|비싸|환불|교환')


def clean(x):
    x = re.sub(r'<script.*?</script>|<style.*?</style>|<svg.*?</svg>', '', x, flags=re.S)
    x = re.sub(r'<[^>]+>', '|', x).replace('&nbsp;', ' ').replace('&amp;', '&')
    return re.sub(r'[\s|]*\|[\s|]*', '|', x)


def rows(c):
    """번호|…|날짜 로 이어지는 후기 줄(첫 묶음만 — 뒤의 상품문의 묶음은 뺌)."""
    out = []
    for m in re.finditer(r'\|(\d{1,6})\|((?:[^|]*\|){1,4}?)(20\d\d-\d\d-\d\d)', c):
        n = int(m.group(1)); body = m.group(2).strip('|')
        if out and n != out[-1][0] - 1:
            if len(out) >= 2: break
            out = []
        out.append((n, m.group(3), body))
    return out


def page(t, k):
    f = os.path.join(D, '%s_p%d.html' % (t['id'], k))
    if os.path.exists(f): return open(f, encoding='utf-8').read()
    u = t['url'] + ('&' if '?' in t['url'] else '?') + 'page_4=%d' % k
    h = F.get(u).decode('utf-8', 'ignore'); open(f, 'w', encoding='utf-8').write(h); time.sleep(2)
    return h


def fetch():
    top = json.load(open(os.path.join(D, 'top.json'), encoding='utf-8'))
    for t in top:
        h = t['shop']
        try:
            if h == 'tgesil.com':                     # robots: 전부 허용 → 6개월 전 후기가 있는 쪽을 찾아간다
                lo, hi = 1, 2
                while hi < 4000:
                    r = rows(clean(page(t, hi)))
                    if not r or r[-1][1] < CUT: break
                    lo, hi = hi, hi * 2
                while hi - lo > 1:
                    mid = (lo + hi) // 2
                    r = rows(clean(page(t, mid)))
                    if not r or r[-1][1] < CUT: hi = mid
                    else: lo = mid
                t['pages'] = [lo, hi]
            elif h in ('www.sevy.co.kr', 'ancalls.com'):
                f = os.path.join(D, t['id'] + '_list.html')
                if not os.path.exists(f):
                    pn = re.search(r'product_no=(\d+)', t['url']) or re.search(r'/(\d+)/?(?:category|$|\?)', t['url'])
                    u = 'https://%s/board/review/list.html?board_no=4&link_product_no=%s' % (h, pn.group(1))
                    open(f, 'w', encoding='utf-8').write(F.get(u).decode('utf-8', 'ignore')); time.sleep(2)
        except urllib.error.HTTPError as e:
            print('HTTP', e.code, h, t['product'], flush=True)
            if e.code in (403, 429): print('막힘 — 멈춤'); break
        print('ok', h, t['product'][:20], t.get('pages'), flush=True)
    json.dump(top, open(os.path.join(D, 'top.json'), 'w', encoding='utf-8'), ensure_ascii=False)


def options(s):
    m = re.search(r"option_stock_data = '(.*?)';", s, re.S)
    if not m: return None
    try:
        d = json.loads(json.loads('"' + m.group(1) + '"'))
    except Exception:
        return None
    out = []
    for v in d.values():
        name = v.get('option_value') or ''
        out.append((name, v.get('stock_number'), v.get('is_selling'), v.get('is_display'), v.get('use_stock'), v.get('is_soldout') if 'is_soldout' in v else None))
    return out


def report():
    top = json.load(open(os.path.join(D, 'top.json'), encoding='utf-8'))
    rep = []
    for t in top:
        h = t['shop']; s = open(os.path.join(D, t['id'] + '.html'), 'rb').read().decode('utf-8', 'ignore'); c = clean(s)
        o = {'shop': h, 'product': t['product'], 'total': t['reviews']}
        pm = re.search(r'"price"\s*:\s*"?([\d.]+)', s) or re.search(r"product_price = '(\d+)'", s)
        o['price'] = int(float(pm.group(1))) if pm else None
        if h == 'www.banul.co.kr':
            dist = re.search(r'아주만족\|\((\d+)\)\|만족\|\((\d+)\)\|보통\|\((\d+)\)\|미흡\|\((\d+)\)\|불만족\|\((\d+)\)', c)
            o['dist'] = [int(x) for x in dist.groups()] if dist else None
            rv = re.findall(r'등록일 : (20\d\d-\d\d-\d\d)\|([★|]+)\|[^|]*\|(?:구매한 옵션\|([^|]*)\|)?([^|]*)', c)
            o['recent'] = [(d, st.count('★'), (op or '').split(':')[-1].strip(), tx) for d, st, op, tx in rv]
            sel = re.findall(r'<option[^>]*value="[^"]+"[^>]*>([^<]+)</option>', s)
            cols = [x.strip() for x in sel if re.match(r'\s*\d{2,3}\s', x) or re.match(r'\s*[A-Z]?\d{2,4}[ .]', x)]
            o['colors'] = len(set(re.sub(r'\s*[\[(].*$', '', x) for x in cols)) or None
            o['soldout'] = sorted(set(re.sub(r'\s*[\[(].*$', '', x) for x in cols if '품절' in x))[:12]
        else:
            op = options(s)
            if op:
                o['colors'] = len(op)
                o['soldout'] = [n for n, st, sell, disp, use, so in op if sell == 'F' or (use == 'T' and (st or 0) <= 0)][:15]
                st = sorted([(st, n) for n, st, sell, disp, use, so in op if use == 'T' and isinstance(st, int) and st > 0])
                o['low_stock'] = [n for _, n in st[:6]]
            r1 = rows(c); o['recent'] = [(d, None, '', b.split('|')[-2] if b.count('|') >= 1 else b) for n, d, b in r1]
            if h == 'tgesil.com' and t.get('pages'):
                top_n = r1[0][0] if r1 else None; first_old = None
                for k in range(max(1, t['pages'][0]), t['pages'][1] + 1):
                    for n, d, b in rows(clean(page(t, k))):
                        if d < CUT and first_old is None: first_old = n
                if top_n and first_old: o['six_months'] = top_n - first_old
                elif top_n and t['pages'][1] >= 4000: o['six_months'] = top_n
            else:
                f = os.path.join(D, t['id'] + '_list.html')
                if os.path.exists(f):
                    lc = clean(open(f, encoding='utf-8').read())
                    lr = re.findall(r'\|([^|]{2,90})\|([^|]{1,12}\*+[^|]*)\|(20\d\d-\d\d-\d\d)\|', lc)
                    seen = set(); uniq = []
                    for tx, who, d in lr:
                        if (who, d, tx[:20]) in seen: continue      # 같은 분이 색마다 같은 글을 올린 것은 한 번으로
                        seen.add((who, d, tx[:20])); uniq.append((d, None, '', tx))
                    o['list'] = uniq
        rec = o.get('list') or o.get('recent') or []
        if 'six_months' not in o and len(rec) >= 3:
            ds = sorted(x[0] for x in rec)
            span = (TODAY - datetime.date.fromisoformat(ds[0])).days + 1
            o['est'] = {'n': len(rec), 'days': span, 'six_months': round(len(rec) / span * 183) if span <= 183 else sum(1 for x in ds if x >= CUT)}
        o['bad'] = [x[3][:60] for x in rec if BAD.search(x[3])]
        o['opts_in_reviews'] = [x[2] for x in rec if x[2]]
        rep.append(o)
    json.dump(rep, open(os.path.join(D, 'report.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    for o in rep:
        print('##', o['shop'], '|', o['product'][:24], '| 후기', o['total'], '| 가격', o['price'], '| 색', o.get('colors'), '| 6개월', o.get('six_months'), o.get('est'), '| 분포', o.get('dist'))
        print('   품절', o.get('soldout'), '| 재고 적음', o.get('low_stock'))
        print('   후기 속 색', o['opts_in_reviews'], '| 걸린 말', o['bad'])


if __name__ == '__main__':
    {'fetch': fetch, 'report': report}.get(sys.argv[1] if len(sys.argv) > 1 else '', lambda: print(__doc__))()
