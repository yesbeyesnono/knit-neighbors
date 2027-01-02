// 공방·가게 시나리오 — 등록 신청 → 승인 → 가게 꾸미기 → 소식(댓글·좋아요·고치기·지우기) → 클래스 → 가게 삭제
import { open, step, bug, until, tap, pick, photo, loads, calm, wait, finish, type, yes, said, act, follow, U, } from './flows_lib.mjs';
const [red, blue] = [await photo('s_red', '#c0392b'), await photo('s_blue', '#2c5faa')], SHOP2 = process.env.KN_SHOP2;
const [A, O, S, B] = await Promise.all([open(U.shopper.email), open(U.owner.email), open(U.guest2.email), open(U.boss.email)]);   // A 등록할 분 · O 이미 있는 가게 주인 · S 손님 · B 관리자
const fill = async (p, o) => { for (const [i, v] of Object.entries(o)) await type(p, '#' + i, v); };
const claim = async name => { await calm(A); await A.evaluate(() => openShopClaim()); await fill(A, { clName: name, clAddr: '서울 강남구 꾸민길 5', clEmail: 'shop@example.test', clPhone: '02-000-0000', clBiz: '000-00-00000', clInsta: 'https://instagram.com/shop_test' }); await pick(A, '#clDoc', '', red); await tap(A, '#clSend'); return said(A, '신청했어요. 서류가'); };
const decide = (ok, why) => B.evaluate(async ([u, ok, why]) => { const { data } = await sb.from('shop_claims').select('id').eq('profile_id', u).eq('status', 'pending').single(); const r = await sb.rpc('admin_decide_shop_claim', { p_id: data.id, p_approve: ok, p_reason: why }); return !r.error || r.error.message; }, [U.shopper.id, ok, why]);

const reg = (async () => {
  await step(A, '가게 등록 신청(서류 사진까지)', () => claim('검사 뜨개방'));
  await step(A, '가게 등록: 다시 열면 확인 중 · 신청 취소', async () => { await A.evaluate(() => openShopClaim()); await tap(A, 'button', '신청 취소'); await yes(A); return said(A, '신청을 취소했어요'); });
  await step(A, '가게 등록: 취소 뒤 다시 신청', () => claim('검사 뜨개방'));
  await step(B, '관리자: 사유를 적어 반려', () => decide(false, '주소가 달라요'));
  await step(A, '반려 알림이 사유와 함께 옴', () => act(A, '주소가 달라요'));
  await step(A, '반려된 뒤 다시 신청(지난 사유가 보임)', async () => { await calm(A); await A.evaluate(() => openShopClaim()); if (!await until(A, () => /지난 신청은 반려됐어요: 주소가 달라요/.test(document.body.textContent))) return '지난 사유가 안 보임'; return claim('검사 뜨개방'); });
  await step(B, '관리자: 가게 등록 승인', () => decide(true, null));
  await step(A, '승인 알림을 누르면 내 가게로', async () => { const r = await follow(A, '가게 등록이 승인됐어요'); return r.view === 'shop' || JSON.stringify(r); });
  await step(A, '승인 직후(앱을 켜 둔 채) 내 가게로 알아봄', () => until(A, () => !!myShop && /소식 올리기/.test(document.querySelector('#shopBody')?.textContent || '')));
  await step(A, '승인 직후 가게 관리: 로고 사진 바꾸기', async () => { await tap(A, '.ownerbar button', '가게 관리'); await pick(A, 'button', '사진 바꾸기', red); if (!await until(A, () => !!myShop.logo_url)) return '저장되지 않음'; return loads(A, [await A.evaluate(() => myShop.logo_url)]); });
  await step(A, '가게 관리: 맨 위 매장 사진 넣기', async () => { await pick(A, 'button', '매장 사진 고르기', blue); return await until(A, () => !!myShop.cover_url, null, 5000) || '저장되지 않음'; });
  await step(A, '가게 관리: 바깥 주소의 사진은 받지 않음', async () => { A.fine = /^400/; return A.evaluate(async () => (await sb.from('shops').update({ cover_url: 'https://example.com/x.jpg' }).eq('id', myShop.id)).error ? true : '저장됨'); });
  await step(A, '가게 관리: 소개·영업시간·링크 저장', async () => { await fill(A, { seDescr: '포근한 뜨개방이에요', seHours: '11:00~19:00', lkS: 'https://example.com/store' }); await tap(A, '#seSave'); await wait(4000); return A.evaluate(async () => { const { data } = await sb.from('shops').select('descr,hours,links').eq('owner_id', (await sb.auth.getUser()).data.user.id).single(); return data.descr === '포근한 뜨개방이에요' && data.links.store === 'https://example.com/store' || JSON.stringify(data); }); });
  await step(A, '＋ 창에 가게 소식·클래스가 보임', async () => { await calm(A); await A.evaluate(() => openPlusSheet()); return until(A, () => /가게 소식/.test(document.body.textContent) && /클래스 · 가르쳐요/.test(document.body.textContent)); });
  await step(A, '앱을 켜 둔 채 마이에도 내 가게가 보임', async () => { await calm(A); await A.evaluate(() => go('my')); return until(A, () => /검사 뜨개방/.test(document.querySelector('#myBody')?.textContent || '')); });
})();

const biz = (async () => {
  const shop = async p => { await calm(p); await p.evaluate(id => openShop(id), SHOP2); await until(p, () => view === 'shop'); };
  await step(S, '손님: 가게를 팔로우', async () => { await shop(S); await tap(S, '#shopBody .pgacts button', '팔로우'); return until(S, () => /팔로우 중/.test(document.querySelector('#shopBody .pgacts').textContent)); });
  await step(S, '손님: 가게에 문의하고 답이 오감', async () => { await tap(S, '#shopBody .pgacts button', '문의'); await S.waitForSelector('#msgIn', { visible: true }); await wait(700); await S.type('#msgIn', '오늘 여시나요'); await tap(S, '.kksend'); if (!await until(S, () => /오늘 여시나요/.test(document.querySelector('#msgs').textContent))) return '보내지지 않음'; await O.evaluate(() => go('chats')); return until(O, () => /오늘 여시나요/.test(document.querySelector('#chatsBody').textContent)); });
  await step(S, '손님: 문의방에서 뒤로 가면 가게로 돌아옴', async () => { await S.evaluate(() => leaveRoom()); await wait(800); const v = await S.evaluate(() => view); if (v !== 'shop') return '돌아간 곳: ' + v; await S.evaluate(() => closeShop()); await wait(300); return S.evaluate(() => view === 'map' || '가게에서 또 뒤로: ' + view); });
  const news = async t => { await shop(O); await tap(O, '.ownerbar button', '소식 올리기'); await type(O, '#nTitle', t); await type(O, '#nBody', '꾸민 소식이에요'); await type(O, '#nLink', 'example.com/sale'); await tap(O, '#shopPost'); return until(O, t => view !== 'shopform', null, 6000); };
  await step(O, '주인: 소식 올리기(링크 포함)', () => news('첫 소식'));
  await step(S, '팔로워: 소식 알림을 누르면 가게로', async () => { const r = await follow(S, '첫 소식'); return r.view === 'shop' && r.shop === SHOP2 || JSON.stringify(r); });
  await step(S, '손님: 소식에 좋아요·댓글', async () => { await shop(S); await tap(S, '#shopBody .pgli', '첫 소식'); await tap(S, '#shopBody .spl'); await tap(S, '#shopBody .spc'); await S.waitForSelector('.spcm input, .spcm textarea', { visible: true }); await S.type('.spcm input, .spcm textarea', '기대돼요'); await tap(S, '.spcm button'); await wait(1200); return S.evaluate(async () => { const t = document.querySelector('.spcm:not([hidden])')?.textContent || ''; return /기대돼요/.test(t) || '댓글이 안 보임: ' + t + ' / ' + TOASTS.at(-1); }); });
  await step(O, '주인: 댓글 알림이 오고 누르면 가게로', async () => { const r = await follow(O, '기대돼요'); return r.view === 'shop' || JSON.stringify(r); });
  await step(O, '주인: 소식 고치기', async () => { await shop(O); await tap(O, '#shopBody .pgli', '첫 소식'); await tap(O, '#shopBody .spost button', '수정'); await type(O, '#nTitle', '고친 소식'); await tap(O, '#shopPost'); return until(O, () => view === 'shop' && /고친 소식/.test(document.querySelector('#shopBody').textContent), null, 6000); });
  await step(O, '주인: 소식을 네 개까지 올림', async () => { for (const t of ['둘째 소식', '셋째 소식', '넷째 소식']) if (!await news(t)) return t + ' 실패: ' + await O.evaluate(() => TOASTS.at(-1)); return true; });
  await step(O, '주인: [소식 전체]에서 오래된 소식도 고치고 지울 수 있음', async () => { await shop(O); await tap(O, '#shopBody button', '소식 전체'); await until(O, () => /고친 소식/.test(document.querySelector('#subBody')?.textContent || '')); const edit = await O.evaluate(() => { const e = [...document.querySelectorAll('#subBody .spost')].find(x => x.textContent.includes('고친 소식')), b = [...e.querySelectorAll('button')].find(x => x.textContent === '수정'); b?.click(); return !!b && /삭제/.test(e.textContent); }); if (!edit) return '수정·삭제 버튼이 없음'; if (!await until(O, () => view === 'shopform' && document.querySelector('#subpg').hidden && document.querySelector('#nTitle').value === '고친 소식')) return '고치는 화면이 안 열림'; await tap(O, '#v-shopform .tbtn', '취소'); await yes(O); return until(O, () => view !== 'shopform'); });
  await step(O, '주인: 소식 지우기', async () => { await O.evaluate(() => closeSub()); await shop(O); await tap(O, '#shopBody .pgli', '넷째 소식'); await tap(O, '#shopBody .pgfull:not([hidden]) button', '삭제'); await yes(O); return until(O, () => view === 'shop' && !/넷째 소식/.test(document.querySelector('#shopBody').textContent)); });
  // ── 가게 클래스 ──
  await step(O, '주인: 가게 클래스 열기', async () => { await shop(O); await tap(O, '.ownerbar button', '클래스 열기'); await pick(O, '#cHero', '', red); await fill(O, { cTitle: '가게 클래스', cWork: '목도리', cMax: '3', cFee: '0' }); await tap(O, '#classPost'); return until(O, () => view === 'shop', null, 8000); });
  await step(S, '손님: 가게 클래스 신청', async () => { await shop(S); await tap(S, '#shopBody .pgli', '가게 클래스'); await tap(S, '#shopBody .clsbox button', '신청하기'); await tap(S, '#capSend'); return said(S, '호스트가 확정하면'); });
  await step(S, '손님: 신청하면 그 자리에서 버튼이 [신청 완료]로 바뀜', () => until(S, () => /신청 완료/.test(document.querySelector('#shopBody .clsbox .btnrow')?.textContent || '')));
  await step(O, '주인: 신청 알림을 누르면 신청자 관리가 열림', async () => { const r = await follow(O, '가게 클래스'); return await until(O, () => /신청자 관리/.test(document.body.innerText) && !!document.querySelector('.aprow')) || JSON.stringify(r); });
  await step(O, '주인: 확정', async () => { await tap(O, '.aprow button', '확정'); return said(O, '확정했어요'); });
  await step(S, '손님: 확정 알림을 누르면 그 가게로', async () => { const r = await follow(S, '확정됐어요'); return r.view === 'shop' && r.shop === SHOP2 || JSON.stringify(r); });
  // ── 가게 삭제 ──
  await step(O, '주인: 확정된 수강생이 있으면 가게가 지워지지 않고, 가게 사진도 그대로', async () => { O.fine = /^400/;
    await shop(O); await tap(O, '.ownerbar button', '가게 관리'); await pick(O, 'button', '사진 바꾸기', blue); if (!await until(O, () => !!myShop.logo_url)) return '로고가 저장되지 않음'; const url = await O.evaluate(() => myShop.logo_url);
    await tap(O, 'button', '가게 삭제'); await type(O, '#sdWord', '삭제'); await tap(O, '#sdBtn'); const r = await said(O, '확정된 수강생이 있는'); if (r !== true) return r; return await loads(O, [url]) || '가게는 남았는데 로고 사진이 지워짐'; });
  await step(O, '주인: 확정을 취소한 뒤 가게 삭제', async () => { const e = await O.evaluate(async id => { const { data: p } = await sb.from('shop_posts').select('id').eq('shop_id', id).eq('kind', 'class').single(); const { data: a } = await sb.rpc('class_applicants', { p_post: p.id }); return (await sb.rpc('decide_class_application', { p_id: a[0].id, p_accept: false, p_note: null })).error?.message; }, SHOP2); if (e) return e; await calm(O); await O.evaluate(() => { openShopEdit().then(deleteMyShop); }); await type(O, '#sdWord', '삭제'); await tap(O, '#sdBtn'); return until(O, () => !myShop && view === 'my'); });
  await step(S, '손님: 지워진 가게의 알림을 눌러도 앱이 멈추지 않음', async () => { S.fine = /./; const r = await follow(S, '확정됐어요'); return !!r.view; });
})();
await Promise.all([reg, biz]);
await finish();
