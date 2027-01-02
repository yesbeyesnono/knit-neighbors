// 시험용 서버에 넣는 꾸민 자료. 모두 지어낸 것이고 비밀번호는 실행할 때마다 새로 만든다(적거나 출력하지 않는다).
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

export async function seed(db, api, serviceKey) {
  if (!/^http:\/\/127\.0\.0\.1:/.test(api)) throw new Error('시험용 서버가 아닙니다');
  const admin = createClient(api, serviceKey, { auth: { persistSession: false } }).auth.admin;
  const password = crypto.randomBytes(18).toString('base64url');
  const u = {};
  for (const k of ['a', 'b', 'c', 'd', 'newbie', 'maker', 'friend', 'testauthor']) {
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
  for (const [k, lat, lng] of [['a', 37.5006, 127.0364], ['b', 37.5016, 127.0374], ['c', 37.5008, 127.0366], ['d', 37.5018, 127.0376], ['maker', 37.4996, 127.0354], ['friend', 37.5026, 127.0344], ['testauthor', 37.5036, 127.0334]])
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
  await q(`set session_replication_role = origin`);
  return { users: u, password, shop, room };
}
