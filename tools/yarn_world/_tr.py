# -*- coding: utf-8 -*-
"""남·동유럽(튀르키예·이탈리아·포르투갈) 실 수집 스크립트들이 같이 쓰는 작은 도구.
   _world.py 의 것을 그대로 쓰고, 쿠키가 필요한 사이트용 get 과 '%100 Polyester' 식 혼용률 읽기만 더한다."""
import re, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _world import fetch, txt, Blocked


def cget(u, extra=None, enc='utf-8'):
    """페이지(글). 3번까지. 403·429 는 막힌 것으로 보고 멈춘다(돌아가지 않음). extra = curl 옵션(쿠키 등)."""
    for _ in range(3):
        code, body = fetch(u, extra)
        if code in ('403', '429'):
            raise Blocked('%s -> %s' % (u, code))
        if code == '200' and body:
            return body.decode(enc, 'ignore')
        if code in ('404', '410'):
            return ''
        time.sleep(2)
    return ''


def fibers_any(s):
    """'%49 Wool %51 Acrylic' · '49% Wool, 51% Acrylic' · 'Wool 49% Acrylic 51%' → {이름: 퍼센트}. 이름은 적힌 그대로."""
    s = txt(s)
    out = {}
    if not s or '%' not in s:
        return out
    num = r'(\d+(?:[.,]\d+)?)'

    def put(n, p):
        n = n.strip(' -:;,./&+|').lstrip(')').rstrip('(').strip()
        if n.count('(') > n.count(')'):
            n += ')'
        if n and re.search(r'[^\W\d_]', n):
            p = p.replace(',', '.')
            out[n] = float(p) if '.' in p else int(p)
    if re.search(r'%\s*\d', s):                                   # %49 Wool
        for p, n in re.findall(r'%\s*' + num + r'\s*([^%\d]+?)(?=\s*(?:%|,|;|/|\||\+|\d|$))', s):
            put(n, p)
    elif re.match(r'\s*\d', s):                                   # 49% Wool
        for p, n in re.findall(num + r'\s*%\s*([^%\d]+?)(?=\s*(?:,|;|/|\||\+|\d|$))', s):
            put(n, p)
    else:                                                         # Wool 49%
        for n, p in re.findall(r'([^%\d,;/+|]+?)\s*' + num + r'\s*%', s):
            put(n, p)
    return out


def rng(v, lo, hi):
    return v if v is not None and lo <= v <= hi else None
