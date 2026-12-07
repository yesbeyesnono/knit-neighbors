# knitup Studio 를 Lab 앱 꾸러미 안에 넣는다(2026-12-07 대표: Studio 도 TestFlight 로 써 보고 싶다).
#   형제 폴더 knitup/docs 의 Studio 와 펜 차트를 docs/studio/ 로 복사한다(읽기만 — knitup 폴더는 건드리지 않는다).
#   펜 차트는 파일 이름이 한글이라 penchart.html 로 바꾸고 Studio 안의 iframe 주소를 맞춘다.
#   Studio·펜 차트가 바뀌면 다시 실행: python tools/sync-studio.py
import io, os, sys
here = os.path.dirname(os.path.abspath(__file__))
src = next(d for d in (os.path.join(here, '..', '..', n, 'docs') for n in ('knitup-studio', 'knitup')) if os.path.exists(os.path.join(d, 'knitup-studio.html')))
out = os.path.join(here, '..', 'docs', 'studio'); os.makedirs(out, exist_ok=True)
PEN = 'knitup_프로토타입_펜차트_v3.html'
s = io.open(os.path.join(src, 'knitup-studio.html'), encoding='utf-8').read()
n = s.count(PEN)
if n < 1: sys.exit('펜 차트 주소를 Studio 에서 찾지 못했습니다 — 파일 이름이 바뀌었는지 볼 것')
s = s.replace(PEN, 'penchart.html')
io.open(os.path.join(out, 'knitup-studio.html'), 'w', encoding='utf-8', newline='').write(s)
p = io.open(os.path.join(src, PEN), encoding='utf-8').read()
io.open(os.path.join(out, 'penchart.html'), 'w', encoding='utf-8', newline='').write(p)
print('studio', len(s), 'penchart', len(p), '주소 바꿈', n)
