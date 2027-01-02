-- schema 273 시험: 시험용 DB 에서만(함수를 바꾸고 표를 비우므로 운영 서버에서 절대 돌리지 말 것). tools/ci 로 세운 서버에 psql -f
\set QUIET 1
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\i /tmp/review_push_273.sql
create table public._t(k text primary key);
-- 밤·낮을 시험에서 정하려고 바꿔 둠(원본 지문은 시험 앞에서 확인)
create or replace function public.cheer_quiet(t timestamptz default now()) returns boolean language sql stable as $$ select exists (select 1 from public._t where k='quiet') $$;
create table public._r(no serial, name text, ok boolean, note text);
create function public._p(nick text) returns uuid language sql as $$ select id from public.profiles where nickname = '검사-'||nick $$;
create function public._mk(t text, people text[], ago interval default '2 hours 10 minutes', rep text default 'once') returns uuid language plpgsql as $$
declare rid uuid; mid uuid; begin
  set local session_replication_role = replica;
  insert into rooms(kind) values ('group') returning id into rid;
  insert into meetups(room_id, created_by, title, place_name, starts_at, duration_min, repeat) values (rid, _p(people[1]), t, '꾸민 곳', now() - ago - interval '60 minutes', 60, rep) returning id into mid;
  insert into room_members(room_id, profile_id) select rid, _p(x) from unnest(people) x;
  set local session_replication_role = origin; return mid; end $$;
create function public._push(mid uuid) returns text language sql as $$ select coalesce(string_agg(replace(p.nickname,'검사-',''), ',' order by p.nickname),'') from net.sent s join notifications n on n.id::text = s.body->>'notification_id' join profiles p on p.id = n.recipient_id where n.link->>'id' = mid::text $$;
create function public._list(mid uuid) returns text language sql as $$ select coalesce(string_agg(replace(p.nickname,'검사-',''), ',' order by p.nickname),'') from notifications n join profiles p on p.id = n.recipient_id where n.kind='remind' and n.link->>'id' = mid::text $$;
create function public._ck(n text, got text, want text) returns void language sql as $$ insert into public._r(name, ok, note) values (n, got is not distinct from want, '나온 값 '||coalesce(got,'∅')||' / 바라는 값 '||coalesce(want,'∅')) $$;
insert into device_tokens(token, profile_id) select 'tok-'||id, id from profiles where nickname <> '검사-sup' on conflict do nothing;   -- sup 은 휴대폰 알림을 안 켠 분
delete from net.sent;
-- 1 낮
select _mk('낮 모임', '{host,guest,guest2,sup}') m \gset
select remind_tick() \g /dev/null
select _ck('낮: 활동 알림은 모두에게', _list(:'m'), 'guest,guest2,host,sup');
select _ck('낮: 푸시는 바로, 알림을 켠 분에게만', _push(:'m'), 'guest,guest2,host');
select remind_tick() \g /dev/null
select remind_tick() \g /dev/null
select _ck('여러 번 돌아도 푸시 한 번', _push(:'m'), 'guest,guest2,host');
select _ck('여러 번 돌아도 활동 알림 한 줄', _list(:'m'), 'guest,guest2,host,sup');
select _ck('알림 문구', (select push_payload(id)->>'body' from notifications where link->>'id'=:'m' limit 1), '''낮 모임'' 어땠어요? 후기를 남기면 다음 모임에 도움이 돼요.');
-- 2 지난 모임
select _mk('지난 모임', '{host,guest}', '5 hours') m \gset
select remind_tick() \g /dev/null
select _ck('이미 지난 모임: 푸시 없음', _push(:'m'), '');
-- 적용 전에 활동 알림만 받은 모임
select _mk('적용 전 모임', '{host,guest}') m \gset
select cheer_send(rm.profile_id, 'd2:'||:'m', 'x', jsonb_build_object('type','meetup','id',:'m','push','0'), 'remind') from room_members rm join meetups on meetups.room_id=rm.room_id where meetups.id=:'m' \g /dev/null
select remind_tick() \g /dev/null
select _ck('적용 전에 이미 알림이 간 모임: 푸시 없음', _push(:'m'), '');
-- 3 밤 → 아침
insert into _t values ('quiet');
select _mk('밤 모임', '{host,guest,guest2,calm,leaver,troll,sup,friend}') m \gset
select _mk('취소된 모임', '{host,guest}') c \gset
select _mk('숨긴 모임', '{host,guest}') h \gset
select _mk('미룬 모임', '{host,guest}') d \gset
select _mk('반복 모임', '{host,guest}', '2 hours 10 minutes', 'weekly') w \gset
select _mk('오래 밀린 모임', '{host,guest}') o \gset
select remind_tick() \g /dev/null
select _ck('밤: 활동 알림은 바로', _list(:'m'), 'calm,friend,guest,guest2,host,leaver,sup,troll');
select _ck('밤: 푸시는 아직', _push(:'m'), '');
select remind_tick() \g /dev/null
select _ck('밤: 다시 돌아도 아직', _push(:'m'), '');
set session_replication_role = replica;
insert into posts(author_id, body, review_of) values (_p('guest'), '후기', :'m');
update room_members set left_at = now() where profile_id=_p('guest2') and room_id=(select room_id from meetups where id=:'m');
delete from room_members where profile_id=_p('calm') and room_id=(select room_id from meetups where id=:'m');
update profiles set deleted_at = now() where id=_p('leaver'); update profiles set suspended_at = now() where id=_p('troll');
update meetups set hidden = true where id=:'h'; update meetups set starts_at = now() + interval '3 days' where id=:'d';
update review_push set queued_at = now() - interval '25 hours' where meetup_id=:'o';
set session_replication_role = origin;
delete from meetups where id=:'c';
delete from _t;
select remind_tick() \g /dev/null
select _ck('아침: 후기 쓴 분·나간 분(두 가지)·탈퇴·정지·알림 끈 분 빼고', _push(:'m'), 'friend,host');
select _ck('아침: 활동 알림은 그대로 한 줄씩', (select max(c)::text from (select count(*) c from notifications where kind='remind' and link->>'id'=:'m' group by recipient_id) z), '1');
select _ck('취소한 모임: 푸시 없음', _push(:'c'), '');
select _ck('숨긴 모임: 푸시 없음', _push(:'h'), '');
select _ck('그사이 미룬 모임: 푸시 없음', _push(:'d'), '');
select _ck('하루 넘게 밀린 것: 푸시 없음', _push(:'o'), '');
select _ck('반복 모임: 한 번', _push(:'w'), 'guest,host');
select remind_tick() \g /dev/null
select _ck('아침에 다시 돌아도 한 번', _push(:'m'), 'friend,host');
select _ck('기다리는 것 0', (select count(*)::text from review_push), '0');
-- 4 테스트 계정끼리 / 다른 알림
select count(*) n0 from net.sent \gset
insert into notifications(recipient_id, kind, snippet, link) values (_p('host'),'remind','다른 안내','{"type":"view","push":"0"}');
select _ck('push=0 인 다른 알림은 그대로 푸시 없음', ((select count(*) from net.sent) - :n0)::text, '0');
insert into notifications(recipient_id, kind, snippet) values (_p('host'),'notice','공지');
select _ck('보통 알림은 그대로 바로 푸시', ((select count(*) from net.sent) - :n0)::text, '1');
-- 5 푸시 쪽이 고장 나도 활동 알림은 남고 오류가 기록됨
alter table review_push rename to review_push_x;
select _mk('고장 모임', '{host,guest}') m \gset
select remind_tick() \g /dev/null
select _ck('푸시 쪽 고장: 활동 알림은 남음', _list(:'m'), 'guest,host');
select _ck('푸시 쪽 고장: 오류가 기록됨', (select (count(*) > 0)::text from srv_errors where key like 'remind_tick%'), 'true');
alter table review_push_x rename to review_push;
-- 6 권한
select _ck('회원은 표를 못 읽음', has_table_privilege('authenticated','public.review_push','select')::text, 'false');
select _ck('회원은 함수를 못 부름', (has_function_privilege('authenticated','public.review_push_send()','execute') or has_function_privilege('anon','public.remind_tick()','execute'))::text, 'false');
select case when ok then '통과 ' else '실패 ' end||name||case when ok then '' else ' — '||note end from _r order by no;
select '모두 '||count(*)||' · 실패 '||count(*) filter (where not ok) from _r;
