// 작가 시나리오 — 신청 → 관리자 승인 → 작가 화면 꾸미기 → 클래스 열기 → 수강생 신청·확정·입금·취소 → 고치기·지우기
import { open, step, bug, until, tap, pick, photo, loads, calm, wait, finish, type, yes, act, follow, U } from './flows_lib.mjs';
const red = await photo('a_red', '#c0392b');
const [A, S, T, B] = await Promise.all([open(U.applicant.email), open(U.student.email), open(U.student2.email), open(U.boss.email)]);   // A 작가가 될 분 · S·T 수강생 · B 관리자
const toast = p => p.evaluate(() => TOASTS.at(-1) || '');

// ── 작가 신청 ──
await step(S, '인증이 모자란 분: 신청 대신 안내가 보임', async () => { await S.evaluate(() => openAuthorApply()); return until(S, () => /3개부터 신청/.test(document.querySelector('#sheet')?.textContent || document.body.textContent)); });
await step(A, '작가 신청하기', async () => { await A.evaluate(() => openAuthorApply()); await type(A, '#auName', '검사 이름'); await type(A, '#auLink', 'https://example.com/me'); await type(A, '#auNote', '직접 만든 도안이 있어요'); await tap(A, '#auSend'); return until(A, () => TOASTS.some(t => /신청했어요/.test(t))); });
await step(A, '작가 신청: 다시 열면 확인 중으로 보이고 취소할 수 있음', async () => { await A.evaluate(() => openAuthorApply()); await tap(A, 'button', '신청 취소'); await yes(A); return until(A, () => TOASTS.some(t => /신청을 취소했어요/.test(t))); });
await step(A, '작가 신청: 취소한 뒤 다시 신청', async () => { await A.evaluate(() => openAuthorApply()); await type(A, '#auName', '검사 이름'); await tap(A, '#auSend'); return until(A, async () => { const { data } = await sb.from('author_applications').select('status').eq('profile_id', me.id); return data?.length === 1 && data[0].status === 'pending'; }); });
await step(B, '관리자: 작가 승인', () => B.evaluate(async u => { const { data } = await sb.from('author_applications').select('id').eq('profile_id', u); const r = await sb.rpc('admin_decide_author', { p_id: data[0].id, p_approve: true, p_reason: null }); return !r.error || r.error.message; }, U.applicant.id));
await step(A, '승인 알림이 활동에 옴', async () => { await act(A, '작가로 승인됐어요'); return true; });
await step(A, '앱을 켜 둔 채 승인돼도 설정에 작가 메뉴가 생김', async () => { await A.evaluate(() => { meFreshAt = 0; go('my'); }); return until(A, () => myProfile.is_author && /작가/.test(document.querySelector('#myBody .nm')?.textContent || '')); });

// ── 작가 화면 꾸미기 ──
await step(A, '작가 화면: 맨 위 사진 넣기', async () => { await calm(A); await A.evaluate(() => openAuthorPageEdit()); await pick(A, 'button', '사진 고르기', red); if (!await until(A, () => !!myProfile.cover_url)) return '저장되지 않음'; return loads(A, [await A.evaluate(() => myProfile.cover_url)]); });
await step(A, '작가 화면: 링크 저장', async () => { await wait(400); await type(A, '#apL0', 'instagram.com/knit_test'); await tap(A, '#apSave'); return until(A, async () => (await sb.from('profiles').select('author_links').eq('id', me.id).single()).data.author_links?.[0] === 'https://instagram.com/knit_test'); });
await step(A, '작가 화면: 사진 빼기', async () => { await A.evaluate(() => openAuthorPageEdit()); await tap(A, 'button', '사진 빼기'); return until(A, () => myProfile.cover_url === null); });
await step(A, '내 작가 화면 보기', async () => { await calm(A); await A.evaluate(() => openProfile(me.id, false, true)); return until(A, () => view === 'profile' && /작가 화면 꾸미기/.test(document.querySelector('#profBody').textContent)); });

// ── 팔로우 · 문의 ──
await step(S, '회원: 작가를 팔로우', async () => { await calm(S); await S.evaluate(id => openProfile(id), U.applicant.id); await tap(S, '#profBody .pgacts button', '팔로우'); return until(S, () => /팔로우 중/.test(document.querySelector('#profBody .pgacts')?.textContent || '')); });
await step(S, '회원: 작가에게 문의하면 대화방이 열리고 글이 감', async () => { await tap(S, '#profBody .pgacts button', '문의'); await S.waitForSelector('#msgIn', { visible: true }); await wait(700); await S.type('#msgIn', '클래스가 궁금해요'); await tap(S, '.kksend'); return until(S, () => /클래스가 궁금해요/.test(document.querySelector('#msgs').textContent)); });
await step(A, '작가: 문의가 채팅 목록에 보임', async () => { await A.evaluate(() => go('chats')); return until(A, () => /클래스가 궁금해요/.test(document.querySelector('#chatsBody').textContent)); });
await step(S, '대화방에서 뒤로 가면 작가 화면으로', async () => { await S.evaluate(() => leaveRoom()); return until(S, id => view === 'profile' && profId === id, U.applicant.id, 4000); });

// ── 클래스 열기 ──
const fill = async (p, o) => { for (const [i, v] of Object.entries(o)) await type(p, '#' + i, v); };
await step(A, '작가: 클래스 열기(정원 1 · 계좌이체)', async () => { await calm(A); await A.evaluate(() => openClassForm()); await pick(A, '#cHero', '', red); await fill(A, { cTitle: '검사용 작가 클래스', cWork: '파우치', cMax: '1', cFee: '30000', cPlaceTxt: '꾸민 카페' }); await tap(A, '#cPay button', '계좌이체'); await tap(A, '#classPost'); return until(A, () => view === 'my', null, 8000); });
const cid = await A.evaluate(async () => (await sb.from('shop_posts').select('id').eq('author_id', me.id).eq('kind', 'class').single()).data?.id);
await step(A, '작가: 마이 › 클래스에 연 클래스가 보임', () => until(A, () => /검사용 작가 클래스/.test(document.querySelector('#myFeed')?.textContent || '')));
await step(S, '팔로워: 활동의 클래스 알림을 누르면 그 작가의 화면으로', async () => { const r = await follow(S, '클래스를 열었어요'); return r.view === 'profile' && r.prof === U.applicant.id || `엉뚱한 화면: ${JSON.stringify(r)}`; });
await step(S, '팔로워: 클래스 알림에서 클래스 탭까지 바로', () => S.evaluate(() => /classes/.test(document.querySelector('#profTabs .on')?.dataset.t || '') || '작가 화면의 첫 탭이 열림'));

// ── 신청 · 확정 ──
const apply = async p => { await calm(p); await p.evaluate(id => openProfile(id), U.applicant.id); await until(p, () => view === 'profile'); await tap(p, '#profTabs button', '클래스'); await tap(p, '#profFeed .clsbox button', '신청하기'); await tap(p, '#capSend'); return until(p, () => TOASTS.some(t => /호스트가 확정하면/.test(t))); };
await step(S, '수강생 1: 클래스 신청', () => apply(S));
await step(T, '수강생 2: 같은 클래스 신청', () => apply(T));
await step(S, '신청한 클래스: 마이 › 클래스에서 누르면 그 클래스로', async () => { await S.evaluate(() => { myTab = 'classes'; goMy('thread', 'classes'); }); await tap(S, '#myFeed .aprow', '검사용 작가 클래스'); await wait(1500); const r = await S.evaluate(() => ({ view, prof: profId, t: TOASTS.at(-1) })); if (!(r.view === 'profile' && r.prof === U.applicant.id)) return `열리지 않음: ${JSON.stringify(r)}`; return until(S, () => document.querySelector('#profTabs .on')?.dataset.t === 'classes' && /검사용 작가 클래스/.test(document.querySelector('#profFeed').textContent)); });
await step(A, '작가: 신청자 관리에서 확정', async () => { await calm(A); await A.evaluate(id => openClassApplicants(id), cid); await tap(A, '.aprow button', '확정'); return until(A, () => TOASTS.some(t => /확정했어요/.test(t))); });
const acc = await A.evaluate(async id => (await sb.rpc('class_applicants', { p_post: id })).data, cid);
const first = acc.find(r => r.status === 'accepted')?.user_id === U.student.id ? S : T, second = first === S ? T : S;
await step(A, '작가: 정원이 차면 더 확정되지 않음(안내만)', async () => { A.fine = /^400/; await wait(600); await tap(A, '.aprow button.p', '확정'); return until(A, () => TOASTS.some(t => /최대 인원\(1명\)/.test(t))) || toast(A); });
await step(first, '수강생: 확정 알림을 누르면 그 작가의 화면으로', async () => { const r = await follow(first, '확정됐어요'); return r.view === 'profile' && r.prof === U.applicant.id || `엉뚱한 화면: ${JSON.stringify(r)} · ${await toast(first)}`; });
await step(first, '수강생: 클래스 채팅방이 열림', async () => { await first.evaluate(async () => { const { data } = await sb.rpc('my_class_applications'); openRoom(data[0].room_id); }); return until(first, () => /확정됐어요/.test(document.querySelector('#msgs')?.textContent || '')); });
await step(A, '작가: 입금 확인 → 수강생에게 알림', async () => { await A.evaluate(id => openClassApplicants(id), cid); await tap(A, '.aprow button', '입금 확인'); await act(first, '입금이 확인됐어요'); return true; });
await step(second, '다른 회원: 정원이 찬 클래스는 신청 버튼이 막힘', () => second.evaluate(async id => { const r = await sb.rpc('cancel_class_application', { p_post: id }); if (r.error) return r.error.message; await openProfile(profId); document.querySelector('#profTabs [data-t="classes"]').click(); await new Promise(r => setTimeout(r, 1200)); const t = document.querySelector('#profFeed .clsbox .btnrow')?.textContent || ''; return /정원이 찼어요/.test(t) || '버튼: ' + t; }, cid));
await step(A, '작가: 클래스 일시를 고치면 저장되고 수강생에게 알림', async () => { await calm(A); await A.evaluate(id => editShopPost(id), cid); await until(A, () => document.querySelector('#cTitle').value === '검사용 작가 클래스'); await A.$eval('#cClock', e => { e.value = '16:30'; }); await tap(A, '#classPost'); if (!await until(A, () => view === 'my')) return '저장되지 않음: ' + await toast(A); await act(first, '바뀌었어요'); return true; });
await step(A, '작가: 확정한 인원보다 적은 정원으로는 못 고침', () => A.evaluate(async id => { const { data: p } = await sb.from('shop_posts').select('extra').eq('id', id).single(); return p.extra.max === 1; }, cid));
await step(A, '작가: 확정 취소를 누르면 앱 안의 창이 뜸(휴대폰 기본 창이 아님)', async () => { await calm(A); await A.evaluate(id => openClassApplicants(id), cid); await tap(A, '.aprow button', '확정 취소'); if (!await until(A, () => document.querySelector('#cnNote')?.getClientRects().length)) return '창이 뜨지 않음'; await tap(A, '#sheet button', '돌아가기'); return until(A, () => [...document.querySelectorAll('.aprow button')].some(b => b.textContent === '확정 취소')); });
await step(first, '수강생: 확정된 클래스를 취소하고 다시 신청', () => first.evaluate(async id => { let r = await sb.rpc('cancel_class_application', { p_post: id }); if (r.error) return '취소: ' + r.error.message; r = await sb.rpc('apply_class', { p_post: id, p_note: null }); return !r.error || '다시 신청: ' + r.error.message; }, cid));
await step(A, '작가: 수강생이 취소하면 작가에게 알림', async () => { await act(A, '취소'); return true; });
await step(A, '작가: 클래스 삭제', async () => { await calm(A); await A.evaluate(() => goMy('thread', 'classes')); await until(A, () => /검사용 작가 클래스/.test(document.querySelector('#myFeed')?.textContent || '')); await tap(A, '#myFeed .spost button', '삭제'); await yes(A); return until(A, async id => !(await sb.from('shop_posts').select('id').eq('id', id)).data.length, cid); });
await step(first, '수강생: 지워진 클래스가 마이에 남지 않음', () => first.evaluate(async () => { const { data } = await sb.rpc('my_class_applications'); return !data?.length || '남아 있음'; }));
// ── 작가 해제 ──
await step(B, '관리자: 작가 해제 → 작가 메뉴가 사라짐', async () => { const r = await B.evaluate(async u => (await sb.rpc('admin_set_author', { p_profile: u, p_on: false })).error?.message, U.applicant.id); if (r) return r; await A.evaluate(() => { meFreshAt = 0; go('my'); }); return until(A, () => !myProfile.is_author); });
await finish();
