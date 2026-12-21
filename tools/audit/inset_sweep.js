// 위·아래 안전 여백 점검: 위 40·아래 48 인 Android 기기를 흉내 내 모든 화면에서 가림이 없는지 본다 — node tools/audit/inset_sweep.js (BAD 0 이어야 함)
const { chromium } = require('playwright');
(async()=>{ const b=await chromium.launch(); const cx=await b.newContext({viewport:{width:412,height:900},javaScriptEnabled:false}); const p=await cx.newPage();
await p.route('**/*', r=> r.request().url().startsWith('file:')? r.continue(): r.abort());
await p.goto('file://'+require('path').resolve(__dirname,'../../docs/index.html')+'',{waitUntil:'load'});
const r=await p.evaluate(()=>{ const T=40,B=48; const de=document.documentElement; de.style.setProperty('--safe-area-inset-top',T+'px'); de.style.setProperty('--safe-area-inset-bottom',B+'px');
 const navOn=['map','comm','friends','chats','my','activity','shop','town']; const bad=[]; const ok=[]; const app=document.querySelector('#app'); const nav=document.querySelector('#nav');
 for(const v of document.querySelectorAll('.view')){ const id=v.id.slice(2); const on=navOn.includes(id); document.body.className=on?'':'nonav'; document.body.dataset.v=id; nav.style.display=on?'flex':'none'; v.style.display='flex';
  const H=innerHeight;
  /* 위: 화면 맨 위 40px 안에 글·버튼이 들어가면 안 됨 */
  const top=v.querySelector('.top'); let tp = top? parseFloat(getComputedStyle(top).paddingTop):null;
  /* 아래: 메뉴가 있으면 메뉴의 아래 여백, 없으면 화면 끝 빈 칸 또는 맨 아래 줄의 여백 */
  let bp; if(on) bp=parseFloat(getComputedStyle(nav).paddingBottom); else { const a=parseFloat(getComputedStyle(v,'::after').height)||0; const last=v.lastElementChild; const lp=last?parseFloat(getComputedStyle(last).paddingBottom)||0:0; bp=Math.max(a,lp); }
  const row=id+' top='+(tp===null?'(윗줄 없음)':tp)+' bottom='+bp; ((tp!==null&&tp<T)||bp<B? bad:ok).push(row); v.style.display=''; }
 return {ok,bad}; });
console.log('OK', r.ok.length); r.ok.forEach(x=>console.log('  ',x)); console.log('BAD', r.bad.length); r.bad.forEach(x=>console.log('  ',x)); await b.close(); })();
