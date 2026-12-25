# -*- coding: utf-8 -*-
"""중국(cn) 추가 브랜드 수집 스크립트들이 같이 쓰는 도구.
   결과 자리: resources/yarn_world/cn/<key>/yarns.json + img/ (저장소에 올리지 않음)
   요청·사진 저장은 _world.py 것을 그대로 쓴다(차례로 한 번씩 · 403/429 면 멈춤 · JPEG 800px 85)."""
import os, json, datetime
import _world
from _world import fetch, get, txt, slugify, fix_url, save_jpg, color_file, write, summary, Blocked  # noqa
from _tw import num_g, num_m, fibers, nk  # noqa  (g·克 / m·米 읽기, 범위는 읽지 않음)

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'resources', 'yarn_world', 'cn')
_world.PAUSE = 0.5
TODAY = datetime.date.today().isoformat()


def out_dir(key):
    d = os.path.join(ROOT, key)
    os.makedirs(os.path.join(d, 'img'), exist_ok=True)
    return d


def record(brand, slug, name, url, brand_zh=None):
    return {'country': 'CN', 'brand': brand, 'brand_zh': brand_zh, 'slug': slug, 'name': name, 'source_url': url,
            'spec_raw': {}, 'ball_g': None, 'ball_m': None, 'fibers': {}, 'fibers_raw': None,
            'needle_knit': None, 'needle_crochet': None, 'gauge': None, 'weight_class_raw': None,
            'price_raw': None, 'img_main_file': None, 'img_colors_file': None, 'colors': [],
            'factory_id': None, 'checked_at': TODAY}


def load_done(d):
    p = os.path.join(d, 'yarns.json')
    if os.path.exists(p):
        try:
            return {y['slug']: y for y in json.load(open(p, encoding='utf-8'))}
        except Exception:
            pass
    return {}
