-- 178. 지기 문의함: 인사로 끝난 대화는 '답장 필요'로 세지 않는다 (2026-12-01 대표 지시 — 마이그레이션 talk_ack)
--   회원의 마지막 메시지가 "네넨감사합니다"처럼 고맙다·알겠다는 맺음말이고, 바로 앞이 지기의 답(물음표로 끝난 질문이 아님)이면 답장 필요에서 뺀다.
--   그런 방은 '대화 전체'에만 남는다. 물음표가 있거나 사진이거나 다른 말이 섞이면 지금처럼 답장 필요. 지기가 대표에게 넘긴 문의(waiting_admin)는 그대로 답장 필요.

create or replace function public._talk_is_ack(t text)
 returns boolean language sql immutable set search_path to 'public' as $function$
  select coalesce(t, '') <> '' and position('?' in t) = 0 and position('？' in t) = 0 and char_length(t) <= 40
    and regexp_replace(lower(t), '[^0-9a-z가-힣]', '', 'g') ~ '^(네|넨|넵|넹|넴|예|옙|아|아하|오|와|앗|헉|그렇군요|그렇구나|좋아요|좋네요)*(감사합니다|감사해요|감사드려요|감사드립니다|감사함다|감사|고맙습니다|고마워요|고맙어요|알겠습니다|알겠어요|확인했습니다|확인했어요|수고하세요|수고하셨습니다|땡큐|thankyou|thanks)+(요)?$';
$function$;
revoke all on function public._talk_is_ack(text) from public, anon, authenticated;

create or replace function public._admin_talk_base()
 returns table(room_id uuid, uid uuid, nickname text, dong text, joined timestamp with time zone, last_body text, last_photo boolean, last_from_member boolean, last_at timestamp with time zone, member_msgs integer, human_msgs integer, last_member_at timestamp with time zone, last_human_at timestamp with time zone, member_read timestamp with time zone, push_on boolean, tags text[], f_need boolean, f_wait boolean, f_talk boolean, f_unread boolean)
 language sql stable security definer set search_path to 'public' as $function$
  with sup as (select 'e120eb67-b254-4008-92d8-08c95c821e9e'::uuid as id),
  b as (
    select r.id as room_id, u.profile_id as uid, p.nickname, p.dong_name, p.created_at, u.last_read_at,
      lm.body as last_body, lm.photo_url is not null as last_photo, lm.sender_id = u.profile_id as last_from_member, lm.created_at as last_at,
      (select count(*) from public.messages m where m.room_id = r.id and m.sender_id = u.profile_id)::int as member_msgs,
      (select count(*) from public.messages m where m.room_id = r.id and m.sender_id = (select id from sup) and m.by_ai is not true)::int as human_msgs,
      (select max(m.created_at) from public.messages m where m.room_id = r.id and m.sender_id = u.profile_id) as last_member_at,
      (select max(m.created_at) from public.messages m where m.room_id = r.id and m.sender_id = (select id from sup) and m.by_ai is not true) as last_human_at,
      exists (select 1 from public.device_tokens d where d.profile_id = u.profile_id and d.disabled_at is null) as push_on,
      coalesce((select n.tags from public.member_notes n where n.profile_id = u.profile_id), '{}') as tags,
      exists (select 1 from public.support_tickets t where t.room_id = r.id and t.status = 'waiting_admin') as tk_wait,
      -- 맺음말: 회원의 마지막 글이 고맙다·알겠다는 인사이고, 바로 앞 글이 지기의 답(질문이 아님)
      (lm.sender_id = u.profile_id and lm.photo_url is null and public._talk_is_ack(lm.body)
        and coalesce((select pm.sender_id = (select id from sup) and position('?' in coalesce(pm.body, '')) = 0
                      from public.messages pm where pm.room_id = r.id and (pm.created_at, pm.id) < (lm.created_at, lm.id) order by pm.created_at desc, pm.id desc limit 1), false)) as ack
    from public.rooms r
    join public.room_members s on s.room_id = r.id and s.profile_id = (select id from sup)
    join public.room_members u on u.room_id = r.id and u.profile_id <> (select id from sup)
    join public.profiles p on p.id = u.profile_id
    join auth.users au on au.id = p.id and au.email not like '%@knit.local'
    join lateral (select m.id, m.body, m.photo_url, m.sender_id, m.created_at from public.messages m where m.room_id = r.id order by m.created_at desc, m.id desc limit 1) lm on true
    where r.kind = 'direct'
  )
  select room_id, uid, nickname, dong_name, created_at, left(regexp_replace(coalesce(last_body,''), '\s+', ' ', 'g'), 90), last_photo, last_from_member, last_at,
    member_msgs, human_msgs, last_member_at, last_human_at, last_read_at, push_on, tags,
    ((last_from_member and not ack) or tk_wait),
    (human_msgs > 0 and not ((last_from_member and not ack) or tk_wait) and (last_member_at is null or last_human_at > last_member_at)),
    (member_msgs > 0 or human_msgs > 0),
    (human_msgs > 0 and not ((last_from_member and not ack) or tk_wait) and (last_member_at is null or last_human_at > last_member_at) and (last_read_at is null or last_read_at < last_human_at))
  from b;
$function$;
revoke all on function public._admin_talk_base() from public, anon, authenticated;
grant execute on function public._admin_talk_base() to service_role;
