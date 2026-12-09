// 함께 뜨기 카메라: 같은 자리에 앉은 사람끼리 영상(과 마이크)을 주고받는다.
// 길은 둘: ① 영상 중계(Cloudflare Realtime SFU, 서버 함수 town-cam) — 열쇠가 들어 있을 때. 여럿이 앉아도 가볍다
//          ② 기기끼리 바로(P2P) — 열쇠가 없거나 시안(탭끼리)일 때
// 연결 신호는 앱 안에서는 Supabase Realtime(부모 창이 넘겨 준 KN_TOWN_SB), 시안에서는 같은 브라우저의 탭끼리(BroadcastChannel).
// 시험: 주소에 ?fakecam 을 붙이면 카메라 대신 그림으로 만든 영상을 보낸다.
let ICE = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
const FAKE = new URLSearchParams(location.search).has('fakecam');
const uid = Math.random().toString(36).slice(2, 10);
let leftTx = '', leftT = 0;   // 온라인 함뜨: 오늘 남은 시간(부모 앱이 알려 준다)
let room = null, tx = null, name = '나', cb = {}, box = null, myT, bCam, bFlip, bMic, fakeId = 0;
const peers = new Map(), local = { cam: null, mic: null, facing: 'environment' };

function parentTest() { try { return !!(window.parent !== window && window.parent.KN_TOWN_ME && window.parent.KN_TOWN_ME.test); } catch (e) { return false; } }
function hostCam(on) { try { if (window.parent !== window) window.parent.document.body.classList.toggle('towncam', on); } catch (e) { /* 시안 */ } }   // 앱의 위 오른쪽 마이 버튼이 마이크 버튼을 가리지 않게
function parentSb() { try { return (window.parent !== window && window.parent.KN_TOWN_SB) || null; } catch (e) { return null; } }
function openTx(id, recv, ready) {
  const sb = parentSb();
  if (sb) {
    const ch = sb.channel('town-cam:' + (parentTest() ? 'test:' : '') + id, { config: { private: /^g?date:/.test(id), broadcast: { self: false } } });   // 온라인 함뜨 방은 잠긴 채널 — 약속한 두 사람만(schema 193)
    ch.on('broadcast', { event: 'm' }, e => recv(e.payload)).subscribe(st => { if (st === 'SUBSCRIBED') ready(); });
    return { kind: 'server', send: m => ch.send({ type: 'broadcast', event: 'm', payload: m }), close: () => sb.removeChannel(ch) };
  }
  const bc = new BroadcastChannel('kn-town-cam:' + id); bc.onmessage = e => recv(e.data); setTimeout(ready, 0);
  return { kind: 'tab', send: m => bc.postMessage(m), close: () => bc.close() };
}

// 화면(시안 town_cam_screen_v2): 자리에 앉으면 화면 전체가 '함께 뜨기'로 넘어간다. 평소에는 똑같이 나눠 보고(여섯 칸까지, 넘으면 옆으로 넘김), 칸을 누르면 그 사람만 크게.
const CSS = `#camBox{position:fixed;inset:0;z-index:35;display:none;flex-direction:column;background:#22362A;color:#fff;font-family:"Noto Sans KR",sans-serif;opacity:0;transform:translateY(18px);transition:opacity .28s,transform .28s;-webkit-user-select:none;user-select:none}
#camBox.on{display:flex}#camBox.in{opacity:1;transform:none}#camBox button{cursor:pointer}
#camTop{display:flex;align-items:center;gap:8px;padding:calc(max(10px,env(safe-area-inset-top)) + 4px) 12px 10px}
#camTop .out{flex:none;display:flex;align-items:center;gap:2px;border:0;border-radius:18px;background:rgba(255,255,255,.14);color:#fff;padding:9px 13px 9px 8px;font:700 12.5px "Noto Sans KR"}#camTop .out svg{width:16px;height:16px}
#camTop div{min-width:0;flex:1}#camTop b{display:block;font-size:14.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#camTop span{font-size:11.5px;opacity:.75}
.cic{width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
#camTop .cb{flex:none;width:40px;height:40px;border-radius:50%;border:0;display:grid;place-items:center;background:rgba(255,255,255,.16);color:#fff;padding:0}#camTop .cb.on{background:#fff;color:#3E6B48}#camTop .cb.on .sl{display:none}
#camMenu{position:absolute;right:56px;top:calc(max(10px,env(safe-area-inset-top)) + 52px);z-index:6;display:none;width:164px;background:#fff;border-radius:14px;box-shadow:0 8px 22px rgba(0,0,0,.35);padding:5px}#camMenu.on{display:block}
#camMenu:before{content:"";position:absolute;right:18px;top:-6px;width:12px;height:12px;background:#fff;transform:rotate(45deg)}
#camBox.date{z-index:9990}
#camMore{font:800 18px "Noto Sans KR";letter-spacing:1px;line-height:1;padding-bottom:8px!important}#camMore[hidden]{display:none!important}
#camMenu2{position:absolute;right:max(10px,env(safe-area-inset-right));top:calc(max(10px,env(safe-area-inset-top)) + 52px);z-index:6;display:none;width:176px;background:#fff;border-radius:14px;box-shadow:0 8px 22px rgba(0,0,0,.35);padding:5px}#camMenu2.on{display:block}
#camMenu2:before{content:"";position:absolute;right:14px;top:-6px;width:12px;height:12px;background:#fff;transform:rotate(45deg)}
#camMenu2 button{position:relative;display:flex;align-items:center;gap:9px;width:100%;border:0;background:none;color:#22362A;padding:11px 10px;font:700 13.5px "Noto Sans KR";border-radius:10px;text-align:left}#camMenu2 button+button{border-top:1px solid #eef0ea}#camMenu2 .cic{width:19px;height:19px}#camMenu2 .red{color:#c0392b}
#camMenu button{position:relative;display:flex;align-items:center;gap:9px;width:100%;border:0;background:none;color:#22362A;padding:11px 10px;font:700 13.5px "Noto Sans KR";border-radius:10px;text-align:left}#camMenu button+button{border-top:1px solid #eef0ea}#camMenu button:disabled{opacity:.35}#camMenu .cic{width:19px;height:19px;color:#3E6B48}
#camChat{position:relative;width:100%;margin-top:4px;height:44px;border-radius:22px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.08);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);color:#e6ece3;display:flex;align-items:center;gap:8px;padding:0 15px;font:500 13.5px "Noto Sans KR";text-align:left}#camChat .cic{width:18px;height:18px;opacity:.85}#camBox.typing #camChat{display:none}
#camMain{position:relative;flex:1;min-height:0;background:#111;overflow:hidden}
#camStart{position:absolute;inset:0;z-index:3;background:#2b4034;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:0 28px;text-align:center}#camStart[hidden]{display:none}
#camStart h3{margin:0;font-size:18px}#camStart p{margin:0;font-size:13px;line-height:1.6;color:#DDE8D6}
#camWho{display:flex;gap:6px;flex-wrap:wrap;justify-content:center}#camWho span{background:rgba(255,255,255,.14);border-radius:12px;padding:3px 10px;font-size:12px}
#camGo,#camSkip{width:100%;max-width:320px;border:0;border-radius:16px;background:#fff;color:#22362A;padding:14px 0;font:800 15px "Noto Sans KR"}#camGo{margin-top:6px}
#camPages{position:absolute;inset:0;display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none}#camPages::-webkit-scrollbar{display:none}
.cpg{flex:none;width:100%;height:100%;scroll-snap-align:start;display:grid;gap:3px}
.cpg.n1{grid-template:1fr/1fr}.cpg.n2{grid-template:1fr 1fr/1fr}.cpg.n4{grid-template:1fr 1fr/1fr 1fr}.cpg.n6{grid-template:1fr 1fr 1fr/1fr 1fr}
#camBig{position:absolute;inset:0;display:none}#camBox.focus #camBig{display:block}#camBox.focus #camPages{display:none}
#camRow{position:absolute;left:8px;right:8px;bottom:8px;display:none;gap:6px;overflow-x:auto;scrollbar-width:none;z-index:2}#camRow::-webkit-scrollbar{display:none}#camBox.focus #camRow{display:flex}
#camRow .ct{flex:none;width:70px;height:92px;border-radius:12px;box-shadow:0 2px 8px rgba(0,0,0,.4);outline:2px solid rgba(255,255,255,.65);outline-offset:-2px}#camRow .ct.me{outline-color:#F6E7A6}#camRow .ct:first-child{margin-left:auto}#camRow .ct b{font-size:9.5px;left:4px;top:auto;bottom:4px;padding:1px 6px}#camRow .ct i{font-size:9px}#camRow .ct u{display:none}
#camHint{left:50%!important;transform:translateX(-50%);white-space:nowrap}
#camLeft{position:absolute;left:50%;top:14px;transform:translateX(-50%);z-index:4;background:#F6E7A6;color:#4a3d06;border-radius:99px;padding:6px 14px;font:800 12.5px "Noto Sans KR";white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,.25);display:none;pointer-events:none}
#camHint{position:absolute;left:10px;top:10px;z-index:2;background:rgba(0,0,0,.5);border-radius:12px;padding:4px 10px;font-size:11.5px;font-weight:700;display:none;pointer-events:none}
#camDots{position:absolute;left:0;right:0;bottom:8px;display:flex;justify-content:center;gap:5px;z-index:2;pointer-events:none}#camDots i{width:6px;height:6px;border-radius:50%;background:rgba(255,255,255,.45)}#camDots i.on{background:#fff}#camBox.focus #camDots{display:none}
.ct{position:relative;overflow:hidden;background:#2b4034;min-width:0;min-height:0;width:100%;height:100%}
.ct.me{outline:3px solid #8fd09c;outline-offset:-3px}
.ct video{width:100%;height:100%;object-fit:cover;display:block;background:#22362A}.ct.off video{visibility:hidden}
.ct{background:linear-gradient(#3d5947,#2b4034)}
.ct img.av{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:center bottom;display:none;pointer-events:none}.ct.off.pic img.av{display:block}
.ct.off.pic i{inset:36px auto auto 8px;display:block;background:rgba(0,0,0,.45);border-radius:10px;padding:2px 8px;font-size:10.5px;line-height:1.5;color:#fff}.ct.pic i br{display:none}#camRow .ct.pic i{display:none}
.ct i{position:absolute;inset:0;display:none;place-items:center;color:#DDE8D6;font:600 12px "Noto Sans KR";font-style:normal;text-align:center;line-height:1.5}.ct.off i{display:grid}
.ct b{position:absolute;left:8px;top:8px;max-width:70%;background:rgba(0,0,0,.5);color:#fff;border-radius:10px;padding:2px 9px;font-size:12px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ct u{position:absolute;right:8px;top:8px;width:20px;height:20px;border-radius:50%;background:#4CC36B;display:none;text-decoration:none}.ct.mic u{display:block}
#camTalk{position:relative;flex:none;background:#1c2a21;padding:8px 10px calc(max(10px,env(safe-area-inset-bottom)) + 2px)}#camBox.typing #camTalk{padding-bottom:0}#camBox.start #camTalk{display:none}
#camSay{display:flex;flex-direction:column;gap:6px;max-height:88px;overflow-y:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:1px 0 3px}#camSay::-webkit-scrollbar{display:none}#camSay:empty{display:none}
#camSay p{margin:0;display:flex;gap:7px;align-items:flex-start;font-size:13px;line-height:1.45;word-break:break-all;flex:none}#camSay p em{flex:none;width:22px;height:22px;border-radius:50%;background:#DDE8D6;color:#22362A;display:grid;place-items:center;font:800 11px "Noto Sans KR";font-style:normal}#camSay p.me em{background:#F6E7A6}#camSay p b{font-weight:700;color:#C9D8C5;margin-right:6px}#camSay p.me b{color:#F6E7A6}#camSay p.nt{color:#b9c7bd;font-size:12px;padding-left:29px}
#camNew{position:absolute;left:50%;transform:translateX(-50%);top:-16px;z-index:3;display:none;border:0;border-radius:99px;background:#fff;color:#22362A;padding:6px 13px;font:800 12px "Noto Sans KR";box-shadow:0 2px 8px rgba(0,0,0,.3)}#camBox.typing #camNew{display:none!important}
#camGrid[hidden]{display:none!important}
#camType{display:none;gap:6px;padding:8px 10px calc(max(10px,env(safe-area-inset-bottom)) + 2px)}#camType.on{display:flex}#camType input{flex:1;min-width:0;border:0;border-radius:22px;padding:11px 15px;font:500 15px "Noto Sans KR";-webkit-user-select:text;user-select:text}#camType button{border:0;border-radius:22px;background:#fff;color:#22362A;padding:0 14px;font:700 13px "Noto Sans KR"}


@media (min-aspect-ratio:1/1){.cpg.n2{grid-template:1fr/1fr 1fr}.cpg.n6{grid-template:1fr 1fr/1fr 1fr 1fr}#camStart{padding:0 20%}
#camTop{padding-left:max(12px,env(safe-area-inset-left));padding-right:max(12px,env(safe-area-inset-right))}#camMenu{right:calc(max(12px,env(safe-area-inset-right)) + 44px)}
#camTalk{padding-left:max(10px,env(safe-area-inset-left));padding-right:max(10px,env(safe-area-inset-right))}#camRow .ct:first-child{margin-left:0}
#camRow,#camBox.typing #camRow{left:auto;right:max(8px,env(safe-area-inset-right));top:8px;bottom:8px;flex-direction:column;overflow-x:hidden;overflow-y:auto}#camRow .ct{width:100px;height:75px}
#camBox.focus #camBig{right:calc(max(8px,env(safe-area-inset-right)) + 108px)}}
@media (min-width:600px) and (max-aspect-ratio:1/1){#camRow .ct{width:102px;height:136px}}
@media (min-aspect-ratio:1/1) and (min-height:600px){#camRow .ct{width:152px;height:114px}#camBox.focus #camBig{right:calc(max(8px,env(safe-area-inset-right)) + 160px)}}
`;

let focusId = null, grid = false, newB, bGrid, pages, big, row, hint, dots, sayBox, startBox, whoBox, subT, titleT, typeBox, typeIn, bChat;
const out = () => { if (cb.leave) cb.leave(); else Cam.leave(); };
function ui() {
  if (box) return;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  box = document.createElement('div'); box.id = 'camBox';
  box.innerHTML = '<div id="camTop"><button class="out" aria-label="일어나기"><svg class="cic" viewBox="0 0 24 24"><path d="M14 6l-6 6 6 6"/></svg>일어나기</button><div><b id="camTitle"></b><span id="camSub"></span></div><button id="camGrid" class="cb" aria-label="고르게 보기" hidden><svg class="cic" viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="7" rx="1.500"/><rect x="13" y="4" width="7" height="7" rx="1.500"/><rect x="4" y="13" width="7" height="7" rx="1.500"/><rect x="13" y="13" width="7" height="7" rx="1.500"/></svg></button><button id="camOn" class="cb" aria-label="카메라"><svg class="cic" viewBox="0 0 24 24"><path d="M4 8h3l1.500-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.400"/><path class="sl" d="M4 4l16 16"/></svg></button><button id="camMic" class="cb" aria-label="마이크"><svg class="cic" viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/><path class="sl" d="M4 4l16 16"/></svg></button><button id="camMore" class="cb" aria-label="더 보기" hidden>…</button></div>'
    + '<div id="camMenu2"><button id="camRep" class="red"><svg class="cic" viewBox="0 0 24 24"><path d="M6 21V4M6 5h11l-2 4 2 4H6"/></svg>신고하기</button><button id="camBlk"><svg class="cic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.500"/><path d="M6 6l12 12"/></svg>차단하고 나가기</button></div>'
    + '<div id="camMenu"><button id="camFlip"><svg class="cic" viewBox="0 0 24 24"><path d="M5 9a7.500 7.500 0 0 1 13-2.500L20 8.500M19 15a7.500 7.500 0 0 1-13 2.500L4 15.500"/><path d="M20 4.500v4h-4M4 19.500v-4h4"/></svg>앞뒤 바꾸기</button><button id="camOffB"><svg class="cic" viewBox="0 0 24 24"><path d="M4 8h3l1.500-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.400"/><path d="M4 4l16 16"/></svg>카메라 끄기</button></div>'
    + '<div id="camMain"><div id="camPages"></div><div id="camBig"></div><div id="camRow"></div><div id="camHint"></div><div id="camLeft"></div><div id="camDots"></div>'
    + '<div id="camStart"><h3>함께 뜨는 자리예요</h3><div id="camWho"></div><p>손과 뜨개만 비춰 주세요.<br>같은 자리에 앉은 이웃에게만 보여요.</p><button id="camGo">카메라 켜고 함께 뜨기</button><button id="camSkip">켜지 않고 구경만 하기</button></div></div>'
    + '<div id="camTalk"><button id="camNew">↓ 새 글</button><div id="camSay"></div><button id="camChat"><svg class="cic" viewBox="0 0 24 24"><path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/></svg>이웃에게 말하기</button></div>'
    + '<div id="camType"><input id="camIn" maxlength="80" placeholder="같은 자리 이웃에게 말하기" enterkeyhint="send"><button id="camSend">보내기</button></div>';

  document.body.appendChild(box);
  for (const ev of ['pointerdown', 'pointermove', 'pointerup', 'touchstart', 'touchmove', 'touchend', 'mousedown', 'wheel', 'keydown', 'keyup']) box.addEventListener(ev, e => e.stopPropagation());
  const q = id => box.querySelector(id);
  pages = q('#camPages'); big = q('#camBig'); row = q('#camRow'); hint = q('#camHint'); dots = q('#camDots'); sayBox = q('#camSay'); startBox = q('#camStart'); whoBox = q('#camWho'); subT = q('#camSub'); titleT = q('#camTitle'); typeBox = q('#camType'); typeIn = q('#camIn');
  bCam = q('#camOn'); bFlip = q('#camFlip'); bMic = q('#camMic'); bChat = q('#camChat');
  const menu = q('#camMenu');
  bCam.onclick = e => { e.stopPropagation(); if (!local.cam) { menu.classList.remove('on'); camOn(); } else menu.classList.toggle('on'); };   // 꺼져 있으면 바로 켜고, 켜져 있으면 작은 창(앞뒤 바꾸기·끄기)
  bFlip.onclick = () => { menu.classList.remove('on'); flip(); }; q('#camOffB').onclick = () => { menu.classList.remove('on'); camOff(); };
  const menu2 = q('#camMenu2'), bMore = q('#camMore');
  bMore.onclick = e => { e.stopPropagation(); menu.classList.remove('on'); menu2.classList.toggle('on'); };
  q('#camRep').onclick = () => { menu2.classList.remove('on'); if (cb.report) cb.report(talk.slice()); }; q('#camBlk').onclick = () => { menu2.classList.remove('on'); if (cb.block) cb.block(); };
  bMic.onclick = () => (local.mic ? micOff() : micOn()); box.addEventListener('click', e => { if (!menu.contains(e.target)) menu.classList.remove('on'); if (!menu2.contains(e.target)) menu2.classList.remove('on'); });
  q('.out').onclick = out;
  q('#camGo').onclick = () => { startBox.hidden = true; box.classList.remove('start'); camOn(); }; q('#camSkip').onclick = () => { startBox.hidden = true; box.classList.remove('start'); };
  newB = q('#camNew'); bGrid = q('#camGrid'); const bottom = () => { sayBox.scrollTop = sayBox.scrollHeight; newB.style.display = 'none'; };
  newB.onclick = bottom; sayBox.addEventListener('scroll', () => { if (sayBox.scrollHeight - sayBox.scrollTop - sayBox.clientHeight < 24) newB.style.display = 'none'; }, { passive: true });
  bGrid.onclick = () => { grid = !grid; layout(); };   // 여럿일 때: 고르게 나눠 보기 ↔ 한 사람 크게
  const typing = on => { typeBox.classList.toggle('on', on); box.classList.toggle('typing', on); if (on) { typeIn.focus(); sayBox.scrollTop = sayBox.scrollHeight; } };   // 글 쓰는 동안에는 버튼 줄을 감추고, 입력 칸을 벗어나면 되돌린다
  bChat.onclick = () => typing(true); typeIn.addEventListener('blur', () => { typedAt = Date.now(); }); typeIn.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== typeIn) typing(false); }, 200));
  let busy = false;
  const send = async () => { const t = typeIn.value.trim().slice(0, 80); if (!t || busy) return;
    if (cb.save) { busy = true; let ok = false; try { ok = await cb.save(t); } catch (e) { ok = false; } busy = false; if (!ok) return; }   // 함뜨 방: 대화방에 저장된 글만 보낸다
    typeIn.value = ''; Cam.chat(t); say('나', t, true); keep(name, t); if (cb.chat) cb.chat(name, t); typeIn.blur(); typing(false); };
  q('#camSend').onclick = () => send(); typeIn.addEventListener('keydown', e => { if (e.key === 'Enter') send(); });
  pages.addEventListener('scroll', marks, { passive: true }); pages.addEventListener('scroll', look, { passive: true }); row.addEventListener('scroll', look, { passive: true });
}
function tile(nm, mine, id) {
  const el = document.createElement('div'); el.className = 'ct off' + (mine ? ' me' : ''); el.innerHTML = '<img class="av" alt=""><video playsinline autoplay></video><i>카메라 <br>꺼짐</i><u></u><b></b>';
  el.querySelector('b').textContent = nm; const v = el.querySelector('video'); v.muted = !!mine; el.onclick = () => { if (box.classList.contains('typing') || document.activeElement === typeIn || Date.now() - typedAt < 500) { typeIn.blur(); return; } pick(id); };   /* 글을 쓰다가 화면을 누르면 자판만 내린다(칸을 키우지 않는다) */
  return { el, v };
}
let typedAt = 0;
const talk = [];   // 방 안에서 주고받은 글(신고할 때 함께 보낸다). 함뜨 방의 글은 그 뜨친과의 대화방에도 남는다(cb.save)
const keep = (nm, t) => { talk.push(nm + ': ' + t); if (talk.length > 30) talk.shift(); };
const nids = new Map();   // 카메라 쪽 번호 → 마을 쪽 번호(캐릭터를 찾으려고)
function pics() {
  if (!cb.pic || !myT) return;
  const one = (T, key) => { if (!T.el.classList.contains('off')) return; let u = null; try { u = key ? cb.pic(key) : null; } catch (e) { u = null; } const im = T.el.querySelector('img.av'); if (u && im.getAttribute('src') !== u) im.src = u; T.el.classList.toggle('pic', !!u); };
  one(myT, 'me'); for (const P of peers.values()) one(P.T, nids.get(P.id));
}
function pick(id) { if (peers.size < 1) return; if (!grid && id === focusNow) return; grid = false; focusId = id; layout(); }   // 작은 창을 누르면 그 사람이 큰 칸으로
let focusNow = null;
function marks() {
  const n = pages.children.length, k = Math.max(0, Math.min(n - 1, Math.round(pages.scrollLeft / Math.max(1, pages.clientWidth))));
  dots.innerHTML = n > 1 ? Array.from({ length: n }, (_, i) => '<i' + (i === k ? ' class="on"' : '') + '></i>').join('') : '';
  if (focusNow) hint.style.display = 'none'; else if (n > 1) { hint.textContent = (k + 1) + ' / ' + n + ' · 옆으로 밀기'; hint.style.display = 'block'; } else hint.style.display = 'none';
}
function layout() {
  if (!box || !myT || !room) return;
  if (focusId && focusId !== 'me' && !peers.has(focusId)) focusId = null;
  if (peers.size < 1) focusId = null;
  if (peers.size < 2) grid = false;
  bGrid.hidden = peers.size < 2; bGrid.classList.toggle('on', grid);
  // 시안 friend_knit_type_v4: 한 사람 크게 + 나머지는 작은 창 줄(둘이면 상대가 크게). [고르게 보기]를 켜면 여섯 칸 나눠 보기
  focusNow = (peers.size < 1 || grid) ? null : (focusId || ([...peers.values()].find(P => P.host) || {}).id || peers.keys().next().value);   // 작가가 있으면 작가가 처음부터 큰 칸
  const ps = [...peers.values()].map(P => P.T.el), all = ps.slice(0, 5).concat([myT.el], ps.slice(5)), old = [...pages.children];   // 나는 첫 화면의 마지막 칸
  box.classList.toggle('focus', !!focusNow);
  if (focusNow) { const f = focusNow === 'me' ? myT.el : peers.get(focusNow).T.el, rest = ps.filter(e => e !== f); if (f !== myT.el) { if (rest.length <= 3) rest.push(myT.el); else rest.unshift(myT.el); }   // 내 창: 몇 안 되면 오른쪽 끝, 많으면 맨 앞
    big.appendChild(f); rest.forEach(e => row.appendChild(e)); }
  else for (let i = 0; i < all.length; i += 6) { const g = all.slice(i, i + 6), pg = document.createElement('div'); pg.className = 'cpg n' + (g.length <= 1 ? 1 : g.length === 2 ? 2 : g.length <= 4 ? 4 : 6); g.forEach(e => pg.appendChild(e)); pages.appendChild(pg); }
  old.forEach(e => e.remove()); marks();
  box.querySelectorAll('video').forEach(v => { if (v.srcObject) v.play().catch(() => {}); });   // 자리를 옮기면 멈추는 기기가 있다
  subSet();
  pics(); look();
  whoBox.innerHTML = ''; for (const P of peers.values()) { const c = document.createElement('span'); c.textContent = P.T.el.querySelector('b').textContent; whoBox.appendChild(c); } const me = document.createElement('span'); me.textContent = '나'; whoBox.appendChild(me);
}
function say(nm, t, mine) {   // 글은 사라지지 않고 아래 글 칸에 쌓인다(밀어 올리면 지난 글)
  if (!sayBox) return; const stick = mine || sayBox.scrollHeight - sayBox.scrollTop - sayBox.clientHeight < 30, p = document.createElement('p');
  if (nm) { if (mine) p.className = 'me'; const em = document.createElement('em'), sp = document.createElement('span'), b = document.createElement('b'); em.textContent = [...nm][0] || ''; b.textContent = nm; sp.appendChild(b); sp.appendChild(document.createTextNode(t)); p.appendChild(em); p.appendChild(sp); }
  else { p.className = 'nt'; p.textContent = t; }
  sayBox.appendChild(p); while (sayBox.children.length > 80) sayBox.firstChild.remove();
  if (stick) sayBox.scrollTop = sayBox.scrollHeight; else if (newB) newB.style.display = 'block';
}
const note = t => { if (room && box) say('', t); else if (cb.note) cb.note(t); };
const count = () => { layout(); if (cb.count) cb.count(peers.size + 1); };
const sendSt = () => tx && tx.send({ t: 'st', id: uid, cam: !!local.cam, mic: !!local.mic, sid: S.pub && S.pub.ready ? S.pub.sid : null });

function show(P) {
  const s = P.pc ? P.pc.connectionState : P.dead ? 'failed' : (!P.sid || !P.cam) ? 'idle' : (S.sub && P.got && P.sub.cam === 2 ? S.sub.pc.connectionState : 'connecting'), ok = s === 'connected';
  P.T.el.querySelector('i').innerHTML = (ok || s === 'idle') ? '카메라 <br>꺼짐' : (s === 'failed' || P.dead) ? '연결이<br>안 돼요' : '연결 중…';
  P.T.el.classList.toggle('off', !(ok && P.cam)); if (ok && P.cam) P.T.v.play().catch(() => {}); else pics();
}
function retry(P) {   // 연결이 끊기면 건 쪽이 길을 다시 찾는다(두 번까지)
  if (!P.offerer || P.tries >= 2 || !tx) { P.dead = true; show(P); return; }
  P.tries++; P.pc.createOffer({ iceRestart: true }).then(o => P.pc.setLocalDescription(o)).then(() => tx && tx.send({ t: 'offer', id: uid, to: P.id, name, sdp: P.pc.localDescription.sdp })).catch(e => console.warn('[cam] retry', e));
}
function feed(P) {
  if (P.vs) P.vs.replaceTrack(local.cam ? local.cam.getVideoTracks()[0] : null).catch(() => {});
  if (P.as) P.as.replaceTrack(local.mic ? local.mic.getAudioTracks()[0] : null).catch(() => {});
}
function mkPeer(id, nm, offerer) {
  if (peers.has(id)) return peers.get(id);
  const pc = new RTCPeerConnection({ iceServers: ICE }), T = tile(nm || '이웃', false, id), P = { id, pc, T, vs: null, as: null, ms: new MediaStream(), pend: [], ready: false, cam: false, offerer: !!offerer, tries: 0, dead: false };
  peers.set(id, P); show(P);
  pc.onicecandidate = e => { if (e.candidate && tx) tx.send({ t: 'ice', id: uid, to: id, c: e.candidate.toJSON() }); };
  pc.ontrack = e => { P.ms = new MediaStream([...P.ms.getTracks().filter(t => t !== e.track), e.track]); T.v.srcObject = P.ms; const go = () => T.v.play().catch(() => {}); go(); e.track.onunmute = go; };
  pc.onconnectionstatechange = () => { const s = pc.connectionState; if (s === 'closed') { drop(id); return; } if (s === 'connected') { P.dead = false; sendSt(); } show(P); if (s === 'failed') retry(P); };
  if (offerer) {
    P.vs = pc.addTransceiver('video', { direction: 'sendrecv' }).sender; P.as = pc.addTransceiver('audio', { direction: 'sendrecv' }).sender; feed(P);
    pc.createOffer().then(o => pc.setLocalDescription(o)).then(() => tx && tx.send({ t: 'offer', id: uid, to: id, name, sdp: pc.localDescription.sdp })).catch(e => console.warn('[cam] offer', e));
  }
  count(); return P;
}
function drop(id) { const P = peers.get(id); if (!P) return; peers.delete(id); try { if (P.pc) P.pc.close(); } catch (e) { /* 이미 닫힘 */ } if (P.mids) unsub(P); P.T.el.remove(); count(); }
async function addIce(P, c) { if (!P.ready) { P.pend.push(c); return; } try { await P.pc.addIceCandidate(c); } catch (e) { /* 늦게 온 후보 */ } }
async function flush(P) { P.ready = true; for (const c of P.pend.splice(0)) await addIce(P, c); }

// ── 영상 중계 방식(Cloudflare Realtime SFU) ──────────────────────────────
// 나는 연결을 둘 가진다: 보내는 것(pub) 하나, 받는 것(sub) 하나. 누가 어떤 세션으로 보내는지는 자리 채널(tx)로 알린다.
let mode = 'p2p', gen = 0;
const S = { pub: null, sub: null, q: Promise.resolve(), mid: new Map() };
async function fn(op, body) {
  const { data, error } = await parentSb().functions.invoke('town-cam', { body: Object.assign({ op }, body || {}) });
  if (error) throw error; if (!data || data.error || data.errorCode) throw new Error('town-cam ' + op + ' ' + ((data && (data.error || data.errorCode)) || 'empty'));
  return data;
}
const gathered = pc => (pc.iceGatheringState === 'complete' ? Promise.resolve() : new Promise(r => { const t = setTimeout(r, 2500); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); r(); } }); }));
function peerS(id, nm) {
  let P = peers.get(id); if (P) return P;
  P = { id, T: tile(nm || '이웃', false, id), ms: new MediaStream(), cam: false, mic: false, sid: null, mids: [], sub: { cam: 0, mic: 0 }, tries: 0, dead: false, got: false };
  peers.set(id, P); show(P); count(); return P;
}
function pubFeed() { const p = S.pub; if (!p) return; p.vs.replaceTrack(local.cam ? local.cam.getVideoTracks()[0] : null).catch(() => {}); p.as.replaceTrack(local.mic ? local.mic.getAudioTracks()[0] : null).catch(() => {}); }
async function pubStart(g) {
  const pc = new RTCPeerConnection({ iceServers: ICE, bundlePolicy: 'max-bundle' });
  const vt = pc.addTransceiver('video', { direction: 'sendonly' }), at = pc.addTransceiver('audio', { direction: 'sendonly' });
  const pub = { pc, vs: vt.sender, as: at.sender, sid: null, key: null, ready: false };
  S.pub = pub; pubFeed();
  pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' && S.pub === pub) { pc.close(); S.pub = null; if (local.cam || local.mic) pubEnsure(); } };
  await pc.setLocalDescription(await pc.createOffer()); await gathered(pc);
  const n = await fn('new'); pub.sid = n.sid; pub.key = n.key;
  const r = await fn('pub', { sid: n.sid, key: n.key, sdp: { type: 'offer', sdp: pc.localDescription.sdp }, tracks: [{ mid: vt.mid, name: 'cam' }, { mid: at.mid, name: 'mic' }] });
  if ((r.tracks || []).some(t => t && t.errorCode)) throw new Error('pub track ' + JSON.stringify(r.tracks));
  await pc.setRemoteDescription(r.sessionDescription);
  try { const q = pub.vs.getParameters(); if (q.encodings && q.encodings[0]) { q.encodings[0].maxBitrate = 400000; await pub.vs.setParameters(q); } } catch (e) { /* 기기가 받아 주지 않으면 그대로 */ }
  if (g !== gen || S.pub !== pub) { pc.close(); return; }
  pub.ready = true; if (tx) tx.send({ t: 'pub', id: uid, name, sid: pub.sid, cam: !!local.cam, mic: !!local.mic });
}
function pubEnsure() {
  if (mode !== 'sfu') return; if (S.pub) { pubFeed(); return; }
  pubStart(gen).catch(e => { console.warn('[cam] pub', e); if (S.pub) { try { S.pub.pc.close(); } catch (x) { /* 닫힘 */ } S.pub = null; } note('영상을 보낼 수 없어요. 잠시 뒤 다시 켜 주세요'); });
}
async function reneg(r) {   // 서버가 새 offer 를 주면 답해 준다
  const sub = S.sub; if (!r || !r.sessionDescription || r.sessionDescription.type !== 'offer') return;
  await sub.pc.setRemoteDescription(r.sessionDescription); await sub.pc.setLocalDescription(await sub.pc.createAnswer()); await gathered(sub.pc);
  await fn('answer', { sid: sub.sid, key: sub.key, sdp: { type: 'answer', sdp: sub.pc.localDescription.sdp } });
}
// 이웃이 켠 것만 받는다(꺼 둔 줄을 달라고 하면 서버가 5초쯤 기다리다 거절한다). P.sub: 0 안 받음 · 1 받는 중 · 2 받음
// 보이는 칸만 영상 받기(사람이 여섯을 넘을 때): 화면 밖 작은 창의 영상은 받지 않는다. 소리는 그대로 받는다
let lookT = 0;
function look() { clearTimeout(lookT); lookT = setTimeout(() => {
  if (mode !== 'sfu' || !box || !room) return; const all = peers.size <= 6, br = box.getBoundingClientRect(); let again = false;
  for (const P of peers.values()) { const r = P.T.el.getBoundingClientRect(), see = all || (r.width > 0 && r.right > br.left + 4 && r.left < br.right - 4 && r.bottom > br.top && r.top < br.bottom);
    if (see === (P.see !== false)) continue;
    if (see) { P.see = true; want(P); } else if (P.sub.cam === 1) again = true; else { P.see = false; unsubCam(P); } }
  if (again) look(); }, 300); }
function unsubCam(P) {
  const m = P.midOf && P.midOf.cam; if (!m) return; delete P.midOf.cam; P.mids = P.mids.filter(x => x !== m); S.mid.delete(m); P.sub.cam = 0; P.got = false; show(P); const g = gen;
  S.q = S.q.then(async () => { if (g !== gen || !S.sub) return; await reneg(await fn('close', { sid: S.sub.sid, key: S.sub.key, mids: [m] })); }).catch(e => console.warn('[cam] close cam', e));
}
function want(P) {
  if (!P.sid) return; const names = ['cam', 'mic'].filter(n => P[n] && !P.sub[n] && (n !== 'cam' || P.see !== false)); if (!names.length) return;
  const sid = P.sid, g = gen; names.forEach(n => { P.sub[n] = 1; }); P.dead = false; show(P);
  S.q = S.q.then(async () => {
    if (g !== gen || peers.get(P.id) !== P || P.sid !== sid) return;
    if (!S.sub) {
      const pc = new RTCPeerConnection({ iceServers: ICE, bundlePolicy: 'max-bundle' }), sub = { pc, sid: null, key: null };
      pc.ontrack = e => { const Q = S.mid.get(String(e.transceiver.mid)); if (!Q) return; Q.ms = new MediaStream([...Q.ms.getTracks().filter(t => t.readyState === 'live' && t !== e.track), e.track]); Q.T.v.srcObject = Q.ms; Q.got = true; const go = () => Q.T.v.play().catch(() => {}); go(); e.track.onunmute = go; show(Q); };
      pc.onconnectionstatechange = () => peers.forEach(show);
      const n = await fn('new'); if (g !== gen) { pc.close(); return; } sub.sid = n.sid; sub.key = n.key; S.sub = sub;
    }
    const sub = S.sub, r = await fn('sub', { sid: sub.sid, key: sub.key, tracks: names.map(n => ({ sid, name: n })) });
    if (g !== gen) return; S.last = (r.tracks || []).map(t => ({ n: t.trackName, mid: t.mid, e: t.errorCode, d: t.errorDescription }));
    const bad = [];
    for (const n of names) {
      const t = (r.tracks || []).find(x => x && x.trackName === n);
      if (t && t.mid != null && t.mid !== '' && !t.errorCode) { S.mid.set(String(t.mid), P); P.mids.push(String(t.mid)); (P.midOf = P.midOf || {})[n] = String(t.mid); P.sub[n] = 2; } else { P.sub[n] = 0; bad.push(n); }
    }
    await reneg(r);
    if (!bad.length) { P.tries = 0; show(P); return; }
    if (P.tries++ < 4) setTimeout(() => { if (g === gen && peers.get(P.id) === P) want(P); }, 2500);   // 이웃이 막 켠 참이면 잠시 뒤 다시
    else if (bad.includes('cam')) { P.dead = true; show(P); }
  }).catch(e => { console.warn('[cam] sub', e); names.forEach(n => { if (P.sub[n] === 1) P.sub[n] = 0; }); if (P.sid === sid) { P.dead = true; show(P); } });
}
function unsub(P) {
  const mids = P.mids.splice(0); P.midOf = {}; if (!mids.length) return; mids.forEach(m => S.mid.delete(m)); const g = gen;
  S.q = S.q.then(async () => { if (g !== gen || !S.sub) return; await reneg(await fn('close', { sid: S.sub.sid, key: S.sub.key, mids })); }).catch(e => console.warn('[cam] close', e));
}
function recvS(m) {
  const mine = S.pub && S.pub.ready ? S.pub.sid : null;
  if (m.t === 'hello') { tx.send({ t: 'here', id: uid, to: m.id, name, sid: mine, cam: !!local.cam, mic: !!local.mic, nid: cb.nid || null, host: cb.host ? 1 : 0 }); peerS(m.id, m.name); }
  else if (m.t === 'here' || m.t === 'pub' || m.t === 'st') {
    const P = m.t === 'st' ? peers.get(m.id) : peerS(m.id, m.name); if (!P) return;
    if (m.sid && P.sid !== m.sid) { if (P.sid) unsub(P); P.sid = m.sid; P.sub = { cam: 0, mic: 0 }; P.got = false; P.tries = 0; }   // 처음 알았거나, 이웃이 다시 연결했다
    P.cam = !!m.cam; P.mic = !!m.mic; P.T.el.classList.toggle('mic', P.mic); if (P.dead && m.t === 'st') { P.dead = false; P.tries = 0; } want(P); show(P);
  }
  else if (m.t === 'chat') { const cn = String(m.name || '이웃').slice(0, 20), ct = String(m.text || '').slice(0, 80); say(cn, ct); keep(cn, ct); if (cb.chat) cb.chat(cn, ct); }
  else if (m.t === 'bye') drop(m.id);
}
function sfuStop() { gen++; for (const k of ['pub', 'sub']) { if (S[k]) { try { S[k].pc.close(); } catch (e) { /* 닫힘 */ } S[k] = null; } } S.mid.clear(); S.q = Promise.resolve(); }

async function recv(m) {
  if (!room || !m || m.id === uid || (m.to && m.to !== uid)) return;
  if (typeof m.nid === 'string' && /^[a-z0-9]{4,12}$/.test(m.nid) && nids.get(m.id) !== m.nid) { nids.set(m.id, m.nid); setTimeout(pics, 0); }
  if (m.host && (m.t === 'hello' || m.t === 'here' || m.t === 'pub')) setTimeout(() => { const P = peers.get(m.id); if (P && !P.host) { P.host = true; layout(); } }, 0);   // 작가(그 자리의 주인)
  if (mode === 'sfu') { try { recvS(m); } catch (e) { console.warn('[cam]', m.t, e); } return; }
  try {
    if (m.t === 'hello') { tx.send({ t: 'here', id: uid, to: m.id, name, nid: cb.nid || null, host: cb.host ? 1 : 0 }); if (uid < m.id) mkPeer(m.id, m.name, true); setTimeout(sendSt, 800); }
    else if (m.t === 'here') { if (uid < m.id) mkPeer(m.id, m.name, true); }
    else if (m.t === 'offer') {
      const P = mkPeer(m.id, m.name, false); await P.pc.setRemoteDescription({ type: 'offer', sdp: m.sdp });
      for (const tr of P.pc.getTransceivers()) { tr.direction = 'sendrecv'; if (tr.receiver.track.kind === 'video') P.vs = tr.sender; else P.as = tr.sender; }
      feed(P); const a = await P.pc.createAnswer(); await P.pc.setLocalDescription(a); tx.send({ t: 'answer', id: uid, to: m.id, sdp: a.sdp }); await flush(P); setTimeout(sendSt, 500);
    }
    else if (m.t === 'answer') { const P = peers.get(m.id); if (P) { await P.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp }); await flush(P); setTimeout(sendSt, 500); } }
    else if (m.t === 'ice') { const P = peers.get(m.id); if (P) await addIce(P, m.c); }
    else if (m.t === 'st') { const P = peers.get(m.id); if (P) { P.cam = !!m.cam; P.T.el.classList.toggle('mic', !!m.mic); show(P); } }
    else if (m.t === 'chat') { const cn = String(m.name || '이웃').slice(0, 20), ct = String(m.text || '').slice(0, 80); say(cn, ct); keep(cn, ct); if (cb.chat) cb.chat(cn, ct); }
    else if (m.t === 'bye') drop(m.id);
  } catch (e) { console.warn('[cam]', m.t, e); }
}

function fake() {
  const cv = document.createElement('canvas'); cv.width = 240; cv.height = 320; const c = cv.getContext('2d'), hue = parseInt(uid, 36) % 360; let k = 0;
  const draw = () => { k++; c.fillStyle = `hsl(${hue},45%,42%)`; c.fillRect(0, 0, 240, 320); c.fillStyle = '#F3F1EA'; c.beginPath(); c.arc(120 + Math.sin(k / 6) * 60, 150 + Math.cos(k / 9) * 40, 34, 0, 6.3); c.fill(); c.fillStyle = '#fff'; c.font = '700 26px sans-serif'; c.textAlign = 'center'; c.fillText(name, 120, 270); c.font = '16px sans-serif'; c.fillText('시험 영상 ' + k, 120, 300); };
  draw(); fakeId = setInterval(draw, 100); return cv.captureStream(10);
}
function fakeMic() { const ac = new (window.AudioContext || window.webkitAudioContext)(), o = ac.createOscillator(), g = ac.createGain(), d = ac.createMediaStreamDestination(); g.gain.value = 0.001; o.connect(g); g.connect(d); o.start(); return d.stream; }
async function camOn() {
  try { local.cam = FAKE ? fake() : await navigator.mediaDevices.getUserMedia({ video: { facingMode: local.facing, width: { ideal: 480 }, height: { ideal: 640 }, frameRate: { ideal: 15, max: 20 } }, audio: false }); }
  catch (e) { local.cam = null; note('카메라를 켤 수 없어요. 카메라 권한을 확인해 주세요'); return; }
  myT.v.srcObject = local.cam; myT.el.classList.remove('off'); myT.v.play().catch(() => {}); peers.forEach(feed); pubEnsure(); sendSt();
  bCam.classList.add('on'); bFlip.disabled = FAKE;
}
function camOff() { if (!local.cam) return; clearInterval(fakeId); local.cam.getTracks().forEach(t => t.stop()); local.cam = null; myT.v.srcObject = null; myT.el.classList.add('off'); pics(); peers.forEach(feed); pubFeed(); sendSt(); bCam.classList.remove('on'); bFlip.disabled = true; }
async function flip() { if (!local.cam || FAKE) return; local.facing = local.facing === 'environment' ? 'user' : 'environment'; local.cam.getTracks().forEach(t => t.stop()); local.cam = null; await camOn(); }
async function micOn() {
  try { local.mic = FAKE ? fakeMic() : await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false }); }
  catch (e) { local.mic = null; note('마이크를 켤 수 없어요. 마이크 권한을 확인해 주세요'); return; }
  peers.forEach(feed); pubEnsure(); sendSt(); myT.el.classList.add('mic'); bMic.classList.add('on');
}
function micOff() { if (!local.mic) return; local.mic.getTracks().forEach(t => t.stop()); local.mic = null; peers.forEach(feed); pubFeed(); sendSt(); myT.el.classList.remove('mic'); bMic.classList.remove('on'); }

function subSet() { if (!subT) return; const n = peers.size + 1; subT.textContent = cb.date ? (n > 1 ? (cb.group ? n + '명이 함께 떠요' + (leftTx ? ' · ' + leftTx : '') : leftTx ? (cb.peer ? cb.peer + ' 님과 · ' : '') + leftTx : '함께 뜨는 중') : '뜨친을 기다리고 있어요') : n > 1 ? n + '명 함께 뜨는 중' : '아직 혼자 앉아 있어요'; }
export const Cam = {
  get room() { return room; }, get uid() { return uid; },
  join(id, nm, callbacks = {}) {
    if (room === id) return; if (room) Cam.leave();
    if (!window.RTCPeerConnection) { if (callbacks.note) callbacks.note('이 기기에서는 카메라로 함께 뜨기를 쓸 수 없어요'); return; }
    ui(); room = id; name = String(nm || '나').slice(0, 20); cb = callbacks; leftTx = ''; clearTimeout(leftT); box.querySelector('#camLeft').style.display = 'none'; focusId = null; pages.innerHTML = ''; big.innerHTML = ''; row.innerHTML = ''; sayBox.innerHTML = ''; startBox.hidden = false; box.classList.add('start'); grid = false; focusNow = null; newB.style.display = 'none'; typeBox.classList.remove('on'); box.classList.remove('typing'); typeIn.value = '';
    { const dt = !!cb.date, q = s => box.querySelector(s); talk.length = 0; box.classList.toggle('date', dt); q('#camMore').hidden = !dt; q('#camMenu2').classList.remove('on');   // 온라인 함뜨 방(뜨친 둘만): 글귀와 … 단추가 다르다
      q('#camStart h3').textContent = dt ? '뜨친과 함께 뜨는 자리예요' : '함께 뜨는 자리예요'; q('#camStart p').innerHTML = dt ? '카메라를 켜면 손과 뜨개만 비춰 주세요.<br>켜지 않으면 내 캐릭터가 보여요.' : '손과 뜨개만 비춰 주세요.<br>같은 자리에 앉은 이웃에게만 보여요.';
      if (dt && cb.warn) { const wn = document.createElement('b'); wn.style.cssText = 'display:block;margin-top:8px;color:#F6E7A6'; wn.textContent = cb.warn; q('#camStart p').appendChild(wn); } q('#camBlk').style.display = cb.block ? '' : 'none';
      q('#camGo').textContent = dt ? '카메라 켜고 시작하기' : '카메라 켜고 함께 뜨기'; q('#camSkip').textContent = dt ? '캐릭터로 시작하기' : '켜지 않고 구경만 하기'; /* 두 버튼은 같은 크기·같은 모양(2026-12-08 대표) */ bChat.lastChild.textContent = dt ? '뜨친에게 말하기' : '이웃에게 말하기'; typeIn.placeholder = dt ? '뜨친에게 말하기' : '같은 자리 이웃에게 말하기'; }
    titleT.textContent = String(cb.title || '함께 뜨는 자리').slice(0, 30); myT = tile(name, true, 'me'); box.classList.add('on'); hostCam(true); requestAnimationFrame(() => requestAnimationFrame(() => { if (room === id) box.classList.add('in'); }));
    const go = () => { if (room !== id || tx) return; tx = openTx(id, recv, () => { if (room === id && tx) tx.send({ t: 'hello', id: uid, name, sid: null, nid: cb.nid || null, host: cb.host ? 1 : 0 }); });
      if (cb.cap) setTimeout(() => { if (room === id && peers.size >= cb.cap) { if (cb.note) cb.note('자리가 가득 찼어요. 잠시 뒤 다시 와 주세요'); (cb.leave || Cam.leave)(); } }, 2500); };   // 자리 한도(작가 자리 20명 — 서버 값)
    mode = 'p2p'; count();
    if (parentSb()) fn('cfg').then(r => { if (room === id) mode = r && r.on ? 'sfu' : 'p2p'; if (mode === 'sfu') return fn('ice').then(x => { if (x && Array.isArray(x.iceServers) && x.iceServers.length) ICE = x.iceServers; }); }).catch(() => {}).then(go);   // 통신사 망처럼 바로 이어지지 않는 곳은 중계 길(TURN)로 돌아간다
    else go();
  },
  leave() {
    if (!room) return; const mn = box && box.querySelector('#camMenu'); if (mn) mn.classList.remove('on'); const m2 = box && box.querySelector('#camMenu2'); if (m2) m2.classList.remove('on'); try { tx.send({ t: 'bye', id: uid }); } catch (e) { /* 끊긴 뒤 */ }
    camOff(); micOff(); for (const id of [...peers.keys()]) drop(id); nids.clear(); sfuStop(); const t = tx; tx = null; room = null; setTimeout(() => { try { t.close(); } catch (e) { /* 이미 닫힘 */ } }, 150); box.classList.remove('on', 'in', 'focus', 'typing', 'start'); hostCam(false); focusId = null; if (document.activeElement === typeIn) typeIn.blur();
  },
  left(mins, flash) { if (!room || !box) return; leftTx = mins == null ? '' : mins + '분 남았어요'; subSet();   // 하루 30분(시안 friend_knit_limit_v1): 제목 아래 남은 시간 + 5분·1분 전 노란 알림
    if (flash) { const e = box.querySelector('#camLeft'); e.textContent = flash; e.style.display = 'block'; clearTimeout(leftT); leftT = setTimeout(() => { e.style.display = 'none'; }, 6000); } },
  chat(text) { if (room && tx) tx.send({ t: 'chat', id: uid, name, text: String(text).slice(0, 80) }); },
  debug() { return { room, uid, mode, pub: S.pub && { sid: !!S.pub.sid, ready: S.pub.ready, state: S.pub.pc.connectionState }, sub: S.sub && { state: S.sub.pc.connectionState, mids: S.mid.size, last: S.last }, tx: tx && tx.kind, cam: !!local.cam, mic: !!local.mic, peers: [...peers.values()].map(P => ({ id: P.id, state: P.pc ? P.pc.connectionState : 'sfu', ice: P.pc ? P.pc.iceConnectionState : '', sid: !!P.sid, dead: !!P.dead, tracks: P.ms.getTracks().map(t => t.kind + ':' + t.readyState + (t.muted ? ':muted' : '')), w: P.T.v.videoWidth, off: P.T.el.classList.contains('off'), cam: P.cam, tries: P.tries })) }; },
};
addEventListener('pagehide', () => Cam.leave());
setInterval(() => { if (room) pics(); }, 3000);
window.__cam = Cam;
