-- schema 264 시험(적용 전에 쓴 것 — 01-02 11:17 적용됨): 새 함수를 시험용 이름 _nb_try 로 만들어 지금 함수와 견주고 전부 rollback. ds(다른 줄)·dord(다른 순서)가 0 이어야 한다
begin; set local statement_timeout = '55s';
create or replace function public._nb_try(p_lat double precision, p_lng double precision, p_radius_m integer default 3000, p_craft public.craft_type default null, p_beginner_ok boolean default null)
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
grant execute on function public._nb_try(double precision, double precision, integer, public.craft_type, boolean) to authenticated;
create temp table _c(kind text, r int, ds int, dord int, n int, t1 numeric, t2 numeric) on commit drop;
do $do$
declare u record; a record; oi jsonb; ni jsonb; t timestamptz; m1 numeric; m2 numeric;
begin
  for u in
    (select '관리자' as kind, ad.profile_id as id from public.admins ad)
    union all (select '시험용', p.id from public.profiles p where p.is_test limit 4)
    union all (select '정지', p.id from public.profiles p where p.suspended_at is not null limit 3)
    union all (select distinct '차단한 쪽', f.requester_id from public.friendships f where f.status = 'blocked')
    union all (select distinct '차단당한 쪽', f.addressee_id from public.friendships f where f.status = 'blocked')
    union all (select '작가', q.id from (select id from public.profiles where is_author and deleted_at is null order by md5(id::text) limit 4) q)
    union all (select '일반', q.id from (select id from public.profiles where suspended_at is null and not is_test order by md5(id::text) limit 6) q)
  loop
    perform set_config('request.jwt.claims', json_build_object('sub', u.id, 'role', 'authenticated')::text, true);
    for a in select * from (values (37.5563,126.9236,7500,null::public.craft_type,null::boolean),(35.1796,129.0756,30000,null,null),(36.5,127.8,400000,null,null),(37.27,127.01,7500,'knit'::public.craft_type,null)) v(la,lo,r,c,b) loop
      set local role authenticated;
      t := clock_timestamp(); select coalesce(jsonb_agg(to_jsonb(x)),'[]') into oi from public.nearby_profiles_v2(a.la,a.lo,a.r,a.c,a.b) x; m1 := extract(epoch from clock_timestamp()-t)*1000;
      t := clock_timestamp(); select coalesce(jsonb_agg(to_jsonb(x)),'[]') into ni from public._nb_try(a.la,a.lo,a.r,a.c,a.b) x; m2 := extract(epoch from clock_timestamp()-t)*1000;
      reset role;
      insert into _c select u.kind, a.r, (select count(*) from ((select e from jsonb_array_elements(oi) e except select e from jsonb_array_elements(ni) e) union all (select e from jsonb_array_elements(ni) e except select e from jsonb_array_elements(oi) e)) d),
        (select count(*) from jsonb_array_elements(oi) with ordinality p(e,i) full join jsonb_array_elements(ni) with ordinality q(e,i) using(i) where p.e is distinct from q.e), jsonb_array_length(oi), m1, m2;
    end loop;
  end loop;
end $do$;
select kind, count(*) c, sum(ds) ds, sum(dord) dord, max(n) n, round(avg(t1)) old_ms, round(avg(t2), 1) new_ms from _c group by kind order by kind;
rollback;
