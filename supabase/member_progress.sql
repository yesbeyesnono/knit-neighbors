-- 177. 콘솔 › 회원 › 진도 (2026-11-30 대표 확정 시안 member_gantt_v2 — 마이그레이션 member_progress)
--   목적: ① 뜸해진 회원이 어디서 멈췄는지 ② 안내가 제대로 나갔고 닿았는지. 회원 한 명이 한 줄 — 가입부터 지금까지 한 일과 받은 안내를 날짜 위에.
--   진도 다섯 단계(가장 멀리 간 곳): 1 가입만 · 2 다시 옴 · 3 첫 활동(좋아요·글·댓글·실함·모임) · 4 인증 올림 · 5 뜨친·대화(뜨친을 맺었거나 회원끼리 채팅)
--   visit_days: 앱에 들어온 날(하루 한 줄) — 오늘부터 쌓는다(그 전은 마지막 접속 하루만 있음). 채팅은 내용을 보지 않고 '보낸 날'만 센다.
--   탈퇴·테스트 계정·프로필 미완료는 뺀다.

create table if not exists public.visit_days (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  primary key (profile_id, day)
);
alter table public.visit_days enable row level security;
revoke all on public.visit_days from anon, authenticated;
grant all on public.visit_days to service_role;
comment on table public.visit_days is '앱에 들어온 날(KST, 하루 한 줄) — profiles.last_seen_at 이 바뀔 때 트리거가 적는다. 읽기는 관리자 함수로만';

create or replace function public.trg_visit_day()
 returns trigger language plpgsql security definer set search_path to 'public' as $function$
begin
  begin insert into public.visit_days(profile_id, day) values (new.id, (new.last_seen_at at time zone 'Asia/Seoul')::date) on conflict do nothing; exception when others then null; end;
  return null;
end $function$;
revoke all on function public.trg_visit_day() from public, anon, authenticated;
drop trigger if exists profiles_visit_day on public.profiles;
create trigger profiles_visit_day after update of last_seen_at on public.profiles
  for each row when (new.last_seen_at is not null and new.last_seen_at is distinct from old.last_seen_at) execute function public.trg_visit_day();
insert into public.visit_days(profile_id, day) select id, (last_seen_at at time zone 'Asia/Seoul')::date from public.profiles where last_seen_at is not null on conflict do nothing;

-- 회원이 한 일(언제 · 무엇): p 글·댓글 · w 인증 · h 좋아요 · f 뜨친 맺음 · c 회원끼리 채팅 · q 지기 문의 · g 모임(만듦·참여) · y 실함
create or replace function public._prog_events()
 returns table(uid uuid, t timestamptz, k text) language sql stable security definer set search_path to 'public' as $function$
  select author_id, created_at, 'p' from public.posts where work_id is null and author_id is not null
  union all select profile_id, coalesce(submitted_at, created_at), 'w' from public.works
  union all select profile_id, created_at, 'h' from public.post_likes
  union all select requester_id, coalesce(responded_at, created_at), 'f' from public.friendships where status::text = 'accepted'
  union all select addressee_id, coalesce(responded_at, created_at), 'f' from public.friendships where status::text = 'accepted'
  union all select m.sender_id, m.created_at,
      case when exists (select 1 from public.room_members s where s.room_id = m.room_id and s.profile_id = 'e120eb67-b254-4008-92d8-08c95c821e9e') then 'q' else 'c' end
    from public.messages m join public.rooms r on r.id = m.room_id
    where r.kind::text = 'direct' and m.sender_id is not null and m.sender_id <> 'e120eb67-b254-4008-92d8-08c95c821e9e'
  union all select created_by, created_at, 'g' from public.meetups where created_by is not null
  union all select rm.profile_id, rm.joined_at, 'g' from public.room_members rm join public.meetups mt on mt.room_id = rm.room_id where rm.profile_id <> mt.created_by and rm.joined_at is not null
  union all select owner_id, created_at, 'y' from public.yarn_stash where owner_id is not null
$function$;
revoke all on function public._prog_events() from public, anon, authenticated;

-- 진도 화면: 단계별 인원 + 회원 줄(한 쪽 20명) — p: {stage, mode at|reached, sort stall|new|active|stage, q, page, days, from}
create or replace function public.admin_progress(p jsonb default '{}'::jsonb)
 returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
declare sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e'; d date := (now() at time zone 'Asia/Seoul')::date;
  n int := least(greatest(coalesce(nullif(p->>'days','')::int, 21), 7), 42);
  v_from date := coalesce(nullif(p->>'from','')::date, d - (n - 1)); v_to date;
  v_stage int := nullif(p->>'stage','')::int; v_mode text := coalesce(nullif(p->>'mode',''), 'at'); v_sort text := coalesce(nullif(p->>'sort',''), 'stall');
  v_q text := nullif(btrim(coalesce(p->>'q','')), ''); v_page int := greatest(coalesce(nullif(p->>'page','')::int, 1), 1); sz constant int := 20; r jsonb;
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다'; end if;
  v_to := v_from + (n - 1);
  with ev as materialized (select * from public._prog_events()),
  base as materialized (
    select pr.id, pr.nickname, pr.dong_name, pr.created_at, pr.last_seen_at,
      (pr.created_at at time zone 'Asia/Seoul')::date join_day,
      (coalesce(pr.last_seen_at, pr.created_at) at time zone 'Asia/Seoul')::date last_day,
      exists (select 1 from public.device_tokens t where t.profile_id = pr.id and t.disabled_at is null) push,
      (pr.last_seen_at >= pr.created_at + interval '1 day' or (select count(*) from public.visit_days v where v.profile_id = pr.id) > 1) back,
      exists (select 1 from ev where ev.uid = pr.id and ev.k in ('p','h','y','g')) act,
      exists (select 1 from ev where ev.uid = pr.id and ev.k = 'w') cert,
      exists (select 1 from ev where ev.uid = pr.id and ev.k in ('f','c')) social
    from public.profiles pr
    where pr.deleted_at is null and not coalesce(pr.is_test, false) and pr.onboarded_at is not null and pr.id <> sup),
  st as materialized (select b.*, case when social then 5 when cert then 4 when act then 3 when coalesce(back, false) then 2 else 1 end stage, (d - b.last_day) quiet from base b),
  flt as materialized (select * from st where (v_stage is null or (v_mode = 'reached' and stage >= v_stage) or (v_mode <> 'reached' and stage = v_stage))
      and (v_q is null or nickname ilike '%' || v_q || '%' or dong_name ilike '%' || v_q || '%')),
  pg as (select * from flt order by
      case when v_sort = 'stall' then quiet end desc nulls last,
      case when v_sort = 'active' then last_seen_at end desc nulls last,
      case when v_sort = 'stage' then stage end desc nulls last,
      created_at desc, id
    limit sz offset (v_page - 1) * sz)
  select jsonb_build_object('today', d, 'from', v_from, 'days', n, 'page', v_page, 'size', sz, 'all', (select count(*) from st), 'total', (select count(*) from flt),
    'counts', (select jsonb_agg(jsonb_build_object('stage', g, 'at', (select count(*) from st where stage = g), 'stalled', (select count(*) from st where stage = g and quiet >= 7), 'reached', (select count(*) from st where stage >= g)) order by g) from generate_series(1, 5) g),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'nick', x.nickname, 'dong', x.dong_name, 'stage', x.stage, 'quiet', x.quiet, 'push', x.push, 'join', x.join_day, 'last', x.last_day,
        'zero_reply', (x.cert and coalesce((select po.reply_count from public.works w join public.posts po on po.work_id = w.id where w.profile_id = x.id and w.review_status = 'approved' order by w.created_at desc limit 1), 1) = 0),
        'pending_in', (select count(*) from public.friendships f where f.addressee_id = x.id and f.status::text = 'pending'),
        'ev', coalesce((select jsonb_agg(jsonb_build_array(q.day, q.k) order by q.day) from (select distinct (ev.t at time zone 'Asia/Seoul')::date as day, ev.k from ev where ev.uid = x.id and ev.k <> 'h') q where q.day between v_from and v_to), '[]'::jsonb),
        'vd', coalesce((select jsonb_agg(v.day order by v.day) from public.visit_days v where v.profile_id = x.id and v.day between v_from and v_to), '[]'::jsonb),
        'nt', coalesce((select jsonb_agg(jsonb_build_array((nf.created_at at time zone 'Asia/Seoul')::date,
              case when nf.clicked_at is not null then 's'
                   when nf.read_at is not null or exists (select 1 from public.device_tokens t where t.profile_id = x.id and t.created_at <= nf.created_at and (t.disabled_at is null or t.disabled_at > nf.created_at)) then 'u' else 'x' end,
              left(coalesce(nf.snippet, ''), 60)) order by nf.created_at)
            from public.notifications nf where nf.recipient_id = x.id and nf.actor_id = sup and (nf.created_at at time zone 'Asia/Seoul')::date between v_from and v_to), '[]'::jsonb)
      ) order by x.rn) from (select pg.*, row_number() over () rn from pg) x), '[]'::jsonb)) into r;
  return r;
end $function$;
revoke all on function public.admin_progress(jsonb) from public, anon;
grant execute on function public.admin_progress(jsonb) to authenticated;

-- 회원 한 명의 발자취: 날짜마다 한 일과 받은 안내(지기가 보낸 것)
create or replace function public.admin_progress_member(p_id uuid)
 returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
declare sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e'; pr public.profiles; r jsonb;
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다'; end if;
  select * into pr from public.profiles where id = p_id;
  if pr.id is null then raise exception '찾을 수 없어요'; end if;
  with it as (
    select (pr.created_at at time zone 'Asia/Seoul')::date as day, 0 as ord, 'do'::text as typ, null::text as st, ('가입' || case when pr.onboarded_at is not null then ' · 프로필 완료' else '' end)::text as txt
    union all select (po.created_at at time zone 'Asia/Seoul')::date, 1, 'do', null, case when count(*) filter (where po.parent_id is null) > 0 then '글 ' || count(*) filter (where po.parent_id is null) || '개' else '' end
        || case when count(*) filter (where po.parent_id is null) > 0 and count(*) filter (where po.parent_id is not null) > 0 then ' · ' else '' end
        || case when count(*) filter (where po.parent_id is not null) > 0 then '댓글 ' || count(*) filter (where po.parent_id is not null) || '개' else '' end
      from public.posts po where po.author_id = p_id and po.work_id is null group by 1
    union all select (coalesce(w.submitted_at, w.created_at) at time zone 'Asia/Seoul')::date, 2, 'do', null,
        '완성작품 인증 「' || coalesce(w.title, '') || '」' || case w.review_status when 'approved' then ' — 좋아요 ' || coalesce(po.like_count, 0) || ' · 댓글 ' || coalesce(po.reply_count, 0) when 'pending' then ' — 확인 대기' else ' — ' || w.review_status end
      from public.works w left join public.posts po on po.work_id = w.id where w.profile_id = p_id
    union all select (l.created_at at time zone 'Asia/Seoul')::date, 3, 'do', null, '좋아요 ' || count(*) || '번' from public.post_likes l where l.profile_id = p_id group by 1
    union all select (coalesce(f.responded_at, f.created_at) at time zone 'Asia/Seoul')::date, 4, 'do', null, '뜨친 맺음 ' || count(*) || '명' from public.friendships f where (f.requester_id = p_id or f.addressee_id = p_id) and f.status::text = 'accepted' group by 1
    union all select (f.created_at at time zone 'Asia/Seoul')::date, 5, 'do', null, '뜨친 신청 받음 ' || count(*) || '건 (아직 안 받음)' from public.friendships f where f.addressee_id = p_id and f.status::text = 'pending' group by 1
    union all select (m.created_at at time zone 'Asia/Seoul')::date, 6, 'do', null, '채팅 — ' || count(distinct m.room_id) || '명과 메시지 ' || count(*) || '건'
      from public.messages m join public.rooms rr on rr.id = m.room_id where m.sender_id = p_id and rr.kind::text = 'direct' and not exists (select 1 from public.room_members s where s.room_id = m.room_id and s.profile_id = sup) group by 1
    union all select (m.created_at at time zone 'Asia/Seoul')::date, 7, 'do', null, '지기에게 문의 ' || count(*) || '건'
      from public.messages m where m.sender_id = p_id and exists (select 1 from public.room_members s where s.room_id = m.room_id and s.profile_id = sup) group by 1
    union all select (mt.created_at at time zone 'Asia/Seoul')::date, 8, 'do', null, '모임을 만듦 「' || coalesce(mt.title, '') || '」' from public.meetups mt where mt.created_by = p_id
    union all select (rm.joined_at at time zone 'Asia/Seoul')::date, 9, 'do', null, '모임에 참여 「' || coalesce(mt.title, '') || '」' from public.room_members rm join public.meetups mt on mt.room_id = rm.room_id where rm.profile_id = p_id and mt.created_by <> p_id and rm.joined_at is not null
    union all select (y.created_at at time zone 'Asia/Seoul')::date, 10, 'do', null, '실함에 실 ' || count(*) || '개 담음' from public.yarn_stash y where y.owner_id = p_id group by 1
    union all select (nf.created_at at time zone 'Asia/Seoul')::date, 20, 'nt',
        case when nf.clicked_at is not null then 's' when nf.read_at is not null or exists (select 1 from public.device_tokens t where t.profile_id = p_id and t.created_at <= nf.created_at and (t.disabled_at is null or t.disabled_at > nf.created_at)) then 'u' else 'x' end,
        left(coalesce(nf.snippet, ''), 90)
      from public.notifications nf where nf.recipient_id = p_id and nf.actor_id = sup)
  select jsonb_build_object('id', pr.id, 'nick', pr.nickname, 'dong', pr.dong_name,
      'join', (pr.created_at at time zone 'Asia/Seoul')::date, 'last', (pr.last_seen_at at time zone 'Asia/Seoul')::date,
      'push', exists (select 1 from public.device_tokens t where t.profile_id = p_id and t.disabled_at is null),
      'visits', (select count(*) from public.visit_days v where v.profile_id = p_id),
      'items', coalesce((select jsonb_agg(jsonb_build_object('d', x.day, 'typ', x.typ, 'st', x.st, 'txt', x.txt) order by x.day desc, x.ord) from (select * from it where txt <> '' order by day desc, ord limit 150) x), '[]'::jsonb)) into r;
  return r;
end $function$;
revoke all on function public.admin_progress_member(uuid) from public, anon;
grant execute on function public.admin_progress_member(uuid) to authenticated;

-- 안내 성과표: 지기가 보낸 안내를 글머리로 묶어 보냄 · 닿음 · 봄 · 눌러 봄 · 7일 안에 활동
create or replace function public.admin_notice_stats(p_days int default 21)
 returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
declare sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e'; dd int := greatest(1, least(coalesce(p_days, 21), 90)); r jsonb;
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다'; end if;
  with ev as materialized (select * from public._prog_events()),
  nn as (select nf.*, left(regexp_replace(regexp_replace(regexp_replace(coalesce(nf.snippet, ''), '「[^」]*」', '「…」', 'g'), '^[^ ]{1,20} 님', '○○ 님'), '[0-9]+', 'N', 'g'), 30) lbl
    from public.notifications nf join public.profiles pr on pr.id = nf.recipient_id
    where nf.actor_id = sup and nf.created_at > now() - make_interval(days => dd) and not coalesce(pr.is_test, false)),
  g as (select kind, lbl, count(*) sent,
      count(*) filter (where exists (select 1 from public.device_tokens t where t.profile_id = nn.recipient_id and t.created_at <= nn.created_at and (t.disabled_at is null or t.disabled_at > nn.created_at))) reach,
      count(*) filter (where read_at is not null) seen, count(*) filter (where clicked_at is not null) clicked,
      count(*) filter (where exists (select 1 from ev where ev.uid = nn.recipient_id and ev.t > nn.created_at and ev.t <= nn.created_at + interval '7 days')) acted
    from nn group by kind, lbl having count(*) >= 5)
  select jsonb_build_object('days', dd, 'rows', coalesce((select jsonb_agg(to_jsonb(g) order by g.sent desc) from (select * from g order by sent desc limit 25) g), '[]'::jsonb)) into r;
  return r;
end $function$;
revoke all on function public.admin_notice_stats(int) from public, anon;
grant execute on function public.admin_notice_stats(int) to authenticated;
