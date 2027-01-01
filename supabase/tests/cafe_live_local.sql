-- 시험용 Postgres 에만(운영 서버에 돌리지 말 것): 카페 서버 시험에 쓰는 표 · 함수 · 트리거의 사본(2027-01-01 운영 서버에서 읽음)

create role anon; create role authenticated; create role service_role;
create schema auth; create schema realtime; create schema storage; create schema cron;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid',true),'')::uuid $$;
grant usage on schema auth,realtime,storage to authenticated, anon;
create type room_kind as enum('direct','group'); create type friendship_status as enum('pending','accepted','declined','blocked'); create type report_reason as enum('spam','harassment','inappropriate','fake','other');
create table profiles(id uuid primary key, nickname text, is_test bool default false, suspended_at timestamptz, deleted_at timestamptz, chat_restricted_until timestamptz);
create table admins(profile_id uuid); create table town_testers(profile_id uuid primary key, note text); create table app_config(key text primary key, value jsonb); create table banned_words(word text); create table jigi_config(key text primary key,value text);
create table friendships(requester_id uuid not null references profiles(id) on delete cascade, addressee_id uuid not null references profiles(id) on delete cascade, status friendship_status not null default 'pending', message text, created_at timestamptz not null default now(), responded_at timestamptz, primary key(requester_id,addressee_id), check(requester_id<>addressee_id));
create table rooms(id uuid primary key default gen_random_uuid(), kind room_kind not null, title text check(char_length(title)<=40), created_by uuid, created_at timestamptz not null default now(), inquiry bool not null default false);
create table room_members(room_id uuid not null references rooms(id) on delete cascade, profile_id uuid not null, joined_at timestamptz not null default now(), last_read_at timestamptz not null default now(), archived_at timestamptz, left_at timestamptz, primary key(room_id,profile_id));
create table messages(id bigint generated always as identity primary key, room_id uuid not null references rooms(id) on delete cascade, sender_id uuid not null, body text, photo_url text, place jsonb, created_at timestamptz not null default now(), by_ai bool not null default false, support_seen bool not null default false, card jsonb, check(body is not null or photo_url is not null or place is not null));
create table meetups(id uuid, room_id uuid, created_by uuid, repeat text, starts_at timestamptz, duration_min int); create table shop_posts(id uuid, room_id uuid, kind text, extra jsonb, shop_id uuid, author_id uuid); create table meetup_applications(meetup_id uuid, profile_id uuid);
create table reports(id bigint generated always as identity, reporter_id uuid, reported_id uuid, reason report_reason not null, detail text, message_id bigint, created_at timestamptz default now());
create table notes(r uuid,a uuid,k text); create table pushed(id bigint);
create function push_notification(uuid,uuid,text,uuid,bigint,uuid,text) returns void language sql as $$ insert into notes values($1,$2,$3) $$;
create function chat_push(bigint) returns void language sql as $$ insert into pushed values($1) $$;
create table realtime.messages(id uuid, payload jsonb, event text, topic text, private bool, extension text, inserted_at timestamptz default clock_timestamp()); alter table realtime.messages enable row level security; grant select,insert on realtime.messages to authenticated;
create function realtime.topic() returns text language sql stable as $$ select nullif(current_setting('realtime.topic',true),'') $$; grant execute on function realtime.topic() to authenticated;
create table storage.objects(bucket_id text, name text); alter table storage.objects enable row level security; grant select on storage.objects to authenticated;
create table cron.job(jobname text, schedule text, command text); create function cron.schedule(a text,b text,c text) returns bigint language sql as $$ insert into cron.job values(a,b,c); select 1::bigint $$; create function cron.unschedule(a text) returns bool language sql as $$ delete from cron.job where jobname=a; select true $$;
set check_function_bodies=off;
CREATE OR REPLACE FUNCTION realtime.send(payload jsonb, event text, topic text, private boolean DEFAULT true)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
DECLARE
  generated_id uuid;
  final_payload jsonb;
BEGIN
  BEGIN
    generated_id := gen_random_uuid();

    -- Add the generated UUID as 'id' to object payloads that don't have one
    IF jsonb_typeof(payload) <> 'object' OR payload ? 'id' THEN
      final_payload := payload;
    ELSE
      final_payload := jsonb_set(payload, '{id}', to_jsonb(generated_id));
    END IF;

    -- Set the topic configuration
    EXECUTE format('SET LOCAL realtime.topic TO %L', topic);

    INSERT INTO realtime.messages (id, payload, event, topic, private, extension)
    VALUES (generated_id, final_payload, event, topic, private, 'broadcast');
  EXCEPTION
    WHEN OTHERS THEN
      RAISE WARNING 'WarnSendingBroadcastMessage: %', SQLERRM;
  END;
END;
$function$;
CREATE OR REPLACE FUNCTION public.guard_friend_request()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if (select count(*) from public.friendships
       where requester_id = new.requester_id and created_at > now() - interval '1 day') >= 10 then
    raise exception '하루에 보낼 수 있는 친구 신청은 10건입니다.' using errcode = 'P0001';
  end if;
  if public.is_blocked(new.requester_id, new.addressee_id) then
    raise exception '신청할 수 없는 사용자입니다.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.friendships
              where requester_id = new.requester_id and addressee_id = new.addressee_id
                and status = 'declined' and responded_at > now() - interval '30 days') then
    raise exception '거절된 신청은 30일 후에 다시 보낼 수 있습니다.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.friendships
              where requester_id = new.addressee_id and addressee_id = new.requester_id
                and status in ('pending','accepted')) then
    raise exception '상대가 이미 보낸 신청이 있거나 친구입니다.' using errcode = 'P0001';
  end if;
  -- 30일 지난 거절 기록은 지우고 새 신청을 받는다
  delete from public.friendships
   where requester_id = new.requester_id and addressee_id = new.addressee_id and status = 'declined';
  return new;
end $function$;
CREATE OR REPLACE FUNCTION public.handle_friendship_accepted()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_room uuid;
begin
  if new.status = 'accepted' and (old.status is distinct from 'accepted') then
    select r.id into v_room
      from public.rooms r
      join public.room_members a on a.room_id = r.id and a.profile_id = new.requester_id
      join public.room_members b on b.room_id = r.id and b.profile_id = new.addressee_id
     where r.kind = 'direct'
     limit 1;
    if v_room is null then
      insert into public.rooms (kind, created_by) values ('direct', new.addressee_id) returning id into v_room;
      insert into public.room_members (room_id, profile_id)
        values (v_room, new.requester_id), (v_room, new.addressee_id);
    end if;
  end if;
  if new.status is distinct from old.status then
    new.responded_at := now();
  end if;
  return new;
end $function$;
CREATE OR REPLACE FUNCTION public.is_blocked(a uuid, b uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select (a = auth.uid() or b = auth.uid()) and exists (
    select 1 from public.friendships
    where status = 'blocked'
      and ((requester_id = a and addressee_id = b) or (requester_id = b and addressee_id = a))
  );
$function$;
CREATE OR REPLACE FUNCTION public.is_friend(a uuid, b uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select (a = auth.uid() or b = auth.uid()) and exists (
    select 1 from public.friendships
    where status = 'accepted'
      and ((requester_id = a and addressee_id = b) or (requester_id = b and addressee_id = a))
  );
$function$;
CREATE OR REPLACE FUNCTION public.is_room_member(p_room_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.room_members
    where room_id = p_room_id and profile_id = auth.uid()
  );
$function$;
CREATE OR REPLACE FUNCTION public.is_active_user()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.profiles where id = auth.uid() and suspended_at is null);
$function$;
CREATE OR REPLACE FUNCTION public.notify_on_friendship()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    perform public.push_notification(new.addressee_id, new.requester_id, 'friend_request', null, null, null, new.message);
  elsif tg_op = 'UPDATE' and new.status = 'accepted' and old.status is distinct from 'accepted' then
    perform public.push_notification(new.requester_id, new.addressee_id, 'friend_accept', null, null, null, null);
  end if;
  return new;
end $function$;
CREATE OR REPLACE FUNCTION public.reject_banned_message()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if public.contains_banned(new.body) then raise exception '커뮤니티 가이드라인에 맞지 않는 표현이 있어요' using errcode = 'P0001'; end if;
  return new;
end $function$;
CREATE OR REPLACE FUNCTION public.chat_restrict_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_until timestamptz;
begin
  if auth.uid() is null or new.sender_id is distinct from auth.uid() then return new; end if;
  select chat_restricted_until into v_until from public.profiles where id = new.sender_id;
  if v_until is not null and v_until > now()
     and not exists (select 1 from public.room_members s where s.room_id = new.room_id and s.profile_id = 'e120eb67-b254-4008-92d8-08c95c821e9e'::uuid) then
    raise exception '채팅이 %까지 잠시 제한됐어요. 궁금한 점은 설정 › 지기에게 말하기로 알려 주세요', to_char(v_until at time zone 'Asia/Seoul', 'FMMM"월" FMDD"일"') using errcode = 'P0001';
  end if;
  return new;
end $function$;
CREATE OR REPLACE FUNCTION public._msg_group_seen()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not new.support_seen and exists (select 1 from public.rooms r where r.id = new.room_id and r.kind = 'group') then
    new.support_seen := true;
  end if;
  return new;
end $function$;
CREATE OR REPLACE FUNCTION public.push_on_message()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if coalesce(current_setting('knitup.quiet', true), '') = '1' then return null; end if;   -- 함뜨 방 안의 글(schema 198)
  if new.sender_id is not null and new.sender_id <> 'e120eb67-b254-4008-92d8-08c95c821e9e'::uuid then perform public.chat_push(new.id); end if;
  return null;
end $function$;
CREATE OR REPLACE FUNCTION public.contains_banned(p_text text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select p_text is not null and exists (select 1 from public.banned_words b where position(b.word in lower(p_text)) > 0);
$function$;
CREATE OR REPLACE FUNCTION public.test_wall(p_actor uuid, p_target uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select p_actor is not null and p_target is not null and p_actor <> p_target
     and coalesce((select is_test from public.profiles where id = p_actor), false)
     and not coalesce((select is_test from public.profiles where id = p_target), false)
     and not exists (select 1 from public.admins where profile_id = p_target);
$function$;
CREATE OR REPLACE FUNCTION public.test_wall_friend()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.status = 'pending' and public.test_wall(new.requester_id, new.addressee_id) then
    update public.friendships set status = 'blocked', message = null
     where requester_id = new.requester_id and addressee_id = new.addressee_id and status = 'pending';
  end if;
  return null;
end $function$;
CREATE OR REPLACE FUNCTION public.test_wall_room()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_by uuid; v_inq boolean; v_host uuid;
begin
  select created_by, coalesce(inquiry, false) into v_by, v_inq from public.rooms where id = new.room_id;
  if v_inq and public.test_wall(v_by, new.profile_id) then
    raise exception '심사·테스트 계정에서는 실제 가게·작가에게 문의를 보낼 수 없어요' using errcode = 'P0001';
  end if;
  select created_by into v_host from public.meetups where room_id = new.room_id limit 1;
  if v_host is not null and public.test_wall(new.profile_id, v_host) then
    raise exception '심사·테스트 계정은 실제 회원이 연 모임에 참여할 수 없어요' using errcode = 'P0001';
  end if;
  return new;
end $function$;
CREATE OR REPLACE FUNCTION public.friend_request_cleanup()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if old.status = 'pending' then
    delete from public.notifications
     where recipient_id = old.addressee_id and actor_id = old.requester_id and kind = 'friend_request';
  end if;
  return null;
end $function$;
CREATE OR REPLACE FUNCTION public.my_unread_rooms()
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select count(*)::int from public.room_members rm join public.rooms r on r.id = rm.room_id
  where rm.profile_id = auth.uid()
    and not exists (select 1 from public.room_members s where s.room_id = rm.room_id and s.profile_id = 'e120eb67-b254-4008-92d8-08c95c821e9e'::uuid)
    and not (rm.left_at is not null and r.kind <> 'direct')
    and exists (select 1 from public.messages m where m.room_id = rm.room_id and m.sender_id <> rm.profile_id
                and m.created_at > greatest(coalesce(rm.last_read_at, rm.joined_at), coalesce(rm.left_at, '-infinity'::timestamptz)));
$function$;
CREATE OR REPLACE FUNCTION public.room_leave(p_room uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e'; r public.rooms;
begin
  if auth.uid() is null then raise exception '로그인이 필요해요'; end if;
  select * into r from public.rooms where id = p_room;
  if r.id is null or not exists (select 1 from public.room_members where room_id = p_room and profile_id = auth.uid()) then raise exception '대화방을 찾을 수 없어요'; end if;
  if exists (select 1 from public.room_members where room_id = p_room and profile_id = sup) then raise exception '지기 채팅은 나갈 수 없어요'; end if;
  if r.kind <> 'direct' then
    if exists (select 1 from public.meetups m where m.room_id = p_room and (coalesce(m.repeat,'once') <> 'once' or m.starts_at + make_interval(mins => coalesce(m.duration_min,120)) > now())) then
      raise exception '아직 끝나지 않은 모임이에요. 모임에서 참여 취소를 먼저 해 주세요';
    end if;
    if exists (select 1 from public.shop_posts sp where sp.room_id = p_room and sp.kind = 'class' and (sp.extra->>'starts_at') is not null
               and (sp.extra->>'starts_at')::timestamptz + make_interval(mins => coalesce((sp.extra->>'duration_min')::int,120)) > now()) then
      raise exception '아직 끝나지 않은 클래스예요. 신청 취소를 먼저 해 주세요';
    end if;
  end if;
  update public.room_members set left_at = now(), archived_at = null where room_id = p_room and profile_id = auth.uid();
  return true;
end $function$;
CREATE OR REPLACE FUNCTION public.handle_report()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if (select count(*) from public.reports where reported_id = new.reported_id) >= 3 then
    update public.profiles set suspended_at = coalesce(suspended_at, now()) where id = new.reported_id;
  end if;
  return new;
end $function$;
CREATE OR REPLACE FUNCTION public.test_wall_drop()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare a uuid; t uuid;
begin
  if tg_table_name = 'reports' then a := new.reporter_id; t := new.reported_id;
  elsif tg_table_name = 'notifications' then a := new.actor_id; t := new.recipient_id;
  elsif tg_table_name = 'class_applications' then a := new.profile_id; t := public.class_host(new.post_id);
  elsif tg_table_name = 'meetup_applications' then a := new.profile_id; select created_by into t from public.meetups where id = new.meetup_id;
  elsif tg_table_name = 'shop_post_comments' then a := new.author_id;
    select coalesce((select s.owner_id from public.shops s where s.id = sp.shop_id), sp.author_id) into t from public.shop_posts sp where sp.id = new.post_id;
  end if;
  if not public.test_wall(a, t) then return new; end if;
  if tg_table_name = 'shop_post_comments' then
    raise exception '심사·테스트 계정에서는 실제 가게 소식에 댓글을 남길 수 없어요' using errcode = 'P0001';
  end if;
  if tg_table_name = 'reports' then   -- 신고한 쪽 화면에서는 상대가 숨겨지게
    begin
      insert into public.friendships(requester_id, addressee_id, status) values (a, t, 'blocked')
        on conflict (requester_id, addressee_id) do update set status = 'blocked';
    exception when others then null;
    end;
  end if;
  return null;
end $function$;

create trigger a before insert on friendships for each row execute function guard_friend_request();
create trigger b after insert or update on friendships for each row execute function notify_on_friendship();
create trigger c before update on friendships for each row execute function handle_friendship_accepted();
create trigger d after insert on friendships for each row execute function test_wall_friend();
create trigger e after delete on friendships for each row execute function friend_request_cleanup();
create trigger a before insert on room_members for each row execute function test_wall_room();
create trigger a before insert on messages for each row execute function chat_restrict_guard();
create trigger b after insert on messages for each row execute function push_on_message();
create trigger c before insert on messages for each row execute function reject_banned_message();
create trigger d before insert on messages for each row execute function _msg_group_seen();
create trigger a after insert on reports for each row execute function handle_report();
create table notifications(recipient_id uuid, actor_id uuid, kind text);
