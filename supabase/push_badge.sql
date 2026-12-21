-- ============================================================
-- 242. 앱 아이콘의 숫자(2026-12-21 대표 "앱에 알림이 숫자로 떠야 하는데 계속 문제가 있다")
--   원인: 채팅 푸시에는 숫자가 실리지 않았고(활동 알림 푸시만 '안 읽은 활동 수'), 앱은 활동·친구 화면을 열 때 0 으로 지우기만 했다
--   고침: 숫자 = 안 읽은 활동 알림 + 안 읽은 대화방 수. 채팅 푸시에도 기기 주인별로 싣는다
--         앱(1.0.20~)은 읽은 뒤·앱을 내릴 때 Edge push-send 의 route 'badge' 로 숫자만 다시 맞춘다(아이폰 — 소리·글 없는 푸시)
-- ============================================================
create or replace function public._push_badge(p_uid uuid) returns integer
language sql stable security definer set search_path to 'public' as $$
  select (select count(*) from public.notifications n where n.recipient_id = p_uid and n.read_at is null)::int
       + (select count(*) from public.room_members rm join public.rooms r on r.id = rm.room_id
          where rm.profile_id = p_uid
            -- 지기와의 방·지기가 든 단체방(서포터즈 방 등)도 센다 — 그 방의 글도 채팅 알림으로 오므로(앱의 빨간 점은 지기 방을 뺌)
            and p_uid <> 'e120eb67-b254-4008-92d8-08c95c821e9e'::uuid
            and not (rm.left_at is not null and r.kind <> 'direct')
            and exists (select 1 from public.messages m where m.room_id = rm.room_id and m.sender_id <> rm.profile_id
                        and m.created_at > greatest(coalesce(rm.last_read_at, rm.joined_at), coalesce(rm.left_at, '-infinity'::timestamptz))))::int;
$$;
revoke all on function public._push_badge(uuid) from public, anon, authenticated;
grant execute on function public._push_badge(uuid) to service_role;

-- 숫자만 다시 맞추기: 그 회원의 아이폰 기기 주소와 지금 숫자(Edge push-send 가 service_role 로 부름 — 본인 것만)
create or replace function public.push_badge_payload(p_uid uuid) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('badge', public._push_badge(p_uid),
    'tokens', (select coalesce(jsonb_agg(jsonb_build_object('token', d.token, 'bundle', d.bundle, 'platform', d.platform)), '[]'::jsonb)
               from public.device_tokens d where d.profile_id = p_uid and d.disabled_at is null and d.platform = 'ios'));
$$;
revoke all on function public.push_badge_payload(uuid) from public, anon, authenticated;
grant execute on function public.push_badge_payload(uuid) to service_role;

-- 두 푸시 함수는 숫자 세는 줄만 바꾼다(나머지 본문은 그대로 — 그 자리 글을 찾아 바꾸고, 못 찾으면 멈춤)
do $do$
declare d text; n text;
begin
  select pg_get_functiondef('public.push_payload(uuid)'::regprocedure) into d;
  if position('_push_badge' in d) = 0 then
    n := replace(d, 'select count(*) into unread from public.notifications where recipient_id = n.recipient_id and read_at is null;', 'unread := public._push_badge(n.recipient_id);');
    if n = d then raise exception 'push_payload: 바꿀 줄을 못 찾음'; end if;
    execute n;
  end if;
  select pg_get_functiondef('public.push_chat_payload(bigint)'::regprocedure) into d;
  if position('_push_badge' in d) = 0 then
    n := replace(d, $s$jsonb_build_object('token', d.token, 'bundle', d.bundle, 'platform', d.platform)), '[]'::jsonb) into v_tokens$s$,
                    $s$jsonb_build_object('token', d.token, 'bundle', d.bundle, 'platform', d.platform, 'badge', public._push_badge(d.profile_id))), '[]'::jsonb) into v_tokens$s$);
    if n = d then raise exception 'push_chat_payload: 바꿀 줄을 못 찾음'; end if;
    execute n;
  end if;
end $do$;

-- 앱이 직접 숫자를 맞출 때 묻는 내 숫자(1.0.20~ 배지 부품 — Android 포함)
create or replace function public.my_badge() returns integer
language sql stable security definer set search_path to 'public' as $$ select public._push_badge(auth.uid()); $$;
revoke all on function public.my_badge() from public, anon;
grant execute on function public.my_badge() to authenticated, service_role;
