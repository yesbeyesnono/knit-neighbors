# -*- coding: utf-8 -*-
"""일본 스키 모사(スキー毛糸 / 元廣) 수집 — 지금은 수집하지 못함(2026-12-25 확인).
   · 공식 사이트 skiyarn.com 에는 상품(실) 목록 페이지가 없다(소개·소식·SNS 링크뿐, sitemap 도 4쪽).
   · motohiro.co.jp(운영 회사)에도 실 목록이 없다.
   · 실 정보가 있는 공식 온라인 스토어 skiyarn-mstores.com(STORES)은 자동 접근에 403 + 'Captcha Challenge' 를 돌려준다.
   → 막힌 것을 돌아가지 않는다. 이 스크립트는 접근 가능 여부만 확인하고, 막혀 있으면 아무것도 쓰지 않고 끝낸다.
   실행: python tools/yarn_world/ski.py"""
import subprocess, sys
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36"
STORE = 'https://skiyarn-mstores.com/'

def main():
    r = subprocess.run(['curl', '-s', '-L', '-m', '40', '-A', UA, '-w', '\n%{http_code}', STORE], capture_output=True)
    body, _, code = r.stdout.rpartition(b'\n')
    if code != b'200' or b'Captcha' in body:
        print('BLOCKED - stop: %s -> HTTP %s%s' % (STORE, code.decode(), ' (captcha)' if b'Captcha' in body else ''))
        sys.exit(2)
    print('store is reachable now (HTTP 200) - a parser for its item pages still has to be written')

if __name__ == '__main__': main()
