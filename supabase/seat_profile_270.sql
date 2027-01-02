-- schema 270 (2027-01-02 대표 "2번 5번도 시작해") 내 정보 불러오기 · 함께 뜨기 자리 확인 — 앱 1.0.26 이 쓰는 길을 더한다
-- 더하기만 한다 — 깔린 앱이 쓰는 길은 그대로. 되돌리기는 seat_profile_270_rollback.sql
set local lock_timeout = '3s';

-- ① 내 정보: 본인 한 줄 전부(앱 loadMe)
create or replace function public.my_profile()
returns setof public.profiles language sql stable security definer set search_path to 'public' as $$
  select * from public.profiles where id = auth.uid()
$$;
revoke all on function public.my_profile() from public, anon;
grant execute on function public.my_profile() to authenticated, service_role;

-- ② 콘솔의 회원 창: 관리자만 한 분의 정보 전부
create or replace function public.admin_profile(p_id uuid)
returns setof public.profiles language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.is_admin() then raise exception '관리자만 볼 수 있어요' using errcode = '42501'; end if;
  return query select * from public.profiles where id = p_id;
end $$;
revoke all on function public.admin_profile(uuid) from public, anon;
grant execute on function public.admin_profile(uuid) to authenticated, service_role;

-- ③ 함께 뜨기 영상: 누가 만든 연결인지 적어 두고(영상·소리는 저장하지 않는다), 받을 때 같은 자리인지 본다
create table if not exists public.cam_sessions (
  sid text primary key,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  seat_only boolean not null default false,
  miss int not null default 0,
  made_at timestamptz not null default now()
);
create index if not exists cam_sessions_made on public.cam_sessions(made_at);
create index if not exists cam_sessions_owner on public.cam_sessions(profile_id);
alter table public.cam_sessions enable row level security;
revoke all on public.cam_sessions from anon, authenticated;
grant all on public.cam_sessions to service_role;

-- 두 사람이 지금 같은 자리인가: 마을의 같은 탁자 · 같은 함뜨 약속 · 같은 단체방 함뜨. 차단한 사이는 아니다
create or replace function public._cam_same(a uuid, b uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select a = b or (
    not exists (select 1 from friendships f where f.status = 'blocked'
      and ((f.requester_id = a and f.addressee_id = b) or (f.requester_id = b and f.addressee_id = a)))
    and (
      exists (select 1 from town_here x join town_here y on y.seat = x.seat and y.is_test = x.is_test
               where x.profile_id = a and y.profile_id = b and x.seat is not null
                 and x.seat_seen > now() - interval '3 minutes' and y.seat_seen > now() - interval '3 minutes')
      or exists (select 1 from knit_dates d where d.status = 'set' and now() >= d.at - interval '5 minutes'
               and ((d.a = a and d.b = b) or (d.a = b and d.b = a)) and public._kd_peer(d.room_id, a) = b)
      or exists (select 1 from room_members m join room_members n on n.room_id = m.room_id and n.profile_id = b
                 join knit_gdates g on g.room_id = m.room_id and g.status = 'set' and now() >= g.at - interval '5 minutes'
               where m.profile_id = a and public._kg_role(g.room_id, a) in ('host', 'friend') and public._kg_role(g.room_id, b) in ('host', 'friend'))
    ))
$$;
revoke all on function public._cam_same(uuid, uuid) from public, anon, authenticated;
grant execute on function public._cam_same(uuid, uuid) to service_role;

create or replace function public.cam_put(p_sid text, p_me uuid, p_strict boolean)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  delete from cam_sessions where made_at < now() - interval '2 days';
  insert into cam_sessions(sid, profile_id, seat_only) values (p_sid, p_me, coalesce(p_strict, false))
  on conflict (sid) do update set seat_only = cam_sessions.seat_only or excluded.seat_only where cam_sessions.profile_id = excluded.profile_id;
end $$;
revoke all on function public.cam_put(text, uuid, boolean) from public, anon, authenticated;
grant execute on function public.cam_put(text, uuid, boolean) to service_role;

-- 받아도 되는 연결 번호만 돌려준다. 같은 자리가 아니었던 횟수는 miss 에 센다
create or replace function public.cam_can(p_me uuid, p_sids text[])
returns text[] language plpgsql security definer set search_path to 'public' as $$
declare s text; c cam_sessions; out text[] := '{}'; every boolean;
begin
  every := coalesce((select value = 'on' from jigi_config where key = 'cam_seat_all'), false);
  foreach s in array coalesce(p_sids, '{}') loop
    select * into c from cam_sessions where sid = s;
    if c.sid is not null and public._cam_same(c.profile_id, p_me) then out := out || s; continue; end if;
    if c.sid is not null then update cam_sessions set miss = miss + 1 where sid = s; end if;
    if not (every or coalesce(c.seat_only, false)) then out := out || s; end if;
  end loop;
  return out;
end $$;
revoke all on function public.cam_can(uuid, text[]) from public, anon, authenticated;
grant execute on function public.cam_can(uuid, text[]) to service_role;

-- ④ 마을 탁자의 연결 신호도 잠긴 채널을 쓸 수 있게(app_config.town_caps 의 lock 을 켠 뒤 새 앱만 씀). 함뜨 약속 방은 그대로
create or replace function public._kd_cam_ok(p_topic text)
returns boolean language plpgsql stable security definer set search_path to 'public' as $function$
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
  if m is null then
    m := regexp_match(p_topic, '^town-cam:(test:)?([a-z]{2,12}(?::[a-z0-9_]{1,16}){1,3})$');
    return m is not null and exists (select 1 from public.town_here h where h.profile_id = v_me and h.seat = m[2]
       and h.is_test = (m[1] is not null) and h.seat_seen > now() - interval '3 minutes');
  end if;
  select * into d from public.knit_dates where id = m[1]::uuid;
  return d.id is not null and d.status = 'set' and v_me in (d.a, d.b)
     and now() >= d.at - interval '5 minutes'
     and public._kd_peer(d.room_id, v_me) is not null;
end $function$;
