-- 195. 온라인 함뜨 — 채팅 목록의 약속 표시 · 콘솔 함뜨 현황 (2026-12-08 대표 확정 시안 friend_knit_after_v1 A안, 마이그레이션 knit_dates_list)
--   knit_dates_mine: 내가 잡아 둔(아직 살아 있는) 약속 — 채팅 목록의 대화방 줄에 '함뜨' 표시와 시간.
--   admin_knit_dates: 콘솔 › 온라인 함뜨 — 잡은 약속 · 만난 약속 · 못 만남 · 취소 · 함께 뜬 시간 · 팀 수 + 최근 약속. 보기만. 테스트 계정·탈퇴 회원 제외.

create or replace function public.knit_dates_mine() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := auth.uid();
begin
  if v_me is null then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object('now', now(), 'dates', coalesce((
    select jsonb_agg(jsonb_build_object('id', d.id, 'room', d.room_id, 'at', d.at, 'open', now() >= d.at - interval '5 minutes') order by d.at)
    from public.knit_dates d
    where v_me in (d.a, d.b) and d.status = 'set'
      and (d.at > now() - interval '60 minutes' or coalesce(greatest(d.a_seen, d.b_seen) > now() - interval '90 seconds', false))
      and public._kd_peer(d.room_id, v_me) is not null), '[]'::jsonb));
end $$;
revoke all on function public.knit_dates_mine() from public, anon;
grant execute on function public.knit_dates_mine() to authenticated;

create or replace function public.admin_knit_dates(p_days integer default 30) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다' using errcode = '42501'; end if;
  with d as (
    select k.*, pa.nickname as na, pb.nickname as nb,
      case when k.status = 'cancelled' then 'cancel' when k.together_secs > 0 then 'met'
           when k.status = 'set' and k.at > now() - interval '60 minutes' then 'set' else 'miss' end as st,
      least(k.a, k.b) as p1, greatest(k.a, k.b) as p2
    from public.knit_dates k
    join public.profiles pa on pa.id = k.a and not pa.is_test and pa.deleted_at is null
    join public.profiles pb on pb.id = k.b and not pb.is_test and pb.deleted_at is null
    where p_days is null or k.created_at > now() - make_interval(days => p_days)
  )
  select jsonb_build_object(
    'total', (select count(*) from d),
    'met', (select count(*) from d where st = 'met'),
    'miss', (select count(*) from d where st = 'miss'),
    'cancel', (select count(*) from d where st = 'cancel'),
    'soon', (select count(*) from d where st = 'set'),
    'secs', (select coalesce(sum(together_secs), 0) from d),
    'pairs', (select count(*) from (select distinct p1, p2 from d) x),
    'pairs2', (select count(*) from (select p1, p2 from d where st = 'met' group by p1, p2 having count(*) >= 2) x),
    'rows', coalesce((select jsonb_agg(x) from (
      select jsonb_build_object('id', id, 'at', at, 'a', na, 'b', nb, 'st', st, 'mins', (together_secs + 30) / 60,
        'a_in', a_in is not null, 'b_in', b_in is not null) as x
      from d order by at desc limit 100) q), '[]'::jsonb)
  ) into r;
  return r;
end $$;
revoke all on function public.admin_knit_dates(integer) from public, anon;
grant execute on function public.admin_knit_dates(integer) to authenticated;
