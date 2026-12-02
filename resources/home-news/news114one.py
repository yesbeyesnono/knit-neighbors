# 홈페이지 업데이트 소식 시안: v1.0.14 — 올리지 않음(시안만)
#   python -X utf8 resources/home-news/news113one.py <화면 사진 폴더> <결과 폴더>
#   화면 사진: a_map.jpg(지도 — 예시 이웃으로 바꿔 그림) · b_my.jpg(마이 공지 카드) · c_lv.jpg(뜨개 단계 카드) — demo1 화면만, 실제 회원 이름·사진은 찍지 않음
import io, base64, subprocess, sys, os
from PIL import Image
RAW, OUT = sys.argv[1].rstrip('/'), sys.argv[2].rstrip('/')
os.makedirs(OUT, exist_ok=True)
CH = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
def b64(f): return 'data:image/' + ('png' if f.endswith('.png') else 'jpeg') + ';base64,' + base64.b64encode(open(f, 'rb').read()).decode()
def shot(html, png, w, h, scale=1):
    hp = png[:-4] + '.html'; io.open(hp, 'w', encoding='utf-8').write('<!doctype html><meta charset="utf-8">' + html)
    subprocess.run([CH, '--headless=new', '--no-sandbox', '--hide-scrollbars', '--force-device-scale-factor=%d' % scale, f'--window-size={w},{h}', '--screenshot=' + png, 'file:///' + hp], check=True, capture_output=True)
IM = [(RAW + '/a_map.jpg', '지도 · 한눈에 깔끔하게'), (RAW + '/b_my.jpg', '마이 · 새 공지 바로 보기'), (RAW + '/c_lv.jpg', '내 뜨개 단계 체크')]
cards = ''.join(f'<div style="text-align:center"><div style="font-weight:700;font-size:22px;color:#22362A;margin-bottom:20px">{t}</div><div style="width:300px;height:640px;border-radius:32px 32px 0 0;border:8px solid #22362A;border-bottom:0;overflow:hidden;background:#F3F1EA;box-shadow:0 12px 40px rgba(34,54,42,.25)"><img src="{b64(f)}" style="width:100%;height:100%;object-fit:cover;object-position:top;display:block"></div></div>' for f, t in IM)
shot(f'<body style="margin:0;background:#DDE8D6;display:flex;justify-content:center;align-items:flex-end;gap:44px;height:760px;overflow:hidden;font-family:\'Malgun Gothic\',sans-serif">{cards}</body>', OUT + '/_u114.png', 1200, 760)
Image.open(OUT + '/_u114.png').convert('RGB').crop((0, 0, 1200, 760)).save(OUT + '/update-1.0.14.jpg', quality=86)
VER, DATE = 'v1.0.14', '2026.12.02'
TITLE = '지도가 깔끔해지고, 공지와 뜨개 단계가 눈에 잘 띄어요'
BODY = ('지도는 한 화면에 이웃 핀을 알맞게만 보여 드려요. 모임 · 가게 · 손 든 이웃이 먼저 보이고, 확대하면 가려졌던 이웃이 차례로 나타나요. '
        '마이 화면 맨 위에서 새 공지를 바로 읽을 수 있어요. '
        '가입할 때 묻던 뜨개 단계는 빼서 시작이 더 간단해졌어요. 단계는 마이에서 할 줄 아는 기법만 체크하면 되고, 체크해 두면 비슷한 실력의 이웃과 뜨친 추천이 더 잘 맞아요.')
ALT = '이웃 핀이 정리된 지도, 마이 화면의 새 공지 카드, 내 뜨개 단계 체크 카드'
art = f'''<article style="background: #FFFFFF; border-radius: 20px; padding: 24px 28px; display: flex; flex-wrap: wrap; gap: 20px; align-items: flex-start">
<div class="upmeta" style="flex: 0 0 140px; display: flex; flex-direction: column; gap: 6px">
<span style="align-self: flex-start; background: #3E6B48; color: #FFFFFF; font-size: 13px; font-weight: 700; padding: 3px 10px; border-radius: 999px">업데이트 · {VER}</span>
<span style="font-size: 14px; color: #55604F">{DATE}</span>
</div>
<div style="flex: 1 1 400px; min-width: 0">
<h3 style="margin: 0 0 6px; font-size: 19px">{TITLE}</h3>
<p style="margin: 0; color: #55604F; font-size: 15px">{BODY}</p>
<img src="images/update-1.0.14.jpg" alt="{ALT}" loading="lazy" style="display: block; margin-top: 16px; width: 100%; max-width: 560px; border-radius: 14px">
</div>
</article>
'''
io.open(OUT + '/article-1.0.14.html', 'w', encoding='utf-8', newline='\n').write(art)
io.open(OUT + '/news-1.0.14.txt', 'w', encoding='utf-8', newline='\n').write(TITLE + '\n' + BODY + '\n')
body = art.replace('images/update-1.0.14.jpg', 'file:///' + OUT + '/update-1.0.14.jpg').replace('loading="lazy" ', '')
# 시안: 휴대폰 폭(420)으로
shot(f'<body style="margin:0;background:#F3F1EA;padding:20px 16px;width:420px;box-sizing:border-box;font-family:\'Malgun Gothic\',sans-serif;color:#22362A;line-height:1.6"><div style="font-weight:700;color:#3E6B48;margin-bottom:4px">업데이트 소식 시안</div><div style="font-size:26px;font-weight:800;margin-bottom:16px">새로 바뀐 것들</div>{body}</body>', OUT + '/preview-114one.png', 420, 1100, 2)
print('ok')
