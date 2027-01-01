{ const {S,st,tm,draw,recv}=MOCK, $=s=>document.querySelector(s), app=$('#app');
 st.fs='17'; draw();
 const l=document.createElement('div'); l.id='clist'; app.append(l);
 const list=()=>{ l.innerHTML='<header><h1>친구·모임·클래스 대화</h1><button type="button">＋ 단체방</button></header><ul></ul>'; const u=l.querySelector('ul');
  for(const [k,im] of [['dm','a'],['grp','c'],['sup','']]){ const s=S[k], m=s.m.at(-1), li=document.createElement('li'); li.innerHTML=`<button type="button">${im?`<img alt="" src="${S.ava[im]}">`:'<i>지기</i>'}<span><b></b><em></em></span><time></time></button>`;
   li.querySelector('b').textContent=s.title; li.querySelector('em').textContent=m[2].replace(/\s+/g,' '); li.querySelector('time').textContent=tm(m[1]); li.firstChild.onclick=()=>room(k); u.append(li); }
  l.querySelector('header button').onclick=()=>{ const t=document.createElement('div'); t.id='toast'; t.style.zIndex=40; t.textContent='단체방 만들기는 아직 그리지 않았어요'; app.append(t); setTimeout(()=>t.remove(),2200); }; };
 const room=k=>{ st.room=k; st.typ=false; l.hidden=true; draw(); ONE.out({nav:false}); };
 const back=()=>{ MOCK.kb(false); document.activeElement?.blur(); l.hidden=false; ONE.out({nav:true}); };
 list(); $('#v-room .back').onclick=back;
 ONE.on.set=()=>{ if(!l.hidden) room('dm'); };
 /* 1:1 방에서 글을 보내면 상대가 입력 중(점 세 개) → 답이 온다 */
 let w=0; const reply=()=>{ if(st.room!=='dm'||st.fail) return; clearTimeout(w); w=setTimeout(()=>{ if(!l.hidden||st.room!=='dm') return; recv(); },1600); };
 $('#send').addEventListener('click',()=>{ if($('#msgIn').value.trim()) reply(); },true);
 $('#msgIn').addEventListener('keydown',e=>{ if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&!matchMedia('(pointer:coarse)').matches&&e.target.value.trim()) reply(); },true);
}
