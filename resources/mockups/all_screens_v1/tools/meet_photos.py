# 모임 카드의 예시 그림, 가로 16:9 (모두 코드로 그림 — 실제 사진이 아니다). python3 meet_photos.py [이름…] → tools/yarn/meet_*.jpg
# 그리는 도구는 home_three_ways_v1/tools/photos.py 의 것을 쓰되, 가로로 넓은 판(1920)의 가운데에 원래 자리(0~1080)가 오게 한다
import sys, pathlib
T=pathlib.Path(__file__).resolve().parent; A=sys.argv[1:]; sys.argv=['photos.py',str(T/'yarn')]; OX=420
code=(T.parent.parent/'home_three_ways_v1/tools/photos.py').read_text(encoding='utf-8').split('for f in(sweater,cable')[0]
for a,b in (("W,H=1080,1440","W,H=1920,1440"),("Y,X=np.mgrid[0:H,0:W].astype(np.float32)","Y,X=np.mgrid[0:H,0:W].astype(np.float32); X=X-420"),("polygon([tuple(p) for p in P]","polygon([(p[0]+420,p[1]) for p in P]")):
    assert code.count(a)==1,a; code=code.replace(a,b)
exec(code); _shot=Scene.shot; F=lambda c:np.broadcast_to(hx(c),(H,W,3)); O=np.ones_like(X)*.95; C='#F3E6CE'
def save(s,name,x,y,w,**k):
    """(x,y) 에서 너비 w 만큼을 16:9 로 잘라 저장"""
    k.pop('crop',None); _shot(s,name,**k); p=T/'yarn'/f'{name}.jpg'; im=Image.open(p).convert('RGB'); im.crop((x+OX,y,x+OX+w,y+round(w*9/16))).resize((960,540),Image.LANCZOS).save(p,quality=82,optimize=True,progressive=True)
def box(x,y,a,b,n=6): return (np.abs((X-x)/a)**n+np.abs((Y-y)/b)**n)<1
def cup(s,x,y,k):
    R=np.hypot(X-x,Y-y); s.put(R<k*1.55,F('#F4EAD8'),O,14,16,0,.05); m=(np.hypot((X-x-k*1.02)/(k*.5),(Y-y)/(k*.38))<1)&~(np.hypot((X-x-k*1.02)/(k*.26),(Y-y)/(k*.18))<1); s.put(m,F('#FBF4E8'),O,20,10,0,.05); s.put(R<k,F('#FBF4E8'),O,44,14,0,.05); s.put(R<k*.82,F('#6B3A1F'),.8+.06*np.sin(R/9),-20,10,0,.05)
def meet_morning():   # 긴 탁자, 마주 앉는 여섯 자리
    s=paint('#F6DD9C'); xs=(150,540,930)
    for i,x in enumerate(xs): chair(s,x,475,270,(C,'#8FB09A','#E58C86')[i]); chair(s,x,965,90,('#E58C86',C,'#8FB09A')[i])
    s.put(box(540,720,640,178,9),wood('#C08E5C',9).col,O,46,22,0,.3)
    for i,x in enumerate(xs): ball(s,x-62,640,62,('#D9503F','#4F74B8','#3F7D63')[i]); mug(s,x+58,636,'#FBF4E8'); ball(s,x+62,802,62,('#F0B93A','#E88FA0','#D9503F')[i]); mug(s,x-66,804,'#FBF4E8')
    save(s,'meet_morning',-190,310,1460,gain=1.06,vig=0,flat='#F6DD9C')
def meet_night():   # 둥근 탁자, 네 자리
    s=paint('#34486A'); q=[(28,'#F0B93A','#C9452F'),(152,'#E88FA0',C),(208,'#F4EAD8','#E9A72C'),(332,'#D9503F',C)]
    for d,c,z in q: a=np.deg2rad(d); chair(s,540+np.cos(a)*400,720+np.sin(a)*400,d,z)
    s.put(np.hypot((X-540)/330,(Y-720)/290)<1,wood('#C08E5C',9).col,O,46,22,0,.3)
    for d,c,z in q: a=np.deg2rad(d); x,y=540+np.cos(a)*225,720+np.sin(a)*225; ball(s,x,y,66,c)
    for x,y in((470,610),(590,830),(540,720)): mug(s,x,y,'#FBF4E8')
    save(s,'meet_night',-190,310,1460,gain=1.06,vig=0,flat='#34486A')
def meet_lake():   # 물빛 담요 위의 실과 찻잔
    s=Scene(hx('#333333')); h,c,r=knit(X+10*np.sin(Y/240),Y+8*np.sin(X/200),30.); q=((r//7)%2); s.h=(h*6).astype(np.float32); s.col=pal('#7FB3C6','#F4EAD8')[q]*((.34+.66*np.clip(h,0,1)**.9)*(1+.07*N1+.05*N4))[...,None]
    ball(s,90,740,190,'#F0B93A'); cup(s,520,640,92); ball(s,960,700,200,'#D9503F'); ball(s,520,930,120,'#3E5FA8'); needle(s,640,1010,1180,930,14); save(s,'meet_lake',-190,360,1460,gain=1.1,vig=.25)
def meet_table():
    s=wood('#C4935F',5); ball(s,40,700,195,'#E88FA0'); cup(s,420,640,92); ball(s,790,730,205,'#3F7D63'); cup(s,1150,800,92); needle(s,300,900,700,985,13); needle(s,270,960,660,1040,13); ball(s,1130,520,110,'#F0B93A'); save(s,'meet_table',-190,360,1460,gain=1.1,vig=.25)
def grab(f,name,x,y,w,more=lambda s:0):   # 작품 그림에 실을 곁들여 가로로
    Scene.shot=lambda s,n,**k:(more(s),save(s,name,x,y,w,**k)); f(); Scene.shot=_shot
def meet_hook(): grab(bag,'meet_hook',-230,385,1540,lambda s:(ball(s,-40,1030,135,'#F0B93A'),ball(s,1120,1000,160,'#D9503F'),ball(s,1130,690,100,'#3F7D63')))
def meet_scarf(): grab(lambda:wip('x',lambda:linen('#DDE3DA'),'#C9452F','#F2E7D2',960,930),'meet_scarf',-230,319,1480,lambda s:ball(s,1130,610,115,'#F2E7D2'))
def meet_beanie(): grab(beanie,'meet_beanie',-310,160,1700,lambda s:(ball(s,-30,990,140,'#C8402F'),ball(s,1110,960,165,'#F6E9D6')))
def meet_cable(): grab(cable,'meet_cable',-60,300,1200)
L=[meet_morning,meet_table,meet_hook,meet_scarf,meet_night,meet_lake,meet_beanie,meet_cable]
for f in L:
    if not A or f.__name__ in A: f()
