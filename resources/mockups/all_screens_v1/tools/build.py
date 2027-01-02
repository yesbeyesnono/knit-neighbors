# 흩어진 시안 다섯 개를 한 휴대폰에 담는다.  python3 build.py <원래 시안 폴더들이 든 자리>
# 원래 파일은 읽기만 하고, 화면마다 common.css + <이름>.css + bridge.js + <이름>.js 를 뒤에 얹는다
import sys,re,base64,json,pathlib
src=pathlib.Path(sys.argv[1]); t=pathlib.Path(__file__).resolve().parent; out=t.parent; rd=lambda p:pathlib.Path(p).read_text()
def sub(s,a,b):
    assert s.count(a)==1,(a,s.count(a)); return s.replace(a,b)
from PIL import Image
YARN='window.YPH='+json.dumps({f.stem:['data:image/jpeg;base64,'+base64.b64encode(f.read_bytes()).decode(),round((lambda i:i.width/i.height)(Image.open(f)),3)] for f in sorted((t/'yarn').glob('*.jpg'))}|{'pin':['data:image/png;base64,'+base64.b64encode((t/'yarn/pin.png').read_bytes()).decode(),1]})+';\n'   # 견본 실 그림(yarn_photos.js)
P={'home':src/'home_simple_v1/photo.html','chat':src/'chat_simple_v1/index.html','map':src/'map_simple_v1/index.html','my':src/'my_simple_v1/index.html','write':src/'write_simple_v1/index.html'}
only=sys.argv[2:]   # 이름을 적으면 그 화면만: build.py .. home
for k,p in P.items():
    if only and k not in only: continue
    h=rd(p)
    if k=='home': h=sub(h,"mode:'nx',col:'c2'","mode:'nx',col:'c3'")
    if k=='chat': h=sub(h,'window.MOCK={st,','window.MOCK={S,tm,recv,st,')
    if k=='write':
        d=p.parent; img={f'img/ph/{f.name}':'data:image/jpeg;base64,'+base64.b64encode(f.read_bytes()).decode() for f in sorted((d/'img/ph').glob('*.jpg'))}
        h=sub(h,'<link rel="stylesheet" href="write-simple.css"><link rel="stylesheet" href="page.css">','<style>'+rd(d/'write-simple.css')+rd(d/'page.css')+'</style>')
        js=sub(rd(d/'proto.js'),'const home=()=>`','const home=()=>window.ALLSCREENS?"":`')
        h=sub(h,'<script src="proto.js"></script><script src="cmp.js"></script><script src="counts.js"></script>','<script>window.ALLSCREENS=1;window.IMG='+json.dumps(img)+';\n'+js+'</script>')
    h=re.sub(r'<meta name="claude:search"[^>]*>','',h)
    i=h.rindex('</body>'); css=f'<style>\n{rd(t/"common.css")}{rd(t/(k+".css"))}{rd(t/"yarn.css") if k=="home" else rd(t/"stash.css") if k=="my" else ""}</style>\n'; h=h[:i]+css+'<script>\n'+rd(t/'bridge.js')+rd(t/(k+'.js'))+(YARN+rd(t/'yarn.js') if k=='home' else rd(t/'stash.js') if k=='my' else '')+"ONE.out({ready:1});\n</script>\n"+h[i:]
    (out/f'{k}.html').write_text(h); print(k,len(h)//1024,'KB')
