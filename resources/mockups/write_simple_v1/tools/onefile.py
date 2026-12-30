# Artifact 로 올릴 한 파일짜리 페이지를 만든다. 실행: python3 onefile.py <나올 파일>
import sys,re,glob,base64,json,os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
h=open('index.html').read();im={f:'data:image/'+('jpeg' if f.endswith('jpg') else 'webp')+';base64,'+base64.b64encode(open(f,'rb').read()).decode() for f in sorted(glob.glob('img/*/*'))}
h=re.sub(r'<link rel="stylesheet" href="([^"]+)">',lambda m:'<style>'+open(m[1]).read()+'</style>',h)
h=h.replace('<script src="proto.js">','<script>window.IMG='+json.dumps(im)+'</script><script src="proto.js">')
h=re.sub(r'<script src="([^"]+)"></script>',lambda m:'<script>'+open(m[1]).read()+'</script>',h)
open(sys.argv[1],'w').write(h);print(len(h)//1024,'KB')
