{ const c=document.createElement('div'); c.id='ctl'; c.innerHTML='<div class="g" data-w="who"><button data-v="log">뜨던 작품 있음</button><button data-v="new">처음 쓰는 분</button><button data-v="pro">가게 · 작가</button></div><div class="g"><button data-t="today">오늘 이미 인증함</button><button data-t="ev">이벤트에 선정됨</button></div>'; document.body.append(c);
 const ui=()=>c.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v?st.who===b.dataset.v:!!st[b.dataset.t]));
 c.onclick=e=>{ const b=e.target.closest('button'); if(!b) return; if(b.dataset.v) st.who=b.dataset.v; else st[b.dataset.t]=!st[b.dataset.t]; st.scr='home'; st.sheet='plus'; st.d=blank(); st.draft=null; render(false); ui(); }; ui();
 let was=null; const tell=()=>{ const o=st.scr!=='home'||!!st.sheet; if(o!==was) ONE.out({busy:was=o}); }; new MutationObserver(tell).observe(app,{childList:true});
 ONE.on.plus=()=>{ st.scr='home'; st.toast=''; A.plus(); render(false); was=true; };
 const post=A.post; A.post=()=>{ const n=st.posts.length, fin=st.d.mode==='fin'; post(); if(st.posts.length>n){ const p=st.posts[0]; ONE.out({post:{body:p.body,photos:p.photos.map(url),info:p.info,fin}}); } };
}
