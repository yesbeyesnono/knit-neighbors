-- 197. 온라인 함뜨 — 무료 버전: 같은 뜨친과는 하루 30분 (2026-12-08 대표 확정 시안 friend_knit_limit_v1, 마이그레이션 knit_dates_limit)
--   같은 두 사람이 그날(약속 시간의 한국 날짜) 함께 있던 시간의 합이 30분이 되면 방이 닫힌다. 나갔다 들어와도 이어서 센다.
--   다른 뜨친과는 따로 30분, 다음 날 다시 30분. 혼자 기다린 시간은 세지 않는다. 남은 시간은 서버가 센다(값이 곧 권리).
--   30분을 넘기는 것은 나중에 유료 — 그때 _kd_cap() 을 사람·약속별로 바꾼다.

create or replace function public._kd_cap() returns integer language sql immutable as $$ select 1800 $$;
revoke all on function public._kd_cap() from public, anon, authenticated;

create or replace function public._kd_day(t timestamptz) returns date language sql immutable as $$ select (t at time zone 'Asia/Seoul')::date $$;
revoke all on function public._kd_day(timestamptz) from public, anon, authenticated;

-- 두 사람이 그날 함께 뜬 시간(초)
create or replace function public._kd_used(p_a uuid, p_b uuid, p_day date) returns integer language sql stable security definer set search_path = public as $$
  select coalesce(sum(together_secs), 0)::int from public.knit_dates
   where least(a, b) = least(p_a, p_b) and greatest(a, b) = greatest(p_a, p_b) and public._kd_day(at) = p_day
$$;
revoke all on function public._kd_used(uuid, uuid, date) from public, anon, authenticated;

-- 들어갈 때 한 번, 안에 있는 동안 1분마다. ok=false 면 들어갈 수 없다(why: early·late·cancelled·done·limit). left = 오늘 남은 초
create or replace function public.knit_date_beat(p_id uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); d public.knit_dates; v_mine timestamptz; v_peer timestamptz; v_in boolean; v_pin boolean; v_add integer := 0; v_first boolean; v_nick text;
  v_cap integer := public._kd_cap(); v_used integer; v_live integer := 0;
begin
  if v_me is null or not public.is_active_user() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into d from public.knit_dates where id = p_id for update;
  if d.id is null or v_me not in (d.a, d.b) then raise exception 'forbidden' using errcode = '42501'; end if;
  v_used := public._kd_used(d.a, d.b, public._kd_day(d.at));
  if d.status <> 'set' then return jsonb_build_object('ok', false, 'why', d.status, 'limit', v_used >= v_cap); end if;
  if public._kd_peer(d.room_id, v_me) is null then raise exception 'not_friend' using errcode = '42501'; end if;   -- 차단·뜨친 끊김·정지
  v_mine := case when v_me = d.a then d.a_seen else d.b_seen end; v_peer := case when v_me = d.a then d.b_seen else d.a_seen end;
  v_in := coalesce(v_mine > now() - interval '90 seconds', false); v_pin := coalesce(v_peer > now() - interval '90 seconds', false);
  if now() < d.at - interval '5 minutes' then return jsonb_build_object('ok', false, 'why', 'early'); end if;
  if now() > d.at + interval '60 minutes' and not v_pin and not v_in then return jsonb_build_object('ok', false, 'why', 'late'); end if;
  if v_used >= v_cap then   -- 오늘 몫을 이미 다 씀
    update public.knit_dates set status = 'done', changed_at = now() where id = p_id and together_secs > 0;
    return jsonb_build_object('ok', false, 'why', 'limit', 'limit', true);
  end if;
  -- 함께 있던 시간은 만든 사람(a)의 신호로만 더한다. 상대(b)의 신호는 '지금까지'를 어림해 30분이 찼는지만 본다
  if v_in and v_pin then v_live := greatest(0, least(90, extract(epoch from now() - d.a_seen)::int)); end if;
  if v_used + v_live >= v_cap then   -- 30분이 참: 남은 만큼만 더하고 닫는다(누구의 신호든)
    update public.knit_dates set together_secs = together_secs + (v_cap - v_used), a_seen = now(), b_seen = now(), status = 'done', changed_at = now() where id = p_id;
    return jsonb_build_object('ok', false, 'why', 'limit', 'limit', true);
  end if;
  if v_me = d.a then v_add := v_live; end if;
  v_first := (case when v_me = d.a then d.a_in else d.b_in end) is null;
  if v_me = d.a then update public.knit_dates set a_seen = now(), a_in = coalesce(a_in, now()), together_secs = together_secs + v_add where id = p_id;
  else update public.knit_dates set b_seen = now(), b_in = coalesce(b_in, now()) where id = p_id; end if;
  if v_first and not v_pin then   -- 먼저 들어와 기다리는 중: 아직 안 온 상대에게 한 번(schema 194)
    select nickname into v_nick from public.profiles where id = v_me;
    if v_nick is not null then
      insert into public.notifications(recipient_id, actor_id, kind, snippet, link)
      values (case when v_me = d.a then d.b else d.a end, v_me, 'remind', v_nick || ' 님이 함뜨 방에서 기다리고 있어요',
              jsonb_build_object('type', 'view', 'view', 'chats', 'room', d.room_id));
    end if;
  end if;
  return jsonb_build_object('ok', true, 'peer_in', v_pin, 'secs', d.together_secs + v_add, 'left', v_cap - v_used - v_live, 'cap', v_cap);
end $$;
revoke all on function public.knit_date_beat(uuid) from public, anon;
grant execute on function public.knit_date_beat(uuid) to authenticated;

-- 대화방을 열 때: + 약속마다 그날 남은 초(left)·오늘 약속인지(today), 방 전체로 오늘 남은 초(left_today)
create or replace function public.knit_dates_room(p_room uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_peer uuid; v_cap integer := public._kd_cap();
begin
  if v_me is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if not exists (select 1 from public.room_members where room_id = p_room and profile_id = v_me) then raise exception 'forbidden' using errcode = '42501'; end if;
  v_peer := public._kd_peer(p_room, v_me);
  return jsonb_build_object('can', v_peer is not null, 'peer', v_peer, 'now', now(), 'cap', v_cap,
    'left_today', case when v_peer is null then v_cap else greatest(0, v_cap - public._kd_used(v_me, v_peer, public._kd_day(now()))) end,
    'dates', coalesce((select jsonb_agg(x order by x->>'created_at') from (
      select jsonb_build_object('id', d.id, 'at', d.at, 'pre', d.pre_min, 'status', d.status, 'by', d.a, 'created_at', d.created_at,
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

-- 채팅 목록의 표시: 오늘 몫을 다 쓴 약속은 '함뜨 지금'으로 보이지 않게
create or replace function public.knit_dates_mine() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := auth.uid();
begin
  if v_me is null then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object('now', now(), 'dates', coalesce((
    select jsonb_agg(jsonb_build_object('id', d.id, 'room', d.room_id, 'at', d.at,
      'open', now() >= d.at - interval '5 minutes' and public._kd_used(d.a, d.b, public._kd_day(d.at)) < public._kd_cap()) order by d.at)
    from public.knit_dates d
    where v_me in (d.a, d.b) and d.status = 'set'
      and (d.at > now() - interval '60 minutes' or coalesce(greatest(d.a_seen, d.b_seen) > now() - interval '90 seconds', false))
      and public._kd_peer(d.room_id, v_me) is not null), '[]'::jsonb));
end $$;
revoke all on function public.knit_dates_mine() from public, anon;
grant execute on function public.knit_dates_mine() to authenticated;
