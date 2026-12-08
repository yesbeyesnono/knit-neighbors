-- 194. 온라인 함뜨 — 먼저 들어와 기다릴 때 상대에게 알림 한 번 (2026-12-08 대표 확정 시안 friend_knit_miss_v1, 마이그레이션 knit_dates_wait)
--   knit_date_beat: 내가 이 약속의 방에 처음 들어온 순간, 상대가 방 안에 없으면 상대에게 '○○ 님이 함뜨 방에서 기다리고 있어요'(누르면 그 대화방).
--   약속마다 한 사람에 한 번(처음 들어올 때만). 두 사람이 거의 같이 들어오면(상대가 이미 안에 있으면) 보내지 않는다. 나머지는 190 과 같다.

create or replace function public.knit_date_beat(p_id uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); d public.knit_dates; v_mine timestamptz; v_peer timestamptz; v_in boolean; v_pin boolean; v_add integer := 0; v_first boolean; v_nick text;
begin
  if v_me is null or not public.is_active_user() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into d from public.knit_dates where id = p_id for update;
  if d.id is null or v_me not in (d.a, d.b) then raise exception 'forbidden' using errcode = '42501'; end if;
  if d.status <> 'set' then return jsonb_build_object('ok', false, 'why', d.status); end if;
  if public._kd_peer(d.room_id, v_me) is null then raise exception 'not_friend' using errcode = '42501'; end if;   -- 차단·뜨친 끊김·정지
  v_mine := case when v_me = d.a then d.a_seen else d.b_seen end; v_peer := case when v_me = d.a then d.b_seen else d.a_seen end;
  v_in := v_mine > now() - interval '90 seconds'; v_pin := v_peer > now() - interval '90 seconds';
  if now() < d.at - interval '5 minutes' then return jsonb_build_object('ok', false, 'why', 'early'); end if;
  if now() > d.at + interval '60 minutes' and not coalesce(v_pin, false) and not coalesce(v_in, false) then return jsonb_build_object('ok', false, 'why', 'late'); end if;
  if v_me = d.a and coalesce(v_in, false) and coalesce(v_pin, false) then v_add := least(90, extract(epoch from now() - v_mine)::int); end if;   -- 함께 있던 시간은 한쪽 신호로만 센다
  v_first := (case when v_me = d.a then d.a_in else d.b_in end) is null;
  if v_me = d.a then update public.knit_dates set a_seen = now(), a_in = coalesce(a_in, now()), together_secs = together_secs + v_add where id = p_id;
  else update public.knit_dates set b_seen = now(), b_in = coalesce(b_in, now()) where id = p_id; end if;
  if v_first and not coalesce(v_pin, false) then   -- 먼저 들어와 기다리는 중: 아직 안 온 상대에게 한 번
    select nickname into v_nick from public.profiles where id = v_me;
    if v_nick is not null then
      insert into public.notifications(recipient_id, actor_id, kind, snippet, link)
      values (case when v_me = d.a then d.b else d.a end, v_me, 'remind', v_nick || ' 님이 함뜨 방에서 기다리고 있어요',
              jsonb_build_object('type', 'view', 'view', 'chats', 'room', d.room_id));
    end if;
  end if;
  return jsonb_build_object('ok', true, 'peer_in', coalesce(v_pin, false), 'secs', d.together_secs + v_add);
end $$;
revoke all on function public.knit_date_beat(uuid) from public, anon;
grant execute on function public.knit_date_beat(uuid) to authenticated;
