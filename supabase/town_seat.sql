-- ============================================================
-- 221. 뜨개 마을 '함께 뜨는 자리' 기다리는 목록 (2026-12-14 대표 [이정표 #1-7])
--   · 혼자 앉아도 바로 들어가지 않고 목록 화면에서 이웃을 기다린다 — 목록에 내 뜨친이면 '뜨친' 표시
--   · 자리 이름 = 카메라 방 이름(지역:건물:탁자). 마을 번호와 무관(어느 마을에서 와도 같은 카페)
--   · town_here 에 seat 칸만 더한다(추가만). 90초 안에 소식이 없으면 없는 것으로(town_beat 가 seen_at 을 갱신)
--   · 돌려주는 것: 같은 자리의 다른 사람 닉네임 + 내 뜨친인지만. 계정 번호·위치는 돌려주지 않는다
--   · 테스트 계정은 테스트 계정끼리만, 서로 차단한 사이는 목록에 없다
-- ============================================================
alter table public.town_here add column if not exists seat text;
alter table public.town_here add column if not exists seat_at timestamptz;
create index if not exists town_here_seat on public.town_here(seat) where seat is not null;

create or replace function public.town_seat(p_seat text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); tst boolean; reg text;
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  if p_seat is not null and p_seat !~ '^[a-z]{2,12}(:[a-z0-9_]{1,16}){1,3}$' then raise exception 'seat' using errcode = 'P0001'; end if;
  select coalesce(is_test, false) into tst from profiles where id = me;
  if p_seat is null then
    update town_here set seat = null, seat_at = null where profile_id = me;
    return '[]'::jsonb;
  end if;
  reg := split_part(p_seat, ':', 1);
  insert into town_here(profile_id, region, shard, is_test, seen_at, seat, seat_at)
  values (me, reg, 1, coalesce(tst, false), now(), p_seat, now())
  on conflict (profile_id) do update
    set seat = excluded.seat, seen_at = now(),
        seat_at = case when town_here.seat is distinct from excluded.seat then now() else town_here.seat_at end;
  return coalesce((select jsonb_agg(jsonb_build_object('n', q.nickname, 'f', q.fr) order by q.fr desc, q.seat_at) from (
    select p.nickname, h.seat_at,
           exists (select 1 from friendships f where f.status = 'accepted'
             and ((f.requester_id = me and f.addressee_id = h.profile_id) or (f.addressee_id = me and f.requester_id = h.profile_id))) fr
      from town_here h join profiles p on p.id = h.profile_id
     where h.seat = p_seat and h.profile_id <> me and h.is_test = coalesce(tst, false)
       and h.seen_at > now() - interval '90 seconds'
       and p.deleted_at is null and p.suspended_at is null and p.nickname is not null
       and not public.is_blocked(me, h.profile_id)
     limit 30) q), '[]'::jsonb);
end $$;
revoke all on function public.town_seat(text) from public, anon;
grant execute on function public.town_seat(text) to authenticated, service_role;
