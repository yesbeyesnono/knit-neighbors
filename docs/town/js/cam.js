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
function hostFull(on) { try { if (window.KN_TOWN_COVER) window.KN_TOWN_COVER(!!on); } catch (e) {} try { if (window.parent !== window) window.parent.document.body.classList.toggle('towncamfull', !!on); } catch (e) { /* 시안 */ } }   // 함께 뜨기 화면이 꽉 찼을 때 앱의 아래 메뉴를 감춤(혼자 기다리는 카드일 때는 그대로)
function hostCam(on) { try { if (window.parent !== window) window.parent.document.body.classList.toggle('towncam', on); } catch (e) { /* 시안 */ } }   // 앱의 위 오른쪽 마이 버튼이 마이크 버튼을 가리지 않게
function parentSb() { try { return (window.parent !== window && window.parent.KN_TOWN_SB) || null; } catch (e) { return null; } }
function openTx(id, recv, ready, lock) {
  const sb = parentSb();
  if (sb) {
    const ch = sb.channel('town-cam:' + (parentTest() ? 'test:' : '') + id, { config: { private: !!lock || /^g?date:/.test(id), broadcast: { self: false } } });   // 온라인 함뜨 방은 잠긴 채널 — 약속한 두 사람만(schema 193) · 마을 탁자는 서버 값 lock 을 켠 뒤부터(schema 269)
    ch.on('broadcast', { event: 'm' }, e => recv(e.payload)).subscribe(st => { if (st === 'SUBSCRIBED') ready(); });
    return { kind: 'server', send: m => ch.send({ type: 'broadcast', event: 'm', payload: m }), close: () => sb.removeChannel(ch) };
  }
  const bc = new BroadcastChannel('kn-town-cam:' + id); bc.onmessage = e => recv(e.data); setTimeout(ready, 0);
  return { kind: 'tab', send: m => bc.postMessage(m), close: () => bc.close() };
}

// 화면(시안 friend_knit_full_v1 · friend_knit_full_multi_v1, 2026-12-10 대표): 영상이 화면 끝까지. 평소에는 위 알약(남은 시간)과 작은 창 줄(오른쪽 세로, 세 개까지)만 보이고,
// 화면을 누르면 아래 버튼 줄(마이크·카메라·글·고르게·더 보기·나가기)이 4초 나왔다 사라진다. 글 칸은 [글]을 눌러야 아래에서 올라온다(영상 위에 얹지 않는다). 신고·차단은 [더 보기] 안.
const CSS = `#camBox{--st:max(10px,max(env(safe-area-inset-top),var(--kst,0px)));--sb:max(10px,max(env(safe-area-inset-bottom),var(--ksb,0px)));position:fixed;inset:0;z-index:35;display:none;flex-direction:column;background:#111;color:#fff;font-family:"Noto Sans KR",sans-serif;opacity:0;transform:translateY(18px);transition:opacity .28s,transform .28s;-webkit-user-select:none;user-select:none}
#camBox.on{display:flex}#camBox.in{opacity:1;transform:none}#camBox button{cursor:pointer}
#camBox.date{z-index:9990}
.cic{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
#camMain{position:relative;flex:1;min-height:0;background:#111;overflow:hidden}
#camPill{position:absolute;left:12px;top:calc(var(--st) + 4px);z-index:4;max-width:calc(100% - 130px);display:flex;align-items:center;gap:7px;background:#3E6B48;color:#fff;border-radius:99px;padding:7px 14px 7px 12px;font:700 13px "Noto Sans KR";pointer-events:none;box-shadow:0 2px 8px rgba(0,0,0,.25)}
#camPill:before{content:"";flex:none;width:8px;height:8px;border-radius:50%;background:currentColor;opacity:.9}#camPill span{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#camPill.warn{background:#F6E7A6;color:#4a3d06}
#camDbg{position:absolute;left:8px;right:8px;top:calc(var(--st) + 44px);z-index:9;max-height:60%;overflow:auto;margin:0;background:rgba(0,0,0,.82);color:#DDE8D6;border-radius:12px;padding:10px;font:11px/1.45 monospace;white-space:pre-wrap;word-break:break-all}
#camBox.start #camPill,#camBox.start #camBar,#camBox.start #camCol,#camBox.start #camPeek{display:none!important}
#camStart{position:absolute;inset:0;z-index:5;background:#2b4034;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:0 28px;text-align:center}#camStart[hidden]{display:none}
#camStart h3{margin:0;font-size:18px}#camStart p{margin:0;font-size:13px;line-height:1.6;color:#DDE8D6}
#camBack{position:absolute;left:12px;top:calc(var(--st) + 4px);display:flex;align-items:center;gap:2px;border:0;border-radius:18px;background:rgba(255,255,255,.14);color:#fff;padding:9px 13px 9px 8px;font:700 12.5px "Noto Sans KR"}#camBack svg{width:16px;height:16px}
#camWho{display:flex;gap:6px;flex-wrap:wrap;justify-content:center}#camWho span{background:rgba(255,255,255,.14);border-radius:12px;padding:3px 10px;font-size:12px}#camWho em{font-style:normal;font-weight:800;font-size:10.5px;background:#DDE8D6;color:#22362A;border-radius:8px;padding:1px 6px;margin-left:5px}#camWait{display:none;margin:0;font-size:13px;line-height:1.6;color:#DDE8D6}#camWait b{display:block;font-size:15px;color:#fff}#camStart.wait #camWait{display:block}#camStart.wait #camGo,#camStart.wait #camSkip,#camStart.wait p{display:none}
#camGo,#camSkip{width:100%;max-width:320px;border:0;border-radius:16px;background:#fff;color:#22362A;padding:14px 0;font:800 15px "Noto Sans KR"}#camGo{margin-top:6px}
#camInv{display:none;width:100%;max-width:320px;border:0;border-radius:16px;background:#fff;color:#22362A;padding:14px 0;margin-top:6px;font:800 15px "Noto Sans KR"}#camStart.wait.inv #camInv{display:block}#camSent{display:none;max-width:320px;background:rgba(255,255,255,.1);border-radius:12px;padding:8px 14px;font-size:12.5px;line-height:1.5;color:#DDE8D6}#camStart.wait #camSent:not(:empty){display:block}   /* [이정표 #1-39] 혼자 기다릴 때 뜨친 초대 */
/* 혼자 앉았을 때는 마을을 가리지 않는다(2026-12-16 대표 확정 시안 town_seat_wait_v1 A·B) — 아래 흰 카드만, 이웃이 앉으면 위에 노란 줄 */
#camBox.lite.start{background:transparent;pointer-events:none}#camBox.lite.start>:not(#camStart){visibility:hidden}#camBox.lite.start #camStart{visibility:visible}
#camBox.lite #camStart{inset:auto 12px calc(var(--sb) + 4px) 12px;background:#fff;color:#22362A;border-radius:20px;padding:14px;gap:8px;flex-flow:row wrap;justify-content:flex-start;text-align:left;pointer-events:auto;box-shadow:0 6px 22px rgba(0,0,0,.28)}
#camBox.lite #camStart h3{width:100%;font-size:15px}#camBox.lite #camStart p{display:none}#camBox.lite #camWho{width:100%;justify-content:flex-start}#camBox.lite #camWho span{background:#DDE8D6}#camBox.lite #camStart.wait #camWho{display:none}
#camBox.lite #camWait{width:100%;color:#55604F;font-size:12.5px}#camBox.lite #camSent{width:100%;max-width:none;box-sizing:border-box;background:#F3F1EA;color:#55604F}
#camBox.lite #camInv,#camBox.lite #camSkip{flex:1 1 0;width:auto;max-width:none;margin:0;background:#3E6B48;color:#fff;padding:12px 0;border-radius:14px;font-size:14px}
#camBox.lite #camBack{position:static;order:9;flex:0 0 100px;justify-content:center;background:#DDE8D6;color:#22362A;padding:12px 0;border-radius:14px;font:800 14px "Noto Sans KR"}#camBox.lite #camBack svg{display:none}#camBox.lite #camInv+#camSent{order:10}
#camCome{display:none}#camBox.lite #camStart:not(.wait) #camCome{display:flex;position:fixed;left:12px;right:12px;top:calc(var(--st) + 50px);align-items:center;gap:10px;background:#F6E7A6;color:#22362A;border-radius:18px;padding:12px 14px;box-shadow:0 6px 22px rgba(0,0,0,.28);text-align:left}
#camCome div{flex:1;min-width:0}#camCome b{display:block;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#camCome small{font-size:12px;color:#55604F}#camCome button{flex:none;border:0;border-radius:12px;background:#3E6B48;color:#fff;padding:10px 13px;font:800 13px "Noto Sans KR"}
#camPages{position:absolute;inset:0;display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none}#camPages::-webkit-scrollbar{display:none}
.cpg{flex:none;width:100%;height:100%;scroll-snap-align:start;display:grid;gap:3px}
.cpg.n1{grid-template:1fr/1fr}.cpg.n2{grid-template:1fr 1fr/1fr}.cpg.n3,.cpg.n4{grid-template:1fr 1fr/1fr 1fr}.cpg.n3 .ct:first-child{grid-column:1/3}.cpg.n6{grid-template:1fr 1fr 1fr/1fr 1fr}
#camBig{position:absolute;inset:0;display:none}#camBox.focus #camBig{display:block}#camBox.focus #camPages{display:none}
#camCol{position:absolute;right:10px;top:calc(var(--st) + 2px);z-index:3;display:none;flex-direction:column;align-items:flex-end;gap:8px;--tw:78px;--th:106px}#camBox.focus #camCol{display:flex}#camBox.duo #camCol{--tw:96px;--th:136px}
#camRow{display:flex;flex-direction:column;gap:8px;max-height:calc(var(--th)*3 + 16px);overflow-y:auto;scrollbar-width:none;border-radius:14px;overscroll-behavior:contain}#camRow::-webkit-scrollbar{display:none}
#camRow .ct{flex:none;width:var(--tw);height:var(--th);border-radius:14px;outline:2px solid rgba(255,255,255,.8);outline-offset:-2px}#camRow .ct.me{outline:2.5px solid #F6E7A6;outline-offset:-2.5px}
#camRow .ct b{font-size:10px;left:5px;top:5px;padding:1px 7px;max-width:calc(100% - 10px)}#camRow .ct i{font-size:9px}#camRow .ct u{display:none}
#camRowN{display:none;border:0;border-radius:99px;background:rgba(34,54,42,.82);color:#fff;width:var(--tw);padding:5px 0;font:700 11.5px "Noto Sans KR"}
#camHint{position:absolute;left:50%;transform:translateX(-50%);bottom:22px;z-index:2;background:rgba(0,0,0,.5);border-radius:12px;padding:4px 10px;font-size:11.5px;font-weight:700;display:none;pointer-events:none;white-space:nowrap}
#camDots{position:absolute;left:0;right:0;bottom:8px;display:flex;justify-content:center;gap:5px;z-index:2;pointer-events:none}#camDots i{width:6px;height:6px;border-radius:50%;background:rgba(255,255,255,.45)}#camDots i.on{background:#fff}#camBox.focus #camDots{display:none}
.ct{position:relative;overflow:hidden;min-width:0;min-height:0;width:100%;height:100%;background:linear-gradient(#3d5947,#2b4034)}
.ct.me{outline:3px solid #F6E7A6;outline-offset:-3px}
.ct video{width:100%;height:100%;object-fit:cover;display:block;background:#22362A}.ct.off video{visibility:hidden}.ct.fit video{object-fit:contain}.ct.wait i{display:grid}
.ct img.av{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:center bottom;display:none;pointer-events:none}.ct.off.pic img.av{display:block}
.ct.off.pic i{inset:36px auto auto 8px;display:block;background:rgba(0,0,0,.45);border-radius:10px;padding:2px 8px;font-size:10.5px;line-height:1.5;color:#fff}.ct.pic i br{display:none}#camRow .ct.pic i{display:none}
.ct i{position:absolute;inset:0;display:none;place-items:center;color:#DDE8D6;font:600 12px "Noto Sans KR";font-style:normal;text-align:center;line-height:1.5}.ct.off i{display:grid}
.ct b{position:absolute;left:8px;top:8px;max-width:70%;background:rgba(0,0,0,.5);color:#fff;border-radius:10px;padding:2px 9px;font-size:12px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ct u{position:absolute;right:8px;top:8px;width:20px;height:20px;border-radius:50%;background:#4CC36B;display:none;text-decoration:none}.ct.mic u{display:block}
#camBig .ct.me,.cpg.n1 .ct.me{outline:0}
#camBig .ct b{left:14px;top:calc(var(--st) + 46px);background:none;padding:0;border-radius:0;font-size:17px;font-weight:800;text-shadow:0 1px 4px rgba(0,0,0,.6);max-width:calc(100% - 140px)}
#camBig .ct.host b{background:#F6E7A6;color:#22362A;text-shadow:none;border-radius:99px;padding:3px 12px;font-size:13.5px}#camBig .ct.host b:before{content:"작가 · "}
#camBig .ct u{right:auto;left:14px;top:calc(var(--st) + 51px);width:16px;height:16px}#camBig .ct.mic b{left:37px}
#camBig .ct.off.pic i{inset:calc(var(--st) + 80px) auto auto 14px}
.cpg .ct:first-child b{top:calc(var(--st) + 46px)}.cpg .ct:first-child.off.pic i{inset:calc(var(--st) + 74px) auto auto 8px}.cpg .ct:first-child u{top:calc(var(--st) + 6px)}
.cpg.n4 .ct:nth-child(2) b,.cpg.n6 .ct:nth-child(2) b{top:calc(var(--st) + 46px)}.cpg.n4 .ct:nth-child(2) u,.cpg.n6 .ct:nth-child(2) u{top:calc(var(--st) + 6px)}
#camBar{position:absolute;left:0;right:0;bottom:0;z-index:4;display:flex;justify-content:center;gap:10px;padding:44px 8px calc(var(--sb) + 22px);pointer-events:none}
#camBar:before{content:"";position:absolute;inset:0;background:linear-gradient(transparent,rgba(0,0,0,.55));opacity:0;transition:opacity .25s}#camBox.bar #camBar:before{opacity:1}
.cbt{position:relative;flex:none;width:50px;height:50px;border-radius:50%;border:0;padding:0;display:grid;place-items:center;background:rgba(40,40,40,.74);color:#fff;opacity:0;pointer-events:none;transition:opacity .25s}.cbt[hidden]{display:none}
.cbt:after{content:attr(data-l);position:absolute;left:-8px;right:-8px;top:54px;text-align:center;font:500 10px "Noto Sans KR";color:rgba(255,255,255,.88);white-space:nowrap;opacity:0;transition:opacity .25s}
#camBox.bar .cbt,#camMic:not(.on),#camOn:not(.on){opacity:1;pointer-events:auto}#camBox.bar .cbt:after{opacity:1}
.cbt.on .sl{display:none}.cbt.wh{background:#fff;color:#22362A}.cbt.end{background:#D9412F}
.cbt em{position:absolute;right:0;top:0;width:13px;height:13px;border-radius:50%;background:#E5483A;border:2px solid #fff;display:none}.cbt.new em{display:block}
#camBox.talk #camBar{display:none}
#camPeek{position:absolute;left:12px;right:12px;bottom:calc(var(--sb) + 104px);z-index:4;display:none;border:0;background:rgba(34,54,42,.93);color:#fff;border-radius:16px;padding:11px 14px;font:500 13.5px "Noto Sans KR";text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#camPeek b{color:#F6E7A6;margin-right:7px}#camBox.talk #camPeek{display:none!important}
#camSheet{position:absolute;inset:0;z-index:8;display:none;background:rgba(0,0,0,.45)}#camSheet.on{display:block}
#camSheet div{position:absolute;left:0;right:0;bottom:0;background:#fff;border-radius:22px 22px 0 0;padding:10px 16px calc(var(--sb) + 8px)}#camSheet div:before{content:"";display:block;width:38px;height:4px;border-radius:9px;background:#d6d6d0;margin:0 auto 6px}
#camSheet button{display:flex;align-items:center;gap:10px;width:100%;border:0;border-top:1px solid #eee;background:none;color:#22362A;padding:15px 4px;font:600 15.5px "Noto Sans KR";text-align:left}#camSheet button:first-child{border-top:0}#camSheet button:disabled{opacity:.35}#camSheet .red{color:#C8372B;font-weight:700}#camSheet button[hidden]{display:none}
#camTalk{position:relative;flex:none;display:none;background:#22362A;padding:8px 12px calc(var(--sb) + 2px)}#camBox.talk #camTalk{display:block}#camBox.typing #camTalk{padding-bottom:0}#camBox.start #camTalk{display:none}
#camTalk:before{content:"";display:block;width:38px;height:4px;border-radius:9px;background:rgba(255,255,255,.3);margin:0 auto 8px}
#camSay{display:flex;flex-direction:column;gap:6px;max-height:132px;overflow-y:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:1px 0 3px}#camSay::-webkit-scrollbar{display:none}#camSay:empty{display:none}
#camSay p{margin:0;display:flex;gap:7px;align-items:flex-start;font-size:13px;line-height:1.45;word-break:break-all;flex:none}#camSay p em{flex:none;width:22px;height:22px;border-radius:50%;background:#DDE8D6;color:#22362A;display:grid;place-items:center;font:800 11px "Noto Sans KR";font-style:normal}#camSay p.me em{background:#F6E7A6}#camSay p b{font-weight:700;color:#C9D8C5;margin-right:6px}#camSay p.me b{color:#F6E7A6}#camSay p.nt{color:#b9c7bd;font-size:12px;padding-left:29px}
#camNew{position:absolute;left:50%;transform:translateX(-50%);top:-16px;z-index:3;display:none;border:0;border-radius:99px;background:#fff;color:#22362A;padding:6px 13px;font:800 12px "Noto Sans KR";box-shadow:0 2px 8px rgba(0,0,0,.3)}#camBox.typing #camNew{display:none!important}
#camTalkRow{display:flex;align-items:center;gap:6px;margin-top:4px}#camBox.typing #camTalkRow{display:none}
#camChat{flex:1;min-width:0;height:44px;border-radius:22px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.08);color:#e6ece3;display:flex;align-items:center;gap:8px;padding:0 15px;font:500 13.5px "Noto Sans KR";text-align:left}#camChat .cic{width:18px;height:18px;opacity:.85}
#camShut{flex:none;border:0;background:none;color:#DDE8D6;padding:12px 6px 12px 8px;font:700 13px "Noto Sans KR"}
#camType{display:none;gap:6px;background:#22362A;padding:8px 10px calc(var(--sb) + 2px)}#camType.on{display:flex}
#camBox.kbup #camType{padding-bottom:8px}#camType input{flex:1;min-width:0;border:0;border-radius:22px;padding:11px 15px;font:500 15px "Noto Sans KR";-webkit-user-select:text;user-select:text}#camType button{border:0;border-radius:22px;background:#fff;color:#22362A;padding:0 14px;font:700 13px "Noto Sans KR"}
@media (min-aspect-ratio:1/1){.cpg.n2{grid-template:1fr/1fr 1fr}.cpg.n3{grid-template:1fr/1fr 1fr 1fr}.cpg.n3 .ct:first-child{grid-column:auto}.cpg.n6{grid-template:1fr 1fr/1fr 1fr 1fr}#camStart{padding:0 20%}
#camPill,#camBack{left:max(12px,env(safe-area-inset-left))}#camCol{right:max(10px,env(safe-area-inset-right));--tw:104px;--th:78px}#camBox.duo #camCol{--tw:128px;--th:96px}
.cpg.n2 .ct:nth-child(2) b,.cpg.n3 .ct:nth-child(n+2) b,.cpg.n6 .ct:nth-child(3) b{top:calc(var(--st) + 6px)}
#camTalk,#camType{padding-left:max(12px,env(safe-area-inset-left));padding-right:max(12px,env(safe-area-inset-right))}#camSay{max-height:66px}}
@media (min-width:600px) and (max-aspect-ratio:1/1){#camCol{--tw:102px;--th:136px}#camBox.duo #camCol{--tw:132px;--th:176px}}
@media (min-aspect-ratio:1/1) and (min-height:600px){#camCol{--tw:152px;--th:114px}#camBox.duo #camCol{--tw:184px;--th:138px}}
`;

let focusId = null, grid = false, newB, bGrid, pages, big, row, hint, dots, sayBox, startBox, whoBox, typeBox, typeIn, bChat, pill, rowN, peekB, bTalk, barT = 0, peekT = 0, flashTx = '', leftMin = null;
const out = () => { if (cb.leave) cb.leave(); else Cam.leave(); };
function ui() {
  if (box) return;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  box = document.createElement('div'); box.id = 'camBox';
  box.innerHTML = '<div id="camMain"><div id="camPages"></div><div id="camBig"></div><div id="camCol"><div id="camRow"></div><button id="camRowN"></button></div><div id="camPill"><span></span></div><div id="camHint"></div><div id="camDots"></div><button id="camPeek"></button>'
    + '<div id="camBar"><button id="camMic" class="cbt" data-l="마이크" aria-label="마이크"><svg class="cic" viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/><path class="sl" d="M4 4l16 16"/></svg></button><button id="camOn" class="cbt" data-l="카메라" aria-label="카메라"><svg class="cic" viewBox="0 0 24 24"><rect x="3" y="7" width="12" height="10" rx="2"/><path d="M15 11l6-3v8l-6-3"/><path class="sl" d="M4 4l16 16"/></svg></button><button id="camTalkB" class="cbt" data-l="글" aria-label="글"><svg class="cic" viewBox="0 0 24 24"><path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/></svg><em></em></button><button id="camGrid" class="cbt" data-l="고르게" aria-label="고르게 보기" hidden><svg class="cic" viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg></button><button id="camMore" class="cbt" data-l="더 보기" aria-label="더 보기"><svg class="cic" viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="19" cy="12" r="1.3" fill="currentColor"/></svg></button><button id="camEnd" class="cbt end" data-l="나가기" aria-label="나가기"><svg class="cic" viewBox="0 0 24 24"><path d="M6 12h12" stroke-width="4"/></svg></button></div>'
    + '<div id="camStart"><button id="camBack" aria-label="나가기"><svg class="cic" viewBox="0 0 24 24"><path d="M14 6l-6 6 6 6"/></svg>나가기</button><h3>함께 뜨는 자리예요</h3><div id="camWho"></div><p>손과 뜨개만 비춰 주세요.<br>같은 자리에 앉은 이웃에게만 보여요.</p><div id="camWait"><b>아직 혼자예요</b>이웃이 이 자리에 앉으면 여기에 이름이 나오고<br>그때 함께 뜰 수 있어요</div><button id="camInv">뜨친 초대하기</button><div id="camSent"></div><button id="camGo">카메라 켜고 함께 뜨기</button><button id="camSkip">켜지 않고 구경만 하기</button><div id="camCome"><div><b></b><small>카메라와 마이크는 꺼진 채로 시작해요</small></div><button>함께 뜨기</button></div></div>'
    + '<div id="camSheet"><div><button id="camFlip">카메라 앞뒤 바꾸기</button><button id="camHelp">사용법 보기</button><button id="camRep" class="red">신고하기</button><button id="camBlk" class="red">차단하고 나가기</button></div></div></div>'
    + '<div id="camTalk"><button id="camNew">↓ 새 글</button><div id="camSay"></div><div id="camTalkRow"><button id="camChat"><svg class="cic" viewBox="0 0 24 24"><path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/></svg>이웃에게 말하기</button><button id="camShut">닫기</button></div></div>'
    + '<div id="camType"><input id="camIn" maxlength="80" placeholder="같은 자리 이웃에게 말하기" enterkeyhint="send"><button id="camSend">보내기</button></div>';

  document.body.appendChild(box);
  for (const ev of ['pointerdown', 'pointermove', 'pointerup', 'touchstart', 'touchmove', 'touchend', 'mousedown', 'wheel', 'keydown', 'keyup']) box.addEventListener(ev, e => e.stopPropagation());
  const q = id => box.querySelector(id);
  pages = q('#camPages'); big = q('#camBig'); row = q('#camRow'); hint = q('#camHint'); dots = q('#camDots'); sayBox = q('#camSay'); startBox = q('#camStart'); whoBox = q('#camWho'); pill = q('#camPill'); { let dt = 0; const off = () => clearTimeout(dt); pill.addEventListener('pointerdown', () => { off(); dt = setTimeout(dbgShow, 1200); }); ['pointerup', 'pointerleave', 'pointercancel'].forEach(k => pill.addEventListener(k, off)); pill.addEventListener('contextmenu', e => e.preventDefault()); } rowN = q('#camRowN'); peekB = q('#camPeek'); bTalk = q('#camTalkB'); typeBox = q('#camType'); typeIn = q('#camIn');
  bCam = q('#camOn'); bFlip = q('#camFlip'); bMic = q('#camMic'); bChat = q('#camChat');
  const sheet = q('#camSheet'), shut = () => sheet.classList.remove('on');
  bCam.onclick = () => { barShow(true); if (local.cam) camOff(); else camOn(); }; bMic.onclick = () => { barShow(true); if (local.mic) micOff(); else micOn(); };
  q('#camMore').onclick = () => { bFlip.disabled = !local.cam || FAKE; sheet.classList.add('on'); }; sheet.onclick = e => { if (e.target === sheet) shut(); };
  bFlip.onclick = () => { shut(); flip(); }; q('#camHelp').onclick = () => { shut(); if (cb.guide) cb.guide(); };
  q('#camRep').onclick = () => { shut(); if (cb.report) cb.report(talk.slice()); }; q('#camBlk').onclick = () => { shut(); if (cb.block) cb.block(); };
  q('#camEnd').onclick = out; q('#camBack').onclick = out;
  bTalk.onclick = () => talkSet(true); q('#camShut').onclick = () => talkSet(false); peekB.onclick = () => talkSet(true);
  rowN.onclick = () => row.scrollBy({ top: row.clientHeight, behavior: 'smooth' });
  q('#camGo').onclick = () => { startBox.hidden = true; box.classList.remove('start'); hush(); barShow(true); camOn(); }; q('#camCome button').onclick = () => q('#camSkip').click(); q('#camInv').onclick = () => { if (cb.invite) cb.invite(); }; q('#camSkip').onclick = () => { startBox.hidden = true; box.classList.remove('start'); hush(); barShow(true); };
  newB = q('#camNew'); bGrid = q('#camGrid'); const bottom = () => { sayBox.scrollTop = sayBox.scrollHeight; newB.style.display = 'none'; };
  newB.onclick = bottom; sayBox.addEventListener('scroll', () => { if (sayBox.scrollHeight - sayBox.scrollTop - sayBox.clientHeight < 24) newB.style.display = 'none'; }, { passive: true });
  bGrid.onclick = () => { grid = !grid; layout(); barShow(true); };   // 여럿일 때: 고르게 나눠 보기 ↔ 한 사람 크게
  /* 글 칸을 자판 바로 위에(2026-12-21 서포터즈 후기 — 자판이 화면을 덮는 기기에서 글 칸이 자판 밑에 가려 잘렸음): 마을의 [말하기]와 같은 방식으로 자판이 덮은 높이를 재서 화면을 그만큼 줄인다. 화면이 스스로 줄어드는 기기는 0 */
  { let W = window, F = null; try { if (window.parent !== window && window.parent.visualViewport) { W = window.parent; F = window.frameElement; } } catch (e) { W = window; F = null; }
    const vv = W.visualViewport; let tk = 0, last = -1;
    const kb = () => { let h = 0; try { h = (F ? F.getBoundingClientRect().bottom : W.innerHeight) - (vv.offsetTop + vv.height); } catch (e) {} h = Math.max(0, Math.round(h)); if (h !== last) { last = h; box.style.bottom = h ? h + 'px' : ''; box.classList.toggle('kbup', h > 0); sayBox.scrollTop = sayBox.scrollHeight; } };
    const stop = () => { clearInterval(tk); tk = 0; last = -1; box.style.bottom = ''; box.classList.remove('kbup'); };
    if (vv) { vv.addEventListener('resize', () => { if (tk) kb(); });
      typeIn.addEventListener('focus', () => { kb(); clearInterval(tk); tk = setInterval(() => { if (document.activeElement === typeIn) kb(); else stop(); }, 100); });
      typeIn.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== typeIn) stop(); }, 160)); } }
  const typing = on => { typeBox.classList.toggle('on', on); box.classList.toggle('typing', on); if (on) { typeIn.focus(); sayBox.scrollTop = sayBox.scrollHeight; } };   // 글 쓰는 동안에는 버튼 줄을 감추고, 입력 칸을 벗어나면 되돌린다
  bChat.onclick = () => typing(true); typeIn.addEventListener('blur', () => { typedAt = Date.now(); }); typeIn.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== typeIn) typing(false); }, 200));
  let busy = false;
  const send = async () => { const t = typeIn.value.trim().slice(0, 80); if (!t || busy) return;
    if (cb.save) { busy = true; let ok = false; try { ok = await cb.save(t); } catch (e) { ok = false; } busy = false; if (!ok) return; }   // 함뜨 방: 대화방에 저장된 글만 보낸다
    typeIn.value = ''; Cam.chat(t); say('나', t, true); keep(name, t); if (cb.chat) cb.chat(name, t); typeIn.blur(); typing(false); };
  q('#camSend').onclick = () => send(); typeIn.addEventListener('keydown', e => { if (e.key === 'Enter') send(); });
  box.addEventListener('click', () => { box.querySelectorAll('video').forEach(v => { if (v.srcObject && v.paused) v.play().catch(() => {}); }); }, true);   // 소리가 저절로 재생되지 않는 기기: 화면을 누르면 다시 재생
  pages.addEventListener('scroll', marks, { passive: true }); pages.addEventListener('scroll', look, { passive: true }); row.addEventListener('scroll', look, { passive: true });
}
function tile(nm, mine, id) {
  const el = document.createElement('div'); el.className = 'ct off' + (mine ? ' me' : ''); el.innerHTML = '<img class="av" alt=""><video playsinline autoplay></video><i>카메라 <br>꺼짐</i><u></u><b></b>';
  el.querySelector('b').textContent = nm; const v = el.querySelector('video'); v.muted = !!mine; el.onclick = () => { if (box.classList.contains('typing') || document.activeElement === typeIn || Date.now() - typedAt < 500) { typeIn.blur(); return; }
    if (box.classList.contains('talk')) { talkSet(false); return; }   // 글 칸이 열려 있으면 닫기만
    if (el.parentNode === row) { pick(id); return; }   // 작은 창 → 그 사람이 큰 칸으로
    if (peers.size >= 1 && !focusNow && box.classList.contains('bar')) { pick(id); return; }   // 고르게 보기: 버튼이 보일 때 칸을 누르면 그 사람 크게
    barShow(!box.classList.contains('bar')); };   /* 글을 쓰다가 화면을 누르면 자판만 내린다(칸을 키우지 않는다) */
  const T = { el, v }; v.addEventListener('resize', () => fitV(T)); v.addEventListener('loadedmetadata', () => fitV(T));
  return T;
}
// 가로로 찍힌 영상을 세로 칸에(또는 세로 영상을 가로 칸에) 꽉 채우면 가운데만 크게 잘려 보인다 — 그럴 때는 통째로 보여 준다(2026-12-17 대표: 옆으로 세우면 확대돼 보임)
function fitV(T) { const vw = T.v.videoWidth, vh = T.v.videoHeight, r = T.el.getBoundingClientRect(); if (!vw || !vh || !r.width || !r.height) return; T.el.classList.toggle('fit', (vw > vh * 1.2 && r.height > r.width * 1.2) || (vh > vw * 1.2 && r.width > r.height * 1.2)); }
const fitAll = () => requestAnimationFrame(() => { if (!room || !myT) return; fitV(myT); for (const P of peers.values()) fitV(P.T); });
let typedAt = 0;
function barShow(on) { if (!box) return; clearTimeout(barT); box.classList.toggle('bar', !!on); if (on) barT = setTimeout(() => { if (box) box.classList.remove('bar'); }, 4000); }   // 버튼 줄은 4초 뒤 스스로 숨는다(꺼 둔 마이크·카메라 버튼만 남는다)
function talkSet(on) { if (!box) return; box.classList.toggle('talk', !!on); if (on) { barShow(false); bTalk.classList.remove('new'); clearTimeout(peekT); peekB.style.display = 'none'; sayBox.scrollTop = sayBox.scrollHeight; newB.style.display = 'none'; } else if (document.activeElement === typeIn) typeIn.blur(); look(); }
function peek(nm, t) {   // 글 칸이 닫혀 있을 때 온 글: 한 줄이 잠깐 보이고 글 버튼에 빨간 점
  if (!box || box.classList.contains('talk') || box.classList.contains('start')) return; peekB.textContent = ''; if (nm) { const b = document.createElement('b'); b.textContent = nm; peekB.appendChild(b); bTalk.classList.add('new'); }
  peekB.appendChild(document.createTextNode(t)); peekB.style.display = 'block'; barShow(true); clearTimeout(peekT); peekT = setTimeout(() => { peekB.style.display = 'none'; }, 4000); }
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
  bGrid.hidden = peers.size < 2; bGrid.classList.toggle('wh', grid); box.classList.toggle('duo', peers.size === 1); for (const P of peers.values()) P.T.el.classList.toggle('host', !!P.host);
  // 한 사람 크게 + 나머지는 오른쪽 세로 줄(둘이면 상대가 크게, 내 창이 맨 위, 세 개까지 보이고 나머지는 밀어서). [고르게]를 켜면 똑같이 나눠 보기
  focusNow = (peers.size < 1 || grid) ? null : (focusId || ([...peers.values()].find(P => P.host) || {}).id || peers.keys().next().value);   // 작가가 있으면 작가가 처음부터 큰 칸
  const ps = [...peers.values()].map(P => P.T.el), all = ps.slice(0, 5).concat([myT.el], ps.slice(5)), old = [...pages.children];   // 나는 첫 화면의 마지막 칸
  box.classList.toggle('focus', !!focusNow);
  if (focusNow) { const f = focusNow === 'me' ? myT.el : peers.get(focusNow).T.el, rest = ps.filter(e => e !== f); if (f !== myT.el) rest.unshift(myT.el);   // 내 창은 늘 줄의 맨 위
    big.appendChild(f); rest.forEach(e => row.appendChild(e)); rowN.style.display = rest.length > 3 ? 'block' : 'none'; rowN.textContent = '＋' + (rest.length - 3) + '명'; }
  else for (let i = 0; i < all.length; i += 6) { const g = all.slice(i, i + 6), pg = document.createElement('div'); pg.className = 'cpg n' + (g.length <= 4 ? Math.max(1, g.length) : 6); g.forEach(e => pg.appendChild(e)); pages.appendChild(pg); }
  old.forEach(e => e.remove()); marks();
  box.querySelectorAll('video').forEach(v => { if (v.srcObject) v.play().catch(() => {}); });   // 자리를 옮기면 멈추는 기기가 있다
  subSet();
  pics(); look();
  who(); fitAll();
}
// 함께 뜨는 자리(마을): 혼자면 바로 들어가지 않고 이 목록에서 기다린다. 같은 자리에 앉은 사람과 내 뜨친인지는 서버가 알려 준다(town_seat, schema 221 — 2026-12-14 대표 [이정표 #1-7])
let srv = null, seatT = 0, aloneT = 0, had = false, quickT = 0, sentAt = 0;
let lite = false, hs = true;   // lite: 탁자 자리의 시작·대기 화면을 마을 위 작은 카드로(시안 town_seat_wait_v1). hs: 마을 음악을 멈춰 둔 상태인지
const hush = () => { const w = !(lite && startBox && !startBox.hidden); hostFull(!!room && w); if (w !== hs) { hs = w; if (cb.hush) cb.hush(w); } };
// 함께 뜬 이웃과 시간(이름별 초) — 일어난 뒤 '함께 떠서 즐거웠어요' 창에 쓴다(2026-12-16 시안 town_friend_easy_v1 B). 방 화면에 들어와 있는 동안만 센다
const met = new Map(); let metT = 0;
const metTick = () => { if (!room || !cb.seat || !startBox || !startBox.hidden) return; for (const P of peers.values()) { const n = P.T.el.querySelector('b').textContent; if (n && n !== '이웃') met.set(n, (met.get(n) || 0) + 5); } };
function who() {
  if (!whoBox || !room) return;
  const list = (srv || []).map(x => ({ n: String((x && x.n) || '이웃').slice(0, 20), f: !!(x && x.f) })), names = new Set(list.map(x => x.n));
  for (const P of peers.values()) { const n = P.T.el.querySelector('b').textContent; if (!names.has(n)) { names.add(n); list.push({ n, f: false }); } }   // 서버 목록에 아직 없는 이웃(방금 앉은 분)도 이름만
  whoBox.innerHTML = ''; for (const x of list) { const c = document.createElement('span'); c.textContent = x.n; if (x.f) { const e = document.createElement('em'); e.textContent = '뜨친'; c.appendChild(e); } whoBox.appendChild(c); }
  const me = document.createElement('span'); me.textContent = '나'; whoBox.appendChild(me);
  startBox.classList.toggle('wait', !!cb.seat && !list.length && peers.size < 1);
  if (lite) { startBox.querySelector('h3').textContent = list.length ? '이웃이 같은 탁자에 앉았어요' : '혼자 뜨는 중이에요'; if (list.length) startBox.querySelector('#camCome b').textContent = list[0].n + (list.length > 1 ? ' 님 외 ' + (list.length - 1) + '명이 앉아 있어요' : ' 님이 앉았어요'); }
}
function seatPoll() {
  clearTimeout(seatT); const sb = parentSb(), r0 = room; if (!r0 || !cb.seat || !sb) return;
  sb.rpc('town_seat', { p_seat: r0 }).then(r => { if (room === r0 && r && !r.error && Array.isArray(r.data)) { srv = r.data; who();
      if (startBox.hidden && !had && peers.size < 1 && !srv.length) backToWait(); } }).catch(() => {})
    .then(() => { if (room !== r0 || startBox.hidden || !sentAt || Date.now() - sentAt > 6e5) return; return sb.rpc('town_seat_coming').then(r => { if (room === r0 && r && !r.error && Array.isArray(r.data) && r.data.length) box.querySelector('#camSent').textContent = r.data.map(n => String(n).slice(0, 20)).join(' · ') + ' 님이 오고 있어요'; }, () => {}); })   /* 초대받은 뜨친이 [가기]를 누르면 한 줄(schema 234) */   /* [이정표 #1-38] 탁자 창을 본 뒤 들어오는 사이 모두 떠났으면 혼자 방에 두지 않고 기다리는 화면으로 */
    .then(() => { if (room === r0) { clearTimeout(seatT); seatT = setTimeout(seatPoll, startBox.hidden && peers.size > 0 ? 30000 : 6000); } });   // 기다리는 동안 6초마다, 함께 뜨는 동안은 30초마다(자리에 있다는 표시)
}
function backToWait() {   // 함께 뜨던 이웃이 모두 떠나면 다시 기다리는 목록으로(카메라·마이크는 끈다)
  if (!room || !cb.seat || startBox.hidden === false || peers.size > 0) return;
  sayBox.innerHTML = ''; newB.style.display = 'none'; typeIn.value = '';   // 함께 나눈 글은 상대가 모두 일어나면 비운다 — 다음에 앉는 이웃과의 화면에 앞 대화가 남지 않게(2026-12-27 대표)
  camOff(); micOff(); talkSet(false); bTalk.classList.remove('new'); clearTimeout(peekT); peekB.style.display = 'none'; clearTimeout(barT); box.classList.remove('bar', 'focus', 'typing'); typeBox.classList.remove('on'); startBox.hidden = false; box.classList.add('start'); had = false; who(); hush(); seatPoll();
}
function say(nm, t, mine) {   // 글은 사라지지 않고 아래 글 칸에 쌓인다(밀어 올리면 지난 글)
  if (!sayBox) return; const stick = mine || sayBox.scrollHeight - sayBox.scrollTop - sayBox.clientHeight < 30, p = document.createElement('p');
  if (nm) { if (mine) p.className = 'me'; const em = document.createElement('em'), sp = document.createElement('span'), b = document.createElement('b'); em.textContent = [...nm][0] || ''; b.textContent = nm; sp.appendChild(b); sp.appendChild(document.createTextNode(t)); p.appendChild(em); p.appendChild(sp); }
  else { p.className = 'nt'; p.textContent = t; }
  sayBox.appendChild(p); while (sayBox.children.length > 80) sayBox.firstChild.remove();
  if (stick) sayBox.scrollTop = sayBox.scrollHeight; else if (newB) newB.style.display = 'block';
  if (!mine) peek(nm, t);
}
const note = t => { if (room && box) say('', t); else if (cb.note) cb.note(t); };
const count = () => { layout(); if (cb.count) cb.count(peers.size + 1);
  if (!cb.seat || !room) return; clearTimeout(quickT); if (!startBox.hidden) quickT = setTimeout(seatPoll, 800);
  if (peers.size > 0) { had = true; clearTimeout(aloneT); } else if (had && startBox.hidden) { clearTimeout(aloneT); aloneT = setTimeout(backToWait, 5000); } };
const sendSt = () => tx && tx.send({ t: 'st', id: uid, cam: !!local.cam, mic: !!local.mic, sid: S.pub && S.pub.ready ? S.pub.sid : null });

function show(P) {
  const s = P.pc ? P.pc.connectionState : P.dead ? 'failed' : (!P.sid || !P.cam) ? 'idle' : (S.sub && P.got && P.sub.cam === 2 ? S.sub.pc.connectionState : 'connecting'), ok = s === 'connected';
  const nf = ok && P.cam && !P.pc && !(P.T.v.videoWidth > 0);   // 이어졌는데 그림이 아직 안 옴(2026-12-17 대표: 이웃 칸이 빈 채로 있음)
  if (ok && P.cam && !nf) P.nf = 0;
  P.T.el.querySelector('i').innerHTML = nf ? ((P.nf || 0) >= 3 ? '영상이<br>안 와요' : '연결 중…') : (ok || s === 'idle') ? '카메라 <br>꺼짐' : (s === 'failed' || P.dead) ? '연결이<br>안 돼요' : '연결 중…';
  P.T.el.classList.toggle('wait', nf); if (nf) noFrame(P);
  P.T.el.classList.toggle('off', !(ok && P.cam)); if (ok && P.cam) P.T.v.play().catch(() => {}); else pics();
}
function noFrame(P) {
  if (P.wt || (P.nf || 0) >= 3) return;
  P.wt = setTimeout(() => { P.wt = 0; if (peers.get(P.id) !== P || !room) return;
    if (!P.cam || P.sub.cam !== 2 || P.T.v.videoWidth > 0) { show(P); return; }
    P.nf = (P.nf || 0) + 1; console.warn('[cam] no frame', P.nf);
    if (P.nf < 3) { unsubCam(P); setTimeout(() => { if (peers.get(P.id) === P && room) want(P); }, 1200); } else show(P); }, 6000);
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
let mode = 'p2p', gen = 0, one = null;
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
  P.T.v.addEventListener('resize', () => show(P)); P.T.v.addEventListener('loadeddata', () => show(P));
  peers.set(id, P); show(P); count(); return P;
}
// 미리 연결(2026-12-17 대표 — 켠 뒤 서로 보이고 들리기까지 5~10초 걸림): 이웃이 같은 자리에 있으면 카메라·마이크를 켜기 전에 보내는 길·받는 길을 만들어 둔다.
// 그때 실어 두는 것은 검은 그림과 무음뿐이다(실제 카메라·마이크는 직접 켜야 켜진다). 켜면 그 줄에 영상·소리만 바꿔 싣는다
const blank = { v: undefined, a: undefined };
function blankV() { if (blank.v === undefined) { try { const cv = document.createElement('canvas'); cv.width = 16; cv.height = 16; cv.getContext('2d').fillRect(0, 0, 16, 16); blank.v = cv.captureStream(1).getVideoTracks()[0] || null; } catch (e) { blank.v = null; } } return blank.v && blank.v.readyState === 'live' ? blank.v : null; }
function blankA() { if (blank.a === undefined) { try { const ac = new (window.AudioContext || window.webkitAudioContext)(); blank.a = ac.createMediaStreamDestination().stream.getAudioTracks()[0] || null; } catch (e) { blank.a = null; } } return blank.a && blank.a.readyState === 'live' ? blank.a : null; }
function pubFeed() { const p = S.pub; if (!p) return; p.vs.replaceTrack(local.cam ? local.cam.getVideoTracks()[0] : p.hv ? blankV() : null).catch(() => {}); p.as.replaceTrack(local.mic ? local.mic.getAudioTracks()[0] : p.ha ? blankA() : null).catch(() => {}); }
async function pubStart(g) {
  const pc = new RTCPeerConnection({ iceServers: ICE, bundlePolicy: 'max-bundle' });
  const vt = pc.addTransceiver('video', { direction: 'sendonly' }), at = pc.addTransceiver('audio', { direction: 'sendonly' });
  const pub = { pc, vs: vt.sender, as: at.sender, sid: null, key: null, ready: false, hv: !!(local.cam || blankV()), ha: !!(local.mic || blankA()) };   // hv·ha: 연결을 만들 때 영상·소리 줄이 실려 있었는지
  S.pub = pub; pubFeed();
  try {
  pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' && S.pub === pub) { pc.close(); S.pub = null; if (local.cam || local.mic) pubEnsure(); } };
  await pc.setLocalDescription(await pc.createOffer()); await gathered(pc);
  const body = { v: 2, sdp: { type: 'offer', sdp: pc.localDescription.sdp }, tracks: [{ mid: vt.mid, name: 'cam' }, { mid: at.mid, name: 'mic' }] }; let r = null;
  if (one !== false) { try { r = await fn('pub', body); if (!r.sid || !r.key) r = null; else one = true; } catch (e) { r = null; if (one === null) one = false; } }   /* 세션 만들기와 올리기를 한 번에(서버 함수가 옛 판이면 두 번으로) */
  if (r) { pub.sid = r.sid; pub.key = r.key; } else { const n = await fn('new'); pub.sid = n.sid; pub.key = n.key; r = await fn('pub', Object.assign({ sid: n.sid, key: n.key }, body)); }
  if ((r.tracks || []).some(t => t && t.errorCode)) throw new Error('pub track ' + JSON.stringify(r.tracks));
  await pc.setRemoteDescription(r.sessionDescription);
  try { const q = pub.vs.getParameters(); if (q.encodings && q.encodings[0]) { q.encodings[0].maxBitrate = 400000; await pub.vs.setParameters(q); } } catch (e) { /* 기기가 받아 주지 않으면 그대로 */ }
  if (g !== gen || S.pub !== pub) { pc.close(); return; }
  await linked(pc);   // 실제로 이어진 뒤에 알린다(이웃이 너무 일찍 받으러 와서 거절당하지 않게)
  if (g !== gen || S.pub !== pub) { pc.close(); return; }
  pub.ready = true; if (tx) tx.send({ t: 'pub', id: uid, name, sid: pub.sid, cam: !!local.cam, mic: !!local.mic });
  if (local.mic) micWatch(pub); if (local.cam) camWatch(pub);
  } catch (e) { try { pc.close(); } catch (x) { /* 닫힘 */ } if (S.pub === pub) { S.pub = null; throw e; } }   // 그 사이 새 연결로 바뀌었으면 조용히 끝낸다
}
const linked = pc => (pc.connectionState === 'connected' ? Promise.resolve() : new Promise(r => { const t = setTimeout(r, 4000); pc.addEventListener('connectionstatechange', () => { if (['connected', 'failed', 'closed'].includes(pc.connectionState)) { clearTimeout(t); r(); } }); }));
function pubRedo() { const p = S.pub; if (p) { S.pub = null; try { p.pc.close(); } catch (e) { /* 닫힘 */ } } pubEnsure(); }
// 마이크 지킴이(2026-12-16 대표: 화면은 되는데 소리가 상대에게 안 감 — 서버 기록으로는 소리 줄이 한 번도 나가지 않았다).
// 마이크를 켠 뒤 소리가 실제로 나가는지 세어 보고, 안 나가면 ① 연결을 새로 만들고 ② 마이크를 다시 잡는다
let micFix = 0, micTok = 0;
async function sentOf(pub, kind) { try { let n = 0, ok = false; (await pub.pc.getStats()).forEach(r => { if (r.type === 'outbound-rtp' && (r.kind === kind || r.mediaType === kind)) { ok = true; n += kind === 'video' && r.framesEncoded != null ? r.framesEncoded : (r.packetsSent || 0); } }); return ok ? n : 0; } catch (e) { return -1; } }
const micSent = pub => sentOf(pub, 'audio');   // 소리 줄 기록이 아예 없으면 0(안 나감)으로 본다
async function micWatch(pub) {
  const k = ++micTok, live = () => k === micTok && S.pub === pub && pub.ready && !!local.mic && !!room;
  await linked(pub.pc); if (!live()) return; const a = await micSent(pub); await new Promise(r => setTimeout(r, 2500)); if (!live()) return; const b = await micSent(pub);
  if (a < 0 || b < 0) return; if (b > a) { micFix = 0; return; }
  console.warn('[cam] mic silent', micFix);
  if (micFix === 0) { micFix = 1; pubRedo(); return; }
  if (micFix === 1) { micFix = 2; const r0 = room; let ms = null; try { local.mic.getTracks().forEach(t => t.stop()); ms = await navigator.mediaDevices.getUserMedia({ audio: true, video: false }); } catch (e) { ms = null; }
    if (!room || room !== r0 || !local.mic) { if (ms) ms.getTracks().forEach(t => t.stop()); return; } if (!ms) { micOff(); note('마이크를 켤 수 없어요. 마이크 권한을 확인해 주세요'); return; } local.mic = ms; pubRedo(); return; }
  micFix = 3; note('마이크 소리가 전달되지 않고 있어요. 마이크를 껐다가 다시 켜 주세요');
}
// 영상 지킴이: 미리 만들어 둔 줄에 카메라를 실었는데 그림이 실제로 나가지 않으면 연결을 한 번 새로 만든다(옛 방식)
let camFix = 0, camTok = 0;
async function camWatch(pub) {
  const k = ++camTok, live = () => k === camTok && S.pub === pub && pub.ready && !!local.cam && !!room;
  await linked(pub.pc); if (!live()) return; const a = await sentOf(pub, 'video'); await new Promise(r => setTimeout(r, 2500)); if (!live()) return; const b = await sentOf(pub, 'video');
  if (a < 0 || b < 0 || b > a) return; console.warn('[cam] cam silent', camFix); if (camFix === 0) { camFix = 1; pubRedo(); }
}
function warm() {   // 이웃이 있으면 켜기 전에 길을 만들어 둔다(실패해도 조용히 — 켤 때 다시 만든다)
  if (mode !== 'sfu' || !room || !tx || peers.size < 1) return; const g = gen;
  if (!S.pub) pubStart(g).catch(e => { console.warn('[cam] warm', e); if (S.pub && !S.pub.ready) { try { S.pub.pc.close(); } catch (x) { /* 닫힘 */ } S.pub = null; } if (g === gen && !S.pub && (local.cam || local.mic)) pubEnsure(); });
  if (!S.sub) S.q = S.q.then(() => subMake(g)).catch(e => console.warn('[cam] warm sub', e));
}
async function subMake(g) {
  if (S.sub || g !== gen) return;
  const pc = new RTCPeerConnection({ iceServers: ICE, bundlePolicy: 'max-bundle' }), sub = { pc, sid: null, key: null };
  pc.ontrack = e => { const Q = S.mid.get(String(e.transceiver.mid)); if (!Q) return; Q.ms = new MediaStream([...Q.ms.getTracks().filter(t => t.readyState === 'live' && t !== e.track), e.track]); Q.T.v.srcObject = Q.ms; Q.got = true; const go = () => Q.T.v.play().catch(() => {}); go(); e.track.onunmute = go; show(Q); };
  pc.onconnectionstatechange = () => peers.forEach(show);
  const n = await fn('new'); if (g !== gen || S.sub) { pc.close(); return; } sub.sid = n.sid; sub.key = n.key; S.sub = sub;
}
function pubEnsure() {
  if (mode !== 'sfu') return;
  if (S.pub) { const p = S.pub; if ((local.mic && !p.ha) || (local.cam && !p.hv)) { S.pub = null; try { p.pc.close(); } catch (e) { /* 닫힘 */ } }   // 처음 연결할 때 없던 줄(카메라 뒤에 켠 마이크 등)은 그 줄을 실어 연결을 새로 만든다
    else { pubFeed(); if (local.mic && p.ready) micWatch(p); if (local.cam && p.ready) camWatch(p); return; } }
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
  if (mode !== 'sfu' || !box || !room) return; const all = peers.size <= 6, br = box.getBoundingClientRect(), rr = row.getBoundingClientRect(); let again = false;
  for (const P of peers.values()) { const r = P.T.el.getBoundingClientRect(), see = all || (r.width > 0 && r.right > br.left + 4 && r.left < br.right - 4 && r.bottom > br.top && r.top < br.bottom && (P.T.el.parentNode !== row || (r.bottom > rr.top + 4 && r.top < rr.bottom - 4)));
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
    if (!S.sub) { await subMake(g); if (g !== gen || !S.sub) return; }
    const sub = S.sub, r = await fn('sub', { sid: sub.sid, key: sub.key, tracks: names.map(n => ({ sid, name: n })) });
    if (g !== gen) return; S.last = (r.tracks || []).map(t => ({ n: t.trackName, mid: t.mid, e: t.errorCode, d: t.errorDescription }));
    const bad = [];
    for (const n of names) {
      const t = (r.tracks || []).find(x => x && x.trackName === n);
      if (t && t.mid != null && t.mid !== '' && !t.errorCode) { S.mid.set(String(t.mid), P); P.mids.push(String(t.mid)); (P.midOf = P.midOf || {})[n] = String(t.mid); P.sub[n] = 2; } else { P.sub[n] = 0; bad.push(n); }
    }
    await reneg(r);
    if (!bad.length) { P.tries = 0; show(P); return; }
    const again = () => { if (g === gen && peers.get(P.id) === P) want(P); }, k = P.tries++;
    if (k < 6) setTimeout(again, 1500);   // 이웃이 막 켠 참이면 잠시 뒤 다시
    else if (bad.includes('cam')) { P.dead = true; show(P); }
    else if (k < 40) setTimeout(again, 4000);   // 소리만 못 받았으면 포기하지 않고 천천히 다시(이웃 쪽이 연결을 새로 만들 수 있다)
  }).catch(e => { console.warn('[cam] sub', e); names.forEach(n => { if (P.sub[n] === 1) P.sub[n] = 0; }); if (P.sid === sid) { P.dead = true; show(P); } });
}
function unsub(P) {
  const mids = P.mids.splice(0); P.midOf = {}; if (!mids.length) return; mids.forEach(m => S.mid.delete(m)); const g = gen;
  S.q = S.q.then(async () => { if (g !== gen || !S.sub) return; await reneg(await fn('close', { sid: S.sub.sid, key: S.sub.key, mids })); }).catch(e => console.warn('[cam] close', e));
}
function recvS(m) {
  const mine = S.pub && S.pub.ready ? S.pub.sid : null;
  if (m.t === 'hello') { tx.send({ t: 'here', id: uid, to: m.id, name, sid: mine, cam: !!local.cam, mic: !!local.mic, nid: cb.nid || null, host: cb.host ? 1 : 0 }); peerS(m.id, m.name); warm(); }
  else if (m.t === 'here' || m.t === 'pub' || m.t === 'st') {
    const P = m.t === 'st' ? peers.get(m.id) : peerS(m.id, m.name); if (!P) return;
    if (m.sid && P.sid !== m.sid) { if (P.sid) unsub(P); P.sid = m.sid; P.sub = { cam: 0, mic: 0 }; P.got = false; P.tries = 0; P.nf = 0; }   // 처음 알았거나, 이웃이 다시 연결했다
    P.cam = !!m.cam; P.mic = !!m.mic; P.T.el.classList.toggle('mic', P.mic); if (P.dead && m.t === 'st') { P.dead = false; P.tries = 0; } want(P); show(P); warm();
  }
  else if (m.t === 'chat') { const cn = String(m.name || '이웃').slice(0, 20), ct = String(m.text || '').slice(0, 80); say(cn, ct); keep(cn, ct); if (cb.chat) cb.chat(cn, ct); }
  else if (m.t === 'bye') drop(m.id);
}
function sfuStop() { gen++; camFix = 0; for (const k of ['pub', 'sub']) { if (S[k]) { try { S[k].pc.close(); } catch (e) { /* 닫힘 */ } S[k] = null; } } S.mid.clear(); S.q = Promise.resolve(); }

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
let camBusy = false, micBusy = false;   // 켜지는 도중에 또 누르거나 방을 나가도 카메라·마이크가 켜진 채 남지 않게
async function camOn() {
  if (camBusy || local.cam) return; camBusy = true; const r0 = room; let ms;
  try { ms = FAKE ? fake() : await navigator.mediaDevices.getUserMedia({ video: { facingMode: local.facing, width: { ideal: 480 }, height: { ideal: 640 }, frameRate: { ideal: 15, max: 20 } }, audio: false }); }
  catch (e) { camBusy = false; local.cam = null; note('카메라를 켤 수 없어요. 카메라 권한을 확인해 주세요'); return; }
  camBusy = false; if (!room || room !== r0) { clearInterval(fakeId); ms.getTracks().forEach(t => t.stop()); return; } local.cam = ms;
  myT.v.srcObject = local.cam; myT.el.classList.remove('off'); myT.v.play().catch(() => {}); peers.forEach(feed); pubEnsure(); sendSt();
  bCam.classList.add('on'); bFlip.disabled = FAKE;
}
function camOff() { if (!local.cam) return; clearInterval(fakeId); local.cam.getTracks().forEach(t => t.stop()); local.cam = null; myT.v.srcObject = null; myT.el.classList.add('off'); pics(); peers.forEach(feed); pubFeed(); sendSt(); bCam.classList.remove('on'); bFlip.disabled = true; }
async function flip() { if (!local.cam || FAKE) return; local.facing = local.facing === 'environment' ? 'user' : 'environment'; local.cam.getTracks().forEach(t => t.stop()); local.cam = null; await camOn(); }
async function micOn() {
  if (micBusy || local.mic) return; micBusy = true; const r0 = room; let ms;
  try { ms = FAKE ? fakeMic() : await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false }); }
  catch (e) { micBusy = false; local.mic = null; note('마이크를 켤 수 없어요. 마이크 권한을 확인해 주세요'); return; }
  micBusy = false; if (!room || room !== r0) { ms.getTracks().forEach(t => t.stop()); return; } local.mic = ms; micFix = 0;
  peers.forEach(feed); pubEnsure(); sendSt(); myT.el.classList.add('mic'); bMic.classList.add('on');
}
function micOff() { if (!local.mic) return; local.mic.getTracks().forEach(t => t.stop()); local.mic = null; peers.forEach(feed); pubFeed(); sendSt(); myT.el.classList.remove('mic'); bMic.classList.remove('on'); }

function subSet() { if (!pill) return; const n = peers.size + 1, tt = String(cb.title || '함께 뜨기').slice(0, 20);   // 위 알약: 함뜨는 남은 시간, 마을 자리는 사람 수
  pill.firstChild.textContent = flashTx || (cb.date ? (n > 1 ? '온라인 함뜨' + (leftTx ? ' · ' + leftTx : cb.group ? ' · ' + n + '명' : '') : '뜨친을 기다리고 있어요') : n > 1 ? tt + ' · ' + n + '명' : tt + ' · 아직 혼자예요');
  pill.classList.toggle('warn', !!flashTx || (leftMin != null && leftMin <= 5)); }
function dbgShow() {
  if (!box) return; let el = box.querySelector('#camDbg'); if (el) { el.remove(); return; }
  const d = Cam.debug(), mv = myT && myT.v, tr = local.cam && local.cam.getVideoTracks()[0]; let set = null; try { set = tr && tr.getSettings(); } catch (e) { set = null; }
  d.me = { v: mv ? mv.videoWidth + 'x' + mv.videoHeight : '', set: set && { w: set.width, h: set.height, f: set.facingMode, z: set.zoom }, win: innerWidth + 'x' + innerHeight, o: (screen.orientation && screen.orientation.type) || String(window.orientation) };
  d.uid = String(d.uid || '').slice(0, 4); d.peers = d.peers.map(x => Object.assign(x, { id: String(x.id).slice(0, 4) }));
  el = document.createElement('pre'); el.id = 'camDbg'; el.textContent = new Date().toISOString().slice(11, 19) + ' ' + JSON.stringify(d, null, 1); el.onclick = e => { e.stopPropagation(); el.remove(); }; box.appendChild(el);
}
export const Cam = {
  get room() { return room; }, get uid() { return uid; },
  join(id, nm, callbacks = {}) {
    if (room === id) return; if (room) Cam.leave(); met.clear(); clearInterval(metT); metT = setInterval(metTick, 5000);
    if (!window.RTCPeerConnection) { if (callbacks.note) callbacks.note('이 기기에서는 카메라로 함께 뜨기를 쓸 수 없어요'); return; }
    ui(); room = id; name = String(nm || '나').slice(0, 20); cb = callbacks; leftTx = ''; flashTx = ''; leftMin = null; clearTimeout(leftT); clearTimeout(barT); clearTimeout(peekT); peekB.style.display = 'none'; bTalk.classList.remove('new'); box.classList.remove('talk', 'bar', 'duo'); bFlip.disabled = true; focusId = null; pages.innerHTML = ''; big.innerHTML = ''; row.innerHTML = ''; sayBox.innerHTML = ''; startBox.hidden = false; box.classList.add('start'); startBox.classList.toggle('inv', !!(callbacks.seat && callbacks.invite)); box.querySelector('#camSent').textContent = ''; grid = false; focusNow = null; newB.style.display = 'none'; typeBox.classList.remove('on'); box.classList.remove('typing'); typeIn.value = '';
    { const dt = !!cb.date, q = s => box.querySelector(s); talk.length = 0; box.classList.toggle('date', dt); q('#camSheet').classList.remove('on'); q('#camRep').hidden = !cb.report; q('#camHelp').hidden = !cb.guide;   // 온라인 함뜨 방(뜨친 둘만): 글귀와 … 단추가 다르다
      q('#camStart h3').textContent = dt ? '뜨친과 함께 뜨는 자리예요' : '함께 뜨는 자리예요'; q('#camStart p').innerHTML = dt ? '카메라를 켜면 손과 뜨개만 비춰 주세요.<br>켜지 않으면 내 캐릭터가 보여요.' : '손과 뜨개만 비춰 주세요.<br>같은 자리에 앉은 이웃에게만 보여요.';
      if (dt && cb.warn) { const wn = document.createElement('b'); wn.style.cssText = 'display:block;margin-top:8px;color:#F6E7A6'; wn.textContent = cb.warn; q('#camStart p').appendChild(wn); } q('#camBlk').hidden = !cb.block;
      q('#camGo').textContent = dt ? '카메라 켜고 시작하기' : '카메라 켜고 함께 뜨기'; q('#camSkip').textContent = dt ? '캐릭터로 시작하기' : '켜지 않고 구경만 하기'; /* 두 버튼은 같은 크기·같은 모양(2026-12-08 대표) */ q('#camGo').style.display = cb.quick ? 'none' : ''; if (cb.quick) { q('#camSkip').textContent = '함께 뜨기'; q('#camStart p').innerHTML = '카메라와 마이크는 꺼진 채로 시작해요'; }   /* [이정표 #1-36] 탁자 창에서 들어오면 버튼 하나(카메라·마이크 끈 채로) */ bChat.lastChild.textContent = dt ? '뜨친에게 말하기' : '이웃에게 말하기'; typeIn.placeholder = dt ? '뜨친에게 말하기' : '같은 자리 이웃에게 말하기'; }
    lite = !!(cb.seat && cb.quick); hs = !lite; box.classList.toggle('lite', lite); box.querySelector('#camBack').lastChild.textContent = lite ? '일어나기' : '나가기'; if (lite) { box.querySelector('#camWait').innerHTML = '이웃이 이 탁자에 앉으면 바로 알려 드려요'; who(); } else box.querySelector('#camWait').innerHTML = '<b>아직 혼자예요</b>이웃이 이 자리에 앉으면 여기에 이름이 나오고<br>그때 함께 뜰 수 있어요';
    srv = null; had = false; clearTimeout(seatT); clearTimeout(aloneT); clearTimeout(quickT); if (cb.seat) seatT = setTimeout(seatPoll, 400);
    myT = tile('나', true, 'me'); box.classList.add('on'); hostCam(true); hostFull(!lite); requestAnimationFrame(() => requestAnimationFrame(() => { if (room === id) box.classList.add('in'); }));
    const go = async () => { if (room !== id || tx) return; const lock = !!(cb.seat && cb.lock && parentSb());
      if (lock) { try { await parentSb().rpc('town_seat', { p_seat: id }); } catch (e) { console.warn('[cam] seat', e); } if (room !== id || tx) return; }   // 잠긴 채널은 앉은 사람만 들어가므로 앉았다고 먼저 알린다
      tx = openTx(id, recv, () => { if (room === id && tx) tx.send({ t: 'hello', id: uid, name, sid: null, nid: cb.nid || null, host: cb.host ? 1 : 0 }); }, lock);
      if (cb.cap) setTimeout(() => { if (room === id && peers.size >= cb.cap) { if (cb.note) cb.note('자리가 가득 찼어요. 잠시 뒤 다시 와 주세요'); (cb.leave || Cam.leave)(); } }, 2500); };   // 자리 한도(작가 자리 20명 — 서버 값)
    mode = 'p2p'; count();
    if (cb.quick && cb.now) box.querySelector('#camSkip').click();   // 탁자 창에서 [함께 뜨기]로 들어오면 시작 화면 없이 바로(카메라·마이크는 꺼진 채로)
    if (parentSb()) fn('cfg').then(r => { if (room === id) mode = r && r.on ? 'sfu' : 'p2p'; if (mode === 'sfu') return fn('ice').then(x => { if (x && Array.isArray(x.iceServers) && x.iceServers.length) ICE = x.iceServers; }); }).catch(() => {}).then(go);   // 통신사 망처럼 바로 이어지지 않는 곳은 중계 길(TURN)로 돌아간다
    else go();
  },
  invited(names) {   // [이정표 #1-39] 초대를 보낸 뒤 기다리는 화면에 한 줄
    if (!room || !box || !Array.isArray(names) || !names.length) return;
    box.querySelector('#camSent').textContent = names.map(n => String(n).slice(0, 20)).join(' · ') + ' 님께 초대를 보냈어요'; sentAt = Date.now();
  },
  lite() { return !!(room && lite && startBox && !startBox.hidden); },
  busy() { return !!(room && startBox && startBox.hidden); },   // 함께 뜨기 화면 안(시작·대기 화면이 아님)
  mates() { return [...met].filter(x => x[1] >= 15).map(x => ({ n: x[0], s: x[1] })); },
  leave() {
    if (!room) return; sentAt = 0; clearInterval(metT); clearTimeout(seatT); clearTimeout(aloneT); clearTimeout(quickT); srv = null; had = false; if (cb.seat && parentSb()) parentSb().rpc('town_seat', { p_seat: null }).then(() => {}, () => {});
    const sh = box && box.querySelector('#camSheet'); if (sh) sh.classList.remove('on'); clearTimeout(barT); clearTimeout(peekT); try { tx.send({ t: 'bye', id: uid }); } catch (e) { /* 끊긴 뒤 */ }
    camOff(); micOff(); for (const id of [...peers.keys()]) drop(id); nids.clear(); sfuStop(); const t = tx; tx = null; room = null; setTimeout(() => { try { t.close(); } catch (e) { /* 이미 닫힘 */ } }, 150); box.classList.remove('on', 'in', 'focus', 'typing', 'start', 'talk', 'bar', 'lite'); lite = false; hostCam(false); hostFull(false); focusId = null; if (document.activeElement === typeIn) typeIn.blur();
  },
  left(mins, flash) { if (!room || !box) return; leftMin = mins == null ? null : mins; leftTx = mins == null ? '' : mins + '분 남았어요';   // 하루 30분: 위 알약에 남은 시간, 5분·1분 전에는 알약이 노란색으로
    if (flash) { flashTx = String(flash).slice(0, 30); clearTimeout(leftT); leftT = setTimeout(() => { flashTx = ''; subSet(); }, 6000); } subSet(); },
  chat(text) { if (room && tx) tx.send({ t: 'chat', id: uid, name, text: String(text).slice(0, 80) }); },
  debug() { return { room, uid, mode, pub: S.pub && { sid: !!S.pub.sid, ready: S.pub.ready, state: S.pub.pc.connectionState }, sub: S.sub && { state: S.sub.pc.connectionState, mids: S.mid.size, last: S.last }, tx: tx && tx.kind, cam: !!local.cam, mic: !!local.mic, peers: [...peers.values()].map(P => ({ id: P.id, state: P.pc ? P.pc.connectionState : 'sfu', ice: P.pc ? P.pc.iceConnectionState : '', sid: !!P.sid, dead: !!P.dead, tracks: P.ms.getTracks().map(t => t.kind + ':' + t.readyState + (t.muted ? ':muted' : '')), w: P.T.v.videoWidth, off: P.T.el.classList.contains('off'), cam: P.cam, tries: P.tries })) }; },
};
addEventListener('pagehide', () => Cam.leave());
setInterval(() => { if (room) pics(); }, 3000);
window.__cam = Cam;
