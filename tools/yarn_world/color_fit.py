# -*- coding: utf-8 -*-
"""색 계열 경계와 여러 색 문턱을 눈으로 본 정답에 맞춘다 → color_model.json (다섯 묶음으로 나눠 정확도도 찍음).
  python tools/yarn_world/color_fit.py     정답: resources/yarn_world/_check/color_truth/truth.json
"""
import json,os,sys,re,glob,collections as C,pickle,time,random
S='_check/color_truth'
import color_read as R, numpy as np
from concurrent.futures import ProcessPoolExecutor
def gather():
  L=json.load(open(S+'/truth.json',encoding='utf-8')); pf=S+'/cl.pkl'
  cache=pickle.load(open(pf,'rb')) if os.path.isfile(pf) else {}
  t=time.time(); dirs={}; sib={}
  for x in L:
    p=x['p']; d,b=os.path.split(p); m=re.match(r'(.+)_c[^_]*(?:_.*)?\.\w+$',b); pre=m.group(1)+'_c' if m else None
    if d not in dirs: dirs[d]=os.listdir(d)
    s=[d+'/'+f for f in dirs[d] if pre and f.startswith(pre)]; random.seed(1); random.shuffle(s); sib[p]=s[:40]
  need=sorted({f for x in L for f in sib[x['p']]+[x['p']]}-set(cache))
  print('need',len(need),flush=True)
  if need:
    with ProcessPoolExecutor(10) as ex:
      for f,c in zip(need,ex.map(R.clusters,need,chunksize=50)): cache[f]=c
    pickle.dump(cache,open(pf,'wb')); print('sec',time.time()-t)
  for x in L: x['cl']=cache[x['p']]; x['sib']=[cache[f] for f in sib[x['p']]]
  pickle.dump(L,open(S+'/evset.pkl','wb')); print(len(L), C.Counter(min(9,len(x['sib'])) for x in L))
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','resources','yarn_world'))


def fit_all():
  L=pickle.load(open(S+'/evset.pkl','rb')); L=[x for x in L if x['cl']]
  F=sorted({x['true'] for x in L}-{'멀티·믹스'})
  R._m={'multi':[-9]+[0]*7}
  for x in L:
    rt=R.common(x['sib']); x['mf']=R.mfeat(*R.keep_yarn(x['cl'],rt)); x['rt']=rt; x['solid']=R.read(x['cl'],rt)
  fold=np.array([sum(map(ord,x['p'].rsplit('_c',1)[0]))%5 for x in L]); M=np.array([x['mf'] for x in L]); ym=np.array([x['true']=='멀티·믹스' for x in L])
  def adam(X,Y,sm,lam=1e-3,it=1200,sw=None):
    W=np.zeros((X.shape[1],Y.shape[1])); m=np.zeros_like(W); v=np.zeros_like(W); sw=np.ones(len(X)) if sw is None else sw
    for t in range(1,it+1):
      Z=X@W
      if sm: Z-=Z.max(1,keepdims=True); P=np.exp(Z); P/=P.sum(1,keepdims=True)
      else: P=1/(1+np.exp(-Z))
      G=X.T@((P-Y)*sw[:,None])/len(X)+lam*W; m=.9*m+.1*G; v=.99*v+.01*G*G; W-=.03*(m/(1-.9**t))/(np.sqrt(v/(1-.99**t))+1e-8)
    return W
  X=np.concatenate([R.feat(x['solid'][0][0]) for x in L]); yi=np.array([F.index(x['true']) if not m else -1 for x,m in zip(L,ym)])
  def fitF(ix):
    ix=ix[yi[ix]>=0]
    for r in range(2):                       # 정답 가운데 동떨어진 것(잘못 적힌 것)은 빼고 한 번 더
      W=adam(X[ix],np.eye(len(F))[yi[ix]],True)
      if r==0:
        Z=X[ix]@W; Z-=Z.max(1,keepdims=True); P=np.exp(Z); P/=P.sum(1,keepdims=True); ix=ix[P[np.arange(len(ix)),yi[ix]]>.04]
    return W
  al=np.arange(len(L)); pred=[None]*len(L)
  for k in range(5):
    tr=al[fold!=k]; te=al[fold==k]; W=fitF(tr); wm=adam(M[tr],ym[tr].astype(float)[:,None],False)
    for i in te: pred[i]='멀티·믹스' if (M[i]@wm)[0]>R.MULTI else F[int((X[i]@W).argmax())]
  def rep(sel,t):
    n=len(sel); print(t,n,'옛 %.1f%%'%(100*sum(L[i]['read']==L[i]['true'] for i in sel)/n),'새 %.1f%%'%(100*sum(pred[i]==L[i]['true'] for i in sel)/n))
  rep(al,'전체'); rep([i for i in al if L[i]['rand']],'무작위')
  for r in sorted({x['reg'] for x in L}): rep([i for i in al if L[i]['reg']==r],r)
  for c in ['ok','family','label','background','partial','dark']: rep([i for i in al if L[i]['cause']==c],c)
  pm=np.array([p=='멀티·믹스' for p in pred]); print('멀티 정밀',(pm&ym).sum()/pm.sum(),'찾음',(pm&ym).sum()/ym.sum())
  W=fitF(al); wm=adam(M,ym.astype(float)[:,None],False)
  json.dump({'families':F,'w':[[round(float(v),4) for v in r] for r in W],'multi':[round(float(v),4) for v in wm[:,0]]},open(R.MODEL,'w',encoding='utf-8'),ensure_ascii=False)
  R._m=None
  for i,x in enumerate(L): x['pred']=pred[i]; x['out']=R.read(x['cl'],x['rt'])
  pickle.dump([{k:v for k,v in x.items() if k not in('sib','rt')} for x in L],open(S+'/pred.pkl','wb'))


if __name__=='__main__':
  gather(); fit_all()
