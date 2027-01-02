-- schema 262 시험: 시험용 DB 에서만(표를 비우므로 운영 서버에서 절대 돌리지 말 것)
\set QUIET 1
-- 전체 공지 흉내: 한 번에 1,000건
truncate net.log; truncate notifications cascade; 
insert into notifications(recipient_id,kind,snippet) select id,'notice','공지' from profiles limit 1500;
select '공지: 목록 '||(select count(*) from notifications)||' 바로 '||(select count(*) from net.log)||' 대기 '||(select count(*) from push_queue)||' 기기 있는 분 '||(select count(distinct recipient_id) from notifications join device_tokens on profile_id=recipient_id);
insert into notifications(recipient_id,kind) select profile_id,'friend_request' from device_tokens limit 1;
select '그 사이 뜨친 신청은 바로: '||((select count(*) from net.log)=201);
update push_queue set queued_at=now()-interval '3 hours' where id in (select id from push_queue order by id limit 5);
select '나눠 보냄 '||string_agg(push_queue_drain()::text,',') from generate_series(1,5);
select '빠짐 '||(select count(*) from notifications n where exists(select 1 from device_tokens where profile_id=recipient_id) and not exists(select 1 from net.log where nid=n.id))||' 중복 '||(select count(*)-count(distinct nid) from net.log)||' 대기 '||(select count(*) from push_queue);
-- 오류 한 분
truncate friend_rec_queue; truncate friend_recs; truncate notifications cascade; select set_config('t.boom','1',false) \gset
select '오류 나도 묶음 계속: '||friend_rec_weekly()||' / 건너뛴 기록 '||(select count(*) from friend_rec_queue where err is not null);
select '오류 기록 '||(select count(*) from srv_errors);
-- 기다리는 사이 추천을 끈 분
update profiles set rec_off=true where id=(select profile_id from friend_rec_queue where done_at is null order by seq limit 1);
select '추천 끈 분 빠짐: '||friend_rec_weekly()||' '||not exists(select 1 from notifications n join profiles p on p.id=recipient_id where p.rec_off);
-- 묶음 실패(되돌림) 뒤 다시
begin; select friend_rec_weekly() \gset x_
rollback; 
select '실패 뒤 다시: '||friend_rec_weekly()||' 중복 '||(select count(*)-count(distinct recipient_id) from notifications);
