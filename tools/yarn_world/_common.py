# -*- coding: utf-8 -*-
"""해외 실 수집 스크립트들이 같이 쓰는 작은 도구(요청·글 다듬기·규격 숫자 읽기)."""
import re, html, os, subprocess, time, unicodedata, io

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36"
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'resources', 'yarn_world', 'jp')


class Blocked(Exception):
    pass


def get(u, binary=False, enc='utf-8', pause=0.5):
    """차례로 한 번씩, 실패하면 3번까지. 403·429 는 막힌 것으로 보고 멈춘다(돌아가지 않음)."""
    for _ in range(3):
        r = subprocess.run(['curl', '-s', '-L', '-m', '60', '-A', UA, '-w', '\n%{http_code}', u], capture_output=True)
        time.sleep(pause)
        body, _, code = r.stdout.rpartition(b'\n')
        code = code.decode('ascii', 'ignore').strip()
        if code in ('403', '429'):
            raise Blocked('%s -> %s' % (u, code))
        if r.returncode == 0 and code == '200' and body:
            return body if binary else body.decode(enc, 'ignore')
        if code == '404':
            break
        time.sleep(2)
    return b'' if binary else ''


def txt(s):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s or ''))).strip()


def nk(s):
    return unicodedata.normalize('NFKC', s or '')


def fibers(s):
    """'毛 100%' · 'アクリル80%、ベビーアルパカ20%' → {이름: 퍼센트}. 이름은 사이트에 적힌 그대로."""
    out = {}
    for n, p in re.findall(r'([^\s、,，/／・%％\d（）()：:]+)\s*(?:[（(][^）)]*[）)])?\s*(\d+(?:\.\d+)?)\s*[%％]', s or ''):
        out[n] = float(p) if '.' in p else int(p)
    return out


def num_g(s):
    """포장 글에서 g. 범위(40〜50g)면 읽지 않는다. 5~1000 밖이면 None."""
    t = nk(s)
    if re.search(r'\d\s*[~〜\-－]\s*\d+(?:\.\d+)?\s*g', t): return None
    m = re.search(r'(\d+(?:\.\d+)?)\s*g(?![a-z])', t, re.I)
    v = float(m.group(1)) if m else None
    return v if v is not None and 5 <= v <= 1000 else None


def num_m(s):
    """포장 글에서 m(mm·cm 는 아님). 범위면 읽지 않는다. 5~3000 밖이면 None."""
    t = nk(s)
    if re.search(r'\d\s*[~〜\-－]\s*\d+(?:\.\d+)?\s*m(?![a-z])', t): return None
    m = re.search(r'(?<![\d.])(\d+(?:\.\d+)?)\s*m(?![a-z])', t)
    v = float(m.group(1)) if m else None
    return v if v is not None and 5 <= v <= 3000 else None


def ext_of(u, default='.jpg'):
    e = os.path.splitext(u.split('?')[0])[1].lower()
    return e if e in ('.jpg', '.jpeg', '.png', '.gif', '.webp') else default


def save_img(u, d, name, pause=0.4):
    """이미 있으면 다시 받지 않는다. 돌려주는 값: yarns.json 에 적을 상대 경로 또는 None."""
    p = os.path.join(d, 'img', name)
    if not os.path.exists(p) or os.path.getsize(p) == 0:
        b = get(u, True, pause=pause)
        if not b or b[:1] == b'<': return None
        open(p, 'wb').write(b)
    return 'img/' + name


def slugify(s):
    return re.sub(r'[^0-9a-z]+', '-', nk(s).lower()).strip('-')
