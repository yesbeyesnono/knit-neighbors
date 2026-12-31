-- schema 261 되돌리기 (feed_fast.sql 을 적용하기 전, 2026-12-31 운영 서버에서 그대로 떠 둔 정책과 함수)
-- 이 파일만 실행하면 글 보기 규칙과 추천 순서가 고치기 전으로 돌아간다. 데이터는 건드리지 않는다.
begin;
set local lock_timeout = '3s';

alter policy "posts_select" on public.posts using (
  (((NOT hidden) OR (author_id = ( SELECT auth.uid() AS uid)))
   AND (NOT is_blocked(( SELECT auth.uid() AS uid), author_id))
   AND (EXISTS ( SELECT 1
      FROM profiles p
     WHERE ((p.id = posts.author_id) AND (p.suspended_at IS NULL) AND ((NOT p.is_test) OR ( SELECT is_test_user(( SELECT auth.uid() AS uid)) AS is_test_user))))))
);

CREATE OR REPLACE FUNCTION public.feed_ranked(p_limit integer DEFAULT 30, p_offset integer DEFAULT 0)
 RETURNS TABLE(id uuid, author_id uuid, body text, photos text[], dong_code text, reply_count integer, like_count integer, created_at timestamp with time zone, author jsonb, score double precision, meetup_id uuid)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'extensions'
AS $function$
  with me as (
    select p.id, p.dong_code, p.location, p.craft, p.level_crochet, p.level_knit
    from public.profiles p where p.id = auth.uid()
  ),
  friends as (
    select case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end as fid
    from public.friendships f
    where f.status = 'accepted' and (f.requester_id = auth.uid() or f.addressee_id = auth.uid())
  ),
  scored as (
    select
      po.id, po.author_id, po.body, po.photos, po.dong_code, po.reply_count, po.like_count, po.created_at, po.meetup_id,
      jsonb_build_object('id', a.id, 'nickname', a.nickname, 'avatar_url', a.avatar_url, 'dong_name', a.dong_name,
                         'craft', a.craft, 'level_crochet', a.level_crochet, 'level_knit', a.level_knit) as author,
      (1 + po.like_count + 2 * po.reply_count)::double precision
      * case
          when po.dong_code is not null and po.dong_code = me.dong_code then 2.0
          when a.location is null or me.location is null then 1.0
          when st_dwithin(a.location, me.location, 3000) then 1.5
          when st_dwithin(a.location, me.location, 10000) then 1.0
          else 0.5 end
      * case when exists (select 1 from friends f where f.fid = po.author_id) then 1.5 else 1.0 end
      * case when (me.level_crochet > 0 and a.level_crochet > 0 and abs(me.level_crochet - a.level_crochet) <= 1)
              or (me.level_knit > 0 and a.level_knit > 0 and abs(me.level_knit - a.level_knit) <= 1) then 1.2 else 1.0 end
      * case when me.craft is not null and a.craft is not null
              and (me.craft = a.craft or me.craft = 'both' or a.craft = 'both') then 1.1 else 1.0 end
      * case when po.body ~ '(\?|막히|어떻게|도와|질문|팁|방법|알려)' then 1.3 else 1.0 end
      * case when po.meetup_id is not null then 1.4 else 1.0 end     -- 모임 글 부스트
      / power(extract(epoch from (now() - po.created_at)) / 3600.0 + 2, 1.3) as base
    from public.posts po
    join public.profiles a on a.id = po.author_id
    left join me on true
    where po.parent_id is null
  ),
  ranked as (
    select s.*, row_number() over (partition by s.author_id order by s.base desc) as rn from scored s
  )
  select id, author_id, body, photos, dong_code, reply_count, like_count, created_at, author,
         case when rn > 2 then base * 0.3 else base end as score, meetup_id
  from ranked
  order by score desc, created_at desc
  limit p_limit offset p_offset;
$function$;

drop function if exists app_private.hidden_author_ids();
drop index if exists public.profiles_hide_idx;
drop schema if exists app_private;   -- 다른 것이 들어 있으면 멈춘다(cascade 를 붙이지 말 것)

commit;
