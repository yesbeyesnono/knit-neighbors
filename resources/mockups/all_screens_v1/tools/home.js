{ const SAMPLE=TABS.pic;
 ONE.on.top=()=>v.scrollTo({top:0,behavior:'smooth'});
 /* 쓰기 화면에서 게시한 글을 맨 위에(예시 글 한 장을 본떠 만든다) */
 ONE.on.post=p=>{ const box=document.createElement('div'); box.innerHTML=SAMPLE; const g=box.querySelector('.pgroup'), q=s=>g.querySelector(s); g.id='pg-me'+Date.now();
  q('.ava').innerHTML='나'; q('.who b').textContent='예시회원'; q('.who time').textContent='방금'; q('.txt').textContent=p.body||'';
  const pg=q('.pgrid'); pg.replaceChildren(...p.photos.map(x=>{ const i=new Image(); i.src=x; i.dataset.r=1; i.alt=''; return i; })); if(!p.photos.length) pg.remove();
  g.querySelectorAll('.wcard,.kltag,.mcard,.rthread').forEach(x=>x.remove()); g.querySelectorAll('.acts span').forEach(x=>x.textContent='');
  if(p.info){ const w=document.createElement('div'); w.className='wcard mine'; w.innerHTML=p.info; q('.acts').before(w); }
  for(const k of p.fin?['pic','work']:['pic','all']){ const d=document.createElement('div'); d.innerHTML=TABS[k]; d.querySelector('.pgroup').before(g.cloneNode(true)); TABS[k]=d.innerHTML; }
  st.tab='rank'; draw(); v.scrollTop=0; };
}
