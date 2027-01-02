// 모임 시나리오 — 여는 분(H)과 참가자(G·K): 만들기 → 참여 → 고치기 → 참여 취소 → 모임 취소, 신청·확정 모임, 이미 시작한 모임, 후기, 단체방
import { open, step, bug, until, tap, calm, wait, finish, type, yes, said, act, follow, U } from './flows_lib.mjs';
const [H, G, K, N] = await Promise.all([open(U.host.email), open(U.guest.email), open(U.sup.email), open(U.calm.email)]);   // N 인증이 없는 분
const make = async (title, opt) => { await calm(H); await H.evaluate(() => openMeetForm()); await H.waitForSelector('#mTitle', { visible: true }); await type(H, '#mTitle', title); await H.evaluate(o => { placePick.m = { name: '꾸민 카페', addr: '서울 강남구 꾸민길 3', lat: 37.505, lng: 127.035 }; renderMeetPlace(); if (o?.cap) { mCap = o.cap; } if (o?.apply) { segSet('#mFeeSeg', 'custom'); document.querySelector('#mFee').value = '1만원'; segSet('#mJoinSeg', 'apply'); meetApplyOK = true; } }, opt); await tap(H, '#meetPost'); if (!await until(H, () => view === 'comm', null, 8000)) throw new Error('만들어지지 않음: ' + await H.evaluate(() => TOASTS.at(-1))); return H.evaluate(async t => (await sb.from('meetups').select('id,room_id,join_mode').eq('title', t).eq('created_by', me.id).order('created_at', { ascending: false }).limit(1)).data[0], title); };
const see = async (p, id) => { await calm(p); await p.evaluate(id => openMeetup(id), id); await wait(700); return p.evaluate(() => [...document.querySelectorAll('button')].filter(b => b.getClientRects().length && b.closest('#sheet, .sheet, #sheetBg, [id*=sheet]')).map(b => b.textContent.trim()).join(' | ')); };
const byTitle = (p, t) => p.evaluate(async t => (await sb.from('meetups').select('id').eq('title', t).limit(1)).data[0]?.id, t);

await step(N, '인증이 없는 분: 모임 만들기 대신 인증 안내', async () => { await N.evaluate(() => openMeetForm()); return until(N, () => /완성작품 인증이 필요해요/.test(document.body.textContent)); });
let m, a;
await step(H, '모임 만들기(정원 2)', async () => { m = await make('검사용 모임', { cap: 2 }); return !!m; });
await step(G, '참가자: 홈의 모임 칸에 보임', async () => { await calm(G); await G.evaluate(() => { commFilter = 'meet'; go('comm'); }); return until(G, () => /검사용 모임/.test(document.querySelector('#feed')?.textContent || ''), null, 10000); });
await step(G, '참가자: 참여하기 → 채팅방', async () => { await see(G, m.id); await tap(G, 'button', '참여하기'); await type(G, '#jmNote', '처음이에요'); await tap(G, '#jmGo'); return until(G, () => view === 'room' && /모임에 참여했어요/.test(document.querySelector('#msgs').textContent)); });
await step(H, '여는 분: 참여 알림을 누르면 그 모임이 열림', async () => { const r = await follow(H, '검사용 모임'); return /검사용 모임/.test(await H.evaluate(() => document.body.innerText)) || JSON.stringify(r); });
await step(K, '정원이 찬 모임은 참여가 막힘', async () => { const b = await see(K, m.id); return /정원이 찼어요/.test(b) || b; });
await step(H, '모임 고치기(시간) → 참가자에게 알림', async () => { await calm(H); await H.evaluate(id => editMeetOpen(id), m.id); await until(H, () => document.querySelector('#mTitle').value === '검사용 모임'); await H.$eval('#mClock', e => { e.value = '15:30'; }); await tap(H, '#meetPost'); const r = await said(H, '참여자 1명에게'); return r === true ? act(G, '바뀌었어요') : r; });
await step(G, '참가자: 바뀐 알림을 누르면 그 모임으로', async () => { const r = await follow(G, '바뀌었어요'); return await G.evaluate(() => /참여 취소/.test(document.body.innerText)) || JSON.stringify(r); });
await step(G, '참가자: 참여 취소', async () => { await see(G, m.id); await tap(G, 'button', '참여 취소'); await tap(G, '#lmGo'); return said(G, '참여를 취소했어요'); });
await step(G, '참가자: 취소한 뒤 다시 참여할 수 있음', async () => { await see(G, m.id); await tap(G, 'button', '참여하기'); await tap(G, '#jmGo'); return until(G, () => view === 'room'); });
await step(H, '모임 취소 → 참가자에게 알림', async () => { await see(H, m.id); await tap(H, 'button', '모임 취소'); await tap(H, '#cmGo'); const r = await said(H, '모임을 취소했어요'); return r === true ? act(G, '검사용 모임') : r; });
await step(G, '참가자: 취소 알림을 눌러도 오류 없이 채팅으로', async () => { await calm(G); await G.evaluate(() => openActivity()); await until(G, () => actRows.some(n => n.kind === 'meetup_cancel')); await G.evaluate(() => openNotif(actRows.findIndex(n => n.kind === 'meetup_cancel'))); return until(G, () => view === 'chats'); });
await step(G, '참가자: 취소된 모임의 채팅방에서 나갈 수 있음', () => G.evaluate(async r => { const x = await sb.rpc('room_leave', { p_room: r }); return !x.error || x.error.message; }, m.room_id));

// ── 신청 → 확정 모임 ──
await step(H, '참가비 모임 만들기(신청을 받아 확정)', async () => { a = await make('신청 모임', { apply: 1 }); return a.join_mode === 'apply' || '신청 방식이 저장되지 않음: ' + a.join_mode; });
const apply = async p => { await see(p, a.id); await tap(p, 'button', '참여 신청'); await tap(p, '#maGo'); return said(p, '신청했어요'); };
await step(G, '참가자: 참여 신청', () => apply(G));
await step(G, '참가자: 신청 취소 뒤 다시 신청', async () => { await tap(G, 'button', '신청 취소'); const r = await said(G, '신청을 취소했어요'); return r === true ? apply(G) : r; });
await step(H, '여는 분: 신청 알림 → 신청자 관리 → 확정', async () => { await follow(H, '참여를 신청했어요'); await tap(H, 'button', '신청자 관리'); await tap(H, '.archit button', '확정'); return said(H, '확정했어요'); });
await step(G, '참가자: 확정 알림을 누르면 모임이 열리고 채팅 가능', async () => { await follow(G, '모임 참여가 확정됐어요'); await G.evaluate(() => loadMyRooms()); const b = await see(G, a.id); return /단체 채팅 열기/.test(b) || b; });
await step(G, '참가자: 확정 뒤 참여 취소', async () => { await tap(G, 'button', '참여 취소'); await tap(G, '#lmGo'); return said(G, '참여를 취소했어요'); });
await step(H, '여는 분: 참여를 취소한 분이 신청자 관리에 [확정]으로 남지 않음', () => H.evaluate(async id => { const { data } = await sb.rpc('meetup_applicants', { p_meetup: id }); return !(data || []).some(r => r.status === 'accepted') || '취소했는데 확정으로 보임'; }, a.id));
await step(K, '다른 분도 신청해 둠', () => apply(K));
await step(H, '신청을 받은 모임을 취소하면 기다리던 분에게도 알림', async () => { await see(H, a.id); await tap(H, 'button', '모임 취소'); await tap(H, '#cmGo'); const r = await said(H, '모임을 취소했어요'); return r === true ? act(K, '신청 모임') : r; });

// ── 이미 시작한 모임 ──
await step(G, '30분 전에 시작한 두 시간짜리 모임: 아직 진행 중으로 보임', async () => { const t = await G.evaluate(async () => { const { data: m } = await sb.from('meetups').select('*').eq('title', '지금 하는 모임').single(); await loadMyRooms(); return meetupCard(m).replace(/<[^>]+>/g, ' '); }); return !/종료/.test(t) || '카드에 종료로 보임: ' + t.replace(/\s+/g, ' ').trim().slice(0, 90); });
await step(K, '매주 여는 모임: 첫 회가 지나도 참여할 수 있음', async () => { K.fine = /^400/; const id = await byTitle(K, '매주 여는 모임'); const b = await see(K, id); if (!/참여하기/.test(b)) return '참여 버튼이 없음: ' + b; const late = await K.evaluate(async id => { const { data: m } = await sb.from('meetups').select('*').eq('id', id).single(); return +mNext(m) + (m.duration_min || 120) * 6e4 > Date.now() && document.querySelector('#sheet').textContent.includes(fmtWhen(mNext(m))); }, id); if (!late) return '다음 날짜가 아니라 지난 날짜가 보임: ' + b; await tap(K, '#sheet button', '참여하기'); await tap(K, '#jmGo'); return until(K, () => view === 'room'); });
await step(H, '매주 여는 모임: 여는 분이 고치거나 그만둘 수 있음', async () => { const id = await byTitle(H, '매주 여는 모임'); const b = await see(H, id); if (!/모임 취소/.test(b) || !await H.evaluate(() => /모임 수정/.test(document.querySelector('#sheet').textContent))) return '수정·취소 버튼이 없음: ' + b; return true; });
await step(G, '매주 여는 모임: 참가자가 나갈 수 있음', async () => { G.fine = /^400/; const id = await byTitle(G, '매주 여는 모임'); const b = await see(G, id); if (/참여 취소/.test(b)) return true; const e = await G.evaluate(async id => { const { data: m } = await sb.from('meetups').select('room_id').eq('id', id).single(); return (await sb.rpc('room_leave', { p_room: m.room_id })).error?.message; }, id); return !e || `[참여 취소] 버튼이 없고, 채팅방 나가기는 "${e}"`; });
await step(H, '매주 여는 모임: 여는 분이 그만두면 사라짐', async () => { const id = await byTitle(H, '매주 여는 모임'); await see(H, id); await tap(H, 'button', '모임 취소'); await tap(H, '#cmGo'); const r = await said(H, '모임을 취소했어요'); if (r !== true) return r; return H.evaluate(async id => !(await sb.from('meetups').select('id').eq('id', id)).data.length || '그대로 남음', id); });
await step(G, '끝난 모임: 후기 쓰기', async () => { const id = await byTitle(G, '어제 끝난 모임'); await see(G, id); await tap(G, 'button', '후기 쓰기'); await type(G, '#sText', '즐거웠어요'); await tap(G, '#sPost'); if (!await until(G, () => view !== 'compose')) return '올라가지 않음'; await see(H, id); return until(H, () => /즐거웠어요/.test(document.body.innerText)); });
await step(H, '마이 › 모임 목록이 열림', async () => { await calm(H); await H.evaluate(() => goMy('thread', 'meetups')); return until(H, () => /어제 끝난 모임/.test(document.querySelector('#myFeed')?.textContent || '')); });

// ── 단체방 ──
let room;
await step(H, '단체방 만들기', async () => { await calm(H); await H.evaluate(() => openGroupForm()); await type(H, '#grpTitle', '검사 단체방'); await tap(H, '#grpMembers button'); await H.evaluate(() => document.querySelector('button[onclick="createGroup()"]').click()); if (!await until(H, () => view === 'room')) return '열리지 않음: ' + await H.evaluate(() => TOASTS.at(-1)); room = await H.evaluate(() => roomId); return true; });
await step(G, '초대받은 분의 채팅 목록에 단체방이 보임', async () => { await calm(G); await G.evaluate(() => go('chats')); return until(G, () => /검사 단체방/.test(document.querySelector('#chatsBody').textContent)); });
await step(G, '단체방: 글을 보내면 만든 분 화면에 바로 뜸', async () => { await G.evaluate(r => openRoom(r), room); await G.waitForSelector('#msgIn', { visible: true }); await wait(800); await G.type('#msgIn', '반가워요'); await tap(G, '.kksend'); return until(H, () => /반가워요/.test(document.querySelector('#msgs').textContent)); });
await step(H, '단체방 안에서 참여자 창 열기', async () => { await until(H, () => !document.querySelector('#invBtn').hidden); await tap(H, '#invBtn'); return until(H, () => /참여 중 2명/.test(document.querySelector('#invList')?.textContent || '')); });
await step(G, '단체방 나가기 → 목록에서 사라짐', async () => { await G.evaluate(async r => { await go('chats'); chLeave(r); }, room); await tap(G, 'button.r', '나가기'); const r = await said(G, '대화방에서 나갔어요'); return r === true ? until(G, () => !/검사 단체방/.test(document.querySelector('#chatsBody').textContent)) : r; });
await step(H, '나간 뒤 남은 분의 단체방에 참여 중으로 남지 않음', async () => { await H.evaluate(r => { closeSub(); return openRoom(r); }, room); await wait(900); const t = await H.evaluate(() => document.querySelector('#invBtn').textContent); return /참여자 1$/.test(t.trim()) || t; });
await finish();
