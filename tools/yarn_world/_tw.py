# -*- coding: utf-8 -*-
"""대만(tw) 실 수집 스크립트들이 같이 쓰는 도구.
   결과 자리: resources/yarn_world/tw/<key>/yarns.json + img/ (저장소에 올리지 않음)
   요청·사진 저장은 _world.py 것을 그대로 쓴다(차례로 한 번씩 · 403/429 면 멈춤 · JPEG 800px 85)."""
import re, os, json, unicodedata
import _world
from _world import fetch, get, txt, slugify, fix_url, save_jpg, color_file, write, summary, Blocked, post_json  # noqa

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'resources', 'yarn_world', 'tw')


def out_dir(key):
    d = os.path.join(ROOT, key)
    os.makedirs(os.path.join(d, 'img'), exist_ok=True)
    return d


def nk(s):
    return unicodedata.normalize('NFKC', s or '')


_RANGE = r'\d\s*[-–~～〜]\s*\d+(?:\.\d+)?\s*'
_G = r'(?:g|gm|gr|grams?|公克|克)(?![a-z])'
_M = r'(?:m|meters?|metres?|公尺|米)(?![a-z])'


def num_g(s):
    """적힌 무게(g·克·公克). 범위면 읽지 않는다. 5~1000 밖이면 None."""
    t = nk(txt(s))
    if re.search(_RANGE + _G, t, re.I): return None
    m = re.search(r'(\d+(?:\.\d+)?)\s*' + _G, t, re.I)
    v = float(m.group(1)) if m else None
    return v if v is not None and 5 <= v <= 1000 else None


def num_m(s):
    """적힌 길이(m·公尺·米 — mm·cm·碼 아님). 범위면 읽지 않는다. 5~3000 밖이면 None."""
    t = nk(txt(s))
    if re.search(_RANGE + _M, t, re.I): return None
    m = re.search(r'(?<![\d.])(\d+(?:\.\d+)?)\s*' + _M, t, re.I)
    v = float(m.group(1)) if m else None
    return v if v is not None and 5 <= v <= 3000 else None


def fibers(s):
    """'55% 駝羊毛 Alpaca 45% 羊毛 Wool' · '棉100%' · '50%羊毛 50%壓克力' → {이름: 퍼센트}. 이름은 적힌 그대로."""
    t = re.sub(r'\([^()]*\)', '', nk(txt(s)))        # 괄호 풀이는 빼고 읽는다
    t = re.sub(r'^[^\d%]{0,12}[:：]\s*(?=\d)', '', t.strip())   # '內容：99% 亞麻' 의 머리말
    out = {}
    first = re.search(r'\d+(?:\.\d+)?\s*%', t)
    if not first:
        return out
    head = t[:first.start()].strip(' :,、/')
    if not head:                                             # 퍼센트가 먼저
        for p, n in re.findall(r'(\d+(?:\.\d+)?)\s*%\s*([^%\d,;/|、+，。]+?)(?=\s*(?:[,;/|、+，。]|\d|$))', t):
            n = n.strip(' -:()')
            if n:
                out[n] = float(p) if '.' in p else int(p)
    else:                                                    # 이름이 먼저
        for n, p in re.findall(r'([^%\d,;/|、+，。:\s][^%\d,;/|、+，。:]*?)\s*(\d+(?:\.\d+)?)\s*%', t):
            n = n.strip(' -:()')
            if n:
                out[n] = float(p) if '.' in p else int(p)
    tot = sum(out.values())
    return out if out and tot <= 101 else ({} if tot > 101 else out)


def base_record(brand, slug, name, url, shop=None, imported=False):
    return {
        'country': 'TW', 'brand': brand, 'shop': shop, 'imported': imported, 'slug': slug, 'name': name,
        'source_url': url, 'lead': None, 'desc': None, 'spec_raw': {}, 'ball_g': None, 'ball_m': None,
        'fibers': {}, 'fibers_raw': None, 'needle_knit': None, 'needle_crochet': None, 'gauge': None,
        'weight_class_raw': None, 'price_raw': None, 'origin_raw': None,
        'img_main': None, 'img_main_file': None, 'img_colors': None, 'img_colors_file': None, 'colors': [],
    }


def load_done(d):
    """이어 하기: 이미 모은 실(slug → 기록)."""
    p = os.path.join(d, 'yarns.json')
    if os.path.exists(p):
        try:
            return {y['slug']: y for y in json.load(open(p, encoding='utf-8'))}
        except Exception:
            pass
    return {}
