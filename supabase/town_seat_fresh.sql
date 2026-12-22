-- schema 244 (2026-12-22) 탁자에 사람이 있다고 뜨는데 들어가면 없던 것
-- 원인: 앉은 채로 앱을 끄면 town_here.seat 가 지워지지 않고, 그분이 다시 마을에 들어와 걸어 다니면(town_beat 가 seen_at 만 새로 고침) 계속 그 탁자에 앉은 것으로 보였다.
-- 고침: 앉아 있는 동안만 도는 town_seat 호출 시각(seat_seen)을 따로 적고, 그 시각이 90초 안인 자리만 '앉아 있음'으로 친다. town_beat 는 오래된 자리를 지운다.
alter table public.town_here add column if not exists seat_seen timestamptz;

create or replace function public.town_seat(p_seat text)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare me uuid := auth.uid(); tst boolean; reg text;
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  if p_seat is not null and p_seat !~ '^[a-z]{2,12}(:[a-z0-9_]{1,16}){1,3}$' then raise exception 'seat' using errcode = 'P0001'; end if;
  select coalesce(is_test, false) into tst from profiles where id = me;
  if p_seat is null then
    update town_here set seat = null, seat_at = null, seat_seen = null where profile_id = me;
    return '[]'::jsonb;
  end if;
  reg := split_part(p_seat, ':', 1);
  insert into town_here(profile_id, region, shard, is_test, seen_at, seat, seat_at, seat_seen)
  values (me, reg, 1, coalesce(tst, false), now(), p_seat, now(), now())
  on conflict (profile_id) do update
    set seat = excluded.seat, seen_at = now(), seat_seen = now(),
        seat_at = case when town_here.seat is distinct from excluded.seat then now() else town_here.seat_at end;
  return coalesce((select jsonb_agg(jsonb_build_object('n', q.nickname, 'f', q.fr) order by q.fr desc, q.seat_at) from (
    select p.nickname, h.seat_at,
           exists (select 1 from friendships f where f.status = 'accepted'
             and ((f.requester_id = me and f.addressee_id = h.profile_id) or (f.addressee_id = me and f.requester_id = h.profile_id))) fr
      from town_here h join profiles p on p.id = h.profile_id
     where h.seat = p_seat and h.profile_id <> me and h.is_test = coalesce(tst, false)
       and h.seen_at > now() - interval '90 seconds'
       and h.seat_seen > now() - interval '90 seconds'
       and p.deleted_at is null and p.suspended_at is null and p.nickname is not null
       and not public.is_blocked(me, h.profile_id)
     limit 30) q), '[]'::jsonb);
end $function$;

create or replace function public.town_seat_peek(p_seat text)
 returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
declare me uuid := auth.uid(); tst boolean;
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  if p_seat is null or p_seat !~ '^[a-z]{2,12}(:[a-z0-9_]{1,16}){1,3}$' then raise exception 'seat' using errcode = 'P0001'; end if;
  select coalesce(is_test, false) into tst from profiles where id = me;
  return coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'n', q.nickname, 'f', q.fr, 'kn', q.kn, 'cr', q.cr, 'w', q.w, 'k', q.k) order by q.fr desc, q.seat_at) from (
    select p.id, p.nickname, h.seat_at, coalesce(p.level_knit, 0) kn, coalesce(p.level_crochet, 0) cr,
           exists (select 1 from friendships f where f.status = 'accepted'
             and ((f.requester_id = me and f.addressee_id = h.profile_id) or (f.addressee_id = me and f.requester_id = h.profile_id))) fr,
           (select count(*) from works w where w.profile_id = p.id and w.review_status = 'approved') w,
           (select count(*) from knit_logs l where l.profile_id = p.id and l.work_id is null and l.folded_at is null) k
      from town_here h join profiles p on p.id = h.profile_id
     where h.seat = p_seat and h.profile_id <> me and h.is_test = coalesce(tst, false)
       and h.seen_at > now() - interval '90 seconds'
       and h.seat_seen > now() - interval '90 seconds'
       and p.deleted_at is null and p.suspended_at is null and p.nickname is not null
       and not public.is_blocked(me, h.profile_id)
     limit 30) q), '[]'::jsonb);
end $function$;

create or replace function public.town_beat()
 returns integer language plpgsql security definer set search_path to 'public'
as $function$
declare me uuid := auth.uid(); r public.town_here;
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  update town_here set seen_at = now(),
         seat = case when seat is not null and (seat_seen is null or seat_seen < now() - interval '90 seconds') then null else seat end,
         seat_at = case when seat is not null and (seat_seen is null or seat_seen < now() - interval '90 seconds') then null else seat_at end
   where profile_id = me returning * into r;
  if r.profile_id is null then return 0; end if;
  return (select count(*) from town_here h where h.region = r.region and h.shard = r.shard and h.is_test = r.is_test and h.seen_at > now() - interval '90 seconds');
end $function$;

-- 남아 있던 옛 자리 기록 비우기(90초 넘게 소식이 없는 것만 — 지금 앉아 있는 분은 다음 확인 때 seat_seen 이 채워진다)
update public.town_here set seat = null, seat_at = null where seat is not null and seen_at < now() - interval '90 seconds';
