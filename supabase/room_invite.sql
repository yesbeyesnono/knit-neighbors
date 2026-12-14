-- 217. 대화방에 뜨친 더 초대하기 (2026-12-13 대표 확정 시안 group_invite_v2 — 회원 문의 12-13, [이정표 #9])
--   room_invite(p_room, p_ids) → 초대된 방의 id
--   · 방에 있는 누구나(방장만이 아님) 자기 뜨친을 초대한다. 한 번에 10명까지
--   · 일반 단체방(모임·클래스·문의 방 아님): 그 방에 더한다. 나갔던 분은 left_at 을 비우고 joined_at 을 지금으로(앱은 joined_at 뒤의 대화부터 보여 줌)
--   · 1:1 방(지기 방·문의 방 제외, 상대가 내 뜨친일 때): 그 방은 그대로 두고 나 + 상대 + 고른 뜨친으로 새 단체방을 만들어 그 id 를 돌려준다
--   · 대상: 부르는 사람의 뜨친(accepted)만 · 정지·탈퇴 제외 · 지금 방에 있는 누군가와 서로 차단한 사이면 조용히 뺌 · 테스트 계정은 테스트 계정만(schema 191)
--   · 대화방에 안내 한 줄(보낸 사람 = 초대한 사람, card.type = 'invite' — 새 앱은 가운데 안내 줄로, 옛 앱은 보통 글로 보임)
--     '○○ 님이 △△ 님을 초대했어요' / '○○ 님이 △△, □□ 님과 단체방을 만들었어요'
--   · 푸시는 그 안내 글이 보통 채팅 푸시(schema 213 — '단체 채팅 · 방 이름')로 나간다. 초대받은 분의 last_read_at 을 30초 앞으로 두어 '보고 있는 중'으로 빠지지 않게 함
--   · 추가만: 기존 정책·함수는 그대로(push_chat_payload 는 안내 글일 때 본문 앞의 '닉네임: '만 뺌)
create or replace function public.room_invite(p_room uuid, p_ids uuid[])
returns uuid language plpgsql security definer set search_path to 'public' as $f$
declare v_me uuid := auth.uid(); r public.rooms; v_other uuid; v_ids uuid[]; v_names text; v_my text; v_room uuid; v_past timestamptz := now() - interval '30 seconds';
  sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e';
begin
  if v_me is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if not public.is_active_user() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into r from public.rooms where id = p_room;
  if r.id is null or not exists (select 1 from public.room_members where room_id = p_room and profile_id = v_me and left_at is null) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(array_length(p_ids, 1), 0) = 0 then raise exception '초대할 뜨친을 골라 주세요' using errcode = 'P0001'; end if;
  if array_length(p_ids, 1) > 10 then raise exception '한 번에 10명까지 초대할 수 있어요' using errcode = 'P0001'; end if;
  if coalesce(r.inquiry, false) or exists (select 1 from public.meetups where room_id = p_room) or exists (select 1 from public.shop_posts where room_id = p_room) then
    raise exception '이 대화방에는 초대할 수 없어요' using errcode = 'P0001';
  end if;
  if r.kind = 'direct' then
    select profile_id into v_other from public.room_members where room_id = p_room and profile_id <> v_me limit 1;
    if v_other is null or v_other = sup or public.test_wall(v_me, v_other)
       or not exists (select 1 from public.profiles where id = v_other and suspended_at is null and deleted_at is null)
       or not exists (select 1 from public.friendships f where f.status = 'accepted'
                      and ((f.requester_id = v_me and f.addressee_id = v_other) or (f.requester_id = v_other and f.addressee_id = v_me))) then
      raise exception '뜨친과의 대화방에서만 초대할 수 있어요' using errcode = 'P0001';
    end if;
  end if;

  select array_agg(p.id order by p.nickname), string_agg(p.nickname, ', ' order by p.nickname) into v_ids, v_names
  from public.profiles p
  where p.id = any(p_ids) and p.id <> v_me and p.id is distinct from v_other and p.id <> sup
    and p.suspended_at is null and p.deleted_at is null
    and not public.test_wall(v_me, p.id)
    and exists (select 1 from public.friendships f where f.status = 'accepted'
                and ((f.requester_id = v_me and f.addressee_id = p.id) or (f.requester_id = p.id and f.addressee_id = v_me)))
    and not exists (select 1 from public.room_members m where m.room_id = p_room and m.profile_id = p.id and m.left_at is null)   -- 이미 있는 분(1:1 에서는 상대)
    and not exists (select 1 from public.room_members m join public.friendships f on f.status = 'blocked'
                      and ((f.requester_id = m.profile_id and f.addressee_id = p.id) or (f.requester_id = p.id and f.addressee_id = m.profile_id))
                    where m.room_id = p_room and m.left_at is null);   -- 방에 있는 누군가와 서로 차단한 사이
  if v_ids is null then raise exception '초대할 수 있는 분이 없어요' using errcode = 'P0001'; end if;

  select coalesce(nickname, '이웃') into v_my from public.profiles where id = v_me;
  if r.kind = 'direct' then
    v_room := gen_random_uuid();
    insert into public.rooms(id, kind, created_by) values (v_room, 'group', v_me);
    insert into public.room_members(room_id, profile_id) values (v_room, v_me);
    insert into public.room_members(room_id, profile_id, last_read_at) values (v_room, v_other, v_past);
    insert into public.room_members(room_id, profile_id, last_read_at) select v_room, x, v_past from unnest(v_ids) x;
    select (select nickname from public.profiles where id = v_other)||', '||v_names into v_names;
    insert into public.messages(room_id, sender_id, body, card)
      values (v_room, v_me, v_my||' 님이 '||v_names||' 님과 단체방을 만들었어요', jsonb_build_object('type', 'invite', 'ids', to_jsonb(array_prepend(v_other, v_ids)), 'made', true));
  else
    v_room := p_room;
    insert into public.room_members(room_id, profile_id, last_read_at) select v_room, x, v_past from unnest(v_ids) x
      on conflict (room_id, profile_id) do update set left_at = null, archived_at = null, joined_at = now(), last_read_at = v_past;
    insert into public.messages(room_id, sender_id, body, card)
      values (v_room, v_me, v_my||' 님이 '||v_names||' 님을 초대했어요', jsonb_build_object('type', 'invite', 'ids', to_jsonb(v_ids)));
  end if;
  return v_room;
end $f$;
revoke all on function public.room_invite(uuid, uuid[]) from public, anon;
grant execute on function public.room_invite(uuid, uuid[]) to authenticated, service_role;

-- 초대 안내 글의 푸시 본문에는 '닉네임: ' 을 붙이지 않는다(글이 이미 '○○ 님이 …'로 시작) — 나머지는 schema 213 그대로
create or replace function public.push_chat_payload(p_msg bigint) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare m public.messages; r public.rooms; who text; v_title text; v_body text; v_tokens jsonb; sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e'; v_sup boolean; v_meet text;
begin
  select * into m from public.messages where id = p_msg; if m.id is null then return null; end if;
  select * into r from public.rooms where id = m.room_id; if r.id is null then return null; end if;
  v_sup := exists(select 1 from public.room_members where room_id = m.room_id and profile_id = sup);
  select case when m.sender_id = sup then '뜨개동네 지기' else coalesce(nickname,'이웃') end into who from public.profiles where id = m.sender_id;
  who := coalesce(who,'이웃');
  v_body := coalesce(nullif(left(regexp_replace(coalesce(m.body,''), '\s+', ' ', 'g'), 80), ''), case when m.photo_url is not null then '사진을 보냈어요' when m.place is not null then '장소를 보냈어요' else '새 메시지' end);
  if r.kind = 'direct' then
    v_title := case
      when v_sup then who
      when exists (select 1 from public.friendships f join public.room_members rm on rm.room_id = m.room_id and rm.profile_id <> m.sender_id
                   where f.status = 'accepted' and ((f.requester_id = m.sender_id and f.addressee_id = rm.profile_id) or (f.addressee_id = m.sender_id and f.requester_id = rm.profile_id))) then '뜨친 채팅 · '||who
      else '채팅 · '||who end;
  else
    select title into v_meet from public.meetups where room_id = r.id order by starts_at desc limit 1;
    v_title := case when v_meet is not null then '모임 채팅 · '||coalesce(nullif(r.title,''), v_meet) else '단체 채팅 · '||coalesce(nullif(r.title,''), '단체방') end;
    if coalesce(m.card->>'type', '') <> 'invite' then v_body := who||': '||v_body; end if;
  end if;
  with tg as (
    select rm.profile_id from public.room_members rm join public.profiles p on p.id = rm.profile_id
    where rm.room_id = m.room_id and rm.profile_id <> m.sender_id and rm.profile_id <> sup and not (r.kind <> 'direct' and rm.left_at is not null)
      and p.suspended_at is null and p.deleted_at is null
      and (rm.last_read_at is null or rm.last_read_at < now() - interval '20 seconds')
      and not exists (select 1 from public.friendships f where f.status = 'blocked' and ((f.requester_id = rm.profile_id and f.addressee_id = m.sender_id) or (f.requester_id = m.sender_id and f.addressee_id = rm.profile_id)))
      and not exists (select 1 from public.chat_push_log l where l.room_id = m.room_id and l.profile_id = rm.profile_id and l.sent_at > now() - interval '60 seconds')
      and exists (select 1 from public.device_tokens d where d.profile_id = rm.profile_id and d.disabled_at is null)
  ), lg as (
    insert into public.chat_push_log(room_id, profile_id) select m.room_id, profile_id from tg
    on conflict (room_id, profile_id) do update set sent_at = now() returning profile_id
  )
  select coalesce(jsonb_agg(jsonb_build_object('token', d.token, 'bundle', d.bundle, 'platform', d.platform)), '[]'::jsonb) into v_tokens
    from public.device_tokens d where d.disabled_at is null and d.profile_id in (select profile_id from lg);
  return jsonb_build_object('title', v_title, 'body', v_body, 'kind', 'chat', 'room', m.room_id, 'support', v_sup, 'chan', 'chat', 'tokens', v_tokens);
end $function$;
