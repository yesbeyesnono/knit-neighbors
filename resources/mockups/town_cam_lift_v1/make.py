# 시선 시안(#1-43): knit_city_v1 을 /tmp/camlab 에 복사한 뒤 이 파일을 실행하면 아래 '지금·①·②·③·모두' 고르는 줄이 붙은 시안이 된다. 시안 링크 https://claude.ai/artifact/6aSZnDz2ksHtBJC5N8FmvT
import re, sys
p = '/tmp/camlab/js/main.js'
s = open(p, encoding='utf-8').read()

old = "camera.position.set(v3.x + Math.sin(cam.yaw) * Math.cos(pc) * cam.dist, v3.y + Math.sin(pc) * cam.dist, v3.z + Math.cos(cam.yaw) * Math.cos(pc) * cam.dist); camera.lookAt(v3.x, v3.y + Math.sin(pc) * cam.dist + Math.cos(pc) * cam.dist * Math.tan(cam.lu - pc), v3.z);"
assert s.count(old) == 1, 'cam line'
new = ("camera.position.set(v3.x + Math.sin(cam.yaw) * Math.cos(pc) * cam.dist, v3.y + Math.sin(pc) * cam.dist, v3.z + Math.cos(cam.yaw) * Math.cos(pc) * cam.dist);"
       " let lkY = v3.y + Math.sin(pc) * cam.dist + Math.cos(pc) * cam.dist * Math.tan(cam.lu - pc);"
       " { const cv = CAMV.cur, free = !inn && !S.seat && !S.closet && !S.auto && !cam.show;"
       "   if (free && cv.l) lkY += cv.l * cam.dist;"   # ① 보는 곳 올리기: 거리에 비례해 위를 봄(캐릭터가 화면 가운데 조금 아래로)
       "   if (free && cv.h && camera.position.y < p.y + cv.h) camera.position.y = p.y + cv.h; }"  # ③ 가장 낮은 높이
       " camera.lookAt(v3.x, lkY, v3.z);")
s = s.replace(old, new)

# ② 덜 내려다보기: 기본 기울기 — 처음·이동·나가기에서 cam.tp = 0.34 를 CAMV.cur.p 로
n = s.count('cam.tp = 0.34')
s = s.replace('cam.tp = 0.34', 'cam.tp = CAMV.cur.p')
print('tp repl', n)

head = '''// 시선 시안(2026-12-14 [이정표 #1-43]) — 지금 / ① 보는 곳 올리기 / ② 덜 내려다보기 / ③ 가장 낮은 높이 / 모두
const CAMV = { list: [
  { id: 'now', t: '지금', d: '지금 앱 그대로', l: 0, p: 0.34, h: 0 },
  { id: 'a', t: '①', d: '① 보는 곳 올리기 — 캐릭터가 화면 가운데 조금 아래', l: 0.11, p: 0.34, h: 0 },
  { id: 'b', t: '②', d: '② 덜 내려다보기 — 기울기 0.34 → 0.18', l: 0, p: 0.18, h: 0 },
  { id: 'c', t: '③', d: '③ 카메라가 머리 높이(1.9m) 밑으로 안 내려감', l: 0, p: 0.34, h: 1.9 },
  { id: 'all', t: '모두', d: '①+②+③ 함께', l: 0.11, p: 0.18, h: 1.9 }] };
CAMV.cur = CAMV.list[0];
'''
anchor = 'const cam = {'
i = s.index(anchor)
s = s[:i] + head + s[i:]

tail = '''
{ // 시선 시안 고르는 줄
  const bar = document.createElement('div'); bar.id = 'camLab';
  bar.innerHTML = '<p id="camLabD"></p><div>' + CAMV.list.map((v, i) => `<button data-i="${i}">${v.t}</button>`).join('') + '</div>';
  document.body.appendChild(bar);
  const pick = i => { CAMV.cur = CAMV.list[i]; bar.querySelectorAll('button').forEach((b, k) => b.classList.toggle('on', k === i)); $('camLabD').textContent = CAMV.cur.d; if (S.area === 'city' && !S.seat) { cam.tp = CAMV.cur.p; cam.td = D0(); } };
  bar.addEventListener('pointerdown', e => e.stopPropagation()); bar.addEventListener('touchstart', e => e.stopPropagation(), { passive: true });
  bar.addEventListener('click', e => { const b = e.target.closest('button'); if (b) pick(+b.dataset.i); });
  pick(0);
}
'''
s = s.rstrip('\n') + '\n' + tail
open(p, 'w', encoding='utf-8').write(s)

h = '/tmp/camlab/index.html'
t = open(h, encoding='utf-8').read()
css = ('<style>#camLab{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(max(20px,env(safe-area-inset-bottom)) + 128px);z-index:60;'
       'background:rgba(255,255,255,.96);border-radius:18px;padding:8px 10px 10px;box-shadow:0 6px 20px rgba(0,0,0,.22);width:min(360px,calc(100vw - 24px));font-family:"Noto Sans KR",sans-serif}'
       '#camLab p{margin:0 0 7px;font-size:13px;font-weight:700;color:#22362A;text-align:center;line-height:1.35}'
       '#camLab div{display:flex;gap:6px}#camLab button{flex:1;min-height:40px;border:0;border-radius:12px;background:#EEF1E6;color:#22362A;font:800 15px "Noto Sans KR",sans-serif}'
       '#camLab button.on{background:#3E6B48;color:#fff}</style>')
t = t.replace('</head>', css + '</head>', 1)
t = re.sub(r'<title>.*?</title>', '<title>뜨개 마을 시선 시안</title><meta name="claude:search" content="뜨개 마을 산타 마을을 걸으며 카메라 시선 다섯 가지를 바로 바꿔 보는 시안이에요. 아래 버튼으로 지금, 보는 곳 올리기, 덜 내려다보기, 가장 낮은 높이, 모두를 고르고 화면을 끌어 돌려 봐요.">', t, count=1)
open(h, 'w', encoding='utf-8').write(t)
print('ok')
