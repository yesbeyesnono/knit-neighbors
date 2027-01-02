-- schema 264(nearby_fast.sql) 되돌리기 — 2027-01-02 운영 서버에 있던 정의 그대로(security invoker 로 돌아감)
set local lock_timeout = '3s';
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
