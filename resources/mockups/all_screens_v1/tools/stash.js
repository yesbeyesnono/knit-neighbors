/* 마이 → 내 실함: 실을 쭉 찍고(사진 1~3장 = 실 하나) 확인은 마지막에 한 번. 실·브랜드·볼밴드는 모두 지어낸 견본이고 그림도 직접 그린 것 */
{ const app=$('#app'), all=(r,s)=>[...r.querySelectorAll(s)], esc=s=>String(s).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';'), NO='이름 모르는 실';
 const mk=(c,h)=>{ const d=document.createElement('div'); d.className=c; d.innerHTML=h; return d; };
 /* ok: 무엇까지 찍으면 정보가 다 모이는지(앞 1 · 뒤 2 · 옆 3), 0 = 볼밴드 없음 */
 const Y={ coral:{b:'예시 실',n:'노을 메리노',c:'노을 분홍',x:'#D98A73',mix:'울 100%',g:50,m:125,ok:1}, moss:{b:'예시 실',n:'이끼 트위드',c:'이끼 초록',x:'#6F8B5F',mix:'울 80%, 나일론 20%',g:50,m:115,ok:2}, butter:{b:'예시 실',n:'버터 램스울',c:'버터 노랑',x:'#E3BF55',mix:'울 100%',g:50,m:120,ok:3},
  cream:{b:'',n:'',c:'우유 크림',x:'#EFE3CB',mix:'',g:'',m:'',ok:0}, navy:{b:'예시 실',n:'밤하늘 울',c:'남색',x:'#3A4C74',mix:'울 100%',g:50,m:125,ok:1}, water:{b:'예시 실',n:'물결 코튼',c:'물빛',x:'#7FA9BF',mix:'면 60%, 아크릴 40%',g:40,m:110,ok:2} }, ROLL=['coral','moss','butter','cream','navy','water'];
 const SIDE=['앞면','뒷면','옆면'], NTH=['첫','두','세','네','다섯','여섯','일곱','여덟','아홉','열'], nth=i=>(NTH[i]||i+1)+' 번째 실';
 /* 볼밴드 그림 */
 const pic=(k,s)=>{ const y=Y[k], dk='rgba(34,54,42,.22)', yarn=(w,h,cx,cy)=>`<ellipse cx="${cx}" cy="${cy}" rx="${w}" ry="${h}" fill="${y.x}"/><g fill="none" stroke="${dk}" stroke-width="3">${[-3,-2,-1,0,1,2,3].map(i=>`<path d="M${cx-w*.94} ${cy+i*h*.24}Q${cx} ${cy+i*h*.24-h*.34} ${cx+w*.94} ${cy+i*h*.24}"/>`).join('')}</g>`, t=(x,yy,sz,b,s2,a='middle')=>`<text x="${x}" y="${yy}" font-size="${sz}" font-weight="${b}" text-anchor="${a}" fill="#22362A" font-family="sans-serif">${s2}</text>`;
  const band=s===0?(y.ok?`<rect x="118" y="84" width="164" height="132" rx="6" fill="#fffdf7"/><rect x="118" y="84" width="164" height="30" rx="6" fill="#22362A"/><text x="200" y="105" font-size="17" font-weight="700" text-anchor="middle" fill="#fff" font-family="sans-serif">${y.b}</text>`+t(200,158,26,700,y.n)+t(200,192,17,400,y.c):'')
   :s===1?`<rect x="76" y="62" width="248" height="176" rx="6" fill="#fffdf7"/>`+t(96,98,20,700,y.n,'start')+[['소재',y.mix],['바늘','4.0~4.5mm'],['게이지','22코 30단'],y.ok===3?['세탁','찬물 손세탁']:['1볼',`${y.g}g / ${y.m}m`]].map(([a,b],i)=>t(96,132+i*28,17,400,a,'start')+t(160,132+i*28,17,600,b,'start')).join('')
   :`<rect x="150" y="44" width="100" height="212" rx="6" fill="#fffdf7"/>`+t(200,110,26,700,y.g+'g')+t(200,146,26,700,y.m+'m')+`<g fill="#22362A">${[0,5,12,16,24,29,36,42,50].map((d,i)=>`<rect x="${172+d}" y="172" width="${i%3?2:4}" height="48"/>`).join('')}</g>`;
  return 'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice"><rect width="400" height="300" fill="#C9AE88"/><path d="M0 60h400M0 130h400M0 205h400M0 270h400" stroke="#B3966E" stroke-width="2"/>${s===2?yarn(112,104,200,150):yarn(166,118,200,150)}${band}</svg>`); };
 const img=(k,s,a='')=>`<img src="${pic(k,s)}" alt="${a}">`, dot=(c)=>`<i class="dt" style="background:${c}"></i>`;

 /* 실함: 회원 종류(시안 설정)마다 다르게 시작. 담으면 맨 위에 */
 const HAVE={new:[],active:[['coral',3,3],['navy',4,1],['water',5,5],['moss',2,0]],author:[['water',10,8],['moss',6,2],['coral',4,4],['navy',2,0]]}, rows=w=>HAVE[w].map(x=>Array.isArray(x)?{...Y[x[0]],k:x[0],balls:x[1],left:x[2],s:0}:x); for(const w in HAVE) HAVE[w]=rows(w);
 const spec=y=>[y.mix,y.g&&y.g+'g',y.m&&y.m+'m'].filter(Boolean).join(' · '), name=y=>y.rd?'읽고 있어요':y.n||NO;
 /* 읽기 전에 담은 실은 실함에서 읽는 대로 채워진다 */
 const sync=()=>{ for(const w in HAVE) HAVE[w].forEach(r=>{ if(!r.y) return; Object.assign(r,val(r.y)); r.rd=r.y.got<r.y.sh.length; if(!r.rd) delete r.y; }); };
 let filt='all', speed='fast';

 /* ── 화면 쌓기 ── */
 const stack=[]; const top=()=>stack.at(-1);
 const show=()=>{ all(app,'.sx').forEach(x=>x.remove()); const s=top(); if(s) app.append(s); $('#my').inert=!!s; ONE.out({nav:!s||!!s._nav}); };
 const scr=(cls,title,body,foot,nav)=>{ const s=mk('sx '+cls,`<div class="ph"><button type="button" data-s="back" aria-label="뒤로"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><h1>${title}</h1></div><div class="pb">${body}</div>${foot?`<div class="ft">${foot}</div>`:''}`); s._nav=nav; s.querySelector('[data-s=back]').onclick=()=>s._back?s._back():back(); return s; };
 const push=s=>{ stack.push(s); show(); return s; }, back=()=>{ stack.pop(); show(); }, swap=s=>{ stack.pop(); return push(s); }, home=()=>{ stack.length=0; list(); }, on=(s,m)=>all(s,'[data-s]').forEach(b=>{ const f=m[b.dataset.s]; if(f) b.onclick=()=>f(b); });
 const soon=t=>toast(t||'다음 화면은 아직 그리지 않았어요');

 /* ── 내 실함 ── */
 function list(){ sync(); const H=HAVE[who], left=H.filter(y=>y.left>0), L=filt==='left'?left:filt==='done'?H.filter(y=>!(y.left>0)):H;
  const s=scr('','내 실함',`<div class="add"><button type="button" data-s="cam"><svg viewBox="0 0 24 24"><path d="M4 7.500h3.500l1.500-2.300h6l1.500 2.300H20a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8.500a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="3.600"/></svg><b>사진으로 담기</b><span>이어서 쭉 찍어요</span></button><button type="button" data-s="name"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/></svg><b>이름으로 담기</b><span>실 이름을 찾아요</span></button></div>
   ${H.length?`<div class="cnt"><b>실 ${H.length}종</b><span>남은 볼 ${left.reduce((a,y)=>a+y.left,0)}볼</span></div><div class="seg">${[['all','전체'],['left','남은 실'],['done','다 쓴 실']].map(([k,t])=>`<button type="button" data-f="${k}" aria-pressed="${filt===k}">${t}</button>`).join('')}</div>`:''}
   ${L.length?`<div class="card">${L.map(y=>`<button type="button" class="yr" data-s="one">${img(y.k,0)}<span><b>${esc(name(y))}</b><small>${y.rd?'다 읽으면 이름과 규격이 채워져요':esc(spec(y)||y.c)}</small>${y.nu?'<small class="nu">방금 담았어요</small>':''}</span><em>${y.left>0?y.left+'볼':'다 씀'}</em></button>`).join('')}</div>`:`<p class="emp">${H.length?'여기에 맞는 실이 없어요':'아직 담은 실이 없어요<br>산 실을 찍어 두면 작품을 올릴 때 바로 고를 수 있어요'}</p>`}<p class="foot">실함은 나만 볼 수 있어요<br>실과 브랜드는 모두 지어낸 견본이에요</p>`,'',true);
  on(s,{cam:startCam,name:byName,one:()=>soon('지금 앱의 실 고치기 화면이 열려요')}); all(s,'[data-f]').forEach(b=>b.onclick=()=>{ filt=b.dataset.f; stack.pop(); list(); }); s._list=1; push(s); }

 /* ── 이어 찍기 ── */
 let D=[], cur, timer;
 const fresh=()=>({k:ROLL[D.length%ROLL.length],sh:[],got:0,balls:1});
 /* 읽은 결과: got = 읽기가 끝난 사진 수. 다 모였으면 full */
 const full=y=>{ const t=Y[y.k]; return t.ok&&y.got&&Math.max(...y.sh.slice(0,y.got))+1>=t.ok; };
 function startCam(){ D=[]; cur=fresh(); cam(); }
 const read=y=>setTimeout(()=>{ y.got=y.sh.length; if(top()?._cam&&y===cur) paint(); if(top()?._rev) top()._rev(); if(top()?._list&&HAVE[who].some(r=>r.y===y)){ const a=top().querySelector('.pb').scrollTop; stack.pop(); list(); top().querySelector('.pb').scrollTop=a; } },speed==='fast'?1100:9000);
 function cam(){ const s=mk('sx cam',`<div class="vf"><img class="live" alt="카메라에 비친 실"><div class="bar"><button type="button" data-s="x" aria-label="닫기">✕</button><b class="ti"></b><button type="button" class="fin" data-s="fin">다 찍었어요</button></div><button type="button" class="alb" data-s="alb">사진첩</button><div class="say" role="status"></div><div class="flash"></div><div class="nxt"></div></div>
   <div class="grp"><p></p><div class="sl"></div></div><div class="ctl2"><button type="button" class="tray" data-s="tray"></button><button type="button" class="shut" data-s="shoot" aria-label="찍기"></button><button type="button" class="go" data-s="next">다음 실</button></div><p class="ai">사진은 글자를 읽으려고 AI(외부 처리)가 분석하고, 내 실함에만 비공개로 담겨요</p>`); s._cam=1;
  on(s,{x:leave,fin,alb:()=>soon('사진첩에서 고르는 화면은 아직 그리지 않았어요'),shoot,next,tray:()=>D.length?fin():toast('찍은 실이 여기에 모여요')}); push(s); paint(); }
 /* 다음에 찍을 면: 비어 있는 첫 칸 */
 const nextSide=()=>[0,1,2].find(i=>!cur.sh.includes(i));
 function paint(){ const s=top(), q=x=>s.querySelector(x), n=nextSide(), t=Y[cur.k], busy=cur.got<cur.sh.length&&speed==='fast', f=full(cur), any=cur.sh.length;
  q('.ti').textContent=nth(D.length); q('.live').src=pic(cur.k,t.ok?(n??2):0); q('.fin').disabled=!D.length&&!any;
  const say=!any?['앞면을 찍어 주세요','브랜드와 실 이름이 보이는 쪽이에요']:busy?['읽고 있어요','기다리지 않고 바로 이어서 찍어도 돼요']:f&&t.ok===1&&any===1?['실 사전에서 찾았어요','뒷면은 찍지 않아도 돼요']:f?['다 읽었어요','다음 실로 넘어가세요']:n===1?(cur.got&&!t.ok?['볼밴드가 없는 실인가요?','이대로 다음 실로 넘어가도 돼요']:['뒷면도 찍어 주세요','소재와 무게가 적힌 쪽이에요']):n===2?(cur.got>=2?['옆면도 찍어 주세요','1볼 무게와 길이를 아직 못 찾았어요']:['옆면에도 글이 있으면 찍어 주세요','없으면 다음 실로 넘어가세요']):['세 장을 모두 찍었어요','다음 실로 넘어가세요'];
  q('.say').innerHTML=`<b>${say[0]}</b><span>${say[1]}</span>`; q('.say').classList.toggle('ok',!!f);
  q('.grp p').innerHTML=any?`<b>${nth(D.length)}</b> 사진 ${any}장`:`<b>${nth(D.length)}</b> 사진 1~3장이 실 하나예요`;
  q('.sl').innerHTML=SIDE.map((x,i)=>cur.sh.includes(i)?`<button type="button" data-i="${i}" aria-label="${x} 다시 찍기">${img(cur.k,i)}<span>${x} ✓</span></button>`:`<div class="${i===n&&!f?'now':''}"><i></i><span>${x}</span></div>`).join('');
  all(s,'.sl button').forEach(b=>b.onclick=()=>{ cur.sh=cur.sh.filter(i=>i!==+b.dataset.i); cur.got=Math.min(cur.got,cur.sh.length); paint(); toast(SIDE[b.dataset.i]+'을 다시 찍어 주세요'); });
  const g=q('.go'); g.disabled=!any; g.classList.toggle('pri',!!any&&(!!f||any===3||(!t.ok&&!!cur.got))); q('.shut').classList.toggle('dim',!!f||any===3); q('.shut').disabled=any===3;
  q('.tray').innerHTML=D.length?`${img(D.at(-1).k,0)}<em>${D.length}</em><span>찍은 실</span>`:'<i></i><span>찍은 실</span>'; q('.tray').setAttribute('aria-label',`찍은 실 ${D.length}개`); q('.ai').style.visibility=D.length||any?'hidden':''; }
 function shoot(){ const n=nextSide(); if(n===undefined) return; cur.sh.push(n); cur.sh.sort(); const s=top(), fl=s.querySelector('.flash'); fl.classList.remove('on'); void fl.offsetWidth; fl.classList.add('on'); read(cur); paint(); }
 const keep=()=>{ if(cur.sh.length) D.push(cur); cur=fresh(); };
 function next(){ if(!cur.sh.length) return; keep(); const s=top(), x=s.querySelector('.nxt'); paint(); x.innerHTML=`<b>${nth(D.length)}</b><span>새 실의 앞면부터 찍어 주세요</span>`; x.classList.remove('on'); void x.offsetWidth; x.classList.add('on'); }
 function leave(){ const n=D.length+(cur.sh.length?1:0); if(!n) return back(); ask('담지 않고 닫을까요?',`찍은 실 ${n}개의 사진이 지워져요.`,'닫기',back,'이어서 찍기'); }
 function fin(){ keep(); if(!D.length) return; review(); }

 /* ── 확인은 한 번만 ── */
 const val=y=>{ const t=Y[y.k], e=y.ed||{}, r=y.got>0, b=y.got>=1&&(t.ok===1||y.sh.includes(1)), w=r&&t.ok&&(t.ok===1||t.ok===2&&y.sh.includes(1)||y.sh.includes(2)); return {k:y.k,x:t.x,c:e.c??(r?t.c:''),b:e.b??(r?t.b:''),n:e.n??(r&&(y.sh.includes(0)||y.sh.includes(1))?t.n:''),mix:e.mix??(b?t.mix:''),g:e.g??(w?t.g:''),m:e.m??(w?t.m:'')}; };
 const miss=(y,v)=>y.got<y.sh.length||!Y[y.k].ok?[]:[[v.n,'이름'],[v.mix,'소재'],[v.g,'무게'],[v.m,'길이']].filter(a=>!a[0]).map(a=>a[1]);
 const step=(y)=>`<div class="st"><span>몇 볼 있나요?</span><button type="button" data-d2="-1" aria-label="한 볼 빼기">−</button><b>${y.balls}볼</b><button type="button" data-d2="1" aria-label="한 볼 더하기">＋</button></div>`;
 const wire=(c,y)=>all(c,'[data-d2]').forEach(b=>b.onclick=()=>{ y.balls=Math.max(1,y.balls+ +b.dataset.d2); c.querySelector('.st b').textContent=y.balls+'볼'; });
 function review(){ const s=scr('rev','찍은 실 확인하기','',''); s._back=()=>{ const x=D.pop(); cur=x||fresh(); stack.pop(); paintBack(); }; const box=s.querySelector('.pb'); s.append(mk('ft','<button type="button" class="b"></button>'));
  s._rev=()=>{ const y0=box.scrollTop, ph=D.reduce((a,y)=>a+y.sh.length,0); box.innerHTML=`<p class="lead"><b>실 ${D.length}개, 사진 ${ph}장</b>틀린 곳만 눌러서 고치면 돼요</p>`;
   D.forEach((y,i)=>{ const v=val(y), m=miss(y,v), rd=y.got<y.sh.length, c=mk('card rc',`<button type="button" class="hd2" data-e="1"><span class="th">${y.sh.map(j=>img(y.k,j,SIDE[j]))  .join('')}</span><span class="tx"><b>${rd?'읽고 있어요':esc(v.n?v.b+' '+v.n:NO)}</b><small>${rd?'기다리지 않고 담아도 돼요':dot(v.x)+esc(v.c||'색 고르기')}</small>${rd?'':`<small>${esc(spec(v))}</small>`}</span>${CAR}</button>${m.length?`<div class="ms"><p>${m.join(', ')}${m.at(-1)==='이름'?'을':'를'} 못 찾았어요</p><div><button type="button" class="b s" data-e="2">한 장 더 찍기</button><button type="button" class="b s" data-e="1">직접 적기</button></div></div>`:''}${step(y)}`);
    all(c,'[data-e]').forEach(b=>b.onclick=()=>b.dataset.e==='2'?more(y):edit(y)); if(y.sh.length===3) c.querySelector('[data-e="2"]')?.remove(); wire(c,y); box.append(c); });
   box.append(mk('','<button type="button" class="b s w" data-s="add">실 더 찍기</button>')); box.querySelector('[data-s=add]').onclick=()=>{ cur=fresh(); stack.pop(); paintBack(); };
   const f=s.querySelector('.ft .b'); f.textContent=`실 ${D.length}개 담기`; f.disabled=!D.length; f.onclick=save; box.scrollTop=y0; };
  push(s); s._rev(); }
 const paintBack=()=>{ show(); if(top()?._cam) paint(); };
 /* 빠진 정보만 한 장 더 */
 function more(y){ const n=[0,1,2].find(i=>!y.sh.includes(i)), s=mk('sx cam',`<div class="vf">${img(y.k,n,'카메라에 비친 실')}<div class="bar"><button type="button" data-s="x" aria-label="닫기">✕</button><b class="ti">${SIDE[n]} 한 장 더</b><span></span></div><div class="say"><b>${n===2?'무게와 길이가 적힌 쪽이에요':'소재와 무게가 적힌 쪽이에요'}</b><span>${esc(val(y).n||NO)} 사진에 더해져요</span></div></div><div class="ctl2"><span></span><button type="button" class="shut" data-s="sh" aria-label="찍기"></button><span></span></div>`); on(s,{x:back,sh:()=>{ y.sh.push(n); y.sh.sort(); back(); top()._rev(); setTimeout(()=>{ y.got=y.sh.length; top()?._rev?.(); },1100); }}); push(s); }
 /* 고치기: 읽은 값과 사진 묶음 */
 function edit(y){ const v=val(y), i=D.indexOf(y), s=scr('','실 고치기',`<div class="phs">${y.sh.map((j,a)=>`<div>${img(y.k,j,SIDE[j])}<span>${SIDE[j]}</span>${a?`<button type="button" data-cut="${j}">다른 실이에요</button>`:''}</div>`).join('')}</div><div class="card">${[['b','브랜드'],['n','실 이름'],['c','색'],['mix','소재'],['g','1볼 무게','g'],['m','1볼 길이','m']].map(([k,t,u])=>`<label class="fl"><span>${t}</span><input data-v="${k}" value="${esc(v[k])}" placeholder="모르면 비워 두세요" ${u?'inputmode="numeric" maxlength="5"':'maxlength="40"'}>${u?`<em>${u}</em>`:''}</label>`).join('')}</div>${i?'<button type="button" class="b s w" data-s="join">앞의 실과 합치기</button>':''}<button type="button" class="tx2" data-s="del">이 실 빼기</button>`,'<button type="button" class="b" data-s="ok">다 고쳤어요</button>');
  const done=()=>{ back(); top()._rev(); }; all(s,'[data-cut]').forEach(b=>b.onclick=()=>{ const j=+b.dataset.cut; y.sh=y.sh.filter(x=>x!==j); y.got=y.sh.length; D.splice(i+1,0,{k:y.k,sh:[j],got:1,balls:1}); done(); toast('사진을 다른 실로 나눴어요'); });
  on(s,{ok:()=>{ const e={}; all(s,'[data-v]').forEach(x=>{ if(x.value.trim()!==String(v[x.dataset.v])) e[x.dataset.v]=x.value.trim(); }); y.ed={...y.ed,...e}; done(); },del:()=>ask('이 실을 뺄까요?','사진도 함께 지워져요.','빼기',()=>{ D.splice(i,1); back(); D.length?top()._rev():(cur=fresh(),stack.pop(),paintBack()); }),
   join:()=>{ const p=D[i-1]; const t=[...new Set([...p.sh,...y.sh])]; if(p.sh.length+y.sh.length>3) return toast('실 하나에는 사진을 세 장까지 담아요'); while(t.length<p.sh.length+y.sh.length) t.push([0,1,2].find(x=>!t.includes(x))); p.sh=t.sort(); p.got=p.sh.length; D.splice(i,1); done(); toast('앞의 실과 합쳤어요'); }}); push(s); }
 function save(){ const L=D.map(y=>{ const v=val(y); return {...v,balls:y.balls,left:y.balls,nu:1,y,rd:y.got<y.sh.length}; }); HAVE[who].forEach(y=>delete y.nu); HAVE[who].unshift(...L); P[who].stash=HAVE[who].length+'종'; draw(); ok(L); D=[]; }
 /* 담은 뒤 */
 function ok(L,more){ const b=L.filter(y=>y.n&&Y[y.k].n===y.n), s=mk('sx okp',`<div class="pb"><div><i>✓</i><h1>${L.length>1?`실 ${L.length}개를 담았어요`:'실함에 담았어요'}</h1>${L.slice(0,4).map(y=>`<p>${dot(y.x)}${esc(name(y))} ${y.balls}볼</p>`).join('')}${L.length>4?`<p>그리고 ${L.length-4}개 더</p>`:''}</div></div><div class="ft">${more?'<button type="button" class="b" data-s="more">하나 더 담기</button>':''}${b.length?`<button type="button" class="b ${more?'s':''}" data-s="brag">자랑하기</button>`:''}<button type="button" class="b ${more||b.length?'s':''}" data-s="list">내 실함 보기</button></div>`);
  on(s,{list:home,more:()=>{ stack.length=0; list(); byName(); },brag:()=>{ home(); ONE.out({brag:b.map(y=>[y.k,y.balls])}); }}); stack.length=1; push(s); }

 /* ── 이름으로 담기 ── */
 function byName(){ const L=ROLL.filter(k=>Y[k].n), s=scr('','이름으로 담기',`<input type="search" class="se" placeholder="브랜드나 실 이름" aria-label="실 이름 찾기"><div class="card">${L.map(k=>`<button type="button" class="yr" data-k2="${k}">${img(k,0)}<span><b>${Y[k].b} ${Y[k].n}</b><small>${spec(Y[k])}</small></span>${CAR}</button>`).join('')}</div><button type="button" class="tx2" data-s="self">찾는 실이 없어요</button>`);
  const q=s.querySelector('.se'); q.oninput=()=>all(s,'.yr').forEach(b=>b.hidden=!b.textContent.replace(/\s/g,'').includes(q.value.replace(/\s/g,''))); all(s,'[data-k2]').forEach(b=>b.onclick=()=>pickOne(b.dataset.k2)); on(s,{self:()=>soon('지금 앱의 직접 적기 화면이 열려요')}); push(s); }
 function pickOne(k){ const y={balls:1}, t=Y[k], C=[[t.c,t.x],['우유 크림','#EFE3CB'],['남색','#3A4C74'],['이끼 초록','#6F8B5F']].filter((c,i,a)=>a.findIndex(z=>z[1]===c[1])===i); let c=0; const s=scr('',t.b+' '+t.n,`<p class="lead">${spec(t)}</p><h2>색</h2><div class="cols">${C.map((x,i)=>`<button type="button" data-c="${i}" aria-pressed="${!i}">${dot(x[1])}${x[0]}</button>`).join('')}</div><div class="card" style="margin-top:20px">${step(y)}</div>`,'<button type="button" class="b" data-s="put">담기</button>');
  all(s,'[data-c]').forEach(b=>b.onclick=()=>{ c=+b.dataset.c; all(s,'[data-c]').forEach(z=>z.setAttribute('aria-pressed',z===b)); }); wire(s,y); on(s,{put:()=>{ const r={...t,k,c:C[c][0],x:C[c][1],balls:y.balls,left:y.balls,nu:1}; HAVE[who].forEach(z=>delete z.nu); HAVE[who].unshift(r); P[who].stash=HAVE[who].length+'종'; draw(); ok([r],1); }}); push(s); }

 document.addEventListener('click',e=>{ if(e.target.closest('[data-k=stash]')){ e.stopPropagation(); stack.length=0; list(); } },true);
 for(const w in HAVE) if(HAVE[w].length) P[w].stash=HAVE[w].length+'종'; draw();
 const g=mk('g','<button type="button" data-sp="fast">사진을 바로 읽을 때</button><button type="button" data-sp="slow">읽기가 늦을 때</button>'), ui=()=>all(g,'button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.sp===speed)); g.onclick=e=>{ const b=e.target.closest('button'); if(b){ speed=b.dataset.sp; ui(); } }; ui(); $('#ctl').append(g);
 $('#cWho').addEventListener('click',()=>{ stack.length=0; show(); }); }
