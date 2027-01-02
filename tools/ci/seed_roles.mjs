// 역할별 시나리오 시험의 꾸민 회원. 시험용 서버(127.0.0.1)에만 넣는다 — 모두 지어낸 것.
//   seed.mjs 의 계정은 그대로 두고, 역할마다 따로 만든다(한 시나리오가 다른 시나리오의 회원을 건드리지 않게).
import { createClient } from '@supabase/supabase-js';
// pro: 작가·가게 주인 — 웹에서 로그인하면 앱이 한 번 다시 열린다(WEB_PRO)
export const ROLES = {
  wapply: '작가신청', writer: '작가님', wfan: '작가팬', wbuyer: '도안구매',
  sapply: '가게신청', owner: '공방주인', sguest: '수강생가', sguest2: '수강생나',
  host: '모임장', g1: '참가자가', g2: '참가자나', g3: '참가자다',
  sup: '서포터', banned: '정지회원', gone: '탈퇴예정', blk1: '차단한이', blk2: '차단된이', plain: '일반회원', plain2: '일반회원둘',
  admin: '관리자', target: '처리대상', reporter: '신고한이',
};
export async function seedRoles(db, api, serviceKey, password) {
  if (!/^http:\/\/127\.0\.0\.1:/.test(api)) throw new Error('시험용 서버가 아닙니다');
  const admin = createClient(api, serviceKey, { auth: { persistSession: false } }).auth.admin, u = {}, q = (s, p) => db.query(s, p);
  for (const [k, name] of Object.entries(ROLES)) {
    const email = `ci-${k}@example.test`, { data, error } = await admin.createUser({ email, password, email_confirm: true, user_metadata: { name } });
    if (error) throw new Error('역할 계정 만들기: ' + error.message);
    u[k] = { id: data.user.id, email, name };
  }
  await q(`set session_replication_role = replica`);
  let i = 0;
  for (const [k, name] of Object.entries(ROLES)) { i++; await q(`update profiles set nickname = $4, dong_name = '역삼1동', dong_code = '서울특별시|강남구|역삼1동', location = extensions.st_setsrid(extensions.st_makepoint($2::float8, $3::float8), 4326)::extensions.geography,
    onboarded_at = now() - interval '9 days', created_at = now() - interval '9 days', terms_agreed_at = now(), is_visible = true, skills = '{C01,C02}' where id = $1`, [u[k].id, 127.03 + (i % 5) * 0.002, 37.498 + Math.floor(i / 5) * 0.002, name]); }
  await q(`update profiles set is_author = true, author_since = now() where id = $1`, [u.writer.id]); u.writer.pro = true;
  const shop = (await q(`insert into shops(owner_id, name, kind, descr, address, location) values ($1, '꾸민 공방', 'studio', '시나리오 시험용', '서울 강남구 꾸민길 2', extensions.st_setsrid(extensions.st_makepoint(127.034, 37.5), 4326)::extensions.geography) returning id`, [u.owner.id])).rows[0].id; u.owner.pro = true;
  await q(`insert into patterns(author_id, title, descr, craft, level, techniques, status) values ($1, '작가의 도안', '꾸민 도안', 'crochet', 1, '{C01,C02}', 'published')`, [u.writer.id]).catch(() => q(`insert into patterns(author_id, title, descr, craft, level, techniques) values ($1, '작가의 도안', '꾸민 도안', 'crochet', 1, '{C01,C02}')`, [u.writer.id]));
  const rooms = {};
  const friends = async (a, b) => { await q(`insert into friendships(requester_id, addressee_id, status) values ($1, $2, 'accepted')`, [u[a].id, u[b].id]); const r = (await q(`insert into rooms(kind) values ('direct') returning id`)).rows[0].id; await q(`insert into room_members(room_id, profile_id) values ($1, $2), ($1, $3)`, [r, u[a].id, u[b].id]); rooms[a + '_' + b] = r; };
  await friends('plain', 'plain2'); await friends('blk1', 'blk2'); await friends('host', 'g1'); await friends('gone', 'plain2');
  for (const k of ['host', 'owner', 'plain', 'writer']) await q(`update profiles set cert_count = 1 where id = $1`, [u[k].id]).catch(() => { });
  for (const [k, t] of [['target', '처리 대상 회원의 글'], ['blk2', '차단될 회원의 글'], ['plain2', '일반 회원 둘째의 글']]) await q(`insert into posts(author_id, body) values ($1, $2)`, [u[k].id, t]);
  await q(`insert into admins(profile_id) values ($1) on conflict do nothing`, [u.admin.id]);
  await q(`insert into supporter_cohorts(name, ends_at) select '1기', now() + interval '50 days' where not exists (select 1 from supporter_cohorts)`);
  await q(`update profiles set supporter_badge = '1기 서포터즈' where id = $1`, [u.sup.id]); await q(`insert into supporters(user_id, cohort_id, ends_at, ref_code) select $1, id, now() + interval '50 days', 'CITEST' from supporter_cohorts order by id limit 1`, [u.sup.id]);
  await q(`insert into app_config(key, value) values ('shops_everywhere', 'true') on conflict (key) do update set value = excluded.value`);
  await q(`set session_replication_role = origin`);
  return { users: u, shop, rooms };
}
