# 통나무 카페 평면 배치도 — 지금 배치(lodge.js·walk.js 의 실제 좌표)와 바꿀 후보 셋을 가로 그림으로
# 쓰는 법: python3 plan.py <그림을 둘 폴더>  → plan_0~3.svg (겹침 · 문에서 모든 자리까지 걸어갈 수 있는지도 함께 확인)
import math, sys, collections
OUT = sys.argv[1] if len(sys.argv) > 1 else '.'
X0, X1, Z0, Z1, K, L, T = -5.8, 5.8, -9, 7, 86, 112, 150
px = lambda z: L + (z - Z0) * K          # 가로 = 앞뒤(왼쪽이 벽난로, 오른쪽이 입구)
py = lambda x: T + (X1 - x) * K          # 세로 = 좌우(위가 오른쪽 벽, 아래가 창가)
COL = {2: '#8FA9C9', 3: '#E9B95B', 4: '#C8564A', 8: '#3E6B48', 10: '#3E6B48'}

def rnd(x, z, n, a0=0.0, rad=None):
    rad = rad or {2: .5, 3: .68, 4: .8}[n]
    return dict(k='round', x=x, z=z, n=n, rad=rad, seats=[(x + math.sin(a0 + i / n * math.tau) * (rad + .62), z + math.cos(a0 + i / n * math.tau) * (rad + .62)) for i in range(n)])
D = math.pi / 4
FIRE = ('벽난로', -1.6, 1.6, -9, -7.45, '#B5533F')
WIN = [('x', -5.8, z) for z in (-6.2, -2.6, 1)] + [('z', -9, -3.9), ('z', 7, -3.2), ('z', 7, 3.2)]
YARN = ('실 선반', -5.8, -4.85, 3.1, 5.7, '#B98552')
BEN = [('신발 벤치', 2.2, 4.2, 6.05, 7, '#D9B57F'), ('신발 벤치', -4.2, -2.2, 6.05, 7, '#D9B57F')]
def bar(z0, z1): return [('바', 3.4, 4.5, z0, z1, '#A9763F'), ('', 5.2, 5.8, z0 + .4, z1 - .4, '#D9B57F')]
def stools(*z): return [(2.9, q) for q in z]

now = dict(title='지금 배치', sub='탁자 6개 · 21자리 + 바 의자 3',
  tables=[rnd(-1.95, .2, 4, D), rnd(2.05, -.3, 3), rnd(-4.35, -2.7, 2), rnd(-4.35, -6.2, 2), rnd(-4.35, 1.6, 2),
    dict(k='rect', x=-.3, z=-4.9, w=1.25, l=4.6, along='x', n=8, seats=[(-.3 - 1.65 + (i % 4) * 1.1, -4.9 + (-1.12 if i < 4 else 1.12)) for i in range(8)])],
  boxes=[FIRE, *bar(-7.6, -2.4), YARN, *BEN, ('거울 · 옷걸이', 4.45, 5.8, .8, 3.75, '#9DB8A4')], stools=stools(-6.7, -5, -3.3),
  notes=['탁자가 안쪽에 몰려 있고 입구 쪽은 넓게 비어 있어요', '8인 탁자와 바 의자 사이가 좁아요'], empty=(-4.4, 3.9, 2.95, 5.9), tight=(2.4, -4.9))
def sofa(x0, x1, z0, z1, seats): return dict(x0=x0, x1=x1, z0=z0, z1=z1, seats=seats)
A = dict(title='A안 · 벽난로에 둘러앉기', sub='탁자 7곳 · 26자리 + 바 의자 3',
  tables=[dict(k='sofa', x=0, z=-5.55, n=8, rad=.62, sofas=[sofa(-2.6, -1.7, -6.95, -4.25, 3), sofa(1.7, 2.6, -6.95, -4.25, 3), sofa(-.95, .95, -4.0, -3.1, 2)],
      seats=[(s * 2.1, z) for s in (-1, 1) for z in (-6.45, -5.6, -4.75)] + [(-.45, -3.6), (.45, -3.6)]),
    rnd(-4.5, -5.4, 2), rnd(-4.5, -1.9, 2), rnd(-4.5, 1.5, 2), rnd(4.25, -6.2, 4, D), rnd(-1.6, -.6, 4, D), rnd(1.6, -.6, 4, D)],
  boxes=[FIRE, *bar(1.1, 5.3), YARN, *BEN, ('거울 · 옷걸이', 4.6, 5.8, -3.5, -.6, '#9DB8A4')], stools=stools(1.9, 3.2, 4.5),
  notes=['문을 열면 벽난로와 소파 자리가 바로 보여요', '바를 입구 옆으로 옮겨 빈 곳을 채워요'])
B = dict(title='B안 · 가운데 긴 탁자', sub='탁자 7곳 · 26자리 + 바 의자 3',
  tables=[dict(k='rect', x=0, z=-2.1, w=1.25, l=5.6, along='z', n=10, seats=[(s * 1.12, -4.3 + i * 1.1) for s in (-1, 1) for i in range(5)]),
    dict(k='arm', x=0, z=-6.3, n=2, rad=.32, seats=[(-1.05, -6.2), (1.05, -6.2)]),
    rnd(-4.5, -5.4, 2), rnd(-4.5, -1.9, 2), rnd(-4.5, 1.5, 2), rnd(4.1, -.3, 4, D), rnd(4.1, 3.0, 4, D)],
  boxes=[FIRE, *bar(-7.6, -2.4), YARN, *BEN, ('거울 · 옷걸이', 4.6, 5.8, 4.6, 6.0, '#9DB8A4')], stools=stools(-6.7, -5, -3.3),
  notes=['열 명이 한 탁자에 — 큰 모임이 중심이에요', '작은 탁자는 양쪽 벽으로 물러나 길이 넓어요'])
C = dict(title='C안 · 작은 탁자 여럿', sub='탁자 8개 · 25자리 + 바 의자 3',
  tables=[rnd(-1.75, -4.9, 4, D), rnd(1.05, -4.9, 4, D), rnd(-1.75, -1.2, 4, D), rnd(1.05, -1.2, 4, D), rnd(-4.5, -5.4, 2), rnd(-4.5, -1.9, 2), rnd(-4.5, 1.5, 2), rnd(3.95, .6, 3, math.pi)],
  boxes=[FIRE, *bar(-7.6, -2.4), YARN, *BEN, ('거울 · 옷걸이', 4.6, 5.8, 3.0, 5.6, '#9DB8A4')], stools=stools(-6.7, -5, -3.3),
  notes=['네 명씩 모이기 좋아요 — 큰 모임 자리는 없어요', '탁자마다 따로라 다른 탁자와 섞이지 않아요'])
PL = [now, A, B, C]
TREE = (-2.35, -7.9, .8)

def check(p):
    solid, name = [], p['title']                                   # (모양) 네모 · 동그라미
    for b in p['boxes']: solid.append(('r', b[1], b[2], b[3], b[4], b[0] or '바 선반'))
    solid.append(('c', *TREE, '트리'))
    for s in p['stools']: solid.append(('c', *s, .24, '바 의자'))
    for i, t in enumerate(p['tables']):
        g = f"{t['n']}인#{i}"
        if t['k'] == 'rect':
            a, b = (t['l'], t['w']) if t['along'] == 'x' else (t['w'], t['l'])
            solid.append(('r', t['x'] - a / 2, t['x'] + a / 2, t['z'] - b / 2, t['z'] + b / 2, g))
        else: solid.append(('c', t['x'], t['z'], t['rad'], g))
        if t['k'] == 'sofa':
            for s in t['sofas']: solid.append(('r', s['x0'], s['x1'], s['z0'], s['z1'], g))
        else:
            for q in t['seats']: solid.append(('c', *q, .28 if t['k'] != 'arm' else .42, g))
    def dist(o, x, z):
        if o[0] == 'c': return math.hypot(x - o[1], z - o[2]) - o[3]
        return math.hypot(max(o[1] - x, 0, x - o[2]), max(o[3] - z, 0, z - o[4]))
    bad = set(); st = .05; nx, nz = int((X1 - X0) / st) + 1, int((Z1 - Z0) / st) + 1
    free = [[False] * nz for _ in range(nx)]
    for i in range(nx):
        for j in range(nz):
            x, z = X0 + i * st, Z0 + j * st; hit = {o[-1] for o in solid if dist(o, x, z) < -.001}
            if len(hit) > 1: bad.add(tuple(sorted(hit)))
            free[i][j] = abs(x) < 5.4 and Z0 + .4 < z < Z1 - .2 and all(dist(o, x, z) >= .24 for o in solid)   # 사람 반지름 .24
    s0 = (int((0 - X0) / st), int((5.8 - Z0) / st)); seen = {s0}; q = collections.deque([s0])
    while q:
        i, j = q.popleft()
        for a, b in ((i + 1, j), (i - 1, j), (i, j + 1), (i, j - 1)):
            if 0 <= a < nx and 0 <= b < nz and free[a][b] and (a, b) not in seen: seen.add((a, b)); q.append((a, b))
    lost = [(t['n'], q_) for t in p['tables'] for q_ in t['seats'] if not any(math.hypot(X0 + i * st - q_[0], Z0 + j * st - q_[1]) < 1.05 for i, j in seen)]
    n = sum(len(t['seats']) for t in p['tables'])
    print(name, '| 자리', n, '| 겹침', sorted(bad) or '없음', '| 못 가는 자리', lost or '없음')
    assert f'{n}자리' in p['sub']

def draw(p, i):
    o, W, H = [], 1600, 1390
    a = o.append
    txt = lambda x, y, s, size=34, fill='#22362A', anchor='middle', w=700: a(f'<text x="{x:.0f}" y="{y:.0f}" font-size="{size}" fill="{fill}" text-anchor="{anchor}" font-weight="{w}">{s}</text>')
    rect = lambda x0, x1, z0, z1, c, r=10, ex='': a(f'<rect x="{px(z0):.1f}" y="{py(x1):.1f}" width="{(z1 - z0) * K:.1f}" height="{(x1 - x0) * K:.1f}" rx="{r}" fill="{c}" {ex}/>')
    circ = lambda x, z, r, c, ex='': a(f'<circle cx="{px(z):.1f}" cy="{py(x):.1f}" r="{r * K:.1f}" fill="{c}" {ex}/>')
    a(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Noto Sans KR,Noto Sans CJK KR,sans-serif"><rect width="{W}" height="{H}" fill="#F3F1EA"/>')
    txt(L - 20, 74, p['title'], 52, anchor='start', w=800); txt(W - 92, 74, p['sub'], 36, '#55604F', 'end')
    rect(X0 - .22, X1 + .22, Z0 - .22, Z1 + .22, '#A9763F', 14); rect(X0, X1, Z0, Z1, '#F7E9CF', 0)
    for k, w, c in WIN:
        if k == 'x': rect(w - .22, w, c - 1, c + 1, '#BFE0F2', 3, 'stroke="#fff" stroke-width="4"')
        else: rect(c - 1, c + 1, *((w - .22, w) if w < 0 else (w, w + .22)), '#BFE0F2', 3, 'stroke="#fff" stroke-width="4"')
    rect(-.98, .98, Z1, Z1 + .22, '#F7E9CF', 0); circ(0, 4.6, 1.05, '#F3E3CE', 'stroke="#C8564A" stroke-width="6"')
    txt(px(4.6), py(0) + 12, '입구', 36); a(f'<path d="M{px(6.75):.0f} {py(0):.0f}h-62m18 -16l-18 16l18 16" fill="none" stroke="#C8564A" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>')
    if p.get('empty'):
        x0, x1, z0, z1 = p['empty']; rect(x0, x1, z0, z1, 'none', 24, 'stroke="#C8362B" stroke-width="5" stroke-dasharray="16 12"'); txt(px((z0 + z1) / 2), py(-2.2) + 10, '비어 있는 곳', 34, '#A52A20')
    circ(*TREE, '#5E8A64'); txt(px(TREE[1]), py(TREE[0]) + 11, '트리', 32, '#fff')
    for n, x0, x1, z0, z1, c in p['boxes']:
        rect(x0, x1, z0, z1, c)
        if n in ('벽난로', '실 선반', '바') : txt(px((z0 + z1) / 2), py((x0 + x1) / 2) + 12, n, 34, '#fff')
        elif n == '신발 벤치': cy = py((x0 + x1) / 2); a(f'<text transform="translate({px((z0 + z1) / 2) + 10:.0f} {cy:.0f}) rotate(-90)" font-size="30" text-anchor="middle" font-weight="700" fill="#22362A">신발 벤치</text>')
        elif n:
            two = (z1 - z0) < 2; m = px((z0 + z1) / 2); y = py((x0 + x1) / 2)
            if two: txt(m, y - 6, '거울', 30); txt(m, y + 32, '옷걸이', 30)
            else: txt(m, y + 11, n, 32)
    for s in p['stools']: circ(*s, .24, '#C8564A', 'opacity=".75"')
    for t in p['tables']:
        c, n = COL[t['n']], t['n']; lab = {'sofa': '소파 8인', 'arm': ''}.get(t['k'], f'{n}인')
        if t['k'] == 'sofa':
            for s in t['sofas']: rect(s['x0'], s['x1'], s['z0'], s['z1'], c, 22)
            for q in t['seats']: circ(*q, .3, '#DDE8D6')
        else:
            for q in t['seats']: circ(*q, .28 if t['k'] != 'arm' else .42, c if t['k'] != 'arm' else '#3E6B48', '' if t['k'] != 'arm' else 'stroke="#DDE8D6" stroke-width="7"')
        if t['k'] == 'rect':
            q, b = (t['l'], t['w']) if t['along'] == 'x' else (t['w'], t['l']); rect(t['x'] - q / 2, t['x'] + q / 2, t['z'] - b / 2, t['z'] + b / 2, '#fff', 14, f'stroke="{c}" stroke-width="6"')
        else: circ(t['x'], t['z'], t['rad'], '#fff', f'stroke="{c}" stroke-width="6"')
        if t['k'] == 'sofa': txt(px(t['z']), py(t['x']) - 2, '소파', 30); txt(px(t['z']), py(t['x']) + 32, '8인', 30)
        elif lab: txt(px(t['z']), py(t['x']) + 13, lab, 38 if n > 2 else 34, w=800)
        if t['k'] == 'arm': txt(px(t['z']), py(t['x']) + 11, '2인', 28, w=800)
    if p.get('tight'):
        x, z = p['tight']; circ(x, z, .55, 'none', 'stroke="#C8362B" stroke-width="5" stroke-dasharray="14 10"')
    y = T + (X1 - X0) * K + 74
    txt(px(-2.6), y - 8, '창가', 32, '#55604F')
    for j, s in enumerate(p['notes']): txt(L - 20, y + 54 + j * 54, '· ' + s, 38, anchor='start', w=600)
    a('</svg>'); open(f'{OUT}/plan_{i}.svg', 'w', encoding='utf-8').write(''.join(o))

for i, p in enumerate(PL): check(p); draw(p, i)
