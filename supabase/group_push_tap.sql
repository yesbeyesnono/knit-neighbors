-- 218. 관리자 페이지에서 단체방 읽고 답하기 (2026-12-14 대표 [이정표 #10])
--   · 관리자 페이지 › 지기 문의함 › '단체방' 칸: 지기가 들어가 있는 단체방(서포터즈-1기 등)을 골라 대화를 읽고, 지기 이름으로 답을 보낸다
--     읽기는 기존 관리자 열람 정책(rooms·room_members·messages *_admin_select), 보내기는 기존 admin_reply_support(관리자만 · 지기가 든 방만 · admin_logs 에 보낸 관리자 기록 · 채팅 푸시)
--   · push_chat_payload: 'support'(앱이 푸시를 누르면 지기 1:1 방을 여는 표시)를 1:1 방에만. 그 전에는 지기가 든 단체방의 푸시를 눌러도 지기 1:1 방이 열렸음

create or replace function public.push_chat_payload(p_msg bigint) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare m public.messages; r public.rooms; who text; v_title text; v_body text; v_tokens jsonb; sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e'; v_sup boolean; v_meet text;
begin
  select * into m from public.messages where id = p_msg; if m.id is null then return null; end if;
  select * into r from public.rooms where id = m.room_id; if r.id is null then return null; end if;
  v_sup := r.kind = 'direct' and exists(select 1 from public.room_members where room_id = m.room_id and profile_id = sup);   -- 218: 지기 1:1 방만(지기가 든 단체방의 푸시는 그 단체방으로)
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
