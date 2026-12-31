/* 바깥(index.html)과 주고받기: 화면 바꾸기 · 아래 메뉴 숨기기 · 시안 설정 열기 */
const ONE={ out:m=>parent.postMessage({one:m},'*'), on:{},
 set(o){ document.body.classList.toggle('set',o); document.getElementById('ctl')?.classList.toggle('open',o); ONE.out({set:o}); } };
addEventListener('message',e=>{ const m=e.source===parent&&e.data&&e.data.one; if(!m) return; if(m.set) ONE.set(!document.body.classList.contains('set')); for(const k in m) ONE.on[k]?.(m[k]); });
/* 설정 밖을 누르면 접기만 하고, 그 누름은 앱에 전하지 않는다 */
document.addEventListener('click',e=>{ if(document.body.classList.contains('set')&&!e.target.closest('#ctl')){ e.preventDefault(); e.stopPropagation(); ONE.set(false); } },true);
document.addEventListener('click',e=>{ if(e.target.closest('#myTop button,.myTop button')) ONE.out({go:'my'}); });
