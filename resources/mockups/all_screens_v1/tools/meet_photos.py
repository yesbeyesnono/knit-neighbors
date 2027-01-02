# 모임 카드의 예시 그림(모두 코드로 그림 — 실제 사진이 아니다). python3 meet_photos.py [이름…] → tools/yarn/meet_*.jpg
# 그리는 도구는 home_three_ways_v1/tools/photos.py 의 것을 그대로 쓴다
import sys, pathlib
T=pathlib.Path(__file__).resolve().parent; A=sys.argv[1:]; sys.argv=['photos.py',str(T/'yarn')]
exec((T.parent.parent/'home_three_ways_v1/tools/photos.py').read_text(encoding='utf-8').split('for f in(sweater,cable')[0])
CR=(0,972); _shot=Scene.shot
def shot(s,name,**k):
    k['crop']=s.__dict__.get('cut',CR); n=k.pop('as_',name); _shot(s,n,**k); p=T/'yarn'/f'{n}.jpg'; im=Image.open(p); im=im.crop((0,k['crop'][0],W,k['crop'][1])) if im.height==H else im; im.resize((900,810),Image.LANCZOS).save(p,quality=80,optimize=True,progressive=True)
def around(name,seats,bg,R=268,dist=372,cy=486,gap=(50,62,60),one=False,wd='#C08E5C'):
    s=paint(bg); cx=540
    for d,c,q in seats: a=np.deg2rad(d); chair(s,cx+np.cos(a)*dist,cy+np.sin(a)*dist,d,q)
    s.put(np.hypot(X-cx,Y-cy)<R,wood(wd,9).col,np.ones_like(X)*.95,46,22,0,.3)
    for i,(d,c,q) in enumerate(seats):
        a=np.deg2rad(d); px,py=cx+np.cos(a)*R*.62,cy+np.sin(a)*R*.62; t=a+np.pi/2
        if one: (mug(s,px,py,'#FBF4E8') if i%2 else ball(s,px,py,72,c)); continue
        ball(s,px+np.cos(t)*gap[0],py+np.sin(t)*gap[0],gap[2],c); mug(s,px-np.cos(t)*gap[1],py-np.sin(t)*gap[1],'#FBF4E8')
    shot(s,name,gain=1.06,vig=0,flat=bg)
C='#F3E6CE'
def meet_morning(): around('meet_morning',[(45,'#D9503F',C),(135,'#3F7D63','#E58C86'),(225,'#4F74B8',C),(315,'#E88FA0','#8FB09A')],'#F6DD9C')
def meet_night(): around('meet_night',[(90,'#F0B93A','#C9452F'),(210,'#E88FA0',C),(330,'#F4EAD8','#E9A72C')],'#34486A',cy=440)
def meet_lake(): around('meet_lake',[(0,'#F0B93A',C),(60,'#D9503F','#4F74B8'),(120,'#3F7D63',C),(180,'#E88FA0','#4F74B8'),(240,'#4F74B8',C),(300,'#F4EAD8','#4F74B8')],'#BCD8DF',R=270,dist=372,one=True)   # 여섯 자리: 실과 찻잔을 번갈아 놓아 붐비지 않게
def meet_table():
    s=wood('#C4935F',5)
    for x,y,r,c in((250,250,170,'#E88FA0'),(880,270,180,'#3F7D63'),(560,760,190,'#F0B93A')): ball(s,x,y,r,c)
    def cup(x,y,k):
        R=np.hypot(X-x,Y-y); cr=hx('#FBF4E8'); f=lambda c:np.broadcast_to(c,(H,W,3)); o=np.ones_like(X)*.95
        s.put(R<k*1.55,f(hx('#F4EAD8')),o,14,16,0,.05); m=(np.hypot((X-x-k*1.02)/(k*.5),(Y-y)/(k*.38))<1)&~(np.hypot((X-x-k*1.02)/(k*.26),(Y-y)/(k*.18))<1); s.put(m,f(cr),o,20,10,0,.05); s.put(R<k,f(cr),o,44,14,0,.05); s.put(R<k*.82,f(hx('#6B3A1F')),.8+.06*np.sin(R/9),-20,10,0,.05)
    cup(210,720,88); cup(560,300,84); cup(905,740,88); needle(s,330,560,760,470,13); needle(s,350,610,790,540,13); shot(s,'meet_table',gain=1.1,vig=.3)
def grab(f,name,cut):   # 작품 그림을 카드 비율로 잘라 쓰기
    Scene.shot=lambda s,n,**k:(setattr(s,'cut',cut),shot(s,name,**k)); f(); Scene.shot=_shot
def meet_hook(): grab(bag,'meet_hook',(330,1302))
def meet_scarf(): grab(lambda:wip('x',lambda:linen('#DDE3DA'),'#C9452F','#F2E7D2',880,1060),'meet_scarf',(196,1168))
def meet_beanie(): grab(beanie,'meet_beanie',(112,1084))
def meet_cable(): grab(cable,'meet_cable',(200,1172))
L=[meet_morning,meet_table,meet_hook,meet_scarf,meet_night,meet_lake,meet_beanie,meet_cable]
for f in L:
    if not A or f.__name__ in A: f()
