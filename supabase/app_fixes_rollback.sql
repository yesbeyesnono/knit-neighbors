-- schema 268 되돌리기 (app_fixes.sql 적용 전 모습으로). 새 앱(1.0.26~)이 나간 뒤에는 block_user 를 지우지 말 것 — 차단이 안 된다
set local lock_timeout = '3s';
drop policy if exists messages_insert_support on public.messages;
drop trigger if exists friendships_block_cleanup on public.friendships;
drop trigger if exists friendships_guard_insert on public.friendships;
create trigger friendships_guard_insert before insert on public.friendships for each row execute function public.guard_friend_request();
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
$function$
;
CREATE OR REPLACE FUNCTION public._push_badge(p_uid uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select (select count(*) from public.notifications n where n.recipient_id = p_uid and n.read_at is null)::int
       + (select count(*) from public.room_members rm join public.rooms r on r.id = rm.room_id
          where rm.profile_id = p_uid
            -- 지기와의 방·지기가 든 단체방(서포터즈 방 등)도 센다 — 그 방의 글도 채팅 알림으로 오므로(앱의 빨간 점은 지기 방을 뺌)
            and p_uid <> 'e120eb67-b254-4008-92d8-08c95c821e9e'::uuid
            and not (rm.left_at is not null and r.kind <> 'direct')
            and exists (select 1 from public.messages m where m.room_id = rm.room_id and m.sender_id <> rm.profile_id
                        and m.created_at > greatest(coalesce(rm.last_read_at, rm.joined_at), coalesce(rm.left_at, '-infinity'::timestamptz))))::int;
$function$
;
CREATE OR REPLACE FUNCTION public.join_meetup(p_meetup_id uuid, p_note text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_room uuid; v_public boolean; v_cap smallint; v_cnt integer; v_starts timestamptz; v_note text := nullif(btrim(left(coalesce(p_note,''), 200)), '');
begin
  if auth.uid() is null then raise exception '로그인이 필요해요'; end if;
  if not public.is_active_user() then raise exception '정지된 계정이에요'; end if;
  select room_id, is_public, capacity, participant_count, starts_at into v_room, v_public, v_cap, v_cnt, v_starts from public.meetups where id = p_meetup_id;
  if v_room is null then raise exception '모임을 찾을 수 없어요'; end if;
  if exists (select 1 from public.room_members where room_id = v_room and profile_id = auth.uid()) then return v_room; end if;
  if v_starts < now() then raise exception '이미 끝난 모임이에요'; end if;
  if not v_public then raise exception '초대된 사람만 참여할 수 있어요'; end if;
  if v_cap is not null and v_cnt >= v_cap then raise exception '정원이 찼어요'; end if;
  if v_note is not null and public.contains_banned(v_note) then raise exception '커뮤니티 가이드라인에 맞지 않는 표현이 있어요'; end if;
  insert into public.room_members (room_id, profile_id) values (v_room, auth.uid());
  insert into public.messages (room_id, sender_id, body) values (v_room, auth.uid(), '🙋 모임에 참여했어요' || coalesce(E'\n' || v_note, ''));
  return v_room;
end $function$
;
CREATE OR REPLACE FUNCTION public.cancel_meetup(p_meetup_id uuid, p_note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_room uuid; v_title text; v_starts timestamptz; v_note text := nullif(btrim(left(coalesce(p_note,''), 200)), '');
begin
  if auth.uid() is null then raise exception '로그인이 필요해요'; end if;
  select room_id, title, starts_at into v_room, v_title, v_starts from public.meetups where id = p_meetup_id and created_by = auth.uid();
  if v_room is null then raise exception '주최자만 취소할 수 있어요'; end if;
  if v_starts < now() then raise exception '이미 끝난 모임은 취소할 수 없어요'; end if;
  insert into public.notifications(recipient_id, actor_id, kind, snippet)
    select q.pid, auth.uid(), 'meetup_cancel', left(v_title || coalesce(' · ' || v_note, ''), 80)
    from (select rm.profile_id pid from public.room_members rm where rm.room_id = v_room
          union select a.profile_id from public.meetup_applications a where a.meetup_id = p_meetup_id and a.status = 'applied') q   -- 확정을 기다리던 분도
    where q.pid <> auth.uid() and not public.is_blocked(q.pid, auth.uid());
  delete from public.posts where meetup_id = p_meetup_id and author_id = auth.uid();
  delete from public.meetups where id = p_meetup_id;
  insert into public.messages (room_id, sender_id, body) values (v_room, auth.uid(), '❌ 모임 "' || v_title || '" 이(가) 취소됐어요' || coalesce(E'\n' || v_note, ''));
end $function$
;
CREATE OR REPLACE FUNCTION public.meetup_apply(p_meetup uuid, p_note text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare m public.meetups; v_me uuid := auth.uid(); v_note text := nullif(btrim(coalesce(p_note,'')), ''); cur text; nick text;
begin
  if v_me is null or not public.is_active_user() then raise exception '지금은 신청할 수 없어요'; end if;
  select * into m from public.meetups where id = p_meetup;
  if m.id is null or coalesce(m.hidden,false) then raise exception '모임을 찾을 수 없어요'; end if;
  if m.join_mode <> 'apply' then raise exception '바로 참여할 수 있는 모임이에요'; end if;
  if m.created_by = v_me then raise exception '내가 연 모임이에요'; end if;
  if coalesce(m.repeat,'once') = 'once' and m.starts_at < now() then raise exception '이미 지난 모임이에요'; end if;
  if exists (select 1 from public.friendships where status = 'blocked' and ((requester_id = v_me and addressee_id = m.created_by) or (requester_id = m.created_by and addressee_id = v_me))) then raise exception '신청할 수 없어요'; end if;
  if exists (select 1 from public.room_members where room_id = m.room_id and profile_id = v_me) then raise exception '이미 참여하고 있어요'; end if;
  if length(coalesce(v_note,'')) > 200 then raise exception '한마디는 200자까지예요'; end if;
  if v_note is not null and exists (select 1 from public.banned_words b where lower(v_note) like '%'||lower(b.word)||'%') then raise exception '사용할 수 없는 표현이 들어 있어요'; end if;
  select status into cur from public.meetup_applications where meetup_id = p_meetup and profile_id = v_me;
  if cur = 'applied' then return 'applied'; end if;
  if cur = 'rejected' then raise exception '이번 모임은 참여가 어려워요'; end if;
  insert into public.meetup_applications(meetup_id, profile_id, status, note) values (p_meetup, v_me, 'applied', v_note)
    on conflict (meetup_id, profile_id) do update set status = 'applied', note = excluded.note, created_at = now(), decided_at = null;
  select nickname into nick from public.profiles where id = v_me;
  insert into public.notifications(recipient_id, actor_id, kind, snippet, link)
    values (m.created_by, v_me, 'notice', coalesce(nick,'이웃') || '님이 모임 참여를 신청했어요: ' || left(m.title, 50), jsonb_build_object('type','meetup','id',m.id));
  return 'applied';
end $function$
;
drop function if exists public._is_support_dm(uuid);
drop function if exists public._dm_blocked(uuid, uuid);
drop function if exists public._meet_over(uuid);
drop function if exists public.block_user(uuid);
