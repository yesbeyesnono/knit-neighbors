-- schema 261(feed_fast.sql) 점검 — 읽기만 한다(임시 표뿐, 끝에 rollback). 적용 전에도 후에도 돌릴 수 있다.
-- 옛 규칙을 식으로 다시 계산한 '보여야 할 글'과, 그 계정으로 로그인했을 때 실제로 보이는 글을 계정마다 견준다. bad 가 모두 0 이어야 통과.
-- 추천(feed_ranked)은 끝까지 넘겨 가며 보이는 원글과 똑같은지(빠짐·겹침 없음) 본다 — 옛 함수에서는 넘기는 데 오래 걸려 계정 몇 개만.
begin;
set local statement_timeout = '55s';
create temp table _chk(kind text, bad_posts int, bad_page int, visible int, ms numeric) on commit drop;
do $do$
declare u record; want uuid[]; got uuid[]; pg uuid[]; one uuid[]; k int; adm boolean; tst boolean; t timestamptz; m numeric; seen text[] := '{}'; bp int;
begin
  for u in
    (select '관리자' as kind, a.profile_id as id from public.admins a)
    union all (select '시험용', p.id from public.profiles p where p.is_test limit 6)
    union all (select '정지', p.id from public.profiles p where p.suspended_at is not null limit 10)
    union all (select distinct '차단한 쪽', f.requester_id from public.friendships f where f.status = 'blocked')
    union all (select distinct '차단당한 쪽', f.addressee_id from public.friendships f where f.status = 'blocked')
    union all (select '숨긴 글이 있는', q.author_id from (select distinct author_id from public.posts where hidden) q limit 8)
    union all (select '일반', q.id from (select id from public.profiles where suspended_at is null and not is_test order by md5(id::text) limit 10) q)
  loop
    perform set_config('request.jwt.claims', json_build_object('sub', u.id, 'role', 'authenticated')::text, true);
    adm := public.is_admin(); tst := public.is_test_user(u.id);
    select array_agg(po.id order by po.id) into want from public.posts po join public.profiles a on a.id = po.author_id
     where adm or ( (not po.hidden or po.author_id = u.id) and a.suspended_at is null and (not a.is_test or tst)
       and not exists (select 1 from public.friendships f where f.status = 'blocked' and ((f.requester_id = u.id and f.addressee_id = a.id) or (f.requester_id = a.id and f.addressee_id = u.id))) );
    set local role authenticated;
    t := clock_timestamp(); select array_agg(id order by id) into got from public.posts; m := extract(epoch from clock_timestamp() - t) * 1000;
    bp := null;
    if not (u.kind = any(seen)) then   -- 종류마다 한 계정은 추천을 끝까지 넘겨 본다
      seen := seen || u.kind; pg := '{}'; k := 0;
      loop select array_agg(f.id) into one from public.feed_ranked(200, k) f; exit when one is null; pg := pg || one; k := k + cardinality(one); exit when cardinality(one) < 200; end loop;
      select count(*) into bp from (
        (select x from unnest(pg) x except all select id from public.posts where parent_id is null)
        union all (select id from public.posts where parent_id is null except all select x from unnest(pg) x)) d;
    end if;
    reset role;
    insert into _chk values (u.kind, (select count(*) from ((select x from unnest(want) x except all select y from unnest(got) y) union all (select y from unnest(got) y except all select x from unnest(want) x)) d), bp, cardinality(got), m);
  end loop;
end $do$;
select kind, count(*) as accounts, sum(bad_posts) as bad_posts, sum(bad_page) as bad_page, min(visible) as min_seen, max(visible) as max_seen, round(avg(ms), 1) as ms from _chk group by kind order by kind;
rollback;
