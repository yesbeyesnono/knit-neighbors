-- schema 262 되돌리기: 카페 서버 기능을 통째로 뺀다. 그사이 맺은 뜨친과 채팅에 남은 대화는 회원의 것이라 그대로 둔다
-- (카페가 맺은 뜨친까지 되돌려야 하면 표를 지우기 전에 cafe_pairs 를 먼저 볼 것). 먼저 잠깐 닫기만 하려면: insert into app_config(key,value) values ('cafe_open','{"off":true}') on conflict (key) do update set value = excluded.value;
-- 카페 사진은 cafe_photos 가 있어야 대화방에서 보인다 — 지우면 채팅에 남은 카페 사진이 안 보이므로, 사진이 남아 있으면 표 cafe_photos · 함수 _cafe_photo_ok · 규칙 cafe_photo_read 는 그대로 둔다
begin;
set local lock_timeout = '3s';
select cron.unschedule('cafe-tidy') where exists (select 1 from cron.job where jobname = 'cafe-tidy');
drop policy if exists cafe_rt_read on realtime.messages;
drop policy if exists cafe_rt_send on realtime.messages;
drop function if exists public.cafe_enter(), public.cafe_beat(), public.cafe_leave(), public.cafe_sit(text), public.cafe_say(text,text), public.cafe_pair(uuid,boolean), public.cafe_report(text,text,text,boolean), public.cafe_tidy(),
  public._cafe_rt(text,boolean), public._cafe_befriend(uuid,uuid), public._cafe_room(uuid[],text,timestamptz), public._cafe_who(uuid), public._cafe_fresh(uuid), public._cafe_send(uuid,jsonb), public._cafe_label(text), public._cafe_blocked(uuid,uuid), public._cafe_open(uuid);
drop table if exists public.cafe_here, public.cafe_says, public.cafe_pairs, public.cafe_rooms;
do $$ begin
  if not exists (select 1 from public.cafe_photos where rooms <> '{}') then
    drop policy if exists cafe_photo_read on storage.objects;
    drop function if exists public._cafe_photo_ok(text);
    drop table public.cafe_photos;
  end if;
end $$;
delete from public.app_config where key = 'cafe_open';
commit;
