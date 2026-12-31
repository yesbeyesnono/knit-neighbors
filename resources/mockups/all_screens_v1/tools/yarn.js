/* 새 탭 네 칸(이야기 · 실 구경 · 작가·공방 · 동네)과 실 자랑 흐름. 실·가게·가격·이름·글은 모두 지어낸 견본. window.YPH = tools/yarn/*.jpg */
{ const h=(s,n)=>{ const d=document.createElement('div'); d.innerHTML=s; return n?[...d.children]:d.firstElementChild; }, all=(r,s)=>[...r.querySelectorAll(s)], won=n=>n.toLocaleString('ko-KR')+'원', esc=s=>String(s).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';');
 Object.assign(st,{tabs:'new',yq:'many',dq:'many',tab:'story'}); const only={work:false,follow:false}; let km=0;
 const SW=(t,on)=>`<button type="button" class="only" aria-pressed="${on}">${t}</button>`, AR='<u class="ar"></u>', NOTE='<p class="smp">실, 가게, 가격, 이름은 모두 지어낸 견본이에요</p>';

 /* ── 견본 자료 ── */
 const Y={
  coral:{n:'예시 노을 메리노',c:'노을 분홍',x:'#D98A73',im:'coral',mix:'울 100%',g:50,m:125,w:'4단계 · 중간 굵기',nd:'대바늘 4.0~4.5mm',ga:'10cm에 22코 30단',cols:['#D98A73','#7FA9BF','#EFE3CB','#6F8B5F','#3A4C74'],
   buy:[['예시 뜨개방',6200,6500,4,'12월 28일'],['예시 온라인 실몰',5800,6900,3,'12월 21일'],['예시 공방 실바람',7000,7000,2,'11월 30일']],wk:['mitten','scarf','shawl'],pt:[['beanie','방울 달린 줄무늬 비니',2],['scarf','두 코 고무뜨기 목도리',5]]},
  water:{n:'예시 물결 코튼',c:'물빛',x:'#7FA9BF',im:'water',mix:'면 60%, 아크릴 40%',g:40,m:110,w:'3단계 · 조금 가는 굵기',nd:'코바늘 5/0호',ga:'10cm에 24코 28단',cols:['#7FA9BF','#E3BF55','#EFE3CB'],
   buy:[['예시 온라인 실몰',3200,3800,5,'12월 26일'],['예시 뜨개방',3900,3900,1,'10월 14일']],wk:['bag','socks'],pt:[['bag','그래니 스퀘어 가방',5]]},
  cream:{n:'예시 솜사탕 알파카',c:'우유 크림',x:'#EFE3CB',im:'cream',mix:'알파카 70%, 나일론 30%',g:50,m:140,w:'5단계 · 도톰한 굵기',nd:'대바늘 5.5~6.0mm',ga:'10cm에 16코 22단',cols:['#EFE3CB','#D98A73'],buy:[],wk:['lace','cable'],pt:[['sweater','톱다운 스웨터',8]]},
  moss:{n:'예시 이끼 트위드',c:'이끼 초록',x:'#6F8B5F',im:'moss',mix:'울 80%, 나일론 20%',g:50,m:115,w:'4단계 · 중간 굵기',nd:'대바늘 4.5mm',ga:'10cm에 20코 28단',cols:['#6F8B5F','#3A4C74'],buy:[['해외 직구',9800,11500,3,'12월 9일']],wk:['shawl'],pt:[['shawl','세모 숄',4]]},
  navy:{n:'예시 밤하늘 울',c:'남색',x:'#3A4C74',im:'navy',mix:'울 100%',g:50,m:125,w:'4단계 · 중간 굵기',nd:'대바늘 4.0mm',ga:'10cm에 22코 30단',cols:['#3A4C74','#E3BF55'],buy:[['예시 뜨개방',6500,6500,3,'12월 12일']],wk:['night'],pt:[['night','줄무늬 긴 목도리',4]]},
  butter:{n:'예시 버터 램스울',c:'버터 노랑',x:'#E3BF55',im:'butter',mix:'울 100%',g:50,m:120,w:'4단계 · 중간 굵기',nd:'대바늘 4.5mm',ga:'10cm에 20코 28단',cols:['#E3BF55'],buy:[],wk:['bag'],pt:[]}};
 const STASH=[['coral',3],['cream',2],['navy',4],['butter',1]];   /* 내 실함(나만 봄) */
 const SHOPS=['예시 뜨개방','예시 온라인 실몰','예시 공방 실바람','예시 나무실 가게'], ELSE=['해외 직구','선물 받았어요','기억나지 않아요'];

 /* ── 글 한 장: 떠낸 홈 글과 같은 틀에 담아, 사진 펼치기·이름 줄은 원래 코드가 만든다 ── */
 const ACT=part('all','.acts')[0].outerHTML, FACE={}; for(const t of ['pic','mix']) part(t,'.pgroup').forEach(g=>FACE[g.querySelector('.who b').textContent]=g.querySelector('.ava').innerHTML);
 let no=0; const post=o=>{ const a=h(ACT); all(a,'span').forEach((s,i)=>s.textContent=[o.like||'',o.re||'',''][i]); all(a,'button').forEach(b=>b.classList.remove('on'));
  const g=h(`<div class="pgroup" id="pg-n${++no}"><div class="post"><div class="avacol"><div class="ava">${FACE[o.who]||o.who.split(' ').at(-1)[0]}</div></div><div class="col"><div class="who"><b>${esc(o.who)}</b>${o.job?`<em class="job">${o.job}</em>`:''}<time>${o.t}</time><button class="menu" aria-label="더 보기">···</button></div><div class="txt">${esc(o.txt||'')}</div>${o.ims?`<div class="pgrid">${o.ims.map(k=>`<img src="${YPH[k]?.[0]||IMG[k]||k}" data-r="${YPH[k]?.[1]||RATIO[k]||1}" alt="">`).join('')}</div>`:''}</div></div></div>`); g.querySelector('.col').append(a); g._o=o; return g; };
 const mins=g=>{ const t=g.querySelector('time').textContent, n=parseInt(t); return t==='방금'?0:/분/.test(t)?n:/시간/.test(t)?n*60:/^\d+일/.test(t)?n*1440:1e6; };
 const take=ids=>ids.map(([t,id])=>part(t,'#'+id)[0]), byTime=a=>a.sort((x,y)=>mins(x)-mins(y));

 /* ── 이야기 ── */
 const MINE=[]; ONE.on.post=p=>{ const g=post({who:'예시회원',t:'방금',txt:p.body,ims:p.photos.length?p.photos:null}); if(p.info){ const w=document.createElement('div'); w.className='wcard mine'; w.innerHTML=p.info; g.querySelector('.acts').before(w); } MINE.unshift(g); st.tabs='new'; st.tab='story'; only.work=false; shut(); draw(); };
 function story(f){ const m=part('meet','.mcard').slice(0,3), box=h('<div id="meetSoon"><div class="mshd"><b>예정 모임</b><small>가까운 날짜부터</small></div><div class="msrow"></div></div>'); box.querySelector('.msrow').append(...m); f.before(box); v.querySelector('#tagRow').before(box);
  f.append(h(`<div class="fbar"><b>새 이야기</b>${SW('작품만 보기',only.work)}</div>`));
  let g=[...MINE.map(x=>{ const c=x.cloneNode(true); c._o=x._o; return c; }),...byTime(take([['pic','pg-lace'],['mix','pg-p11'],['rank','pg-p1'],['mpic','pg-p17'],['pic','pg-night'],['work','pg-p3'],['rank','pg-p4'],['mpic','pg-p7'],['work','pg-p9'],['work','pg-p10'],['pic','pg-p6'],['pic','pg-long'],['pic','pg-shawl']]))];
  if(only.work) g=g.filter(x=>x.querySelector('.wcard')); f.append(...g); if(only.work) return;
  g[1].after(part('friends','#frRec')[0]); if(st.own==='on') [[5,0],[9,2]].forEach(([i,k])=>ownCard(OWN[k],g[i])); }
 function ownCard(html,at){ const c=el('own',html); at.after(c); all(c,'.obuy,.oln button').forEach(b=>b.onclick=soon); const vd=c.querySelector('.ovd'); if(vd) vd.onclick=()=>vd.setAttribute('aria-label',vd.classList.toggle('play')?'영상 멈춤':'영상 재생'); return c; }
 const soon=()=>sheet(el('osoon','다음 화면은 아직 그리지 않았어요'));

 /* ── 실 구경 ── */
 const paid=b=>b?[b.at,b.price&&'1볼 '+won(b.price),b.day&&b.day+'에 삼'].filter(Boolean).join(' · '):'';
 const yrow=(k,n,sub)=>`<button type="button" class="yrow" data-y="${k}"><i style="background:${Y[k].x}"></i><span><b>${Y[k].n}</b><small>${sub||Y[k].c+' · '+n+'볼'}</small></span>${AR}</button>`;
 const BRAG=[];
 const YP=()=>[...BRAG,
  {who:'겨울목도리',t:'24분',ims:['coral'],y:[['coral',6]],b:{at:'예시 뜨개방',price:6500,day:'12월 28일'},have:5,sug:2,like:18,re:4,txt:'색이 화면보다 조금 더 차분해요. 스웨터를 떠 볼까 해요'},
  {who:'단추상자',t:'2시간',seek:1,y:[['moss',1]],txt:'조끼를 뜨다가 한 볼이 모자라요. 파는 곳을 아시는 분 계실까요?',like:3,re:2,tell:2},
  {who:'포근한코',t:'5시간',ims:['group'],y:[['coral',2],['butter',1],['cream',3],['moss',2],['navy',4]],b:{at:'예시 온라인 실몰',day:'12월 26일'},have:9,sug:4,like:31,re:7,txt:'연말에 하나씩 모은 실이에요'},
  {who:'오후세시',t:'1일',ims:['water'],y:[['water',2]],have:3,sug:1,like:9,re:1}].slice(0,st.yq==='few'?1+BRAG.length:9);
 const popular=()=>{ const c=el('own ypop','<div class="oh"><b>요즘 많이 쓰는 실</b></div><p>최근 완성작품 인증에 자주 쓰인 실이에요</p>'+[['coral',12],['water',9],['cream',7]].map(([k,n])=>`<button type="button" class="prow" data-y="${k}"><img src="${YPH[Y[k].im][0]}" alt=""><span><b>${Y[k].n}</b><small>작품 ${n}개</small></span><em>${Y[k].wk.slice(0,2).map(w=>`<img src="${IMG[w]}" alt="">`).join('')}</em></button>`).join('')); return c; };
 function yarns(f){ f.append(h('<div class="yact"><button type="button" class="big" data-a="brag">내 실 자랑하기</button><button type="button" class="sub" data-a="seek">이 실 찾아요</button></div>'));
  const g=YP().map(post); f.append(...g); st.yq==='few'?f.querySelector('.yact').after(popular()):g[Math.min(1+BRAG.length,g.length-1)].after(popular()); f.append(h(NOTE)); }
 /* 글 아래에 실 줄과 반응을 붙인다 */
 function deco(g){ const o=g._o, a=g.querySelector('.acts'); if(!o||!a) return; const put=(c,x)=>{ const d=el(c,x); a.before(d); return d; };
  if(o.y){ const many=o.y.length>1, b=paid(o.b), c=put('ybox',(o.seek?'<em class="want">찾고 있어요</em>':'')+o.y.map(([k,n])=>yrow(k,n,o.seek?Y[k].c+' · '+n+'볼 필요해요':many?n+'볼':'')).join('')+(many&&o.y.length>3?`<button type="button" class="ymore">${o.y.length-3}가지 더 보기</button>`:'')+(b?`<p>${esc(b)}</p>`:''));
   if(many){ c.classList.add('many'); const more=c.querySelector('.ymore'); if(more) more.onclick=()=>{ c.classList.add('all'); more.remove(); }; }
   if(o.seek){ const d=put('yre',`<button type="button" class="tell">파는 곳 알려 주기${o.tell?' '+o.tell:''}</button>`); d.firstChild.onclick=()=>shops('파는 곳을 골라 주세요',x=>{ o.tell=(o.tell||0)+1; d.firstChild.textContent='파는 곳 알려 주기 '+o.tell; toast_('알려 주셔서 고마워요'); },true); }
   else{ const d=put('yre',`<button type="button" aria-pressed="false">나도 있어요 <span>${o.have||''}</span></button><button type="button" aria-expanded="false">이걸로 뭐 뜰까요? <span>${o.sug||''}</span></button>`), [x,q]=d.children;
    x.onclick=()=>{ const on=x.getAttribute('aria-pressed')!=='true'; x.setAttribute('aria-pressed',on); x.lastChild.textContent=(o.have||0)+(on?1:0)||''; };
    q.onclick=()=>{ const p=g.querySelector('.ysug'); q.setAttribute('aria-expanded',!p); if(p) return p.remove(); const [k,n]=o.y[0], w=Y[k]; const s=el('ysug',(o.sug?`<b>이웃이 권한 것</b>`:'<b>아직 권한 이웃이 없어요</b>')+(o.sug?w.pt.concat([['mitten','배색 손모아장갑',2]]).slice(0,2).map(([im,t,c],i)=>`<div><img src="${IMG[im]}" alt=""><span>${t}<small>${['실타래','보리차한잔'][i]} · ${n>=c?`${c}볼이면 돼요`:`${c-n}볼만 더 있으면 돼요`}</small></span></div>`).join(''):'')+'<button type="button">나도 권하기</button>'); s.lastChild.onclick=soon; d.after(s); }; } }
  if(o.card){ const c=o.card, d=put('pcard',`<div><b>${c.n}</b><small>${c.s}</small>${c.p?`<strong>${c.p}</strong>`:''}</div><button type="button">${c.a}</button>`); d.lastChild.onclick=soon; }
  if(o.job){ const w=g.querySelector('.who'), b=document.createElement('button'), on=()=>FOL.has(o.who), set=()=>{ b.textContent=on()?'팔로우 중':'팔로우'; b.setAttribute('aria-pressed',on()); }; g.classList.add('pro'); b.type='button'; b.className='fol'; w.querySelector('.menu').before(b); set(); b.onclick=()=>{ on()?FOL.delete(o.who):FOL.add(o.who); all(v,'.pgroup.pro').forEach(x=>x._fol()); }; g._fol=set; } }

 /* ── 작가·공방 ── */
 const FOL=new Set(['예시 뜨개방']);
 const PRO=[
  {who:'예시 작가 모아',job:'작가',t:'50분',ims:['cable'],txt:'겨울 스웨터에 넣을 무늬를 고르고 있어요. 이번에는 꽈배기 폭을 조금 넓혔어요',like:42,re:11},
  {who:'예시 공방 실바람',job:'공방',t:'3시간',ims:['cafe'],txt:'처음 코바늘을 잡는 분도 괜찮아요. 실과 바늘은 공방에 있어요',like:15,re:3,card:{n:'코바늘 첫걸음 클래스',s:'1월 14일 (목) 오전 10:30 · 정원 4명',p:'35,000원',a:'문의하기'}},
  {who:'예시 작가 바늘숲',job:'작가',t:'5시간',txt:'소매 코를 주울 때 두 단에 한 코씩 건너뛰면 구멍이 덜 생겨요',like:27,re:6},
  {who:'예시 작가 모아',job:'작가',t:'1일',ims:['beanie'],txt:'새 도안을 올렸어요. 두 볼이면 하나 나와요',like:38,re:9,card:{n:'방울 달린 줄무늬 비니',s:'도안 · 대바늘 2단계 · 실 2볼',p:'5,000원',a:'도안 보기'}},
  {who:'예시 뜨개방',job:'실 가게',t:'2일',ims:['shelf'],txt:'겨울 실이 새로 들어왔어요',like:12,re:2}];
 function pros(f){ f.append(h(`<div class="fbar"><b>작가와 공방의 새 소식</b>${SW('팔로우만',only.follow)}</div>`)); const g=PRO.filter(o=>!only.follow||FOL.has(o.who)).map(post); f.append(...g); if(!g.length) f.append(h('<p class="none">아직 팔로우한 작가나 공방이 없어요</p>')); if(!only.follow&&st.own==='on') ownCard(OWN[1],g[2]); f.append(h(NOTE)); }

 /* ── 동네: 10km → 30km → 50km ── */
 const DONG=[[10,'예시동',['mix','pg-p11']],[10,'나무동',['rank','pg-p1']],[10,'예시동',['rank','pg-p4']],[10,'바늘동',['work','pg-p9']],[30,'호수동',['pic','pg-night']],[30,'언덕동',['work','pg-p3']],[30,'나루동',['work','pg-p10']],[50,'들꽃동',['pic','pg-lace']],[50,'새벽동',['pic','pg-long']]];
 function dongs(f){ const lo={many:10,few:30,rare:50}[st.dq]; km=Math.max(km,lo); const skip={many:0,few:3,rare:6}[st.dq];
  f.append(h(`<div class="nearbar"><i class="ico" data-ico="location"><b>📍</b></i><span><b>예시동</b> 주변 ${km}km 안의 글</span><a>내 동네 바꾸기 ›</a></div>`)); if(lo>10) f.append(h(`<p class="wide">${lo===30?10:30}km 안에 새 글이 적어 ${lo}km까지 넓혔어요</p>`));
  DONG.forEach(([k,d,id],i)=>{ if(i<skip&&i!==1||k>km) return; if(st.dq==='many'&&k>10&&DONG[i-1][0]!==k) f.append(h(`<p class="step">${DONG[i-1][0]}km 밖, ${k}km 안의 글</p>`)); const g=take([id])[0]; g.dataset.d=d; f.append(g); });
  const nx={10:30,30:50}[km]; f.append(h(nx?`<button type="button" class="widen">${nx}km까지 넓혀 보기</button>`:'<p class="none">50km 안의 새 글을 모두 봤어요</p>')); }

 /* ── 화면 그리기(이전 탭은 원래 draw 그대로) ── */
 const old=draw, TAB={story:['이야기',story],yarn:['실 구경',yarns],pro:['작가·공방',pros],dong:['동네',dongs]};
 draw=function(keep){ if(st.tabs==='old'){ if(TAB[st.tab]&&st.tab!=='dong') st.tab='rank'; app.classList.remove('nt'); return old(); } app.classList.add('nt'); if(!TAB[st.tab]) st.tab='story'; if(!keep) km=0; const y=v.scrollTop;
  v.innerHTML=TABS.pic; const f=v.querySelector('#feed'); f.replaceChildren(); all(v,'#homeNotice,#feedmore,.feedmore').forEach(x=>x.remove());
  v.querySelector('#commTabs').innerHTML=Object.entries(TAB).map(([k,[t]])=>`<button data-f="${k}" class="${k===st.tab?'on':''}">${t}</button>`).join(''); if(st.tab!=='story') v.querySelector('#tagRow').remove();
  TAB[st.tab][1](f); v.querySelector('.top h1').insertAdjacentHTML('beforeend','<span>우리 동네 뜨개 이야기</span>'); sheet(); full(); meetMark(v); all(v,'.pgroup').forEach(deco);
  all(v,'.pgroup[data-d]').forEach(g=>g.querySelector('.who time').append(' · '+g.dataset.d)); hup(false); v.classList.remove('hfix'); last=0; v.scrollTop=keep?y:0; };
 v.addEventListener('click',e=>{ const t=e.target, on=t.closest('.only'); if(on){ const k=st.tab==='pro'?'follow':'work'; only[k]=!only[k]; draw(1); } else if(t.closest('.widen')){ km={10:30,30:50}[km]; draw(1); }
  else{ const y=t.closest('[data-y]'), a=t.closest('[data-a]')?.dataset.a; if(y) page(y.dataset.y); if(a==='brag') pick(); if(a==='seek') seek_(); } });

 /* 고른 실의 사진만 모아 한 장으로 */
 const PIC={}; for(const k in Y){ const i=PIC[k]=new Image(); i.src=YPH[Y[k].im][0]; }
 const collage=y=>{ if(y.length<2) return Y[y[0][0]].im; const c=document.createElement('canvas'), n=y.length, col=n>3?2:n; c.width=600; c.height=600; const x=c.getContext('2d'), rows=Math.ceil(n/col); x.fillStyle='#fff'; x.fillRect(0,0,600,600);
  y.forEach(([k],i)=>{ const r=i/col|0, inRow=r===rows-1?n-r*col:col, w=600/inRow, hh=600/rows, im=PIC[k], s=Math.max(w/im.width,hh/im.height), sw=w/s, sh=hh/s; x.drawImage(im,(im.width-sw)/2,(im.height-sh)/2,sw,sh,(i%col)*w+(i%col?3:0),r*hh+(r?3:0),w-(i%col?3:0),hh-(r?3:0)); }); return c.toDataURL('image/jpeg',.82); };

 /* ── 화면 전체를 덮는 화면들 ── */
 const stack=[]; const show=()=>{ all(app,'.scr,.tst').forEach(x=>x.remove()); const s=stack.at(-1); if(s) app.append(s); ONE.out({nav:!s}); if(s) s.querySelector('.sb').scrollTop=s._y||0; };
 const back=()=>{ sheet(); stack.pop(); show(); }, shut=()=>{ sheet(); stack.length=0; show(); };
 function scr(title,body,foot=''){ const p=stack.at(-1); if(p) p._y=p.querySelector('.sb').scrollTop; const s=el('scr',`<header><button type="button" class="bk" aria-label="뒤로"><i></i></button><h1>${title}</h1></header><div class="sb">${body}</div>${foot?`<footer>${foot}</footer>`:''}`); s.querySelector('.bk').onclick=back; stack.push(s); show(); return s; }
 let tt; const toast_=t=>{ app.querySelector('.tst')?.remove(); const d=el('tst',esc(t)); d.setAttribute('role','status'); app.append(d); clearTimeout(tt); tt=setTimeout(()=>d.remove(),2200); };

 /* 실 페이지 */
 function page(k){ const y=Y[k], mine=STASH.find(x=>x[0]===k)?.[1]||0, cnt=y.buy.reduce((a,b)=>a+b[3],0), lo=Math.min(...y.buy.map(b=>b[1])), hi=Math.max(...y.buy.map(b=>b[2])), rng=(a,b)=>a===b?won(a):`${a.toLocaleString('ko-KR')}~${won(b)}`;
  const s=scr('실 정보',`<img class="yim" src="${YPH[y.im][0]}" alt=""><div class="yh"><b>${y.n}</b><p>${y.mix}</p><div class="ycs">${y.cols.map(c=>`<i style="background:${c}"></i>`).join('')}<span>${y.cols.length}가지 색</span></div></div>
   <dl><div><dt>굵기</dt><dd>${y.w}</dd></div><div><dt>1볼</dt><dd>${y.g}g · ${y.m}m</dd></div><div><dt>바늘</dt><dd>${y.nd}</dd></div><div><dt>게이지</dt><dd>${y.ga}</dd></div></dl>
   <section><h2>회원들이 산 곳</h2>${cnt>=3?`<p class="rng"><b>1볼 ${rng(lo,hi)}</b><small>최근 석 달, 회원 ${cnt}명이 적은 값이에요</small></p>`+y.buy.map(b=>`<div class="buy"><span><b>${b[0]}</b><small>${b[3]}명 · 최근 ${b[4]}</small></span><em>${rng(b[1],b[2])}</em></div>`).join(''):'<p class="none">아직 산 곳을 적은 회원이 없어요</p>'}</section>
   <section><h2>이 실로 뜬 작품</h2><div class="wks">${y.wk.map(w=>`<img src="${IMG[w]}" alt="견본 작품">`).join('')}</div></section>
   <section><h2>뜰 수 있는 도안</h2>${y.pt.length?y.pt.map(([im,t,n])=>`<button type="button" class="pt"><img src="${IMG[im]}" alt=""><span><b>${t}</b><small>실 ${n}볼${mine?mine>=n?' · 내 실로 뜰 수 있어요':` · ${n-mine}볼만 더 있으면 돼요`:''}</small></span>${AR}</button>`).join(''):'<p class="none">아직 이 실에 맞는 도안이 없어요</p>'}</section>${NOTE}`,
   `<button type="button" class="sub">이 실 찾아요</button><button type="button" class="big">${mine?'자랑하기':'나도 있어요'}</button>`);
  all(s,'.pt').forEach(b=>b.onclick=soon); const [a,b]=s.querySelectorAll('footer button'); a.onclick=()=>seek_(k); b.onclick=()=>{ if(mine) return form([[k,mine]]); const on=b.classList.toggle('done'); b.textContent=on?'나도 있어요 ✓':'나도 있어요'; }; }

 /* 자랑하기 1: 새로 찍기 / 실함에서 고르기(여러 개면 한 장에) */
 function pick(){ const sel=new Set(), s=scr('어떤 실을 자랑할까요?',`<button type="button" class="shot"><i></i><span><b>새 실 찍기</b><small>찍으면 실함에도 담겨요</small></span>${AR}</button><h2>내 실함</h2><p class="hint">여러 개를 고르면 한 장에 담겨요. 고른 실만 공개돼요</p>${STASH.map(([k,n])=>`<button type="button" class="stk" data-k="${k}" aria-pressed="false"><img src="${YPH[Y[k].im][0]}" alt=""><span><b>${Y[k].n}</b><small>${Y[k].c} · ${n}볼</small></span><i></i></button>`).join('')}`,'<button type="button" class="big" disabled>실을 골라 주세요</button>'), b=s.querySelector('footer .big');
  s.querySelector('.shot').onclick=done; all(s,'.stk').forEach(x=>x.onclick=()=>{ const k=x.dataset.k; sel.has(k)?sel.delete(k):sel.add(k); x.setAttribute('aria-pressed',sel.has(k)); b.disabled=!sel.size; b.textContent=sel.size?`${sel.size}가지 자랑하기`:'실을 골라 주세요'; }); b.onclick=()=>form(STASH.filter(x=>sel.has(x[0]))); }
 /* 실함에 담은 직후(앱의 실 촬영 끝 화면에 [자랑하기]를 더한 것) */
 function done(){ const k='coral', s=scr('',`<div class="dn"><i>✓</i><h2>실함에 담았어요</h2><p><b>${Y[k].n}</b><br>${Y[k].c} · 3볼</p></div>`,'<button type="button" class="big">자랑하기</button><button type="button" class="sub">실 하나 더 찍기</button><button type="button" class="lnk">내 실함 보기</button>'); s.classList.add('dnp'); const [a,b,c]=s.querySelectorAll('footer button'); a.onclick=()=>form([[k,3]]); b.onclick=c.onclick=soon; }
 /* 자랑하기 2: 카드는 채워져 있고, 산 곳·가격·산 날·한마디는 비워 둬도 된다 */
 function form(y){ const many=y.length>1, pic=collage(y), d={}, s=scr('실 자랑하기',`<div class="fcard"><img src="${YPH[pic]?.[0]||pic}" alt=""><div>${y.map(([k,n])=>`<p><i style="background:${Y[k].x}"></i><span><b>${Y[k].n}</b><small>${Y[k].c} · ${n}볼</small></span></p>`).join('')}</div></div>
   <h2>어디서 샀나요?</h2><p class="hint">비워 둬도 올릴 수 있어요. 적어 주시면 같은 실을 찾는 이웃에게 도움이 돼요</p>
   <button type="button" class="fld" data-f="at"><span>산 곳</span><b>고르기</b>${AR}</button>
   ${many?'':'<label class="fld"><span>1볼 가격</span><input inputmode="numeric" maxlength="7" placeholder="적기" aria-label="1볼 가격"><em>원</em></label>'}
   <label class="fld"><span>산 날</span><b>고르기</b>${AR}<input type="date" max="2026-12-31" aria-label="산 날"></label>
   <h2>한마디</h2><textarea maxlength="200" rows="3" placeholder="색이나 촉감, 뜨고 싶은 것을 적어 주세요" aria-label="한마디"></textarea><p class="hint">지금 고른 실만 실 구경에 보여요. 실함의 다른 실은 나만 봐요</p>`,'<button type="button" class="big">올리기</button>');
  s.querySelector('[data-f=at]').onclick=e=>{ const b=e.currentTarget.querySelector('b'); shops('어디서 샀나요?',x=>{ d.at=x; b.textContent=x; b.classList.add('on'); }); };
  const pr=s.querySelector('input[inputmode]'); if(pr) pr.oninput=()=>{ const n=+pr.value.replace(/\D/g,''); d.price=n; pr.value=n?n.toLocaleString('ko-KR'):''; };
  const da=s.querySelector('input[type=date]'); da.onchange=()=>{ const [,m,x]=da.value.split('-'), b=da.parentNode.querySelector('b'); d.day=x?`${+m}월 ${+x}일`:''; b.textContent=d.day||'고르기'; b.classList.toggle('on',!!d.day); };
  s.querySelector('footer .big').onclick=()=>{ BRAG.unshift({who:'예시회원',t:'방금',ims:[pic],y,b:d,txt:s.querySelector('textarea').value.trim()}); st.tab='yarn'; shut(); draw(); toast_('실 구경에 올렸어요'); }; }
 /* 가게 고르기: 목록에서만(링크·광고 글을 적을 수 없게) */
 function shops(t,ok,sell){ const n=el('shp',`<h2>${t}</h2><input type="search" placeholder="가게 이름 찾기" aria-label="가게 이름 찾기"><div>${[...SHOPS,...(sell?ELSE.slice(0,1):ELSE)].map(x=>`<button type="button">${x}</button>`).join('')}</div><button type="button" class="lnk">찾는 가게가 없어요</button>`); all(n,'div button').forEach(b=>b.onclick=()=>{ sheet(); ok(b.textContent); });
  n.querySelector('input').oninput=e=>all(n,'div button').forEach(b=>b.hidden=!b.textContent.includes(e.target.value.trim())); n.querySelector('.lnk').onclick=()=>{ sheet(); toast_('가게 이름을 받는 화면은 아직 없어요'); }; sheet(n); }
 /* 이 실 찾아요 */
 function seek_(k){ let c=k, n=1; const s=scr('이 실 찾아요',`<h2>찾는 실</h2>${k?'':'<input type="search" class="inp" placeholder="실 이름 찾기" aria-label="실 이름 찾기">'}<div class="sk">${(k?[k]:Object.keys(Y)).map(x=>`<button type="button" class="stk" data-k="${x}" aria-pressed="${x===c}"><img src="${YPH[Y[x].im][0]}" alt=""><span><b>${Y[x].n}</b><small>${Y[x].c}</small></span><i></i></button>`).join('')}</div><h2>몇 볼 필요한가요?</h2><div class="cnt"><button type="button" aria-label="한 볼 빼기">−</button><b>1볼</b><button type="button" aria-label="한 볼 더하기">＋</button></div><textarea maxlength="200" rows="2" placeholder="어떤 작품에 쓰는지 적으면 이웃이 돕기 쉬워요" aria-label="한마디"></textarea><p class="hint">파는 곳을 서로 알려 주는 글이에요. 회원끼리 사고팔 수는 없어요</p>`,'<button type="button" class="big">올리기</button>'), b=s.querySelector('footer .big'), up=()=>{ b.disabled=!c; b.textContent=c?'올리기':'실을 골라 주세요'; }; up();
  all(s,'.stk').forEach(x=>x.onclick=()=>{ c=x.dataset.k; all(s,'.stk').forEach(z=>z.setAttribute('aria-pressed',z===x)); up(); }); const q=s.querySelector('.inp'); if(q) q.oninput=()=>all(s,'.stk').forEach(x=>x.hidden=!x.textContent.includes(q.value.trim()));
  const [m,p]=s.querySelectorAll('.cnt button'); m.onclick=()=>{ n=Math.max(1,n-1); m.nextSibling.textContent=n+'볼'; }; p.onclick=()=>{ n++; m.nextSibling.textContent=n+'볼'; };
  b.onclick=()=>{ BRAG.unshift({who:'예시회원',t:'방금',seek:1,y:[[c,n]],txt:s.querySelector('textarea').value.trim()||'파는 곳을 아시는 분 계실까요?'}); st.tab='yarn'; shut(); draw(); toast_('실 구경에 올렸어요'); }; }

 /* ── 시안 설정 ── */
 const G=(k,o)=>`<div class="g" data-n="${k}">${o.map(([a,t])=>`<button type="button" data-v="${a}">${t}</button>`).join('')}</div>`;
 document.querySelector('#ctl .pan').prepend(...h(`<div class="r ponly">${G('tabs',[['new','새 탭'],['old','이전 탭']])}</div><div class="r ponly nto">${G('yq',[['many','실 글 많음'],['few','실 글 적음']])}</div><div class="r ponly nto">${G('dq',[['many','동네 글 많음'],['few','적음'],['rare','아주 적음']])}</div>`,1));
 const ui=()=>{ document.body.classList.toggle('oldtabs',st.tabs==='old'); all(document,'#ctl [data-n] button').forEach(b=>b.setAttribute('aria-pressed',st[b.parentNode.dataset.n]===b.dataset.v)); };
 all(document,'#ctl [data-n]').forEach(g=>g.onclick=e=>{ const b=e.target.closest('button'), k=g.dataset.n; if(!b) return; st[k]=b.dataset.v; if(k!=='tabs') st.tab=k==='yq'?'yarn':'dong'; else if(b.dataset.v==='new') st.tab='story'; shut(); draw(); ui(); });
 ui(); draw(); window.NT={page,pick,done,form,shut,back}; }
