-- 219. 관리자 페이지 단체방 — 사진·🔔 알림·방 만들기·사람 넣고 빼기 (2026-12-14 대표 [이정표 #10] "뺀것 다 넣어줘")
--   · 사진: 새 함수 없음 — 1:1 과 같이 chat-photos 에 올린 뒤 admin_reply_support(p_photo)
--   · admin_group_send(p_room, p_body, p_photo, p_bell): 지기 이름으로 보내고, p_bell 이면 그 방 회원 모두의 활동 알림에 한 줄
--       (채팅 푸시는 글 자체로 이미 나가므로 알림 쪽은 push '0' · 누르면 그 단체방 {type:view, room} — 옛 앱은 채팅 목록까지)
--   · admin_group_create(p_title, p_ids): 방장 = 지기인 단체방을 만들고 고른 회원을 넣는다(지기 + 회원 · 50명까지) · 안내 줄 card.type='invite'
--   · admin_group_add(p_room, p_ids): 지기가 든 단체방에 회원을 넣는다(나갔던 분은 다시 · 20명씩) · 안내 줄
--   · admin_group_remove(p_room, p_id): 그 회원을 방에서 뺀다 = left_at 만 채움(지우지 않음 — 대화·기록은 그대로)
--   · 모임·클래스·문의 방은 넣고 빼기 안 됨(모임 화면에서 참여·취소) · 지기는 뺄 수 없음
--   · 탈퇴·정지 회원 제외 · 테스트 계정과 실제 회원을 한 방에 섞지 않음(schema 191 의 벽) · 방에 있는 누군가와 서로 차단한 사이면 조용히 뺌
--   · 모두 관리자만(is_admin) · 누가 했는지 admin_logs(admin_id = 그 관리자)
create or replace function public._admin_group_ok(p_room uuid) returns public.rooms
language plpgsql security definer set search_path to 'public' as $f$
declare r public.rooms; sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e';
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다' using errcode = '42501'; end if;
  select * into r from public.rooms where id = p_room;
  if r.id is null or r.kind <> 'group' or not exists (select 1 from public.room_members where room_id = p_room and profile_id = sup and left_at is null) then
    raise exception '지기가 들어 있는 단체방이 아니에요' using errcode = 'P0001';
  end if;
  return r;
end $f$;
revoke all on function public._admin_group_ok(uuid) from public, anon, authenticated;
grant execute on function public._admin_group_ok(uuid) to service_role;

-- 넣을 수 있는 회원만 골라 낸다(탈퇴·정지·지기 제외, 이미 있는 분 제외, 방 사람과 서로 차단 제외)
create or replace function public._admin_group_pick(p_room uuid, p_ids uuid[]) returns uuid[]
language sql stable security definer set search_path to 'public' as $f$
  select array_agg(p.id order by p.nickname)
  from public.profiles p
  where p.id = any(p_ids) and p.id <> 'e120eb67-b254-4008-92d8-08c95c821e9e'::uuid
    and p.suspended_at is null and p.deleted_at is null
    and (p_room is null or not exists (select 1 from public.room_members m where m.room_id = p_room and m.profile_id = p.id and m.left_at is null))
    and (p_room is null or not exists (select 1 from public.room_members m join public.friendships f on f.status = 'blocked'
              and ((f.requester_id = m.profile_id and f.addressee_id = p.id) or (f.requester_id = p.id and f.addressee_id = m.profile_id))
            where m.room_id = p_room and m.left_at is null));
$f$;
revoke all on function public._admin_group_pick(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public._admin_group_pick(uuid, uuid[]) to service_role;

-- 테스트 계정과 실제 회원이 한 방에 섞이면 거절
create or replace function public._admin_group_mix(p_room uuid, p_ids uuid[]) returns void
language plpgsql stable security definer set search_path to 'public' as $f$
declare n_test int; n_real int;
begin
  select count(*) filter (where coalesce(p.is_test,false)), count(*) filter (where not coalesce(p.is_test,false) and not exists (select 1 from public.admins a where a.profile_id = p.id))
    into n_test, n_real
  from public.profiles p
  where (p.id = any(p_ids) or (p_room is not null and p.id in (select profile_id from public.room_members where room_id = p_room and left_at is null)))
    and p.id <> 'e120eb67-b254-4008-92d8-08c95c821e9e'::uuid;
  if n_test > 0 and n_real > 0 then raise exception '테스트 계정과 실제 회원은 한 방에 넣을 수 없어요' using errcode = 'P0001'; end if;
end $f$;
revoke all on function public._admin_group_mix(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public._admin_group_mix(uuid, uuid[]) to service_role;

create or replace function public.admin_group_send(p_room uuid, p_body text default null, p_photo text default null, p_bell boolean default false)
returns bigint language plpgsql security definer set search_path to 'public' as $f$
declare mid bigint; r public.rooms; n int := 0; sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e';
begin
  r := public._admin_group_ok(p_room);
  mid := public.admin_reply_support(p_room, p_body, p_photo);
  if p_bell then
    insert into public.notifications(recipient_id, actor_id, kind, snippet, link)
      select rm.profile_id, sup, 'notice',
             left(coalesce(nullif(r.title,''),'단체방')||' · 지기: '||coalesce(nullif(regexp_replace(coalesce(p_body,''), '\s+', ' ', 'g'), ''), '사진'), 200),
             jsonb_build_object('type','view','view','chats','room',p_room,'push','0')
      from public.room_members rm join public.profiles p on p.id = rm.profile_id
      where rm.room_id = p_room and rm.left_at is null and rm.profile_id <> sup and p.deleted_at is null and p.suspended_at is null;
    get diagnostics n = row_count;
    perform public.admin_log('group_bell', 'room', p_room::text, jsonb_build_object('message_id', mid, 'count', n));
  end if;
  return mid;
end $f$;
revoke all on function public.admin_group_send(uuid, text, text, boolean) from public, anon;
grant execute on function public.admin_group_send(uuid, text, text, boolean) to authenticated, service_role;

create or replace function public.admin_group_create(p_title text, p_ids uuid[])
returns uuid language plpgsql security definer set search_path to 'public' as $f$
declare v_room uuid := gen_random_uuid(); v_ids uuid[]; v_names text; mid bigint; v_title text := left(btrim(coalesce(p_title,'')), 40);
  v_past timestamptz := now() - interval '30 seconds'; sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e';
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다' using errcode = '42501'; end if;
  if v_title = '' then raise exception '방 이름을 적어 주세요' using errcode = 'P0001'; end if;
  if coalesce(array_length(p_ids,1),0) = 0 then raise exception '넣을 회원을 골라 주세요' using errcode = 'P0001'; end if;
  if array_length(p_ids,1) > 50 then raise exception '한 번에 50명까지 넣을 수 있어요' using errcode = 'P0001'; end if;
  v_ids := public._admin_group_pick(null, p_ids);
  if v_ids is null then raise exception '넣을 수 있는 회원이 없어요' using errcode = 'P0001'; end if;
  perform public._admin_group_mix(null, v_ids);
  select string_agg(nickname, ', ' order by nickname) into v_names from public.profiles where id = any(v_ids);
  insert into public.rooms(id, kind, title, created_by) values (v_room, 'group', v_title, sup);
  insert into public.room_members(room_id, profile_id, last_read_at) values (v_room, sup, now());
  insert into public.room_members(room_id, profile_id, last_read_at) select v_room, x, v_past from unnest(v_ids) x;
  insert into public.messages(room_id, sender_id, body, card)
    values (v_room, sup, '뜨개동네 지기가 '||v_names||' 님과 단체방을 만들었어요', jsonb_build_object('type','invite','ids',to_jsonb(v_ids),'made',true))
    returning id into mid;
  perform public.admin_log('group_create', 'room', v_room::text, jsonb_build_object('title', v_title, 'ids', to_jsonb(v_ids)));
  perform public.chat_push(mid);
  return v_room;
end $f$;
revoke all on function public.admin_group_create(text, uuid[]) from public, anon;
grant execute on function public.admin_group_create(text, uuid[]) to authenticated, service_role;

create or replace function public.admin_group_add(p_room uuid, p_ids uuid[])
returns int language plpgsql security definer set search_path to 'public' as $f$
declare r public.rooms; v_ids uuid[]; v_names text; mid bigint; v_past timestamptz := now() - interval '30 seconds'; sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e';
begin
  r := public._admin_group_ok(p_room);
  if coalesce(r.inquiry,false) or exists (select 1 from public.meetups where room_id = p_room) or exists (select 1 from public.shop_posts where room_id = p_room) then
    raise exception '모임·클래스 방은 모임 화면에서 참여·취소해 주세요' using errcode = 'P0001';
  end if;
  if coalesce(array_length(p_ids,1),0) = 0 then raise exception '넣을 회원을 골라 주세요' using errcode = 'P0001'; end if;
  if array_length(p_ids,1) > 20 then raise exception '한 번에 20명까지 넣을 수 있어요' using errcode = 'P0001'; end if;
  v_ids := public._admin_group_pick(p_room, p_ids);
  if v_ids is null then raise exception '넣을 수 있는 회원이 없어요(이미 있거나, 방 사람과 차단한 사이)' using errcode = 'P0001'; end if;
  perform public._admin_group_mix(p_room, v_ids);
  select string_agg(nickname, ', ' order by nickname) into v_names from public.profiles where id = any(v_ids);
  insert into public.room_members(room_id, profile_id, last_read_at) select p_room, x, v_past from unnest(v_ids) x
    on conflict (room_id, profile_id) do update set left_at = null, archived_at = null, joined_at = now(), last_read_at = v_past;
  insert into public.messages(room_id, sender_id, body, card)
    values (p_room, sup, '뜨개동네 지기가 '||v_names||' 님을 초대했어요', jsonb_build_object('type','invite','ids',to_jsonb(v_ids)))
    returning id into mid;
  perform public.admin_log('group_add', 'room', p_room::text, jsonb_build_object('ids', to_jsonb(v_ids)));
  perform public.chat_push(mid);
  return array_length(v_ids,1);
end $f$;
revoke all on function public.admin_group_add(uuid, uuid[]) from public, anon;
grant execute on function public.admin_group_add(uuid, uuid[]) to authenticated, service_role;

create or replace function public.admin_group_remove(p_room uuid, p_id uuid)
returns boolean language plpgsql security definer set search_path to 'public' as $f$
declare r public.rooms; sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e';
begin
  r := public._admin_group_ok(p_room);
  if coalesce(r.inquiry,false) or exists (select 1 from public.meetups where room_id = p_room) or exists (select 1 from public.shop_posts where room_id = p_room) then
    raise exception '모임·클래스 방은 모임 화면에서 참여·취소해 주세요' using errcode = 'P0001';
  end if;
  if p_id = sup then raise exception '지기는 뺄 수 없어요' using errcode = 'P0001'; end if;
  update public.room_members set left_at = now(), archived_at = null where room_id = p_room and profile_id = p_id and left_at is null;
  if not found then raise exception '이 방에 있는 회원이 아니에요' using errcode = 'P0001'; end if;
  perform public.admin_log('group_remove', 'room', p_room::text, jsonb_build_object('profile_id', p_id));
  return true;
end $f$;
revoke all on function public.admin_group_remove(uuid, uuid) from public, anon;
grant execute on function public.admin_group_remove(uuid, uuid) to authenticated, service_role;
