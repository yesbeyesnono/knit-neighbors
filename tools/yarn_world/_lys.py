# -*- coding: utf-8 -*-
"""북미 뜨개 가게(LYS) 브랜드 수집 스크립트들이 같이 쓰는 도구.
   - 공식 사이트의 공개 페이지만, 차례로 한 번씩(기본 0.4초 쉼, robots.txt 의 Crawl-delay 가 있으면 그만큼), 3번까지 다시 시도.
   - 403·429·봇 확인 화면은 막힌 것으로 보고 멈춘다(돌아가지 않음).
   - 사진은 JPEG, 긴 변 800px 이하, 품질 85. 이미 있으면 받지 않는다."""
import re, html, os, subprocess, time, io, json, sys

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"
WORLD = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'resources', 'yarn_world', 'world')
OZ_G, YD_M = 28.349523125, 0.9144


class Blocked(Exception):
    pass


def get(u, binary=False, pause=0.4, enc='utf-8'):
    code = ''
    for _ in range(3):
        r = subprocess.run(['curl', '-s', '-L', '-m', '90', '-A', UA, '-w', '\n%{http_code}', u], capture_output=True)
        time.sleep(pause)
        body, _, code = r.stdout.rpartition(b'\n')
        code = code.decode('ascii', 'ignore').strip()
        if code in ('403', '429'):
            raise Blocked('%s -> %s' % (u, code))
        if r.returncode == 0 and code == '200' and body:
            return body if binary else body.decode(enc, 'ignore')
        if code in ('404', '410'):
            break
        time.sleep(3)
    return b'' if binary else ''


def cached(cd, name, u, pause=0.4, enc='utf-8'):
    """HTML 을 _cache 에 두고 다시 돌릴 때는 읽지 않는다."""
    p = os.path.join(cd, name)
    if os.path.exists(p) and os.path.getsize(p) > 0:
        return open(p, encoding='utf-8', errors='ignore').read()
    s = get(u, pause=pause, enc=enc)
    if s: open(p, 'w', encoding='utf-8').write(s)
    return s


def txt(s):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s or ''))).replace('\xa0', ' ').strip()


def fibers_pct(s):
    """'94% Acrylic, 6% Rayon' → {'Acrylic':94,'Rayon':6}. 이름은 사이트 그대로."""
    out = {}
    for p, n in re.findall(r'(\d+(?:\.\d+)?)\s*%\s*([A-Za-z][A-Za-z \-\'®™/]*?)(?=\s*(?:,|;|\.|&|\(|\)|\||/ | and |\d|$))', s or ''):
        n = n.strip(' -/')
        if n and n not in out: out[n] = float(p) if '.' in p else int(p)
    return out


def rng(v, lo, hi):
    return v if v is not None and lo <= v <= hi else None


def num(pat, s):
    m = re.search(pat, s or '', re.I)
    return float(m.group(1).replace(',', '')) if m else None


N = r'(\d+(?:,\d{3})*(?:\.\d+)?)'


def putup(s):
    """포장 글('3.5 oz / 100 g · 219 yds / 200 m')에서 (g, m, 환산했는지). g·m 이 적혀 있으면 그대로, oz·yd 만 있으면 정확히 환산."""
    s = (s or '').replace('\xa0', ' ')
    conv = False
    g = num(N + r'\s*(?:g|gr|grs|gm|gms|grams?)\b', s)
    if g is None:
        kg = num(N + r'\s*kg\b', s)
        if kg is not None: g = kg * 1000
    if g is None:
        oz = num(N + r'\s*(?:oz|ounces?)\b', s)
        if oz is not None: g = round(oz * OZ_G, 1); conv = True
    m = num(N + r'\s*(?:m|mt|mts|meters?|metres?)\b', s)
    if m is None:
        yd = num(N + r'\s*(?:yds?|yards?|yrds?)\b', s)
        if yd is not None: m = round(yd * YD_M, 1); conv = True
    return rng(g, 5, 1000), rng(m, 5, 3000), conv


def save_jpg(u, d, name, pause=0.4):
    from PIL import Image
    p = os.path.join(d, 'img', name)
    if os.path.exists(p) and os.path.getsize(p) > 0: return 'img/' + name
    if not u: return None
    b = get(u, True, pause=pause)
    if not b or b[:1] == b'<': return None
    try:
        im = Image.open(io.BytesIO(b))
        if im.mode in ('RGBA', 'LA', 'P'):
            im = im.convert('RGBA'); bg = Image.new('RGB', im.size, (255, 255, 255)); bg.paste(im, mask=im.split()[-1]); im = bg
        else:
            im = im.convert('RGB')
        im.thumbnail((800, 800), Image.LANCZOS)
        im.save(p, 'JPEG', quality=85)
    except Exception as e:
        print('   img fail', name, e, flush=True); return None
    return 'img/' + name


def safe(s):
    return re.sub(r'[^0-9A-Za-z]+', '-', s or '').strip('-')[:60]


def color_files(y, d, slug, pause=0.4):
    """색마다 <slug>_c<번호 또는 이름>.jpg. 같은 이름이 겹치면 뒤에 순번."""
    used = set()
    for c in y['colors']:
        n = safe(c.get('no') or '') or safe(c.get('name') or '') or 'x'
        b, k = n, 2
        while n.lower() in used: n = '%s-%d' % (b, k); k += 1
        used.add(n.lower())
        c['img_file'] = save_jpg(c['img'], d, '%s_c%s.jpg' % (slug, n), pause) if c.get('img') else None


def setup(key):
    try: sys.stdout.reconfigure(encoding='utf-8')
    except Exception: pass
    d = os.path.join(WORLD, key); cd = os.path.join(d, '_cache')
    os.makedirs(os.path.join(d, 'img'), exist_ok=True); os.makedirs(cd, exist_ok=True)
    return d, cd


def finish(key, out, d):
    json.dump(out, open(os.path.join(d, 'yarns.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    n = sum(len(y['colors']) for y in out)
    f = sum(1 for y in out for c in y['colors'] if c.get('img_file'))
    mb = sum(os.path.getsize(os.path.join(d, 'img', x)) for x in os.listdir(os.path.join(d, 'img'))) / 1e6
    print('%s: yarns %d · g+m %d · fibers %d · colours %d · swatch files %d · main %d · img %.1f MB' % (
        key, len(out), sum(1 for y in out if y['ball_g'] and y['ball_m']), sum(1 for y in out if y['fibers']), n, f,
        sum(1 for y in out if y.get('img_main_file')), mb), flush=True)
