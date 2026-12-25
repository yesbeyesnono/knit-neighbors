# -*- coding: utf-8 -*-
"""Shangdrok 北方牧人(shangdrok.com, Shopline) 의 실.
   - 실은 티베트 고원(중국)에서 손으로 자은 야크·양모가 중심, 가게(공방)는 타이베이 → country 는 'TW' 로 적고 note 를 단다.
   - robots.txt: Crawl-delay 5, /api/ 금지 → 카테고리 화면과 상품 화면(화면에 박힌 상품 JSON)만 읽는다. 페이지 사이 5초.
   - 손염색 실은 '색(상품) × 베이스(옵션)' 구조 → 베이스 하나가 실 한 줄, 색 = 그 베이스를 고를 수 있는 색 상품.
     색 사진은 색 상품의 대표 사진 한 장을 여러 베이스가 같이 쓴다(img/handdyed_c<색>.jpg).
   - '시리즈 ‧ 색' 꼴(犛牛絨粗紡線 ‧ 灰色犛牛)로 색마다 상품이 따로인 것은 시리즈로 묶는다.
   결과: resources/yarn_world/cn/shangdrok/yarns.json + img/
   실행: python tools/yarn_world/cn_shangdrok.py
   2026-12-26: 상품 화면 59개째에서 403 → 막힌 것으로 보고 멈춤. 그때까지 읽어 둔 화면(_pages.json)만으로
   기록을 만들려면  python tools/yarn_world/cn_shangdrok.py --offline  (요청을 하나도 보내지 않음 · 사진 없음)"""
import re, html, sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _tw_shopline import page, list_products, product_json, img_url
from _cn_extra import *

KEY = 'shangdrok'
BASE = 'https://www.shangdrok.com'
SKIP = ('-kit', 'workshop', 'tea-party', 'kit｜')
OFFLINE = '--offline' in sys.argv
if OFFLINE:
    def save_jpg(*a, **k):          # 요청을 보내지 않는다
        return None, None
NOTE = '가게·염색 공방은 타이베이(대만), 실은 티베트 고원에서 손으로 자은 것이 중심 — 대만(tw) 쪽으로 옮길지 확인'


def desc(s):
    i = s.rfind('ProductDetail-description')
    if i < 0: return ''
    seg = re.sub(r'(?is)<script.*?</script>|<style.*?</style>', '', s[i:i + 60000])
    seg = re.sub(r'<br\s*/?>|</p>|</li>|</div>|</h\d>|</tr>', '\n', seg)
    t = html.unescape(re.sub(r'<[^>]+>', '', seg)).replace('\xa0', ' ')
    a = t.find('商品描述'); t = t[a + 4:] if a >= 0 else t
    for stop in ('送貨及付款方式', '顧客評價'):
        k = t.find(stop)
        if k >= 0: t = t[:k]
    return '\n'.join(x.strip() for x in t.split('\n') if x.strip())


def tz(d):
    d = d or {}
    return (d.get('zh-hant') or '').strip(), (d.get('en') or '').strip()


def one_mg(text):
    """'274m/ 50g' 꼴이 한 가지만 있을 때 (g, m)."""
    L = set((float(m), float(g)) for m, g in re.findall(r'(\d+(?:\.\d+)?)\s*m\s*/\s*(\d+(?:\.\d+)?)\s*g', nk(text), re.I))
    if len(L) != 1: return None, None
    m, g = L.pop()
    return (g if 5 <= g <= 1000 else None), (m if 5 <= m <= 3000 else None)


def fib_line(text):
    for ln in text.split('\n'):
        if '%' in ln and not ln.startswith('*'):
            f = fibers(re.sub(r'^[^\d]*(?=\d)', '', ln.split(';')[0].split('｜')[-1]))
            if f and 99 <= sum(f.values()) <= 101:
                return ln, f
    return None, {}


def base_specs(text):
    """'蠶絲苧麻羊｜20% 蠶絲 … ; Fingering ; 420m/ 100g ; 建議針號：2.5~3.5mm' (이름과 ｜ 가 줄이 갈려 있기도 함)."""
    out, prev = {}, None
    for ln in text.split('\n'):
        if '｜' in ln and '%' in ln and ';' in ln:
            name, rest = ln.split('｜', 1)
            name = name.strip() or prev
            if name: out[name] = rest.strip()
        prev = ln.strip()
    return out


def match_base(vname, specs):
    if vname in specs: return vname
    c = [k for k in specs if set(k) <= set(vname) or set(vname) <= set(k)]
    return c[0] if len(c) == 1 else None


def main():
    d = out_dir(KEY)
    cache_p = os.path.join(d, '_pages.json')          # 이어 하기: 읽은 상품(JSON·본문)을 적어 둔다
    cache = json.load(open(cache_p, encoding='utf-8')) if os.path.exists(cache_p) else {}
    notes = []
    recs = {}          # slug → record
    try:
        urls = [BASE + '/products/' + h for h in cache] if OFFLINE else list_products(BASE, 'all-yarns')
        print('products', len(urls), flush=True)
        for n, u in enumerate([] if OFFLINE else urls):
            h = u.split('/products/')[1]
            if any(x in h for x in SKIP): continue
            if h not in cache:
                s = page(u)
                p = product_json(s)
                if not p:
                    notes.append('no product data: ' + h); continue
                cache[h] = {'p': {k: p.get(k) for k in ('title_translations', 'summary_translations', 'price', 'field_titles', 'variations', 'media')}, 'desc': desc(s)}
                json.dump(cache, open(cache_p, 'w', encoding='utf-8'), ensure_ascii=False)
                if len(cache) % 10 == 0: print('read', len(cache), h, flush=True)
        # ---- 묶기
        base_en = {}
        for c in cache.values():
            for v in c['p'].get('variations') or []:
                ft_ = v.get('fields_translations') or {}
                z = (ft_.get('zh-hant') or [''])[0].strip(); e = (ft_.get('en') or [''])[0].strip()
                if z and e: base_en.setdefault(z, e)
        series = {}
        for u in urls:
            h = u.split('/products/')[1]
            if h not in cache: continue
            p, ds = cache[h]['p'], cache[h]['desc']
            zh, en = tz(p['title_translations'])
            szh, sen = tz(p.get('summary_translations'))
            ft = p.get('field_titles') or []
            ften = ((ft[0].get('name_translations') or {}).get('en') or '') if ft else ''
            vars_ = p.get('variations') or []
            media = p.get('media') or []
            cover = img_url(media[0]) if media else None
            text = (szh + '\n' + ds).strip()
            if ften == 'Base' and h != 'undyed-yarn-bases' and '‧' in zh:
                # 손염색: 색 상품 × 베이스
                specs = base_specs(ds)
                cz = zh.split('‧', 1)[1].strip(); ce = en.split('‧', 1)[1].strip() if '‧' in en else None
                ckey = re.sub(r'^(gradient-)?hand-dyed-yarn-+', '', h)
                f, _ = save_jpg(cover, d, 'handdyed_c%s.jpg' % slugify(ckey)) if cover else (None, None)
                for v in vars_:
                    vz = ((v.get('fields_translations') or {}).get('zh-hant') or [''])[0].strip()
                    ve = ((v.get('fields_translations') or {}).get('en') or [''])[0].strip() or base_en.get(vz, '')
                    slug = 'hand-dyed-' + (slugify(ve) or slugify(vz) or 'x')
                    y = recs.get(slug)
                    if not y:
                        y = record('Shangdrok', slug, '手染線 ‧ %s' % vz, BASE + '/categories/hand-dyed-yarns', '北方牧人')
                        y['country'] = 'TW'; y['note'] = NOTE; y['name_en'] = 'Hand-dyed Yarn ‧ %s' % ve if ve else None
                        y['price_raw'] = (v.get('price') or {}).get('label') or None
                        recs[slug] = y
                    if not y['spec_raw']:
                        k = match_base(vz, specs)
                        if k:
                            raw = specs[k]
                            parts = [x.strip() for x in raw.split(';')]
                            y['spec_raw'] = {'線材種類': k, '規格': raw, 'spec_from': u}
                            y['fibers_raw'] = parts[0]
                            fb = fibers(parts[0]); y['fibers'] = fb if fb and 99 <= sum(fb.values()) <= 101 else {}
                            y['weight_class_raw'] = parts[1] if len(parts) > 1 else None
                            y['ball_g'], y['ball_m'] = one_mg(raw)
                            nd = [x for x in parts if '針號' in x]
                            y['needle_knit'] = nd[0].split('：')[-1].strip() if nd else None
                    if not any(c['name'] == cz for c in y['colors']):
                        y['colors'].append({'no': None, 'name': cz, 'name_en': ce, 'img_file': f, 'source_url': u})
                continue
            if '‧' in zh and not vars_:
                series.setdefault(zh.split('‧', 1)[0].strip(), []).append((h, u, p, ds))
                continue
            # 단품(색 = 옵션)
            y = record('Shangdrok', slugify(h) or h, zh or en, u, '北方牧人')
            y['country'] = 'TW'; y['note'] = NOTE; y['name_en'] = en or None
            fill_spec(y, text, p, szh)
            if h == 'undyed-yarn-bases': y['spec_raw']['線材種類'] = base_specs(ds)
            if cover: y['img_main_file'], _ = save_jpg(cover, d, y['slug'] + '_main.jpg')
            by_id = {m.get('_id'): m for m in media}
            used = set()
            for v in vars_:
                vz = ((v.get('fields_translations') or {}).get('zh-hant') or [''])[0].strip()
                ve = ((v.get('fields_translations') or {}).get('en') or [''])[0].strip()
                if not vz and not ve: continue
                med = v.get('media') or by_id.get(v.get('media_id'))
                iu = img_url(med)
                c = {'no': None, 'name': vz or ve, 'name_en': ve or None, 'img_file': None}
                if iu:
                    c['img_file'], _ = save_jpg(iu, d, color_file(y['slug'], None, ve or 'c%d' % (len(y['colors']) + 1), used))
                y['colors'].append(c)
            recs[y['slug']] = y
        for name, L in series.items():
            h0, u0, p0, ds0 = L[0]
            zh0, en0 = tz(p0['title_translations'])
            sen = en0.split('‧', 1)[0].strip() if '‧' in en0 else en0
            slug = slugify(sen) or slugify(h0)
            y = record('Shangdrok', slug, name, u0, '北方牧人')
            y['country'] = 'TW'; y['note'] = NOTE; y['name_en'] = sen or None
            fill_spec(y, (tz(p0.get('summary_translations'))[0] + '\n' + ds0).strip(), p0, tz(p0.get('summary_translations'))[0])
            mg = set()
            used = set()
            for h, u, p, ds in L:
                zh, en = tz(p['title_translations'])
                g, m = one_mg(tz(p.get('summary_translations'))[0] + '\n' + ds)
                mg.add((g, m))
                cz = zh.split('‧', 1)[1].strip(); ce = en.split('‧', 1)[1].strip() if '‧' in en else None
                media = p.get('media') or []
                iu = img_url(media[0]) if media else None
                c = {'no': None, 'name': cz, 'name_en': ce, 'img_file': None, 'source_url': u,
                     'price_raw': (p.get('price') or {}).get('label') or None}
                if iu:
                    c['img_file'], _ = save_jpg(iu, d, color_file(slug, None, ce or cz, used))
                y['colors'].append(c)
            if len(mg) > 1:
                y['ball_g'] = y['ball_m'] = None
                y['spec_raw']['note'] = '색 상품마다 적힌 길이/무게가 다름: %s' % sorted(mg, key=str)
            if y['colors'] and y['colors'][0]['img_file']:
                y['img_main_file'] = y['colors'][0]['img_file']
            recs[slug] = y
        for y in recs.values():
            if y['slug'].startswith('hand-dyed-') and not y['img_main_file'] and y['colors']:
                y['img_main_file'] = y['colors'][0]['img_file']
    except Blocked as e:
        notes.append('BLOCKED: %s' % e)
    out = list(recs.values())
    write(d, out)
    summary(KEY, d, out, notes)


def fill_spec(y, text, p, summary):
    spec = {}
    if summary:
        spec['summary'] = summary
        sl = [x.strip() for x in summary.split('\n') if x.strip()]
        for ln in sl:
            if '｜' in ln:
                k, v = ln.split('｜', 1); spec[k.strip()] = v.strip()
        wc = spec.get('類別') or next((x for x in sl if re.match(r'^(Lace|Fingering|Sport|DK|Worsted|Aran|Bulky|Light Fingering)\b', x)), None)
        y['weight_class_raw'] = wc
    keep = [ln for ln in text.split('\n') if not ln.startswith('*') and (re.search(r'\d\s*%|\d\s*m\s*/|\d\s*g\b|針|公克|公尺', ln))]
    if keep: spec['lines'] = keep[:12]
    y['spec_raw'] = spec
    y['ball_g'], y['ball_m'] = one_mg(text)
    if y['ball_g'] is None and spec.get('重量'): y['ball_g'] = num_g(spec['重量'])
    y['fibers_raw'], y['fibers'] = fib_line(text)
    nd = re.search(r'建議針號\s*[：:｜]\s*([^\n;]+)', text)
    y['needle_knit'] = nd.group(1).strip() if nd else None
    y['price_raw'] = (p.get('price') or {}).get('label') or None


if __name__ == '__main__':
    main()
