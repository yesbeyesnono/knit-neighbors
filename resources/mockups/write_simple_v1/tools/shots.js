// 새 시안을 처음부터 게시까지 자동으로 누르며 횟수를 세고 찍는다. 지금 화면(now.js 결과)도 함께 줄여 img/ 에 넣는다.
// 실행: NODE_PATH=$(npm root -g) node shots.js <지금 화면 폴더> <글꼴 폴더> [임시 폴더]
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),http=require('http');
const ROOT=path.resolve(__dirname,'..'),[NOW,FONT,TMP]=process.argv.slice(2),out=TMP||'/tmp/ws';fs.mkdirSync(out,{recursive:true});
const T={html:'text/html;charset=utf-8',css:'text/css',js:'text/javascript',jpg:'image/jpeg',webp:'image/webp',woff2:'font/woff2'};
const srv=http.createServer((q,r)=>{const u=decodeURI(q.url.split('?')[0]);const f=u.startsWith('/_f/')?path.join(FONT,u.slice(4)):path.join(ROOT,u);if(!fs.existsSync(f)){r.writeHead(404);return r.end();}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r);});
const bad=[],cnt={};
(async()=>{ await new Promise(r=>srv.listen(0,r)); const B=`http://localhost:${srv.address().port}/index.html`; const br=await chromium.launch();
 const css=fs.readdirSync(FONT).includes('index.css')?'/_f/index.css':null;
 async function flow(w,name,opt,run){ const c=await br.newContext({viewport:{width:w,height:844},deviceScaleFactor:2}),p=await c.newPage(); p.on('pageerror',e=>bad.push(name+w+' '+e.message)); p.on('response',r=>r.status()>=400&&!/counts|favicon/.test(r.url())&&bad.push(r.url()));
  await p.goto(B+'?shot'); if(css){await p.addStyleTag({url:css});await p.addStyleTag({content:'body,#app{font-family:"Noto Sans KR Variable"!important}'});}
  await p.evaluate(o=>{Object.assign(MOCK.st,o);MOCK.render(false);},opt); await p.evaluate(()=>document.fonts.ready);
  let n=0; const tap=async s=>{ await p.locator('#app').locator(s).first().click(); n++; };
  const a=(k,v)=>tap(`[data-a="${k}"]${v!==undefined?`[data-v="${v}"]`:''}`);
  const type=async(s,t,auto)=>{ if(!auto) await tap(s); await p.locator(s).fill(t); };
  const pick=async(...ks)=>{ for(const k of ks) await a('pp',k); await a('padd'); };
  let i=0; const shot=async()=>{ await p.waitForTimeout(60); i++;
   const e=await p.evaluate(()=>{ const r=[],app=document.querySelector('#app'),W=app.clientWidth; for(const x of app.querySelectorAll('*')){ if(x.closest('.kbd,.os,svg')) continue; const b=x.getBoundingClientRect(); if(!b.width) continue; const s=getComputedStyle(x);
     if(b.right>W+1&&!x.closest('.lg,.ph')) r.push('넘침 '+x.className+' '+Math.round(b.right)); if([...x.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&!['24px','20px','17px','15px','13px'].includes(s.fontSize)) r.push('글자 '+s.fontSize+' '+x.textContent.slice(0,12));
     if(x.tagName==='BUTTON'&&b.height<43.5) r.push('낮음 '+Math.round(b.height)+' '+x.textContent.slice(0,12)); if(x.tagName==='BUTTON'&&x.scrollWidth>x.clientWidth+1) r.push('버튼 글 넘침 '+x.textContent.slice(0,14)); } return [...new Set(r)]; }); e.forEach(x=>bad.push(`${name}_${w}_${i} ${x}`));
   await p.screenshot({path:`${out}/new_${name}_${w}_${i}.png`}); };
  const top=async(sel,k=8)=>{ await p.evaluate(([s,k])=>{const b=document.querySelector('#body_'),e=document.querySelector(s);b.scrollTop=e.offsetTop-b.offsetTop-k;},[sel,k]); };
  const blur=()=>p.evaluate(()=>document.activeElement.blur());
  await run({p,tap,a,type,pick,shot,top,blur}); const t=await p.evaluate(()=>MOCK.st.tapDone); if(t!==null){ cnt[name]=n; if(t!==n) bad.push(`${name} 횟수가 다름 ${t}/${n}`); } await c.close(); }
 const techs=async x=>{ await x.a('tech','꽈배기'); };
 const jobs=[]; for(const w of [390,360]){ const f=(...a)=>jobs.push(flow(w,...a));
  f('menu',{},async x=>{await x.a('plus');await x.shot();}); f('menupro',{who:'pro'},async x=>{await x.a('plus');await x.shot();}); f('menu0',{who:'new'},async x=>{await x.a('plus');await x.shot();});
  f('ing',{},async x=>{ await x.a('plus');await x.a('diary');await x.a('pp','socks');await x.shot();await x.a('padd');await x.shot();await x.a('mode','ing');await x.shot(); await x.p.locator('#body').fill('뒤꿈치까지 떴어요');await x.p.locator('#body').focus();await x.shot();await x.blur();await x.a('post'); });
  f('ing0',{who:'new'},async x=>{ await x.a('plus');await x.a('diary');await x.pick('beanie');await x.a('mode','ing');await x.type('#name','고무단 비니');await x.shot();await x.a('post'); });
  f('fin',{},async x=>{ await x.a('plus');await x.a('diary');await x.pick('sweater','cable');await x.a('mode','fin');await x.shot();await x.a('log','k2');await x.shot();await x.a('tech','꽈배기');await x.top('#cTech');await x.shot();await x.type('#know','꽈배기 바늘 대신 줄바늘 끝으로 옮기니 훨씬 편했어요');await x.shot();await x.blur();
    await x.p.evaluate(()=>{MOCK.st.d.yarns=[{...MOCK.YARNS[0],n:7,u:'볼'}];MOCK.render();});await x.top('#cKnow');await x.shot();
    await x.p.evaluate(()=>{const d=MOCK.st.d;d.more=true;d.needle=['4.0mm'];d.gauge='20코 26단';d.size='가슴둘레 104cm';d.how='도안';MOCK.render();});await x.top('#cMore');await x.shot();
    await x.a('post');await x.p.evaluate(()=>{MOCK.st.open=MOCK.st.posts[0].id;MOCK.render();document.querySelector('#body_').scrollTop=150});await x.shot(); });
  f('fin0',{who:'new'},async x=>{ await x.a('plus');await x.a('diary');await x.pick('mitten','mittenclose');await x.a('mode','fin');await x.shot();await x.type('#title','눈꽃 벙어리장갑');await x.shot();await x.blur();await x.a('tech','배색뜨기');await x.a('took','2w');await x.type('#know','뒤로 가는 실을 느슨하게 두면 울지 않아요');await x.blur();await x.top('#cTech');await x.shot();await x.a('post');
    const t=await x.p.evaluate(()=>MOCK.st.tapDone);await x.p.evaluate(()=>{const s=MOCK.st;s.today=true;MOCK.start('diary');s.toast='';s.d.photos=['bag'];MOCK.setMode('fin');MOCK.render(false);});await x.shot();await x.p.evaluate(t=>MOCK.st.tapDone=t,t); });
  f('story',{},async x=>{ await x.a('plus');await x.a('story');await x.shot();await x.type('#body','비 오는 날에는 뜨개가 최고네요. 다들 무엇을 뜨고 계세요?',true);await x.a('pick');await x.pick('yarn');await x.shot();await x.a('post'); });
 } await Promise.all(jobs);
 const now=JSON.parse(fs.readFileSync(NOW+'/counts.json')); console.log('지금',JSON.stringify(now)); console.log('새',JSON.stringify(cnt)); console.log(bad.length?[...new Set(bad)].join('\n'):'걸린 것 없음');
 fs.writeFileSync(out+'/new.json',JSON.stringify(cnt)); await br.close(); srv.close(); })();
