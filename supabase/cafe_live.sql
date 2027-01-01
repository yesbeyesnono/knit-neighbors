-- schema 262 (2027-01-01) knitup cafe — 회원끼리 카페에서 실제로 만나 글로 이야기하고, 그 대화가 채팅에 남는다
-- ★ 2027-01-01 15:50 운영 서버에 적용함(대표 승인, 마이그레이션 s262_cafe_live). 되돌리기: cafe_live_rollback.sql · 시험: tests/cafe_live_test.sql
--  · 새 표 넷(cafe_here · cafe_says · cafe_pairs · cafe_rooms)과 cafe_photos, 새 함수 cafe_*, 실시간 채널 규칙 둘, 사진 읽기 규칙 하나, 크론 하나.
--    있던 표의 칸 · 함수 · 트리거 · 규칙은 하나도 고치지 않는다(추가만). 뜨친 · 대화방 · 메시지는 있던 표에 보통 줄로 들어가 깔린 앱에서도 그대로 보인다.
--  · 처음에는 내부 테스터(콘솔 관리자 · town_testers · 심사용 테스트 계정)에게만 열린다. app_config.cafe_open = {"at":"…"} 이 지나면 모두, {"off":true} 면 모두 닫힘.
--  대표가 정한 것(2026-12-31): 글과 사진만 · 앉아서 한 말은 같은 자리에만, 서서 한 말은 카페 모두에게 · 처음 보는 사람과 앉아 이야기하면 뜨친 · 대화는 채팅에 · 일어날 때 [빼기]
--  제안(확정 전): 서로 한 번 이상 말했을 때 · 둘이면 1:1 방, 셋부터 단체방 · 서서 한 말은 표에 적지 않음 · 한 번 뺀 사이는 카페에서 저절로 다시 맺지 않음
begin;
set local lock_timeout = '3s';

-- ───────── 표 (앱은 읽지도 쓰지도 못하고 아래 함수로만)
create table public.cafe_here (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  shard int not null default 1, is_test boolean not null default false,
  k text not null,                                   -- 이번 방문에만 쓰는 표(회원 번호를 이웃에게 보내지 않으려고)
  entered_at timestamptz not null default now(), seen_at timestamptz not null default now(),
  seat text check (seat ~ '^t[0-7]:[0-5]$'), seat_at timestamptz,
  say_t timestamptz, say_n int not null default 0);
create unique index cafe_here_seat on public.cafe_here (shard, is_test, seat) where seat is not null;
create index cafe_here_room on public.cafe_here (is_test, shard, seen_at);

create table public.cafe_says (                      -- 앉아서 한 말만. 하루 뒤 지운다(채팅에 남은 것은 messages 에)
  id bigint generated always as identity primary key,
  tkey text not null, sender_id uuid not null references public.profiles(id) on delete cascade,
  body text, photo text, aud uuid[] not null default '{}',   -- 그때 같은 자리에 있던 분들
  said_at timestamptz not null default clock_timestamp(),
  room_id uuid references public.rooms(id) on delete set null, psize int not null default 0);  -- 어느 대화방에 · 몇 명의 방에 옮겼나
create index cafe_says_t on public.cafe_says (tkey, said_at);

create table public.cafe_pairs (                     -- 카페가 맺어 준 뜨친. 뺀 기록이 남아 저절로 다시 맺지 않는다
  id uuid primary key default gen_random_uuid(),
  a uuid not null references public.profiles(id) on delete cascade, b uuid not null references public.profiles(id) on delete cascade,
  made_at timestamptz not null default clock_timestamp(), undone_at timestamptz, undone_by uuid,
  seen_a boolean not null default false, seen_b boolean not null default false,
  check (a < b), unique (a, b));
create index cafe_pairs_b on public.cafe_pairs (b);

create table public.cafe_rooms (                     -- 셋 이상이 함께한 단체방: 같은 사람들이면 다음에도 같은 방
  mkey text primary key, room_id uuid not null references public.rooms(id) on delete cascade);

create table public.cafe_photos (                    -- 누가 볼 수 있는 사진인지(보관함 chat-photos 의 경로)
  path text primary key, owner_id uuid not null references public.profiles(id) on delete cascade,
  aud uuid[] not null default '{}', rooms uuid[] not null default '{}', made_at timestamptz not null default now());

alter table public.cafe_here enable row level security;   alter table public.cafe_says enable row level security;
alter table public.cafe_pairs enable row level security;  alter table public.cafe_rooms enable row level security;
alter table public.cafe_photos enable row level security;
revoke all on public.cafe_here, public.cafe_says, public.cafe_pairs, public.cafe_rooms, public.cafe_photos from public, anon, authenticated;
grant all on public.cafe_here, public.cafe_says, public.cafe_pairs, public.cafe_rooms, public.cafe_photos to service_role;

-- ───────── 안쪽 도우미
create function public._cafe_open(p uuid) returns boolean language plpgsql stable security definer set search_path = public as $$
declare c jsonb; t timestamptz;
begin
  if p is null or not exists (select 1 from profiles where id = p and suspended_at is null and deleted_at is null and nickname is not null) then return false; end if;
  select value into c from app_config where key = 'cafe_open';
  if coalesce(c->>'off', '') = 'true' then return false; end if;
  begin t := (c->>'at')::timestamptz; exception when others then t := null; end;
  return coalesce(now() >= t, false) or exists (select 1 from admins where profile_id = p) or exists (select 1 from town_testers where profile_id = p)
      or exists (select 1 from profiles where id = p and is_test);
end $$;

-- 차단은 friendships 의 blocked 한 줄(어느 쪽이 했든 서로). 관리자 · 크론에서도 쓰므로 is_blocked(본인만) 대신 따로 둔다
create function public._cafe_blocked(x uuid, y uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from friendships where status = 'blocked' and ((requester_id = x and addressee_id = y) or (requester_id = y and addressee_id = x))) $$;

create function public._cafe_send(p_to uuid, p jsonb) returns void language sql security definer set search_path = public as $$
  select realtime.send(p, 'm', 'cafe-u:' || p_to, true) $$;

create function public._cafe_label(p_seat text) returns text language sql immutable set search_path = public as $$
  select (array['긴 탁자','4인 자리','4인 자리','2인 자리','2인 자리','창가 소파','창가 소파','창가 소파'])[substr(p_seat, 2, 1)::int + 1] $$;

-- 지금 카페에 있는 이웃(나와 차단한 사이는 빠진다)
create function public._cafe_who(me uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('k', h.k, 'n', p.nickname, 'seat', h.seat,
           'f', exists (select 1 from friendships f where f.status = 'accepted' and ((f.requester_id = me and f.addressee_id = h.profile_id) or (f.addressee_id = me and f.requester_id = h.profile_id)))) order by h.entered_at), '[]'::jsonb)
    from cafe_here r join cafe_here h on h.shard = r.shard and h.is_test = r.is_test and h.profile_id <> me and h.seen_at > now() - interval '60 seconds'
    join profiles p on p.id = h.profile_id and p.suspended_at is null and p.deleted_at is null
   where r.profile_id = me and not _cafe_blocked(me, h.profile_id) $$;

-- 아직 안 본 '새 뜨친' 안내
create function public._cafe_fresh(me uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'n', p.nickname) order by c.made_at), '[]'::jsonb)
    from cafe_pairs c join profiles p on p.id = case when c.a = me then c.b else c.a end and p.deleted_at is null
   where ((c.a = me and not c.seen_a) or (c.b = me and not c.seen_b)) and c.undone_at is null and c.made_at > now() - interval '24 hours' $$;

-- 카페에서 이야기한 두 사람을 뜨친으로. 지금 뜨친이면 true
create function public._cafe_befriend(me uuid, o uuid) returns boolean language plpgsql security definer set search_path = public as $$
declare st text; pid uuid; r uuid := me; x uuid := o;
begin
  if exists (select 1 from friendships where status = 'accepted' and ((requester_id = me and addressee_id = o) or (requester_id = o and addressee_id = me))) then return true; end if;
  if _cafe_blocked(me, o) or exists (select 1 from cafe_pairs where a = least(me, o) and b = greatest(me, o)) then return false; end if;   -- 전에 뺐거나, 맺은 뒤 끊은 사이
  select status::text into st from friendships where (requester_id = me and addressee_id = o) or (requester_id = o and addressee_id = me) order by (status = 'declined') desc limit 1;
  if st = 'declined' then return false; end if;                                          -- 거절한 적이 있으면 저절로 맺지 않는다
  begin
    if st = 'pending' then
      update friendships set status = 'accepted' where status = 'pending' and ((requester_id = me and addressee_id = o) or (requester_id = o and addressee_id = me));
    else
      -- 하루 신청 10건 제한(guard_friend_request)은 보낸 쪽 이름으로 세므로, 오늘 적게 보낸 분의 이름으로 적는다
      if (select count(*) from friendships where requester_id = o and created_at > now() - interval '1 day') < (select count(*) from friendships where requester_id = me and created_at > now() - interval '1 day') then r := o; x := me; end if;
      insert into friendships(requester_id, addressee_id, status, responded_at) values (r, x, 'accepted', now());
    end if;
  exception when raise_exception then return false;                                      -- 두 분 다 오늘 한도를 채웠으면 맺지 않고 이야기만 이어 간다
  end;
  insert into cafe_pairs(a, b) values (least(me, o), greatest(me, o)) returning id into pid;
  perform _cafe_send(me, jsonb_build_object('t', 'friend', 'id', pid, 'n', (select nickname from profiles where id = o)));
  perform _cafe_send(o,  jsonb_build_object('t', 'friend', 'id', pid, 'n', (select nickname from profiles where id = me)));
  return true;
end $$;

-- 이 사람들의 대화방: 둘이면 1:1, 셋부터 단체방
create function public._cafe_room(s uuid[], p_label text, p_from timestamptz) returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid; mk text; me uuid := s[1];
begin
  if cardinality(s) = 2 then
    select r.id into v from rooms r join room_members x on x.room_id = r.id and x.profile_id = s[1] join room_members y on y.room_id = r.id and y.profile_id = s[2]
     where r.kind = 'direct' and not coalesce(r.inquiry, false) order by r.created_at limit 1;
    if v is null then
      insert into rooms(kind, created_by) values ('direct', me) returning id into v;
      insert into room_members(room_id, profile_id, joined_at) select v, u, p_from from unnest(s) u;
    end if;                                                                                 -- 전에 나갔거나 보관한 1:1 방은 그대로 둔다: 새 말이 오면 앱이 그 뒤의 말부터 다시 보여 준다
    return v;
  end if;
  select string_agg(u::text, ',' order by u) into mk from unnest(s) u;
  select c.room_id into v from cafe_rooms c where c.mkey = mk
     and (select count(*) from room_members m where m.room_id = c.room_id and m.left_at is null) = cardinality(s)      -- 누가 나갔거나 더 초대된 방은 다시 쓰지 않는다
     and not exists (select 1 from unnest(s) u where not exists (select 1 from room_members m where m.room_id = c.room_id and m.profile_id = u and m.left_at is null));
  if v is null then
    insert into rooms(kind, title, created_by) values ('group', 'knitup cafe · ' || p_label, me) returning id into v;
    insert into room_members(room_id, profile_id, joined_at) select v, u, p_from from unnest(s) u;
    insert into cafe_rooms(mkey, room_id) values (mk, v) on conflict (mkey) do update set room_id = excluded.room_id;
  end if;
  return v;
end $$;

-- ───────── 앱이 부르는 함수
create function public.cafe_enter() returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); tst boolean; s int; key text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 10); cap constant int := 30;
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  if not _cafe_open(me) then return jsonb_build_object('open', false); end if;
  select coalesce(is_test, false) into tst from profiles where id = me;
  perform pg_advisory_xact_lock(hashtext('cafe:' || tst));
  delete from cafe_here where seen_at < now() - interval '60 seconds' and profile_id <> me;
  select shard into s from cafe_here where profile_id = me and is_test = tst and seen_at > now() - interval '10 minutes';
  if s is not null and (select count(*) from cafe_here where is_test = tst and shard = s and profile_id <> me) >= cap then s := null; end if;
  if s is null then                                                                       -- 뜨친이 있는 곳 → 사람이 많은 곳 → 비어 있는 번호
    select h.shard into s from cafe_here h where h.is_test = tst and h.profile_id <> me group by h.shard having count(*) < cap
     order by count(*) filter (where exists (select 1 from friendships f where f.status = 'accepted' and ((f.requester_id = me and f.addressee_id = h.profile_id) or (f.addressee_id = me and f.requester_id = h.profile_id)))) desc, count(*) desc, h.shard limit 1;
  end if;
  if s is null then select min(n) into s from generate_series(1, 999) n where not exists (select 1 from cafe_here h where h.is_test = tst and h.shard = n and h.profile_id <> me); end if;
  insert into cafe_here(profile_id, shard, is_test, k) values (me, coalesce(s, 1), tst, key)
    on conflict (profile_id) do update set shard = excluded.shard, is_test = excluded.is_test, k = excluded.k, entered_at = now(), seen_at = now(), seat = null, seat_at = null;
  return jsonb_build_object('open', true, 'k', key, 'u', 'cafe-u:' || me, 'room', 'cafe:' || case when tst then 't' else 'r' end || ':' || coalesce(s, 1), 'who', _cafe_who(me), 'fresh', _cafe_fresh(me));
end $$;

create function public.cafe_beat() returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); h cafe_here;
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  if not _cafe_open(me) then delete from cafe_here where profile_id = me; return jsonb_build_object('open', false); end if;
  update cafe_here set seen_at = now() where profile_id = me and seen_at > now() - interval '60 seconds' returning * into h;
  if h.profile_id is null then return jsonb_build_object('gone', true); end if;            -- 오래 끊겼으면 앱이 다시 들어온다
  return jsonb_build_object('k', h.k, 'seat', h.seat, 'who', _cafe_who(me));
end $$;

create function public.cafe_leave() returns void language sql security definer set search_path = public as $$ delete from cafe_here where profile_id = auth.uid() $$;

-- 앉기(자리 이름) · 일어나기(null). 일어나면 이번에 생긴 뜨친과 대화방을 돌려준다
create function public.cafe_sit(p_seat text) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); h cafe_here; since timestamptz; tab text; n int; out jsonb;
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  select * into h from cafe_here where profile_id = me and seen_at > now() - interval '60 seconds';
  if h.profile_id is null or not _cafe_open(me) then raise exception '카페에 다시 들어와 주세요' using errcode = 'P0001'; end if;
  if p_seat is null then
    since := h.seat_at;
    update cafe_here set seat = null, seat_at = null, seen_at = now() where profile_id = me;
    out := jsonb_build_object('fresh', _cafe_fresh(me), 'rooms', coalesce((select jsonb_agg(distinct s.room_id) from cafe_says s join room_members m on m.room_id = s.room_id and m.profile_id = me and m.left_at is null
             where s.said_at >= since and s.room_id is not null and (s.sender_id = me or me = any(s.aud))), '[]'::jsonb));
    update cafe_pairs set seen_a = seen_a or a = me, seen_b = seen_b or b = me where me in (a, b) and made_at > now() - interval '24 hours';
    return out;
  end if;
  if p_seat !~ '^t[0-7]:[0-5]$' then raise exception 'seat' using errcode = 'P0001'; end if;
  tab := substr(p_seat, 2, 1); n := (array[6,4,4,2,2,2,2,2])[tab::int + 1];
  if substr(p_seat, 4, 1)::int >= n then raise exception 'seat' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('cafe:' || h.is_test));
  update cafe_here set seat = null, seat_at = null where seat is not null and seen_at < now() - interval '60 seconds';
  if exists (select 1 from cafe_here o where o.is_test = h.is_test and o.shard = h.shard and o.profile_id <> me and o.seat like 't' || tab || ':%' and (o.seat = p_seat or _cafe_blocked(me, o.profile_id))) then
    raise exception '이 자리에는 지금 앉을 수 없어요. 다른 자리를 골라 주세요' using errcode = 'P0001';   -- 앉아 있거나, 차단한 사이가 있는 자리(까닭은 알리지 않는다)
  end if;
  update cafe_here set seat = p_seat, seat_at = clock_timestamp(), seen_at = now() where profile_id = me;
  return jsonb_build_object('who', _cafe_who(me), 'label', _cafe_label(p_seat));
end $$;

-- 말하기. 앉아 있으면 같은 자리 분에게만, 서 있으면 카페 안 모두에게. 상대마다 잠긴 길(cafe-u:<회원>)로 서버가 보낸다
create function public.cafe_say(p_body text, p_photo text default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); h cafe_here; v_body text := nullif(btrim(coalesce(p_body, '')), ''); aud uuid[]; u uuid; msg jsonb; tk text; lid bigint; s uuid[]; since timestamptz; v_room uuid; lb text; l cafe_says; until timestamptz; first_at timestamptz; made int := 0;
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  if v_body is null and p_photo is null then raise exception 'empty' using errcode = 'P0001'; end if;
  if char_length(v_body) > 200 then raise exception '한 번에 200자까지 쓸 수 있어요' using errcode = 'P0001'; end if;
  if contains_banned(v_body) then raise exception '커뮤니티 가이드라인에 맞지 않는 표현이 있어요' using errcode = 'P0001'; end if;
  select chat_restricted_until into until from profiles where id = me;
  if until > now() then raise exception '채팅이 %까지 잠시 제한됐어요. 궁금한 점은 설정 › 지기에게 말하기로 알려 주세요', to_char(until at time zone 'Asia/Seoul', 'FMMM"월" FMDD"일"') using errcode = 'P0001'; end if;
  if p_photo is not null and (p_photo !~ ('^' || me || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9]{1,16}\.jpg$') or not exists (select 1 from storage.objects where bucket_id = 'chat-photos' and name = p_photo)) then
    raise exception '사진을 보내지 못했어요' using errcode = 'P0001';
  end if;
  update cafe_here set seen_at = now(), say_n = case when say_t > now() - interval '1 minute' then say_n + 1 else 1 end, say_t = case when say_t > now() - interval '1 minute' then say_t else now() end
   where profile_id = me and seen_at > now() - interval '60 seconds' returning * into h;
  if h.profile_id is null or not _cafe_open(me) then raise exception '카페에 다시 들어와 주세요' using errcode = 'P0001'; end if;
  if h.say_n > 30 then raise exception '조금만 천천히 이야기해 주세요' using errcode = 'P0001'; end if;
  if h.seat is not null then
    tk := h.is_test || ':' || h.shard || ':' || substr(h.seat, 2, 1); lb := _cafe_label(h.seat);
    perform pg_advisory_xact_lock(hashtext('cafe-t:' || tk));
  end if;
  select coalesce(array_agg(o.profile_id), '{}') into aud from cafe_here o join profiles p on p.id = o.profile_id and p.suspended_at is null and p.deleted_at is null
   where o.profile_id <> me and o.is_test = h.is_test and o.shard = h.shard and o.seen_at > now() - interval '60 seconds'
     and (h.seat is null or substr(o.seat, 1, 2) = substr(h.seat, 1, 2)) and not _cafe_blocked(me, o.profile_id);
  if p_photo is not null then
    insert into cafe_photos(path, owner_id, aud) values (p_photo, me, aud) on conflict (path) do update set aud = (select array(select distinct x from unnest(cafe_photos.aud || excluded.aud) x)) where cafe_photos.owner_id = me;
  end if;
  msg := jsonb_build_object('t', 'say', 'k', h.k, 'n', (select nickname from profiles where id = me), 'b', v_body, 'p', p_photo, 's', h.seat is not null);
  foreach u in array aud loop perform _cafe_send(u, msg); end loop;
  if h.seat is null then return jsonb_build_object('n', cardinality(aud)); end if;          -- 서서 한 말은 표에 적지 않는다

  insert into cafe_says(tkey, sender_id, body, photo, aud) values (tk, me, v_body, p_photo, aud) returning id into lid;
  -- 이 자리에서 나와 서로 말을 주고받은 분 가운데, 모두가 서로 뜨친인 사람들(s)끼리의 대화방에 남긴다
  s := array[me];
  for u, since in select o.profile_id, greatest(o.seat_at, h.seat_at) from cafe_here o where o.profile_id = any(aud) order by o.seat_at loop
    continue when not exists (select 1 from cafe_says x where x.tkey = tk and x.sender_id = u and me = any(x.aud) and x.said_at >= since);
    continue when not _cafe_befriend(me, u);
    continue when exists (select 1 from unnest(s) y where y <> me and not exists (select 1 from friendships f where f.status = 'accepted' and ((f.requester_id = y and f.addressee_id = u) or (f.requester_id = u and f.addressee_id = y))));
    s := s || u;
  end loop;
  if cardinality(s) < 2 then return jsonb_build_object('n', cardinality(aud)); end if;
  select max(o.seat_at) into since from cafe_here o where o.profile_id = any(s);
  select min(x.said_at) into first_at from cafe_says x where x.tkey = tk and x.sender_id = any(s) and x.said_at >= since and x.psize < cardinality(s) and s <@ (x.aud || x.sender_id);
  if first_at is null then return jsonb_build_object('n', cardinality(aud)); end if;
  v_room := _cafe_room(s, lb, first_at - interval '1 second');
  perform set_config('knitup.quiet', '1', true);                                            -- 눈앞에서 나눈 말이라 휴대폰 알림은 보내지 않는다(함뜨 방과 같은 방식)
  if not exists (select 1 from messages where room_id = v_room and card->>'cafe' = '1' and created_at > now() - interval '3 hours') then
    insert into messages(room_id, sender_id, body, card, created_at, support_seen) values (v_room, me, 'knitup cafe ' || lb || '에서 나눈 이야기', '{"type":"invite","cafe":"1"}', first_at - interval '1 millisecond', true);
  end if;
  for l in select * from cafe_says x where x.tkey = tk and x.sender_id = any(s) and x.said_at >= since and x.psize < cardinality(s) and s <@ (x.aud || x.sender_id) order by x.id loop
    insert into messages(room_id, sender_id, body, photo_url, created_at, support_seen) values (v_room, l.sender_id, l.body, l.photo, l.said_at, true);
    update cafe_says set room_id = v_room, psize = cardinality(s) where id = l.id;
    if l.photo is not null then update cafe_photos set rooms = array(select distinct x from unnest(rooms || v_room) x) where path = l.photo; end if;
    made := made + 1;
  end loop;
  perform set_config('knitup.quiet', '', true);
  update room_members set last_read_at = clock_timestamp() where room_id = v_room and profile_id = any(s);   -- 자리에서 이미 본 말
  return jsonb_build_object('n', cardinality(aud), 'room', v_room, 'kept', made);
end $$;

-- [빼기](p_on=false) · [되돌리기](p_on=true): 카페가 24시간 안에 맺어 준 뜨친만. 상대에게 알리지 않는다
create function public.cafe_pair(p_id uuid, p_on boolean) returns boolean language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); c cafe_pairs; r uuid;
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  select * into c from cafe_pairs where id = p_id and me in (a, b) and made_at > now() - interval '24 hours' for update;
  if c.id is null then raise exception '이제는 여기서 바꿀 수 없어요' using errcode = 'P0001'; end if;
  select x.id into r from rooms x join room_members m on m.room_id = x.id and m.profile_id = c.a join room_members n on n.room_id = x.id and n.profile_id = c.b
   where x.kind = 'direct' and not coalesce(x.inquiry, false) order by x.created_at limit 1;
  if not p_on then
    if c.undone_at is not null then return true; end if;
    delete from friendships where status = 'accepted' and ((requester_id = c.a and addressee_id = c.b) or (requester_id = c.b and addressee_id = c.a));
    update cafe_pairs set undone_at = now(), undone_by = me where id = c.id;
    update room_members set left_at = clock_timestamp() where room_id = r and profile_id = me;             -- 내 채팅 목록에서만 빠진다(상대의 기록은 그대로)
  else
    if c.undone_at is null then return true; end if;
    if c.undone_by <> me or exists (select 1 from friendships where (requester_id = c.a and addressee_id = c.b) or (requester_id = c.b and addressee_id = c.a)) then raise exception '이제는 여기서 바꿀 수 없어요' using errcode = 'P0001'; end if;
    insert into friendships(requester_id, addressee_id, status, responded_at) values (me, case when c.a = me then c.b else c.a end, 'accepted', now());
    update cafe_pairs set undone_at = null, undone_by = null where id = c.id;
    update room_members set left_at = null where room_id = r and profile_id = me;
  end if;
  return true;
end $$;

-- 카페 안에서 신고 · 차단: 이웃의 회원 번호를 앱에 주지 않으므로 표(k)로 받아 서버가 찾는다
create function public.cafe_report(p_k text, p_reason text, p_detail text, p_block boolean default true) returns boolean language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); o uuid; lines text;
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  select h.profile_id into o from cafe_here r join cafe_here h on h.is_test = r.is_test and h.shard = r.shard and h.k = p_k where r.profile_id = me and h.profile_id <> me;
  if o is null then raise exception '이미 카페를 나간 분이에요. 채팅이나 프로필에서 신고해 주세요' using errcode = 'P0001'; end if;
  if p_reason is not null then
    select string_agg(coalesce(x.body, '(사진)'), E'\n' order by x.id) into lines from (select * from cafe_says where sender_id = o and me = any(cafe_says.aud) order by id desc limit 20) x;   -- 내가 들은 말만
    insert into reports(reporter_id, reported_id, reason, detail) values (me, o, p_reason::report_reason, left(concat_ws(E'\n', '[knitup cafe]', nullif(btrim(p_detail), ''), '— 같은 자리에서 한 말(서버 기록)', lines), 1900));
  end if;
  if p_block then
    update friendships set status = 'blocked' where (requester_id = me and addressee_id = o) or (requester_id = o and addressee_id = me);
    if not found then insert into friendships(requester_id, addressee_id, status) values (me, o, 'blocked'); end if;
    update cafe_here set seat = null, seat_at = null where profile_id = me;                  -- 그 자리에서 일어난다
  end if;
  return true;
end $$;

-- ───────── 실시간 길과 사진 읽기(있던 규칙에 더하기만)
create function public._cafe_rt(p_topic text, p_send boolean) returns boolean language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); m text[];
begin
  if me is null then return false; end if;
  if p_topic = 'cafe-u:' || me then return not p_send; end if;                              -- 내 길은 나만 듣고, 쓰기는 서버만
  m := regexp_match(p_topic, '^cafe:([tr]):([0-9]{1,4})$'); if m is null then return false; end if;
  return exists (select 1 from cafe_here where profile_id = me and shard = m[2]::int and is_test = (m[1] = 't') and seen_at > now() - interval '60 seconds');   -- 걷는 위치: 같은 카페에 들어온 사람만
end $$;
create policy cafe_rt_read on realtime.messages for select to authenticated using (public._cafe_rt(realtime.topic(), false));
create policy cafe_rt_send on realtime.messages for insert to authenticated with check (public._cafe_rt(realtime.topic(), true));

create function public._cafe_photo_ok(p_name text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from cafe_photos c where c.path = p_name and (c.owner_id = auth.uid() or auth.uid() = any(c.aud)
      or exists (select 1 from room_members m where m.profile_id = auth.uid() and m.room_id = any(c.rooms)))) $$;
create policy cafe_photo_read on storage.objects for select to authenticated using (bucket_id = 'chat-photos' and public._cafe_photo_ok(name));

-- ───────── 정리: 하루 지난 자리 대화 · 한 시간 지난 입장 기록. 서서 보여 준 사진은 볼 수 있는 분을 비운다
create function public.cafe_tidy() returns void language plpgsql security definer set search_path = public as $$
begin
  delete from cafe_says where said_at < now() - interval '1 day';
  delete from cafe_here where seen_at < now() - interval '1 hour';
  update cafe_photos set aud = '{}' where made_at < now() - interval '1 day' and aud <> '{}';
end $$;
select cron.schedule('cafe-tidy', '48 * * * *', 'select public.cafe_tidy()');

-- ───────── 권한
revoke all on function public._cafe_open(uuid), public._cafe_blocked(uuid,uuid), public._cafe_send(uuid,jsonb), public._cafe_label(text), public._cafe_who(uuid), public._cafe_fresh(uuid), public._cafe_befriend(uuid,uuid),
  public._cafe_room(uuid[],text,timestamptz), public.cafe_tidy(), public.cafe_enter(), public.cafe_beat(), public.cafe_leave(), public.cafe_sit(text), public.cafe_say(text,text), public.cafe_pair(uuid,boolean),
  public.cafe_report(text,text,text,boolean), public._cafe_rt(text,boolean), public._cafe_photo_ok(text) from public, anon, authenticated;
grant execute on function public.cafe_enter(), public.cafe_beat(), public.cafe_leave(), public.cafe_sit(text), public.cafe_say(text,text), public.cafe_pair(uuid,boolean), public.cafe_report(text,text,text,boolean),
  public._cafe_rt(text,boolean), public._cafe_photo_ok(text) to authenticated, service_role;
grant execute on function public.cafe_tidy() to service_role;
commit;
