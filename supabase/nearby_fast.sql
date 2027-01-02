-- 264. 지도 이웃 불러오기 빠르게 (2027-01-02 대표 "둘 다 진행해") — nearby_profiles_v2 만. 반환 모양·보이는 이웃·순위·거리는 그대로
--   느린 까닭: 회원 3,200여 명마다 '차단한 사이인지'를 두 번씩(글 보기 규칙 + 함수 안) 물었다 → 차단 명단을 한 번만 읽는다
--   security definer 로 바꿔 회원 표의 보기 규칙을 지나치므로, 그 규칙(정지·차단 제외)을 함수 안에 그대로 적어 두었다. 조건을 지우지 말 것
--   로그인하지 않으면 uid 가 비어 한 줄도 나가지 않는다. 되돌리기: nearby_fast_rollback.sql
set local lock_timeout = '3s';
create or replace function public.nearby_profiles_v2(p_lat double precision, p_lng double precision, p_radius_m integer default 3000, p_craft public.craft_type default null, p_beginner_ok boolean default null)
returns table(id uuid, nickname text, avatar_url text, dong_name text, lat double precision, lng double precision, craft public.craft_type, experience public.experience_level, now_making text, beginner_ok boolean, distance_m double precision, level_crochet smallint, level_knit smallint, available text[], waving boolean, is_author boolean, pattern_count integer, pri smallint)
language sql stable security definer
set search_path to 'public', 'extensions'
as $function$
  with me as materialized (   -- 보는 사람: 시험 계정의 글은 시험 계정과 관리자에게만 보인다(글 보기 규칙과 같음)
    select auth.uid() as uid, (public.is_test_user(auth.uid()) or public.is_admin()) as sees_test
  ), blk as materialized (   -- 차단한·차단당한 사이: 회원마다 묻지 않고 한 번만 읽는다
    select f.addressee_id as bid from public.friendships f where f.requester_id = (select uid from me) and f.status = 'blocked'
    union select f.requester_id from public.friendships f where f.addressee_id = (select uid from me) and f.status = 'blocked'
  ), act as materialized (
    select po.author_id from public.posts po where po.created_at > now() - interval '30 days' and not po.hidden group by 1 having count(*) >= 3
  ), fr as (
    select case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end as fid
    from public.friendships f where f.status = 'accepted' and (f.requester_id = auth.uid() or f.addressee_id = auth.uid())
  ), base as (
    select p.*, st_distance(p.location, st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography) as dist,
      (p.wave_until is not null and p.wave_until > now()) as wv,
      (case when p.is_author then 2
            when p.wave_until is not null and p.wave_until > now() then 3
            when p.id in (select fid from fr) then 4
            when p.id in (select author_id from act) and (not p.is_test or (select sees_test from me)) then 5
            when p.onboarded_at > now() - interval '14 days' then 6
            when p.last_seen_at is not null and p.last_seen_at < now() - interval '30 days' then 8
            else 7 end)::smallint as pr
    from public.profiles p
    where p.location is not null
      and p.is_visible
      and p.suspended_at is null
      and p.deleted_at is null
      and p.onboarded_at is not null
      and p.id <> (select uid from me)
      and not exists (select 1 from blk where blk.bid = p.id)
      and (p_craft is null or p.craft = p_craft or p.craft = 'both')
      and (p_beginner_ok is null or p.beginner_ok = p_beginner_ok)
      and (p.is_author or st_dwithin(p.location, st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography, p_radius_m))
  ), near as (select * from base where dist <= p_radius_m order by pr, dist limit 200),
     far_authors as (select * from base where is_author and dist > p_radius_m order by dist limit 300)
  select
    p.id, p.nickname, p.avatar_url, p.dong_name,
    st_y(p.location::geometry), st_x(p.location::geometry),
    p.craft, p.experience, p.now_making, p.beginner_ok,
    p.dist,
    p.level_crochet, p.level_knit, p.available,
    p.wv,
    p.is_author,
    case when p.is_author then (select count(*)::int from public.patterns pt where pt.author_id = p.id and pt.is_published and not pt.hidden) else 0 end,
    p.pr
  from (select * from near union all select * from far_authors) p
  order by p.pr, p.last_seen_at desc nulls last, p.dist;
$function$;
revoke all on function public.nearby_profiles_v2(double precision, double precision, integer, public.craft_type, boolean) from public, anon;
grant execute on function public.nearby_profiles_v2(double precision, double precision, integer, public.craft_type, boolean) to authenticated, service_role;
