// 위·아래 가림 점검(로그인한 실제 화면): Android 기기 크기 × 버튼 줄·상태 줄 높이 × 웹뷰 방식마다
// 화면을 하나씩 열어, 누르는 것(버튼·입력·링크)이 기기의 위·아래 줄에 가리는지 잰다.
//   준비: docs 를 8790 으로 띄움(python3 -m http.server 8790 --bind 127.0.0.1, docs 폴더에서)
//   실행: node tools/audit/inset_devices.js [quick] [SB=supabase-js umd 경로]
// demo1 로 로그인해 보기만 한다(글·신청을 만들지 않음). 끝나면 로그아웃.
const { chromium } = require('playwright'); const fs = require('fs');
const QUICK = process.argv.includes('quick');
const sbArg = (process.argv.find(a => a.startsWith('SB=')) || '').slice(3);
const SB = sbArg ? fs.readFileSync(sbArg, 'utf8') : null;
const OUT = (process.argv.find(a => a.startsWith('OUT=')) || 'OUT=inset_devices_out.json').slice(4);
const ONLY = (process.argv.find(a => a.startsWith('ONLY=')) || '').slice(5).split(',').filter(Boolean);

const DEV = [   // dp 크기
  ['작은 폰 320', 320, 640], ['폰 360x640', 360, 640], ['폰 360x720', 360, 720], ['폰 360x780', 360, 780], ['폰 360x800', 360, 800],
  ['폰 384x832', 384, 832], ['폰 393x851', 393, 851], ['폰 412x869', 412, 869], ['폰 412x915', 412, 915], ['폰 432x960', 432, 960], ['폰 448x998', 448, 998],
  ['폴드 접음 344x882', 344, 882], ['플립 360x880', 360, 880], ['폴드 펼침 673x841', 673, 841], ['폴드 펼침 768x884', 768, 884],
  ['패드 600x960', 600, 960], ['패드 800x1280', 800, 1280], ['패드 가로 1280x800', 1280, 800], ['폴드 펼침 가로 841x673', 841, 673],
];
const INS = [   // [이름, 위, 아래]
  ['버튼 3개 줄', 24, 48], ['버튼 3개 줄 + 카메라 구멍', 40, 48], ['손짓 줄', 32, 24], ['큰 카메라 구멍 + 손짓 줄', 52, 16], ['아래 줄 숨김', 30, 0],
];
const MODE = ['env', 'var'];   // env = 웹뷰가 여백을 알려 줌(+Capacitor 값) · var = 웹뷰는 0, Capacitor 값만

const STEPS = [
  ['지도', ``], ['커뮤니티', `go('comm')`], ['친구', `go('friends')`], ['채팅 목록', `go('chats')`], ['마이', `go('my')`], ['활동', `go('activity')`], ['스토어', `go('shop')`],
  ['내 프로필', `openProfile(me.id)`], ['다른 회원 프로필', `openProfile(window.__other)`], ['글 화면', `openPost(window.__post)`],
  ['대화방', `openRoom(window.__room)`], ['대화방 › 참여자', `openRoom(window.__room).then(()=>openRoomMembers())`], ['지기 채팅', `openSupportRoom()`],
  ['글쓰기', `openCompose()`], ['완성작품 인증', `openCert()`], ['＋ 창', `openPlusSheet()`], ['설정', `openSettings()`], ['기법 선택', `openSkills()`],
  ['실함', `openStash()`], ['검색', `openSearch()`], ['사용법', `openHub('guide')`], ['모임 만들기 화면', `openMeetForm()`], ['함뜨 사용법', `kdGuide()`],
  ['뜨개 일기', `klMine().then(a=>{ if(a&&a[0]) klOpen(a[0].id); else klOpenPick(); })`], ['뜨개 일기 고르기', `klOpenPick()`], ['새 일기', `klNewAsk()`], ['기법 설명 화면', `skIntro()`], ['확인 창', `askConfirm('제목','내용')`], ['활동 알림', `openActivity()`], ['단체방 만들기', `openGroupForm()`],
  ['작가 신청', `openAuthorApply()`], ['오류 신고', `openBugReport()`], ['온라인 함뜨 고르기', `openRoom(window.__room).then(()=>setTimeout(()=>{ const b=[...document.querySelectorAll('#v-room button')].find(x=>x.textContent.includes('온라인 함뜨')); if(b) b.click(); }, 1200))`],
  ['사진 크게', `go('comm'); setTimeout(()=>{ const i=document.querySelector('#v-comm .post img, #v-comm img.ph'); if(i) i.click(); }, 1500)`],
];

const CHECK = `(function(T,B){
  const H=innerHeight, W=innerWidth, out=[];
  const sc=[...document.querySelectorAll('*')].filter(e=>{ if(e.scrollHeight<=e.clientHeight+2) return false; const o=getComputedStyle(e).overflowY; return (o==='auto'||o==='scroll') && e.getClientRects().length; });
  const sig=el=>{ let s=el.tagName.toLowerCase()+(el.id?'#'+el.id:'')+(el.className&&typeof el.className==='string'?'.'+el.className.trim().split(/\\s+/).slice(0,2).join('.'):''); let p=el.parentElement, n=0; while(p&&n<3){ if(p.id){ s=p.tagName.toLowerCase()+'#'+p.id+' '+s; break; } p=p.parentElement; n++; } const v=el.closest('.view'); return (v?v.id+' › ':'')+s; };
  const run=w=>{ for(const el of document.querySelectorAll('button,a[href],input,textarea,select,[onclick],[role=button]')){
    const r=el.getBoundingClientRect(); if(r.width<6||r.height<6) continue; if(r.bottom<=0||r.top>=H||r.right<=0||r.left>=W) continue;
    const cs=getComputedStyle(el); if(cs.visibility==='hidden'||cs.pointerEvents==='none'||+cs.opacity<0.05) continue;
    if(r.height>H*0.6) continue; if(el.closest('.leaflet-control-attribution,.gm-style-cc')) continue;   /* 지도 회사 표시 글자는 누르는 것이 아니다 */   /* 화면만 한 바탕은 누르는 것이 아니다 */
    const c=r.top+r.height/2; if(w==='b'? !(c>H-B) : !(c<T)) continue;
    const px=Math.min(Math.max(r.left+r.width/2,1),W-1), py=Math.min(Math.max(c,1),H-1); const top=document.elementFromPoint(px,py); if(!top||!(el===top||el.contains(top))) continue;
    out.push((w==='b'?'아래 ':'위 ')+sig(el)); } };
  if(B>0){ sc.forEach(e=>e.scrollTop=e.scrollHeight); run('b'); }
  if(T>0){ sc.forEach(e=>e.scrollTop=0); run('t'); }
  return [...new Set(out)]; })`;

(async () => {
  const b = await chromium.launch(); const cx = await b.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const p = await cx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 160)));
  if (SB) await p.route('**/supabase-js@2/**', r => r.fulfill({ contentType: 'application/javascript', body: SB }));
  const cdp = await cx.newCDPSession(p);
  const load = async () => { await p.goto('http://127.0.0.1:8790/index.html', { waitUntil: 'load' }); await p.waitForFunction(() => document.body.dataset.v && document.body.dataset.v !== 'login' || document.querySelector('#v-login') && getComputedStyle(document.querySelector('#v-login')).display !== 'none', null, { timeout: 20000 }).catch(() => {}); await p.waitForTimeout(2500); };
  await load();
  if (await p.evaluate(() => document.body.dataset.v) === 'login') {
    await p.evaluate(() => { sb.auth.signInWithPassword({ email: 'demo1@knit.local', password: 'knit1234' }); }).catch(() => {});
    await p.waitForTimeout(9000); await p.waitForLoadState('load').catch(() => {}); await p.waitForTimeout(3000);
  }
  const ids = await p.evaluate(async () => {
    const o = {}; try { const r = await sb.from('profiles').select('id').eq('is_test', true).neq('id', me.id).not('onboarded_at', 'is', null).limit(1); o.other = r.data && r.data[0] && r.data[0].id; } catch (e) {}
    try { const r = await sb.from('posts').select('id').eq('author_id', me.id).is('parent_id', null).is('archived_at', null).limit(1); o.post = r.data && r.data[0] && r.data[0].id; } catch (e) {}
    try { const r = await sb.from('room_members').select('room_id').eq('profile_id', me.id).is('left_at', null).limit(1); o.room = r.data && r.data[0] && r.data[0].room_id; } catch (e) {}
    return o; });
  console.log('ids', Object.keys(ids).map(k => k + ':' + (ids[k] ? 'ok' : '없음')).join(' '));
  const devs = QUICK ? DEV.filter((_, i) => [1, 8, 13, 17].includes(i)) : DEV, inss = QUICK ? INS.slice(0, 3) : INS;
  const res = {}, stepNote = {}; let n = 0;
  if (process.argv.includes('crawl')) {   // 화면 안의 '여는 버튼'을 하나씩 눌러 그 뒤 화면까지 본다(보기만 하는 것만 — 보내기·신청·좋아요는 누르지 않음)
    const BASES = [['커뮤니티', `go('comm')`], ['친구', `go('friends')`], ['채팅 목록', `go('chats')`], ['마이', `go('my')`], ['활동', `go('activity')`], ['스토어', `go('shop')`], ['다른 회원 프로필', `openProfile(window.__other)`], ['글 화면', `openPost(window.__post)`], ['대화방', `openRoom(window.__room)`], ['설정', `openSettings()`], ['＋ 창', `openPlusSheet()`], ['지도', ``], ['실함', `openStash()`], ['완성작품 인증', `openCert()`], ['글쓰기', `openCompose()`]];
    const SAFE = `(function(){ const ok=/^(event\\.stopPropagation\\(\\);)?(closeSheet\\(\\);|closeSub\\(\\);)?(open[A-Z]\\w*|klOpen|howOpen|fnOpen|kdOpen|skOpen|ydOpen|scOpen|goMy|kdGuide|openHub)\\(/, no=/openExt|openStudio|openLabPattern|openCheckout|openCart|openPatternViewer|openLink/; const seen={}, out=[]; let i=0;
      for(const el of document.querySelectorAll('[onclick]')){ const oc=el.getAttribute('onclick')||''; if(!ok.test(oc)||no.test(oc)) continue; const r=el.getBoundingClientRect(); if(r.width<6||r.height<6) continue; const fn=oc.replace(/^(event\\.stopPropagation\\(\\);)?(closeSheet\\(\\);|closeSub\\(\\);)?/,'').match(/^\\w+(\\('\\w+'\\))?/)[0].replace(/\\('[0-9a-f-]{20,}'\\)/,''); if(seen[fn]) continue; seen[fn]=1; el.setAttribute('data-crawl', String(i)); out.push([fn, String(i++)]); } return out; })()`;
    const devs = DEV.filter((_, i) => [0, 1, 4, 8, 10, 11, 13, 16, 17].includes(i)), inss = [INS[1], INS[2], INS[3]];
    const done = {};
    for (const [bname, bjs] of BASES) {
      const open = async () => { await p.setViewportSize({ width: 412, height: 915 }); await load(); await p.evaluate(o => { window.__other = o.other; window.__post = o.post; window.__room = o.room; }, ids); if (bjs) { await p.evaluate(s => { try { const r = (0, eval)(s); if (r && r.catch) r.catch(() => {}); } catch (e) {} }, bjs); await p.waitForTimeout(2600); } };
      await open(); const list = await p.evaluate(SAFE).catch(() => []);
      for (const [fn] of list) { if (done[fn]) continue; done[fn] = 1;
        await open(); const again = await p.evaluate(SAFE).catch(() => []); const hit = again.find(x => x[0] === fn); if (!hit) continue;
        const e0 = errs.length; await p.evaluate(i => { const el = document.querySelector('[data-crawl="' + i + '"]'); if (el) { el.scrollIntoView({ block: 'center' }); el.click(); } }, hit[1]).catch(() => {}); await p.waitForTimeout(2400);
        const name = bname + ' › ' + fn; stepNote[name] = (errs.length > e0 ? '화면 오류: ' + errs.slice(e0).join(' | ') : '') + ' [' + await p.evaluate(() => (document.body.dataset.v || '') + ([...document.querySelectorAll('.sheet')].some(e => e.getBoundingClientRect().height > 20) ? ' 창' : '')) + ']';
        for (const [dn, w, h] of devs) for (const [iname, T, B] of inss) for (const m of MODE) {
          await p.setViewportSize({ width: w, height: h });
          await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: m === 'env' ? { top: T, bottom: B } : { top: 0, bottom: 0 } });
          await p.evaluate(([T, B]) => { const s = document.documentElement.style; s.setProperty('--safe-area-inset-top', T + 'px'); s.setProperty('--safe-area-inset-bottom', B + 'px'); window.dispatchEvent(new Event('resize')); }, [T, B]);
          await p.waitForTimeout(120);
          const bad = await p.evaluate(`${CHECK}(${T},${B})`).catch(e => ['점검 실패 ' + e.message.slice(0, 80)]); n++;
          for (const x of bad) { const k = name + ' ▸ ' + x; (res[k] = res[k] || []).push(dn + ' / ' + iname + ' / ' + m); }
        }
        console.log(name, stepNote[name], '→ 가림', Object.keys(res).filter(k => k.startsWith(name + ' ▸')).length);
      }
    }
    STEPS.length = 0;
  }
  for (const [name, js] of STEPS) {
    if (ONLY.length && !ONLY.some(o => name.includes(o))) continue;
    await p.setViewportSize({ width: 412, height: 915 }); await load();
    await p.evaluate(o => { window.__other = o.other; window.__post = o.post; window.__room = o.room; }, ids);
    const e0 = errs.length; let err = '';
    if (js) { err = await p.evaluate(s => { try { const r = (0, eval)(s); if (r && r.catch) r.catch(() => {}); return ''; } catch (e) { return String(e.message || e).slice(0, 120); } }, js); await p.waitForTimeout(2600); }
    stepNote[name] = (err ? '열기 실패: ' + err : '') + (errs.length > e0 ? ' 화면 오류: ' + errs.slice(e0).join(' | ') : '') + ' [' + await p.evaluate(() => (document.body.dataset.v || '') + (document.body.classList.contains('nonav') ? ' nonav' : '') + ([...document.querySelectorAll('.sheet')].some(e => e.getBoundingClientRect().height > 20) ? ' 창' : '')) + ']';
    for (const [dn, w, h] of devs) for (const [iname, T, B] of inss) for (const m of MODE) {
      await p.setViewportSize({ width: w, height: h });
      await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: m === 'env' ? { top: T, bottom: B } : { top: 0, bottom: 0 } });
      await p.evaluate(([T, B]) => { const s = document.documentElement.style; s.setProperty('--safe-area-inset-top', T + 'px'); s.setProperty('--safe-area-inset-bottom', B + 'px'); window.dispatchEvent(new Event('resize')); }, [T, B]);
      await p.waitForTimeout(120);
      const bad = await p.evaluate(`${CHECK}(${T},${B})`).catch(e => ['점검 실패 ' + e.message.slice(0, 80)]); n++;
      for (const x of bad) { const k = name + ' ▸ ' + x; (res[k] = res[k] || []).push(dn + ' / ' + iname + ' / ' + m); }
    }
    console.log(name, stepNote[name], '→ 가림', Object.keys(res).filter(k => k.startsWith(name + ' ▸')).length);
  }
  await p.evaluate(() => sb.auth.signOut()).catch(() => {});
  fs.writeFileSync(OUT, JSON.stringify({ checks: n, steps: stepNote, bad: res }, null, 1));
  console.log('점검', n, '번 · 가림 종류', Object.keys(res).length);
  for (const k of Object.keys(res)) console.log('  ', k, '×', res[k].length, '예:', res[k][0]);
  await b.close();
})();
