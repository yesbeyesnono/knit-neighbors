# 홈페이지 업데이트 소식 시안: v1.0.13 — 올리지 않음(시안만)
#   python -X utf8 resources/home-news/news113one.py <화면 사진 폴더> <결과 폴더>
#   화면 사진: a_dong.jpg(가입 첫 화면) · b_nudge.jpg(알림 묻는 창) · c_act.jpg(활동 화면의 알림 줄) — demo 계정 화면만, 다른 회원 이름·사진이 든 줄은 지우고 찍음
import io, base64, subprocess, sys, os
from PIL import Image
RAW, OUT = sys.argv[1].rstrip('/'), sys.argv[2].rstrip('/')
os.makedirs(OUT, exist_ok=True)
CH = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
def b64(f): return 'data:image/' + ('png' if f.endswith('.png') else 'jpeg') + ';base64,' + base64.b64encode(open(f, 'rb').read()).decode()
def shot(html, png, w, h, scale=1):
    hp = png[:-4] + '.html'; io.open(hp, 'w', encoding='utf-8').write('<!doctype html><meta charset="utf-8">' + html)
    subprocess.run([CH, '--headless=new', '--no-sandbox', '--hide-scrollbars', '--force-device-scale-factor=%d' % scale, f'--window-size={w},{h}', '--screenshot=' + png, 'file:///' + hp], check=True, capture_output=True)
IM = [(RAW + '/a_dong.jpg', '가입 · 동네부터 바로'), (RAW + '/b_nudge.jpg', '댓글이 오면 알려 드려요'), (RAW + '/c_act.jpg', '활동 · 알림 켜기')]
cards = ''.join(f'<div style="text-align:center"><div style="font-weight:700;font-size:22px;color:#22362A;margin-bottom:20px">{t}</div><div style="width:300px;height:640px;border-radius:32px 32px 0 0;border:8px solid #22362A;border-bottom:0;overflow:hidden;background:#F3F1EA;box-shadow:0 12px 40px rgba(34,54,42,.25)"><img src="{b64(f)}" style="width:100%;height:100%;object-fit:cover;object-position:top;display:block"></div></div>' for f, t in IM)
shot(f'<body style="margin:0;background:#DDE8D6;display:flex;justify-content:center;align-items:flex-end;gap:44px;height:760px;overflow:hidden;font-family:\'Malgun Gothic\',sans-serif">{cards}</body>', OUT + '/_u113.png', 1200, 760)
Image.open(OUT + '/_u113.png').convert('RGB').crop((0, 0, 1200, 760)).save(OUT + '/update-1.0.13.jpg', quality=86)
VER, DATE = 'v1.0.13', '2026.11.30'
TITLE = '가입이 더 간단해지고, 놓치는 소식이 줄어요'
BODY = ('처음 오시는 분은 동네와 닉네임만 정하면 바로 시작할 수 있어요. 프로필 사진은 나중에 마이에서 언제든 넣으면 돼요. '
        '글이나 완성작품 인증을 올리고 뜨친 신청을 보낸 뒤에는, 댓글과 답이 오면 알려 드릴지 한 번 더 여쭤봐요. 알림이 꺼져 있으면 활동 화면 맨 위에서 바로 켤 수 있어요. '
        '지도는 움직일 때 더 가볍게 따라와요.')
ALT = '가입 첫 화면(동네 정하기), 알림을 받을지 묻는 창, 활동 화면의 알림 켜기 줄'
art = f'''<article style="background: #FFFFFF; border-radius: 20px; padding: 24px 28px; display: flex; flex-wrap: wrap; gap: 20px; align-items: flex-start">
<div class="upmeta" style="flex: 0 0 140px; display: flex; flex-direction: column; gap: 6px">
<span style="align-self: flex-start; background: #3E6B48; color: #FFFFFF; font-size: 13px; font-weight: 700; padding: 3px 10px; border-radius: 999px">업데이트 · {VER}</span>
<span style="font-size: 14px; color: #55604F">{DATE}</span>
</div>
<div style="flex: 1 1 400px; min-width: 0">
<h3 style="margin: 0 0 6px; font-size: 19px">{TITLE}</h3>
<p style="margin: 0; color: #55604F; font-size: 15px">{BODY}</p>
<img src="images/update-1.0.13.jpg" alt="{ALT}" loading="lazy" style="display: block; margin-top: 16px; width: 100%; max-width: 560px; border-radius: 14px">
</div>
</article>
'''
io.open(OUT + '/article-1.0.13.html', 'w', encoding='utf-8', newline='\n').write(art)
io.open(OUT + '/news-1.0.13.txt', 'w', encoding='utf-8', newline='\n').write(TITLE + '\n' + BODY + '\n')
body = art.replace('images/update-1.0.13.jpg', 'file:///' + OUT + '/update-1.0.13.jpg').replace('loading="lazy" ', '')
# 시안: 휴대폰 폭(420)으로
shot(f'<body style="margin:0;background:#F3F1EA;padding:20px 16px;width:420px;box-sizing:border-box;font-family:\'Malgun Gothic\',sans-serif;color:#22362A;line-height:1.6"><div style="font-weight:700;color:#3E6B48;margin-bottom:4px">업데이트 소식 시안</div><div style="font-size:26px;font-weight:800;margin-bottom:16px">새로 바뀐 것들</div>{body}</body>', OUT + '/preview-112one.png', 420, 1100, 2)
print('ok')
