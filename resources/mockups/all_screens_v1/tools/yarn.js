/* 새 탭 네 칸(이야기 · 언박싱 · 작가·공방 · 모임)과 언박싱 올리기. 실·가게·가격·이름·글은 모두 지어낸 견본. window.YPH = tools/yarn/*.jpg */
{ const h=(s,n)=>{ const d=document.createElement('div'); d.innerHTML=s; return n?[...d.children]:d.firstElementChild; }, all=(r,s)=>[...r.querySelectorAll(s)], won=n=>n.toLocaleString('ko-KR')+'원', esc=s=>String(s).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';');
 Object.assign(st,{tabs:'new',yq:'many',dq:'many',tab:'story'}); const only={work:false,follow:false,kind:'전체'}; let km=0;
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


 /* ── 글 한 장: 떠낸 홈 글과 같은 틀에 담아, 사진 펼치기·이름 줄은 원래 코드가 만든다 ── */
 const ACT=part('all','.acts')[0].outerHTML, FACE={}; for(const t of ['pic','mix']) part(t,'.pgroup').forEach(g=>FACE[g.querySelector('.who b').textContent]=g.querySelector('.ava').innerHTML);
 let no=0; const post=o=>{ const a=h(ACT); all(a,'span').forEach((s,i)=>s.textContent=[o.like||'',o.re||'',''][i]); all(a,'button').forEach(b=>b.classList.remove('on'));
  const g=h(`<div class="pgroup" id="pg-n${++no}"><div class="post"><div class="avacol"><div class="ava">${FACE[o.who]||o.who.split(' ').at(-1)[0]}</div></div><div class="col"><div class="who"><b>${esc(o.who)}</b>${o.job?`<em class="job">${o.job}${o.k?' · '+o.k:''}</em>`:''}<time>${o.t}</time><button class="menu" aria-label="더 보기">···</button></div><div class="txt">${esc(o.txt||'')}</div>${o.ims?`<div class="pgrid">${o.ims.map(k=>`<img src="${YPH[k]?.[0]||IMG[k]||k}" data-r="${YPH[k]?.[1]||RATIO[k]||1}" alt="">`).join('')}</div>`:''}</div></div></div>`); g.querySelector('.col').append(a); g._o=o; return g; };
 const mins=g=>{ const t=g.querySelector('time').textContent, n=parseInt(t); return t==='방금'?0:/분/.test(t)?n:/시간/.test(t)?n*60:/^\d+일/.test(t)?n*1440:1e6; };
 const take=ids=>ids.map(([t,id])=>part(t,'#'+id)[0]), byTime=a=>a.sort((x,y)=>mins(x)-mins(y));

 /* ── 이야기 ── */
 const MINE=[]; ONE.on.post=p=>{ const g=post({who:'예시회원',t:'방금',txt:p.body,ims:p.photos.length?p.photos:null}); if(p.info){ const w=document.createElement('div'); w.className='wcard mine'; w.innerHTML=p.info; g.querySelector('.acts').before(w); } MINE.unshift(g); st.tabs='new'; st.tab='story'; only.work=false; shut(); draw(); };
 /* 예정 모임은 채팅 목록 맨 위로 옮김(chat.js) — 이야기에는 글만 */
 function story(f){
  only.work=false; /* '새 이야기 · 작품만 보기' 줄은 뺌(대표 2027-01-02) */
  let g=[...MINE.map(x=>{ const c=x.cloneNode(true); c._o=x._o; return c; }),...byTime([...SAY.map(post),...take([['pic','pg-lace'],['mix','pg-p11'],['rank','pg-p1'],['mpic','pg-p17'],['pic','pg-night'],['work','pg-p3'],['rank','pg-p4'],['mpic','pg-p7'],['work','pg-p9'],['work','pg-p10'],['pic','pg-p6'],['pic','pg-long'],['pic','pg-shawl']])])];
  if(only.work) g=g.filter(x=>x.querySelector('.wcard')); f.append(...g); if(only.work) return;
  g[1].after(part('friends','#frRec')[0]); if(st.own==='on') [[5,0],[9,2]].forEach(([i,k])=>ownCard(OWN[k],g[i])); }
 function ownCard(html,at){ const c=el('own',html); at.after(c); all(c,'.obuy,.oln button').forEach(b=>b.onclick=soon); const vd=c.querySelector('.ovd'); if(vd) vd.onclick=()=>vd.setAttribute('aria-label',vd.classList.toggle('play')?'영상 멈춤':'영상 재생'); return c; }
 const soon=()=>sheet(el('osoon','다음 화면은 아직 그리지 않았어요'));

 /* ── 언박싱: 산 것을 한 장에 찍어 자랑. 사진 한 장씩 화면 폭에 꽉 차게. 질문·찾는 글도 여기에 ── */
 const TAG=['어렵게 구했어요','새로 나왔어요','수입 실'], KIND=['실','키트','부자재'], BRAG=[];
 /* g: [종류, 이름, 값, 만든 이] · at: 산 곳 · url: 링크를 적은 글만 · made: 이 실로 뜬 작품 */
 const UN=[
  {who:'겨울목도리',t:'24분',im:'haul',txt:'연말 세일에서 데려온 실이에요',at:'예시 뜨개방',g:[['실','예시 노을 메리노',6500],['실','예시 버터 램스울'],['실','예시 이끼 트위드']],like:42,re:[['포근한코','버터 색이 정말 고와요'],['단추상자','저도 이번 주말에 가 보려고요']],made:['mitten','scarf','shawl'],y:'coral'},
  {who:'오후세시',t:'1시간',im:'kit',tag:'새로 나왔어요',txt:'비니 키트가 왔어요',at:'예시 온라인 실몰',url:'yarnmall.example.com/beanie-kit',pr:{n:'방울 달린 줄무늬 비니 키트',s:'예시 온라인 실몰',im:'kit'},g:[['키트','방울 달린 줄무늬 비니 키트',28000,'예시 작가 모아']],like:27,re:[['겨울목도리','바늘도 들어 있나요?'],['오후세시','네, 대바늘까지 들어 있어요']]},
  {who:'실타래',t:'2시간',im:'hank',tag:'수입 실',txt:'석 달 기다린 타래실',at:'해외 직구',g:[['실','예시 북쪽바다 타래실',24000]],like:58,re:[['보리차한잔','관세도 내셨나요?']]},
  {who:'보리차한잔',t:'3시간',q:'질문',txt:'예시 물결 코튼으로 여름 가방을 떠도 늘어나지 않을까요?',re:[['겨울목도리','두 겹으로 뜨면 괜찮았어요'],['실타래','손잡이만 단단하게 떠 보세요']],like:4},
  {who:'포근한코',t:'5시간',im:'tools',txt:'바늘 세트를 드디어 바꿨어요',at:'예시 나무실 가게',g:[['부자재','대바늘 세트',39000],['부자재','단수 표시 고리']],like:19,re:[]},
  {who:'단추상자',t:'7시간',im:'bowl',tag:'어렵게 구했어요',txt:'나무로 깎은 얀 홀더',at:'예시 공방 실바람',g:[['부자재','나무 얀 홀더',45000]],like:63,re:[['오후세시','공방에 아직 남아 있을까요?']]},
  {who:'단추상자',t:'9시간',q:'찾아요',txt:'예시 이끼 트위드 한 볼을 찾고 있어요. 파는 곳을 아시는 분 계실까요?',re:[['포근한코','예시 나무실 가게에서 봤어요']],like:3},
  {who:'포근한코',t:'1일',im:'group',txt:'연말에 하나씩 모은 다섯 가지 색',at:'동네 벼룩시장',g:[['실','예시 솜사탕 알파카'],['실','예시 밤하늘 울',6500]],like:31,re:[],made:['night','lace'],y:'navy'},
  {who:'오후세시',t:'1일',im:'water',txt:'물빛 두 볼',g:[['실','예시 물결 코튼']],like:9,re:[],made:['bag','socks'],y:'water'},
  {who:'겨울목도리',t:'2일',im:'moss',txt:'트위드는 처음이에요',at:'선물 받았어요',like:12,re:[]}];
 /* 산 곳: 상품 링크(url·pr) / 목록의 가게(우리가 넣어 둔 주소로) / 이름만 */
 const SHOP={'예시 뜨개방':'knitroom.example.com','예시 온라인 실몰':'yarnmall.example.com','예시 공방 실바람':'silbaram.example.com','예시 나무실 가게':'treeyarn.example.com'}, PR={n:'예시 노을 메리노 50g',s:'예시 온라인 실몰',im:'coral'};
 const LIST=()=>[...BRAG,...(st.yq==='few'?UN.slice(0,2):UN)], SELF=['해외 직구','선물 받았어요'];
 const popular=()=>el('own ypop','<div class="oh"><b>요즘 많이 쓰는 실</b></div><p>최근 완성작품 인증에 자주 쓰인 실이에요</p>'+[['coral',12],['water',9],['cream',7]].map(([k,n])=>`<button type="button" class="prow" data-y="${k}"><img src="${YPH[Y[k].im][0]}" alt=""><span><b>${Y[k].n}</b><small>작품 ${n}개</small></span><em>${Y[k].wk.slice(0,2).map(w=>`<img src="${IMG[w]}" alt="">`).join('')}</em></button>`).join(''));
 const src=k=>YPH[k]?.[0]||k;
 function tile(o){ const b=document.createElement('button'), a=o.t==='방금'?o.t:o.t+' 전'; b.type='button'; b.className='utl'+(o.im?'':' q'); b.innerHTML=o.im?`<span class="im"><img src="${src(o.im)}" alt="${esc(o.who)} 님이 산 것을 찍은 사진">${o.tag?`<em>${o.tag}</em>`:''}</span><b>${esc(o.txt||o.g?.[0]?.[1]||'새로 샀어요')}</b><small>${esc([o.who,o.at,a].filter(Boolean).join(' · '))}</small>`:`<em>${o.q}</em><b>${esc(o.txt)}</b><small>${esc(o.who)} · ${o.re.length?'답 '+o.re.length+'개':'첫 답을 기다려요'}</small>`; b.onclick=()=>one(o); return b; }
 function yarns(f){ const L=LIST().map(tile), g=el('ufeed'); g.append(...L); if(L.length>5) L[4].after(popular()); else g.append(popular()); f.append(g,h(NOTE)); }
 /* 글 하나 */
 const go_=o=>{ const u=(o.url||SHOP[o.at]).split('/')[0], n=el('ext',`<h2>바깥 사이트로 이동해요</h2><p><b>${esc(u)}</b><br>${o.who_?'판매하는 분의 상품 화면이 열려요':o.url?'회원이 붙여 넣은 상품 주소예요':'가게 첫 화면이 열려요'}. 결제와 개인정보 입력은 그 사이트에서 이루어져요</p><button type="button" class="big">열기</button>`); n.querySelector('.big').onclick=()=>{ sheet(); toast_('시안이라 바깥 사이트를 열지 않아요'); }; sheet(n); };
 const buy=o=>o.pr?`<button type="button" class="ubuy"><img src="${src(o.pr.im)}" alt=""><span>여기서 샀어요<small>${esc(o.pr.n)}</small><small>${esc(o.pr.s)}</small></span>${AR}</button>`:SHOP[o.at]?`<button type="button" class="ubuy"><span>여기서 샀어요<small>${esc(o.at)} · 가게 첫 화면</small></span>${AR}</button>`:`<p>${SELF.includes(o.at)?esc(o.at):'산 곳 · '+esc(o.at)}</p>`;
 function one(o){ const s=scr('Unboxing',`${o.im?`<img class="uim" src="${src(o.im)}" alt="산 것을 찍은 사진">`:''}<div class="uwho"><i>${FACE[o.who]||esc(o.who[0])}</i><span><b>${esc(o.who)}</b><small>${o.t}${o.t==="방금"?"":" 전"}</small></span><button type="button" class="ulk" aria-pressed="false" aria-label="좋아요"><svg viewBox="0 0 24 24"><path d="M12 20s-7.500-4.700-7.500-10.200A4.200 4.200 0 0 1 12 7.300a4.200 4.200 0 0 1 7.500 2.500C19.500 15.300 12 20 12 20Z"/></svg><em>${o.like||''}</em></button></div>
   ${o.tag||o.q?`<em class="utag">${o.tag||o.q}</em>`:''}${o.txt?`<p class="utx">${esc(o.txt)}</p>`:''}
   ${o.g?.length||o.at?`<div class="ubox">${(o.g||[]).map(([k,n,w,m])=>`<div><em>${k}</em><span><b>${esc(n)}</b>${m?`<small>${esc(m)}</small>`:''}</span>${w?`<strong>${won(w)}</strong>`:''}</div>`).join('')}${o.at?buy(o):''}</div>`:''}
   ${o.made?`<button type="button" class="umd">이 실로 떴어요 <b>작품 ${o.made.length}개</b>${AR}</button>`:''}<h2>댓글</h2><div class="ucm"></div>`,`<input class="inp" maxlength="200" placeholder="${o.q?'답을 적어 주세요':'댓글을 적어 주세요'}" aria-label="댓글"><button type="button" class="big" disabled>남기기</button>`);
  const q=x=>s.querySelector(x), cm=()=>q('.ucm').innerHTML=o.re.length?o.re.map(([w,t])=>`<p><b>${esc(w)}</b>${esc(t)}</p>`).join(''):`<p class="none">${o.q?'아는 것을 알려 주세요':'아직 댓글이 없어요'}</p>`, i=q('footer .inp'), b=q('footer .big'); cm(); s.classList.add('uone');
  q('.ulk').onclick=e=>{ const x=e.currentTarget, on=x.getAttribute('aria-pressed')!=='true'; x.setAttribute('aria-pressed',on); x.querySelector('em').textContent=(o.like||0)+(on?1:0)||''; };
  i.oninput=()=>b.disabled=!i.value.trim(); b.onclick=()=>{ o.re.push(['예시회원',i.value.trim()]); i.value=''; b.disabled=true; cm(); q('.sb').scrollTop=9e9; };
  if(q('.ubuy')) q('.ubuy').onclick=()=>go_(o); if(q('.umd')) q('.umd').onclick=()=>{ const m=scr('이 실로 뜬 작품',`<p class="hint">이야기에 올라온 작품이에요</p><div class="umg">${o.made.map(w=>`<button type="button"><img src="${IMG[w]}" alt="견본 작품"></button>`).join('')}</div><button type="button" class="umd">실 정보 보기${AR}</button>`); all(m,'.umg button').forEach(x=>x.onclick=()=>toast_('이야기의 그 작품 글이 열려요')); m.querySelector('.umd').onclick=()=>page(o.y); }; }
 const ALB=['haul','kit','hank','tools','bowl','group','coral','water','moss'], PIC='<svg viewBox="0 0 24 24"><rect x="3" y="4.500" width="18" height="15" rx="2.500"/><circle cx="8.500" cy="9.500" r="1.700"/><path d="m3.500 17 5-4.500 3.500 3 3.500-4 5 5.500"/></svg>';
 /* 사진첩: 앱에서는 휴대폰의 사진첩이 그대로 열린다 */
 const album=cb=>{ const n=el('alb',`<h2>사진첩</h2><div>${ALB.map((k,i)=>`<button type="button" aria-label="사진 ${i+1}"><img src="${src(k)}" alt=""></button>`).join('')}</div>`); all(n,'div button').forEach((b,i)=>b.onclick=()=>{ sheet(); cb(ALB[i]); }); sheet(n); };
 /* 올리기: 찍어 둔 사진 한 장을 고르고 한마디. 나머지는 적고 싶은 사람만 */
 function unbox(){ let im='', tag='', open=false; const R=[], s=scr('Unboxing',`<div class="uph"></div><textarea maxlength="200" rows="3" placeholder="무엇을 샀는지, 궁금한 것도 좋아요" aria-label="한마디"></textarea><button type="button" class="fld umo" aria-expanded="false"><span>산 곳과 이름 적기</span><b>안 적어도 돼요</b>${AR}</button><div class="umb" hidden><h2>산 곳</h2><div class="uat"></div><h2>산 것</h2><div class="urs"></div><button type="button" class="lnk uad">하나 더 적기</button><h2>표시</h2><div class="chs">${TAG.map(t=>`<button type="button" aria-pressed="false">${t}</button>`).join('')}</div></div>`,'<button type="button" class="big" disabled>올리기</button>'), q=x=>s.querySelector(x), ta=q('textarea'), up=q('footer .big'), ok=()=>up.disabled=!im&&!ta.value.trim(); s.classList.add('unb');
    const ph=()=>{ const d=q('.uph'); d.innerHTML=im?`<img src="${src(im)}" alt="고른 사진"><button type="button" class="re">사진 바꾸기</button>`:`<button type="button" class="cam">${PIC}<b>사진첩에서 고르기</b><span>산 것이 모두 보이는 사진이면 좋아요</span></button>`; d.querySelector('button').onclick=pick; }, pick=()=>album(k=>{ im=k; ph(); ok(); }); setTimeout(()=>{ if(!im&&stack.at(-1)===s) pick(); },250); ph(); ta.oninput=ok;
  const add=()=>{ const x={k:'실',n:'',w:0,m:''}, d=el('urw',`<div class="chs">${KIND.map(k=>`<button type="button" aria-pressed="${k==='실'}">${k}</button>`).join('')}</div><input class="inp" maxlength="40" placeholder="이름" aria-label="산 것 이름"><input class="inp" data-m hidden maxlength="30" placeholder="만든 작가나 공방" aria-label="만든 작가나 공방"><label class="fld"><span>가격</span><input inputmode="numeric" maxlength="9" placeholder="적기" aria-label="가격"><em>원</em></label>`); R.push(x); q('.urs').append(d);
   const [n,m]=all(d,'.inp'), w=d.querySelector('[inputmode]'); all(d,'.chs button').forEach(b=>b.onclick=()=>{ x.k=b.textContent; all(d,'.chs button').forEach(z=>z.setAttribute('aria-pressed',z===b)); m.hidden=x.k!=='키트'; }); n.oninput=()=>x.n=n.value.trim(); m.oninput=()=>x.m=m.value.trim(); w.oninput=()=>{ x.w=+w.value.replace(/\D/g,''); w.value=x.w?x.w.toLocaleString('ko-KR'):''; }; }; add(); q('.uad').onclick=add;
  /* 산 곳: 둘 중 하나 */
  let W={}; const at_=()=>{ const d=q('.uat'); if(W.at||W.pr){ d.innerHTML=`<div class="upk">${W.pr?`<img src="${src(W.pr.im)}" alt="">`:''}<span><b>${esc(W.pr?W.pr.n:W.at)}</b><small>${esc(W.pr?W.pr.s:SHOP[W.at]?'누르면 가게 첫 화면이 열려요':'이름만 보여요')}</small></span><button type="button">바꾸기</button></div>`; d.querySelector('button').onclick=()=>{ W={}; at_(); }; return; }
   d.innerHTML='<input class="inp" type="url" inputmode="url" maxlength="300" placeholder="상품 링크 붙여 넣기" aria-label="상품 링크"><p class="hint" role="status"></p><button type="button" class="fld"><span>가게 이름으로 찾기</span><b></b>'+AR+'</button>'; const [l]=all(d,'input'), m=d.querySelector('.hint');
   l.oninput=()=>{ const u=l.value.trim().replace(/^https?:\/\//i,''); if(/^([\w-]+\.)+[a-z]{2,}\/\S+/i.test(u)) { W={at:PR.s,url:u,pr:PR}; at_(); } else m.textContent=u.length>7?'상품 화면의 주소를 통째로 붙여 넣어 주세요':''; };
   d.querySelector('.fld').onclick=()=>shops('어디서 샀나요?',x=>{ W={at:x}; at_(); }); }; at_();
  q('.umo').onclick=()=>{ open=!open; q('.umb').hidden=!open; q('.umo').setAttribute('aria-expanded',open); if(open) q('.umo').scrollIntoView({block:'start'}); };
  all(s,'.umb>.chs button').forEach(b=>b.onclick=()=>{ tag=tag===b.textContent?'':b.textContent; all(s,'.umb>.chs button').forEach(z=>z.setAttribute('aria-pressed',z.textContent===tag)); });
  up.onclick=()=>{ const g=R.filter(x=>x.n).map(x=>[x.k,x.n,x.w,x.k==='키트'?x.m:'']); add_({who:'예시회원',t:'방금',im,tag:im?tag:'',q:im?'':'질문',txt:ta.value.trim(),...W,g,like:0,re:[]});
   if(im&&(!g.length||g.some(x=>x[0]!=='부자재'))) ask_(); }; }
 const add_=o=>{ BRAG.unshift(o); st.tabs='new'; st.tab='yarn'; shut(); draw(); toast_('Unboxing에 올렸어요'); };
 /* 올린 직후 한 번만: 실함은 다른 일이라 건너뛸 수 있게 */
 function ask_(){ app.querySelector('.tst')?.remove(); const n=el('ext','<h2>이 중에 실함에 담을 실이 있나요?</h2><p>Unboxing에 올렸어요. 실함에 담아 두면 작품을 올릴 때 바로 고를 수 있어요</p><button type="button" class="big">실함에 담기</button><button type="button" class="sub">괜찮아요</button>'), [a,b]=n.querySelectorAll('button'); a.onclick=()=>{ sheet(); ONE.out({stash:1}); }; b.onclick=()=>sheet(); sheet(n); }
 ONE.on.unbox=()=>{ st.tabs='new'; st.tab='yarn'; shut(); draw(); unbox(); };
 /* 작가·공방 글의 카드와 팔로우 */
 function deco(g){ const o=g._o, a=g.querySelector('.acts'); if(!o||!a) return; const put=(c,x)=>{ const d=el(c,x); a.before(d); return d; };
  if(o.un){ const u=o.un, d=put('pcard un',`<div><b>Unboxing</b><small>${esc([u.at&&'산 곳 '+u.at,u.g&&u.g.map(x=>x[0]).filter((x,i,a)=>a.indexOf(x)===i).join(', ')].filter(Boolean).join(' · '))}</small></div><button type="button">보기</button>`); d.lastChild.onclick=()=>one(u); }
  if(o.x){ const x=o.x, m=o.k==='모임', d=put('pcard',`<div><b>${esc(x.n)}</b><small>${esc(m?`${x.day} ${x.time} · ${x.at} · ${x.cap}명 중 ${cnt_(x)}명`:x.has.join(', '))}</small><strong>${m?fee(x):won(x.p)}</strong></div><button type="button">${m?'모임 보기':x.left?'보러 가기':'다 팔렸어요'}</button>`); d.lastChild.onclick=()=>m?meet_(o):goods_(o); }
  if(o.job&&(g.dataset.d||o.who==='예시회원')) g.classList.add('pro','nof');
  else if(o.job){ const w=g.querySelector('.who'), b=document.createElement('button'), on=()=>FOL.has(o.who), set=()=>{ b.textContent=on()?'팔로우 중':'팔로우'; b.setAttribute('aria-pressed',on()); }; g.classList.add('pro'); b.type='button'; b.className='fol'; w.querySelector('.menu').before(b); set(); b.onclick=()=>{ on()?FOL.delete(o.who):FOL.add(o.who); all(v,'.pgroup.pro').forEach(x=>x._fol()); }; g._fol=set; } }

 /* ── 작가·공방 ── */
 const FOL=new Set(['예시 뜨개방']);
 /* 작가·공방·가게가 똑같이 올리는 세 가지: 소식 · 모임(비용만 무료/유료) · 판매. 모임은 모임 탭에만 나온다. 도안은 아직 정하지 않음. 평소 글(SAY)은 이야기에 */
 const M=(n,day,time,at,cap,join,fee,inc)=>({k:'모임',n,day,time,at,cap,join,fee,inc,pay:fee?'paid':'free'}), G_=(n,p,has,left,url)=>({k:'판매',n,p,has,left,url});
 const PRO=[
  {who:'예시 뜨개방',job:'가게',k:'소식',t:'50분',ims:['shelf'],txt:'겨울 실이 새로 들어왔어요',like:12,re:2},
  {who:'예시 공방 실바람',job:'공방',k:'모임',t:'3시간',ims:['meet_hook'],txt:'처음 코바늘을 잡는 분도 괜찮아요',like:15,re:3,x:M('코바늘 첫걸음','1월 14일 (목)','오전 10:30','예시 공방 실바람',4,2,35000,'실과 바늘이 들어 있어요')},
  {who:'예시 작가 바늘숲',job:'작가',k:'모임',t:'5시간',txt:'뜨던 목도리를 들고 오세요. 막힌 곳을 같이 봐요',like:27,re:6,x:M('겨울 목도리 함께 뜨기','1월 16일 (토)','오후 2:00','예시동 작은 카페',8,3,0,'음료는 각자 주문해요')},
  {who:'예시 작가 모아',job:'작가',k:'판매',t:'1일',ims:['kit'],txt:'두 볼이면 하나 나오는 비니 키트예요',like:38,re:9,x:G_('방울 달린 줄무늬 비니 키트',28000,['실 2볼','대바늘 4.5mm','종이 설명서'],12,'moa.example.com/beanie-kit')},
  {who:'예시 공방 실바람',job:'공방',k:'소식',t:'2일',txt:'1월 첫 주 일요일은 쉬어요. 월요일 오전 10시에 다시 문을 열어요',like:6,re:0},
  {who:'예시 공방 실바람',job:'공방',k:'판매',t:'3일',ims:['bowl'],txt:'나무를 하나씩 깎아 만들어요',like:63,re:5,x:G_('나무 얀 홀더',45000,['얀 홀더 1개'],3,'silbaram.example.com/bowl')},
  {who:'예시 뜨개방',job:'가게',k:'판매',t:'4일',ims:['hank'],txt:'세 가지 색을 한 묶음으로 담았어요',like:21,re:1,x:G_('겨울 바다 타래실 묶음',24000,['타래실 3개'],8,'knitroom.example.com/hank')},
  {who:'예시 뜨개방',job:'가게',k:'모임',t:'4일',txt:'가게 안쪽 큰 탁자에서 떠요',like:9,re:2,x:M('토요일 아침 뜨개','1월 9일 (토)','오전 10:00','예시 뜨개방',6,4,0,'실은 가져오세요')},
  {who:'예시 작가 모아',job:'작가',k:'판매',t:'6일',ims:['tools'],txt:'천 주머니까지 직접 만들었어요',like:19,re:0,x:G_('대바늘 세트',39000,['대바늘 7쌍','천 주머니','단수 표시 고리 4개'],0,'moa.example.com/needle')}];
 const SAY=[{who:'예시 작가 모아',t:'50분',ims:['cable'],txt:'겨울 스웨터에 넣을 무늬를 고르고 있어요. 이번에는 꽈배기 폭을 조금 넓혔어요',like:42,re:11},{who:'예시 작가 바늘숲',t:'5시간',txt:'소매 코를 주울 때 두 단에 한 코씩 건너뛰면 구멍이 덜 생겨요',like:27,re:6}];
 const fee=x=>x.fee?won(x.fee):'무료', JOIN=new Set(), cnt_=x=>x.join+(JOIN.has(x)&&(!x.fee||x.ok)?1:0);
 /* 종류 고르는 글자 줄과 판매 몰아 보기는 만들어 둔 채 숨김: 올라온 순서대로 한 줄로(대표 2027-01-02). '작가와 공방 · 팔로우만' 줄도 뺌. 다시 보려면 KBAR=true */
 const KBAR=false;
 function pros(f){ const k=only.kind; if(!KBAR) only.follow=false; else f.append(h(`<div class="kbar" role="tablist">${['전체','소식','판매'].map(x=>`<button type="button" role="tab" aria-selected="${x===k}" data-kd="${x}">${x}</button>`).join('')}${SW('팔로우만',only.follow)}</div>`));
  let L=PRO.filter(o=>o.k!=='모임'&&(!only.follow||FOL.has(o.who))&&(k==='전체'||o.k===k)); if(!L.length) f.append(h(`<p class="none">팔로우한 작가와 공방의 ${k==='전체'?'글이':k+(k==='소식'?'이':'가')} 아직 없어요</p>`));
  if(k==='판매'){ const g=el('sgr'); L.sort((a,b)=>!a.x.left-!b.x.left).forEach(o=>{ const b=h(`<button type="button"><img src="${src(o.ims[0])}" alt="">${o.x.left?'':'<em>다 팔렸어요</em>'}<strong>${won(o.x.p)}</strong><b>${esc(o.x.n)}</b><small>${esc(o.who)}</small></button>`); b.onclick=()=>goods_(o); g.append(b); }); f.append(g); }
  else { const g=L.map(post); f.append(...g); if(k==='전체'&&!only.follow&&st.own==='on') ownCard(OWN[1],g[2]); }
  f.append(h(NOTE)); }
 /* 모임 하나 · 판매 하나 */
 const byl=o=>`<div class="uwho"><i>${FACE[o.who]||esc(o.who.split(' ').at(-1)[0])}</i><span><b>${esc(o.who)}</b>${o.job?`<small>${o.job}</small>`:''}</span></div>`, row=(a,b,c)=>`<div><em>${a}</em><span><b>${esc(b)}</b>${c?`<small>${esc(c)}</small>`:''}</span></div>`, ask1=o=>toast_(o.who+' 님과의 채팅이 열려요');
 const mbody=o=>{ const x=o.x, P=x.up&&o.ims; return `${P?`<div class="mpv"><div>${o.ims.map((k,i)=>`<img src="${src(k)}" alt="사진 ${i+1}">`).join('')}</div>${P.length>1?`<em>1/${P.length}</em>`:''}</div>`:x.pic||o.ims||x.up?`<img class="uim${x.pic||x.up?' wd':''}" src="${mpic(o)}" alt="">`:''}<h2 class="xt">${esc(x.n)}</h2>${byl(o)}<div class="ubox">${row('언제',x.day+' '+x.time,[x.dur,x.rep].filter(Boolean).join(' · '))}${row('어디서',x.at,[x.spot,x.ad].filter(Boolean).join('\n'))}${row('비용',fee(x),x.inc)}${row('인원',`${x.cap}명 중 ${cnt_(x)}명`)}${x.bring?row('준비물',x.bring):''}</div>${o.txt?`<p class="utx">${esc(o.txt)}</p>`:''}`; }, mswipe=s=>{ const d=s.querySelector('.mpv div'); if(d) d.onscroll=()=>{ const e=s.querySelector('.mpv em'); if(e) e.textContent=Math.round(d.scrollLeft/d.clientWidth)+1+'/'+d.children.length; }; };
 function meet_(o){ const x=o.x, on=JOIN.has(x), full=cnt_(x)>=x.cap, s=scr('모임',mbody(o)+`<p class="hint">${x.mine?'참여하는 분이 생기면 알려 드려요':x.fee?'신청하면 연 분이 확인하고 확정해요. 비용은 채팅방에서 안내받아요':'누르면 바로 참여하고 모임 채팅방이 열려요'}</p>`,`<button type="button" class="sub">문의하기</button><button type="button" class="big"></button>`), [a,b]=s.querySelectorAll('footer button');
  mswipe(s); if(x.mine){ a.hidden=true; b.textContent='내가 만든 모임'; b.disabled=true; b.classList.add('done'); return; } a.onclick=()=>ask1(o); b.textContent=on?(x.fee&&!x.ok?'신청했어요':'참여 중'):full?'자리가 찼어요':x.fee?'신청하기':'참여하기'; b.disabled=full&&!on; b.classList.toggle('done',on); b.onclick=()=>{ on?JOIN.delete(x):JOIN.add(x); stack.pop(); if(st.tab==='meet') draw(1); meet_(o); toast_(on?'취소했어요':x.fee?'신청했어요. 확정되면 알려 드려요':'참여했어요'); }; }
 function goods_(o){ const x=o.x, U=UN.filter(u=>u.im&&u.g?.some(z=>z[1]===x.n)), s=scr('판매',`<img class="uim" src="${src(o.ims[0])}" alt="${esc(x.n)}"><h2 class="xt">${esc(x.n)}</h2><p class="xp">${won(x.p)}</p>${byl(o)}<p class="utx">${esc(o.txt)}</p><div class="ubox">${x.has.length?row('구성',x.has.join(', ')):''}${row('수량',x.left?x.left+'개 남았어요':'다 팔렸어요')}</div>${U.length?`<h2>산 분들의 Unboxing</h2><div class="wks">${U.map(u=>`<button type="button"><img src="${src(u.im)}" alt="${esc(u.who)} 님의 Unboxing"></button>`).join('')}</div>`:''}<p class="hint xh">결제와 배송은 판매하는 분의 가게에서 이루어져요</p>`,`<button type="button" class="sub">문의하기</button><button type="button" class="big" ${x.left?'':'disabled'}>${x.left?'사러 가기':'다 팔렸어요'}</button>`), [a,b]=s.querySelectorAll('footer button');
  a.onclick=()=>ask1(o); b.onclick=()=>go_({url:x.url,who_:1}); all(s,'.wks button').forEach((z,i)=>z.onclick=()=>one(U[i])); }
 /* 올리기 세 가지: ＋ → 가게·작가 메뉴에서 */
 const TODAY='2027-01-02', DW='일월화수목금토', dstr=d=>{ const t=new Date(d+'T00:00'); return `${t.getMonth()+1}월 ${t.getDate()}일 (${DW[t.getDay()]})`; }, tstr=t=>{ const [a,b]=t.split(':').map(Number); return `${a<12?'오전':'오후'} ${a%12||12}:${String(b).padStart(2,'0')}`; };
 function write_(k){ let im=''; const P_='<div class="uph sm"></div>', F={
   '소식':P_+'<textarea data-i="txt" maxlength="300" rows="4" placeholder="알리고 싶은 소식을 적어 주세요" aria-label="소식"></textarea><input class="inp" data-i="url" type="url" maxlength="300" placeholder="링크 (없어도 돼요)" aria-label="링크">',
   '판매':P_+'<input class="inp" data-i="n" maxlength="30" placeholder="이름 (예: 비니 키트)" aria-label="이름"><label class="fld"><span>가격</span><input inputmode="numeric" data-i="p" maxlength="9" placeholder="적기" aria-label="가격"><em>원</em></label><label class="fld"><span>수량</span><input inputmode="numeric" data-i="left" maxlength="4" placeholder="적기" aria-label="수량"><em>개</em></label><input class="inp" data-i="has" maxlength="60" placeholder="구성 (예: 실 2볼, 바늘, 설명서)" aria-label="구성"><textarea data-i="txt" maxlength="300" rows="2" placeholder="소개 한마디" aria-label="소개"></textarea><h2>파는 곳</h2><input class="inp" data-i="url" type="url" maxlength="300" placeholder="내 가게의 상품 링크" aria-label="상품 링크"><p class="hint">결제와 배송은 이 링크의 가게에서 이루어져요</p>'};
  const s=scr(k+' 올리기',F[k],'<button type="button" class="big" disabled>올리기</button>'), q=x=>s.querySelector(x), D={}, up=q('footer .big'), need={'소식':['txt'],'판매':['n','p','left','url']}[k]; s.classList.add('unb');
  const url=()=>/^(https?:\/\/)?([\w-]+\.)+[a-z]{2,}(\/\S*)?$/i.test(D.url||''), ok=()=>up.disabled=need.some(x=>!D[x])||(k==='판매'&&(!im||!url()))||(k==='소식'&&!!D.url&&!url());
  all(s,'[data-i]').forEach(i=>i.oninput=()=>{ const n=i.inputMode==='numeric'; D[i.dataset.i]=n?+i.value.replace(/\D/g,''):i.value.trim(); if(n) i.value=D[i.dataset.i]?D[i.dataset.i].toLocaleString('ko-KR'):''; const z=q(`[data-s=${i.dataset.i}]`); if(z){ const g=D[i.dataset.i]; z.textContent=g?(i.type==='date'?dstr:tstr)(g):'고르기'; z.classList.toggle('on',!!g); } ok(); });
  const d=q('.uph'), ph=()=>{ d.innerHTML=im?`<img src="${src(im)}" alt="고른 사진"><button type="button" class="re">사진 바꾸기</button>`:`<button type="button" class="cam">${PIC}<b>사진첩에서 고르기</b>${k==='소식'?'<span>사진은 없어도 돼요</span>':''}</button>`; d.querySelector('button').onclick=()=>album(x=>{ im=x; ph(); ok(); }); }; if(d) ph();
  up.onclick=()=>{ const o={who:'예시회원',job:'작가',k,t:'방금',txt:D.txt||'',like:0,re:0}; if(im) o.ims=[im]; if(k==='판매') o.x=G_(D.n,D.p,D.has?[D.has]:[],D.left,D.url.replace(/^https?:\/\//i,'')); PRO.unshift(o); only.kind=KBAR?k:'전체'; only.follow=false; st.tabs='new'; st.tab='pro'; shut(); draw(); toast_(k+(k==='소식'?'을':'를')+' 올렸어요'); }; }
 ONE.on.meet=()=>{ st.tabs='new'; st.tab='meet'; shut(); draw(); };
 /* ── 모임 만들기: 회원·작가·공방이 같은 화면 하나. 쓰기 → 미리 보기 → 올리기. 글자 수 한도는 LIM 한 곳에 ── */
 const LIM={n:30,txt:300,inc:40,spot:40,bring:120}, DUR=['1시간','1시간 30분','2시간','3시간','반나절'], REP=['한 번만','매주','격주','매월'],
  SPOT=[['예시 카페 2층','예시동 예시로 12'],['예시 공방 실바람','예시동 예시로 30'],['예시동 작은 카페','예시동 견본길 8'],['예시 뜨개방','예시동 견본길 21'],['나무동 작은 도서관','나무동 나무길 5'],['호수동 예시 카페','호수동 호수로 77']];
 const PICS=['mp_table','mp_scarf','mp_hook','group','kit','coral','bowl','hank','tools'];
 /* 사진첩에서 여러 장. 고른 차례대로 번호 */
 const album4=(had,cb)=>{ app.querySelector('.tst')?.remove(); const sel=[...had], n=el('alb','<h2>사진첩</h2><div></div><button type="button" class="big"></button>'), d=n.querySelector('div'), b=n.querySelector('.big'), pt=()=>{ b.textContent=sel.length?`${sel.length}장 넣기`:'사진 없이 쓰기'; all(d,'button').forEach((x,i)=>{ const k=sel.indexOf(PICS[i]); x.setAttribute('aria-pressed',k>=0); x.querySelector('i').textContent=k>=0?k+1:''; }); };
  PICS.forEach((k,i)=>{ const x=h(`<button type="button" aria-label="사진 ${i+1}"><img src="${src(k)}" alt=""><i></i></button>`); x.onclick=()=>{ const j=sel.indexOf(k); if(j>=0) sel.splice(j,1); else if(sel.length<4) sel.push(k); else return toast_('사진은 4장까지 넣을 수 있어요'); pt(); }; d.append(x); }); b.onclick=()=>{ sheet(); cb(sel); }; pt(); sheet(n); };
 const spots=ok=>{ app.querySelector('.tst')?.remove(); const n=el('shp spo','<h2>장소 찾기</h2><input type="search" maxlength="30" placeholder="카페, 공방, 도서관" aria-label="장소 찾기"><div></div>'), i=n.querySelector('input'), d=n.querySelector('div'), pt=()=>{ const q=i.value.replace(/\s/g,''), A=SPOT.filter(x=>x.join('').replace(/\s/g,'').includes(q)); d.replaceChildren(...A.map(x=>{ const b=h(`<button type="button">${x[0]}<small>${x[1]}</small></button>`); b.onclick=()=>{ sheet(); ok(x); }; return b; })); if(!A.length) d.append(h('<p class="none">찾는 곳이 없어요</p>')); }; i.oninput=pt; pt(); sheet(n); };
 /* 시간 고르기: 10분 단위만(2027-01-02 대표). 휴대폰 기본 시간 창은 기기에 따라 1분 단위로 나와서 쓰지 않는다 */
 const clock=(t0,ok)=>{ app.querySelector('.tst')?.remove(); const [H,N]=(t0||'14:00').split(':').map(Number), C=[['오전 오후',['오전','오후'],H<12?0:1],['시',[...Array(12)].map((_,i)=>i+1+'시'),(H+11)%12],['분',[...Array(6)].map((_,i)=>i*10+'분').map(x=>x==='0분'?'00분':x),N/10]], R=48, n=el('clk',`<h2>시간</h2><div>${C.map(([a,A])=>`<div role="listbox" tabindex="0" aria-label="${a}">${A.map(x=>`<button type="button" role="option" tabindex="-1">${x}</button>`).join('')}</div>`).join('')}</div><button type="button" class="big">정하기</button>`), W=all(n,'[role=listbox]'), at=i=>Math.max(0,Math.min(C[i][1].length-1,Math.round(W[i].scrollTop/R))), pt=i=>all(W[i],'button').forEach((b,j)=>b.setAttribute('aria-selected',j===at(i)));
  W.forEach((w,i)=>{ w.onscroll=()=>pt(i); all(w,'button').forEach((b,j)=>b.onclick=()=>{ w.scrollTop=j*R; }); w.onkeydown=e=>{ const d={ArrowDown:1,ArrowUp:-1}[e.key]; if(d){ e.preventDefault(); w.scrollTop=(at(i)+d)*R; } }; });
  n.querySelector('.big').onclick=()=>{ const t=String((at(1)+1)%12+at(0)*12).padStart(2,'0')+':'+String(at(2)*10).padStart(2,'0'); sheet(); ok(t); }; sheet(n); W.forEach((w,i)=>{ w.scrollTop=C[i][2]*R; pt(i); }); };
 function meetNew_(from){ const D={ims:[],dur:'',rep:REP[0],paid:false}, tf=(k,ph,area)=>`<label class="tf${area>1?' ta':''}">${area?`<textarea data-i="${k}" maxlength="${LIM[k]}" rows="${area}" placeholder="${ph}"></textarea>`:`<input data-i="${k}" maxlength="${LIM[k]}" placeholder="${ph}">`}<i data-c="${k}"></i></label>`, pick=(k,t,y)=>`<label class="fld"><span>${t}</span><b data-s="${k}">고르기</b><input type="${y}" data-i="${k}"${y==='date'?` min="${TODAY}"`:''} aria-label="${t}"></label>`, chs=(k,A)=>`<div class="chs" data-g="${k}">${A.map(x=>`<button type="button" aria-pressed="${D[k]===x}">${x}</button>`).join('')}</div>`;
  const s=scr('모임 만들기',`<div class="mph"></div>${tf('n','모임 이름',1)}${tf('txt','무엇을 함께 하나요? (없어도 돼요)',2)}${pick('day','날짜','date')}<button type="button" class="fld tm"><span>시간</span><b data-s="time">고르기</b></button><button type="button" class="fld at"><span>장소</span><b data-s="at">찾기</b></button><label class="fld"><span>인원 (나 포함)</span><input inputmode="numeric" data-i="cap" maxlength="3" placeholder="적기" aria-label="인원, 나 포함"><em>명</em></label>
   <div class="fld fr"><span>비용</span><div class="seg"><button type="button" aria-pressed="true">무료</button><button type="button" aria-pressed="false">유료</button></div></div><div class="fe" hidden><label class="fld"><span>한 분에</span><input inputmode="numeric" data-i="fee" maxlength="9" placeholder="적기" aria-label="한 분 비용"><em>원</em></label>${tf('inc','비용에 든 것 (재료, 음료)',1)}<p class="hint">신청한 분을 확인하고 확정해요. 입금 안내는 채팅방에서 해 주세요</p></div>
   <button type="button" class="more" aria-expanded="false"><span>더 적기<small></small></span><i></i></button><div class="mo" hidden><h3>상세 위치</h3>${tf('spot','2층 창가 큰 탁자',1)}<h3>소요 시간</h3>${chs('dur',DUR)}<h3>준비물</h3>${tf('bring','뜨던 작품, 실, 바늘',1)}<h3>반복</h3>${chs('rep',REP)}</div>`,'<button type="button" class="big">다음</button>'), q=x=>s.querySelector(x), v_=(k,t)=>{ const z=q(`[data-s=${k}]`); z.textContent=t; z.classList.add('on'); }, grow=i=>{ i.style.height='auto'; i.style.height=i.scrollHeight+'px'; }; s.classList.add('unb','mnew');
  if(from==='my') q('.bk').onclick=()=>{ back(); ONE.out({go:'my'}); };
  const sum=()=>q('.more small').textContent=[D.spot,D.dur,D.bring,D.rep!==REP[0]&&D.rep].filter(Boolean).join(' · ')||'상세 위치 · 소요 시간 · 준비물 · 반복';
  const ph=()=>{ const d=q('.mph'), add=()=>album4(D.ims,a=>{ D.ims=a; ph(); }); d.classList.toggle('no',!D.ims.length); d.innerHTML=D.ims.map((k,i)=>`<span><img src="${src(k)}" alt="고른 사진 ${i+1}">${i?'':'<em>카드에 보여요</em>'}<button type="button" class="x" aria-label="사진 ${i+1} 빼기"></button></span>`).join('')+(D.ims.length<4?`<button type="button" class="ad">${PIC}<b>${D.ims.length?D.ims.length+'/4':'사진 넣기'}</b>${D.ims.length?'':'<small>4장까지, 없어도 돼요</small>'}</button>`:''); all(d,'.x').forEach((x,i)=>x.onclick=()=>{ D.ims.splice(i,1); ph(); }); if(d.querySelector('.ad')) d.querySelector('.ad').onclick=add; };
  all(s,'[data-i]').forEach(i=>i.oninput=()=>{ const k=i.dataset.i; if(i.inputMode==='numeric'){ D[k]=Math.min(+i.value.replace(/\D/g,''),k==='cap'?100:9999999); i.value=D[k]?D[k].toLocaleString('ko-KR'):''; } else { if(k!=='txt'&&i.value.includes('\n')) i.value=i.value.replace(/\n/g,''); D[k]=i.value.trim(); if(i.tagName==='TEXTAREA') grow(i); } if(q(`[data-c=${k}]`)) q(`[data-c=${k}]`).textContent=i.value?`${i.value.length}/${LIM[k]}`:''; if(i.type==='date'&&D[k]) v_(k,dstr(D[k])); sum(); });
  q('.tm').onclick=()=>clock(D.time,t=>{ D.time=t; v_('time',tstr(t)); });
  q('.at').onclick=()=>spots(x=>{ D.at=x[0]; D.ad=x[1]; v_('at',x[0]); });
  const B=all(s,'.seg button'); B.forEach((b,i)=>b.onclick=()=>{ D.paid=!!i; B.forEach((z,j)=>z.setAttribute('aria-pressed',i===j)); q('.fe').hidden=!i; });
  all(s,'[data-g]').forEach(g=>all(g,'button').forEach(b=>b.onclick=()=>{ const k=g.dataset.g; D[k]=D[k]===b.textContent&&k==='dur'?'':b.textContent; all(g,'button').forEach(z=>z.setAttribute('aria-pressed',z.textContent===D[k])); sum(); }));
  q('.more').onclick=()=>{ const o=q('.mo').hidden; q('.mo').hidden=!o; q('.more').setAttribute('aria-expanded',o); if(o) q('.more').scrollIntoView({block:'start',behavior:'smooth'}); };
  /* [다음]은 늘 눌린다. 빠진 칸이 있으면 그 칸으로 데려간다 */
  const NEED=[['n','모임 이름을 적어 주세요'],['day','날짜를 골라 주세요'],['time','시간을 골라 주세요'],['at','장소를 골라 주세요'],['cap','인원을 적어 주세요'],['fee','비용을 적어 주세요']];
  q('footer .big').onclick=()=>{ const no=D.cap===1?['cap','인원은 2명부터예요']:NEED.find(([k])=>!D[k]&&(k!=='fee'||D.paid)); if(no){ const t=no[0]==='at'?q('.at'):no[0]==='time'?q('.tm'):q(`[data-i=${no[0]}]`); t.closest('.fld,.tf').scrollIntoView({block:'center'}); t.focus({preventScroll:true}); return toast_(no[1]); }
   const x=M(D.n,dstr(D.day),tstr(D.time),D.at,D.cap,1,D.paid?D.fee:0,D.paid?D.inc||'':''), o={who:'예시회원',job:from==='pro'?'작가':'',k:'모임',t:'방금',txt:D.txt||'',like:0,re:0,x}; if(D.ims.length) o.ims=[...D.ims]; Object.assign(x,{mine:true,up:true,ad:D.ad,spot:D.spot,dur:D.dur,bring:D.bring,rep:D.rep===REP[0]?'':D.rep});
   const p=scr('미리 보기','<p class="hint">모임 탭에 이렇게 보여요</p><div class="pvc"></div><p class="hint">누르면 이렇게 열려요</p><div class="pvb"></div>','<button type="button" class="sub">고치기</button><button type="button" class="big">올리기</button>'), c=mcard(o); p.classList.add('mpre'); c.tabIndex=-1; p.querySelector('.pvc').append(c); p.querySelector('.pvb').innerHTML=mbody(o); mswipe(p);
   p.querySelector('.sub').onclick=back; p.querySelector('.big').onclick=()=>{ PRO.unshift(o); st.tabs='new'; st.tab='meet'; shut(); draw(); v.scrollTop+=x.el.getBoundingClientRect().top-v.querySelector('#commTabs').getBoundingClientRect().bottom-12; toast_('모임을 올렸어요'); }; };
  sum(); ph(); return s; }
 ONE.on.meetnew=w=>{ st.tabs='new'; st.tab='meet'; shut(); draw(); meetNew_(w); };
 ONE.on.pro=k=>{ st.tabs='new'; st.tab='pro'; shut(); draw(); write_(k); };

 /* ── 동네: 10km → 30km → 50km ── */
 /* 이야기·언박싱(u)·작가공방(p) 가운데 내 동네 것만. 끝 숫자: 글이 적을 때(1)·아주 적을 때(2)도 남는 글 */
 const u=i=>({...UN[i],ims:[UN[i].im],re:UN[i].re.length,un:UN[i]}), ME_=[{who:'실타래',t:'2시간',txt:'퇴근하고 한 시간만 같이 떠요',like:8,re:3,k:'모임',x:M('수요일 저녁 뜨개','1월 6일 (수)','오후 7:30','나무동 작은 도서관',8,4,0,'')},{who:'포근한코',t:'6시간',txt:'뜨던 것 아무거나 들고 오세요',like:14,re:4,k:'모임',x:M('토요일 오후 함께 뜨기','1월 9일 (토)','오후 2:00','예시 카페 2층',8,4,0,'음료는 각자 주문해요')}], DONG=[[10,'나무동',ME_[0],0],[10,'예시동',ME_[1],0],[10,'예시동',['mix','pg-p11'],0],[10,'나무동',['rank','pg-p1'],2],[10,'예시동',u(0),1],[10,'예시동',PRO[1],0],[10,'예시동',PRO[2],0],[10,'예시동',['rank','pg-p4'],0],[10,'바늘동',['work','pg-p9'],1],[30,'호수동',['pic','pg-night'],1],[30,'언덕동',['work','pg-p3'],1],[30,'언덕동',u(5),1],[30,'나루동',['work','pg-p10'],2],[50,'들꽃동',['pic','pg-lace'],2],[50,'새벽동',PRO[0],2],[50,'새벽동',['pic','pg-long'],2]];
 /* ── 모임: 앞으로 열릴 모임 모두, 가까운 곳부터(같은 동네 안에서는 날짜순) ── */
 const FAR_=[{who:'예시 공방 모자집',job:'공방',k:'모임',txt:'뜨다 만 비니를 같이 끝내요. 정수리 줄이기부터 봐 드려요',x:M('비니 모자 완성하기','1월 12일 (화)','오전 10:30','언덕동 예시 공방',6,2,10000,'차와 간식이 들어 있어요')},{who:'보리차한잔',k:'모임',txt:'각자 뜨던 것 들고 모여요',x:M('호숫가 뜨개 산책','1월 17일 (일)','오후 1:00','호수동 예시 카페',10,6,0,'음료는 각자 주문해요')},{who:'예시 작가 모아',job:'작가',k:'모임',txt:'꽈배기 무늬를 처음부터 떠 봐요',ims:['cable'],x:M('꽈배기 무늬 하루 배우기','1월 23일 (토)','오후 2:00','새벽동 예시 작업실',6,6,30000,'연습할 실이 들어 있어요')}];
 [[ME_[0],3.2,'나무동'],[FAR_[0],28,'언덕동'],[FAR_[1],24,'호수동'],[FAR_[2],42,'새벽동']].forEach(([o,k,d])=>Object.assign(o.x,{km:k,dong:d})); FAR_[0].x.ok=true;
 [...ME_,FAR_[0]].forEach(o=>JOIN.add(o.x));
 const mday=x=>{ const [a,b]=x.day.match(/\d+/g); return a*100+ +b; }, mtm=x=>{ const [a,b]=x.time.match(/\d+/g).map(Number); return (a%12+(x.time.startsWith('오후')?12:0))*60+b; };
 /* 새 모임마다 저절로 만들어지는 공지 카드의 그림과 문구를 그대로 쓴다. 그림은 tools/meet_cards.js(앱 서버와 같은 그리기 코드 — 사진이 없으면 지도만) */
 [[PRO[7],'morning'],[ME_[1],'table'],[PRO[1],'hook'],[PRO[2],'scarf'],[ME_[0],'night'],[FAR_[1],'lake'],[FAR_[0],'beanie'],[FAR_[2],'cable']].forEach(([o,k])=>o.x.pic='meet_'+k);
 const mpic=o=>{ const k=o.x.pic||o.ims?.[0]||'meet_none'; return src(YPH[k]?k:IMG[k]||k); };
 const mcard=o=>{ const x=o.x, on=x.mine||JOIN.has(x), full=!on&&cnt_(x)>=x.cap, im=mpic(o), map=im===YPH.meet_none[0]||x.pic==='meet_lake'; return h(`<button type="button" class="mc" data-pay="${x.pay}"><span class="mim${map?' map':''}"><img src="${im}" alt="">${x.up&&!map?`<img class="mmp" src="${YPH.pin[0]}" alt="">`:''}<span class="mtg"><em class="${x.pay}">${x.pay==='paid'?'유료':'무료'}</em>${on||full?`<em class="${on?'on':''}">${x.mine?'내 모임':on?(x.fee&&!x.ok?'신청했어요':'참여 중'):'마감'}</em>`:''}</span></span><span class="mtx"><strong>${esc(x.n)}</strong><span class="ml"><b>${x.day.replace(' (','(')} ${x.time.replace(':00','시').replace(/:(\d+)/,'시 $1분')}</b><i> · ${esc(x.at)}</i></span><span class="ml">${x.km?x.km+'km':'우리 동네'} · ${x.fee?`참가비 ${fee(x)} · `:''}${x.cap}명 중 ${cnt_(x)}명</span></span></button>`); };
 function meets(f){ const L=[...ME_,...FAR_,...PRO.filter(o=>o.k==='모임')].sort((a,b)=>(a.x.km||0)-(b.x.km||0)||mday(a.x)-mday(b.x)||mtm(a.x)-mtm(b.x)), box=el('mcs');
  L.forEach(o=>{ const c=mcard(o); c.onclick=()=>meet_(o); o.x.el=c; box.append(c); });
  f.append(box,h(NOTE)); }
 function dongs(f){ const lo={many:10,few:30,rare:50}[st.dq]; km=Math.max(km,lo); 
  f.append(h(`<div class="nearbar"><i class="ico" data-ico="location"><b>📍</b></i><span><b>예시동</b> 주변 ${km}km 안의 글</span><a>내 동네 바꾸기 ›</a></div>`)); if(lo>10) f.append(h(`<p class="wide">${lo===30?10:30}km 안에 새 글이 적어 ${lo}km까지 넓혔어요</p>`));
  const lv={many:0,few:1,rare:2}[st.dq], A=DONG.filter(x=>x[3]>=lv&&x[0]<=km).map(([k,d,x])=>{ const g=Array.isArray(x)?take([x])[0]:post(x); g.dataset.d=d; return [k,g]; });
  for(const k of [10,30,50]){ const B=byTime(A.filter(x=>x[0]===k).map(x=>x[1])); if(k>10&&B.length&&!lv) f.append(h(`<p class="step">${k===30?10:30}km 밖, ${k}km 안의 글</p>`)); f.append(...B); }
  const nx={10:30,30:50}[km]; f.append(h(nx?`<button type="button" class="widen">${nx}km까지 넓혀 보기</button>`:'<p class="none">50km 안의 새 글을 모두 봤어요</p>')); }

 /* ── 화면 그리기(이전 탭은 원래 draw 그대로) ── */
 const old=draw, TAB={story:['이야기',story],yarn:['Unboxing',yarns],pro:['작가·공방',pros],meet:['모임',meets]}; /* 동네 탭은 모임으로 바뀜. 동네 글 모아 보기(dongs)는 만들어 둔 채 안 보이게 */
 draw=function(keep){ if(st.tabs==='old'){ if(TAB[st.tab]) st.tab='rank'; app.classList.remove('nt'); return old(); } app.classList.add('nt'); if(!TAB[st.tab]) st.tab='story'; if(!keep) km=0; const y=v.scrollTop;
  v.innerHTML=TABS.pic; const f=v.querySelector('#feed'); f.replaceChildren(); all(v,'#homeNotice,#feedmore,.feedmore').forEach(x=>x.remove());
  v.querySelector('#commTabs').innerHTML=Object.entries(TAB).map(([k,[t]])=>`<button data-f="${k}" class="${k===st.tab?'on':''}">${t}</button>`).join(''); if(st.tab!=='story') v.querySelector('#tagRow').remove();
  TAB[st.tab][1](f); v.querySelector('.top h1').insertAdjacentHTML('beforeend','<span>우리 동네 뜨개 이야기</span>'); sheet(); full(); meetMark(v); all(v,'.pgroup').forEach(deco);
  all(v,'.pgroup[data-d]').forEach(g=>g.querySelector('.who time').append(' · '+g.dataset.d)); hup(false); v.classList.remove('hfix'); last=0; v.scrollTop=keep?y:0; };
 v.addEventListener('click',e=>{ const t=e.target, on=t.closest('.only'); if(t.closest('[data-kd]')){ only.kind=t.closest('[data-kd]').dataset.kd; const y=v.scrollTop; draw(1); v.scrollTop=Math.min(y,v.querySelector('.kbar').offsetTop); } else if(on){ const k=st.tab==='pro'?'follow':'work'; only[k]=!only[k]; draw(1); } else if(t.closest('.widen')){ km={10:30,30:50}[km]; draw(1); }
  else{ const y=t.closest('[data-y]'); if(y) page(y.dataset.y); } });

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
   `<button type="button" class="sub">이 실 찾아요</button><button type="button" class="big">나도 있어요</button>`);
  all(s,'.pt').forEach(b=>b.onclick=soon); const [a,b]=s.querySelectorAll('footer button'); a.onclick=()=>seek_(k); b.onclick=()=>{ const on=b.classList.toggle('done'); b.textContent=on?'나도 있어요 ✓':'나도 있어요'; }; }

 /* 가게 고르기: 목록에 없으면 적은 이름 그대로 */
 function shops(t,ok){ const n=el('shp',`<h2>${t}</h2><input type="search" maxlength="30" placeholder="가게 이름" aria-label="가게 이름 찾기"><div>${[...Object.keys(SHOP),...SELF].map(x=>`<button type="button">${x}</button>`).join('')}</div><button type="button" class="lnk" hidden></button>`), i=n.querySelector('input'), own=n.querySelector('.lnk'); all(n,'div button').forEach(b=>b.onclick=()=>{ sheet(); ok(b.textContent); });
  i.oninput=()=>{ const q=i.value.trim(); all(n,'div button').forEach(b=>b.hidden=!b.textContent.includes(q)); own.hidden=!q||all(n,'div button').some(b=>b.textContent===q); own.textContent=`'${q}' 이름만 적기`; }; own.onclick=()=>{ sheet(); ok(i.value.trim()); }; sheet(n); }
 /* 이 실 찾아요 */
 function seek_(k){ let c=k, n=1; const s=scr('이 실 찾아요',`<h2>찾는 실</h2>${k?'':'<input type="search" class="inp" placeholder="실 이름 찾기" aria-label="실 이름 찾기">'}<div class="sk">${(k?[k]:Object.keys(Y)).map(x=>`<button type="button" class="stk" data-k="${x}" aria-pressed="${x===c}"><img src="${YPH[Y[x].im][0]}" alt=""><span><b>${Y[x].n}</b><small>${Y[x].c}</small></span><i></i></button>`).join('')}</div><h2>몇 볼 필요한가요?</h2><div class="cnt"><button type="button" aria-label="한 볼 빼기">−</button><b>1볼</b><button type="button" aria-label="한 볼 더하기">＋</button></div><textarea maxlength="200" rows="2" placeholder="어떤 작품에 쓰는지 적으면 이웃이 돕기 쉬워요" aria-label="한마디"></textarea><p class="hint">파는 곳을 서로 알려 주는 글이에요. 회원끼리 사고팔 수는 없어요</p>`,'<button type="button" class="big">올리기</button>'), b=s.querySelector('footer .big'), up=()=>{ b.disabled=!c; b.textContent=c?'올리기':'실을 골라 주세요'; }; up();
  all(s,'.stk').forEach(x=>x.onclick=()=>{ c=x.dataset.k; all(s,'.stk').forEach(z=>z.setAttribute('aria-pressed',z===x)); up(); }); const q=s.querySelector('.inp'); if(q) q.oninput=()=>all(s,'.stk').forEach(x=>x.hidden=!x.textContent.includes(q.value.trim()));
  const [m,p]=s.querySelectorAll('.cnt button'); m.onclick=()=>{ n=Math.max(1,n-1); m.nextSibling.textContent=n+'볼'; }; p.onclick=()=>{ n++; m.nextSibling.textContent=n+'볼'; };
  b.onclick=()=>{ add_({who:'예시회원',t:'방금',q:'찾아요',txt:`${Y[c].n} ${n}볼을 찾고 있어요. `+(s.querySelector('textarea').value.trim()||'파는 곳을 아시는 분 계실까요?'),like:0,re:[]}); }; }

 /* ── 시안 설정 ── */
 const G=(k,o)=>`<div class="g" data-n="${k}">${o.map(([a,t])=>`<button type="button" data-v="${a}">${t}</button>`).join('')}</div>`;
 document.querySelector('#ctl .pan').prepend(...h(`<div class="r ponly">${G('tabs',[['new','새 탭'],['old','이전 탭']])}</div><div class="r ponly nto">${G('yq',[['many','Unboxing 글 많음'],['few','Unboxing 글 적음']])}</div>`,1));
 const ui=()=>{ document.body.classList.toggle('oldtabs',st.tabs==='old'); all(document,'#ctl [data-n] button').forEach(b=>b.setAttribute('aria-pressed',st[b.parentNode.dataset.n]===b.dataset.v)); };
 all(document,'#ctl [data-n]').forEach(g=>g.onclick=e=>{ const b=e.target.closest('button'), k=g.dataset.n; if(!b) return; st[k]=b.dataset.v; if(k!=='tabs') st.tab='yarn'; else if(b.dataset.v==='new') st.tab='story'; shut(); draw(); ui(); });
 ui(); draw(); window.NT={page,unbox,shut,back}; }
