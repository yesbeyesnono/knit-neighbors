{ const {S,st,tm,draw,recv}=MOCK, $=s=>document.querySelector(s), app=$('#app');
 st.fs='17';
 /* 내가 참여하는 모임: 목록 맨 위에 작게, 그 모임 채팅방에는 날짜와 장소를 고정 */
 S.grp.title='토요일 오후 함께 뜨기'; const SAT=S.grp, WED={title:'수요일 저녁 뜨개',who:['me','b','c','a','sup'],m:[['b','18:20','수요일에 봬요. 입구 옆 큰 탁자예요'],['c','18:24','저는 장갑 들고 갈게요'],['me','18:31','저도 갈게요'],['b','18:33','네, 자리 맡아 둘게요']]}, FAR={title:'비니 모자 완성하기',who:['me','c','b'],m:[['c','14:05','버스는 공방 바로 앞에서 내리면 돼요'],['me','14:12','고맙습니다. 그날 봬요']]};
 const GRP={wed:WED,grp:SAT,far:FAR}, KM=10; /* 동네 = 동네 탭과 같은 10km 안 */ let near=false;
 const MEET=[{k:'wed',km:3,s:WED,d:6,w:'수',t:'오후 7:30',at:'나무동 작은 도서관',n:'8명 중 5명',fee:'무료'},{k:'grp',km:1,s:SAT,d:9,w:'토',t:'오후 2:00',at:'예시 카페 2층',n:'8명 중 5명',fee:'무료'},{k:'far',km:28,s:FAR,d:12,w:'화',t:'오전 10:30',at:'언덕동 예시 공방',n:'6명 중 3명',fee:'10,000원'}]; let cur='dm';
 draw();
 const l=document.createElement('div'); l.id='clist'; app.append(l);
 /* 다가오는 모임: [동네 모임 보기]는 그 자리에서 동네 모임만, [전체 보기]로 되돌림 */
 const meets=()=>{ const A=MEET.filter(m=>!near||m.km<=KM), x=l.querySelector('section'); x.innerHTML=`<div class="mh"><h2>다가오는 모임</h2><button type="button">${near?'전체 보기':'동네 모임 보기'}</button></div>`+(A.map(m=>`<button type="button" class="mt"><i><b>${m.d}</b>1월</i><span><b>${m.s.title}</b><em>(${m.w}) ${m.t} · ${m.at}</em></span></button>`).join('')||'<p>동네 모임이 없어요</p>');
  x.querySelectorAll('.mt').forEach((b,i)=>b.onclick=()=>room(A[i].k)); x.querySelector('.mh button').onclick=()=>{ near=!near; meets(); x.querySelector('.mh button').focus(); }; };
 const list=()=>{ l.innerHTML='<header><h1>친구·모임 대화</h1><button type="button">＋ 단체방</button></header><section></section><ul></ul>'; const u=l.querySelector('ul');
  meets();
  for(const [k,im] of [['dm','a'],['wed','b'],['grp','c'],['far','f'],['sup','']]){ const s=GRP[k]||S[k], m=s.m.at(-1), li=document.createElement('li'); li.innerHTML=`<button type="button">${S.ava[im]?`<img alt="" src="${S.ava[im]}">`:im?`<i>${s.title[0]}</i>`:'<i>지기</i>'}<span><b></b><em></em></span><time></time></button>`;
   li.querySelector('b').textContent=s.title; li.querySelector('em').textContent=m[2].replace(/\s+/g,' '); li.querySelector('time').textContent=tm(m[1]); li.firstChild.onclick=()=>room(k); u.append(li); }
  l.querySelector('header button').onclick=()=>{ const t=document.createElement('div'); t.id='toast'; t.style.zIndex=40; t.textContent='단체방 만들기는 아직 그리지 않았어요'; app.append(t); setTimeout(()=>t.remove(),2200); }; };
 /* 모임방 맨 위 한 줄: 누르면 그 자리에서 비용과 인원까지 펼쳐짐 */
 const pin=()=>{ $('#mpin')?.remove(); const m=MEET.find(x=>x.k===cur); $('#v-room').classList.toggle('haspin',!!m); if(!m) return; const e=document.createElement('div'); e.id='mpin'; e.innerHTML=`<button type="button" aria-expanded="false"><span><b>1월 ${m.d}일 (${m.w}) ${m.t}</b><em>${m.at}</em></span><i></i></button><div hidden>${m.fee} · ${m.n} 참여</div>`; $('#v-room .top').after(e); const b=e.firstChild; b.onclick=()=>{ const o=b.getAttribute('aria-expanded')!=='true'; b.setAttribute('aria-expanded',o); e.lastChild.hidden=!o; }; };
 const room=k=>{ cur=k; if(GRP[k]) S.grp=GRP[k]; st.room=GRP[k]?'grp':k; st.typ=false; l.hidden=true; pin(); draw(); ONE.out({nav:false}); };
 const back=()=>{ MOCK.kb(false); document.activeElement?.blur(); l.hidden=false; ONE.out({nav:true}); };
 list(); $('#v-room .back').onclick=back;
 ONE.on.set=()=>{ if(!l.hidden) room('dm'); };
 /* 1:1 방에서 글을 보내면 상대가 입력 중(점 세 개) → 답이 온다 */
 let w=0; const reply=()=>{ if(st.room!=='dm'||st.fail) return; clearTimeout(w); w=setTimeout(()=>{ if(!l.hidden||st.room!=='dm') return; recv(); },1600); };
 $('#send').addEventListener('click',()=>{ if($('#msgIn').value.trim()) reply(); },true);
 $('#msgIn').addEventListener('keydown',e=>{ if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&!matchMedia('(pointer:coarse)').matches&&e.target.value.trim()) reply(); },true);
}
