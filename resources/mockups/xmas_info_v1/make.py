# [이정표 #1-27] 크리스마스 이벤트 카드 '안내' 탭을 그림 위주로 — 시안(#1-26 선물 배치 기준)
# 사용: python3 make.py  → index.html (게임 안 아이콘은 icons.json — docs/town/js/xmas_fx.js 의 ICON 그대로)
import json
I = json.load(open('icons.json'))
def S(inner, vb='0 0 64 64'): return f'<svg viewBox="{vb}" xmlns="http://www.w3.org/2000/svg" fill="none" stroke-linecap="round" stroke-linejoin="round">{inner}</svg>'
# 새로 그린 작은 그림(앱에 넣을 때도 같은 SVG 를 씀)
N = {
 'box': S('<rect x="10" y="28" width="44" height="28" rx="4" fill="#C8362B"/><rect x="7" y="20" width="50" height="11" rx="3" fill="#E0463A"/><rect x="28" y="20" width="8" height="36" fill="#3E6B48"/><path d="M32 20c-6-10-17-9-13-2 2 3 8 2 13 2zm0 0c6-10 17-9 13-2-2 3-8 2-13 2z" fill="#3E6B48"/>'),
 'gold': S('<rect x="10" y="28" width="44" height="28" rx="4" fill="#E9B93B"/><rect x="7" y="20" width="50" height="11" rx="3" fill="#F6D58A"/><rect x="28" y="20" width="8" height="36" fill="#fff"/><path d="M32 20c-6-10-17-9-13-2 2 3 8 2 13 2zm0 0c6-10 17-9 13-2-2 3-8 2-13 2z" fill="#fff"/><path d="M6 8l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM56 4l1.500 3.500 3.500 1.500-3.500 1.500L56 14l-1.500-3.500L51 9l3.500-1.500z" fill="#E9B93B"/>'),
 'clock': S('<circle cx="32" cy="34" r="24" fill="#fff" stroke="#C8362B" stroke-width="5"/><path d="M32 34V17" stroke="#22362A" stroke-width="4"/><path d="M32 34l7 0" stroke="#22362A" stroke-width="3"/><path d="M32 12v-6M22 8l3 4M42 8l-3 4" stroke="#C8362B" stroke-width="3"/><circle cx="32" cy="34" r="3" fill="#C8362B"/>'),
 'snow': S('<path d="M32 6l13 17h-7l11 15h-8l12 16H11l12-16h-8l11-15h-7z" fill="#3E6B48"/><g fill="#F6D58A"><circle cx="26" cy="24" r="2.500"/><circle cx="38" cy="34" r="2.500"/><circle cx="24" cy="44" r="2.500"/><circle cx="41" cy="48" r="2.500"/></g><path d="M32 2l2 4 4 1-4 1-2 4-2-4-4-1 4-1z" fill="#E9B93B"/><g stroke="#9FB7C9" stroke-width="2"><path d="M6 10v8M2 14h8M58 22v8M54 26h8M8 40v6M5 43h6"/></g>'),
 'santa': S('<circle cx="32" cy="34" r="15" fill="#F4D3B8"/><path d="M14 30c2-16 14-24 26-22 8 1 13 6 14 12l-8 2" fill="#C8362B"/><rect x="13" y="27" width="38" height="8" rx="4" fill="#F8F6F0"/><circle cx="54" cy="22" r="5" fill="#F8F6F0"/><path d="M16 38c0 14 7 22 16 22s16-8 16-22c-4 3-8 4-11 2-3 2-7 2-10 0-3 2-7 1-11-2z" fill="#F8F6F0" stroke="#E4DFD2" stroke-width="1.500"/><circle cx="26" cy="35" r="2" fill="#2B211B"/><circle cx="38" cy="35" r="2" fill="#2B211B"/><circle cx="32" cy="40" r="3" fill="#E99A8C"/>'),
 'note': S('<path d="M44 4c0 6-4 10-12 12" stroke="#8A5A3A" stroke-width="2"/><rect x="14" y="16" width="36" height="42" rx="5" fill="#FFF3C4" stroke="#E9B93B" stroke-width="2.500"/><path d="M32 46c-9-6-12-11-10-15 2-4 7-4 10 0 3-4 8-4 10 0 2 4-1 9-10 15z" fill="#C8362B"/><path d="M20 24h24" stroke="#D9C68A" stroke-width="2.500"/>'),
 'runway': S('<rect x="6" y="20" width="52" height="34" rx="7" fill="#22362A"/><path d="M22 20l4-8h12l4 8" fill="#22362A"/><circle cx="32" cy="37" r="11" fill="#fff"/><circle cx="32" cy="37" r="6.500" fill="#55604F"/><circle cx="48" cy="27" r="2.500" fill="#F6D58A"/><path d="M56 6l1.500 3.500L61 11l-3.500 1.500L56 16l-1.500-3.500L51 11l3.500-1.500z" fill="#E9B93B"/>'),
 'knit': S('<circle cx="28" cy="36" r="20" fill="#3E6B48"/><path d="M12 30c8 2 18 8 22 20M10 39c7 0 15 4 19 13M18 19c9 3 18 11 21 22" stroke="#DDE8D6" stroke-width="2"/><path d="M40 6l-8 52M54 10L38 58" stroke="#8A5A3A" stroke-width="3.500"/><circle cx="40" cy="6" r="3" fill="#E9B93B"/><circle cx="54" cy="10" r="3" fill="#E9B93B"/>'),
 'friend': S('<circle cx="21" cy="24" r="8" fill="#F4D3B8"/><path d="M8 54c0-11 6-18 13-18s13 7 13 18z" fill="#3E6B48"/><circle cx="43" cy="24" r="8" fill="#F4D3B8"/><path d="M30 54c0-11 6-18 13-18s13 7 13 18z" fill="#C8362B"/><path d="M32 18c-5-3-7-6-6-8 1-2 4-2 6 0 2-2 5-2 6 0 1 2-1 5-6 8z" fill="#E0463A"/>'),
 'collect': S('<g><rect x="6" y="8" width="22" height="22" rx="6" fill="#FFF3C4"/><rect x="36" y="8" width="22" height="22" rx="6" fill="#FFF3C4"/><rect x="6" y="36" width="22" height="22" rx="6" fill="#FFF3C4"/><rect x="36" y="36" width="22" height="22" rx="6" fill="#DDE8D6"/></g><path d="M11 19l4 4 8-8M41 19l4 4 8-8M11 47l4 4 8-8" stroke="#C8362B" stroke-width="3.500"/><path d="M47 42v10M42 47h10" stroke="#3E6B48" stroke-width="3.500"/>'),
 'chat': S('<path d="M8 14a6 6 0 016-6h36a6 6 0 016 6v24a6 6 0 01-6 6H28l-12 10v-10h-2a6 6 0 01-6-6z" fill="#3E6B48"/><circle cx="22" cy="26" r="3" fill="#fff"/><circle cx="32" cy="26" r="3" fill="#fff"/><circle cx="42" cy="26" r="3" fill="#fff"/>'),
 'gift': S('<rect x="12" y="30" width="40" height="26" rx="3" fill="#3E6B48"/><rect x="9" y="22" width="46" height="10" rx="3" fill="#4F8259"/><rect x="28" y="22" width="8" height="34" fill="#E9B93B"/><path d="M32 22c-6-10-17-9-13-2 2 3 8 2 13 2zm0 0c6-10 17-9 13-2-2 3-8 2-13 2z" fill="#E9B93B"/>'),
}
ic = lambda k: (I.get(k) or N[k])
PET = {'rudolph': ('아기 루돌프', 't_rudolph.png'), 'puppy': ('강아지', 't_pupA.png'), 'lamb': ('아기 양', 't_lambC.png')}
def chip(k, t, big=False): return f'<div class="ch{" big" if big else ""}"><u>{ic(k)}</u><small>{t}</small></div>'
def pet(k): n, p = PET[k]; return f'<div class="ch pt"><img src="{p}" alt=""><small>{n}</small></div>'
STAMPI = '<i class="st"></i>'
def stamps(n): return '<span class="sts">' + ''.join('<i class="st ok"></i>' if i < n else '<i class="st"></i>' for i in range(5)) + '</span>'

cards = []
def card(no, title, line, visual, more=''):
    cards.append(f'<div class="cd"><div class="hd"><em>{no}</em><b>{title}</b></div><div class="vis">{visual}</div><p>{line}</p>{more}</div>')

# 1 일정
card(1, '언제 하나요', '12월 21일부터 25일까지가 본 행사예요. 놓친 날은 26~28일에 채울 수 있어요.',
 '<div class="tl"><div class="bar m"><b>12.21~25</b><small>본 행사</small></div><div class="bar u"><b>26~28</b><small>보충</small></div><div class="bar k"><b>~31</b><small>함뜨만</small></div></div>'
 '<div class="tl2"><span>' + ic('chat') + '1월 4일 당첨 발표</span><span>' + ic('gift') + '1월 둘째 주 발송</span></div>')
# 2 스탬프 미션
card(2, '하루에 미션 하나 = 스탬프 1개', '다섯 가지 중 <b>아무거나 하나</b>만 해도 그날 스탬프를 받아요. 5일이면 5개!',
 '<div class="row5">' + chip('note', '트리에 칭찬쪽지') + chip('runway', '런웨이 걷고 찰칵') + chip('knit', '온라인 함뜨 10분') + chip('friend', '동네 친구맺기') + chip('collect', '아이템 다 모으기') + '</div>'
 + '<div class="arrow">↓</div><div class="cen">' + stamps(3) + '</div>')
# 3 선물박스
card(3, '마을 곳곳의 선물박스', '하루 <b>5번</b> 열 수 있고 그중 <b>2번</b> 입는 아이템이 나와요. 다섯 가지를 다 모으면 미션 하나 완료!',
 '<div class="flow">' + chip('box', '선물박스', True) + '<div class="arw">→</div><div class="row5 sm">' + chip('hat', '산타 모자') + chip('band', '루돌프 머리띠') + chip('beard', '산타 수염') + chip('mitt', '빨간 장갑') + chip('cape', '산타 망토') + '</div></div>',
 '<p class="tip">같은 아이템이 또 나오면 뜨친에게 선물할 수 있어요.</p>')
# 4 크리스마스 타임
card(4, '크리스마스 타임 · 매 정각 5분', '정각이 되면 5분 동안 눈이 내리고 트리에 불이 켜져요. <b>산타</b>가 광장을 돌아다니고 <b>금빛 선물박스</b>가 나타나요.',
 '<div class="flow">' + chip('clock', '매 정각', True) + '<div class="arw">→</div>' + chip('snow', '눈 · 트리 불빛') + chip('santa', '산타') + chip('gold', '금빛 선물박스') + '</div>',
 '<p class="tip">마을에 있으면 정각 2분 전에 화면 위에 알려 드려요. 휴대폰 알림은 가지 않아요.</p>')
# 5 산타 가위바위보
card(5, '산타와 가위바위보', '산타에게 다가가 가위바위보! <b>이기면 내 집 꾸미기</b>를 하나씩 받아요. 하루 3판.',
 '<div class="flow">' + chip('santa', '산타', True) + '<div class="rps">✊ ✌️ ✋</div><div class="arw">→</div>' + chip('garland', '가랜드') + chip('bulbs', '줄 전구') + chip('fire', '벽난로') + '</div>',
 '<p class="tip">받으면 가랜드·줄 전구는 내 집 문 앞에, 벽난로는 집 안에 달리는 모습을 볼 수 있어요.</p>')
# 6 금빛 선물박스
card(6, '금빛 선물박스를 열면', '하루 한 번, <b>함께 다니는 친구</b>가 나와요. 금빛 상자를 열면 아기 양이 나올지도!',
 '<div class="flow">' + chip('gold', '금빛 선물박스', True) + '<div class="arw">→</div>' + pet('rudolph') + pet('puppy') + pet('lamb') + '</div>',
 '<p class="tip">아직 못 만난 친구부터 나와요. 한 번에 한 마리만 데리고 다니고, 아이템 창에서 바꿀 수 있어요.</p>')
# 7 완주 선물
card(7, '스탬프 5개 완주 선물', '5개를 다 모으면 모두에게 <b>함뜨 30분 연장 쿠폰</b>을 드려요.',
 '<div class="flow"><div class="cen">' + stamps(5) + '</div><div class="arw">→</div>' + chip('coupon', '함뜨 30분 연장', True) + '</div>',
 '<p class="tip">쿠폰은 1월 17일까지 쓸 수 있어요.</p>')
# 8 경품 추첨
card(8, '경품 추첨', '스탬프 <b>3개부터</b> 추첨 대상이에요. 많이 모을수록 큰 선물!',
 '<div class="pz"><div><span class="sts">' + '<i class="st ok"></i>' * 5 + '</span><b>대바늘 세트</b><small>2명</small></div><div><span class="sts">' + '<i class="st ok"></i>' * 4 + '</span><b>레벨업 쿠션</b><small>3명</small></div><div><span class="sts">' + '<i class="st ok"></i>' * 3 + '</span><b>실 구매 1만원 이용권</b><small>10명</small></div></div>')
# 9 발표
card(9, '당첨 발표', '<b>1월 4일(월)</b> 지기 채팅으로 알려 드려요. 경품 받을 주소도 그때 채팅으로 여쭤봐요.',
 '<div class="flow">' + chip('chat', '지기 채팅', True) + '<div class="arw">→</div>' + chip('gift', '1월 둘째 주 발송', True) + '</div>')

html = f'''<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>크리스마스 이벤트 안내 탭 시안</title>
<style>
body{{margin:0;background:#E8E4DA;font-family:-apple-system,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;color:#22362A}}main{{max-width:420px;margin:0 auto;padding:18px 12px 40px}}
h1{{font-size:20px;margin:4px 0 6px}}.hd0 p{{margin:0 0 14px;color:#55604F;font-size:14px;line-height:1.55}}
.sheet{{background:#F3F1EA;border-radius:22px;padding:16px 12px 18px;box-shadow:0 8px 24px rgba(0,0,0,.12)}}.sheet h2{{margin:0;text-align:center;font-size:18px}}.sheet .sub{{text-align:center;font-size:12.5px;color:#55604F;margin:3px 0 10px}}
.tabs{{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;background:#E9E4DA;border-radius:14px;padding:4px;margin-bottom:12px}}.tabs span{{text-align:center;font-weight:800;font-size:13.5px;padding:8px 0;border-radius:10px;color:#55604F}}.tabs span.on{{background:#fff;color:#22362A;box-shadow:0 1px 3px rgba(0,0,0,.08)}}
.cd{{background:#fff;border-radius:18px;padding:12px 12px 12px;margin-bottom:10px}}.hd{{display:flex;gap:8px;align-items:center;margin-bottom:8px}}.hd em{{flex:none;width:24px;height:24px;border-radius:50%;background:#C8362B;color:#fff;font-style:normal;font-weight:800;font-size:13px;display:grid;place-items:center}}.hd b{{font-size:15.5px}}
.cd>p{{margin:8px 2px 0;font-size:13.5px;line-height:1.55}}.tip{{margin:6px 2px 0!important;font-size:12px!important;color:#55604F;line-height:1.5!important}}
.vis{{background:#F8F6F0;border-radius:14px;padding:10px 6px}}
.ch{{text-align:center;flex:1;min-width:0}}.ch u{{display:block;width:44px;height:44px;margin:0 auto 3px}}.ch u svg{{width:100%;height:100%}}.ch small{{display:block;font-size:10.5px;font-weight:700;color:#22362A;line-height:1.25}}
.ch.big{{flex:none;width:66px}}.ch.big u{{width:54px;height:54px}}.ch.pt img{{width:60px;height:60px;border-radius:50%;display:block;margin:0 auto 3px;background:#fff;box-shadow:0 0 0 3px #F6D58A}}
.row5{{display:flex;gap:2px}}.row5.sm .ch u{{width:34px;height:34px}}.row5.sm{{flex:1}}
.flow{{display:flex;align-items:center;gap:2px}}.arw{{flex:none;font-weight:800;color:#C8362B;font-size:18px;padding:0 1px}}.arrow{{text-align:center;color:#C8362B;font-weight:800;margin:2px 0}}.cen{{text-align:center}}
.rps{{flex:none;font-size:15px;writing-mode:vertical-lr;letter-spacing:2px}}
.sts{{display:inline-flex;gap:4px}}.st{{width:22px;height:22px;border-radius:50%;border:2.5px dashed #C9B8B0;box-sizing:border-box;display:inline-block;background:#fff}}.st.ok{{background:#C8362B;border:0;transform:rotate(-8deg)}}
.tl{{display:grid;grid-template-columns:5fr 3fr 3fr;gap:4px}}.bar{{border-radius:10px;padding:7px 4px;text-align:center;color:#fff}}.bar b{{display:block;font-size:13px}}.bar small{{font-size:11px;opacity:.9}}.bar.m{{background:#C8362B}}.bar.u{{background:#E0897E}}.bar.k{{background:#3E6B48}}
.tl2{{display:flex;justify-content:space-around;margin-top:8px;font-size:12px;font-weight:800}}.tl2 span{{display:flex;align-items:center;gap:4px}}.tl2 svg{{width:26px;height:26px}}
.pz div{{display:grid;grid-template-columns:auto 1fr auto;gap:8px;align-items:center;padding:6px 4px;border-bottom:1px solid #EEE6DA}}.pz div:last-child{{border:0}}.pz .st{{width:15px;height:15px}}.pz .sts{{gap:2px;min-width:85px}}.pz b{{font-size:13px}}.pz small{{font-size:12px;color:#55604F;font-weight:700}}
.cmp{{background:#fff;border-radius:16px;padding:12px;margin:14px 0}}.cmp h3{{margin:0 0 6px;font-size:15px}}.cmp p{{margin:0;font-size:13px;line-height:1.6;color:#55604F}}
</style></head><body><main>
<div class="hd0"><h1>크리스마스 이벤트 · 안내 탭</h1><p>2026-12-14 · 시안 v1 · 글로만 된 안내를 그림이 있는 아홉 장의 카드로 바꿨어요. 위에서 아래로 내리며 보는 순서예요. 선물 배치는 #1-26 시안 기준이에요.</p></div>
<div class="sheet"><h2>크리스마스 이벤트</h2><p class="sub">12월 21일(월) · 스탬프 1/5</p><div class="tabs"><span>스탬프</span><span>아이템</span><span>쿠폰</span><span class="on">안내</span></div>
{''.join(cards)}
</div>
<div class="cmp"><h3>지금과 달라지는 점</h3><p>지금 안내는 경품 표 · 일정 표 · 크리스마스 타임 · 규칙을 글로만 적었어요. 바꾼 안내는 같은 내용을 '무엇을 하면 → 무엇이 나와요' 순서의 그림 카드로 보여 줘요. 아이콘은 아이템 창에 쓰는 그림 그대로이고, 친구 셋은 마을의 모습을 작은 사진으로 넣었어요(강아지·아기 양은 고르시는 모습으로 바뀌어요). 경품·날짜 값은 아직 확정 전이라 지금 시안 값 그대로예요.</p></div>
</main></body></html>'''
open('index.html', 'w').write(html); print('ok')
