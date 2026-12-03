-- 182. 가입 직후 첫 이웃 한 명 소개 · 근처에 이웃이 없으면 기다려 달라는 카드 (2026-12-03 대표 확정 시안 signup_neighbors_v3 · signup_wait_v1)
--   first_intros(누구에게 누구를 소개했나 — 회원마다 한 번) · neighbor_waits(이웃이 오면 알려 달라고 한 회원) · intro_skip(첫 이웃으로 소개하지 않을 계정 — 팀원 등, 값은 DB 에만)
--   first_intro() 앱이 가입 직후 한 번 부름 · first_intro_wait() · first_intro_from(보낸 사람) 받은 신청 창의 '첫 이웃으로 소개했어요' 한 줄 · neighbor_wait_notify() 매시(08~22시) 크론

create table if not exists public.first_intros (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  shown_id   uuid references public.profiles(id) on delete set null,
  kind       text not null,
  created_at timestamptz not null default now()
);
alter table public.first_intros drop constraint if exists first_intros_kind_check;
alter table public.first_intros add constraint first_intros_kind_check check (kind in ('one','wait','none'));
create index if not exists first_intros_shown_idx on public.first_intros(shown_id, created_at);
create table if not exists public.neighbor_waits (
  profile_id  uuid primary key references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  notified_at timestamptz
);
create table if not exists public.intro_skip (
  profile_id uuid primary key references public.profiles(id) on delete cascade
);
alter table public.first_intros enable row level security;
alter table public.neighbor_waits enable row level security;
alter table public.intro_skip enable row level security;
revoke all on public.first_intros, public.neighbor_waits, public.intro_skip from anon, authenticated;
grant all on public.first_intros, public.neighbor_waits, public.intro_skip to service_role;

-- 첫 이웃 후보: 승인된 완성작품(사진·소개 켬)이 있고 최근 7일 안에 왔고 추천·첫 화면 소개를 끄지 않은 회원. p 에서 가까운 순(10km 안 먼저 → 30km), 손 든 이웃 → 수락해 본 이웃 → 좋아요 많은 작품
create or replace function public._first_intro_pick(p uuid, p_cap boolean default true)
returns table(id uuid, near boolean)
language sql stable security definer set search_path to 'public', 'extensions' as $$
  select q.id, ST_DWithin(q.location, pme.location, 10000) as near
    from public.profiles pme
    join public.profiles q on q.id <> pme.id
   where pme.id = p and pme.location is not null
     and q.id <> 'e120eb67-b254-4008-92d8-08c95c821e9e'::uuid and q.is_test = pme.is_test
     and q.onboarded_at is not null and q.deleted_at is null and q.suspended_at is null
     and coalesce(q.is_visible, true) and not q.rec_off and not q.feature_off and not coalesce(q.is_author, false)
     and q.last_seen_at > now() - interval '7 days'
     and q.location is not null and ST_DWithin(q.location, pme.location, 30000)
     and not exists (select 1 from public.shops sh where sh.owner_id = q.id)
     and not exists (select 1 from public.admins a where a.profile_id = q.id)
     and not exists (select 1 from public.intro_skip s where s.profile_id = q.id)
     and not exists (select 1 from public.friendships f
                      where (f.requester_id = pme.id and f.addressee_id = q.id) or (f.requester_id = q.id and f.addressee_id = pme.id))
     and exists (select 1 from public.works w join public.posts po on po.work_id = w.id and po.parent_id is null
                  where w.profile_id = q.id and w.review_status = 'approved' and w.feature
                    and not po.hidden and not coalesce(po.hidden_by_mod, false) and po.archived_at is null
                    and coalesce(w.photos[1], po.photos[1]) is not null)
     and (not p_cap or (
           (select count(*) from public.first_intros fi where fi.shown_id = q.id and fi.created_at > now() - interval '1 day') < 5
       and (select count(*) from public.friendships f where f.addressee_id = q.id and f.status = 'pending') < 5))
   order by ST_DWithin(q.location, pme.location, 10000) desc,
            coalesce(q.wave_until > now(), false) desc,
            exists (select 1 from public.friendships f where f.addressee_id = q.id and f.status = 'accepted') desc,
            (select coalesce(max(po.like_count), 0) from public.posts po where po.author_id = q.id and po.work_id is not null and po.parent_id is null and not po.hidden) desc,
            ST_Distance(q.location, pme.location)
   limit 1;
$$;
revoke all on function public._first_intro_pick(uuid, boolean) from public, anon, authenticated;
grant execute on function public._first_intro_pick(uuid, boolean) to service_role;

create or replace function public.first_intro()
returns jsonb language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare me uuid := auth.uid(); pme public.profiles; pb public.profiles; pk record; ph jsonb; n int;
begin
  if me is null then return null; end if;
  select * into pme from public.profiles where id = me;
  if pme.id is null or pme.onboarded_at is null or pme.deleted_at is not null or pme.suspended_at is not null then return null; end if;
  if pme.onboarded_at < now() - interval '2 days' then return null; end if;            -- 가입 직후에만
  if exists (select 1 from public.first_intros where profile_id = me) then return null; end if;   -- 회원마다 한 번
  if pme.rec_off or pme.location is null then return null; end if;

  select * into pk from public._first_intro_pick(me, true);
  if pk.id is not null then
    select * into pb from public.profiles where id = pk.id;
    select coalesce(jsonb_agg(jsonb_build_object('u', u, 'post', post, 't', title)), '[]'::jsonb) into ph from (
      select coalesce(w.photos[1], po.photos[1]) u, po.id post, nullif(btrim(w.title), '') title
        from public.works w join public.posts po on po.work_id = w.id and po.parent_id is null
       where w.profile_id = pb.id and w.review_status = 'approved' and w.feature
         and not po.hidden and not coalesce(po.hidden_by_mod, false) and po.archived_at is null
         and coalesce(w.photos[1], po.photos[1]) is not null
       order by po.like_count desc, po.created_at desc limit 3) q;
    select count(*) into n from public.works w where w.profile_id = pb.id and w.review_status = 'approved';
    insert into public.first_intros(profile_id, shown_id, kind) values (me, pb.id, 'one') on conflict do nothing;
    return jsonb_build_object('kind', 'one', 'near', pk.near, 'dong', pme.dong_name,
      'p', jsonb_build_object('id', pb.id, 'nickname', pb.nickname, 'avatar_url', pb.avatar_url, 'dong_name', pb.dong_name,
                              'level_knit', pb.level_knit, 'level_crochet', pb.level_crochet, 'wave', coalesce(pb.wave_until > now(), false)),
      'making', nullif(btrim(pb.now_making), ''), 'works', n, 'photos', ph);
  end if;

  -- 소개할 분이 없음. 10km 안에 요즘(30일) 오는 이웃이 있으면 카드를 띄우지 않는다(지도에 이웃이 보이는데 '없어요'라고 하지 않게)
  if exists (select 1 from public.profiles q
              where q.id <> me and q.is_test = pme.is_test and q.onboarded_at is not null and q.deleted_at is null and q.suspended_at is null
                and coalesce(q.is_visible, true) and q.last_seen_at > now() - interval '30 days'
                and q.location is not null and ST_DWithin(q.location, pme.location, 10000)) then
    insert into public.first_intros(profile_id, shown_id, kind) values (me, null, 'none') on conflict do nothing;
    return null;
  end if;
  -- 근처에 이웃이 없음: 기다려 달라는 카드 + 다른 동네 이웃의 작품 세 장. first = 같은 동에 다른 회원이 한 명도 없음
  select coalesce(jsonb_agg(jsonb_build_object('u', u, 'post', post)), '[]'::jsonb) into ph from (
    select u, post from (
      select distinct on (w.profile_id) coalesce(w.photos[1], po.photos[1]) u, po.id post, po.like_count lc, po.created_at ca
        from public.works w join public.posts po on po.work_id = w.id and po.parent_id is null
        join public.profiles q on q.id = w.profile_id
       where w.review_status = 'approved' and w.feature and po.created_at > now() - interval '30 days'
         and not po.hidden and not coalesce(po.hidden_by_mod, false) and po.archived_at is null
         and coalesce(w.photos[1], po.photos[1]) is not null
         and q.deleted_at is null and q.suspended_at is null and not q.feature_off and q.is_test = pme.is_test and q.id <> me
       order by w.profile_id, po.like_count desc) x
     order by lc desc, ca desc limit 3) y;
  insert into public.first_intros(profile_id, shown_id, kind) values (me, null, 'wait') on conflict do nothing;
  return jsonb_build_object('kind', 'wait', 'dong', pme.dong_name, 'photos', ph,
    'first', coalesce(pme.dong_code, '') <> '' and not exists (select 1 from public.profiles q
               where q.id <> me and q.is_test = pme.is_test and q.onboarded_at is not null and q.deleted_at is null and q.dong_code = pme.dong_code));
end $$;
revoke all on function public.first_intro() from public, anon;
grant execute on function public.first_intro() to authenticated, service_role;

create or replace function public.first_intro_wait()
returns void language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception '로그인이 필요해요' using errcode = '42501'; end if;
  if not exists (select 1 from public.first_intros where profile_id = me and kind = 'wait') then return; end if;
  insert into public.neighbor_waits(profile_id) values (me) on conflict do nothing;
end $$;
revoke all on function public.first_intro_wait() from public, anon;
grant execute on function public.first_intro_wait() to authenticated, service_role;

-- 받은 신청 창: 보낸 사람이 '첫 이웃'으로 나를 소개받은 새 회원인가
create or replace function public.first_intro_from(p_from uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select auth.uid() is not null and exists (select 1 from public.first_intros fi where fi.profile_id = p_from and fi.shown_id = auth.uid());
$$;
revoke all on function public.first_intro_from(uuid) from public, anon;
grant execute on function public.first_intro_from(uuid) to authenticated, service_role;

-- 기다리던 회원 근처(30km)에 소개할 이웃이 생기면 알림 한 번. 08~22시(KST)에만, 기다린 지 60일까지
create or replace function public.neighbor_wait_notify()
returns integer language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare u record; pk record; nick text; n int := 0; h int := extract(hour from now() at time zone 'Asia/Seoul');
begin
  if h < 8 or h >= 22 then return 0; end if;
  for u in
    select nw.profile_id from public.neighbor_waits nw join public.profiles p on p.id = nw.profile_id
     where nw.notified_at is null and nw.created_at > now() - interval '60 days'
       and p.deleted_at is null and p.suspended_at is null and not p.rec_off
     order by nw.created_at limit 200
  loop
    select * into pk from public._first_intro_pick(u.profile_id, false);
    continue when pk.id is null;
    select coalesce(nullif(btrim(nickname), ''), '이웃') into nick from public.profiles where id = pk.id;
    insert into public.notifications(recipient_id, actor_id, kind, snippet, link)
      values (u.profile_id, pk.id, 'remind', left('근처에 뜨개 이웃이 생겼어요 🧶 ' || nick || ' 님의 작품을 구경해 보세요', 120),
              jsonb_build_object('type', 'profile', 'id', pk.id));
    update public.neighbor_waits set notified_at = now() where profile_id = u.profile_id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.neighbor_wait_notify() from public, anon, authenticated;
grant execute on function public.neighbor_wait_notify() to service_role;

select cron.unschedule('neighbor-wait') where exists (select 1 from cron.job where jobname = 'neighbor-wait');
select cron.schedule('neighbor-wait', '5 * * * *', $cron$select public.neighbor_wait_notify() where exists (select 1 from public.neighbor_waits where notified_at is null)$cron$);
