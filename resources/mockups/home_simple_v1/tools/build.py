# 떠낸 화면(cap.json) + 새 모양(home-simple.css) + 예시 사진 → index.html 한 파일.  python build.py <cap.json> <예시 사진 폴더>
import json,sys,base64,pathlib
c=json.load(open(sys.argv[1])); ph=pathlib.Path(sys.argv[2]); d=pathlib.Path(__file__).resolve().parent.parent
import re
used=set(re.findall(r'/ph/(\w+)\.jpg',json.dumps(c)))
img={k:'data:image/jpeg;base64,'+base64.b64encode((ph/f'{k}.jpg').read_bytes()).decode() for k in sorted(used)}
def clean(h): # 앱 함수 호출은 빼고 '자세히' 펼치기만 남긴다
    return re.sub(r' (onclick|oninput|onerror|onfocus|onkeydown)="([^"]*)"',lambda m:m[0] if 'classList.toggle' in m[2] and 'wcard' in m[2] else '',h)
tabs={k:clean(c[k]['comm']) for k in ['rank','all','meet','work','dong','friends','mix']}
import urllib.parse
docs=d.parents[2]/'docs'
c['css']=re.sub(r'url\("(icons/[\w-]+\.svg)"\)',lambda m:'url("data:image/svg+xml,'+urllib.parse.quote((docs/m[1]).read_text())+'")',c['css'])
js=lambda x:json.dumps(x,ensure_ascii=False).replace('</','<\\/')
t=(d/'tools/shell.html').read_text()
for k,v in {'/*NOWCSS*/':c['css'],'/*NEWCSS*/':(d/'home-simple.css').read_text(),'<!--MYTOP-->':clean(c['myTop']),'<!--NAV-->':clean(c['nav']),'/*DATA*/':f"const TABS={js(tabs)}, IMG={js(img)};"}.items(): t=t.replace(k,v)
(d/'index.html').write_text(t); print(len(t))
