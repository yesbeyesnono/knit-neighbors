-- schema 261 (2026-12-31) 홈 탭 빠르게 — 대표 '올려줘' 뒤에만 적용. 되돌리기: feed_fast_rollback.sql
--  ① posts_select: '보여도 되는 회원 전체(3,265명)'를 글을 읽을 때마다 훑던 것을 '가려야 할 회원 명단'을 한 번만 만들어 빼는 방식으로.
--     규칙은 그대로다: 숨긴 글은 글쓴이만 · 차단은 양쪽 · 정지 회원의 글은 (본인에게도) 안 보임 · 시험용 계정의 글은 시험용 계정끼리만.
--     관리자는 지금처럼 따로 있는 posts_admin_select 가 모두 보여 준다(건드리지 않음).
--  ② feed_ranked: 점수는 보이는 원글 가운데 가장 새로운 500개만 계산하고, 그 뒤는 새 글 순서로 이어 준다.
--     N번째(500 뒤) 자리 = N번째로 새로운 글이라 '더 보기'로 끝까지 내려도 빠지거나 겹치지 않는다. 받는 값·돌려주는 칸은 그대로(깔린 앱 그대로 동작).
begin;
set local lock_timeout = '3s';

-- 명단은 누가 나를 차단했는지·정지 회원을 담으므로 앱이 부를 수 있는 public 에 두지 않는다
create schema if not exists app_private;
revoke all on schema app_private from public, anon;
grant usage on schema app_private to authenticated, service_role;

create index if not exists profiles_hide_idx on public.profiles (id) where (suspended_at is not null or is_test);

create or replace function app_private.hidden_author_ids()
returns uuid[] language sql stable security definer set search_path to '' as $$
  select coalesce(array_agg(z.id), '{}'::uuid[]) from (
    select p.id from public.profiles p
     where (p.suspended_at is not null or p.is_test)
       and (p.suspended_at is not null or not public.is_test_user((select auth.uid())))
    union
    select f.addressee_id from public.friendships f where f.requester_id = (select auth.uid()) and f.status = 'blocked'
    union
    select f.requester_id from public.friendships f where f.addressee_id = (select auth.uid()) and f.status = 'blocked'
  ) z
$$;
revoke all on function app_private.hidden_author_ids() from public, anon;
grant execute on function app_private.hidden_author_ids() to authenticated, service_role;

alter policy "posts_select" on public.posts using (
  ((not hidden) or (author_id = (select auth.uid())))
  and author_id <> all ((select app_private.hidden_author_ids())::uuid[])
);

create or replace function public.feed_ranked(p_limit integer default 30, p_offset integer default 0)
 returns table(id uuid, author_id uuid, body text, photos text[], dong_code text, reply_count integer, like_count integer, created_at timestamp with time zone, author jsonb, score double precision, meetup_id uuid)
 language sql
 stable
 set search_path to 'public', 'extensions'
as $function$
  with me as (
    select p.id, p.dong_code, p.location, p.craft, p.level_crochet, p.level_knit
    from public.profiles p where p.id = (select auth.uid())
  ),
  friends as (
    select case when f.requester_id = (select auth.uid()) then f.addressee_id else f.requester_id end as fid
    from public.friendships f
    where f.status = 'accepted' and (f.requester_id = (select auth.uid()) or f.addressee_id = (select auth.uid()))
  ),
  recent as materialized (   -- 점수를 매기는 글: 보이는 원글 중 가장 새로운 500개
    select po.id, po.author_id, po.body, po.dong_code, po.reply_count, po.like_count, po.created_at, po.meetup_id
    from public.posts po
    where po.parent_id is null and coalesce(p_offset, 0) < 500
    order by po.created_at desc, po.id desc
    limit 500
  ),
  authors as materialized (   -- 글쓴이마다 한 번만: 거리·뜨친·단계·종목
    select a.id,  
      case when a.location is null or me.location is null then 1.0
           when st_dwithin(a.location, me.location, 3000) then 1.5
           when st_dwithin(a.location, me.location, 10000) then 1.0
           else 0.5 end as near,
      case when exists (select 1 from friends f where f.fid = a.id) then 1.5 else 1.0 end
      * case when (me.level_crochet > 0 and a.level_crochet > 0 and abs(me.level_crochet - a.level_crochet) <= 1)
              or (me.level_knit > 0 and a.level_knit > 0 and abs(me.level_knit - a.level_knit) <= 1) then 1.2 else 1.0 end
      * case when me.craft is not null and a.craft is not null
              and (me.craft = a.craft or me.craft = 'both' or a.craft = 'both') then 1.1 else 1.0 end as rel
    from (select distinct r.author_id from recent r) d
    join public.profiles a on a.id = d.author_id
    left join me on true
  ),
  scored as (
    select r.id, r.author_id, r.created_at,
      (1 + r.like_count + 2 * r.reply_count)::double precision
      * case when r.dong_code is not null and r.dong_code = (select m.dong_code from me m) then 2.0 else a.near end
      * a.rel
      * case when r.body ~ '(\?|막히|어떻게|도와|질문|팁|방법|알려)' then 1.3 else 1.0 end
      * case when r.meetup_id is not null then 1.4 else 1.0 end     -- 모임 글 부스트
      / power(extract(epoch from (now() - r.created_at)) / 3600.0 + 2, 1.3) as base
    from recent r join authors a on a.id = r.author_id
  ),
  ranked as (
    select s.id, s.created_at, s.base, row_number() over (partition by s.author_id order by s.base desc, s.id) as rn from scored s
  ),
  page as (
    (select 0 as part, k.id, case when k.rn > 2 then k.base * 0.3 else k.base end as score, k.created_at
       from ranked k
      order by 3 desc, k.created_at desc, k.id desc
      limit p_limit offset p_offset)
    union all
    (select 1, po.id, 0::double precision, po.created_at    -- 500개 뒤: 새 글 순서로 이어서
       from public.posts po
      where po.parent_id is null and coalesce(p_offset, 0) + coalesce(p_limit, 30) > 500
      order by po.created_at desc, po.id desc
      limit greatest(0, coalesce(p_offset, 0) + coalesce(p_limit, 30) - greatest(coalesce(p_offset, 0), 500))
      offset greatest(coalesce(p_offset, 0), 500))
  )
  select po.id, po.author_id, po.body, po.photos, po.dong_code, po.reply_count, po.like_count, po.created_at,
         jsonb_build_object('id', a.id, 'nickname', a.nickname, 'avatar_url', a.avatar_url, 'dong_name', a.dong_name,
                            'craft', a.craft, 'level_crochet', a.level_crochet, 'level_knit', a.level_knit) as author,
         g.score, po.meetup_id
  from page g
  join public.posts po on po.id = g.id
  join public.profiles a on a.id = po.author_id
  order by g.part, g.score desc, g.created_at desc, g.id desc;
$function$;

commit;
