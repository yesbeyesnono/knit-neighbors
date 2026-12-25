# -*- coding: utf-8 -*-
"""일본 밖(world) 실 수집 스크립트들이 같이 쓰는 도구.
   결과 자리: resources/yarn_world/world/<key>/yarns.json + img/ (저장소에 올리지 않음)
   사진은 모두 JPEG · 긴 변 800px 이하 · 품질 85 로 바꿔 저장, 이미 있으면 다시 받지 않는다."""
import re, html, os, io, json, subprocess, time, urllib.parse

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36"
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'resources', 'yarn_world', 'world')
PAUSE = 0.4


class Blocked(Exception):
    pass


def fetch(u, extra=None, pause=PAUSE):
    """한 번 요청. (code, body bytes). 차례로 한 번씩만 부른다."""
    cmd = ['curl', '-s', '-L', '-m', '90', '-A', UA, '-w', '\n%{http_code}'] + (extra or []) + [u]
    r = subprocess.run(cmd, capture_output=True)
    time.sleep(pause)
    body, _, code = r.stdout.rpartition(b'\n')
    return code.decode('ascii', 'ignore').strip(), body


def get(u, enc='utf-8'):
    """페이지(글). 3번까지. 403·429 는 막힌 것으로 보고 멈춘다(돌아가지 않음)."""
    for _ in range(3):
        code, body = fetch(u)
        if code in ('403', '429'):
            raise Blocked('%s -> %s' % (u, code))
        if code == '200' and body:
            return body.decode(enc, 'ignore')
        if code in ('404', '410'):
            return ''
        time.sleep(2)
    return ''


def post_json(u, headers, body):
    """공개 검색 색인(사이트 화면이 쓰는 것)에 묻기."""
    extra = []
    for h in headers:
        extra += ['-H', h]
    extra += ['-d', json.dumps(body)]
    for _ in range(3):
        code, b = fetch(u, extra)
        if code in ('403', '429'):
            raise Blocked('%s -> %s' % (u, code))
        if code == '200' and b:
            return json.loads(b.decode('utf-8', 'ignore'))
        time.sleep(2)
    return {}


def txt(s):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s or ''))).strip()


def slugify(s):
    return re.sub(r'[^0-9a-z]+', '-', (s or '').lower()).strip('-')


def fix_url(u, base=''):
    """상대 주소·빈칸 든 주소를 받을 수 있는 주소로. '#…' 꼬리는 뗀다."""
    u = html.unescape((u or '').strip()).split('#')[0]
    if not u:
        return None
    if u.startswith('//'):
        u = 'https:' + u
    elif u.startswith('/'):
        u = base.rstrip('/') + u
    p = urllib.parse.urlsplit(u)
    return urllib.parse.urlunsplit((p.scheme, p.netloc, urllib.parse.quote(urllib.parse.unquote(p.path), safe="/()'!*,;:@&=+$-_.~"), p.query, ''))


def fibers(s):
    """'50% Wool, 25% Viscose' · 'Acrylic 80%, Wool 20%' → {이름: 퍼센트}. 이름은 사이트에 적힌 그대로."""
    s = txt(s)
    out = {}
    if not s:
        return out
    first = re.search(r'\d+(?:\.\d+)?\s*%', s)
    if not first:
        return out
    if not re.search(r'[A-Za-z]', s[:first.start()]):        # 퍼센트가 먼저
        for p, n in re.findall(r'(\d+(?:\.\d+)?)\s*%\s*([^%\d,;/|]+?)(?=\s*(?:[,;/|.]|&|\band\b|\d|$))', s):
            n = n.strip(' -:()')
            if n:
                out[n] = float(p) if '.' in p else int(p)
    else:                                                    # 이름이 먼저
        for n, p in re.findall(r'([A-Za-z][^%\d,;/|]*?)\s*(\d+(?:\.\d+)?)\s*%', s):
            n = n.strip(' -:()')
            if n:
                out[n] = float(p) if '.' in p else int(p)
    return out


def num_g(s):
    """적힌 무게(g). 범위면 읽지 않는다. 5~1000 밖이면 None."""
    t = txt(s)
    if re.search(r'\d\s*[-–~]\s*\d+(?:\.\d+)?\s*g', t): return None
    m = re.search(r'(\d+(?:\.\d+)?)\s*(?:g|grams?|gms?)(?![a-z])', t, re.I)
    v = float(m.group(1)) if m else None
    return v if v is not None and 5 <= v <= 1000 else None


def num_m(s):
    """적힌 길이(m — mm·cm 아님). 범위면 읽지 않는다. 5~3000 밖이면 None."""
    t = txt(s)
    if re.search(r'\d\s*[-–~]\s*\d+(?:\.\d+)?\s*(?:m|metres?|meters?|mtrs?)(?![a-z])', t, re.I): return None
    m = re.search(r'(?<![\d.])(\d+(?:\.\d+)?)\s*(?:metres?|meters?|mtrs?|m)(?![a-z])', t, re.I)
    v = float(m.group(1)) if m else None
    return v if v is not None and 5 <= v <= 3000 else None


_img_fail = [0]


def save_jpg(urls, d, name):
    """urls 를 차례로 시도해 첫 성공한 것을 JPEG(긴 변 800, 품질 85)로 저장. 있으면 건너뜀.
       돌려주는 값: (yarns.json 에 적을 상대 경로 또는 None, 실제로 받은 주소 또는 None)."""
    from PIL import Image
    p = os.path.join(d, 'img', name)
    if os.path.exists(p) and os.path.getsize(p) > 0:
        return 'img/' + name, None
    if isinstance(urls, str) or urls is None:
        urls = [urls]
    for u in [x for x in urls if x]:
        code, b = fetch(u)
        if code in ('403', '429'):  # 사진도 한 번 거절당하면 그 자리에서 멈춘다(다시 시도하지 않음)
            raise Blocked('%s -> %s' % (u, code))
        if code != '200' or not b or b[:1] == b'<':
            _img_fail[0] += 1
            if _img_fail[0] >= 12:
                raise Blocked('images failing repeatedly, last %s -> %s' % (u, code))
            continue
        try:
            im = Image.open(io.BytesIO(b))
            im.load()
            if im.mode in ('RGBA', 'LA', 'P'):
                im = im.convert('RGBA')
                bg = Image.new('RGB', im.size, (255, 255, 255))
                bg.paste(im, mask=im.split()[-1])
                im = bg
            else:
                im = im.convert('RGB')
            im.thumbnail((800, 800), Image.LANCZOS)
            im.save(p, 'JPEG', quality=85)
            _img_fail[0] = 0
            return 'img/' + name, u
        except Exception:
            continue
    return None, None


def color_file(slug, no, name, used):
    """<slug>_c<no>.jpg — 번호가 없으면 색 이름으로, 겹치면 뒤에 숫자."""
    key = re.sub(r'[^0-9A-Za-z\-]', '', no or '') or slugify(name) or 'x'
    base, i = key, 2
    while key in used:
        key = '%s-%d' % (base, i); i += 1
    used.add(key)
    return '%s_c%s.jpg' % (slug, key)


def out_dir(key):
    d = os.path.join(ROOT, key)
    os.makedirs(os.path.join(d, 'img'), exist_ok=True)
    return d


def write(d, out):
    json.dump(out, open(os.path.join(d, 'yarns.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)


def summary(key, d, out, notes=None):
    n = len(out)
    cols = sum(len(y['colors']) for y in out)
    sw = sum(1 for y in out for c in y['colors'] if c.get('img_file'))
    mb = sum(os.path.getsize(os.path.join(d, 'img', f)) for f in os.listdir(os.path.join(d, 'img'))) / 1e6
    print('== %s: yarns %d | g+m %d | fibers %d | colours %d | swatches %d | main img %d | img %.1f MB' % (
        key, n, sum(1 for y in out if y['ball_g'] and y['ball_m']), sum(1 for y in out if y['fibers']),
        cols, sw, sum(1 for y in out if y.get('img_main_file')), mb), flush=True)
    for x in (notes or []):
        print('   note:', x, flush=True)
