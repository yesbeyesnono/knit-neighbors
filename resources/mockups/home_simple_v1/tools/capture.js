// 지금 앱(docs/index.html)을 예시 자료로 띄워 홈의 탭 여섯 개를 그대로 떠낸다(서버에 연결하지 않음).
// node capture.js <docs 폴더> <예시 사진 폴더> <나올 파일.json> [글꼴 폴더]
const { chromium } = require('playwright'), fs=require('fs'), path=require('path');
const [,, DOCS, PH, OUT, FONT]=process.argv;
const FIX=()=>{
  const NOW=Date.now(), ago=m=>new Date(NOW-m*6e4).toISOString(), at=(d,h,mi)=>new Date(2027,0,d,h,mi).toISOString(), ph=k=>'/ph/'+k+'.jpg';
  const A={ a:['포근한코','예시동',0,3,7], b:['실타래','나무동',4,2,12], c:['겨울목도리','예시동',2,0,3], d:['단추상자','햇살동',3,4,9], e:['보리차한잔','예시동',2,1,2], f:['오후세시','햇살동',0,2,1] };
  const U={}; for(const k in A){ const [n,g,c,t,l]=A[k]; U[k]={ id:k, nickname:n, dong_name:g, level_crochet:c, level_knit:t, act_level:l, avatar_url:null }; } U.d.supporter_badge='1기 서포터즈';
  const face={a:['F0DCC8','B5605A'],c:['C9D8E6','47688A'],d:['EADFCB','9B7450']}; for(const k in face){ const [bg,fg]=face[k]; U[k].avatar_url='data:image/svg+xml,'+encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 36 36'><rect width='36' height='36' fill='#${bg}'/>${k==='a'?`<rect x='9' y='13' width='14' height='13' rx='3' fill='#${fg}'/><path d='M23 16h2.5a3 3 0 0 1 0 6H23' fill='none' stroke='#${fg}' stroke-width='2.2'/><path d='M9 18h14' stroke='#F6E9DC' stroke-width='2' stroke-dasharray='2 2'/>`:k==='c'?`<circle cx='18' cy='9' r='3' fill='#fff'/><path d='M9 22a9 10 0 0 1 18 0z' fill='#${fg}'/><rect x='7.5' y='21' width='21' height='5.5' rx='2.7' fill='#fff'/>`:`<circle cx='18' cy='18' r='10' fill='#${fg}'/><g fill='#EADFCB'><circle cx='15' cy='15' r='1.7'/><circle cx='21' cy='15' r='1.7'/><circle cx='15' cy='21' r='1.7'/><circle cx='21' cy='21' r='1.7'/></g>`}</svg>`); }
  let n=0; const P=(au,m,body,x)=>({ id:'p'+(++n), author_id:au, author:U[au], created_at:ago(m), body, photos:[], like_count:0, reply_count:0, repost_count:0, mentions:[], ...x });
  const W=(title,x)=>({ title, techniques:[], custom_techniques:[], yarns:[], needles:[], review_status:'approved', ...x });
  const M=(id,x)=>({ id, room_id:'r'+id, is_public:true, kind:'free', craft:'both', duration_min:120, repeat:'once', ...x });
  const p={
   knit: P('a',42,'드디어 첫 스웨터 몸판을 다 떴어요. 소매는 주말에 시작하려고요. 톱다운은 처음인데 생각보다 재미있네요', { photos:[ph('sweater'),ph('cable')], like_count:24, reply_count:6, repost_count:1 }),
   meet: P('b',95,'토요일 오후에 같이 뜨실 분 계신가요? 카페에서 두 시간쯤 떠요. 처음 오시는 분도 편하게 오세요', { like_count:9, reply_count:3, meetup:M('m1',{ title:'토요일 오후 함께 뜨기', place_name:'예시 카페 2층', starts_at:at(9,14,0), participant_count:3, capacity:6, bring:'뜨던 것, 바늘' }) }),
   work: P('c',180,'아이 장갑 완성했어요. 배색이 어려워서 두 번 풀었는데 끝내고 나니 뿌듯해요', { photos:[ph('mitten')], like_count:31, reply_count:8, repost_count:2, work_id:'w1', work:W('눈꽃 배색 벙어리장갑',{ yarn_info:'예시 메리노 DK · 4mm', techniques:['배색뜨기','코 줄이기','고무뜨기'], yarns:[{name:'예시 메리노 DK',color:'버건디',color_hex:['#963a43'],amount:2,unit:'볼',ball_g:50,ball_m:120}], needles:[{type:'대바늘',size:'4mm'}], took:'KEY', knowhow:'배색실은 너무 당기지 말고 세 코마다 한 번씩 뒤에서 감아 주면 울지 않아요' }) }),
   q: P('e',260,'코바늘 가방 바닥이 자꾸 말려요. 바늘을 한 치수 크게 바꾸면 나아질까요? #코바늘 #질문', { like_count:4, reply_count:11 }),
   yarn: P('d',400,'새해 첫 실이에요. 이번 달은 새로 사지 않고 있는 실로만 뜨기로 했어요 #실정리', { photos:[ph('yarn')], like_count:18, reply_count:5 }),
   diary: P('a',1500,'뒤꿈치까지 왔어요. 오늘은 여기까지!', { photos:[ph('socks')], like_count:12, reply_count:2, log_id:'k1', klog:{ id:'k1', title:'줄무늬 양말', last_photo:ph('socks'), post_count:4, started_at:ago(8*1440) } }),
   m2: P('d',700,'겨울 소품 배우기 모임을 열어요. 모자 하나를 같이 완성해 봐요', { like_count:7, reply_count:2, photos:[ph('beanie')], meetup:M('m2',{ kind:'workshop', craft:'knit', technique_ids:['원통뜨기','코 줄이기'], title:'비니 모자 함께 완성하기', place_name:'예시 공방', starts_at:at(12,10,30), participant_count:4, capacity:4, fee:'1만원', duration_min:150, level_min:1, level_max:3 }) }),
   m3: P('f',2600,'수요일마다 저녁에 모여서 떠요', { like_count:5, reply_count:1, meetup:M('m3',{ title:'수요일 저녁 뜨개', place_name:'나무동 작은 도서관', starts_at:at(6,19,30), participant_count:5, repeat:'weekly' }) }),
   w2: P('b',900,'조카 선물로 곰 인형을 떴어요. 목도리는 떼었다 붙일 수 있어요', { photos:[ph('bear')], like_count:42, reply_count:9, work_id:'w2', work:W('목도리 두른 곰',{ yarn_info:'예시 코튼 · 모사용 5호', techniques:['짧은뜨기','원형뜨기'], took:'KEY', knowhow:'솜은 조금씩 여러 번 나누어 넣어야 울퉁불퉁하지 않아요' }) }),
   w3: P('d',2000,'그래니 스퀘어 열여섯 장을 이어서 가방으로', { photos:[ph('bag')], like_count:27, reply_count:4, work_id:'w3', work:W('그래니 스퀘어 가방',{ yarn_info:'집에 있던 실', techniques:['그래니 스퀘어'] }) }),
   d1: P('c',30,'오늘 예시동 카페에 뜨개 하시는 분이 두 분이나 계셨어요. 인사할 걸 그랬어요', { like_count:13, reply_count:4 }),
   lace: P('a',18,'레이스 조끼 완성했어요', { id:'lace', photos:[ph('lace'),ph('cable')], like_count:38, reply_count:7 }),
   night: P('e',150,'', { id:'night', photos:[ph('night')], like_count:15, reply_count:1 }),
   shawl: P('f',21600,'가로로 긴 숄이에요. 끝단에 술을 달지 그대로 둘지 고민 중이에요', { id:'shawl', photos:[ph('shawl')], like_count:21, reply_count:6 }),
   long: P('d',8700,'두 달 걸린 톱다운 스웨터예요. 목둘레를 세 번 다시 떴고, 소매는 왼쪽이 조금 길어서 한 단 풀었어요. 실은 집에 있던 것이고 바늘은 4mm로 시작해 고무단만 3.5mm로 바꿨어요. 다음에는 품을 조금 줄여 보려고요. 뜨다가 막힐 때 댓글로 알려 주신 분들 고맙습니다 #질문', { id:'long', photos:[ph('sweater'),ph('cable'),ph('yarn')], like_count:52, reply_count:14 }),
   f1: P('b',70,'목도리 무늬 바꿨어요. 두 코 고무뜨기로 가려고요', { photos:[ph('scarf')], like_count:8, reply_count:2 })
  };
  Object.assign(p,{   /* 모임 글만 모아 보기 */
   mo: P('b',95,'토요일 오후에 같이 뜨실 분 계신가요? 카페에서 두 시간쯤 떠요. 처음 오시는 분도 편하게 오세요', { photos:[ph('cafe'),ph('socks'),ph('beanie')], like_count:9, reply_count:3, meetup:M('m5',{ title:'토요일 오후 함께 뜨기', place_name:'예시 카페 2층', starts_at:at(9,14,0), participant_count:3, capacity:6, bring:'뜨던 것, 바늘' }) }),
   mz: P('f',12000,'연말 모임에 와 주셔서 고마웠어요', { photos:[ph('shelf')], like_count:18, reply_count:6, meetup:M('m6',{ title:'연말 함께 뜨기', place_name:'예시 뜨개방', starts_at:at(-5,14,0), participant_count:5, capacity:8 }) }),
  });
  const reps=[ ['c',30,'저도 뒤늦게 한 치수 올렸더니 훨씬 나아졌어요',3], ['d',25,'기둥코를 세지 않고 떴을 때 그랬어요. 한 번 세어 보세요',2] ].map(([au,m,b,l],i)=>({ id:'c'+i, parent_id:p.q.id, author_id:au, author:U[au], created_at:ago(m), body:b, like_count:l, mentions:[] }));
  return { U, p, reps, tabs:{ rank:[p.knit,p.meet,p.work,p.q,p.yarn], all:[p.d1,p.knit,p.meet,p.q,p.yarn,p.diary], meet:[p.m3,p.meet,p.m2], work:[p.work,p.w2,p.w3], dong:[p.d1,p.knit,p.q], friends:[p.f1,p.diary,p.w2], pic:[p.lace,p.work,p.night,p.shawl,p.d1,p.m2,p.long,p.diary,p.q], mpic:[p.work,p.mo,p.lace,p.m2,p.mz,p.meet], mix:[p.d1,p.meet,p.work,p.yarn,p.m2,p.q] } };
};
(async()=>{
  const b=await chromium.launch(), ctx=await b.newContext({ viewport:{width:390,height:844}, timezoneId:'Asia/Seoul', locale:'ko-KR' });
  await ctx.clock.install({ time:new Date('2027-01-04T19:10:00+09:00') });
  const pg=await ctx.newPage(); pg.on('pageerror',e=>console.log('ERR',e.message));
  await pg.route('**/*', r=>{ const u=new URL(r.request().url()); if(u.host!=='app.local'){ if(/supabase-js/.test(u.href)) return r.fulfill({contentType:'text/javascript',body:`window.supabase={createClient(){const q=()=>new Proxy(function(){},{get:(t,k)=>k==='then'?(f=>Promise.resolve({data:null,error:null}).then(f)):k===Symbol.toPrimitive?()=>'' :q(),apply:()=>q()});return q()}}`}); if(/leaflet/.test(u.href)) return r.fulfill({contentType:'text/javascript',body:'window.L=undefined'}); return r.abort(); }
    let f=u.pathname.startsWith('/ph/')?path.join(PH,u.pathname.slice(4)):path.join(DOCS,decodeURIComponent(u.pathname)); if(!fs.existsSync(f)) return r.fulfill({status:404,body:''}); let body=fs.readFileSync(f);
    if(u.pathname==='/index.html') body=body.toString().replace('TOWN = FULL || WEB_PRO || (TOWN_PUBLIC && isNative)','TOWN = true');   // 휴대폰 앱의 아래 메뉴 모습
    return r.fulfill({ body, contentType:({'.html':'text/html; charset=utf-8','.js':'text/javascript','.jpg':'image/jpeg','.svg':'image/svg+xml','.css':'text/css'})[path.extname(f)]||'application/octet-stream' }); });
  await pg.goto('http://app.local/index.html'); await pg.waitForTimeout(600);
  await pg.addScriptTag({ content:'var FX=('+FIX+')();' });
  const out=await pg.evaluate(async()=>{ const res={};
    me={id:'me'}; myProfile={ id:'me', nickname:'나', dong_name:'예시동', dong_code:'1', onboarded_at:'x', rec_want_at:'x', level_crochet:2, level_knit:2 };
    const took=Object.keys(TOOK)[2]; Object.values(FX.p).forEach(x=>{ if(x.work&&x.work.took) x.work.took=took; }); TECH=[];
    MEET_PEOPLE.m1={ n:3, rows:[FX.U.b,FX.U.a,FX.U.e] }; MEET_PEOPLE.m2={ n:4, rows:[FX.U.d,FX.U.c,FX.U.f] }; MEET_PEOPLE.m3={ n:5, rows:[FX.U.f,FX.U.a,FX.U.b] }; myRoomIds.add('rm3');
    likedSet.add(FX.p.knit.id); likedSet.add(FX.p.w2.id); feedNear={km:3};
    show('comm'); try{ if(typeof myTopDraw==='function') myTopDraw(); }catch(e){}
    tsScan();
    const tags=$('#tagRow'); const setTags=()=>{ tags.hidden=false; tags.innerHTML=[['함뜨',18],['질문',14],['코바늘',11],['실정리',9],['양말',6]].map(([t,n])=>`<button class="tagchip">#${t}<i>${n}</i></button>`).join(''); };
    const fr=$('#frRec'), fn=$('#fnStrip');
    for(const t of Object.keys(FX.tabs)){ const f=['mix','pic','mpic'].includes(t)?'rank':t; commFilter=f; feedRows=FX.tabs[t]; expandedReplies.clear(); [...$('#commTabs').children].forEach(x=>x.classList.toggle('on',x.dataset.f===f)); fr.hidden=fn.hidden=true;
      if(t==='mix'){ FX.p.q.replies=FX.reps; FX.p.q.reply_count=2; expandedReplies.add(FX.p.q.id); }
      hnStrip(t==='mix'?[]:[{ id:'x', title:'새해 첫 모임 이야기를 들려주세요', body:'다녀온 모임 사진을 올리면 이웃이 함께 볼 수 있어요', link:{type:'x'} }]); setTags(); if(t==='mix') tags.hidden=true;
      if(['meet','work'].includes(f)) $('#feed').innerHTML=feedRows.map(p=>postGroup(p)).join(''); else renderFeed();
      if(f==='friends'){ frRec={ p:FX.U.e, near:'예시동', state:'none', photos:['/ph/scarf.jpg','/ph/yarn.jpg','/ph/bag.jpg'], reasons:[{t:'같은 동네에 살아요',want:1},{t:'둘 다 코바늘 2단계예요'},{t:'요즘 두 분 모두 가방을 뜨고 있어요'}] }; frRecAt=frDay(); await loadFriendRec();
        const rows=[{shop:{name:'예시 뜨개방'},shop_id:1,title:'겨울 실이 새로 들어왔어요',photos:['/ph/shelf.jpg'],m:300},{author:{nickname:'단추상자'},author_id:'d',title:'모자 도안 고친 곳 안내',photos:['/ph/beanie.jpg'],m:2900},{shop:{name:'예시 공방'},shop_id:2,title:'1월 쉬는 날 안내',photos:['/ph/cafe.jpg'],m:4500}].map(x=>({...x,created_at:new Date(Date.now()-x.m*6e4).toISOString()}));
        const sf=sb.from; const chain=d=>new Proxy(function(){},{get:(o,k)=>k==='then'?(f=>Promise.resolve({data:d,error:null}).then(f)):()=>chain(d)}); const keep=window.__q=chain;
        const old=loadFollowNews.toString().replace(/sb\.from\('([a-z_]+)'\)/g,(m,x)=>x==='shop_posts'?'__q(__rows)':`__q([{shop_id:1,author_id:'d'}])`).replace('async function loadFollowNews','async function __lfn'); window.__rows=rows; (0,eval)(old+';window.__lfn=__lfn'); await window.__lfn(); }
      frDot(); res[t]={ comm:$('#v-comm').innerHTML };
    }
    res.nav=$('#nav').innerHTML; res.myTop=$('#myTop').innerHTML; res.body=document.body.className; res.myTopHidden=$('#myTop').hidden;
    // 쓰인 모양값만 모은다
    const box=document.createElement('div'); box.innerHTML=`<div id="app"><section class="view on" id="v-comm"></section><div id="myTop"></div><nav id="nav"></nav></div>`; document.body.replaceChildren(...box.childNodes); 
    $('#myTop').innerHTML=res.myTop; $('#nav').innerHTML=res.nav; const v=$('#v-comm'); const hit=new Set(), rules=[]; let id=0;
    const walk=(list,o)=>{ for(const r of list){ if(r.type===1) o.push(r); else if(r.type===4&&!/print|not all/.test(r.media.mediaText)) { const s=[]; walk(r.cssRules,s); o.push({m:r.media.mediaText,s}); } } };
    for(const s of document.styleSheets){ if(s.ownerNode.media&&s.ownerNode.media==='not all') continue; try{ walk(s.cssRules,rules); }catch(e){} }
    const strip=s=>s.replace(/::?(before|after|placeholder|-webkit-[a-z-]+|focus(-visible|-within)?|hover|active|disabled|checked)/g,'')||'*';
    const test=()=>{ const go=a=>a.forEach(r=>{ if(r.s) return go(r.s); if(hit.has(r)) return; const ok=r.selectorText.split(/,(?![^(]*\))/).some(x=>{ x=strip(x.trim()); if(/^(:root|html|body)$/.test(x)) return true; try{ return !!document.querySelector(x); }catch(e){ return false; } }); if(ok) hit.add(r); }); go(rules); };
    for(const st of ['','hup hfix']){ for(const t of Object.keys(FX.tabs)){ v.className='view on '+st; document.body.classList.toggle('hup',!!st); v.innerHTML=res[t].comm; document.querySelectorAll('.wcard').forEach(c=>c.classList.add('open')); test(); } }
    const ser=a=>a.map(r=>r.s?(x=>x?`@media ${r.m}{${x}}`:'')(ser(r.s)):hit.has(r)?r.cssText:'').filter(Boolean).join('\n'); res.css=ser(rules);
    return res; });
  if(process.env.REAL){ await pg.evaluate(o=>{ document.body.className=o.body; document.querySelector('#v-comm').className='view on'; document.querySelector('#v-comm').innerHTML=o.rank.comm; document.querySelector('#nav').style.display='flex'; },out); await pg.waitForTimeout(400); await pg.screenshot({path:process.env.REAL}); }   // 떠낸 '지금' 화면이 실제 앱과 같은지 대조용
  fs.writeFileSync(OUT,JSON.stringify(out)); console.log(out.body, out.myTopHidden, out.css.length, Object.keys(out)); await b.close();
})();
