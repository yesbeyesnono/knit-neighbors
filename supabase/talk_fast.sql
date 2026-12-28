-- 254. 콘솔 대화 목록 속도 · 예약 작업 시각 나누기 (2026-12-29 대표 "세 가지 모두 고쳐줘")
--   ① 대화 목록(admin_talk_list)이 방마다 메시지를 여섯 번씩 다시 읽고, 그 전체를 한 번 열 때 두 번 했다(방 3천 개 → 5~7초, 8초를 넘으면 끊김 — 12-28 오전 6번)
--      → 메시지를 한 번만 읽어 방별로 묶고, 목록도 한 번만 계산한다. 나오는 값은 그대로.
create or replace function public._admin_talk_base()
 returns table(room_id uuid, uid uuid, nickname text, dong text, joined timestamp with time zone, last_body text, last_photo boolean, last_from_member boolean, last_at timestamp with time zone, member_msgs integer, human_msgs integer, last_member_at timestamp with time zone, last_human_at timestamp with time zone, member_read timestamp with time zone, push_on boolean, tags text[], f_need boolean, f_wait boolean, f_talk boolean, f_unread boolean)
 language sql stable security definer set search_path to 'public' as $function$
  with sup as (select 'e120eb67-b254-4008-92d8-08c95c821e9e'::uuid as id),
  -- 지기 방이 3천 개인데 DB 는 몇 개로 짐작해 표끼리 이을 때 3천×3천 번 견준다 → 잇지 않고 방마다 한 줄로 묶는다
  ms as materialized (
    select r.id as room_id, u.profile_id as uid, u.last_read_at, m.sender_id = u.profile_id as mine,
           m.sender_id = (select id from sup) as jigi, m.by_ai is not true as human, m.body, m.photo_url, m.created_at,
           row_number() over (partition by r.id, u.profile_id order by m.created_at desc, m.id desc) as rn
      from public.rooms r
      join public.room_members s on s.room_id = r.id and s.profile_id = (select id from sup)
      join public.room_members u on u.room_id = r.id and u.profile_id <> (select id from sup)
      join public.messages m on m.room_id = r.id
     where r.kind = 'direct'
  ),
  g as materialized (
    select x.room_id, x.uid, x.last_read_at,
      max(x.body) filter (where x.rn = 1) as last_body, bool_or(x.photo_url is not null) filter (where x.rn = 1) as last_photo,
      bool_or(x.mine) filter (where x.rn = 1) as last_from_member, max(x.created_at) as last_at,
      (count(*) filter (where x.mine))::int as member_msgs, (count(*) filter (where x.jigi and x.human))::int as human_msgs,
      max(x.created_at) filter (where x.mine) as last_member_at, max(x.created_at) filter (where x.jigi and x.human) as last_human_at,
      coalesce(bool_or(x.jigi and position('?' in coalesce(x.body, '')) = 0) filter (where x.rn = 2), false) as prev_jigi
    from ms x group by 1, 2, 3
  ),
  b as materialized (
    select g.*, p.nickname, p.dong_name, p.created_at,
      exists (select 1 from public.device_tokens d where d.profile_id = g.uid and d.disabled_at is null) as push_on,
      coalesce((select n.tags from public.member_notes n where n.profile_id = g.uid), '{}') as tags,
      exists (select 1 from public.support_tickets t where t.room_id = g.room_id and t.status = 'waiting_admin') as tk_wait,
      -- 맺음말: 회원의 마지막 글이 고맙다·알겠다는 인사이고, 바로 앞 글이 지기의 답(질문이 아님)
      (g.last_from_member and not g.last_photo and g.prev_jigi and public._talk_is_ack(g.last_body)) as ack
    from g
    join public.profiles p on p.id = g.uid
    join auth.users au on au.id = p.id and au.email not like '%@knit.local'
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

create or replace function public.admin_talk_list(p jsonb default '{}'::jsonb)
 returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
declare v_seg text := coalesce(p->>'seg','all'); v_q text := trim(coalesce(p->>'q','')); v_tag text := coalesce(p->>'tag','');
  v_page int := greatest(coalesce((p->>'page')::int,1),1); v_size int := 50; r jsonb; v_rows jsonb; v_total int;
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다'; end if;
  with b as materialized (select * from public._admin_talk_base()),
  f as (
    select b.* from b
    where (case v_seg when 'need' then b.f_need when 'wait' then b.f_wait when 'auto' then not b.f_talk else b.f_talk end)
      and (v_tag = '' or v_tag = any(b.tags))
      and (v_q = '' or b.nickname ilike '%'||v_q||'%' or coalesce(b.dong,'') ilike '%'||v_q||'%'
           or exists (select 1 from public.messages m where m.room_id = b.room_id and m.by_ai is not true and m.body ilike '%'||v_q||'%'))
  ), o as (select f.*, row_number() over (order by f.last_at desc, f.room_id) rn, count(*) over () total from f)
  select (select jsonb_build_object('need', count(*) filter (where f_need), 'wait', count(*) filter (where f_wait), 'wait_unread', count(*) filter (where f_unread),
      'talked', count(*) filter (where member_msgs > 0), 'all', count(*) filter (where f_talk), 'auto', count(*) filter (where not f_talk), 'rooms', count(*)) from b),
    coalesce(jsonb_agg(jsonb_build_object('room', room_id, 'uid', uid, 'nick', nickname, 'dong', dong, 'joined', joined, 'body', last_body, 'photo', last_photo,
      'from_member', last_from_member, 'at', last_at, 'member_msgs', member_msgs, 'human_msgs', human_msgs, 'last_human_at', last_human_at, 'member_read', member_read,
      'push_on', push_on, 'tags', to_jsonb(tags), 'need', f_need, 'wait', f_wait, 'unread', f_unread) order by rn), '[]'::jsonb), coalesce(max(total), 0)
    into r, v_rows, v_total from o where rn > (v_page-1)*v_size and rn <= v_page*v_size;
  return jsonb_build_object('counts', r, 'total', v_total, 'page', v_page, 'size', v_size, 'rows', v_rows,
    'tags', coalesce((select jsonb_agg(distinct t order by t) from public.member_notes n, unnest(n.tags) t), '[]'::jsonb));
end $function$;
revoke all on function public.admin_talk_list(jsonb) from public, anon;
grant execute on function public.admin_talk_list(jsonb) to authenticated, service_role;

--   ② 예약 작업이 매 10분·30분 정각에 15~17개가 한꺼번에 시작해 서버 연결 자리(60)가 찼다(12-28 09:40 7개 · 12-29 07:30 4개 실패)
--      → 시작하는 분을 나눈다. 제때 나가야 하는 것(약속 알림·예약 공지·지기 알림·공지 카드 내리기·아침 브리핑)은 그대로.
--      새 예약 작업을 만들 때 */5·*/10·정각을 쓰지 말고 비어 있는 분을 고를 것(한 분에 여덟 개를 넘기지 않기)
select cron.alter_job(j.jobid, schedule := v.s)
  from (values
    ('jigi-scan','1-59/10 * * * *'), ('jigi-support-sweep','2-59/10 * * * *'), ('meetup-cards-sync','3-59/10 * * * *'),
    ('meetup-nearby','6-59/10 * * * *'), ('partner-invite-watch','8-59/10 * * * *'), ('srv-err-collect','9-59/10 * * * *'),
    ('work-instant-sweep','1-59/5 * * * *'), ('work-auto-tick','3-59/5 * * * *'),
    ('remind-tick','2,32 * * * *'), ('xmas-grant-sweep','4,34 * * * *'), ('friend-remind','35 0-12 * * *'),
    ('storage-sweep','14 * * * *'), ('dong-fix','22 * * * *'), ('ops-draft-tidy','25 * * * *'),
    ('friend-chat-nudge','1 1 * * *'), ('jigi-support-followup','2 1 * * *'), ('partner-guide-nudge','4 1 * * *')
  ) v(n, s) join cron.job j on j.jobname = v.n;
