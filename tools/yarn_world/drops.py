# -*- coding: utf-8 -*-
"""노르웨이 DROPS(Garnstudio) 공식 사이트(garnstudio.com) 털실 수집 — 지금은 접근 확인까지만.
   2026-12-25: 사이트가 자동 접근을 막는다(Cloudflare 확인 화면 'Just a moment…', HTTP 403,
   머리글 cf-mitigated: challenge — 첫 화면·목록·실 페이지 모두). 돌아가는 방법은 쓰지 않는다.
   그래서 실 페이지를 한 번도 읽지 못했고 읽는 부분(parse)은 만들지 않았다.
   막힘이 풀리면(또는 Garnstudio 의 허락·자료를 받으면) 아래 LIST 에서 실 주소를 모아 parse 를 채울 것.
   결과 자리: resources/yarn_world/world/drops/yarns.json + img/
   실행: python tools/yarn_world/drops.py  (열리는지 확인만 한다)"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import get, Blocked

LIST = 'https://www.garnstudio.com/yarns.php?cid=17'   # 실 목록(영어 화면). robots.txt 에서 막지 않는 주소
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'resources', 'yarn_world', 'world', 'drops')


def main():
    try:
        s = get(LIST)
    except Blocked as e:
        print('BLOCKED - stop (no data collected):', e); return
    if not s or 'Just a moment' in s:
        print('BLOCKED - challenge page or empty answer, stop'); return
    print('list page opened (%d bytes) - parser not written yet: read the page and fill parse()' % len(s))


if __name__ == '__main__': main()
