// 시험용 서버에 넣는 꾸민 자료. 모두 지어낸 것이고 비밀번호는 실행할 때마다 새로 만든다(적거나 출력하지 않는다).
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

// 역할 시나리오(flows_role_*.mjs)의 계정 — 모두 보통 회원(테스트 계정이 아님)
//   applicant 작가 신청할 분 · student·student2 수강생 · shopper 가게 신청할 분 · owner 지울 가게의 주인 · host·guest·guest2 모임 · calm 차단하는 분 · troll 차단·신고당하는 분 · susp 정지된 분 · leaver 탈퇴할 분 · sup 서포터즈 · mhost·mgst·mpal·mcrew·msus(정지)·mauth(작가 겸 가게 주인) 새로 찾은 오류 63가지(flows_role_more.mjs) · again 회원 정보를 못 읽어 보는 분(가입 시험) · boss 관리자
const ROLES = ['applicant', 'student', 'student2', 'shopper', 'owner', 'host', 'guest', 'guest2', 'calm', 'troll', 'susp', 'leaver', 'sup', 'again', 'boss', 'mhost', 'mgst', 'mpal', 'msus', 'mauth', 'mcrew'];

export async function seed(db, api, serviceKey) {
  if (!/^http:\/\/127\.0\.0\.1:/.test(api)) throw new Error('시험용 서버가 아닙니다');
  const admin = createClient(api, serviceKey, { auth: { persistSession: false } }).auth.admin;
  const password = crypto.randomBytes(18).toString('base64url');
  const u = {};
  for (const k of ['a', 'b', 'c', 'd', 'newbie', 'maker', 'friend', 'testauthor', ...ROLES]) {
    const email = `ci-${k}@example.test`;
    const { data, error } = await admin.createUser({ email, password, email_confirm: true, user_metadata: { name: '검사-' + k } });
    if (error) throw new Error('시험 계정 만들기: ' + error.message);
    u[k] = { id: data.user.id, email };
  }
  const q = (s, p) => db.query(s, p);
  // '뜨개동네 지기' 계정: 서버 함수들이 정해진 번호로 부르므로 그 번호로 만든다
  const sup = /'([0-9a-f-]{36})'/.exec((await q(`select pg_get_functiondef('public._support_room(uuid)'::regprocedure) d`)).rows[0].d)?.[1];
  if (sup) { const { error } = await admin.createUser({ id: sup, email: 'ci-jigi@example.test', password: crypto.randomUUID(), email_confirm: true, user_metadata: { name: '뜨개동네 지기' } }); if (error) throw new Error('지기 계정: ' + error.message); }
  await q(`set session_replication_role = replica`);   // 꾸민 자료를 넣는 동안만 트리거를 쉬게 한다
  for (const [k, lat, lng] of [['a', 37.5006, 127.0364], ['b', 37.5016, 127.0374], ['c', 37.5008, 127.0366], ['d', 37.5018, 127.0376], ['maker', 37.4996, 127.0354], ['friend', 37.5026, 127.0344], ['testauthor', 37.5036, 127.0334], ...ROLES.map((k, i) => [k, 37.5040 + i * 0.0021, 127.0300 + (i % 4) * 0.0024])])
    await q(`update profiles set dong_name = '역삼1동', dong_code = '서울특별시|강남구|역삼1동', location = extensions.st_setsrid(extensions.st_makepoint($2::float8, $3::float8), 4326)::extensions.geography,
      onboarded_at = now() - interval '9 days', created_at = now() - interval '9 days', terms_agreed_at = now(), is_visible = true, skills = '{C01,C02}' where id = $1`, [u[k].id, lng, lat]);
  // 옛 누름 시험(flows.mjs)의 계정은 운영의 demo1·demo2 처럼 '테스트 계정' · 새 시험의 계정은 보통 회원(인증이 바로 게시되는 길을 보려고)
  await q(`update profiles set is_test = true where id = any($1)`, [[u.a.id, u.b.id, u.c.id, u.d.id, u.testauthor.id]]);
  await q(`update profiles set is_author = true, author_since = now() where id = any($1)`, [[u.maker.id, u.testauthor.id]]);
  const shop = (await q(`insert into shops(owner_id, name, kind, descr, address, location) values ($1, '검사용 공방', 'workshop', '자동 검사에서만 쓰는 꾸민 가게', '서울 강남구 꾸민길 1', extensions.st_setsrid(extensions.st_makepoint(127.0354, 37.4996), 4326)::extensions.geography) returning id`, [u.maker.id]).catch(async () =>
    q(`insert into shops(owner_id, name, descr, address, location) values ($1, '검사용 공방', '자동 검사에서만 쓰는 꾸민 가게', '서울 강남구 꾸민길 1', extensions.st_setsrid(extensions.st_makepoint(127.0354, 37.4996), 4326)::extensions.geography) returning id`, [u.maker.id]))).rows[0].id;
  await q(`insert into patterns(author_id, title, descr, craft, level, techniques) values ($1, '검사용 도안', '꾸민 도안', 'crochet', 1, '{C01,C02}')`, [u.maker.id]);
  await q(`insert into yarn_catalog(brand, product, norm_keys, status, ball_g, ball_m) values ('낙양', '검사용 실', '{검사용실}', 'verified', 50, 120)`);
  const room = (await q(`insert into rooms(kind) values ('direct') returning id`)).rows[0].id;
  await q(`insert into room_members(room_id, profile_id) values ($1, $2), ($1, $3)`, [room, u.maker.id, u.friend.id]);
  await q(`insert into friendships(requester_id, addressee_id, status) values ($1, $2, 'accepted')`, [u.maker.id, u.friend.id]);
  await q(`insert into friendships(requester_id, addressee_id, status) values ($1, $2, 'accepted')`, [u.c.id, u.d.id]);
  await q(`insert into posts(author_id, body) values ($1, '검사용으로 미리 넣은 글')`, [u.c.id]);
  if (sup) await q(`insert into admins(profile_id) values ($1) on conflict do nothing`, [sup]);
  // ── 역할 시나리오 ──
  const work = (id, t, tech) => q(`insert into works(profile_id, title, photo_url, techniques, review_status) values ($1, $2, '', $3, 'approved')`, [id, t, tech]);
  for (const n of [1, 2, 3]) await work(u.applicant.id, '검사용 작품 ' + n, '{C24}');
  await work(u.host.id, '검사용 작품', '{C01}');
  await q(`update profiles p set cert_count = (select count(*) from works w where w.profile_id = p.id) where id = any($1)`, [[u.applicant.id, u.host.id]]);
  await q(`update profiles set suspended_at = now() where id = $1`, [u.susp.id]);
  await q(`update profiles set supporter_badge = '1기 서포터즈' where id = $1`, [u.sup.id]);
  await q(`insert into admins(profile_id) values ($1)`, [u.boss.id]);
  const shop2 = (await q(`insert into shops(owner_id, name, kind, descr, address, location, is_active) select $1, '지울 공방', kind, '자동 검사에서만 쓰는 꾸민 가게', '서울 강남구 꾸민길 9', location, true from shops where id = $2 returning id`, [u.owner.id, shop])).rows[0].id;
  await q(`insert into friendships(requester_id, addressee_id, status) values ($1, $2, 'accepted'), ($1, $3, 'accepted'), ($2, $4, 'accepted')`, [u.host.id, u.guest.id, u.guest2.id, u.sup.id]);
  await q(`insert into posts(author_id, body) values ($1, '불편한 분이 쓴 글이에요'), ($2, '정지된 분이 쓴 글이에요'), ($3, '탈퇴할 분이 쓴 글이에요')`, [u.troll.id, u.susp.id, u.leaver.id]);
  // ── 새로 찾은 오류(flows_role_more.mjs) ──
  await q(`update profiles set is_author = true, author_since = now() where id = $1`, [u.mauth.id]);
  await q(`update profiles set suspended_at = now() where id = $1`, [u.msus.id]);
  await work(u.mhost.id, '검사용 작품', '{C01}'); await q(`update profiles set cert_count = 1 where id = $1`, [u.mhost.id]);
  await q(`insert into friendships(requester_id, addressee_id, status) values ($1, $2, 'accepted')`, [u.mhost.id, u.mpal.id]);
  const dm = (await q(`insert into rooms(kind) values ('direct') returning id`)).rows[0].id;
  await q(`insert into room_members(room_id, profile_id) values ($1, $2), ($1, $3)`, [dm, u.mhost.id, u.mpal.id]);
  await q(`insert into messages(room_id, sender_id, body, created_at) select $1, case when g % 2 = 0 then $2::uuid else $3::uuid end, '옛 대화 ' || g, now() - interval '2 days' + g * interval '1 minute' from generate_series(1, 450) g`, [dm, u.mhost.id, u.mpal.id]);
  await q(`insert into shops(owner_id, name, kind, descr, address, location, is_active) select $1, '겸업 공방', kind, '자동 검사에서만 쓰는 꾸민 가게', '서울 강남구 꾸민길 12', location, true from shops where id = $2`, [u.mauth.id, shop]);
  // 이미 시작한 모임 셋(주최 host · 참가 guest): 30분 전에 시작한 두 시간짜리 · 지난주에 시작한 매주 모임 · 어제 끝난 모임
  for (const [t, ago, rep] of [['지금 하는 모임', '30 minutes', 'once'], ['매주 여는 모임', '6 days', 'weekly'], ['어제 끝난 모임', '1 day', 'once']]) {
    const r = (await q(`insert into rooms(kind, title, created_by) values ('group', $1, $2) returning id`, [t, u.host.id])).rows[0].id;
    await q(`insert into room_members(room_id, profile_id) values ($1, $2), ($1, $3)`, [r, u.host.id, u.guest.id]);
    await q(`insert into meetups(room_id, created_by, title, place_name, location, starts_at, is_public, participant_count, duration_min, repeat)
      values ($1, $2, $3, '꾸민 카페', extensions.st_setsrid(extensions.st_makepoint(127.03, 37.51), 4326)::extensions.geography, now() - $4::interval, true, 2, 120, $5)`, [r, u.host.id, t, ago, rep]);
  }
  await q(`set session_replication_role = origin`);
  // 서버는 운영 주소의 사진만 받는다 → 시험용 서버의 주소(127.0.0.1)도 받게 한다(시험용 서버에서만)
  await q(`create or replace function public._own_storage_url(u text) returns boolean language sql immutable set search_path to 'public' as $f$ select u is null or u ~ '^http://127\.0\.0\.1:[0-9]+/sb/storage/v1/object/public/(avatars|shops)/[A-Za-z0-9/_.-]+$' $f$`);
  return { users: u, password, shop, shop2, room };
}
