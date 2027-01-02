// 가게 4 — 소식 사진 여러 장, 차단 관계와 클래스 신청. 시험용 서버 전용
import { execFileSync } from 'node:child_process';
import { open, step, until, tap, photo, pick, wait, finish, U } from './flows_lib.mjs';
const db = s => execFileSync('psql', ['-h', '127.0.0.1', '-p', '54322', '-U', 'postgres', '-Atc', s], { env: { ...process.env, PGPASSWORD: 'postgres' } }).toString().trim();
const a = await photo('shop_red', '#c0392b'), b = await photo('shop_blue', '#2b62c0'), shop = db(`select id from shops where owner_id='${U.owner.id}'`);
db(`delete from shop_posts where shop_id='${shop}'; delete from friendships where status='blocked' and requester_id='${U.owner.id}' and addressee_id='${U.sguest.id}'; delete from notifications where recipient_id='${U.sguest.id}'`);
const c = db(`insert into shop_posts(shop_id,author_id,kind,title,extra) values ('${shop}','${U.owner.id}','class','나갔다 오기', jsonb_build_object('v',1,'max',3,'min',1,'fee',0,'level',1,'craft','crochet','duration_min',120,'refund','규정','starts_at',now()+interval '5 days')) returning id`).split('\n')[0];
const [O, A] = [await open(U.owner.email), await open(U.sguest.email)];
for (const p of [O, A]) p.on('pageerror', e => console.error('PAGEERR', e.stack?.slice(0, 400)));
const toastLast = p => p.evaluate(() => TOASTS.slice(-1)[0] || '');
const set = (p, id, v) => p.$eval('#' + id, (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, v);
const rpc = (p, n, x) => p.evaluate(async (n, x) => { const r = await sb.rpc(n, x); return r.error ? '오류: ' + r.error.message : r.data; }, n, x);
// const ap = () => db(`select id from class_applications where post_id='${c}' and profile_id='${U.sguest.id}'`);
await step(O, '소식 사진 두 장 올리기 → 손님 화면에 두 장', async () => { await O.evaluate(() => openShopNewsForm()); await O.waitForSelector('#nTitle', { visible: true }); await set(O, 'nTitle', '사진 소식'); await set(O, 'nBody', '사진 두 장'); await pick(O, '#nHero', '', [a, b]); await wait(600); await tap(O, '#shopPost'); if (!await until(O, () => view === 'shop', null, 9000)) return await toastLast(O); return db(`select coalesce(array_length(photos,1),0) from shop_posts where title='사진 소식' and shop_id='${shop}'`) === '2' || '저장된 장수 ' + db(`select to_jsonb(p)::text from shop_posts p where title='사진 소식'`).slice(0, 300); });
await step(A, '[오류] 가게 주인이 차단한 회원은 그 가게 클래스에 신청할 수 없음', async () => { db(`delete from class_applications where post_id='${c}'; delete from friendships where requester_id in ('${U.owner.id}','${U.sguest.id}') and addressee_id in ('${U.owner.id}','${U.sguest.id}'); insert into friendships(requester_id,addressee_id,status) values ('${U.owner.id}','${U.sguest.id}','blocked')`); const r = await rpc(A, 'apply_class', { p_post: c, p_note: null }); const o = await rpc(A, 'open_inquiry_room', { p_kind: 'shop', p_id: shop }); A.errs.length = 0; db(`delete from friendships where status='blocked' and requester_id='${U.owner.id}' and addressee_id='${U.sguest.id}'; delete from class_applications where post_id='${c}'`); return /^오류/.test(r) || '차단당한 회원의 신청이 그대로 들어감(문의 대화는: ' + o + ')'; });
await finish();
