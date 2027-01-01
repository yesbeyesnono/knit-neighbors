// 새 화면(2026-12-31 대표 "lab 버전에 적용", 시안 resources/mockups/all_screens_v1) — Lab(FULL)에서만 불린다.
// docs/index.html 의 함수를 '대입'으로 덮어쓴다(같은 이름으로 다시 선언하면 원본을 부를 수 없게 되니 금지). 서버는 바꾸지 않는다.
(function(){
if(!FULL) return;
const app=$('#app'), NXG=window.NX={}; app.classList.add('nx');
const mk=(cls, html)=>{ const d=document.createElement('div'); d.className=cls; d.innerHTML=html||''; return d; };
const UUID=/^[0-9a-f-]{36}$/;
const quiet=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
const EASE='cubic-bezier(.2,.7,.3,1)';
// 이미 털실 글씨로 바뀐 제목을 보통 글씨로
document.querySelectorAll('h1[data-ts]').forEach(h=>{ h.textContent=h.dataset.ts; delete h.dataset.ts; });

/* ───────────────────────── 홈 ───────────────────────── */
const NEAR_KM=1.5, FAR_KM=10;   // 모임 거리: 이 안은 '우리 동네', 이 안은 'N.Nkm', 그 밖은 시·동
const tabs=$('#commTabs');
// 네 칸(2027-01-01 대표): 이야기 · 언박싱 · 작가·공방 · 동네. 이야기의 이름표는 앱이 추천 칸으로 알고 있는 'rank' 를 그대로 쓴다(추천 뜨친 카드가 그 이름을 본다)
tabs.innerHTML=[['rank','이야기'],['yarn','언박싱'],['pro','작가·공방'],['dong','동네']].map(([k,t])=>`<button data-f="${k}"${k==='rank'?' class="on"':''}>${t}</button>`).join('');
const TAB_TO={ all:'rank', meet:'rank', work:'rank', friends:'rank' }, only={ work:false, fol:false };   // 없어진 칸을 부르는 곳(알림·해 볼 것·올린 뒤)은 이야기로
const tabOn=()=>{ [...tabs.children].forEach(x=>x.classList.toggle('on', x.dataset.f===commFilter)); $('#v-comm').dataset.t=commTag?'tag':commFilter; };
const _feedKey=feedKey; feedKey=function(){ if(TAB_TO[commFilter]){ only.work=commFilter==='work'; commFilter=TAB_TO[commFilter]; } if($('#v-comm').dataset.t!==(commTag?'tag':commFilter)) tabOn(); const k=_feedKey(); return k==='rank'&&only.work?'rankw':k==='pro'&&only.fol?'prof':k; };
NXG.tab=k=>{ commFilter=k; tabOn(); if(view==='comm') loadFeed(false, true); else go('comm'); };
NXG.only=k=>{ only[k]=!only[k]; loadFeed(false, true); };
const sw=(k,t)=>`<button type="button" class="only" aria-pressed="${only[k]}" onclick="NX.only('${k}')">${t}</button>`;

// 시간: 7일 안은 '6일 전', 그 뒤는 '12월 20일', 지난해는 해까지
NXG.when=when; function when(t){ const s=(Date.now()-new Date(t))/1000; if(s<60) return '방금'; if(s<3600) return Math.floor(s/60)+'분 전'; if(s<86400) return Math.floor(s/3600)+'시간 전'; if(s<86400*7) return Math.floor(s/86400)+'일 전';
  const d=new Date(t); return (d.getFullYear()===new Date().getFullYear()?'':d.getFullYear()+'년 ')+`${d.getMonth()+1}월 ${d.getDate()}일`; }

// 모임까지의 거리 · 10km 밖은 좌표에서 가장 가까운 동 이름(앱에 든 kr-dongs.json — 서버에 시·동 칸이 없어 앱이 찾는다)
let dongs=null, dongsAsk=null;
const areaName=d=>{ const g=d.sgg.split(' '), c=g[g.length-1], m=/^(\S+시)\S+구$/.exec(c); return (m?m[1]:c)+' '+d.dong; };
function area(m){ const g=parseGeo(m.location), c=myProfile?._c; if(!g || !c) return '';
  const km=pinFar(c, g)/1000; if(km<=NEAR_KM) return '우리 동네'; if(km<=FAR_KM) return km.toFixed(1)+'km';
  if(dongs){ const d=nearestDong(dongs, g.lat, g.lng); return d?areaName(d):''; }
  if(!dongsAsk) dongsAsk=loadDongList().then(l=>{ dongs=l; if(view==='comm') renderFeed(); }).catch(()=>{ dongsAsk=null; });
  return ''; }
function meetBits(m, inCard){
  const past=new Date(m.starts_at)<new Date(), full=!past && m.capacity && (m.participant_count||0)>=m.capacity, joined=myRoomIds.has(m.room_id);
  const w=fmtWhen(m.starts_at), k=w.indexOf(') ')+1, day=w.slice(0,k), hm=w.slice(k+1), ar=past?'':area(m), dayIn=!past && !full && !ar;
  const tag=past ? '<span>지난 모임</span>' : `${ar==='우리 동네'?'<i class="our">우리 동네</i><u></u>':ar?`<i>${esc(ar)}</i><s>·</s>`:''}<span>모임</span>${full?'<s>·</s><span>마감</span>':dayIn?`<s>·</s><span>${day}</span>`:''}`;
  const mark=`<div class="mbg ${inCard?'in cardin':'chip'}${past?' old':''}">${tag}</div>`;
  const act=past ? `<button type="button" class="btn o mact" onclick="event.stopPropagation();openMeetup('${m.id}')">${joined?'후기 쓰기':`후기 ${m.review_count||0}`}</button>`
    : joined ? `<button type="button" class="btn o mact" onclick="event.stopPropagation();openRoom('${m.room_id}')">참여 중</button>`
    : full ? '<span class="mact">마감</span>' : `<button type="button" class="btn mact" onclick="event.stopPropagation();joinMeetup('${m.id}')">참여하기</button>`;
  const card=`<div class="mcard two date" onclick="event.stopPropagation();openMeetup('${m.id}')">${inCard?mark:''}<div class="m1"><b>${esc(m.title)}</b></div><div class="m2"><span>${dayIn?'':day+' '}${hm} ·&nbsp;</span><span class="mpl">${esc(m.place_name||'')}</span><span>&nbsp;· ${esc(m.fee||'무료')}</span></div>${act}</div>`;
  return { mark, card }; }

// 사진: 한 장씩 옆으로 넘기고, 첫 사진의 비율로 자리를 잡는다. 비율이 다른 사진의 남는 자리는 같은 사진을 흐리게
const clampR=r=>Math.max(.75, Math.min(1.34, r));
function fxItem(p, u, fr){ const wh=phWH(u), ir=wh?wh[0]/wh[1]:.75, lb=tphLabel(p.work, u, true);
  return `<div class="fxi${ir<fr-.02?' tall':''}" style="--im:url('${esc(u).replace(/'/g,'%27')}');--ir:${ir.toFixed(4)}"><div class="fxm"><img src="${esc(u)}" alt="" loading="lazy"${wh?'':' data-nxr'}></div>${lb?`<em class="fxt" data-f="${esc(lb)}">${esc(tphLabel(p.work, u))}</em>`:''}</div>`; }
document.addEventListener('load', e=>{ const i=e.target; if(!i || i.tagName!=='IMG' || !i.hasAttribute('data-nxr') || !i.naturalWidth) return; i.removeAttribute('data-nxr');
  phLoad().set(phKey(i.getAttribute('src')), [i.naturalWidth, i.naturalHeight]);
  const it=i.closest('.fxi'), fx=i.closest('.fx'); if(!it || !fx) return; const ir=i.naturalWidth/i.naturalHeight; it.style.setProperty('--ir', ir.toFixed(4));
  if(it===it.parentNode.firstElementChild) fx.style.setProperty('--r', clampR(ir).toFixed(4));
  const fr=parseFloat(fx.style.getPropertyValue('--r')); it.parentNode.querySelectorAll('.fxi').forEach(x=>x.classList.toggle('tall', parseFloat(x.style.getPropertyValue('--ir'))<fr-.02)); }, true);
document.addEventListener('scroll', e=>{ const r=e.target; if(!r.classList || !r.classList.contains('fxrow')) return; const c=r.parentNode.querySelector('.fxc'); if(c) c.textContent=`${Math.round(r.scrollLeft/Math.max(1,r.clientWidth))+1}/${r.children.length}`; }, { capture:true, passive:true });

const opened=new Set();   // 사진 아래 글을 펼친 글
NXG.fold=function(el, id){ const pg=el.closest('.pgroup'), o=!pg.classList.contains('dopen'); o?opened.add(id):opened.delete(id); pg.classList.toggle('dopen', o); pg._h=null;
  const b=pg.querySelector('.dchip'); if(b){ b.setAttribute('aria-expanded', o); b.firstChild.data=o?'접기':b.dataset.t; }
  if(o) setTimeout(()=>{ const f=pg.querySelector('.dfold'), v=$('#v-comm'); if(!f) return; const gap=f.getBoundingClientRect().top+Math.min(160, f.offsetHeight)-v.getBoundingClientRect().bottom; if(gap>0) v.scrollBy({ top:gap, behavior:quiet()?'auto':'smooth' }); }, 220); };
NXG.big=function(ev, el){ ev.stopPropagation(); const row=el.closest('.pgroup').querySelector('.fxrow'), i=Math.round(row.scrollLeft/Math.max(1,row.clientWidth)), im=row.children[i]?.querySelector('img'); if(im) im.click(); };
NXG.pic=function(ev, el, id){ if(ev.isTrusted && el.closest('.pgroup').querySelector('.dfold')) return;   // 사진을 누르면 아래로 펼침(바깥 .fx 가 처리). 펼칠 것이 없거나 [사진 크게 보기]면 크게
  ev.stopPropagation(); openPhoto(ev.target.src); };

function homePost(p){
  const a=p.author||{}, mine=p.author_id===me.id, vd=p.video && (p.video.url || p.video.cf) ? p.video : null, phs=(p.photos||[]).filter(u=>!(vd && vd.poster && u===vd.poster)), n=phs.length;
  const open=expandedReplies.has(p.id) && Array.isArray(p.replies), kl=p.klog||null, said=!!(p.body && p.body.trim()), txt=said?bodyHtml(p):'', pic=n>0;
  const mb=p.meetup?meetBits(p.meetup, !pic):null, wc=p.work?workCard(p.work, p).replace('class="wcard"','class="wcard open"'):'', tag=kl?klTagHtml(p, kl):'';
  const near=feedKey()==='dong' && a.dong_name?' · '+esc(a.dong_name):'', job=PROJ.has(p.author_id)&&feedKey().startsWith('pro')?`<em class="job">${PROJ.get(p.author_id)} · 모임</em>`:'', fol=job&&!mine?folBtn(PSHOP.get(p.author_id)||{ k:'author', id:p.author_id }):'';
  const who=`<div class="who"><b onclick="event.stopPropagation();openProfile('${a.id}')">${esc(a.nickname||'알 수 없음')}</b>${p.author_id===SUPPORT_ID?'<em class="stf">운영진</em>':''}${job?'':supBadge(a)}${job}<time>${when(p.created_at)}${p.edited_at?' · 수정됨':''}${near}</time>${fol}<button class="menu" aria-label="더 보기" onclick="event.stopPropagation();postMenu('${p.id}','${a.id}')">···</button></div>`;
  let h=`<div class="dhd"><div class="avacol" onclick="openProfile('${a.id}')">${avatar(a)}</div><div class="dhr">${who}${!pic && said?`<div class="txt dsay" onclick="postTap('${p.id}')">${txt}</div>`:''}</div></div>`;
  if(p.review_meetup) h+=`<div class="rvtag drest" onclick="openMeetup('${p.review_of}')">${ico('yarn')} 모임 후기 · ${esc(p.review_meetup.title)}</div>`;
  if(vd) h+=`<div class="fxvid">${postVideoHtml(vd)}</div>`;
  if(pic){ const w0=phWH(phs[0]), fr=clampR(w0?w0[0]/w0[1]:.75), fold=(said?`<div class="txt">${txt}</div>`:'')+wc+tag, o=opened.has(p.id), t=p.work?'작품 정보':kl?'뜨개 일기':'글 보기';
    h+=`<div class="fx" style="--r:${fr.toFixed(4)}"${fold?` onclick="NX.fold(this,'${p.id}')"`:''}><div class="fxrow">${phs.map(u=>fxItem(p, u, fr).replace('<img ', `<img onclick="NX.pic(event,this,'${p.id}')" `)).join('')}</div>${n>1?`<div class="fxc">1/${n}</div>`:''}${mb?mb.mark:''}${fold?`<button type="button" class="dchip" data-t="${t}" aria-expanded="${o}">${o?'접기':t}<i></i></button>`:''}</div>`;
    if(fold) h+=`<div class="dfold"><div class="dinn">${fold}<button type="button" class="dbig" onclick="NX.big(event,this)">사진 크게 보기</button></div></div>`; }
  h+=klAskLine(p).replace('class="klq"','class="klq drest"');
  if(!pic) h+=wc.replace('class="wcard open"','class="wcard open drest"')+tag.replace('class="kltag"','class="kltag drest"');
  if(mb) h+=mb.card;
  if(mine && p.work && !p.work.sponsored && !(Array.isArray(p.work.yarns)&&p.work.yarns.length) && !p.work.yarn_info) h+=`<div class="addy drest" onclick="editPostOpen('${p.id}','yarn')"><span>＋ 어떤 실로 떴는지 적기</span><small>나에게만 보여요</small></div>`;
  h+=`<div class="acts"><button aria-label="좋아요" class="${likedSet.has(p.id)?'on':''}" onclick="event.stopPropagation();toggleLike('${p.id}',this)">${ICON.heart}<span>${p.like_count||''}</span></button><button aria-label="댓글" class="${expandedReplies.has(p.id)?'on2':''}" onclick="event.stopPropagation();toggleReplies('${p.id}')">${ICON.reply}<span>${p.reply_count||''}</span></button>${mine?`<button aria-label="리포스트" disabled style="opacity:.45;cursor:default">${ICON.repost}<span>${p.repost_count||''}</span></button>`:`<button aria-label="리포스트" class="${repostSet.has(p.id)?'on3':''}" onclick="event.stopPropagation();toggleRepost('${p.id}',this)">${ICON.repost}<span>${p.repost_count||''}</span></button>`}</div>`;
  return `<div class="pgroup fxg${job?' nb pro':''}${pic?'':' dtext'}${opened.has(p.id)?' dopen':''}" id="pg-${p.id}">${h}${open?thread(p):''}</div>`; }
// 펼친 댓글은 앱의 것을 그대로(시간 적는 법만 같게)
function thread(p){ const t=document.createElement('template'); t.innerHTML=_postGroup(p); const r=t.content.querySelector('.rthread'); if(!r) return '';
  (p.replies||[]).forEach(x=>{ const e=r.querySelector(`[id="rp-${x.id}"] .who time`); if(e) e.textContent=when(x.created_at); }); return r.outerHTML; }
const _postGroup=postGroup; let inFeed=false;
postGroup=function(p, opts){ if(p._pro) return proPost(p); if(p._html) return p._html; return ((inFeed || view==='comm') && !p.parent_id && !(opts&&opts.replyTo)) ? homePost(p) : _postGroup(p, opts); };

/* 작가·공방: 안내만(새 소식·클래스·모임·도안). 팔로우하지 않아도 보이고, 작가의 일반 글은 이야기에 */
const PROJ=new Map(), PSHOP=new Map(), FOL=new Set();   // 쓴 사람 → '작가'·'공방'·'가게' / 가게 주인 → 가게 / 내가 팔로우한 곳
const JOB={ studio:'공방', yarn:'가게', cafe:'카페', other:'가게' }, fkey=o=>o.k+':'+o.id;
const folBtn=o=>`<button type="button" class="fol" aria-pressed="${FOL.has(fkey(o))}" onclick="event.stopPropagation();NX.fol('${o.k}','${o.id}')">${FOL.has(fkey(o))?'팔로우 중':'팔로우'}</button>`;
NXG.fol=async function(k, id){ const key=k+':'+id, on=!FOL.has(key), t=k==='shop'?'shop_follows':'author_follows', c=k==='shop'?'shop_id':'author_id';
  const r=on?await sb.from(t).insert({ profile_id:me.id, [c]:id }):await sb.from(t).delete().eq('profile_id', me.id).eq(c, id); if(r.error && r.error.code!=='23505') return toast('실패: '+r.error.message.replace(/^.*?: /,''));
  on?FOL.add(key):FOL.delete(key); toast(on?'팔로우했어요. 새 소식이 오면 알려 드려요':'팔로우를 취소했어요'); if(feedCache.prof) feedCache.prof.dirtyAt=Date.now(); if(view==='comm') renderFeed(); };
function proPost(p){ const s=p.shop, a=p.author||{}, to=s?{ k:'shop', id:s.id }:{ k:'author', id:a.id }, mine=p.author_id===me.id, nm=s?s.name:a.nickname||'작가', phs=p.photos||[], n=phs.length, w0=n&&phWH(phs[0]), fr=clampR(w0?w0[0]/w0[1]:.75), open=s?`openShop('${s.id}')`:`openProfile('${a.id}')`, dong=feedKey()==='dong';
  const news=p._pro==='news', say=p._pro==='pattern'?p.descr:p._pro==='class'?p.body||p.extra?.descr:p.body, x=p.extra||{}, kind={ news:'새 소식', class:'클래스', pattern:'새 도안' }[p._pro];
  const card=p._pro==='class'?`<div class="pcard"><div><b>${esc(p.title)}</b><small>${esc([x.starts_at?fmtWhen(x.starts_at):'', x.max?`정원 ${x.max}명`:''].filter(Boolean).join(' · '))}</small><strong>${x.fee?won(x.fee):'무료'}</strong></div><button type="button" onclick="openLink({type:'class',id:'${p.id}'})">클래스 보기</button></div>`
    : p._pro==='pattern'?`<div class="pcard"><div><b>${esc(p.title)}</b><small>${esc(['도안', p.craft==='crochet'?'코바늘':p.craft==='knit'||p.craft==='knitting'?'대바늘':'', p.level?p.level+'단계':''].filter(Boolean).join(' · '))}</small><strong>${p.price?won(p.price):'무료'}</strong></div><button type="button" onclick="openPattern('${p.id}')">도안 보기</button></div>`:'';
  const txt=news?`<b class="pttl">${esc(p.title)}</b>${say?`<div class="ptx">${esc(say)}</div>`:''}`:say?`<div class="ptx">${esc(say)}</div>`:'';
  return `<div class="nb pgroup fxg pro dtext${dong?' nof':''}" id="pg-${p.id}"><div class="dhd"><div class="avacol" onclick="${open}">${s?`<div class="ava">${s.logo_url?`<img src="${esc(s.logo_url)}" alt="">`:esc(nm.trim().slice(0,1))}</div>`:avatar(a)}</div><div class="dhr"><div class="who"><b onclick="${open}">${esc(nm)}</b><em class="job">${s?JOB[s.kind]||'가게':'작가'} · ${kind}</em><time>${when(p.created_at)}</time>${mine||dong?'':folBtn(to)}</div></div></div>${n?`<div class="fx" style="--r:${fr.toFixed(4)}"><div class="fxrow">${phs.map(u=>fxItem({}, u, fr).replace('<img ','<img onclick="openPhoto(this.src)" ')).join('')}</div>${n>1?`<div class="fxc">1/${n}</div>`:''}</div>`:''}${txt?`<div class="ptxt">${txt}${news&&p.link&&NEWS_LINK_RE.test(p.link)?`<div class="nlink">${linkList([{u:p.link}],'가게 소식 링크')}</div>`:''}</div>`:''}${card}${news?spActs(p):''}</div>`; }
async function proAll(){ const ok=r=>{ if(r.error) throw new Error(r.error.message); return r.data||[]; }, soft=r=>r.data||[], now=Date.now(), test=!!myProfile?.is_test;
  const [au, sh, sf, af]=await Promise.all([ sb.from('profiles').select('id,nickname,avatar_url,location,is_test').eq('is_author', true).limit(500).then(ok), sb.from('shops').select('id,name,kind,logo_url,location,owner_id').eq('is_active', true).limit(500).then(ok), sb.from('shop_follows').select('shop_id').eq('profile_id', me.id).then(soft), sb.from('author_follows').select('author_id').eq('profile_id', me.id).then(soft) ]);
  FOL.clear(); sf.forEach(x=>FOL.add('shop:'+x.shop_id)); af.forEach(x=>FOL.add('author:'+x.author_id));
  const A=new Map(au.filter(x=>test || !x.is_test).map(x=>[x.id,x])), S=new Map(sh.map(x=>[x.id,x])); PROJ.clear(); PSHOP.clear(); A.forEach((v,k)=>PROJ.set(k,'작가')); sh.forEach(x=>{ if(x.owner_id && !A.has(x.owner_id)){ PROJ.set(x.owner_id, JOB[x.kind]||'가게'); PSHOP.set(x.owner_id, { k:'shop', id:x.id }); } });
  const ids=[...PROJ.keys()], none=Promise.resolve([]);
  const [sp, pt, mt]=await Promise.all([ sb.from('shop_posts').select('*').eq('hidden', false).order('created_at',{ascending:false}).limit(100).then(ok), A.size?sb.from('patterns').select('id,author_id,title,descr,craft,level,photos,price,created_at').eq('is_published', true).eq('hidden', false).in('author_id', [...A.keys()]).order('created_at',{ascending:false}).limit(50).then(soft):none,
    ids.length?sb.from('posts').select('*, '+AUTHOR_SEL).is('parent_id', null).eq('hidden', false).is('archived_at', null).not('meetup_id','is',null).in('author_id', ids).order('created_at',{ascending:false}).limit(50).then(soft):none ]);
  await Promise.all([loadLikes(mt), attachMeetups(mt), loadTech()]);
  const rows=[ ...sp.filter(p=>p.shop_id?S.has(p.shop_id):A.has(p.author_id)).filter(p=>p.kind!=='class' || !clsPast(p)).map(p=>({ ...p, _pro:p.kind==='class'?'class':'news', shop:S.get(p.shop_id)||null, author:A.get(p.author_id)||null, _loc:(S.get(p.shop_id)||A.get(p.author_id)||{}).location })), ...pt.map(p=>({ ...p, _pro:'pattern', author:A.get(p.author_id), _loc:A.get(p.author_id).location })), ...mt.filter(p=>p.meetup && +new Date(p.meetup.starts_at)>now) ];
  return rows.sort((a,b)=>a.created_at<b.created_at?1:-1); }
const folOf=p=>p._pro?(p.shop?'shop:'+p.shop.id:'author:'+p.author_id):PSHOP.has(p.author_id)?fkey(PSHOP.get(p.author_id)):'author:'+p.author_id;

/* 동네: 내 핀에서 10km → 30km → 50km. 서버 함수(feed_near_ids)는 3·5·10·30km 를 서버가 고르게 되어 있어, Lab 에서는 최근 글의 쓴 자리(200m 격자)를 받아 앱이 거리를 잰다 */
const KMS=[10,30,50], kmOf=loc=>{ const g=loc&&parseGeo(loc), c=myProfile?._c; return g&&c?pinFar(c,g)/1000:1e9; };
async function nearScan(N){ let q=sb.from('posts').select('id,created_at,author:profiles!posts_author_id_fkey(location)').is('parent_id', null).eq('hidden', false).is('archived_at', null).order('created_at',{ascending:false}).limit(300); if(N.last) q=q.lt('created_at', N.last);
  const r=await q; if(r.error) throw new Error(r.error.message); const d=r.data||[]; d.forEach(x=>N.list.push({ id:x.id, t:x.created_at, km:kmOf(x.author?.location) })); N.end=d.length<300; if(d.length) N.last=d[d.length-1].created_at; }
async function nearFetch(C){ const t0=Date.now(); let N=C&&C.near&&C.near.list?C.near:null;
  if(!N){ N={ km:0, auto:0, list:[], seen:new Set(), cuts:{}, pros:[] }; const [,pr]=await Promise.all([nearScan(N), proAll().catch(()=>[])]); N.pros=pr.filter(p=>p._pro).map(p=>({ id:p.id, t:p.created_at, km:kmOf(p._loc), row:p }));
    for(;;){ N.km=KMS.find(k=>N.list.filter(x=>x.km<=k).length>=5)||0; if(N.km===10 || N.end || N.list.length>=900) break; await nearScan(N); } if(!N.km) N.km=50; N.auto=N.km; }
  const pool=()=>[...N.list, ...N.pros.filter(x=>N.end || x.t>=N.last)].filter(x=>x.km<=N.km && !N.seen.has(x.id)).sort((a,b)=>a.t<b.t?1:-1);
  let L=pool(); while(L.length<FEED_PAGE && !N.end){ await nearScan(N); L=pool(); } const more=L.length>FEED_PAGE || !N.end; L=L.slice(0, FEED_PAGE); L.forEach(x=>N.seen.add(x.id));
  const ids=L.filter(x=>!x.row).map(x=>x.id); let got=[]; if(ids.length){ const r=await sb.from('posts').select('*, '+AUTHOR_SEL).in('id', ids); if(r.error) throw new Error(r.error.message); got=r.data||[]; await Promise.all([loadLikes(got, t0), attachMeetups(got), attachWorks(got)]); }
  const by={}; got.forEach(x=>{ by[x.id]=x; }); const rows=L.map(x=>x.row||by[x.id]).filter(Boolean); if(N.want){ if(rows[0]) N.cuts[rows[0].id]=N.km; N.want=0; }
  return { rows, t0, near:N, more, cursor:null }; }
NXG.widen=function(){ const C=feedCache.dong, N=C&&C.near; if(!N || !N.list || C.busy) return; const k=KMS.find(x=>x>N.km); if(!k) return; N.km=k; N.want=1; C.more=true; feedMoreLoad('dong'); };

const _feedFetch=feedFetch;
feedFetch=async function(key, C){ const t0=Date.now();
  if(key==='yarn') return { rows:[], t0, more:false };
  if(key==='pro' || key==='prof'){ const all=await proAll(); return { rows:key==='prof'?all.filter(p=>FOL.has(folOf(p))):all, t0, more:false }; }
  if(key==='dong' && myProfile?._c && myProfile.dong_code) return nearFetch(C);
  if(key!=='rank' && key!=='rankw') return _feedFetch(key, C);
  // 이야기: 일반 글과 작품을 올린 시간순으로 한 줄에
  let q=sb.from('posts').select('*, '+AUTHOR_SEL).is('parent_id', null).eq('hidden', false).is('archived_at', null).order('created_at',{ascending:false}).limit(FEED_PAGE); if(C && C.cursor) q=q.lt('created_at', C.cursor); if(key==='rankw') q=q.not('work_id','is',null);
  const r=await q; if(r.error) throw new Error(r.error.message); const rows=r.data||[]; await Promise.all([loadLikes(rows, t0), attachMeetups(rows), attachWorks(rows)]);
  return { rows, t0, cursor:rows.length?rows[rows.length-1].created_at:(C?C.cursor:null), more:rows.length===FEED_PAGE }; };

// 추천 뜨친 카드는 이야기의 두 번째 글 다음, 예정 모임과 인기 태그는 이야기 맨 위, 앱이 넣는 카드는 이야기와 작가·공방에
const frBox=$('#frRec'), tagBox=$('#tagRow'); let soon=null, soonAt=0, soonBusy=false;
function soonLoad(){ if(soonBusy || (soon && Date.now()-soonAt<60000)) return; soonBusy=true;
  _feedFetch('meet').then(f=>{ const now=Date.now(); soon=f.rows.filter(p=>+new Date(p.meetup.starts_at)>now); soonAt=now; if(view==='comm' && feedKey().startsWith('rank')) renderFeed(); }).catch(()=>{ soon=soon||null; }).finally(()=>{ soonBusy=false; }); }
function soonHtml(){ if(!soon) return '<div id="meetSoon"><div class="mshd"><b>예정 모임</b></div><p class="mszero">불러오는 중…</p></div>';
  return `<div id="meetSoon"><div class="mshd"><b>예정 모임</b>${soon.length>1?'<small>가까운 날짜부터</small>':''}</div>${soon.length?`<div class="msrow">${soon.map(p=>meetBits(p.meetup, true).card).join('')}</div>`:'<p class="mszero">예정된 모임이 없어요.<br>＋ 버튼 › 모임에서 첫 모임을 만들어 보세요</p>'}</div>`; }
const ex='<em>예시</em>', goods=(lab,im,nm,sub,price,btn)=>`<div class="own"><div class="oh"><b>${lab}</b>${ex}</div><img class="oim" src="nx/img/${im}.jpg" alt="" loading="lazy"><div class="onm">${nm}</div><div class="os">${sub}</div><div class="op"><b>${price}</b><button type="button" class="obuy" onclick="NX.demo()">${btn}</button></div></div>`;
const OWN=[ goods('knitup 추천 도안','beanie','방울 달린 줄무늬 비니','대바늘 2단계 · 예시 작가','5,000원','도안 구매'),
  `<div class="own"><div class="oh"><b>작가 인터뷰</b>${ex}</div><button type="button" class="ovd" aria-label="영상 재생" onclick="NX.demo()"><img src="nx/img/shelf.jpg" alt="" loading="lazy"><i></i><span>0:45</span></button><div class="onm">색 고르기가 어려울 때, 이렇게 해 보세요</div><div class="os">예시 공방 사장님</div><div class="oln"><button type="button" onclick="NX.demo()"><img src="nx/img/yarn.jpg" alt="" loading="lazy"><span><small>뜨는 방법</small><b>세 가지 색으로 배색하기</b></span></button><button type="button" onclick="NX.demo()"><img src="nx/img/scarf.jpg" alt="" loading="lazy"><span><small>이 공방의 키트</small><b>처음 뜨는 목도리 · 32,000원</b></span></button></div></div>`,
  goods('knitup 키트','bag','그래니 스퀘어 가방 키트','실 5볼 · 코바늘 · 도안 포함','45,000원','구매하기') ];
NXG.demo=()=>askNote('예시 카드예요', '홈에 들어갈 자리를 보려고 넣은 카드예요. 상품·이름·가격은 모두 예시이고, 실제로 살 수 없어요.');
const cut=(want, pre)=>{ const x=[]; for(let i=want.length-1;i>=0;i--) if(want[i][0].startsWith(pre)) x.unshift(want.splice(i,1)[0]); return x; };
window.NX_WANT=function(want, key){ if(commTag) return;
  if(key==='yarn') return NX.boxWant(want);
  const posts=()=>want.filter(w=>w[0].startsWith('pg-')), after=(i,x)=>{ const P=posts(); if(P[i] && x) want.splice(want.indexOf(P[i])+1, 0, x); };
  if(key==='pro' || key==='prof'){ cut(want,'rec-'); if(!posts().length){ want.length=0; want.push(['empty', `<div class="empty">${key==='prof'?'팔로우한 작가나 공방의 새 소식이 아직 없어요':'아직 올라온 소식이 없어요'}</div>`]); }
    if(key==='pro') want.splice(Math.min(3, want.length), 0, ['own-1', OWN[1]]); want.unshift(['bar2', `<div class="nb fbar"><b>작가와 공방 소식</b>${sw('fol','팔로우만')}</div>`]); return; }
  if(key==='dong'){ cut(want,'rec-'); const C=feedCache.dong, N=C&&C.near; if(!N || !N.list) return;
    NX.boxNear().reverse().forEach(o=>{ const P=posts(), i=P.findIndex(w=>{ const r=C.rows.find(x=>'pg-'+x.id===w[0]); return r && r.created_at<o.t; }), w=['pg-'+o.id, o.html]; if(i<0){ const b=want.findIndex(x=>x[0]==='empty'); b>=0?want.splice(b,1,w):want.push(w); } else want.splice(want.indexOf(P[i]),0,w); });
    if(N.auto>10) want.splice(1,0,['wide', `<p class="nb nwide">${N.auto===30?10:30}km 안에 새 글이 적어 ${N.auto}km까지 넓혔어요</p>`]);
    for(const id in N.cuts){ const i=want.findIndex(w=>w[0]==='pg-'+id); if(i>=0) want.splice(i,0,['cut-'+N.cuts[id], `<p class="nb nstep">여기부터 ${N.cuts[id]}km 안의 글이에요</p>`]); }
    const nx=KMS.find(k=>k>N.km); want.push(['widen', `<div class="nb">${nx?`<button type="button" class="widen" onclick="NX.widen()">${nx}km까지 넓혀 보기</button>`:C.more?'':'<p class="nnone">50km 안의 글을 모두 봤어요</p>'}</div>`]); return; }
  if(key!=='rank' && key!=='rankw') return;
  soonLoad(); const up=new Set((soon||[]).map(p=>'pg-'+p.id)); for(let i=want.length-1;i>=0;i--) if(up.has(want[i][0])) want.splice(i,1);
  const rec=cut(want,'rec-');
  if(key==='rank'){ [[9,2],[5,0]].forEach(([i,k])=>after(i, ['own-'+k, OWN[k]])); rec.forEach((x,i)=>after(16+8*i, x)); after(1, ['frslot','<div class="recslot"></div>']); }
  want.unshift(['soon', soonHtml()], ['tagslot','<div class="tagslot"></div>'], ['bar2', `<div class="nb fbar"><b>새 이야기</b>${sw('work','작품만 보기')}</div>`]); };
const _renderFeed=renderFeed;
renderFeed=function(max){ const feed=$('#feed'); if(frBox.parentNode!==feed.parentNode) feed.before(frBox); if(tagBox.parentNode!==feed.parentNode) feed.before(tagBox);   // 목록을 새로 그릴 때 카드가 지워지지 않게 잠깐 밖으로
  inFeed=true; try{ _renderFeed(max); }finally{ inFeed=false; }
  const slot=feed.querySelector('.recslot'); if(slot) slot.append(frBox); const ts=feed.querySelector('.tagslot'); if(ts) ts.append(tagBox); };
const _loadFeed=loadFeed; loadFeed=function(more, top){ if(!more){ feedKey(); [frBox,tagBox].forEach(x=>{ if(x.closest('#feed')) $('#feed').before(x); }); frBox.hidden=true; if(top) soonAt=0; feedBusy.all={ t0:Infinity, p:Promise.resolve() }; } return _loadFeed(more, top); };
const _feedMut=feedMut; feedMut=function(top){ soonAt=0; return _feedMut(top); };

/* ───────────────────────── 지도 ───────────────────────── */
$('#mapview').before($('#filters'));
{ const b=document.querySelector('#v-map .locbtn'); if(b){ b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="6.500"/><circle cx="12" cy="12" r="2"/><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3"/></svg>'; b.setAttribute('aria-label','내 자리로'); } }
if(!['all','wave','meet','shop'].includes(filter.mode)) filter.mode='all';
renderFilters();
const WHAT={ wave:'친구를 찾는 이웃이', meet:'예정된 모임이', shop:'가게나 작가가' };
let far=null, tipT=null;
window.NX_PINS=function(cand, inView){
  const hint=$('#mapview .maphint'); if(hint) hint.textContent='확대하면 더 보여요';
  let em=$('#mapview .nxempty'); if(!em){ em=mk('nxempty'); $('#mapview').append(em); }
  const none=filter.mode!=='all' && !inView.length; em.hidden=!none; if(none){ $('#pincard').hidden=true;
    const c=MapAdapter.center(); far=cand.length ? cand.reduce((a,b)=>pinFar(c,b)<pinFar(c,a)?b:a) : null;
    em.innerHTML=`<div><b>${far?'이 근처에는':'아직'} ${WHAT[filter.mode]} 없어요</b>${far?'<p>지도를 넓히면 가장 가까운 곳까지 보여 드려요</p><button type="button" onclick="NX.wide()">지도 넓히기</button>':''}</div>`; cardH(em); }
  if(!none && inView.some(x=>x.p && x.p.waving) && !localStorage.getItem('waveTipSeen')){ localStorage.setItem('waveTipSeen','1'); $('#mapview .nxtip')?.remove(); const t=mk('nxtip','손 든 이웃은 뜨개 친구를 찾는 중이에요. 먼저 인사해 보세요'); $('#mapview').append(t); clearTimeout(tipT); tipT=setTimeout(()=>t.remove(), 6000); } };
const cardH=el=>requestAnimationFrame(()=>$('#mapview').style.setProperty('--cardh', el.offsetHeight+'px'));
// 가장 가까운 결과가 보일 때까지 한 단계씩 넓힌다
NXG.wide=function(){ if(!far) return; const c=MapAdapter.center(), b=MapAdapter.bounds(); if(!b) return;
  const need=Math.max(Math.abs(far.lat-c.lat)/((b.n-b.s)/2), Math.abs(far.lng-c.lng)/((b.e-b.w)/2))*1.25; const z=Math.max(5, Math.floor(MapAdapter.zoom()-Math.log2(Math.max(1, need)))); MapAdapter.impl.map.setZoom(Math.min(z, MapAdapter.zoom()-1)); };
const _showPinCard=showPinCard; showPinCard=function(p){ _showPinCard(p); const e=$('#mapview .nxempty'); if(e) e.hidden=true; cardH($('#pincard')); };

/* ───────────────────────── 채팅방 ───────────────────────── */
const room=$('#v-room'), msgs=$('#msgs'), inp=$('#msgIn');
let dist=0, touched=false, unread=0, fl=null, sent=[], typCh=null, typOffT=null, typLast=0, typOnNow=false;
const gap=()=>room.scrollHeight-room.scrollTop-room.clientHeight, near=()=>gap()<90, toEnd=()=>{ room.scrollTop=room.scrollHeight; };
const keep=f=>{ const g=gap(); f(); room.scrollTop=room.scrollHeight-room.clientHeight-g; dist=gap(); };   // 맨 아래까지 남은 거리를 지키며 바꾼다
const rowOf=el=>el && (el.closest('.trow,.orow,.jrow')||el);
function unpill(){ unread=0; $('#newp')?.remove(); }
function pill(m){ unread++; $('#newp')?.remove(); const e=mk('', `<button type="button"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12l7 7 7-7"/></svg><b>${unread>1?`새 글 ${unread}개`:esc(m.sender_id===SUPPORT_ID?'뜨개동네 지기':nameOf(m.sender_id))}</b><span>${esc(m.body||(m.photo_url?'사진':'새 글'))}</span></button>`); e.id='newp';
  e.firstChild.onclick=()=>room.scrollTo({ top:room.scrollHeight, behavior:quiet()?'auto':'smooth' }); room.querySelector('.compose').before(e); }
const rise=r=>{ if(!r || quiet()) return; r.classList.add('rise'); r.addEventListener('animationend', ()=>r.classList.remove('rise'), { once:true }); };
// 바뀌기 전 자리에서 새 자리로 부드럽게
function flow(change, follow){ const a=[...msgs.children].filter(e=>e.id!=='typ').pop(), y0=a?.getBoundingClientRect().top; fl?.cancel(); fl=null; const g=gap(); change(); if(follow) toEnd(); dist=follow?gap():g;
  if(!a || !a.isConnected || quiet() || !msgs.animate) return; const d=y0-a.getBoundingClientRect().top; if(Math.abs(d)<1 || Math.abs(d)>400) return; fl=msgs.animate([{ transform:`translateY(${d}px)` },{ transform:'none' }], { duration:220, easing:EASE }); }
// 앱의 한 줄 그리기 + 지기 채팅 묶음(같은 분이 같은 분(分)에 이어 보낸 글) + 단체방에서 지기 이름이 말풍선 안에 한 번 더 보이던 것
const _appendMsg=appendMsg;
function draw(m){ const t=$('#typ'); t?.remove(); const n0=msgs.childElementCount; _appendMsg(m); const row=msgs.lastElementChild; if(t && m.sender_id===me.id) msgs.append(t); if(msgs.childElementCount<=n0) return null;
  const b=row.querySelector('.bub')||row; b.querySelectorAll(':scope > .who').forEach(x=>x.remove());
  if(supMode && row.classList.contains('jrow')){ const p=row.previousElementSibling, st=x=>x.querySelector('.stm')?.textContent||x.dataset.t||''; row.dataset.t=st(row);
    if(p && p.classList.contains('jrow') && p.classList.contains('me')===row.classList.contains('me')){ row.classList.add('ss'); if(p.dataset.t===row.dataset.t && !p.matches('.pend,.fail')){ row.classList.add('cont'); row.querySelector('.sav')?.classList.add('sp'); const n=row.querySelector('.snm'); if(n) n.hidden=true; const s=p.querySelector('.stm'); if(s) s.hidden=true; } } }
  return row; }
appendMsg=function(m, live){
  if(live!=='live') return void draw(m);
  const mine=m.sender_id===me.id;
  if(mine && !m.card && !m.photo_url && m.body){ const i=sent.findIndex(x=>x.room===roomId && x.body===m.body && x.row.isConnected); if(i>=0){ const x=sent.splice(i,1)[0]; x.done=true; x.row.nextElementSibling?.matches('.failr') && x.row.nextElementSibling.remove(); mark(x.row); const b=x.row.querySelector('.bub'); if(b && m.id!=null) b.dataset.mid=m.id; return; } }   // 먼저 그려 둔 내 글
  const follow=mine||near(); let row; flow(()=>{ row=draw(m); }, follow); if(follow) rise(row); else pill(m); };
scrollMsgs=(base=>function(mode){
  if(mode==='open'){ touched=false; unpill(); base(); dist=gap(); return; }
  if(mode==='live') return;   // 위 appendMsg 가 이미 정함
  if(supNewEl && supNewEl.isConnected && !touched) base(); else if(dist<90) toEnd(); else room.scrollTop=room.scrollHeight-room.clientHeight-dist;
  dist=gap(); })(scrollMsgs);
['touchmove','wheel'].forEach(k=>room.addEventListener(k, ()=>{ touched=true; }, { passive:true }));
let vh=0; new ResizeObserver(()=>{ const h=room.clientHeight; if(!h) return; if(vh && h!==vh) room.scrollTop=room.scrollHeight-h-dist; vh=h; }).observe(room);
room.addEventListener('scroll', ()=>{ if(room.clientHeight===vh) dist=gap(); room.classList.toggle('scr', room.scrollTop>4); if(near()) unpill(); }, { passive:true });
const size=()=>{ inp.style.height='38px'; if(inp.value) inp.style.height=Math.min(104, Math.max(38, inp.scrollHeight))+'px'; };
kkGrow=function(){ if(view==='room') keep(size); else size(); typing(!!inp.value.trim()); };

// 보내기: 먼저 그리고 서버에 넣는다. 못 보내면 그 자리에 [다시 보내기]·[지우기]
const mark=(r, c, l)=>{ r.classList.remove('pend','fail'); if(c) r.classList.add(c); const e=r.querySelector('.stm'); if(e){ if(l) e.setAttribute('aria-label', l); else e.removeAttribute('aria-label'); } };
function post(t, clear){ const id=roomId; let row; flow(()=>{ clear?.(); row=draw({ sender_id:me.id, body:t, created_at:new Date().toISOString() }); }, true); if(!row) return; rise(row); mark(row, 'pend', '보내는 중');
  const x={ room:id, body:t, row, done:false }; sent.push(x); if(sent.length>40) sent.shift();
  Promise.resolve(sb.from('messages').insert({ room_id:id, sender_id:me.id, body:t })).then(({ error })=>{ if(error) throw error; if(!x.done) mark(row); pushNudgeSoon(); })
    .catch(e=>{ if(x.done || !row.isConnected) return; mark(row, 'fail', '보내지 못함'); const why=String(e&&e.message||''), net=!why || /fetch|network|load failed|timeout/i.test(why); if(!net) toast('전송 실패: '+why);
      const f=mk('failr','보내지 못했어요<button type="button" class="re">다시 보내기</button><button type="button" class="del">지우기</button>'); flow(()=>row.after(f), near());
      const drop=()=>{ const i=sent.indexOf(x); if(i>=0) sent.splice(i,1); f.remove(); row.remove(); };
      f.querySelector('.re').onclick=()=>{ if(roomId!==id) return; drop(); post(t); }; f.querySelector('.del').onclick=()=>flow(drop, near()); }); }
const pushNudgeSoon=()=>setTimeout(()=>pushNudge('chat'), 600);
sendMsg=async function(txt){ $('#greetBar')?.remove(); const own=typeof txt!=='string', t=(own?inp.value:txt).trim(), id=roomId; if(!t || !id) return;
  await loadBanned(); if(roomId!==id) return; if(hasBanned(t)) return toast('커뮤니티 가이드라인에 맞지 않는 표현이 있어요');
  if(own && inp.value.trim()!==t) return;   // 두 번 눌린 것
  if(own) typing(false); post(t, own?()=>{ inp.value=''; size(); }:null); };

// 입력 중 점 세 개: 뜨친과의 1:1 방만, 실시간 신호로만(저장하지 않음). 두 분 모두 이 판이어야 보인다
function typing(on){ if(!typCh) return; const now=Date.now(); if(on){ if(now-typLast<2500) return; typLast=now; typOnNow=true; } else { if(!typOnNow) return; typOnNow=false; typLast=0; } try{ typCh.send({ type:'broadcast', event:'typing', payload:{ u:me.id, on } }); }catch(e){} }
function dots(on){ clearTimeout(typOffT); const old=$('#typ'); if(!on || view!=='room'){ if(old) flow(()=>old.remove(), near()); return; } typOffT=setTimeout(()=>dots(false), 5000); if(old) return;
  const o=roomInfo?.room_members.find(x=>x.profile_id!==me.id); if(!o) return; const same=chatPrev && chatPrev.sid===o.profile_id && chatPrev.row===msgs.lastElementChild;
  const r=mk('orow'+(same?' ss':''), chatAva(o.profile_id)+'<div class="scol"><div class="sln"><div class="bub typ" role="status" aria-label="상대가 입력 중"><i></i><i></i><i></i></div></div></div>'); r.id='typ'; const f=near(); flow(()=>msgs.append(r), f); if(f) rise(r); }
function typStop(){ clearTimeout(typOffT); if(typCh){ sb.removeChannel(typCh); typCh=null; } typLast=0; typOnNow=false; $('#typ')?.remove(); }
const _openRoom=openRoom; openRoom=async function(id){ loadBanned(); typStop(); unpill(); sent=[]; await _openRoom(id); if(roomId!==id || roomInfo?.id!==id || roomInfo.kind!=='direct' || roomInfo.inquiry || isSupportRoom(roomInfo)) return;
  typStop(); typCh=sb.channel('room-typing:'+id, { config:{ broadcast:{ self:false } } }).on('broadcast', { event:'typing' }, ({ payload })=>{ if(roomId===id && payload && payload.u!==me.id) dots(!!payload.on); }).subscribe(); };
const _leaveRoom=leaveRoom; leaveRoom=function(){ typStop(); unpill(); return _leaveRoom(); };


{ const h=document.querySelector('#v-chats .tshead h1'); if(h) h.textContent='채팅'; }
/* ───────────────────────── 마이 (마이와 설정을 한 화면으로) ───────────────────────── */
idxChip=()=>''; idxMini=()=>'';   // 성향 이름표·그래프는 그리지 않는다(서버 값은 그대로)
const BACK='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14.8 5l-7 7 7 7"/></svg>';
const CAR='<svg class="car" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
const MIC={ cert:'<path d="M12 3.5l2 1.6 2.6-.2.8 2.4 2.2 1.4-.7 2.5.7 2.5-2.2 1.4-.8 2.4-2.6-.2-2 1.6-2-1.6-2.6.2-.8-2.4-2.2-1.4.7-2.5-.7-2.5 2.2-1.4.8-2.4 2.6.2Z"/><path d="M9 11.4l2.1 2.1 3.9-4"/>', diary:'<path d="M6 3.800h11a1.500 1.500 0 0 1 1.500 1.500v13.400a1.500 1.500 0 0 1-1.500 1.500H6Z"/><path d="M6 3.800v16.400M4 8h3.500M4 12h3.500M4 16h3.500M10.500 9h5M10.500 12.500h5"/>', stash:'<circle cx="11" cy="11" r="7.400"/><path d="M4.200 8.600c4 1.900 9.600 1.900 13.600 0M4.200 13.200c4.100 2.100 9.500 2.100 13.600 0M8.300 4.400c2.400 3.900 2.400 9.400 0 13.300M15.900 16.500c1.800 1.500 3.700 1.900 5.600 1.300"/>', level:'<path d="M4 20v-4.500M9.300 20v-8M14.700 20V8.500M20 20V4.500" stroke-width="2.600"/>' };
const PAGE={ posts:'내 글', works:'완성작품', reposts:'리포스트', meetups:'내 모임', classes:'클래스', account:'계정과 약관' };
const myV=$('#v-my'), myTopEl=myV.querySelector('.top');
{ const bell=$('#badgeAct'); myTopEl.innerHTML=`<button class="back" aria-label="뒤로" onclick="goMy('dash')" hidden>${BACK}</button><h1 id="nxMyT">내 정보</h1><button type="button" class="mxt" id="nxBell" onclick="openActivity()">받은 알림</button>`; if(bell) $('#nxBell').append(bell); }
const mxRow=(fn, t, s, n, red)=>`<button type="button" class="mxr" onclick="${fn}"><span class="x"><b>${t}</b>${s?`<span>${s}</span>`:''}</span>${n!=='' && n!=null?`<span class="n${red?' r':''}">${n}</span>`:''}${CAR}</button>`;
const mxSw=(k, on, t, s)=>`<button type="button" class="mxr" role="switch" aria-checked="${!!on}" data-sw="${k}" onclick="NX.sw('${k}')"><span class="x"><b>${t}</b><span>${s}</span></span><i class="mxsw"></i></button>`;
const mxBig=(k, fn, t, s)=>`<button type="button" onclick="${fn}"><svg viewBox="0 0 24 24" aria-hidden="true">${MIC[k]}</svg><b>${t}</b><span>${s}</span></button>`;
let M={}, mAt=0, mSeq=0;   // 세어 둔 수(처음 그릴 때는 비워 두고, 받으면 채운다)
NXG.sw=async k=>{ const p=myProfile; await ({ wave:()=>toggleWave(), rec:()=>toggleRec(!!p.rec_off), ask:()=>toggleAsk(!!p.ask_off), pin:()=>toggleVisible(!p.is_visible), intro:()=>toggleFeature(!!p.feature_off) })[k](); if(view==='my' && myPage==='dash') myDraw(); };
const QSKIP='kn_nx_qskip';
NXG.qskip=()=>{ let n=0; try{ n=+localStorage.getItem(QSKIP)||0; localStorage.setItem(QSKIP, n+1); }catch(e){} myDraw(); };
function quest(){ if(M.stash==null) return null; const p=myProfile, ls=k=>{ try{ return localStorage.getItem(k)==='1'; }catch(e){ return false; } };
  const L=[ [!(p.level_crochet>0||p.level_knit>0||(p.skills||[]).length), '사용하는 뜨개 기법 고르기', '비슷한 실력의 이웃을 찾기 쉬워요', '고르기', 'openSkills()'], [!(p.cert_count>0), '첫 완성작품 올리기', '사진 두 장이면 돼요', '올리기', 'openCert()'], [!isWaving(p) && !ls('waveInfoSeen'), '뜨개 친구 찾기 켜기', '이웃이 먼저 인사할 수 있어요', '켜기', 'toggleWave()'], [!ls('kn_q_meet'), '동네 모임 구경하기', '가까운 모임을 보여 드려요', '구경하기', 'questMeet()'], [!M.stash, '실함에 실 하나 담기', '사진만 찍어도 담겨요', '담기', 'openStash()'] ].filter(x=>x[0]);
  let n=0; try{ n=+localStorage.getItem(QSKIP)||0; }catch(e){} return L.length?L[n%L.length]:null; }
// 동네는 시와 동까지(서버에는 동 이름만 있어 핀 자리에서 시를 찾는다 — 동 이름은 회원이 정한 그대로)
function myArea(){ const p=myProfile, n=p.dong_name; if(!n) return '동네 미설정'; if(!p._c) return n; if(!dongs){ if(!dongsAsk) dongsAsk=loadDongList().then(l=>{ dongs=l; if(view==='my' && myPage==='dash') myDraw(); if(view==='comm') renderFeed(); }).catch(()=>{ dongsAsk=null; }); return n; }
  const d=nearestDong(dongs, p._c.lat, p._c.lng); if(!d) return n; const g=d.sgg.split(' '), m=/^(\S+?)(특별시|광역시|특별자치시)$/.exec(g[0]); return (m?m[1]+'시':areaName(d).replace(/ \S+$/,''))+' '+n; }
function myDraw(){ const el=$('#nxDash'), p=myProfile; if(!el || !p) return; const top=myV.scrollTop, q=quest(), au=!!p.is_author, wave=isWaving(p), wd=wave?Math.max(1, Math.ceil((new Date(p.wave_until)-Date.now())/864e5)):0, num=n=>n?String(n):'';
  const todo=(M.todo||[]).slice(0,5).map(i=>mxRow(i.fn, i.t, i.s)).join('')+(q?`<div class="mxq"><b>${q[1]}</b><span>${q[2]}</span><div class="gx"><button type="button" class="mxb s" onclick="NX.qskip()">다음에</button><button type="button" class="mxb" onclick="${q[4]}">${q[3]}</button></div></div>`:'');
  const lv=lvShort(p), has=(v,t)=>v==null?'&nbsp;':v?t:'아직 없어요';
  el.innerHTML=`<div class="mxc pro"><div class="t">${avatar(p,true)}<div><div class="nmr"><span class="nm">${esc(p.nickname||'')}</span>${supBadge(p)}${au?'<span class="tag">작가</span>':''}</div><div class="sub">${esc(myArea())}<br>${lv?esc(lv):'뜨개 단계는 아직 고르지 않았어요'}</div></div></div><button type="button" class="mxb s w" onclick="openOnboard(true)">프로필 고치기</button></div>
  ${todo?`<h2>지금 할 일</h2><div class="mxc mxtodo">${todo}</div>`:''}
  <h2>내 뜨개</h2><div class="mxg">${mxBig('cert',"goMy('thread','works')",'완성작품', has(p.cert_count||0, (p.cert_count||0)+'개'))}${mxBig('diary','klMyList()','뜨개 일기', has(M.logs, M.logs?(M.logsOn?`뜨는 중 ${M.logsOn}개`:M.logs+'개'):''))}${mxBig('stash','openStash()','실함', has(M.stash, M.stash+'종'))}${mxBig('level','openSkills()','뜨개 단계', lv?esc(lv.replace(/단계/g,'')):'골라 주세요')}</div>
  <h2>도안·상점 <em>Lab</em></h2><div class="mxc">${mxRow('openStore()','뜨개 상점','실 사기 · 도안 사기')}${mxRow('openSavedPatterns()','찜한 도안')}${mxRow('openMyPurchases()','구매한 도안')}${mxRow('openMyOrders()','내 주문')}</div>${recCard(0)}
  ${au||myShop?`<h2>${[au&&'작가',myShop&&'가게'].filter(Boolean).join('·')}</h2><div class="mxc">${mxRow("goMy('thread','classes')",'클래스','열기 · 신청한 분 확정',M.pend?`신청 ${M.pend}건`:'',1)}${myShop?mxRow(`openShop('${myShop.id}')`,'내 가게 보기',esc(myShop.name)+' · 소식 올리기 · 팔로워')+mxRow('openShopEdit()','내 가게 고치기',myShop.is_active?'':'아직 숨김이에요'):''}${au?mxRow('openProfile(me.id,false,true)','내 작가 화면 보기')+mxRow('openAuthorPageEdit()','작가 화면 꾸미기')+mxRow('openStudio()','knitup Studio','도안 만들기 · 노트북이나 패드에서 쓰기 좋아요')+mxRow('openMyPatterns()','내 도안','도안 등록 · 수정')+mxRow('openSettlement()','도안 판매·정산')+mxSw('ask',!p.ask_off,'회원 질문 받기','글에서 나를 골라 물어볼 수 있어요'):''}</div>`:''}
  <h2>내 활동</h2><div class="mxc">${mxRow("goMy('thread','posts')",'내 글','',num(M.posts))}${mxRow("goMy('thread','meetups')",'내 모임','',num(M.meets))}${mxRow("goMy('thread','reposts')",'리포스트','',num(M.rp))}${M.applied && !au && !myShop?mxRow("goMy('thread','classes')",'내 클래스','',num(M.applied)):''}</div>
  <h2>뜨개 친구</h2><div class="mxc">${mxSw('wave',wave,'친구 찾기',wave?`지도에 손 든 표시 · ${wd}일 남았어요`:'켜면 지도의 내 자리에 손 든 표시가 떠요')}${mxSw('rec',!p.rec_off,'친구 추천','하루 한 명, 가까운 이웃을 소개해요')}</div>
  <h2>도움</h2><div class="mxc">${mxRow("openHub('news')",'공지사항',M.news?esc(M.news):'',M.newsNew?'새 글':'',1)}${mxRow("openHub('guide')",'사용법',M.guide||'앱을 쓰는 법을 그림으로 보여 드려요',M.guideNew?'새 카드':'',1)}${mxRow('openSupportRoom()','지기에게 물어보기','운영진이 직접 읽고 채팅으로 답해요')}${supStatus?.supporter?mxRow('openSupporters()','1기 서포터즈'):''}</div>
  <h2 id="nxSetH">설정</h2><div class="mxc">${PushN?mxRow('pushSettingsRow()','알림','',M.push||''):''}${mxSw('pin',p.is_visible,'지도에 보이기','내 위치는 200m쯤 흐리게 저장돼요')}${mxSw('intro',!p.feature_off,'내 작품 소개하기','앱을 여는 이웃에게 작품이 보여요')}${mxRow('dongChange()','동네 바꾸기','',esc(p.dong_name||''))}${mxRow("goMy('thread','account')",'계정과 약관')}${myShop?'':mxRow('openShopClaim()','가게 등록하기','공방 · 실 가게 · 뜨개 카페 사장님')}${au?'':mxRow('openAuthorApply()','작가 신청하기',`전문(5단계) 기법 작품 ${AUTHOR_MIN_CERTS}개부터`)}</div>`;
  myV.scrollTop=top; }
async function myLoad(){ const seq=++mSeq, id=me?.id; if(!id) return; const now=new Date(), in7=new Date(Date.now()+7*864e5), cnt=q=>q.then(r=>r.error?null:(r.count||0), ()=>null), none=Promise.resolve({ data:[] }), safe=q=>Promise.resolve(q).then(r=>r, ()=>({ data:[] }));
  const [apps, fr, stash, posts, rp, pend, ip, nr, T, push, rooms]=await Promise.all([ safe(sb.rpc('my_class_applications')), cnt(sb.from('friendships').select('requester_id',{count:'exact',head:true}).eq('addressee_id',id).eq('status','pending')), cnt(sb.from('yarn_stash').select('id',{count:'exact',head:true}).eq('owner_id',id).is('finished_at',null)),
    cnt(sb.from('posts').select('id',{count:'exact',head:true}).eq('author_id',id).is('parent_id',null).is('archived_at',null)), cnt(sb.from('post_reposts').select('post_id',{count:'exact',head:true}).eq('profile_id',id)),
    (myShop||myProfile?.is_author)?safe(sb.from('class_applications').select('id, post:shop_posts!inner(shop_id,author_id)').eq('status','applied')):none, safe(sb.rpc('my_patterns_in_progress')), safe(sb.from('news_posts').select('id,title,published_at').order('published_at',{ascending:false}).limit(1)), guidesLoad().catch(()=>[]), pushStatusText(), loadMyRooms().then(()=>[...myRoomIds], ()=>[]) , klMine(true).catch(()=>{}), loadTech(), loadRecs().catch(()=>{}) ]);
  const ms=rooms.length?((await safe(sb.from('meetups').select('id,title,starts_at,place_name').in('room_id',rooms).gte('starts_at',now.toISOString()).order('starts_at').limit(50))).data||[]):[];
  if(seq!==mSeq || me?.id!==id) return; const A=apps.data||[], items=[];
  (ip.data||[]).slice(0,2).forEach(x=>items.push({ t:`이어뜨기 · ${esc(x.title)}`, s:`${x.prog}/${x.total||'?'}단 · ${when(x.updated_at)}`, fn:`openPatternViewer('${x.id}')` }));
  ms.filter(m=>new Date(m.starts_at)<=in7).slice(0,3).forEach(m=>items.push({ t:esc(m.title), s:`${fmtWhen(m.starts_at)} · ${esc(m.place_name||'')}`, fn:`openMeetup('${m.id}')` }));
  A.forEach(a=>{ if(a.status==='rejected' || (a.starts_at && new Date(a.starts_at)<now)) return; const cls=`openLink({type:'class',id:'${a.post_id}'})`; if(a.status==='applied') items.push({ t:esc(a.title), s:'클래스 신청 · 확인을 기다리는 중', fn:cls }); else if(a.status==='accepted' && (!a.starts_at || new Date(a.starts_at)<=in7)) items.push({ t:esc(a.title), s:`${a.starts_at?fmtWhen(a.starts_at)+' · ':''}확정 · 준비물은 채팅방에서`, fn:a.room_id?`openRoom('${a.room_id}')`:cls }); });
  if(fr) items.push({ t:`받은 뜨친 신청 ${fr}건`, s:'수락하면 바로 이야기할 수 있어요', fn:"go('friends')" });
  const pn=(pend.data||[]).filter(x=>x.post&&((myShop&&x.post.shop_id===myShop.id)||(!x.post.shop_id&&x.post.author_id===id))).length; if(pn) items.push({ t:`클래스 신청 대기 ${pn}건`, s:'확정하면 신청자가 채팅방에 들어와요', fn:myShop?`openShop('${myShop.id}')`:"goMy('thread','classes')" });
  const n=(nr.data||[])[0], ks=myKlogs||[], newG=(T||[]).filter(t=>gNew(t)), newN=!!n && Date.parse(n.published_at)>newsSeen();
  M={ todo:items, stash, posts, rp, meets:ms.length, applied:A.filter(a=>a.status!=='rejected').length, pend:pn, logs:ks.length, logsOn:ks.filter(k=>!k.work_id && !k.folded_at).length, news:n&&n.title, newsNew:newN, guideNew:newG.length>0, guide:newG.length?esc(newG.slice(0,2).map(t=>t.title).join(' · '))+'에 새 설명이 있어요':'', push };
  mAt=Date.now(); myDotSet(newN||newG.length>0); if(view==='my' && myPage==='dash') myDraw(); }
renderMy=async function(){ meFresh(); if(!myProfile) return; if(myTab==='replies') myTab='posts'; const pg=myPage==='thread';
  $('#nxMyT').textContent=pg?(PAGE[myTab]||'내 글'):'내 정보'; myTopEl.querySelector('.back').hidden=!pg; $('#nxBell').hidden=pg; myV.classList.toggle('pg', pg);
  if(pg){ $('#myBody').innerHTML='<div class="feed" id="myFeed"></div><div id="nxMore"></div>'; myV.scrollTop=0; return loadMyFeed(); }
  if(!$('#nxDash')) $('#myBody').innerHTML='<div id="nxDash"></div>'; myDraw(); return myLoad(); };
const _loadMyFeed=loadMyFeed; loadMyFeed=async function(){ const el=$('#myFeed'); if(!el) return;
  if(myTab==='account'){ el.innerHTML=''; $('#nxMore').innerHTML=accountHtml(); return; }
  const t=myTab; await _loadMyFeed(); if(myPage!=='thread' || myTab!==t || !$('#nxMore')) return;
  if(t==='works'){ const e=el.querySelector('.empty'); if(e) e.textContent='아직 올린 완성작품이 없어요.\n＋ › 뜨개 일기 › 완성했어요로 올리면 여기에 모여요'; }
  $('#nxMore').innerHTML=(t==='posts'||t==='works')?`<div class="mxc" style="margin-top:12px">${mxRow('openArchivedPosts()','보관한 글','나만 볼 수 있어요')}</div>`:''; };
const accountHtml=()=>{ const a=(h,t)=>`<a class="mxr" href="${h}" target="_blank"><span class="x"><b>${t}</b></span>${CAR}</a>`;
  return `<h2>약관</h2><div class="mxc">${a('terms.html','이용약관')}${a('guidelines.html','커뮤니티 이용 규칙')}${a('privacy.html','개인정보처리방침')}</div><h2>문의</h2><div class="mxc"><a class="mxr" href="mailto:knitup.official@gmail.com"><span class="x"><b>이메일로 문의하기</b><span>knitup.official@gmail.com</span></span>${CAR}</a></div><h2>계정</h2><div class="mxc">${mxRow('logout()','로그아웃',esc(me?.email||''))}${mxRow('deleteAccount()','<span class="del">계정 삭제</span>')}</div><p class="mxf">뜨개동네 ${APP_VERSION} Lab</p>`; };
renderMyTop=async()=>{}; renderMyHub=async()=>{ if(view==='my' && myPage==='dash'){ mAt=0; myLoad(); } }; renderQuest=async()=>{};
authorChanged=function(){ if(view==='my' && myPage==='dash') renderMy(); if(MapAdapter.ready) loadPins(true); };
openSettings=async function(){ closeSheet(); if(view!=='my' || myPage!=='dash') goMy('dash'); requestAnimationFrame(()=>{ const h=$('#nxSetH'); if(h) myV.scrollTo({ top:h.offsetTop-myTopEl.offsetHeight, behavior:quiet()?'auto':'smooth' }); }); };

/* ───────────────────────── 쓰기: ＋ 메뉴 · 뜨개 일기 한 화면 · 이야기 ─────────────────────────
   저장은 앱의 함수 그대로: 뜨는 중 = knit_log_start + submitCompose(posts) · 완성 = submitCert(create_work …) */
const WI={ gift:'<path d="M4 10h16v9.500a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1ZM3 6.500h18V10H3ZM12 6.500v14M12 6.500C9 6.500 7 5.500 7.500 3.800 8 2.200 11 2.600 12 6.500c1-3.900 4-4.300 4.500-2.700C17 5.500 15 6.500 12 6.500Z"/>', x:'<path d="M6 6l12 12M18 6L6 18"/>', go:'<path d="M9.5 6l6 6-6 6"/>', down:'<path d="M6 9.5l6 6 6-6"/>', plus:'<path d="M12 5v14M5 12h14"/>', yarn:MIC.stash, talk:'<path d="M5 5.5h14a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-7.5L7 20.5V17H5a2 2 0 0 1-2-2V7.5a2 2 0 0 1 2-2z"/><path d="M8 9.8h8M8 13h5"/>', pin:'<path d="M12 21s-6.500-5.700-6.500-10.500a6.500 6.500 0 0 1 13 0C18.500 15.300 12 21 12 21z"/><circle cx="12" cy="10.500" r="2.400"/>', photo:'<rect x="3.400" y="5" width="17.200" height="14" rx="2"/><circle cx="8.600" cy="9.400" r="1.500"/><path d="m6.200 18.600 4.600-4.800 3.200 3.400 2-2.200 3.400 3.600"/>', at:'<circle cx="12" cy="12" r="3.600"/><path d="M15.600 8.400v4.800a2.500 2.500 0 0 0 5 0V12a8.600 8.600 0 1 0-3.400 6.900"/>', shop:'<path d="M4.500 10v9h15v-9M3 10l2-5.500h14L21 10a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z"/>', cls:'<path d="M12 5L2.500 9.500 12 14l9.500-4.500z"/><path d="M6.500 11.500V16c1.500 1.400 3.400 2 5.500 2s4-.6 5.500-2v-4.500"/>', doc:'<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>' };
const wi=k=>`<svg class="wi" viewBox="0 0 24 24" aria-hidden="true">${WI[k]}</svg>`;
openPlusSheet=function(){ const cert=(myProfile?.cert_count||0)>0, ms=(fn,ic,t,s)=>`<button type="button" class="wms" onclick="closeSheet();${fn}">${wi(ic)}<b>${t}</b>${s?`<span>${s}</span>`:''}</button>`, mb=(fn,ic,t,s)=>`<button type="button" class="wmb" onclick="closeSheet();${fn}"><i>${wi(ic)}</i><span><b>${t}</b><span>${s}</span></span></button>`;
  openSheet(`<h2 class="wh">무엇을 남길까요?</h2>${mb("klOpenPick('new')",'yarn','뜨개 일기','뜨는 중인 것도, 다 뜬 작품도')}${mb("openCompose('post')",'talk','이야기','소식이나 궁금한 것')}${mb('NX.unbox()','gift','언박싱','이번에 산 실, 키트, 부자재')}<div class="wmsb">${ms('openMeetForm()','pin','모임 열기',cert?'':'완성작 하나를 올리면 열려요')}${myShop?ms("openCompose('shop')",'shop','가게 소식'):''}${myShop||myProfile?.is_author?ms('openClassForm()','cls','클래스 열기'):''}${myProfile?.is_author?ms('openMyPatterns()','doc','도안 올리기'):''}</div>`); };
openMeetGate=function(){ openSheet(`<b>완성작 하나를 먼저 올려 주세요</b><div class="muted">직접 뜬 작품을 한 번 인증하면 모임을 열 수 있어요. 광고나 가짜 모임을 막기 위한 조건이에요.</div><button class="btn" type="button" onclick="closeSheet();openCert()">완성작 올리기</button>`, 'c'); };

let Q={ mode:null, log:null, shot:null, more:false, today:false, busy:false }, qPend=null;
const vC=$('#v-cert'), qOn=()=>view==='cert', stx=$('#sText'), stxHome=stx.parentNode, stxNext=stx.nextSibling;
{ const B=vC.querySelector('.body'), take=(...s)=>{ const f=document.createDocumentFragment(); s.forEach(x=>{ const e=$(x); if(e) f.append(e); }); return f; };
  const hold=document.createElement('div'); hold.hidden=true; hold.id='qHold'; hold.append(take('#wHero','#cfPhotos','#cfReq','#wLogRow','#wNote','#wPicked','#cfTechChips'));
  const keep={ t:take('#wTitle','#wItemRow','#wItem'), ev:take('#wEventRow'), y:take('#wQuick','#wYarnsBox'), ya:B.querySelector('.yadd'), n:take('#wNeedlesBox'), g:$('#wGauge').closest('.g2'), note:$('#wEditNote'), f:$('#wFile') };
  B.innerHTML=`<section class="wc" id="qPh"></section>
   <section class="wc qnew" id="qMode"><h2>어디까지 뜨셨나요?</h2><div class="md"><button type="button" data-m="ing" onclick="NX.mode('ing')"><b>뜨는 중</b><span>오늘 뜬 만큼 남겨요</span></button><button type="button" data-m="fin" onclick="NX.mode('fin')"><b>완성했어요</b><span>완성작품 인증이 돼요</span></button></div></section>
   <section class="wc qnew" id="qLog" hidden><h3></h3><div class="lg"></div><input id="qName" maxlength="30" autocomplete="off" placeholder="예: 줄무늬 양말"></section>
   <section class="wc" id="qToday" hidden><h3>오늘은 이미 한 작품을 인증하셨어요</h3><p>완성작품 인증은 하루에 하나씩이에요. 고른 사진과 적은 것은 이 휴대폰에 보관해 두고 내일 이어서 올릴 수 있어요.</p></section>
   <div id="qIng" hidden><section class="wc" id="qBody"></section><section class="wc thin"><button type="button" class="rw" id="qAsk" onclick="klAskOpen()"></button></section></div>
   <div id="qFin" hidden><section class="wc" id="qTitle"><h3>작품 이름</h3></section>
    <section class="wc" id="qTech"><h3>쓴 기법</h3><div class="ch"></div><div class="tp"></div></section>
    <section class="wc" id="qTook"><h3>걸린 시간</h3><div class="tk">${TOOK_PICK.map(([k,l])=>`<button type="button" data-k="${k}" onclick="NX.took('${k}')">${l}</button>`).join('')}</div></section>
    <section class="wc" id="qKnow"><h3>뜨기 노하우</h3><textarea id="stKnow" rows="3" maxlength="500" placeholder="어려웠던 곳과 이렇게 하니 됐다는 방법을 적어 주세요"></textarea></section>
    <section class="wc" id="wYarnCard"><h3>쓴 실 <small>안 적어도 돼요</small></h3></section>
    <section class="wc thin" id="qMore"><button type="button" class="rw" aria-expanded="false" onclick="NX.more()"><span class="gx">더 적기<span class="s">바늘 · 게이지 · 완성 크기 · 도안 · 아쉬운 점</span></span>${wi('down')}</button><div id="qMoreB" hidden><p class="fl ed-hide">바늘</p><p class="fl">어떻게 뜬 작품인가요?</p><div id="hwBox"></div><p class="fl">아쉬운 점</p><textarea id="stReg" rows="2" maxlength="300" placeholder="다음에는 이렇게 해 볼래요"></textarea></div></section></div>`;
  B.prepend(keep.note); B.append(hold); hold.append(keep.f); $('#qTitle').append(keep.t, keep.ev); $('#wYarnCard').append(keep.y, keep.ya);
  keep.g.querySelectorAll('.cfl').forEach(e=>{ e.className='fl'; e.removeAttribute('style'); }); const nb=$('#qMoreB').firstElementChild; { const d=document.createElement('div'); d.className='ed-hide'; d.append(keep.n); nb.after(d, keep.g); }
  keep.f.setAttribute('onchange','NX.files(this)');
  const top=vC.querySelector('.top'); top.insertAdjacentHTML('beforeend','<button type="button" class="wlk" id="qPrev" onclick="certPreview()" hidden>미리보기</button>');
  B.insertAdjacentHTML('afterend','<div class="wfoot" id="qFoot"><p class="left"></p><button type="button" class="wbig" onclick="NX.post()">게시</button></div>');
  vC.addEventListener('input', e=>{ const i=e.target.id; if(i==='stKnow') wStory.knowhow=e.target.value; if(i==='stReg') wStory.regret=e.target.value; certCheck(); }); }
/* 아직 안 채운 것: [이름, 그 자리] */
function need(){ const o=[], ed=!!editWorkPost, ph=sPhotos.length; if(!ed && !Q.mode){ if(!ph && !sVideo) o.push(['사진','#qPh']); o.push(['어디까지 떴는지','#qMode']); return o; }
  if(!ed && Q.mode==='ing'){ if(!ph && !sVideo && !stx.value.trim()) o.push(['사진이나 글','#qPh']); if((!Q.log||Q.log==='new') && !$('#qName').value.trim()) o.push(['작품 이름','#qLog']); return o; }
  if(!ph) o.push(['사진','#qPh']); if(!$('#wTitle').value.trim()) o.push(['작품 이름','#qTitle']); if(!(wTechSel.size+wCustom.length)) o.push(['기법','#qTech']); else if(!ed && !sPhotos.some(p=>wShotTech.has(p.url))) o.push(['기법이 보이는 사진','#qTech']);
  if(!ed || (editWorkStatus && editWorkStatus!=='approved')){ if(!wStory.took) o.push(['걸린 시간','#qTook']); if((wStory.knowhow||'').trim().length<5) o.push(['노하우','#qKnow']); } return o; }
const blocked=()=>Q.mode==='fin' && Q.today && !editWorkPost;
function foot(){ const f=$('#qFoot'), b=f.querySelector('.wbig'), l=f.querySelector('.left'), n=need(), t=blocked(); l.textContent=n.length&&!t&&!Q.busy?'남은 것: '+n.map(x=>x[0]).join(' · '):''; l.hidden=!l.textContent; b.textContent=Q.busy?'올리는 중이에요':t?'보관해 두고 내일 올리기':editWorkPost?'저장':'게시'; b.classList.toggle('no', !!n.length && !t); b.disabled=Q.busy;
  $('#qPrev').hidden=Q.mode!=='fin' || t || !!editWorkPost; return n; }
certCheck=function(){ const b=$('#certPost'); if(!b) return; syncShot(); const n=foot(); if(!certCheck.busy) b.disabled=Q.mode!=='fin' && !editWorkPost || n.length>0 || blocked(); }; certCheck.busy=false;
/* 사진 */
function drawPh(){ const box=$('#qPh'); if(!box) return; const ps=sPhotos, n=ps.length+(sVideo?1:0);
  box.innerHTML=n?`<div class="ph">${sVideo?`<div${sVideo.purl?` style="background-image:url(${sVideo.purl})"`:''} role="img" aria-label="고른 영상"><em>영상 ${vidDur(sVideo.dur)}</em><button type="button" class="x" onclick="vidClear()" aria-label="영상 빼기"><i>${wi('x')}</i></button></div>`:''}${ps.map((p,i)=>`<div style="background-image:url(${p.url})" role="img" aria-label="고른 사진 ${i+1}">${i===0&&Q.mode==='fin'?'<em>대표</em>':''}<button type="button" class="x" onclick="NX.rm(${i})" aria-label="사진 빼기"><i>${wi('x')}</i></button></div>`).join('')}${n<4?`<button type="button" class="add" onclick="NX.pick()">${wi('photo')}사진 더하기</button>`:''}</div>`:`<button type="button" class="ph0" onclick="NX.pick()">${wi('photo')}사진 고르기</button>`; }
NXG.pick=()=>{ const f=$('#wFile'); f.accept=Q.mode==='fin'||editWorkPost?'image/*':'image/*,video/*'; f.click(); };
NXG.files=async inp=>{ const fs=[...inp.files]; if(!fs.length) return; const n0=sPhotos.length, free=4-n0-(sVideo?1:0); await pickMedia(fs); inp.value=''; if(fs.length>free) toast('사진은 4장까지 올릴 수 있어요'); };
NXG.rm=i=>{ const p=sPhotos[i]; if(p){ wShotTech.delete(p.url); if(Q.shot===p.url) Q.shot=null; } sPhotos.splice(i,1); renderPv('s'); };
const _rcp=renderCertPhotos; renderCertPhotos=function(){ renderMeetPhotos(); if(composeKind==='work' || qOn()){ drawPh(); drawTech(); } certCheck(); };
/* 기법: 한 번에 고르고, 코 모양이 보이는 사진 한 장을 지정한다(두 번째 사진을 미리 고름) */
function syncShot(){ if(editWorkPost) return; const urls=sPhotos.map(p=>p.url); if(!urls.includes(Q.shot)) Q.shot=urls[1]||null; wShotTech=new Map(); if(Q.mode==='fin' && Q.shot && (wTechSel.size||wCustom.length)) wShotTech.set(Q.shot, { techs:[...wTechSel], memo:'' }); }
function drawTech(){ const box=$('#qTech .ch'); if(!box) return; const ids=[...wTechSel], ver=[...(myProfile?.verified_skills||[])].reverse(); let n=0; ver.forEach(id=>{ if(n<6 && !ids.includes(id) && TECH.some(t=>t.id===id)){ ids.push(id); n++; } }); TECH.filter(t=>t.craft===wCraft && t.level<=2 && !t.hidden).forEach(t=>{ if(n<6 && !ids.includes(t.id)){ ids.push(t.id); n++; } });
  const nm=ids.map(techName), ct=id=>String(id)[0]==='K'?'대바늘':'코바늘';
  box.innerHTML=ids.map((id,i)=>`<button type="button" class="${wTechSel.has(id)?'on':''}" aria-pressed="${wTechSel.has(id)}" data-t="${esc(id)}" onclick="NX.tech(this.dataset.t)">${esc(nm[i])}${nm.filter(x=>x===nm[i]).length>1?' · '+ct(id):''}</button>`).join('')+wCustom.map((t,i)=>`<button type="button" class="on" aria-pressed="true" onclick="wCustom.splice(${i},1);renderCertTech()">${esc(t)}</button>`).join('')+`<button type="button" class="qmo" onclick="openTechSub()">기법 더 찾기</button>`;
  const tp=$('#qTech .tp'); syncShot(); tp.hidden=!!editWorkPost || !sPhotos.length; if(tp.hidden) return; const one=sPhotos.length<2;
  tp.innerHTML=`<div class="t"><b>기법이 보이는 사진</b><span class="s">${one?'가까이 찍은 사진을 한 장 더 넣어 주세요':'코 모양이 가장 잘 보이는 사진이에요'}</span></div><div class="im">${sPhotos.map((p,i)=>i?`<button type="button" class="${Q.shot===p.url?'on':''}" aria-pressed="${Q.shot===p.url}" aria-label="기법 사진으로 고르기 ${i+1}" style="background-image:url(${p.url})" onclick="NX.shot(${i})"></button>`:'').join('')}${one?`<button type="button" onclick="NX.pick()" aria-label="가까운 사진 더하기">${wi('photo')}</button>`:''}</div>`; }
NXG.shot=i=>{ Q.shot=sPhotos[i]?.url||null; drawTech(); certCheck(); };
NXG.tech=id=>{ if(wLocked.has(id)) return toast('이미 인증한 기법은 뺄 수 없어요'); wTechSel.has(id)?wTechSel.delete(id):wTechSel.add(id); drawTech(); certCheck(); };
const _rct=renderCertTech; renderCertTech=function(){ _rct(); drawTech(); certCheck(); };
/* 뜨던 작품 */
function drawLog(){ const box=$('#qLog'), act=klActive(), ing=Q.mode==='ing', fin=Q.mode==='fin'; if(!box) return; box.hidden=!!editWorkPost || !(ing || (fin && act.length && !blocked())); if(box.hidden) return;
  box.querySelector('h3').textContent=fin?'뜨던 작품인가요?':act.length?'어떤 작품인가요?':'무엇을 뜨고 있나요?';
  const tile=(id,ph,ic,t,s)=>`<button type="button" class="${Q.log===id?'on':''}" aria-pressed="${Q.log===id}" onclick="NX.log('${id}')"><i${ph?klBg(ph):''}>${ph?'':wi(ic)}</i><b>${t}</b><span>${s}</span></button>`;
  const lg=box.querySelector('.lg'); lg.hidden=!act.length; lg.innerHTML=act.map(k=>tile(k.id, k.last_photo, 'yarn', esc(k.title), `${klDay(k)}일째<br>기록 ${k.post_count||0}개`)).join('')+(fin?tile('none','','yarn','일기 없이','바로 인증해요'):tile('new','','plus','새 작품','이름만 적으면 돼요'));
  const nm=$('#qName'); nm.hidden=fin || (act.length>0 && Q.log!=='new'); nm.classList.toggle('mt', act.length>0); }
function drawFin(){ wStory.how ||= ''; $('#stKnow').value=wStory.knowhow||''; $('#stReg').value=wStory.regret||''; howDraw(); $('#qTook .tk').querySelectorAll('button').forEach(b=>{ const on=b.dataset.k===wStory.took; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); $('#qMoreB').hidden=!Q.more; $('#qMore .rw').setAttribute('aria-expanded', Q.more); }
function drawQ(){ const ed=!!editWorkPost, ing=Q.mode==='ing' && !ed, fin=Q.mode==='fin' || ed, t=blocked(); vC.querySelectorAll('#qMode [data-m]').forEach(b=>{ const on=b.dataset.m===Q.mode; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  $('#qIng').hidden=!ing; $('#qFin').hidden=!fin || t; $('#qToday').hidden=!t; drawLog(); drawPh(); drawTech(); drawFin(); klAskUi(); certCheck(); }
NXG.mode=m=>{ if(m===Q.mode) return; if(m==='fin' && sVideo){ vidClear(); toast('완성작품에는 사진을 넣어 주세요. 영상은 뜨는 중에만 올릴 수 있어요'); } Q.mode=m; composeKind=m==='fin'?'work':'post'; const act=klActive();
  if(m==='ing' && (!Q.log || Q.log==='none')) Q.log=act[0]?act[0].id:'new'; if(m==='fin'){ if(Q.log==='new') Q.log=null; if(Q.log && Q.log!=='none') useLog(Q.log); } drawQ(); };
function useLog(id){ wLog=null; _klCertPick(id); }
const _klCertPick=klCertPick; klCertUi=async function(){ if(editWorkPost) return; try{ await klMine(); }catch(e){} if(qOn()) drawQ(); };
klCertPick=function(id){ Q.log=id; useLog(id); drawQ(); };
NXG.log=id=>{ if(id==='new' && klActive().length>=3) return toast('뜨는 중인 작품은 세 개까지예요. 쉬는 작품은 일기에서 접어 두세요'); Q.log=id; if(Q.mode==='fin'){ if(id==='none') wLog=null; else useLog(id); } drawQ(); if(id==='new') $('#qName').focus(); };
NXG.took=k=>{ wStory.took=k; drawFin(); certCheck(); };
NXG.more=()=>{ Q.more=!Q.more; drawFin(); if(Q.more) $('#qMore').scrollIntoView({ block:'start', behavior:quiet()?'auto':'smooth' }); };
/* 작가에게 물어보기: 한 줄 */
const _klAskUi=klAskUi; klAskUi=function(){ _klAskUi(); const h=`${wi('at')}<span class="gx">${composeAsk?esc(composeAsk.nick)+' 작가님께 물어봐요':'작가에게 물어보기'}<span class="s">${composeAsk?'눌러서 바꾸기':'고르면 글에 @이름이 들어가요'}</span></span>${wi('go')}`; $('#qAsk').innerHTML=h; const a=$('#sAsk'); if(a) a.innerHTML=h; if(qOn()) certCheck(); };
/* 열기 */
const homeText=()=>{ if(stx.parentNode!==stxHome) stxHome.insertBefore(stx, stxNext && stxNext.parentNode===stxHome ? stxNext : null); };
const _openCert=openCert;
async function openDiary(mode, log, skip, edit){ if(!myProfile?.onboarded_at) return toast('프로필을 먼저 완성해 주세요');
  if(!skip){ const d=await cdLoad(); if(d){ qPend={ mode, log }; return cdAsk(d); } }
  if(sVideo) vidClear(); Q={ mode:mode||null, log:log||null, shot:null, more:false, today:false, busy:false }; qPend=null; const pre=wLogNext; if(pre){ Q.log=pre; wLogNext=null; }
  delete mentionMap.compose; composeAsk=null; composeLog=null; editPostId=null; stx.value=''; $('#qName').value=''; await _openCert(true, true); if(!qOn()) return;
  $('#v-cert .top h1').textContent='뜨개 일기'; composeKind=mode==='fin'?'work':'post'; $('#qBody').append(stx); stx.placeholder='오늘은 어디까지 떴나요? 안 적어도 올릴 수 있어요'; autoGrow(stx);
  drawQ(); if(edit) return; loadTech().then(()=>{ if(qOn()) drawTech(); });
  const my=Q; if(!myProfile.is_test) certToday().then(n=>{ if(Q===my && n>0){ Q.today=true; drawQ(); } });
  try{ await klMine(true); }catch(e){} if(Q!==my || !qOn()) return; if(Q.mode==='ing' && (!Q.log||Q.log==='new') && !log) Q.log=klActive()[0]?.id||'new'; if(Q.mode==='fin' && Q.log && Q.log!=='none') useLog(Q.log); drawQ(); }
openCert=function(skip, noCam){ return openDiary('fin', null, skip, noCam && skip); };
const _klOpenPick=klOpenPick; klOpenPick=function(w){ if(w && w!=='new') return _klOpenPick(w); return openDiary(null); };
const _openCompose=openCompose; openCompose=async function(kind, mid){ if((kind||'post')==='post' && composeLogNext){ const l=composeLogNext; composeLogNext=null; return openDiary('ing', l); } if(kind==='work') return openCert(); homeText(); return _openCompose(kind, mid); };
const _editWorkOpen=editWorkOpen; editWorkOpen=async function(p, focus){ await _editWorkOpen(p, focus); if(qOn() && editWorkPost){ $('#v-cert .top h1').textContent='완성작품 고치기'; drawQ(); } };
const _cprev=certPreview; certPreview=function(){ const pc=postCard; postCard=p=>homePost(p); try{ _cprev(); }finally{ postCard=pc; } const g=$('#cpvBody .pgroup'); if(g) g.classList.add('dopen'); };
/* 게시 */
certNext=function(){ closeSub(); };
const _submitCert=submitCert; let posting=false;
submitCert=async function(){ const n=need(); if(n.length) return missing(n); Q.busy=posting=true; foot(); try{ await howTitleSync(); await _submitCert(); }finally{ Q.busy=posting=false; foot(); } };
const _goMy=goMy; goMy=function(pg, tab){ if(posting && !myProfile?.is_test){ commFilter='all'; [...$('#commTabs').children].forEach(x=>x.classList.toggle('on', x.dataset.f==='all')); return go('comm'); } return _goMy(pg, tab); };
function missing(n){ toast('남은 것: '+n.map(x=>x[0]).join(' · ')); $(n[0][1])?.scrollIntoView({ block:'center', behavior:quiet()?'auto':'smooth' }); }
NXG.post=async()=>{ if(Q.busy) return; if(blocked()){ const ok=await cdSave(); if(!ok && cdHas()) return toast('보관하지 못했어요'); toast('이 휴대폰에 보관했어요'); return cdGo(); }
  const n=need(); if(n.length) return missing(n); if(Q.mode==='fin' || editWorkPost) return submitCert();
  Q.busy=certCheck.busy=true; foot();
  try{ await loadBanned(); if(hasBanned(stx.value) || (Q.log==='new' && hasBanned($('#qName').value))) throw new Error('커뮤니티 가이드라인에 맞지 않는 표현이 있어요');
    if(!Q.log || Q.log==='new'){ const t=$('#qName').value.trim(), { data, error }=await sb.rpc('knit_log_start', { p_title:t }); if(error) throw new Error(error.message.replace(/^.*?: /,'')); Q.log=data; if(myProfile) myProfile.now_making=t; await klMine(true); }   // 올리다 실패해도 다시 누르면 같은 일기에 이어진다
    composeKind='post'; composeLog=Q.log; await submitCompose(); if(!qOn()){ cdClear(); homeText(); }
  }catch(e){ toast(e.message); } Q.busy=certCheck.busy=false; if(qOn()) drawQ(); };
/* 쓰다 만 것 보관: 뜨는 중도 함께(영상은 보관하지 않는다) */
cdHas=function(){ return qOn() && !editWorkPost && !Q.busy && (sPhotos.length>0 || !!($('#wTitle').value.trim() || $('#qName').value.trim() || stx.value.trim())); };
cdSave=async function(){ if(!cdHas()) return false; const nx={ mode:Q.mode, log:Q.log, shot:sPhotos.findIndex(p=>p.url===Q.shot), name:$('#qName').value, body:stx.value, title:$('#wTitle').value, ask:composeAsk, men:mentionMap.compose||null };
  const d={ at:Date.now(), nx, log:wLog, story:wStory, title:nx.title||nx.name||(KLOGS[Q.log]||{}).title||nx.body.slice(0,20)||'뜨개 일기', note:'', item:$('#wItem').value, itemManual:wItemManual, craft:wCraft, techs:[...wTechSel], custom:wCustom.slice(), yarns:JSON.parse(JSON.stringify(wYarns)), needles:JSON.parse(JSON.stringify(wNeedles)), gauge:$('#wGauge').value||'', size:$('#wSize').value||'', photos:sPhotos.filter(p=>p.blob).map(p=>({ blob:p.blob, tech:wShotTech.get(p.url)||null })) };
  try{ await cdOp('readwrite', st=>st.put(d, cdKey())); return true; }catch(e){ return false; } };
cdCloseAsk=function(){ openSheet(`<b>나중에 이어서 쓸까요?</b><p class="muted">고른 사진과 적은 글을 이 휴대폰에 보관해 둘게요.${sVideo?' 영상은 보관하지 못해요.':''}</p><button type="button" class="btn" onclick="cdSave().then(ok=>{ toast(ok?'이 휴대폰에 보관했어요':'보관하지 못했어요'); if(ok) cdGo(); })">보관하고 닫기</button><button type="button" class="btn o" onclick="closeSheet()">계속 쓰기</button><button type="button" class="wdel" onclick="cdClear().then(cdGo)">지우고 닫기</button>`, 'c'); };
const _cdAsk=cdAsk; cdAsk=function(d){ _cdAsk(d); const b=$('#sheet>b'); if(b) b.textContent='쓰던 뜨개 일기가 있어요'; const nw=$('#sheet .btn.o'); if(nw) nw.setAttribute('onclick','NX.fresh()'); };
NXG.fresh=()=>{ const p=qPend||{}; closeSheet(); cdClear().then(()=>openDiary(p.mode, p.log, true)); };
const _cdResume=cdResume; cdResume=async function(){ const d=cdDraft, x=d&&d.nx; wLogNext=null; const p=qPend; await _cdResume(); if(!d || !qOn()) return; if(x){ $('#wTitle').value=x.title||''; $('#qName').value=x.name||''; stx.value=x.body||''; autoGrow(stx); composeAsk=x.ask||null; if(x.men) mentionMap.compose=x.men; Q.mode=x.mode; Q.log=x.log; Q.shot=sPhotos[x.shot]?.url||null; } else Q.shot=(sPhotos.find(q=>wShotTech.has(q.url))||{}).url||null;
  if(p && p.mode) Q.mode=p.mode; if(p && p.log) Q.log=p.log; composeKind=Q.mode==='fin'?'work':'post'; try{ await klMine(true); }catch(e){} if(Q.log && Q.log!=='new' && Q.log!=='none' && !klActive().some(k=>k.id===Q.log)) Q.log=null; wLog=Q.mode==='fin' && Q.log && Q.log!=='none'?Q.log:null; if(!myProfile.is_test) Q.today=(await certToday())>0; if(qOn()) drawQ(); };
/* 이야기(글) */
{ const v=$('#v-compose'), b=v.querySelector('.body'), t=v.querySelector('.tools'), ft=document.createElement('div'); ft.className='wfoot'; const ib=t.querySelector('.ib'); ib.className='rw'; ib.innerHTML=`${wi('photo')}<span class="gx">사진 · 영상 넣기</span>${wi('go')}`; $('#sPost').className='wbig'; ft.append($('#sPost')); b.after(ft); const a=$('#sAsk'); a.className='rw'; const c=document.createElement('section'); c.className='wc thin'; c.id='sAskC'; c.append(a); b.append(c); b.querySelector('.row2').classList.add('wc'); t.classList.add('wc','thin'); }
const _sck=setComposeKind; setComposeKind=function(k){ _sck(k); if(k==='work'||k==='meetup') return; if(k==='post'){ $('#composeTitle').textContent='이야기'; stx.placeholder='이웃에게 들려줄 소식이나 궁금한 것을 적어 주세요'; $('#sHint').textContent=''; } $('#sAskC').hidden=k!=='post'; $('#v-compose .tools .gx').textContent=k==='post'?'사진 · 영상 넣기':'사진 넣기'; };
})();
