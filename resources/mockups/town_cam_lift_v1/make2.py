# [이정표 #1-43] 시선 시안 v2: make.py 로 만든 폴더에 덧입힌다 — python3 make2.py <폴더>
# [사진] = 대표 휴대폰 사진(IMG_4012~4014)의 상태: 옷장을 연 채 다른 창(메뉴·지도·작품 등)을 열면 옷장 카메라(1.55m 낮춤)가 풀리지 않고 남는다
import sys
d = sys.argv[1]; f = d + '/js/main.js'; s = open(f).read()
a = s.index('const CAMV = { list: ['); b = s.index('CAMV.cur = CAMV.list[0];')
s = s[:a] + '''const CAMV = { list: [
  { id: 'bug', t: '사진', d: '사진 속 화면 · 옷장을 연 뒤 카메라가 1.55m 낮은 채로 남음 · 바닥 약 60%', l: 0, p: 0.14, h: 0, bug: 1, td: 6.4 },
  { id: 'now', t: '지금', d: '옷장 문제만 고친 원래 화면 · 바닥 약 1/3 · 추천', l: 0, p: 0.34, h: 0 },
  { id: 'a', t: '①', d: '① 보는 곳 올리기 · 바닥은 더 줄지만 캐릭터가 화면 맨 아래로', l: 0.11, p: 0.34, h: 0 },
  { id: 'b', t: '②', d: '② 덜 내려다보기(0.34 → 0.18) · 지금과 거의 같음', l: 0, p: 0.18, h: 0 },
  { id: 'c', t: '③', d: '③ 카메라 최소 높이 1.9m · 지금과 같고, 올려 볼 때 카메라가 들림', l: 0, p: 0.34, h: 1.9 },
  { id: 'all', t: '모두', d: '①+②+③ · 캐릭터가 화면 아래 끝 · 올려 볼 때 카메라가 들림', l: 0.11, p: 0.18, h: 1.9 }] };
''' + s[b:]
for old, new in [
  ("const xsU = S.xmas && !inn && !S.seat && !S.closet && !S.auto && !cam.show;", "const CLO = S.closet || CAMV.cur.bug; const xsU = S.xmas && !inn && !S.seat && !CLO && !S.auto && !cam.show;"),
  ("ox = S.closet && wide ? 1.15 : 0, oy = S.closet && !wide ? -1.55 : 0;", "ox = S.closet && wide ? 1.15 : 0, oy = CLO && !wide ? -1.55 : 0;"),
  ("{ cam.tp = CAMV.cur.p; cam.td = D0(); } };", "{ cam.tp = CAMV.cur.p; cam.td = CAMV.cur.td || D0(); cam.ty = player.face; } };"),
]:
  assert old in s, old; s = s.replace(old, new)
open(f, 'w').write(s)
f = d + '/index.html'; s = open(f).read()
css = '#emotes{display:none!important}#camLab{left:auto!important;right:8px;transform:none!important;bottom:calc(max(10px,env(safe-area-inset-bottom)) + 4px)!important;width:calc(100vw - 132px)!important;padding:6px 8px 8px!important}#camLab p{font-size:11.5px!important;margin-bottom:5px!important}#camLab button{min-height:34px!important;font-size:13px!important}'
if '#emotes{display:none' not in s: s = s.replace('</style>', css + '</style>', 1)
open(f, 'w').write(s)
