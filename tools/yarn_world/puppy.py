# -*- coding: utf-8 -*-
"""일본 Puppy(パピー) 공식 사이트(puppyarn.com)의 손뜨개 실 규격·사진 수집.
   온라인 스토어(/shop/)가 점검 중이라 색상별 사진은 없음 — 공식 'パピークラブ' 의 계절별 일람표 두 장만 읽는다.
   목록: puppyclub/etc/autumn-winter.htm · puppyclub/etc/spring-summer.htm (표에 머리글 줄이 없어 spec_raw 의 이름표는 이 스크립트가 붙임)
   결과: resources/yarn_world/jp/puppy/yarns.json + img/ (저장소에 올리지 않음)
   실행: python tools/yarn_world/puppy.py"""
import re, html, json, os, subprocess, time, unicodedata
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36"
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'resources', 'yarn_world', 'jp', 'puppy')
BASE = 'https://www.puppyarn.com/puppyclub/etc/'
LISTS = [('秋冬', BASE + 'autumn-winter.htm'), ('春夏', BASE + 'spring-summer.htm')]
COLS = ['価格', '品質', '重さ', '糸長', '太さ', '使用針', 'ゲージ', '色数']   # 표의 열 순서(머리글 없음)

def get(u, binary=False):
    for _ in range(3):
        r = subprocess.run(['curl', '-s', '-L', '-m', '40', '-A', UA, '-w', '\n%{http_code}', u.replace(' ', '%20')], capture_output=True)
        body, _, code = r.stdout.rpartition(b'\n')
        code = code.decode('ascii', 'ignore').strip()
        if code in ('401', '403', '429'): raise SystemExit('blocked %s %s - stop' % (code, u))
        if r.returncode == 0 and code == '200' and body:
            return body if binary else body.decode('cp932', 'ignore')
        if code == '404': break
        time.sleep(2)
    return b'' if binary else ''

def cell(x):
    x = re.sub(r'(?i)<br\s*/?>', '\n', x)
    x = html.unescape(re.sub(r'(?s)<[^>]+>', '', x))
    return [re.sub(r'[ \t\u3000]+', ' ', l).strip() for l in x.split('\n') if l.strip()]

def nk(s): return unicodedata.normalize('NFKC', s)
def num(s): return float(s) if '.' in s else int(s)

def fibers(lines):
    out = {}
    for l in lines:
        if re.match(r'^[（(]', l): continue                      # (ﾗﾑｽﾞｳｰﾙ100%使用) 같은 보충 설명 줄
        l2 = re.sub(r'[（(][^（()）]*[)）]', '', l)
        for n, p in re.findall(r'([^\s、,，%％\d.]+)\s*(\d+(?:\.\d+)?)\s*[%％]', l2):
            out[n] = num(p)
    return out

def main():
    os.makedirs(os.path.join(D, 'img'), exist_ok=True)
    out, by = [], {}
    for season, lu in LISTS:
        t = get(lu); time.sleep(0.5)
        if not t: print('could not read', lu); continue
        for r in re.findall(r'(?is)<tr[^>]*>(.*?)</tr>', t):
            cells = re.findall(r'(?is)<td[^>]*>(.*?)</td>', r)
            im = re.search(r'(?i)<img src="([^"]+)"', cells[0]) if cells else None
            if len(cells) < 9 or not im: continue
            src = im.group(1)
            pid = re.match(r'img/(\d{6,})', src)
            slug = pid.group(1) if pid else re.sub(r'\W+', '_', src)
            if slug in by:
                if season not in by[slug]['season']: by[slug]['season'].append(season)
                continue
            c = [cell(x) for x in cells[1:]]
            if len(c) == 8: c = c[:6] + [[]] + c[6:]            # 게이지 칸이 없는 줄(引き揃え용 실)
            name_lines = c[0]
            origin = next((l for l in name_lines[1:] if re.match(r'^[（(].*[)）]$', l)), None)
            name = name_lines[0] if name_lines else ''
            spec = {'品名': ' '.join(name_lines)}
            for k, v in zip(COLS, c[1:]):
                if v: spec[k] = ' '.join(v)
            g = re.search(r'(\d+(?:\.\d+)?)\s*g', nk(spec.get('重さ', ''))); m = re.search(r'(\d+(?:\.\d+)?)\s*m(?!m)', nk(spec.get('糸長', '')))
            bg = float(g.group(1)) if g else None; bm = float(m.group(1)) if m else None
            if bg is not None and not 5 <= bg <= 1000: bg = None
            if bm is not None and not 5 <= bm <= 3000: bm = None
            nd = c[6]
            y = {
                'country': 'JP', 'brand': 'パピー', 'brand_en': 'Puppy', 'slug': slug, 'name': name, 'name_en': None,
                'source_url': lu, 'season': [season], 'lead': None, 'desc': None,
                'origin_raw': origin, 'spec_raw': spec, 'ball_g': bg, 'ball_m': bm,
                'fibers': fibers(c[2]), 'fibers_raw': ' '.join(c[2]) or None,
                'weight_class': spec.get('太さ'),
                'needle_knit': next((l for l in nd if l.startswith('棒針')), None),
                'needle_crochet': next((l for l in nd if l.startswith('かぎ針')), None),
                'needle_raw': spec.get('使用針'), 'gauge': spec.get('ゲージ'), 'price_raw': spec.get('価格'),
                'color_count_raw': spec.get('色数'),
                'img_main': BASE + src, 'img_main_file': None, 'colors': [], 'img_colors': None, 'img_colors_file': None,
            }
            ext = os.path.splitext(src)[1].lower() or '.jpg'
            p = os.path.join(D, 'img', slug + '_main' + ext)
            if not os.path.exists(p) or os.path.getsize(p) == 0:
                b = get(y['img_main'], True); time.sleep(0.5)
                if b and b.lstrip()[:1] != b'<': open(p, 'wb').write(b)
            if os.path.exists(p): y['img_main_file'] = 'img/' + slug + '_main' + ext
            by[slug] = y; out.append(y)
            print('  ', slug, name, bg, bm, y['fibers'], flush=True)
    json.dump(out, open(os.path.join(D, 'yarns.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('saved', len(out), 'g+m', sum(1 for y in out if y['ball_g'] and y['ball_m']),
          'fibers', sum(1 for y in out if y['fibers']), 'main img', sum(1 for y in out if y['img_main_file']), flush=True)

if __name__ == '__main__': main()
