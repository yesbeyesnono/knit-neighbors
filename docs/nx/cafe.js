// knitup cafe(2027-01-01 대표 "이번에 올릴 때 … 카페도 연동시켜 놔") — Lab(FULL)에서만. 화면은 docs/cafe/, 산타 마을(docs/town/)은 그대로 둔다.
// 메뉴 [knitup cafe](옛 이름 뜨개 마을) → 카페, 카페 첫 화면의 [산타 마을로 가기] → 지금까지의 마을. 온라인 함뜨 · 탁자 초대처럼 마을을 부르는 길은 늘 마을이 열린다.
// 서버에 잇는 것은 cafe-live.js(schema 262) — 여기서는 다가오는 모임과 소개된 작품을 읽기만 한다. 카페 안의 이웃 · 대화 · 뜨친은 모두 예시
(function(){
if(!FULL || !window.NX) return;
const V=$('#v-town'), NAV=$('#nav'); let F=null, want=false, insP=null;
V.insertAdjacentHTML('beforeend','<iframe id="cafeFrame" title="knitup cafe" hidden></iframe>'); F=$('#cafeFrame');
const vis=(f, fn, on)=>{ try{ const w=f.contentWindow; if(w && w[fn]) w[fn](on); }catch(e){} };
function inset(){ let d=null; try{ d=F.contentDocument; }catch(e){} if(!d || !d.documentElement || F.hidden) return;
  if(!insP){ insP=document.createElement('div'); insP.style.cssText='position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding-top:max(env(safe-area-inset-top,0px),var(--safe-area-inset-top,0px));padding-bottom:max(env(safe-area-inset-bottom,0px),var(--safe-area-inset-bottom,0px))'; document.body.appendChild(insP); }
  const c=getComputedStyle(insP), r=F.getBoundingClientRect(); if(!r.height) return;
  const st=d.documentElement.style; st.setProperty('--kst', Math.max(0, Math.round((parseFloat(c.paddingTop)||0)-r.top))+'px'); st.setProperty('--ksb', Math.max(0, Math.round(r.bottom-(innerHeight-(parseFloat(c.paddingBottom)||0))))+'px'); }
const _show=show;
show=function(v){ const on=v==='town' && want; want=false; const r=_show(v); F.hidden=!on; document.body.classList.toggle('incafe', on);
  if(on) vis($('#townFrame'), 'KN_TOWN_VIS', false); vis(F, 'KN_CAFE_VIS', on); if(on) setTimeout(inset, 0); return r; };
window.KN_CAFE_HOST={
  get name(){ return (myProfile&&myProfile.nickname)||'나'; },
  async meets(){ const { data, error }=await sb.from('meetups').select('id,title,place_name,starts_at,duration_min,participant_count,capacity,host:profiles!meetups_created_by_fkey(is_test)').eq('is_public',true).gte('starts_at',new Date().toISOString()).order('starts_at').limit(20); if(error) return [];
    return (data||[]).filter(m=>!(m.host&&m.host.is_test) || (myProfile&&myProfile.is_test)).map(m=>({ id:m.id, title:m.title, place:m.place_name||'', at:m.starts_at, dur:m.duration_min, n:m.participant_count||1, cap:m.capacity })); },
  // 벽의 작품: 시작 카드와 같은 목록(본인이 소개를 켜 둔 승인 작품만, 차단 · 숨김은 서버가 뺌). 한 회원 한 장
  async works(){ const ws=(await hnData())[1]||[], by=new Set(); return { latest:ws.filter(w=>w.photo && !by.has(w.nickname) && by.add(w.nickname)).map(w=>({ src:w.photo, by:w.nickname })) }; },
  openMeet(id){ openMeetup(id); },
  ext(u, what){ openExt(u, what); },   // 바깥 주소는 앱의 확인 창을 거쳐서
  santa(){ go('town'); } };
NX.cafe=()=>{ closeSheet(); if(!F.src){ F.addEventListener('load', inset); if(window.ResizeObserver) new ResizeObserver(inset).observe(F); F.src='cafe/index.html'; } want=true; show('town'); };
// 메뉴 이름(2027-01-01 대표): '뜨개 마을' → 'knitup cafe', '마이' → '내 정보'. 공개 앱의 이름은 그대로
for(const [v,t] of [['town','knitup cafe'],['my','내 정보']]){ const b=document.querySelector(`#app button[data-v="${v}"]`); if(!b) continue; b.title=t; b.querySelector('.nl').textContent=t; }
NAV.addEventListener('click', e=>{ const b=e.target.closest('button'); if(!b || b.dataset.v!=='town') return; e.stopImmediatePropagation(); if(view==='town' && !F.hidden) return; NX.cafe(); }, true);
})();
