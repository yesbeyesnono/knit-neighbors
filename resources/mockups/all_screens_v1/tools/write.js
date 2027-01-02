{ const c=document.createElement('div'); c.id='ctl'; c.innerHTML='<div class="g" data-w="who"><button data-v="log">뜨던 작품 있음</button><button data-v="new">처음 쓰는 분</button><button data-v="pro">가게 · 작가</button></div><div class="g"><button data-t="today">오늘 이미 인증함</button><button data-t="ev">이벤트에 선정됨</button></div>'; document.body.append(c);
 const ui=()=>c.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v?st.who===b.dataset.v:!!st[b.dataset.t]));
 c.onclick=e=>{ const b=e.target.closest('button'); if(!b) return; if(b.dataset.v) st.who=b.dataset.v; else st[b.dataset.t]=!st[b.dataset.t]; st.scr='home'; st.sheet='plus'; st.d=blank(); st.draft=null; render(false); ui(); }; ui();
 let was=null; const tell=()=>{ const o=st.scr!=='home'||!!st.sheet; if(o!==was) ONE.out({busy:was=o}); }; new MutationObserver(tell).observe(app,{childList:true});
 ONE.on.plus=()=>{ st.scr='home'; st.toast=''; A.plus(); render(false); was=true; };
 /* ＋ 창의 언박싱: 쓰기 화면을 닫고 홈의 언박싱 올리기로 */
 IC.gift='<path d="M4 10h16v9.500a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1ZM3 6.500h18V10H3ZM12 6.500v14M12 6.500C9 6.500 7 5.500 7.500 3.800 8 2.200 11 2.600 12 6.500c1-3.900 4-4.300 4.500-2.700C17 5.500 15 6.500 12 6.500Z"/>';
 const plus=SHEETS.plus; SHEETS.plus=()=>{ const r=plus(); r[1]=r[1].replace('<div class="msb">',`<button class="mb" data-a="unbox"><i>${ic('gift')}</i><span><b>Unboxing</b><span>이번에 산 실, 키트, 부자재</span></span></button><div class="msb">`); return r; }; A.unbox=()=>{ st.sheet=null; ONE.out({unbox:1}); };
 const post=A.post; A.post=()=>{ const n=st.posts.length, fin=st.d.mode==='fin'; post(); if(st.posts.length>n){ const p=st.posts[0]; ONE.out({post:{body:p.body,photos:p.photos.map(url),info:p.info,fin}}); } };
}
