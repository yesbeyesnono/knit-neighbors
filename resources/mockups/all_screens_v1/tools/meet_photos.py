# 모임 글의 첫 사진 자리에 넣을 예시 그림 10:7 (모두 코드로 그림 — 실제 사진이 아니다). python3 meet_photos.py [이름…] → tools/meet_src/*.jpg
# 이 위에 지도 판을 얹어 공지 카드 그림으로 만드는 것은 meet_cards.js(앱 서버 meetup-card 와 같은 그리기 코드)
# 카드에서는 아래 3분의 1에 반투명 글 칸, 오른쪽 위에 지도 판, 왼쪽 위에 작은 태그가 얹히므로 주인공이 통째로 그 사이(왼쪽 · 위 3분의 2)에 들어오게 둔다
# 그리는 도구는 home_three_ways_v1/tools/photos.py 의 것을 쓰되, 가로로 넓은 판(1920)의 가운데에 원래 자리(0~1080)가 오게 한다
import sys, pathlib
T=pathlib.Path(__file__).resolve().parent; A=sys.argv[1:]; (T/'meet_src').mkdir(exist_ok=True); sys.argv=['photos.py',str(T/'meet_src')]; BIG=A[:1] in(['hook'],['scarf'],['beanie'],['night']); OX,SW,SH=(800,2900,1900) if BIG else (420,1920,1440)   # 작품 전체가 작게 들어오려면 판이 넓어야 한다
code=(T.parent.parent/'home_three_ways_v1/tools/photos.py').read_text(encoding='utf-8').split('for f in(sweater,cable')[0]
for a,b in (("W,H=1080,1440",f"W,H={SW},{SH}"),("Y,X=np.mgrid[0:H,0:W].astype(np.float32)","Y,X=np.mgrid[0:H,0:W].astype(np.float32); X=X-OX"),("polygon([tuple(p) for p in P]","polygon([(p[0]+OX,p[1]) for p in P]")):
    assert code.count(a)==1,a; code=code.replace(a,b)
exec(code); _shot=Scene.shot; F=lambda c:np.broadcast_to(hx(c),(H,W,3)); O=np.ones_like(X)*.95; C='#F3E6CE'
def save(s,name,x,y,w,**k):
    """(x,y) 에서 너비 w 만큼을 10:7 로 잘라 저장"""
    k.pop('crop',None); _shot(s,name,**k); p=T/'meet_src'/f'{name}.jpg'; im=Image.open(p).convert('RGB'); im.crop((x+OX,y,x+OX+w,y+round(w*.7))).resize((1020,714),Image.LANCZOS).save(p,quality=82,optimize=True,progressive=True)
def box(x,y,a,b,n=6): return (np.abs((X-x)/a)**n+np.abs((Y-y)/b)**n)<1
def cup(s,x,y,k):
    R=np.hypot(X-x,Y-y); s.put(R<k*1.55,F('#F4EAD8'),O,14,16,0,.05); m=(np.hypot((X-x-k*1.02)/(k*.5),(Y-y)/(k*.38))<1)&~(np.hypot((X-x-k*1.02)/(k*.26),(Y-y)/(k*.18))<1); s.put(m,F('#FBF4E8'),O,20,10,0,.05); s.put(R<k,F('#FBF4E8'),O,44,14,0,.05); s.put(R<k*.82,F('#6B3A1F'),.8+.06*np.sin(R/9),-20,10,0,.05)
def morning():   # 긴 탁자, 마주 앉는 네 자리
    s=paint('#F6DD9C'); xs=(160,560)
    for i,x in enumerate(xs): chair(s,x,345,270,(C,'#8FB09A')[i]); chair(s,x,775,90,('#E58C86',C)[i])
    s.put(box(360,560,440,160,8),wood('#C08E5C',9).col,O,46,22,0,.3)
    for i,x in enumerate(xs): ball(s,x-62,490,62,('#D9503F','#4F74B8')[i]); mug(s,x+58,486,'#FBF4E8'); ball(s,x+62,632,62,('#F0B93A','#E88FA0')[i]); mug(s,x-66,634,'#FBF4E8')
    ball(s,1130,815,108,'#3F7D63'); ball(s,1340,850,76,'#E58C86'); save(s,'morning',-250,160,1740,gain=1.06,vig=0,flat='#F6DD9C')
def night():   # 둥근 탁자, 네 자리
    s=paint('#34486A'); q=[(32,'#F0B93A','#C9452F'),(148,'#E88FA0',C),(212,'#F4EAD8','#E9A72C'),(328,'#D9503F',C)]; cx,cy=350,560
    for d,c,z in q: a=np.deg2rad(d); chair(s,cx+np.cos(a)*372,cy+np.sin(a)*372,d,z)
    s.put(np.hypot((X-cx)/300,(Y-cy)/262)<1,wood('#C08E5C',9).col,O,46,22,0,.3)
    for d,c,z in q: a=np.deg2rad(d); ball(s,cx+np.cos(a)*205,cy+np.sin(a)*205,64,c)
    for x,y in((cx-60,cy-100),(cx+50,cy+104),(cx,cy)): mug(s,x,y,'#FBF4E8')
    ball(s,1330,790,120,'#F0B93A'); ball(s,1555,825,84,'#F4EAD8'); save(s,'night',-336,18,2000,gain=1.06,vig=0,flat='#34486A')
def table():
    s=wood('#C4935F',5); ball(s,85,655,172,'#E88FA0'); cup(s,435,606,96); ball(s,742,792,162,'#3F7D63'); needle(s,190,925,500,815,13); needle(s,225,960,535,850,13); ball(s,1090,870,96,'#D9503F'); cup(s,980,1180,96); ball(s,240,1200,120,'#F0B93A'); save(s,'table',-190,290,1560,gain=1.1,vig=.25)
def grab(f,name,x,y,w,more=lambda s:0):   # 작품 그림에 실을 곁들여
    Scene.shot=lambda s,n,**k:(more(s),save(s,name,x,y,w,**k)); f(); Scene.shot=_shot
def hook(): grab(bag,'hook',-440,92,2530,lambda s:(ball(s,-140,1040,150,'#F0B93A'),ball(s,1200,1040,152,'#D9503F'),ball(s,1590,1075,112,'#3F7D63')))
def scarf(): grab(lambda:wip('x',lambda:linen('#DDE3DA'),'#C9452F','#F2E7D2',960,1000),'scarf',-330,215,2230,lambda s:ball(s,1400,1060,120,'#F0B93A'))
def beanie_(): grab(beanie,'beanie',-520,105,2370,lambda s:(ball(s,-120,990,135,'#4F74B8'),ball(s,1180,980,150,'#F6E9D6'),ball(s,1540,1015,112,'#C8402F')))
def cable_(): grab(cable,'cable',-60,300,1250)
L=[morning,table,hook,scarf,night,beanie_,cable_]
for f in L:
    if not A or f.__name__.strip('_') in A: f()
