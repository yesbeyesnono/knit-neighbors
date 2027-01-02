# 모임 글의 첫 사진 자리에 넣을 예시 그림 10:7 (모두 코드로 그림 — 실제 사진이 아니다). python3 meet_photos.py [이름…] → tools/meet_src/*.jpg
# 이 위에 지도 판을 얹어 공지 카드 그림으로 만드는 것은 meet_cards.js(앱 서버 meetup-card 와 같은 그리기 코드)
# 카드에서는 위쪽 3분의 2만 보이고 오른쪽 위는 지도 판이 덮으므로 주인공은 왼쪽 위에 둔다
# 그리는 도구는 home_three_ways_v1/tools/photos.py 의 것을 쓰되, 가로로 넓은 판(1920)의 가운데에 원래 자리(0~1080)가 오게 한다
import sys, pathlib
T=pathlib.Path(__file__).resolve().parent; A=sys.argv[1:]; (T/'meet_src').mkdir(exist_ok=True); sys.argv=['photos.py',str(T/'meet_src')]; OX=420
code=(T.parent.parent/'home_three_ways_v1/tools/photos.py').read_text(encoding='utf-8').split('for f in(sweater,cable')[0]
for a,b in (("W,H=1080,1440","W,H=1920,1440"),("Y,X=np.mgrid[0:H,0:W].astype(np.float32)","Y,X=np.mgrid[0:H,0:W].astype(np.float32); X=X-420"),("polygon([tuple(p) for p in P]","polygon([(p[0]+420,p[1]) for p in P]")):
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
    ball(s,960,1040,125,'#3F7D63'); ball(s,1160,1110,92,'#E58C86'); ball(s,-60,1100,90,'#F4EAD8'); save(s,'morning',-200,165,1500,gain=1.06,vig=0,flat='#F6DD9C')
def night():   # 둥근 탁자, 네 자리
    s=paint('#34486A'); q=[(32,'#F0B93A','#C9452F'),(148,'#E88FA0',C),(212,'#F4EAD8','#E9A72C'),(328,'#D9503F',C)]; cx,cy=350,560
    for d,c,z in q: a=np.deg2rad(d); chair(s,cx+np.cos(a)*372,cy+np.sin(a)*372,d,z)
    s.put(np.hypot((X-cx)/300,(Y-cy)/262)<1,wood('#C08E5C',9).col,O,46,22,0,.3)
    for d,c,z in q: a=np.deg2rad(d); ball(s,cx+np.cos(a)*205,cy+np.sin(a)*205,64,c)
    for x,y in((cx-60,cy-100),(cx+50,cy+104),(cx,cy)): mug(s,x,y,'#FBF4E8')
    ball(s,940,1045,125,'#F0B93A'); ball(s,1140,1110,92,'#F4EAD8'); ball(s,-70,1100,85,'#C9452F'); save(s,'night',-200,165,1500,gain=1.06,vig=0,flat='#34486A')
def table():
    s=wood('#C4935F',5); ball(s,70,560,200,'#E88FA0'); cup(s,480,470,96); ball(s,500,840,190,'#3F7D63'); cup(s,900,760,96); needle(s,620,560,1010,480,13); needle(s,620,620,1020,545,13); ball(s,110,960,120,'#F0B93A'); ball(s,1150,1050,170,'#D9503F'); save(s,'table',-190,290,1380,gain=1.1,vig=.25)
def grab(f,name,x,y,w,more=lambda s:0):   # 작품 그림에 실을 곁들여
    Scene.shot=lambda s,n,**k:(more(s),save(s,name,x,y,w,**k)); f(); Scene.shot=_shot
def hook(): grab(bag,'hook',60,330,1400,lambda s:(ball(s,1110,930,150,'#D9503F'),ball(s,1330,1090,130,'#F0B93A'),ball(s,1090,1210,90,'#3F7D63')))
def scarf(): grab(lambda:wip('x',lambda:linen('#DDE3DA'),'#C9452F','#F2E7D2',960,960),'scarf',0,319,1400,lambda s:ball(s,1230,1060,125,'#F2E7D2'))
def beanie_(): grab(beanie,'beanie',-10,150,1480,lambda s:(ball(s,1060,1010,150,'#F6E9D6'),ball(s,1330,960,120,'#C8402F')))
def cable_(): grab(cable,'cable',-60,300,1250)
L=[morning,table,hook,scarf,night,beanie_,cable_]
for f in L:
    if not A or f.__name__.strip('_') in A: f()
