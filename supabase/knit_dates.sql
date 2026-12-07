-- 190. 온라인 함뜨 약속 (2026-12-07 대표 확정 시안 friend_knit_v6 · friend_knit_notice_v1 · friend_knit_report_v1, 마이그레이션 knit_dates)
--   뜨친과의 1:1 대화방에서 날짜·시간을 정하면 그 순간 약속이 된다(상대가 누를 것 없음). 약속 전 미리 알림 + 정각 알림을 두 사람 모두에게.
--   약속 시간 5분 전부터 1시간 뒤까지(상대가 안에 있으면 그 뒤에도) 함뜨 방에 들어갈 수 있다. 영상·소리는 어디에도 저장하지 않는다.
--   표는 함수로만 다룬다(직접 접근 없음).

create table if not exists public.knit_dates (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  a uuid not null references public.profiles(id) on delete cascade,   -- 약속을 만든 사람
  b uuid not null references public.profiles(id) on delete cascade,   -- 상대
  at timestamptz not null,
  pre_min integer check (pre_min in (5, 15, 30, 60, 120)),            -- 미리 알림(없으면 null)
  status text not null default 'set' check (status in ('set', 'cancelled', 'done')),
  pre_sent_at timestamptz, at_sent_at timestamptz,
  a_in timestamptz, b_in timestamptz,       -- 처음 들어온 때
  a_seen timestamptz, b_seen timestamptz,   -- 방 안에 있다는 마지막 신호(1분마다)
  together_secs integer not null default 0, -- 둘이 함께 있던 시간
  created_at timestamptz not null default now(), changed_at timestamptz not null default now()
);
create index if not exists knit_dates_room on public.knit_dates(room_id, created_at desc);
create index if not exists knit_dates_due on public.knit_dates(at) where status = 'set';
alter table public.knit_dates enable row level security;
revoke all on public.knit_dates from anon, authenticated;
grant all on public.knit_dates to service_role;

-- '12월 9일(수) 오후 8:20' (한국 시간)
create or replace function public._kd_when(t timestamptz) returns text language sql stable set search_path = public as $$
  select to_char(k, 'FMMM') || '월 ' || to_char(k, 'FMDD') || '일(' || (array['일','월','화','수','목','금','토'])[extract(dow from k)::int + 1] || ') '
      || case when extract(hour from k) < 12 then '오전' else '오후' end || ' '
      || (case when extract(hour from k)::int % 12 = 0 then 12 else extract(hour from k)::int % 12 end) || ':' || to_char(k, 'MI')
  from (select t at time zone 'Asia/Seoul' as k) s
$$;
revoke all on function public._kd_when(timestamptz) from public, anon, authenticated;

-- 이 대화방의 상대(뜨친과의 1:1 방일 때만). 아니면 null
create or replace function public._kd_peer(p_room uuid, p_me uuid) returns uuid language sql stable security definer set search_path = public as $$
  select m2.profile_id
  from public.rooms r
  join public.room_members m1 on m1.room_id = r.id and m1.profile_id = p_me
  join public.room_members m2 on m2.room_id = r.id and m2.profile_id <> p_me
  where r.id = p_room and r.kind = 'direct'
    and (select count(*) from public.room_members x where x.room_id = r.id) = 2
    and m2.profile_id <> 'e120eb67-b254-4008-92d8-08c95c821e9e'::uuid
    and exists (select 1 from public.friendships f where f.status = 'accepted'
      and ((f.requester_id = p_me and f.addressee_id = m2.profile_id) or (f.requester_id = m2.profile_id and f.addressee_id = p_me)))
    and exists (select 1 from public.profiles p where p.id = m2.profile_id and p.deleted_at is null and p.suspended_at is null)
$$;
revoke all on function public._kd_peer(uuid, uuid) from public, anon, authenticated;

-- 약속 만들기·시간 바꾸기(p_id 를 주면 바꾸기). 만드는 순간 약속이 정해지고, 대화방에 약속 카드가 올라간다(상대에게는 채팅 알림)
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
     where id = p_id and room_id = p_room and status = 'set' and v_me in (a, b) returning * into d;
    if d.id is null then raise exception 'gone' using errcode = 'P0001'; end if;
    insert into public.messages(room_id, sender_id, body, card) values (p_room, v_me, '온라인 함뜨 약속 시간을 바꿨어요 · ' || public._kd_when(p_at), jsonb_build_object('type', 'kdate', 'id', d.id));
  else
    if exists (select 1 from public.knit_dates where room_id = p_room and status = 'set') then raise exception 'exists' using errcode = 'P0001'; end if;
    insert into public.knit_dates(room_id, a, b, at, pre_min, pre_sent_at) values (p_room, v_me, v_peer, p_at, p_pre, v_pre) returning * into d;
    insert into public.messages(room_id, sender_id, body, card) values (p_room, v_me, '온라인 함뜨 약속 · ' || public._kd_when(p_at), jsonb_build_object('type', 'kdate', 'id', d.id));
  end if;
  return jsonb_build_object('id', d.id, 'at', d.at);
end $$;

create or replace function public.knit_date_cancel(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); d public.knit_dates;
begin
  if v_me is null or not public.is_active_user() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.knit_dates set status = 'cancelled', changed_at = now() where id = p_id and status = 'set' and v_me in (a, b) returning * into d;
  if d.id is null then raise exception 'gone' using errcode = '42501'; end if;
  if exists (select 1 from public.room_members where room_id = d.room_id and profile_id = v_me) then
    insert into public.messages(room_id, sender_id, body, card) values (d.room_id, v_me, '온라인 함뜨 약속을 취소했어요', jsonb_build_object('type', 'kdate', 'id', d.id, 'ev', 'cancel'));
  end if;
end $$;

-- 함뜨 방에 들어갈 때 한 번, 안에 있는 동안 1분마다. ok=false 면 들어갈 수 없다(why: early·late·cancelled·done)
create or replace function public.knit_date_beat(p_id uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); d public.knit_dates; v_mine timestamptz; v_peer timestamptz; v_in boolean; v_pin boolean; v_add integer := 0;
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
  if v_me = d.a then update public.knit_dates set a_seen = now(), a_in = coalesce(a_in, now()), together_secs = together_secs + v_add where id = p_id;
  else update public.knit_dates set b_seen = now(), b_in = coalesce(b_in, now()) where id = p_id; end if;
  return jsonb_build_object('ok', true, 'peer_in', coalesce(v_pin, false), 'secs', d.together_secs + v_add);
end $$;

create or replace function public.knit_date_leave(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid();
begin
  if v_me is null then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.knit_dates set a_seen = now() - interval '91 seconds' where id = p_id and a = v_me and a_seen is not null;
  update public.knit_dates set b_seen = now() - interval '91 seconds' where id = p_id and b = v_me and b_seen is not null;
end $$;

-- 대화방을 열 때: [약속잡기]를 보일지(can) + 이 방의 약속들(카드에 그릴 상태)
create or replace function public.knit_dates_room(p_room uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_peer uuid;
begin
  if v_me is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if not exists (select 1 from public.room_members where room_id = p_room and profile_id = v_me) then raise exception 'forbidden' using errcode = '42501'; end if;
  v_peer := public._kd_peer(p_room, v_me);
  return jsonb_build_object('can', v_peer is not null, 'peer', v_peer, 'now', now(),
    'dates', coalesce((select jsonb_agg(x order by x->>'created_at') from (
      select jsonb_build_object('id', d.id, 'at', d.at, 'pre', d.pre_min, 'status', d.status, 'by', d.a, 'created_at', d.created_at,
        'mins', (d.together_secs + 30) / 60,
        'me_was', (case when v_me = d.a then d.a_in else d.b_in end) is not null,
        'peer_in', coalesce((case when v_me = d.a then d.b_seen else d.a_seen end) > now() - interval '90 seconds', false),
        'open', d.status = 'set' and v_peer is not null and now() >= d.at - interval '5 minutes'
                and (now() <= d.at + interval '60 minutes' or coalesce(greatest(d.a_seen, d.b_seen) > now() - interval '90 seconds', false))) as x
      from public.knit_dates d where d.room_id = p_room and v_me in (d.a, d.b) order by d.created_at desc limit 20) q), '[]'::jsonb));
end $$;

-- 1분마다: 미리 알림 · 정각 알림 · 끝난 약속 닫기
create or replace function public.knit_date_tick() returns void language plpgsql security definer set search_path = public as $$
declare d public.knit_dates; na text; nb text; ok boolean; v_lbl text; v_link jsonb;
begin
  for d in select * from public.knit_dates where status = 'set' and (
      (pre_sent_at is null and pre_min is not null and at - make_interval(mins => pre_min) <= now())
      or (at_sent_at is null and at <= now())) for update skip locked loop
    select nickname into na from public.profiles where id = d.a and deleted_at is null and suspended_at is null;
    select nickname into nb from public.profiles where id = d.b and deleted_at is null and suspended_at is null;
    ok := na is not null and nb is not null and exists (select 1 from public.friendships f where f.status = 'accepted'
      and ((f.requester_id = d.a and f.addressee_id = d.b) or (f.requester_id = d.b and f.addressee_id = d.a)));
    if not ok then update public.knit_dates set status = 'cancelled', changed_at = now() where id = d.id; continue; end if;
    v_link := jsonb_build_object('type', 'view', 'view', 'chats', 'room', d.room_id);   -- 옛 앱은 채팅 목록까지, 새 앱은 그 대화방으로
    if d.at <= now() then
      update public.knit_dates set at_sent_at = now(), pre_sent_at = coalesce(pre_sent_at, now()) where id = d.id;
      if d.at > now() - interval '15 minutes' then
        insert into public.notifications(recipient_id, actor_id, kind, snippet, link) values
          (d.a, d.b, 'remind', nb || ' 님과 온라인 함뜨 시간이에요', v_link), (d.b, d.a, 'remind', na || ' 님과 온라인 함뜨 시간이에요', v_link);
      end if;
    else
      update public.knit_dates set pre_sent_at = now() where id = d.id;
      v_lbl := case d.pre_min when 60 then '1시간' when 120 then '2시간' else d.pre_min || '분' end;
      insert into public.notifications(recipient_id, actor_id, kind, snippet, link) values
        (d.a, d.b, 'remind', v_lbl || ' 뒤 ' || nb || ' 님과 온라인 함뜨가 있어요', v_link), (d.b, d.a, 'remind', v_lbl || ' 뒤 ' || na || ' 님과 온라인 함뜨가 있어요', v_link);
    end if;
  end loop;
  -- 끝: 함께 뜬 뒤 두 사람 모두 나가고 5분, 또는 약속 시간에서 1시간이 지나고 아무도 없을 때
  update public.knit_dates set status = 'done', changed_at = now()
   where status = 'set' and at < now()
     and coalesce(greatest(a_seen, b_seen), '-infinity') < now() - interval '6 minutes 30 seconds'
     and (together_secs > 0 or at < now() - interval '60 minutes');
end $$;

revoke all on function public.knit_date_set(uuid, timestamptz, integer, uuid) from public, anon;
revoke all on function public.knit_date_cancel(uuid) from public, anon;
revoke all on function public.knit_date_beat(uuid) from public, anon;
revoke all on function public.knit_date_leave(uuid) from public, anon;
revoke all on function public.knit_dates_room(uuid) from public, anon;
revoke all on function public.knit_date_tick() from public, anon, authenticated;
grant execute on function public.knit_date_set(uuid, timestamptz, integer, uuid) to authenticated;
grant execute on function public.knit_date_cancel(uuid) to authenticated;
grant execute on function public.knit_date_beat(uuid) to authenticated;
grant execute on function public.knit_date_leave(uuid) to authenticated;
grant execute on function public.knit_dates_room(uuid) to authenticated;

select cron.unschedule('knit-date-tick') where exists (select 1 from cron.job where jobname = 'knit-date-tick');
select cron.schedule('knit-date-tick', '* * * * *', $c$select public.knit_date_tick() where exists (select 1 from public.knit_dates where status = 'set' and at < now() + interval '2 hours 2 minutes')$c$);
