-- 180. 지도: 한 화면에 20개까지 · 겹치면 순위 높은 핀만 (2026-12-02 대표 확정 시안 map_limit_v2)
--   nearby_profiles_v2 = nearby_profiles 와 같은 값 + pri(보이는 순위). 옛 앱은 nearby_profiles 를 그대로 쓴다(건드리지 않음)
--   pri: 2 작가 · 3 손 든 이웃 · 4 내 뜨친 · 5 요즘 활동이 많은 이웃(30일 안에 글 3개 이상) · 6 새로 가입(14일) · 7 나머지 · 8 30일 넘게 미접속
--   (1 = 모임, 2 = 가게는 앱이 붙인다.) 반경 안 200명은 '순위 → 거리' 순으로 채우고, 돌려주는 순서는 '순위 → 최근 접속'
create or replace function public.nearby_profiles_v2(p_lat double precision, p_lng double precision, p_radius_m integer default 3000, p_craft public.craft_type default null, p_beginner_ok boolean default null)
returns table(id uuid, nickname text, avatar_url text, dong_name text, lat double precision, lng double precision, craft public.craft_type, experience public.experience_level, now_making text, beginner_ok boolean, distance_m double precision, level_crochet smallint, level_knit smallint, available text[], waving boolean, is_author boolean, pattern_count integer, pri smallint)
language sql stable
set search_path to 'public', 'extensions'
as $function$
  with act as (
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
            when p.id in (select author_id from act) then 5
            when p.onboarded_at > now() - interval '14 days' then 6
            when p.last_seen_at is not null and p.last_seen_at < now() - interval '30 days' then 8
            else 7 end)::smallint as pr
    from public.profiles p
    where p.location is not null
      and p.is_visible
      and p.suspended_at is null
      and p.deleted_at is null
      and p.onboarded_at is not null
      and p.id <> auth.uid()
      and not public.is_blocked(auth.uid(), p.id)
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
