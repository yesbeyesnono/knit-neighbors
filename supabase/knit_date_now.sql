-- 199. 온라인 함뜨 — [바로 시작] (2026-12-09 대표 확정 시안 friend_knit_now_v1, 마이그레이션 knit_date_now)
--   대화방 위 [온라인 함뜨] → [바로 시작]·[예약하기]. 바로 시작은 '지금'이 약속 시간인 방을 하나 만들고 곧장 들어간다.
--   상대에게는 알림 한 번('○○ 님이 함뜨 방에서 기다리고 있어요' — 밤에도 보냄, 대표) + 대화방 카드(이 카드 글로는 채팅 알림을 또 보내지 않는다).
--   이미 열려 있는 방이 있으면(예약한 약속이든 바로 시작이든) 새로 만들지 않고 그 방으로 — 여러 번 눌러도 알림·카드가 쌓이지 않는다.
--   하루 30분은 예약과 함께 센다. 바로 시작 방은 '잡아 둔 약속'으로 치지 않는다(예약을 따로 잡을 수 있고, 시간 바꾸기 대상이 아님).

alter table public.knit_dates add column if not exists is_now boolean not null default false;

create or replace function public.knit_date_now(p_room uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_peer uuid; d public.knit_dates; v_nick text; v_cap integer := public._kd_cap();
begin
  if v_me is null or not public.is_active_user() then raise exception 'forbidden' using errcode = '42501'; end if;
  v_peer := public._kd_peer(p_room, v_me);
  if v_peer is null then raise exception 'not_friend' using errcode = '42501'; end if;
  if public._kd_used(v_me, v_peer, public._kd_day(now())) >= v_cap then return jsonb_build_object('ok', false, 'why', 'limit'); end if;
  perform 1 from public.rooms where id = p_room for update;   -- 두 사람이 동시에 눌러도 방은 하나
  select * into d from public.knit_dates
   where room_id = p_room and status = 'set' and now() >= at - interval '5 minutes'
     and (now() <= at + interval '60 minutes' or coalesce(greatest(a_seen, b_seen) > now() - interval '90 seconds', false))
     and public._kd_day(at) = public._kd_day(now())
   order by at desc limit 1;
  if d.id is not null then return jsonb_build_object('ok', true, 'id', d.id, 'made', false); end if;
  insert into public.knit_dates(room_id, a, b, at, pre_min, pre_sent_at, at_sent_at, a_in, is_now)
  values (p_room, v_me, v_peer, now(), null, now(), now(), now(), true) returning * into d;
  perform set_config('knitup.quiet', '1', true);
  insert into public.messages(room_id, sender_id, body, card) values (p_room, v_me, '지금 함뜨 방에 있어요 · 같이 떠요', jsonb_build_object('type', 'kdate', 'id', d.id));
  perform set_config('knitup.quiet', '', true);
  select nickname into v_nick from public.profiles where id = v_me;
  if v_nick is not null then
    insert into public.notifications(recipient_id, actor_id, kind, snippet, link)
    values (v_peer, v_me, 'remind', v_nick || ' 님이 함뜨 방에서 기다리고 있어요', jsonb_build_object('type', 'view', 'view', 'chats', 'room', p_room));
  end if;
  return jsonb_build_object('ok', true, 'id', d.id, 'made', true);
end $$;
revoke all on function public.knit_date_now(uuid) from public, anon;
grant execute on function public.knit_date_now(uuid) to authenticated;

-- 약속 만들기·시간 바꾸기: 바로 시작 방은 '이미 잡아 둔 약속'으로 치지 않는다(나머지는 190 과 같다)
create or replace function public.knit_date_set(p_room uuid, p_at timestamptz, p_pre integer default 15, p_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_peer uuid; d public.knit_dates; v_pre timestamptz;
begin
  if v_me is null or not public.is_active_user() then raise exception 'forbidden' using errcode = '42501'; end if;
  v_peer := public._kd_peer(p_room, v_me);
  if v_peer is null then raise exception 'not_friend' using errcode = '42501'; end if;
  if p_at is null or p_at < now() - interval '1 minute' or p_at > now() + interval '90 days' then raise exception 'bad_time' using errcode = 'P0001'; end if;
  if p_pre is not null and p_pre not in (5, 15, 30, 60, 120) then p_pre := 15; end if;
  v_pre := case when p_pre is null or p_at - make_interval(mins => p_pre) <= now() then now() else null end;   -- 이미 지난 미리 알림은 보내지 않는다
  if p_id is not null then
    update public.knit_dates set at = p_at, pre_min = p_pre, pre_sent_at = v_pre, at_sent_at = null, changed_at = now()
     where id = p_id and room_id = p_room and status = 'set' and not is_now and v_me in (a, b) returning * into d;
    if d.id is null then raise exception 'gone' using errcode = 'P0001'; end if;
    insert into public.messages(room_id, sender_id, body, card) values (p_room, v_me, '온라인 함뜨 약속 시간을 바꿨어요 · ' || public._kd_when(p_at), jsonb_build_object('type', 'kdate', 'id', d.id));
  else
    if exists (select 1 from public.knit_dates where room_id = p_room and status = 'set' and not is_now) then raise exception 'exists' using errcode = 'P0001'; end if;
    insert into public.knit_dates(room_id, a, b, at, pre_min, pre_sent_at) values (p_room, v_me, v_peer, p_at, p_pre, v_pre) returning * into d;
    insert into public.messages(room_id, sender_id, body, card) values (p_room, v_me, '온라인 함뜨 약속 · ' || public._kd_when(p_at), jsonb_build_object('type', 'kdate', 'id', d.id));
  end if;
  return jsonb_build_object('id', d.id, 'at', d.at);
end $$;
revoke all on function public.knit_date_set(uuid, timestamptz, integer, uuid) from public, anon;
grant execute on function public.knit_date_set(uuid, timestamptz, integer, uuid) to authenticated;

-- 대화방을 열 때: + 약속마다 바로 시작인지(now) (나머지는 197 과 같다)
create or replace function public.knit_dates_room(p_room uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_peer uuid; v_cap integer := public._kd_cap();
begin
  if v_me is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if not exists (select 1 from public.room_members where room_id = p_room and profile_id = v_me) then raise exception 'forbidden' using errcode = '42501'; end if;
  v_peer := public._kd_peer(p_room, v_me);
  return jsonb_build_object('can', v_peer is not null, 'peer', v_peer, 'now', now(), 'cap', v_cap,
    'left_today', case when v_peer is null then v_cap else greatest(0, v_cap - public._kd_used(v_me, v_peer, public._kd_day(now()))) end,
    'dates', coalesce((select jsonb_agg(x order by x->>'created_at') from (
      select jsonb_build_object('id', d.id, 'at', d.at, 'pre', d.pre_min, 'status', d.status, 'by', d.a, 'created_at', d.created_at, 'now', d.is_now,
        'mins', (d.together_secs + 30) / 60,
        'left', greatest(0, v_cap - u.used), 'today', public._kd_day(d.at) = public._kd_day(now()),
        'me_was', (case when v_me = d.a then d.a_in else d.b_in end) is not null,
        'peer_in', coalesce((case when v_me = d.a then d.b_seen else d.a_seen end) > now() - interval '90 seconds', false),
        'open', d.status = 'set' and v_peer is not null and u.used < v_cap and now() >= d.at - interval '5 minutes'
                and (now() <= d.at + interval '60 minutes' or coalesce(greatest(d.a_seen, d.b_seen) > now() - interval '90 seconds', false))) as x
      from public.knit_dates d, lateral (select public._kd_used(d.a, d.b, public._kd_day(d.at)) as used) u
      where d.room_id = p_room and v_me in (d.a, d.b) order by d.created_at desc limit 20) q), '[]'::jsonb));
end $$;
revoke all on function public.knit_dates_room(uuid) from public, anon;
grant execute on function public.knit_dates_room(uuid) to authenticated;
