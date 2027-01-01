// 홈 › 언박싱(2027-01-01 대표, 시안 resources/mockups/all_screens_v1/tools/yarn.js) — Lab(FULL)에서만, nx.js 다음에 불린다.
// 언박싱을 저장할 자리가 서버에 아직 없다: 목록은 지어낸 예시, 올린 글과 댓글은 이 휴대폰(localStorage)에만 남기고 서버로 보내지 않는다.
// 여기에 서버로 쓰는 코드(insert·rpc·upload)를 넣지 말 것 — Lab 은 실제 회원과 같은 서버를 쓴다.
(function(){
if(!FULL || !window.NX) return;
const P='nx/img/box/', wn=n=>n.toLocaleString('ko-KR')+'원', all=(r,s)=>[...r.querySelectorAll(s)], AR='<u class="ar"></u>';
const H=s=>{ const t=document.createElement('template'); t.innerHTML=s.trim(); return t.content.firstElementChild; };
const CAM='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7.500h3.500l1.500-2.300h6l1.500 2.300H20a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8.500a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="3.600"/></svg>';
const HEART='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7.500-4.700-7.500-10.200A4.200 4.200 0 0 1 12 7.300a4.200 4.200 0 0 1 7.500 2.500C19.500 15.300 12 20 12 20Z"/></svg>';
const TAG=['어렵게 구했어요','새로 나왔어요','수입 실'], KIND=['실','키트','부자재'], SELF=['해외 직구','선물 받았어요'];

/* ── 예시 자료(모두 지어낸 것) ── */
const Y={
 coral:{n:'예시 노을 메리노',c:'노을 분홍',mix:'울 100%',g:50,m:125,w:'4단계 · 중간 굵기',nd:'대바늘 4.0~4.5mm',ga:'10cm에 22코 30단',cols:['#D98A73','#7FA9BF','#EFE3CB','#6F8B5F','#3A4C74'],buy:[['예시 뜨개방',6200,6500,4,'12월 28일'],['예시 온라인 실몰',5800,6900,3,'12월 21일'],['예시 공방 실바람',7000,7000,2,'11월 30일']],wk:['scarf','beanie'],pt:[['beanie','방울 달린 줄무늬 비니',2],['scarf','두 코 고무뜨기 목도리',5]]},
 water:{n:'예시 물결 코튼',c:'물빛',mix:'면 60%, 아크릴 40%',g:40,m:110,w:'3단계 · 조금 가는 굵기',nd:'코바늘 5/0호',ga:'10cm에 24코 28단',cols:['#7FA9BF','#E3BF55','#EFE3CB'],buy:[['예시 온라인 실몰',3200,3800,5,'12월 26일'],['예시 뜨개방',3900,3900,1,'10월 14일']],wk:['bag','scarf'],pt:[['bag','그래니 스퀘어 가방',5]]},
 cream:{n:'예시 솜사탕 알파카',c:'우유 크림',mix:'알파카 70%, 나일론 30%',g:50,m:140,w:'5단계 · 도톰한 굵기',nd:'대바늘 5.5~6.0mm',ga:'10cm에 16코 22단',cols:['#EFE3CB','#D98A73'],buy:[],wk:['beanie','scarf'],pt:[]}};
const UN=[
 {who:'겨울목도리',t:'24분 전',im:P+'haul.jpg',txt:'연말 세일에서 데려온 실이에요',at:'예시 뜨개방',g:[['실','예시 노을 메리노',6500],['실','예시 버터 램스울'],['실','예시 이끼 트위드']],like:42,re:[['포근한코','버터 색이 정말 고와요'],['단추상자','저도 이번 주말에 가 보려고요']],made:['scarf','beanie'],y:'coral'},
 {who:'오후세시',t:'1시간 전',im:P+'kit.jpg',tag:'새로 나왔어요',txt:'비니 키트가 왔어요',at:'예시 온라인 실몰',pr:{n:'방울 달린 줄무늬 비니 키트',im:P+'kit.jpg'},g:[['키트','방울 달린 줄무늬 비니 키트',28000,'예시 작가 모아']],like:27,re:[['겨울목도리','바늘도 들어 있나요?'],['오후세시','네, 대바늘까지 들어 있어요']]},
 {who:'실타래',t:'2시간 전',im:P+'hank.jpg',tag:'수입 실',txt:'석 달 기다린 타래실',at:'해외 직구',g:[['실','예시 북쪽바다 타래실',24000]],like:58,re:[['보리차한잔','관세도 내셨나요?']]},
 {who:'보리차한잔',t:'3시간 전',q:'질문',txt:'예시 물결 코튼으로 여름 가방을 떠도 늘어나지 않을까요?',re:[['겨울목도리','두 겹으로 뜨면 괜찮았어요'],['실타래','손잡이만 단단하게 떠 보세요']],like:4},
 {who:'포근한코',t:'5시간 전',im:P+'tools.jpg',txt:'바늘 세트를 드디어 바꿨어요',at:'예시 나무실 가게',g:[['부자재','대바늘 세트',39000],['부자재','단수 표시 고리']],like:19,re:[]},
 {who:'단추상자',t:'7시간 전',im:P+'bowl.jpg',tag:'어렵게 구했어요',txt:'나무로 깎은 얀 홀더',at:'예시 공방 실바람',g:[['부자재','나무 얀 홀더',45000]],like:63,re:[['오후세시','공방에 아직 남아 있을까요?']]},
 {who:'포근한코',t:'1일 전',im:P+'group.jpg',txt:'연말에 하나씩 모은 다섯 가지 색',at:'동네 벼룩시장',g:[['실','예시 솜사탕 알파카'],['실','예시 밤하늘 울',6500]],like:31,re:[],made:['scarf'],y:'cream'},
 {who:'오후세시',t:'1일 전',im:P+'water.jpg',txt:'물빛 두 볼',g:[['실','예시 물결 코튼']],like:9,re:[],made:['bag','scarf'],y:'water'},
 {who:'겨울목도리',t:'2일 전',im:P+'moss.jpg',txt:'트위드는 처음이에요',at:'선물 받았어요',like:12,re:[]}].map((o,i)=>({ ...o, id:'ex'+i, ex:true }));

/* ── 내가 올린 것: 이 휴대폰에만 ── */
const KEY=()=>'kn_nx_box_'+(me?.id||''); let MINE=null, mineOf='';
function mine(){ if(!MINE || mineOf!==KEY()){ mineOf=KEY(); try{ MINE=JSON.parse(localStorage.getItem(mineOf)||'[]'); }catch(e){ MINE=[]; } } return MINE; }
function keep(list){ try{ localStorage.setItem(KEY(), JSON.stringify(list)); MINE=list; mineOf=KEY(); return true; }catch(e){ return false; } }
const LIST=()=>[...mine(), ...UN], find=id=>LIST().find(o=>o.id===id), ago=o=>o.ex?o.t:NX.when(o.at_), nick=o=>o.ex?o.who:(myProfile?.nickname||'나');
const redraw=()=>{ if(view==='comm') renderFeed(); };

/* ── 화면: 앱의 보조 화면(#subpg)에 쌓는다 — 휴대폰의 뒤로 가기가 그대로 듣는다 ── */
let stack=[];
const back=()=>{ stack.pop(); const s=stack[stack.length-1]; if(s) show(s); else closeSub(); }, shut=()=>{ stack=[]; closeSub(); };
function show(s){ openSub(s.title, ''); subOnBack=back; $('#subBody').replaceChildren(s.el); const sb=s.el.querySelector('.sb'); sb.scrollTop=s.y||0; }
function scr(title, body, foot, cls){ const p=stack[stack.length-1]; if(p && !p.el.isConnected) stack=[]; else if(p) p.y=p.el.querySelector('.sb').scrollTop;
  const el=H(`<div class="nb nxs ${cls||''}"><div class="sb">${body}</div>${foot?`<footer>${foot}</footer>`:''}</div>`); stack.push({ title, el }); show(stack[stack.length-1]); return el; }

/* ── 바둑판 ── */
const tile=o=>`<button type="button" class="utl${o.im?'':' q'}" onclick="NX.box('${o.id}')"><span class="im">${o.im?`<img src="${o.im}" alt="" loading="lazy">${o.ex?(o.tag?`<em>${esc(o.tag)}</em>`:''):'<em>나에게만 보여요</em>'}`:`<em>${o.ex?esc(o.q||'질문'):'나에게만 보여요'}</em><strong>${esc(o.txt)}</strong>`}</span><b>${esc(o.im?(o.txt||o.g?.[0]?.[1]||'새로 샀어요'):nick(o))}</b><small>${esc(o.im?(o.at||nick(o)):(o.re.length?'답 '+o.re.length+'개':'첫 답을 기다려요'))}</small></button>`;
NX.boxWant=function(want){ const L=LIST(), ME=`<button type="button" class="utl me" onclick="NX.unbox()"><span class="im">${CAM}<strong>나도 언박싱</strong><span>산 것을 한 장에 찍어요</span></span></button>`;
  want.length=0; want.push(['ux-note','<p class="nb smp">다른 회원의 글은 모두 예시예요. 내가 올린 언박싱은 이 휴대폰에만 남고 다른 회원에게 보이지 않아요</p>'],
    ['ux-1', `<div class="nb ugrid">${ME}${L.slice(0,7).map(tile).join('')}</div>`],
    ['ux-pop', `<div class="nb own ypop"><div class="oh"><b>요즘 많이 쓰는 실</b><em>예시</em></div><p>최근 완성작품 인증에 자주 쓰인 실이에요</p>${[['coral',12],['water',9],['cream',7]].map(([k,n])=>`<button type="button" class="prow" onclick="NX.yarn('${k}')"><img src="${P+k}.jpg" alt=""><span><b>${Y[k].n}</b><small>작품 ${n}개</small></span></button>`).join('')}</div>`]);
  if(L.length>7) want.push(['ux-2', `<div class="nb ugrid">${L.slice(7).map(tile).join('')}</div>`]); };
// 동네 칸에 섞는 내 언박싱
NX.boxNear=()=>mine().map(o=>({ id:o.id, t:o.at_, html:`<div class="nb pgroup fxg dtext" id="pg-${o.id}"><div class="dhd"><div class="avacol">${avatar(myProfile)}</div><div class="dhr"><div class="who"><b>${esc(nick(o))}</b><time>${ago(o)}${myProfile?.dong_name?' · '+esc(myProfile.dong_name):''}</time></div>${o.txt?`<div class="txt dsay">${esc(o.txt)}</div>`:''}</div></div>${o.im?`<img class="unim" src="${o.im}" alt="산 것을 찍은 사진" onclick="NX.box('${o.id}')">`:''}<div class="pcard un"><div><b>언박싱</b><small>${esc([o.at&&'산 곳 '+o.at, '나에게만 보여요'].filter(Boolean).join(' · '))}</small></div><button type="button" onclick="NX.box('${o.id}')">보기</button></div></div>` }));

/* ── 글 하나 ── */
const shopOf=o=>o.shop||null;
function buyHtml(o){ if(o.pr) return `<button type="button" class="ubuy"><img src="${o.pr.im}" alt=""><span>여기서 샀어요<small>${esc(o.pr.n)}</small><small>${esc(o.at)}</small></span>${AR}</button>`;
  if(o.url) return `<button type="button" class="ubuy"><span>여기서 샀어요<small>${esc(o.at)} · 상품 화면</small></span>${AR}</button>`;
  if(shopOf(o) || (o.ex && /^예시/.test(o.at))) return `<button type="button" class="ubuy"><span>여기서 샀어요<small>${esc(o.at)}</small></span>${AR}</button>`;
  return `<p>${SELF.includes(o.at)?esc(o.at):'산 곳 · '+esc(o.at)}</p>`; }
function goBuy(o){ if(o.ex) return askNote('예시 가게예요', '실제 글에서는 회원이 붙여 넣은 상품 화면이나 가게로 이어져요.'); if(o.url) return openExt(o.url, '회원이 붙여 넣은 상품 주소'); const s=shopOf(o); if(!s) return; if(s.url) return openExt(s.url, '가게가 등록한 주소'); shut(); openShop(s.id); }
NX.box=function(id){ const o=find(id); if(!o) return; const mineOne=!o.ex;
  const s=scr('언박싱', `${o.im?`<img class="uim" src="${o.im}" alt="산 것을 찍은 사진">`:''}<div class="uwho">${o.ex?`<i>${esc(o.who[0])}</i>`:avatar(myProfile)}<span><b>${esc(nick(o))}</b><small>${ago(o)}${o.ex?' · 예시':' · 나에게만 보여요'}</small></span><button type="button" class="ulk" aria-pressed="${!!o.liked}" aria-label="좋아요">${HEART}<em>${(o.like||0)+(o.liked?1:0)||''}</em></button></div>
    ${o.tag||o.q?`<em class="utag">${esc(o.tag||o.q)}</em>`:''}${o.txt?`<p class="utx">${esc(o.txt)}</p>`:''}
    ${o.g?.length||o.at?`<div class="ubox">${(o.g||[]).map(([k,n,w,m])=>`<div><em>${esc(k)}</em><span><b>${esc(n)}</b>${m?`<small>${esc(m)}</small>`:''}</span>${w?`<strong>${wn(w)}</strong>`:''}</div>`).join('')}${o.at?buyHtml(o):''}</div>`:''}
    ${o.made?`<button type="button" class="umd">이 실로 떴어요 <b>작품 ${o.made.length}개</b>${AR}</button>`:''}<h2>댓글</h2><div class="ucm"></div>${mineOne?'<button type="button" class="nlnk udel">이 언박싱 지우기</button>':''}`,
    `<input class="ninp" maxlength="200" placeholder="${o.im?'댓글을 적어 주세요':'답을 적어 주세요'}" aria-label="댓글"><button type="button" class="nbig" disabled>남기기</button>`, 'uone');
  const q=x=>s.querySelector(x), i=q('footer .ninp'), b=q('footer .nbig'), cm=()=>{ q('.ucm').innerHTML=o.re.length?o.re.map(([w,t])=>`<p><b>${esc(w)}</b>${esc(t)}</p>`).join(''):`<p class="nnone">${o.im?'아직 댓글이 없어요':'아는 것을 알려 주세요'}</p>`; }, save=()=>{ if(mineOne) keep(mine()); redraw(); }; cm();
  q('.ulk').onclick=e=>{ o.liked=!o.liked; e.currentTarget.setAttribute('aria-pressed', o.liked); e.currentTarget.querySelector('em').textContent=(o.like||0)+(o.liked?1:0)||''; save(); };
  i.oninput=()=>{ b.disabled=!i.value.trim(); }; b.onclick=()=>{ const t=i.value.trim(); if(!t) return; o.re.push([myProfile?.nickname||'나', t]); i.value=''; b.disabled=true; cm(); save(); q('.sb').scrollTop=9e9; };
  if(q('.ubuy')) q('.ubuy').onclick=()=>goBuy(o);
  if(q('.udel')) q('.udel').onclick=async()=>{ if(!await askOk('이 언박싱을 지울까요?', '지우기', '닫기')) return; keep(mine().filter(x=>x.id!==o.id)); shut(); redraw(); toast('지웠어요'); };
  if(q('.umd')) q('.umd').onclick=()=>{ const m=scr('이 실로 뜬 작품', `<p class="hint">예시 작품이에요</p><div class="umg">${o.made.map(w=>`<img src="nx/img/${w}.jpg" alt="예시 작품">`).join('')}</div><button type="button" class="umd">실 정보 보기${AR}</button>`); m.querySelector('.umd').onclick=()=>NX.yarn(o.y); }; };

/* ── 올리기: 한 장 찍고 한마디. 나머지는 적고 싶은 사람만 ── */
const toData=b=>new Promise((res,rej)=>{ const r=new FileReader(); r.onload=()=>res(r.result); r.onerror=rej; r.readAsDataURL(b); });
NX.unbox=function(){ let im='', tag='', open=false, W={}; const R=[];
  const s=scr('언박싱', `<div class="uph"></div><input type="file" accept="image/*" capture="environment" hidden data-c><input type="file" accept="image/*" hidden data-a><textarea maxlength="200" rows="3" placeholder="무엇을 샀는지, 궁금한 것도 좋아요" aria-label="한마디"></textarea><button type="button" class="fld umo" aria-expanded="false"><span>산 곳과 이름 적기</span><b>안 적어도 돼요</b>${AR}</button><div class="umb" hidden><h2>산 곳</h2><div class="uat"></div><h2>산 것</h2><div class="urs"></div><button type="button" class="nlnk uad">하나 더 적기</button><h2>표시</h2><div class="chs utg">${TAG.map(t=>`<button type="button" aria-pressed="false">${t}</button>`).join('')}</div></div><p class="hint usafe">시험 화면이라 이 휴대폰에만 남아요. 다른 회원에게는 보이지 않아요</p>`, '<button type="button" class="nbig" disabled>올리기</button>', 'unb');
  const q=x=>s.querySelector(x), ta=q('textarea'), up=q('footer .nbig'), ok=()=>{ up.disabled=!im && !ta.value.trim(); }, fc=q('[data-c]'), fa=q('[data-a]');
  const ph=()=>{ const d=q('.uph'); d.innerHTML=im?`<img src="${im}" alt="찍은 사진"><button type="button" class="re">다시 찍기</button>`:`<button type="button" class="cam">${CAM}<b>산 것을 한 장에 모두 찍어 주세요</b><span>실, 키트, 부자재 모두 좋아요</span></button><button type="button" class="nlnk">사진첩에서 고르기</button>`;
    d.querySelectorAll('button').forEach(b=>{ b.onclick=()=>(b.classList.contains('nlnk')?fa:fc).click(); }); };
  const pick=async e=>{ const f=e.target.files[0]; e.target.value=''; if(!f) return; try{ im=await toData(await shrinkImage(f, 900)); ph(); ok(); }catch(x){ toast(x.message||'사진을 읽지 못했어요'); } }; fc.onchange=fa.onchange=pick; ph(); ta.oninput=ok;
  const add=()=>{ const x={ k:'실', n:'', w:0, m:'' }, d=H(`<div class="urw"><div class="chs">${KIND.map(k=>`<button type="button" aria-pressed="${k==='실'}">${k}</button>`).join('')}</div><input class="ninp" maxlength="40" placeholder="이름" aria-label="산 것 이름"><input class="ninp" data-m hidden maxlength="30" placeholder="만든 작가나 공방" aria-label="만든 작가나 공방"><label class="fld"><span>가격</span><input inputmode="numeric" maxlength="9" placeholder="적기" aria-label="가격"><em>원</em></label></div>`); R.push(x); q('.urs').append(d);
    const [n,m]=all(d,'.ninp'), w=d.querySelector('[inputmode]'); all(d,'.chs button').forEach(b=>{ b.onclick=()=>{ x.k=b.textContent; all(d,'.chs button').forEach(z=>z.setAttribute('aria-pressed', z===b)); m.hidden=x.k!=='키트'; }; }); n.oninput=()=>{ x.n=n.value.trim(); }; m.oninput=()=>{ x.m=m.value.trim(); }; w.oninput=()=>{ x.w=+w.value.replace(/\D/g,''); w.value=x.w?x.w.toLocaleString('ko-KR'):''; }; }; add(); q('.uad').onclick=add;
  const at=()=>{ const d=q('.uat');
    if(W.at){ d.innerHTML=`<div class="upk"><span><b>${esc(W.at)}</b><small>${W.url?'누르면 상품 화면이 열려요':W.shop?'누르면 가게로 이어져요':'이름만 보여요'}</small></span><button type="button">바꾸기</button></div>`; d.querySelector('button').onclick=()=>{ W={}; at(); }; return; }
    d.innerHTML=`<input class="ninp" type="url" inputmode="url" maxlength="300" placeholder="상품 링크 붙여 넣기" aria-label="상품 링크"><p class="hint" role="status"></p><button type="button" class="fld"><span>가게 이름으로 찾기</span><b></b>${AR}</button>`; const l=d.querySelector('input'), m=d.querySelector('.hint');
    l.oninput=()=>{ const raw=l.value.trim(), u=raw.replace(/^https?:\/\//i,''); if(/^([\w-]+\.)+[a-z]{2,}\/\S+/i.test(u)){ W={ at:u.split('/')[0].replace(/^www\.|^m\./,''), url:'https://'+u }; at(); } else m.textContent=u.length>7?'상품 화면의 주소를 통째로 붙여 넣어 주세요':''; };
    d.querySelector('.fld').onclick=()=>shops((n,sh)=>{ W={ at:n, shop:sh }; at(); }); }; at();
  q('.umo').onclick=()=>{ open=!open; q('.umb').hidden=!open; q('.umo').setAttribute('aria-expanded', open); if(open) q('.umo').scrollIntoView({ block:'start' }); };
  all(s,'.utg button').forEach(b=>{ b.onclick=()=>{ tag=tag===b.textContent?'':b.textContent; all(s,'.utg button').forEach(z=>z.setAttribute('aria-pressed', z.textContent===tag)); }; });
  up.onclick=()=>{ const g=R.filter(x=>x.n).map(x=>[x.k, x.n, x.w, x.k==='키트'?x.m:'']);
    if(!addBox({ im, tag:im?tag:'', q:im?'':'질문', txt:ta.value.trim(), at:W.at||'', url:W.url||'', shop:W.shop||null, g })) return;
    if(im && (!g.length || g.some(x=>x[0]!=='부자재'))) askStash(); }; };
function addBox(o){ if(!keep([{ id:'my'+Date.now(), at_:new Date().toISOString(), like:0, re:[], ...o }, ...mine()])){ toast('이 휴대폰에 담을 자리가 부족해요. 전에 올린 언박싱을 지워 주세요'); return false; }
  shut(); NX.tab('yarn'); toast('언박싱에 올렸어요'); return true; }
function askStash(){ openSheet(`<b>이 중에 실함에 담을 실이 있나요?</b><p class="muted" style="margin:0">실함에 담아 두면 작품을 올릴 때 바로 고를 수 있어요</p><div class="cbs"><button type="button" class="btn o" onclick="closeSheet()">괜찮아요</button><button type="button" class="btn" onclick="closeSheet();openStashAdd()">실함에 담기</button></div>`, 'c'); }
// 가게 고르기: 앱에 등록된 가게 + 직접 적기(읽기만)
let SH=null; async function shops(ok){ const t=`<div class="nb shp"><h2>어디서 샀나요?</h2><input type="search" maxlength="30" placeholder="가게 이름" aria-label="가게 이름 찾기"><div class="shl"></div><button type="button" class="nlnk" hidden></button></div>`; openSheet(t); const n=$('#sheet .shp'), i=n.querySelector('input'), box=n.querySelector('.shl'), own=n.querySelector('.nlnk');
  const draw=()=>{ const k=i.value.trim(), L=[...(SH||[]).map(s=>[s.name,s]), ...SELF.map(x=>[x,null])], hit=L.filter(x=>x[0].includes(k)).slice(0,30); box.innerHTML=hit.map((x,j)=>`<button type="button" data-j="${j}">${esc(x[0])}</button>`).join('')+(SH?'':'<p class="hint">가게를 불러오는 중…</p>'); all(box,'button').forEach(b=>{ b.onclick=()=>{ const [nm,s]=hit[+b.dataset.j]; closeSheet(); ok(nm, s?{ id:s.id, url:s.links?.store||s.links?.web||'' }:null); }; }); own.hidden=!k||L.some(x=>x[0]===k); own.textContent=`'${k}' 이름만 적기`; };
  i.oninput=draw; own.onclick=()=>{ const k=i.value.trim(); closeSheet(); ok(k, null); }; draw();
  if(!SH){ const { data }=await sb.from('shops').select('id,name,links').eq('is_active', true).order('name').limit(200); SH=data||[]; if(n.isConnected) draw(); } }

/* ── 실 정보(예시) ── */
NX.yarn=function(k){ const y=Y[k], cnt=y.buy.reduce((a,b)=>a+b[3],0), lo=Math.min(...y.buy.map(b=>b[1])), hi=Math.max(...y.buy.map(b=>b[2])), rng=(a,b)=>a===b?wn(a):`${a.toLocaleString('ko-KR')}~${wn(b)}`;
  const s=scr('실 정보', `<img class="yim" src="${P+k}.jpg" alt=""><div class="yh"><b>${y.n}</b><p>${y.mix} · 예시 자료예요</p><div class="ycs">${y.cols.map(c=>`<i style="background:${c}"></i>`).join('')}<span>${y.cols.length}가지 색</span></div></div>
    <dl><div><dt>굵기</dt><dd>${y.w}</dd></div><div><dt>1볼</dt><dd>${y.g}g · ${y.m}m</dd></div><div><dt>바늘</dt><dd>${y.nd}</dd></div><div><dt>게이지</dt><dd>${y.ga}</dd></div></dl>
    <h2>회원들이 산 곳</h2>${cnt>=3?`<p class="rng"><b>1볼 ${rng(lo,hi)}</b><small>최근 석 달, 회원 ${cnt}명이 적은 값이에요</small></p>`+y.buy.map(b=>`<div class="buy"><span><b>${b[0]}</b><small>${b[3]}명 · 최근 ${b[4]}</small></span><em>${rng(b[1],b[2])}</em></div>`).join(''):'<p class="nnone">아직 산 곳을 적은 회원이 없어요</p>'}
    <h2>이 실로 뜬 작품</h2><div class="wks">${y.wk.map(w=>`<img src="nx/img/${w}.jpg" alt="예시 작품">`).join('')}</div>${YARN_PAT?`
    <h2>뜰 수 있는 도안</h2>${y.pt.length?y.pt.map(([im,t,n])=>`<button type="button" class="pt" onclick="NX.demo()"><img src="nx/img/${im}.jpg" alt=""><span><b>${t}</b><small>실 ${n}볼</small></span>${AR}</button>`).join(''):'<p class="nnone">아직 이 실에 맞는 도안이 없어요</p>'}`:''}`, '<button type="button" class="nsub">이 실 찾아요</button><button type="button" class="nbig">나도 있어요</button>');
  const [a,b]=s.querySelectorAll('footer button'); b.onclick=()=>{ const on=b.classList.toggle('done'); b.textContent=on?'나도 있어요 ✓':'나도 있어요'; };
  a.onclick=()=>{ NX.unbox(); const ta=$('#subBody textarea'); ta.value=`${y.n}을 찾고 있어요. 파는 곳을 아시는 분 계실까요?`; ta.oninput(); ta.focus(); }; };
})();
