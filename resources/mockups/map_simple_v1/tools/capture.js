// 실제 앱(docs/index.html)의 지도 화면을 서버 없이 띄워 제목·아래 메뉴 조각을 떠내고, 버튼 크기를 잰다(대조용).
// node capture.js <docs 폴더> <글꼴 폴더 @fontsource-variable/noto-sans-kr> <나올 cap.json> [대조 그림.png]
const { chromium }=require('playwright'), fs=require('fs'), path=require('path'); const [,,DOCS,FONT,OUT,PNG]=process.argv;
const css=fs.readFileSync(FONT+'/index.css','utf8').replace(/Noto Sans KR Variable/g,'Noto Sans KR').replace(/url\(\.\/files/g,'url(http://app.local/files');
(async()=>{ const b=await chromium.launch(), out={};
 for(const w of [390,360]){ const ctx=await b.newContext({viewport:{width:w,height:w===390?844:780},locale:'ko-KR',deviceScaleFactor:2}), pg=await ctx.newPage(); pg.on('pageerror',e=>console.log('ERR',e.message));
  await pg.route('**/*',r=>{ const u=new URL(r.request().url()); if(u.host!=='app.local'){ if(/supabase-js/.test(u.href)) return r.fulfill({contentType:'text/javascript',body:`window.supabase={createClient(){const q=()=>new Proxy(function(){},{get:(t,k)=>k==='then'?(f=>Promise.resolve({data:null,error:null}).then(f)):k===Symbol.toPrimitive?()=>'':q(),apply:()=>q()});return q()}}`}); return r.abort(); }
   if(u.pathname.startsWith('/files/')) return r.fulfill({body:fs.readFileSync(FONT+u.pathname),contentType:'font/woff2'});
   const f=path.join(DOCS,decodeURIComponent(u.pathname)); if(!fs.existsSync(f)) return r.fulfill({status:404,body:''}); let body=fs.readFileSync(f);
   if(u.pathname==='/index.html') body=body.toString().replace('TOWN = FULL || WEB_PRO || (TOWN_PUBLIC && isNative)','TOWN = true');
   return r.fulfill({body,contentType:({'.html':'text/html; charset=utf-8','.js':'text/javascript','.svg':'image/svg+xml'})[path.extname(f)]||'application/octet-stream'}); });
  await pg.goto('http://app.local/index.html'); await pg.waitForTimeout(600); await pg.addStyleTag({content:css+"body{font-family:'Noto Sans KR',sans-serif!important}"});
  Object.assign(out,await pg.evaluate(async()=>{ me={id:'me'}; myProfile={id:'me',nickname:'나',onboarded_at:'x'}; MapAdapter.init=()=>Promise.resolve(); show('map'); try{ myTopDraw(); }catch(e){} tsScan(); renderFilters(); await document.fonts.ready;
   return { title:$('#v-map .tshead').innerHTML, nav:$('#nav').innerHTML, myTop:$('#myTop').innerHTML, body:document.body.className }; }));
  out['m'+w]=await pg.evaluate(()=>{ const r=e=>{ const x=e.getBoundingClientRect(); return [x.left,x.top,x.width,x.height].map(v=>+v.toFixed(1)); }; return { top:r($('#v-map .top')), nav:r($('#nav')), chips:[...document.querySelectorAll('#filters button')].map(x=>[x.textContent,...r(x)]) }; });
  if(PNG&&w===390) await pg.screenshot({path:PNG}); await ctx.close(); }
 fs.writeFileSync(OUT,JSON.stringify(out)); console.log(out.body,JSON.stringify(out.m390),JSON.stringify(out.m360)); await b.close(); })();
