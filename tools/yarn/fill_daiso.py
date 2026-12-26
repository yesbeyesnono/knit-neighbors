# -*- coding: utf-8 -*-
"""한국 실 사전 빈칸 채우기 — 다이소몰 상품 설명 글(게이지·권장 바늘·만들기 좋은 것)을 읽어 빈칸에.

  python tools/yarn/fill_daiso.py         # 받기(요청 사이 10초 — robots 의 Crawl-delay) + fill/daiso.json
  python tools/yarn/fill_daiso.py put     # 서버에(빈칸에만)
다이소 페이지에는 길이가 없다. 소재는 '울 30% 함유'처럼 일부만 적혀 있어 넣지 않는다.
"""
import sys, os, re, json, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fill_fetch as F
import fill_parse as P

H = 'www.daisomall.co.kr'


def text(html):
    m = re.search(r'<meta[^>]+(?:name|property)="(?:og:)?description"[^>]+content="([^"]+)"', html)
    t = re.sub(r'<script.*?</script>', ' ', html, flags=re.S); t = re.sub(r'<[^>]+>', ' ', t); t = re.sub(r'\s+', ' ', t)
    i = t.find('카테고리: 뜨개실')
    body = t[i:i + 700] if i > 0 else ''
    j = body.find('[가격')
    return ((m.group(1) + ' ') if m else '') + (body[:j] if j > 0 else body)


def parse(t):
    t = t.split('[가격')[0]
    f = {}
    m = re.search(r'(\d{1,2}(?:\.\d)?)\s*코\s*[xX×/]\s*(\d{1,2}(?:\.\d)?)\s*단', t)
    if m and re.search(r'10\s*cm', t): f['gauge'] = '%s코 %s단 (10cm 평방 메리야스뜨기)' % (m.group(1), m.group(2))
    m = re.search(r'(\d{1,2}(?:\.\d)?)\s*(?:mm)?\s*(?:~\s*(\d{1,2}(?:\.\d)?))?\s*mm\s*(코바늘|대바늘|바늘)', t) or \
        re.search(r'(?:권장\s*(?:사용\s*)?바늘|바늘\s*(?:사이즈|굵기))\s*:?\s*(\d{1,2}(?:\.\d)?)\s*(?:mm)?\s*(?:~\s*(\d{1,2}(?:\.\d)?))?\s*mm()', t)
    if m:
        v = ('%s~%smm' % (m.group(1), m.group(2))) if m.group(2) else '%smm' % m.group(1)
        f['needle_crochet' if m.group(3) == '코바늘' else 'needle_knit'] = v
    m = re.search(r'길이\s*:?\s*약?\s*(\d{2,4})\s*m(?!m)', t)
    if m: f['ball_m'] = int(m.group(1))
    m = re.search(r'((?:[가-힣A-Za-z]+\s*\d{1,3}\s*%\s*,?\s*)+)', t)
    if m:
        fb = P.fibers([m.group(1)])
        if fb: f['fibers'] = fb
    us = [u for u, rx in P.USE if u not in ('의류', '아기용품', '여름 의류·소품') and re.search(rx, t)]
    if us: f['use_tags'] = us
    return f


def main():
    rows = [r for r in json.load(open(os.path.join(F.OUT, 'list.json'), encoding='utf-8')) if F.host(r['url']) == H]
    d = os.path.join(F.OUT, H); os.makedirs(d, exist_ok=True)
    out = []
    for k, r in enumerate(rows):
        pf = os.path.join(d, r['id'] + '.txt')
        if not os.path.exists(pf):
            try:
                t = text(F.get(r['url']).decode('utf-8', 'ignore'))
            except Exception as e:
                print('ERR', r['product'], e, flush=True)
                if getattr(e, 'code', 0) in (403, 429): print('막힘 — 멈춤'); break
                time.sleep(10); continue
            open(pf, 'w', encoding='utf-8').write(t); time.sleep(10)
        t = open(pf, encoding='utf-8').read()
        f = parse(t)
        f = {k2: v for k2, v in f.items() if not r.get(k2)}
        if f: f.update(id=r['id'], src='page-text:' + H, _p=r['product']); out.append(f)
        if k % 10 == 0: print(k, r['product'], f, flush=True)
    json.dump(out, open(os.path.join(F.OUT, 'daiso.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    from collections import Counter
    print(len(rows), 'fills', len(out), dict(Counter(k for f in out for k in f if k not in ('id', 'src', '_p'))))


if __name__ == '__main__':
    if sys.argv[1:] == ['put']:
        rows = [{k: v for k, v in f.items() if k != '_p'} for f in json.load(open(os.path.join(F.OUT, 'daiso.json'), encoding='utf-8'))]
        print(F.rpc('yarn_fill_put', {'p_key': open(F.KEYF).read().strip(), 'p_rows': rows}))
    else:
        main()
