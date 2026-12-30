# 떠낸 조각(cap.json) + map-simple.css → index.html 한 파일.  python3 tools/build.py <cap.json>
import json,re,sys,pathlib
d=pathlib.Path(__file__).resolve().parent.parent; c=json.load(open(sys.argv[1]))
clean=lambda h:re.sub(r' (onclick|title)="[^"]*"','',h)
js=lambda x:json.dumps(x,ensure_ascii=False).replace('</','<\\/')
wave=(d.parents[2]/'docs/icons/wave.svg').read_text().strip()
t=(d/'tools/shell.html').read_text()
t=t.replace('/*NEWCSS*/',(d/'map-simple.css').read_text()).replace('/*DATA*/','const CAP='+js({k:clean(c[k]) for k in ('title','nav','myTop')})+', WAVE='+js(wave)+';')
(d/'index.html').write_text(t); print(len(t))
