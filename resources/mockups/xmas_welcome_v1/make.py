# [이정표 #1-48] 산타마을 첫 입장 안내 창 — 시안(A: 세 장 넘기기 / B: 한 장)
# 사용: python3 make.py → index.html (그림은 ../xmas_info_v1 의 안내 탭(#1-27) 것을 그대로 씀, 배경 bg.jpg = 앱 마을 광장 밤 화면)
import os
SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'xmas_info_v1')
os.chdir(SRC)
code = open('make.py', encoding='utf-8').read().split('cards = []')[0]
g = {}
exec(code, g)
os.chdir(os.path.dirname(os.path.abspath(__file__)))
chip, stamps, ic = g['chip'], g['stamps'], g['ic']

MISSION = ('<div class="row5">' + chip('note', '트리에 칭찬쪽지') + chip('runway', '런웨이 걷고 찰칵') + chip('knit', '온라인 함뜨 10분')
           + chip('friend', '뜨친 맺기') + chip('collect', '선물박스') + '</div>')
PRIZE = ('<div class="pz"><div>' + stamps(5) + '<b>대바늘 세트</b><small>추첨 2명</small></div><div>' + stamps(4) + '<b>레벨업 쿠션</b><small>추첨 3명</small></div>'
         '<div>' + stamps(3) + '<b>실 구매 5천원 이용권</b><small>추첨 10명</small></div></div>'
         '<p class="all">' + stamps(5) + ' 다 모으면 모두에게 <b>레벨업쿠션 1만원 할인</b></p>'
         '<p class="cu">1월 4일 발표 때 할인 링크를 보내 드려요 · 발표일부터 1주일 동안 쓸 수 있어요</p>')
HAMTTEU = ('<div class="flow">' + chip('knit', '천막 탁자에 앉기', True) + '<div class="arw">→</div>' + chip('friend', '이웃과 카메라로') + chip('chat', '글로 이야기') + '</div>')

def phone(inner, cap):
    return f'<figure><div class="ph"><img class="bg" src="bg.jpg" alt=""><div class="dim"></div>{inner}</div><figcaption>{cap}</figcaption></figure>'

def pop(body, dots=None, btns=''):
    d = ''
    if dots is not None:
        d = '<div class="dots">' + ''.join(f'<i class="{"on" if i == dots else ""}"></i>' for i in range(4)) + '</div>'
    return f'<div class="pop">{body}{d}<div class="btns">{btns}</div></div>'

TOP = '<div class="tag">산타 마을에 오신 걸 환영해요</div>'
A1 = pop(TOP + '<h3>미션을 하면 스탬프를 받아요</h3><p>12월 21일부터 25일까지, 하루에 <b>아무거나 하나</b>만 해도 스탬프 1개예요.</p><div class="vis">' + MISSION + '</div>'
         '<p class="tip">뜨친 맺기는 마을 밖에서 맺어도 돼요.</p>', 0, '<button class="ghost">건너뛰기</button><button class="go">다음</button>')
A2 = pop(TOP + '<h3>스탬프로 선물 받기</h3><p>3개부터 추첨, 5개를 다 모으면 모두에게 할인이에요. 1월 4일 지기 채팅으로 알려 드려요.</p><div class="vis">' + PRIZE + '</div>',
         1, '<button class="ghost">이전</button><button class="go">다음</button>')
# 내가 뜬 옷(#13 입힌 옷 자동 생성 — 인증 승인된 옷·모자·목도리·가방)
SW = 'M14 18l10-6h16l10 6 6 14-8 3v22H16V35l-8-3z'
PHOTO = g['S']('<rect x="4" y="6" width="56" height="52" rx="6" fill="#fff" stroke="#C9B8B0" stroke-width="2.5"/><path d="' + SW + '" transform="translate(6 4) scale(.82)" fill="#C8362B"/><path d="M18 26h28M18 33h28M18 40h28" stroke="#F6D58A" stroke-width="2" transform="translate(0 2)"/><circle cx="50" cy="14" r="5" fill="#E9B93B"/><path d="M47 14l2 2 4-4" stroke="#fff" stroke-width="2"/>')
AVA = g['S']('<circle cx="32" cy="14" r="9" fill="#F4D3B8"/><path d="M23 12c1-7 17-7 18 0" fill="#5A3A2A"/><path d="M18 26l8-4h12l8 4 4 12-6 2v18H20V40l-6-2z" fill="#C8362B"/><path d="M22 34h20M22 40h20M22 46h20" stroke="#F6D58A" stroke-width="2"/><path d="M24 58v4M40 58v4" stroke="#22362A" stroke-width="4"/>')
CLOSET = g['S']('<rect x="10" y="6" width="44" height="54" rx="4" fill="#8A5A3A"/><rect x="14" y="10" width="17" height="46" rx="2" fill="#A97452"/><rect x="33" y="10" width="17" height="46" rx="2" fill="#A97452"/><circle cx="29" cy="34" r="2" fill="#F6D58A"/><circle cx="35" cy="34" r="2" fill="#F6D58A"/>')
def svgchip(svg, t, big=False): return f'<div class="ch{" big" if big else ""}"><u>{svg}</u><small>{t}</small></div>'
WEARV = '<div class="flow">' + svgchip(PHOTO, '완성작품 인증', True) + '<div class="arw">→</div>' + svgchip(CLOSET, '마을 옷장에 쏙') + '<div class="arw">→</div>' + svgchip(AVA, '입고 산책', True) + '</div>'
A3 = pop(TOP + '<h3>내가 뜬 옷을 입고 다녀요</h3><p>인증한 <b>옷·모자·목도리·가방</b>이 마을 옷장에 저절로 들어와요. 내 캐릭터가 입고 마을을 걸어요.</p><div class="vis">' + WEARV + '</div>'
         '<p class="tip">사진을 보고 만든 옷이라 똑같지는 않아도, 내 작품 색과 무늬가 살아 있어요. 인증한 작품이 없으면 기본 니트를 입어요.</p>',
         2, '<button class="ghost">이전</button><button class="go">다음</button>')
A4 = pop(TOP + '<h3>여기서 온라인 함뜨도 해요</h3><p>천막 탁자에 앉으면 같은 자리 이웃과 <b>카메라로 함께 떠요</b>. 혼자면 뜨친을 불러도 돼요.</p><div class="vis">' + HAMTTEU + '</div>'
         '<p class="tip">함께 10분 뜨면 그날 미션 하나 완료예요. 카메라·마이크는 직접 켜야 켜져요.</p>',
         3, '<button class="ghost">자세히 보기</button><button class="go">마을 둘러보기</button>')

B = pop(TOP + '<h3>여기서 할 수 있는 두 가지</h3>'
        '<div class="two"><div class="r"><u>' + ic('gift') + '</u><div><b>미션하고 선물 받기</b><span>12월 21~25일, 하루 미션 하나에 스탬프 1개. 3개부터 선물 추첨이에요.</span></div></div>'
        '<div class="r"><u>' + ic('knit') + '</u><div><b>이웃과 온라인 함뜨</b><span>천막 탁자에 앉으면 같은 자리 이웃과 카메라로 함께 떠요.</span></div></div></div>'
        '<p class="tip">무엇을 하면 스탬프인지, 어떤 선물인지는 안내에서 그림으로 볼 수 있어요.</p>',
        None, '<button class="ghost">안내 보기</button><button class="go">마을 둘러보기</button>')

html = f'''<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>산타마을 첫 입장 안내 시안</title>
<style>
body{{margin:0;background:#E8E4DA;font-family:-apple-system,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;color:#22362A}}main{{max-width:420px;margin:0 auto;padding:18px 12px 40px}}
h1{{font-size:20px;margin:4px 0 6px}}.hd0 p{{margin:0 0 10px;color:#55604F;font-size:14px;line-height:1.55}}h2{{font-size:17px;margin:26px 2px 4px}}h2+p{{margin:0 2px 12px;font-size:13.5px;color:#55604F;line-height:1.55}}
figure{{margin:0 0 18px}}figcaption{{text-align:center;font-size:12.5px;color:#55604F;margin-top:6px}}
.ph{{position:relative;width:100%;aspect-ratio:402/730;border-radius:26px;overflow:hidden;box-shadow:0 8px 24px rgba(0,0,0,.18);background:#0d1a26}}.ph .bg{{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}}.dim{{position:absolute;inset:0;background:rgba(10,20,30,.45)}}
.pop{{position:absolute;left:14px;right:14px;top:50%;transform:translateY(-50%);background:#F3F1EA;border-radius:22px;padding:16px 14px 14px;box-shadow:0 10px 30px rgba(0,0,0,.35)}}
.tag{{display:inline-block;background:#C8362B;color:#fff;font-weight:800;font-size:12px;border-radius:99px;padding:4px 10px}}
.pop h3{{margin:9px 0 4px;font-size:18.5px}}.pop>p{{margin:0 0 9px;font-size:13.5px;line-height:1.55}}.pop .tip{{margin:8px 2px 0;font-size:12px;color:#55604F;line-height:1.5}}
.vis{{background:#fff;border-radius:14px;padding:10px 6px}}
.ch{{text-align:center;flex:1;min-width:0}}.ch u{{display:block;width:40px;height:40px;margin:0 auto 3px}}.ch u svg,.r u svg{{width:100%;height:100%}}.ch small{{display:block;font-size:10.5px;font-weight:700;line-height:1.25}}
.ch.big{{flex:none;width:72px}}.ch.big u{{width:50px;height:50px}}.row5{{display:flex;gap:2px}}.flow{{display:flex;align-items:center;gap:2px}}.arw{{flex:none;font-weight:800;color:#C8362B;font-size:18px}}
.sts{{display:inline-flex;gap:3px}}.st{{width:15px;height:15px;border-radius:50%;border:2px dashed #C9B8B0;box-sizing:border-box;display:inline-block;background:#fff}}.st.ok{{background:#C8362B;border:0;transform:rotate(-8deg)}}
.pz div{{display:grid;grid-template-columns:auto 1fr auto;gap:8px;align-items:center;padding:6px 4px;border-bottom:1px solid #EEE6DA}}.pz .sts{{min-width:84px}}.pz b{{font-size:13px}}.pz small{{font-size:11.5px;color:#55604F;font-weight:700}}
.all{{margin:8px 4px 2px;font-size:12.5px;line-height:1.5;display:flex;gap:6px;align-items:center;flex-wrap:wrap}}.all .st{{width:11px;height:11px}}.cu{{margin:2px 4px 2px;font-size:12px;line-height:1.5;color:#55604F}}.cu b{{color:#C8362B}}
.two .r{{display:flex;gap:10px;align-items:center;background:#fff;border-radius:14px;padding:10px;margin-bottom:8px}}.two u{{flex:none;width:46px;height:46px}}.two b{{display:block;font-size:15px}}.two span{{display:block;font-size:12.5px;line-height:1.5;color:#55604F;margin-top:2px}}
.dots{{display:flex;justify-content:center;gap:6px;margin:10px 0 0}}.dots i{{width:7px;height:7px;border-radius:50%;background:#C9C2B4}}.dots i.on{{background:#3E6B48;width:18px;border-radius:4px}}
.btns{{display:grid;grid-template-columns:1fr 1.6fr;gap:8px;margin-top:12px}}.btns button{{font:inherit;font-weight:800;font-size:15px;border-radius:14px;padding:12px 0;border:0}}.go{{background:#3E6B48;color:#fff}}.ghost{{background:#E9E4DA;color:#22362A}}
.cmp{{background:#fff;border-radius:16px;padding:12px 14px;margin:18px 0}}.cmp h3{{margin:0 0 6px;font-size:15px}}.cmp p,.cmp li{{margin:0;font-size:13px;line-height:1.6;color:#55604F}}.cmp ul{{margin:0;padding-left:18px}}
</style></head><body><main>
<div class="hd0"><h1>산타 마을 · 첫 입장 안내 창</h1><p>2026-12-15 · 시안 v2(12-16) · 마을에 처음 들어온 분께 "여기서 무엇을 하는 곳인지"를 한 번 알려 드리는 창이에요. 그림과 문구는 이벤트 안내 탭(#1-27)과 미션 목록(#1-45)·선물(#1-46)에 맞췄어요. 뒤 화면은 앱 마을 광장(밤)이에요.</p></div>

<h2>A안 · 네 장을 넘기며 보기 (v2 — 완주 선물을 레벨업쿠션 할인으로, #1-49)</h2><p>미션 → 선물 → 내가 뜬 옷 → 온라인 함뜨 순서로 한 장씩. 옆으로 밀거나 [다음]으로 넘겨요.</p>
{phone(A1, 'A-1 · 미션 하나 = 스탬프 1개')}
{phone(A2, 'A-2 · 스탬프로 선물')}
{phone(A3, 'A-3 · 내가 뜬 옷 입고 다니기')}
{phone(A4, 'A-4 · 온라인 함뜨')}

<div class="cmp"><h3>이렇게 떠요</h3><ul>
<li>마을에 처음 들어올 때 한 번만 떠요(그 계정 기준). 닫은 뒤에는 옆의 [이벤트] 버튼 › 안내 탭에서 다시 볼 수 있어요.</li>
<li>12월 21일 전에는 테스터에게만, 21일부터는 마을에 들어오는 모든 분께 떠요.</li>
<li>닫으면 바로 마을을 걸을 수 있고, 휴대폰 알림은 보내지 않아요.</li></ul></div>
</main></body></html>'''
open('index.html', 'w', encoding='utf-8').write(html)
print('ok', len(html))
