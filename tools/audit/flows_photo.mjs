// 사진 첨부 — 사진 칸마다 회원처럼 누르고 골라, ① 그 화면에 보이고 ② 올린 뒤 실제로 열리고 ③ 상대에게도 보이는지.
//   새 사진 칸을 만들면 여기에 한 줄 더할 것.
import { open, step, until, tap, pick, photo, loads, wait, yes, calm, finish, U, ROOM } from './flows_lib.mjs';
const [red, blue, green] = [await photo('red', '#c0392b'), await photo('blue', '#2c5faa'), await photo('green', '#3E6B48')];
const [M, F] = await Promise.all([open(U.maker.email), open(U.friend.email)]);   // M = 작가이면서 가게 주인 · F = 그 뜨친(보통 회원)
const bg = (p, sel) => until(p, s => /url\("?blob:/.test(document.querySelector(s)?.style.backgroundImage || ''), sel, 5000);
const thumbs = (p, sel, n) => until(p, (s, n) => document.querySelectorAll(s + ' > div').length === n, sel, 5000).then(() => p.evaluate(s => document.querySelectorAll(s + ' > div').length, sel)).then(k => k === n || `사진이 ${n}장이어야 하는데 ${k}장`);
const last = (p, table, col) => p.evaluate(async ([t, c]) => { const { data, error } = await sb.from(t).select('*').eq(c, me.id).order('created_at', { ascending: false }).limit(1); if (error) throw new Error(error.message); return data[0]; }, [table, col]);
const plus = async (p, text) => { await calm(p); await p.evaluate(() => openPlusSheet()); await tap(p, '.plusrow', text); };

const work = (async () => {
  // ── 글 ──
  await step(F, '글쓰기: 사진 두 장을 고르면 보임', async () => { await plus(F, '동네 이웃에게'); await F.waitForSelector('#v-compose #sText', { visible: true }); await F.type('#sText', '자동 검사 글이에요'); await pick(F, '#v-compose .tools button', '', [red, blue]); return until(F, () => document.querySelectorAll('#sPv > div').length === 2); });
  let post;
  await step(F, '글쓰기: 게시하면 사진과 함께 저장됨', async () => { await tap(F, '#sPost'); if (!await until(F, () => view === 'comm')) return '게시 뒤 홈으로 가지 않음'; post = await last(F, 'posts', 'author_id'); return post?.photos?.length === 2 && post.body === '자동 검사 글이에요' && await loads(F, post.photos) || '사진이 저장되지 않음'; });
  // ── 완성작품 인증 ──
  await step(F, '인증: 완성작 사진 고르기', async () => { await plus(F, '완성작품 인증'); await pick(F, '#scap .scsd', '사진첩', red); return until(F, () => !!document.querySelector('#scShot')?.src); });
  await step(F, '인증: 기법이 보이는 사진 + 기법 고르기', async () => { await tap(F, '#scap button', '기법 가까이'); await pick(F, '#scap .scsd', '사진첩', blue); await tap(F, '#scap button', '기법 고르기'); await tap(F, '#scap .ccchips button'); await tap(F, '#scap .sccta', '다음'); await tap(F, '#scap .sccta', '없어요'); return await bg(F, '#wHero') && await thumbs(F, '#cfPhotos', 2); });
  await step(F, '인증: 이름 → 뜨개 이야기 → 미리보기', async () => { await F.type('#wTitle', '검사용 파우치'); await tap(F, '#v-cert .ccard button.btn', '다음'); await tap(F, '#subBody .tkbar button'); await F.type('#stKnow', '코를 하나 더 주우면 구멍이 안 생겨요'); await tap(F, '#subBody button.btn', '미리보기'); return until(F, () => /검사용 파우치/.test(document.querySelector('#cpvBody')?.textContent || '')); });
  let cert;
  await step(F, '인증: 게시하면 바로 올라감(사진 2장 · 기법 · 노하우)', async () => { await tap(F, '.cpvtwo button', '게시'); if (!await until(F, () => view === 'my', null, 12000)) return '게시 뒤 마이로 가지 않음'; cert = await F.evaluate(async () => { const { data: w } = await sb.from('works').select('*').eq('profile_id', me.id).limit(1).single(); const { data: q } = await sb.from('posts').select('*').eq('work_id', w.id).single(); return { w, q }; }); if (cert.q.photos.length !== 2) return '사진 ' + cert.q.photos.length + '장'; if (!(cert.w.techniques || []).length || !/구멍/.test(cert.w.knowhow || '')) return '기법·노하우가 저장되지 않음'; return await loads(F, cert.q.photos) || '올린 사진이 열리지 않음'; });
  await step(F, '인증: 쓰던 인증이 보관함에 남지 않음', async () => { await wait(300); return F.evaluate(async () => !(await cdLoad())); });
  // ── 프로필 사진 ──
  await step(F, '프로필 사진 바꾸기', async () => { await calm(F); await F.evaluate(() => { closeSub(); openOnboard(true); }); await pick(F, '#obOval', '', green); if (!await until(F, () => !!myProfile.avatar_url)) return '저장되지 않음'; return loads(F, [await F.evaluate(() => myProfile.avatar_url)]); });
  return { post, cert };
})();

const shop = (async () => {
  // ── 클래스 대표 사진([이정표 #51]: 같은 id 가 둘이라 9월부터 사진이 붙지 않았음) ──
  const openClass = async () => { await plus(M, '클래스'); await M.waitForSelector('#v-classform #cHero', { visible: true }); };
  await step(M, '클래스: 대표 사진을 고르면 그 화면에 보임', async () => { await openClass(); await pick(M, '#cHero', '', red); return await bg(M, '#cHero') || '고른 사진이 클래스 화면에 나타나지 않음'; });
  await step(M, '클래스: [추가]로 한 장 더', async () => { await pick(M, '#v-classform .cfphotos button', '추가', blue); return until(M, () => document.querySelectorAll('#v-classform .cfphotos > div').length === 2, null, 4000); });
  await step(M, '클래스: 취소하고 다시 열면 지난 사진이 남지 않음', async () => { await tap(M, '#v-classform .tbtn', '취소'); await yes(M); await wait(500); await openClass(); await wait(300); const left = await M.evaluate(() => document.querySelectorAll('#v-classform .cfphotos > div').length + (document.querySelector('#cHero').style.backgroundImage ? 1 : 0)); return !left || '지난 사진이 남아 있음'; });
  await step(M, '클래스: 게시하면 대표 사진과 함께 올라감', async () => {
    await pick(M, '#cHero', '', red); for (const [i, v] of [['cTitle', '검사용 클래스'], ['cWork', '파우치 1개'], ['cMax', '4'], ['cFee', '0']]) { await M.$eval('#' + i, e => { e.value = ''; }); await M.type('#' + i, v); }
    await tap(M, '#classPost'); if (!await until(M, () => view !== 'classform', null, 6000)) return '게시되지 않음';
    const s = await last(M, 'shop_posts', 'author_id'); return s?.kind === 'class' && s.photos.length === 1 && await loads(M, s.photos) || '사진이 저장되지 않음'; });
  // ── 가게 소식 · 모임 ──
  await step(M, '가게 소식: 대표 사진 고르고 게시', async () => { await plus(M, '가게 소식'); await pick(M, '#nHero', '', blue); if (!await bg(M, '#nHero')) return '고른 사진이 보이지 않음'; await M.type('#nTitle', '검사용 소식'); await tap(M, '#shopPost'); if (!await until(M, () => view !== 'shopform', null, 6000)) return '게시되지 않음'; const s = await last(M, 'shop_posts', 'author_id'); return s.title === '검사용 소식' && s.photos.length === 1 && await loads(M, s.photos); });
  await step(M, '모임 만들기: 대표 사진이 그 화면에 보임', async () => { await calm(M); await M.evaluate(() => { myProfile.cert_count = Math.max(1, myProfile.cert_count || 0); openMeetForm(); }); await pick(M, '#mHero', '', green); return await bg(M, '#mHero') && await thumbs(M, '#mfPhotos', 1); });
})();
const [{ post, cert }] = await Promise.all([work, shop]);

// ── 상대에게 보이는지 · 채팅 사진 ──
await step(M, '상대의 홈에 그 글이 사진과 함께 보임', async () => { if (!post) return '앞에서 글을 올리지 못함'; await M.evaluate(() => { try { closeSub(); closeSheet(); } catch (e) { } closeCompose.force = true; go('comm'); if (typeof feedReset === 'function') feedReset(); loadFeed(); }); return until(M, t => [...document.querySelectorAll('#feed .post')].some(e => e.textContent.includes(t) && e.querySelector('img')), '자동 검사 글이에요', 10000); });
await step(M, '상대에게 완성작품 인증이 보임', () => !cert ? '앞에서 인증을 올리지 못함' : M.evaluate(async id => { const { data } = await sb.from('posts').select('id').eq('id', id); return data.length === 1 || '상대에게 안 보임'; }, cert.q.id));
await step(F, '채팅: 글 보내기', async () => { await F.evaluate(r => openRoom(r), ROOM); await F.waitForSelector('#msgIn', { visible: true }); await wait(800); await F.type('#msgIn', '안녕하세요, 검사예요'); await tap(F, '.kksend'); return until(F, () => /검사예요/.test(document.querySelector('#msgs').textContent)); });
await step(M, '채팅: 상대가 열면 보임', async () => { await M.evaluate(r => openRoom(r), ROOM); return until(M, () => /검사예요/.test(document.querySelector('#msgs').textContent)); });
await step(F, '채팅: 사진 보내기', async () => { await wait(1500); await pick(F, '.kkplus', '', red); return until(F, () => [...document.querySelectorAll('#msgs img')].some(i => /chat-photos/.test(i.src) && i.naturalWidth > 0), null, 10000); });
await step(M, '채팅: 상대 화면에 사진이 바로 뜸(실시간)', () => until(M, () => [...document.querySelectorAll('#msgs img')].some(i => /chat-photos/.test(i.src) && i.naturalWidth > 0), null, 10000));
// 보내는 사이 방을 나가거나 옮겨도 고른 방에 들어간다(다른 분에게 사진이 가면 안 됨)
const inRoom = (r, like) => F.evaluate(async ([r, like]) => { const { data } = await sb.from('messages').select('body,photo_url').eq('room_id', r).eq('sender_id', me.id); return data.filter(m => like ? m.body === like : m.photo_url).length; }, [r, like]);
await step(F, '채팅: 사진을 보내는 사이 다른 방을 열어도 고른 방으로만 감', async () => {
  const before = await inRoom(ROOM); await F.evaluate(() => { const o = window.shrinkImage; window.__o = o; window.shrinkImage = async (...a) => { await new Promise(r => setTimeout(r, 1500)); return o(...a); }; });
  await pick(F, '.kkplus', '', red); await F.evaluate(() => { leaveRoom(); return openSupportRoom(); }); await until(F, () => view === 'room'); const other = await F.evaluate(async r => { for (let i = 0; i < 30 && (!roomId || roomId === r); i++) await new Promise(r => setTimeout(r, 100)); return roomId; }, ROOM);
  await wait(3500); await F.evaluate(() => { window.shrinkImage = window.__o; }); const [a, b] = [await inRoom(ROOM) - before, await inRoom(other)]; return a === 1 && b === 0 || `고른 방에 ${a}장 · 다른 방에 ${b}장`; });
await step(F, '채팅: 글을 보내고 바로 나가도 사라지지 않음', async () => {
  await F.evaluate(async r => { const o = window.loadBanned; window.__b = o; window.loadBanned = async () => { await new Promise(r => setTimeout(r, 800)); return o(); }; await openRoom(r); }, ROOM);
  await F.evaluate(() => { $('#msgIn').value = '보내고 바로 나가요'; sendMsg(); leaveRoom(); }); await wait(2000); await F.evaluate(() => { window.loadBanned = window.__b; }); const n = await inRoom(ROOM, '보내고 바로 나가요'); return n === 1 || `저장된 글 ${n}개 · ${await F.evaluate(() => TOASTS.at(-1))}`; });
await step(F, '채팅: 쓰던 글이 다른 방의 입력칸에 따라가지 않고, 돌아오면 그대로', async () => {
  await F.evaluate(r => openRoom(r), ROOM); await F.evaluate(() => { $('#msgIn').value = '쓰던 글'; leaveRoom(); }); await F.evaluate(() => openSupportRoom()); await wait(1200); const o = await F.evaluate(() => $('#msgIn').value); await F.evaluate(r => { leaveRoom(); return openRoom(r); }, ROOM); await wait(600); const b = await F.evaluate(() => { const v = $('#msgIn').value; $('#msgIn').value = ''; return v; }); return o === '' && b === '쓰던 글' || `다른 방: "${o}" · 돌아온 방: "${b}"`; });
await finish();
