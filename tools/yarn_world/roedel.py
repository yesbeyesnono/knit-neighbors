# -*- coding: utf-8 -*-
"""독일 Wolle Rödel 공식 쇼핑몰(wolle-roedel.com)의 자체 상표 실('Wolle Rödel …')만 규격·사진·색 수집.
   (같은 쇼핑몰이 파는 Rico Design · Lana Grossa · Schachenmayr 실은 넣지 않는다 — Rico 는 rico.py)
   목록: 상품 사이트맵에서 주소가 'wolle-roedel-…' 인 것(robots.txt 가 '/?…' 를 막아 쪽 넘김 주소는 쓰지 않는다)
   상세: Rico 와 같은 쇼핑몰 틀이라 rico.parse 를 그대로 쓴다(규격 표가 있는 것만 실로 본다)
   결과: resources/yarn_world/world/roedel/yarns.json + img/
   실행: python tools/yarn_world/roedel.py"""
import re, gzip, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _world import get, fetch, save_jpg, color_file, out_dir, write, summary, Blocked
import rico

KEY, BASE = 'roedel', 'https://www.wolle-roedel.com'
SKIP = re.compile(r'(knitpro|knit-pro|nadel|masche-no|karte|tasche|sohle|garnset|-set-|set$|anleitung|heft)', re.I)


def candidates():
    s = get(BASE + '/sitemap.xml')
    sm = re.search(r'<loc>\s*([^<]*product-sitemap[^<]*)', s)
    if not sm: raise Blocked('product sitemap not found')
    code, b = fetch(sm.group(1).strip())
    if code in ('403', '429'): raise Blocked(sm.group(1) + ' -> ' + code)
    try: x = gzip.decompress(b).decode('utf-8', 'ignore')
    except Exception: x = b.decode('utf-8', 'ignore')
    sl = [u.rstrip('/').split('/')[-1] for u in re.findall(r'<loc>\s*([^<\s]+)', x)]
    return sorted(set(u for u in sl if u.startswith('wolle-roedel-') and not SKIP.search(u)))


def main():
    d = out_dir(KEY)
    notes, out = [], []
    try:
        c = candidates()
        print('Wolle Rödel candidates', len(c), flush=True)
        for i, sl in enumerate(c):
            y, why = rico.parse(sl, BASE, 'Wolle Rödel')
            if not y:
                notes.append('skip %s: %s' % (sl, why)); continue
            if not y['name'].lower().startswith('wolle rödel'):
                notes.append('skip %s: not a house-brand name (%s)' % (sl, y['name'])); continue
            y['img_main_file'], _ = save_jpg([re.sub(r'/media/(.*)\.(\w+)$', r'/thumbnail/\1_800x800.\2', y['img_main'] or ''), y['img_main']] if y['img_main'] else None, d, sl + '_main.jpg')
            used = set()
            for col in y['colors']:
                col['img_file'], _ = save_jpg([col.pop('img_800'), col['img']], d, color_file(sl, col['no'], col['name'], used))
            out.append(y)
            print('  ', i, y['name'], y['ball_g'], y['ball_m'], len(y['colors']), y['origin_raw'], flush=True)
            write(d, out)
    except Blocked as e:
        notes.append('BLOCKED: %s' % e)
    write(d, out)
    summary(KEY, d, out, notes)


if __name__ == '__main__': main()
