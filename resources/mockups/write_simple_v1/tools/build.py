# 찍은 화면을 줄여 img/now·img/new 에 넣고(지금 화면의 키보드 자리에는 같은 키보드 그림을 붙임) counts.js 를 만든다.
# 실행: python3 build.py <지금 화면 폴더> <새 화면 폴더>
import sys,glob,os,json,re
from PIL import Image
now,new=sys.argv[1:3];root=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')
used=set(re.findall(r"\['(\w+_\d+)'",open(root+'/cmp.js').read()))
for d,src,pre in(('now',now,''),('new',new,'new_')):
    o=f'{root}/img/{d}';os.makedirs(o,exist_ok=True);[os.remove(f) for f in glob.glob(o+'/*')]
    for f in sorted(glob.glob(f'{src}/{pre}*.png')):
        n=os.path.basename(f)[len(pre):-4];fl,w,i=n.split('_')
        if f'{fl}_{i}' not in used: continue
        im=Image.open(f).convert('RGB')
        if im.height<1688:
            k=Image.open(f'{new}/new_ing_{w}_4.png').convert('RGB').crop((0,1088,im.width,1688));c=Image.new('RGB',(im.width,1688));c.paste(im,(0,0));c.paste(k,(0,1088));im=c
        im.resize((im.width*3//4,im.height*3//4),Image.LANCZOS).save(f'{o}/{n}.webp',quality=82,method=6)
a=json.load(open(now+'/counts.json'));b=json.load(open(new+'/new.json'))
open(root+'/counts.js','w').write('window.COUNTS='+json.dumps({'now':{k:a[k]['taps'] for k in b},'neu':b})+';\n')
