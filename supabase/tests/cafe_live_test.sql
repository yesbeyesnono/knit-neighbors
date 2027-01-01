-- knitup cafe 서버(schema 262) 시험. 운영 서버가 아니라 따로 띄운 시험용 Postgres 에서 돌린다: cafe_live_local.sql(운영과 같은 함수 · 트리거의 사본) → cafe_live.sql → 이 파일
begin;
create temp table r(n serial, ok bool, what text);
create function pg_temp.be(i int) returns void language plpgsql as $$ begin perform set_config('t.uid', case when i is null then '' else 'a0000000-0000-4000-8000-00000000000' || i end, true); end $$;
create function pg_temp.id(i int) returns uuid language sql as $$ select ('a0000000-0000-4000-8000-00000000000' || i)::uuid $$;
create function pg_temp.t(ok bool, what text) returns void language sql as $$ insert into r(ok, what) values (coalesce(ok, false), what) $$;
create function pg_temp.err(q text) returns text language plpgsql as $$ begin execute q; return ''; exception when others then return sqlerrm; end $$;
create function pg_temp.say(i int, b text, p text default null) returns jsonb language plpgsql as $$ begin perform pg_temp.be(i); return cafe_say(b, p); end $$;
create function pg_temp.sit(i int, s text) returns jsonb language plpgsql as $$ begin perform pg_temp.be(i); return cafe_sit(s); end $$;
create function pg_temp.fr(x int, y int) returns text language sql as $$ select status::text from friendships where (requester_id, addressee_id) in ((pg_temp.id(x), pg_temp.id(y)), (pg_temp.id(y), pg_temp.id(x))) $$;
create function pg_temp.body(rm uuid) returns text language sql as $$ select string_agg(coalesce(body, '(사진)'), '|' order by created_at, id) from messages where room_id = rm $$;
insert into profiles(id, nickname, is_test) select pg_temp.id(i), '이웃' || i, i >= 8 from generate_series(1, 9) i;
insert into banned_words values ('금칙어');
do $$ declare j jsonb; rm uuid; rm3 uuid; k2 text; pid uuid; ph text := pg_temp.id(1) || '/' || gen_random_uuid() || '/17.jpg'; n int; begin
  perform pg_temp.be(1); perform pg_temp.t(cafe_enter()->>'open' = 'false', '열기 전에는 일반 회원이 못 들어감');
  insert into app_config values ('cafe_open', '{"at":"2026-01-01T00:00:00+09:00"}');
  perform pg_temp.be(8); perform cafe_enter();
  for i in 1..7 loop perform pg_temp.be(i); j := cafe_enter(); end loop;
  perform pg_temp.t(jsonb_array_length(j->'who') = 6, '들어오면 이웃 여섯이 보임(테스트 계정은 안 보임)');
  -- 서서 한 말
  delete from realtime.messages; j := pg_temp.say(1, '안녕하세요');
  perform pg_temp.t((j->>'n')::int = 6 and (select count(*) from cafe_says) = 0 and (select count(*) from messages) = 0, '서서 한 말은 모두에게, 표에는 안 남음');
  -- 둘이 앉아 이야기
  perform pg_temp.sit(1, 't0:0'); perform pg_temp.sit(2, 't0:1'); perform pg_temp.sit(4, 't1:0');
  perform pg_temp.t(pg_temp.err($q$select pg_temp.sit(5, 't0:1')$q$) like '이 자리%', '앉아 있는 자리에는 못 앉음');
  delete from realtime.messages; perform pg_temp.say(1, '하나');
  perform pg_temp.t((select count(*) = 1 and min(topic) = 'cafe-u:' || pg_temp.id(2) from realtime.messages), '앉아서 한 말은 같은 자리에만 감');
  perform pg_temp.t(pg_temp.fr(1, 2) is null and (select count(*) from messages) = 0, '한쪽만 말하면 뜨친도 채팅도 없음');
  j := pg_temp.say(2, '둘'); rm := (j->>'room')::uuid;
  perform pg_temp.t(pg_temp.fr(1, 2) = 'accepted', '서로 말하면 뜨친');
  perform pg_temp.t(pg_temp.body(rm) = 'knitup cafe 긴 탁자에서 나눈 이야기|하나|둘' and (select kind from rooms where id = rm) = 'direct', '먼저 한 말까지 1:1 방에 차례로 남음');
  perform pg_temp.t((select count(*) from pushed) = 0, '휴대폰 채팅 알림은 안 감');
  perform pg_temp.be(1); perform pg_temp.t(my_unread_rooms() = 0, '자리에서 본 말은 읽은 것으로');
  insert into storage.objects values ('chat-photos', ph); perform pg_temp.say(1, null, ph);
  perform pg_temp.t(pg_temp.body(rm) like '%|(사진)', '사진도 남음');
  perform pg_temp.be(2); perform pg_temp.t(_cafe_photo_ok(ph), '같은 자리 분은 사진을 봄'); perform pg_temp.be(4); perform pg_temp.t(not _cafe_photo_ok(ph), '다른 자리 분은 사진을 못 봄');
  perform pg_temp.t(pg_temp.err(format($q$select pg_temp.say(2, null, %L)$q$, ph)) like '사진을%', '남의 사진 경로는 못 보냄');
  -- 셋째가 앉음
  perform pg_temp.sit(3, 't0:2'); perform pg_temp.say(1, '어서 오세요'); perform pg_temp.say(2, '반가워요');
  perform pg_temp.t(pg_temp.fr(1, 3) is null, '셋째가 말하기 전에는 뜨친 아님');
  j := pg_temp.say(3, '저도 왔어요'); rm3 := (j->>'room')::uuid;
  perform pg_temp.t((select kind = 'group' and title = 'knitup cafe · 긴 탁자' from rooms where id = rm3) and (select count(*) from room_members where room_id = rm3) = 3, '셋이면 단체방 하나');
  perform pg_temp.t(pg_temp.body(rm3) = 'knitup cafe 긴 탁자에서 나눈 이야기|어서 오세요|반가워요|저도 왔어요', '단체방에는 셋째가 앉은 뒤의 말만');
  perform pg_temp.t(pg_temp.fr(1, 3) = 'accepted' and pg_temp.fr(2, 3) = 'accepted', '셋 모두 서로 뜨친');
  -- 셋째가 일어남
  j := pg_temp.sit(3, null); perform pg_temp.t(jsonb_array_length(j->'fresh') = 2 and j->'rooms' ? rm3::text, '일어나면 새 뜨친 둘과 대화방을 알려 줌');
  j := pg_temp.say(1, '둘만 남았네요'); perform pg_temp.t((j->>'room')::uuid = rm and pg_temp.body(rm3) not like '%둘만%', '일어난 분의 방에는 그 뒤의 말이 안 들어감');
  n := (select count(*) from messages where room_id = rm); perform pg_temp.say(2, '그러게요'); perform pg_temp.t((select count(*) from messages where room_id = rm) = n + 1, '지난 말이 겹쳐 들어가지 않음');
  perform pg_temp.sit(3, 't0:2'); j := pg_temp.say(3, '다시 왔어요'); perform pg_temp.t(j->>'room' is null or (j->>'room')::uuid <> rm3, '다시 앉으면 먼저 한 말은 아직 혼자');
  perform pg_temp.say(1, '또 봐요'); j := pg_temp.say(2, '네'); perform pg_temp.t((j->>'room')::uuid = rm3, '같은 세 분이면 같은 단체방');
  -- 빼기
  perform pg_temp.be(3); select id into pid from cafe_pairs where a = pg_temp.id(1) and b = pg_temp.id(3);
  perform cafe_pair(pid, false); perform pg_temp.t(pg_temp.fr(1, 3) is null, '[빼기] 하면 뜨친이 풀림');
  perform pg_temp.say(3, '한 번 더'); perform pg_temp.say(1, '네네'); perform pg_temp.say(3, '그래요'); perform pg_temp.t(pg_temp.fr(1, 3) is null, '뺀 사이는 저절로 다시 맺지 않음');
  perform pg_temp.be(1); perform pg_temp.t(pg_temp.err(format('select cafe_pair(%L, true)', pid)) <> '', '상대가 뺀 것을 내가 되돌리지 못함');
  perform pg_temp.be(3); perform cafe_pair(pid, true); perform pg_temp.t(pg_temp.fr(1, 3) = 'accepted', '[되돌리기]');
  perform pg_temp.be(4); perform pg_temp.t(pg_temp.err(format('select cafe_pair(%L, false)', pid)) <> '', '남의 뜨친은 못 뺌');
  update room_members set left_at = clock_timestamp() where room_id = rm and profile_id = pg_temp.id(2); perform pg_temp.sit(3, null); perform pg_temp.say(1, '나간 방'); perform pg_temp.say(2, '그 뒤');
  perform pg_temp.t((select left_at is not null from room_members where room_id = rm and profile_id = pg_temp.id(2)) and exists (select 1 from messages m join room_members x on x.room_id = m.room_id and x.profile_id = pg_temp.id(2) where m.room_id = rm and m.body = '그 뒤' and m.created_at > x.left_at), '나갔던 1:1 방의 지난 대화가 되살아나지 않음');
  -- 신청 중 · 거절한 사이
  insert into friendships(requester_id, addressee_id) values (pg_temp.id(5), pg_temp.id(4)); perform pg_temp.sit(5, 't1:1'); perform pg_temp.say(4, '가'); perform pg_temp.say(5, '나');
  perform pg_temp.t(pg_temp.fr(4, 5) = 'accepted' and (select count(*) from rooms r join room_members a on a.room_id = r.id and a.profile_id = pg_temp.id(4) join room_members b on b.room_id = r.id and b.profile_id = pg_temp.id(5)) = 1, '신청 중이던 사이는 수락으로, 방은 하나');
  insert into friendships(requester_id, addressee_id) values (pg_temp.id(6), pg_temp.id(4)); update friendships set status = 'declined' where requester_id = pg_temp.id(6);
  perform pg_temp.sit(5, null); perform pg_temp.sit(6, 't1:2'); perform pg_temp.say(4, '다'); j := pg_temp.say(6, '라'); perform pg_temp.t(pg_temp.fr(4, 6) = 'declined' and j->>'room' is null, '거절한 사이는 저절로 맺지 않고 채팅에도 안 남음');
  -- 하루 신청 한도
  update friendships set created_at = now() - interval '2 days'; insert into profiles(id, nickname) select ('b0000000-0000-4000-8000-0000000000' || lpad(i::text, 2, '0'))::uuid, 'x' || i from generate_series(10, 29) i;
  insert into friendships(requester_id, addressee_id) select pg_temp.id(7), ('b0000000-0000-4000-8000-0000000000' || i)::uuid from generate_series(10, 19) i;
  perform pg_temp.sit(7, 't3:0'); perform pg_temp.sit(5, 't3:1'); perform pg_temp.say(7, '마'); perform pg_temp.say(5, '바'); perform pg_temp.t(pg_temp.fr(5, 7) = 'accepted', '한 분이 오늘 신청 10건을 다 썼어도 맺어짐');
  -- 차단 · 신고
  perform pg_temp.be(4); select k into k2 from cafe_here where profile_id = pg_temp.id(6); perform cafe_report(k2, 'harassment', '불편했어요');
  perform pg_temp.t(pg_temp.fr(4, 6) = 'blocked' and (select detail like '%불편했어요%라%' from reports limit 1), '신고하면 차단되고 서버에 남은 그분의 말이 붙음');
  perform pg_temp.t(not exists (select 1 from jsonb_array_elements(cafe_beat()->'who') w where w->>'n' = '이웃6'), '차단한 분은 안 보임');
  perform pg_temp.t(pg_temp.err($q$select pg_temp.sit(4, 't1:3')$q$) like '이 자리%', '차단한 분의 자리에는 못 앉음');
  delete from realtime.messages; perform pg_temp.say(4, '서서'); perform pg_temp.t(not exists (select 1 from realtime.messages where topic = 'cafe-u:' || pg_temp.id(6)), '차단한 분께는 말이 안 감');
  -- 그 밖
  perform pg_temp.t(pg_temp.err($q$select pg_temp.say(1, '금칙어 하나')$q$) like '커뮤니티%', '금칙어 막음');
  update profiles set chat_restricted_until = now() + interval '1 day' where id = pg_temp.id(1); perform pg_temp.t(pg_temp.err($q$select pg_temp.say(1, '안녕')$q$) like '채팅이%', '채팅 제한 중이면 못 말함'); update profiles set chat_restricted_until = null;
  perform pg_temp.t(pg_temp.err($q$select pg_temp.say(2, 'x' || i) from generate_series(1, 40) i$q$) like '조금만%', '1분에 30번까지');
  perform pg_temp.be(1); perform pg_temp.t(_cafe_rt('cafe-u:' || pg_temp.id(1), false) and not _cafe_rt('cafe-u:' || pg_temp.id(1), true) and not _cafe_rt('cafe-u:' || pg_temp.id(2), false), '내 길은 나만 듣고 아무도 못 씀');
  perform pg_temp.t(_cafe_rt('cafe:r:1', true) and not _cafe_rt('cafe:t:1', false) and not _cafe_rt('town:santa', false), '걷는 길은 같은 카페만'); perform cafe_leave(); perform pg_temp.t(not _cafe_rt('cafe:r:1', false), '나가면 길도 닫힘');
  update app_config set value = '{"off":true}' where key = 'cafe_open'; perform pg_temp.be(2); perform pg_temp.t(cafe_beat()->>'open' = 'false', '닫으면 바로 나감');
end $$;
-- 권한: 앱 계정이 표와 안쪽 함수를 직접 못 부름
set local role authenticated;
create function pg_temp.no(q text) returns bool language plpgsql as $$ begin execute q; return false; exception when insufficient_privilege then return true; end $$;
create temp table p as select pg_temp.no(q) ok, q from unnest(array['select 1 from public.cafe_here', 'select 1 from public.cafe_says', 'select 1 from public.cafe_pairs', 'select 1 from public.cafe_rooms', 'select 1 from public.cafe_photos',
  'select public._cafe_open(null)', 'select public._cafe_befriend(null,null)', 'select public._cafe_who(null)', 'select public._cafe_send(null,null)', 'select public._cafe_room(null,null,null)', 'select public.cafe_tidy()']) q;
reset role; set local role anon; create temp table q as select pg_temp.no(x) ok, x q from unnest(array['select public.cafe_enter()', 'select public.cafe_say(null)', 'select public.cafe_sit(null)', 'select public._cafe_photo_ok(null)']) x; reset role;
insert into r(ok, what) select ok, '권한: ' || q from p union all select ok, '권한(로그인 전): ' || q from q;
select count(*) filter (where ok) || ' 통과 / ' || count(*) from r; select what as 실패 from r where not ok order by n;
rollback;
