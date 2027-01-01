# 예시 작품 사진 만들기(모두 코드로 그린 그림 — 실제 회원 사진이 아니다). python3 photos.py <저장할 폴더> [이름…]
# 높이 그림(코·실 꼬임·옷의 두께) → 빛·그늘·그림자를 계산한다
import sys, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as G, distance_transform_edt as EDT, zoom
OUT=sys.argv[1]; W,H=1080,1440; rng=np.random.default_rng(5)
Y,X=np.mgrid[0:H,0:W].astype(np.float32)
hx=lambda s:np.array([int(s[i:i+2],16)/255 for i in(1,3,5)],np.float32)**2.2
def noise(s,a=1.): n=zoom(rng.standard_normal((int(H/s)+3,int(W/s)+3)),s,order=1)[:H,:W]; return (n*a).astype(np.float32)
N1,N4,N30,N200=noise(1),noise(4),noise(30),noise(200)
def knit(u,v,s):
    """메리야스 코. u,v 는 픽셀. → 높이(0~1), 열, 단"""
    a=.78*s; c=np.floor(u/s); fu=u/s-c; side=np.where(fu<.5,-1,1); fx=np.abs(fu-.5)*2      # 0 가운데 ~ 1 바깥
    best=np.zeros_like(u); R=np.zeros_like(u); tw=np.zeros_like(u)
    for k in(0,1):
        r=np.floor(v/a)-k; t=(v/a-r)/1.75                                                # 한 코가 1.75단 길이
        cx=.90-.72*np.clip(t,0,1)**.85; d=(fx-cx*.98-.02)/.50; L=np.clip(t*(1-t)*4,0,1)**.35
        h=np.sqrt(np.clip(1-d*d,0,1))*L*(1-.28*k*0)+ (.18*t); h=np.where((t>0)&(t<1)&(np.abs(d)<1),h,0)
        m=h>best; best=np.where(m,h,best); R=np.where(m,r,R); tw=np.where(m,np.sin((t*3.2+d*.55*1.0)*2*np.pi*1.5),tw)
    return best+.07*tw*(best>0),c.astype(int),R.astype(int)
def purl(u,v,s):
    a=.42*s; r=np.floor(v/a); uu=u/s+.5*(r%2); f=(v/a-r-.5)*2+.35*np.cos(uu*2*np.pi); return np.sqrt(np.clip(1-f*f,0,1))*.75,np.floor(uu).astype(int),r.astype(int)
def smooth(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def poly(P,soft=10):
    from PIL import ImageDraw; im=Image.new('L',(W,H),0); ImageDraw.Draw(im).polygon([tuple(p) for p in P],fill=255); m=np.asarray(im,np.float32)/255; return G(m,soft)>.5
def spline(P,n=24):
    P=np.array(P,float); o=[]
    for i in range(len(P)):
        a,b,c,d=P[i-1],P[i],P[(i+1)%len(P)],P[(i+2)%len(P)]
        for t in np.linspace(0,1,n,False): o.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    return o
class Scene:
    def __init__(s,base,rough=.02,hgt=None): s.col=np.broadcast_to(base,(H,W,3)).copy() if base.ndim==1 else base; s.h=np.zeros((H,W),np.float32) if hgt is None else hgt; s.ao=np.ones((H,W),np.float32); s.relief=1
    def put(s,mask,col,tex,thick,edge,amp,fuzz=.5):
        """mask 위에 천을 얹는다: 두께 thick, 가장자리 edge 에서 둥글게, 코 높이 amp"""
        e=EDT(mask).astype(np.float32); pil=thick*np.sqrt(np.clip(1-(1-np.clip(e/edge,0,1))**2,0,1)); m=G(mask.astype(np.float32),1.1)
        sh=mask.astype(np.float32); a=1
        for dx,dy,b,k in((10,16,14,.50),(26,44,46,.38)):
            q=G(np.roll(np.roll(sh,int(dy),0),int(dx),1),b); a=a*(1-k*q*(1-m))
        s.sh=getattr(s,'sh',1)*a; s.m=np.maximum(getattr(s,'m',0),m); s.col=s.col*a[...,None]; base=G(s.h,8)*mask; h=base+pil+amp*tex; s.h=np.where(mask,h,s.h); g=np.clip(tex,0,1)
        c=col*(.34+.66*g[...,None]**.9)*(1+.10*fuzz*N1[...,None]*.6+.07*fuzz*N4[...,None]); s.col=s.col*(1-m[...,None])+np.clip(c,0,1)*m[...,None]
    def shot(s,name,warm=(1.06,1.0,.92),gain=1.,light=(-.55,-.62,.62),vig=.34,q=86,flat=None,crop=(0,H)):
        h=G(s.h,.7); gy,gx=np.gradient(h); n=np.stack([-gx,-gy,np.full_like(h,1.15)],-1); n/=np.linalg.norm(n,axis=-1,keepdims=True); l=np.array(light,np.float32); l/=np.linalg.norm(l)
        d=np.clip((n*l).sum(-1),0,1); hv=G(h,14); oc=np.clip(1+(h-hv)*.022,.62,1.12); lit=(.40+.95*d)*oc
        fall=1-vig*smooth(.25,1.25,np.hypot((X-W*.36)/W,(Y-H*.30)/H)); im=s.col*lit[...,None]*fall[...,None]*np.array(warm,np.float32)*1.22*gain
        im=im/(1+.18*im); im=np.clip(im,0,1)**(1/2.2);
        if flat: g=(hx(flat)*(s.sh**.8)[...,None])**(1/2.2); im=im*s.m[...,None]+g*(1-s.m[...,None]); im=im[crop[0]:crop[1]]; Image.fromarray((np.clip(im,0,1)*255+.5).astype(np.uint8)).save(f'{OUT}/{name}.jpg',quality=90,optimize=True); print(name); return
        im=im+.010*N1[...,None]; im=Image.fromarray((np.clip(im,0,1)*255).astype(np.uint8)); im.save(f'{OUT}/{name}.jpg',quality=q,optimize=True,progressive=True); print(name)
def linen(c): w=np.sin(X*1.55+N30*.6)*.5+np.sin(Y*1.55+N30*.5)*.5; fold=10*np.sin((X*.6+Y*1.1)/260+N200*.5); col=hx(c)*(1+.07*w+.05*N4+.03*N30)[...,None]; return Scene(col,hgt=(w*.35+fold).astype(np.float32))
def wood(c,n=4,vert=False):
    A,B=(Y,X) if vert else (X,Y); pw=(W if vert else H)/n; i=np.floor(B/pw); f=B/pw-i; g=np.sin((B*.09+6*np.sin(A/330+i*2.1)+N30*.8)+i*9); gap=smooth(0,.012,f)*smooth(0,.012,1-f)
    return Scene(hx(c)*((.93+.08*np.sin(i*5.3)+.06*g+.05*N4*np.abs(g)+.03*N30)*(.35+.65*gap))[...,None],hgt=(gap*6+g*.25).astype(np.float32))
def paint(c): return Scene(hx(c)*(1+.025*N30+.012*N1)[...,None])
pal=lambda *a:np.stack([hx(x) for x in a])
def rib(u,v,s,p=2):  # 고무뜨기: 겉 p, 안 p
    h,c,r=knit(u,v,s); q=(c//p)%2; prof=np.sin((u/s/p%2)*np.pi); return h*np.where(q==0,1,.45)+np.where(q==0,.9*np.clip(prof,0,1),0),c,r
def rot(cx,cy,deg): a=np.deg2rad(deg); return (X-cx)*np.cos(a)+(Y-cy)*np.sin(a),-(X-cx)*np.sin(a)+(Y-cy)*np.cos(a)

# ── 요크 스웨터: 짙은 초록 바탕에 크림·분홍 배색 둥근 요크
YK=["................","#...#...#...#...","##.###.###.###.#","#.#.#.#.#.#.#.#.","................","+.......+.......","++.....+++.....+","+++...+++++...++",".+++.+++.+++.+++","..+++++...+++++.","...+++..#..+++..","..+++++...+++++.",".+++.+++.+++.+++","+++...+++++...++","++.....+++.....+","................","#.#.#.#.#.#.#.#.","##.###.###.###.#","#...#...#...#...","................"]
def sweater(name='sweater',ground=('linen','#D9C9B4'),A='#1F4A38',B='#F3E6CE',C='#E58C86'):
    s=linen(ground[1]); P=pal(A,B,C); st=19.; cx,ny=540,250
    def yoke(u,v,x,y):
        R=np.hypot(x-cx,(y-ny)*1.12); h,c,r=knit(u,v,st); k=((R-112)/15.2).astype(int); ang=np.arctan2(x-cx,(y-ny)*1.12); nst=np.where(R<560,ang*13.0*16/ (2*np.pi)*2,0); ci=np.floor(nst+.5*0).astype(int)
        hh,cc,rr=knit(ang*16*26/(2*np.pi)*19. ,R-112,19.) ; iny=(R>112)&(R<112+19*.78*20)
        q=np.zeros_like(c); rows=np.array([[".#+".index(z) for z in l] for l in YK]); q=np.where(iny,rows[np.clip(rr,0,19),cc%16],0); return np.where(iny,hh,h),q
    # 소매 둘(몸 뒤로) → 몸
    for sgn in(-1,1):
        pts=[(cx+sgn*a,b) for a,b in((175,262),(300,330),(395,520),(455,760),(478,985),(372,1012),(330,800),(262,600),(180,520))]; m=poly(spline(pts),4)
        u,v=rot(cx+sgn*300,330,-sgn*17); h,q=yoke(u,v,X,Y); hr,_,_=rib(u,v,15.,1); cuff=v>590; s.put(m,P[np.where(cuff,0,q)],np.where(cuff,hr,h)+.05*N4,30,40,5.2)
    pts=[(cx-128,232),(cx-236,286),(cx-292,420),(cx-272,620),(cx-266,900),(cx-272,1180),(cx,1194),(cx+272,1180),(cx+266,900),(cx+272,620),(cx+292,420),(cx+236,286),(cx+128,232),(cx,300)]
    m=poly(spline(pts),3); u,v=X-cx+st*40+6*np.sin(Y/90),Y+5*np.sin(X/120); h,q=yoke(u,v,X,Y); hr,_,_=rib(u,v,15.,2); hem=Y>1098; fold=7*np.sin(X/95+Y/300+N200*.8)*smooth(560,800,Y)
    s.put(m,P[np.where(hem,0,q)],np.where(hem,hr,h)+.05*N4,34,46,5.2); s.h+=fold*m
    R=np.hypot(X-cx,(Y-ny)*1.12); nk=(R>78)&(R<118); u=np.arctan2(X-cx,Y-ny)*100; h,_,_=rib(u,R,13.,1); hole=(R<80); s.col=np.where(hole[...,None],hx('#16352A')*(.45+.3*knit(X,Y,15.)[0])[...,None],s.col); s.h=np.where(hole,G(s.h,10)*0,s.h); s.put(nk,np.broadcast_to(P[0],(H,W,3)),h,16,18,5)
    s.shot(name,gain=1.08)

# ── 꽈배기 쿠션(화면 가득)
def cable():
    s=Scene(hx('#8A3B2E')); st=34.; u,v=X+8*np.sin(Y/210),Y+10*np.sin(X/260); per=306.; k=u%per; h,c,r=purl(u,v,30.); col=np.broadcast_to(hx('#E4B23C'),(H,W,3)); H0=h*.5; big=np.zeros_like(X)
    band=(k>40)&(k<266); xx=(k-153)/113; ph=v/250*np.pi
    for j in(0,1):
        off=.48*np.sin(ph+j*np.pi); z=np.cos(ph+j*np.pi); d=(xx-off)/.53; w=np.abs(d)<1; su=(d*.5+.5)*3*st; hh,_,_=knit(su,v*(1.0)+off*40,st); b=np.sqrt(np.clip(1-d*d,0,1))*(1.5+.9*z)+1.; better=w&band&(b>big); big=np.where(better,b,big); H0=np.where(better,hh+b*3.2,H0)
    tex=np.clip(np.where(big>0,(H0-big*3.2),H0*1.2),0,1.1); s.h=H0*7; s.h+=26*np.sin(X/W*np.pi)*np.sin(Y/H*np.pi); cav=np.where(big>0,.55+.45*smooth(0,1.3,big-1),.55); s.col=col*((.36+.64*tex**.9)*cav*(1+.07*N1+.05*N4))[...,None]; s.shot('cable',gain=1.18,vig=.42)

# ── 방울 모자
def beanie():
    s=paint('#EFC9C4'); P=pal('#C8402F','#F6E9D6'); st=22.; cx=540
    pts=[(cx-330,930),(cx-322,760),(cx-262,560),(cx-130,430),(cx,400),(cx+130,430),(cx+262,560),(cx+322,760),(cx+330,930)]; m=poly(pts[:1]+spline(pts)[24:-48]+pts[-1:],6); w=np.interp(Y,[400,430,560,760,930],[60,140,268,326,334]); u=np.arcsin(np.clip((X-cx)/w,-1,1))*260; h,c,r=knit(u+st*30,Y-400+.0006*(X-cx)**2,st); band=(r//5)%2; s.put(m,P[band],h+.05*N4,70,190,5.6)
    m=poly(spline([(cx-352,905),(cx-350,1110),(cx,1136),(cx+350,1110),(cx+352,905),(cx,930)]),6); u=np.arcsin(np.clip((X-cx)/356,-1,1))*300; h,c,r=rib(u+st*30,Y,19.,2); s.put(m,np.broadcast_to(P[0],(H,W,3)),h,64,120,6.4)
    R=np.hypot(X-cx,Y-330); a=np.arctan2(Y-330,X-cx); ed=150+9*np.sin(a*23+N30)+7*np.sin(a*57)+5*N4; m=R<ed; t=np.clip(.55+.5*np.sin(a*70+R*.14+N4*1.4)*np.sin(R*.22+N4),0,1); s.put(m,np.broadcast_to(P[1],(H,W,3)),t,120,150,7); s.shot('beanie',gain=1.0,vig=.26)

def ball(s,cx,cy,R,c):
    x,y=(X-cx)/R,(Y-cy)/R; r2=x*x+y*y; m=r2<1; z=np.sqrt(np.clip(1-r2,0,1)); t=np.zeros_like(X); top=np.zeros_like(X)-9
    for i,(a,b) in enumerate(((.5,.2),(2.1,.5),(3.7,-.3),(5.2,.1))):
        ax=np.array([np.cos(a)*np.cos(b),np.sin(a)*np.cos(b),np.sin(b)+.35]); ax/=np.linalg.norm(ax); p=x*ax[0]+y*ax[1]+z*ax[2]; w=np.abs(p); g=np.abs(np.sin(p*R/8.5*1.0)); k=.62-i*.13; sel=(w<k)&(k*-1>-9)&(i>=0); pr=(3-i)*-.1+i*1.; u=sel&(pr>top); t=np.where(u,g**.6,t); top=np.where(u,pr,top)
    ply=.12*np.sin((x*9+y*13+z*7)*R/16); s.put(m,np.broadcast_to(hx(c),(H,W,3)),np.clip(t+ply,0,1.1),R*.62,R*.98,5)
def needle(s,x0,y0,x1,y1,w,c='#C99A62'):
    L=np.hypot(x1-x0,y1-y0); a,b=(x1-x0)/L,(y1-y0)/L; t=(X-x0)*a+(Y-y0)*b; d=-(X-x0)*b+(Y-y0)*a; ww=w*smooth(-2,90,t); m=(np.abs(d)<ww)&(t>0)&(t<L); s.put(m,hx(c)*(1+.08*np.sin(t/16+N30))[...,None],np.ones_like(X)*.95,w*1.0,w,0,.1)
# ── 뜨는 중(질문): 바늘에 걸린 편물, 옆이 벌어짐
def wip(name='wip',bg=None,a='#4F74B8',b='#F2E7D2',bx=890,by=1180):
    s=bg() if bg else wood('#B98E63',4,True); ball(s,bx,by,185,a); st=27.; wd=np.interp(Y,[420,1180],[330,232]); cx=455; m=(np.abs(X-cx-10*np.sin(Y/120))<wd+6*np.sin(Y/10.5))&(Y>408)&(Y<1190); u=(X-cx)/wd*270+st*30; h,c,r=knit(u,Y,st); P=pal(a,b); s.put(G(m.astype(np.float32),3)>.5,P[((r//6)%3==1).astype(int)],h+.05*N4,20,26,6.4)
    needle(s,1030,330,60,452,15); needle(s,40,250,700,300,15)
    for i in range(20):
        x=cx-318+i*33.5; yy=330+(1030-x)*.1258; m=(np.hypot((X-x)/13,(Y-yy)/34)<1)
        s.put(m,np.broadcast_to(P[0],(H,W,3)),.7+.3*np.sin(Y/3.2+X/5),14,12,3)
    s.shot(name,gain=1.12)
def mine(): wip('mine',lambda:linen('#D9E0DC'),'#C9452F','#F0B93A',880,1130)    # 글쓰기 화면의 내 사진

# ── 그래니 스퀘어 가방
def bag():
    s=paint('#A9C6CF'); cx=540; R=np.hypot((X-cx)/215,(Y-470)/330); m=(R<1)&(R>.78)&(Y<520); a=np.arctan2(Y-470,X-cx); t=.45+.55*np.abs(np.sin(a*46)); s.put(m,np.broadcast_to(hx('#F4EAD8'),(H,W,3)),t,26,24,5)
    m=poly(spline([(cx-372,520),(cx-384,860),(cx-356,1180),(cx,1204),(cx+356,1180),(cx+384,860),(cx+372,520),(cx,532)]),4); q=184.; u=X-cx+2*q+6*np.sin(Y/150); v=Y-470; i,j=np.floor(u/q).astype(int),np.floor(v/q).astype(int); x,y=(u/q-i-.5)*2,(v/q-j-.5)*2; d=np.maximum(np.abs(x),np.abs(y)); rd=.35*np.hypot(x,y)+.65*d; ring=np.clip((rd*5.1).astype(int),0,4); t=np.where(np.abs(x)>np.abs(y),y,x); cl=np.abs(np.sin(t*np.pi*np.choose(ring,[2,1.5,2.5,3.4,4.3]))); rr=np.abs(np.sin(rd*5.1*np.pi)); tex=np.clip(cl**.55*(.35+.65*rr**.7),0,1)
    C=pal('#D9503F','#F0B93A','#3F7D63','#E88FA0','#3E5FA8'); k=(i*2+j*3)%5; idx=np.stack([C[k],C[(k+1)%5],np.broadcast_to(hx('#F4EAD8'),(H,W,3)),C[(k+3)%5],np.broadcast_to(hx('#F4EAD8'),(H,W,3))]); col=np.take_along_axis(idx,np.broadcast_to(ring[None,...,None],(1,H,W,3)),0)[0]; col=np.where(((i<0)|(i>3)|(j<0)|(j>3))[...,None],hx('#F4EAD8'),col); hole=(tex<.2); col=np.where(hole[...,None],col*.5,col); s.put(m,col,tex+.05*N4,44,60,6.5); s.shot('bag',gain=1.0,vig=.26)

# ── 언박싱: 실 다섯 볼
def haul():
    s=linen('#E9E3DA')
    for x,y,r,c in((330,330,215,'#D9503F'),(790,420,200,'#F0B93A'),(270,800,205,'#3F7D63'),(720,870,230,'#E88FA0'),(400,1200,200,'#3E5FA8')): ball(s,x,y,r,c)
    needle(s,1010,760,700,1400,12); s.shot('haul',gain=1.05)
# ── 공방 수업: 배색 무늬 편물
def chart():
    s=Scene(hx('#333333')); st=30.; h,c,r=knit(X+10*np.sin(Y/240),Y+8*np.sin(X/200),st); P=pal('#22508C','#F4EAD8','#D9503F'); rows=np.array([[".#+".index(z) for z in l] for l in YK]); q=rows[r%20,c%16]; s.h=(h*6+18*np.sin(X/300+Y/420)).astype(np.float32); s.col=P[q]*((.34+.66*np.clip(h,0,1)**.9)*(1+.07*N1+.05*N4))[...,None]; s.shot('class',gain=1.12,vig=.4)
# ── C 방향: 위에서 본 카페 탁자. 앉은 분은 자기 실과 찻잔으로, 빈 자리는 비어 있는 의자로(사람 얼굴은 그리지 않는다)
def chair(s,cx,cy,deg,c,out=0):
    a=np.deg2rad(deg); cx+=np.cos(a)*out; cy+=np.sin(a)*out; u,v=rot(cx,cy,deg); w='#B07E50'      # u 는 탁자 반대쪽
    m=(np.abs((u-112)/17)**4+np.abs(v/118)**4)<1; s.put(m,hx(w)*(1+.06*np.sin(v/5+N30))[...,None],np.ones_like(X)*.95,26,16,0,.2)
    m=(np.abs(u/108)**4.5+np.abs(v/108)**4.5)<1; h,cc,r=knit(v+500,u+500,19.); s.put(m,np.broadcast_to(hx(c),(H,W,3)),h+.05*N4,44,70,5.4)
def mug(s,x,y,c):
    R=np.hypot(X-x,Y-y); m=(np.hypot((X-x-46)/22,(Y-y)/17)<1)&~(np.hypot((X-x-46)/11,(Y-y)/8)<1); s.put(m,np.broadcast_to(hx(c),(H,W,3)),np.ones_like(X)*.95,16,9,0,.05)
    s.put(R<44,np.broadcast_to(hx(c),(H,W,3)),np.ones_like(X)*.95,30,9,0,.05); s.put(R<35,np.broadcast_to(hx('#6B3A1F'),(H,W,3)),.8+.1*np.sin(R/5),-14,8,0,.05)
def table(name,seats,cy,dist,R,crop):
    """seats: (각도, 실 색 또는 None=빈 의자, 방석 색)"""
    s=paint('#F6CDCB'); cx=540
    for d,c,q in seats: a=np.deg2rad(d); chair(s,cx+np.cos(a)*dist,cy+np.sin(a)*dist,d,q,0 if c else 42)
    w=wood('#C08E5C',9).col; s.put(np.hypot(X-cx,Y-cy)<R,w,np.ones_like(X)*.95,46,22,0,.3)
    for d,c,q in seats:
        if not c: continue
        a=np.deg2rad(d); px,py=cx+np.cos(a)*R*.60,cy+np.sin(a)*R*.60; t=a+np.pi/2; ball(s,px+np.cos(t)*48,py+np.sin(t)*48,58,c); mug(s,px-np.cos(t)*66,py-np.sin(t)*66,'#FBF4E8')
    s.shot(name,gain=1.06,vig=0,flat='#F6CDCB',crop=crop)
def tables():
    w='#4F74B8'; y='#F0B93A'; cr='#F3E6CE'
    for n,c in(('two',None),('two_me',y)): table(n,[(180,w,cr),(0,c,'#E9A72C')],450,338,236,(120,800))
    for n,c in(('two_mine',None),): table(n,[(180,'#C9452F',cr),(0,c,'#E9A72C')],450,338,236,(120,800))
    for n,c in(('three',None),('three_me',y)): table(n,[(210,'#2C6B4E',cr),(330,'#D9503F',cr),(90,c,'#E9A72C')],420,330,236,(50,1040))
for f in(sweater,cable,beanie,wip,mine,bag,haul,chart,tables):
    if len(sys.argv)<3 or f.__name__ in sys.argv[2:]: f()
