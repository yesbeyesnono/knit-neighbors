-- 201. 온라인 함뜨 — 단체방 (2026-12-09 대표 확정 시안 friend_knit_group_v1, 마이그레이션 knit_gdates)
--   단체방·모임·클래스 대화방(rooms.kind = 'group')에서 여럿이 함께 뜨기. 둘이서 하는 함뜨(190~200)와 표·함수를 따로 둔다(추가만).
--   대표가 정한 것: ① 방장(rooms.created_by)만 연다 ② 하루 30분은 그 대화방의 몫으로 따로(1:1 의 30분과 별개)
--   ③ 방 안 글은 knit_says 에만(kind 'group') ④ 방장의 뜨친만 들어간다 — 모임·클래스 방도 같은 기준이고, 뜨친이 아닌 분은 방장과 뜨친이 되도록 이끈다.
--   ⑤ 공방·작가가 연 방에서는 그 공방·작가를 팔로우한 회원도 뜨친으로 친다(_kg_with).
--   그 밖에: 한 번에 6명까지 · 서로 차단한 사이는 같은 방에 들어가지 못함 · 둘 이상 함께 있는 시간만 셈 · 영상·소리는 저장하지 않음.

create table if not exists public.knit_gdates (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  host uuid not null references public.profiles(id) on delete cascade,
  at timestamptz not null,
  pre_min integer check (pre_min in (5, 15, 30, 60, 120)),
  status text not null default 'set' check (status in ('set', 'cancelled', 'done')),
  is_now boolean not null default false,
  pre_sent_at timestamptz, at_sent_at timestamptz,
  together_secs integer not null default 0,   -- 둘 이상 함께 있던 시간
  tick_at timestamptz,                        -- 함께 있던 시간을 마지막으로 센 때
  seen_at timestamptz,                        -- 누군가 방 안에 있다는 마지막 신호
  created_at timestamptz not null default now(), changed_at timestamptz not null default now()
);
create index if not exists knit_gdates_room on public.knit_gdates(room_id, created_at desc);
create index if not exists knit_gdates_due on public.knit_gdates(at) where status = 'set';
alter table public.knit_gdates enable row level security;
revoke all on public.knit_gdates from anon, authenticated;
grant all on public.knit_gdates to service_role;

create table if not exists public.knit_gdate_in (
  gdate_id uuid not null references public.knit_gdates(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  in_at timestamptz not null default now(),   -- 처음 들어온 때
  seen_at timestamptz not null default now(), -- 방 안에 있다는 마지막 신호(1분마다)
  primary key (gdate_id, profile_id)
);
alter table public.knit_gdate_in enable row level security;
revoke all on public.knit_gdate_in from anon, authenticated;
grant all on public.knit_gdate_in to service_role;

create or replace function public._kg_friend(p_a uuid, p_b uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.friendships f where f.status = 'accepted'
    and ((f.requester_id = p_a and f.addressee_id = p_b) or (f.requester_id = p_b and f.addressee_id = p_a)))
$$;
revoke all on function public._kg_friend(uuid, uuid) from public, anon, authenticated;

create or replace function public._kg_blocked(p_a uuid, p_b uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.friendships f where f.status = 'blocked'
    and ((f.requester_id = p_a and f.addressee_id = p_b) or (f.requester_id = p_b and f.addressee_id = p_a)))
$$;
revoke all on function public._kg_blocked(uuid, uuid) from public, anon, authenticated;

-- 방장과 함께 뜰 수 있는 사이: 뜨친이거나, 방장의 공방을 팔로우했거나, 작가인 방장을 팔로우한 회원
create or replace function public._kg_with(p_host uuid, p_me uuid) returns boolean language sql stable security definer set search_path = public as $$
  select public._kg_friend(p_host, p_me)
      or exists (select 1 from public.shop_follows f join public.shops s on s.id = f.shop_id where f.profile_id = p_me and s.owner_id = p_host)
      or exists (select 1 from public.author_follows f where f.profile_id = p_me and f.author_id = p_host)
$$;
revoke all on function public._kg_with(uuid, uuid) from public, anon, authenticated;

-- 이 대화방에서 나는: 'host'(방장) · 'friend'(방장의 뜨친·팔로워) · 'guest'(방에는 있지만 방장의 뜨친이 아님) · null(함뜨를 할 수 없는 방이거나 방에 없음)
create or replace function public._kg_role(p_room uuid, p_me uuid) returns text language sql stable security definer set search_path = public as $$
  select case when r.created_by = p_me then 'host' when public._kg_with(r.created_by, p_me) and not public._kg_blocked(r.created_by, p_me) then 'friend' else 'guest' end
  from public.rooms r
  join public.room_members m on m.room_id = r.id and m.profile_id = p_me
  join public.profiles h on h.id = r.created_by and h.deleted_at is null and h.suspended_at is null
  where r.id = p_room and r.kind = 'group' and r.created_by <> 'e120eb67-b254-4008-92d8-08c95c821e9e'::uuid
    and exists (select 1 from public.room_members x where x.room_id = r.id and x.profile_id = r.created_by)
$$;
revoke all on function public._kg_role(uuid, uuid) from public, anon, authenticated;

-- 이 대화방이 그날 함께 뜬 시간(초)
create or replace function public._kg_used(p_room uuid, p_day date) returns integer language sql stable security definer set search_path = public as $$
  select coalesce(sum(together_secs), 0)::int from public.knit_gdates where room_id = p_room and public._kd_day(at) = p_day
$$;
revoke all on function public._kg_used(uuid, date) from public, anon, authenticated;

create or replace function public._kg_title(p_room uuid) returns text language sql stable security definer set search_path = public as $$
  select coalesce(nullif(btrim(r.title), ''), (select m.title from public.meetups m where m.room_id = r.id order by m.starts_at desc limit 1), '단체방') from public.rooms r where r.id = p_room
$$;
revoke all on function public._kg_title(uuid) from public, anon, authenticated;

-- 약속 만들기·시간 바꾸기(방장만). 대화방에 약속 카드가 올라간다
create or replace function public.knit_gdate_set(p_room uuid, p_at timestamptz, p_pre integer default 15, p_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); d public.knit_gdates; v_pre timestamptz;
begin
  if v_me is null or not public.is_active_user() then raise exception 'forbidden' using errcode = '42501'; end if;
  if public._kg_role(p_room, v_me) is distinct from 'host' then raise exception 'not_host' using errcode = '42501'; end if;
  if p_at is null or p_at < now() - interval '1 minute' or p_at > now() + interval '90 days' then raise exception 'bad_time' using errcode = 'P0001'; end if;
  if p_pre is not null and p_pre not in (5, 15, 30, 60, 120) then p_pre := 15; end if;
  v_pre := case when p_pre is null or p_at - make_interval(mins => p_pre) <= now() then now() else null end;
  if p_id is not null then
    update public.knit_gdates set at = p_at, pre_min = p_pre, pre_sent_at = v_pre, at_sent_at = null, changed_at = now()
     where id = p_id and room_id = p_room and status = 'set' and not is_now returning * into d;
    if d.id is null then raise exception 'gone' using errcode = 'P0001'; end if;
    insert into public.messages(room_id, sender_id, body, card) values (p_room, v_me, '온라인 함뜨 약속 시간을 바꿨어요 · ' || public._kd_when(p_at), jsonb_build_object('type', 'kdate', 'id', d.id, 'g', true));
  else
    if exists (select 1 from public.knit_gdates where room_id = p_room and status = 'set' and not is_now) then raise exception 'exists' using errcode = 'P0001'; end if;
    insert into public.knit_gdates(room_id, host, at, pre_min, pre_sent_at) values (p_room, v_me, p_at, p_pre, v_pre) returning * into d;
    insert into public.messages(room_id, sender_id, body, card) values (p_room, v_me, '온라인 함뜨 약속 · ' || public._kd_when(p_at), jsonb_build_object('type', 'kdate', 'id', d.id, 'g', true));
  end if;
  return jsonb_build_object('id', d.id, 'at', d.at);
end $$;
revoke all on function public.knit_gdate_set(uuid, timestamptz, integer, uuid) from public, anon;
grant execute on function public.knit_gdate_set(uuid, timestamptz, integer, uuid) to authenticated;

-- 바로 시작(방장만): 지금 방을 연다. 방 안의 방장 뜨친들에게 알림 한 번 + 대화방 카드(카드 글로는 채팅 알림을 또 보내지 않음). 열려 있는 방이 있으면 그 방
create or replace function public.knit_gdate_now(p_room uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); d public.knit_gdates; v_nick text; v_cap integer := public._kd_cap(); v_title text;
begin
  if v_me is null or not public.is_active_user() then raise exception 'forbidden' using errcode = '42501'; end if;
  if public._kg_role(p_room, v_me) is distinct from 'host' then raise exception 'not_host' using errcode = '42501'; end if;
  if public._kg_used(p_room, public._kd_day(now())) >= v_cap then return jsonb_build_object('ok', false, 'why', 'limit'); end if;
  perform 1 from public.rooms where id = p_room for update;
  select * into d from public.knit_gdates
   where room_id = p_room and status = 'set' and now() >= at - interval '5 minutes'
     and (now() <= at + interval '60 minutes' or coalesce(seen_at > now() - interval '90 seconds', false))
     and public._kd_day(at) = public._kd_day(now())
   order by at desc limit 1;
  if d.id is not null then return jsonb_build_object('ok', true, 'id', d.id, 'made', false); end if;
  insert into public.knit_gdates(room_id, host, at, pre_min, pre_sent_at, at_sent_at, is_now)
  values (p_room, v_me, now(), null, now(), now(), true) returning * into d;
  perform set_config('knitup.quiet', '1', true);
  insert into public.messages(room_id, sender_id, body, card) values (p_room, v_me, '지금 함뜨 방을 열었어요 · 같이 떠요', jsonb_build_object('type', 'kdate', 'id', d.id, 'g', true));
  perform set_config('knitup.quiet', '', true);
  select nickname into v_nick from public.profiles where id = v_me; v_title := public._kg_title(p_room);
  if v_nick is not null then
    insert into public.notifications(recipient_id, actor_id, kind, snippet, link)
    select m.profile_id, v_me, 'remind', v_nick || ' 님이 ''' || left(v_title, 20) || ''' 함뜨 방을 열었어요', jsonb_build_object('type', 'view', 'view', 'chats', 'room', p_room)
    from public.room_members m join public.profiles p on p.id = m.profile_id and p.deleted_at is null and p.suspended_at is null
    where m.room_id = p_room and m.profile_id <> v_me and public._kg_role(p_room, m.profile_id) = 'friend';
  end if;
  return jsonb_build_object('ok', true, 'id', d.id, 'made', true);
end $$;
revoke all on function public.knit_gdate_now(uuid) from public, anon;
grant execute on function public.knit_gdate_now(uuid) to authenticated;

create or replace function public.knit_gdate_cancel(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); d public.knit_gdates;
begin
  if v_me is null or not public.is_active_user() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.knit_gdates set status = 'cancelled', changed_at = now() where id = p_id and status = 'set' and host = v_me returning * into d;
  if d.id is null then raise exception 'gone' using errcode = '42501'; end if;
  if exists (select 1 from public.room_members where room_id = d.room_id and profile_id = v_me) then
    insert into public.messages(room_id, sender_id, body, card) values (d.room_id, v_me, '온라인 함뜨 약속을 취소했어요', jsonb_build_object('type', 'kdate', 'id', d.id, 'g', true, 'ev', 'cancel'));
  end if;
end $$;
revoke all on function public.knit_gdate_cancel(uuid) from public, anon;
grant execute on function public.knit_gdate_cancel(uuid) to authenticated;

-- 들어갈 때 한 번, 안에 있는 동안 1분마다. ok=false 면 들어갈 수 없다(why: friend·early·late·cancelled·done·limit·full·no)
--   n = 지금 방 안의 사람 수(나 포함) · who = 나 말고 안에 있는 사람 · strangers = 그 가운데 내 뜨친이 아닌 사람 수 · left = 이 방의 오늘 남은 초
create or replace function public.knit_gdate_beat(p_id uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); d public.knit_gdates; v_role text; v_cap integer := public._kd_cap(); v_used integer; v_live integer := 0;
  v_was boolean; v_others integer; v_who jsonb; v_str integer;
begin
  if v_me is null or not public.is_active_user() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into d from public.knit_gdates where id = p_id for update;
  if d.id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  v_role := public._kg_role(d.room_id, v_me);
  if v_role is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_role = 'guest' then return jsonb_build_object('ok', false, 'why', 'friend'); end if;   -- 방장의 뜨친만
  v_used := public._kg_used(d.room_id, public._kd_day(d.at));
  if d.status <> 'set' then return jsonb_build_object('ok', false, 'why', d.status, 'limit', v_used >= v_cap); end if;
  select coalesce(seen_at > now() - interval '90 seconds', false) into v_was from public.knit_gdate_in where gdate_id = p_id and profile_id = v_me;
  v_was := coalesce(v_was, false);
  select count(*), coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nickname', p.nickname) order by i.in_at), '[]'::jsonb),
         count(*) filter (where not public._kg_friend(v_me, i.profile_id))
    into v_others, v_who, v_str
    from public.knit_gdate_in i join public.profiles p on p.id = i.profile_id
   where i.gdate_id = p_id and i.profile_id <> v_me and i.seen_at > now() - interval '90 seconds';
  if now() < d.at - interval '5 minutes' then return jsonb_build_object('ok', false, 'why', 'early'); end if;
  if now() > d.at + interval '60 minutes' and v_others = 0 and not v_was then return jsonb_build_object('ok', false, 'why', 'late'); end if;
  if v_used >= v_cap then
    update public.knit_gdates set status = 'done', changed_at = now() where id = p_id and together_secs > 0;
    return jsonb_build_object('ok', false, 'why', 'limit', 'limit', true);
  end if;
  if not v_was then
    if exists (select 1 from public.knit_gdate_in i where i.gdate_id = p_id and i.profile_id <> v_me and i.seen_at > now() - interval '90 seconds' and public._kg_blocked(v_me, i.profile_id))
      then return jsonb_build_object('ok', false, 'why', 'no'); end if;   -- 서로 차단한 사이 — 누구 때문인지는 알리지 않는다
    if v_others >= 6 then return jsonb_build_object('ok', false, 'why', 'full'); end if;
  end if;
  -- 둘 이상 함께 있던 시간만 센다: 어느 사람의 신호든 '마지막으로 센 때'부터 지금까지를 더한다
  if v_others + (case when v_was then 1 else 0 end) >= 2 and d.tick_at is not null then v_live := greatest(0, least(90, extract(epoch from now() - d.tick_at)::int)); end if;
  if v_used + v_live >= v_cap then
    update public.knit_gdates set together_secs = together_secs + (v_cap - v_used), tick_at = now(), seen_at = now(), status = 'done', changed_at = now() where id = p_id;
    return jsonb_build_object('ok', false, 'why', 'limit', 'limit', true);
  end if;
  update public.knit_gdates set together_secs = together_secs + v_live, tick_at = now(), seen_at = now() where id = p_id;
  insert into public.knit_gdate_in(gdate_id, profile_id) values (p_id, v_me) on conflict (gdate_id, profile_id) do update set seen_at = now();
  return jsonb_build_object('ok', true, 'peer_in', v_others > 0, 'n', v_others + 1, 'who', v_who, 'strangers', v_str,
    'secs', d.together_secs + v_live, 'left', v_cap - v_used - v_live, 'cap', v_cap);
end $$;
revoke all on function public.knit_gdate_beat(uuid) from public, anon;
grant execute on function public.knit_gdate_beat(uuid) to authenticated;

create or replace function public.knit_gdate_leave(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid();
begin
  if v_me is null then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.knit_gdate_in set seen_at = now() - interval '91 seconds' where gdate_id = p_id and profile_id = v_me;
end $$;
revoke all on function public.knit_gdate_leave(uuid) from public, anon;
grant execute on function public.knit_gdate_leave(uuid) to authenticated;

-- 방 안에서 쓴 글: 대화방에는 남기지 않고 knit_says 에만(schema 200)
create or replace function public.knit_gdate_say(p_id uuid, p_text text) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); d public.knit_gdates; v_t text := left(btrim(coalesce(p_text, '')), 80);
begin
  if v_me is null or not public.is_active_user() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into d from public.knit_gdates where id = p_id;
  if d.id is null or public._kg_role(d.room_id, v_me) is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_t = '' then return jsonb_build_object('ok', false); end if;
  if d.status <> 'set' or not exists (select 1 from public.knit_gdate_in where gdate_id = p_id and profile_id = v_me and seen_at > now() - interval '3 minutes')
    then return jsonb_build_object('ok', false, 'why', 'out'); end if;
  insert into public.knit_says(kind, ref, room_id, sender_id, body) values ('group', d.id, d.room_id, v_me, v_t);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.knit_gdate_say(uuid, text) from public, anon;
grant execute on function public.knit_gdate_say(uuid, text) to authenticated;

-- 대화방을 열 때: 내 자리(role) · 방장 · 오늘 남은 초 · 이 방의 약속들(카드에 그릴 상태)
create or replace function public.knit_gdates_room(p_room uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_role text; v_cap integer := public._kd_cap(); v_host uuid;
begin
  if v_me is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if not exists (select 1 from public.room_members where room_id = p_room and profile_id = v_me) then raise exception 'forbidden' using errcode = '42501'; end if;
  v_role := public._kg_role(p_room, v_me);
  select created_by into v_host from public.rooms where id = p_room;
  return jsonb_build_object('grp', true, 'role', v_role, 'can', coalesce(v_role = 'host', false), 'now', now(), 'cap', v_cap,
    'host', v_host, 'host_name', (select nickname from public.profiles where id = v_host),
    'title', public._kg_title(p_room),
    'friends', (select count(*) from public.room_members m where m.room_id = p_room and m.profile_id <> v_host and public._kg_role(p_room, m.profile_id) = 'friend'),
    'left_today', greatest(0, v_cap - public._kg_used(p_room, public._kd_day(now()))),
    'dates', case when v_role is null then '[]'::jsonb else coalesce((select jsonb_agg(x order by x->>'created_at') from (
      select jsonb_build_object('id', d.id, 'at', d.at, 'pre', d.pre_min, 'status', d.status, 'by', d.host, 'created_at', d.created_at, 'now', d.is_now,
        'mins', (d.together_secs + 30) / 60,
        'left', greatest(0, v_cap - u.used), 'today', public._kd_day(d.at) = public._kd_day(now()),
        'me_was', exists (select 1 from public.knit_gdate_in i where i.gdate_id = d.id and i.profile_id = v_me),
        'n', w.n, 'names', w.names, 'peer_in', w.n > 0,
        'open', d.status = 'set' and u.used < v_cap and now() >= d.at - interval '5 minutes'
                and (now() <= d.at + interval '60 minutes' or coalesce(d.seen_at > now() - interval '90 seconds', false))) as x
      from public.knit_gdates d,
        lateral (select public._kg_used(d.room_id, public._kd_day(d.at)) as used) u,
        lateral (select count(*)::int as n, coalesce(jsonb_agg(p.nickname order by i.in_at), '[]'::jsonb) as names
                 from public.knit_gdate_in i join public.profiles p on p.id = i.profile_id
                 where i.gdate_id = d.id and i.profile_id <> v_me and i.seen_at > now() - interval '90 seconds') w
      where d.room_id = p_room order by d.created_at desc limit 20) q), '[]'::jsonb) end);
end $$;
revoke all on function public.knit_gdates_room(uuid) from public, anon;
grant execute on function public.knit_gdates_room(uuid) to authenticated;

-- 채팅 목록의 '함뜨'·'함뜨 지금' 표시(내가 들어갈 수 있는 방만)
create or replace function public.knit_gdates_mine() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := auth.uid();
begin
  if v_me is null then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object('now', now(), 'dates', coalesce((
    select jsonb_agg(jsonb_build_object('id', d.id, 'room', d.room_id, 'at', d.at,
      'open', now() >= d.at - interval '5 minutes' and public._kg_used(d.room_id, public._kd_day(d.at)) < public._kd_cap()) order by d.at)
    from public.knit_gdates d join public.room_members m on m.room_id = d.room_id and m.profile_id = v_me
    where d.status = 'set'
      and (d.at > now() - interval '60 minutes' or coalesce(d.seen_at > now() - interval '90 seconds', false))
      and public._kg_role(d.room_id, v_me) in ('host', 'friend')), '[]'::jsonb));
end $$;
revoke all on function public.knit_gdates_mine() from public, anon;
grant execute on function public.knit_gdates_mine() to authenticated;

-- 1분마다: 미리 알림 · 정각 알림(방장 + 방 안의 방장 뜨친) · 끝난 약속 닫기
create or replace function public.knit_gdate_tick() returns void language plpgsql security definer set search_path = public as $$
declare d public.knit_gdates; v_title text; v_txt text; v_lbl text;
begin
  for d in select * from public.knit_gdates where status = 'set' and (
      (pre_sent_at is null and pre_min is not null and at - make_interval(mins => pre_min) <= now())
      or (at_sent_at is null and at <= now())) for update skip locked loop
    if public._kg_role(d.room_id, d.host) is distinct from 'host' then update public.knit_gdates set status = 'cancelled', changed_at = now() where id = d.id; continue; end if;
    v_title := left(public._kg_title(d.room_id), 20); v_txt := null;
    if d.at <= now() then
      update public.knit_gdates set at_sent_at = now(), pre_sent_at = coalesce(pre_sent_at, now()) where id = d.id;
      if d.at > now() - interval '15 minutes' then v_txt := '''' || v_title || ''' 온라인 함뜨 시간이에요'; end if;
    else
      update public.knit_gdates set pre_sent_at = now() where id = d.id;
      v_lbl := case d.pre_min when 60 then '1시간' when 120 then '2시간' else d.pre_min || '분' end;
      v_txt := v_lbl || ' 뒤 ''' || v_title || ''' 온라인 함뜨가 있어요';
    end if;
    if v_txt is not null then
      insert into public.notifications(recipient_id, actor_id, kind, snippet, link)
      select m.profile_id, d.host, 'remind', v_txt, jsonb_build_object('type', 'view', 'view', 'chats', 'room', d.room_id)
      from public.room_members m join public.profiles p on p.id = m.profile_id and p.deleted_at is null and p.suspended_at is null
      where m.room_id = d.room_id and public._kg_role(d.room_id, m.profile_id) in ('host', 'friend');
    end if;
  end loop;
  update public.knit_gdates set status = 'done', changed_at = now()
   where status = 'set' and at < now()
     and coalesce(seen_at, '-infinity') < now() - interval '6 minutes 30 seconds'
     and (together_secs > 0 or at < now() - interval '60 minutes');
end $$;
revoke all on function public.knit_gdate_tick() from public, anon, authenticated;

select cron.unschedule('knit-gdate-tick') where exists (select 1 from cron.job where jobname = 'knit-gdate-tick');
select cron.schedule('knit-gdate-tick', '* * * * *', $c$select public.knit_gdate_tick() where exists (select 1 from public.knit_gdates where status = 'set' and at < now() + interval '2 hours 2 minutes')$c$);

-- 함뜨 방의 연결 신호(잠긴 채널): 단체방 함뜨는 town-cam:gdate:<id> — 방장과 방장의 뜨친만(나머지는 193 과 같다)
create or replace function public._kd_cam_ok(p_topic text) returns boolean language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := auth.uid(); m text[]; d public.knit_dates; g public.knit_gdates;
begin
  if v_me is null then return false; end if;
  m := regexp_match(p_topic, '^town-cam:(?:test:)?gdate:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$');
  if m is not null then
    select * into g from public.knit_gdates where id = m[1]::uuid;
    return g.id is not null and g.status = 'set' and now() >= g.at - interval '5 minutes'
       and public._kg_role(g.room_id, v_me) in ('host', 'friend');
  end if;
  m := regexp_match(p_topic, '^town-cam:(?:test:)?date:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$');
  if m is null then return false; end if;
  select * into d from public.knit_dates where id = m[1]::uuid;
  return d.id is not null and d.status = 'set' and v_me in (d.a, d.b)
     and now() >= d.at - interval '5 minutes'
     and public._kd_peer(d.room_id, v_me) is not null;
end $$;
revoke all on function public._kd_cam_ok(text) from public, anon;
grant execute on function public._kd_cam_ok(text) to authenticated;
