-- 뜨개동네(가칭) MVP 스키마
-- 대상: Supabase (Postgres 17 + PostGIS)
-- 원칙: 정확한 위치는 저장하지 않는다. 흐려진 좌표(location)만 저장한다.

-- ---------------------------------------------------------------
-- 0. 확장
-- ---------------------------------------------------------------
create extension if not exists postgis with schema extensions;

-- ---------------------------------------------------------------
-- 1. 열거형
-- ---------------------------------------------------------------
create type public.craft_type as enum ('knit', 'crochet', 'both');
create type public.experience_level as enum ('new', 'under_1y', '1_3y', 'over_3y');
create type public.friendship_status as enum ('pending', 'accepted', 'declined', 'blocked');
create type public.room_kind as enum ('direct', 'group');
create type public.report_reason as enum ('spam', 'harassment', 'inappropriate', 'fake', 'other');

-- ---------------------------------------------------------------
-- 2. 테이블
-- ---------------------------------------------------------------

-- 프로필 (auth.users 1:1)
create table public.profiles (
  id                uuid primary key references auth.users(id) on delete cascade,
  nickname          text not null check (char_length(nickname) between 1 and 20),
  avatar_url        text,
  dong_code         text,                         -- 행정동 코드 (예: 1168010100)
  dong_name         text,                         -- "역삼1동"
  location          extensions.geography(point, 4326),   -- 흐려진 좌표. 지도 핀에 쓰임
  dong_verified_at  timestamptz,                  -- GPS 동네 인증 시각 (선택)
  mbti              char(4) check (mbti is null or mbti ~ '^[EI][NS][TF][JP]$'),
  craft             public.craft_type,
  experience        public.experience_level,
  now_making        text check (now_making is null or char_length(now_making) <= 40),
  now_making_photo  text,
  stuck_on          text check (stuck_on is null or char_length(stuck_on) <= 100),
  bio               text check (bio is null or char_length(bio) <= 300),
  available         text[] not null default '{}', -- {'weekday_day','weekday_evening','weekend'}
  beginner_ok       boolean not null default false,
  is_visible        boolean not null default true, -- 지도 노출 여부 (사용자가 끌 수 있음)
  suspended_at      timestamptz,                   -- 신고 누적 시 자동 정지
  onboarded_at      timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index profiles_location_gix on public.profiles using gist (location);
create index profiles_dong_code_idx on public.profiles (dong_code);

-- 완성작 자랑
create table public.works (
  id              uuid primary key default gen_random_uuid(),
  profile_id      uuid not null references public.profiles(id) on delete cascade,
  photo_url       text not null,
  title           text check (title is null or char_length(title) <= 60),
  yarn_info       text,     -- "산네스 가른 알파카 실크, 4ply, 색번 2032"
  pattern_source  text,     -- 도안 출처
  created_at      timestamptz not null default now()
);
create index works_profile_idx on public.works (profile_id, created_at desc);

-- 친구 관계 (신청자 → 수신자, 방향 있음)
create table public.friendships (
  requester_id  uuid not null references public.profiles(id) on delete cascade,
  addressee_id  uuid not null references public.profiles(id) on delete cascade,
  status        public.friendship_status not null default 'pending',
  message       text check (message is null or char_length(message) <= 100),
  created_at    timestamptz not null default now(),
  responded_at  timestamptz,
  primary key (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);
create index friendships_addressee_idx on public.friendships (addressee_id, status);

-- 채팅방
create table public.rooms (
  id          uuid primary key default gen_random_uuid(),
  kind        public.room_kind not null,
  title       text check (title is null or char_length(title) <= 40),
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index rooms_created_by_idx on public.rooms (created_by);

create table public.room_members (
  room_id       uuid not null references public.rooms(id) on delete cascade,
  profile_id    uuid not null references public.profiles(id) on delete cascade,
  joined_at     timestamptz not null default now(),
  last_read_at  timestamptz not null default now(),
  primary key (room_id, profile_id)
);
create index room_members_profile_idx on public.room_members (profile_id);

-- 메시지
create table public.messages (
  id          bigint generated always as identity primary key,
  room_id     uuid not null references public.rooms(id) on delete cascade,
  sender_id   uuid not null references public.profiles(id) on delete cascade,
  body        text check (body is null or char_length(body) <= 2000),
  photo_url   text,
  place       jsonb,        -- {"name":"카페 코바늘","lat":..,"lng":..,"address":".."}
  created_at  timestamptz not null default now(),
  check (body is not null or photo_url is not null or place is not null)
);
create index messages_room_idx on public.messages (room_id, created_at desc);
create index messages_sender_idx on public.messages (sender_id);

-- 모임 (단체 채팅에서 생성)
create table public.meetups (
  id          uuid primary key default gen_random_uuid(),
  room_id     uuid not null references public.rooms(id) on delete cascade,
  created_by  uuid references public.profiles(id) on delete set null,
  title       text not null check (char_length(title) <= 60),
  place_name  text not null,
  location    extensions.geography(point, 4326),
  starts_at   timestamptz not null,
  is_public   boolean not null default false,
  created_at  timestamptz not null default now()
);
create index meetups_location_gix on public.meetups using gist (location);
create index meetups_public_idx on public.meetups (is_public, starts_at);
create index meetups_room_idx on public.meetups (room_id);
create index meetups_created_by_idx on public.meetups (created_by);

-- 신고
create table public.reports (
  id           bigint generated always as identity primary key,
  reporter_id  uuid not null references public.profiles(id) on delete cascade,
  reported_id  uuid not null references public.profiles(id) on delete cascade,
  reason       public.report_reason not null,
  detail       text check (detail is null or char_length(detail) <= 500),
  message_id   bigint references public.messages(id) on delete set null,
  created_at   timestamptz not null default now(),
  reviewed_at  timestamptz,
  unique (reporter_id, reported_id)
);
create index reports_reported_idx on public.reports (reported_id);
create index reports_message_idx on public.reports (message_id);

-- 푸시 토큰
create table public.push_tokens (
  profile_id  uuid not null references public.profiles(id) on delete cascade,
  token       text not null,
  platform    text not null check (platform in ('ios', 'android')),
  updated_at  timestamptz not null default now(),
  primary key (profile_id, token)
);

-- ---------------------------------------------------------------
-- 3. 공용 함수
-- ---------------------------------------------------------------

-- updated_at 자동 갱신
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 카카오 로그인 직후 프로필 자동 생성
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, nickname, avatar_url)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data ->> 'name',
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'preferred_username',
      '뜨개인'
    ),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 두 사용자가 서로 차단 관계인지
create or replace function public.is_blocked(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select (a = auth.uid() or b = auth.uid()) and exists (
    select 1 from public.friendships
    where status = 'blocked'
      and ((requester_id = a and addressee_id = b) or (requester_id = b and addressee_id = a))
  );
$$;

-- 두 사용자가 친구인지
create or replace function public.is_friend(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select (a = auth.uid() or b = auth.uid()) and exists (
    select 1 from public.friendships
    where status = 'accepted'
      and ((requester_id = a and addressee_id = b) or (requester_id = b and addressee_id = a))
  );
$$;

-- 내가 속한 방인지 (RLS 재귀 방지용)
create or replace function public.is_room_member(p_room_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.room_members
    where room_id = p_room_id and profile_id = auth.uid()
  );
$$;

-- 내가 만든 방인지 (방 생성 직후 첫 멤버 등록용 — rooms select 정책을 우회)
create or replace function public.is_room_creator(p_room_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.rooms where id = p_room_id and created_by = auth.uid());
$$;

-- 근처 뜨개인 조회 (지도 홈)
create or replace function public.nearby_profiles(
  p_lat double precision,
  p_lng double precision,
  p_radius_m integer default 3000,
  p_craft public.craft_type default null,
  p_beginner_ok boolean default null
)
returns table (
  id uuid, nickname text, avatar_url text, dong_name text,
  lat double precision, lng double precision,
  craft public.craft_type, experience public.experience_level,
  now_making text, beginner_ok boolean, distance_m double precision,
  level_crochet smallint, level_knit smallint
)
language sql stable security invoker set search_path = public, extensions as $$
  select
    p.id, p.nickname, p.avatar_url, p.dong_name,
    st_y(p.location::geometry), st_x(p.location::geometry),
    p.craft, p.experience, p.now_making, p.beginner_ok,
    st_distance(p.location, st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography),
    p.level_crochet, p.level_knit
  from public.profiles p
  where p.location is not null
    and p.is_visible
    and p.suspended_at is null
    and p.onboarded_at is not null
    and p.id <> auth.uid()
    and not public.is_blocked(auth.uid(), p.id)
    and (p_craft is null or p.craft = p_craft or p.craft = 'both')
    and (p_beginner_ok is null or p.beginner_ok = p_beginner_ok)
    and st_dwithin(p.location, st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography, p_radius_m)
  order by 11
  limit 200;
$$;

-- 흐려진 위치 저장: 약 500m 격자로 스냅한 뒤 무작위 오프셋. 정확 좌표는 저장되지 않는다.
create or replace function public.set_fuzzy_location(p_lat double precision, p_lng double precision)
returns void language plpgsql security invoker set search_path = public, extensions as $$
declare
  cell constant double precision := 0.0045;   -- 위도 기준 약 500m
  snapped_lat double precision;
  snapped_lng double precision;
begin
  snapped_lat := floor(p_lat / cell) * cell + cell / 2 + (random() - 0.5) * cell * 0.6;
  snapped_lng := floor(p_lng / cell) * cell + cell / 2 + (random() - 0.5) * cell * 0.6;
  update public.profiles
     set location = st_setsrid(st_makepoint(snapped_lng, snapped_lat), 4326)::geography
   where id = auth.uid();
end $$;

-- 친구 수락 시 1:1 채팅방 자동 생성
create or replace function public.handle_friendship_accepted()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_room uuid;
begin
  if new.status = 'accepted' and (old.status is distinct from 'accepted') then
    select r.id into v_room
      from public.rooms r
      join public.room_members a on a.room_id = r.id and a.profile_id = new.requester_id
      join public.room_members b on b.room_id = r.id and b.profile_id = new.addressee_id
     where r.kind = 'direct'
     limit 1;
    if v_room is null then
      insert into public.rooms (kind, created_by) values ('direct', new.addressee_id) returning id into v_room;
      insert into public.room_members (room_id, profile_id)
        values (v_room, new.requester_id), (v_room, new.addressee_id);
    end if;
  end if;
  if new.status is distinct from old.status then
    new.responded_at := now();
  end if;
  return new;
end $$;
create trigger friendships_on_accept
  before update on public.friendships
  for each row execute function public.handle_friendship_accepted();

-- 하루 친구 신청 10건 제한 + 차단 관계 금지 + 거절 후 30일 재신청 금지
create or replace function public.guard_friend_request()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.friendships
       where requester_id = new.requester_id and created_at > now() - interval '1 day') >= 10 then
    raise exception '하루에 보낼 수 있는 친구 신청은 10건입니다.' using errcode = 'P0001';
  end if;
  if public.is_blocked(new.requester_id, new.addressee_id) then
    raise exception '신청할 수 없는 사용자입니다.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.friendships
              where requester_id = new.requester_id and addressee_id = new.addressee_id
                and status = 'declined' and responded_at > now() - interval '30 days') then
    raise exception '거절된 신청은 30일 후에 다시 보낼 수 있습니다.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.friendships
              where requester_id = new.addressee_id and addressee_id = new.requester_id
                and status in ('pending','accepted')) then
    raise exception '상대가 이미 보낸 신청이 있거나 친구입니다.' using errcode = 'P0001';
  end if;
  -- 30일 지난 거절 기록은 지우고 새 신청을 받는다
  delete from public.friendships
   where requester_id = new.requester_id and addressee_id = new.addressee_id and status = 'declined';
  return new;
end $$;
create trigger friendships_guard_insert
  before insert on public.friendships
  for each row execute function public.guard_friend_request();

-- 신고 3건 누적 시 자동 정지
create or replace function public.handle_report()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.reports where reported_id = new.reported_id) >= 3 then
    update public.profiles set suspended_at = coalesce(suspended_at, now()) where id = new.reported_id;
  end if;
  return new;
end $$;
create trigger reports_after_insert
  after insert on public.reports
  for each row execute function public.handle_report();

-- ---------------------------------------------------------------
-- 4. RLS
-- ---------------------------------------------------------------
alter table public.profiles     enable row level security;
alter table public.works        enable row level security;
alter table public.friendships  enable row level security;
alter table public.rooms        enable row level security;
alter table public.room_members enable row level security;
alter table public.messages     enable row level security;
alter table public.meetups      enable row level security;
alter table public.reports      enable row level security;
alter table public.push_tokens  enable row level security;

-- profiles: 로그인 사용자는 정지되지 않은 프로필을 볼 수 있고(차단 제외), 본인만 수정
create policy "profiles_select" on public.profiles for select to authenticated
  using (id = auth.uid() or (suspended_at is null and not public.is_blocked(auth.uid(), id)));
create policy "profiles_update_own" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- works: 프로필과 같은 가시성, 본인만 쓰기
create policy "works_select" on public.works for select to authenticated
  using (not public.is_blocked(auth.uid(), profile_id));
create policy "works_insert_own" on public.works for insert to authenticated
  with check (profile_id = auth.uid());
create policy "works_update_own" on public.works for update to authenticated
  using (profile_id = auth.uid());
create policy "works_delete_own" on public.works for delete to authenticated
  using (profile_id = auth.uid());

-- friendships: 당사자만 조회. 신청은 본인 명의로만. 응답(수락/거절/차단)은 수신자만, 차단은 신청자도 가능
create policy "friendships_select" on public.friendships for select to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid());
create policy "friendships_insert" on public.friendships for insert to authenticated
  with check (requester_id = auth.uid() and status = 'pending');
create policy "friendships_update" on public.friendships for update to authenticated
  using (addressee_id = auth.uid() or requester_id = auth.uid())
  with check (
    (addressee_id = auth.uid() and status in ('accepted','declined','blocked'))
    or (requester_id = auth.uid() and status = 'blocked')
  );
create policy "friendships_delete_own_request" on public.friendships for delete to authenticated
  using (requester_id = auth.uid() and status = 'pending');

-- rooms / room_members: 멤버만
create policy "rooms_select" on public.rooms for select to authenticated
  using (public.is_room_member(id));
create policy "rooms_insert_group" on public.rooms for insert to authenticated
  with check (kind = 'group' and created_by = auth.uid());
create policy "rooms_update_creator" on public.rooms for update to authenticated
  using (created_by = auth.uid());

create policy "room_members_select" on public.room_members for select to authenticated
  using (public.is_room_member(room_id));
-- 단체방 초대: 내가 멤버인 방에, 내 친구만 초대 가능. 본인 추가도 허용(방 생성 직후)
create policy "room_members_insert" on public.room_members for insert to authenticated
  with check (
    (profile_id = auth.uid() and public.is_room_creator(room_id))
    or (public.is_room_member(room_id) and public.is_friend(auth.uid(), profile_id))
  );
create policy "room_members_update_own" on public.room_members for update to authenticated
  using (profile_id = auth.uid());
create policy "room_members_leave" on public.room_members for delete to authenticated
  using (profile_id = auth.uid());

-- messages: 멤버만 읽고, 본인 명의로만 쓰기
create policy "messages_select" on public.messages for select to authenticated
  using (public.is_room_member(room_id));
create policy "messages_insert" on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.is_room_member(room_id));

-- meetups: 공개 모임은 누구나, 비공개는 방 멤버만
create policy "meetups_select" on public.meetups for select to authenticated
  using (is_public or public.is_room_member(room_id));
create policy "meetups_insert" on public.meetups for insert to authenticated
  with check (created_by = auth.uid() and public.is_room_member(room_id));
create policy "meetups_update_creator" on public.meetups for update to authenticated
  using (created_by = auth.uid());
create policy "meetups_delete_creator" on public.meetups for delete to authenticated
  using (created_by = auth.uid());

-- reports: 쓰기만. 조회는 관리자(service role)만
create policy "reports_insert" on public.reports for insert to authenticated
  with check (reporter_id = auth.uid() and reporter_id <> reported_id);

-- push_tokens: 본인 것만
create policy "push_tokens_all_own" on public.push_tokens for all to authenticated
  using (profile_id = auth.uid()) with check (profile_id = auth.uid());

-- ---------------------------------------------------------------
-- 5. Realtime (채팅 구독)
-- ---------------------------------------------------------------
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.friendships;

-- ---------------------------------------------------------------
-- 6. Storage 버킷
-- ---------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars',     'avatars',     true,  2097152, array['image/jpeg','image/png','image/webp']),
  ('works',       'works',       true,  5242880, array['image/jpeg','image/png','image/webp']),
  ('chat-photos', 'chat-photos', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- 파일 경로 규칙: <bucket>/<auth.uid()>/<파일명>
create policy "storage_public_read" on storage.objects for select to public
  using (bucket_id in ('avatars', 'works'));
create policy "storage_insert_own_folder" on storage.objects for insert to authenticated
  with check (bucket_id in ('avatars','works','chat-photos') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "storage_update_own_folder" on storage.objects for update to authenticated
  using ((storage.foldername(name))[1] = auth.uid()::text);
create policy "storage_delete_own_folder" on storage.objects for delete to authenticated
  using ((storage.foldername(name))[1] = auth.uid()::text);
-- chat-photos 읽기: 경로 <uid>/<room_id>/<파일명> 의 room 멤버만
create policy "storage_chat_photos_read" on storage.objects for select to authenticated
  using (bucket_id = 'chat-photos' and public.is_room_member(((storage.foldername(name))[2])::uuid));

-- ---------------------------------------------------------------
-- 7. 함수 실행 권한
-- ---------------------------------------------------------------
-- 트리거 전용 함수는 API로 호출 불가
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.handle_friendship_accepted() from public, anon, authenticated;
revoke execute on function public.guard_friend_request() from public, anon, authenticated;
revoke execute on function public.handle_report() from public, anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;
-- 로그인 사용자만 호출 가능 (RLS 정책에서 쓰이므로 authenticated 권한은 유지)
revoke execute on function public.is_blocked(uuid, uuid) from public, anon;
revoke execute on function public.is_friend(uuid, uuid) from public, anon;
revoke execute on function public.is_room_member(uuid) from public, anon;
revoke execute on function public.is_room_creator(uuid) from public, anon;
revoke execute on function public.nearby_profiles(double precision, double precision, integer, public.craft_type, boolean) from public, anon;
revoke execute on function public.set_fuzzy_location(double precision, double precision) from public, anon;

-- ---------------------------------------------------------------
-- 8. 기법 사전 + 뜨개 단계 자가진단 (2026-09-12)
-- ---------------------------------------------------------------
create table public.techniques (
  id        text primary key,               -- C01~C30, K01~K30
  craft     text not null check (craft in ('crochet','knitting')),
  name_ko   text not null,
  level     smallint not null check (level between 1 and 5),
  category  text not null,
  prereq    text[] not null default '{}',
  descr     text,
  symbol    text,
  sort      smallint generated always as (level * 100 + (substr(id, 2))::int) stored
);
comment on table public.techniques is '기법사전 v1.3. level 1입문·2초급·3중급·4상급·5전문. prereq는 직접 선행만';
alter table public.techniques enable row level security;
create policy "techniques_read" on public.techniques for select to authenticated using (true);

insert into public.techniques (id, craft, name_ko, level, category, prereq, descr, symbol) values
('C01','crochet','사슬뜨기',1,'기초','{}'::text[],'기초코와 기둥코를 만드는 모든 코바늘 뜨기의 출발점','○'),
('C02','crochet','짧은뜨기',1,'기초',array['C01']::text[],'가장 기본이 되는 낮은 코. 촘촘하고 단단한 편물을 만든다','×'),
('C03','crochet','빼뜨기',1,'기초',array['C01']::text[],'높이 없이 코를 이동하거나 단을 닫을 때 쓰는 코','•'),
('C04','crochet','기둥코·왕복뜨기',1,'구성',array['C01','C02']::text[],'단 시작에 기둥코를 세우고 편물을 뒤집어 평면으로 뜨는 방법','–'),
('C05','crochet','매직링',2,'기초',array['C01']::text[],'중심에 구멍이 생기지 않는 원형 시작코','◎'),
('C06','crochet','원형뜨기',2,'구성',array['C02','C05']::text[],'중심에서 바깥으로 나선 또는 단 단위로 돌려 뜨는 구조','–'),
('C07','crochet','코 늘리기',2,'성형',array['C02']::text[],'한 코에 2코 이상 떠서 코 수를 늘리는 성형 기법','V'),
('C08','crochet','코 줄이기',2,'성형',array['C02']::text[],'2코를 하나로 모아 떠 코 수를 줄이는 성형 기법','∧'),
('C09','crochet','줄무늬 배색',2,'배색',array['C02']::text[],'단이 바뀔 때 실 색을 교체해 가로 줄무늬를 만드는 기법','–'),
('C10','crochet','이랑뜨기',2,'질감',array['C02']::text[],'코의 뒤쪽 반 코에만 떠서 이랑 무늬를 내는 기법','×̲'),
('C11','crochet','파트 조립·꿰매기',2,'구성',array['C02','C03']::text[],'완성된 조각들을 돗바늘이나 빼뜨기로 잇는 마무리','–'),
('C12','crochet','중간긴뜨기',3,'코높이',array['C02','C04']::text[],'짧은뜨기와 긴뜨기의 중간 높이 코','T'),
('C13','crochet','긴뜨기',3,'코높이',array['C02','C04']::text[],'실을 한 번 감아 뜨는 표준 높은 코. 가방·모자의 주력 기법','T̷'),
('C14','crochet','피코뜨기',3,'장식',array['C01','C02']::text[],'사슬 3코를 작은 고리로 만들어 가장자리를 장식하는 기법','○₃'),
('C15','crochet','셸뜨기',3,'질감',array['C13']::text[],'한 코에 긴뜨기 여러 개를 떠 부채(조개) 모양을 만드는 무늬','조합'),
('C16','crochet','네트뜨기',3,'질감',array['C01','C02']::text[],'사슬 아치를 반복해 그물 조직을 만드는 기법','조합'),
('C17','crochet','모티프 이어뜨기',3,'구성',array['C03','C06']::text[],'모티프를 뜨면서 또는 뜬 뒤 서로 연결하는 기법','조합'),
('C18','crochet','두길긴뜨기',4,'코높이',array['C13']::text[],'실을 두 번 감아 뜨는 더 높은 코','T⃫'),
('C19','crochet','구슬뜨기',4,'질감',array['C13']::text[],'미완성 긴뜨기 여러 개를 한 번에 묶어 볼록한 구슬을 만드는 기법','⬯'),
('C20','crochet','팝콘뜨기',4,'질감',array['C19']::text[],'완성된 긴뜨기 묶음을 접어 고정해 구슬뜨기보다 더 돌출시키는 기법','⬮'),
('C21','crochet','교차뜨기',4,'질감',array['C13']::text[],'긴뜨기 두 코를 서로 엇갈려 떠 X자 무늬를 만드는 기법','✕'),
('C22','crochet','배색뜨기',4,'배색',array['C09']::text[],'한 단 안에서 여러 색을 바꿔 가며 무늬를 그리는 기법','■□'),
('C23','crochet','의류 구성',4,'구성',array['C07','C08','C11']::text[],'몸판·소매를 성형하고 봉제해 의류로 완성하는 종합 기술','–'),
('C24','crochet','걸어뜨기',5,'질감',array['C13']::text[],'코가 아닌 기둥(post)에 바늘을 걸어 입체 골을 세우는 기법','T̷ʃ'),
('C25','crochet','바구니뜨기',5,'질감',array['C24']::text[],'앞·뒤 걸어뜨기를 블록으로 교대해 격자 짜임을 만드는 기법','조합'),
('C26','crochet','스타크로셰',5,'특수',array['C12']::text[],'여러 코에서 실을 끌어와 한 번에 묶어 별 모양을 만드는 특수 기법','조합'),
('C27','crochet','코일뜨기',5,'특수',array['C13']::text[],'바늘에 실을 여러 번 감아 코일째 빼내는 특수 기법','∿'),
('C28','crochet','한붓뜨기',5,'특수',array['C06','C17']::text[],'실을 끊지 않고 작품 전체를 한 번에 완성하는 구성 기법','–'),
('C29','crochet','브레이드',5,'특수',array['C11','C13']::text[],'띠 형태로 뜬 편물을 엮어 조립하는 구조 기법','–'),
('C30','crochet','링 짧은뜨기',3,'질감',array['C02']::text[],'손가락에 실을 걸어 편물 뒷면에 고리(링)를 남기며 뜨는 짧은뜨기 — 모프·러그·털 질감(AMO-030 등 하마나카 도안)','⌓×'),
('K01','knitting','기본 코잡기',1,'기초','{}'::text[],'바늘에 첫 코들을 만드는 뜨개의 시작','–'),
('K02','knitting','겉뜨기',1,'기초',array['K01']::text[],'가장 기본 스티치. 앞면에 V자 결이 생긴다','│'),
('K03','knitting','안뜨기',1,'기초',array['K02']::text[],'겉뜨기의 반대면 스티치. 가로 돌기가 생긴다','─'),
('K04','knitting','코 막기',1,'기초',array['K02']::text[],'코를 차례로 덮어 편물을 마무리하는 기법','●'),
('K05','knitting','가터뜨기',1,'조직',array['K02']::text[],'매단 겉뜨기만 반복해 가로 이랑이 지는 조직','–'),
('K06','knitting','롱테일 캐스트온',2,'기초',array['K01']::text[],'실꼬리를 함께 사용해 만드는 신축성 있는 표준 시작코','–'),
('K07','knitting','메리야스뜨기',2,'조직',array['K02','K03']::text[],'겉뜨기 단과 안뜨기 단을 교대해 매끈한 V결을 만드는 기본 조직','–'),
('K08','knitting','고무뜨기',2,'조직',array['K02','K03']::text[],'겉·안뜨기를 세로로 교대(1×1, 2×2)해 신축성을 내는 조직','–'),
('K09','knitting','멍석뜨기',2,'조직',array['K02','K03']::text[],'겉·안뜨기를 엇갈리게 배치해 오톨도톨한 질감을 만드는 조직','–'),
('K10','knitting','실 잇기',2,'구성',array['K02']::text[],'실이 끝났을 때 새 실을 이어 붙이는 기법','–'),
('K11','knitting','줄무늬 배색',2,'배색',array['K02','K10']::text[],'단 교체 시 실 색을 바꿔 가로 줄무늬를 만드는 기법','–'),
('K12','knitting','걸기코',2,'성형',array['K02']::text[],'실을 바늘에 걸어 새 코와 비침(구멍)을 만드는 늘림코','○'),
('K13','knitting','왼코 모아뜨기',2,'성형',array['K02']::text[],'두 코를 한 번에 겉뜨기해 오른쪽으로 기우는 줄임코','人'),
('K14','knitting','오른코 모아뜨기',2,'성형',array['K13']::text[],'두 코를 옮겨 잡은 뒤 함께 떠 왼쪽으로 기우는 줄임코','入'),
('K15','knitting','코 늘리기',2,'성형',array['K02','K03']::text[],'코 사이 실이나 한 코에서 새 코를 만들어 늘리는 기법','M'),
('K16','knitting','원형뜨기',3,'구성',array['K01','K02']::text[],'원형바늘·장갑바늘로 이음매 없이 통으로 뜨는 구조','–'),
('K17','knitting','꼬아뜨기',3,'질감',array['K02']::text[],'코 뒤쪽 고리에 떠서 코를 꼬아 또렷한 선을 만드는 기법','Ω'),
('K18','knitting','케이블뜨기',3,'질감',array['K07']::text[],'코 순서를 바꿔 떠 꽈배기 무늬를 만드는 교차 기법','＞＜'),
('K19','knitting','돗바늘 잇기',3,'구성',array['K04','K07']::text[],'완성 조각을 돗바늘로 티 나지 않게 잇는 솔기 기법','–'),
('K20','knitting','코 줍기',3,'구성',array['K02']::text[],'편물 가장자리에서 새 코를 주워 이어 뜨는 기법(목둘레·밴드)','–'),
('K21','knitting','레이스뜨기 기초',3,'질감',array['K12','K13','K14']::text[],'걸기코와 줄임코를 짝지어 비침무늬를 만드는 기법','○人'),
('K22','knitting','중심 3코 모아뜨기',3,'성형',array['K13','K14']::text[],'3코를 가운데 코가 위로 오도록 모아 뜨는 대칭 줄임코','个'),
('K23','knitting','숏로우',4,'성형',array['K07']::text[],'단을 끝까지 뜨지 않고 되돌아와 입체 굴곡을 만드는 기법','–'),
('K24','knitting','페어아일',4,'배색',array['K11','K16']::text[],'쉬는 실을 뒤로 건너뛰며 두 색 이상으로 무늬를 짜는 배색 기법','■□'),
('K25','knitting','인타르시아',4,'배색',array['K11']::text[],'색 구역마다 실을 따로 준비해 큰 그림을 짜는 배색 기법','▧'),
('K26','knitting','아란무늬',4,'질감',array['K17','K18']::text[],'여러 케이블·꼬아뜨기를 조합한 복합 입체 무늬','–'),
('K27','knitting','도미노뜨기',4,'구성',array['K20','K22']::text[],'중심 줄임코로 사각 모듈을 떠서 이어 붙이는 구성 기법','–'),
('K28','knitting','의류 구성',4,'구성',array['K13','K14','K15','K19']::text[],'래글런·세트인 등 성형과 조립로 의류를 완성하는 종합 기술','–'),
('K29','knitting','브리오슈',5,'특수',array['K08','K12']::text[],'걸기코와 걸러뜨기를 결합해 도톰한 양면 골을 만드는 특수 기법','–'),
('K30','knitting','스틱',5,'특수',array['K24']::text[],'통으로 뜬 편물을 잘라 열어 카디건 등을 만드는 특수 기법','–');

alter table public.profiles
  add column skills text[] not null default '{}',
  add column level_crochet smallint not null default 0,
  add column level_knit smallint not null default 0,
  add column skills_updated_at timestamptz;

-- 단계 규칙: 그 단계 기법의 절반 이상을 체크한 가장 높은 단계
create or replace function public.compute_skill_level(p_skills text[], p_craft text)
returns smallint language sql immutable as $$
  select coalesce(max(level), 0)::smallint from (
    select t.level,
           count(*) filter (where t.id = any(p_skills)) as done,
           count(*) as total
    from public.techniques t where t.craft = p_craft
    group by t.level
  ) s where done * 2 >= total;
$$;

create or replace function public.profiles_apply_skills()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.skills is distinct from old.skills then
    new.skills := array(select t.id from public.techniques t where t.id = any(new.skills) order by t.sort);
    new.level_crochet := public.compute_skill_level(new.skills, 'crochet');
    new.level_knit := public.compute_skill_level(new.skills, 'knitting');
    if tg_op = 'UPDATE' then new.skills_updated_at := now(); end if;
  end if;
  return new;
end $$;
create trigger profiles_apply_skills
  before insert or update of skills on public.profiles
  for each row execute function public.profiles_apply_skills();

-- 선행 기법 재귀 확장 (시드·서버측 보정용)
create or replace function public.expand_prereqs(p_ids text[])
returns text[] language sql stable set search_path = public as $$
  with recursive r(id) as (
    select unnest(p_ids)
    union
    select unnest(t.prereq) from public.techniques t join r on t.id = r.id
  ) select array(select id from r);
$$;

-- nearby_profiles 반환 컬럼에 level_crochet, level_knit 추가 (본문은 3절과 동일 + 두 컬럼)
revoke execute on function public.compute_skill_level(text[], text) from public, anon;
revoke execute on function public.expand_prereqs(text[]) from public, anon;
revoke execute on function public.profiles_apply_skills() from public, anon, authenticated;

-- ---------------------------------------------------------------
-- 9. 커뮤니티 (Threads 스타일) — 2026-09-13
-- ---------------------------------------------------------------
create table public.posts (
  id           uuid primary key default gen_random_uuid(),
  author_id    uuid not null references public.profiles(id) on delete cascade,
  parent_id    uuid references public.posts(id) on delete cascade,   -- null=원글, 값=답글
  body         text check (body is null or char_length(body) <= 500),
  photos       text[] not null default '{}',                          -- storage 'posts' 버킷 URL, 최대 4장
  dong_code    text,                                                  -- 작성 시점 작성자 동네 (우리 동네 피드용)
  reply_count  integer not null default 0,
  like_count   integer not null default 0,
  created_at   timestamptz not null default now(),
  check (body is not null or cardinality(photos) > 0),
  check (cardinality(photos) <= 4)
);
create index posts_feed_idx on public.posts (created_at desc) where parent_id is null;
create index posts_parent_idx on public.posts (parent_id, created_at);
create index posts_author_idx on public.posts (author_id, created_at desc);
create index posts_dong_idx on public.posts (dong_code, created_at desc) where parent_id is null;

create table public.post_likes (
  post_id     uuid not null references public.posts(id) on delete cascade,
  profile_id  uuid not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (post_id, profile_id)
);
create index post_likes_profile_idx on public.post_likes (profile_id);

create or replace function public.posts_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.dong_code is null then
    select dong_code into new.dong_code from public.profiles where id = new.author_id;
  end if;
  return new;
end $$;
create trigger posts_before_insert before insert on public.posts
  for each row execute function public.posts_before_insert();

create or replace function public.posts_reply_count()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and new.parent_id is not null then
    update public.posts set reply_count = reply_count + 1 where id = new.parent_id;
  elsif tg_op = 'DELETE' and old.parent_id is not null then
    update public.posts set reply_count = greatest(reply_count - 1, 0) where id = old.parent_id;
  end if;
  return null;
end $$;
create trigger posts_reply_count after insert or delete on public.posts
  for each row execute function public.posts_reply_count();

create or replace function public.post_like_count()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update public.posts set like_count = like_count + 1 where id = new.post_id;
  else
    update public.posts set like_count = greatest(like_count - 1, 0) where id = old.post_id;
  end if;
  return null;
end $$;
create trigger post_like_count after insert or delete on public.post_likes
  for each row execute function public.post_like_count();

revoke execute on function public.posts_before_insert() from public, anon, authenticated;
revoke execute on function public.posts_reply_count() from public, anon, authenticated;
revoke execute on function public.post_like_count() from public, anon, authenticated;

alter table public.posts enable row level security;
alter table public.post_likes enable row level security;
create policy "posts_select" on public.posts for select to authenticated
  using (not public.is_blocked(auth.uid(), author_id)
         and exists (select 1 from public.profiles p where p.id = author_id and p.suspended_at is null));
create policy "posts_insert_own" on public.posts for insert to authenticated with check (author_id = auth.uid());
create policy "posts_delete_own" on public.posts for delete to authenticated using (author_id = auth.uid());
create policy "post_likes_select" on public.post_likes for select to authenticated using (true);
create policy "post_likes_insert_own" on public.post_likes for insert to authenticated with check (profile_id = auth.uid());
create policy "post_likes_delete_own" on public.post_likes for delete to authenticated using (profile_id = auth.uid());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('posts', 'posts', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
create policy "storage_posts_read" on storage.objects for select to public using (bucket_id = 'posts');
create policy "storage_posts_insert_own" on storage.objects for insert to authenticated
  with check (bucket_id = 'posts' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "storage_posts_delete_own" on storage.objects for delete to authenticated
  using (bucket_id = 'posts' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------
-- 10. 추천 피드 — 2026-09-13
-- 점수 = (1+좋아요+답글×2) × 거리(같은 동네 2.0 / 3km 1.5 / 10km 1.0 / 그 외 0.5)
--        × 친구 1.5 × 단계 비슷(±1) 1.2 × 같은 종목 1.1 × 질문 글 1.3 ÷ (경과시간h+2)^1.3
--        작성자당 3번째 글부터 ×0.3 (다양성)
-- ---------------------------------------------------------------
create or replace function public.feed_ranked(p_limit integer default 30, p_offset integer default 0)
returns table (
  id uuid, author_id uuid, body text, photos text[], dong_code text,
  reply_count integer, like_count integer, created_at timestamptz,
  author jsonb, score double precision
)
language sql stable security invoker set search_path = public, extensions as $$
  with me as (
    select p.id, p.dong_code, p.location, p.craft, p.level_crochet, p.level_knit
    from public.profiles p where p.id = auth.uid()
  ),
  friends as (
    select case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end as fid
    from public.friendships f
    where f.status = 'accepted' and (f.requester_id = auth.uid() or f.addressee_id = auth.uid())
  ),
  scored as (
    select
      po.id, po.author_id, po.body, po.photos, po.dong_code, po.reply_count, po.like_count, po.created_at,
      jsonb_build_object('id', a.id, 'nickname', a.nickname, 'avatar_url', a.avatar_url, 'dong_name', a.dong_name,
                         'craft', a.craft, 'level_crochet', a.level_crochet, 'level_knit', a.level_knit) as author,
      (1 + po.like_count + 2 * po.reply_count)::double precision
      * case
          when po.dong_code is not null and po.dong_code = me.dong_code then 2.0
          when a.location is null or me.location is null then 1.0
          when st_dwithin(a.location, me.location, 3000) then 1.5
          when st_dwithin(a.location, me.location, 10000) then 1.0
          else 0.5 end
      * case when exists (select 1 from friends f where f.fid = po.author_id) then 1.5 else 1.0 end
      * case when (me.level_crochet > 0 and a.level_crochet > 0 and abs(me.level_crochet - a.level_crochet) <= 1)
              or (me.level_knit > 0 and a.level_knit > 0 and abs(me.level_knit - a.level_knit) <= 1) then 1.2 else 1.0 end
      * case when me.craft is not null and a.craft is not null
              and (me.craft = a.craft or me.craft = 'both' or a.craft = 'both') then 1.1 else 1.0 end
      * case when po.body ~ '(\?|막히|어떻게|도와|질문|팁|방법|알려)' then 1.3 else 1.0 end
      / power(extract(epoch from (now() - po.created_at)) / 3600.0 + 2, 1.3) as base
    from public.posts po
    join public.profiles a on a.id = po.author_id
    left join me on true
    where po.parent_id is null
  ),
  ranked as (
    select s.*, row_number() over (partition by s.author_id order by s.base desc) as rn from scored s
  )
  select id, author_id, body, photos, dong_code, reply_count, like_count, created_at, author,
         case when rn > 2 then base * 0.3 else base end as score
  from ranked
  order by score desc, created_at desc
  limit p_limit offset p_offset;
$$;
revoke execute on function public.feed_ranked(integer, integer) from public, anon;

-- ---------------------------------------------------------------
-- 11. 모임 개설·참여 (2026-09-13) — ＋ 버튼 '모임' 탭
-- 글(posts.meetup_id) ↔ 모임 연결, 참여자 수 트리거, create_meetup / join_meetup / leave_meetup
-- ---------------------------------------------------------------
alter table public.posts add column meetup_id uuid references public.meetups(id) on delete set null;
create index posts_meetup_idx on public.posts (meetup_id) where meetup_id is not null;
alter table public.meetups add column participant_count integer not null default 0;
alter table public.meetups add column descr text check (descr is null or char_length(descr) <= 300);

create or replace function public.meetup_count_sync()
returns trigger language plpgsql security definer set search_path = public as $$
declare rid uuid := coalesce(new.room_id, old.room_id);
begin
  update public.meetups m set participant_count = (select count(*) from public.room_members rm where rm.room_id = rid) where m.room_id = rid;
  return null;
end $$;
create trigger room_members_meetup_count after insert or delete on public.room_members
  for each row execute function public.meetup_count_sync();

-- 모임 개설: 단체방 + 모임 + 커뮤니티 글 (모임 행을 먼저 만들고 주최자를 방에 넣어야 카운트가 맞음)
create or replace function public.create_meetup(
  p_title text, p_place text, p_starts_at timestamptz, p_is_public boolean,
  p_body text default null, p_lat double precision default null, p_lng double precision default null, p_photos text[] default '{}'
)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare v_room uuid; v_meetup uuid; v_post uuid; v_loc geography;
begin
  if auth.uid() is null then raise exception '로그인이 필요해요'; end if;
  if p_lat is not null and p_lng is not null then v_loc := st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography;
  else select location into v_loc from public.profiles where id = auth.uid(); end if;
  insert into public.rooms (kind, title, created_by) values ('group', left(p_title, 40), auth.uid()) returning id into v_room;
  insert into public.meetups (room_id, created_by, title, place_name, location, starts_at, is_public, descr)
    values (v_room, auth.uid(), p_title, p_place, v_loc, p_starts_at, p_is_public, p_body) returning id into v_meetup;
  insert into public.room_members (room_id, profile_id) values (v_room, auth.uid());
  insert into public.posts (author_id, body, photos, meetup_id)
    values (auth.uid(), coalesce(nullif(p_body,''), p_title), coalesce(p_photos,'{}'), v_meetup) returning id into v_post;
  return v_post;
end $$;

create or replace function public.join_meetup(p_meetup_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_room uuid; v_public boolean;
begin
  if auth.uid() is null then raise exception '로그인이 필요해요'; end if;
  select room_id, is_public into v_room, v_public from public.meetups where id = p_meetup_id;
  if v_room is null then raise exception '모임을 찾을 수 없어요'; end if;
  if not v_public and not exists (select 1 from public.room_members where room_id = v_room and profile_id = auth.uid()) then
    raise exception '초대된 사람만 참여할 수 있어요';
  end if;
  insert into public.room_members (room_id, profile_id) values (v_room, auth.uid()) on conflict do nothing;
  return v_room;
end $$;

create or replace function public.leave_meetup(p_meetup_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_room uuid;
begin
  select room_id into v_room from public.meetups where id = p_meetup_id;
  delete from public.room_members where room_id = v_room and profile_id = auth.uid();
end $$;

revoke execute on function public.meetup_count_sync() from public, anon, authenticated;
revoke execute on function public.create_meetup(text, text, timestamptz, boolean, text, double precision, double precision, text[]) from public, anon;
revoke execute on function public.join_meetup(uuid) from public, anon;
revoke execute on function public.leave_meetup(uuid) from public, anon;
-- feed_ranked: 반환 컬럼에 meetup_id 추가, 모임 글 ×1.4 부스트 (10절 함수에 반영)

-- ---------------------------------------------------------------
-- 12. 모임 상세 항목 (2026-09-13) — 온라인 뜨개 모임(Meetup·소모임·당근·공방 워크숍) 공통 항목 + 뜨개동네 고유 항목
--   공통: 유형(자유/워크숍/프로젝트/나눔)·종목·정원·참가비·준비물·소요 시간·반복
--   고유: 권장 뜨개 단계(level_min~max) → 참여자에게 '내 단계에 맞아요/조금 높아요', 배울 기법(technique_id, 기법사전 연결)
-- ---------------------------------------------------------------
alter table public.meetups
  add column kind text not null default 'free' check (kind in ('free','workshop','project','swap')),
  add column craft text check (craft is null or craft in ('knit','crochet','both')),
  add column level_min smallint check (level_min is null or level_min between 1 and 5),
  add column level_max smallint check (level_max is null or level_max between 1 and 5),
  add column technique_id text references public.techniques(id),
  add column capacity smallint check (capacity is null or capacity between 2 and 100),
  add column fee text check (fee is null or char_length(fee) <= 40),
  add column bring text check (bring is null or char_length(bring) <= 120),
  add column duration_min smallint check (duration_min is null or duration_min between 30 and 480),
  add column repeat text not null default 'once' check (repeat in ('once','weekly','biweekly','monthly'));
-- create_meetup(…, p_extra jsonb): kind/craft/level_min/level_max/technique_id/capacity/fee/bring/duration_min/repeat 를 jsonb로 받음
-- join_meetup: 정원(capacity) 초과 시 '정원이 찼어요' 예외
-- profiles_apply_skills: skills에서 craft 자동 판정 (C*만 → crochet, K*만 → knit, 둘 다 → both)

-- ---------------------------------------------------------------
-- 13. 작품 인증 (2026-09-13) — 모임 개설 조건
--   works: photos[]·techniques[]·note 추가. posts.work_id 로 커뮤니티 '작품' 탭에 노출
--   profiles: verified_skills(인증된 기법 합집합)·cert_count — works 트리거가 유지, skills에 선행 포함 자동 체크
--   create_work(title, photos, techniques, yarn, note) → 글 id.  create_meetup 은 works 1건 이상 없으면 예외
-- ---------------------------------------------------------------
alter table public.works
  add column photos text[] not null default '{}',
  add column techniques text[] not null default '{}',
  add column note text check (note is null or char_length(note) <= 300);
alter table public.posts add column work_id uuid references public.works(id) on delete set null;
create index posts_work_idx on public.posts (work_id) where work_id is not null;
alter table public.profiles
  add column verified_skills text[] not null default '{}',
  add column cert_count integer not null default 0;
-- works_apply_cert 트리거 / create_work 함수 / create_meetup 조건: 적용된 마이그레이션 'work_certification' 참조
-- works.custom_techniques text[]: 목록(60종)에 없는 기법 자유 입력 (기법사전 확장 후보). 집계 뷰 custom_technique_stats
-- create_work(..., p_custom text[]) : 알려진 기법 0개여도 자유 입력이 있으면 인증 가능

-- ---------------------------------------------------------------
-- 14. 모임 후기 (2026-09-13) — 종료된 모임의 참여자가 글+사진으로 남김
--   posts.review_of → meetups.id, meetups.review_count(트리거), create_review(meetup_id, body, photos): 종료+참여자+1인1회
-- ---------------------------------------------------------------
alter table public.posts add column review_of uuid references public.meetups(id) on delete set null;
create index posts_review_idx on public.posts (review_of, created_at desc) where review_of is not null;
alter table public.meetups add column review_count integer not null default 0;

-- ---------------------------------------------------------------
-- 15. 보안 강화·주최자 취소 (2026-09-14 전체 검토)
--   custom_technique_stats 뷰 security_invoker + authenticated 접근 차단
--   profiles: level_crochet/level_knit/verified_skills/cert_count/suspended_at 컬럼 UPDATE 권한 회수 (서버 계산값 위조 방지)
--   works: 직접 insert/update 정책 제거 (create_work 함수로만)
--   posts_insert_own: meetup_id/work_id/review_of 는 클라이언트가 못 붙임 + 정지 계정 차단(is_active_user)
--   meetups: 직접 insert 정책 제거 (create_meetup으로만), room_id/created_by/카운트 컬럼 UPDATE 회수
--   create_meetup(p_extra.room_id): 기존 단체방에 모임 붙이기 (멤버만)
--   cancel_meetup(meetup_id): 주최자만, 시작 전만. 모임·안내 글 삭제, 방·채팅은 유지 + 취소 메시지
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 16. 스토어 심사 대응 (2026-09-14)
--   profiles.terms_agreed_at(약관 동의) · delete_my_account()(계정 삭제, auth.users cascade; 파일은 클라이언트가 Storage API로 정리)
--   posts.hidden + post_reports(신고 3건 → 자동 숨김, 작성자에게만 보임) · banned_words + contains_banned() + 글/메시지/프로필 금칙어 트리거
--   법적 문서: docs/privacy.html · terms.html · guidelines.html · delete-account.html
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 17. 🙋 뜨친구 구해요(손 들기) — 2026-09-15
--   profiles.wave_until: 마이에서 토글 시 now()+14일. 지도 핀에 손 배지, '손 든 이웃' 필터
--   nearby_profiles 반환에 waving boolean 추가 (wave_until > now())
-- ---------------------------------------------------------------
alter table public.profiles add column if not exists wave_until timestamptz;
-- nearby_profiles 재정의: 기존 select 목록 끝에 (p.wave_until is not null and p.wave_until > now()) as waving 추가 (drop function 후 create)

-- ---------------------------------------------------------------
-- 18. @멘션 + 활동(알림) — 2026-09-15 (마이그레이션 mentions_and_notifications)
--   posts.mentions uuid[] (답글 저장 시 클라이언트가 @선택한 사용자 id 배열 전달)
--   notifications(recipient_id, actor_id, kind[mention|reply|like|friend_request|friend_accept|meetup_join|review], post_id, root_post_id, meetup_id, snippet, read_at)
--   RLS: 본인 것만 select/update/delete, insert는 트리거(security definer push_notification)만
--   트리거: posts_notify(답글→원글 작성자, 멘션→언급된 사람, 후기→모임 개설자) · post_likes_notify(취소 시 삭제) · friendships_notify · room_members_notify(모임 참여→개설자)
--   realtime publication에 notifications 추가 (마이 탭 배지·토스트)
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 19. 뜨개동네 지기(운영진) 채팅 — 2026-09-15 (마이그레이션 support_room)
--   open_support_room(p_support uuid) security definer: 친구가 아니어도 지기와 1:1 방 생성/조회
--   지기 계정 = knitup.official@gmail.com 프로필(e120eb67-…), 닉네임 '뜨개동네 지기'. 앱 SUPPORT_ID 상수
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 20. 위치 흐리기 변경 — 2026-09-16 (마이그레이션 fuzzy_location_200m_center)
--   set_fuzzy_location: 200m 격자(0.0018°) 중심에 고정, 무작위 오프셋 제거. 기존 좌표 재정렬.
--   앱: 같은 지점 핀은 화면상 26px 원으로 분산(fetchPins spread), 하루 1회 조용히 위치 갱신(refreshLocationDaily)
--   문서: privacy.html · terms.html · 앱 문구 '200m 격자'
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 21. 데이터 수집 3종 — 2026-09-16 (마이그레이션 data_collection_skill_events_yarn_solved)
--   a) skill_events(profile_id, kind add|remove|level, technique_id, craft, level, source manual|cert|backfill): profiles 트리거 profiles_log_skills. RLS 정책 없음(서버 분석 전용)
--   b) works.yarn_name / yarn_weight / needle_size + create_work(..., p_yarn_meta jsonb)
--   c) posts.solved_reply_id + mark_solved(p_post, p_reply) (원글 작성자만, 알림 kind 'solved')
--   개인정보처리방침: 가명·익명 처리 후 통계·연구·서비스 개선 활용 문구 추가
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 22. 관리자 콘솔 docs/admin.html — 2026-09-16 (마이그레이션 admin_console, admin_manage_admins)
--   admins(profile_id) + is_admin() · 관리자 열람 정책(*_admin_select) 14개 테이블 · banned_words 관리자 쓰기
--   admin_logs(모든 관리자 행위 기록, 삭제 불가) · RPC: admin_hide_post / admin_delete_post / admin_suspend_user /
--   admin_resolve_report / admin_banned_word / admin_broadcast(알림 kind 'notice') / admin_stats / admin_set_admin / admin_find_users(이메일 포함)
--   초기 관리자: knitup.official, yesbeyesnono, cocos.jay
-- ---------------------------------------------------------------
--   + admin_reply_support(p_room, p_body): 관리자가 콘솔에서 지기 이름(sender=지기 계정)으로 답장, admin_logs 'reply_support' 기록

-- ---------------------------------------------------------------
-- 23. 파트너(가게) 계정 — 2026-09-16 (마이그레이션 partner_shops)
--   shops(owner_id, name, kind yarn|studio|cafe|other, address, location(정확 좌표), links, radius_m, is_active)
--   shop_posts(kind sale|new|meetup|class|notice, title, body, photos, ends_at, hidden) · shop_reads(사용자별 마지막 열람) · shop_follows
--   nearby_shops(lat,lng,radius): 반경 안 가게 + unread(열람 후 새 글) + following · 팔로워 알림 kind 'shop_post'(notifications.shop_id)
--   관리자: admin_upsert_shop(jsonb) / admin_shop_post(jsonb). 오너 계정은 앱 ＋ › 가게 소식 탭으로 직접 작성
--   등록: (2026-10-11 쎄비하우스 가게 레코드 삭제 — 대표 지시. 현재 등록 가게 없음)
-- ---------------------------------------------------------------
--   + admin_reply_support(p_room, p_body, p_photo): 사진 답장(경로 = <관리자 uid>/<room>/<ts>.jpg, 방 참여자 읽기 가능) · storage_chat_photos_admin_read 정책
--   + admin_dong_map(): 동네별 사용자 수·평균 좌표·친구 찾는 중 수, 예정 모임, 파트너 가게 → 관리자 동네 분포 지도(Leaflet)

-- ---------------------------------------------------------------
-- 24. 함수 실행 권한 정리 — 2026-09-18 (마이그레이션 harden_function_grants)
--   트리거 함수(log_skill_events, notify_on_*)는 직접 호출 불가. RPC(admin_*, is_admin, mark_solved, nearby_shops, open_support_room, create_work)는 authenticated만.
--   default privileges: 새 함수는 PUBLIC 실행 불가(필요 시 grant execute ... to authenticated 명시)
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 25. 가게 등록 신청 — 2026-09-18 (마이그레이션 shop_claims)
--   흐름: 개인 가입 → 설정 › 우리 가게 등록 신청(또는 오너 없는 가게 화면 › 이 가게 주인이에요) → 관리자 콘솔 › 파트너 가게에서 승인/반려
--   shop_claims(profile_id, shop_id(기존 가게 오너 신청 시), name, kind, address, phone, biz_no, doc_path, note, status pending|approved|rejected, reject_reason, decided_by/at)
--     RLS: 본인 select/insert(pending만)/delete(pending만), 관리자 select. 계정당 pending 1건(unique partial index)
--   storage 'shop-docs'(비공개, 5MB, jpeg/png): <uid>/<ts>.jpg · 본인+관리자만 읽기/삭제. 처리 후 콘솔이 서류 삭제
--   admin_decide_shop_claim(p_id, p_approve, p_reason): 승인 → 새 가게(is_active=false, 좌표는 콘솔에서 입력) 또는 기존 가게 owner_id 연결,
--     신청자에게 지기 명의 notice 알림(승인 시 shop_id 포함 → 앱에서 가게로 이동), admin_logs approve_shop_claim/reject_shop_claim
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 26. 도안 + 단계 기반 추천 — 2026-09-18 (마이그레이션 patterns_recommend)
--   patterns(author_id, title, descr, craft crochet|knitting, level 1~5, techniques text[], photos text[], yarn_weight, needle_size,
--            price(0=무료), buy_url(외부 판매 링크, http(s)만), is_published, hidden)
--     RLS: select = 공개(is_published and not hidden) 또는 본인·관리자. insert/update/delete는 authenticated에서 회수(쓰기는 RPC만, 3단계에서 작가에게 개방)
--   pattern_saves(profile_id, pattern_id): 찜. 본인 것만
--   admin_upsert_pattern(jsonb): 관리자 등록/수정, author_id 미지정 시 지기 계정. admin_logs 'upsert_pattern'
--   recommend_patterns(p_limit): 내 종목의 (내 단계~내 단계+1, 단계 0이면 1~1) 도안 중
--     아직 체크 안 한 기법 1~2개 → 0개 → 3개 이상 순, 같은 순위 안에서는 날짜별로 섞음. 내 도안·차단 상대 제외
--     반환: new_count/new_techniques(새로 배우는 기법 이름), step_up(한 단계 위), saved
--   앱 노출: 커뮤니티 피드 6번째 글 뒤(이후 8개마다) '다음에 떠보면 좋아요' · 작품 인증 직후 시트 · 내 뜨개 단계 화면 아래 · 설정 › 찜한 도안
--   결제는 앱에서 하지 않음(외부 링크만)
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 27. 작가 — 2026-09-18 (마이그레이션 authors)
--   profiles.is_author, author_since
--   ★ profiles 쓰기 권한 재정의: authenticated의 테이블 단위 INSERT/UPDATE 회수 후 사용자 편집 컬럼만 grant update
--     (nickname, avatar_url, dong_*, location, mbti, craft, experience, now_making(_photo), stuck_on, bio, available, beginner_ok,
--      is_visible, onboarded_at, skills, terms_agreed_at, wave_until). 19절의 컬럼 회수는 테이블 단위 grant 때문에 실제로는 무효였음
--     → cert_count/verified_skills/suspended_at/level_*/is_author 는 이제 클라이언트가 못 바꿈. profiles에 컬럼을 추가하면 필요한 것만 grant 할 것
--   author_applications(profile_id, real_name, link, note, status, reject_reason, decided_by/at): 본인 select/delete(pending), 관리자 select. insert는 RPC만
--   apply_author(name, link, note): 작품 인증(cert_count) 3개 이상, 정지 아님, 계정당 pending 1건
--   admin_decide_author(id, approve, reason): is_author 설정 + 지기 명의 notice 알림 + admin_logs approve_author/reject_author
--   admin_set_author(profile, on): 수동 지정/해제
--   author_upsert_pattern(jsonb): 작가 본인 도안 등록/수정(금칙어, 사진 4장, 하루 20건 제한). 삭제는 RLS patterns_delete_own
--   nearby_profiles: is_author, pattern_count 반환 추가 → 지도 작가 핀(.upin.author, #8a6d1a)·'작가' 필터
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 28. 리포스트 + 도안 찜 수 — 2026-09-18 (마이그레이션 reposts_pattern_save_count)
--   post_reposts(post_id, profile_id): 저장 겸 프로필 공개. select 전체(authenticated), insert 본인·정지 아님·원글만·내 글 제외, delete 본인
--   posts.repost_count (트리거 post_repost_apply: 카운트 + 알림 kind 'repost', 취소 시 알림 삭제). notifications_kind_check 에 'repost' 추가
--   patterns.save_count (트리거 pattern_save_count) → 프로필 도안 탭 '인기' 정렬
--   앱: 글 카드의 외부 공유 버튼 자리에 리포스트 버튼(공유는 ··· 메뉴로), 남의 프로필 탭 = 글/리포스트/인증/(도안), 마이 = 글/리포스트/인증/모임(답글 탭은 2026-09-20 제거)
--        프로필 도안 탭 정렬: 최신·인기(찜)·쉬운 순(단계별 구분선)·가격 낮은 순. 데모 계정끼리 리포스트 18건 시드
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 29. knitup 도안 패키지(앱 안 뷰어) + 진도 — 2026-09-19 (마이그레이션 pattern_contents_viewer)
--   patterns.has_viewer
--   pattern_contents(pattern_id, pkg jsonb = knitup 에디터의 .knitup-pkg.json, app='knitup-pattern-package')
--     RLS select: 작가 본인·관리자, 또는 공개된 무료(price=0) 도안. ★ 유료 도안은 구매 테이블(IAP) 도입 시 정책에 구매자 조건 추가
--     쓰기는 set_pattern_pkg(p_id, p_pkg) 만(작가 본인 또는 관리자, 형식 검사, 3MB 이하, null이면 첨부 삭제)
--   pattern_progress(profile_id, pattern_id, prog): 단별 진도, 본인 것만
--   앱: 도안 상세 '도안 열기' → docs/viewer.html 을 sandbox(allow-scripts) + srcdoc iframe 으로 열고 postMessage 로 pkg·진도·닉네임(워터마크) 전달,
--        뷰어 → 앱: kn-prog(진도 저장), kn-close. viewer.html 은 tools/build-viewer.js 가 knitup/docs/app_v9.html 의 VIEWER_SIZE_HTML 에서 생성
--   데모: '동글동글 코스터 3종'(원형)·'첫 코바늘 수세미'(왕복) 에 패키지 첨부
--   사업 방향(2026-09-19 대표 확정): 회사가 판매자, 작가에게는 3.3% 원천징수 후 정산(Apple 수수료 제외 → 플랫폼 15% → 작가). 가격은 티어 중 선택(IAP 티어 상품)
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 30. 작가 외부 링크 + 앱 설정 — 2026-09-19 (마이그레이션 author_link_app_config, recommend_patterns_has_viewer)
--   profiles.author_link(http(s), 300자): 클라이언트 직접 수정 불가 → set_author_link(p_link) (작가만, 금칙어 검사, 빈 값이면 삭제)
--   admin_decide_author: 승인 시 신청서 link 를 author_link 로 복사(비어 있을 때만)
--   app_config(key, value jsonb): anon·authenticated 읽기만. 'min_version' = {"ios","android","message"} → 네이티브 앱이 시작 때 확인, 낮으면 업데이트 안내 화면
--   recommend_patterns: has_viewer 반환 추가
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 31. 모임 장소 위치 — 2026-09-20 (마이그레이션 meetup_address_location)
--   meetups.address 추가. create_meetup: p_extra.address 저장, p_lat/p_lng = 모임 장소 좌표(앱이 주소·장소 검색으로 고른 값. 예전에는 주최자 프로필 위치를 넣었음)
--   set_meetup_location(p_meetup, p_lat, p_lng, p_address, p_place): 주최자가 기존 모임의 핀 위치·주소·장소 이름 수정(국내 좌표 범위 검사)
--   앱: 모임 만들기(＋ › 모임, 단체방 › 모임 만들기)에서 '장소 위치' 검색 필수 — Google Geocoder, 실패 시 Nominatim(띄어쓰기 제거 재시도)
--        모임 상세에 주소·길찾기, 주최자에게 '장소 위치 수정'. 활동 알림은 누르면 삭제(notif_delete 정책 사용)
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 32. 모임 참여·참여 취소·모임 취소 과정 — 2026-09-20 (마이그레이션 meetup_join_leave_flow)
--   notifications.kind 에 'meetup_leave', 'meetup_cancel' 추가
--   join_meetup(p_meetup_id, p_note default null): 정지·종료·정원·금칙어 검사 → room_members 추가 + 채팅방에 '🙋 모임에 참여했어요(+한마디)'. 주최자 알림은 기존 room_members 트리거(meetup_join)
--   leave_meetup(p_meetup_id, p_note default null): 주최자는 불가(취소 이용) → 채팅방에 '👋 모임 참여를 취소했어요(+사유)' + 주최자에게 meetup_leave 알림
--   cancel_meetup(p_meetup_id, p_note default null): 참여자 전원에게 meetup_cancel 알림(제목·사유) + 채팅방 '❌ … 취소됐어요'
--   (세 함수 모두 예전 시그니처를 같은 이름·기본값 인자로 대체 → 옛 앱 버전의 호출도 그대로 동작)
--   앱: 참여/참여 취소/모임 취소 모두 확인 시트(요약·안내·한마디) 거친 뒤 실행
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 33. 작품 인증의 실·바늘 상세 — 2026-09-20 (마이그레이션 works_yarns_needles)
--   works.yarns jsonb[] = {name, color, amount, unit(볼|g), ball_g, ball_m, weight, fiber} 최대 6 · works.needles jsonb[] = {type(코바늘|대바늘|줄바늘|레이스 바늘), size} 최대 4
--   works.gauge, works.finished_size 추가, needle_size 는 text 로 확장. 기존 yarn_name/yarn_weight/needle_size 에는 첫 번째 실·바늘을 그대로 넣음(옛 데이터·통계 호환)
--   create_work: 시그니처 그대로, p_yarn_meta 의 yarns/needles/gauge/size 를 검증해 저장(알려진 키만, 길이·숫자 검사)
--   yarn_suggest(p_q): 회원들이 적은 실 이름 자동완성 + 가장 흔한 1볼 중량·길이·굵기·소재(집계값만 반환)
--   앱: 굵기는 고르게 하지 않고 1볼 중량(g)·길이(m) → 100g당 길이로 추정(600↑레이스·극세 / 350↑합세 / 250↑중세 / 200↑합태 / 120↑병태 / 60↑극태 / 그 아래 초극태), 길이를 모르면 바늘 mm로 추정, 직접 고르기도 가능
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 34. 실 빅데이터·표준화 — 2026-09-20 (마이그레이션 yarn_catalog_entries, yarn_catalog_functions)
--   목표: 회원이 적는 실 정보를 전부 쌓고(원문), 같은 실끼리 묶어(표준 사전), 나중에 "이 실 대신 쓸 수 있는 다른 브랜드 실"을 자동 추천
--   yarn_norm(text): 소문자·공백/기호 제거·'3합/4ply/40g' 꼬리 제거 → 매칭 키
--   yarn_catalog(brand, product, aliases[], norm_keys[], ball_g, ball_m, m_per_100g(생성 컬럼), weight_class, fiber_main, fibers{소재:%}, status auto|verified, merged_into, uses)
--     RLS: authenticated 읽기만. 쓰기는 함수로만
--   yarn_entries(catalog_id, work_id(set null), raw_name, norm_name, color, amount, unit, ball_g, ball_m, weight, fiber, fibers, rating(-1/0/1), rating_reason,
--                needles, gauge, techniques, craft, item_type, maker_level): **회원 식별자 없음** — 작품·계정이 지워져도 남는 익명 로그. 관리자만 조회
--   works.item_type(작품 종류, 앱에서 필수) 추가. works.yarns 원소에 rating/rating_reason/fibers 추가
--   yarn_log_entry(...): create_work 가 실마다 호출 — 키로 사전 매칭(합쳐진 실이면 대표 실로), 없으면 후보(auto) 생성, 로그 1건, 후보 상태면 규격·굵기·소재를 회원 입력 최빈값으로 갱신. 직접 호출 불가
--   yarn_suggest(q): 사전(별칭 포함)에서 자동완성 — 표준 이름·규격·혼용률·확정 여부
--   yarn_similar(p_catalog | p_name, limit): 호환 실 = 100g당 길이 ±15%, 같은 소재 우선, 차이%·사용 수·만족도 수 반환 (앱에서는 아직 FULL 전용 화면)
--   admin_yarn_update(jsonb)(브랜드·제품명·별칭·규격·확정) / admin_yarn_merge(from, into)(같은 실 합치기: 로그·별칭 이동) — admin_logs yarn_update/yarn_merge
--   관리자 콘솔 › 실 사전(표준화): 새 실 후보/확정 목록, 합치기, 호환 실·회원 입력 원문 보기
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 35. 실 색상 표준화 — 2026-09-20 (마이그레이션 yarn_colors_lexicon, yarn_color_family_logging)
--   yarn_catalog 에 shop, source_url, season(여름|겨울|사계절), needle_knit, needle_crochet, gauge, put_up, product_en 추가
--   yarn_colors(catalog_id, no, name, family): 실별 색 목록(쇼핑몰 표기 그대로). authenticated 읽기만
--   color_lexicon(token, family, canonical_ko): 한글·영어 색 낱말 → 표준 색 계열 17종
--     (화이트·아이보리 / 베이지·크림 / 브라운 / 그레이 / 블랙 / 레드 / 와인·버건디 / 핑크 / 오렌지 / 옐로·머스터드 / 그린 / 카키·올리브 / 민트·청록 / 블루·스카이 / 네이비 / 퍼플·라벤더 / 멀티·믹스)
--   color_norm(text), color_family(text): 이름 안에서 **가장 오른쪽에 끝나는 낱말**을 기준색으로 판정("그레이베이지"→베이지, "Dusty Rose"→핑크, "곤색"·"Navy Blue"→네이비)
--   yarn_entries.color_family, yarn_colors.family 는 트리거로 자동 채움 → 회원이 어떻게 적어도 색 계열 단위로 집계·매칭 가능
--   앱: 사전의 실을 고르면 그 실의 색 목록이 색 입력칸 자동완성으로 뜸(직접 입력도 가능)
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 36. 실 사전 초기 데이터 — 2026-09-20 (마이그레이션 yarn_catalog_import_fn, yarn_norm_keep_ply, color_lexicon_food_nature)
--   yarn_catalog_import(jsonb): 압축 JSON 배열로 확정(verified) 실 + 색 목록 일괄 등록(관리자·운영 도구, 같은 키는 건너뜀)
--   yarn_norm: 합/ply 는 키에서 떼지 않음("뉴하이소프트" ≠ "뉴하이소프트 4ply"). 무게·볼 표기만 제거
--   color_lexicon: 음식·자연 이름 등 보강 → 약 430 낱말
--   등록 데이터(공개 상품 페이지의 볼밴드 규격·색 이름만, 설명문·사진 없음. source_url 에 출처):
--     바늘이야기 39 · 쎄비하우스(sevy.co.kr) 39 · 앵콜스 38 · 청송뜨개실(tgesil.com) 39 = 155종, 색 2,888개(색 계열 자동 판정 97%)
--     계절: 여름 45 · 겨울 73 · 사계절 37. 1볼 중량·길이 모두 있는 실 132종(호환 실 계산 가능)
--     조사 원본·가공 스크립트는 세션 scratchpad(yarns_*.json, yarn_pack.py) — 저장소에는 넣지 않음
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 37. 실 호환 기준 재정의 — 2026-09-20 대표 지시 (마이그레이션 yarn_texture_use_tags)
--   원칙: 호환에서 제일 중요한 것은 **촉감·재질과 "어떤 작품에 맞는 실인가"**. 굵기·색이 조금 달라도 비슷한 느낌의 결과물이 나와야 함(수세미실로 스웨터를 뜰 수는 없다)
--   yarn_catalog.texture(촉감·구조 8종: 일반사 / 모헤어·헤일로 / 부클·퍼 / 셔닐·벨벳·수면사 / 테이프·라피아·페이퍼 / 패브릭얀·코드 / 수세미사 / 메탈릭)
--   yarn_catalog.use_tags(맞는 작품: 의류 / 방한 소품 / 여름 의류·소품 / 가방·바구니 / 인형 / 블랭킷·쿠션 / 코스터·매트 / 수세미 / 아기용품) — 155종은 제품명·소재·굵기로 1차 자동 분류, 콘솔에서 수정(admin_yarn_set_kind)
--   yarn_similar 재작성: texture 같음 + use_tags 겹침이 **필수 조건**. 점수 = 소재 유사도(혼용률 겹침) 0.5 + 용도 겹침 0.2 + 굵기 근접(±30%까지) 0.3.
--     반환에 texture, use_tags, shared_uses, fiber_sim, score, verdict('거의 같은 느낌' / '비슷한 느낌' / '재질은 맞아요 · 굵기 확인 필요' …) 추가
--   다음 단계: 회원 작품 종류(yarn_entries.item_type)·만족도가 쌓이면 use_tags 를 실제 사용 데이터로 보정
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 38. 활동 레벨(Lv.) — 2026-09-20 대표 지시 (마이그레이션 activity_level)
--   profiles.act_level = 작품 인증을 올린 **날 수**(한국 시간, 하루 1개만 인정 — 몰아 올리기 방지). works_apply_cert 트리거가 cert_count 와 함께 유지.
--   서버 계산값: UPDATE grant 없음(위조 불가). 인증을 지우면 내려감. '뜨개 단계'(level_crochet/knit = 실력)와는 별개로 '활동량'
-- 39. 이벤트 (마이그레이션 events)
--   events(kind: invite 초대 모임 / sample 샘플 체험단 / general, min_level, capacity, select_mode: admin 직접·first 선착순·lottery 추첨, apply_from~until, cert_due, needs_shipping, catalog_id=연결 실, status draft/open/closed, announced_at)
--   event_applications(status applied/selected/rejected/cancelled/done, level_at, work_id) · event_shipping(선정자만 입력, 본인·관리자만 열람, 발송 30일 뒤 admin_event_apps 호출 때 자동 삭제)
--   works.event_id / works.sponsored(샘플 체험단 인증 = '샘플 제공' 표시, 표시광고법) · notifications.event_id + kind event_open/event_selected/event_rejected
--   회원 RPC: apply_event(레벨·기간·정지 검사, 선착순은 즉시 선정) · cancel_event_application · set_event_shipping(선정자만, 발송 전까지 수정) · link_work_event(p_post, p_event: 작품 인증 직후 앱이 호출 → sponsored 표시 + 신청 done)
--   관리자 RPC: admin_upsert_event(처음 open 될 때 act_level >= min_level 회원 전원에게 event_open 알림 1회) · admin_decide_event_app · admin_event_lottery · admin_event_mark_shipped · admin_event_apps(지난 이벤트 선정/완료 수 포함)
--   테이블은 전부 RLS + 쓰기 grant 없음(함수로만 변경)
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 40. 서버 함수 호출 제한 (마이그레이션 api_rate_limit) — 2026-09-20 작업지시서 Phase 1
--   api_rate(profile_id, key, win, n): RLS + grant 없음. rate_hit(p_key, p_limit, p_window_sec=60) → boolean (authenticated)
--   (Edge Function place-search 는 카카오 검색용으로 만들었다가 2026-09-20 대표 지시로 폐기 — 앱은 호출하지 않음, 배포본은 빈 응답만. rate_hit 은 Phase 2·3 서버 함수에서 사용)
--   참고: 작업지시서의 yarn_entries.amount_num 은 만들지 않음 — 기존 amount 가 이미 numeric 이라 1.5볼이 그대로 저장됨
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 41. 내 실함 (마이그레이션 yarn_stash) — 작업지시서 Phase 2 + 2026-09-20 대표 수정 지시
--   yarn_stash(owner_id, catalog_id, raw_name, color, color_family(트리거), ball_g/m, fiber(s), weight, bought_balls, left_balls, band_photo, read_status pending|done|failed|manual, read_json, edited[] = 회원이 고친 항목)
--     RLS: 본인 전부 + **관리자 열람**(지시서의 '본인만'에서 변경). 남은 볼은 본인이 직접 수정 가능(분실 등). 1인 500개
--   yarn_stash_log(stash_id, work_id, delta) — 차감 내역(중복 방지·복원용) · 버킷 bands(비공개, <uid>/ 폴더만, 관리자 읽기)
--   works.yarns[].stash_id → create_work 가 보존하고 저장 직후 stash_consume(work) 호출: 볼 단위 그대로, g 는 ÷1볼 중량, 남은 만큼만 차감
--   works BEFORE DELETE 트리거 → stash_restore(work): 차감분 복원
--   stash_apply_read(id, json, ok) [service_role 전용]: Edge Function read-band 결과 반영(edited 항목은 덮지 않음) → yarn_log_entry 로 실 사전 매칭 + yarn_entries.source='stash'
--   stash_link_catalog(id): 직접 입력한 실도 실 사전에 연결
--   Edge Function `read-band`(supabase/functions/read-band): AI_PROVIDER=anthropic|openrouter, ANTHROPIC_API_KEY / OPENROUTER_API_KEY, AI_MODEL_FAST. 키 없으면 read_status=failed(직접 입력 유도). 1인 하루 30장(rate_hit 'band')
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 42~44. 지기 AI (마이그레이션 jigi_ai_tables / jigi_ai_tools / jigi_ai_hooks / jigi_on_change_fix) — 작업지시서 Phase 3
--   테이블(전부 RLS, 관리자 열람만, 변경은 함수로만): bad_words(1단계 감지 사전 — banned_words 는 '글쓰기 차단', 이것은 '감지') · mod_items(검토 대기열) · mod_actions(모든 조치 before/after, 되돌리기)
--     · ai_rules(위임 규칙 level 0 보고만/1 제안/2 자동) · ai_briefings · feedback_groups · technique_aliases · technique_candidates · mod_pending(버튼 1회용 토큰) · jigi_chat(대화 기억 30일) · jigi_config(hook_secret)
--   추가 컬럼: posts.hidden_by_mod / mod_scanned_at, meetups.mod_scanned_at, post_reports.mod_seen, reports.mod_seen, works.tech_scanned_at, profiles.post_restricted_until(posts_before_insert 가 검사)
--   jigi_tool(name, args, actor 'ai'|'admin', approved): **AI 가 쓸 수 있는 행동의 전부**. service_role 전용.
--     읽기: get_item, list_open_items, get_post_thread, get_user_summary(연락처·배송지 없음), get_stats, list_feedback_groups, list_technique_candidates, list_rules, list_auto_actions
--     단독 가능: hide_temp, add_to_feedback_group
--     승인 필요(approved=true): unhide, send_warning, restrict_posting(≤30일), dismiss_item, reply_as_jigi, notify_reporter, link_technique_alias, exclude_candidate, save_rule, delete_rule, set_rule_enabled, revert_action
--     없음(불가): 영구 정지, 계정·글 삭제, 개인정보 조회·내보내기, 이벤트 당첨 확정, 결제
--   admin_jigi_tool(name, args): 콘솔용(is_admin → actor admin, approved) · admin_bad_word
--   호출: pg_net + pg_cron. jigi_call(route) → Edge Function `jigi` (헤더 x-jigi-secret = jigi_config.hook_secret). 트리거(posts/post_reports/reports/meetups insert → scan, 실패해도 원래 동작을 막지 않음)
--     크론: jigi-scan */10분 · jigi-brief 23:00 UTC(08:00 KST) · jigi-tech 19:30 UTC · jigi-yarn 20:00 UTC · jigi-clean
--   Edge Function `jigi`(supabase/functions/jigi, verify_jwt=false, 경로별 자체 인증): route scan|brief|tech|yarn(훅 비밀값 또는 관리자) · ?fn=tg(텔레그램 웹훅: secret 헤더 + chat_id 일치) · status|chat|buttons|confirm(관리자 JWT)
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 45. 지기 예약 알림 + 텔레그램 웹훅 지킴이 (마이그레이션 jigi_reminders) — 2026-09-21
--   jigi_reminders(due_at, text, sent_at): 관리자 열람만. 시간이 되면 Edge Function `jigi-remind` 가 대표 텔레그램으로 보냄(크론 jigi-remind 5분마다, 보낼 것이 있을 때만 호출)
--   크론 jigi-guard(매시 7분): 텔레그램 getWebhookInfo 로 웹훅 주소가 우리 주소인지 확인, 바뀌었으면 되돌리고 보안 알림(봇 토큰 도용 대비)
--   알림 추가: insert into jigi_reminders(due_at, text) values ('2026-09-22 09:30+09', '...');
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 46. 지기 AI 1차 응대 (마이그레이션 support_ai, support_kb_bump) — 2026-09-26 대표 확정: 승인 FAQ만 직접 답변 · 답변 안내 "하루 안에" · 이름 '지기 AI'
--   messages.by_ai(지기 AI가 보낸 메시지, 앱 배지) · messages.support_seen(응대 처리 표시)
--   support_tickets(status open→waiting_admin→answered→closed, category, urgency, summary, detail{screen,when,symptom,device}, turns, admin_answer, followup_at, tg_message_id)
--   support_kb(kind faq|term|check, q, a, enabled, uses) — **승인된 것만 AI가 씀** · support_kb_candidates(주간 학습 제안, 대표 승인/거절) · support_events(기록)
--   트리거 support_on_message: 지기 방(direct + 지기 계정 참여)에 회원 메시지 → jigi_call('support') → Edge Function jigi route support:
--     AI(Haiku)가 대화·티켓·지식 창고를 보고 JSON {reply, action ask|faq|escalate|note|resolved|reopen|chat, category, urgency, summary, detail} → 지기 AI 메시지 + 티켓 → 대표 대기면 mod_items(kind support) + 텔레그램(답장으로 답변, 처리 완료 버튼)
--   대표 답변: admin_support_answer(콘솔) / support_deliver(service_role, 텔레그램 답장 → AI가 존댓말로 다듬은 초안·원문 중 선택 → mod_pending 'support_send' 단계)
--   크론: jigi-support-sweep 10분(놓친 메시지) · jigi-support-followup 10:00 KST("해결되셨나요?", 3일 무응답 종료) · jigi-support-learn 월 07:00 KST(후보 제안)
--   admin_kb / admin_kb_candidate / admin_support_stats / kb_bump
--   주의(2026-09-26 사고): support_seen 기본값 false 로 기존 메시지가 전부 '새 메시지'로 잡혀 실제 회원 2명 방에 AI 인사가 갔음 → 즉시 삭제하고 기존 메시지 전부 support_seen=true 로 보정. 같은 종류의 '처리 표시' 컬럼을 추가할 때는 **기존 행을 처리됨으로 채우고 시작할 것**
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 47. 1기 서포터즈 (마이그레이션 supporters_v1 / _fix_refcode / _cheer_seg) — knitup/docs/supporters_spec.md, 2026-09-26 대표: 운영 DB 추가 적용·작품 인증은 올린 시점에 10점
--   supporter_cohorts(1기, capacity 100, is_open) · supporters(user_id, started_at, ends_at=+60d, status, tier, ref_code) · point_events(kind, points, ref_table/ref_id UNIQUE, kst_date, segment) · referrals · feedback_reports · surveys/survey_responses · supporter_notices · supporter_waitlist
--   profiles.referred_by / supporter_badge · messages.card(지기 안내 카드) · notifications.kind 'supporter'
--   함수: join_supporters(정원 잠금, FULL) · award_points(서버 전용: 상태·기간·KST 하루 한도·중복) · revoke_points(삭제 차감 kind '_revoke') · check_in(출석 + 초대 확인: 프로필 완성 + 가입 다음 KST 날 재접속) · get_supporter_status · set_referrer(코드/닉네임, 최초 1회, 자기·기존 계정 차단) · join_waitlist · report_feedback · submit_survey · join_supporter_room · finalize_supporters(매일 00:10 KST: tier·뱃지·MVP·D-7 응원) · supporter_stats · admin_feedback_decide / admin_survey_upsert / admin_cohort_set
--   트리거: posts insert/delete(글 3·댓글 1, 본인 글 댓글 제외) · works insert/delete(10). 구간: 0~29일차=1, 30~59=2, 60일차부터 적립 없음
--   테스트: supabase/tests/supporters_test.sql (롤백 DO 블록 5개, 전부 통과) · 보고: docs/supporters_report.md
-- ---------------------------------------------------------------

-- 48. 모임 배울 기법 여러 개 + 서포터 방 지기 AI + 서포터 초대 알림 (마이그레이션 meetup_multi_tech_supporter_room_welcome / supporter_invite_notice, 2026-09-26)
--   meetups.technique_ids text[] (create_meetup 이 p_extra.technique_ids 를 techniques.sort 순으로 최대 10개 저장, 첫 번째는 technique_id 에도 — 옛 앱 호환)
--   join_supporter_room(): 방 생성 시 '방의 약속' 안내(AI가 매일 정리해 대표에게 전한다고 고지) + 새 멤버 입장 시 지기 AI 환영 1회(by_ai, support_seen=true 라 상담 스캔 대상 아님)
--   크론 supporters-room-report(12:00 UTC = 21:00 KST) → jigi_call('supporters_room'): 지난 24시간 방 대화를 AI가 '누가 무엇을 원하는지' 빠짐없이 정리해 텔레그램으로. 개인정보 마스킹
--   supporter_invite_notice(): 비서포터·모집 중·온보딩 완료 + (글·작품·채팅 있음 또는 가입 다음 날 재접속) 이면 kind 'supporter' 알림 1회("1기 서포터즈 모집 중 …"). check_in 과 앱(첫 게시 뒤)이 호출. 설정 메뉴의 서포터즈 줄은 서포터에게만
-- ---------------------------------------------------------------

-- 49. 가게 셀프 서비스 · 신청서 AI 확인 · 클래스 양식 (마이그레이션 shop_self_service_ai_claim, 2026-09-26 대표 지시)
--   shop_claims + email(필수)·links·lat/lng(앱에서 주소 검색 → 좌표)·ai_check/ai_status(match|mismatch|unreadable|skipped)·tg_message_id
--   _decide_shop_claim(내부 공통): 승인 시 links·좌표를 shops 로 옮기고 좌표가 있으면 is_active=true(바로 공개), 알림·admin_logs(detail.via console|ai|telegram)·mod_items 닫기
--     admin_decide_shop_claim = 콘솔(is_admin) · ai_decide_shop_claim(service_role 전용) = 지기 AI 자동 승인('ai') / 텔레그램 버튼('telegram', mod_pending heavy)
--   트리거 jigi_shop_claim(insert) → jigi_call('shop_claim') → Edge jigi.shopClaims(): 비공개 버킷 shop-docs 서류를 AI(vision)로 읽어 사업자번호(숫자 일치)·상호(정규화 포함)·주소(앞 토큰 2개) 비교
--     셋 다 일치 → 자동 승인 + 서류 삭제 + mod_items auto_done + 텔레그램 알림 / 아니면 mod_items(kind shop_claim, today) + 텔레그램 [승인][반려] · scan() 때마다 재시도
--   shops: authenticated UPDATE 는 컬럼 단위(name,kind,descr,address,phone,hours,links,logo_url,location) — 오너가 앱 '내 가게 관리'에서 수정, is_active·owner_id 는 콘솔/승인만
--   storage 'shops'(공개, 3MB): <shop_id>/logo-*.jpg, 오너만 쓰기 — 정책 서브쿼리 안에서는 반드시 objects.name 으로 명시(shops.name 과 겹쳐 항상 거부됐던 버그, 2026-09-27 shops_bucket_policy_fix) · shop_posts.extra jsonb: kind 'class' 양식(v1: tag, craft, level, techniques[], work, type oneday|course, starts_at, duration_min, sessions, cycle,
--     min, max, fee, material incl|extra|none, material_fee, provide, bring, place shop|other|online, place_text, place_hint, descr, target, curriculum[], teacher, apply link|phone|insta|visit, apply_to, refund, note)
--     양식 근거: 솜씨당·탈잉·프립·네이버 예약 등록 항목 조사(2026-09-26) — 환불 규정 사전 표시, 재료비 금액 별도 표기, 최소 인원 미달 시 전액 환불 문구 자동
--   mod_items kind 'shop_claim' / target_type 'shop_claim' 추가. 콘솔 오늘: '기다리는 신청·문의'(가게·작가·제보·문의·이벤트) 묶음 표시
-- ---------------------------------------------------------------

-- 50. 서포터 친구 초대 채팅 인정 · 60일 종료 메시지 (마이그레이션 supporter_referral_claim_end_message, 2026-09-26 대표 지시: 카톡 링크로는 구글/애플 로그인이 어려워 링크 없이도 인정)
--   claim_referral(p_inviter, p_nickname) service_role 전용: 지기 채팅 "친구 ○○ 초대해서 가입했어요" → jigi support action 'referral' 이 호출. 활동 서포터·닉네임 1명·본인 아님·추천인 없음·서포터 시작 3일 전 이후 가입
--     → referred_by + referrals(manual, pending). 친구가 프로필 완성 + 가입 다음 날 이후 로그인(auth.users.last_sign_in_at)했으면 즉시 confirmed + 20점, 아니면 기존 check_in 확정. 인정 건은 mod_items auto_done 기록
--   finalize_supporters(): 종료 알림을 등급별(미달/기본/우수)로 — 점수·보상·배송지 안내(대표가 지기 채팅으로 문의)·"점수는 기록으로 남고 더 쌓이지 않음" · MVP 확정 시 별도 알림. 보상은 1회(잡지 정기 발송 없음)
-- ---------------------------------------------------------------

-- 51. 공지·알림 정밀 타겟팅 (마이그레이션 broadcast_targeting + _fix_alias·_preview_fix_alias, 2026-09-26 대표 지시 "옵션 모두 반영")
--   broadcasts(body·channels notify|chat·link 딥링크·filter/exclude jsonb·limit_n/random_pick·schedule_at/repeat none|weekly|monthly·status scheduled|sending|sent|cancelled|test|failed·target/sent_count)
--   broadcast_segments(이름 붙인 조건) · notifications + broadcast_id / link jsonb / clicked_at(앱이 눌러 이동할 때 기록, 컬럼 UPDATE grant)
--   _bc_ids(f): 조건 한 묶음(AND). 키: dong[]·dong_like·radius{lat,lng,km}·craft·lv_crochet/lv_knit[min,max]·skills_has/any/missing·verified_has·act_level·seen_within/over(auth.users.last_sign_in_at)
--     joined_within/over·onboarded(no|any)·no_activity·active_within·supporter(active|completed|any|none)·supporter_tier[]·waitlist·author·shop_owner·shop_follow·waving·meetup_member·event{id,status}·has_ticket·feedback·yarn·item_type·stash_yarn·nickname·ids[]
--   _bc_targets(filter, exclude, limit, random): filter.groups[] 면 OR 합집합 − exclude(같은 키 + notified_within·event_applied) − 나 → 상한·무작위
--   admin_broadcast_preview(p) 인원+샘플 · admin_broadcast_send(p) 즉시/예약/테스트(나에게만) · _bc_deliver(id) 알림(+딥링크, 옛 앱용 meetup/event/shop/post_id 병행)·지기 채팅 메시지, 반복이면 다음 회차 행 생성
--   broadcast_run_due() 크론 broadcast-run-due(5분) · admin_broadcast_cancel · admin_broadcast_history(열람·클릭 수) · admin_bc_options(동네·기법·가게·이벤트·모임·글·도안·세그먼트·작품 종류)
--   jigi route 'segment'(자연어 → 조건 JSON, 콘솔이 폼에 채워 대표가 확인) · 'bc_polish'(존댓말/신규/휴면/짧게). 앱: notifications.link → openLink() (meetup·event·shop·post·pattern·view)
-- ---------------------------------------------------------------

-- 52. 작가 자격 변경 + 작가 클래스 (마이그레이션 author_eligibility_and_classes, 2026-09-27 대표 지시)
--   자격: 상급(techniques.level>=4) 이상 기법이 들어간 작품 인증 3개 이상 — author_adv_count(uid) · my_author_eligibility() {adv,total,needed} · apply_author 가 검사(기존 cert_count 3개 → 대체)
--   권한: 작가도 클래스를 연다 — shop_posts.shop_id null 허용 + check(shop_id 또는 author_id&kind='class'), RLS shop_posts_insert/update/delete_author(작가 본인, shop_id null, kind class)
--   알림: notify_on_shop_post — 가게 글은 팔로워(shop_post), 작가 클래스는 친구에게 notice + link {type:'profile', id, tab:'classes'}
--   앱: openClassForm 이 작가 모드(가게 없음 → 장소 직접 입력, shop_id null) · 프로필/마이 '클래스' 탭(loadUserClasses) · ＋·설정에 클래스 열기 · openLink profile
-- ---------------------------------------------------------------

-- 53. 클래스 신청·확정 앱 안에서 (마이그레이션 class_applications, 2026-09-27 대표 지시: 외부 링크·전화·DM 신청 금지)
--   class_applications(post_id, profile_id, status applied|accepted|rejected|cancelled, note, host_note, unique(post,profile)) · shop_posts.room_id(클래스 채팅방)
--   class_host(post) = 가게 오너 또는 작가 · apply_class(post, note): 본인 클래스·시작 지남·마감·중복·거절자 재신청 차단, 호스트에게 알림(link class_manage)
--   cancel_class_application(post): 본인 취소 + 채팅방에서 빠짐 · decide_class_application(id, accept, note): 호스트만, 최대 인원 검사, 확정 시 단체방 생성/초대 + 안내 메시지, 회원 알림(link class)
--   class_applicants(post) 호스트용 · class_app_summary(posts[]) 카드용(내 상태·확정/대기 수·room_id) · my_class_applications() 설정 › 신청한 클래스
--   앱: classBox 버튼 = 신청하기(남은 자리)/신청 완료·취소/확정·채팅방/정원 참/마감, 호스트는 [신청자 관리] 시트(확정·거절·확정 취소). 양식의 '신청 방법' 삭제(extra.apply='app'). 결제는 여전히 앱 밖
-- ---------------------------------------------------------------
--   (보강 class_payment_notice) 결제 방법 extra.pay onsite|transfer|deposit · deposit · pay_days: 확정 시 채팅방에 결제 방법·기한(KST 날짜)·환불 규정 자동 메시지 · class_applications.paid_at + mark_class_paid(id, paid) 호스트 [입금 확인] → 회원 알림 · 양식은 계좌번호 패턴 입력 차단(계좌는 채팅방에서만) · 약관 제9조의2 통신판매중개자 고지

-- 54. 마이 상단 카드 + 첫 인증 알림 (마이그레이션 first_work_nudge, 2026-09-27 대표 확정)
--   앱 renderMy: ① 내 뜨개 단계 카드(myLvCard: 종목별 5칸 막대·다음 단계까지 남은 기법) ② 지금 할 일 띠(renderMyTop: 7일 내 모임·클래스 신청/확정·받은 친구 신청·호스트의 신청 대기, 없으면 숨김) ③ 이번 주(인증·글·답글, 서포터면 구간 점수) ⑤ 내 실함 요약 ⑥ 내 가게/작가 클래스(신청 대기 배지)
--   ④ '첫 작품을 인증하면 Lv.1'은 카드 대신 알림: nudge_first_work() — 온보딩 2일 경과·인증 0·미발송이면 1회, link {type:view, view:cert} → 앱 openCert. check_in 이 호출
-- ---------------------------------------------------------------

-- 55. Connect / Host / Skill Index (마이그레이션 trait_index, 2026-09-27 대표 확정: 개수가 아닌 성향, 영어 이름, 프로필 공개)
--   profiles.idx_connect/idx_host/idx_skill(0~100)·trait(connect|host|skill|balanced|new)·idx_updated_at — 사용자 UPDATE grant 없음(서버 계산)
--   compute_trait_index(uid): Connect=답글(공감 받으면 +0.5)·누른 공감 0.5·참여한 모임 2 / Host=새 글(사진 1.5배)·연 모임 3·클래스 3 / Skill=인증 2(상급 기법 +2)·단계×3·인증 기법×0.5, 90일 안 가중 1·그 전 0.5, 100×(1−e^(−x/k)) k=12/8/12
--   trait: 활동 3개 미만 new, 최고−2등 < 15 balanced, 아니면 최고 축. refresh_my_index()(본인, 마이 열 때) · refresh_all_trait_index() 크론 trait-index-nightly 15:40 UTC
--   앱: 마이 idxcard(삼각 레이더 C/H/S + 막대) · 프로필 idxMini + 칩(MBTI 옆) · openIndexInfo 설명. 서포터즈 점수와 별개
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 56. 기법 사전 v1.4 (마이그레이션 techniques_v14) — 2026-09-28 대표 확정
--   techniques 추가 컬럼: name_ja, name_en, abbr, aliases text[], hidden, merged_into. 읽기 전용(anon·authenticated 쓰기 grant 회수)
--   코바늘: 한글 명칭 통일(中長編み 긴뜨기 · 長編み 한길 긴뜨기 · 長々編み 두길 긴뜨기 · C10 이랑뜨기 · C15 솔잎뜨기 · C27 감아뜨기 · C30 짧은 링뜨기) + 새 기법 C31~C38(세길·네길·Y/역Y·X자·삼각·칠보·되돌아 짧은뜨기·변형 구슬)
--   대바늘 B안: K07→Lv1, K11→Lv3, K26·K28→Lv5. K06(롱테일)→K01, K14(오른코 모아뜨기)→K13 '모아뜨기'로 합침 — hidden=true, merged_into. ID·행은 지우지 않음(profiles.skills·works.techniques 옛 값 호환, 앱은 hidden 제외)
--   technique_aliases: 옛 이름 + JIS 기호 94종의 한·일·영 이름(소문자·공백 제거) → 기법 ID. authenticated 읽기 정책 추가(기법 후보 AI·앱 검색용)
--   데이터 원본: resources/symbols/technique_dictionary_v1.4.json (tools/build-dict-v14.py) · 기호 라이브러리 v1.2 = 앱 SYMLIB/TECH_DRAW/TECH_VARIANTS
--   (techniques_v14_levels) compute_skill_level 이 hidden 기법을 제외. profiles.skills 의 K06→K01·K14→K13 치환 후 level_crochet/level_knit 전원 재계산. sort 는 generated(level*100+번호)라 마이그레이션에서 넣지 않음
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 57. 앱 푸시 알림 APNs (마이그레이션 push_device_tokens) — 2026-09-29
--   device_tokens(token PK, profile_id, platform, bundle=APNs 토픽(KOAP/Lab), app_version, last_seen, disabled_at, fail_count) · RLS 본인 select, 쓰기는 함수만
--   register_device_token(token, platform, bundle, version) · unregister_device_token(token) [authenticated] · push_mark(token, ok, dead) · push_payload(id) [service_role]
--   트리거 notifications_push(after insert) → pg_net → Edge Function `push-send`(x-jigi-secret). 실패해도 알림 저장은 막지 않음. 기기 토큰이 없는 회원은 호출 안 함
--   push_payload: 앱 활동 화면과 같은 문구(닉네임+kind 문장, notice/supporter 는 snippet, 이벤트는 제목 '이벤트'), badge = 안 읽은 알림 수
--   Edge Function push-send(supabase/functions/push-send): APNs HTTP/2 + 제공자 JWT(ES256, WebCrypto). 시크릿 APNS_KEY(.p8 전체)·APNS_KEY_ID·APNS_TEAM_ID·(APNS_SANDBOX=1). route 'test' = 로그인 회원이 자기 기기로 테스트, 'status'
--   iOS: @capacitor/push-notifications 8, App.entitlements(aps-environment production), AppDelegate 에 didRegister/didFail 전달. Apple Developer › Identifiers 에서 두 App ID(…knitneighbors, …knitneighbors.lab)에 Push Notifications 켜야 프로파일에 들어감
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 58. 실 브랜드 별칭 (마이그레이션 yarn_brand_aliases) — 2026-09-29 대표 지시: 쎄비·세비·Sevy 는 같은 브랜드
--   yarn_brand_aliases(brand, alias): 브랜드 표기 별칭. authenticated 읽기, 쓰기는 관리자(is_admin) 정책. 초기값 쎄비 ← 세비·Sevy·쎄비하우스·세비하우스·Sevy House·Sevyhouse
--   yarn_suggest: 매칭 키에 norm_keys + 브랜드+제품명 + 브랜드+영문 제품명 + (별칭+제품명, 별칭+영문 제품명) 포함 → "세비 로미오"·"sevy" 로도 쎄비 실이 나옴
--   새 브랜드 별칭은 이 표에 행만 추가(콘솔 화면 없음, SQL 로)
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 59. 실 색 값·여러 색 실 (마이그레이션 yarn_color_hex) — 2026-09-29 대표 확정
--   yarn_entries / yarn_stash 에 color_hex text[](1~4개 #rrggbb) · color_mode(solid|gradient|mix|melange) · color_families text[] 추가
--   트리거(yarn_entries_set_family, yarn_stash_fill): color_hex_clean(형식 맞는 것만, 최대 4) · color_families_clean(color_lexicon 에 있는 계열만) · hex 없으면 mode null
--     color_family = color_families[1](바탕색 계열) 우선, 없으면 이름으로 판정(기존) → "베이지→핑크 그라데이션"도 베이지 계열로 집계
--   yarn_log_entry: y.color_hex / color_mode / color_families 를 yarn_entries 에 기록. stash_apply_read: AI 가 읽은 color_hex(실 자체 색 추정)를 실함에 넣고(회원이 색을 고쳤으면 무시) 로그에도 전달
--   앱(docs/index.html): COLOR_FAMS(계열 16종 = 색 계열 17 − 멀티) → openColorPick 시트: 계열 칩 → 사각 팔레트(canvas, 가로 따뜻함→차가움, 세로 밝기) + 채도 슬라이더(무채색 계열은 숨김) → 이름 자동(colorAutoName: 연한/진한 × 뽀얀/쨍한 + 계열 기본 이름) + color_lexicon 표준 이름 칩으로 바꾸기
--     여러 색: 그라데이션(2~4, 순서) / 믹스·트위드(바탕 + 1~2) / 멜란지(2) — 칩은 colorCss(hex, mode)로 그림(linear / radial 점 / repeating 사선), 이름은 multiName 자동 조합
--     저장: works.yarns[].color_hex/color_mode/color_families(wYarnPayload) · yarn_stash(실함 담기·실 정보 편집 siPickColor) · 실함 → 인증(stashYarn) 복사. 사전 색 목록(yarn_colors)에서 고르면 hex 없이 이름·계열만(기존)
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 60. 실 사전 색상 실물 사진 · 낙양모사 47종 (마이그레이션 yarn_colors_photo) — 2026-09-29 대표 지시(구두 제휴, 앱에 '제휴' 표시는 하지 않음)
--   yarn_colors.photo(버킷 yarn-colors 안 경로) · color_hex text[] · color_mode — 사진이 있는 색은 앱 색 목록에 실물 사진 칩으로, 고르면 hex/mode 도 함께 저장(ydColorAt)
--   버킷 yarn-colors(공개 읽기, 관리자 쓰기). admin_yarn_color_photo(catalog, no, name, photo, hex[], mode) 관리자용 upsert
--   낙양모사: yarn_catalog 47종(verified, shop 낙양모사, source_url = 스토어 상품 페이지) + yarn_colors 1,329색(사진 1,313). 브랜드 별칭 낙양·nakyang
--   수집 도구(tools/): scrape-nakyang.py(스토어 공개 스펙·색 옵션·상세 이미지 주소 → resources/yarn/nakyang.json) → nakyang-import.py(yarn_catalog_import 용 JSON) →
--     nakyang-swatches.py(상세 이미지의 color chart 에서 타일 자동 검출 + 검수 몽타주) → 사람이 라벨 대조(map.txt) → nakyang-finalize.py(타일 160px·대표색) → upload-yarn-colors.py(demo1 임시 insert 정책으로 업로드 후 정책 삭제) → SQL upsert
--   색 이름은 스토어 옵션 그대로("9304 들꽃정원"), 차트에만 있고 옵션에 없는 색은 번호만. 폭스·썸머 라피아는 사진에 라벨 띠가 있어 hex 없음(사진만)
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 61. 실 사전 관리 도구 (마이그레이션 yarn_admin_tools) — 2026-09-29 대표: 실 사전은 핵심 자산(데이터 확보 → 추천 → 직접 판매), 콘솔에서 따로 관리
--   admin_yarn_update(jsonb): 기존 항목 + product_en·shop·source_url·season·needle_knit·needle_crochet·gauge·put_up·texture·use_tags 를 한 번에
--   yarn_colors: authenticated 에 insert/update/delete grant + 정책 yarn_colors_admin_write(is_admin) → 콘솔이 직접 색 추가·수정·삭제(사진은 버킷 yarn-colors, 관리자 쓰기 정책)
--   admin_yarn_stats(): 요약(실·확정·후보·브랜드·색·사진·회원 입력·30일·실함) + 품질(규격 없음·촉감 미정·색 없음) + 브랜드별 표 + 30일 상위 실 + 작품 종류별
--   admin_yarn_detail_stats(id): 실 한 종의 회원 입력·작품·실함·평가·이유·작품 종류·색·바늘·월별
--   콘솔 › 실 사전(VIEWS.yarns, 해시 #yarns:<탭>) — 대시보드형(2026-09-29 대표): 탭 = 대시보드 · 실 목록 · 색상 · 브랜드 · 추천·호환 · 품질 점검 · 브랜드 별칭
--     대시보드: 요약 카드 + 손볼 것 버튼 + 분포(브랜드별·굵기별·주 소재별·시즌별·촉감별·맞는 작품별, 막대 누르면 목록) + 색 계열 띠(17 계열, 누르면 색상 탭) + 30일 상위·작품 종류·브랜드별 색/사진 표
--     실 목록: 품질 필터·브랜드 탭·검색·굵기·시즌·촉감·정렬, 표(첫 색 사진 썸네일·색 수·사진 수) / 색상: 계열·브랜드·검색으로 실물 사진 격자(600개까지), 누르면 실 / 브랜드: 카드(실·색·사진·사용, 시즌·굵기·소재 분포, 빠진 것)
--     추천·호환: 속성으로 찾기(촉감·맞는 작품·굵기·소재·시즌, 클라이언트) + 기준 실의 호환 순위(yarn_similar, 앱과 같은 계산) / 품질 점검: 후보(비슷한 확정 실과 바로 합치기)·규격·촉감·작품·색·사진·출처 없음 목록
--     상세 패널: 통계 줄 · 기본 정보(판매·추천 항목 포함) · 색상 격자(사진 칩, 끌어다 놓기 업로드 160px, 번호·이름·대표색·섞임 편집, 삭제, 추가) · 합치기 · 호환 실 · 회원 입력 원문
--     브랜드 별칭 패널(yarn_brand_aliases 추가·삭제) · CSV 내보내기(실 / 색)
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 62. 실 = 제조사 제품, 판매처는 여러 곳 (마이그레이션 yarn_sellers) — 2026-09-29 대표: 회원이 어느 가게에서 샀든 같은 실로 매칭, 나중에 우리 가게도 판매처로
--   yarn_sellers(catalog_id, shop, url, price, put_up, in_stock, checked_at) unique(catalog_id, shop). authenticated 읽기, 쓰기는 관리자 정책. 기존 shop/source_url 은 첫 판매처로 복사
--   admin_yarn_merge: 판매처도 옮김(같은 가게가 이미 있으면 버림)
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 63. 쇼핑몰 4곳 실 전량 수집·등록 (마이그레이션 yarn_bulk_upsert, yarn_bulk_upsert_fix_keys, yarn_photos_apply) — 2026-09-29 대표: 쎄비·앵콜스·바늘이야기·청송뜨개실 구두 협업 완료, 더 많이·속성 누락 없이
--   admin_yarn_bulk_upsert(jsonb[{brand, product, product_en, aliases[], g, m, fibers{}, fiber_main, weight_class, season, needle_knit, needle_crochet, gauge, put_up, texture, use_tags[], shop, url, colors[{no,name}], sellers[{shop,url,price}]}])
--     같은 실 찾기: 브랜드+제품명 키가 겹치거나, 제품명 키가 겹치면서 브랜드가 같거나/비어 있거나/가게 자체 브랜드(쎄비·앵콜스·바늘이야기·청송뜨개실)인 경우 → 빈 항목만 채우고 색(번호/이름 기준 없는 것만)·판매처 추가. 없으면 verified 로 새로 등록
--   admin_yarn_photos_apply(jsonb[{brand, product, no, name, file, hex[], mode}]) → yarn_colors.photo 연결(없는 색은 추가)
--   큰 JSON 은 SQL 에 붙이지 않고 버킷 yarn-import(공개)에 올린 뒤 pg_net(net.http_get → net._http_response.content) 로 읽어 함수에 넘김
--   2026-09-30 사진: 옵션 이미지 2,732 + 색상표 타일 15,500 → 18,253장 적용(linked 15,086 · 색 추가 3,069 · 실 못 찾음 98 = 바늘이야기가 파는 낙양모사 실 4종, 낙양 사진이 이미 있어 건너뜀). Storage 키는 ASCII 만 허용 → shops-photos-ascii.py 로 md5 이름. 앵콜스 '아임울2/4 I'm'(색 0)은 낙양모사 아임울로 merge
--   임시 정책(yarn_colors_tmp_upload/update, yarn_import_tmp)은 마이그레이션 yarn_import_drop_tmp_policies 로 제거, yarn-import 버킷 비움 — 다시 대량 업로드하려면 같은 정책을 잠시 다시 만들 것
--   수집 도구(tools/): scrape-shops.py(Cafe24 3곳 + 메이크샵 1곳: 상품명·규격 표·요약·옵션(색상 묶음 제목 포함)·옵션 이미지·상세 이미지, 카테고리 회원 목록은 cats:<site>) → shops-normalize.py(키트 제외, 제조사 브랜드 추출, g/m·혼용률·권장 바늘·게이지 파싱, 카테고리→시즌·굵기·바늘·용도, 촉감 추정, 용량/콘 변형 합치기, 가게 간 같은 실 합치기) → shops-import.py(import_items.json) → shops-photos.py(옵션 이미지 or 색상표 타일 검출·자동 매칭·검수 몽타주) → upload-yarn-colors.py / upload-file.py
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 64. 실 수요 분석 (마이그레이션 yarn_demand) — 2026-09-30 대표: 브랜드가 아니라 "어떤 소재 조합 · 어떤 색 · 어떤 굵기"가 얼마나 쓰이는지. 수입·제조 판단용
--   yarn_fiber_combo(fibers jsonb, fallback): 혼용률에서 5% 이상 소재를 비율 큰 순서로 '+' 묶음 (면+아크릴). 없으면 주 소재, 그것도 없으면 '(소재 미상)'
--   admin_yarn_demand(p_days, p_craft, p_item): 작품 인증의 yarn_entries(실함 원문 제외)를 소재 조합 × 색 계열(바탕색) × 굵기(사전 규격 우선)로 집계
--     수량 = 볼 수 × 1볼 g(본인 입력 → 사전 규격 순), g 단위 입력은 그대로. 1볼 g 을 모르는 볼은 unknown_balls 로 따로 셈(합계에 섞지 않음). m 합계는 참고. 금액은 계산하지 않음
--     반환: summary · heat(소재×색) · weights · combos(상위 40) · yarns(확정 실 상위 40 + 판매처 최저 price/checked_at + 색 분포) · unmatched(미연결/후보 원문) · months(12개월) · stash/stash_heat(실함 산 g·남은 g) · items
--   콘솔 › 실 사전 › 수요 탭(yDemandHtml): 기간·종목·작품 종류 필터, 히트맵(칸 누르면 조합 표 필터), 굵기·월별·실함, 조합 순위, 실별 순위(마진 계산기 yMargin — 저장 안 함), 미연결 원문(열어서 확정/합치기), CSV
--   실 상세 › 판매처·가격: yarn_sellers.price 를 대표가 확인한 값으로 기록(checked_at 자동). 자동 수집 없음(변동·권리)
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 65. 실 매칭 2단계(규격) + 관리자 작업 큐 (마이그레이션 yarn_match_v2, yarn_match_v2_fiber_norm) — 2026-09-30 대표: 수만 명이 등록해도 줄이 아니라 '같은 실 묶음'을 한 번만 처리, 한 번 연결이 규칙이 됨
--   자동 매칭 3단계: ① 이름(브랜드 별칭+제품명 norm_keys) ② 규격 yarn_match_spec(브랜드 30 · 1볼 g ±10% 25 · m ±12% 25 · 혼용률(yarn_fiber_norm 으로 메리노울/램스울/Wool→울, 코튼→면 등 통일) 20 · 색번호 존재 15; g/m 불일치·소재 무관은 제외)
--     yarn_match_spec_one: 브랜드 알면 70점 이상, 모르면 85점 이상 + 2위와 15점 차이일 때만 확정 ③ 그래도 없으면 후보 실 생성(작품 인증) / 실패(실함) → 큐
--   stash_apply_read: 제품명을 못 읽어도 브랜드·규격·혼용률·색번호로 찾으면 성공 처리(이름은 사전 이름으로, 회원이 고친 값 우선). yarn_log_entry: 이름으로 못 찾으면 규격으로 한 번 더 → 찾으면 회원 표기를 별칭으로(yarn_add_alias: aliases + norm_keys)
--   yarn_brand_of(표기) → 사전 브랜드(카탈로그 브랜드·yarn_brand_aliases, 'nakyangyarn' 추가)
--   admin_yarn_queue(): stats(실함 줄·회원·매칭·실패·읽는 중, 인증 매칭) + groups(미연결 실함 = 이름 또는 브랜드|g|m|혼용률 md5 로 묶음, 미연결/후보 인증 원문 = norm_name 묶음; 회원 많은 순 100개, 규격 후보 3개 포함)
--   admin_yarn_queue_link(key, catalog, alias): 묶음의 모든 줄 연결 + 빈 규격 채움 + yarn_entries 기록 + 표기를 별칭으로; 인증 묶음에 후보(auto) 실이 있으면 admin_yarn_merge 로 합침. admin_logs yarn_queue_link
--   admin_stash_search(q, offset): 닉네임·실 이름으로 실함 50줄씩(회원별 보기는 검색으로만)
--   콘솔 › 회원 실함: 숫자 4장(매칭률·인증 매칭률·읽기 실패(30% 넘으면 AI 키 경고)·묶음 수) → 처리할 묶음 표(후보 버튼 70점 이상 강조 + 실 이름 검색 → 연결) → 회원·실 찾기(50줄 페이지)
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 66. 권한 전수 점검 · 회사 자산 보호 · 1급 열람 기록 · 관리자 변경 경보 (마이그레이션 security_audit_v1) — 2026-09-30 대표 지시 "마이그레이션 적용해"
--   점검 테스트: supabase/tests/permissions_test.sql (P1 남의 데이터·자산 읽기 / P2 남의 데이터·서버 계산값 쓰기 / P3 관리자·권한 상승 함수 / P4 anon). 새 마이그레이션마다 재실행, 새 테이블·함수는 한 줄씩 추가
--   자산 분류표: resources/security/data_assets.md (등급·위치·열람자·보관·열쇠별 범위)
--   ① anon: 모든 테이블·시퀀스·함수 권한 회수 + default privileges 회수, app_config select 만 (RLS 는 원래 authenticated 전용이었음 — 이중 잠금)
--   ② authenticated: truncate/references/trigger 회수. 트리거·내부 함수 실행 회수: jigi_on_shop_claim, yarn_stash_fill, yarn_add_alias, yarn_catalog_import (트리거는 EXECUTE 권한 없어도 발동함 — 확인)
--   ③ open_support_room(p_support): p_support 가 admins 에 있을 때만 (전에는 아무 회원과 1:1 방 개설 가능 = 친구·차단 우회 DM 경로)
--   ④ supporter_stats(): 관리자 또는 서비스(auth.uid() null)만, 회원은 null
--   ⑤ 회사 자산 직접 조회 차단: yarn_catalog·yarn_colors·yarn_sellers·yarn_brand_aliases select 정책 → is_admin(). 앱은 함수로만: yarn_suggest(8) · yarn_similar · yarn_popular()(uses>0 상위 12) · yarn_colors_of(catalog)(200) · yarn_catalog_name(id). 색 실물 사진 URL(버킷 yarn-colors) 은 공개 유지
--   ⑥ access_logs(actor, kind, target, n): 1급 데이터 열람 기록, 관리자 읽기·service_role 쓰기. log_access(kind, target, n) 은 grant 없음(함수 안에서만). admin_find_users(이메일) · admin_event_apps(배송지) 가 기록. 크론 access-logs-clean(매월 1일 03:30 KST) 400일 지난 것 삭제 — 안전성 확보조치 기준 '접속기록 1년'
--   ⑦ admins insert/delete 트리거 admins_alert → jigi_reminders 에 긴 경보 글(누가·무엇·언제·할 일) + jigi_remind_call('tick') 즉시 텔레그램
--   ⑧ search_path 지정: kst_date, supporter_segment, color_hex_clean, yarn_fiber_combo, yarn_fiber_norm
--   남은 것(대표): Supabase 대시보드 › Authentication › Leaked password protection 켜기 · 계정 2단계 인증 · PITR 여부 확인(Database › Backups). pg_net 스키마 이동은 호출 코드 영향으로 안 함
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 67. 실 사전 자동완성 더보기 (마이그레이션 yarn_suggest_page) — 2026-09-30 대표: "8건 보여 주고 목록 끝 '더보기'를 누르면 8건씩 더"
--   yarn_suggest_page(p_q, p_offset): yarn_suggest 와 같은 조건·순서(확인된 실 → 많이 쓴 순 → 브랜드·제품·id 로 고정) + offset, 9건 반환 → 앱은 8건 표시 + 9번째가 있으면 '더보기'
--   앱 ypSearch(q, more): ypQuery/ypOffset/ypMore 상태, 더보기는 ypSearch(ypQuery, true). yarn_suggest(8건)는 실함 편집 자동완성·이벤트 실 연결 등에서 그대로 사용
--   같이 고침: 실 고르기 목록의 '확인된 실' 칩이 제목 너비로 늘어나던 CSS(.plist>button span{display:block} 이 .vtag 에 적용) → .plist>button b .vtag inline-block
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 68. 실 게이지 구조화 (마이그레이션 yarn_gauge_struct, yarn_gauge_parse_v2, yarn_gauge_parse_v3) — 2026-10-03 대표: "이런 정보(10cm 코·단)가 있으면 AI 사이즈 조정이 정확해진다"
--   yarn_catalog.gauge_knit / gauge_crochet jsonb {needle:"4mm"|"6/0호"|"레이스 0호", sts, rows, stitch:"메리야스"|"한길긴뜨기"|…, size:"10x10"} — 기존 gauge 문장은 그대로(추가만)
--   yarn_parse_gauge(text) immutable: "N코 M단" 자리마다 구간(앞 바늘 표기 + 뒤 괄호)을 잘라 종목(대바늘/코바늘)·바늘·편물 판정, 범위(23~24코)는 앞 숫자, 한 문장에 두 종목 가능
--     바늘이야기 형식 "21코 28단(대바늘 4mm, 10cm x 10cm, 메리야스 편물)" 이 표준. 적용 결과: 바늘이야기 67/70 · 앵콜스 20/22 (나머지는 게이지가 아닌 문장)
--   낙양모사 40종: 상세 이미지의 게이지 그림(대바늘 메리야스 / 코바늘 한길긴뜨기, 10cm) 을 읽어 직접 입력(tools 없음 — 몽타주를 보고 옮김). gauge 문장도 "대바늘 3mm 29코×39단, 코바늘 3/0호 25코×14단" 로 채움
--     없는 7종: 바당 컬러웨이·솔솔·포그니(그림 없음), 퐁듀·선셋·씨씨·반딧불(이미지 404)
--   admin_yarn_set_gauge(p_id, p_knit, p_crochet, p_clear): 관리자 — 콘솔 실 상세 '대바늘 게이지 / 코바늘 게이지' 줄(바늘·코·단·편물), [문장→칸] 이 yarn_parse_gauge 로 채움. 저장 때 admin_yarn_update 뒤에 호출(p_clear=true → 빈 칸은 null)
--   yarn_spec(p_id) → jsonb {needle_knit, needle_crochet, gauge_knit, gauge_crochet, gauge, season, texture, use_tags}: 앱용(실 사전 직접 조회 금지 원칙). authenticated 만
--   앱: yarnFromDict 가 yarn_colors_of 와 함께 yarn_spec 호출 → y.spec. 실 상세 규격 띠 둘째 줄 "대바늘 3mm 29코×39단 · 코바늘 3/0호 25코×14단"(ySpecLine2), 작품 인증 게이지 칸 아래 "실 사전 기준(10cm): …" 힌트(#wGaugeHint)
--     회원이 직접 적은 works.gauge 가 항상 우선(사전 값은 works 에 저장하지 않음 — catalog_id 로 언제든 조회). 다음: knitup 뷰어 사이즈 변환이 이 값을 기본 게이지로
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 69. 도안 게이지 · 기준 실 → knitup 뷰어 사이즈 변환의 기본 게이지 (마이그레이션 pattern_gauge) — 2026-10-03 대표 "진행해"
--   patterns.gauge jsonb {sts, rows, needle, stitch, size} · patterns.catalog_id → yarn_catalog(기준 실, 지워지면 null)
--   gauge_clean(jsonb): 범위 검사(코 3~80, 단 2~150) 후 필요한 키만. author_upsert_pattern 이 p.gauge / p.catalog_id 를 받음(키가 없으면 기존 값 유지 — 옛 앱 호환)
--   pattern_gauge_ctx(p_pattern) → {craft, base{sts,rows,needle,stitch,src}, needle_mm, needle, yarn, mine[]}: 볼 수 있는 도안만(공개 또는 본인·관리자)
--     base 우선순위: 작가 게이지(author) → 기준 실의 실 사전 게이지(yarn) → 대바늘은 같은 바늘(±0.26mm) 실 사전 중앙값(needle). 코바늘 바늘 추정은 뷰어의 HOOK_GAUGE 표(짧은뜨기)
--     mine: 내 실함(yarn_stash) 중 사전 게이지가 있는 실 6개까지
--   yarn_gauge_search(p_q, p_craft): 게이지가 있는 실만 이름 검색 8건(yarn_suggest 와 같은 매칭) — 뷰어 '내 실 찾기'
--   뷰어: tools/viewer-gauge.js(= build-viewer.js 가 viewer.html 끝에 삽입) '게이지 · 완성 크기' 카드 — 기준 게이지·완성 크기, 내 게이지(스와치 입력 / 내 실함 / 실 검색) → 그대로 뜨면 크기 차이 + 같은 크기로 뜨려면 코·단 배율
--     편물이 다른 사전 게이지(예: 도안 짧은뜨기 vs 사전 한길긴뜨기)는 코만 쓰고 단은 도안 비율로 추정. 도안 코 수 구조는 바꾸지 않음(작가 원본 유지)
--     앱 ↔ 뷰어 메시지: knitup-pkg{…, gauge} · kn-yarn-q{q, craft} → kn-yarn-r{q, rows}
--   앱 도안 등록 폼(Lab): 게이지 코·단·편물 + 기준 실(yarn_suggest 검색, 고르면 yarn_spec 으로 빈 게이지 채움). 도안 상세에 '게이지 N코×M단'
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 70. 안드로이드 푸시(FCM) (마이그레이션 push_android_fcm) — 2026-10-03 대표: Firebase 프로젝트 knit-neighbors 생성
--   register_device_token: platform 'android' 면 FCM 토큰 형식([A-Za-z0-9_:-], 대소문자 유지, 32~1000자), iOS 는 그대로(16진수·소문자). 재등록 때 platform 도 갱신
--   Edge Function push-send v6: 기기별로 iOS=APNs / Android=FCM HTTP v1(서비스 계정 JWT RS256 → OAuth 토큰 50분 캐시 → messages:send). 한쪽 키가 없어도 다른 쪽은 발송
--     시크릿 FCM_SERVICE_ACCOUNT = Firebase 서비스 계정 JSON 전체(값은 어디에도 적지 말 것). 404·UNREGISTERED 는 토큰 비활성화. route status 에 fcm 여부
--   앱: p_platform 을 CAP.getPlatform() 으로, 안내 문구의 'iOS 설정' → 플랫폼별. AndroidManifest 에 POST_NOTIFICATIONS(안드로이드 13+). android/app/google-services.json 은 gitignore(빌드 PC 에만)
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 70. 안드로이드 푸시(FCM) — 위 70번 참고 (push_android_fcm)
-- 71. knitup v9 기능 이식 ① 기법 패널 ② 이어뜨기·완성 모멘트 ③ 도안 새 기법 요약 ④ 작가 대시보드 (마이그레이션 pattern_continue, author_pattern_stats) — 2026-10-10 대표 "진행해"
--   pattern_progress.done_at: 마지막 단까지 체크하면 앱이 기록(upsert, 본인 행만). 다시 체크를 풀면 null
--   my_patterns_in_progress() → [{id,title,photo,craft,level,techniques,prog,total,updated_at}] 내가 뜨는 중(prog>0, 미완성)인 공개 도안, total = 패키지 차트 단 합계. 마이 '지금 할 일' 맨 위 '이어뜨기' 줄(FULL)
--   my_pattern_stats() → {pattern_id:{saves,started,done}} 내 도안별 집계(작가 본인). 설정 › 내 도안 머리에 합계 + 도안별 줄
--   앱: openTechPanel(id)(기법 맵 'ⓘ/기호 N' 배지·도안 상세 기법 칩): 상태(할 수 있어요/지금 도전/먼저 배울 것)·설명·선행/다음 기법 칩·변형 기호·▶ 영상 보기(유튜브 검색, openExt 확인 시트)·이 기법으로 인증하기(techPanelCert → 인증 폼에 기법 선택)
--       뷰어: pvMeta/pvTotal, kn-prog 에서 prog>=total 이면 done_at 기록 + 뷰어 닫고 openPatternDone(🎉 → certFromPattern: 제목·기법 자동 / openNextChallenge: recommend_patterns) · 도안 상세: '새로 배우는 기법 N개' 카드, 버튼이 '이어뜨기 · N단까지'로
--   남은 것(후순위): 진도 뷰어 보강(도안 노트·단계 체크리스트·배색 바), 기법별 자체 영상 주소(techniques 에 열 추가 예정)
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 72. 응원·독려 메시지 체계 (마이그레이션 cheer_system_v1, cheer_system_push_payload) — resources/plans/encourage_messages.md(2026-09-27 대표 확정) → 2026-10-10 구현
--   종류: kind 'cheer' = 이정표·응원(푸시 X · 회원당 하루 1건(KST) · 종류별 1회 · 21~08시는 큐 → 08:30 발송 · 초과분은 버림 · 7일 뒤 삭제) / kind 'remind' = 실무(푸시 O, link.push='0' 이면 푸시 X) / 지기 채팅(support_msg: 지기 계정이 1:1 방에 by_ai 로)
--   profiles.last_seen_at(check_in 이 1시간 간격으로 갱신, 처음은 auth.last_sign_in_at) · cheer_log(user_id, key PK — 종류별 1회 보장, queued, body/link, sent_at) service_role 전용
--   함수: cheer_send(user, key, body, link, kind) · cheer_flush_queue() · support_msg(user, key, body) · cheer_quiet() · lv_name() · lv_stats(user, craft) · lv_of(user, craft)(앱 lvOf 와 같은 규칙: 단계의 절반 이상) · next_tech(user, craft[, level])(선행 충족 우선)
--   트리거: cheer_profile(A1 온보딩→지기 채팅 · C1 단계 상승 · C2 다음 단계까지 1개 · C3 Lv 상승 · C4 성향 확정) · cheer_post(A4 첫 글) · cheer_work(A5 첫 인증 · C5 작가 자격) · cheer_points(B3 60점 · B6 100점) · cheer_follow(F2 첫 팔로워)
--   check_in: E3(14일+ 만에 복귀 → 지기 채팅) + last_seen_at
--   크론: cheer-daily 23:30 UTC(08:30 KST) = 큐 비우기 + A2 가입 다음 날 활동 0 · B2 3일째 0점 · B5 D-2 100점 미만(지기 채팅) · B7 5일 연속 출석 · B8 7일 미출석(8일째) · B10 종료 후 7일 · D3 내 모임 D-3 참여자 0(지기 채팅) · E1 14일 미접속 · E2 30일 · F1 가게 승인 3일 소식 0 · cheer 7일 삭제
--         remind-daily 09:00 UTC(18:00 KST) = D1 모임 D-1(참여자, 푸시) · D6 클래스 전날(확정자, 푸시) · F3 신청 24h 대기(호스트, 푸시, 매일) · remind-tick */30 = D2 모임 끝 2시간 뒤 후기 요청(푸시 X)
--   finalize_supporters: B4(D-7)는 100점 미만일 때만 · push_on_notification: cheer·link.push='0' 건너뜀 · push_payload: cheer/remind 는 본문 그대로
--   앱: NTF_TEXT/NTF_ICON 에 cheer(🎉)/remind(📍) — 보낸 이는 '뜨개동네 지기', 누르면 link(view:skills/my/comm/map/cert/supporters/support, meetup, shop, class, class_manage)
--   D5 입금 기한 D-1(마이그레이션 cheer_system_d5): 클래스 extra.pay(transfer|deposit)·pay_days(확정 후 N일, 폼의 '결제 방법 › 입금 기한')로 확정일+N일이 내일이고 paid_at 없으면 신청자에게 remind(푸시). notifications.kind 제약에 cheer·remind 추가(cheer_system_kind_check — 밤 검증 때 큐에만 들어가 드러나지 않았던 누락)
--   이미 있던 것 유지: A3 nudge_first_work · A6 supporter_invite_notice · B1 · B9 · D4
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 73. knitup Studio 전용 실 사전 검색 (마이그레이션 studio_yarn_search) — 2026-10-11 대표 승인 "실행해도 돼"
--   studio_yarn_search(p_q, p_craft='crochet'): yarn_gauge_search 와 같은 매칭·정렬·8건이되 auth.uid() 검사 없음, 돌려주는 키는 name·sts·rows·needle·stitch 뿐(id·가격·판매처·색·규격·별칭 없음). 2글자 미만은 빈 배열
--   grant execute → anon·authenticated·service_role. 쓰는 곳: knitup Studio(별도 Supabase 프로젝트, anon) 계획서 실 칩·"실 ○○로" (PLAN.yarnSearch → studio_yarn_search → 실패 시 yarn_gauge_search)
--   권한 점검: permissions_test 블록 ④ 'studio_yarn_search(anon)' 기대값 8(낙양). 원본 SQL: supabase/studio_yarn_search.sql
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 74. knitup Studio → 앱 도안 전달함 (마이그레이션 studio_inbox) — 2026-10-11 대표 "네이티브 앱 대비 진행해"
--   네이티브 앱(Capacitor)은 Studio(웹)와 localStorage 를 공유하지 못해 같은 origin 핸드오프가 안 됨 → 서버 전달함.
--   studio_inbox(profile_id, code 6자리, title, meta, pkg, expires_at 10분, claimed_at): RLS 본인 select/delete, anon 직접 접근 없음
--   studio_claim_code()(authenticated) 코드 발급(본인 미사용 코드 교체, 하루 지난 행 정리) · studio_submit(code,title,meta,pkg)(anon) 코드·형식('knitup-pattern-package', charts≥1)·3MB 검사 후 저장, 실패는 false
--   studio_inbox_take()(authenticated) 7일 이내 최신 1건 돌려주고 삭제. 앱: 마이 › 내 도안 › [Studio 에서 가져오기] 시트(코드 표시·[받았는지 확인]), 로그인 때도 studioImportCheck 가 전달함을 봄 → localStorage 핸드오프로 옮겨 등록 폼 자동 채움
--   Studio: [뜨개동네에 등록] 시트 ② '앱으로 보내기' 코드 입력 → studio_submit. 원본 SQL: supabase/studio_inbox.sql. 권한 점검 P1·P4 네 줄
-- ---------------------------------------------------------------


-- ---------------------------------------------------------------
-- 75. 커머스 데모(Lab) (마이그레이션 commerce_demo_v1, 원본 supabase/commerce_demo.sql) — 2026-10-19 대표 지시: 작가 설명회용 "도안이 붙고 이렇게 영업한다"
--   실 판매(무통장): shop_products(실 사전 연결 catalog_id·가격/볼·재고·colors[{no,name,photo,hex}]=yarn_colors 실물 사진) · cart_items(본인) · orders(no 'KNyymmdd-nnnn', status pending_payment→paid→shipped→done | cancelled, items jsonb 스냅샷, 배송지=1급)
--     place_order(p_ship) 가 장바구니→가격·재고·배송비(3만 원 미만 3,000) 계산·재고 차감·주문 생성(rate_hit 5/10분) · cancel_my_order(입금 전만, 재고 복원) · my_orders()
--     관리자: admin_orders(상태, n)(log_access 'orders') · admin_order_set(id, 상태, 송장, 메모)(알림 kind notice + link view:orders, 취소 시 재고 복원, admin_log) · admin_product_upsert(jsonb, fill_colors=실 사전 색 사진 12개) · shop_stats(days)
--   도안 구매(임시 무료): pattern_purchases(profile, pattern, price·store_fee·platform_fee·tax·author_amt 스냅샷, via demo_free|demo_seed) · pattern_fee_calc(price)=판매가−스토어 30%−플랫폼 15%(스토어 공제 후)−원천징수 3.3% → 작가 지급
--     purchase_pattern(p)(공개 도안만, 중복 무시, 작가에게 알림 link view:settlement) · pattern_contents_select 정책에 '구매한 회원' 추가 · my_pattern_purchases() · author_settlement()(월별·도안별·최근 10건·다음 지급일=다음 달 15일) · admin_pattern_sales(월)
--   실함→도안: patterns_for_stash(p_stash|null) — 같은 실(catalog) > 100g당 m ±20% > 게이지 코 ±15% > 굵기 분류 이름, 도안당 최선 1건 + reason
--   Edge Function pattern-ai(verify_jwt=false, 자체 JWT 검사 + rate_hit pattern_ai 30/시간): 뷰어 'AI에게 묻기' — 도안·기준 실(yarn_spec)·내 실함(본인)·yarn_similar 후보를 <자료>로 Claude haiku 에 주고 {answer, yarns[]} 응답. 뷰어 메시지 kn-ai-q{q, ctx} → 앱 → kn-ai-r{answer, yarns, error}
--   예시 데이터: archive.demo_2026_10_09 의 도안 14개·패키지 2개 복원(표지 docs/patterns/demo-*.svg 복구, 기준 실 catalog_id 연결), demo2·demo3 작가(온보딩 완료), 상품 8개(낙양모사 꽁뜨·동화·아임울2·세븐이지·어울림·데이트·이프·Lux 5Ply, 예시 가격·재고 30), 주문 3건(demo4 입금 확인·demo5 발송·demo6 입금 대기), 도안 구매 6건(demo_seed), demo1 실함 2개(꽁뜨·세븐이지). 앱 어디에도 '제휴' 표시 없음
--   예시 도안 뷰어 패키지(2026-10-20): 14개 전부 pattern_contents 보유 — 원래 2개(코스터·수세미)뿐이라 구매해도 열 게 없던 문제. 나머지 12개는 tools/gen-demo-packages.py 가 생성(resources/plans/demo_packages.sql, 차트 kind round/row·기호 키는 PKG_SYM_TECHS 범위)
--   앱(Lab FULL 만): 마이 카드·설정 '뜨개 상점' → v-store(실 탭: 상품 그리드→색 사진 칩·수량→장바구니→주문·결제(무통장 안내)→주문 접수 시트 / 도안 탭) · 내 주문(취소) · 구매한 도안 · 도안 상세 [구매하기·무료 체험]+돈 흐름 띠 · 내 도안 '판매·정산' 카드 → 정산 시트 · 실함 '내 실로/이 실로 뜰 수 있는 도안' · 뷰어 카드 'AI에게 묻기'(tools/viewer-gauge.js)
--   콘솔 › 상점: 30일 지표 · 주문 표(입금 확인/발송(송장)/완료/취소) · 상품(실 사전 검색→색 자동) · 도안 판매·정산(작가별 수수료 분해)
--   보안: 금액·수수료·재고 서버 계산, 배송지 본인·관리자(접근 기록), anon 전부 차단. 권한 테스트에 cart/orders/purchases/products/admin 함수 줄 추가
-- ---------------------------------------------------------------

-- ---------------------------------------------------------------
-- 76. 보안 점검 2026-10-23 (마이그레이션 security_lint_2026_10_23) — 과기정통부 PHP 취약점(CVE-2026-109618/109619) 보도자료 검토 계기, 정리 문서 resources/security/advisory_2026-10_php.md
--   뜨개동네는 PHP 를 쓰지 않아 직접 영향 없음(정적 Pages + Supabase Postgres/Deno + Capacitor). 보도자료의 대응 수칙 8개를 우리 앱에 옮긴 표·사고 대응 카드는 위 문서
--   Supabase 보안 어드바이저: 오류 0. 처리한 경고 — 트리거 함수 cheer_on_*(5) 의 anon/authenticated execute 회수, search_path 미고정 함수 5개(yarn_parse_gauge·gauge_clean·cheer_quiet·lv_name·pattern_fee_calc) 고정
--   남은 경고(의도): authenticated 가 부를 수 있는 SECURITY DEFINER 함수 139개(안에서 is_admin()/auth.uid() 검사) · anon 허용 2개(studio_submit·studio_yarn_search) · pg_net 이 public 스키마 · Leaked password protection(대시보드에서 대표가 켜기)
--   npm audit fix: brace-expansion(고위험, 빌드 도구) 해결. uuid(중간, @capacitor/cli 경유)는 Capacitor 메이저 업데이트 때
-- ---------------------------------------------------------------

-- 77. 계정 삭제 유예 20일 (마이그레이션 account_deletion_grace, 원본 supabase/account_deletion_grace.sql) — 2026-11-04 대표 지시
--   profiles.deleted_at · account_deletions(user_id pk, requested_at, purge_after=+20일, hidden_post_ids, friendships jsonb, was_visible, wave_until, purged_at) — 본인 select 만, service_role 전체
--   request_account_deletion(): 글 hidden=true(목록 보관)·친구 관계 jsonb 보관 후 삭제·지도 핀 끔·deleted_at — 즉시 다른 회원에게 안 보임, 반환 = 완전 삭제 예정일
--   restore_my_account(): 20일 안에 같은 계정으로 로그인 → 앱 복구 시트 → 글·친구·핀 원상복구. 옛 delete_my_account()(즉시 삭제)는 남겨 둠(앱은 더 이상 안 부름)
--   크론 account-purge(18:30 UTC=03:30 KST): 유예 끝난 계정 있을 때만 jigi_remind_call('purge') → Edge jigi-remind route purge: Storage 6버킷 파일 정리 + auth.admin.deleteUser(cascade) + 텔레그램 보고
--   앱: 설정 › 계정 삭제 = 앱 안 시트("삭제" 입력 → 빨간 버튼) / 로그인 때 deleted_at 이면 복구 시트(복구 / 그대로 두기). privacy.html·delete-account.html 20일 보관 문구
-- ---------------------------------------------------------------

-- 78. 1기 서포터즈 중단 (2026-11-04 대표 지시, 마이그레이션 없음) — 앱 SUPPORTERS=false, 크론 supporters-finalize·supporters-room-report unschedule. 테이블·함수·트리거는 유지(다시 열 때: 스위치 true + cron.schedule 재등록 — 절 47 참고)
-- ---------------------------------------------------------------

-- 79. 콘솔 글·모임·인증 삭제 (마이그레이션 admin_delete_work_meetup, 2026-11-04 대표 "삭제 버튼이 없다") — admin_delete_work(p_work, p_reason): 연결 인증 글·yarn_entries 삭제, event_applications.work_id null · admin_delete_meetup(p_meetup, p_reason): 모임 글·후기 삭제, notifications.meetup_id null, 채팅방은 유지. 둘 다 is_admin + admin_log. 콘솔 글·모임·인증 세 탭에 [삭제] 열
-- ---------------------------------------------------------------

-- 80. 관리자 삭제 알림 (마이그레이션 admin_delete_notify, 2026-11-04 대표 지시) — admin_delete_post/work/meetup(uuid, text, p_notify boolean) 3인수 판: 삭제 전 mod_notify_delete(작성자, '글|답글|작품 인증|모임', 사유) 가 🔔 알림(kind notice, actor=지기, link view support) 삽입. 사유 비면 '커뮤니티 가이드라인에 맞지 않는 내용' 문구, 본인 것이면 알림 없음, 콘솔 삭제 흐름 = 확인 → 사유 → '작성자에게 알릴까요?' confirm. 2인수 옛 판은 남아 있음(알림 없음). mod_notify_delete 는 authenticated 에도 execute 없음(서버 함수 안에서만)
--   같은 날 admin_find_users 캐스트 수정(마이그레이션 admin_find_users_cast_fix): auth.users.email 이 varchar 라 'structure of query does not match function result type' — 콘솔 › 사용자 복구
-- ---------------------------------------------------------------

-- 81. 서포터즈 서버 스위치 (마이그레이션 supporters_off_switch, 2026-11-04) — app_config.supporters_enabled=false → supporter_of() 가 빈 행 → award_points/supporter_cheer/claim_referral/설문 점수 전부 무시(트리거는 남아 있지만 0점). supporter_cohorts.is_open=false(지기 AI '마감'). 다시 열 때: supporters_enabled='true' + is_open=true + 앱 SUPPORTERS=true + 크론 2개 재등록
-- ---------------------------------------------------------------

-- 82. 콘솔 회원 완전 삭제 (마이그레이션 admin_delete_user, 2026-11-04 대표 "정지 말고 아예 삭제") — admin_delete_user(p_user, p_reason): 관리자·본인 불가, admin_log, request_account_deletion 과 같은 즉시 숨김 + account_deletions(purge_after=now) + jigi_remind_call('purge') 로 몇 초 안에 Storage·auth 삭제(실패 시 03:30 크론 재시도). 콘솔 › 사용자 › 패널 [계정 삭제]('삭제' 입력 확인). 공지·알림 보내기 화면은 세로 3단계(누구에게 탭형 조건 / 무엇을 / 언제·보내기)로 재구성
-- ---------------------------------------------------------------

-- 83. 실 사전 삭제 (마이그레이션 admin_yarn_delete, 2026-11-04) — admin_yarn_delete(p_ids uuid[], p_reason) → 삭제 수. 색·판매처 cascade, 실함·입력 원문·도안·상품·이벤트의 catalog_id 는 set null, merged_into 참조 해제, admin_log(이름 목록). 콘솔 › 실 사전: 상세 패널 [이 실 삭제] + 목록 행 체크박스 → 하단 '선택한 실 삭제' 띠
-- 84. 실 검색 순위 (마이그레이션 yarn_suggest_brand_rank, 2026-11-04 대표 "앵콜스 검색에 앵콜스 실이 안 나옴") — 원인: 쇼핑몰 수집 때 '판매처+제품명' 키(앵콜스아임울4 등)가 norm_keys 에 들어가 398종이 '앵콜스'에 걸리고 uses 순이라 낙양모사가 앞섰음. yarn_suggest·yarn_suggest_page 정렬을 '브랜드(또는 브랜드 별칭) 일치 → 확정 → 사용 수'로. 키는 유지(판매처 이름으로도 찾히게)
-- ---------------------------------------------------------------

-- 85. 가게 삭제 (마이그레이션 shop_delete, 2026-11-07 대표 "가게를 삭제하는 기능이 빠졌다")
--   delete_my_shop(p_shop): 오너 본인. 모집 중(마감 전·시작 전)인 클래스에 확정 수강생이 있으면 거부.
--     가게·소식·클래스·신청·팔로우·열람·알림(shop_id) cascade, shop_claims.shop_id 는 set null.
--     Storage 'shops/<id>/…' 는 함수가 못 지움(Supabase protect_delete: storage.objects 직접 delete 금지) → 앱·콘솔이 rpc 전에 Storage API 로 list→remove(보강 shop_delete_fix).
--     반환 {ok,name}. 앱: 내 가게 관리 시트 맨 아래 [가게 삭제] → '삭제' 입력 확인.
--   admin_delete_shop(p_shop, p_reason, p_notify): 관리자. admin_log 'delete_shop', p_notify 면 오너에게 mod_notify_delete.
--     콘솔 › 파트너 가게 › 가게 패널 [가게 삭제]. storage 정책 shops_bucket_del_admin(관리자가 shops 버킷 삭제 가능).

-- 86. cheer_daily 서포터 알림 정지 (마이그레이션 cheer_daily_supporters_gate, 2026-11-08) — 서포터즈 중단(81) 때 점수만 막히고 밤 크론의 B2·B5·B7·B8·B10 루프는 남아 있었음(대표 계정이 active 서포터라 11-22 에 2구간 B5 발송 예정이었음). 루프 전체를 app_config.supporters_enabled 로 감쌈. 다시 열 때는 스위치만 켜면 됨

-- 87. 첫 화면 고정 공지 카드 (마이그레이션 home_notice, 2026-11-09 대표 지시) — app_config.home_notice {id, active, title, body}(anon·authenticated 읽기는 기존 정책). admin_set_home_notice(p jsonb): 관리자만, title 60·body 400자, 본문이 바뀌면 id 자동 갱신(회원이 닫은 카드가 다시 보임), admin_log 'set_home_notice'. 앱: 커뮤니티 맨 위 #homeNotice(loadHomeNotice, 닫기 = localStorage kn_notice_x). 콘솔: 공지·알림 보내기 화면 맨 위 '첫 화면 고정 공지 카드' 칸. 초기값 = 2026-11-09 개시 인사

-- 88. 자동 메시지: 숫자가 0일 때 문구 (마이그레이션 cheer_zero_counts + cheer_daily_d3_craft_fix, 2026-11-09 대표 지시) — 함수 본문의 해당 문장만 replace 로 교체(나머지 로직 그대로).
--   A1 환영(cheer_on_profile): 동네 이웃 0명이면 '{동네}의 첫 뜨개 이웃이 되셨어요 …' · E3 복귀(check_in): 모임 0개면 '다시 오셔서 반가워요 …'
--   E1 14일 미접속(cheer_daily): 새 이웃·새 모임 둘 다/이웃만/모임만/둘 다 0 네 가지 문구 · D3 참여자 0 모임: 같은 종목 이웃 0명이면 그 문장 생략
--   잠복 버그 수정: D3 의 `x.craft = r.craft` 가 enum(craft_type) = text(meetups.craft) 비교라, 3일 뒤 모임에 참여자가 0명인 날 cheer_daily 전체가 오류로 실패했을 것(지금까지 해당 사례 없어 실패 0회). `x.craft::text` 비교 + both·knitting 처리

-- 89. 첫 화면 공지: 처음 한 번은 시트 + 버튼 (마이그레이션 home_notice_sheet, 2026-11-09 대표 확정: 시안 6종 중 ③ 시트 → ① 카드)
--   app_config.home_notice 에 키 추가만: sheet(bool, 처음 한 번 아래에서 올라오는 시트) · btn(버튼 글자 20자) · link({type:'post',id} | {type:'view',view})
--   admin_set_home_notice(p): btn 이 있으면 link 필수 — view 는 map·comm·chats·my·skills·stash·cert·support 만, post 는 실제 있는 원글만(임의 URL 불가). id 는 제목·내용이 바뀔 때만 새로
--   옛 앱(1.0.2 이하)은 home_notice 자체를 안 읽고, 1.0.3 웹 초판은 새 키를 무시(카드만)
--   개시 인사 값: id 20261109-hello, 버튼 '인사 남기러 가기' → 지기 환영 글(40885c1e…). '사진 한 장 올리기'는 성급하다는 대표 의견으로 인사 답글 유도로 바꿈

-- 90. 관리자 콘솔 › 회원 관리 (마이그레이션 admin_members, 2026-11-10 대표 확정 시안)
--   _admin_member_base() : 회원 한 줄 + 묶음 판정(내부용, 누구에게도 grant 안 함). @knit.local 테스트 계정 제외. seen = greatest(last_seen_at, auth.last_sign_in_at)
--       f_incomplete 프로필 미완료 · f_dong 동네 확인 필요(지도 위치 없음 또는 동네 칸이 주소 모양) · f_inactive 3일 넘게 미접속 · f_flag 정지 또는 미처리 신고
--   _admin_member_filter(p) : 조건(seg·q·days|from/to·region=dong_code 첫 칸)에 맞는 회원 id (내부용)
--   admin_member_stats() : 오늘 가입·전체·프로필 완료율·지도에 보이는 비율 + 묶음 건수 + 지역 목록
--   admin_members(p) : 목록(정렬 created|nick|dong|seen × asc|desc, 50명씩 page) — 이메일 포함이라 log_access('members')
--   admin_member_edit(user, action, p, notify) : dong(동네·지도 핀, 200m 격자) · visible · clear_nick(뜨개이웃0000) · clear_bio — admin_log('member_edit') + (선택) 회원 🔔
--   admin_members_notify(p, body, dry) : 조건에 맞는 회원 전체에게 🔔(정지·탈퇴 대기·본인 제외, 최대 5,000) — dry=true 는 인원만 셈. admin_log('members_notify')
--   기존 admin_find_users 는 그대로(가게·도안의 오너 찾기, CSV 내보내기)

-- 91. 앱 안 '공지·새 소식' 목록 (마이그레이션 news_posts, 2026-11-10 대표 확정 시안)
--   news_posts(id, kind notice|update, version, title 60, body 1000, image_url, src unique, active, published_at, created_by)
--       RLS: authenticated 는 active 이고 published_at <= now() 인 글만 select. anon 권한 없음. 쓰기는 관리자 함수로만
--       image_url 은 https://app.knitup.co.kr/images/ 의 jpg·png·webp 파일만(check 제약 + 함수 + 앱 NEWS_IMG 세 곳에서 확인)
--   admin_news_list() : 관리자용 전체 목록(숨김 포함, 최근 200)
--   admin_news_save(p) : id 없으면 새 글, 있으면 고침(kind·version·title·body·image_url·active·published_at) — admin_log('news_save')
--   _news_from_home_notice() + 트리거 news_from_home_notice(app_config) : 첫 화면 공지(home_notice)를 '보이기'로 저장하면
--       src='home:<공지 id>' 로 같은 글이 목록에 남음(같은 id 는 한 줄, 제목·내용이 바뀌어 id 가 새로 생기면 새 줄)
--   처음 넣은 글 4건: 개시 공지(home:20261109-hello) + 업데이트 1.0.1 · 1.0.3 · 1.0.4(홈페이지 소식과 같은 문구·이미지)

-- 92. 관리자 콘솔 › 모임 관리 (마이그레이션 admin_meetups, 2026-11-10 대표 확정 시안)
--   meetups.hidden boolean default false : 운영진 숨김. 트리거 meetup_hidden_guard 가 관리자 아닌 회원의 변경을 되돌림(개설자가 API 로 풀지 못함)
--   정책 meetups_select 변경: (not hidden and (is_public or is_room_member(room_id))) or created_by = auth.uid()
--       → 숨긴 모임은 개설자와 관리자(meetups_admin_select)에게만 보임. 참여·리마인더 함수는 그대로라 숨김은 '목록에서 안 보임'까지
--   _admin_meetup_base() / _admin_meetup_filter(p) : 모임 한 줄 + 묶음 판정(내부용, grant 없음)
--       f_upcoming 예정 · f_empty 3일 안에 열리는데 참여 1명 이하(개설자뿐) · f_noreview 끝난 지 2일 지났는데 후기 0 · f_flag 숨김 또는 열린 mod_items
--       조건: seg · q(제목·장소·개설자) · region(개설자 dong_code 첫 칸) · when(week|month|past30)
--   admin_meetup_stats() : 예정 · 이번 주 · 평균 참여(최근 90일) · 끝난 모임 중 후기 비율 + 묶음 건수 + 지역 목록
--   admin_meetups(p) : 목록(정렬 starts|title|dong|joined × asc|desc, 50개씩 page)
--   admin_meetup_edit(meetup, action, p, notify) : title · starts · place(이름만, 좌표 그대로) · hidden(모임 글 posts.hidden 도 함께)
--       — notify 면 제목·일시·장소는 참여자(room_members)에게, 숨김은 개설자에게 🔔. admin_log('meetup_edit')
--   admin_meetups_notify(p, body, meetup, dry) : meetup 이 있으면 그 모임 참여자, 없으면 조건에 맞는 모임들의 개설자에게 🔔(정지·탈퇴 대기·본인 제외, 최대 2,000). admin_log('meetups_notify')

-- 93. 채팅 푸시 알림 (마이그레이션 chat_push · chat_push_support_replies, 2026-11-11 대표 지시)
--   그 전까지는 채팅 메시지에 알림이 전혀 없었다(대화방을 열어 둔 사람만 실시간으로 봄). 🔔 활동 목록(notifications)에는 쌓지 않고 푸시만 보낸다
--   chat_push_log(room_id, profile_id, sent_at) : 같은 방·같은 사람에게 60초에 한 번만 보내기 위한 기록(service_role 전용)
--   push_chat_payload(msg) : 제목(1:1 = 보낸 사람, 단체 = 방/모임 이름 + '닉네임: ')·본문 80자(사진·장소는 문구)·받을 기기 토큰. service_role 전용
--       제외: 보낸 사람 · 지기 계정 · 정지/탈퇴 대기 · 차단 관계(friendships blocked) · 20초 안에 그 방을 읽은 사람(보고 있는 중) · 60초 안에 이미 보낸 사람 · 기기 토큰 없는 사람
--   chat_push(msg) : 받을 기기가 있을 때만 pg_net 으로 Edge Function push-send {route:'chat', message_id} 호출(내부용, grant 없음). 실패해도 메시지 저장은 그대로
--   push_on_message() + 트리거 messages_push : 회원이 보낸 메시지마다 chat_push. 지기 계정이 보낸 것(환영·응원·AI 답)은 보내지 않음
--   admin_reply_support · admin_support_answer · support_deliver : 운영진이 직접 쓴 답장은 끝에서 chat_push(mid) — 회원에게 '뜨개동네 지기' 이름으로 푸시
--   my_unread_rooms() : 안 읽은 대화방 수(지기 채팅 제외) — 앱 채팅 탭 빨간 점
--   Edge Function push-send v9: route chat(훅 시크릿으로만) · 푸시 data 에 kind=chat, room, support — 1.0.5 앱은 눌렀을 때 그 대화방을 엶(이전 버전은 활동 화면)

-- 94. 콘솔 대시보드 '뜨친' 칸 + 고비 알림 (마이그레이션 admin_friend_stats · …_fix_and_milestone · friend_real_region_fix, 2026-11-11 대표 확정 시안)
--   _friend_real() : 실제 회원(@knit.local 테스트 · 지기 · 관리자 제외) + 지역 표기(시·구 단위, dong_code 가 2칸/3칸/'시|구|동' 등 섞여 있어 여기서 맞춤). 내부용
--   _friend_pairs() : 실제 회원끼리 성사(accepted)된 쌍 수. _friend_next_goal(n) : 다음 고비(10·50·100·200·300·500·1000, 그 뒤 1000마다). 내부용
--   admin_friend_stats() : pairs · week(7일) · members(뜨친 있는 회원) · waving(손 든 회원) · requests · pending · accept_pct
--       · chatted(1:1 방에서 두 사람 모두 말한 쌍) · chat_pct · same_meetup(같은 모임 방에 함께 있는 쌍) · same_dong · daily(14일) · regions(신청한 회원 기준) · next_goal
--       숫자만 돌려준다(누가 누구와 뜨친인지는 없음)
--   friend_milestone_check() + 트리거 friendships_milestone : 성사될 때 쌍 수가 고비에 닿으면 jigi_reminders 에 한 번 넣어 텔레그램으로 알림
--       (마지막으로 알린 고비는 jigi_config.friend_milestone)

-- 95. 콘솔 › 지기 문의함 '대화' (마이그레이션 admin_talk, 2026-11-11 대표 확정 시안 — 대표: 회원과의 소통이 제일 중요)
--   member_notes(profile_id pk → profiles on delete cascade, memo 1000, tags text[] 최대 8개·12자, updated_at, updated_by)
--       운영 메모·꼬리표. 관리자 함수로만 읽고 씀(authenticated 권한 없음). 회원이 탈퇴하면 함께 지워짐
--   _admin_talk_base() : 지기 1:1 방 한 줄 + 묶음 판정(내부용). 테스트 계정(@knit.local) 제외
--       지기 계정이 보낸 메시지 중 by_ai = 자동(환영·응원·AI 답), by_ai 아님 = 운영진이 직접 쓴 것
--       f_need 답장 필요(마지막 말이 회원 것 또는 waiting_admin 티켓) · f_wait 내가 보내고 기다리는 중 · f_talk 대화가 있었음(아니면 '환영 인사만') · f_unread 회원이 아직 안 읽음(last_read_at < 마지막 직접 답장)
--   admin_talk_list(p) : seg(need|wait|all|auto) · q(닉네임·동네·대화 내용) · tag · 50개씩 → counts·rows·전체 꼬리표
--   admin_talk_member(user) : 상태(손 들기·지도 공개·앱 알림·작가·정지) · 활동 12가지 수 · 모임(연 것/참여)·가게·클래스를 이름으로 · 최근 한 일 14줄(가입·기법 체크·글·댓글·인증·뜨친·모임·가게 소식·신청, ref 로 상세 연결) · 메모·꼬리표
--   admin_member_note_save(user, memo, tags) : admin_log('member_note', 꼬리표만 — 메모 내용은 로그에 남기지 않음)
--   admin_talk_send(room, body, photo, bell) : admin_reply_support 로 보내고(채팅 푸시), bell 이면 🔔 활동 알림 한 줄(link view support, push '0' = 알림 쪽 푸시는 끔)
--   admin_talk_remind(user, days) : jigi_reminders 에 넣어 N일 뒤 텔레그램으로 알림(닉네임·마지막 말·메모·콘솔 주소)

-- 96. 채팅 자동 점검 (마이그레이션 chat_scan · chat_scan_rules_fix, 2026-11-11 대표 확정 — 기본 꺼짐, 시작 절차는 resources/plans/chat_scan_rollout.md)
--   원칙: 사람은 평소에 채팅을 읽지 않는다. 규칙에 걸린 메시지만 chat_flags 에 남고, 콘솔에서는 그 메시지와 앞뒤 5줄만 열린다. 대화 전체는 사유를 적어야 열리고 기록에 남는다
--   스위치: jigi_config.chat_scan = 'on' (admin_chat_scan_set). 꺼져 있으면 트리거가 아무것도 하지 않는다
--   profiles.chat_restricted_until : 운영진의 채팅 제한. 트리거 messages_chat_restrict(before insert)가 막음(지기 채팅방은 계속 가능). 회원이 고칠 수 없음(컬럼 grant 없음)
--   chat_flags(message_id unique → messages on delete cascade, room_id, sender_id, level urgent|check|info, rules[], warn money|offapp, ai, status open|ok|actioned, resolution…)
--       service_role 전용(회원·관리자 모두 함수로만 접근)
--   _chat_rules(body, sender, room) : 돈 요구·계좌번호·앱 밖 연락·전화번호·외부 링크·성적 표현·위협·위험 표현·미성년자 보호·같은 내용 반복·욕설(bad_words)
--       가입 3일 이내면 한 단계 올림, 모임을 연 사람이 모임방에 올린 계좌는 참고, 참고가 7일에 3번 쌓이면 확인 필요
--   chat_scan_message() + 트리거 messages_chat_scan(after insert) : 지기 계정·지기 채팅방 제외. 확인 필요 이상이면 Edge Function chat-scan 호출
--   Edge Function chat-scan(verify_jwt=false, 훅 시크릿으로만) : chat_flag_ai_payload(걸린 메시지+앞 2줄, 숫자·연락처는 _chat_mask 로 가림, 닉네임 없음) → AI 위험도
--       → chat_flag_ai_apply(낮음: 확인 필요→참고·주의 문구 뗌 / 높음: 확인 필요→긴급 / 긴급이고 아직 안 알렸으면 텔레그램 문구 반환)
--   chat_warns(room) : 앱이 받는 사람에게 붙일 주의 문구(메시지 id·종류만, 보낸 사람 본인은 못 봄)
--   콘솔: admin_chat_flags(목록·오늘 숫자) · admin_chat_flag_ctx(걸린 메시지 ±5줄, log_access) · admin_chat_flag_resolve(ok|warn|restrict|suspended|caution)
--       · admin_chat_room_open(room, 사유 5자 이상 — log_access + admin_log) · admin_chat_scan_set

-- 97. 해시태그 (마이그레이션 post_tags · post_tags_guard, 2026-11-11 대표 확정 시안)
--   posts.tags text[] (GIN) : 서버가 본문에서 뽑는다 — 트리거 posts_tags(before insert or update of body, work_id, tags) → posts_set_tags()
--       post_tags(body) : 공백(또는 글 맨 앞) 뒤의 #한글/영문/숫자/_ 1~20자, 소문자, 최대 10개(주소의 /#x 는 태그가 아님)
--       작품 인증 글(work_id, 최상위)은 _work_tags(work) 도 합침: 작품 종류(가방·파우치 → 가방, 파우치) · 종목(코바늘/대바늘) · 기법 이름(띄어쓰기 없이). 최대 20개
--       회원이 tags 를 직접 넣거나 고쳐도 트리거가 본문 기준으로 다시 계산(위조 불가)
--   tag_hidden(tag) : 운영진이 숨긴 태그(추천·인기·함께 쓰는 태그에서 빠짐, 글은 그대로). authenticated 는 읽기만
--   tag_popular(limit) : 최근 60일, **회원이 본문에 직접 쓴 태그만**, 글 2개 이상(작품 인증의 자동 태그가 인기 줄을 채우지 않게)
--   tag_suggest(q, limit) : 입력 추천(자동 태그 포함, 글 수 많은 순) · tag_info(tag) : 글 수·이번 주·함께 쓰는 태그 5개
--       세 함수 모두 SECURITY INVOKER — 회원이 볼 수 있는 글만 센다(RLS 그대로)
--   admin_tags() · admin_tag_hide(tag, hide) : 콘솔 › 글·인증 › 태그

-- 98. 혹시 이 실인가요? (마이그레이션 yarn_guess · yarn_guess_confirm, 2026-11-12 대표: "1번 만들어봐")
--   _bigram_dice(a, b) : 두 글자 묶음 겹침(0~1) — 띄어쓰기·기호를 뺀 이름끼리 비교
--   yarn_guess(p_name, p_ball_g, p_ball_m, p_color_no, p_limit=3)
--       회원이 직접 적은 이름과 비슷한 **확정(verified) 실만** 최대 3개(점수 0.45 이상). 1볼 g·m·색번호가 오면 점수에 반영
--       → id, name, ball_g, ball_m, weight, fiber, fibers, uses, verified, score, photo, color_hex   (authenticated 만, 사전 테이블 직접 조회 없음)
--   yarn_guess_log(user_id, name_key, catalog_id(null = '다른 실'), created_at) : 회원이 고른 답. 회원·anon 권한 없음(service_role 만)
--   yarn_guess_confirm(p_name, p_catalog) : 답을 기록. **서로 다른 회원 2명이 같은 이름 → 같은 실**을 고르면 그 표기를 별칭으로 저장(다음부터 자동 연결). 하루 40회 제한

-- 99. 실 규격 온라인 보충 기록 (마이그레이션 yarn_web_lookup, 2026-11-12)
--   yarn_web_lookup(catalog_id pk, checked_at, result filled|partial|not_found|merged|skipped, filled jsonb, source_url, note)
--       대표 PC 의 Claude 앱 예약 작업(yarn-web-lookup-weekly, 매주 수요일 14시)이 쓴다. 회원·anon 권한 없음(service_role 만)
--       못 찾은 실(not_found·skipped)은 90일 뒤에 다시 대상이 된다

-- 100. 뜨친 생겼다 축하 이벤트 — #뜨친인증 (마이그레이션 ddeuchin_event · ddeuchin_event_log_fix · ddeuchin_event_nick_match, 2026-11-12 대표 확정 시안)
--   app_config.ddeuchin_event {active, from, until, post_id(안내용 지기 글)} : 기본 꺼짐. _ddeuchin_cfg() 가 '켜짐 + 기간 안'일 때만 값을 돌려준다
--   ddeuchin_claims(id, post_id unique, author_id, friend_id, pair, status review|ok|sent|excluded, reason, ai pass|unsure, ai_note, created_at, decided_at, sent_at)
--       pair = 두 회원 id 를 작은 것:큰 것 — 제외가 아닌 건 중에서 유일(같은 두 사람은 한 번). 회원·anon 권한 없음
--   트리거 posts_ddeuchin(after insert) → ddeuchin_on_post(): 원글 + 태그 '뜨친인증' + 이벤트 중일 때만
--       후보 = 글쓴이의 뜨친 중 (mentions 로 고른 사람) 또는 (본문에 '@닉네임'이 적힌 사람) — 새 글 쓰기 칸에는 멘션 고르기가 없어서 닉네임 글자로 맞춘다(대소문자 무시, 긴 닉네임 먼저)
--       사진 없음 / @ 없음 / 뜨친 아님 / 같은 두 분 → excluded + 글쓴이에게 이유 알림(푸시 없음). 통과하면 review + 적힌 뜨친에게 알림(누르면 지기 채팅 = '저 아니에요' 창구)
--       → pg_net 으로 Edge ddeuchin-check 호출(사진 최대 2장을 AI 가 pass/unsure 만 판별; 닉네임·id 는 안 보냄) → ddeuchin_ai_apply: pass 면 ok, 아니면 review 유지 + 텔레그램(jigi_reminders)
--       글 올리기는 어떤 경우에도 막지 않는다(exception when others then null)
--   트리거 friendships_ddeuchin(after insert or update of status) → ddeuchin_on_friend(): 이벤트 중에 뜨친이 성사되면 두 사람에게 안내 알림(link = 안내 글)
--   콘솔: admin_ddeuchin_list() · admin_ddeuchin_decide(id, pass, reason) · admin_ddeuchin_rooms(id)(두 사람의 지기 채팅방 — 쿠폰 사진을 올릴 경로) ·
--         admin_ddeuchin_send(id, photo_a, photo_b)(서로 다른 사진 2장, admin_talk_send 로 각자의 지기 채팅 + 🔔, 상태 sent) · _support_room(user)(내부용)

-- 101. 닉네임 규칙 (마이그레이션 nickname_rules, 2026-11-12 대표 확정)
--   profiles.nickname_changed_at (서버만 기록 — 회원 UPDATE grant 없음) · _nick_key(text) = 소문자 + 띄어쓰기 제거 · 인덱스 profiles_nick_key
--   트리거 profiles_nickname_guard(before update of nickname): **본인이 바꿀 때만** 검사
--       ① 가입을 마친 다른 회원(onboarded, 탈퇴 유예 아님)이 같은 키의 닉네임을 쓰면 거절  ② 가입을 마친 뒤에는 30일에 한 번(가입 과정의 첫 설정은 횟수에 안 들어감)
--       운영진·서버가 고치는 경우(auth.uid() 가 본인이 아님)는 통과. 이미 겹치던 닉네임은 그대로(바꿀 때부터 적용). 유일 제약은 아님(동시에 같은 이름을 정하는 드문 경우는 통과될 수 있음)
--   nickname_check(p_nick) → 쓸 수 있으면 null, 아니면 회원에게 보여 줄 이유(앱이 칸 아래에 표시)

-- 102. 작가는 지도 어디서나 보인다 (마이그레이션 nearby_profiles_authors_everywhere, 2026-11-12 대표 지시)
--   nearby_profiles(...) 본문만 바꿈(반환 모양 그대로 → 모든 앱 버전에 즉시 적용): 반경 안 회원 200명 + **반경 밖 작가(is_author) 300명까지** 함께 돌려준다
--       보이는 조건(지도 공개·정지 아님·가입 완료·차단 아님)은 작가도 같다. distance_m 은 지도 가운데에서의 실제 거리

-- 103. 대댓글 (마이그레이션 posts_reply_to, 2026-11-12 대표 확정 시안)
--   posts.reply_to uuid (posts.id, on delete set null) : 이 댓글이 어느 댓글에 단 답글인지. 한 단계만 쓴다
--   트리거 posts_reply_to_guard(before insert): 원글이면 비움 · 같은 글의 댓글이 아니면 비움(일반 댓글이 됨) · 대댓글에 단 답글은 그 윗댓글로 바꿔 저장
--   트리거 posts_notify_reply_to(after insert) → notify_on_reply_to(): 답글을 받은 댓글 작성자에게 'reply' 알림(글쓴이·본인·@로 불린 사람은 기존 알림이 있어 제외)
--   옛 앱은 reply_to 를 보내지 않아 지금처럼 일반 댓글. 댓글 사진은 기존 posts.photos 를 그대로 쓴다(새 칸 없음)

-- 104. 접속 기록 보완 (마이그레이션 sync_last_seen, 2026-11-13)
--   sync_last_seen() : auth.sessions 의 가장 최근 갱신 시각(refreshed_at·updated_at·created_at)으로 profiles.last_seen_at 을 채운다(10분 넘게 차이 날 때만). service_role 전용
--   크론 last-seen-sync (매시 12분). 앱의 check_in() 이 불리지 않는 옛 버전(1.0.1~1.0.6)도 접속 시각이 맞게 된다

-- 105. 말 통일: '답글' → '댓글' (마이그레이션 wording_reply_to_comment, 2026-11-13 대표)
--   push_payload · cheer_on_post · mark_solved · admin_delete_post 안의 회원에게 보이는 문구만 바꿈(동작 그대로)

-- 106. 채팅 목록 정리: 보관 · 나가기 (마이그레이션 room_archive_leave, 2026-11-13 대표 확정 시안)
--   room_members.archived_at : 보관한 시각. 그 뒤에 새 메시지가 오면 앱이 목록으로 다시 올린다(서버 값은 그대로 두고 앱이 비교)
--   room_members.left_at     : 나간 시각. 모임·클래스 방은 다시 안 보이고 푸시도 안 감, 1:1 은 그 뒤 새 메시지가 오면 그때부터의 대화만 다시 보임
--   room_archive(room, on) · room_leave(room) : 본인 것만. room_leave 는 지기 채팅 불가, 아직 끝나지 않은 모임(반복 모임 포함)·클래스 방은 거절
--   my_unread_rooms() : 나간 방 제외(1:1 은 나간 뒤 새 메시지만 셈) · push_chat_payload : 모임·클래스 방에서 나간 사람 제외
--   둘 다 '내 목록에서만' — room_members 행과 messages 는 지우지 않는다(신고·분쟁 확인용)

-- 107. 대시보드 '채팅' 칸 (마이그레이션 admin_stats_member_chat, 2026-11-13)
--   admin_stats() totals 에 키 추가: rooms_member · messages_member(지기 채팅방 제외 = 회원끼리) · rooms_support(지기 채팅방 수). 기존 rooms·messages 는 그대로

-- 108. 공방·작가 화면 개편 (마이그레이션 shop_author_page_columns · _helpers · _follow_inquiry · _notify, 2026-11-13 대표 확정 시안. 원본 supabase/shop_author_page.sql)
--   shops.cover_url · profiles.cover_url : 화면 맨 위 사진(매장 사진 / 대표작). 우리 Storage(avatars·shops 버킷) 주소만 — _own_storage_url() 검사
--       shops 는 오너가 직접 update(check 제약), profiles.cover_url 은 컬럼 grant 없이 set_author_cover(p_url) 로만(작가만)
--   profiles.author_links jsonb : 작가 링크 최대 3개(주소 배열). set_author_links(p_links) 로만 — 첫 번째는 옛 앱이 보는 author_link 에도 넣는다
--   author_follows(profile_id, author_id) : 작가 팔로우(수락 없음). RLS: 본인만 넣고 지움 · 작가(is_author)만 팔로우 가능 · 차단 관계면 불가 · 작가는 자기 팔로워를 봄
--   follower_count(kind 'shop'|'author', id) : 숫자만 돌려줌(누가 팔로우했는지는 안 나감)
--   rooms.inquiry boolean : 문의로 열린 1:1 방 표시. open_inquiry_room(kind 'shop'|'author', id) → 방 id
--       작가 또는 공개된 가게의 주인에게만 · 본인·차단·정지·탈퇴 대기 계정은 거절 · 두 사람의 1:1 방이 이미 있으면 그 방 · 새 문의방은 하루 10개까지
--       앱은 상대가 아직 아무 말도 하지 않은 문의방을 받는 쪽 목록에 보이지 않게 한다(1.0.7 부터. 옛 앱은 빈 방이 보일 수 있음)
--   notify_on_shop_post() : 작가가 클래스를 열면 팔로워에게도 'notice' 알림(뜨친은 기존 알림이 있어 제외)
--   트리거 meetups_notify_followers → notify_followers_on_meetup() : 작가가 공개 모임을 열면 팔로워에게 'notice' 알림(link meetup)

-- 109. 참가비가 있는 모임: 신청 → 개설자 확정 (2026-11-13 대표 확정 시안. 원본 supabase/meetup_apply.sql, 테스트 supabase/tests/meetup_apply_test.sql)
--   meetups.fee_note(참가비를 어디에 쓰는지 한 줄) · refund_note(취소·환불 안내 한 줄) · join_mode 'open'(바로 참여, 기본) | 'apply'(신청 → 개설자 확정)
--   meetup_applications(meetup_id, profile_id, status applied|accepted|rejected|cancelled, note) : 본인·개설자·관리자만 읽음, 쓰기는 함수로만
--   meetup_set_terms(meetup, fee_note, mode, refund) : 개설자만. 링크·계좌번호·금칙어 거절, 80자
--   meetup_apply(meetup, note) / meetup_cancel_apply(meetup) : 신청·취소(취소 뒤 다시 신청 가능, 거절된 뒤에는 불가). 개설자에게 'notice' 알림
--   meetup_app_summary(meetup) → {mine, waiting(개설자에게만)} · meetup_applicants(meetup) 개설자용 목록
--   meetup_decide(meetup, profile, accept) : 개설자만. 정원 확인 → 확정이면 room_members 추가(채팅방 입장) + 신청자에게 알림
--   트리거 room_members_meetup_gate(before insert) : join_mode='apply' 모임의 방에는 개설자와 확정된 사람만 들어온다(옛 앱의 join_meetup·친구 초대도 여기서 막힘)

-- =====================================================
-- 110. 글 수정 · 프로필에 고정 · 보관하기 (2026-11-14) — 원본 supabase/post_edit.sql (+ 마이그레이션 post_edit, post_archive_pin)
-- ============================================================
--   posts.edited_at(고친 시각 — 앱이 '수정됨' 표시) · posts.pinned_at(프로필 맨 위 고정, 회원당 3개) · posts.archived_at(보관 = 나만 보기)
--   posts/works 에는 회원용 UPDATE 정책이 없다 → 아래 함수로만 고친다(전부 security definer, authenticated 만 실행)
--   edit_post(post, body, photos, mentions) : 내 일반 글만. 댓글·모임 글·작품 인증·#뜨친인증 접수 글은 거절. 새 사진은 우리 Storage 주소만. 고치면 mod_scanned_at=null 로 되돌려 지기 검사를 다시 받는다
--   edit_work(post, title, note, photos, add_techniques, add_custom) : 내 작품 인증만. 기법은 추가만(빼기 불가 — works_apply_cert 가 단계를 다시 계산). 실·바늘은 고치지 않음. 이벤트 인증(works.event_id)·뜨친인증 접수 글은 거절
--   post_pin(post, on) : 3개까지, 숨겨진 글 불가 · post_archive(post, on) : hidden=true + archived_at (기존 '숨긴 글은 글쓴이만 봄' 규칙 사용), 고정은 풀림
--   트리거 posts_archive_guard(before update of hidden) : 운영진·신고가 보관 글을 숨기면 archived_at 을 지워 회원이 다시 공개하지 못하게, 숨김 해제가 닿으면 보관 상태 유지

-- ============================================================
-- 111. 모임 수정 · 클래스 변경 알림 · 작품 인증의 실·바늘 수정 (2026-11-14) — 원본 supabase/meetup_class_edit.sql (+ 마이그레이션 meetup_class_edit, edit_work_yarn)
-- ============================================================
--   대표 확정: 참가비·수강료는 신청자가 있어도 바꿀 수 있다. 일시·장소·비용이 바뀌면 참여자·신청자에게 앱이 자동으로 알린다(notifications kind 'notice' → 푸시)
--   meetup_edit(meetup, title, place, starts_at, is_public, body, lat, lng, photos, extra) → {ok, notified, changes} : 개설자만. create_meetup 과 같은 칸 +
--       extra.fee_note/refund_note/join_mode. 링크·계좌번호·금칙어 거절, 정원은 지금 참여 인원보다 적게 못 함, 일시를 바꿀 때만 '지금 이후' 검사.
--       모임 글(posts)의 본문·사진·edited_at, 채팅방 이름도 함께 고침. 일시·장소·참가비가 바뀐 경우에만 방 참여자 + 확인 대기 신청자에게 알림
--   트리거 shop_posts_class_changed(after update of extra) : 클래스의 일시(extra.starts_at)·장소·수강료/재료비가 바뀌면 신청자(applied·accepted)에게 알림.
--       호스트는 기존 정책(shop_posts_update_owner/author)으로 직접 고친다. shop_posts.edited_at 추가
--   edit_work_yarn(post, yarn_line, yarn_meta) : 내 작품 인증의 실·바늘·게이지·완성 크기·작품 종류. 정리 규칙은 create_work 와 같음.
--       실함 차감을 되돌렸다가(stash_restore) 새 값으로 다시 차감, 이 작품의 yarn_entries 는 지우고 새로 기록(사전 uses 도 맞춤). 이벤트·뜨친인증 접수 글은 거절

-- ============================================================
-- 112. 실 데이터 점검 뒤 고침 (2026-11-14) — 마이그레이션 yarn_color_keep_and_stats
-- ============================================================
--   create_work · edit_work_yarn : 실마다 color_hex(#RRGGBB 4개까지) · color_mode · color_families 도 정리해서 저장
--       (그 전에는 저장 목록에서 빠져 works.yarns·yarn_entries 에 색 코드가 남지 않았다 — 실함에서만 남았음. 이전 인증 27건은 복구 불가)
--   admin_yarn_stats : '최근 30일 많이 쓴 실'·'30일 기록 수'에서 실함에 담은 기록(source='stash')을 뺌. 수요 탭(admin_yarn_demand)은 처음부터 빼고 있었음
--   정리: 실 이름 칸에 작품 이름을 적어 생긴 후보 4건(북커버·파우치·스크런치·행잉트리, 연결된 실함·인증 없음) 삭제 — admin_logs yarn_cleanup

-- ============================================================
-- 113. 실 이름 검토 줄이기 (2026-11-14) — 마이그레이션 yarn_auto_merge (+ jigi yarn() 개정)
-- ============================================================
--   yarn_auto_merge(from, into, reason) → boolean : service_role 전용(지기 밤 정리가 부름). 후보(status auto)를 확정 실에 합친다.
--       함수 안에서 조건을 다시 확인: 같은 브랜드(후보의 brand 가 비어 있으면 이름이 그 브랜드·별칭으로 시작해야 함) + 1볼 g 가 둘 다 있고 10% 안 + m 는 둘 다 있을 때 10% 안.
--       합치는 내용은 admin_yarn_merge 와 같고 admin_logs 에 yarn_merge(auto:true) 로 남는다

-- ============================================================
-- 114. 동네 자동 보정 (2026-11-14) — 마이그레이션 dong_autofix + Edge Function dong-fix
-- ============================================================
--   대상: 프로필은 끝냈는데 지도 위치(location)가 없는 회원(옛 앱에서 동네를 글자로만 적은 경우). 테스트 계정(@knit.local) 제외
--   크론 dong-fix(매시 20분, 대상이 있을 때만) → dong_fix_call() → Edge dong-fix(x-jigi-secret)
--   dong_autofix_candidates() / dong_autofix_apply(profile, tried, ok, note, name, code, lat, lng) : service_role 전용.
--       apply 는 위치가 아직 비어 있고 동네 글자가 그대로일 때만 고치고(200m 격자 중심), admin_logs member_edit(auto:true) + dong_fix_log 에 남긴다
--   dong_fix_log(profile_id pk, tried, ok, note, tried_at) : 같은 글자는 30일 동안 다시 시도하지 않음. 관리자만 조회

-- ============================================================
-- 115. 말 바꾸기 '작품 인증' → '완성작품 인증' (2026-11-14) — 마이그레이션 rename_work_cert_wording
-- ============================================================
--   서버가 내보내는 안내·오류 문구만(함수 9개: create_meetup, apply_author, link_work_event, cheer_daily, admin_delete_work, admin_talk_member, edit_post, edit_work, edit_work_yarn). 동작 변화 없음

-- ============================================================
-- 116. 뜨친 신청 다시 알리기 (2026-11-15) — 마이그레이션 friend_request_remind
-- ============================================================
--   friendships.reminded_at 추가. friend_request_remind() : 3일 넘게 대기 중이고 아직 다시 알리지 않은 신청마다 받는 사람에게
--       notifications kind 'remind'(푸시 O) 한 건 — "○○ 님의 뜨친 신청이 기다리고 있어요", link {type:'profile', id:신청한 사람}. 신청마다 한 번만
--   크론 friend-remind 매일 10:30 UTC(19:30 KST). 탈퇴 예정·정지·차단 관계는 제외, 60일 넘은 신청은 보내지 않음

-- ============================================================
-- 117. 실 촬영 두 장 + 질감 (2026-11-15) — 마이그레이션 stash_two_photos_texture (+ Edge read-band v15)
-- ============================================================
--   yarn_stash.band_photo2(띠지 뒷면 사진, 버킷 bands 의 내 폴더) · yarn_stash.texture jsonb {halo: none|light|fuzzy, twist: tight|loose|none, shape: plain|boucle|chenille|tape|cord, thickness: fine|medium|bulky}
--   band_photo = 첫 장(실 전체 + 띠지 앞면), band_photo2 = 둘째 장(띠지 뒷면 가까이). 옛 앱은 band_photo 한 장만 올린다(그대로 동작)
--   stash_apply_read : 띠지에 색 이름이 없으면 사진에서 본 색 이름(color_guess)을 쓰고, texture 를 허용 값만 골라 저장('texture' 를 회원이 고쳤으면 유지)
--   read-band : 사진 한 장 또는 두 장을 한 번에 읽는다. 실 자체의 대표색(color_hex)·색 이름(color_guess)·질감(texture)을 새로 읽음


-- ============================================================
-- 118. 채팅방 배경 테마 (2026-11-15) — 테이블·함수 변경 없음, app_config 값 하나
-- ============================================================
-- app_config.chat_theme = {id, active, from, until, img, bg, dark}
--   img  : 이 저장소 Pages 의 chat-themes/*.svg 만(앱 CT_IMG 가 검사 — 임의 URL 은 무시)
--   from/until : 이 기간에만 적용(없으면 제한 없음). bg = 그림이 뜨기 전 바탕색(#rrggbb). dark = 어두운 배경(바깥 글자 밝게)
-- 켜기/끄기·기간·그림 교체는 이 값만 바꾸면 됨(앱 심사 불필요, 앱은 30분에 한 번 다시 읽음)
-- insert into public.app_config(key, value) values ('chat_theme', '{"id":"xmas2026","active":true,"from":"2026-11-20T00:00:00+09:00","until":"2027-01-01T00:00:00+09:00","img":"https://yesbeyesnono.github.io/knit-neighbors/chat-themes/xmas2026.svg","bg":"#22384A","dark":true}')
--   on conflict (key) do update set value=excluded.value;

-- ============================================================
-- 119. 실 = 브랜드 / 실 이름 나누기 (2026-11-15) — 원본 supabase/yarn_brand_split.sql
-- ============================================================
-- schema 119 (2026-11-15): 실 = 브랜드 / 실 이름 나누기
-- 이름(name·raw_name)은 지금처럼 '브랜드 + 제품명' 한 줄로 남기고(옛 앱·매칭 호환), 브랜드를 따로 한 칸 더 저장한다.
-- 앱은 yarn_brands() 로 확정 실의 브랜드 목록(+별칭)을 한 번 받아, 이름 앞부분을 브랜드와 맞춰 화면에서 나눈다(옛 기록도 그대로 나뉨).

-- 1) 실함에 브랜드 칸
alter table public.yarn_stash add column if not exists brand text;
grant insert (brand), update (brand) on public.yarn_stash to authenticated;

-- 2) 브랜드 목록: 확정 실만, 실 수 + 별칭. 로그인 회원만(실 사전 본체는 계속 직접 조회 불가)
create or replace function public.yarn_brands()
returns table(brand text, n integer, aliases text[])
language sql stable security definer set search_path = 'public'
as $$
  select c.brand, count(*)::int,
         coalesce((select array_agg(a.alias order by a.alias) from public.yarn_brand_aliases a where a.brand = c.brand), '{}'::text[])
  from public.yarn_catalog c
  where c.status = 'verified' and c.merged_into is null and coalesce(btrim(c.brand), '') <> ''
  group by c.brand
  order by 2 desc, 1;
$$;
revoke all on function public.yarn_brands() from public, anon;
grant execute on function public.yarn_brands() to authenticated;

-- 3) 완성작품 인증의 실 기록에 brand 를 남긴다(저장 목록에 한 줄 추가) · 볼밴드 읽기 결과의 brand 를 실함에 남긴다
do $do$
declare d text; f regprocedure;
  a constant text := $s$'color_mode', case when q.y->>'color_mode' in ('solid','gradient','mix','melange') then q.y->>'color_mode' end,$s$;
  b constant text := $s$color_mode = case when 'color' = any(edited) or v_hex is null then color_mode else 'solid' end,$s$;
begin
  foreach f in array array['public.create_work(text,text[],text[],text,text,text[],jsonb)'::regprocedure, 'public.edit_work_yarn(uuid,text,jsonb)'::regprocedure] loop
    d := pg_get_functiondef(f);
    if position($s$'brand', nullif(left(btrim(q.y->>'brand')$s$ in d) > 0 then continue; end if;
    if position(a in d) = 0 then raise exception 'anchor not found in %', f; end if;
    execute replace(d, a, a || E'\n      ' || $s$'brand', nullif(left(btrim(q.y->>'brand'), 40), ''),$s$);
  end loop;
  d := pg_get_functiondef('public.stash_apply_read(uuid,jsonb,boolean)'::regprocedure);
  if position($s$brand = case when 'brand' = any(edited)$s$ in d) = 0 then
    if position(b in d) = 0 then raise exception 'anchor not found in stash_apply_read'; end if;
    execute replace(d, b, b || E'\n    ' || $s$brand = case when 'brand' = any(edited) then brand else coalesce(nullif(left(btrim(p_json->>'brand'), 40), ''), brand) end,$s$);
  end if;
end $do$;

-- 4) 이미 담긴 실함: 사전에 연결된 실은 사전의 브랜드, 아니면 볼밴드에서 읽은 브랜드
alter table public.yarn_stash disable trigger yarn_stash_fill;
update public.yarn_stash s set brand = c.brand from public.yarn_catalog c
 where s.catalog_id = c.id and s.brand is null and c.status = 'verified' and coalesce(btrim(c.brand), '') <> '';
update public.yarn_stash set brand = left(btrim(read_json->>'brand'), 40)
 where brand is null and coalesce(btrim(read_json->>'brand'), '') <> '';
alter table public.yarn_stash enable trigger yarn_stash_fill;

-- ============================================================
-- 120. 작가 신청 자격: 상급(4단계) → 전문(5단계) 기법 인증 3개 (2026-11-15 대표)
-- ============================================================
-- author_adv_count(p_user): t.level >= 4 → t.level >= 5. apply_author·cheer_on_work·cheer_on_profile 의 문구도 '전문(5단계) 기법'으로. 이미 작가인 회원은 그대로

-- ============================================================
-- 121. 완성작품 인증의 기법 근접 사진 (2026-11-15)
-- ============================================================
-- works.tech_photos jsonb = [{photo, techniques:[id…], memo}] (최대 3장). 회원이 고른 값(판별 결과 아님)
-- work_set_tech_photos(p_post uuid, p_items jsonb) returns integer — 본인 인증만, 그 인증에 올린 사진·그 인증의 기법만 받아 저장. authenticated 만 실행
-- (정의는 마이그레이션 work_tech_photos 참고)

-- ============================================================
-- 122. 테스트 계정 모래상자 (2026-11-15)
-- ============================================================
-- profiles.is_test boolean default false (서버만 바꿈) — demo1~6 = true
-- is_test_user(uuid) returns boolean (stable, security definer, authenticated 만)
-- posts_select 정책: 글쓴이가 테스트 계정이면 보는 사람도 테스트 계정일 때만 보임(운영진은 posts_admin_select 로 봄)
--   using ( ((not hidden) or author_id = auth.uid()) and not is_blocked(auth.uid(), author_id)
--           and exists (select 1 from profiles p where p.id = posts.author_id and p.suspended_at is null
--                        and (not p.is_test or is_test_user(auth.uid()))) )
-- 모임(meetups)·작품(works)·실 기록은 아직 나누지 않음

-- ============================================================
-- 123. 콘솔: 회원 상세에서 지기 대화 시작 (2026-11-15)
-- ============================================================
-- admin_talk_room(p_user uuid) returns uuid — 관리자만. 그 회원의 지기 채팅방(_support_room)을 찾아(없으면 만들어) 돌려줌

-- ============================================================
-- 124. '직접 뜬 것이 아님' 신고 자동 처리 (2026-11-15) — 원본 supabase/report_cases.sql
-- ============================================================
-- schema 124 (2026-11-15 대표 지시): "직접 뜬 것이 아님(fake)" 신고 자동 처리
-- 신고가 들어오면 ① 작성자에게 지기 채팅으로 확인 요청(다른 각도·뜨는 중 사진) ② 신고자에게 접수 안내
-- 작성자가 사진을 보내면 AI(Edge report-flow)가 원래 사진과 비교해 의견만 붙여 **대표에게 넘긴다**(대표: 처음엔 나한테 넘겨) → 콘솔 신고함의 글 상세에서 [그대로 두기]/[숨기기]
-- 3일 동안 답이 없으면 글을 임시로 숨기고(지기 AI 단독 권한 = 임시 숨김까지) 양쪽에 안내 + 텔레그램 보고. 경고·제한·정지·인증 취소·삭제는 여전히 대표만
create table if not exists public.report_cases (
  id bigint generated always as identity primary key,
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'ask' check (status in ('ask','review','ok','hidden','closed')),
  asked_at timestamptz not null default now(),
  due_at timestamptz not null default now() + interval '3 days',
  replied_at timestamptz, reply_msg bigint, verdict jsonb,
  hidden_by_case boolean not null default false,
  decided_by text, closed_at timestamptz, created_at timestamptz not null default now()
);
create unique index if not exists report_cases_open_post on public.report_cases(post_id) where status in ('ask','review','hidden');
alter table public.report_cases enable row level security;
revoke all on public.report_cases from anon, authenticated;
grant select on public.report_cases to authenticated;
grant all on public.report_cases to service_role;
drop policy if exists report_cases_admin_select on public.report_cases;
create policy report_cases_admin_select on public.report_cases for select to authenticated using (public.is_admin());

-- 지기 채팅으로 자동 안내 한 줄('지기 AI'로 표시) + 🔔 알림(푸시)
create or replace function public._jigi_say(p_user uuid, p_body text)
returns void language plpgsql security definer set search_path = 'public'
as $$
declare sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e'; rid uuid;
begin
  if p_user is null or p_user = sup then return; end if;
  rid := public._support_room(p_user);
  insert into public.messages(room_id, sender_id, body, by_ai) values (rid, sup, p_body, true);
  insert into public.notifications(recipient_id, actor_id, kind, snippet, link)
    values (p_user, sup, 'notice', left('지기가 메시지를 보냈어요: '||regexp_replace(p_body, '\s+', ' ', 'g'), 200), jsonb_build_object('type','view','view','support'));
end $$;
revoke all on function public._jigi_say(uuid, text) from public, anon, authenticated;

-- 신고가 들어오면 사건을 열고 양쪽에 안내
create or replace function public.report_case_on_report()
returns trigger language plpgsql security definer set search_path = 'public'
as $$
declare po record; cid bigint; ttl text;
begin
  begin
    if new.reason::text <> 'fake' then return null; end if;
    select p.id, p.author_id, p.parent_id, p.hidden, coalesce(nullif(w.title,''), nullif(left(regexp_replace(coalesce(p.body,''), '\s+', ' ', 'g'), 20), ''), '올리신 글') as title
      into po from public.posts p left join public.works w on w.id = p.work_id where p.id = new.post_id;
    if not found or po.parent_id is not null or po.author_id = new.reporter_id then return null; end if;
    select id into cid from public.report_cases where post_id = new.post_id and status in ('ask','review','hidden');
    if cid is null then
      insert into public.report_cases(post_id, author_id) values (new.post_id, po.author_id) returning id into cid;
      perform public._jigi_say(po.author_id, '안녕하세요, 뜨개동네 지기예요. 올려 주신 「'||po.title||'」 사진에 대해 확인 요청이 들어와 여쭤봐요. 직접 뜨신 작품이라면 다른 각도의 사진이나 뜨는 중에 찍은 사진을 한 장만 이 채팅으로 보여 주실 수 있을까요? 3일 안에 답이 없으면 글은 잠시 숨겨 둘게요.');
    end if;
    perform public._jigi_say(new.reporter_id, '신고해 주셔서 고마워요. 말씀하신 글은 지금 작성자에게 확인하고 있어요. 확인이 끝나면 결과를 다시 알려 드릴게요.');
  exception when others then null;
  end;
  return null;
end $$;
drop trigger if exists post_reports_case on public.post_reports;
create trigger post_reports_case after insert on public.post_reports for each row execute function public.report_case_on_report();

-- 작성자가 지기 채팅에 답하면: 열린 사건이 있을 때 Edge report-flow 를 부른다(사진 비교 → 대표에게 넘김). 지기 AI 1차 응대(support)는 그대로 함께 돈다
create or replace function public.support_on_message()
returns trigger language plpgsql security definer set search_path = 'public'
as $$
declare sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e'; cid bigint; v_secret text;
begin
  begin
    if new.sender_id <> sup and exists (select 1 from public.room_members m where m.room_id = new.room_id and m.profile_id = sup)
       and exists (select 1 from public.rooms r where r.id = new.room_id and r.kind = 'direct') then
      perform public.jigi_call('support');
      select id into cid from public.report_cases where author_id = new.sender_id and status in ('ask','review','hidden') order by id desc limit 1;
      if cid is not null then
        update public.report_cases set replied_at = now(), reply_msg = new.id where id = cid;
        if new.photo_url is not null then
          select value into v_secret from public.jigi_config where key = 'hook_secret';
          perform net.http_post(url := 'https://thfcrodfaitzrzlrxyir.supabase.co/functions/v1/report-flow',
            body := jsonb_build_object('case', cid, 'msg', new.id),
            headers := jsonb_build_object('Content-Type','application/json','x-jigi-secret', v_secret), timeout_milliseconds := 30000);
        end if;
      end if;
    end if;
  exception when others then null;
  end;
  return null;
end $$;

-- AI 의견 저장 + 대표에게 텔레그램 (Edge report-flow 가 service_role 로 부름)
create or replace function public.report_case_review(p_case bigint, p_verdict jsonb)
returns void language plpgsql security definer set search_path = 'public'
as $$
declare c record; ttl text; nick text;
begin
  select * into c from public.report_cases where id = p_case and status in ('ask','review','hidden'); if not found then return; end if;
  update public.report_cases set status = case when status = 'hidden' then 'hidden' else 'review' end, verdict = p_verdict where id = p_case;
  select coalesce(nullif(w.title,''), left(coalesce(p.body,''), 20)), pr.nickname into ttl, nick from public.posts p left join public.works w on w.id = p.work_id join public.profiles pr on pr.id = p.author_id where p.id = c.post_id;
  insert into public.jigi_reminders(due_at, text) values (now(), '[신고 건 · 대표 확인 필요] 「'||coalesce(ttl,'')||'」(작성자 '||coalesce(nick,'')||')에 "직접 뜬 것이 아님" 신고가 있었고, 작성자가 지기 채팅으로 사진을 보내 왔습니다.'||E'\n\n'||
    'AI 가 원래 올린 사진과 새로 보낸 사진을 비교한 의견(참고용, 틀릴 수 있음):'||E'\n'||
    '· 같은 작품인가: '||coalesce(p_verdict->>'same','판단 못 함')||E'\n'||'· 원래 사진이 AI·광고 사진처럼 보이는가: '||coalesce(p_verdict->>'ai_like','판단 못 함')||E'\n'||'· 이유: '||coalesce(p_verdict->>'reason','(없음)')||E'\n\n'||
    '대표님이 하실 일: 콘솔 › 오늘 › 신고함에서 이 글을 열면 맨 위에 [직접 뜬 것 확인 · 그대로 두기] / [숨기기] 버튼이 있습니다. 누르면 작성자와 신고자에게 결과 안내가 자동으로 가고 신고가 닫힙니다. 작성자가 보낸 사진은 콘솔 › 지기 문의함의 대화에서 볼 수 있습니다.'||E'\n'||'https://yesbeyesnono.github.io/knit-neighbors/admin.html#reports');
end $$;
revoke all on function public.report_case_review(bigint, jsonb) from public, anon, authenticated;
grant execute on function public.report_case_review(bigint, jsonb) to service_role;

-- 결정 실행(공용): ok = 그대로 두기(숨겨져 있었으면 다시 보이게) / not ok = 숨기기. 양쪽에 안내하고 신고를 닫는다
create or replace function public._report_case_close(p_case bigint, p_ok boolean, p_by text, p_why text)
returns void language plpgsql security definer set search_path = 'public'
as $$
declare c record; r record; was boolean;
begin
  select * into c from public.report_cases where id = p_case and status in ('ask','review','hidden'); if not found then raise exception '이미 끝난 건이에요'; end if;
  select hidden into was from public.posts where id = c.post_id;
  if p_ok then
    if c.hidden_by_case and was then update public.posts set hidden = false where id = c.post_id; end if;
    perform public._jigi_say(c.author_id, '보내 주신 사진 잘 확인했어요. 직접 뜨신 작품으로 확인되어 글은 그대로 둘게요. 번거롭게 해 드려 죄송하고, 협조해 주셔서 고맙습니다.');
    for r in select distinct reporter_id from public.post_reports where post_id = c.post_id loop
      perform public._jigi_say(r.reporter_id, '신고해 주신 글은 확인을 마쳤어요. 작성자가 다른 사진을 보내 주어 직접 뜬 작품으로 확인했어요. 살펴 주셔서 고맙습니다.');
    end loop;
  else
    if not coalesce(was,false) then update public.posts set hidden = true where id = c.post_id; end if;
    if p_why = 'timeout' then
      perform public._jigi_say(c.author_id, '확인 요청에 답이 없어 글을 잠시 숨겨 두었어요. 다른 각도의 사진이나 뜨는 중 사진을 이 채팅으로 보내 주시면 확인하고 다시 보이게 할게요.');
    else
      perform public._jigi_say(c.author_id, '확인 결과 직접 뜬 작품으로 보기 어려워 글을 숨겨 두었어요. 뜨개동네의 완성작품 인증은 직접 뜬 작품만 올려 주세요. 다른 의견이 있으면 이 채팅으로 알려 주세요.');
    end if;
    for r in select distinct reporter_id from public.post_reports where post_id = c.post_id loop
      perform public._jigi_say(r.reporter_id, case when p_why = 'timeout' then '신고해 주신 글은 작성자의 답이 없어 우선 숨겨 두었어요. 덕분에 동네가 더 믿을 만해졌어요. 고맙습니다.' else '신고해 주신 글은 확인을 마치고 필요한 조치를 했어요. 덕분에 동네가 더 믿을 만해졌어요. 고맙습니다.' end);
    end loop;
    insert into public.mod_actions(actor, action, target, before, after) values (p_by, 'hide_post', c.post_id::text, jsonb_build_object('hidden', coalesce(was,false)), jsonb_build_object('hidden', true, 'case', p_case, 'why', p_why));
  end if;
  update public.post_reports set reviewed_at = now() where post_id = c.post_id and reviewed_at is null and (p_ok or p_why <> 'timeout');
  update public.report_cases set status = case when p_ok then 'ok' when p_why = 'timeout' then 'hidden' else 'closed' end,
         hidden_by_case = (not p_ok), decided_by = p_by, closed_at = case when p_why = 'timeout' and not p_ok then null else now() end where id = p_case;
end $$;
revoke all on function public._report_case_close(bigint, boolean, text, text) from public, anon, authenticated;

-- 콘솔 버튼(관리자)
create or replace function public.admin_report_case_decide(p_case bigint, p_ok boolean)
returns void language plpgsql security definer set search_path = 'public'
as $$
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다'; end if;
  perform public._report_case_close(p_case, p_ok, 'admin', 'decided');
  perform public.admin_log(case when p_ok then 'report_case_ok' else 'report_case_hide' end, 'report_case', p_case::text, '{}'::jsonb);
end $$;
revoke all on function public.admin_report_case_decide(bigint, boolean) from public, anon;
grant execute on function public.admin_report_case_decide(bigint, boolean) to authenticated;

-- 3일 동안 답이 없으면 임시 숨김(매시)
create or replace function public.report_case_tick()
returns integer language plpgsql security definer set search_path = 'public'
as $$
declare c record; n int := 0; ttl text; nick text;
begin
  for c in select * from public.report_cases where status = 'ask' and replied_at is null and due_at < now() loop
    perform public._report_case_close(c.id, false, 'ai', 'timeout');   -- mod_actions.actor 는 'ai'|'admin' 만 n := n + 1;
    select coalesce(nullif(w.title,''), left(coalesce(p.body,''), 20)), pr.nickname into ttl, nick from public.posts p left join public.works w on w.id = p.work_id join public.profiles pr on pr.id = p.author_id where p.id = c.post_id;
    insert into public.jigi_reminders(due_at, text) values (now(), '[신고 건 · 자동 처리 보고] 「'||coalesce(ttl,'')||'」(작성자 '||coalesce(nick,'')||')에 "직접 뜬 것이 아님" 신고가 있어 작성자에게 사진을 요청했지만 3일 동안 답이 없어 **글을 임시로 숨겼습니다**. 작성자와 신고자에게 안내를 보냈습니다.'||E'\n\n'||'숨김은 임시 조치입니다. 작성자가 나중에 사진을 보내면 다시 알려 드리고, 콘솔 › 신고함의 글 상세에서 [직접 뜬 것 확인 · 그대로 두기]를 누르면 글이 다시 보입니다. 경고·인증 취소 같은 추가 조치가 필요하면 대표님이 직접 정해 주세요. 되돌리기: 콘솔 › 지기 AI 관리 › 기록.');
  end loop;
  -- 답은 왔는데(글자만) 사진이 없어 계속 열려 있는 건: 기한이 지나면 대표에게 한 번 알림
  for c in select * from public.report_cases where status = 'ask' and replied_at is not null and due_at < now() and coalesce(verdict->>'nudged','') = '' loop
    update public.report_cases set verdict = coalesce(verdict,'{}'::jsonb) || '{"nudged":"1"}'::jsonb where id = c.id;
    insert into public.jigi_reminders(due_at, text) values (now(), '[신고 건 · 대표 확인 필요] "직접 뜬 것이 아님" 신고 건에서 작성자가 지기 채팅에 답은 했지만 사진은 보내지 않은 채 3일이 지났습니다. 답 내용은 콘솔 › 지기 문의함에서 볼 수 있습니다. 콘솔 › 신고함의 글 상세에서 [그대로 두기] 또는 [숨기기]를 정해 주세요.'||E'\n'||'https://yesbeyesnono.github.io/knit-neighbors/admin.html#reports');
  end loop;
  return n;
end $$;
revoke all on function public.report_case_tick() from public, anon, authenticated;
select cron.unschedule('report-case-tick') where exists (select 1 from cron.job where jobname = 'report-case-tick');
select cron.schedule('report-case-tick', '7 * * * *', $$select public.report_case_tick()$$);

-- 오늘(11-15) 손으로 안내를 보낸 미피 인형 건을 사건으로 등록(안내는 이미 보냈으므로 다시 보내지 않음)
insert into public.report_cases(post_id, author_id, asked_at, due_at)
select 'da81f326-e4e8-407c-8c89-50de187dc87b', '4612d2c0-36ee-4667-bc20-64d607950806', '2026-11-15 11:35:30+09', '2026-11-18 11:35:30+09'
where exists (select 1 from public.posts where id = 'da81f326-e4e8-407c-8c89-50de187dc87b')
  and not exists (select 1 from public.report_cases where post_id = 'da81f326-e4e8-407c-8c89-50de187dc87b');

-- ============================================================
-- 125. 사용법 묶음 (2026-11-15) — 테이블·함수 변경 없음, app_config 값 하나
-- ============================================================
-- app_config.guides = {"topics":[{"id","title","sub","emoji","bg":"#rrggbb","cards":[{"img":"cert-1","title","body","btn","link":{"type":"view","view":"cert"}}]}]}
--   img  : 이 저장소 docs/guides/<이름>.svg 의 이름만(소문자·숫자·-). link : 앱 openLink 가 아는 종류만(view: cert·skills·events·author·wave·meets·stash·support·map·comm·my …)
-- 주제를 더하거나 문구를 고치려면 이 값만 바꾸면 됨(앱 심사 불필요). 처음 값 = 완성작품 인증 5장

-- ============================================================
-- 126. 공지·새 소식 글의 버튼 (2026-11-15)
-- ============================================================
-- news_posts.btn text, link jsonb(type: view|post|event|meetup). 첫 화면 공지(home_notice)의 btn·link 를 _news_from_home_notice 가 함께 복사

-- ============================================================
-- 127. 가게 핀도 지도 어디서나 (2026-11-15, 마이그레이션 shops_everywhere)
--   app_config.shops_everywhere = true 인 동안 nearby_shops 가 거리와 상관없이 공개 가게 전부(가까운 순 200개)를 돌려준다.
--   끄려면 update app_config set value='false' where key='shops_everywhere'; (예전처럼 반경 안만)
-- ============================================================

-- ============================================================
-- 128. 초대·안내 (2026-11-15, 마이그레이션 partner_invites — 원본 supabase/partner_invites.sql)
--   partner_invites: 대표가 회원이 아닌 작가·공방께 보낸 초대 기록(이름·메모·보냄·연결된 회원). 관리자 함수로만 접근
--   partner_guides: 작가 지정·가게 공개 순간 보낸 사용법 안내 기록(한 사람·종류당 한 번). seeded=이 기능 전부터 작가·가게(안 보냄)
--   _partner_guide_send(user, kind): 지기 채팅(messages.card {type:guide,url,label}) + 🔔 notice(link view support). 승인 알림이 방금 갔으면 🔔 생략
--   트리거(커밋 때 실행): profiles_partner_guide(is_author 켜짐) · shops_partner_guide(오너 있는 가게가 공개됨)
--   partner_guide_nudge(): 크론 partner-guide-nudge 매일 10:00 KST — 안내 3일 뒤 대표 사진(가게는 매장 사진)이 없으면 remind 한 번(link view author_page/shop_edit)
--   콘솔: admin_partner_list() · admin_partner_invite(kind,name,memo) · admin_partner_invite_set(id, op[sent|unsent|link|unlink|memo|delete], val)
-- ============================================================

-- ============================================================
-- 129. 가입 단계 기록 (2026-11-15, 마이그레이션 onboard_step)
--   profiles.onboard_step smallint: 가입(프로필 만들기) 몇 단계까지 갔는지 1~4. 가입을 마친 뒤에는 바뀌지 않음
--   onboard_step(p_step): 본인 것만, 큰 값으로만 갱신(authenticated). 콘솔 회원 › 프로필 미완료에 '미완료 · N단계'로 표시
-- ============================================================

-- ============================================================
-- 130. 가게 소식 링크 (2026-11-16, 마이그레이션 shop_post_link)
--   shop_posts.link text: 외부 링크 한 개. check shop_posts_link_chk = https 주소 · 300자 이내 · kind 가 class 가 아닐 때만
-- ============================================================

-- ============================================================
-- 131. 정리 (2026-11-16, 마이그레이션 cleanup_20261116 — 전체 점검 3단계)
--   drop table push_tokens(옛 푸시 토큰, 0줄) · drop index meetups_room_id_idx(중복)
--   크론 cron-log-clean 매일 03:50 KST: cron.job_run_details 의 14일 지난 줄 삭제
--   트리거 함수 posts_archive_guard·report_case_on_report 의 실행 권한 회수
--   _friend_next_goal·_bigram_dice·post_tags·_own_storage_url·_chat_mask 에 search_path 고정
-- ============================================================

-- ============================================================
-- 132. 초대한 분의 가입 알림 (2026-11-16, 마이그레이션 partner_invite_watch — 원본 supabase/partner_invite_watch.sql)
--   partner_invites.keys text[]: 이름 말고 더 찾아볼 낱말(인스타그램 계정 등). 콘솔 화면에는 아직 입력 칸이 없음(SQL 로 넣음)
--   partner_invite_hits(invite_id, profile_id, via nickname|email): 이미 알린 쌍. 관리자·회원 접근 없음(service_role 만)
--   partner_invite_watch(): 크론 partner-invite-watch 10분마다 — 회원과 연결하지 않은 초대(profile_id null)마다
--     닉네임이 이름·낱말을 포함하거나(공백 무시, 2자 이상) 닉네임(3자 이상이고 그 낱말 길이의 절반 이상)이 이름에 들어 있거나, 영문 낱말(영숫자 5자 이상)이 이메일 앞부분에 들어 있으면
--     jigi_reminders 에 한 번 넣어 텔레그램으로 알림(닉네임·가입 시각만, 이메일은 적지 않음). 테스트 계정·탈퇴 계정 제외
-- ============================================================

-- ============================================================
-- 133. 완성작품 인증: 확인 뒤 게시 · 하루 1개 · 뜨개 이야기 (2026-11-16 대표 확정 시안 cert_review_v3, 마이그레이션 work_review — 원본 supabase/work_review.sql)
--   works: review_status(pending|fix|approved|rejected, 기본 approved = 이전 인증은 그대로) · review_note · reviewed_at/by · submitted_at · review_alerted_at · fix_reminded_at
--          took(1d|3d|1w|2w|1m|long = 걸린 시간) · knowhow(뜨기 노하우 500자) · regret(아쉬운 점 300자)
--   create_work: 하루 1개(KST 날짜, 테스트 계정 제외) · pending 으로 넣음 · 글은 hidden=true(본인만 보임) · 접수 알림(notice, 푸시 없음). 옛 앱도 같은 함수라 그대로 적용
--   RLS works_select: 승인된 것 또는 본인 것만(관리자는 works_admin_select)
--   승인된 것만 세도록 고친 함수: works_apply_cert(인증 개수·기법·활동 레벨) · author_adv_count · my_author_eligibility · create_meetup(모임 열기 자격) · cheer_on_work(첫 인증 축하·작가 신청 안내는 승인 순간)
--   트리거: works_apply_cert(… update of techniques, review_status) · cheer_work_approved(update of review_status) · works_resubmit(보완 요청 받은 인증을 본인이 고치면 pending 으로)
--   work_set_story(p_post, {took,knowhow,regret}): 본인 인증만(authenticated)
--   콘솔: admin_work_queue(p_tab pending|fix|done) · admin_work_review(p_work, approve|fix|reject, p_note) — 승인 = works approved + posts.hidden=false·created_at=now() + 알림. 보완·반려는 사유 필수 + 알림. admin_log
--   크론: work-review-alert(15분마다, 올린 지 3분 지난 새 대기 → 텔레그램) · work-review-daily(09:00 KST, 하루 넘은 대기 → 텔레그램 / 보완 요청 3일 뒤 회원에게 remind 한 번)
-- ============================================================

-- ============================================================
-- 134. 앱 시작 공지 여러 개 (2026-11-16 대표 확정 시안 notice_carousel_v2, 마이그레이션 home_notices — 원본 supabase/home_notices.sql)
--   app_config.home_notices = [{id, active, kicker, title, body, img(events/… 만), btn, link}] — 새 앱(1.0.9~)의 넘겨 보는 팝업. 처음 값: 뜨친 이벤트 · 완성작품 인증 안내(link view certguide)
--   옛 앱은 app_config.home_notice(하나)를 계속 읽음 — 그대로 둠
--   admin_home_notices_toggle(p_id, p_active): 관리자만, 공지 하나를 켜고 끔 + admin_log. 문구·그림 변경은 SQL
-- ============================================================

-- ============================================================
-- 135. 뜨친 인사 알림 (2026-11-16 대표 지시, 마이그레이션 friend_chat_nudge — 원본 supabase/friend_chat_nudge.sql)
--   friendships.chat_nudged_at: 알린 시각(한 쌍에 한 번)
--   friend_chat_nudge(): 크론 friend-chat-nudge 매일 10:00 KST — 수락 뒤 24시간이 지났고(60일 안) 둘 사이 채팅 메시지가 하나도 없으면 양쪽에 remind 알림
--     한 사람에게 하루 한 건(여러 명이면 "○○ 님 외 N명" + 채팅 목록 링크, 한 명이면 상대 프로필 링크). 탈퇴·정지·차단·지기 계정 제외. 문구는 가볍게, 이벤트 안내 없음
-- ============================================================

-- ============================================================
-- 136. 콘솔 자동 메시지 화면용 (2026-11-16, 마이그레이션 admin_auto_jobs — 원본 supabase/admin_auto_jobs.sql)
--   admin_auto_jobs(): 관리자만 — 예약 작업(cron.job) 이름·주기·켜짐 여부·마지막 실행 시각과 결과. 콘솔 › 알리기 › 자동 메시지의 상태 칸에 씀
-- ============================================================

-- ============================================================
-- 137. 실 굵기 추정 (2026-11-16 대표 지시, 마이그레이션 yarn_weight_est — 원본 supabase/yarn_weight_est.sql)
--   yarn_catalog.weight_est boolean: 1볼 길이(m)가 없어 굵기를 못 정한 실 281종에 권장 바늘(대바늘 우선, 없으면 일본식 코바늘 호수)로 굵기를 추정해 넣고 true
--   트리거 yarn_catalog_weight_from_spec(BEFORE UPDATE OF ball_g, ball_m): 추정이던 실에 1볼 g·m 이 들어오면 그 값으로 굵기를 다시 정하고 false 로(m_per_100g 는 계산 칸이라 g·m 으로 직접 계산)
--   콘솔 실 목록 굵기 칸에 "바늘로 추정" 표시 · 대시보드 굵기별 카드에 추정 개수
-- ============================================================

-- ============================================================
-- 138. 가게 소식 댓글·좋아요 (2026-11-16 대표 확정 시안 activity_shopnews_v1, 마이그레이션 shop_post_comments — 원본 supabase/shop_post_comments.sql)
--   shop_posts.like_count · comment_count: 트리거 shop_post_counts 가 셈
--   shop_post_comments(post_id, author_id, body 1~300자): RLS — 읽기는 차단 관계가 아니고 글이 보이는 회원, 지우기는 본인·가게 주인·관리자. 쓰기 권한 없음(함수로만)
--   shop_post_likes(post_id, profile_id): 본인 것만 읽기, 쓰기는 함수로만
--   shop_post_comment(p_post, p_body): 소식 글만(클래스 불가) · 링크·계좌번호·금칙어 거름 · 하루 40개 · 가게 주인에게(주인이 쓰면 그 글에 댓글 쓴 분들에게) notice 알림(link shop)
--   shop_post_like(p_post, p_on) → 좋아요 수
-- ============================================================

-- ============================================================
-- 139. 시작 공지 v2 (2026-11-17 대표 확정, 마이그레이션 home_notices_v2 — 원본 supabase/home_notices_v2.sql)
--   app_config.home_notices_v2: 1.0.10 부터 먼저 읽는 목록. 처음 값 = home_notices 의 두 장 + 미미살롱 연희점 소식(그림 app.knitup.co.kr/images/notice-mimisalon.jpg, link {type:shop,id,post})
--   admin_home_notices_toggle(p_id, p_active): 두 목록(home_notices · home_notices_v2) 모두에서 같은 id 를 켜고 끔
-- ============================================================

-- ============================================================
-- 140. 콘솔 › 회원 실 현황 (2026-11-17 대표 확정 시안 console_stash_v3, 마이그레이션 yarn_overview — 원본 supabase/yarn_overview.sql)
--   admin_yarn_overview(p_days): 관리자만. 실함(yarn_stash, 테스트 계정 제외)과 완성작품 인증에 쓴 실(yarn_entries source=work, 승인된 인증만 · 인증이 지워져 남은 익명 기록 포함)을 한 번에 집계
--     tiles(요약) · months(최근 12달, 실의 계절별 담은 볼·쓴 양 g·작품 수 — 기간과 무관) · items(작품 종류별 쓴 양) · yarns(실별 한 줄 최대 600: 담은 회원·볼·남은 볼 / 쓴 작품·쓴 양·주로 만든 것 / 색 6개 / 12달 쓰임)
--     쓴 양 g = 볼 수 × 1볼 무게(본인 입력 → 사전 규격). 1볼 무게를 모르는 것은 g 에 넣지 않고 g_unknown 으로 셈. 계절 = 실 사전의 season(여름·겨울·사계절, 없으면 미정)
--   콘솔: 메뉴 '회원 실함' → '회원 실 현황'. 탭 한눈에 · 실별 보기 · 정리할 것(옛 처리할 묶음, admin_yarn_queue 그대로) · 회원 찾기(admin_stash_search 그대로). 화면 코드 svOverHtml·svYarnsHtml·svQueueHtml·svFindHtml, 스타일은 sv 로 시작
--   '담은 실'은 실함에 넣은 날 기준(판매·구매 기록은 없음). 실이 많아지면 yarns 의 12달 쓰임(실마다 달별 조회)이 느려질 수 있음 — 그때 달별 집계를 한 번에 뽑도록 바꿀 것
-- ============================================================

-- ============================================================
-- 141. 콘솔 › 실 사전 빠르게 열기 (2026-11-17 대표 지시, 마이그레이션 yarn_color_summary — 원본 supabase/yarn_color_summary.sql)
--   admin_yarn_color_summary(): 관리자만. 색 전체(3만여 개) 대신 실마다 색 수·사진 수·첫 사진 + 계열별 개수만 돌려줌(약 0.2초 · 120KB)
--   콘솔: 대시보드·목록·품질은 이 요약만 씀. 색 전체는 '색상' 탭을 열 때 한 번만 받음. 탭을 바꿀 때는 받은 데이터 재사용, [새로고침] 버튼으로 다시 받기
-- ============================================================
-- 142. 오늘의 추천 뜨친 (2026-11-17 대표 확정 시안 friend_recommend_v3, 마이그레이션 friend_rec — 원본 supabase/friend_rec.sql)
--   profiles.rec_off(회원이 직접 켜고 끔) · 표 friend_recs(회원·날짜마다 한 줄, 직접 조회 불가 — 함수로만)
--   _friend_rec_score(a,b): 항목 13개 점수(기법·작품 종류·단계·다음에 익힐 기법·실·시간·뜨친 찾는 중·초보 환영·함께 아는 뜨친·모임·요즘 활발·MBTI·거리) · _friend_rec_make(회원, 날짜): 후보 40명 중 합계 1등을 적어 둠(하루에 한 사람이 3명에게까지만 추천됨, 30일 안에 같은 사람 다시 안 나옴)
--   friend_rec_today(): 앱 카드 · friend_rec_reasons(상대): 두 사람을 소개한 이유(받은 쪽에는 한쪽 이유 제외). 함수의 search_path 는 public, extensions(PostGIS)
--   friend_request_remind(): 3일 → 24시간 뒤, 문구 '○○ 님이 인사를 기다리고 있어요 “인사말”', cron friend-remind 를 30 0-12 * * *(09:30~21:30 KST 매시 30분)로
-- ============================================================

-- ============================================================
-- 143. 실 정보 되묻기 — 지기 채팅으로 묻고 답을 받아 실 사전에 채움 (2026-11-17 대표 지시, 마이그레이션 yarn_ask — 원본 supabase/yarn_ask.sql · Edge supabase/functions/yarn-ask)
--   yarn_asks(profile_id, work_id, items, status asked|done|unknown|expired, turns, answer, result): 관리자 열람만
--   yarn_ask_check(work, force): 인증이 승인될 때(트리거 works_yarn_ask) 쓴 실이 사전에 '후보'로만 있고 브랜드·1볼 g·m·소재가 비면 _jigi_say 로 한 번 물음
--     · 한 인증에 한 번 · 회원마다 jigi_config.yarn_ask_cooldown_days(7)에 한 번 · 열린 질문이 있으면 건너뜀 · 14일 뒤 닫힘
--   support_on_message: 열린 실 질문이 있는 회원의 답은 Edge yarn-ask 가 먼저 봄(실 이야기가 아니면 지기 1차 응대로 넘김). 신고 사건이 열려 있으면 지금처럼
--   yarn_ask_apply(ask, answer): 값 범위 검사 → 확정 실과 맞으면(브랜드+이름 또는 브랜드+규격) 그 기록만 연결 / 아니면 후보의 빈 칸만 채움(같은 후보를 다른 기록도 쓰면 새 후보) / 모르면 닫음
--     회원에게 가는 말은 이 함수의 고정 문구뿐. 확정(verified) 실은 고치지 않음. 바꾼 내용은 yarn_asks.result
--   스위치 jigi_config.yarn_ask = on|off — **처음 값 off, 대표가 켜라고 할 때 켠다**
-- ============================================================
-- 144. 어떤 뜨친을 찾으시나요? (2026-11-18 대표 확정 시안 friend_want_v2, 마이그레이션 friend_want — 원본 supabase/friend_want.sql)
--   profiles.rec_want(text[] 3개까지: near·level·same·senior·junior·cross·time·chat) · rec_want_text(50자) · rec_want_ai(Edge Function friend-want 가 적음) · rec_want_at · friend_recs.rerolls
--   _friend_rec_score: 고른 조건에 맞는 항목 1.5배(want 표시) · 새 항목 junior(내가 알려 줄 수 있는 초보)·wtext(글에서 읽은 작품 종류)·cross(다른 종목, 142 뒤 추가)·match(서로 찾는 것이 맞음 +30)
--   friend_want_set(조건, 글): 저장(링크·연락처·금칙어 막기) · friend_rec_refresh(): 오늘의 추천 다시 고르기(하루 2번, 이미 인사했으면 그대로) · friend_rec_today(): 이유가 {t, want} · friend_rec_reasons(): {reasons, looking}
--   admin_friend_wants(): 콘솔 › 찾는 뜨친(고른 조건 비율 · 모르는 조건 묶음 · 직접 쓴 글 200건 · 최근 7일 추천/인사 수)
-- ============================================================
-- 145. 추천 뜨친 주 1회 알림 (2026-11-18 대표 지시, 원본 supabase/friend_rec_weekly.sql)
--   friend_recs.pushed_at · friend_rec_weekly(): 최근 30일 접속 + 지난 7일 신청 없음 + 추천 켬 → 그날의 추천 한 명을 알림(remind, 링크 = 그 사람 프로필). cron friend-rec-weekly 0 1 * * 6(토 10:00 KST)
-- ============================================================
-- 146. 앱 시작 카드에 회원의 완성작품 (2026-11-19 대표 확정 시안 start_works_v4, 마이그레이션 start_works — 원본 supabase/start_works.sql)
--   works.feature(콘솔 승인 화면의 체크, 기본 켬)·featured_at · profiles.feature_off(회원 설정)
--   트리거 works_feature_on_approve: 확인 대기 → 승인되는 순간 featured_at 을 적고 회원에게 알림('오늘의 완성작품에 올랐어요'). 같은 회원은 7일에 한 번, 하루 12건까지(넘으면 다음 날 0시)
--   start_works(): 승인한 날 + 다음 날의 작품 묶음(3건이 안 되면 최근 7일에서 채움) · admin_work_feature(인증, 켬/끔): 승인 전에 콘솔이 부름
-- ============================================================

-- ============================================================
-- 147. 완성작품 인증 판단 기록 (2026-11-19 대표 지시: 직접 보고 적은 내용을 데이터로 → 나중에 자동 집행, 마이그레이션 work_reviews — 원본 supabase/work_reviews.sql)
--   work_reviews: 승인·보완 요청·반려 한 번마다 한 줄(그때의 인증 모습 snapshot · 나간 글 note · 대표 원문 raw_note · 고른 사유 reason · AI 다듬기 ai_used · 몇 번째 판단 round). 회원·관리자 직접 접근 없음
--   admin_work_review: 인자 그대로, 끝에 기록 한 줄 + 결과에 review(기록 번호) / admin_work_review_meta(p_review, p_meta): 콘솔이 원문·사유를 덧붙임
--   _work_review_snap(p_work): 기법·단계·사진 수·기법 표시 수·이야기 길이·회원 단계 등(회원이 쓴 긴 글은 길이만). 옛 판단은 admin_logs 에서 옮김(source=backfill, 모습은 옮긴 날 기준)
--   콘솔 › 인증 확인: [AI로 다듬기](jigi 의 cert_polish) — 대표가 적은 메모를 회원에게 보낼 글로. 보내는 것은 [보완 요청]·[반려] 버튼으로만
-- ============================================================

-- ============================================================
-- 148. 인증 확인 '지기에게 시키기' (2026-11-19 대표 지시, 마이그레이션 work_reviews_ai_action — 원본 supabase/work_reviews_148.sql)
--   콘솔 › 인증 확인: 대표가 어떻게 처리할지 말로 적으면 지기 AI(jigi 의 cert_order, Haiku 5.5)가 처리 방법(보완 요청·반려·승인)과 회원에게 보낼 글을 제안 → 대표가 [이대로 …]를 눌러야 실행(승인은 대표만 — AI 는 제안만)
--   work_reviews.ai_action(제안한 처리) 추가 · admin_work_review_meta 가 ai_action 도 받음 · raw_note 는 대표가 적은 말 그대로(800자)
--   [AI로 다듬기] 버튼(147)은 이것으로 바꿈 — jigi 의 cert_polish 길은 남겨 둠(쓰는 화면 없음)
-- ============================================================

-- ============================================================
-- 149. 승인할 때도 회원에게 한마디 (2026-11-19 대표 지시, 마이그레이션 work_review_approve_note — 원본 supabase/work_reviews_149.sql)
--   admin_work_review(…, 'approve', p_note): 글이 있으면 승인 알림이 "「작품」 완성작품 인증이 커뮤니티에 올라갔어요. {글}" 로 나간다(없으면 지금 문구). work_reviews.note 에도 남김
--   콘솔: 직접 쓰기 칸에 적고 [승인 · 게시]를 눌러도 함께 가고, '지기에게 시키기'가 승인 + 전할 말을 제안하면 [이대로 승인하고 보내기]
-- ============================================================
--   (2026-11-19 덧붙임, DB 변경 없음) 콘솔 › 인증 확인의 '지기' 대화 창: jigi 의 cert_talk — 사진(공개 주소 4장까지)과 인증 정보를 함께 보고 대표와 문답, 처리안(action·message)을 내고,
--   대표가 분명히 시키면 run=true → 콘솔이 대표 이름으로 admin_work_review 실행. run 은 ① 바로 앞에서 보여 준 처리·글 그대로일 때 ② 글 없는 승인일 때만(콘솔에서도 한 번 더 확인). cert_order·cert_polish 길은 남겨 둠(쓰는 화면 없음)
-- 150. 일반 글에 짧은 영상 (2026-11-19 대표 확정 시안 post_video_v1 A안, 마이그레이션 post_video — 원본 supabase/post_video.sql)
--   보관함 videos(공개 · 50MB · mp4/mov/webm · 내 폴더에만 올리고 지움) · posts.video = {url, poster, dur, w, h}
--   트리거 posts_video_guard: 내 폴더의 우리 저장소 주소만 · 30초까지 · 일반 글만(댓글·모임·인증·후기 거절) · 하루 10개. 첫 장면 사진은 posts.photos 의 첫 장(옛 앱·지기 점검용)
-- ============================================================
-- 151. 글의 영상: 지울 때 파일도 지우기 · 고치기에서 영상 바꾸기 (2026-11-19 대표 지시, 마이그레이션 post_video_clean — 원본 supabase/post_video_clean.sql)
--   표 storage_trash(지울 파일 목록, 회원 접근 불가) · 트리거 posts_video_trash(글 삭제·영상 바뀜 → 옛 영상·첫 장면 사진을 목록에)
--   storage_trash_due(): 목록에 오른 지 10분 지났고 지금 어떤 글에서도 쓰지 않는 것 · cron storage-sweep 10 * * * * → jigi_remind_call('sweep') → Edge Function jigi-remind 의 sweep 이 Storage API 로 삭제
--   post_video_set(글, 영상|null): 내 일반 글의 영상을 바꾸거나 뺌(주소·길이는 posts_video_guard). jigi-remind 의 계정 삭제(purge)에 보관함 videos 추가
-- ============================================================
-- 152. 글의 영상을 Cloudflare Stream 으로 (2026-11-19 대표: 큰 영상도 자동 압축, 마이그레이션 post_video_stream — 원본 supabase/post_video_stream.sql)
--   표 video_uploads(Stream 영상 id · 올린 회원, 회원 접근 불가) · posts.video = {cf, poster, dur, w, h}(옛 {url} 도 받음)
--   posts_video_guard: cf 는 video_uploads 에서 주인 확인 · posts_video_trash/storage_trash_due: bucket 'cf' · video_uploads_orphans(): 글에 붙지 않은 채 하루 지난 영상을 지울 목록에
--   Edge Function video-upload(create = 바로 올리는 주소, finish = MP4 켜기) · jigi-remind sweep 이 Cloudflare 에서 삭제 · 열쇠 CF_STREAM_TOKEN(대표가 넣음)
-- ============================================================
-- 153. 모임이 열리면 가까운 회원에게 알리기 (2026-11-19 대표 확정 문구 A안 · 5km, 원본 supabase/meetup_nearby.sql)
--   meetups.nearby_notified_at · meetup_nearby_notify(): 지기 점검을 통과한 공개 모임을 5km 안의 회원(최근 30일 접속)에게 한 번(remind, 링크 = 모임), 08~22시에만, 한 사람 하루 2건까지. 알린 뒤 모임을 연 회원에게 '○명에게 알렸어요'(notice)
--   cron meetup-nearby */10 * * * *
-- ============================================================

-- ============================================================
-- 154. 기법이 추가돼도 뜨개 단계가 내려가지 않게 (2026-11-19 대표 결정, 마이그레이션 tech_extra — 원본 supabase/tech_extra.sql)
--   techniques.extra(나중에 추가한 기법): 체크하면 한 것으로 세지만 단계 기준(절반)의 모수에는 넣지 않는다 · compute_skill_level · lv_stats 가 이 규칙으로
--   앱은 다음 스토어 버전(1.0.10 빌드)부터 같은 규칙(lvStats · techBoard). 새 기법(걸러뜨기 K31 · 아이코드 K32 · 방안뜨기 C39, 시안 tech_new3_v1)은 그 버전이 스토어에 나온 뒤 extra=true 로 등록
-- ============================================================

-- ============================================================
-- 155. 새 기법 3개 — 걸러뜨기(K31, 대바늘 2단계) · 아이코드(K32, 대바늘 3단계) · 방안뜨기(C39, 코바늘 3단계) (2026-11-20 대표 지시, 마이그레이션 tech_new3 — 원본 supabase/tech_new3.sql)
--   extra = true 로 등록(단계 기준에는 넣지 않음). 등록 앞뒤로 회원 579명의 대바늘·코바늘 단계가 그대로인 것을 확인
-- ============================================================

-- ============================================================
-- 156. 뜨친 인증을 통과시키면 그 글에 지기가 축하 댓글 (2026-11-20 대표 확정 문구, 마이그레이션 ddeuchin_pass_comment — 원본 supabase/ddeuchin_pass_comment.sql)
--   admin_ddeuchin_decide: 통과 때 지기 계정으로 댓글 한 번(다시 통과해도 두 번 달지 않음). 문구의 날짜는 이번 이벤트 것
-- ============================================================

-- ============================================================
-- 157. 완성작품 인증 — "어떻게 뜬 작품인가요?" 도안 · 영상 · 수업 · 창작 (2026-11-20 대표 확정 시안 cert_pattern_v3 · v4 B안, 마이그레이션 work_source — 원본 supabase/work_source.sql)
--   work_sources(도안·영상·수업 사전: 만든 곳 + 이름, 새로 적힌 것은 후보) · works.made_how / source_id / source_note · 찾기 work_source_search · 새로 적기 work_source_add
--   work_set_story 가 p_story 의 how · src · note 를 받는다(옛 앱은 보내지 않아 그대로) · 콘솔 admin_source_list · admin_source_decide(ok · merge · exclude · reopen)
--   works.pattern_source 에는 보여 줄 글("만든 곳 · 이름" 또는 "창작")을 함께 적어 둔다
-- ============================================================

-- ============================================================
-- 158. 걸린 시간에 '3주'(3w) 받기 (2026-11-20 대표 확정 시안 took_scale_v2 C안, 마이그레이션 took_3w — 원본 supabase/took_3w.sql)
--   works_story_chk 와 work_set_story 가 3w 를 받는다. 앱의 고르는 칸: 하루 · 1주 · 2주 · 3주 · 한 달 · 더 오래(옛 답 3d '2~3일'은 그대로 보임)
-- ============================================================

-- ============================================================
-- 159. 도안 후보를 AI 가 자동으로 묶기 (2026-11-20 대표 지시, 마이그레이션 source_ai — 원본 supabase/source_ai.sql · Edge supabase/functions/source-match)
--   work_sources.ai_at / ai_result / merged_by · source_ai_pending(볼 후보) · source_ai_apply(판단 받아 적기 — 이름도 사진도 같을 때만 합침) · source_ai_tick(크론 source-ai, 10분마다)
--   work_source_search 는 합쳐진 다른 표기로 쳐도 합친 쪽이 나옴 · admin_source_list 에 ai_sim · ai_merged · admin_source_decide 에 unmerge(되돌리기)
--   스위치 jigi_config.source_ai (on)
-- ============================================================

-- ============================================================
-- 160. 보낸 뜨친 신청 취소 (2026-11-20 대표 확정 시안 friend_cancel_v1, 마이그레이션 friend_cancel — 원본 supabase/friend_cancel.sql)
--   취소는 원래 정책 friendships_delete_own_request 로 됨(앱에 버튼이 없었음). 트리거 friendships_cancel_cleanup → friend_request_cleanup(): pending 줄이 지워지면 상대에게 갔던 friend_request 알림을 함께 지움
-- ============================================================

-- ============================================================
-- 161. 도안의 '만든 곳'을 앱 작가·공방과 자동으로 잇기 (2026-11-20 대표 지시, 마이그레이션 source_maker — 원본 supabase/source_maker.sql)
--   work_sources.maker_profile · maker_shop · maker_fixed. 이름(공백·기호 뺀 것)이 같거나 세 글자 이상 앞에서 겹치면 묶음(_src_maker_find), 둘 이상 맞으면 묶지 않음
--   트리거 work_sources_maker(새로 적힐 때) · profiles_source_relink · shops_source_relink(작가 지정·이름 변경 때 다시 맞춤). 콘솔: admin_source_makers · admin_source_maker_set([끊기])
-- ============================================================

-- ============================================================
-- 162. 만든 곳 ↔ 앱 작가: 다른 이름 · '같아 보여요'는 대표 확인 (2026-11-20 대표 지시, 마이그레이션 source_maker_alias — 원본 supabase/source_maker_alias.sql)
--   표 work_maker_aliases(작가의 다른 이름 — 본명이 들어갈 수 있어 관리자 함수로만) · work_sources.maker_guess
--   _src_maker_find 가 (o_profile, o_shop, o_guess) 를 돌려줌: 끝의 '작가·님' 등은 떼고, 확실하면 묶고 두 글자만 겹치는 것 등은 guess 로만
--   콘솔: admin_source_makers(rows · makers · aliases) · admin_maker_alias(넣기·지우기) · admin_source_maker_link([맞아요]·손으로 잇기 → 그 표기를 다른 이름으로)
-- ============================================================

-- ============================================================
-- 163. 도안 찾기: 맞는 앱 작가 한 줄 + 그 작가의 도안 + 도안마다 작품 사진 (2026-11-20 대표 확정 시안 cert_maker_suggest_v2 ②, 마이그레이션 source_suggest — 원본 supabase/source_suggest.sql)
--   work_source_suggest(p_q): 이름이 앞에서부터 맞는 작가·공방 두 곳까지 + 그 작가의 도안(다른 이름은 똑같이 적었을 때만) · _src_photo(도안의 대표 작품 사진) · work_source_search 결과에 photo 추가
-- ============================================================

-- ============================================================
-- 164. 커뮤니티 '동네' 탭을 핀 위치 기준으로 (2026-11-21 대표 확정 시안 dong_tab_near_v1 A안 · v2, 마이그레이션 feed_near — 원본 supabase/feed_near.sql)
--   feed_near_ids(p_before, p_limit): 내 핀에서 3km 안의 글, 5개가 안 되면 5 → 10 → 30km. 범위(km)와 글 id 만 돌려줌(위치·거리는 내보내지 않음)
-- ============================================================

-- ============================================================
-- 165. 검색 — 글 + 회원 (2026-11-21 대표 확정 시안 search_v1, 마이그레이션 search — 원본 supabase/search.sql)
--   search_posts(p_q, p_before, p_limit): 본문·#태그, 호출한 회원의 권한으로(RLS 그대로) 개수와 글 id · search_members(p_q, p_limit): 닉네임(테스트·정지·삭제 유예·가입 미완료 제외)
-- ============================================================

-- ============================================================
-- 166. 도안 찾기: 앱 작가를 누르면 그것으로 선택 끝 (2026-11-21 대표 확정 시안 cert_flow_v1, 마이그레이션 source_maker_only — 원본 supabase/source_maker_only.sql)
--   work_source_maker(p_kind, p_maker): 만든 곳만 있는 줄(title = '', 처음부터 ok) — 앱 작가·공방과 이름이 맞을 때만. 이런 줄은 도안 목록(work_source_search · work_source_suggest)과 AI 묶기의 견줄 대상(source_ai_pending)에서 뺌
-- ============================================================

-- ============================================================
-- 167. 모임에 누가 참여하는지 보이게 (2026-11-21 대표 확정 시안 meet_people_v1, 마이그레이션 meetup_people — 원본 supabase/meetup_people.sql)
--   meetup_people(p_ids, p_limit): 모임마다 참여자 수와 앞의 몇 명(주최자 먼저). 공개 모임은 회원 누구나, 초대만 모임은 참여자만. 정지·삭제 유예·차단·테스트 계정 제외
-- ============================================================

-- ============================================================
-- 168. 내 도안으로 뜬 작품이 올라오면 작가에게 알린다 (2026-11-23 대표 지시, 마이그레이션 source_author_notify — 원본 supabase/source_author_notify.sql)
--   works.maker_notified_at · source_author_notify(작품) · 트리거 works_source_author_notify(승인·도안 바뀜) · work_sources_author_notify(도안이 작가와 새로 묶임)
--   작품마다 한 번 · 올린 지 14일 안 · 본인 작품·차단·테스트 계정 글은 제외
-- ============================================================

-- ============================================================
-- 169. 가게 등록을 승인하면 좌표가 없어도 켜진 채로 (2026-11-26 대표 지시, 마이그레이션 shop_claim_active — 원본 supabase/shop_claim_active.sql)
--   _decide_shop_claim: 새 가게의 is_active 를 (좌표가 있을 때만 → 항상) true 로. 사용법 안내가 승인 때 바로 나감
--   지도 핀은 좌표가 생기는 순간 보임(nearby_shops 는 location is not null 을 봄)
-- ============================================================

-- ============================================================
-- 170. Lab 도안 미리 보기 (2026-11-26 대표 확정 시안 lab_pattern_preview_v1, 마이그레이션 lab_patterns — 원본 supabase/lab_patterns.sql)
--   표 lab_patterns(Studio 가 올린 시험용 도안 꾸러미 — 관리자만 읽기·지우기) · lab_keys(연결 열쇠의 해시만, 함수로만)
--   lab_key_new(관리자: 열쇠 새로 만들기, 값은 한 번만 돌려줌 · 옛 열쇠는 끊김) · lab_key_info · _lab_key_ok
--   lab_pattern_put(열쇠, id, 제목, 요약, 꾸러미) · lab_pattern_drop(열쇠, id): Studio 가 로그인 없이 부름(anon 실행 가능 — 열쇠가 맞을 때만). 꾸러미 4MB · 200개까지
-- ============================================================

-- ============================================================
-- 171. 인증을 올린 회원이 지도 핀을 꺼 두었으면 켜 보시라고 한 번 권한다 (2026-11-27 대표 지시, 마이그레이션 pin_nudge — 원본 supabase/pin_nudge.sql)
--   pin_nudges(회원마다 한 번) · pin_nudge_send(회원) — 지기 채팅 글 + 그림(docs/guides/pin_on_v1.png) + 알림 · 트리거 works_pin_nudge(승인되는 순간)
-- ============================================================

-- ============================================================
-- 172. 뜨친 100쌍 기념 (2026-11-27 대표 확정 시안 ddeuchin_100_v3, 마이그레이션 ddeuchin_100 — 원본 supabase/ddeuchin_100.sql)
--   friend_request_remind_100(): 3일 넘게 답하지 않은 받은 신청이 있는 회원에게 한 번 더(회원마다 하나, 이미 받았으면 건너뜀) — 크론 friend-remind-100 이 2026-11-27 21:05 KST 에 한 번 돌리고 스스로 지워짐
--   friend_rec_weekly(): app_config.friend_rec_prefix {text, until} 가 기한 안이면 알림 앞에 한마디(2026-11-28 토요일 한 번)
--   시작 공지 카드(20261127-ddeuchin100, pin)는 크론 notice-ddeuchin100-on 이 2026-11-27 21:00 KST 에 home_notices_v2 · home_notices 에 넣고 인증 안내 카드를 내림
-- ============================================================

-- ============================================================
-- 173. 탈퇴할 때 이유 묻기 (2026-11-27 대표 확정 시안 leave_reason_v2, 마이그레이션 leave_reason — 원본 supabase/leave_reason.sql)
--   account_deletions.reason / reason_text · request_account_deletion_v2(이유, 한 줄) — 옛 앱의 request_account_deletion() 은 그대로 · 콘솔 admin_leave_reasons(일수)
-- ============================================================

-- ============================================================
-- 174. 도안 꾸러미 크기 한도 해제 (2026-11-27 대표 지시 "완전해제", 마이그레이션 pkg_limit_off — 원본 supabase/pkg_limit_off.sql)
--   set_pattern_pkg(3MB) · studio_submit(3MB) · lab_pattern_put(4MB) 의 크기 검사 줄을 뺌(그 밖은 그대로, 권한 유지). 앱의 readPkgFile 3MB 검사도 뺌(1.0.13~)
-- ============================================================

-- ============================================================
-- 175. 콘솔 › 일정 (2026-11-30 대표 확정 시안 console_calendar_v2 — 간트 모양, 마이그레이션 ops_schedule — 원본 supabase/ops_schedule.sql)
--   ops_schedule(kind period·todo·auto·deadline · d_start/d_end · open_end · at_time · start_auto · parent · done_at) — 관리자만(RLS is_admin)
--   schedule_today_text(): 아침 텔레그램 브리핑(Edge jigi 의 brief)에 붙는 한 토막
-- ============================================================

-- ============================================================
-- 176. 시작 공지 카드를 켜고 끄면 콘솔 › 일정의 막대도 함께 (2026-11-30 대표 지시, 마이그레이션 notice_schedule_sync — 원본 supabase/notice_schedule_sync.sql)
--   ops_schedule.ref = 'notice:<home_notices_v2 의 id>' · 트리거 app_config_notice_schedule(목록이 어디서 바뀌든 막대를 맞춤 — 켜짐: 만들거나 다시 엶 / 꺼짐: 오늘까지로 끝냄 + '… 내리기' 끝냄)
-- ============================================================

-- ============================================================
-- 177. 콘솔 › 회원 › 진도 (2026-11-30 대표 확정 시안 member_gantt_v2, 마이그레이션 member_progress — 원본 supabase/member_progress.sql)
--   visit_days(앱에 들어온 날 — 트리거 profiles_visit_day, 2026-11-30 부터 쌓임) · _prog_events(회원이 한 일) · admin_progress(단계별 인원 + 회원 줄) · admin_progress_member(발자취) · admin_notice_stats(안내 성과표)
--   진도 다섯 단계 = 가장 멀리 간 곳: 1 가입만 · 2 다시 옴 · 3 첫 활동 · 4 인증 · 5 뜨친·대화. 멈춤 = 7일 넘게 미접속
-- ============================================================

-- ============================================================
-- 178. 지기 문의함: 인사로 끝난 대화는 '답장 필요'로 세지 않는다 (2026-12-01 대표 지시, 마이그레이션 talk_ack — 원본 supabase/talk_ack.sql)
--   _talk_is_ack(글) · _admin_talk_base 의 f_need / f_wait / f_unread 가 맺음말(고맙다·알겠다 + 바로 앞이 지기의 답)을 뺀다
-- ============================================================

-- 179. 1기 서포터즈 모집 (2026-12-01 대표 확정 시안 supporters_recruit_v1, 마이그레이션 supporter_recruit — 원본 supabase/supporter_recruit.sql)
--   표 supporter_applies · supporter_apply_add(지기만) · admin_supporter_applies(콘솔 명단). 옛 점수제 서포터즈와 별개

-- 180. 지도: 한 화면에 20개까지 · 겹치면 순위 높은 핀만 (2026-12-02 대표 확정 시안 map_limit_v2, 마이그레이션 nearby_v2 — 원본 supabase/nearby_v2.sql)
--   nearby_profiles_v2 = nearby_profiles + pri(보이는 순위: 2 작가 · 3 손 든 이웃 · 4 내 뜨친 · 5 요즘 활동 많은 이웃 · 6 새로 가입 · 7 나머지 · 8 오래 미접속). 옛 앱은 nearby_profiles 그대로

-- 181. 도안 후보: 막 적어도 서버가 정리 (2026-12-03 대표 지시, 마이그레이션 source_tidy — 원본 supabase/source_tidy.sql)
--   _src_known_maker · _src_tidy(기호 풀기 · 만든 곳만 · 흔한 옷 이름) → work_source_add 가 한 번 다듬음 · admin_source_list 는 안 쓰인 후보를 올리지 않음

-- 182. 가입 직후 첫 이웃 한 명 소개 · 근처에 이웃이 없으면 기다려 달라는 카드 (2026-12-03 대표 확정 시안 signup_neighbors_v3 · signup_wait_v1, 마이그레이션 first_intro · first_intro_2 — 원본 supabase/first_intro.sql)
--   표 first_intros · neighbor_waits · intro_skip(첫 이웃으로 소개하지 않을 계정, 값은 DB 에만) · first_intro() · first_intro_wait() · first_intro_from() · neighbor_wait_notify()(크론 neighbor-wait 매시 5분)

-- 183. 뜨개 일기: 뜨는 과정을 글로 묶어 완성작품 인증까지 잇는다 (2026-12-05 대표 확정 시안 work_journey_v3, 마이그레이션 knit_log · knit_log_2 — 원본 supabase/knit_log.sql)
--   표 knit_logs · posts.log_id · profiles.ask_off(작가: '작가에게 물어보기' 목록에서 빠지기) · knit_log_start/add/remove/fold/finish · 글을 올릴 때 log_id 는 내 일기일 때만 남는다(트리거)

-- 184. 도안 후보: 멀쩡한 것은 서버가 스스로 확인 (2026-12-05 대표 지시, 마이그레이션 source_auto_ok — 원본 supabase/source_auto_ok.sql)
--   source_auto_ok() · 크론 source-auto-ok(매시 17분). 불분명한 것만 후보로 남는다

-- 185. 콘솔 통계: 채팅은 '대화가 오간 대화방 수'로, 지기 안내는 뺀다 (2026-12-06 대표 지시, 마이그레이션 stats_rooms — 원본 supabase/stats_rooms.sql)
--   admin_stats: daily.rooms_active(+ messages 는 회원끼리만) · totals.rooms_talked · rooms_talked7

-- 186. 뜨개 일기에 도안 적어 두기 (2026-12-06 대표 확정 시안 ask_author_top_v1, 마이그레이션 knit_log_source — 원본 supabase/knit_log_source.sql)
--   knit_logs.source_id · knit_log_source_set(일기, 도안) · knit_log_srcs()(내 일기의 도안과 그 도안이 묶인 앱 작가)

-- 187. 콘솔 › 동네 분포를 한눈에 (2026-12-06 대표 확정 시안 dong_overview_v4, 마이그레이션 dong_overview · dong_overview_2 — 원본 supabase/dong_overview.sql)
--   admin_dong_overview(): 동네별 회원·이번 주 가입·요즘 오는 이웃(7일)·손 든 이웃 + 전체 합계 + 모임이 열릴 만한 곳. 탈퇴·테스트 계정 제외, 이름이 같은 다른 도시의 동네는 가름. 옛 admin_dong_map 은 상세 지도 탭이 그대로 씀

-- 188. Lab 도안의 편집용 원본 (2026-12-07 대표 지시 — Studio 세션 요청, 마이그레이션 lab_docs — 원본 supabase/lab_docs.sql)
--   표 lab_docs(에디터 문서 JSON 문자열 — 함수로만, 직접 접근 없음) · lab_doc_put(열쇠, id, 제목, 저장한 때, 기호도 수, 문서) · lab_doc_list(열쇠) · lab_doc_get(열쇠, id): Studio 가 로그인 없이 부름(열쇠가 맞을 때만)
--   lab_pattern_drop 이 같은 id 의 원본도 지움. 크기 한도 없음 · 200개까지

-- 189. 도안 후보 자동 확인: AI '같아 보여요'의 짝이 오타 초안이면 막지 않는다 (2026-12-07, 마이그레이션 source_auto_ok_2 — 원본 supabase/source_auto_ok.sql)
--   짝(ai_result.into)이 이미 합쳐졌거나 어느 인증에도 안 붙은 후보면 자동 확인 대상에 넣는다

-- (번호 없음, 2026-12-07) 문구만: friend_milestone_check 의 텔레그램 글에서 뜨친 '쌍' → '팀'(대표) — pg_get_functiondef 를 replace 해 다시 만듦, 구조 변화 없음

-- 190. 온라인 함뜨 약속 (2026-12-07 대표 확정 시안 friend_knit_v6 · friend_knit_notice_v1 · friend_knit_report_v1, 마이그레이션 knit_dates — 원본 supabase/knit_dates.sql)
--   표 knit_dates(함수로만, 직접 접근 없음) · knit_date_set(방, 시간, 미리 알림, 약속 id) — 만드는 순간 약속, 대화방에 카드 메시지(card.type 'kdate') · knit_date_cancel · knit_date_beat(입장 + 1분 신호) · knit_date_leave · knit_dates_room(방)
--   크론 knit-date-tick(1분): 미리 알림·정각 알림(notifications kind remind, link {type:view, view:chats, room}) · 끝난 약속 닫기. 앱 화면은 Lab 판에만

-- 191. 심사·테스트 계정의 벽 (2026-12-08 대표 — 12-07 스토어 심사 때 demo1 이 실제 회원에게 뜨친 신청·신고를 보냄, 마이그레이션 test_wall — 원본 supabase/test_wall.sql)
--   test_wall(한 사람, 상대) = 한 사람이 테스트 계정이고 상대가 실제 회원(관리자 제외)일 때 참. 트리거로만 쓴다(추가만, 기존 함수는 그대로)
--   뜨친 신청 → 넣은 뒤 바로 blocked 로(상대에게 신청·알림 없음, 앱의 차단 버튼도 그대로 동작) · 신고 → 저장하지 않고 신고한 쪽에서만 숨김(신고 3건 자동 정지에 안 들어감)
--   알림(notifications) → 테스트 계정이 일으킨 것은 실제 회원에게 안 감 · 클래스 신청·모임 참여 신청 → 저장 안 함
--   실제 가게·작가 문의방, 실제 회원이 연 모임방, 실제 가게 소식 댓글 → '심사·테스트 계정…' 안내로 막음. 팔로우·좋아요는 그대로(알림만 안 감)
--   테스트 계정끼리 · 테스트 계정의 예시 가게·작가 · 실제 회원 → 테스트 계정 방향은 그대로

-- 192. 콘솔 신고 자세히의 '신고 내용' 칸 (2026-12-08 대표 확정 시안 console_report_detail_v1, 마이그레이션 admin_report_detail — 원본 supabase/admin_report_detail.sql)
--   admin_report_detail(신고 id) — 관리자만: 신고한 사람(닉네임·테스트 계정 여부)·언제·이유·적은 내용·붙은 메시지(신고된 한 건)·두 사람의 1:1 대화방 id
--   대화 전체를 여는 것은 전과 같이 admin_chat_room_open(사유 5자 이상, 열람 기록). 지기(jigi)의 신고 건 요약은 이유를 한글로, AI 제안은 붙은 글이 있을 때만 '확인 후 경고'

-- 193. 온라인 함뜨 방의 연결 신호는 약속한 두 사람만 (2026-12-08, 마이그레이션 knit_dates_cam — 원본 supabase/knit_dates_cam.sql)
--   함뜨 방의 신호 채널(town-cam:date:<약속 id>)을 잠긴 채널로: realtime.messages 정책 kd_cam_read·kd_cam_send + _kd_cam_ok(채널 이름)
--   약속 당사자 · 살아 있는 약속 · 5분 전부터 · 아직 뜨친일 때만. 마을 자리 채널과 그 밖의 채널은 열린 채널 그대로

-- 194. 온라인 함뜨 — 먼저 들어와 기다릴 때 상대에게 알림 한 번 (2026-12-08 대표 확정 시안 friend_knit_miss_v1, 마이그레이션 knit_dates_wait — 원본 supabase/knit_dates_wait.sql)
--   knit_date_beat: 처음 들어온 순간 상대가 방 안에 없으면 상대에게 '○○ 님이 함뜨 방에서 기다리고 있어요'(약속마다 한 사람에 한 번, 누르면 그 대화방)

-- 195. 온라인 함뜨 — 채팅 목록의 약속 표시 · 콘솔 함뜨 현황 (2026-12-08 대표 확정 시안 friend_knit_after_v1 A안, 마이그레이션 knit_dates_list — 원본 supabase/knit_dates_list.sql)
--   knit_dates_mine() — 내가 잡아 둔 살아 있는 약속(방·시간·열렸는지): 채팅 목록 대화방 줄의 '함뜨'·'함뜨 지금' 표시
--   admin_knit_dates(일수) — 관리자만: 잡은 약속·만난 약속·못 만남·취소·함께 뜬 시간·팀 수 + 최근 100건(테스트 계정·탈퇴 회원 제외, 보기만)

-- 196. 지기 문의함 — 대화 칸에서 답하면 그 방의 '답변 대기' 문의도 답변한 것으로 (2026-12-08 대표, 마이그레이션 talk_send_answers — 원본 supabase/talk_send_answers.sql)
--   admin_talk_send 가 답을 보낸 뒤 그 방의 waiting_admin 문의를 answered 로(followup_at 은 비움 — '해결되셨나요?' 자동 메시지 없음, open 은 그대로)
--   이미 대화 칸에서 답해 둔 문의 2건도 같은 상태로 옮김

-- 197. 온라인 함뜨 — 무료 버전: 같은 뜨친과는 하루 30분 (2026-12-08 대표 확정 시안 friend_knit_limit_v1, 마이그레이션 knit_dates_limit — 원본 supabase/knit_dates_limit.sql)
--   _kd_cap()(지금 1800초) · _kd_day(한국 날짜) · _kd_used(두 사람, 날짜) — 그날 함께 있던 시간의 합
--   knit_date_beat: 30분이 차면 그 약속을 닫고 ok=false·why=limit(누구의 신호든), 응답에 left(남은 초) · knit_dates_room: 약속마다 left·today, 방 전체 left_today · knit_dates_mine: 다 쓴 약속은 열린 것으로 보이지 않게

-- 198. 온라인 함뜨 — 방 안에서 나눈 글을 그 뜨친과의 대화방에 남긴다 (2026-12-08 대표: "저장되어야 나중에 신고할 때 쓸 수 있다", 시안 friend_knit_type_v4, 마이그레이션 knit_date_say)
--   knit_date_say: 함뜨 방에 들어와 있는 사람이 쓴 글을 대화방 메시지로 넣는다. 금칙어·채팅 제한은 메시지의 기존 트리거가 그대로 막는다.
--   방 안의 글마다 상대에게 푸시가 가지 않게, 이 함수로 넣은 메시지는 push_on_message 가 건너뛴다(같은 트랜잭션 안의 표시 knitup.quiet).
--   영상·소리는 지금처럼 저장하지 않는다.

create or replace function public.push_on_message() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('knitup.quiet', true), '') = '1' then return null; end if;   -- 함뜨 방 안의 글(schema 198)
  if new.sender_id is not null and new.sender_id <> 'e120eb67-b254-4008-92d8-08c95c821e9e'::uuid then perform public.chat_push(new.id); end if;
  return null;
end $$;

create or replace function public.knit_date_say(p_id uuid, p_text text) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); d public.knit_dates; v_t text := left(btrim(coalesce(p_text, '')), 80); v_seen timestamptz;
begin
  if v_me is null or not public.is_active_user() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into d from public.knit_dates where id = p_id;
  if d.id is null or v_me not in (d.a, d.b) then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_t = '' then return jsonb_build_object('ok', false); end if;
  if public._kd_peer(d.room_id, v_me) is null then raise exception 'not_friend' using errcode = '42501'; end if;
  v_seen := case when v_me = d.a then d.a_seen else d.b_seen end;
  if d.status <> 'set' or v_seen is null or v_seen < now() - interval '3 minutes' then return jsonb_build_object('ok', false, 'why', 'out'); end if;   -- 방에 들어와 있을 때만
  perform set_config('knitup.quiet', '1', true);
  insert into public.messages(room_id, sender_id, body) values (d.room_id, v_me, v_t);
  perform set_config('knitup.quiet', '', true);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.knit_date_say(uuid, text) from public, anon;
grant execute on function public.knit_date_say(uuid, text) to authenticated;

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

-- 200. 온라인 함뜨 — 방 안의 글은 대화방에 남기지 않고 서버에만 (2026-12-09 대표, 마이그레이션 knit_says)
--   함뜨 방 안에서 쓴 글은 그 뜨친과의 대화방에 채팅으로 남기지 않는다(대표: 그래야 대화방이 깔끔하다).
--   대신 이 표에만 적어 두고, 신고가 들어왔을 때 확인하는 자료로 쓴다. 회원·앱은 이 표를 읽지 못한다(함수로 넣기만).
--   영상·소리는 지금처럼 어디에도 저장하지 않는다. 198 에서 대화방에 이미 남은 글은 그대로 둔다(회원 데이터).
--   kind: 'date' = 둘이서 하는 함뜨(ref = knit_dates.id). 단체방 함뜨를 만들면 같은 표에 kind 를 더해 쓴다.

create table if not exists public.knit_says (
  id bigint generated always as identity primary key,
  kind text not null default 'date',
  ref uuid not null,                 -- 약속(방) id
  room_id uuid,                      -- 그 약속이 잡힌 대화방
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists knit_says_ref on public.knit_says(ref, created_at);
create index if not exists knit_says_sender on public.knit_says(sender_id, created_at desc);
alter table public.knit_says enable row level security;
revoke all on public.knit_says from anon, authenticated;
grant all on public.knit_says to service_role;

create or replace function public.knit_date_say(p_id uuid, p_text text) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); d public.knit_dates; v_t text := left(btrim(coalesce(p_text, '')), 80); v_seen timestamptz;
begin
  if v_me is null or not public.is_active_user() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into d from public.knit_dates where id = p_id;
  if d.id is null or v_me not in (d.a, d.b) then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_t = '' then return jsonb_build_object('ok', false); end if;
  if public._kd_peer(d.room_id, v_me) is null then raise exception 'not_friend' using errcode = '42501'; end if;
  v_seen := case when v_me = d.a then d.a_seen else d.b_seen end;
  if d.status <> 'set' or v_seen is null or v_seen < now() - interval '3 minutes' then return jsonb_build_object('ok', false, 'why', 'out'); end if;   -- 방에 들어와 있을 때만
  insert into public.knit_says(kind, ref, room_id, sender_id, body) values ('date', d.id, d.room_id, v_me, v_t);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.knit_date_say(uuid, text) from public, anon;
grant execute on function public.knit_date_say(uuid, text) to authenticated;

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

-- ============================================================
-- 202. 뜨개 마을 문 — 공개 앱에 붙여 두고 정한 날에 연다 (2026-12-09 대표)
--   · 여는 때: app_config 'town_open' {at:'…'} — 그 시각이 지나면 모두에게 열림(새 빌드 없이)
--   · 그 전에는 내부 테스터만: 콘솔 관리자 · 심사용 테스트 계정 · town_testers 에 넣은 회원
--   · 앱은 town_gate() 한 번으로 묻는다(명단은 회원이 읽지 못함)
-- ============================================================
create table if not exists public.town_testers (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  note text,
  added_at timestamptz not null default now()
);
alter table public.town_testers enable row level security;
revoke all on public.town_testers from anon, authenticated;
grant all on public.town_testers to service_role;

insert into public.app_config(key, value)
values ('town_open', jsonb_build_object('at', '2026-12-21T00:00:00+09:00'))
on conflict (key) do nothing;

create or replace function public.town_gate()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); t timestamptz; tst boolean := false;
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  begin
    select (value->>'at')::timestamptz into t from app_config where key = 'town_open';
  exception when others then t := null; end;
  tst := exists(select 1 from admins where profile_id = me)
      or exists(select 1 from town_testers where profile_id = me)
      or exists(select 1 from profiles where id = me and is_test);
  return jsonb_build_object('open', t is not null and now() >= t, 'at', t, 'tester', tst);
end $$;
revoke all on function public.town_gate() from public, anon;
grant execute on function public.town_gate() to authenticated, service_role;

-- ============================================================
-- 203. 뜨개 마을 나누기(2026-12-10 대표) — 사람이 많으면 '산타 마을 1, 2, 3…' 으로 자동 배정
--   · 한 마을: 자동 배정 soft(50)명 + 뜨친을 따라 들어오는 여유 → hard(70)명. 숫자는 app_config.town_caps (앱을 다시 올리지 않고 바꿈)
--   · 뜨친이 있는 마을 먼저 → 사람이 있는 마을 중 자리가 남은 곳(많은 곳부터) → 새 마을
--   · 카페(함께 뜨기)는 마을 번호와 무관 — 어느 마을에서 들어가도 같은 카페(자리 한도 cafe 20명은 앱이 봄)
--   · town_here: 지금 어느 마을에 있는지(90초 안에 소식이 없으면 없는 것으로). 회원은 표를 직접 읽지 못한다
--   · 테스트 계정은 따로 센다(실제 회원과 섞이지 않게 — 채널도 test: 로 따로)
-- ============================================================
create table if not exists public.town_here (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  region text not null,
  shard int not null default 1,
  is_test boolean not null default false,
  seen_at timestamptz not null default now()
);
create index if not exists town_here_region on public.town_here(region, shard, seen_at);
alter table public.town_here enable row level security;
revoke all on public.town_here from anon, authenticated;
grant all on public.town_here to service_role;

insert into public.app_config(key, value)
values ('town_caps', jsonb_build_object('soft', 50, 'hard', 70, 'cafe', 20, 'gap', 0.4, 'near', 30))
on conflict (key) do nothing;

create or replace function public._town_caps()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('soft', 50, 'hard', 70, 'cafe', 20, 'gap', 0.4, 'near', 30)
      || coalesce((select value from app_config where key = 'town_caps'), '{}'::jsonb);
$$;
revoke all on function public._town_caps() from public, anon, authenticated;

-- 들어가기: 어느 마을(번호)로 갈지 서버가 정한다
create or replace function public.town_enter(p_region text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); c jsonb := public._town_caps(); soft int; hard int; tst boolean; s int; mine public.town_here;
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  if p_region is null or p_region !~ '^[a-z]{2,12}$' then raise exception 'region' using errcode = 'P0001'; end if;
  soft := greatest(2, least(500, coalesce((c->>'soft')::int, 50))); hard := greatest(soft, least(1000, coalesce((c->>'hard')::int, 70)));
  select coalesce(is_test, false) into tst from profiles where id = me;
  select * into mine from town_here where profile_id = me;

  -- ① 방금까지 있던 마을이면 그대로(화면을 잠깐 나갔다 와도 같은 곳)
  if mine.profile_id is not null and mine.region = p_region and mine.seen_at > now() - interval '10 minutes'
     and (select count(*) from town_here h where h.region = p_region and h.shard = mine.shard and h.is_test = tst and h.profile_id <> me and h.seen_at > now() - interval '90 seconds') < hard then
    s := mine.shard;
  end if;

  -- ② 뜨친이 있는 마을(가장 많이 있는 곳, 실제 한도까지)
  if s is null then
    select h.shard into s
      from town_here h
      join friendships f on f.status = 'accepted'
        and ((f.requester_id = me and f.addressee_id = h.profile_id) or (f.addressee_id = me and f.requester_id = h.profile_id))
     where h.region = p_region and h.is_test = tst and h.seen_at > now() - interval '90 seconds'
       and (select count(*) from town_here x where x.region = p_region and x.shard = h.shard and x.is_test = tst and x.profile_id <> me and x.seen_at > now() - interval '90 seconds') < hard
     group by h.shard order by count(*) desc, h.shard limit 1;
  end if;

  -- ③ 사람이 있는 마을 중 자동 배정 한도가 남은 곳(많은 곳부터 — 혼자 서 있지 않게)
  if s is null then
    select h.shard into s from town_here h
     where h.region = p_region and h.is_test = tst and h.profile_id <> me and h.seen_at > now() - interval '90 seconds'
     group by h.shard having count(*) < soft order by count(*) desc, h.shard limit 1;
  end if;

  -- ④ 다 찼으면 비어 있는 가장 작은 번호
  if s is null then
    select min(n) into s from generate_series(1, 999) n
     where not exists (select 1 from town_here h where h.region = p_region and h.shard = n and h.is_test = tst and h.profile_id <> me and h.seen_at > now() - interval '90 seconds');
  end if;
  s := coalesce(s, 1);

  insert into town_here(profile_id, region, shard, is_test, seen_at) values (me, p_region, s, tst, now())
  on conflict (profile_id) do update set region = excluded.region, shard = excluded.shard, is_test = excluded.is_test, seen_at = now();
  return c || jsonb_build_object('shard', s,
    'n', (select count(*) from town_here h where h.region = p_region and h.shard = s and h.is_test = tst and h.seen_at > now() - interval '90 seconds'));
end $$;
revoke all on function public.town_enter(text) from public, anon;
grant execute on function public.town_enter(text) to authenticated, service_role;

-- 아직 있어요(45초마다). 돌려주는 값: 지금 이 마을 사람 수
create or replace function public.town_beat()
returns int
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r public.town_here;
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  update town_here set seen_at = now() where profile_id = me returning * into r;
  if r.profile_id is null then return 0; end if;
  return (select count(*) from town_here h where h.region = r.region and h.shard = r.shard and h.is_test = r.is_test and h.seen_at > now() - interval '90 seconds');
end $$;
revoke all on function public.town_beat() from public, anon;
grant execute on function public.town_beat() to authenticated, service_role;

create or replace function public.town_leave()
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'auth' using errcode = '42501'; end if;
  delete from town_here where profile_id = auth.uid();
end $$;
revoke all on function public.town_leave() from public, anon;
grant execute on function public.town_leave() to authenticated, service_role;

-- 마을 목록(옮기기 창): 번호 · 사람 수 · 내 뜨친 수 · 가득 찼는지
create or replace function public.town_rooms(p_region text)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); c jsonb := public._town_caps(); hard int; tst boolean;
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  hard := coalesce((c->>'hard')::int, 70);
  select coalesce(is_test, false) into tst from profiles where id = me;
  return coalesce((select jsonb_agg(jsonb_build_object('shard', q.shard, 'n', q.n, 'friends', q.fr, 'full', q.n >= hard) order by q.shard) from (
    select h.shard, count(*) n,
           count(*) filter (where exists (select 1 from friendships f where f.status = 'accepted'
             and ((f.requester_id = me and f.addressee_id = h.profile_id) or (f.addressee_id = me and f.requester_id = h.profile_id)))) fr
      from town_here h
     where h.region = p_region and h.is_test = tst and h.seen_at > now() - interval '90 seconds'
     group by h.shard) q), '[]'::jsonb);
end $$;
revoke all on function public.town_rooms(text) from public, anon;
grant execute on function public.town_rooms(text) to authenticated, service_role;

-- 마을 옮기기(직접 고름): 실제 한도까지
create or replace function public.town_move(p_region text, p_shard int)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); c jsonb := public._town_caps(); hard int; tst boolean; n int;
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  if p_region is null or p_region !~ '^[a-z]{2,12}$' or p_shard is null or p_shard < 1 or p_shard > 999 then raise exception 'bad' using errcode = 'P0001'; end if;
  hard := coalesce((c->>'hard')::int, 70);
  select coalesce(is_test, false) into tst from profiles where id = me;
  select count(*) into n from town_here h where h.region = p_region and h.shard = p_shard and h.is_test = tst and h.profile_id <> me and h.seen_at > now() - interval '90 seconds';
  if n >= hard then return jsonb_build_object('ok', false, 'full', true); end if;
  insert into town_here(profile_id, region, shard, is_test, seen_at) values (me, p_region, p_shard, tst, now())
  on conflict (profile_id) do update set region = excluded.region, shard = excluded.shard, is_test = excluded.is_test, seen_at = now();
  return c || jsonb_build_object('ok', true, 'shard', p_shard, 'n', n + 1);
end $$;
revoke all on function public.town_move(text, int) from public, anon;
grant execute on function public.town_move(text, int) to authenticated, service_role;

-- ============================================================
-- 204. 작가 카페 질문지(2026-12-10 대표) — 작가가 '내 카페를 어떤 느낌으로' 적어 보내는 답
--   · 질문지는 홈페이지 app.knitup.co.kr/cafe-survey.html (지기 채팅의 안내 카드로 열림 — 앱 밖 화면이라 로그인 정보가 없다)
--   · 그래서 답은 로그인 없이 받는다: cafe_survey_put(닉네임, 답) — 쓰기만, 읽기는 운영자(service_role)만
--   · 장난 막기: 닉네임 40자 · 답 8KB · 하루 300건까지
-- ============================================================
create table if not exists public.cafe_surveys (
  id bigint generated always as identity primary key,
  nick text not null,
  answers jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.cafe_surveys enable row level security;
revoke all on public.cafe_surveys from anon, authenticated;
grant all on public.cafe_surveys to service_role;

create or replace function public.cafe_survey_put(p_nick text, p_answers jsonb)
returns boolean
language plpgsql security definer set search_path = public as $$
declare n text := btrim(coalesce(p_nick, ''));
begin
  if char_length(n) < 1 or char_length(n) > 40 then raise exception 'nick' using errcode = 'P0001'; end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' or octet_length(p_answers::text) > 8000 then raise exception 'answers' using errcode = 'P0001'; end if;
  if (select count(*) from cafe_surveys where created_at > now() - interval '1 day') >= 300 then raise exception 'busy' using errcode = 'P0001'; end if;
  insert into cafe_surveys(nick, answers) values (n, p_answers);
  return true;
end $$;
revoke all on function public.cafe_survey_put(text, jsonb) from public;
grant execute on function public.cafe_survey_put(text, jsonb) to anon, authenticated, service_role;

-- ============================================================
-- 205. 작가 카페 제안의 [수락] 버튼(2026-12-10 대표) — 수락한 분께만 질문지가 자동으로 간다
--   · 제안서는 홈페이지 화면이라 로그인 정보가 없다 → 받는 분마다 초대 표(cafe_invites.token)를 하나씩 두고,
--     제안서 주소(santa-cafe-<표>.html)에 실어 보낸다. [수락]을 누르면 cafe_accept(표) 가 그분의 지기 채팅에 질문지를 넣는다(한 번만)
--   · 표는 '이 제안을 받은 분'을 가리키는 것일 뿐 — 할 수 있는 일은 수락 표시와 질문지 답 보내기 둘뿐이다
--   · 질문지 답에 표(_t)가 실려 오면 누구의 답인지 서버가 적는다(닉네임을 묻지 않음)
-- ============================================================
create table if not exists public.cafe_invites (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  token text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 16),
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.cafe_invites enable row level security;
revoke all on public.cafe_invites from anon, authenticated;
grant all on public.cafe_invites to service_role;

alter table public.cafe_surveys add column if not exists profile_id uuid references public.profiles(id) on delete set null;

create or replace function public.cafe_accept(p_token text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e'; v cafe_invites; rid uuid; first boolean := false;
begin
  if p_token is null or p_token !~ '^[a-z0-9]{8,40}$' then raise exception 'token' using errcode = 'P0001'; end if;
  select * into v from cafe_invites where token = p_token for update;
  if not found then raise exception 'token' using errcode = 'P0001'; end if;
  if v.accepted_at is null then
    update cafe_invites set accepted_at = now() where profile_id = v.profile_id;
    rid := public._support_room(v.profile_id);
    -- 2026-12-10 대표: 질문지 없이 — 수락하면 두 가지(작가를 잘 보여 주는 주소 · 가능한 날과 시간)만 채팅으로 묻는다
    insert into messages(room_id, sender_id, body, by_ai) values (rid, sup,
      '함께해 주셔서 고맙습니다! 두 가지만 알려 주세요. ① 작가님을 가장 잘 보여 주는 주소 하나(스토어·블로그·인스타그램 등) ② 함께 뜰 수 있는 날과 시간(12월 21일~25일 사이). 주소를 보고 저희가 카페를 먼저 꾸며서 이 채팅으로 보여 드릴게요.', false);
    first := true;
  end if;
  return jsonb_build_object('ok', true, 'first', first);
end $$;
revoke all on function public.cafe_accept(text) from public;
grant execute on function public.cafe_accept(text) to anon, authenticated, service_role;

create or replace function public.cafe_survey_put(p_nick text, p_answers jsonb)
returns boolean
language plpgsql security definer set search_path = public as $$
declare n text := btrim(coalesce(p_nick, '')); pid uuid; t text := p_answers->>'_t';
begin
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' or octet_length(p_answers::text) > 8000 then raise exception 'answers' using errcode = 'P0001'; end if;
  if t is not null then
    select i.profile_id, p.nickname into pid, n from cafe_invites i join profiles p on p.id = i.profile_id where i.token = t;
    if pid is null then raise exception 'token' using errcode = 'P0001'; end if;
  end if;
  if char_length(n) < 1 or char_length(n) > 40 then raise exception 'nick' using errcode = 'P0001'; end if;
  if (select count(*) from cafe_surveys where created_at > now() - interval '1 day') >= 300 then raise exception 'busy' using errcode = 'P0001'; end if;
  insert into cafe_surveys(nick, answers, profile_id) values (n, p_answers - '_t', pid);
  return true;
end $$;
revoke all on function public.cafe_survey_put(text, jsonb) from public;
grant execute on function public.cafe_survey_put(text, jsonb) to anon, authenticated, service_role;

-- ============================================================
-- 206. 작가 카페 대화(2026-12-10 대표) — 수락하면 지기 AI 가 채팅에서 하나씩 물어 카페 꾸밀 재료를 받는다
--   · cafe_invites.talk_state: open(대화 중) · done(다 받음 — 뒤에 덧붙이는 말도 AI 가 받음) · off(AI 가 빠짐, 보통 문의 응대로)
--   · cafe_invites.talk: AI 가 적어 둔 것(got: 주소·느낌·벽 작품·소품·시간·메모) + 받은 사진 목록 — 운영자만 읽음(표 권한은 205 그대로)
--   · 대화는 Edge `jigi` 의 cafeTalk — 안내서(resources/plans/cafe_guide_v1.md)에 없는 것은 약속하지 않고 대표에게 넘김
--   · 한 분만 끄기: update cafe_invites set talk_state='off' where profile_id=…
-- ============================================================
alter table public.cafe_invites add column if not exists talk_state text;
alter table public.cafe_invites add column if not exists talk jsonb not null default '{}'::jsonb;
alter table public.cafe_invites add column if not exists talk_at timestamptz;

create or replace function public.cafe_accept(p_token text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e'; v cafe_invites; rid uuid; first boolean := false;
begin
  if p_token is null or p_token !~ '^[a-z0-9]{8,40}$' then raise exception 'token' using errcode = 'P0001'; end if;
  select * into v from cafe_invites where token = p_token for update;
  if not found then raise exception 'token' using errcode = 'P0001'; end if;
  if v.accepted_at is null then
    update cafe_invites set accepted_at = now(), talk_state = 'open' where profile_id = v.profile_id;
    rid := public._support_room(v.profile_id);
    -- 첫 질문은 고정 문구(지기 AI 이름으로) — 그 뒤는 Edge jigi 의 cafeTalk 이 이어 간다
    insert into messages(room_id, sender_id, body, by_ai, support_seen) values (rid, sup,
      E'함께해 주셔서 고맙습니다! 지기 AI예요. 작가님 카페를 꾸미려고 몇 가지를 하나씩 여쭤볼게요. 편하실 때 천천히 답해 주세요.\n\n먼저, 작가님 작품을 볼 수 있는 곳이 있을까요? 스토어·블로그·인스타그램 어디든 주소나 이름을 알려 주세요. 없으면 없다고 하셔도 돼요.', true, true);
    first := true;
  end if;
  return jsonb_build_object('ok', true, 'first', first);
end $$;
revoke all on function public.cafe_accept(text) from public;
grant execute on function public.cafe_accept(text) to anon, authenticated, service_role;

-- 207. 지기 AI 문의 응대 v2(2026-12-10 대표) — Opus 5.5 · 앱 안내서 · 회원 자신의 자료 · 사진. 표·함수는 그대로, 스위치와 '지금 알아둘 것'만 더함
--   켜기: update public.jigi_config set value = 'on' where key = 'sup_v2';   끄기: 'off' (끄면 옛 방식 그대로)
--   자세한 것은 resources/plans/jigi_guide_v1.md, 코드는 supabase/functions/jigi (supBrain · supShape · supTry)
insert into public.jigi_config(key, value) values ('sup_v2', 'off') on conflict (key) do nothing;
insert into public.jigi_config(key, value) values ('sup_notes', '(지금 알아둘 것 — 공개된 것만. 값은 DB 에서 고침)') on conflict (key) do nothing;

-- ============================================================
-- 208. 지기 AI: "우리 동네 모임 없나요?" — 그 회원 가까이에서 열릴 공개 모임만 골라 준다 (2026-12-10 대표)
--   지기 AI 는 회원 위치·좌표를 보지 않는다(5절). 서버가 가까운 모임만 골라 '이름·날짜·장소 이름'을 넘긴다
--   — 거리 숫자·좌표·주소는 내보내지 않고, 가까움은 near(5km 안)/wide(30km 안) 두 가지로만.
--   앱에서 누구나 보는 공개 모임만(공개 · 숨김 아님 · 지기 점검 통과 · 연 사람이 정상 · 서로 차단 아님 · 테스트 계정끼리만).
--   service_role 만 부른다(Edge jigi 의 supFacts).
-- ============================================================
create or replace function public.jigi_near_meets(p_member uuid)
returns jsonb
language sql stable security definer
set search_path to 'public', 'extensions'
as $fn$
  with me as (
    select id, location, is_test from public.profiles where id = p_member and deleted_at is null
  ), c as (
    select mt.title, mt.place_name, mt.starts_at, mt.kind, mt.capacity, mt.participant_count,
           (me.location is not null and ST_DWithin(me.location, mt.location, 5000)) as near
      from public.meetups mt
      join me on true
      join public.profiles hp on hp.id = mt.created_by
     where mt.is_public and not coalesce(mt.hidden, false) and mt.mod_scanned_at is not null
       and mt.location is not null and mt.starts_at > now() and mt.starts_at < now() + interval '60 days'
       and hp.deleted_at is null and hp.suspended_at is null and hp.is_test = me.is_test
       and me.location is not null and ST_DWithin(me.location, mt.location, 30000)
       and not exists (select 1 from public.friendships f where f.status = 'blocked'
                        and ((f.requester_id = me.id and f.addressee_id = mt.created_by) or (f.requester_id = mt.created_by and f.addressee_id = me.id)))
     order by (me.location is not null and ST_DWithin(me.location, mt.location, 5000)) desc, mt.starts_at
     limit 5
  )
  select jsonb_build_object(
    'pin', (select location is not null from me),
    'list', coalesce((select jsonb_agg(jsonb_build_object(
        'title', left(coalesce(nullif(btrim(title), ''), '뜨개 모임'), 60),
        'place', left(coalesce(btrim(place_name), ''), 40),
        'at', starts_at,
        'area', case when near then 'near' else 'wide' end,
        'full', (capacity is not null and capacity > 0 and coalesce(participant_count, 0) >= capacity)
      )) from c), '[]'::jsonb));
$fn$;
revoke all on function public.jigi_near_meets(uuid) from public, anon, authenticated;
grant execute on function public.jigi_near_meets(uuid) to service_role;
comment on function public.jigi_near_meets(uuid) is '지기 AI 문의 응대용: 그 회원 가까이의 예정 공개 모임 5개까지(이름·날짜·장소 이름·near/wide). 좌표·거리·주소는 내보내지 않음. service_role 만. schema 208';

-- 209. 참가비 입금 확인 모임(2026-12-10 대표 확정 시안 meet_xmas_v2) — knitup 이 여는 모임
--   · 모임 화면 [계좌 보기] → meetup_pay_info (계좌는 표 meet_pay 에만 — 저장소에 적지 않는다)
--   · 신청이 들어오면 바로 대표 텔레그램으로(밤 10시~아침 8시 신청은 아침 8시에 알리고 그때부터 1시간)
--   · 대표가 그 알림에 답장으로 "입금 확인되었음" → 확정 + 지기 채팅으로 확정 글 + 모임 채팅방 입장 / "취소" → 신청 취소
--   · 1시간이 지나도 자동 취소는 하지 않는다(텔레그램으로 알리기만 — 취소는 대표가)
--   · 신청은 입금 대기까지 합쳐 seats 명에서 닫힘
--   · 모임 안내 글 한도 300 → 2000자(긴 안내)
alter table public.meetups drop constraint if exists meetups_descr_check;
alter table public.meetups add constraint meetups_descr_check check (descr is null or char_length(descr) <= 2000);

create table if not exists public.meet_pay (
  meetup_id   uuid primary key references public.meetups(id) on delete cascade,
  seats       smallint not null default 5,
  bank        text not null,
  acct        text not null,
  holder      text not null,
  amount      text not null,
  note        text,
  accept_msg  text,
  created_at  timestamptz not null default now()
);
create table if not exists public.meet_pay_apps (
  no           bigint generated always as identity primary key,
  meetup_id    uuid not null references public.meetups(id) on delete cascade,
  profile_id   uuid not null references public.profiles(id) on delete cascade,
  applied_at   timestamptz not null default now(),
  notify_at    timestamptz not null,
  due_at       timestamptz not null,
  night        boolean not null default false,
  state        text not null default 'wait' check (state in ('wait','paid','cancelled','left')),
  tg_sent_at   timestamptz,
  late_sent_at timestamptz,
  left_sent_at timestamptz,
  decided_at   timestamptz
);
create index if not exists meet_pay_apps_who_idx on public.meet_pay_apps (meetup_id, profile_id);
create index if not exists meet_pay_apps_wait_idx on public.meet_pay_apps (state) where state in ('wait','left');
alter table public.meet_pay enable row level security;
alter table public.meet_pay_apps enable row level security;
revoke all on public.meet_pay, public.meet_pay_apps from anon, authenticated;
grant all on public.meet_pay, public.meet_pay_apps to service_role;

create or replace function public._kst_hm(t timestamptz) returns text language sql immutable as $fn$
  select case when extract(hour from t at time zone 'Asia/Seoul') < 12 then '오전 ' else '오후 ' end
      || to_char(t at time zone 'Asia/Seoul', 'FMHH12') || ':' || to_char(t at time zone 'Asia/Seoul', 'MI') $fn$;

-- 신청은 입금 대기까지 합쳐 seats 명까지
create or replace function public._meet_pay_gate() returns trigger language plpgsql security definer set search_path to 'public' as $fn$
declare v_seats int;
begin
  if new.status <> 'applied' or (tg_op = 'UPDATE' and old.status = 'applied') then return new; end if;
  select seats into v_seats from public.meet_pay where meetup_id = new.meetup_id for update;
  if v_seats is null then return new; end if;
  if (select count(*) from public.meetup_applications where meetup_id = new.meetup_id and profile_id <> new.profile_id and status in ('applied','accepted')) >= v_seats then
    raise exception '신청이 마감됐어요. 자리가 나면 다시 신청할 수 있어요' using errcode = 'P0001';
  end if;
  return new;
end $fn$;
drop trigger if exists meetup_applications_pay_gate on public.meetup_applications;
create trigger meetup_applications_pay_gate before insert or update of status on public.meetup_applications
  for each row execute function public._meet_pay_gate();

-- 신청·취소가 생기면: 입금 대기 줄을 만들고, 신청한 분께 지기 채팅으로 계좌를 알리고, 대표에게 알릴 것을 쌓는다
create or replace function public._meet_pay_on_app() returns trigger language plpgsql security definer set search_path to 'public' as $fn$
declare pay public.meet_pay; m public.meetups; kst timestamp := now() at time zone 'Asia/Seoul'; h int := extract(hour from (now() at time zone 'Asia/Seoul'));
  v_notify timestamptz := now(); v_night boolean := false; v_due timestamptz; v_line text;
begin
  select * into pay from public.meet_pay where meetup_id = new.meetup_id;
  if pay.meetup_id is null then return null; end if;
  select * into m from public.meetups where id = new.meetup_id;
  if public.test_wall(new.profile_id, m.created_by) then return null; end if;
  if new.status = 'applied' and (tg_op = 'INSERT' or old.status is distinct from 'applied') then
    if h >= 22 then v_night := true; v_notify := (date_trunc('day', kst) + interval '1 day 8 hours') at time zone 'Asia/Seoul';
    elsif h < 8 then v_night := true; v_notify := (date_trunc('day', kst) + interval '8 hours') at time zone 'Asia/Seoul'; end if;
    v_due := v_notify + interval '1 hour';
    update public.meet_pay_apps set state = 'cancelled', decided_at = now() where meetup_id = new.meetup_id and profile_id = new.profile_id and state = 'wait';
    insert into public.meet_pay_apps(meetup_id, profile_id, notify_at, due_at, night) values (new.meetup_id, new.profile_id, v_notify, v_due, v_night);
    v_line := case when v_night
      then '밤 시간에 신청하셔서 아침 8시부터 1시간(' || public._kst_hm(v_due) || '까지) 안에 입금해 주세요. 그때까지 입금하지 않으면 신청 취소 됩니다.'
      else '신청 이후 1시간 이내(' || public._kst_hm(v_due) || '까지)에 입금하지 않으면 신청 취소 됩니다.' end;
    perform public._jigi_say(new.profile_id,
      '🎄 「' || m.title || '」 참여 신청이 접수되었어요.' || E'\n\n' ||
      '참가비 ' || pay.amount || '을 아래 계좌로 보내 주세요.' || E'\n' ||
      pay.bank || ' ' || pay.acct || E'\n' || '예금주 ' || pay.holder || E'\n\n' || v_line || E'\n\n' ||
      '입금이 확인되면 이 채팅으로 확정을 알려 드릴게요. 신청한 닉네임과 입금자 이름이 다르면 이 채팅에 입금자 이름을 알려 주세요.');
    if not v_night then perform public.jigi_call('meetpay'); end if;
  elsif tg_op = 'UPDATE' and old.status = 'applied' and new.status <> 'applied' then
    -- 회원이 스스로 취소했거나 앱에서 개설자 화면으로 정한 경우(텔레그램 답장으로 정한 것은 이미 닫혀 있다)
    update public.meet_pay_apps set state = case new.status when 'accepted' then 'paid' when 'cancelled' then 'left' else 'cancelled' end, decided_at = now()
      where meetup_id = new.meetup_id and profile_id = new.profile_id and state = 'wait';
    if found and new.status = 'cancelled' then perform public.jigi_call('meetpay'); end if;
  end if;
  return null;
end $fn$;
drop trigger if exists meetup_applications_pay_note on public.meetup_applications;
create trigger meetup_applications_pay_note after insert or update of status on public.meetup_applications
  for each row execute function public._meet_pay_on_app();

-- 대표 텔레그램으로 보낼 글을 꺼낸다(꺼낸 것은 보낸 것으로 적음). Edge jigi 의 route 'meetpay' 가 부름
create or replace function public.meet_pay_out() returns jsonb language plpgsql security definer set search_path to 'public' as $fn$
declare o jsonb := '[]'::jsonb; r record; v_cnt int; v_note text; n_night int;
begin
  select count(*) into n_night from public.meet_pay_apps where state = 'wait' and tg_sent_at is null and notify_at <= now() and night;
  if n_night >= 2 then
    o := o || to_jsonb((select '🌙 밤사이 신청 ' || n_night || '건 (오후 10시~오전 8시)' || E'\n' || '지금부터 1시간을 재요 — 기한 ' || public._kst_hm(min(a.due_at)) || E'\n'
        || string_agg('· ' || coalesce(p.nickname, '회원') || ' (' || public._kst_hm(a.applied_at) || ' 신청)', E'\n' order by a.applied_at) || E'\n' || '한 분씩 알림이 따로 이어져요.'
      from public.meet_pay_apps a join public.profiles p on p.id = a.profile_id
      where a.state = 'wait' and a.tg_sent_at is null and a.notify_at <= now() and a.night));
  end if;
  for r in select a.no, a.meetup_id, a.profile_id, a.applied_at, a.due_at, a.night, m.title, coalesce(p.nickname, '회원') nick, pay.seats
             from public.meet_pay_apps a join public.meetups m on m.id = a.meetup_id join public.meet_pay pay on pay.meetup_id = a.meetup_id
             join public.profiles p on p.id = a.profile_id
            where a.state = 'wait' and a.tg_sent_at is null and a.notify_at <= now() order by a.applied_at for update of a loop
    select count(*) into v_cnt from public.meetup_applications where meetup_id = r.meetup_id and status in ('applied','accepted');
    select left(regexp_replace(regexp_replace(coalesce(note, ''), '[\w.+-]+@[\w-]+\.[\w.]+', '[이메일]', 'g'), '01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}', '[전화번호]', 'g'), 200) into v_note
      from public.meetup_applications where meetup_id = r.meetup_id and profile_id = r.profile_id;
    o := o || to_jsonb('🎄 ' || r.title || E'\n' || '신청 #신청' || r.no || ' (' || v_cnt || '/' || r.seats || ')' || E'\n'
      || '닉네임: ' || r.nick || E'\n'
      || '신청: ' || public._kst_hm(r.applied_at) || case when r.night then ' (밤사이)' else '' end || case when coalesce(v_note, '') <> '' then ' · 한마디 "' || v_note || '"' else '' end || E'\n'
      || '입금 기한: ' || public._kst_hm(r.due_at) || E'\n\n'
      || '이 메시지에 답장으로' || E'\n' || '· 입금 확인되었음 → 확정' || E'\n' || '· 취소 → 신청 취소');
    update public.meet_pay_apps set tg_sent_at = now() where no = r.no;
  end loop;
  for r in select a.no, a.due_at, coalesce(p.nickname, '회원') nick
             from public.meet_pay_apps a join public.profiles p on p.id = a.profile_id
            where a.state = 'wait' and a.tg_sent_at is not null and a.late_sent_at is null and a.due_at <= now() order by a.due_at for update of a loop
    o := o || to_jsonb('⏰ ' || r.nick || ' 님이 1시간이 지났어요 (기한 ' || public._kst_hm(r.due_at) || '). #신청' || r.no || E'\n'
      || '이 메시지에 답장으로 ''취소'' 하시면 신청이 취소되고 자리가 다시 열려요. 입금이 확인되면 ''입금 확인되었음''이라고 답해 주세요. 그대로 두면 계속 기다려요.');
    update public.meet_pay_apps set late_sent_at = now() where no = r.no;
  end loop;
  for r in select a.no, a.tg_sent_at, coalesce(p.nickname, '회원') nick
             from public.meet_pay_apps a join public.profiles p on p.id = a.profile_id
            where a.state = 'left' and a.left_sent_at is null for update of a loop
    if r.tg_sent_at is not null then o := o || to_jsonb('↩️ ' || r.nick || ' 님이 신청을 스스로 취소했어요. (신청 ' || r.no || '번) 자리가 다시 열렸어요.'); end if;
    update public.meet_pay_apps set left_sent_at = now() where no = r.no;
  end loop;
  return o;
end $fn$;

-- 대표가 텔레그램에서 정함: 확정(입금 확인) / 취소
create or replace function public.meet_pay_decide(p_no bigint, p_accept boolean) returns text language plpgsql security definer set search_path to 'public' as $fn$
declare a public.meet_pay_apps; m public.meetups; pay public.meet_pay; cur text; nick text; v_cnt int;
begin
  select * into a from public.meet_pay_apps where no = p_no for update;
  if a.no is null then return '신청 ' || p_no || '번을 찾지 못했어요.'; end if;
  select coalesce(nickname, '회원') into nick from public.profiles where id = a.profile_id;
  if a.state <> 'wait' then return nick || ' 님 신청은 이미 처리됐어요(' || case a.state when 'paid' then '확정' when 'left' then '스스로 취소' else '취소' end || ').'; end if;
  select * into m from public.meetups where id = a.meetup_id;
  select * into pay from public.meet_pay where meetup_id = a.meetup_id;
  select status into cur from public.meetup_applications where meetup_id = a.meetup_id and profile_id = a.profile_id for update;
  if cur is distinct from 'applied' then
    update public.meet_pay_apps set state = 'cancelled', decided_at = now() where no = p_no;
    return nick || ' 님은 기다리는 신청이 아니에요.';
  end if;
  if p_accept then
    update public.meet_pay_apps set state = 'paid', decided_at = now() where no = p_no;
    update public.meetup_applications set status = 'accepted', decided_at = now() where meetup_id = a.meetup_id and profile_id = a.profile_id;
    insert into public.room_members(room_id, profile_id) values (m.room_id, a.profile_id) on conflict do nothing;
    perform public._jigi_say(a.profile_id, coalesce(pay.accept_msg, '「' || m.title || '」 참여가 확정되었어요! 자세한 이야기는 모임 채팅방에서 나눠요.'));
    select count(*) into v_cnt from public.meetup_applications where meetup_id = a.meetup_id and status = 'accepted';
    return '✅ ' || nick || ' 님 확정했어요. 확정 안내를 보냈고 모임 채팅방에 들어왔어요. (확정 ' || v_cnt || '/' || pay.seats || ')';
  end if;
  update public.meet_pay_apps set state = 'cancelled', decided_at = now() where no = p_no;
  update public.meetup_applications set status = 'cancelled', decided_at = now() where meetup_id = a.meetup_id and profile_id = a.profile_id;
  perform public._jigi_say(a.profile_id, '「' || m.title || '」 참가비 입금이 확인되지 않아 신청이 취소되었어요. 자리가 남아 있으면 모임 화면에서 다시 신청하실 수 있어요.');
  select count(*) into v_cnt from public.meetup_applications where meetup_id = a.meetup_id and status in ('applied','accepted');
  return nick || ' 님 신청을 취소했어요. 취소 안내를 보냈고 자리가 다시 열렸어요. (신청·확정 ' || v_cnt || '/' || pay.seats || ')';
end $fn$;

-- 답장 없이 "입금 확인되었음"만 왔을 때: 기다리는 신청 목록
create or replace function public.meet_pay_waiting() returns jsonb language sql stable security definer set search_path to 'public' as $fn$
  select coalesce(jsonb_agg(jsonb_build_object('no', a.no, 'nick', coalesce(p.nickname, '회원'), 'due', public._kst_hm(a.due_at)) order by a.applied_at), '[]'::jsonb)
    from public.meet_pay_apps a join public.profiles p on p.id = a.profile_id where a.state = 'wait' and a.tg_sent_at is not null $fn$;

-- 앱 [계좌 보기]
create or replace function public.meetup_pay_info(p_meetup uuid) returns jsonb language plpgsql stable security definer set search_path to 'public' as $fn$
declare pay public.meet_pay; v_due timestamptz;
begin
  if auth.uid() is null or not public.is_active_user() then return null; end if;
  select p.* into pay from public.meet_pay p join public.meetups m on m.id = p.meetup_id where p.meetup_id = p_meetup and not coalesce(m.hidden, false);
  if pay.meetup_id is null then return null; end if;
  select due_at into v_due from public.meet_pay_apps where meetup_id = p_meetup and profile_id = auth.uid() and state = 'wait' order by no desc limit 1;
  return jsonb_build_object('bank', pay.bank, 'acct', pay.acct, 'holder', pay.holder, 'amount', pay.amount, 'note', pay.note,
    'due', case when v_due is not null then public._kst_hm(v_due) end,
    'closed', (select count(*) from public.meetup_applications where meetup_id = p_meetup and status in ('applied','accepted')) >= pay.seats);
end $fn$;

revoke all on function public._kst_hm(timestamptz), public._meet_pay_gate(), public._meet_pay_on_app(), public.meet_pay_out(), public.meet_pay_decide(bigint, boolean), public.meet_pay_waiting(), public.meetup_pay_info(uuid) from public, anon, authenticated;
grant execute on function public.meet_pay_out(), public.meet_pay_decide(bigint, boolean), public.meet_pay_waiting(), public._kst_hm(timestamptz) to service_role;
grant execute on function public.meetup_pay_info(uuid) to authenticated, service_role;

-- 놓친 알림 줍기(아침 8시 묶음 · 1시간 지남) — 할 일이 있을 때만 부른다
select cron.unschedule('meet-pay-tick') where exists (select 1 from cron.job where jobname = 'meet-pay-tick');
select cron.schedule('meet-pay-tick', '* * * * *', $$select public.jigi_call('meetpay') where exists (select 1 from public.meet_pay_apps where (state = 'wait' and ((tg_sent_at is null and notify_at <= now()) or (tg_sent_at is not null and late_sent_at is null and due_at <= now()))) or (state = 'left' and left_sent_at is null))$$);

-- ============================================================
-- 210. 뜨개 소식 수집 자료(radar) — 피클이 매일 모은 소식·출처를 서버에 쌓는다 (2026-12-10 대표)
--   흐름: 피클 → 비공개 저장소 yesbeyesnono/knitup-radar → 그 저장소의 자동 작업 → Edge radar-put(연결 열쇠 확인) → radar_ingest
--   대>중>소 분류(cat1·cat2·cat3)는 서버가 매긴다. 도안의 기법 번호·단계는 우리 기법 사전으로 다시 확인한다(틀린 번호는 버림, 단계 = 가장 높은 기법).
--   같은 소식은 한 줄로 합치고(처음 본 날·마지막 본 날·본 날 수), 내용이 바뀐 날마다 radar_item_log 에 그날 모습을 남긴다(가격·기간의 지난 기록).
--   회원·앱은 읽지 못한다(서버만). 출처의 연락처(contacts)도 그대로 보관하되 서버만 본다 — 지기 AI·회원 화면으로 내보내지 말 것.
--   사진은 비공개 보관함 radar 에(i/<사진 지문>.<확장자>).
-- ============================================================
create table if not exists public.radar_sources (
  id text primary key,
  name text, type text, platform text, url text, handle text, region text, country text, craft text,
  contacts jsonb,
  raw jsonb not null,
  first_seen date not null, last_seen date not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.radar_items (
  id text primary key,
  section text not null,
  cat1 text not null, cat2 text not null, cat3 text,
  title text, link text, source_id text,
  image text, image_sha text, image_path text,
  start_on date, end_on date, region text,
  craft text, item_type text, technique_ids text[], level smallint,
  price integer, summary text, about text,
  raw jsonb not null,
  first_seen date not null, last_seen date not null, seen_days integer not null default 1, changed_on date,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists radar_items_cat on public.radar_items (cat1, cat2, cat3);
create index if not exists radar_items_seen on public.radar_items (last_seen desc);
create index if not exists radar_items_when on public.radar_items (end_on) where end_on is not null;
create table if not exists public.radar_item_log (
  item_id text not null, day date not null, raw jsonb not null,
  primary key (item_id, day)
);
create table if not exists public.radar_runs (
  day date primary key, received_at timestamptz not null default now(),
  items integer, fresh integer, changed integer, sources integer, counts jsonb
);
alter table public.radar_sources enable row level security;
alter table public.radar_items enable row level security;
alter table public.radar_item_log enable row level security;
alter table public.radar_runs enable row level security;
revoke all on public.radar_sources, public.radar_items, public.radar_item_log, public.radar_runs from anon, authenticated;
grant all on public.radar_sources, public.radar_items, public.radar_item_log, public.radar_runs to service_role;

insert into storage.buckets (id, name, public) values ('radar', 'radar', false) on conflict (id) do nothing;

create or replace function public._radar_date(p text) returns date
language plpgsql immutable set search_path to 'public' as $fn$
begin
  if p is null or p !~ '^\d{4}-\d{2}-\d{2}$' then return null; end if;
  return p::date;
exception when others then return null;
end $fn$;
revoke all on function public._radar_date(text) from public, anon, authenticated;
grant execute on function public._radar_date(text) to service_role;

create or replace function public.radar_ingest(p_day date, p_data jsonb, p_sources jsonb, p_images jsonb default '{}'::jsonb)
returns jsonb
language plpgsql security definer
set search_path to 'public'
as $fn$
declare
  secs constant text[] := array['shops','supplies','fairs','popups','classes','sns','creators','free'];
  types constant text[] := array['의류','가방·파우치','목도리·숄','소품·키링','모자','인형','수세미·코스터','블랭킷·쿠션','기타'];
  sups constant text[] := array['실','바늘·바늘 세트','마커·단수링','돗바늘','가위','울와인더','프로젝트백·파우치','시침핀·핀','줄자·게이지','키트','책·잡지','기타'];
  sec text; it jsonb; s jsonb; vid text; old jsonb; idmap jsonb;
  c1 text; c2 text; c3 text; vcraft text; vtype text; tids text[]; lv smallint; ab text; absec text; vprice integer;
  n int := 0; nfresh int := 0; nchg int := 0; nsrc int := 0; need jsonb;
begin
  if p_day is null or jsonb_typeof(p_data) is distinct from 'object' then raise exception 'radar: bad input'; end if;

  -- 출처
  if jsonb_typeof(p_sources) = 'array' then
    for s in select value from jsonb_array_elements(p_sources) loop
      continue when coalesce(s->>'id', '') = '';
      insert into public.radar_sources (id, name, type, platform, url, handle, region, country, craft, contacts, raw, first_seen, last_seen)
      values (s->>'id', left(s->>'name', 200), left(s->>'type', 40), left(s->>'platform', 80), left(s->>'url', 500), left(s->>'handle', 120),
              left(s->>'region', 40), left(s->>'country', 60), left(s->>'craft', 20), s->'contacts', s, p_day, p_day)
      on conflict (id) do update set name = excluded.name, type = excluded.type, platform = excluded.platform, url = excluded.url, handle = excluded.handle,
        region = excluded.region, country = excluded.country, craft = excluded.craft, contacts = excluded.contacts, raw = excluded.raw,
        last_seen = greatest(public.radar_sources.last_seen, p_day), updated_at = now();
      nsrc := nsrc + 1;
    end loop;
  end if;

  -- 후기가 가리키는 것을 알아내려고: 이번 자료의 id → 묶음
  select coalesce(jsonb_object_agg(e->>'id', x.sname), '{}'::jsonb) into idmap
    from unnest(secs) as x(sname), jsonb_array_elements(case when jsonb_typeof(p_data->x.sname) = 'array' then p_data->x.sname else '[]'::jsonb end) e
   where coalesce(e->>'id', '') <> '';

  foreach sec in array secs loop
    continue when jsonb_typeof(p_data->sec) is distinct from 'array';
    for it in select value from jsonb_array_elements(p_data->sec) loop
      vid := it->>'id';
      continue when coalesce(vid, '') = '';
      vcraft := case when it->>'craft' in ('코바늘','대바늘') then it->>'craft' end;
      vtype := case when it->>'item_type' = any(types) then it->>'item_type' end;
      tids := null; lv := null; ab := nullif(it->>'about', ''); c3 := null;
      vprice := case when jsonb_typeof(it->'price') = 'number' and (it->>'price')::numeric between 0 and 100000000 then (it->>'price')::numeric::int end;

      if sec in ('creators','free') and vcraft is not null and jsonb_typeof(it->'technique_ids') = 'array' then
        select array_agg(t.id order by t.id), max(t.level)::smallint into tids, lv
          from public.techniques t
         where t.id in (select jsonb_array_elements_text(it->'technique_ids'))
           and not coalesce(t.hidden, false) and t.merged_into is null
           and t.craft::text = case vcraft when '코바늘' then 'crochet' else 'knitting' end;
      end if;

      if sec = 'shops' then c1 := '살 것'; c2 := '가게 소식';
        c3 := case when jsonb_typeof(it->'deals') = 'array' and jsonb_array_length(it->'deals') > 0 then '할인 중' else '상시 소식' end;
      elsif sec = 'supplies' then c1 := '살 것'; c2 := '용품 특가';
        c3 := case when it->>'supply_type' = any(sups) then it->>'supply_type' else '미분류' end;
      elsif sec in ('fairs','popups','classes') then c1 := '갈 곳';
        c2 := case sec when 'fairs' then '페어·박람회' when 'popups' then '팝업' else '클래스·원데이' end;
        c3 := coalesce(nullif(left(it->>'region', 20), ''), '지역 미확인');
      elsif sec in ('creators','free') then c1 := '뜰 것'; c2 := case sec when 'creators' then '작가 신작' else '무료 도안' end;
        c3 := nullif(btrim(coalesce(vcraft, '') || ' ' || coalesce(vtype, '')), '');
        c3 := coalesce(c3, '미분류');
      else c1 := '사람들 말'; c2 := '후기·동향';
        absec := coalesce(idmap->>ab, (select r.section from public.radar_items r where r.id = ab));
        c3 := case when ab is null then '일반 동향'
                   when absec = 'shops' then '가게' when absec = 'supplies' then '용품'
                   when absec in ('fairs','popups','classes') then '행사' when absec in ('creators','free') then '도안'
                   when exists (select 1 from public.radar_sources rs where rs.id = ab) then '작가·가게'
                   else '일반 동향' end;
      end if;

      select r.raw into old from public.radar_items r where r.id = vid;
      if old is null then nfresh := nfresh + 1; elsif old is distinct from it then nchg := nchg + 1; end if;
      if old is null or old is distinct from it then
        insert into public.radar_item_log (item_id, day, raw) values (vid, p_day, it)
        on conflict (item_id, day) do update set raw = excluded.raw;
      end if;

      insert into public.radar_items (id, section, cat1, cat2, cat3, title, link, source_id, image, start_on, end_on, region, craft, item_type,
                                      technique_ids, level, price, summary, about, raw, first_seen, last_seen, changed_on)
      values (vid, sec, c1, c2, c3, left(coalesce(it->>'title', it->>'name'), 300), left(it->>'link', 800), nullif(it->>'source_id', ''),
              nullif(it->>'image', ''), public._radar_date(it->>'start'), public._radar_date(it->>'end'), nullif(left(it->>'region', 20), ''),
              vcraft, vtype, tids, lv, vprice, left(coalesce(it->>'summary', it->>'detail', it->>'note'), 2000), ab, it, p_day, p_day, p_day)
      on conflict (id) do update set section = excluded.section, cat1 = excluded.cat1, cat2 = excluded.cat2, cat3 = excluded.cat3,
        title = excluded.title, link = excluded.link, source_id = excluded.source_id, image = excluded.image,
        start_on = excluded.start_on, end_on = excluded.end_on, region = excluded.region, craft = excluded.craft, item_type = excluded.item_type,
        technique_ids = excluded.technique_ids, level = excluded.level, price = excluded.price, summary = excluded.summary, about = excluded.about,
        seen_days = public.radar_items.seen_days + case when public.radar_items.last_seen < p_day then 1 else 0 end,
        last_seen = greatest(public.radar_items.last_seen, p_day),
        changed_on = case when public.radar_items.raw is distinct from excluded.raw then p_day else public.radar_items.changed_on end,
        raw = excluded.raw, updated_at = now();
      n := n + 1;
    end loop;
  end loop;

  insert into public.radar_runs (day, items, fresh, changed, sources, counts)
  values (p_day, n, nfresh, nchg, nsrc, p_data->'counts')
  on conflict (day) do update set received_at = now(), items = excluded.items, fresh = public.radar_runs.fresh + excluded.fresh,
    changed = public.radar_runs.changed + excluded.changed, sources = excluded.sources, counts = excluded.counts;

  -- 아직 받지 않았거나 바뀐 사진(경로 → 지문은 저장소가 알려 준다)
  select coalesce(jsonb_agg(distinct r.image), '[]'::jsonb) into need
    from public.radar_items r
   where r.last_seen = p_day and r.image is not null and jsonb_typeof(p_images) = 'object'
     and p_images->>r.image is not null and r.image_sha is distinct from p_images->>r.image;

  return jsonb_build_object('ok', true, 'day', p_day, 'items', n, 'fresh', nfresh, 'changed', nchg, 'sources', nsrc, 'need', need);
end $fn$;
revoke all on function public.radar_ingest(date, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.radar_ingest(date, jsonb, jsonb, jsonb) to service_role;

create or replace function public.radar_image_done(p_image text, p_sha text, p_path text)
returns integer
language sql security definer
set search_path to 'public'
as $fn$
  with u as (update public.radar_items set image_sha = p_sha, image_path = p_path, updated_at = now() where image = p_image returning 1)
  select count(*)::int from u;
$fn$;
revoke all on function public.radar_image_done(text, text, text) from public, anon, authenticated;
grant execute on function public.radar_image_done(text, text, text) to service_role;

comment on table public.radar_items is '뜨개 소식 수집 자료(피클) — 한 소식 한 줄, 대>중>소 분류. 서버만 읽음. schema 210';
comment on table public.radar_sources is '수집 출처(작가·가게·커뮤니티)와 연락처 — 서버만 읽음, 지기 AI·회원 화면으로 내보내지 않음. schema 210';

-- ============================================================
-- 211. 온라인 함뜨 공지 카드 예약(2026-12-10 대표 확정 시안 hamtteu_notice_v1 ①+가) — 12-11 20:00 KST 에 지기 글(소개 영상)을 올리고 카드를 켠다
--      영상은 Edge video-upload 의 운영용 길(action import · import_finish, x-jigi-secret)로 홈페이지 videos/ 에서 Cloudflare Stream 으로 가져옴
-- ============================================================
create or replace function public.notice_hamtteu_on() returns void language plpgsql security definer set search_path to 'public' as $f$
begin
  insert into posts(id, author_id, body, video)
  values ('c5c45c17-a11f-4bdf-ac39-cc7e2df5354c', 'e120eb67-b254-4008-92d8-08c95c821e9e',
    E'온라인 함뜨, 이렇게 해요 🧶\n\n1.0.16 부터 뜨친과 영상으로 함께 뜰 수 있어요.\n뜨친과의 대화방 위 [온라인 함뜨]를 누르면 바로 시작하거나 시간을 예약할 수 있어요.\n\n· 같은 뜨친과 하루 30분\n· 영상과 소리는 저장하지 않아요\n\n앱을 1.0.16 으로 업데이트한 뒤 써 보세요.',
    '{"cf":"4945a240e2ff71c4d352ddcc65ceddd2","dur":22.3,"w":1080,"h":1920}'::jsonb)
  on conflict (id) do nothing;
  update app_config set value = (select jsonb_agg(case when e->>'id' = '20261211-hamtteu' then e || '{"active":true}'::jsonb else e end order by ord) from jsonb_array_elements(value) with ordinality t(e,ord)) where key = 'home_notices_v2';
end $f$;
revoke all on function public.notice_hamtteu_on() from public, anon, authenticated;
grant execute on function public.notice_hamtteu_on() to service_role;
select cron.schedule('notice-hamtteu-on', '0 11 11 12 *', $c$select public.notice_hamtteu_on(); select cron.unschedule('notice-hamtteu-on');$c$);

-- ============================================================
-- 212. 가입 이틀 뒤 첫 안내를 지기 채팅의 뜨개 일기 소개로(2026-12-11 대표 확정 시안 first_diary_msg_v1 A안)
--      옛 것: 활동 알림 "첫 작품을 인증하면 Lv.1이 돼요…" → 지기 채팅방의 글 + [뜨개 일기 시작하기] 버튼(card go/diary, 1.0.16~ · 옛 앱은 글만)
--      받는 분: 가입 이틀 뒤까지 인증도 뜨개 일기도 없는 회원, 한 번만(옛 알림을 받은 분 제외). 활동 알림으로는 보내지 않는다
-- ============================================================
create or replace function public.nudge_first_work() returns boolean language plpgsql security definer set search_path to 'public' as $f$
declare sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e'; uid uuid := auth.uid(); p public.profiles; rid uuid;
begin
  if uid is null or uid = sup then return false; end if;
  select * into p from public.profiles where id = uid;
  if p.onboarded_at is null or p.onboarded_at > now() - interval '2 days' then return false; end if;
  if exists (select 1 from public.works where profile_id = uid) then return false; end if;
  if exists (select 1 from public.knit_logs where profile_id = uid) then return false; end if;
  if exists (select 1 from public.notifications where recipient_id = uid and link->>'view' = 'cert') then return false; end if;
  rid := public._support_room(uid);
  if exists (select 1 from public.messages where room_id = rid and sender_id = sup and card->>'src' = 'first_diary') then return false; end if;
  insert into public.messages(room_id, sender_id, body, by_ai, support_seen, card) values (rid, sup,
    E'안녕하세요, 뜨개동네 지기예요 🧶\n\n요즘 뜨고 계신 작품이 있나요?\n\n뜨개 일기에 작품 이름만 적어 두면, 뜨는 동안 사진과 글을 차곡차곡 남길 수 있어요. 다 뜬 날에는 그대로 완성작품 인증으로 이어져요.\n\n아래 ＋ 버튼 › 뜨개 일기에서 시작해요.',
    true, true, jsonb_build_object('type','go','view','diary','label','뜨개 일기 시작하기','src','first_diary'));
  return true;
end $f$;
revoke all on function public.nudge_first_work() from public, anon;
grant execute on function public.nudge_first_work() to authenticated, service_role;

-- ============================================================
-- 213. 뜨친 채팅·신청 푸시를 한눈에(2026-12-12 대표 시안 push_clear_v1 A안 — 회원 문의 3건)
--      푸시 제목 맨 앞에 종류: '뜨친 채팅 · 닉네임' · '채팅 · 닉네임'(뜨친 아님) · '모임 채팅 · 모임 이름' · '단체 채팅 · 방 이름' · '뜨친 신청 · 닉네임' · '뜨친이 되었어요 · 닉네임'
--      chan = Android 알림 묶음(채팅·뜨친은 'chat' — 앱이 만든 묶음이 없으면 FCM 이 기본 묶음으로 보냄). 받는 사람·60초 묶음·차단 제외는 그대로
-- ============================================================
create or replace function public.push_payload(p_id uuid) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare n public.notifications; who text; body text; title text := '뜨개동네'; unread integer; kinds jsonb := '{
  "mention":"님이 회원님을 언급했어요","reply":"님이 댓글을 남겼어요","like":"님이 좋아해요","friend_request":"님이 친구 신청을 보냈어요","friend_accept":"님이 친구 신청을 수락했어요",
  "meetup_join":"님이 모임에 참여했어요","review":"님이 모임 후기를 남겼어요","solved":"님이 회원님의 댓글을 해결로 표시했어요","repost":"님이 회원님의 글을 리포스트했어요",
  "meetup_leave":"님이 모임 참여를 취소했어요","meetup_cancel":"님이 모임을 취소했어요","event_open":"새 이벤트가 열렸어요","event_selected":"이벤트에 선정됐어요!","event_rejected":"이번 이벤트에는 함께하지 못했어요"}';
begin
  select * into n from public.notifications where id = p_id; if n.id is null then return null; end if;
  select count(*) into unread from public.notifications where recipient_id = n.recipient_id and read_at is null;
  if n.kind = 'shop_post' then select s.name into who from public.shops s where s.id = n.shop_id; body := coalesce(who,'가게')||'에 새 소식이 올라왔어요';
  elsif n.kind in ('notice','supporter','cheer','remind') then body := coalesce(n.snippet, '새 소식이 있어요'); title := case when n.kind='supporter' then '서포터즈' when n.kind='notice' then '뜨개동네 지기' else '뜨개동네' end;
  elsif n.kind like 'event_%' then body := kinds->>n.kind; title := '이벤트';
  elsif n.kind = 'friend_request' then select nickname into who from public.profiles where id = n.actor_id; who := coalesce(who,'이웃');
    title := '뜨친 신청 · '||who; body := who||' 님이 뜨친을 신청했어요. 눌러서 인사해 보세요';
  elsif n.kind = 'friend_accept' then select nickname into who from public.profiles where id = n.actor_id; who := coalesce(who,'이웃');
    title := '뜨친이 되었어요 · '||who; body := '이제 '||who||' 님과 대화할 수 있어요';
  else select nickname into who from public.profiles where id = n.actor_id; body := coalesce(who,'이웃')||coalesce(kinds->>n.kind, '님의 새 소식');
    if n.snippet is not null and n.kind in ('mention','reply','review','notice') then body := body||': '||left(n.snippet, 60); end if;
  end if;
  return jsonb_build_object('recipient', n.recipient_id, 'title', title, 'body', body, 'badge', unread, 'kind', n.kind, 'notification_id', n.id,
    'chan', case when n.kind in ('friend_request','friend_accept') then 'chat' end,
    'tokens', (select coalesce(jsonb_agg(jsonb_build_object('token', d.token, 'bundle', d.bundle, 'platform', d.platform)), '[]'::jsonb) from public.device_tokens d where d.profile_id = n.recipient_id and d.disabled_at is null));
end $function$;

create or replace function public.push_chat_payload(p_msg bigint) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare m public.messages; r public.rooms; who text; v_title text; v_body text; v_tokens jsonb; sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e'; v_sup boolean; v_meet text;
begin
  select * into m from public.messages where id = p_msg; if m.id is null then return null; end if;
  select * into r from public.rooms where id = m.room_id; if r.id is null then return null; end if;
  v_sup := exists(select 1 from public.room_members where room_id = m.room_id and profile_id = sup);
  select case when m.sender_id = sup then '뜨개동네 지기' else coalesce(nickname,'이웃') end into who from public.profiles where id = m.sender_id;
  who := coalesce(who,'이웃');
  v_body := coalesce(nullif(left(regexp_replace(coalesce(m.body,''), '\s+', ' ', 'g'), 80), ''), case when m.photo_url is not null then '사진을 보냈어요' when m.place is not null then '장소를 보냈어요' else '새 메시지' end);
  if r.kind = 'direct' then
    v_title := case
      when v_sup then who
      when exists (select 1 from public.friendships f join public.room_members rm on rm.room_id = m.room_id and rm.profile_id <> m.sender_id
                   where f.status = 'accepted' and ((f.requester_id = m.sender_id and f.addressee_id = rm.profile_id) or (f.addressee_id = m.sender_id and f.requester_id = rm.profile_id))) then '뜨친 채팅 · '||who
      else '채팅 · '||who end;
  else
    select title into v_meet from public.meetups where room_id = r.id order by starts_at desc limit 1;
    v_title := case when v_meet is not null then '모임 채팅 · '||coalesce(nullif(r.title,''), v_meet) else '단체 채팅 · '||coalesce(nullif(r.title,''), '단체방') end;
    v_body := who||': '||v_body;
  end if;
  with tg as (
    select rm.profile_id from public.room_members rm join public.profiles p on p.id = rm.profile_id
    where rm.room_id = m.room_id and rm.profile_id <> m.sender_id and rm.profile_id <> sup and not (r.kind <> 'direct' and rm.left_at is not null)
      and p.suspended_at is null and p.deleted_at is null
      and (rm.last_read_at is null or rm.last_read_at < now() - interval '20 seconds')
      and not exists (select 1 from public.friendships f where f.status = 'blocked' and ((f.requester_id = rm.profile_id and f.addressee_id = m.sender_id) or (f.requester_id = m.sender_id and f.addressee_id = rm.profile_id)))
      and not exists (select 1 from public.chat_push_log l where l.room_id = m.room_id and l.profile_id = rm.profile_id and l.sent_at > now() - interval '60 seconds')
      and exists (select 1 from public.device_tokens d where d.profile_id = rm.profile_id and d.disabled_at is null)
  ), lg as (
    insert into public.chat_push_log(room_id, profile_id) select m.room_id, profile_id from tg
    on conflict (room_id, profile_id) do update set sent_at = now() returning profile_id
  )
  select coalesce(jsonb_agg(jsonb_build_object('token', d.token, 'bundle', d.bundle, 'platform', d.platform)), '[]'::jsonb) into v_tokens
    from public.device_tokens d where d.disabled_at is null and d.profile_id in (select profile_id from lg);
  return jsonb_build_object('title', v_title, 'body', v_body, 'kind', 'chat', 'room', m.room_id, 'support', v_sup, 'chan', 'chat', 'tokens', v_tokens);
end $function$;

-- ============================================================
-- 214. 뜨개 마을 런웨이 순번(2026-12-12 대표 — 런웨이 표지의 호수 No.)
--   · 런웨이를 끝까지 걸으면 한 줄, 표지에는 그때까지의 순번(전체 회원 통틀어 몇 번째 런웨이인지)을 적는다
--   · 테스트 계정은 줄을 남기지 않고 다음 번호만 받는다 · 같은 회원이 20초 안에 다시 부르면 새로 세지 않는다
--   · 회원은 표를 직접 읽지 못한다(순번은 함수로만)
-- ============================================================
create table if not exists public.town_runways (
  id bigint generated always as identity primary key,
  profile_id uuid references public.profiles(id) on delete set null,
  scene text,
  created_at timestamptz not null default now()
);
create index if not exists town_runways_who on public.town_runways(profile_id, created_at desc);
alter table public.town_runways enable row level security;
revoke all on public.town_runways from anon, authenticated;
grant all on public.town_runways to service_role;

create or replace function public.town_runway_add(p_scene text default null)
returns int
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); n int;
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  if exists(select 1 from profiles where id = me and is_test) then
    select count(*) + 1 into n from town_runways; return n;
  end if;
  if not exists(select 1 from town_runways where profile_id = me and created_at > now() - interval '20 seconds') then
    insert into town_runways(profile_id, scene) values (me, left(p_scene, 20));
  end if;
  select count(*) into n from town_runways; return n;
end $$;
revoke all on function public.town_runway_add(text) from public, anon;
grant execute on function public.town_runway_add(text) to authenticated, service_role;
-- 215. 뜨개 일기 이어 쓰기 권유(2026-12-12 대표 — 시작한 일기 52개 중 기록 2개 이상이 2개뿐)
--      기록이 1개 이하에서 멈춘 일기에 지기 채팅으로 글 + [이어서 기록하기] 버튼. 활동 알림은 보내지 않는다
--      · 3일째 한 번(멈춘 지 3일 이상 7일 미만) · 7일째 한 번(7일 이상 — 3일째 글 뒤에 기록이 생겼으면 보내지 않음, 3일째 글과는 3일 이상 띄움)
--      · 인증한 일기 · 접어 둔 일기 · 30일 넘게 멈춘 일기 · 테스트·탈퇴·정지 회원 제외
--      · 한 회원에게 하루 1건(가장 오래 멈춘 일기 하나) · 한국 시간 08~22시에만
--      · 보냈는지는 지기 방 messages.card->>'src' = 'diary_d3:<일기 id>' / 'diary_d7:<일기 id>'
--      · 버튼: card {type:go, view:diary, id} — 지금 앱은 뜨개 일기 고르기 창, 다음 판부터 그 일기의 기록 쓰기로 바로
--      크론 diary-next-nudge 매일 10:30 KST
-- ============================================================
create or replace function public.nudge_diary_next() returns integer language plpgsql security definer set search_path to 'public' as $f$
declare sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e'; r record; rid uuid; n integer := 0; h integer;
begin
  h := extract(hour from now() at time zone 'Asia/Seoul');
  if h < 8 or h >= 22 then return 0; end if;
  for r in
    with k as (
      select l.id, l.profile_id, l.title,
             coalesce((select max(p.created_at) from public.posts p where p.log_id = l.id and p.parent_id is null), l.created_at) as last_at
      from public.knit_logs l join public.profiles pr on pr.id = l.profile_id
      where l.work_id is null and l.folded_at is null
        and coalesce(pr.is_test, false) = false and pr.deleted_at is null and pr.suspended_at is null and l.profile_id <> sup
        and (select count(*) from public.posts p where p.log_id = l.id and p.parent_id is null) <= 1
    ), s as (
      select k.*,
        (select max(m.created_at) from public.messages m where m.sender_id = sup and m.card->>'src' = 'diary_d3:'||k.id) as d3_at,
        exists (select 1 from public.messages m where m.sender_id = sup and m.card->>'src' = 'diary_d7:'||k.id) as d7
      from k where k.last_at <= now() - interval '3 days' and k.last_at > now() - interval '30 days'
    ), c as (
      select s.*, case
          when s.d7 then null
          when s.last_at <= now() - interval '7 days' and (s.d3_at is null or (s.d3_at <= now() - interval '3 days' and s.last_at < s.d3_at)) then 'd7'
          when s.last_at > now() - interval '7 days' and s.d3_at is null then 'd3' end as step
      from s
    )
    select distinct on (profile_id) id, profile_id, title, step from c where step is not null order by profile_id, last_at
  loop
    rid := public._support_room(r.profile_id);
    continue when exists (select 1 from public.messages m where m.room_id = rid and m.sender_id = sup and m.card->>'src' like 'diary_d%' and m.created_at > now() - interval '20 hours');
    insert into public.messages(room_id, sender_id, body, by_ai, support_seen, card) values (rid, sup,
      case r.step
        when 'd3' then '「'||r.title||E'」 일기, 어디까지 떴어요? 🧶\n\n사진 한 장만 올려도 기록이 돼요. 쌓인 기록은 완성하는 날 그대로 작품 이야기가 돼요.'
        else E'바쁘셨죠? 「'||r.title||E'」 일기는 잠시 쉬어 가도 괜찮아요.\n\n다시 뜰 때 이어서 기록하거나, 지금은 ''잠시 접어 두기''로 정리해 둘 수 있어요.' end,
      true, true, jsonb_build_object('type','go','view','diary','id',r.id,'label','이어서 기록하기','src','diary_'||r.step||':'||r.id));
    n := n + 1;
  end loop;
  return n;
end $f$;
revoke all on function public.nudge_diary_next() from public, anon, authenticated;
grant execute on function public.nudge_diary_next() to service_role;

select cron.schedule('diary-next-nudge', '30 1 * * *', $$select public.nudge_diary_next()$$);

-- ============================================================
-- 216. 1기 서포터즈 선정 반영 (2026-12-13 대표 [이정표 #6], 마이그레이션 supporters_cohort1 · 시안 supporters1_badge_v1 A안)
--   · supporter_cohorts.ends_at(활동 끝 — 앱이 프로필의 '함께하고 있어요/함께했어요'를 가름. 끝나도 배지는 남는다)
--   · supporter_cohort_enroll(기수): 그 기수 신청자(supporter_applies)를 supporters 에 등록 + profiles.supporter_badge = '<기수 이름> 서포터즈'
--     (앱의 배지·지도 리본은 이 글을 그대로 읽는다 — 2기가 생기면 코드 수정 없이 '2기')
--   · supporter_cohort_announce(기수): 단체방 '서포터즈-<기수>'(방장 지기 + 대표 + 선정된 분) · 공지 글(그 시점 닉네임) · 시작 공지 카드 · 지기 메모
--   · 옛 점수제(등급 finalize_supporters · supporters_enabled)는 그대로 꺼 둔다 — 이 파일은 켜지 않는다
--   · 둘 다 서버(예약·SQL)만 부른다. 여러 번 불러도 같은 결과

alter table public.supporter_cohorts add column if not exists ends_at timestamptz;
update public.supporter_cohorts set ends_at = '2027-03-01 00:00:00+09' where id = 1 and ends_at is null;   -- 1기 활동 ~2027-02-28

create or replace function public.supporter_cohort_enroll(p_cohort integer)
returns integer language plpgsql security definer set search_path to 'public' as $fn$
declare c public.supporter_cohorts; r record; code text; n integer := 0;
begin
  select * into c from public.supporter_cohorts where id = p_cohort;
  if c.id is null then raise exception 'no cohort'; end if;
  for r in select a.user_id from public.supporter_applies a join public.profiles p on p.id = a.user_id
            where a.season = c.name and p.deleted_at is null and not coalesce(p.is_test, false)
              and not exists (select 1 from public.supporters s where s.user_id = a.user_id and s.cohort_id = c.id)
            order by a.created_at loop
    loop code := upper(substr(encode(extensions.gen_random_bytes(4), 'hex'), 1, 6)); exit when not exists (select 1 from public.supporters where ref_code = code); end loop;
    insert into public.supporters(user_id, cohort_id, started_at, ends_at, ref_code)
      values (r.user_id, c.id, now(), coalesce(c.ends_at, now() + interval '90 days'), code);
    n := n + 1;
  end loop;
  update public.profiles p set supporter_badge = c.name || ' 서포터즈'
    from public.supporters s where s.user_id = p.id and s.cohort_id = c.id and s.status = 'active'
     and p.supporter_badge is distinct from c.name || ' 서포터즈';
  return n;
end $fn$;

create or replace function public.supporter_cohort_announce(p_cohort integer)
returns jsonb language plpgsql security definer set search_path to 'public' as $fn$
declare
  sup  constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e';   -- 뜨개동네 지기(방장)
  boss constant uuid := 'bfde3b69-abb7-4aa1-ae98-8a0246882fa7';   -- 대표 계정
  c public.supporter_cohorts; rid uuid; names text; n integer; v_room text; v_title text; v_src text; v_cid text; v_img text; card jsonb;
begin
  select * into c from public.supporter_cohorts where id = p_cohort;
  if c.id is null then raise exception 'no cohort'; end if;
  select count(*), string_agg(p.nickname, ' · ' order by s.id) into n, names
    from public.supporters s join public.profiles p on p.id = s.user_id
   where s.cohort_id = c.id and s.status = 'active' and p.deleted_at is null;
  if n = 0 then return jsonb_build_object('error', 'EMPTY'); end if;
  v_room  := '서포터즈-' || c.name;
  v_title := '니트업 ' || c.name || ' 서포터즈를 소개합니다';
  v_src   := 'seed:supporters' || c.id;
  v_cid   := to_char(now() at time zone 'Asia/Seoul', 'YYYYMMDD') || '-supporters' || c.id || '-intro';
  v_img   := 'https://app.knitup.co.kr/images/notice-supporters' || c.id || '-intro.jpg';

  -- ① 단체방
  select id into rid from public.rooms where kind = 'group' and title = v_room and created_by = sup limit 1;
  if rid is null then insert into public.rooms(kind, title, created_by) values ('group', v_room, sup) returning id into rid; end if;
  insert into public.room_members(room_id, profile_id)
    select rid, x.id from (select sup as id union select boss
      union select s.user_id from public.supporters s join public.profiles p on p.id = s.user_id
             where s.cohort_id = c.id and s.status = 'active' and p.deleted_at is null) x
    on conflict do nothing;
  if not exists (select 1 from public.messages where room_id = rid) then
    insert into public.messages(room_id, sender_id, body, support_seen) values (rid, sup,
      format(E'%s 방이 열렸어요.\n%s 서포터즈로 함께해 주셔서 고맙습니다. 앞으로의 활동을 이 방에서 함께 이야기해요.', v_room, c.name), true);
  end if;

  -- ② 공지 글 (닉네임은 지금 시점의 것)
  insert into public.news_posts(kind, title, body, image_url, src)
    values ('notice', v_title,
      format(E'%s 서포터즈 %s분이 선정되었어요. 함께해 주셔서 고맙습니다.\n\n%s\n\n다음 업데이트부터 지도와 프로필에서 %s 서포터즈 배지를 볼 수 있어요.\n\n선정되신 분들은 "%s" 방에서 앞으로의 활동을 함께 이야기해요.', c.name, n, names, c.name, v_room),
      v_img, v_src)
    on conflict (src) do update set title = excluded.title, body = excluded.body, image_url = excluded.image_url, active = true;

  -- ③ 시작 공지 카드 (이미 같은 기수의 소개 카드가 있으면 다시 넣지 않는다)
  if not exists (select 1 from public.app_config, jsonb_array_elements(value) e where key = 'home_notices_v2' and e->>'id' like '%-supporters' || c.id || '-intro') then
    card := jsonb_build_object('id', v_cid, 'img', v_img, 'kicker', '서포터즈', 'title', v_title,
      'body', format(E'%s 서포터즈 %s분이 선정되었어요.\n함께해 주셔서 고맙습니다.', c.name, n), 'active', true);
    update public.app_config set value = jsonb_build_array(card || jsonb_build_object('btn2', '소개 보기', 'link2', jsonb_build_object('type', 'news', 'src', v_src))) || value where key = 'home_notices_v2';
    update public.app_config set value = jsonb_build_array(card) || value where key = 'home_notices' and jsonb_typeof(value) = 'array';
  end if;

  -- ④ 지기 메모(문의 응대가 읽는 공개된 사실)
  update public.jigi_config set value = regexp_replace(value, '· ' || c.name || ' 서포터즈:[^\n]*',
      format('· %s 서포터즈: 모집은 끝났고 %s분이 선정되어 공지로 소개했어요. 활동은 2027년 2월 28일까지. 배지는 다음 업데이트부터 지도와 프로필에 보여요. 선정된 분들은 채팅의 "%s" 방에서 이야기해요. 첫 만남 날짜·장소와 선물·혜택은 아직 정해지지 않았으니 말하지 않아요.', c.name, n, v_room))
   where key = 'sup_notes' and c.id = 1;

  begin perform cron.unschedule('supporters' || c.id || '-announce'); exception when others then null; end;   -- 한 번 하고 예약을 지운다
  return jsonb_build_object('room', rid, 'members', n, 'card', v_cid);
end $fn$;

revoke all on function public.supporter_cohort_enroll(integer), public.supporter_cohort_announce(integer) from public, anon, authenticated;
grant execute on function public.supporter_cohort_enroll(integer), public.supporter_cohort_announce(integer) to service_role;

-- 2026-12-13 적용: 옛 시험 등록 1건(id 13)은 status 'withdrawn'(지우면 점수 기록 27건이 함께 지워져서 남김) · select supporter_cohort_enroll(1) → 16명
-- select cron.schedule('supporters1-announce', '0 0 14 12 *', $$select public.supporter_cohort_announce(1)$$);   -- 12-14 09:00 KST 한 번(스스로 지움)
-- 217. 대화방에 뜨친 더 초대하기 (2026-12-13 대표 확정 시안 group_invite_v2 — 회원 문의 12-13, [이정표 #9])
--   room_invite(p_room, p_ids) → 초대된 방의 id
--   · 방에 있는 누구나(방장만이 아님) 자기 뜨친을 초대한다. 한 번에 10명까지
--   · 일반 단체방(모임·클래스·문의 방 아님): 그 방에 더한다. 나갔던 분은 left_at 을 비우고 joined_at 을 지금으로(앱은 joined_at 뒤의 대화부터 보여 줌)
--   · 1:1 방(지기 방·문의 방 제외, 상대가 내 뜨친일 때): 그 방은 그대로 두고 나 + 상대 + 고른 뜨친으로 새 단체방을 만들어 그 id 를 돌려준다
--   · 대상: 부르는 사람의 뜨친(accepted)만 · 정지·탈퇴 제외 · 지금 방에 있는 누군가와 서로 차단한 사이면 조용히 뺌 · 테스트 계정은 테스트 계정만(schema 191)
--   · 대화방에 안내 한 줄(보낸 사람 = 초대한 사람, card.type = 'invite' — 새 앱은 가운데 안내 줄로, 옛 앱은 보통 글로 보임)
--     '○○ 님이 △△ 님을 초대했어요' / '○○ 님이 △△, □□ 님과 단체방을 만들었어요'
--   · 푸시는 그 안내 글이 보통 채팅 푸시(schema 213 — '단체 채팅 · 방 이름')로 나간다. 초대받은 분의 last_read_at 을 30초 앞으로 두어 '보고 있는 중'으로 빠지지 않게 함
--   · 추가만: 기존 정책·함수는 그대로(push_chat_payload 는 안내 글일 때 본문 앞의 '닉네임: '만 뺌)
create or replace function public.room_invite(p_room uuid, p_ids uuid[])
returns uuid language plpgsql security definer set search_path to 'public' as $f$
declare v_me uuid := auth.uid(); r public.rooms; v_other uuid; v_ids uuid[]; v_names text; v_my text; v_room uuid; v_past timestamptz := now() - interval '30 seconds';
  sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e';
begin
  if v_me is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if not public.is_active_user() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into r from public.rooms where id = p_room;
  if r.id is null or not exists (select 1 from public.room_members where room_id = p_room and profile_id = v_me and left_at is null) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(array_length(p_ids, 1), 0) = 0 then raise exception '초대할 뜨친을 골라 주세요' using errcode = 'P0001'; end if;
  if array_length(p_ids, 1) > 10 then raise exception '한 번에 10명까지 초대할 수 있어요' using errcode = 'P0001'; end if;
  if coalesce(r.inquiry, false) or exists (select 1 from public.meetups where room_id = p_room) or exists (select 1 from public.shop_posts where room_id = p_room) then
    raise exception '이 대화방에는 초대할 수 없어요' using errcode = 'P0001';
  end if;
  if r.kind = 'direct' then
    select profile_id into v_other from public.room_members where room_id = p_room and profile_id <> v_me limit 1;
    if v_other is null or v_other = sup or public.test_wall(v_me, v_other)
       or not exists (select 1 from public.profiles where id = v_other and suspended_at is null and deleted_at is null)
       or not exists (select 1 from public.friendships f where f.status = 'accepted'
                      and ((f.requester_id = v_me and f.addressee_id = v_other) or (f.requester_id = v_other and f.addressee_id = v_me))) then
      raise exception '뜨친과의 대화방에서만 초대할 수 있어요' using errcode = 'P0001';
    end if;
  end if;

  select array_agg(p.id order by p.nickname), string_agg(p.nickname, ', ' order by p.nickname) into v_ids, v_names
  from public.profiles p
  where p.id = any(p_ids) and p.id <> v_me and p.id is distinct from v_other and p.id <> sup
    and p.suspended_at is null and p.deleted_at is null
    and not public.test_wall(v_me, p.id)
    and exists (select 1 from public.friendships f where f.status = 'accepted'
                and ((f.requester_id = v_me and f.addressee_id = p.id) or (f.requester_id = p.id and f.addressee_id = v_me)))
    and not exists (select 1 from public.room_members m where m.room_id = p_room and m.profile_id = p.id and m.left_at is null)   -- 이미 있는 분(1:1 에서는 상대)
    and not exists (select 1 from public.room_members m join public.friendships f on f.status = 'blocked'
                      and ((f.requester_id = m.profile_id and f.addressee_id = p.id) or (f.requester_id = p.id and f.addressee_id = m.profile_id))
                    where m.room_id = p_room and m.left_at is null);   -- 방에 있는 누군가와 서로 차단한 사이
  if v_ids is null then raise exception '초대할 수 있는 분이 없어요' using errcode = 'P0001'; end if;

  select coalesce(nickname, '이웃') into v_my from public.profiles where id = v_me;
  if r.kind = 'direct' then
    v_room := gen_random_uuid();
    insert into public.rooms(id, kind, created_by) values (v_room, 'group', v_me);
    insert into public.room_members(room_id, profile_id) values (v_room, v_me);
    insert into public.room_members(room_id, profile_id, last_read_at) values (v_room, v_other, v_past);
    insert into public.room_members(room_id, profile_id, last_read_at) select v_room, x, v_past from unnest(v_ids) x;
    select (select nickname from public.profiles where id = v_other)||', '||v_names into v_names;
    insert into public.messages(room_id, sender_id, body, card)
      values (v_room, v_me, v_my||' 님이 '||v_names||' 님과 단체방을 만들었어요', jsonb_build_object('type', 'invite', 'ids', to_jsonb(array_prepend(v_other, v_ids)), 'made', true));
  else
    v_room := p_room;
    insert into public.room_members(room_id, profile_id, last_read_at) select v_room, x, v_past from unnest(v_ids) x
      on conflict (room_id, profile_id) do update set left_at = null, archived_at = null, joined_at = now(), last_read_at = v_past;
    insert into public.messages(room_id, sender_id, body, card)
      values (v_room, v_me, v_my||' 님이 '||v_names||' 님을 초대했어요', jsonb_build_object('type', 'invite', 'ids', to_jsonb(v_ids)));
  end if;
  return v_room;
end $f$;
revoke all on function public.room_invite(uuid, uuid[]) from public, anon;
grant execute on function public.room_invite(uuid, uuid[]) to authenticated, service_role;

-- 초대 안내 글의 푸시 본문에는 '닉네임: ' 을 붙이지 않는다(글이 이미 '○○ 님이 …'로 시작) — 나머지는 schema 213 그대로
create or replace function public.push_chat_payload(p_msg bigint) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare m public.messages; r public.rooms; who text; v_title text; v_body text; v_tokens jsonb; sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e'; v_sup boolean; v_meet text;
begin
  select * into m from public.messages where id = p_msg; if m.id is null then return null; end if;
  select * into r from public.rooms where id = m.room_id; if r.id is null then return null; end if;
  v_sup := exists(select 1 from public.room_members where room_id = m.room_id and profile_id = sup);
  select case when m.sender_id = sup then '뜨개동네 지기' else coalesce(nickname,'이웃') end into who from public.profiles where id = m.sender_id;
  who := coalesce(who,'이웃');
  v_body := coalesce(nullif(left(regexp_replace(coalesce(m.body,''), '\s+', ' ', 'g'), 80), ''), case when m.photo_url is not null then '사진을 보냈어요' when m.place is not null then '장소를 보냈어요' else '새 메시지' end);
  if r.kind = 'direct' then
    v_title := case
      when v_sup then who
      when exists (select 1 from public.friendships f join public.room_members rm on rm.room_id = m.room_id and rm.profile_id <> m.sender_id
                   where f.status = 'accepted' and ((f.requester_id = m.sender_id and f.addressee_id = rm.profile_id) or (f.addressee_id = m.sender_id and f.requester_id = rm.profile_id))) then '뜨친 채팅 · '||who
      else '채팅 · '||who end;
  else
    select title into v_meet from public.meetups where room_id = r.id order by starts_at desc limit 1;
    v_title := case when v_meet is not null then '모임 채팅 · '||coalesce(nullif(r.title,''), v_meet) else '단체 채팅 · '||coalesce(nullif(r.title,''), '단체방') end;
    if coalesce(m.card->>'type', '') <> 'invite' then v_body := who||': '||v_body; end if;
  end if;
  with tg as (
    select rm.profile_id from public.room_members rm join public.profiles p on p.id = rm.profile_id
    where rm.room_id = m.room_id and rm.profile_id <> m.sender_id and rm.profile_id <> sup and not (r.kind <> 'direct' and rm.left_at is not null)
      and p.suspended_at is null and p.deleted_at is null
      and (rm.last_read_at is null or rm.last_read_at < now() - interval '20 seconds')
      and not exists (select 1 from public.friendships f where f.status = 'blocked' and ((f.requester_id = rm.profile_id and f.addressee_id = m.sender_id) or (f.requester_id = m.sender_id and f.addressee_id = rm.profile_id)))
      and not exists (select 1 from public.chat_push_log l where l.room_id = m.room_id and l.profile_id = rm.profile_id and l.sent_at > now() - interval '60 seconds')
      and exists (select 1 from public.device_tokens d where d.profile_id = rm.profile_id and d.disabled_at is null)
  ), lg as (
    insert into public.chat_push_log(room_id, profile_id) select m.room_id, profile_id from tg
    on conflict (room_id, profile_id) do update set sent_at = now() returning profile_id
  )
  select coalesce(jsonb_agg(jsonb_build_object('token', d.token, 'bundle', d.bundle, 'platform', d.platform)), '[]'::jsonb) into v_tokens
    from public.device_tokens d where d.disabled_at is null and d.profile_id in (select profile_id from lg);
  return jsonb_build_object('title', v_title, 'body', v_body, 'kind', 'chat', 'room', m.room_id, 'support', v_sup, 'chan', 'chat', 'tokens', v_tokens);
end $function$;

-- 218. 관리자 페이지에서 단체방 읽고 답하기 (2026-12-14 대표 [이정표 #10])
--   · 관리자 페이지 › 지기 문의함 › '단체방' 칸: 지기가 들어가 있는 단체방(서포터즈-1기 등)을 골라 대화를 읽고, 지기 이름으로 답을 보낸다
--     읽기는 기존 관리자 열람 정책(rooms·room_members·messages *_admin_select), 보내기는 기존 admin_reply_support(관리자만 · 지기가 든 방만 · admin_logs 에 보낸 관리자 기록 · 채팅 푸시)
--   · push_chat_payload: 'support'(앱이 푸시를 누르면 지기 1:1 방을 여는 표시)를 1:1 방에만. 그 전에는 지기가 든 단체방의 푸시를 눌러도 지기 1:1 방이 열렸음

create or replace function public.push_chat_payload(p_msg bigint) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare m public.messages; r public.rooms; who text; v_title text; v_body text; v_tokens jsonb; sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e'; v_sup boolean; v_meet text;
begin
  select * into m from public.messages where id = p_msg; if m.id is null then return null; end if;
  select * into r from public.rooms where id = m.room_id; if r.id is null then return null; end if;
  v_sup := r.kind = 'direct' and exists(select 1 from public.room_members where room_id = m.room_id and profile_id = sup);   -- 218: 지기 1:1 방만(지기가 든 단체방의 푸시는 그 단체방으로)
  select case when m.sender_id = sup then '뜨개동네 지기' else coalesce(nickname,'이웃') end into who from public.profiles where id = m.sender_id;
  who := coalesce(who,'이웃');
  v_body := coalesce(nullif(left(regexp_replace(coalesce(m.body,''), '\s+', ' ', 'g'), 80), ''), case when m.photo_url is not null then '사진을 보냈어요' when m.place is not null then '장소를 보냈어요' else '새 메시지' end);
  if r.kind = 'direct' then
    v_title := case
      when v_sup then who
      when exists (select 1 from public.friendships f join public.room_members rm on rm.room_id = m.room_id and rm.profile_id <> m.sender_id
                   where f.status = 'accepted' and ((f.requester_id = m.sender_id and f.addressee_id = rm.profile_id) or (f.addressee_id = m.sender_id and f.requester_id = rm.profile_id))) then '뜨친 채팅 · '||who
      else '채팅 · '||who end;
  else
    select title into v_meet from public.meetups where room_id = r.id order by starts_at desc limit 1;
    v_title := case when v_meet is not null then '모임 채팅 · '||coalesce(nullif(r.title,''), v_meet) else '단체 채팅 · '||coalesce(nullif(r.title,''), '단체방') end;
    if coalesce(m.card->>'type', '') <> 'invite' then v_body := who||': '||v_body; end if;
  end if;
  with tg as (
    select rm.profile_id from public.room_members rm join public.profiles p on p.id = rm.profile_id
    where rm.room_id = m.room_id and rm.profile_id <> m.sender_id and rm.profile_id <> sup and not (r.kind <> 'direct' and rm.left_at is not null)
      and p.suspended_at is null and p.deleted_at is null
      and (rm.last_read_at is null or rm.last_read_at < now() - interval '20 seconds')
      and not exists (select 1 from public.friendships f where f.status = 'blocked' and ((f.requester_id = rm.profile_id and f.addressee_id = m.sender_id) or (f.requester_id = m.sender_id and f.addressee_id = rm.profile_id)))
      and not exists (select 1 from public.chat_push_log l where l.room_id = m.room_id and l.profile_id = rm.profile_id and l.sent_at > now() - interval '60 seconds')
      and exists (select 1 from public.device_tokens d where d.profile_id = rm.profile_id and d.disabled_at is null)
  ), lg as (
    insert into public.chat_push_log(room_id, profile_id) select m.room_id, profile_id from tg
    on conflict (room_id, profile_id) do update set sent_at = now() returning profile_id
  )
  select coalesce(jsonb_agg(jsonb_build_object('token', d.token, 'bundle', d.bundle, 'platform', d.platform)), '[]'::jsonb) into v_tokens
    from public.device_tokens d where d.disabled_at is null and d.profile_id in (select profile_id from lg);
  return jsonb_build_object('title', v_title, 'body', v_body, 'kind', 'chat', 'room', m.room_id, 'support', v_sup, 'chan', 'chat', 'tokens', v_tokens);
end $function$;

-- 219. 담당자 관리자 로그인: 이메일·비밀번호 + 메일 인증번호 (2026-12-14 대표 [이정표 #11])
--   서버의 마이그레이션 이름은 s218_admin_pw_login(같은 날 #10 이 218 을 먼저 써서 기록 번호는 219)
--   대표: "관리자의 경우 아이디/패스워드로 가입을 우선 시키고, 이차인증으로 이메일로 보낸 인증번호를 넣는 방식" · 권한은 모든 권한
--   · admins.mfa_email = true 인 관리자(담당자)는 is_admin() 이 '비밀번호 확인 + 그 뒤 10분 안에 메일 인증번호로 로그인한 세션'에서만 참
--       ① 비밀번호로 로그인한 세션이 admin_pw_mark() → admin_pw_proofs 에 시각을 남김(세션의 amr 에 5분 안의 password 가 있어야 함)
--       ② 그 세션을 이 기기에서만 닫고 메일 인증번호(signInWithOtp → verifyOtp)로 다시 로그인
--       ③ is_admin(): 세션 amr 의 otp 시각 10분 전 ~ otp 시각 사이에 ① 기록이 있어야 참
--     → 비밀번호만 알거나, 메일함만 열어서는(비밀번호를 새로 정하지 않는 한) 관리자 화면이 열리지 않는다
--   · 기존 관리자(mfa_email = false — 대표·지기·팀원의 구글/애플 로그인)는 그대로
--   · 초대: admin_invites 에 이메일을 넣어 두면(서버에서 SQL) 그 메일함으로 인증번호를 받아 비밀번호를 정한 사람이
--     admin_claim_invite() 로 스스로 관리자(mfa_email = true)가 된다. 비밀번호를 누가 대신 정해 전달하지 않는다
--   · 추가만: is_admin 은 같은 이름·같은 반환으로 바꿈(기존 행은 결과가 같음), 새 칼럼 기본값 false
--   · 메일은 Supabase 인증 메일(Magic Link / Confirm signup 템플릿에 {{ .Token }})로 나간다 — 서버 메일 설정은 대표가 대시보드에서
--   원본: supabase/admin_pw_login.sql

-- 220. 관리자 페이지 단체방 — 사진·🔔 알림·방 만들기·사람 넣고 빼기 (2026-12-14 대표 [이정표 #10] "뺀것 다 넣어줘")
--   · 사진: 새 함수 없음 — 1:1 과 같이 chat-photos 에 올린 뒤 admin_reply_support(p_photo)
--   · admin_group_send(p_room, p_body, p_photo, p_bell): 지기 이름으로 보내고, p_bell 이면 그 방 회원 모두의 활동 알림에 한 줄
--       (채팅 푸시는 글 자체로 이미 나가므로 알림 쪽은 push '0' · 누르면 그 단체방 {type:view, room} — 옛 앱은 채팅 목록까지)
--   · admin_group_create(p_title, p_ids): 방장 = 지기인 단체방을 만들고 고른 회원을 넣는다(지기 + 회원 · 50명까지) · 안내 줄 card.type='invite'
--   · admin_group_add(p_room, p_ids): 지기가 든 단체방에 회원을 넣는다(나갔던 분은 다시 · 20명씩) · 안내 줄
--   · admin_group_remove(p_room, p_id): 그 회원을 방에서 뺀다 = left_at 만 채움(지우지 않음 — 대화·기록은 그대로)
--   · 모임·클래스·문의 방은 넣고 빼기 안 됨(모임 화면에서 참여·취소) · 지기는 뺄 수 없음
--   · 탈퇴·정지 회원 제외 · 테스트 계정과 실제 회원을 한 방에 섞지 않음(schema 191 의 벽) · 방에 있는 누군가와 서로 차단한 사이면 조용히 뺌
--   · 모두 관리자만(is_admin) · 누가 했는지 admin_logs(admin_id = 그 관리자)
create or replace function public._admin_group_ok(p_room uuid) returns public.rooms
language plpgsql security definer set search_path to 'public' as $f$
declare r public.rooms; sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e';
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다' using errcode = '42501'; end if;
  select * into r from public.rooms where id = p_room;
  if r.id is null or r.kind <> 'group' or not exists (select 1 from public.room_members where room_id = p_room and profile_id = sup and left_at is null) then
    raise exception '지기가 들어 있는 단체방이 아니에요' using errcode = 'P0001';
  end if;
  return r;
end $f$;
revoke all on function public._admin_group_ok(uuid) from public, anon, authenticated;
grant execute on function public._admin_group_ok(uuid) to service_role;

-- 넣을 수 있는 회원만 골라 낸다(탈퇴·정지·지기 제외, 이미 있는 분 제외, 방 사람과 서로 차단 제외)
create or replace function public._admin_group_pick(p_room uuid, p_ids uuid[]) returns uuid[]
language sql stable security definer set search_path to 'public' as $f$
  select array_agg(p.id order by p.nickname)
  from public.profiles p
  where p.id = any(p_ids) and p.id <> 'e120eb67-b254-4008-92d8-08c95c821e9e'::uuid
    and p.suspended_at is null and p.deleted_at is null
    and (p_room is null or not exists (select 1 from public.room_members m where m.room_id = p_room and m.profile_id = p.id and m.left_at is null))
    and (p_room is null or not exists (select 1 from public.room_members m join public.friendships f on f.status = 'blocked'
              and ((f.requester_id = m.profile_id and f.addressee_id = p.id) or (f.requester_id = p.id and f.addressee_id = m.profile_id))
            where m.room_id = p_room and m.left_at is null));
$f$;
revoke all on function public._admin_group_pick(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public._admin_group_pick(uuid, uuid[]) to service_role;

-- 테스트 계정과 실제 회원이 한 방에 섞이면 거절
create or replace function public._admin_group_mix(p_room uuid, p_ids uuid[]) returns void
language plpgsql stable security definer set search_path to 'public' as $f$
declare n_test int; n_real int;
begin
  select count(*) filter (where coalesce(p.is_test,false)), count(*) filter (where not coalesce(p.is_test,false) and not exists (select 1 from public.admins a where a.profile_id = p.id))
    into n_test, n_real
  from public.profiles p
  where (p.id = any(p_ids) or (p_room is not null and p.id in (select profile_id from public.room_members where room_id = p_room and left_at is null)))
    and p.id <> 'e120eb67-b254-4008-92d8-08c95c821e9e'::uuid;
  if n_test > 0 and n_real > 0 then raise exception '테스트 계정과 실제 회원은 한 방에 넣을 수 없어요' using errcode = 'P0001'; end if;
end $f$;
revoke all on function public._admin_group_mix(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public._admin_group_mix(uuid, uuid[]) to service_role;

create or replace function public.admin_group_send(p_room uuid, p_body text default null, p_photo text default null, p_bell boolean default false)
returns bigint language plpgsql security definer set search_path to 'public' as $f$
declare mid bigint; r public.rooms; n int := 0; sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e';
begin
  r := public._admin_group_ok(p_room);
  mid := public.admin_reply_support(p_room, p_body, p_photo);
  if p_bell then
    insert into public.notifications(recipient_id, actor_id, kind, snippet, link)
      select rm.profile_id, sup, 'notice',
             left(coalesce(nullif(r.title,''),'단체방')||' · 지기: '||coalesce(nullif(regexp_replace(coalesce(p_body,''), '\s+', ' ', 'g'), ''), '사진'), 200),
             jsonb_build_object('type','view','view','chats','room',p_room,'push','0')
      from public.room_members rm join public.profiles p on p.id = rm.profile_id
      where rm.room_id = p_room and rm.left_at is null and rm.profile_id <> sup and p.deleted_at is null and p.suspended_at is null;
    get diagnostics n = row_count;
    perform public.admin_log('group_bell', 'room', p_room::text, jsonb_build_object('message_id', mid, 'count', n));
  end if;
  return mid;
end $f$;
revoke all on function public.admin_group_send(uuid, text, text, boolean) from public, anon;
grant execute on function public.admin_group_send(uuid, text, text, boolean) to authenticated, service_role;

create or replace function public.admin_group_create(p_title text, p_ids uuid[])
returns uuid language plpgsql security definer set search_path to 'public' as $f$
declare v_room uuid := gen_random_uuid(); v_ids uuid[]; v_names text; mid bigint; v_title text := left(btrim(coalesce(p_title,'')), 40);
  v_past timestamptz := now() - interval '30 seconds'; sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e';
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다' using errcode = '42501'; end if;
  if v_title = '' then raise exception '방 이름을 적어 주세요' using errcode = 'P0001'; end if;
  if coalesce(array_length(p_ids,1),0) = 0 then raise exception '넣을 회원을 골라 주세요' using errcode = 'P0001'; end if;
  if array_length(p_ids,1) > 50 then raise exception '한 번에 50명까지 넣을 수 있어요' using errcode = 'P0001'; end if;
  v_ids := public._admin_group_pick(null, p_ids);
  if v_ids is null then raise exception '넣을 수 있는 회원이 없어요' using errcode = 'P0001'; end if;
  perform public._admin_group_mix(null, v_ids);
  select string_agg(nickname, ', ' order by nickname) into v_names from public.profiles where id = any(v_ids);
  insert into public.rooms(id, kind, title, created_by) values (v_room, 'group', v_title, sup);
  insert into public.room_members(room_id, profile_id, last_read_at) values (v_room, sup, now());
  insert into public.room_members(room_id, profile_id, last_read_at) select v_room, x, v_past from unnest(v_ids) x;
  insert into public.messages(room_id, sender_id, body, card)
    values (v_room, sup, '뜨개동네 지기가 '||v_names||' 님과 단체방을 만들었어요', jsonb_build_object('type','invite','ids',to_jsonb(v_ids),'made',true))
    returning id into mid;
  perform public.admin_log('group_create', 'room', v_room::text, jsonb_build_object('title', v_title, 'ids', to_jsonb(v_ids)));
  perform public.chat_push(mid);
  return v_room;
end $f$;
revoke all on function public.admin_group_create(text, uuid[]) from public, anon;
grant execute on function public.admin_group_create(text, uuid[]) to authenticated, service_role;

create or replace function public.admin_group_add(p_room uuid, p_ids uuid[])
returns int language plpgsql security definer set search_path to 'public' as $f$
declare r public.rooms; v_ids uuid[]; v_names text; mid bigint; v_past timestamptz := now() - interval '30 seconds'; sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e';
begin
  r := public._admin_group_ok(p_room);
  if coalesce(r.inquiry,false) or exists (select 1 from public.meetups where room_id = p_room) or exists (select 1 from public.shop_posts where room_id = p_room) then
    raise exception '모임·클래스 방은 모임 화면에서 참여·취소해 주세요' using errcode = 'P0001';
  end if;
  if coalesce(array_length(p_ids,1),0) = 0 then raise exception '넣을 회원을 골라 주세요' using errcode = 'P0001'; end if;
  if array_length(p_ids,1) > 20 then raise exception '한 번에 20명까지 넣을 수 있어요' using errcode = 'P0001'; end if;
  v_ids := public._admin_group_pick(p_room, p_ids);
  if v_ids is null then raise exception '넣을 수 있는 회원이 없어요(이미 있거나, 방 사람과 차단한 사이)' using errcode = 'P0001'; end if;
  perform public._admin_group_mix(p_room, v_ids);
  select string_agg(nickname, ', ' order by nickname) into v_names from public.profiles where id = any(v_ids);
  insert into public.room_members(room_id, profile_id, last_read_at) select p_room, x, v_past from unnest(v_ids) x
    on conflict (room_id, profile_id) do update set left_at = null, archived_at = null, joined_at = now(), last_read_at = v_past;
  insert into public.messages(room_id, sender_id, body, card)
    values (p_room, sup, '뜨개동네 지기가 '||v_names||' 님을 초대했어요', jsonb_build_object('type','invite','ids',to_jsonb(v_ids)))
    returning id into mid;
  perform public.admin_log('group_add', 'room', p_room::text, jsonb_build_object('ids', to_jsonb(v_ids)));
  perform public.chat_push(mid);
  return array_length(v_ids,1);
end $f$;
revoke all on function public.admin_group_add(uuid, uuid[]) from public, anon;
grant execute on function public.admin_group_add(uuid, uuid[]) to authenticated, service_role;

create or replace function public.admin_group_remove(p_room uuid, p_id uuid)
returns boolean language plpgsql security definer set search_path to 'public' as $f$
declare r public.rooms; sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e';
begin
  r := public._admin_group_ok(p_room);
  if coalesce(r.inquiry,false) or exists (select 1 from public.meetups where room_id = p_room) or exists (select 1 from public.shop_posts where room_id = p_room) then
    raise exception '모임·클래스 방은 모임 화면에서 참여·취소해 주세요' using errcode = 'P0001';
  end if;
  if p_id = sup then raise exception '지기는 뺄 수 없어요' using errcode = 'P0001'; end if;
  update public.room_members set left_at = now(), archived_at = null where room_id = p_room and profile_id = p_id and left_at is null;
  if not found then raise exception '이 방에 있는 회원이 아니에요' using errcode = 'P0001'; end if;
  perform public.admin_log('group_remove', 'room', p_room::text, jsonb_build_object('profile_id', p_id));
  return true;
end $f$;
revoke all on function public.admin_group_remove(uuid, uuid) from public, anon;
grant execute on function public.admin_group_remove(uuid, uuid) to authenticated, service_role;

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

-- ============================================================
-- 222. 산타 마을 칭찬 나무 쪽지 — 서버에 저장해 회원끼리 서로 보이게 (2026-12-14 대표 [이정표 #1-10] "진행해")
--   · 쪽지는 회원 한 명이 하루(한국 시간) 한 장 · 40자 · 연락처·링크·광고 글은 서버도 막음
--   · 그날 건 쪽지는 그날 안에 고칠 수 있고, 내리면 감춤(지우지 않음 — deleted_at)
--   · 응원(♥)은 한 사람이 쪽지 하나에 한 번 · 내 쪽지에는 못 누름
--   · 신고: 신고한 사람에게는 바로 가려짐 · 서로 다른 세 사람이 신고하면 모두에게 가려짐(hidden_at, 되돌리기는 null 로)
--   · 테스트 계정의 쪽지는 테스트 계정·관리자에게만 보이고, 테스트 계정의 응원·신고는 실제 회원 쪽지에 닿지 않는다(test_wall 과 같은 뜻)
--   · 쓰기는 마을 문(town_gate)을 지난 회원만 — 지금은 내부 테스터, 12-21 부터 모두
--   · 회원은 표를 직접 읽지 못한다(함수로만). 이웃 쪽지에는 닉네임만(사진·동네·위치 없음)
-- ============================================================
create table if not exists public.xmas_wishes (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 40),
  paper smallint not null default 0 check (paper between 0 and 3),
  deco smallint not null default 0 check (deco between 0 and 3),
  ang real not null default 0,
  kday date not null default ((now() at time zone 'Asia/Seoul')::date),
  is_test boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  hidden_at timestamptz
);
create unique index if not exists xmas_wishes_one_a_day on public.xmas_wishes(profile_id, kday);
create index if not exists xmas_wishes_new on public.xmas_wishes(created_at desc) where deleted_at is null and hidden_at is null;

create table if not exists public.xmas_wish_likes (
  wish_id bigint not null references public.xmas_wishes(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (wish_id, profile_id)
);
create table if not exists public.xmas_wish_reports (
  wish_id bigint not null references public.xmas_wishes(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (wish_id, profile_id)
);
alter table public.xmas_wishes enable row level security;
alter table public.xmas_wish_likes enable row level security;
alter table public.xmas_wish_reports enable row level security;
revoke all on public.xmas_wishes, public.xmas_wish_likes, public.xmas_wish_reports from anon, authenticated;
grant all on public.xmas_wishes, public.xmas_wish_likes, public.xmas_wish_reports to service_role;

-- 쓸 수 있는 회원인가(문 · 정지 · 탈퇴)
create or replace function public._xw_can()
returns boolean language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); g jsonb;
begin
  if me is null then return false; end if;
  if exists(select 1 from profiles where id = me and (suspended_at is not null or deleted_at is not null)) then return false; end if;
  g := public.town_gate();
  return coalesce((g->>'open')::boolean, false) or coalesce((g->>'tester')::boolean, false);
end $$;
revoke all on function public._xw_can() from public, anon, authenticated;

-- 칭찬 나무 읽기: 내 쪽지(전부) + 이웃 쪽지(새 것부터 p_limit 장, p_after 를 주면 그 번호보다 새로 걸린 것만 — 마을에 있는 동안 1분마다)
-- (처음 올린 xmas_wish_list(int) 는 s222b 에서 지우고 이 모양으로 바꿈 — 쪽지가 모두 트리에 한 장씩 걸리게 400장까지)
drop function if exists public.xmas_wish_list(int);
create or replace function public.xmas_wish_list(p_limit int default 400, p_after bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); tst boolean; adm boolean; today date := (now() at time zone 'Asia/Seoul')::date; mine jsonb; others jsonb; n int;
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  select coalesce(is_test, false) into tst from profiles where id = me;
  adm := exists(select 1 from admins where profile_id = me);
  select coalesce(jsonb_agg(x order by (x->>'id')::bigint desc), '[]'::jsonb) into mine from (
    select jsonb_build_object('id', w.id, 't', w.body, 'c', w.paper, 's', w.deco, 'a', w.ang, 'at', w.created_at,
      'today', w.kday = today, 'hid', w.hidden_at is not null,
      'likes', (select count(*) from xmas_wish_likes l where l.wish_id = w.id)) x
    from xmas_wishes w where w.profile_id = me and w.deleted_at is null) s;
  select coalesce(jsonb_agg(x order by (x->>'id')::bigint desc), '[]'::jsonb) into others from (
    select jsonb_build_object('id', w.id, 'n', coalesce(nullif(p.nickname, ''), '이웃'), 't', w.body, 'c', w.paper, 's', w.deco,
      'likes', (select count(*) from xmas_wish_likes l where l.wish_id = w.id),
      'liked', exists(select 1 from xmas_wish_likes l where l.wish_id = w.id and l.profile_id = me)) x
    from xmas_wishes w join profiles p on p.id = w.profile_id
    where w.profile_id <> me and w.deleted_at is null and w.hidden_at is null
      and (p_after is null or w.id > p_after)
      and p.deleted_at is null and p.suspended_at is null
      and (not w.is_test or tst or adm)
      and not exists(select 1 from xmas_wish_reports r where r.wish_id = w.id and r.profile_id = me)
    order by w.id desc limit greatest(1, least(coalesce(p_limit, 400), 1000))) s;
  select count(*) into n from xmas_wishes w join profiles p on p.id = w.profile_id
    where w.deleted_at is null and w.hidden_at is null and p.deleted_at is null and p.suspended_at is null and (not w.is_test or tst or adm);
  return jsonb_build_object('mine', mine, 'others', others, 'total', n, 'after', p_after,
    'can', public._xw_can() and not exists(select 1 from xmas_wishes where profile_id = me and kday = today));
end $$;
revoke all on function public.xmas_wish_list(int, bigint) from public, anon;
grant execute on function public.xmas_wish_list(int, bigint) to authenticated, service_role;

-- 쪽지 걸기(p_id 없음) · 오늘 건 내 쪽지 고치기(p_id)
create or replace function public.xmas_wish_put(p_text text, p_paper int default 0, p_deco int default 0, p_ang real default 0, p_id bigint default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); t text; today date := (now() at time zone 'Asia/Seoul')::date; nid bigint;
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  if not public._xw_can() then return jsonb_build_object('ok', false, 'why', 'closed'); end if;
  t := left(btrim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g')), 40);
  if t = '' then return jsonb_build_object('ok', false, 'why', 'empty'); end if;
  if t ~* '([0-9][[:space:].-]?){8,}|https?:|www\.|\.com|\.kr|@|카톡|오픈[[:space:]]*채팅|텔레그램|계좌' then
    return jsonb_build_object('ok', false, 'why', 'bad'); end if;
  if p_id is null then
    if exists(select 1 from xmas_wishes where profile_id = me and kday = today) then return jsonb_build_object('ok', false, 'why', 'today'); end if;
    insert into xmas_wishes(profile_id, body, paper, deco, ang, kday, is_test)
    values (me, t, greatest(0, least(3, coalesce(p_paper, 0))), greatest(0, least(3, coalesce(p_deco, 0))), coalesce(p_ang, 0), today,
            coalesce((select is_test from profiles where id = me), false))
    on conflict (profile_id, kday) do nothing returning id into nid;
    if nid is null then return jsonb_build_object('ok', false, 'why', 'today'); end if;
  else
    update xmas_wishes set body = t, paper = greatest(0, least(3, coalesce(p_paper, 0))), deco = greatest(0, least(3, coalesce(p_deco, 0))), updated_at = now()
     where id = p_id and profile_id = me and kday = today and deleted_at is null returning id into nid;
    if nid is null then return jsonb_build_object('ok', false, 'why', 'old'); end if;
  end if;
  return jsonb_build_object('ok', true, 'id', nid);
end $$;
revoke all on function public.xmas_wish_put(text, int, int, real, bigint) from public, anon;
grant execute on function public.xmas_wish_put(text, int, int, real, bigint) to authenticated, service_role;

-- 내 쪽지 내리기(감춤 — 지우지 않음)
create or replace function public.xmas_wish_del(p_id bigint)
returns boolean language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  update xmas_wishes set deleted_at = now() where id = p_id and profile_id = me and deleted_at is null;
  return found;
end $$;
revoke all on function public.xmas_wish_del(bigint) from public, anon;
grant execute on function public.xmas_wish_del(bigint) to authenticated, service_role;

-- 응원(♥) 켜고 끄기 → 그 쪽지의 응원 수
create or replace function public.xmas_wish_like(p_id bigint, p_on boolean default true)
returns int language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); w record; tst boolean;
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  select * into w from xmas_wishes where id = p_id and deleted_at is null and hidden_at is null;
  if not found then return 0; end if;
  select coalesce(is_test, false) into tst from profiles where id = me;
  if w.profile_id <> me and public._xw_can() and (w.is_test or not tst) then   -- 테스트 계정의 응원은 실제 회원 쪽지에 닿지 않는다
    if p_on then insert into xmas_wish_likes(wish_id, profile_id) values (p_id, me) on conflict do nothing;
    else delete from xmas_wish_likes where wish_id = p_id and profile_id = me; end if;
  end if;
  return (select count(*) from xmas_wish_likes where wish_id = p_id);
end $$;
revoke all on function public.xmas_wish_like(bigint, boolean) from public, anon;
grant execute on function public.xmas_wish_like(bigint, boolean) to authenticated, service_role;

-- 신고: 나에게는 바로 가려지고, 서로 다른 세 사람이 신고하면 모두에게 가려짐
create or replace function public.xmas_wish_report(p_id bigint)
returns boolean language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); w record; tst boolean;
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  select * into w from xmas_wishes where id = p_id;
  if not found or w.profile_id = me then return false; end if;
  insert into xmas_wish_reports(wish_id, profile_id) values (p_id, me) on conflict do nothing;
  select coalesce(is_test, false) into tst from profiles where id = me;
  if (w.is_test or not tst) and w.hidden_at is null
     and (select count(*) from xmas_wish_reports r join profiles p on p.id = r.profile_id where r.wish_id = p_id and (w.is_test or not p.is_test)) >= 3 then
    update xmas_wishes set hidden_at = now() where id = p_id;
  end if;
  return true;
end $$;
revoke all on function public.xmas_wish_report(bigint) from public, anon;
grant execute on function public.xmas_wish_report(bigint) to authenticated, service_role;


-- ============================================================
-- 223. 산타 마을 크리스마스 이벤트 기록을 서버에 + 행동 로그 (2026-12-14 대표 [이정표 #1-28] "지금 시작해" · "로그 기록을 자세히 남겨" · "관리자에 뜨개마을 페이지")
--   · xmas_ev: 회원 한 명당 한 줄 — 스탬프·날짜별 미션·아이템·친구·쿠폰·선물박스·산타 횟수(앱의 xmasEv_v1 그대로, jsonb)
--     폰을 바꾸거나 앱을 지워도 남고, 관리자가 완주자 명단을 봄. 쓰기는 함수로만(마을 문을 지난 회원)
--     서버도 확인: 날짜(이벤트 날)마다 선물박스 5번·그중 2개 · 금빛 1번 · 산타 3판 · 하루 스탬프 2개까지 · 스탬프 5개까지
--     12-21 부터는 아직 오지 않은 날의 기록은 받지 않음. 더 오래된 기록(at 가 작은 것)이 새 기록을 덮지 않음
--   · xmas_ev_log: 행동 로그(마을 입장·나감 · 미션 · 스탬프 · 선물박스 · 산타 · 금빛 · 친구 · 입기 · 선물 · 쿠폰 · 설문 · 칭찬쪽지 · 안내 탭 · 크리스마스 타임)
--     회원은 자기 로그 쓰기만(묶어서 한 번에 100줄까지, 하루 3000줄까지), 읽기는 관리자만
--   · 관리자: admin_xmas_ev_list(완주자 명단) · admin_xmas_ev_stats(집계) · admin_xmas_ev_log(원본, CSV 내려받기)
--   · 12-21 전 시험 기록: 12-21 이 되면 회원이 처음 들어올 때 서버가 비움(그 전 기록은 pre 칸으로 옮기고 새로 시작 — 앱도 그때 폰의 시험 기록을 버림)
--     로그는 그대로 두고 관리자 집계는 기간으로 가름(기본 12-21~)
--   · 로그 v 에는 회원이 쓴 글(쪽지 글 등)을 넣지 않는다 — 종류(k)와 아이템·미션 이름·숫자만
-- ============================================================
create table if not exists public.xmas_ev (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  st jsonb not null default '{}'::jsonb,
  at bigint not null default 0,                -- 앱이 마지막으로 고친 때(ms) — 더 새 것이 이김
  stamps smallint not null default 0,
  complete_at timestamptz,
  is_test boolean not null default false,
  pre jsonb,                                   -- 12-21 전 시험 기록(새로 시작할 때 옮겨 둠)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.xmas_ev_log (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  at timestamptz not null default now(),        -- 기기에서 일어난 때(서버가 받은 때와 10분 넘게 어긋나면 받은 때)
  k text not null check (char_length(k) between 1 and 24),
  v jsonb not null default '{}'::jsonb,
  ev_day smallint,                             -- 이벤트 몇째 날(0 = 12-21) · 앱 값
  is_test boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists xmas_ev_log_at on public.xmas_ev_log(at);
create index if not exists xmas_ev_log_who on public.xmas_ev_log(profile_id, created_at);
alter table public.xmas_ev enable row level security;
alter table public.xmas_ev_log enable row level security;
revoke all on public.xmas_ev, public.xmas_ev_log from anon, authenticated;
grant all on public.xmas_ev, public.xmas_ev_log to service_role;

-- 이벤트 시작(한국 시간 12-21 0시)과 오늘이 몇째 날인지(시작 전이면 null)
create or replace function public._xe_day()
returns int language sql stable set search_path = public as $$
  select case when (now() at time zone 'Asia/Seoul')::date >= date '2026-12-21' then ((now() at time zone 'Asia/Seoul')::date - date '2026-12-21') end
$$;
revoke all on function public._xe_day() from public, anon, authenticated;

-- 기록이 하루 한도 안인지(틀리면 이유를 돌려줌, 맞으면 null)
create or replace function public._xe_bad(s jsonb)
returns text language plpgsql stable set search_path = public as $$
declare k text; v jsonb; tot int := 0; today int := public._xe_day();
begin
  if jsonb_typeof(s) <> 'object' then return 'shape'; end if;
  if coalesce((s->>'stamps')::numeric, 0) > 5 then return 'stamps'; end if;
  for k, v in select * from jsonb_each(coalesce(s->'byDay', '{}'::jsonb)) loop
    if k !~ '^[0-9]{1,2}$' then return 'day'; end if;
    if today is not null and k::int > today then return 'future'; end if;
    if coalesce((v->>'got')::numeric, 0) > 2 then return 'got'; end if;
    tot := tot + coalesce((v->>'got')::int, 0);
  end loop;
  if tot < coalesce((s->>'stamps')::int, 0) then return 'stamps'; end if;
  for k, v in select * from jsonb_each(coalesce(s->'box', '{}'::jsonb)) loop
    if k !~ '^[0-9]{1,2}$' then return 'day'; end if;
    if today is not null and k::int > today then return 'future'; end if;
    if coalesce((v->>'n')::numeric, 0) > 5 or jsonb_array_length(coalesce(nullif(v->'opened', 'null'::jsonb), '[]'::jsonb)) > 5
       or (jsonb_typeof(v->'win') = 'array' and jsonb_array_length(v->'win') > 2) then return 'box'; end if;
  end loop;
  for k, v in select * from jsonb_each(coalesce(s->'santa', '{}'::jsonb)) loop
    if k !~ '^[0-9]{1,2}$' then return 'day'; end if;
    if today is not null and k::int > today then return 'future'; end if;
    if coalesce((v->>'n')::numeric, 0) > 3 then return 'santa'; end if;
  end loop;
  return null;
exception when others then return 'shape';
end $$;
revoke all on function public._xe_bad(jsonb) from public, anon, authenticated;

-- 12-21 이 되면 그 전에 쌓인 시험 기록은 pre 로 옮기고 새로 시작
create or replace function public._xe_fresh(me uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public._xe_day() is null then return; end if;
  update xmas_ev set pre = st, st = '{}'::jsonb, at = (extract(epoch from now()) * 1000)::bigint, stamps = 0, complete_at = null, updated_at = now()
   where profile_id = me and pre is null and updated_at < timestamptz '2026-12-21 00:00 Asia/Seoul';
end $$;
revoke all on function public._xe_fresh(uuid) from public, anon, authenticated;

-- 내 기록 읽기 → { st, at } (없으면 st null)
create or replace function public.xmas_ev_get()
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r record;
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  perform public._xe_fresh(me);
  select st, at into r from xmas_ev where profile_id = me;
  if not found then return jsonb_build_object('st', null, 'at', 0, 'day', public._xe_day()); end if;
  return jsonb_build_object('st', case when r.st = '{}'::jsonb then null else r.st end, 'at', r.at, 'day', public._xe_day());
end $$;
revoke all on function public.xmas_ev_get() from public, anon;
grant execute on function public.xmas_ev_get() to authenticated, service_role;

-- 내 기록 올리기. 받으면 { ok:true }, 서버 것이 더 새것이거나 한도를 넘으면 { ok:false, why, st, at } (앱은 서버 것으로 바꿈)
create or replace function public.xmas_ev_put(p_st jsonb, p_at bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r record; bad text; n int;
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  if not public._xw_can() then return jsonb_build_object('ok', false, 'why', 'closed'); end if;
  if p_st is null or pg_column_size(p_st) > 60000 then return jsonb_build_object('ok', false, 'why', 'size'); end if;
  perform public._xe_fresh(me);
  select * into r from xmas_ev where profile_id = me;
  if found and r.at > coalesce(p_at, 0) then return jsonb_build_object('ok', false, 'why', 'old', 'st', nullif(r.st, '{}'::jsonb), 'at', r.at); end if;
  bad := public._xe_bad(p_st);
  if bad is not null then return jsonb_build_object('ok', false, 'why', bad, 'st', case when found then nullif(r.st, '{}'::jsonb) end, 'at', coalesce(r.at, 0)); end if;
  n := least(5, greatest(0, coalesce((p_st->>'stamps')::int, 0)));
  insert into xmas_ev(profile_id, st, at, stamps, complete_at, is_test)
  values (me, p_st - 'wishes', p_at, n, case when n >= 5 then now() end, coalesce((select is_test from profiles where id = me), false))
  on conflict (profile_id) do update set st = excluded.st, at = excluded.at, stamps = excluded.stamps,
    complete_at = coalesce(xmas_ev.complete_at, excluded.complete_at), updated_at = now();
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.xmas_ev_put(jsonb, bigint) from public, anon;
grant execute on function public.xmas_ev_put(jsonb, bigint) to authenticated, service_role;

-- 행동 로그 묶음 올리기: p_rows = [{k, v, t(ms), d(이벤트 날)}] → 받은 줄 수
create or replace function public.xmas_ev_log_put(p_rows jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); tst boolean; done int; room int; e jsonb; n int := 0; t timestamptz;
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  if not public._xw_can() or jsonb_typeof(p_rows) <> 'array' then return 0; end if;
  select coalesce(is_test, false) into tst from profiles where id = me;
  select count(*) into done from xmas_ev_log where profile_id = me and created_at > now() - interval '1 day';
  room := greatest(0, least(100, 3000 - done));
  for e in select value from jsonb_array_elements(p_rows) limit room loop
    if jsonb_typeof(e) <> 'object' or coalesce(e->>'k', '') !~ '^[a-z_]{1,24}$' then continue; end if;
    t := to_timestamp(coalesce((e->>'t')::numeric, 0) / 1000.0);
    if t is null or abs(extract(epoch from (now() - t))) > 86400 then t := now(); end if;   -- 기기 시계가 하루 넘게 어긋나면 받은 때로
    insert into xmas_ev_log(profile_id, at, k, v, ev_day, is_test)
    values (me, t, e->>'k', case when jsonb_typeof(e->'v') = 'object' and pg_column_size(e->'v') < 800 then e->'v' else '{}'::jsonb end,
            case when (e->>'d') ~ '^[0-9]{1,2}$' then (e->>'d')::smallint end, tst);
    n := n + 1;
  end loop;
  return n;
exception when others then return n;
end $$;
revoke all on function public.xmas_ev_log_put(jsonb) from public, anon;
grant execute on function public.xmas_ev_log_put(jsonb) to authenticated, service_role;

-- ── 관리자 ──
-- 기록 명단(완주자 먼저): 닉네임 · 스탬프 · 완주한 때 · 마지막 기록 · 테스트 여부
create or replace function public.admin_xmas_ev_list(p_test boolean default false)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(x order by (x->>'complete_at') is null, x->>'complete_at', (x->>'stamps')::int desc) from (
    select jsonb_build_object('id', e.profile_id, 'nick', coalesce(nullif(p.nickname, ''), '(닉네임 없음)'), 'stamps', e.stamps, 'complete_at', e.complete_at,
      'updated_at', e.updated_at, 'test', e.is_test, 'pet', e.st->>'pet', 'items', (select coalesce(sum(case when value ~ '^[0-9]+$' then value::int else 1 end), 0) from jsonb_each_text(coalesce(e.st->'items', '{}'::jsonb))),
      'out', p.deleted_at is not null or p.suspended_at is not null) x
    from xmas_ev e join profiles p on p.id = e.profile_id
    where (p_test or not e.is_test) and e.st <> '{}'::jsonb) s), '[]'::jsonb);
end $$;
revoke all on function public.admin_xmas_ev_list(boolean) from public, anon;
grant execute on function public.admin_xmas_ev_list(boolean) to authenticated, service_role;

-- 집계(기간 · 한국 날짜): 날짜별 방문·사람 · 항목별 횟수 · 미션별 · 아이템·친구 인기 · 쿠폰 · 설문 · 시간대별 입장
create or replace function public.admin_xmas_ev_stats(p_from date, p_to date, p_test boolean default false)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare a timestamptz := (p_from::timestamp at time zone 'Asia/Seoul'); b timestamptz := ((p_to + 1)::timestamp at time zone 'Asia/Seoul');
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return jsonb_build_object(
    'people', (select count(distinct profile_id) from xmas_ev_log where at >= a and at < b and (p_test or not is_test)),
    'rows', (select count(*) from xmas_ev_log where at >= a and at < b and (p_test or not is_test)),
    'daily', (select coalesce(jsonb_agg(jsonb_build_object('d', d, 'people', pp, 'visits', vv, 'rows', rr) order by d), '[]'::jsonb) from (
       select (at at time zone 'Asia/Seoul')::date d, count(distinct profile_id) pp, count(*) filter (where k = 'visit') vv, count(*) rr
       from xmas_ev_log where at >= a and at < b and (p_test or not is_test) group by 1) s),
    'kinds', (select coalesce(jsonb_object_agg(k, jsonb_build_object('n', n, 'people', pp)), '{}'::jsonb) from (
       select k, count(*) n, count(distinct profile_id) pp from xmas_ev_log where at >= a and at < b and (p_test or not is_test) group by k) s),
    'mission', (select coalesce(jsonb_object_agg(id, jsonb_build_object('n', n, 'people', pp)), '{}'::jsonb) from (
       select coalesce(v->>'id', '?') id, count(*) n, count(distinct profile_id) pp from xmas_ev_log where k = 'mission' and at >= a and at < b and (p_test or not is_test) group by 1) s),
    'items', (select coalesce(jsonb_object_agg(id, n), '{}'::jsonb) from (
       select v->>'item' id, count(*) n from xmas_ev_log where k in ('box', 'santa', 'gold') and v ? 'item' and at >= a and at < b and (p_test or not is_test) group by 1) s),
    'wear', (select coalesce(jsonb_object_agg(id, n), '{}'::jsonb) from (
       select coalesce(v->>'id', '?') id, count(*) n from xmas_ev_log where k = 'wear' and coalesce(v->>'on', 'false') = 'true' and at >= a and at < b and (p_test or not is_test) group by 1) s),
    'pet', (select coalesce(jsonb_object_agg(id, n), '{}'::jsonb) from (
       select v->>'id' id, count(*) n from xmas_ev_log where k = 'pet' and coalesce(v->>'id', '') <> '' and at >= a and at < b and (p_test or not is_test) group by 1) s),
    'again', (select coalesce(jsonb_object_agg(id, n), '{}'::jsonb) from (
       select coalesce(v->>'a', '?') id, count(*) n from xmas_ev_log where k = 'again' and at >= a and at < b and (p_test or not is_test) group by 1) s),
    'hours', (select coalesce(jsonb_object_agg(h, n), '{}'::jsonb) from (
       select extract(hour from at at time zone 'Asia/Seoul')::int h, count(*) n from xmas_ev_log where k = 'visit' and at >= a and at < b and (p_test or not is_test) group by 1) s),
    'tabs', (select coalesce(jsonb_object_agg(id, n), '{}'::jsonb) from (
       select coalesce(v->>'t', '?') id, count(*) n from xmas_ev_log where k = 'tab' and at >= a and at < b and (p_test or not is_test) group by 1) s),
    'slot', (select jsonb_build_object('n', count(*), 'people', count(distinct profile_id))
       from xmas_ev_log where k = 'slot' and coalesce(v->>'demo', '0') = '0' and at >= a and at < b and (p_test or not is_test)),
    'stay', (select jsonb_build_object('n', count(*), 'avg_sec', coalesce(round(avg(case when (v->>'sec') ~ '^[0-9]+$' then (v->>'sec')::numeric end)), 0), 'sum_sec', coalesce(sum(case when (v->>'sec') ~ '^[0-9]+$' then (v->>'sec')::numeric end), 0))
       from xmas_ev_log where k = 'leave' and at >= a and at < b and (p_test or not is_test)),
    'knit', (select jsonb_build_object('n', count(*), 'people', count(distinct profile_id))
       from xmas_ev_log where k = 'mission' and v->>'id' = 'knit' and at >= a and at < b and (p_test or not is_test)),
    'santa', (select jsonb_build_object('n', count(*), 'win', count(*) filter (where v->>'r' = 'win'), 'people', count(distinct profile_id))
       from xmas_ev_log where k = 'santa' and at >= a and at < b and (p_test or not is_test)),
    'box', (select jsonb_build_object('n', count(*), 'win', count(*) filter (where v ? 'item'), 'people', count(distinct profile_id))
       from xmas_ev_log where k = 'box' and at >= a and at < b and (p_test or not is_test)),
    'coupon', (select jsonb_build_object('got', count(*) filter (where k = 'coupon_get'), 'used', count(*) filter (where k = 'coupon_use'))
       from xmas_ev_log where k in ('coupon_get', 'coupon_use') and at >= a and at < b and (p_test or not is_test)),
    'complete', (select count(*) from xmas_ev where complete_at >= a and complete_at < b and (p_test or not is_test)));
end $$;
revoke all on function public.admin_xmas_ev_stats(date, date, boolean) from public, anon;
grant execute on function public.admin_xmas_ev_stats(date, date, boolean) to authenticated, service_role;

-- 원본 로그(기간 · 최대 50000줄, CSV 내려받기용)
create or replace function public.admin_xmas_ev_log(p_from date, p_to date, p_test boolean default false, p_limit int default 50000)
returns table(at timestamptz, nick text, k text, v jsonb, ev_day smallint, is_test boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return query select l.at, coalesce(nullif(p.nickname, ''), '(닉네임 없음)')::text, l.k, l.v, l.ev_day, l.is_test
    from xmas_ev_log l join profiles p on p.id = l.profile_id
    where l.at >= (p_from::timestamp at time zone 'Asia/Seoul') and l.at < ((p_to + 1)::timestamp at time zone 'Asia/Seoul') and (p_test or not l.is_test)
    order by l.at limit greatest(1, least(coalesce(p_limit, 50000), 100000));
end $$;
revoke all on function public.admin_xmas_ev_log(date, date, boolean, int) from public, anon;
grant execute on function public.admin_xmas_ev_log(date, date, boolean, int) to authenticated, service_role;

-- 224. 뜨개 마을 옷장 시험 — 회원이 인증한 옷·모자·목도리·가방을 지정한 계정의 옷장에서만 입어 보기
--      (2026-12-14 대표 [이정표 #1-33] "지금 내 계정에 회원들이 올린 옷, 모자, 목도리, 가방을 넣어줘봐. 내가 입어보고 이상한 조합이 나오는지 확인할께.")
--      · 켜진 계정 = 표 town_wear_trial 에 든 계정뿐(지금 대표 계정 하나). 표에서 빼면 바로 꺼짐(앱을 다시 올리지 않음)
--      · 사진은 서버 주소로만 넘긴다 — 저장소·홈페이지에 파일로 두지 않는다. 닉네임은 넘기지 않는다
--      · 다른 회원의 옷장·화면은 바뀌지 않는다(다른 기기는 이 작품 번호를 몰라 그리지 않음)
create table if not exists public.town_wear_trial (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.town_wear_trial enable row level security;
revoke all on public.town_wear_trial from anon, authenticated;
grant all on public.town_wear_trial to service_role;

insert into public.town_wear_trial(profile_id)
select id from public.profiles where id = 'bfde3b69-abb7-4aa1-ae98-8a0246882fa7'
on conflict do nothing;

create or replace function public.town_wear_trial()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', w.id,
           'kind', case w.item_type when '의류' then 'top' when '모자' then 'hat' when '목도리·숄' then 'scarf' else 'bag' end,
           'name', left(regexp_replace(coalesce(nullif(btrim(w.title), ''), w.item_type), '\s+', ' ', 'g'), 24),
           'photo', coalesce(nullif(w.photos[1], ''), w.photo_url)
         ) order by w.created_at desc), '[]'::jsonb)
  from public.works w
  join public.profiles p on p.id = w.profile_id
  where exists (select 1 from public.town_wear_trial t where t.profile_id = auth.uid())
    and w.review_status = 'approved'
    and coalesce(p.is_test, false) = false
    and p.deleted_at is null
    and w.item_type in ('의류', '모자', '목도리·숄', '가방·파우치')
    and coalesce(nullif(w.photos[1], ''), w.photo_url) like 'https://api.knitup.co.kr/storage/v1/object/public/%';
$$;
revoke all on function public.town_wear_trial() from public, anon;
grant execute on function public.town_wear_trial() to authenticated, service_role;

-- 225. 뜨개 마을 탁자 — 앉기 전에 누가 앉아 있는지 보는 창 (2026-12-14 대표 [이정표 #1-36] "화면만 시안대로" — 시안 town_seat_join_v1)
--   · 탁자를 누르면 같은 자리에 앉은 사람 목록(닉네임 · 단계 · 내 뜨친인지 · 완성작품·뜨는 중 수)을 본다 — 나를 자리에 앉히지 않는다(보기만)
--   · 이름을 누르면 그 자리에서 프로필 요약과 [뜨친 신청] — 그래서 회원 번호(id)도 돌려준다(앱의 프로필 화면을 열 때 쓰는 것과 같은 값)
--   · 들어가는 조건은 바꾸지 않는다 — 뜨친이 없어도 누구나 함께 뜰 수 있다(대표)
--   · 테스트 계정은 테스트 계정끼리 · 서로 차단한 사이 제외 · 90초 안에 소식이 있는 사람만(town_seat 과 같은 기준)
create or replace function public.town_seat_peek(p_seat text)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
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
       and p.deleted_at is null and p.suspended_at is null and p.nickname is not null
       and not public.is_blocked(me, h.profile_id)
     limit 30) q), '[]'::jsonb);
end $$;
revoke all on function public.town_seat_peek(text) from public, anon;
grant execute on function public.town_seat_peek(text) to authenticated, service_role;

-- ============================================================
-- 226. 단체방에서는 지기 AI 가 자동으로 답하지 않는다 (2026-12-14 대표 [이정표 #12] "여기 단톡방에서는 ai채팅을 하지말아")
--   (브랜치에서는 223 으로 적었으나 산타 마을 이벤트 기록이 먼저 223 을 써서 합칠 때 226 으로 옮김 — 서버에 적용한 마이그레이션 이름은 그대로)
--   지기 AI 자동 응대(Edge jigi 의 supportScan)는 지기가 들어 있는 방의 '아직 안 본(support_seen=false)' 회원 글에 답한다.
--   관리자가 만든 단체방(서포터즈-1기 등)에도 지기가 들어 있어 1:1 문의처럼 답이 달렸다.
--   → 단체방(rooms.kind='group')에 들어오는 글은 처음부터 support_seen=true 로 적어 자동 응대가 집지 않게 한다.
--   1:1 지기 문의(kind='direct')는 그대로. 관리자가 지기 이름으로 보내는 글·초대 안내 등은 영향 없음(원래 true).
create or replace function public._msg_group_seen() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not new.support_seen and exists (select 1 from public.rooms r where r.id = new.room_id and r.kind = 'group') then
    new.support_seen := true;
  end if;
  return new;
end $$;
revoke all on function public._msg_group_seen() from public, anon, authenticated;

drop trigger if exists trg_msg_group_seen on public.messages;
create trigger trg_msg_group_seen before insert on public.messages
  for each row execute function public._msg_group_seen();

-- 이미 들어와 있는, 아직 안 본 단체방 글도 집지 않게 표시(지우거나 고치는 것은 이 표시 하나뿐)
update public.messages m set support_seen = true
  where m.support_seen = false and exists (select 1 from public.rooms r where r.id = m.room_id and r.kind = 'group');

-- 227. 마을 함께 뜨는 자리에서 혼자 기다릴 때 뜨친 초대하기 (2026-12-14 대표 [이정표 #1-39] "시안대로 만들어" — 시안 town_seat_invite_v1)
--   · 서버의 마이그레이션 이름은 s226_town_seat_invite · s226b_town_seat_invite_body 그대로(main 합치기에서 226 이 #12 로 먼저 쓰여 227 로)
--   · 기다리는 화면의 [뜨친 초대하기] → 내 뜨친을 골라(한 번에 5명) 두 사람의 1:1 대화방에 초대 카드 한 장(card.type='tseat') — 푸시는 채팅 푸시 그대로
--   · 보내는 사람이 지금 그 자리에 앉아 있어야 함(town_here, 90초 안) · 같은 뜨친에게는 10분에 한 번 · 하루 30명까지
--   · 뜨친 아님·차단·테스트 벽·정지/탈퇴는 조용히 빠짐 · 카드 [함께 뜨러 가기]는 town_seat_inv_state 로 초대한 분이 아직 앉아 있는지 본다
--   · 옛 앱에서는 카드가 글 한 줄로 보임
--   · 카드·푸시 글에 "다른 이웃도 함께 앉을 수 있어요"(12-14 대표 "ㅇㅇ" — 천막 탁자는 누구나 앉는 열린 자리)
-- ============================================================
create table if not exists public.town_seat_invites (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references public.profiles(id) on delete cascade,
  to_id uuid not null references public.profiles(id) on delete cascade,
  seat text not null,
  tname text,
  room_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists town_seat_invites_from on public.town_seat_invites(from_id, created_at desc);
alter table public.town_seat_invites enable row level security;
revoke all on public.town_seat_invites from anon, authenticated;
grant all on public.town_seat_invites to service_role;

create or replace function public.town_seat_invite(p_seat text, p_tname text, p_ids uuid[])
returns jsonb language plpgsql security definer set search_path = public as $f$
declare v_me uuid := auth.uid(); v_t text; v_where text; v_names text[] := '{}'; v_skip int := 0; x uuid; v_room uuid; v_id uuid; v_body text;
  sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e';
begin
  if v_me is null or not public.is_active_user() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_seat is null or p_seat !~ '^[a-z]{2,12}(:[a-z0-9_]{1,16}){1,3}$' then raise exception 'seat' using errcode = 'P0001'; end if;
  if coalesce(array_length(p_ids, 1), 0) = 0 then raise exception '초대할 뜨친을 골라 주세요' using errcode = 'P0001'; end if;
  if array_length(p_ids, 1) > 5 then raise exception '한 번에 5명까지 초대할 수 있어요' using errcode = 'P0001'; end if;
  if not exists (select 1 from town_here where profile_id = v_me and seat = p_seat and seen_at > now() - interval '90 seconds') then
    raise exception '자리에 앉아 있을 때만 초대할 수 있어요' using errcode = 'P0001';
  end if;
  if (select count(*) from town_seat_invites where from_id = v_me and created_at > now() - interval '1 day') >= 30 then
    raise exception '오늘은 초대를 많이 보냈어요. 내일 다시 보내 주세요' using errcode = 'P0001';
  end if;
  v_t := nullif(left(regexp_replace(coalesce(p_tname, ''), '[^가-힣A-Za-z0-9 ·]', '', 'g'), 20), '');
  v_where := case split_part(p_seat, ':', 1) when 'santa' then '산타마을 ' else '뜨개 마을 ' end || coalesce(v_t, '함께 뜨는 자리');
  v_body := v_where || '에서 함께 뜨자고 초대했어요 · 다른 이웃도 함께 앉을 수 있어요';   -- 12-14 대표 "ㅇㅇ"
  foreach x in array (select array_agg(distinct u) from unnest(p_ids) u) loop
    if x = v_me or x = sup or public.test_wall(v_me, x) or public.is_blocked(v_me, x)
       or not exists (select 1 from profiles where id = x and suspended_at is null and deleted_at is null)
       or not exists (select 1 from friendships f where f.status = 'accepted'
                      and ((f.requester_id = v_me and f.addressee_id = x) or (f.requester_id = x and f.addressee_id = v_me)))
       or exists (select 1 from town_seat_invites where from_id = v_me and to_id = x and created_at > now() - interval '10 minutes') then
      v_skip := v_skip + 1; continue;
    end if;
    v_room := null;
    select r.id into v_room from rooms r
      join room_members a on a.room_id = r.id and a.profile_id = v_me
      join room_members b on b.room_id = r.id and b.profile_id = x
     where r.kind = 'direct' limit 1;
    if v_room is null then
      insert into rooms(kind, created_by) values ('direct', v_me) returning id into v_room;
      insert into room_members(room_id, profile_id) values (v_room, v_me), (v_room, x);
    end if;
    insert into town_seat_invites(from_id, to_id, seat, tname, room_id) values (v_me, x, p_seat, v_t, v_room) returning id into v_id;
    insert into messages(room_id, sender_id, body, card)
      values (v_room, v_me, v_body, jsonb_build_object('type', 'tseat', 'id', v_id, 'seat', p_seat, 'where', v_where));
    v_names := v_names || (select nickname from profiles where id = x);
  end loop;
  if coalesce(array_length(v_names, 1), 0) = 0 then raise exception '초대할 수 있는 뜨친이 없어요' using errcode = 'P0001'; end if;
  return jsonb_build_object('sent', to_jsonb(v_names), 'skip', v_skip);
end $f$;
revoke all on function public.town_seat_invite(text, text, uuid[]) from public, anon;
grant execute on function public.town_seat_invite(text, text, uuid[]) to authenticated, service_role;

-- 10분 안에 내가 초대한 뜨친(고르기 화면에서 '조금 전에 초대했어요')
create or replace function public.town_seat_invited()
returns uuid[] language sql stable security definer set search_path = public as $f$
  select coalesce(array_agg(distinct to_id), '{}') from town_seat_invites where from_id = auth.uid() and created_at > now() - interval '10 minutes';
$f$;
revoke all on function public.town_seat_invited() from public, anon;
grant execute on function public.town_seat_invited() to authenticated, service_role;

-- 초대 카드를 눌렀을 때: 초대한 분이 아직 그 자리에 있는지(받은 사람·보낸 사람만)
create or replace function public.town_seat_inv_state(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $f$
declare v_me uuid := auth.uid(); i town_seat_invites;
begin
  if v_me is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into i from town_seat_invites where id = p_id;
  if i.id is null or v_me not in (i.from_id, i.to_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object('seat', i.seat, 'mine', i.from_id = v_me,
    'live', exists (select 1 from town_here where profile_id = i.from_id and seat = i.seat and seen_at > now() - interval '90 seconds'));
end $f$;
revoke all on function public.town_seat_inv_state(uuid) from public, anon;
grant execute on function public.town_seat_inv_state(uuid) to authenticated, service_role;

-- 228. 크리스마스 이벤트 '뜨친 맺기' 미션은 12-21 부터 새로 맺은 뜨친만 (2026-12-14 대표 [이정표 #1-40] "그렇게 고쳐")
--   · 상대가 받은 날(이벤트 몇째 날)로 인정 · 앱 어디서 맺어도(탁자 창·프로필·추천 뜨친 모두) · 서버가 확인
--   · 이벤트 전부터 뜨친이던 두 사람은 빼고(지금 뜨친인 모든 짝을 day null 로 적어 둠 — 끊었다 다시 맺어도 세지 않음)
--   · 한 짝은 처음 맺은 날 한 번만 · 테스트 계정과 실제 회원은 test_wall 이 뜨친 신청을 막으므로 섞이지 않음
--   · 앱: 마을에 들어올 때 · 돌아올 때 · 2분마다 xmas_friend_days 를 묻고 그날 칸에 미션 표시. 꾸민 이웃의 자동 수락은 뺌
--   · xmas_ev_put 은 뜨친 맺기를 한 날이 서버 기록에 없으면 받지 않음(why 'friend' → 앱은 서버 기록으로 돌아감)
-- ============================================================
create table if not exists public.xmas_friend_made (
  a uuid not null references public.profiles(id) on delete cascade,
  b uuid not null references public.profiles(id) on delete cascade,
  day smallint,                                 -- 이벤트 몇째 날(0 = 12-21) · null = 이벤트 전에 이미 뜨친이던 두 사람
  at timestamptz not null default now(),
  primary key (a, b),
  check (a < b)
);
create index if not exists xmas_friend_made_b on public.xmas_friend_made(b);
alter table public.xmas_friend_made enable row level security;
revoke all on public.xmas_friend_made from anon, authenticated;
grant all on public.xmas_friend_made to service_role;

-- 지금 뜨친인 두 사람은 모두 '이벤트 전'으로 적어 둔다(나중에 끊었다 다시 맺어도 세지 않음)
insert into public.xmas_friend_made(a, b, day, at)
select least(requester_id, addressee_id), greatest(requester_id, addressee_id), null, coalesce(responded_at, created_at)
  from public.friendships where status = 'accepted' and requester_id <> addressee_id
on conflict do nothing;

-- 뜨친이 맺어지는 순간 기록: 이벤트 전이면 day null, 이벤트 중이면 그날. 처음 맺은 때만 남음(다시 맺어도 바뀌지 않음)
create or replace function public._xf_made()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'accepted' and (tg_op = 'INSERT' or old.status is distinct from 'accepted') and new.requester_id <> new.addressee_id then
    insert into xmas_friend_made(a, b, day) values (least(new.requester_id, new.addressee_id), greatest(new.requester_id, new.addressee_id), public._xe_day())
    on conflict do nothing;
  end if;
  return null;
exception when others then return null;   -- 기록이 안 돼도 뜨친 맺기는 그대로
end $$;
revoke all on function public._xf_made() from public, anon, authenticated;
drop trigger if exists friendships_xmas_made on public.friendships;
create trigger friendships_xmas_made after insert or update of status on public.friendships
  for each row execute function public._xf_made();

-- 내가 새 뜨친을 맺은 이벤트 날들
create or replace function public.xmas_friend_days()
returns int[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct day::int order by day::int), '{}'::int[])
    from xmas_friend_made where (a = auth.uid() or b = auth.uid()) and day is not null and auth.uid() is not null
$$;
revoke all on function public.xmas_friend_days() from public, anon;
grant execute on function public.xmas_friend_days() to authenticated, service_role;

-- 기록 올리기: 뜨친 맺기를 한 날은 서버 기록에 있어야 받음
create or replace function public.xmas_ev_put(p_st jsonb, p_at bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r record; bad text; n int; k text; v jsonb; fd int[];
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  if not public._xw_can() then return jsonb_build_object('ok', false, 'why', 'closed'); end if;
  if p_st is null or pg_column_size(p_st) > 60000 then return jsonb_build_object('ok', false, 'why', 'size'); end if;
  perform public._xe_fresh(me);
  select * into r from xmas_ev where profile_id = me;
  if found and r.at > coalesce(p_at, 0) then return jsonb_build_object('ok', false, 'why', 'old', 'st', nullif(r.st, '{}'::jsonb), 'at', r.at); end if;
  bad := public._xe_bad(p_st);
  if bad is null and public._xe_day() is not null then
    select coalesce(array_agg(day::int), '{}') into fd from xmas_friend_made where (a = me or b = me) and day is not null;
    for k, v in select * from jsonb_each(coalesce(p_st->'byDay', '{}'::jsonb)) loop
      if jsonb_typeof(v->'done') = 'array' and (v->'done') ? 'friend' and not (k::int = any(fd)) then bad := 'friend'; exit; end if;
    end loop;
  end if;
  if bad is not null then return jsonb_build_object('ok', false, 'why', bad, 'st', case when found then nullif(r.st, '{}'::jsonb) end, 'at', coalesce(r.at, 0)); end if;
  n := least(5, greatest(0, coalesce((p_st->>'stamps')::int, 0)));
  insert into xmas_ev(profile_id, st, at, stamps, complete_at, is_test)
  values (me, p_st - 'wishes', p_at, n, case when n >= 5 then now() end, coalesce((select is_test from profiles where id = me), false))
  on conflict (profile_id) do update set st = excluded.st, at = excluded.at, stamps = excluded.stamps,
    complete_at = coalesce(xmas_ev.complete_at, excluded.complete_at), updated_at = now();
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.xmas_ev_put(jsonb, bigint) from public, anon;
grant execute on function public.xmas_ev_put(jsonb, bigint) to authenticated, service_role;

-- ============================================================
-- 229. 뜨개 마을 옷장 — 인증한 작품이 저절로 옷이 된다 (2026-12-14 대표 [이정표 #13])
--   대표: "회원이 산타마을 입장하면, 자동으로 옷이 생성되고 입혀질 것 같다. ... 새로 인증하여 올린 옷도 있을 거잖어.
--          그런 것들은 마을 입장할 때에 자동으로 생성되어 그 회원의 옷장으로 들어가야 한다" · "바로 넣어" · "기본 니트로"
--   · town_wear(작품 하나 = 한 줄): 옷 만드는 법(recipe — 종류·모양·사진의 어느 부분을 몸판·소매·고무단으로 쓸지)만 적는다.
--     옷감 그림은 서버가 만들지 않고 앱이 사진에서 그때그때 잘라 붙인다(서버 그림 변환을 쓰지 않음 — 사용량 한도)
--   · 마을에 들어오면 town_wear_mine(): 내 승인된 인증 작품 가운데 아직 줄이 없는 것을 'wait' 로 적고,
--     AI 가 볼 것이 있으면 Edge town-wear 를 부른다(30초에 한 번까지). 다 되면 대표 확인 없이 바로 옷장에(대표 "바로 넣어")
--   · 입힐 수 없는 종류(인형·수세미·블랭킷·소품)는 AI 를 부르지 않고 'skip'
--   · 이웃이 입은 내 작품은 town_wear_of(작품 번호들)로 — 승인된 작품의 만드는 법·사진 주소·이름만(닉네임·회원 번호 없음)
--   · 스위치 jigi_config.town_wear: on 일 때만 AI 를 부름(처음에는 off — 대표 확인 뒤 켬). 꺼져 있어도 이미 만든 옷은 보임
--   · 지금 입혀 본 409벌은 비공개 저장소 knitup-town-wear 의 recipes.json 에서 따로 넣는다(source 'wear2' — 작품 번호가 들어 있어 이 저장소에 두지 않음)
-- ============================================================
create table if not exists public.town_wear (
  work_id uuid primary key references public.works(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'wait' check (status in ('wait', 'ok', 'skip', 'err')),
  recipe jsonb,
  source text not null default 'ai',           -- ai | wear2(대표가 본 입혀 보기 결과를 옮긴 것)
  model text,
  why text,
  tries smallint not null default 0,
  picked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists town_wear_profile on public.town_wear(profile_id);
create index if not exists town_wear_wait on public.town_wear(created_at) where status = 'wait';
alter table public.town_wear enable row level security;
revoke all on public.town_wear from anon, authenticated;
grant all on public.town_wear to service_role;

insert into public.jigi_config(key, value) values ('town_wear', 'off') on conflict (key) do nothing;

-- 작품 사진: 입혀 보기(wear2)와 같은 순서(photo_url → photos 첫 장) · 우리 보관함 주소만
create or replace function public._tw_photo(p_url text, p_photos text[])
returns text language sql immutable set search_path = public as $$
  select case when u ~ '^https://(api\.knitup\.co\.kr|thfcrodfaitzrzlrxyir\.supabase\.co)/storage/v1/object/public/' then u end
    from (select coalesce(nullif(btrim(p_url), ''), nullif(btrim(p_photos[1]), '')) u) s
$$;
revoke all on function public._tw_photo(text, text[]) from public, anon, authenticated;

-- AI 가 볼 종류인지(입힐 수 없는 종류는 바로 skip)
create or replace function public._tw_kind_ok(p_type text)
returns boolean language sql immutable set search_path = public as $$
  select coalesce(p_type, '') in ('', '의류', '모자', '목도리·숄', '가방·파우치', '기타')
$$;
revoke all on function public._tw_kind_ok(text) from public, anon, authenticated;

-- Edge town-wear 부르기(볼 것이 있고, 스위치가 켜져 있고, 30초 안에 부르지 않았을 때만)
create or replace function public._tw_poke()
returns void language plpgsql security definer set search_path = public as $$
declare v_secret text; v_last timestamptz;
begin
  if coalesce((select value from jigi_config where key = 'town_wear'), 'off') <> 'on' then return; end if;
  if not exists (select 1 from town_wear where status = 'wait' and tries < 3 and (picked_at is null or picked_at < now() - interval '5 minutes')) then return; end if;
  select nullif(value, '')::timestamptz into v_last from jigi_config where key = 'town_wear_poke';
  if v_last is not null and v_last > now() - interval '30 seconds' then return; end if;
  insert into jigi_config(key, value) values ('town_wear_poke', now()::text) on conflict (key) do update set value = excluded.value;
  select value into v_secret from jigi_config where key = 'hook_secret';
  perform net.http_post(url := 'https://thfcrodfaitzrzlrxyir.supabase.co/functions/v1/town-wear', body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-jigi-secret', v_secret), timeout_milliseconds := 5000);
exception when others then null;   -- 못 불러도 마을 입장은 그대로
end $$;
revoke all on function public._tw_poke() from public, anon, authenticated;

-- 한 줄 모양(앱에 넘기는 것): 작품 번호 · 이름 · 사진 주소 · 만드는 법
create or replace function public._tw_row(w public.works, t public.town_wear)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('id', w.id,
    'name', left(regexp_replace(coalesce(nullif(btrim(w.title), ''), w.item_type, '내 작품'), '\s+', ' ', 'g'), 24),
    'photo', public._tw_photo(w.photo_url, w.photos), 'r', t.recipe)
$$;
revoke all on function public._tw_row(public.works, public.town_wear) from public, anon, authenticated;

-- 마을에 들어올 때: 내 옷장(만든 옷) + 아직 만드는 중인 수
create or replace function public.town_wear_mine()
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r jsonb; n int;
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  insert into town_wear(work_id, profile_id, status, why)
  select w.id, me, case when public._tw_kind_ok(w.item_type) and public._tw_photo(w.photo_url, w.photos) is not null then 'wait' else 'skip' end,
         case when not public._tw_kind_ok(w.item_type) then 'kind' when public._tw_photo(w.photo_url, w.photos) is null then 'photo' end
    from works w
   where w.profile_id = me and w.review_status = 'approved'
     and not exists (select 1 from town_wear t where t.work_id = w.id)
  on conflict (work_id) do nothing;
  select coalesce(jsonb_agg(public._tw_row(w, t) order by w.created_at desc), '[]'::jsonb) into r
    from town_wear t join works w on w.id = t.work_id
   where t.profile_id = me and t.status = 'ok' and w.review_status = 'approved' and public._tw_photo(w.photo_url, w.photos) is not null;
  select count(*) into n from town_wear where profile_id = me and status = 'wait' and tries < 3;
  if n > 0 then perform public._tw_poke(); end if;
  return jsonb_build_object('items', r, 'wait', n, 'ai', coalesce((select value from jigi_config where key = 'town_wear'), 'off') = 'on');
end $$;
revoke all on function public.town_wear_mine() from public, anon;
grant execute on function public.town_wear_mine() to authenticated, service_role;

-- 이웃이 입은 작품(마을에서 받은 작품 번호로) — 한 번에 12개까지. 테스트 계정의 작품은 테스트 계정·관리자에게만
create or replace function public.town_wear_of(p_ids uuid[])
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public._tw_row(w, t)), '[]'::jsonb)
    from town_wear t join works w on w.id = t.work_id join profiles p on p.id = w.profile_id
   where auth.uid() is not null
     and t.work_id = any((coalesce(p_ids, '{}'::uuid[]))[1:12])
     and t.status = 'ok' and w.review_status = 'approved' and p.deleted_at is null
     and public._tw_photo(w.photo_url, w.photos) is not null
     and (not coalesce(p.is_test, false)
          or coalesce((select is_test from profiles where id = auth.uid()), false)
          or exists (select 1 from admins a where a.profile_id = auth.uid()))
$$;
revoke all on function public.town_wear_of(uuid[]) from public, anon;
grant execute on function public.town_wear_of(uuid[]) to authenticated, service_role;

-- Edge town-wear 가 볼 것(서버만): 한 번에 몇 개, 집으면 5분 동안 다른 호출이 다시 집지 않음, 세 번까지
create or replace function public.town_wear_pending(p_limit int default 3)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  with pick as (
    select t.work_id from town_wear t
     where t.status = 'wait' and t.tries < 3 and (t.picked_at is null or t.picked_at < now() - interval '5 minutes')
     order by t.created_at limit greatest(1, least(coalesce(p_limit, 3), 6)) for update skip locked
  ), up as (
    update town_wear t set picked_at = now(), tries = t.tries + 1, updated_at = now() from pick where t.work_id = pick.work_id returning t.work_id
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'title', left(coalesce(w.title, ''), 60), 'type', coalesce(w.item_type, ''),
           'photo', public._tw_photo(w.photo_url, w.photos))), '[]'::jsonb) into r
    from up join works w on w.id = up.work_id;
  return r;
end $$;
revoke all on function public.town_wear_pending(int) from public, anon, authenticated;
grant execute on function public.town_wear_pending(int) to service_role;

-- AI 판단 받아 적기(서버만): 모양을 검사해서 ok / skip, 못 받았으면 세 번째에 err
create or replace function public.town_wear_apply(p_id uuid, p_recipe jsonb, p_model text default null, p_why text default null)
returns text language plpgsql security definer set search_path = public as $$
declare k text; ok boolean;
begin
  if p_recipe is null then
    update town_wear set status = case when tries >= 3 then 'err' else 'wait' end, why = left(coalesce(p_why, 'ai'), 120), picked_at = null, updated_at = now()
     where work_id = p_id and status = 'wait';
    return 'retry';
  end if;
  k := p_recipe->>'kind';
  if k is null then
    update town_wear set status = 'skip', recipe = null, why = left(coalesce(p_recipe->>'skip', p_why, ''), 120), model = p_model, updated_at = now() where work_id = p_id and status = 'wait';
    return 'skip';
  end if;
  ok := k in ('top', 'hat', 'scarf', 'bag', 'legs')
        and jsonb_typeof(p_recipe->'body') = 'array' and jsonb_array_length(p_recipe->'body') = 4
        and pg_column_size(p_recipe) < 4000;
  if not ok then
    update town_wear set status = case when tries >= 3 then 'err' else 'wait' end, why = 'shape', picked_at = null, updated_at = now() where work_id = p_id and status = 'wait';
    return 'bad';
  end if;
  update town_wear set status = 'ok', recipe = p_recipe, model = p_model, why = null, updated_at = now() where work_id = p_id and status = 'wait';
  return 'ok';
end $$;
revoke all on function public.town_wear_apply(uuid, jsonb, text, text) from public, anon, authenticated;
grant execute on function public.town_wear_apply(uuid, jsonb, text, text) to service_role;

-- 놓친 것 다시 부르기(크론 10분마다, 볼 것이 있고 스위치가 켜져 있을 때만)
create or replace function public.town_wear_tick()
returns void language plpgsql security definer set search_path = public as $$
begin perform public._tw_poke(); exception when others then null; end $$;
revoke all on function public.town_wear_tick() from public, anon, authenticated;
grant execute on function public.town_wear_tick() to service_role;
select cron.schedule('town-wear', '7-59/10 * * * *', $cron$select public.town_wear_tick()$cron$);

-- ============================================================
-- 230. 기법 선택 권유 — 지기 채팅으로 두 번까지 (2026-12-16 대표 [이정표 #5] 확정 시안 skills_order_v2 "권유방식은 지기 채팅만으로")
--      가입 때 기법을 묻지 않으므로(12-02~) 기법이 빈 회원에게 지기 채팅 글 + [기법 선택하기] 버튼. 활동 알림은 보내지 않는다
--      · 1번째: 앱에 들어온 날(visit_days)이 이틀 이상이고 둘째 날이 어제 이전일 때
--      · 2번째: 1번째 글을 보낸 지 7일이 지나도 비어 있을 때. 그 뒤로는 보내지 않는다(한 회원 최대 2번)
--      · 기법을 하나라도 선택했거나(skills) 인증이 승인된(cert_count) 회원 · 테스트·탈퇴·정지 회원 · 30일 넘게 안 들어온 회원 제외
--      · 지기가 그 방에 20시간 안에 글을 보냈으면 건너뜀(뜨개 일기 안내와 같은 날 겹치지 않게) · 한국 시간 08~22시에만
--      · 한 번 돌 때 150명까지(처음 켠 날 빈 회원 수백 명에게 한꺼번에 나가지 않게 — 며칠에 나눠 나감)
--      · 보냈는지는 지기 방 messages.card->>'src' = 'skills_1' / 'skills_2'
--      · 버튼: card {type:go, view:skills} — 1.0.16~ 앱은 기법 선택 화면으로 바로, 그 전 앱은 글만 보임
--      · 스위치 jigi_config.skills_nudge = on|off — **처음 값 off, 대표가 켜라고 할 때 켠다**
--      크론 skills-nudge 매일 10:40 KST (꺼져 있으면 아무것도 하지 않음)
-- ============================================================
insert into public.jigi_config(key, value) values ('skills_nudge', 'off') on conflict (key) do nothing;

create or replace function public.nudge_skills() returns integer language plpgsql security definer set search_path to 'public' as $f$
declare sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e'; r record; rid uuid; n integer := 0; h integer;
begin
  if coalesce((select value from public.jigi_config where key = 'skills_nudge'), 'off') <> 'on' then return 0; end if;
  h := extract(hour from now() at time zone 'Asia/Seoul');
  if h < 8 or h >= 22 then return 0; end if;
  for r in
    with c as (
      select pr.id,
        (select max(m.created_at) from public.messages m join public.room_members rm on rm.room_id = m.room_id and rm.profile_id = pr.id
           where m.sender_id = sup and m.card->>'src' = 'skills_1') as s1_at,
        exists (select 1 from public.messages m join public.room_members rm on rm.room_id = m.room_id and rm.profile_id = pr.id
           where m.sender_id = sup and m.card->>'src' = 'skills_2') as s2
      from public.profiles pr
      where pr.onboarded_at is not null and coalesce(pr.is_test, false) = false and pr.deleted_at is null and pr.suspended_at is null and pr.id <> sup
        and cardinality(coalesce(pr.skills, '{}')) = 0 and coalesce(pr.cert_count, 0) = 0
        and pr.last_seen_at > now() - interval '30 days'
        and (select count(*) from public.visit_days v where v.profile_id = pr.id) >= 2
        and (select v.day from public.visit_days v where v.profile_id = pr.id order by v.day offset 1 limit 1) < (now() at time zone 'Asia/Seoul')::date
    )
    select id, case when s1_at is null then 1 when not s2 and s1_at <= now() - interval '7 days' then 2 end as step
    from c where (s1_at is null or (not s2 and s1_at <= now() - interval '7 days'))
    order by s1_at nulls last limit 150
  loop
    rid := public._support_room(r.id);
    continue when exists (select 1 from public.messages m where m.room_id = rid and m.sender_id = sup and m.created_at > now() - interval '20 hours');
    insert into public.messages(room_id, sender_id, body, by_ai, support_seen, card) values (rid, sup,
      case r.step
        when 1 then E'이웃님, 사용하고 있는 뜨개 기법을 선택해 주세요 🧶\n\n선택해 두면 비슷한 실력의 이웃을 찾기 쉽고, 뜨친 추천도 더 잘 맞아요. 톡톡 누르기만 하면 돼서 1분이면 끝나요.'
        else E'이웃님, 뜨개 기법을 아직 선택하지 않으셨어요.\n\n선택해 두면 지도에서 비슷한 수준의 이웃을 바로 찾을 수 있어요. 처음이라면 ''사슬뜨기'' 하나만 눌러도 돼요.' end,
      true, true, jsonb_build_object('type','go','view','skills','label','기법 선택하기','src','skills_'||r.step));
    n := n + 1;
  end loop;
  return n;
end $f$;
revoke all on function public.nudge_skills() from public, anon, authenticated;
grant execute on function public.nudge_skills() to service_role;

select cron.schedule('skills-nudge', '40 1 * * *', $$select public.nudge_skills()$$);

-- 231. 마을에서 걸어 다니는 실제 이웃을 누르면 프로필 요약 (2026-12-16 대표 — "들어온 다른 관리자를 눌렀는데 프로필이 보이지 않는다")
--   같은 마을(지역·번호)에 지금 있는 사람만 알려 준다 — 탁자 창(town_seat_peek, schema 225)과 같은 내용(닉네임·단계·작품 수·내 뜨친).
--   마을의 위치 신호에는 계정 번호를 싣지 않고, 앱이 이 목록의 닉네임으로 맞춘다. 보기만 한다.
create or replace function public.town_who()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); r public.town_here;
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  select * into r from town_here where profile_id = me;
  if r.profile_id is null then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'n', q.nickname, 'f', q.fr, 'kn', q.kn, 'cr', q.cr, 'w', q.w, 'k', q.k)) from (
    select p.id, p.nickname, coalesce(p.level_knit, 0) kn, coalesce(p.level_crochet, 0) cr,
           exists (select 1 from friendships f where f.status = 'accepted'
             and ((f.requester_id = me and f.addressee_id = h.profile_id) or (f.addressee_id = me and f.requester_id = h.profile_id))) fr,
           (select count(*) from works w where w.profile_id = p.id and w.review_status = 'approved') w,
           (select count(*) from knit_logs l where l.profile_id = p.id and l.work_id is null and l.folded_at is null) k
      from town_here h join profiles p on p.id = h.profile_id
     where h.region = r.region and h.shard = r.shard and h.profile_id <> me and h.is_test = r.is_test
       and h.seen_at > now() - interval '90 seconds'
       and p.deleted_at is null and p.suspended_at is null and p.nickname is not null
       and not public.is_blocked(me, h.profile_id)
     limit 100) q), '[]'::jsonb);
end $$;
revoke all on function public.town_who() from public, anon;
grant execute on function public.town_who() to authenticated, service_role;

-- ============================================================
-- 232. 크리스마스 이벤트 경품 추첨 — 12-25 밤 12시 서버가 뽑고 산타가 발표 (2026-12-16 대표 확정 시안 xmas_draw_v1 · xmas_coupon_v1 "시안대로 만들어줘")
--   · 기간은 12-21~25 본 행사만 · 12-26 0시(한국) 크론 xmas-draw 가 한 번 뽑는다(다시 뽑지 못함)
--     5개 2명 대바늘 세트 → 4개부터 3명 레벨업 쿠션 → 3개부터 10명 실 구매 5천원 이용권 — 떨어진 분은 아래 추첨에도, 한 사람 경품 하나
--     테스트·관리자·탈퇴·정지 계정과 12-21 전 시험 기록은 빼고, 모자라면 있는 만큼
--   · 당첨자에게 지기 채팅 글(대바늘·쿠션: 성함·전화번호·주소 / 이용권: 성함·전화번호) — 글은 바로, 알림은 아침 9시(xmas-draw-push)
--   · 5개 완주한 분 모두에게 레벨업쿠션 1만원 할인 링크(jigi_config.xmas_cushion_link — 비어 있으면 보내지 않고 일정에 할 일)
--   · 당첨자가 그 채팅에 적는 답(연락처·주소)은 지기 AI 가 집지 않는다(support_seen) — 텔레그램으로도 가지 않음. 콘솔 › 산타마을에서 [보냈어요]를 누르면 그 글을 지운다
--   · 앱은 xmas_draw_get 으로 닉네임만 읽는다 · 리허설은 kind 'test'(테스터끼리, 테스터에게만 보임, 다시 돌릴 수 있음)
--   · 이벤트를 모두에게 여는 날: town_gate 의 ev(app_config.xmas_ev.at = 12-21 0시)
-- ============================================================
create table if not exists public.xmas_draw (
  kind text primary key check (kind in ('real','test')),
  ran_at timestamptz not null default now(),
  pool jsonb not null default '{}'::jsonb
);
create table if not exists public.xmas_draw_winners (
  kind text not null references public.xmas_draw(kind) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  tier text not null check (tier in ('needle','cushion','voucher')),
  stamps smallint not null, ord smallint not null,
  msg_id bigint, pushed_at timestamptz, replied_at timestamptz, hold_msgs bigint[] not null default '{}',
  done_at timestamptz, done_by uuid,
  primary key (kind, profile_id)
);
create index if not exists xmas_draw_winners_p on public.xmas_draw_winners(profile_id);
create table if not exists public.xmas_draw_links (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  msg_id bigint, sent_at timestamptz not null default now(), pushed_at timestamptz
);
alter table public.xmas_draw enable row level security;
alter table public.xmas_draw_winners enable row level security;
alter table public.xmas_draw_links enable row level security;
revoke all on public.xmas_draw, public.xmas_draw_winners, public.xmas_draw_links from public, anon, authenticated;
grant all on public.xmas_draw, public.xmas_draw_winners, public.xmas_draw_links to service_role;

insert into public.app_config(key, value) values ('xmas_ev', '{"at":"2026-12-21T00:00:00+09:00","draw_at":"2026-12-26T00:00:00+09:00"}'::jsonb) on conflict (key) do nothing;
insert into public.jigi_config(key, value) values ('xmas_cushion_link', '') on conflict (key) do nothing;

-- 마을 문: ev = 크리스마스 이벤트를 모두에게 켜는지(새 앱이 읽음 — 옛 앱은 tester 만 봄)
create or replace function public.town_gate()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
declare me uuid := auth.uid(); t timestamptz; e timestamptz; tst boolean := false;
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  begin
    select (value->>'at')::timestamptz into t from app_config where key = 'town_open';
  exception when others then t := null; end;
  begin
    select (value->>'at')::timestamptz into e from app_config where key = 'xmas_ev';
  exception when others then e := null; end;
  tst := exists(select 1 from admins where profile_id = me)
      or exists(select 1 from town_testers where profile_id = me)
      or exists(select 1 from profiles where id = me and is_test);
  return jsonb_build_object('open', t is not null and now() >= t, 'at', t, 'tester', tst, 'ev', e is not null and now() >= e);
end $function$;

create or replace function public._xd_tester(p uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from admins where profile_id = p) or exists(select 1 from town_testers where profile_id = p) or exists(select 1 from profiles where id = p and is_test);
$$;
revoke all on function public._xd_tester(uuid) from public, anon, authenticated;

-- 추첨 대상
create or replace function public._xd_pool(p_kind text) returns table(profile_id uuid, stamps smallint)
language sql stable security definer set search_path = public as $$
  select e.profile_id, e.stamps from xmas_ev e join profiles p on p.id = e.profile_id
   where e.stamps >= 3 and p.deleted_at is null and p.suspended_at is null
     and case when p_kind = 'real'
           then not e.is_test and not coalesce(p.is_test, false) and not exists(select 1 from admins a where a.profile_id = e.profile_id)
                and e.updated_at >= timestamptz '2026-12-21 00:00 Asia/Seoul'
           else public._xd_tester(e.profile_id) end;
$$;
revoke all on function public._xd_pool(text) from public, anon, authenticated;

create or replace function public._xd_prize(t text) returns text language sql immutable as $$
  select case t when 'needle' then '대바늘 세트' when 'cushion' then '레벨업 쿠션' else '실 구매 5천원 이용권' end;
$$;

-- 5개 완주한 분 모두에게 할인 링크(링크가 들어 있을 때만 · 한 사람 한 번)
create or replace function public.xmas_link_send() returns jsonb language plpgsql security definer set search_path = public as $$
declare sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e'; u text; r record; rid uuid; mid bigint; n int := 0;
begin
  if not exists(select 1 from xmas_draw where kind = 'real') then return jsonb_build_object('ok', false, 'why', 'not_drawn'); end if;
  select btrim(value) into u from jigi_config where key = 'xmas_cushion_link';
  if coalesce(u, '') !~ '^https://(smartstore\.naver\.com|m\.smartstore\.naver\.com|brand\.naver\.com|naver\.me)/[^\s"<>]+$' or length(u) > 300 then
    return jsonb_build_object('ok', false, 'why', 'no_link');
  end if;
  for r in select q.profile_id from public._xd_pool('real') q where q.stamps >= 5 and not exists(select 1 from xmas_draw_links l where l.profile_id = q.profile_id) loop
    rid := public._support_room(r.profile_id);
    insert into messages(room_id, sender_id, body, by_ai, support_seen, card) values (rid, sup,
      E'🎄 스탬프 5개 완주를 축하드려요!\n\n약속드린 레벨업쿠션 1만원 할인이에요.\n\n아래 링크에서 구매하시면 1만원 할인된 가격으로 사실 수 있어요. 1월 2일까지 쓸 수 있어요.',
      false, true, jsonb_build_object('type', 'ext', 'url', u, 'label', '할인 가격으로 보러 가기', 'src', 'xmas_link')) returning id into mid;
    insert into xmas_draw_links(profile_id, msg_id) values (r.profile_id, mid);
    n := n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'sent', n);
end $$;
revoke all on function public.xmas_link_send() from public, anon, authenticated;
grant execute on function public.xmas_link_send() to service_role;

-- 추첨 — real 은 한 번만(추첨 시각 뒤), test 는 리허설(다시 돌리면 새로)
create or replace function public.xmas_draw_run(p_kind text default 'real', p_msg boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e'; t timestamptz; r record; rid uuid; mid bigint; lk jsonb := null; pl jsonb; nw int;
begin
  if p_kind not in ('real', 'test') then raise exception 'kind'; end if;
  perform pg_advisory_xact_lock(hashtext('xmas_draw'));
  if p_kind = 'real' then
    if exists(select 1 from xmas_draw where kind = 'real') then return jsonb_build_object('ok', false, 'why', 'already'); end if;
    select (value->>'draw_at')::timestamptz into t from app_config where key = 'xmas_ev';
    if t is null or now() < t then return jsonb_build_object('ok', false, 'why', 'early'); end if;
  else
    delete from xmas_draw where kind = 'test';
  end if;
  select jsonb_build_object('s5', count(*) filter (where stamps >= 5), 's4', count(*) filter (where stamps >= 4), 's3', count(*)) into pl from public._xd_pool(p_kind);
  insert into xmas_draw(kind, pool) values (p_kind, pl);
  insert into xmas_draw_winners(kind, profile_id, tier, stamps, ord)
    select p_kind, q.profile_id, 'needle', q.stamps, row_number() over () from (select * from public._xd_pool(p_kind) where stamps >= 5 order by random() limit 2) q;
  insert into xmas_draw_winners(kind, profile_id, tier, stamps, ord)
    select p_kind, q.profile_id, 'cushion', q.stamps, row_number() over () from (select * from public._xd_pool(p_kind) x where x.stamps >= 4
      and not exists(select 1 from xmas_draw_winners w where w.kind = p_kind and w.profile_id = x.profile_id) order by random() limit 3) q;
  insert into xmas_draw_winners(kind, profile_id, tier, stamps, ord)
    select p_kind, q.profile_id, 'voucher', q.stamps, row_number() over () from (select * from public._xd_pool(p_kind) x where x.stamps >= 3
      and not exists(select 1 from xmas_draw_winners w where w.kind = p_kind and w.profile_id = x.profile_id) order by random() limit 10) q;
  select count(*) into nw from xmas_draw_winners where kind = p_kind;
  if p_msg then
    for r in select * from xmas_draw_winners where kind = p_kind and msg_id is null order by tier, ord loop
      rid := public._support_room(r.profile_id);
      insert into messages(room_id, sender_id, body, by_ai, support_seen, card) values (rid, sup,
        E'🎁 경품 당첨을 축하드려요!\n\n크리스마스 이벤트 추첨에서 「' || public._xd_prize(r.tier) || E'」에 당첨되셨어요.\n\n'
        || case when r.tier = 'voucher'
             then E'네이버페이 포인트로 보내 드려요. 아래 두 가지를 이 채팅에 적어 주세요.\n\n성함 · 전화번호\n\n1월 4일까지 알려 주세요. 적어 주신 내용은 포인트를 보내는 데에만 쓰고, 보낸 뒤 지워요.'
             else E'보내 드리려면 아래 세 가지가 필요해요. 이 채팅에 적어 주세요.\n\n성함 · 전화번호 · 받으실 주소\n\n1월 4일까지 알려 주세요. 적어 주신 내용은 경품을 보내는 데에만 쓰고, 보낸 뒤 지워요.' end
        || case when p_kind = 'test' then E'\n\n(리허설 글이에요 — 실제 당첨이 아니에요)' else '' end,
        false, true, jsonb_build_object('src', 'xmas_draw:' || p_kind || ':' || r.tier)) returning id into mid;
      update xmas_draw_winners set msg_id = mid where kind = p_kind and profile_id = r.profile_id;
    end loop;
  end if;
  if p_kind = 'real' then
    lk := public.xmas_link_send();
    insert into ops_schedule(kind, title, note, d_start, d_end)
      values ('todo', '크리스마스 경품 당첨자 ' || nw || '명 — 성함·연락처 받아 보내기', '콘솔 › 산타마을 › 경품 추첨에서 답을 보고, 보낸 뒤 [보냈어요]를 누르면 받은 정보가 지워져요', (now() at time zone 'Asia/Seoul')::date, date '2027-01-04');
    if coalesce(lk->>'why', '') = 'no_link' then
      insert into ops_schedule(kind, title, note, d_start, d_end)
        values ('todo', '레벨업쿠션 1만원 할인 링크를 아직 못 보냈어요', '스마트스토어 할인 링크를 Claude 에게 알려 주시면 완주한 분 모두에게 지기 채팅으로 보내요', (now() at time zone 'Asia/Seoul')::date, (now() at time zone 'Asia/Seoul')::date);
    end if;
    begin perform cron.unschedule('xmas-draw'); exception when others then null; end;
  end if;
  return jsonb_build_object('ok', true, 'kind', p_kind, 'pool', pl, 'winners', nw, 'link', lk);
end $$;
revoke all on function public.xmas_draw_run(text, boolean) from public, anon, authenticated;
grant execute on function public.xmas_draw_run(text, boolean) to service_role;

-- 아침 9시: 밤사이 넣은 글의 알림을 한 번
create or replace function public.xmas_draw_push() returns integer language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select profile_id, msg_id from xmas_draw_winners where kind = 'real' and msg_id is not null and pushed_at is null loop
    perform public.chat_push(r.msg_id); update xmas_draw_winners set pushed_at = now() where kind = 'real' and profile_id = r.profile_id; n := n + 1;
  end loop;
  for r in select profile_id, msg_id from xmas_draw_links where msg_id is not null and pushed_at is null loop
    perform public.chat_push(r.msg_id); update xmas_draw_links set pushed_at = now() where profile_id = r.profile_id; n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.xmas_draw_push() from public, anon, authenticated;
grant execute on function public.xmas_draw_push() to service_role;

-- 앱이 읽는 결과(닉네임만) — 추첨 전에는 시각만. 테스터에게는 실제 추첨 전까지 리허설 결과가 보인다
create or replace function public.xmas_draw_get() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); k text; t timestamptz;
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  begin select (value->>'draw_at')::timestamptz into t from app_config where key = 'xmas_ev'; exception when others then t := null; end;
  if exists(select 1 from xmas_draw where kind = 'real') then k := 'real';
  elsif public._xd_tester(me) and exists(select 1 from xmas_draw where kind = 'test') then k := 'test'; end if;
  if k is null then return jsonb_build_object('done', false, 'at', t); end if;
  return jsonb_build_object('done', true, 'at', t, 'test', k = 'test',
    'mine', (select w.tier from xmas_draw_winners w where w.kind = k and w.profile_id = me),
    'tiers', (select jsonb_agg(jsonb_build_object('k', x.tier, 'prize', public._xd_prize(x.tier),
        'names', coalesce((select jsonb_agg(coalesce(nullif(p.nickname, ''), '이웃') order by w.ord) from xmas_draw_winners w join profiles p on p.id = w.profile_id where w.kind = k and w.tier = x.tier), '[]'::jsonb)) order by x.o)
      from (values ('voucher', 1), ('cushion', 2), ('needle', 3)) x(tier, o)));
end $$;
revoke all on function public.xmas_draw_get() from public, anon;
grant execute on function public.xmas_draw_get() to authenticated, service_role;

-- 당첨자가 지기 채팅에 적는 답은 지기 AI 가 집지 않는다(연락처·주소) — 보낸 뒤 지울 글 번호도 적어 둠
create or replace function public._xd_hold() returns trigger language plpgsql security definer set search_path = public as $$
declare sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e';
begin
  begin
    if new.sender_id is not null and new.sender_id <> sup
       and exists(select 1 from xmas_draw_winners w where w.profile_id = new.sender_id and w.msg_id is not null and w.done_at is null)
       and now() < timestamptz '2027-01-15 00:00 Asia/Seoul'
       and exists(select 1 from rooms r where r.id = new.room_id and r.kind = 'direct')
       and exists(select 1 from room_members m where m.room_id = new.room_id and m.profile_id = sup) then
      new.support_seen := true;
      update xmas_draw_winners set replied_at = now(), hold_msgs = hold_msgs || new.id where profile_id = new.sender_id and msg_id is not null and done_at is null;
    end if;
  exception when others then null;
  end;
  return new;
end $$;
revoke all on function public._xd_hold() from public, anon, authenticated;
drop trigger if exists trg_msg_xd_hold on public.messages;
create trigger trg_msg_xd_hold before insert on public.messages for each row execute function public._xd_hold();

-- 콘솔 › 산타마을 › 경품 추첨
create or replace function public.admin_xmas_draw(p_kind text default 'real') returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return jsonb_build_object(
    'draw', (select jsonb_build_object('ran_at', d.ran_at, 'pool', d.pool) from xmas_draw d where d.kind = p_kind),
    'at', (select value->>'draw_at' from app_config where key = 'xmas_ev'),
    'now_pool', (select jsonb_build_object('s5', count(*) filter (where stamps >= 5), 's4', count(*) filter (where stamps >= 4), 's3', count(*)) from public._xd_pool(p_kind)),
    'link_set', (select coalesce(btrim(value), '') <> '' from jigi_config where key = 'xmas_cushion_link'),
    'links', (select count(*) from xmas_draw_links),
    'winners', coalesce((select jsonb_agg(jsonb_build_object('id', w.profile_id, 'nick', coalesce(nullif(p.nickname, ''), '(닉네임 없음)'), 'tier', w.tier, 'prize', public._xd_prize(w.tier),
        'stamps', w.stamps, 'msg', w.msg_id is not null, 'replied_at', w.replied_at, 'done_at', w.done_at, 'room', (select m.room_id from messages m where m.id = w.msg_id))
        order by case w.tier when 'needle' then 1 when 'cushion' then 2 else 3 end, w.ord)
      from xmas_draw_winners w join profiles p on p.id = w.profile_id where w.kind = p_kind), '[]'::jsonb));
end $$;
revoke all on function public.admin_xmas_draw(text) from public, anon;
grant execute on function public.admin_xmas_draw(text) to authenticated, service_role;

-- [보냈어요] — 끝냄 표시 + 그분이 적어 준 답(성함·연락처·주소)을 지운다
create or replace function public.admin_xmas_draw_done(p_profile uuid, p_kind text default 'real') returns jsonb language plpgsql security definer set search_path = public as $$
declare w record; n int := 0;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  select * into w from xmas_draw_winners where kind = p_kind and profile_id = p_profile for update;
  if not found then raise exception '당첨자가 아니에요' using errcode = 'P0001'; end if;
  if w.done_at is not null then return jsonb_build_object('ok', true, 'wiped', 0); end if;
  update messages set body = '(경품을 보내 드리려고 받은 정보예요 · 보낸 뒤 지웠어요)', photo_url = null, place = null
   where id = any(w.hold_msgs) and sender_id = p_profile;
  get diagnostics n = row_count;
  update xmas_draw_winners set done_at = now(), done_by = auth.uid(), hold_msgs = '{}' where kind = p_kind and profile_id = p_profile;
  insert into admin_logs(admin_id, action, target_type, target_id, detail) values (auth.uid(), 'xmas_draw_done', 'profile', p_profile::text, jsonb_build_object('kind', p_kind, 'tier', w.tier, 'wiped', n));
  return jsonb_build_object('ok', true, 'wiped', n);
end $$;
revoke all on function public.admin_xmas_draw_done(uuid, text) from public, anon;
grant execute on function public.admin_xmas_draw_done(uuid, text) to authenticated, service_role;

-- 12-26 0시(한국) 추첨 · 12-26~31 아침 9시 알림
select cron.schedule('xmas-draw', '0 15 25 12 *', $$select public.xmas_draw_run('real', true)$$);
select cron.schedule('xmas-draw-push', '0 0 26-31 12 *', $$select public.xmas_draw_push()$$);

-- ============================================================
-- 233. 크리스마스 이벤트 규칙 바꿈 (2026-12-16 대표): 미션 다섯 가지를 하나씩 모두 해야 완주(날짜 제한 없음, 같은 미션은 한 번만) ·
--   선물박스 하루 7번·당첨 3번 · 경품은 완주한(스탬프 5개) 분 중에서만 추첨(대바늘 2 → 쿠션 3 → 이용권 10, 모자라면 있는 만큼)
--   _xe_bad: 하루 got 5 까지 · box n·opened 7 · win 3   /   _xd_pool: stamps >= 5
-- ============================================================
create or replace function public._xe_bad(s jsonb)
returns text language plpgsql stable set search_path = public as $$
declare k text; v jsonb; tot int := 0; today int := public._xe_day();
begin
  if jsonb_typeof(s) <> 'object' then return 'shape'; end if;
  if coalesce((s->>'stamps')::numeric, 0) > 5 then return 'stamps'; end if;
  for k, v in select * from jsonb_each(coalesce(s->'byDay', '{}'::jsonb)) loop
    if k !~ '^[0-9]{1,2}$' then return 'day'; end if;
    if today is not null and k::int > today then return 'future'; end if;
    if coalesce((v->>'got')::numeric, 0) > 5 then return 'got'; end if;
    tot := tot + coalesce((v->>'got')::int, 0);
  end loop;
  if tot < coalesce((s->>'stamps')::int, 0) then return 'stamps'; end if;
  for k, v in select * from jsonb_each(coalesce(s->'box', '{}'::jsonb)) loop
    if k !~ '^[0-9]{1,2}$' then return 'day'; end if;
    if today is not null and k::int > today then return 'future'; end if;
    if coalesce((v->>'n')::numeric, 0) > 7 or jsonb_array_length(coalesce(nullif(v->'opened', 'null'::jsonb), '[]'::jsonb)) > 7
       or (jsonb_typeof(v->'win') = 'array' and jsonb_array_length(v->'win') > 3) then return 'box'; end if;
  end loop;
  for k, v in select * from jsonb_each(coalesce(s->'santa', '{}'::jsonb)) loop
    if k !~ '^[0-9]{1,2}$' then return 'day'; end if;
    if today is not null and k::int > today then return 'future'; end if;
    if coalesce((v->>'n')::numeric, 0) > 3 then return 'santa'; end if;
  end loop;
  return null;
exception when others then return 'shape';
end $$;
revoke all on function public._xe_bad(jsonb) from public, anon, authenticated;

create or replace function public._xd_pool(p_kind text) returns table(profile_id uuid, stamps smallint)
language sql stable security definer set search_path = public as $$
  select e.profile_id, e.stamps from xmas_ev e join profiles p on p.id = e.profile_id
   where e.stamps >= 5 and p.deleted_at is null and p.suspended_at is null
     and case when p_kind = 'real'
           then not e.is_test and not coalesce(p.is_test, false) and not exists(select 1 from admins a where a.profile_id = e.profile_id)
                and e.updated_at >= timestamptz '2026-12-21 00:00 Asia/Seoul'
           else public._xd_tester(e.profile_id) end;
$$;
revoke all on function public._xd_pool(text) from public, anon, authenticated;


-- ============================================================
-- 234. 마을 안에 있는 뜨친 바로 부르기 (2026-12-17 대표 "시안대로 만들어줘" — 시안 town_invite_here_v1 · town_invite_recv_v1)
--   · 탁자에서 [뜨친 초대하기]를 열면 지금 마을에 있는 내 뜨친이 맨 위에(town_friends_here — 마을에 있는 사람만 물을 수 있고, 뜨친의 번호와 앉아 있는지만 돌려줌)
--   · 초대는 지금 그대로 town_seat_invite(1:1 방 카드 + 채팅 푸시) — 받은 분이 마을에 있으면 앱이 그 글을 보고 마을 화면에 줄을 띄운다(서버가 따로 보내는 것 없음)
--   · [가기]를 누르면 town_seat_inv_come 이 '가는 중'을 적고, 초대한 분의 기다리는 카드가 town_seat_coming 으로 물어 '○○ 님이 오고 있어요'
--   · 테스트 벽·차단·뜨친 조건은 초대를 만들 때 이미 걸러짐. 추가만(옛 앱 그대로)
-- ============================================================
alter table public.town_seat_invites add column if not exists coming_at timestamptz;

create or replace function public.town_friends_here()
returns jsonb language sql stable security definer set search_path = public as $f$
  select coalesce(jsonb_agg(jsonb_build_object('id', q.profile_id, 's', q.s)), '[]'::jsonb) from (
    select h.profile_id, (h.seat is not null) s
      from town_here me join town_here h on h.is_test = me.is_test and h.profile_id <> me.profile_id
      join profiles p on p.id = h.profile_id
     where me.profile_id = auth.uid() and me.seen_at > now() - interval '90 seconds'
       and h.seen_at > now() - interval '90 seconds'
       and p.deleted_at is null and p.suspended_at is null
       and exists (select 1 from friendships f where f.status = 'accepted'
             and ((f.requester_id = me.profile_id and f.addressee_id = h.profile_id) or (f.addressee_id = me.profile_id and f.requester_id = h.profile_id)))
       and not public.is_blocked(me.profile_id, h.profile_id)
     limit 50) q;
$f$;
revoke all on function public.town_friends_here() from public, anon;
grant execute on function public.town_friends_here() to authenticated, service_role;

create or replace function public.town_seat_inv_come(p_id uuid)
returns boolean language plpgsql security definer set search_path = public as $f$
declare v_me uuid := auth.uid(); i town_seat_invites;
begin
  if v_me is null or not public.is_active_user() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into i from town_seat_invites where id = p_id;
  if i.id is null or i.to_id <> v_me then raise exception 'forbidden' using errcode = '42501'; end if;
  if i.created_at < now() - interval '3 hours' or public.is_blocked(v_me, i.from_id) or public.test_wall(v_me, i.from_id) then return false; end if;
  update town_seat_invites set coming_at = now() where id = p_id;
  return true;
end $f$;
revoke all on function public.town_seat_inv_come(uuid) from public, anon;
grant execute on function public.town_seat_inv_come(uuid) to authenticated, service_role;

create or replace function public.town_seat_coming()
returns jsonb language sql stable security definer set search_path = public as $f$
  select coalesce(jsonb_agg(distinct p.nickname), '[]'::jsonb)
    from town_seat_invites i join profiles p on p.id = i.to_id
   where i.from_id = auth.uid() and i.coming_at > now() - interval '3 minutes' and p.nickname is not null;
$f$;
revoke all on function public.town_seat_coming() from public, anon;
grant execute on function public.town_seat_coming() to authenticated, service_role;

-- 235. 완성작품 인증 자동 처리 — 매일 아침 9시쯤 서버가 확인 대기 인증을 보고 승인·보완 요청을 보낸다
--   (2026-12-18 대표: "도안 정보 요청은 하지 말 것. 그 외 3가지 원인으로만 보완 요청 준비할 것. 보완 요청도 자동으로 보낼 것.")
--   보완 요청은 세 가지뿐: ① 미완성 ② 직접 찍은 사진이 아님 ③ 사진 불일치. 그 밖에는 모두 승인. 반려는 자동으로 하지 않는다.
--   판단은 Edge `work-auto`(사진을 직접 봄) → 실제 처리는 아래 work_auto_apply 가 콘솔과 같은 길(_work_review_do)로: 같은 알림 · 같은 기록.
--   work_reviews.source = 'auto', ai_used = true, ai_action = 처리, reason = 원인(unfinished · not_own · mismatch), raw_note = AI 가 본 것(대표용 한 줄)
--   스위치 jigi_config.work_auto ('on' 일 때만 돈다) · 매일 요약 jigi_config.work_auto_report ('on' = 매일 텔레그램, 'off' = 대표가 볼 것이 있을 때만)
--   테스트 계정의 인증은 건드리지 않는다. 같은 인증에 보완 요청이 이미 두 번 나갔으면 자동으로 또 보내지 않고 대표에게 넘긴다(hold).

-- ① 콘솔과 자동 처리가 함께 쓰는 몸통. admin_work_review 의 본문을 그대로 옮기고 처리한 사람(p_by)·출처(p_source)만 인자로 받는다
create or replace function public._work_review_do(p_work uuid, p_action text, p_note text, p_by uuid, p_source text)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare w public.works; v_post uuid; v_note text := nullif(left(btrim(coalesce(p_note,'')), 300), ''); v_title text; sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e';
  v_snap jsonb; v_rev bigint;
begin
  select * into w from public.works where id = p_work for update;
  if not found then raise exception '인증을 찾을 수 없어요'; end if;
  v_snap := public._work_review_snap(w.id);
  select q.id into v_post from public.posts q where q.work_id = w.id and q.parent_id is null order by q.created_at limit 1;
  v_title := '「'||coalesce(nullif(btrim(w.title),''),'작품')||'」';
  if p_action = 'approve' then
    if w.review_status = 'approved' then raise exception '이미 승인된 인증이에요'; end if;
    update public.works set review_status = 'approved', reviewed_at = now(), reviewed_by = p_by where id = w.id;
    update public.posts set hidden = false, created_at = now() where id = v_post and hidden and not coalesce(hidden_by_mod, false) and archived_at is null;
    insert into public.notifications(recipient_id, actor_id, kind, post_id, snippet, link)
      values (w.profile_id, sup, 'notice', v_post, left(v_title||' 완성작품 인증이 커뮤니티에 올라갔어요. '||coalesce(v_note, '적어 주신 이야기가 같은 작품을 뜨는 분께 큰 도움이 될 거예요.'), 400),
              case when v_post is not null then jsonb_build_object('type','post','id',v_post) else jsonb_build_object('type','view','view','my') end);
  elsif p_action = 'fix' then
    if w.review_status not in ('pending','fix') then raise exception '확인 중인 인증만 보완을 요청할 수 있어요'; end if;
    if v_note is null then raise exception '무엇을 채워야 하는지 적어 주세요'; end if;
    update public.works set review_status = 'fix', review_note = v_note, reviewed_at = now(), reviewed_by = p_by, fix_reminded_at = null where id = w.id;
    insert into public.notifications(recipient_id, actor_id, kind, post_id, snippet, link)
      values (w.profile_id, sup, 'notice', v_post, left(v_title||' 인증을 올리기 전에 하나만 부탁드려요. '||v_note||' 글을 눌러 고친 뒤 저장하면 다시 확인해 드려요.', 400),
              case when v_post is not null then jsonb_build_object('type','post','id',v_post) else jsonb_build_object('type','view','view','my') end);
  elsif p_action = 'reject' then
    if w.review_status not in ('pending','fix') then raise exception '확인 중인 인증만 반려할 수 있어요'; end if;
    if v_note is null then raise exception '사유를 적어 주세요'; end if;
    update public.works set review_status = 'rejected', review_note = v_note, reviewed_at = now(), reviewed_by = p_by where id = w.id;
    insert into public.notifications(recipient_id, actor_id, kind, post_id, snippet, link)
      values (w.profile_id, sup, 'notice', v_post, left(v_title||' 인증은 커뮤니티에 올리지 못했어요. 사유: '||v_note||' 궁금한 점은 마이 › 설정 › 지기에게 말하기로 물어봐 주세요.', 400),
              jsonb_build_object('type','view','view','support'));
  else raise exception '알 수 없는 동작입니다'; end if;
  -- 콘솔 기록: 자동 처리는 지기 이름으로 남기고 auto 표시
  insert into public.admin_logs(admin_id, action, target_type, target_id, detail)
    values (coalesce(p_by, sup), 'work_'||p_action, 'work', w.id::text,
            jsonb_build_object('title', w.title, 'profile', w.profile_id, 'note', v_note) || case when p_source = 'auto' then jsonb_build_object('auto', true) else '{}'::jsonb end);
  insert into public.work_reviews(work_id, profile_id, admin_id, action, round, note, snapshot, source)
    values (w.id, w.profile_id, p_by, p_action, (select count(*) + 1 from public.work_reviews r where r.work_id = w.id), v_note, coalesce(v_snap, '{}'::jsonb), coalesce(p_source, 'console'))
    returning id into v_rev;
  return jsonb_build_object('ok', true, 'status', (select review_status from public.works where id = w.id), 'review', v_rev);
end $function$;
revoke all on function public._work_review_do(uuid, text, text, uuid, text) from public, anon, authenticated;
grant execute on function public._work_review_do(uuid, text, text, uuid, text) to service_role;

-- 콘솔의 승인·보완·반려는 인자·동작 그대로 — 관리자 확인 뒤 몸통을 부른다
create or replace function public.admin_work_review(p_work uuid, p_action text, p_note text default null::text)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다'; end if;
  return public._work_review_do(p_work, p_action, p_note, auth.uid(), 'console');
end $function$;
revoke all on function public.admin_work_review(uuid, text, text) from public, anon;
grant execute on function public.admin_work_review(uuid, text, text) to authenticated;

-- ② 하루 한 번의 실행과 그날 볼 인증 목록
create table if not exists public.work_auto_runs (
  day date primary key,                       -- 한국 날짜
  started_at timestamptz not null default now(),
  reported_at timestamptz
);
create table if not exists public.work_auto_picks (
  work_id uuid not null references public.works(id) on delete cascade,
  day date not null references public.work_auto_runs(day) on delete cascade,
  tries int not null default 0,
  picked_at timestamptz,
  done_at timestamptz,
  result text,                                -- approve · fix · hold(대표에게 넘김) · fail(AI 가 못 봄) · skip(그 사이 다른 처리)
  reason text,                                -- 보완 원인
  note text,                                  -- 회원에게 나간 보완 글
  why text,                                   -- AI 가 본 것(대표용 한 줄) · 실패 이유
  primary key (work_id, day)
);
alter table public.work_auto_runs enable row level security;
alter table public.work_auto_picks enable row level security;
revoke all on public.work_auto_runs, public.work_auto_picks from anon, authenticated;
grant all on public.work_auto_runs, public.work_auto_picks to service_role;

insert into public.jigi_config(key, value) values ('work_auto', 'off'), ('work_auto_report', 'on') on conflict (key) do nothing;

create or replace function public._work_auto_poke() returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_secret text;
begin
  select value into v_secret from jigi_config where key = 'hook_secret';
  perform net.http_post(url := 'https://thfcrodfaitzrzlrxyir.supabase.co/functions/v1/work-auto', body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-jigi-secret', v_secret), timeout_milliseconds := 5000);
exception when others then null;
end $$;
revoke all on function public._work_auto_poke() from public, anon, authenticated;
grant execute on function public._work_auto_poke() to service_role;

-- 크론(매일 08:55 KST): 그날의 실행을 열고 확인 대기 인증을 목록에 넣은 뒤 Edge 를 깨운다
create or replace function public.work_auto_start() returns integer
language plpgsql security definer set search_path to 'public' as $$
declare v_day date := (now() at time zone 'Asia/Seoul')::date; n int;
begin
  if coalesce((select value from jigi_config where key = 'work_auto'), 'off') <> 'on' then return 0; end if;
  insert into work_auto_runs(day) values (v_day) on conflict (day) do nothing;
  if not found then return 0; end if;      -- 오늘은 이미 돌았음
  insert into work_auto_picks(work_id, day, done_at, result, why)
  select w.id, v_day,
         case when f.n >= 2 then now() end, case when f.n >= 2 then 'hold' end,
         case when f.n >= 2 then '보완 요청을 이미 두 번 보낸 인증이 다시 올라왔어요' end
    from works w join profiles p on p.id = w.profile_id
    cross join lateral (select count(*) n from work_reviews r where r.work_id = w.id and r.action = 'fix') f
   where w.review_status = 'pending' and not coalesce(p.is_test, false) and p.deleted_at is null
     and coalesce(w.submitted_at, w.created_at) < now() - interval '5 minutes'
  on conflict do nothing;
  get diagnostics n = row_count;
  perform public._work_auto_poke();
  return n;
end $$;
revoke all on function public.work_auto_start() from public, anon, authenticated;
grant execute on function public.work_auto_start() to service_role;

-- Edge 가 한 번에 몇 건씩 가져간다. p_dry = 시험(잠그지 않고 지금 확인 대기인 것을 그대로 보여 줌 — 아무것도 바꾸지 않음)
create or replace function public.work_auto_pending(p_limit integer default 3, p_dry boolean default false, p_skip integer default 0) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare ids uuid[]; r jsonb; lim int := greatest(1, least(coalesce(p_limit, 3), 6));
begin
  if p_dry then
    select array_agg(id) into ids from (
      select w.id from works w join profiles p on p.id = w.profile_id
       where w.review_status = 'pending' and not coalesce(p.is_test, false) and p.deleted_at is null
       order by w.submitted_at offset greatest(coalesce(p_skip, 0), 0) limit lim) s;
  else
    with pick as (
      select k.work_id, k.day from work_auto_picks k join work_auto_runs u on u.day = k.day and u.reported_at is null
       where k.done_at is null and k.tries < 2 and (k.picked_at is null or k.picked_at < now() - interval '4 minutes')
       order by k.day, k.work_id limit lim for update of k skip locked
    ), up as (
      update work_auto_picks k set picked_at = now(), tries = k.tries + 1 from pick where k.work_id = pick.work_id and k.day = pick.day returning k.work_id
    ) select array_agg(work_id) into ids from up;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', w.id, 'title', left(coalesce(w.title, ''), 80), 'type', coalesce(w.item_type, ''),
      'photos', to_jsonb(coalesce(w.photos, array[w.photo_url])),
      'tech_photos', (select coalesce(jsonb_agg(jsonb_build_object('photo', tp->>'photo', 'memo', left(coalesce(tp->>'memo',''), 80),
                         'techs', (select coalesce(jsonb_agg(t.name_ko), '[]'::jsonb) from techniques t where t.id in (select jsonb_array_elements_text(coalesce(tp->'techniques', '[]'::jsonb)))))), '[]'::jsonb)
                        from jsonb_array_elements(case when jsonb_typeof(w.tech_photos) = 'array' then w.tech_photos else '[]'::jsonb end) tp),
      'techs', (select coalesce(jsonb_agg(t.name_ko order by t.sort), '[]'::jsonb) from techniques t where t.id = any(w.techniques)),
      'story', left(concat_ws(' / ', nullif(btrim(w.note), ''), nullif(btrim(w.knowhow), ''), nullif(btrim(w.regret), '')), 500),
      'prev_fix', (select r2.note from work_reviews r2 where r2.work_id = w.id and r2.action = 'fix' order by r2.created_at desc limit 1)
    ) order by w.submitted_at), '[]'::jsonb) into r
    from works w where w.id = any(coalesce(ids, '{}'::uuid[]));
  return r;
end $$;
revoke all on function public.work_auto_pending(integer, boolean, integer) from public, anon, authenticated;
grant execute on function public.work_auto_pending(integer, boolean, integer) to service_role;

-- Edge 가 판단을 넘기면 여기서 실제로 처리한다. 자동으로 하는 것은 approve · fix 뿐(반려 없음). hold · fail 은 아무것도 바꾸지 않고 대표에게 알릴 목록에만 남긴다
create or replace function public.work_auto_apply(p_work uuid, p_action text, p_note text default null, p_reason text default null, p_why text default null) returns text
language plpgsql security definer set search_path to 'public' as $$
declare k work_auto_picks; v jsonb; v_status text; v_note text := nullif(left(btrim(coalesce(p_note, '')), 300), '');
begin
  if coalesce((select value from jigi_config where key = 'work_auto'), 'off') <> 'on' then return 'off'; end if;
  select x.* into k from work_auto_picks x join work_auto_runs u on u.day = x.day and u.reported_at is null
   where x.work_id = p_work and x.done_at is null order by x.day desc limit 1 for update of x;
  if not found then return 'none'; end if;
  select review_status into v_status from works where id = p_work;
  if v_status is distinct from 'pending' then
    update work_auto_picks set done_at = now(), result = 'skip', why = '그 사이 다른 처리가 됨' where work_id = k.work_id and day = k.day; return 'skip';
  end if;
  if p_action = 'fail' then
    update work_auto_picks set why = left(coalesce(p_why, ''), 200), picked_at = null,
           done_at = case when tries >= 2 then now() end, result = case when tries >= 2 then 'fail' end
     where work_id = k.work_id and day = k.day; return 'fail';
  elsif p_action = 'hold' then
    update work_auto_picks set done_at = now(), result = 'hold', why = left(coalesce(p_why, ''), 200) where work_id = k.work_id and day = k.day; return 'hold';
  elsif p_action = 'approve' or (p_action = 'fix' and v_note is not null and p_reason is not null) then
    if p_action = 'fix' and v_note ~ '도안\s*(이름|정보|출처)|어떤\s*도안' then raise exception '도안 정보는 묻지 않는다'; end if;
    v := public._work_review_do(p_work, p_action, case when p_action = 'fix' then v_note end, null, 'auto');
    update work_reviews set ai_used = true, ai_action = p_action, reason = left(p_reason, 40), raw_note = left(p_why, 600) where id = (v->>'review')::bigint;
    update work_auto_picks set done_at = now(), result = p_action, reason = left(p_reason, 40), note = case when p_action = 'fix' then v_note end, why = left(coalesce(p_why, ''), 200)
     where work_id = k.work_id and day = k.day;
    return p_action;
  end if;
  raise exception '알 수 없는 동작입니다';
end $$;
revoke all on function public.work_auto_apply(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.work_auto_apply(uuid, text, text, text, text) to service_role;

-- 남은 것이 있으면 Edge 를 다시 깨우고, 다 끝났으면 요약을 대표 텔레그램으로 보낸다(Edge 가 한 묶음 끝낼 때마다 + 크론이 5분마다)
create or replace function public.work_auto_tick() returns text
language plpgsql security definer set search_path to 'public' as $$
declare u work_auto_runs; n_ap int; n_fx int; n_hd int; n_fl int; t text; v_fix text; v_hold text; v_fail text; v_soft text;
  rs constant jsonb := '{"unfinished":"미완성","not_own":"직접 찍은 사진이 아님","mismatch":"사진 불일치"}';
begin
  select * into u from work_auto_runs where reported_at is null order by day limit 1 for update skip locked;
  if not found then return 'idle'; end if;
  if exists (select 1 from work_auto_picks where day = u.day and done_at is null and tries < 2 and (picked_at is null or picked_at < now() - interval '4 minutes')) then
    perform public._work_auto_poke(); return 'poke';
  end if;
  if exists (select 1 from work_auto_picks where day = u.day and done_at is null and picked_at >= now() - interval '4 minutes')
     and u.started_at > now() - interval '90 minutes' then return 'busy'; end if;
  update work_auto_picks set done_at = now(), result = 'fail', why = coalesce(nullif(why, ''), 'AI 가 보지 못했어요') where day = u.day and done_at is null;
  select count(*) filter (where result = 'approve'), count(*) filter (where result = 'fix'), count(*) filter (where result = 'hold'), count(*) filter (where result = 'fail')
    into n_ap, n_fx, n_hd, n_fl from work_auto_picks where day = u.day;
  update work_auto_runs set reported_at = now() where day = u.day;
  if n_ap + n_fx + n_hd + n_fl = 0 then return 'empty'; end if;
  if coalesce((select value from jigi_config where key = 'work_auto_report'), 'on') <> 'on' and n_hd + n_fl = 0 then return 'quiet'; end if;
  select string_agg('· '||coalesce(p.nickname, '회원')||' 「'||coalesce(nullif(btrim(w.title), ''), '작품')||'」 — '
           ||coalesce((select string_agg(coalesce(rs->>x, x), ' + ') from unnest(string_to_array(k.reason, ',')) x), '')||E'\n   보낸 글: '||coalesce(k.note, '')
           ||case when coalesce(k.why, '') <> '' then E'\n   AI 가 본 것: '||k.why else '' end, E'\n' order by k.done_at) into v_fix
    from work_auto_picks k join works w on w.id = k.work_id left join profiles p on p.id = w.profile_id where k.day = u.day and k.result = 'fix';
  select string_agg('· '||coalesce(p.nickname, '회원')||' 「'||coalesce(nullif(btrim(w.title), ''), '작품')||'」 — '||coalesce(k.why, ''), E'\n' order by k.done_at) into v_hold
    from work_auto_picks k join works w on w.id = k.work_id left join profiles p on p.id = w.profile_id where k.day = u.day and k.result = 'hold';
  select string_agg('· '||coalesce(p.nickname, '회원')||' 「'||coalesce(nullif(btrim(w.title), ''), '작품')||'」 — '||coalesce(k.why, ''), E'\n' order by k.done_at) into v_fail
    from work_auto_picks k join works w on w.id = k.work_id left join profiles p on p.id = w.profile_id where k.day = u.day and k.result = 'fail';
  select string_agg('· '||coalesce(p.nickname, '회원')||' 「'||coalesce(nullif(btrim(w.title), ''), '작품')||'」 — '||k.why, E'\n' order by k.done_at) into v_soft
    from work_auto_picks k join works w on w.id = k.work_id left join profiles p on p.id = w.profile_id where k.day = u.day and k.result = 'approve' and coalesce(k.why, '') <> '';
  t := '🧶 완성작품 인증 자동 처리 ('||to_char(u.day, 'MM-DD')||')'||E'\n\n'
     ||'승인 '||n_ap||'건 · 보완 요청 '||n_fx||'건'||case when n_hd > 0 then ' · 대표 확인 필요 '||n_hd||'건' else '' end||case when n_fl > 0 then ' · 못 본 것 '||n_fl||'건' else '' end
     ||case when v_fix is not null then E'\n\n[보완 요청을 보낸 인증]\n'||v_fix else '' end
     ||case when v_hold is not null then E'\n\n[대표 확인 필요 — 아무것도 보내지 않고 확인 대기에 남겨 둠]\n'||v_hold else '' end
     ||case when v_fail is not null then E'\n\n[AI 가 보지 못한 인증 — 확인 대기에 남겨 둠]\n'||v_fail else '' end
     ||case when v_soft is not null then E'\n\n[승인했지만 조금 애매했던 인증]\n'||v_soft else '' end
     ||E'\n\n보완 요청은 미완성 · 직접 찍은 사진이 아님 · 사진 불일치 세 가지일 때만 보내고, 도안 정보는 묻지 않아요. 잘못 처리된 것이 있으면 콘솔 › 인증 확인(https://yesbeyesnono.github.io/knit-neighbors/admin.html#certs)에서 고칠 수 있어요.';
  insert into jigi_reminders(due_at, text) values (now(), left(t, 3900));
  return 'report';
end $$;
revoke all on function public.work_auto_tick() from public, anon, authenticated;
grant execute on function public.work_auto_tick() to service_role;

-- 예약: 매일 08:55 KST 시작 · 그 뒤 5분마다(실행이 열려 있을 때만) 남은 것 확인과 요약
select cron.schedule('work-auto', '55 23 * * *', $$select public.work_auto_start()$$);
select cron.schedule('work-auto-tick', '*/5 * * * *', $$select public.work_auto_tick() where exists (select 1 from public.work_auto_runs where reported_at is null)$$);

-- 236. 완성작품 인증은 올리는 즉시 게시 — 확인(승인) 절차 없음 (2026-12-18 대표)
--   대표: "앞으로 작품인증 무조건 승인. 승인 절차 없이 하자." · 보완 요청도, 질문도 보내지 않는다.
--   schema 235 의 아침 자동 처리(보완 요청 자동 발송)는 끈다(jigi_config.work_auto = 'off' — 표·함수는 남겨 둠).
--   올리는 순간(create_work 가 글을 만들 때) 서버가 콘솔과 같은 길(_work_review_do, source 'instant')로 승인한다:
--   같은 '커뮤니티에 올라갔어요' 알림 · 같은 기록 · 기법 반영·작가 알림 등 승인 뒤 일도 그대로.
--   테스트 계정의 인증은 건드리지 않는다(심사용 — 테스트끼리만 보임).
--   안전망: 5분마다 확인 대기로 남은 회원 인증(앱 옛 판의 다시 올리기 등)을 승인한다.

update public.jigi_config set value = 'off' where key = 'work_auto';
insert into public.jigi_config(key, value) values ('work_instant', 'on') on conflict (key) do update set value = 'on';

create or replace function public._work_instant_ok(p_work uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if coalesce((select value from jigi_config where key = 'work_instant'), 'off') <> 'on' then return; end if;
  if exists (select 1 from works w join profiles p on p.id = w.profile_id
              where w.id = p_work and w.review_status in ('pending', 'fix')
                and not coalesce(p.is_test, false) and p.deleted_at is null) then
    perform public._work_review_do(p_work, 'approve', null, null, 'instant');
  end if;
exception when others then null;   -- 게시가 실패해도 회원의 글 올리기는 막지 않는다(안전망이 다시 본다)
end $$;
revoke all on function public._work_instant_ok(uuid) from public, anon, authenticated;
grant execute on function public._work_instant_ok(uuid) to service_role;

-- 인증 글이 생기는 순간
create or replace function public.trg_work_instant() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if new.work_id is not null and new.parent_id is null then perform public._work_instant_ok(new.work_id); end if;
  return null;
end $$;
revoke all on function public.trg_work_instant() from public, anon, authenticated;
drop trigger if exists posts_work_instant on public.posts;
create trigger posts_work_instant after insert on public.posts for each row execute function public.trg_work_instant();

-- 안전망
create or replace function public.work_instant_sweep() returns integer
language plpgsql security definer set search_path to 'public' as $$
declare r record; n int := 0;
begin
  if coalesce((select value from jigi_config where key = 'work_instant'), 'off') <> 'on' then return 0; end if;
  for r in select w.id from works w join profiles p on p.id = w.profile_id
            where w.review_status in ('pending', 'fix') and not coalesce(p.is_test, false) and p.deleted_at is null
              and coalesce(w.submitted_at, w.created_at) < now() - interval '2 minutes'
  loop perform public._work_instant_ok(r.id); n := n + 1; end loop;
  return n;
end $$;
revoke all on function public.work_instant_sweep() from public, anon, authenticated;
grant execute on function public.work_instant_sweep() to service_role;
select cron.schedule('work-instant-sweep', '*/5 * * * *', $$select public.work_instant_sweep()$$);


-- ============================================================
-- 237. 모임 카드가 켜져 있어도 회원 작품을 시작 카드에 (2026-12-18 대표)
--      start_works() 맨 앞의 '켜진 모임 카드(home_notices_v2 의 link.type=meetup)가 있으면 빈 목록' 묶음만 뺌 — 나머지는 그대로
--      서버 마이그레이션 이름은 s235_start_works_with_meetup_cards (함수 정의에서 그 묶음만 지워 다시 만듦)
--      앱은 작품 → 공지 → 모임 순서로 10장(hnDeck, 1.0.19~)
-- ============================================================


-- ============================================================
-- 239. 앱 오류 기록 (2026-12-21 대표 "오류 기록 장치 만들어")
--      휴대폰 화면 안에서 난 오류(자바스크립트 오류 · 마을 화면 오류 · 마을 자동 화질 단계)를 서버에 적는다.
--      적는 것: 오류 글 · 난 화면 · 앱 버전 · 기기 종류(브라우저가 알려 주는 글) · 화면 크기 · 시각
--      적지 않는 것: 회원이 쓴 글 · 사진 · 위치 · 주소
--      같은 오류는 회원·하루에 한 줄(횟수만 올림) · 한 회원 하루 40가지까지 · 30일 뒤 서버가 지움(크론 app-errors-clean)
--      읽기는 콘솔 관리자만(admin_app_errors). 번호 238 은 다른 세션(s237_room_tg)이 쓸 수 있어 239 로 적음
-- ============================================================
create table if not exists public.app_errors (
  id         bigint generated always as identity primary key,
  day        date not null default ((now() at time zone 'Asia/Seoul')::date),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  is_test    boolean not null default false,
  sig        text not null,
  src        text not null default 'app',
  msg        text not null,
  stack      text,
  view       text,
  ver        text,
  ed         text,
  plat       text,
  ua         text,
  w          int,
  h          int,
  q          int,
  n          int not null default 1,
  first_at   timestamptz not null default now(),
  last_at    timestamptz not null default now(),
  unique (profile_id, day, sig)
);
create index if not exists app_errors_day_idx on public.app_errors (day desc);
alter table public.app_errors enable row level security;
revoke all on public.app_errors from anon, authenticated;
grant all on public.app_errors to service_role;

-- 앱이 부르는 함수: 오류 묶음(최대 10개)을 받는다. 실패해도 앱에 오류를 돌려주지 않는다
create or replace function public.app_err_put(p jsonb) returns void
language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); it jsonb; tst boolean; d date := (now() at time zone 'Asia/Seoul')::date;
        cnt int; k int := 0; m text; s text; sr text;
begin
  if me is null or p is null then return; end if;
  if jsonb_typeof(p) <> 'array' then p := jsonb_build_array(p); end if;
  select coalesce(is_test, false) into tst from profiles where id = me;
  if not found then return; end if;
  select count(*) into cnt from app_errors where profile_id = me and day = d;
  for it in select * from jsonb_array_elements(p) loop
    k := k + 1; exit when k > 10;
    m := left(coalesce(it->>'msg', ''), 300); if m = '' then continue; end if;
    s := left(coalesce(it->>'stack', ''), 1500);
    sr := case when it->>'src' in ('app', 'town', 'perf') then it->>'src' else 'app' end;
    if cnt >= 40 and not exists (select 1 from app_errors where profile_id = me and day = d and sig = md5(sr || '|' || left(m, 200) || '|' || left(split_part(s, E'\n', 2), 160))) then continue; end if;
    begin
      insert into app_errors (day, profile_id, is_test, sig, src, msg, stack, view, ver, ed, plat, ua, w, h, q, n)
      values (d, me, tst, md5(sr || '|' || left(m, 200) || '|' || left(split_part(s, E'\n', 2), 160)), sr, m, nullif(s, ''),
              left(it->>'view', 30), left(it->>'ver', 20), left(it->>'ed', 10), left(it->>'plat', 12), left(it->>'ua', 220),
              nullif(it->>'w', '')::int, nullif(it->>'h', '')::int, nullif(it->>'q', '')::int,
              greatest(1, least(coalesce(nullif(it->>'n', '')::int, 1), 999)))
      on conflict (profile_id, day, sig) do update
        set n = least(app_errors.n + excluded.n, 99999), last_at = now(),
            q = coalesce(excluded.q, app_errors.q), view = coalesce(excluded.view, app_errors.view);
      cnt := cnt + 1;
    exception when others then null;
    end;
  end loop;
end $$;
revoke all on function public.app_err_put(jsonb) from public, anon;
grant execute on function public.app_err_put(jsonb) to authenticated, service_role;

-- 콘솔: 오류를 같은 것끼리 묶어 많은 순서로
create or replace function public.admin_app_errors(p_days int default 7) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare d0 date := (now() at time zone 'Asia/Seoul')::date - greatest(0, least(coalesce(p_days, 7), 30) - 1); r jsonb;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  select jsonb_build_object(
    'from', d0,
    'rows', (select count(*) from app_errors where day >= d0 and src <> 'perf'),
    'people', (select count(distinct profile_id) from app_errors where day >= d0 and src <> 'perf' and not is_test),
    'days', (select coalesce(jsonb_agg(jsonb_build_object('d', day, 'p', p, 'n', n) order by day), '[]'::jsonb)
             from (select day, count(distinct profile_id) p, sum(n) n from app_errors where day >= d0 and src <> 'perf' group by day) x),
    'list', (select coalesce(jsonb_agg(to_jsonb(x) order by x.people desc, x.n desc), '[]'::jsonb) from (
               select sig, min(src) src, min(msg) msg, (array_agg(stack order by last_at desc) filter (where stack is not null))[1] stack,
                      count(distinct profile_id) filter (where not is_test) people, count(distinct profile_id) filter (where is_test) testers,
                      sum(n) n, min(first_at) first_at, max(last_at) last_at,
                      (select jsonb_object_agg(coalesce(v, '?'), c) from (select ver v, count(distinct profile_id) c from app_errors b where b.sig = a.sig and b.day >= d0 group by ver) t) vers,
                      (select jsonb_object_agg(coalesce(v, '?'), c) from (select plat v, count(distinct profile_id) c from app_errors b where b.sig = a.sig and b.day >= d0 group by plat) t) plats,
                      (select jsonb_object_agg(coalesce(v, '?'), c) from (select view v, count(distinct profile_id) c from app_errors b where b.sig = a.sig and b.day >= d0 group by view) t) views,
                      (select jsonb_agg(distinct left(ua, 220)) from (select ua from app_errors b where b.sig = a.sig and b.day >= d0 and ua is not null order by last_at desc limit 6) t) uas
               from app_errors a where day >= d0 and src <> 'perf' group by sig order by count(distinct profile_id) desc, sum(n) desc limit 80) x),
    'q', (select coalesce(jsonb_agg(jsonb_build_object('q', q, 'plat', plat, 'people', c) order by q, plat), '[]'::jsonb)
          from (select q, coalesce(plat, '?') plat, count(*) c from (
                  select distinct on (profile_id) profile_id, q, plat from app_errors where day >= d0 and src = 'perf' and q is not null and not is_test order by profile_id, last_at desc) y group by q, coalesce(plat, '?')) z),
    'q_ua', (select coalesce(jsonb_agg(jsonb_build_object('q', q, 'ua', ua)), '[]'::jsonb)
             from (select distinct on (profile_id) q, left(ua, 220) ua from app_errors where day >= d0 and src = 'perf' and q >= 3 and not is_test order by profile_id, last_at desc limit 40) y)
  ) into r;
  return r;
end $$;
revoke all on function public.admin_app_errors(int) from public, anon;
grant execute on function public.admin_app_errors(int) to authenticated, service_role;

-- 30일 지난 기록 지우기(매일 04:10 KST)
create or replace function public.app_errors_clean() returns integer
language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  delete from app_errors where day < (now() at time zone 'Asia/Seoul')::date - 30;
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.app_errors_clean() from public, anon, authenticated;
grant execute on function public.app_errors_clean() to service_role;
select cron.schedule('app-errors-clean', '10 19 * * *', $$select public.app_errors_clean()$$);


-- ════════════════════════════════════════════════════════════
-- 240. 인증 즉시 게시 — '잘 받았어요 · 확인한 뒤 올려 드려요' 알림을 뺀다 (2026-12-21 대표 "승인이 없으니 일반 글처럼 마무리")
-- create_work 는 그대로 두고(옛 앱 호환), 이미 게시된(hidden=false) 인증 글에 대한 그 알림만 들어오지 않게 막는다.
-- 테스트 계정 인증은 즉시 게시가 아니라 hidden 으로 남으므로 알림이 그대로 간다.
create or replace function public.trg_ntf_work_recv_skip() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'notice' and new.post_id is not null
     and new.snippet like '%완성작품 인증을 잘 받았어요%'
     and exists (select 1 from public.posts p where p.id = new.post_id and p.work_id is not null and coalesce(p.hidden,false) = false) then
    return null;
  end if;
  return new;
end $$;
revoke all on function public.trg_ntf_work_recv_skip() from public, anon, authenticated;
drop trigger if exists ntf_work_recv_skip on public.notifications;
create trigger ntf_work_recv_skip before insert on public.notifications
  for each row execute function public.trg_ntf_work_recv_skip();

-- 241. 서버 오류 기록 (2026-12-21 대표 "앱·서버 등 모든 오류에 대한 기록은 남아야 개선이 가능하다")
-- 앱 화면의 오류는 239(app_errors). 여기는 서버 쪽: 예약 작업(크론) 실패 · 서버가 부른 Edge 함수의 실패 응답 · 알림(푸시) 발송 실패.
-- 10분마다 srv_err_collect() 가 cron.job_run_details 와 net._http_response(서버가 부른 요청의 답 — 6시간 보관)를 읽어 같은 것끼리 세어 둔다.
-- 적는 것은 실패의 종류·상태·짧은 오류 글·건수뿐. 회원·기기 주소(토큰)·글 내용은 적지 않는다(긴 문자열·숫자는 # 로 가림).
create table if not exists public.srv_errors (
  id       bigint generated always as identity primary key,
  day      date not null,
  src      text not null,            -- cron 예약 작업 · http 서버가 부른 요청 · push 알림 실패 · pushok 알림 성공(비율용)
  key      text not null,
  msg      text,
  n        int not null default 1,
  first_at timestamptz not null default now(),
  last_at  timestamptz not null default now(),
  unique (day, src, key)
);
create index if not exists srv_errors_day_idx on public.srv_errors (day desc);
alter table public.srv_errors enable row level security;
revoke all on public.srv_errors from anon, authenticated;
grant all on public.srv_errors to service_role;

create table if not exists public.srv_err_state (k text primary key, v text not null);
alter table public.srv_err_state enable row level security;
revoke all on public.srv_err_state from anon, authenticated;
grant all on public.srv_err_state to service_role;

create or replace function public._srv_err_mask(t text) returns text
language sql immutable set search_path to 'public' as $$
  select left(regexp_replace(regexp_replace(regexp_replace(coalesce(t, ''), '[A-Za-z0-9_:\-]{32,}', '#', 'g'), '\d{4,}', '#', 'g'), '\s+', ' ', 'g'), 200)
$$;
revoke all on function public._srv_err_mask(text) from public, anon, authenticated;

-- 한 줄 적기(서버만): 같은 날 같은 종류는 건수만 올린다. 하루 400가지까지
create or replace function public.srv_err_put(p_src text, p_key text, p_msg text default null, p_n int default 1) returns void
language plpgsql security definer set search_path to 'public' as $$
declare d date := (now() at time zone 'Asia/Seoul')::date; k text := left(public._srv_err_mask(p_key), 120);
begin
  if coalesce(p_src, '') = '' or k = '' then return; end if;
  if not exists (select 1 from srv_errors where day = d and src = left(p_src, 12) and key = k)
     and (select count(*) from srv_errors where day = d) >= 400 then return; end if;
  insert into srv_errors (day, src, key, msg, n) values (d, left(p_src, 12), k, nullif(public._srv_err_mask(p_msg), ''), greatest(1, coalesce(p_n, 1)))
  on conflict (day, src, key) do update set n = least(srv_errors.n + excluded.n, 9999999), last_at = now(), msg = coalesce(excluded.msg, srv_errors.msg);
exception when others then null;
end $$;
revoke all on function public.srv_err_put(text, text, text, int) from public, anon, authenticated;
grant execute on function public.srv_err_put(text, text, text, int) to service_role;

-- 모으기(10분마다): 지난번 뒤에 생긴 것만
create or replace function public.srv_err_collect() returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare last_id bigint; last_ts timestamptz; r record; j jsonb; el jsonb; mx bigint; c_http int := 0; c_push int := 0; c_cron int := 0; st int;
begin
  select v::bigint into last_id from srv_err_state where k = 'net_id';
  select v::timestamptz into last_ts from srv_err_state where k = 'cron_ts';
  if last_id is null then select coalesce(max(id), 0) into last_id from net._http_response; end if;   -- 처음에는 지금부터
  if last_ts is null then last_ts := now(); end if;
  mx := last_id;
  for r in select id, status_code, timed_out, error_msg, content from net._http_response where id > last_id order by id limit 3000 loop
    mx := r.id;
    if coalesce(r.timed_out, false) or r.error_msg is not null or r.status_code is null or r.status_code >= 400 then
      perform srv_err_put('http', coalesce(r.status_code::text, case when r.timed_out then 'timeout' else 'neterr' end) || ' ' || left(coalesce(r.error_msg, r.content, ''), 60),
                          left(coalesce(r.error_msg, r.content, ''), 200));
      c_http := c_http + 1; continue;
    end if;
    begin j := r.content::jsonb; exception when others then j := null; end;
    if j is null or jsonb_typeof(j) <> 'object' then continue; end if;
    if j ? 'error' and coalesce(j->>'error', '') <> '' then
      perform srv_err_put('http', '200 error ' || left(j->>'error', 60), j->>'error'); c_http := c_http + 1;
    end if;
    if jsonb_typeof(j->'failed') = 'number' and (j->>'failed')::numeric > 0 then
      perform srv_err_put('http', '200 failed', left(r.content, 200), (j->>'failed')::int); c_http := c_http + 1;
    end if;
    if jsonb_typeof(j->'results') = 'array' then
      for el in select * from jsonb_array_elements(j->'results') loop
        if jsonb_typeof(el) <> 'object' or not (el ? 'platform') then continue; end if;
        st := coalesce(nullif(el->>'status', '')::int, 0);
        if st = 200 then perform srv_err_put('pushok', coalesce(el->>'platform', '?'));
        else
          perform srv_err_put('push', coalesce(el->>'platform', '?') || ' ' || st || case when coalesce((el->>'dead')::boolean, false) then ' 기기없음' else '' end || ' ' || left(coalesce(el->>'err', ''), 50), el->>'err');
          c_push := c_push + 1;
        end if;
      end loop;
    end if;
  end loop;
  insert into srv_err_state (k, v) values ('net_id', mx::text) on conflict (k) do update set v = excluded.v;

  for r in select cj.jobname, d.return_message, d.end_time from cron.job_run_details d join cron.job cj using (jobid)
           where d.status = 'failed' and d.end_time > last_ts order by d.end_time limit 500 loop
    perform srv_err_put('cron', r.jobname, left(r.return_message, 200)); c_cron := c_cron + 1;
    if r.end_time > last_ts then last_ts := r.end_time; end if;
  end loop;
  insert into srv_err_state (k, v) values ('cron_ts', greatest(last_ts, now() - interval '1 minute')::text) on conflict (k) do update set v = excluded.v;

  delete from srv_errors where day < (now() at time zone 'Asia/Seoul')::date - 30;
  return jsonb_build_object('http', c_http, 'push', c_push, 'cron', c_cron);
end $$;
revoke all on function public.srv_err_collect() from public, anon, authenticated;
grant execute on function public.srv_err_collect() to service_role;

-- 콘솔: 서버 오류를 종류별로
create or replace function public.admin_srv_errors(p_days int default 7) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare d0 date := (now() at time zone 'Asia/Seoul')::date - greatest(0, least(coalesce(p_days, 7), 30) - 1); r jsonb;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  select jsonb_build_object(
    'from', d0,
    'list', coalesce((select jsonb_agg(x order by x.n desc) from (
        select src, key, max(msg) msg, sum(n)::int n, count(distinct day)::int days, min(first_at) first_at, max(last_at) last_at
        from srv_errors where day >= d0 and src <> 'pushok' group by src, key order by sum(n) desc limit 80) x), '[]'::jsonb),
    'push', coalesce((select jsonb_agg(x order by x.day desc) from (
        select day, coalesce(sum(n) filter (where src = 'pushok'), 0)::int ok,
               coalesce(sum(n) filter (where src = 'push' and key not like '%기기없음%'), 0)::int fail,
               coalesce(sum(n) filter (where src = 'push' and key like '%기기없음%'), 0)::int dead
        from srv_errors where day >= d0 and src in ('push', 'pushok') group by day) x), '[]'::jsonb)
  ) into r;
  return r;
end $$;
revoke all on function public.admin_srv_errors(int) from public, anon;
grant execute on function public.admin_srv_errors(int) to authenticated, service_role;

-- 아침 텔레그램 브리핑에 붙는 한 토막: 어제(한국 날짜)의 오류 요약
create or replace function public.err_brief_text() returns text
language plpgsql stable security definer set search_path to 'public' as $$
declare y date := (now() at time zone 'Asia/Seoul')::date - 1; t text;
        ak int; ap int; atop text; pq int; nc int; nh int; ok int; pf int; pd int; ctop text;
begin
  select count(distinct sig), count(distinct profile_id) into ak, ap from app_errors where day = y and not is_test and src <> 'perf';
  select count(distinct profile_id) into pq from app_errors where day = y and not is_test and src = 'perf';
  select left(msg, 70) into atop from (select msg, count(distinct profile_id) c from app_errors where day = y and not is_test and src <> 'perf' group by msg order by c desc, msg limit 1) z;
  select coalesce(sum(n) filter (where src = 'cron'), 0), coalesce(sum(n) filter (where src = 'http'), 0),
         coalesce(sum(n) filter (where src = 'pushok'), 0),
         coalesce(sum(n) filter (where src = 'push' and key not like '%기기없음%'), 0),
         coalesce(sum(n) filter (where src = 'push' and key like '%기기없음%'), 0)
    into nc, nh, ok, pf, pd from srv_errors where day = y;
  select string_agg(key, ', ') into ctop from (select key from srv_errors where day = y and src = 'cron' order by n desc limit 3) z;
  if ak = 0 and pq = 0 and nc = 0 and nh = 0 and pf = 0 then
    return '■ 어제 오류 기록: 없음' || case when ok + pd > 0 then ' (알림 ' || ok || '건 보냄)' else '' end;
  end if;
  t := '■ 어제 오류 기록';
  t := t || E'\n· 앱 화면: ' || case when ak = 0 then '없음' else ak || '가지 · ' || ap || '명' || coalesce(' — 가장 많은 것: ' || atop, '') end
         || case when pq > 0 then ' / 마을 화질 낮춤 ' || pq || '명' else '' end;
  t := t || E'\n· 서버: 예약 작업 실패 ' || nc || '건' || coalesce(' (' || ctop || ')', '') || ' · 요청 실패 ' || nh || '건';
  t := t || E'\n· 알림: 보냄 ' || ok || ' · 실패 ' || pf || ' · 없어진 기기 ' || pd;
  t := t || E'\n자세히: 콘솔 › 시스템 › 앱 오류';
  return t;
end $$;
revoke all on function public.err_brief_text() from public, anon, authenticated;
grant execute on function public.err_brief_text() to service_role;

-- 브리핑 연결: Edge jigi 는 schedule_today_text() 를 부른다 — 그 함수를 고치지 않고 이름을 옮긴 뒤 감싼다(함수 삭제 없음)
do $$ begin
  if not exists (select 1 from pg_proc where proname = 'schedule_today_core' and pronamespace = 'public'::regnamespace) then
    alter function public.schedule_today_text() rename to schedule_today_core;
  end if;
end $$;
create or replace function public.schedule_today_text() returns text
language plpgsql stable security definer set search_path to 'public' as $$
declare a text := ''; b text := '';
begin
  begin a := coalesce(public.schedule_today_core(), ''); exception when others then a := ''; end;
  begin b := coalesce(public.err_brief_text(), ''); exception when others then b := ''; end;
  return case when a <> '' and b <> '' then a || E'\n\n' || b else a || b end;
end $$;
revoke all on function public.schedule_today_text() from public, anon, authenticated;
grant execute on function public.schedule_today_text() to service_role;
revoke all on function public.schedule_today_core() from public, anon, authenticated;
grant execute on function public.schedule_today_core() to service_role;

select cron.unschedule('srv-err-collect') where exists (select 1 from cron.job where jobname = 'srv-err-collect');
select cron.schedule('srv-err-collect', '*/10 * * * *', $$select public.srv_err_collect()$$);

-- ============================================================
-- 242. 앱 아이콘의 숫자(2026-12-21 대표 "앱에 알림이 숫자로 떠야 하는데 계속 문제가 있다")
--   원인: 채팅 푸시에는 숫자가 실리지 않았고(활동 알림 푸시만 '안 읽은 활동 수'), 앱은 활동·친구 화면을 열 때 0 으로 지우기만 했다
--   고침: 숫자 = 안 읽은 활동 알림 + 안 읽은 대화방 수. 채팅 푸시에도 기기 주인별로 싣는다
--         앱(1.0.20~)은 읽은 뒤·앱을 내릴 때 Edge push-send 의 route 'badge' 로 숫자만 다시 맞춘다(아이폰 — 소리·글 없는 푸시)
-- ============================================================
create or replace function public._push_badge(p_uid uuid) returns integer
language sql stable security definer set search_path to 'public' as $$
  select (select count(*) from public.notifications n where n.recipient_id = p_uid and n.read_at is null)::int
       + (select count(*) from public.room_members rm join public.rooms r on r.id = rm.room_id
          where rm.profile_id = p_uid
            -- 지기와의 방·지기가 든 단체방(서포터즈 방 등)도 센다 — 그 방의 글도 채팅 알림으로 오므로(앱의 빨간 점은 지기 방을 뺌)
            and p_uid <> 'e120eb67-b254-4008-92d8-08c95c821e9e'::uuid
            and not (rm.left_at is not null and r.kind <> 'direct')
            and exists (select 1 from public.messages m where m.room_id = rm.room_id and m.sender_id <> rm.profile_id
                        and m.created_at > greatest(coalesce(rm.last_read_at, rm.joined_at), coalesce(rm.left_at, '-infinity'::timestamptz))))::int;
$$;
revoke all on function public._push_badge(uuid) from public, anon, authenticated;
grant execute on function public._push_badge(uuid) to service_role;

-- 숫자만 다시 맞추기: 그 회원의 아이폰 기기 주소와 지금 숫자(Edge push-send 가 service_role 로 부름 — 본인 것만)
create or replace function public.push_badge_payload(p_uid uuid) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('badge', public._push_badge(p_uid),
    'tokens', (select coalesce(jsonb_agg(jsonb_build_object('token', d.token, 'bundle', d.bundle, 'platform', d.platform)), '[]'::jsonb)
               from public.device_tokens d where d.profile_id = p_uid and d.disabled_at is null and d.platform = 'ios'));
$$;
revoke all on function public.push_badge_payload(uuid) from public, anon, authenticated;
grant execute on function public.push_badge_payload(uuid) to service_role;

-- 두 푸시 함수는 숫자 세는 줄만 바꾼다(나머지 본문은 그대로 — 그 자리 글을 찾아 바꾸고, 못 찾으면 멈춤)
do $do$
declare d text; n text;
begin
  select pg_get_functiondef('public.push_payload(uuid)'::regprocedure) into d;
  if position('_push_badge' in d) = 0 then
    n := replace(d, 'select count(*) into unread from public.notifications where recipient_id = n.recipient_id and read_at is null;', 'unread := public._push_badge(n.recipient_id);');
    if n = d then raise exception 'push_payload: 바꿀 줄을 못 찾음'; end if;
    execute n;
  end if;
  select pg_get_functiondef('public.push_chat_payload(bigint)'::regprocedure) into d;
  if position('_push_badge' in d) = 0 then
    n := replace(d, $s$jsonb_build_object('token', d.token, 'bundle', d.bundle, 'platform', d.platform)), '[]'::jsonb) into v_tokens$s$,
                    $s$jsonb_build_object('token', d.token, 'bundle', d.bundle, 'platform', d.platform, 'badge', public._push_badge(d.profile_id))), '[]'::jsonb) into v_tokens$s$);
    if n = d then raise exception 'push_chat_payload: 바꿀 줄을 못 찾음'; end if;
    execute n;
  end if;
end $do$;

-- 앱이 직접 숫자를 맞출 때 묻는 내 숫자(1.0.20~ 배지 부품 — Android 포함)
create or replace function public.my_badge() returns integer
language sql stable security definer set search_path to 'public' as $$ select public._push_badge(auth.uid()); $$;
revoke all on function public.my_badge() from public, anon;
grant execute on function public.my_badge() to authenticated, service_role;

-- ============================================================
-- 243. 산타 마을 런웨이 미션을 서버가 인정 (2026-12-21 대표 "추천대로 해줘")
--   그 전: 인증한 내 옷을 입고 걸어야만 앱이 미션으로 쳤다 → 옷이 된 인증 작품이 없는 회원(12-21 방문 70명 중 36명)은 완주가 불가능
--   이제: 무슨 옷이든 런웨이 표지 글('런웨이를 걸었어요…')을 커뮤니티에 올리면 서버가 런웨이 스탬프를 찍는다
--   깔린 앱은 마을 파일이 앱 안에 있어 고칠 수 없으므로 서버 기록에 얹는다 — 앱은 저장·불러오기 때 서버 것을 받아 간다
--   추가만 함(표 하나 · 함수 셋 · 트리거 하나 · 크론 하나), xmas_ev_get/put 은 같은 모양으로 다시 정의
-- ============================================================
create table if not exists public.xmas_ev_grant (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  mission    text not null,
  day        int  not null,
  post_id    uuid,
  created_at timestamptz not null default now(),
  primary key (profile_id, mission)
);
alter table public.xmas_ev_grant enable row level security;
revoke all on public.xmas_ev_grant from anon, authenticated;
grant all on public.xmas_ev_grant to service_role;

-- 기록(st)에 서버가 인정한 미션을 얹는다 — 이미 받은 미션이면 그대로
create or replace function public._xe_grant_merge(me uuid, s jsonb) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare g record; o jsonb := coalesce(s, '{}'::jsonb); d text; dj jsonb; stamps int; had boolean; today int := public._xe_day();
begin
  if today is null or jsonb_typeof(o) <> 'object' then return s; end if;
  for g in select mission, day from xmas_ev_grant where profile_id = me loop
    select exists(select 1 from jsonb_each(coalesce(o->'byDay', '{}'::jsonb)) e
                  where jsonb_typeof(e.value->'done') = 'array' and (e.value->'done') ? g.mission) into had;
    if had then continue; end if;
    stamps := coalesce((o->>'stamps')::int, 0);
    d := least(g.day, today)::text;
    dj := coalesce(o->'byDay'->d, '{}'::jsonb);
    dj := jsonb_set(dj, '{done}', (case when jsonb_typeof(dj->'done') = 'array' then dj->'done' else '[]'::jsonb end) || to_jsonb(g.mission));
    if stamps < 5 then
      dj := jsonb_set(dj, '{got}', to_jsonb(coalesce((dj->>'got')::int, 0) + 1));
      stamps := stamps + 1;
    elsif dj->'got' is null then dj := jsonb_set(dj, '{got}', '0'::jsonb);
    end if;
    o := jsonb_set(o, '{byDay}', coalesce(o->'byDay', '{}'::jsonb) || jsonb_build_object(d, dj));
    o := jsonb_set(o, '{stamps}', to_jsonb(stamps));
    o := jsonb_set(o, '{done}', (case when jsonb_typeof(o->'done') = 'object' then o->'done' else '{}'::jsonb end)
                                || jsonb_build_object(g.mission, coalesce((o->'done'->>g.mission)::int, 0) + 1));
    if stamps >= 5 and not coalesce((o->>'complete')::boolean, false) then   -- 서버가 찍은 것이 다섯 번째면 완주 처리도(앱의 complete 와 같게)
      o := jsonb_set(o, '{complete}', 'true'::jsonb);
      if not exists(select 1 from jsonb_array_elements(case when jsonb_typeof(o->'coupons') = 'array' then o->'coupons' else '[]'::jsonb end) c where c->>'k' = 'cushion') then
        o := jsonb_set(o, '{coupons}', (case when jsonb_typeof(o->'coupons') = 'array' then o->'coupons' else '[]'::jsonb end)
                                       || jsonb_build_array(jsonb_build_object('k', 'cushion', 'from', '완주 선물', 'day', today, 'used', false)));
      end if;
    end if;
  end loop;
  return o;
exception when others then return s;
end $$;
revoke all on function public._xe_grant_merge(uuid, jsonb) from public, anon, authenticated;
grant execute on function public._xe_grant_merge(uuid, jsonb) to service_role;

-- 서버에 있는 그 회원의 기록에 얹어 저장(바뀐 때만) — at 을 올려 앱이 받아 가게
create or replace function public._xe_grant_sync(me uuid) returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare r record; m jsonb; n int; nowms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
  if public._xe_day() is null or not exists(select 1 from xmas_ev_grant where profile_id = me) then return false; end if;
  perform public._xe_fresh(me);
  select * into r from xmas_ev where profile_id = me for update;
  m := public._xe_grant_merge(me, case when found then r.st else '{}'::jsonb end);
  if found and m = r.st then return false; end if;
  n := least(5, greatest(0, coalesce((m->>'stamps')::int, 0)));
  insert into xmas_ev(profile_id, st, at, stamps, complete_at, is_test)
  values (me, m, nowms, n, case when n >= 5 then now() end, coalesce((select is_test from profiles where id = me), false))
  on conflict (profile_id) do update set st = excluded.st, at = greatest(xmas_ev.at, excluded.at) + 1, stamps = excluded.stamps,
    complete_at = coalesce(xmas_ev.complete_at, excluded.complete_at), updated_at = now();
  return true;
end $$;
revoke all on function public._xe_grant_sync(uuid) from public, anon, authenticated;
grant execute on function public._xe_grant_sync(uuid) to service_role;

-- 런웨이 표지 글이 올라오면 인정 줄을 적는다(기록에 얹는 것은 앱의 다음 저장·불러오기 또는 아래 30분 크론)
create or replace function public.trg_xmas_runway_grant() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare d int := public._xe_day();
begin
  if d is null or d > 4 or new.parent_id is not null or new.author_id is null then return new; end if;
  if new.body is null or new.body not like '런웨이를 걸었어요%' then return new; end if;
  begin
    insert into xmas_ev_grant(profile_id, mission, day, post_id) values (new.author_id, 'runway', d, new.id) on conflict do nothing;
  exception when others then
    begin perform public.srv_err_put('db', 'xmas_runway_grant', sqlstate || ' ' || left(sqlerrm, 200)); exception when others then null; end;
  end;
  return new;
end $$;
revoke all on function public.trg_xmas_runway_grant() from public, anon, authenticated;
drop trigger if exists trg_xmas_runway_grant on public.posts;
create trigger trg_xmas_runway_grant after insert on public.posts for each row execute function public.trg_xmas_runway_grant();

-- 앱이 안 들어와도 서버 기록(추첨·콘솔 집계)이 맞도록: 10분 넘게 안 얹힌 인정 줄을 얹는다
create or replace function public.xmas_grant_sweep() returns int
language plpgsql security definer set search_path to 'public' as $$
declare g record; n int := 0;
begin
  if public._xe_day() is null then return 0; end if;
  for g in select distinct profile_id from xmas_ev_grant where created_at < now() - interval '10 minutes' loop
    if public._xe_grant_sync(g.profile_id) then n := n + 1; end if;
  end loop;
  return n;
end $$;
revoke all on function public.xmas_grant_sweep() from public, anon, authenticated;
grant execute on function public.xmas_grant_sweep() to service_role;

-- 불러오기: 인정된 미션을 얹은 뒤 돌려준다
create or replace function public.xmas_ev_get()
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare me uuid := auth.uid(); r record;
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  perform public._xe_fresh(me);
  begin perform public._xe_grant_sync(me); exception when others then null; end;
  select st, at into r from xmas_ev where profile_id = me;
  if not found then return jsonb_build_object('st', null, 'at', 0, 'day', public._xe_day()); end if;
  return jsonb_build_object('st', case when r.st = '{}'::jsonb then null else r.st end, 'at', r.at, 'day', public._xe_day());
end $function$;

-- 저장: 앱이 보낸 기록에 인정된 미션이 빠져 있으면 얹어서 저장하고, 얹은 기록을 돌려줘 앱이 받아 가게(why 'grant')
create or replace function public.xmas_ev_put(p_st jsonb, p_at bigint)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare me uuid := auth.uid(); r record; bad text; n int; k text; v jsonb; fd int[]; m jsonb; at2 bigint := p_at;
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  if not public._xw_can() then return jsonb_build_object('ok', false, 'why', 'closed'); end if;
  if p_st is null or pg_column_size(p_st) > 60000 then return jsonb_build_object('ok', false, 'why', 'size'); end if;
  perform public._xe_fresh(me);
  select * into r from xmas_ev where profile_id = me;
  if found and r.at > coalesce(p_at, 0) then return jsonb_build_object('ok', false, 'why', 'old', 'st', nullif(r.st, '{}'::jsonb), 'at', r.at); end if;
  bad := public._xe_bad(p_st);
  if bad is null and public._xe_day() is not null then
    select coalesce(array_agg(day::int), '{}') into fd from xmas_friend_made where (a = me or b = me) and day is not null;
    for k, v in select * from jsonb_each(coalesce(p_st->'byDay', '{}'::jsonb)) loop
      if jsonb_typeof(v->'done') = 'array' and (v->'done') ? 'friend' and not (k::int = any(fd)) then bad := 'friend'; exit; end if;
    end loop;
  end if;
  if bad is not null then return jsonb_build_object('ok', false, 'why', bad, 'st', case when found then nullif(r.st, '{}'::jsonb) end, 'at', coalesce(r.at, 0)); end if;
  m := p_st - 'wishes';
  begin m := public._xe_grant_merge(me, m); exception when others then m := p_st - 'wishes'; end;
  if m is distinct from (p_st - 'wishes') then at2 := coalesce(p_at, 0) + 1; end if;
  n := least(5, greatest(0, coalesce((m->>'stamps')::int, 0)));
  insert into xmas_ev(profile_id, st, at, stamps, complete_at, is_test)
  values (me, m, at2, n, case when n >= 5 then now() end, coalesce((select is_test from profiles where id = me), false))
  on conflict (profile_id) do update set st = excluded.st, at = excluded.at, stamps = excluded.stamps,
    complete_at = coalesce(xmas_ev.complete_at, excluded.complete_at), updated_at = now();
  if at2 <> p_at then return jsonb_build_object('ok', false, 'why', 'grant', 'st', m, 'at', at2); end if;
  return jsonb_build_object('ok', true);
end $function$;

select cron.unschedule('xmas-grant-sweep') where exists (select 1 from cron.job where jobname = 'xmas-grant-sweep');
select cron.schedule('xmas-grant-sweep', '*/30 * * * *', $$select public.xmas_grant_sweep()$$);

-- ============================================================
-- 244. 탁자 자리 기록이 남던 것(2026-12-22) — town_here.seat_seen
-- ============================================================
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

-- ============================================================
-- 245. 산타 마을 당첨자 발표 공지(2026-12-25 대표 확정 시안 xmas_result_notice_v1)
--   12-26 0시 추첨(xmas_draw_run)이 끝난 뒤 서버가 공지 글(news_posts 'seed:xmas-result' — 당첨자 닉네임만)을 만들고
--   시작 공지 카드 20261226-xmas-result 를 맨 앞에 켠다. 카드는 12-31 밤에 notice_expire 가 내림. 일정 줄 ref = notice:20261226-xmas-result
--   여러 번 불러도 한 번만(글이 있으면 다시 만들지 않음). 추첨 전에는 아무것도 하지 않는다.
-- ============================================================
create or replace function public.xmas_result_notice()
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare n int; body text; blk text := ''; r record;
        img constant text := 'https://app.knitup.co.kr/images/notice-xmas-result.jpg';
begin
  if not exists(select 1 from xmas_draw where kind = 'real') then return jsonb_build_object('ok', false, 'why', 'not_drawn'); end if;
  if not exists(select 1 from news_posts where src = 'seed:xmas-result') then
    select coalesce((pool->>'s5')::int, 0) into n from xmas_draw where kind = 'real';
    for r in select x.tier, x.o,
               (select string_agg(coalesce(nullif(p.nickname, ''), '이웃'), ' · ' order by w.ord) from xmas_draw_winners w join profiles p on p.id = w.profile_id where w.kind = 'real' and w.tier = x.tier) names,
               (select count(*) from xmas_draw_winners w where w.kind = 'real' and w.tier = x.tier) cnt
             from (values ('needle', 1), ('cushion', 2), ('voucher', 3)) x(tier, o) order by x.o loop
      if r.cnt > 0 then blk := blk || E'🎁 ' || public._xd_prize(r.tier) || ' · ' || r.cnt || E'명\n' || r.names || E'\n\n'; end if;
    end loop;
    body := E'메리 크리스마스! 🎄\n\n'
      || E'닷새 동안 산타 마을이 뜨개 이웃들로 북적였어요. 트리에 칭찬쪽지를 걸고, 런웨이를 걷고, 탁자에 둘러앉아 함께 뜨던 모습이 참 따뜻했습니다.\n\n'
      || '스탬프 다섯 개를 모두 모으신 ' || n || E'분 가운데, 산타가 선물의 주인공을 뽑았어요.\n\n'
      || blk
      || E'당첨되신 분들, 진심으로 축하드려요! 지기 채팅으로 안내를 보내 드렸으니 1월 4일까지 그 채팅에 답해 주세요.\n\n'
      || E'끝까지 완주하신 모든 분께는 레벨업 쿠션 1만원 할인 링크를 지기 채팅으로 보내 드렸어요.\n\n'
      || E'이번에 선물을 받지 못하신 분들도, 마을을 찾아 주신 한 분 한 분이 이번 크리스마스의 가장 큰 선물이었어요.\n\n'
      || E'함께해 주셔서 정말 고맙습니다.\n즐거운 성탄절 보내시고, 포근하고 따뜻한 연말 되시기를 knitup 팀 모두가 기원합니다. 🧶';
    insert into news_posts(kind, title, body, image_url, src, active, published_at)
      values ('notice', '산타 마을 당첨자 발표 🎄', body, img, 'seed:xmas-result', true, now());
  end if;
  update app_config set value = (select jsonb_agg(case when e->>'id' = '20261226-xmas-result' then e || '{"active":true}'::jsonb
                                                       when e->>'id' = '20261220-santa' then e || '{"active":false,"pin":false}'::jsonb else e end order by ord)
                                   from jsonb_array_elements(value) with ordinality t(e, ord))
   where key = 'home_notices_v2';
  begin perform cron.unschedule('xmas-result-notice'); exception when others then null; end;
  return jsonb_build_object('ok', true);
end $function$;
revoke all on function public.xmas_result_notice() from public, anon, authenticated;
grant execute on function public.xmas_result_notice() to service_role;

-- 카드를 꺼진 채로 맨 앞에 넣어 둔다(켜는 것은 위 함수)
update app_config set value = jsonb_build_array(jsonb_build_object(
    'id', '20261226-xmas-result', 'active', false, 'pin', true, 'kicker', '크리스마스 이벤트', 'title', '산타 마을 당첨자 발표 🎄',
    'body', E'마을을 따뜻하게 채워 주셔서 고맙습니다.\n선물의 주인공을 확인해 보세요.',
    'img', 'https://app.knitup.co.kr/images/notice-xmas-result.jpg',
    'btn2', '당첨자 보기', 'link2', jsonb_build_object('type', 'news', 'src', 'seed:xmas-result'),
    'until', '2026-12-31T23:59:00+09:00')) || value
 where key = 'home_notices_v2' and not exists(select 1 from jsonb_array_elements(value) e where e->>'id' = '20261226-xmas-result');

insert into ops_schedule(kind, title, note, d_start, d_end, at_time, start_auto, ref)
  select 'period', '산타 마을 당첨자 발표 공지 카드', '12-26 0시 추첨 직후 서버가 공지 글(seed:xmas-result — 당첨자 닉네임)과 카드를 켬(xmas_result_notice, schema 245) · 12-31 밤 12시에 자동으로 내림', date '2026-12-26', date '2026-12-31', time '00:05', true, 'notice:20261226-xmas-result'
  where not exists(select 1 from ops_schedule where ref = 'notice:20261226-xmas-result');

-- 추첨(0시) 뒤 00:02·00:05·00:15·00:35 에 시도 — 성공하면 스스로 지움
select cron.schedule('xmas-result-notice', '2,5,15,35 15 25 12 *', 'select public.xmas_result_notice()');

-- 246. 해외 실 사전 (2026-12-26 대표, 서버 마이그레이션 이름은 s245_world_yarns 그대로 — 245 는 다른 세션이 먼저 씀 — 원본 supabase/world_yarns.sql)
--   world_yarns(실 한 줄) · world_yarn_colors(색 한 줄): 한국 yarn_catalog 와 같은 칸(굵기 7단계 · 소재 한국어 이름 · 촉감 · 맞는 작품 · 시즌 · 색 17계열). RLS, 직접 권한 없음
--   넣기 world_yarn_put(열쇠, 'yarns'|'colors', 줄들) — 노트북 tools/yarn_world/db_put.py, 서버에는 해시만 jigi_config.world_yarn_key_hash
--   보기(관리자): admin_world_overview · admin_world_yarns · admin_world_yarn · admin_world_kr_search
--   호환 admin_world_match(p_key | p_catalog, p_country, p_limit, p_family, p_strict): 촉감 같음 + 맞는 작품 겹침이 필수(p_strict), 점수 = 소재 0.40 + 굵기 0.25 + 게이지 0.15 + 바늘 0.10 + 맞는 작품 0.10
--   회원 앱·지기 AI 와 잇지 않는다. 콘솔 › 실 데이터 › 해외 실(VIEWS.wyarns)

-- 247. 한국 실 사전 빈칸 채우기(2026-12-26) — 본문 supabase/yarn_fill.sql (서버 마이그레이션 s247_yarn_fill)
--   yarn_fill_log(넣은 칸마다 한 줄) · yarn_fill_list(p_key) · yarn_fill_put(p_key, p_rows) — 연결 열쇠는 해외 실과 같은 것, 빈칸에만 넣음
--   가게 상세 그림을 노트북에서 읽어(tools/yarn/fill_fetch.py → ocr_dir.ps1 → fill_parse.py) 출처에 적힌 값만 넣는다

-- 248. 해외 실 호환: 길이가 없는 한국 실도 기준 실로(2026-12-26) — 본문 supabase/world_match2.sql (s248_world_match_no_length)
--   _wy_mm(단위 없는 "5-6"도 mm 로) · _wy_hook_mm(코바늘 호 → mm) · admin_world_match(길이가 없으면 바늘·코바늘·굵기 단계로 좁힘, hdiff)
--   · admin_world_kr_search(길이가 없어도 바늘·굵기 단계가 있으면 고를 수 있음)

-- (238 은 12-20 에 서버에 적용됨 — 기록이 늦게 합쳐져 여기 적음. 마이그레이션 이름 s237_room_tg)
-- 238. 단체방을 대표 텔레그램과 잇기 (2026-12-20 대표 — "1기 서포터즈 채팅방을 내 텔레그램에 연동해줘. 거기서 계속 확인하고 답변을 줘야겠어")
--   이어 둔 방(tg_room_links)에 회원이 글을 올리면 곧바로 대표 텔레그램으로 온다(닉네임 + 글·사진 그대로 — 회원이 직접 올린 것이라 가리지 않음).
--   방마다 전용 텔레그램 그룹을 둔다(대표: 채팅방 하나를 그대로 옮겨 와 대화가 끊기지 않게) — 그 그룹에 대표 계정이 쓴 글·사진은 '뜨개동네 지기' 이름으로 그 방에 올라간다.
--   그룹이 아직 없으면 대표 1:1 텔레그램으로 오고, 대표가 그 텔레그램 글에 '답장'하면 그 글이 '뜨개동네 지기' 이름으로 그 방에 올라간다(AI 가 다듬지 않고 대표가 쓴 그대로 · by_ai=false).
--   보내기: 트리거가 줄에 넣고 Edge `jigi` 의 route 'room_tg' 를 바로 깨움 + 1분마다 크론이 남은 것을 다시 깨움.
--   지기 이름으로 올라간 글(대표 답장·관리자 페이지에서 보낸 글)은 텔레그램으로 다시 오지 않는다.
--   테스트 계정과 실제 회원은 한 방에 섞지 않는다(schema 220) — 이은 방은 실제 회원 방만.

create table if not exists public.tg_room_links (
  room_id uuid primary key references public.rooms(id) on delete cascade,
  label text not null,
  enabled boolean not null default true,
  tg_chat_id text,                              -- 그 방 전용 텔레그램 그룹(대표가 그룹에 '연결 <label>' 을 쓰면 채워짐). 비어 있으면 대표 1:1 대화로
  created_at timestamptz not null default now()
);
create table if not exists public.tg_room_out (
  msg_id bigint primary key references public.messages(id) on delete cascade,
  room_id uuid not null,
  created_at timestamptz not null default now(),
  tries int not null default 0,
  sent_at timestamptz,
  tg_message_id bigint
);
create index if not exists tg_room_out_unsent on public.tg_room_out(created_at) where sent_at is null;
create index if not exists tg_room_out_tg on public.tg_room_out(tg_message_id);
alter table public.tg_room_links enable row level security;
alter table public.tg_room_out enable row level security;
revoke all on public.tg_room_links, public.tg_room_out from anon, authenticated;
grant all on public.tg_room_links, public.tg_room_out to service_role;

create or replace function public._room_tg_poke() returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_secret text;
begin
  select value into v_secret from jigi_config where key = 'hook_secret';
  perform net.http_post(url := 'https://thfcrodfaitzrzlrxyir.supabase.co/functions/v1/jigi', body := '{"route":"room_tg"}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-jigi-secret', v_secret), timeout_milliseconds := 5000);
exception when others then null;
end $$;
revoke all on function public._room_tg_poke() from public, anon, authenticated;
grant execute on function public._room_tg_poke() to service_role;

create or replace function public.trg_room_tg() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if new.sender_id is distinct from 'e120eb67-b254-4008-92d8-08c95c821e9e'::uuid
     and exists (select 1 from tg_room_links l where l.room_id = new.room_id and l.enabled) then
    insert into tg_room_out(msg_id, room_id) values (new.id, new.room_id) on conflict do nothing;
    perform public._room_tg_poke();
  end if;
  return null;
exception when others then return null;   -- 텔레그램 쪽 문제로 회원의 글 올리기를 막지 않는다
end $$;
revoke all on function public.trg_room_tg() from public, anon, authenticated;
drop trigger if exists messages_room_tg on public.messages;
create trigger messages_room_tg after insert on public.messages for each row execute function public.trg_room_tg();

-- 1기 서포터즈 방(서포터즈-1기)을 잇는다
insert into public.tg_room_links(room_id, label) values ('27ade6b4-ab0e-4534-af96-1915d97d0441', '서포터즈-1기') on conflict (room_id) do update set enabled = true;

select cron.schedule('room-tg', '* * * * *', $$select public._room_tg_poke() where exists (select 1 from public.tg_room_out where sent_at is null and tries < 5)$$);

-- 249. 끝난 일이 콘솔에 '미해결'로 남지 않게 (2026-12-26 대표, s249_console_tidy)
-- ① 지기 문의가 답변·종료되면 '오늘' 화면의 같은 건도 닫는다
create or replace function public._tk_close_item() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  begin
    update mod_items set status='done', resolved_at=now(), resolved_by='admin', resolution=case new.status when 'answered' then '답변' else '해결' end
      where kind='support' and status='open' and target_id = new.id::text;
  exception when others then null; end;
  return new;
end $$;
revoke all on function public._tk_close_item() from public, anon, authenticated;
drop trigger if exists trg_tk_close_item on public.support_tickets;
create trigger trg_tk_close_item after update of status on public.support_tickets for each row
  when (new.status in ('answered','closed') and new.status is distinct from old.status) execute function public._tk_close_item();
-- ② 링크·전화번호가 없는 완성작품 인증 글은 광고 의심으로 올리지 않는다(욕설·신고·사기는 그대로)
create or replace function public._mod_skip_cert_spam() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare b text;
begin
  begin
    if new.kind='spam' and new.target_type='post' and new.status='open' then
      select p.body into b from posts p where p.id::text = new.target_id and p.work_id is not null and p.parent_id is null;
      if found and coalesce(b,'') !~* '(https?://|www\.|open\.kakao|01[016789][- ]?[0-9]{3,4}[- ]?[0-9]{4})' then return null; end if;
    end if;
  exception when others then null; end;
  return new;
end $$;
revoke all on function public._mod_skip_cert_spam() from public, anon, authenticated;
drop trigger if exists trg_mod_skip_cert_spam on public.mod_items;
create trigger trg_mod_skip_cert_spam before insert on public.mod_items for each row execute function public._mod_skip_cert_spam();
-- ③ 모임이 끝났거나 없어지면 '모임 공지 카드 승인' 할 일을 스스로 닫는다
create or replace function public.ops_draft_tidy() returns integer language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  update ops_schedule o set done_at=now(), note=concat_ws(' · ', nullif(o.note,''), '모임이 끝났거나 없어져 자동으로 닫음')
   where o.done_at is null and o.kind='todo' and o.ref like 'notice-draft:meetup-%'
     and not exists (select 1 from meetups m where 'notice-draft:meetup-'||m.id = o.ref and not coalesce(m.hidden,false)
                       and public._mt_next(m.starts_at, m.duration_min, m.repeat) + make_interval(mins => coalesce(m.duration_min,120)) > now());
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.ops_draft_tidy() from public, anon, authenticated;
grant execute on function public.ops_draft_tidy() to service_role;
select cron.schedule('ops-draft-tidy', '20 * * * *', 'select public.ops_draft_tidy()');

-- 250. 해외 실 호환: 한국 실의 글 게이지("16코 25단")도 계산에(2026-12-26) — 본문은 251 로 바뀜(supabase/world_match4.sql) (서버 마이그레이션 이름은 s249_world_match_text_gauge 그대로 — 249 는 다른 세션이 먼저 씀)

-- 251. 해외 실 호환: 코바늘 게이지를 대바늘 게이지로 쓰지 않는다(2026-12-26) — 글 게이지에서 '코바늘' 앞의 첫 '코' 숫자, 없으면 '대바늘' 뒤의 첫 '코' 숫자 · 본문 supabase/world_match4.sql (서버 마이그레이션 이름 s251_world_match_knit_gauge_only)

-- 252. 해외 실 시장 자료(2026-12-27 대표 — 대만부터): world_yarns 에 파는 곳·원산지·가격 숫자(100g 당)·브랜드 표기 통일·같은 실 묶음(grp) 칸 · admin_world_market(나라별 숫자) · 호환 찾기는 같은 실을 한 줄로 + 파는 곳 목록 — 본문 supabase/world_market.sql (서버 마이그레이션 이름 s252_world_market)

-- 253. 관리자 전용 Claude 연결(2026-12-28 대표: "라우럴 님의 클로드에서도 동일하게 관리")
--   라우럴 님 같은 담당자가 자기 Claude 에서 뜨개동네를 관리한다. Edge Function admin-mcp 가 받아 아래 함수들만 부른다(service_role 만 실행).
--   · 열쇠는 콘솔에서 본인이 만들고 한 번만 보임(서버에는 해시만) · 부르는 것은 콘솔과 같은 admin_* 함수 — 그 관리자의 이름으로 돌고 admin_logs 에 남음
--   · 조회(SQL)는 읽기만 하는 역할 mcp_reader 로 — 열쇠·토큰 표와 회원끼리의 채팅 본문은 볼 수 없음 · 바꾸는 일은 미리 보기 → 확인 번호 두 단계

create table if not exists public.admin_mcp_keys (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  key_hash text not null unique,
  label text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create table if not exists public.admin_mcp_pending (
  code text primary key,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  fn text not null, args jsonb not null,
  created_at timestamptz not null default now(),
  used_at timestamptz
);
create table if not exists public.admin_mcp_logs (
  id bigint generated always as identity primary key,
  profile_id uuid references public.profiles(id) on delete set null,
  tool text not null, target text, ok boolean not null default true, err text,
  created_at timestamptz not null default now()
);
create index if not exists admin_mcp_logs_at on public.admin_mcp_logs(created_at desc);
alter table public.admin_mcp_keys enable row level security;
alter table public.admin_mcp_pending enable row level security;
alter table public.admin_mcp_logs enable row level security;
revoke all on public.admin_mcp_keys, public.admin_mcp_pending, public.admin_mcp_logs from public, anon, authenticated;
grant all on public.admin_mcp_keys, public.admin_mcp_pending, public.admin_mcp_logs to service_role;

-- 콘솔: 내 열쇠 만들기(한 사람 하나 — 새로 만들면 앞의 것은 끊김) · 목록 · 끊기
create or replace function public.admin_mcp_key_new(p_label text default null)
returns text language plpgsql security definer set search_path to 'public', 'extensions' as $f$
declare k text; uid uuid := auth.uid();
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다' using errcode = '42501'; end if;
  if exists (select 1 from public.admins where profile_id = uid and mfa_email) then
    raise exception '메일 인증번호로 로그인하는 관리자는 아직 이 연결을 쓸 수 없어요' using errcode = 'P0001'; end if;
  update public.admin_mcp_keys set revoked_at = now() where profile_id = uid and revoked_at is null;
  k := 'knk_' || encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.admin_mcp_keys(profile_id, key_hash, label) values (uid, encode(extensions.digest(k, 'sha256'), 'hex'), left(nullif(btrim(coalesce(p_label,'')),''), 60));
  perform public.admin_log('mcp_key_new', 'admin', uid::text, null);
  return k;
end $f$;

create or replace function public.admin_mcp_key_list()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $f$
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'nick', p.nickname, 'mine', k.profile_id = auth.uid(), 'at', k.created_at, 'used', k.last_used_at,
      'n', (select count(*) from public.admin_mcp_logs l where l.profile_id = k.profile_id and l.created_at >= k.created_at)) order by k.id desc), '[]'::jsonb)
    from public.admin_mcp_keys k join public.profiles p on p.id = k.profile_id where k.revoked_at is null);
end $f$;

create or replace function public.admin_mcp_key_revoke(p_id bigint)
returns void language plpgsql security definer set search_path to 'public' as $f$
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다' using errcode = '42501'; end if;
  update public.admin_mcp_keys set revoked_at = now() where id = p_id and revoked_at is null;
  perform public.admin_log('mcp_key_revoke', 'admin', p_id::text, null);
end $f$;

-- 단체방 지우기(콘솔에는 없던 것 — 2026-12-28 대표가 방 하나를 지운 일과 같은 일). 모임·클래스 방은 안 됨
create or replace function public.admin_room_delete(p_room uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare r public.rooms; n int; m jsonb;
begin
  r := public._admin_group_ok(p_room);
  if exists (select 1 from public.meetups where room_id = p_room) or exists (select 1 from public.shop_posts where room_id = p_room) or exists (select 1 from public.tg_room_links where room_id = p_room) then
    raise exception '모임·클래스 방이나 텔레그램과 이은 방은 여기서 지울 수 없어요' using errcode = 'P0001'; end if;
  select count(*) into n from public.messages where room_id = p_room;
  select coalesce(jsonb_agg(p.nickname), '[]'::jsonb) into m from public.room_members rm join public.profiles p on p.id = rm.profile_id where rm.room_id = p_room and rm.left_at is null;
  delete from public.rooms where id = p_room;
  perform public.admin_log('room_delete', 'room', p_room::text, jsonb_build_object('title', r.title, 'messages', n, 'members', m));
  return jsonb_build_object('title', r.title, 'messages', n, 'members', m);
end $f$;

revoke all on function public.admin_mcp_key_new(text), public.admin_mcp_key_list(), public.admin_mcp_key_revoke(bigint), public.admin_room_delete(uuid) from public, anon;
grant execute on function public.admin_mcp_key_new(text), public.admin_mcp_key_list(), public.admin_mcp_key_revoke(bigint), public.admin_room_delete(uuid) to authenticated, service_role;

-- ---------- 아래는 Edge Function(service_role)만 부른다 ----------
create or replace function public._mcp_uid(p_key text)
returns uuid language sql stable security definer set search_path to 'public', 'extensions' as $f$
  select k.profile_id from public.admin_mcp_keys k
    join public.admins a on a.profile_id = k.profile_id and not a.mfa_email
    join public.profiles p on p.id = k.profile_id and p.deleted_at is null and p.suspended_at is null
   where k.revoked_at is null and k.key_hash = encode(extensions.digest(p_key, 'sha256'), 'hex')
$f$;

create or replace function public.mcp_who(p_key text)
returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare uid uuid := public._mcp_uid(p_key);
begin
  if uid is null then return null; end if;
  update public.admin_mcp_keys set last_used_at = now() where profile_id = uid and revoked_at is null;
  return (select jsonb_build_object('id', id, 'nick', nickname) from public.profiles where id = uid);
end $f$;

-- 관리자 함수의 종류: deny 여기서는 못 함 · read 보기 · write 바꾸기 · danger 되돌리기 어렵거나 여러 회원에게 닿음
create or replace function public._mcp_risk(p_fn text)
returns text language sql immutable set search_path to 'public' as $f$
  select case
    when p_fn !~ '^admin_[a-z_]+$' then 'deny'
    when p_fn ~ '^admin_mcp_' or p_fn in ('admin_set_admin','admin_pw_mark','admin_claim_invite','admin_invite_check','admin_log','admin_chat_scan_set','admin_jigi_tool') then 'deny'
    when p_fn in ('admin_app_errors','admin_auto_jobs','admin_bc_options','admin_broadcast_history','admin_broadcast_preview','admin_chat_flag_ctx','admin_chat_flags','admin_ddeuchin_list','admin_ddeuchin_rooms',
      'admin_dong_map','admin_dong_overview','admin_event_apps','admin_find_users','admin_friend_stats','admin_friend_wants','admin_knit_dates','admin_leave_reasons','admin_meetup_stats','admin_meetups',
      'admin_member_stats','admin_members','admin_news_list','admin_notice_stats','admin_orders','admin_partner_list','admin_pattern_sales','admin_progress','admin_progress_member','admin_report_detail',
      'admin_source_list','admin_source_makers','admin_srv_errors','admin_stash_search','admin_stats','admin_support_stats','admin_supporter_applies','admin_tags','admin_talk_list','admin_talk_member','admin_talk_room',
      'admin_work_queue','admin_world_kr_search','admin_world_market','admin_world_match','admin_world_overview','admin_world_yarn','admin_world_yarns','admin_xmas_draw','admin_xmas_ev_list','admin_xmas_ev_log',
      'admin_xmas_ev_stats','admin_yarn_color_summary','admin_yarn_demand','admin_yarn_detail_stats','admin_yarn_overview','admin_yarn_queue','admin_yarn_stats') then 'read'
    when p_fn ~ '(delete|suspend|broadcast|notify|merge|lottery|remove|bulk)' or p_fn in ('admin_xmas_draw_done','admin_member_edit','admin_meetup_edit','admin_chat_flag_resolve','admin_chat_room_open','admin_set_home_notice','admin_home_notices_toggle','admin_news_save','admin_set_author') then 'danger'
    else 'write' end
$f$;

create or replace function public.mcp_actions()
returns jsonb language sql stable security definer set search_path to 'public' as $f$
  select coalesce(jsonb_agg(jsonb_build_object('action', p.proname, 'args', pg_get_function_arguments(p.oid), 'kind', public._mcp_risk(p.proname)) order by p.proname, p.pronargs), '[]'::jsonb)
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.proname like 'admin\_%' and public._mcp_risk(p.proname) <> 'deny'
$f$;

-- 관리자 함수 하나를 그 관리자의 이름으로 부른다
create or replace function public._mcp_run(p_uid uuid, p_fn text, p_args jsonb)
returns jsonb language plpgsql security definer set search_path to 'public', 'extensions' as $f$
declare pr record; parts text[] := '{}'; i int; nm text; ty text; res jsonb; ks text[];
begin
  if public._mcp_risk(p_fn) = 'deny' then raise exception '이 연결에서는 할 수 없는 일이에요: %', p_fn using errcode = 'P0001'; end if;
  p_args := coalesce(p_args, '{}'::jsonb);
  if jsonb_typeof(p_args) <> 'object' then raise exception 'args 는 {"이름": 값} 모양이어야 해요' using errcode = 'P0001'; end if;
  select coalesce(array_agg(k), '{}') into ks from jsonb_object_keys(p_args) k;
  select p.oid, p.pronargs, p.pronargdefaults, p.proretset, p.prorettype, p.proargtypes::oid[] as at, p.proargnames as an into pr
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.proname = p_fn
     and ks <@ coalesce(p.proargnames[1:p.pronargs], '{}')
     and coalesce(p.proargnames[1:p.pronargs - p.pronargdefaults], '{}') <@ ks
   order by p.pronargs limit 1;
  if pr.oid is null then raise exception '이름이나 필요한 값이 맞지 않아요: %', p_fn using errcode = 'P0001'; end if;
  for i in 1..pr.pronargs loop
    nm := pr.an[i]; continue when not (nm = any(ks));
    ty := format_type(pr.at[i - 1 + array_lower(pr.at, 1)], null);
    parts := parts || case
      when ty in ('jsonb','json') then format('%I => ($1->%L)::%s', nm, nm, ty)
      when ty like '%[]' then format('%I => (case when jsonb_typeof($1->%L) = ''array'' then (select coalesce(array_agg(v), ''{}'') from jsonb_array_elements_text($1->%L) v)::%s end)', nm, nm, nm, ty)
      else format('%I => ($1->>%L)::%s', nm, nm, ty) end;
  end loop;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_uid::text, true);
  if not public.is_admin() then raise exception '관리자만 가능합니다' using errcode = '42501'; end if;
  if pr.prorettype = 'void'::regtype then
    execute format('select null::jsonb from (select public.%I(%s)) x', p_fn, array_to_string(parts, ', ')) into res using p_args;
    res := jsonb_build_object('ok', true);
  elsif pr.proretset then
    execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from public.%I(%s) t', p_fn, array_to_string(parts, ', ')) into res using p_args;
  else
    execute format('select to_jsonb(public.%I(%s))', p_fn, array_to_string(parts, ', ')) into res using p_args;
  end if;
  return coalesce(res, 'null'::jsonb);
end $f$;

create or replace function public.mcp_look(p_key text, p_fn text, p_args jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare uid uuid := public._mcp_uid(p_key); r jsonb;
begin
  if uid is null then raise exception 'NO_KEY' using errcode = '42501'; end if;
  if public._mcp_risk(p_fn) <> 'read' then raise exception '보는 일이 아니에요 — do_action 을 쓰세요: %', p_fn using errcode = 'P0001'; end if;
  r := public._mcp_run(uid, p_fn, p_args);
  insert into public.admin_mcp_logs(profile_id, tool, target) values (uid, 'look', p_fn);
  return r;
end $f$;

-- 바꾸는 일 1단계: 확인 번호(10분, 한 번만). 무엇을 하는지는 Edge 가 되돌려 보여 준다
create or replace function public.mcp_prepare(p_key text, p_fn text, p_args jsonb)
returns jsonb language plpgsql security definer set search_path to 'public', 'extensions' as $f$
declare uid uuid := public._mcp_uid(p_key); c text; k text := public._mcp_risk(p_fn);
begin
  if uid is null then raise exception 'NO_KEY' using errcode = '42501'; end if;
  if k not in ('write','danger') then raise exception '이 연결에서는 할 수 없는 일이에요: %', p_fn using errcode = 'P0001'; end if;
  if not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = p_fn) then raise exception '없는 이름이에요: %', p_fn using errcode = 'P0001'; end if;
  delete from public.admin_mcp_pending where created_at < now() - interval '1 day';
  c := upper(encode(extensions.gen_random_bytes(4), 'hex'));
  insert into public.admin_mcp_pending(code, profile_id, fn, args) values (c, uid, p_fn, coalesce(p_args, '{}'::jsonb));
  return jsonb_build_object('code', c, 'kind', k);
end $f$;

create or replace function public.mcp_do(p_key text, p_code text)
returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare uid uuid := public._mcp_uid(p_key); d public.admin_mcp_pending; r jsonb;
begin
  if uid is null then raise exception 'NO_KEY' using errcode = '42501'; end if;
  update public.admin_mcp_pending set used_at = now() where code = upper(btrim(p_code)) and profile_id = uid and used_at is null and created_at > now() - interval '10 minutes' returning * into d;
  if d.code is null then raise exception '확인 번호가 없거나 지났어요(10분) — 처음부터 다시 해 주세요' using errcode = 'P0001'; end if;
  r := public._mcp_run(uid, d.fn, d.args);
  insert into public.admin_mcp_logs(profile_id, tool, target) values (uid, 'do', d.fn);
  return jsonb_build_object('action', d.fn, 'result', r);
end $f$;

create or replace function public.mcp_log(p_key text, p_tool text, p_target text, p_err text)
returns void language sql security definer set search_path to 'public' as $f$
  insert into public.admin_mcp_logs(profile_id, tool, target, ok, err) values (public._mcp_uid(p_key), left(p_tool, 40), left(p_target, 600), p_err is null, left(p_err, 300))
$f$;

-- ---------- 읽기 전용 조회 ----------
do $d$ begin if not exists (select 1 from pg_roles where rolname = 'mcp_reader') then create role mcp_reader nologin bypassrls; end if; end $d$;
grant mcp_reader to postgres;
grant usage on schema public to mcp_reader;

-- 채팅: 지기가 든 방의 글만 본문까지, 나머지는 언제 누가 보냈는지만(회원끼리의 대화 본문은 이 연결로 보지 않는다)
create or replace view public.mcp_support_messages as
  select m.id, m.room_id, m.sender_id, m.body, m.photo_url, m.by_ai, m.created_at, m.card->>'type' as card_type
    from public.messages m where exists (select 1 from public.room_members rm where rm.room_id = m.room_id and rm.profile_id = 'e120eb67-b254-4008-92d8-08c95c821e9e');
create or replace view public.mcp_message_meta as
  select m.id, m.room_id, m.sender_id, m.by_ai, m.created_at, m.photo_url is not null as has_photo, m.card->>'type' as card_type from public.messages m;
revoke all on public.mcp_support_messages, public.mcp_message_meta from public, anon, authenticated;

do $d$ declare t text; begin
  for t in select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p','v') loop
    if t in ('messages','knit_says','chat_flags','jigi_config','jigi_chat','lab_keys','lab_docs','lab_patterns','device_tokens','mod_pending','cafe_invites','cafe_surveys','admin_invites','admin_pw_proofs',
             'admin_mcp_keys','admin_mcp_pending','api_rate','partner_invites','partner_invite_hits','pattern_contents','radar_sources','orders','event_shipping','shop_claims','meet_pay','chat_push_log','xmas_draw_winners',
             'geography_columns','geometry_columns','spatial_ref_sys')
       then execute format('revoke all on public.%I from mcp_reader', t);
    else execute format('grant select on public.%I to mcp_reader', t); end if;
  end loop;
end $d$;

create or replace function public.mcp_sql_run(p_sql text)
returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare r jsonb;
begin
  -- net 표에는 서버가 보낸 요청의 열쇠가 남을 수 있는데 누구나 읽게 되어 있어(권한을 뺄 수 없음) 이름으로 막는다. 글로 만든 SQL 을 돌리는 함수도 막아야 돌아가는 길이 없다
  if p_sql ~* '(http_request_queue|_http_response|u&"|_xml|xmltable|ts_stat|ts_rewrite|crosstab|dblink|pg_read|pg_ls|pg_stat|lo_get|lo_import|set_config|current_setting|\mprosrc\M|pg_get_functiondef)' then
    raise exception '이 조회는 할 수 없어요' using errcode = 'P0001'; end if;
  set transaction read only;
  execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from (select * from (%s) q limit 500) t', p_sql) into r;
  return r;
end $f$;
-- 회원 위치 칸은 빼고
do $d$ begin revoke select on public.profiles from mcp_reader;
  execute (select format('grant select (%s) on public.profiles to mcp_reader', string_agg(quote_ident(attname), ', ')) from pg_attribute where attrelid = 'public.profiles'::regclass and attnum > 0 and not attisdropped and attname <> 'location'); end $d$;
grant create on schema public to mcp_reader;
alter function public.mcp_sql_run(text) owner to mcp_reader;
revoke create on schema public from mcp_reader;

revoke all on function public._mcp_uid(text), public.mcp_who(text), public._mcp_risk(text), public.mcp_actions(), public._mcp_run(uuid, text, jsonb), public.mcp_look(text, text, jsonb),
  public.mcp_prepare(text, text, jsonb), public.mcp_do(text, text), public.mcp_log(text, text, text, text), public.mcp_sql_run(text) from public, anon, authenticated;
grant execute on function public.mcp_who(text), public.mcp_actions(), public.mcp_look(text, text, jsonb), public.mcp_prepare(text, text, jsonb), public.mcp_do(text, text),
  public.mcp_log(text, text, text, text), public.mcp_sql_run(text) to service_role;
revoke all on function public._mcp_run(uuid, text, jsonb), public._mcp_uid(text) from service_role;

-- 254. 콘솔 대화 목록 속도(4초 → 0.15초) · 예약 작업 시작 분 나누기 (2026-12-29 대표 "세 가지 모두 고쳐줘") — 본문 supabase/talk_fast.sql (서버 마이그레이션 이름 s254_talk_list_fast_cron_spread)

-- 254. 라우럴 님 연결에서 빠져 있던 일 채우기(2026-12-29 대표 "권한 다 주라고"·"권한을 제대로 주고 연결하라고")
--   · 시작 공지 카드 만들기·고치기·예약(admin_notice_save) · 지우기(admin_notice_delete) · 올린 그림 목록(admin_notice_images)
--   · 콘솔이 표에 바로 쓰던 일(일정·실 색·판매처 등) = admin_table_save · 오늘 화면의 처리(admin_jigi_tool)와 관리자 더하기·빼기도 연다
--   · 남긴 것: 채팅 자동 점검 켜기(대표가 따로 말할 때만), 연결 열쇠 만들기(콘솔에서 본인만)

-- 공지 그림: 공개 보관함 posts 의 notices/ 자리(깔린 앱이 이미 아는 주소라 새 앱 없이 보임). 홈페이지 images/ 로도 10분마다 복사됨(공지 글 그림용)
drop policy if exists storage_posts_notices_admin on storage.objects;
create policy storage_posts_notices_admin on storage.objects for all to authenticated
  using (bucket_id = 'posts' and (storage.foldername(name))[1] = 'notices' and public.is_admin())
  with check (bucket_id = 'posts' and (storage.foldername(name))[1] = 'notices' and public.is_admin());

create or replace function public.notice_image_queue()
returns jsonb language sql stable security definer set search_path to 'public' as $f$
  select coalesce(jsonb_agg(x.n), '[]'::jsonb) from (select split_part(o.name, '/', 2) n from storage.objects o
    where o.bucket_id = 'posts' and o.name ~ '^notices/up-[a-z0-9-]+\.jpg$' order by o.created_at desc limit 60) x
$f$;
revoke all on function public.notice_image_queue() from public;
grant execute on function public.notice_image_queue() to anon, authenticated, service_role;

create or replace function public.admin_notice_images()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $f$
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('uploaded_at', to_char(x.created_at at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI'), 'by', x.nick,
      'card_img', 'https://api.knitup.co.kr/storage/v1/object/public/posts/' || x.name, 'news_image_url', 'https://app.knitup.co.kr/images/' || split_part(x.name, '/', 2)) order by x.created_at desc), '[]'::jsonb)
    from (select o.name, o.created_at, (select nickname from public.profiles where id::text = o.owner_id) nick from storage.objects o
           where o.bucket_id = 'posts' and o.name ~ '^notices/up-' order by o.created_at desc limit 20) x);
end $f$;

create or replace function public._notice_ts(t text)
returns timestamptz language sql immutable set search_path to 'public' as $f$
  select case when nullif(btrim(t),'') is null then null when btrim(t) ~ '(Z|[+-][0-9]{2}:?[0-9]{2})$' then btrim(t)::timestamptz else btrim(t)::timestamp at time zone 'Asia/Seoul' end
$f$;

create or replace function public.admin_notice_save(p jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare v jsonb; o jsonb; n jsonb; v_id text := nullif(btrim(coalesce(p->>'id','')),''); l jsonb; ty text; ok boolean; s timestamptz; u timestamptz; act boolean; d date := (now() at time zone 'Asia/Seoul')::date; r public.ops_schedule; k text;
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다' using errcode = '42501'; end if;
  select value into v from public.app_config where key = 'home_notices_v2' for update;
  if v is null or jsonb_typeof(v) <> 'array' then v := '[]'::jsonb; end if;
  if v_id is not null then select e into o from jsonb_array_elements(v) e where e->>'id' = v_id limit 1; end if;
  if v_id is not null and o is null and v_id !~ '^[0-9]{8}-[a-z0-9-]{2,40}$' then raise exception 'id 는 20261231-thanks 같은 모양이어야 해요' using errcode = 'P0001'; end if;
  if v_id is null then v_id := to_char(now() at time zone 'Asia/Seoul', 'YYYYMMDD') || '-' || substr(md5(random()::text), 1, 6); end if;
  n := coalesce(o, jsonb_build_object('id', v_id, 'active', false, 'kicker', '', 'body', ''));
  foreach k in array array['kicker','title','body'] loop if p ? k then n := n || jsonb_build_object(k, btrim(coalesce(p->>k,''))); end if; end loop;
  if coalesce(n->>'title','') = '' then raise exception '제목을 적어 주세요' using errcode = 'P0001'; end if;
  if length(n->>'title') > 40 or length(n->>'body') > 160 or length(n->>'kicker') > 40 then raise exception '제목 40자 · 문구 160자(두 줄) · 작은 제목 40자까지예요' using errcode = 'P0001'; end if;
  if p ? 'img' then
    if nullif(btrim(coalesce(p->>'img','')),'') is null then n := n - 'img';
    elsif p->>'img' !~ '^https://(app\.knitup\.co\.kr/images/[A-Za-z0-9._-]+|api\.knitup\.co\.kr/storage/v1/object/public/(posts|shops)/[A-Za-z0-9._/-]+)\.(jpg|jpeg|webp|png)$' then
      raise exception '그림은 콘솔 › 공지·알림 보내기에서 올린 것이나 홈페이지 images 의 파일만 쓸 수 있어요' using errcode = 'P0001';
    else n := n || jsonb_build_object('img', p->>'img'); end if;
  end if;
  -- 버튼 하나: 공지 글(news)은 btn2·link2, 홈페이지 화면(web)은 btn3·link3 자리로 — 그 종류를 모르는 옛 앱에는 [확인했어요]만 보인다
  if p ? 'btn' or p ? 'link' then
    n := n - 'btn' - 'link' - 'btn2' - 'link2' - 'btn3' - 'link3'; l := p->'link'; ty := l->>'type';
    if nullif(btrim(coalesce(p->>'btn','')),'') is not null then
      if jsonb_typeof(l) is distinct from 'object' then raise exception '버튼을 누르면 이동할 곳(link)이 필요해요' using errcode = 'P0001'; end if;
      if ty in ('post','meetup','event','shop','pattern','news') and coalesce(l->>'id','') ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$' then
        execute format('select exists(select 1 from public.%I where id = $1)', case ty when 'post' then 'posts' when 'meetup' then 'meetups' when 'event' then 'events' when 'shop' then 'shops' when 'pattern' then 'patterns' else 'news_posts' end) into ok using (l->>'id')::uuid;
        l := jsonb_build_object('type', ty, 'id', l->>'id');
      elsif ty = 'news' and l->>'src' is not null then ok := exists(select 1 from public.news_posts where src = l->>'src'); l := jsonb_build_object('type','news','src', l->>'src');
      elsif ty = 'web' then ok := coalesce(l->>'url','') ~ '^https://app\.knitup\.co\.kr/[a-z0-9-]+\.html$'; l := jsonb_build_object('type','web','url', l->>'url');
      elsif ty = 'view' then ok := coalesce(l->>'view','') in ('map','comm','chats','my','skills','stash','cert','support'); l := jsonb_strip_nulls(jsonb_build_object('type','view','view', l->>'view', 'tab', l->>'tab'));
      else ok := false; end if;
      if not coalesce(ok, false) then raise exception '버튼이 갈 곳을 찾지 못했어요 — link 를 다시 봐 주세요' using errcode = 'P0001'; end if;
      k := case ty when 'news' then '2' when 'web' then '3' else '' end;
      n := n || jsonb_build_object('btn' || k, left(btrim(p->>'btn'), 20), 'link' || k, l);
    end if;
  end if;
  if p ? 'pin' then n := n || jsonb_build_object('pin', coalesce((p->>'pin')::boolean, false)); end if;
  if p ? 'strip' then n := n || jsonb_build_object('strip', coalesce((p->>'strip')::boolean, false)); end if;
  if p ? 'until' then u := public._notice_ts(p->>'until'); n := case when u is null then n - 'until' else n || jsonb_build_object('until', u) end; end if;
  if n ? 'until' then u := (n->>'until')::timestamptz; end if;
  if p ? 'start_at' then s := public._notice_ts(p->>'start_at'); n := n - 'on_at'; end if;
  act := case when p ? 'active' then coalesce((p->>'active')::boolean, false) else coalesce((n->>'active')::boolean, false) end;
  if s is not null and s > now() then n := n || jsonb_build_object('on_at', s); act := false; end if;
  if p ? 'active' and act then n := n - 'on_at'; end if;
  if s is not null and s <= now() then act := true; end if;
  if u is not null and (act or n ? 'on_at') and u <= greatest(now(), coalesce(s, now())) then raise exception '내리는 때가 올리는 때보다 빨라요' using errcode = 'P0001'; end if;
  n := (n || jsonb_build_object('active', act)) - 'expired_at';
  -- 일정 표의 막대도 같이(ref) — 켜지고 꺼질 때의 맞춤은 트리거가 이어서 한다
  if act or n ? 'on_at' then
    s := coalesce((n->>'on_at')::timestamptz, now());
    select * into r from public.ops_schedule where ref = 'notice:' || v_id order by id desc limit 1;
    if r.id is null then
      insert into public.ops_schedule(kind, title, note, d_start, d_end, open_end, at_time, start_auto, ref, created_by)
        values ('period', left((n->>'title') || ' 카드', 80), case when n ? 'on_at' then '예약한 시각에 서버가 켬' else '공지 화면에서 켬' end, (s at time zone 'Asia/Seoul')::date, (u at time zone 'Asia/Seoul')::date, u is null,
                case when n ? 'on_at' then (s at time zone 'Asia/Seoul')::time end, n ? 'on_at', 'notice:' || v_id, auth.uid());
    else update public.ops_schedule set title = left((n->>'title') || ' 카드', 80), d_start = case when n ? 'on_at' then (s at time zone 'Asia/Seoul')::date else least(coalesce(r.d_start, d), d) end, d_end = (u at time zone 'Asia/Seoul')::date, open_end = u is null where id = r.id; end if;
  end if;
  if o is null then v := jsonb_build_array(n) || v;
  else v := (select jsonb_agg(case when e->>'id' = v_id then n else e end order by i) from jsonb_array_elements(v) with ordinality t(e, i)); end if;
  insert into public.app_config(key, value) values ('home_notices_v2', v) on conflict (key) do update set value = excluded.value, updated_at = now();
  perform public.admin_log('notice_save', 'app_config', v_id, n);
  return n;
end $f$;

create or replace function public.admin_notice_delete(p_id text)
returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare v jsonb; o jsonb;
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다' using errcode = '42501'; end if;
  select value into v from public.app_config where key = 'home_notices_v2' for update;
  select e into o from jsonb_array_elements(v) e where e->>'id' = p_id limit 1;
  if o is null then raise exception '공지를 찾을 수 없어요' using errcode = 'P0001'; end if;
  update public.app_config set value = coalesce((select jsonb_agg(e order by i) from jsonb_array_elements(v) with ordinality t(e, i) where e->>'id' <> p_id), '[]'::jsonb), updated_at = now() where key = 'home_notices_v2';
  if o ? 'on_at' then delete from public.ops_schedule where ref = 'notice:' || p_id; end if;
  perform public.admin_log('notice_delete', 'app_config', p_id, o);
  return o;
end $f$;

-- 예약한 카드 켜기(5분마다)
create or replace function public.notice_due()
returns int language plpgsql security definer set search_path to 'public' as $f$
declare v jsonb; c int;
begin
  select value into v from public.app_config where key = 'home_notices_v2' for update;
  select count(*) into c from jsonb_array_elements(coalesce(v, '[]'::jsonb)) e where e ? 'on_at' and (e->>'on_at')::timestamptz <= now();
  if c = 0 then return 0; end if;
  update public.app_config set updated_at = now(), value = (select jsonb_agg(case when e ? 'on_at' and (e->>'on_at')::timestamptz <= now() then (e - 'on_at') || '{"active":true}'::jsonb else e end order by i)
    from jsonb_array_elements(v) with ordinality t(e, i)) where key = 'home_notices_v2';
  return c;
end $f$;
revoke all on function public.notice_due(), public._notice_ts(text) from public, anon, authenticated;
select cron.schedule('notice-due', '*/5 * * * *', 'select public.notice_due()');

-- 콘솔이 표에 바로 쓰던 일(정해진 표만, 고치기·지우기는 한 줄씩)
create or replace function public.admin_table_save(p_table text, p_op text, p_key jsonb default null, p_row jsonb default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare cols text; sets text; wh text; r jsonb; c int; t regclass;
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다' using errcode = '42501'; end if;
  if p_table not in ('ops_schedule','broadcast_segments','yarn_colors','yarn_sellers','yarn_brand_aliases','shop_products') then raise exception '이 표는 여기서 고칠 수 없어요: %', p_table using errcode = 'P0001'; end if;
  t := ('public.' || p_table)::regclass;
  if p_op in ('insert','update') then
    if jsonb_typeof(p_row) is distinct from 'object' or exists (select 1 from jsonb_object_keys(p_row) k where not exists (select 1 from pg_attribute where attrelid = t and attname = k and attnum > 0 and not attisdropped)) then raise exception '칸 이름이 맞지 않아요' using errcode = 'P0001'; end if;
    select string_agg(quote_ident(k), ', '), string_agg(format('%1$I = s.%1$I', k), ', ') into cols, sets from jsonb_object_keys(p_row) k;
  end if;
  if p_op in ('update','delete') then
    if jsonb_typeof(p_key) is distinct from 'object' then raise exception '어느 줄인지(p_key)가 필요해요' using errcode = 'P0001'; end if;
    select string_agg(format('to_jsonb(x)->>%L = $1->>%L', k, k), ' and ') into wh from jsonb_object_keys(p_key) k;
    if wh is null then raise exception '어느 줄인지(p_key)가 필요해요' using errcode = 'P0001'; end if;
    execute format('select count(*), jsonb_agg(to_jsonb(x))->0 from %s x where %s', t, wh) into c, r using p_key;
    if c <> 1 then raise exception '한 줄만 고칠 수 있어요(지금 %줄)', c using errcode = 'P0001'; end if;
  end if;
  if p_op = 'insert' then execute format('with i as (insert into %1$s as z (%2$s) select %2$s from jsonb_populate_record(null::%1$s, $1) returning to_jsonb(z) j) select j from i', t, cols) into r using p_row;
  elsif p_op = 'update' then execute format('with i as (update %1$s x set %2$s from jsonb_populate_record(null::%1$s, $2) s where %3$s returning to_jsonb(x) j) select j from i', t, sets, wh) into r using p_key, p_row;
  elsif p_op = 'delete' then execute format('delete from %s x where %s', t, wh) using p_key;
  else raise exception 'p_op 은 insert · update · delete 예요' using errcode = 'P0001'; end if;
  perform public.admin_log('table_' || p_op, p_table, coalesce(r->>'id', p_key::text), jsonb_build_object('key', p_key, 'row', p_row));
  return r;
end $f$;

revoke all on function public.admin_notice_images(), public.admin_notice_save(jsonb), public.admin_notice_delete(text), public.admin_table_save(text, text, jsonb, jsonb) from public, anon;
grant execute on function public.admin_notice_images(), public.admin_notice_save(jsonb), public.admin_notice_delete(text), public.admin_table_save(text, text, jsonb, jsonb) to authenticated, service_role;

comment on function public.admin_notice_save(jsonb) is '앱을 열면 뜨는 시작 공지 카드 만들기·고치기·예약. p = {id(고칠 때 또는 20261231-thanks 모양), kicker 작은 제목, title 40자, body 두 줄(\n), img(admin_notice_images 의 card_img), btn 버튼 글, link 갈 곳, start_at 켤 때(예 2026-12-31T09:00+09:00 — 미래면 예약), until 내릴 때, pin 맨 앞, strip 홈 공지 줄, active 바로 켜기}. 넣은 칸만 바뀜. link: {type:news,id} 공지 글 · {type:post|meetup|event|shop|pattern,id} · {type:view,view:comm|map|cert|support…} · {type:web,url:https://app.knitup.co.kr/○○.html}';
comment on function public.admin_notice_images() is '콘솔에서 올린 공지 그림 목록(최근 20장). card_img 는 카드에, news_image_url 은 공지 글에(올린 뒤 15분쯤 걸림)';
comment on function public.admin_news_save(jsonb) is '앱 안 공지·새 소식 글. p = {id(고칠 때), kind notice|update, title 60자, body 1000자, image_url(admin_notice_images 의 news_image_url), active, published_at(예 2026-12-31T09:00+09:00 — 그때부터 보임)}. 돌려주는 값이 글 id → 카드의 link {type:news,id}';
comment on function public.admin_set_home_notice(jsonb) is '아주 옛 앱용 고정 공지(그림 없음) — 쓰지 말 것. 카드는 admin_notice_save';
comment on function public.admin_home_notices_toggle(text, boolean) is '이미 있는 시작 공지 카드를 바로 켜고 끄기';
comment on function public.admin_table_save(text, text, jsonb, jsonb) is '정해진 표에 한 줄 넣기·고치기·지우기: ops_schedule(콘솔 일정) · broadcast_segments · yarn_colors · yarn_sellers · yarn_brand_aliases · shop_products. p_op insert|update|delete, p_key {id:…}, p_row {칸:값}';
comment on function public.admin_jigi_tool(text, jsonb) is '콘솔 오늘 화면(mod_items)의 처리. p_name: dismiss_item {item_id} 문제없음으로 닫기 · hide_temp/unhide {post_id} 글 숨김·풀기 · send_warning · restrict_posting · revert_action {action_id} 되돌리기 등';

-- 종류: 관리자 화면의 함수 가운데 admin_ 으로 시작하지 않는 것 몇 개도 연다
create or replace function public._mcp_risk(p_fn text)
returns text language sql immutable set search_path to 'public' as $f$
  select case
    when p_fn in ('shop_stats','supporter_stats','class_applicants','meetup_applicants') then 'read'
    when p_fn !~ '^admin_[a-z_]+$' then 'deny'
    when p_fn ~ '^admin_mcp_' or p_fn in ('admin_pw_mark','admin_claim_invite','admin_invite_check','admin_log','admin_chat_scan_set') then 'deny'
    when p_fn in ('admin_app_errors','admin_auto_jobs','admin_bc_options','admin_broadcast_history','admin_broadcast_preview','admin_chat_flag_ctx','admin_chat_flags','admin_ddeuchin_list','admin_ddeuchin_rooms',
      'admin_dong_map','admin_dong_overview','admin_event_apps','admin_find_users','admin_friend_stats','admin_friend_wants','admin_knit_dates','admin_leave_reasons','admin_meetup_stats','admin_meetups',
      'admin_member_stats','admin_members','admin_news_list','admin_notice_images','admin_notice_stats','admin_orders','admin_partner_list','admin_pattern_sales','admin_progress','admin_progress_member','admin_report_detail',
      'admin_source_list','admin_source_makers','admin_srv_errors','admin_stash_search','admin_stats','admin_support_stats','admin_supporter_applies','admin_tags','admin_talk_list','admin_talk_member','admin_talk_room',
      'admin_work_queue','admin_world_kr_search','admin_world_market','admin_world_match','admin_world_overview','admin_world_yarn','admin_world_yarns','admin_xmas_draw','admin_xmas_ev_list','admin_xmas_ev_log',
      'admin_xmas_ev_stats','admin_yarn_color_summary','admin_yarn_demand','admin_yarn_detail_stats','admin_yarn_overview','admin_yarn_queue','admin_yarn_stats') then 'read'
    when p_fn ~ '(delete|suspend|broadcast|notify|merge|lottery|remove|bulk)' or p_fn in ('admin_set_admin','admin_notice_save','admin_jigi_tool','admin_xmas_draw_done','admin_member_edit','admin_meetup_edit','admin_chat_flag_resolve','admin_chat_room_open','admin_set_home_notice','admin_home_notices_toggle','admin_news_save','admin_set_author') then 'danger'
    else 'write' end
$f$;
create or replace function public.mcp_actions()
returns jsonb language sql stable security definer set search_path to 'public' as $f$
  select coalesce(jsonb_agg(jsonb_build_object('action', p.proname, 'args', pg_get_function_arguments(p.oid), 'kind', public._mcp_risk(p.proname), 'about', obj_description(p.oid, 'pg_proc')) order by p.proname, p.pronargs), '[]'::jsonb)
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and public._mcp_risk(p.proname) <> 'deny'
$f$;
-- p jsonb 하나만 받는 기능은 어떤 칸을 받는지 본문을 봐야 안다(이 저장소에 공개된 것과 같은 내용)
create or replace function public.mcp_action_src(p_fn text)
returns text language sql stable security definer set search_path to 'public' as $f$
  select string_agg(p.prosrc, E'\n----\n') from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = p_fn and public._mcp_risk(p_fn) <> 'deny'
$f$;
revoke all on function public.mcp_action_src(text) from public, anon, authenticated;
grant execute on function public.mcp_action_src(text) to service_role;

-- 조회: 콘솔에서 관리자가 보는 신청서·주문·당첨 표도(조회 글은 admin_mcp_logs 에 남음)
grant select on public.shop_claims, public.orders, public.event_shipping, public.meet_pay, public.xmas_draw_winners to mcp_reader;

-- 255. 자동 모임 카드의 그림 주소를 images/meetup-<id>.jpg 로(2026-12-30) — meetup_cards_sync 의 주소와 home_notices_v2 에 있던 주소를 바꿈. 설명 supabase/meetup_cards_auto.sql

-- 256. 모임 카드 그림을 GitHub 예약 작업 대신 서버가 만든다(2026-12-30 대표) — Edge meetup-card
--   · GitHub 예약은 제때를 보장하지 않아 3~9시간에 한 번 돌았음. 새 카드의 img = 보관함 posts/meetup/<모임 id>.jpg
create or replace function public.meetup_card_todo()
returns jsonb language sql stable security definer set search_path to 'public' as $f$
  select coalesce(jsonb_agg(q), '[]'::jsonb) from jsonb_array_elements(public.meetup_card_queue()) q
   where q->>'lat' is not null
     and exists (select 1 from app_config c, jsonb_array_elements(c.value) e where c.key = 'home_notices_v2' and e->>'id' = 'meetup-' || (q->>'id') and e->>'img' like '%/public/posts/meetup/%')
     and not exists (select 1 from storage.objects o where o.bucket_id = 'posts' and o.name = 'meetup/' || (q->>'id') || '.jpg')
$f$;
create or replace function public.meetup_card_poke()
returns void language plpgsql security definer set search_path to 'public' as $f$
declare s text;
begin
  if public.meetup_card_todo() = '[]'::jsonb then return; end if;
  select value into s from jigi_config where key = 'hook_secret';
  perform net.http_post(url := 'https://thfcrodfaitzrzlrxyir.supabase.co/functions/v1/meetup-card', body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-jigi-secret', s), timeout_milliseconds := 30000);
end $f$;
revoke all on function public.meetup_card_todo(), public.meetup_card_poke() from public, anon, authenticated;
grant execute on function public.meetup_card_todo(), public.meetup_card_poke() to service_role;
do $d$ declare s text; t text;
begin
  s := pg_get_functiondef('public.meetup_cards_sync()'::regprocedure);
  t := replace(s, 'https://app.knitup.co.kr/images/meetup-', 'https://api.knitup.co.kr/storage/v1/object/public/posts/meetup/');
  t := replace(t, '그림은 자동으로 만들어짐(몇 시간 걸릴 수 있으니 그림이 보이면 켤 것)', '그림은 몇 분 안에 자동으로 만들어짐');
  if t = s then raise exception 'no change'; end if;
  execute t;
end $d$;
select cron.schedule('meetup-card-img', '4-59/5 * * * *', 'select public.meetup_card_poke()');


-- ===== 257. 예약한 공지 카드가 켜질 때 pin 카드는 목록 맨 앞으로 (2026-12-30) =====
-- 예약한 공지 카드가 켜질 때 pin 카드는 목록 맨 앞으로 (2026-12-30, schema 257)
-- 까닭: 꺼진 채 기다리는 카드는 meetup_cards_sync 가 켜진 카드 뒤로 보내, 켜진 뒤 다른 pin 카드보다 뒤에 보였음(12-30 감사 카드)
create or replace function public.notice_due() returns integer language plpgsql security definer set search_path = public as $f$
declare v jsonb; c int;
begin
  select value into v from public.app_config where key = 'home_notices_v2' for update;
  select count(*) into c from jsonb_array_elements(coalesce(v, '[]'::jsonb)) e where e ? 'on_at' and (e->>'on_at')::timestamptz <= now();
  if c = 0 then return 0; end if;
  update public.app_config set updated_at = now(), value = (select jsonb_agg(case when due then (e - 'on_at') || '{"active":true}'::jsonb else e end
      order by (due and coalesce((e->>'pin')::boolean, false)) desc, i)
    from (select e, i, (e ? 'on_at' and (e->>'on_at')::timestamptz <= now()) due from jsonb_array_elements(v) with ordinality t(e, i)) q) where key = 'home_notices_v2';
  return c;
end $f$;

-- 258. 이름 모르는 실(2026-12-30 대표 확정 시안 yarn_noname_v1) — supabase/yarn_noname.sql 그대로
-- schema 258 (2026-12-30 대표 확정 시안 yarn_noname_v1): 이름 모르는 실
-- 볼밴드 없이 실만 찍은 실함도 인증에서 고를 수 있게 — 앱은 이름 자리에 '이름 모르는 실'을 넣어 보낸다.
-- ① 그 이름은 실 기록·사전 후보로 남기지 않음 ② 콘솔 '정리할 것'에 이름도 규격도 없는 줄은 넣지 않음 ③ 뜨친 추천의 '같은 실' 이유에서 뺌
do $d$ declare s text; t text;
begin
  s := pg_get_functiondef('public.yarn_log_entry(uuid,jsonb,jsonb,text,text[],text,smallint)'::regprocedure);
  t := replace(s, 'if k is null then return null; end if;', 'if k is null or k = ''이름모르는실'' then return null; end if;');
  if t = s then raise exception 'yarn_log_entry no change'; end if; execute t;

  s := pg_get_functiondef('public.admin_yarn_queue()'::regprocedure);
  t := replace(s, 'from public.yarn_stash s where s.catalog_id is null
', 'from public.yarn_stash s where s.catalog_id is null
      and (s.raw_name is not null or s.read_status = ''pending'' or coalesce(s.read_json->>''brand'', s.read_json->>''product'', s.read_json->>''ball_g'', s.read_json->>''ball_m'') is not null)
');
  if t = s then raise exception 'admin_yarn_queue no change'; end if; execute t;

  s := pg_get_functiondef('public._friend_rec_score(uuid,uuid)'::regprocedure);
  t := replace(s, 'coalesce(btrim(y->>''name''),'''') <> ''''', 'coalesce(btrim(y->>''name''),'''') not in ('''', ''이름 모르는 실'')');
  if t = s then raise exception 'friend_rec no change'; end if; execute t;
end $d$;

-- 259. 격주 모임 카드 문구 '격주로 열려요'(2026-12-30 대표) — supabase/mt_card_biweekly.sql 그대로
do $$ declare d text := pg_get_functiondef('public._mt_card'::regproc); a text := $q$('매' || case m.repeat when 'weekly' then '주' when 'biweekly' then '격주' when 'monthly' then '달' else '번' end || ' 열려요')$q$; b text := $q$(case m.repeat when 'weekly' then '매주' when 'biweekly' then '격주로' when 'monthly' then '매달' else '매번' end || ' 열려요')$q$;
begin
  if position(a in d) = 0 then raise exception '_mt_card 의 바꿀 줄을 찾지 못함'; end if;
  execute replace(d, a, b);
end $$;

-- 260. 뜨개 일기: 이미 올린 인증과 잇기 · 잇기 풀기 · 일기 지우기 (2026-12-30 대표 확정 시안 diary_link_v1, 1기 서포터즈 후기)
--   knit_log_finish: 다른 일기와 이미 이어진 작품은 거절(한 작품 = 한 일기) — 그 밖은 그대로
--   knit_log_unlink(일기): 인증은 그대로 두고 잇기만 푼다
--   knit_log_delete(일기): 일기만 지운다. 글·사진·댓글은 남고 posts.log_id 만 빈다(on delete set null)
create or replace function public.knit_log_finish(p_log uuid, p_post uuid) returns void
language plpgsql security definer set search_path to 'public' as $function$
declare me uuid := auth.uid(); wid uuid;
begin
  if me is null then raise exception '로그인이 필요해요' using errcode = '42501'; end if;
  select work_id into wid from public.posts where id = p_post and author_id = me and work_id is not null;
  if wid is null then raise exception '내 완성작품 인증이 아니에요' using errcode = '42501'; end if;
  if exists (select 1 from public.knit_logs where work_id = wid and id <> p_log) then raise exception '다른 일기와 이미 이어진 작품이에요'; end if;
  update public.knit_logs set work_id = wid where id = p_log and profile_id = me and work_id is null;
  if not found then raise exception '내 뜨개 일기가 아니에요' using errcode = '42501'; end if;
end $function$;

create or replace function public.knit_log_unlink(p_log uuid) returns void
language plpgsql security definer set search_path to 'public' as $function$
declare me uuid := auth.uid();
begin
  if me is null then raise exception '로그인이 필요해요' using errcode = '42501'; end if;
  update public.knit_logs set work_id = null where id = p_log and profile_id = me;
  if not found then raise exception '내 뜨개 일기가 아니에요' using errcode = '42501'; end if;
end $function$;

create or replace function public.knit_log_delete(p_log uuid) returns void
language plpgsql security definer set search_path to 'public' as $function$
declare me uuid := auth.uid(); t text;
begin
  if me is null then raise exception '로그인이 필요해요' using errcode = '42501'; end if;
  delete from public.knit_logs where id = p_log and profile_id = me returning title into t;
  if not found then raise exception '내 뜨개 일기가 아니에요' using errcode = '42501'; end if;
  update public.profiles set now_making = null where id = me and now_making = left(t, 40);   -- 일기를 시작할 때 적힌 '뜨는 중'도 함께 비운다
end $function$;

revoke all on function public.knit_log_unlink(uuid), public.knit_log_delete(uuid) from public, anon;
grant execute on function public.knit_log_unlink(uuid), public.knit_log_delete(uuid) to authenticated, service_role;


-- 261. 홈 탭 빠르게 (2027-01-02 10:51 적용, 되돌리기 supabase/feed_fast_rollback.sql)
-- schema 261 (2026-12-31) 홈 탭 빠르게 — 대표 '올려줘' 뒤에만 적용. 되돌리기: feed_fast_rollback.sql
--  ① posts_select: '보여도 되는 회원 전체(3,265명)'를 글을 읽을 때마다 훑던 것을 '가려야 할 회원 명단'을 한 번만 만들어 빼는 방식으로.
--     규칙은 그대로다: 숨긴 글은 글쓴이만 · 차단은 양쪽 · 정지 회원의 글은 (본인에게도) 안 보임 · 시험용 계정의 글은 시험용 계정끼리만.
--     관리자는 지금처럼 따로 있는 posts_admin_select 가 모두 보여 준다(건드리지 않음).
--  ② feed_ranked: 점수는 보이는 원글 가운데 가장 새로운 500개만 계산하고, 그 뒤는 새 글 순서로 이어 준다.
--     N번째(500 뒤) 자리 = N번째로 새로운 글이라 '더 보기'로 끝까지 내려도 빠지거나 겹치지 않는다. 받는 값·돌려주는 칸은 그대로(깔린 앱 그대로 동작).
set local lock_timeout = '3s';

-- 명단은 누가 나를 차단했는지·정지 회원을 담으므로 앱이 부를 수 있는 public 에 두지 않는다
create schema if not exists app_private;
revoke all on schema app_private from public, anon;
grant usage on schema app_private to authenticated, service_role;

create index if not exists profiles_hide_idx on public.profiles (id) where (suspended_at is not null or is_test);

create or replace function app_private.hidden_author_ids()
returns uuid[] language sql stable security definer set search_path to '' as $$
  select coalesce(array_agg(z.id), '{}'::uuid[]) from (
    select p.id from public.profiles p
     where (p.suspended_at is not null or p.is_test)
       and (p.suspended_at is not null or not public.is_test_user((select auth.uid())))
    union
    select f.addressee_id from public.friendships f where f.requester_id = (select auth.uid()) and f.status = 'blocked'
    union
    select f.requester_id from public.friendships f where f.addressee_id = (select auth.uid()) and f.status = 'blocked'
  ) z
$$;
revoke all on function app_private.hidden_author_ids() from public, anon;
grant execute on function app_private.hidden_author_ids() to authenticated, service_role;

alter policy "posts_select" on public.posts using (
  ((not hidden) or (author_id = (select auth.uid())))
  and author_id <> all ((select app_private.hidden_author_ids())::uuid[])
);

create or replace function public.feed_ranked(p_limit integer default 30, p_offset integer default 0)
 returns table(id uuid, author_id uuid, body text, photos text[], dong_code text, reply_count integer, like_count integer, created_at timestamp with time zone, author jsonb, score double precision, meetup_id uuid)
 language sql
 stable
 set search_path to 'public', 'extensions'
as $function$
  with me as (
    select p.id, p.dong_code, p.location, p.craft, p.level_crochet, p.level_knit
    from public.profiles p where p.id = (select auth.uid())
  ),
  friends as (
    select case when f.requester_id = (select auth.uid()) then f.addressee_id else f.requester_id end as fid
    from public.friendships f
    where f.status = 'accepted' and (f.requester_id = (select auth.uid()) or f.addressee_id = (select auth.uid()))
  ),
  recent as materialized (   -- 점수를 매기는 글: 보이는 원글 중 가장 새로운 500개
    select po.id, po.author_id, po.body, po.dong_code, po.reply_count, po.like_count, po.created_at, po.meetup_id
    from public.posts po
    where po.parent_id is null and coalesce(p_offset, 0) < 500
    order by po.created_at desc, po.id desc
    limit 500
  ),
  authors as materialized (   -- 글쓴이마다 한 번만: 거리·뜨친·단계·종목
    select a.id,  
      case when a.location is null or me.location is null then 1.0
           when st_dwithin(a.location, me.location, 3000) then 1.5
           when st_dwithin(a.location, me.location, 10000) then 1.0
           else 0.5 end as near,
      case when exists (select 1 from friends f where f.fid = a.id) then 1.5 else 1.0 end
      * case when (me.level_crochet > 0 and a.level_crochet > 0 and abs(me.level_crochet - a.level_crochet) <= 1)
              or (me.level_knit > 0 and a.level_knit > 0 and abs(me.level_knit - a.level_knit) <= 1) then 1.2 else 1.0 end
      * case when me.craft is not null and a.craft is not null
              and (me.craft = a.craft or me.craft = 'both' or a.craft = 'both') then 1.1 else 1.0 end as rel
    from (select distinct r.author_id from recent r) d
    join public.profiles a on a.id = d.author_id
    left join me on true
  ),
  scored as (
    select r.id, r.author_id, r.created_at,
      (1 + r.like_count + 2 * r.reply_count)::double precision
      * case when r.dong_code is not null and r.dong_code = (select m.dong_code from me m) then 2.0 else a.near end
      * a.rel
      * case when r.body ~ '(\?|막히|어떻게|도와|질문|팁|방법|알려)' then 1.3 else 1.0 end
      * case when r.meetup_id is not null then 1.4 else 1.0 end     -- 모임 글 부스트
      / power(extract(epoch from (now() - r.created_at)) / 3600.0 + 2, 1.3) as base
    from recent r join authors a on a.id = r.author_id
  ),
  ranked as (
    select s.id, s.created_at, s.base, row_number() over (partition by s.author_id order by s.base desc, s.id) as rn from scored s
  ),
  page as (
    (select 0 as part, k.id, case when k.rn > 2 then k.base * 0.3 else k.base end as score, k.created_at
       from ranked k
      order by 3 desc, k.created_at desc, k.id desc
      limit p_limit offset p_offset)
    union all
    (select 1, po.id, 0::double precision, po.created_at    -- 500개 뒤: 새 글 순서로 이어서
       from public.posts po
      where po.parent_id is null and coalesce(p_offset, 0) + coalesce(p_limit, 30) > 500
      order by po.created_at desc, po.id desc
      limit greatest(0, coalesce(p_offset, 0) + coalesce(p_limit, 30) - greatest(coalesce(p_offset, 0), 500))
      offset greatest(coalesce(p_offset, 0), 500))
  )
  select po.id, po.author_id, po.body, po.photos, po.dong_code, po.reply_count, po.like_count, po.created_at,
         jsonb_build_object('id', a.id, 'nickname', a.nickname, 'avatar_url', a.avatar_url, 'dong_name', a.dong_name,
                            'craft', a.craft, 'level_crochet', a.level_crochet, 'level_knit', a.level_knit) as author,
         g.score, po.meetup_id
  from page g
  join public.posts po on po.id = g.id
  join public.profiles a on a.id = po.author_id
  order by g.part, g.score desc, g.created_at desc, g.id desc;
$function$;



-- 263. 알림 나눠 보내기 (2027-01-02 11:01 적용, 되돌리기 supabase/push_spread_rollback.sql)
-- schema 263 (2027-01-02) 알림 나눠 보내기 — 되돌리기: push_spread_rollback.sql. 앱은 그대로(서버만)
--  ① 토요일 10시 추천 뜨친: 받을 분 명단을 10시에 한 번 정하고, 1분에 100명씩(약 20분) 만들어 보낸다. 받는 분·문구·횟수는 그대로.
--     한 묶음이 실패하면 그 묶음만 되돌아가 다음 분에 다시 하고, 한 분에게서 오류가 나면 그분만 건너뛰고 오류 기록에 남긴다.
--  ② 한 번에 아주 많이 들어간 알림(전체 공지 등): 활동 목록에는 바로 쌓고, 휴대폰으로 보내는 것만 처음 200건은 바로·나머지는 1분에 200건씩.
--     뜨친 신청·댓글처럼 하나씩 생기는 알림과 채팅은 이 길을 지나지 않아 늦어지지 않는다.
-- 적용 시각 주의: 토요일 10~11시(한국) 사이에는 적용하지 말 것(그날 명단을 새로 만들어 돌기 시작함)
set local lock_timeout = '3s';

create table if not exists public.friend_rec_queue (
  day date not null, profile_id uuid not null references public.profiles(id) on delete cascade, seq int not null,
  done_at timestamptz, err text, primary key (day, profile_id));
create index if not exists friend_rec_queue_wait on public.friend_rec_queue (day, seq) where done_at is null;
create table if not exists public.push_queue (
  id bigint generated always as identity primary key, notification_id uuid not null unique references public.notifications(id) on delete cascade, queued_at timestamptz not null default now());
alter table public.friend_rec_queue enable row level security;
alter table public.push_queue enable row level security;
revoke all on public.friend_rec_queue, public.push_queue from public, anon, authenticated;
grant all on public.friend_rec_queue, public.push_queue to service_role;

create or replace function public.friend_rec_weekly()
 returns integer language plpgsql security definer set search_path to 'public', 'extensions'
as $function$
declare u record; r public.friend_recs; nick text; why text; n int := 0; d date := (now() at time zone 'Asia/Seoul')::date; h int := extract(hour from now() at time zone 'Asia/Seoul'); pre text; head text := '오늘의 추천 뜨친: ';
  batch constant int := 100;
begin
  if h < 8 or h >= 21 then return 0; end if;   -- 밤에는 보내지 않는다
  if not pg_try_advisory_xact_lock(hashtext('friend_rec_weekly')) then return 0; end if;   -- 앞 묶음이 아직 돌고 있으면 쉰다
  if not exists (select 1 from public.friend_rec_queue where day = d) then   -- 오늘 처음: 받을 분 명단(조건·순서는 예전과 같음)
    delete from public.friend_rec_queue where day < d - 30;
    insert into public.friend_rec_queue(day, profile_id, seq)
    select d, q.id, row_number() over (order by q.last_seen_at desc, q.id) from (
      select p.id, p.last_seen_at from public.profiles p
       where p.onboarded_at is not null and p.deleted_at is null and p.suspended_at is null and not p.rec_off
         and p.last_seen_at > now() - interval '30 days'
         and not exists (select 1 from public.friendships f where f.requester_id = p.id and f.created_at > now() - interval '7 days')
       order by p.last_seen_at desc limit 2000) q;
  end if;
  -- 한때만 붙이는 앞말(schema 171): 기한 안일 때만
  select nullif(btrim(value->>'text'), '') into pre from public.app_config where key = 'friend_rec_prefix' and (value->>'until')::timestamptz > now();
  if pre is not null then head := left(pre, 40) || ' 오늘의 추천: '; end if;
  for u in
    select q.profile_id as id from public.friend_rec_queue q where q.day = d and q.done_at is null order by q.seq limit batch
  loop
    begin
      update public.friend_rec_queue set done_at = now() where day = d and profile_id = u.id;
      -- 기다리는 사이 추천을 껐거나 탈퇴·정지된 분은 뺀다
      continue when not exists (select 1 from public.profiles p where p.id = u.id and p.deleted_at is null and p.suspended_at is null and not p.rec_off);
      perform public._friend_rec_make(u.id, d);
      r := null; select * into r from public.friend_recs where profile_id = u.id and day = d;
      continue when r.id is null or r.rec_id is null or r.pushed_at is not null;
      continue when exists (select 1 from public.friendships f where (f.requester_id = u.id and f.addressee_id = r.rec_id) or (f.requester_id = r.rec_id and f.addressee_id = u.id));
      nick := null; select coalesce(nullif(btrim(nickname), ''), '이웃') into nick from public.profiles where id = r.rec_id and deleted_at is null and suspended_at is null;
      continue when nick is null;
      why := null; select x->>'t' into why from jsonb_array_elements(r.reasons) x limit 1;
      insert into public.notifications(recipient_id, actor_id, kind, snippet, link)
        values (u.id, r.rec_id, 'remind', left(head || nick || ' 님 · ' || coalesce(r.near, '가까운 이웃') || coalesce(' · ' || why, ''), 120),
                jsonb_build_object('type', 'profile', 'id', r.rec_id));
      update public.friend_recs set pushed_at = now() where id = r.id;
      n := n + 1;
    exception when others then   -- 한 분의 오류로 묶음 전체가 멈추지 않게. 조용히 넘기지 않고 적어 둔다
      update public.friend_rec_queue set done_at = now(), err = left(sqlerrm, 200) where day = d and profile_id = u.id;
      perform public.srv_err_put('cron', 'friend-rec-weekly 한 분 건너뜀', left(sqlerrm, 200));
    end;
  end loop;
  return n;
end $function$;

-- 알림 한 건을 휴대폰으로 보내 달라고 부르는 곳(트리거와 나눠 보내기가 함께 씀)
create or replace function public._push_post(p_id uuid)
 returns void language plpgsql security definer set search_path to 'public'
as $function$
declare v_secret text;
begin
  select value into v_secret from public.jigi_config where key = 'hook_secret';
  perform net.http_post(url := 'https://thfcrodfaitzrzlrxyir.supabase.co/functions/v1/push-send',
    body := jsonb_build_object('notification_id', p_id), headers := jsonb_build_object('Content-Type','application/json','x-jigi-secret', v_secret), timeout_milliseconds := 8000);
end $function$;

create or replace function public.push_on_notification()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
declare c int;
begin
  if new.kind = 'cheer' or coalesce(new.link->>'push','') = '0' then return null; end if;
  begin
    if exists (select 1 from public.device_tokens d where d.profile_id = new.recipient_id and d.disabled_at is null) then
      c := coalesce(nullif(current_setting('knitup.push_n', true), '')::int, 0) + 1;   -- 이 작업(트랜잭션) 하나에서 몇 번째 발송인지
      perform set_config('knitup.push_n', c::text, true);
      if c <= 200 then perform public._push_post(new.id);
      else insert into public.push_queue(notification_id) values (new.id); end if;
    end if;
  exception when others then null;
  end;
  return null;
end $function$;

create or replace function public.push_queue_drain(p_max integer default 200)
 returns integer language plpgsql security definer set search_path to 'public'
as $function$
declare q record; n int := 0; h int := extract(hour from now() at time zone 'Asia/Seoul');
begin
  for q in
    with t as (select id from public.push_queue
                where (h between 8 and 21) or queued_at > now() - interval '30 minutes'   -- 밀린 것이 밤에 뒤늦게 울리지 않게
                order by id limit p_max for update skip locked)
    delete from public.push_queue p using t where p.id = t.id returning p.notification_id
  loop
    perform public._push_post(q.notification_id); n := n + 1;
  end loop;
  return n;
end $function$;

revoke all on function public.friend_rec_weekly(), public._push_post(uuid), public.push_queue_drain(integer), public.push_on_notification() from public, anon, authenticated;
grant execute on function public.friend_rec_weekly(), public._push_post(uuid), public.push_queue_drain(integer), public.push_on_notification() to service_role;

select cron.schedule('friend-rec-weekly', '0-59 1 * * 6', $$select public.friend_rec_weekly()$$);
select cron.schedule('push-queue-drain', '* * * * *', $$select public.push_queue_drain() where exists (select 1 from public.push_queue)$$);

-- 264. 지도 이웃 불러오기 빠르게 (2027-01-02 대표 "둘 다 진행해") — nearby_profiles_v2 만. 반환 모양·보이는 이웃·순위·거리는 그대로
--   느린 까닭: 회원 3,200여 명마다 '차단한 사이인지'를 두 번씩(글 보기 규칙 + 함수 안) 물었다 → 차단 명단을 한 번만 읽는다
--   security definer 로 바꿔 회원 표의 보기 규칙을 지나치므로, 그 규칙(정지·차단 제외)을 함수 안에 그대로 적어 두었다. 조건을 지우지 말 것
--   로그인하지 않으면 uid 가 비어 한 줄도 나가지 않는다. 되돌리기: nearby_fast_rollback.sql
set local lock_timeout = '3s';
create or replace function public.nearby_profiles_v2(p_lat double precision, p_lng double precision, p_radius_m integer default 3000, p_craft public.craft_type default null, p_beginner_ok boolean default null)
returns table(id uuid, nickname text, avatar_url text, dong_name text, lat double precision, lng double precision, craft public.craft_type, experience public.experience_level, now_making text, beginner_ok boolean, distance_m double precision, level_crochet smallint, level_knit smallint, available text[], waving boolean, is_author boolean, pattern_count integer, pri smallint)
language sql stable security definer
set search_path to 'public', 'extensions'
as $function$
  with me as materialized (   -- 보는 사람: 시험 계정의 글은 시험 계정과 관리자에게만 보인다(글 보기 규칙과 같음)
    select auth.uid() as uid, (public.is_test_user(auth.uid()) or public.is_admin()) as sees_test
  ), blk as materialized (   -- 차단한·차단당한 사이: 회원마다 묻지 않고 한 번만 읽는다
    select f.addressee_id as bid from public.friendships f where f.requester_id = (select uid from me) and f.status = 'blocked'
    union select f.requester_id from public.friendships f where f.addressee_id = (select uid from me) and f.status = 'blocked'
  ), act as materialized (
    select po.author_id from public.posts po where po.created_at > now() - interval '30 days' and not po.hidden group by 1 having count(*) >= 3
  ), fr as (
    select case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end as fid
    from public.friendships f where f.status = 'accepted' and (f.requester_id = auth.uid() or f.addressee_id = auth.uid())
  ), base as (
    select p.*, st_distance(p.location, st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography) as dist,
      (p.wave_until is not null and p.wave_until > now()) as wv,
      (case when p.is_author then 2
            when p.wave_until is not null and p.wave_until > now() then 3
            when p.id in (select fid from fr) then 4
            when p.id in (select author_id from act) and (not p.is_test or (select sees_test from me)) then 5
            when p.onboarded_at > now() - interval '14 days' then 6
            when p.last_seen_at is not null and p.last_seen_at < now() - interval '30 days' then 8
            else 7 end)::smallint as pr
    from public.profiles p
    where p.location is not null
      and p.is_visible
      and p.suspended_at is null
      and p.deleted_at is null
      and p.onboarded_at is not null
      and p.id <> (select uid from me)
      and not exists (select 1 from blk where blk.bid = p.id)
      and (p_craft is null or p.craft = p_craft or p.craft = 'both')
      and (p_beginner_ok is null or p.beginner_ok = p_beginner_ok)
      and (p.is_author or st_dwithin(p.location, st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography, p_radius_m))
  ), near as (select * from base where dist <= p_radius_m order by pr, dist limit 200),
     far_authors as (select * from base where is_author and dist > p_radius_m order by dist limit 300)
  select
    p.id, p.nickname, p.avatar_url, p.dong_name,
    st_y(p.location::geometry), st_x(p.location::geometry),
    p.craft, p.experience, p.now_making, p.beginner_ok,
    p.dist,
    p.level_crochet, p.level_knit, p.available,
    p.wv,
    p.is_author,
    case when p.is_author then (select count(*)::int from public.patterns pt where pt.author_id = p.id and pt.is_published and not pt.hidden) else 0 end,
    p.pr
  from (select * from near union all select * from far_authors) p
  order by p.pr, p.last_seen_at desc nulls last, p.dist;
$function$;
revoke all on function public.nearby_profiles_v2(double precision, double precision, integer, public.craft_type, boolean) from public, anon;
grant execute on function public.nearby_profiles_v2(double precision, double precision, integer, public.craft_type, boolean) to authenticated, service_role;

-- 265. 서버 규칙 정리 (2027-01-02 15:2x 적용, 되돌리기 supabase/rules_tidy_265_rollback.sql)
-- 더하기만 한다 — 깔린 앱이 쓰는 길은 그대로. 되돌리기는 rules_tidy_265_rollback.sql
set local lock_timeout = '3s';

-- ① 뜨친 줄: 앱이 직접 고칠 때는 상태만, 정해진 순서로만 바뀐다(서버 함수는 그대로)
create or replace function public.friendships_step() returns trigger
language plpgsql security invoker set search_path to 'public' as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if new.requester_id is distinct from old.requester_id or new.addressee_id is distinct from old.addressee_id then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if old.status = 'blocked' and new.status is distinct from old.status then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public.friendships_step() from public, anon, authenticated;
drop trigger if exists friendships_a_step on public.friendships;
create trigger friendships_a_step before update on public.friendships for each row execute function public.friendships_step();

-- ② 대화방 참여: 단체방은 지금 방에 있는 분만. 1:1 은 나갔다가도 새 글이 오면 이어지므로 그대로
create or replace function public.is_room_member(p_room_id uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.room_members m
    where m.room_id = p_room_id and m.profile_id = auth.uid()
      and (m.left_at is null or exists (select 1 from public.rooms r where r.id = m.room_id and r.kind = 'direct'))
  );
$$;
-- 지난 모임 화면은 대화방을 나간 뒤에도 보인다(지금처럼)
create or replace function public.was_room_member(p_room_id uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.room_members where room_id = p_room_id and profile_id = auth.uid());
$$;
revoke all on function public.was_room_member(uuid) from public, anon;
grant execute on function public.was_room_member(uuid) to authenticated, service_role;
alter policy meetups_select on public.meetups
  using (((not hidden) and (is_public or public.was_room_member(room_id))) or (created_by = (select auth.uid())));
-- 내 참여 줄은 언제나 보인다
alter policy room_members_select on public.room_members
  using (public.is_room_member(room_id) or profile_id = (select auth.uid()));
-- 앱이 직접 고치는 것은 읽은 때·보관뿐(나가기·초대는 서버 함수로)
create or replace function public.room_members_step() returns trigger
language plpgsql security invoker set search_path to 'public' as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if new.room_id is distinct from old.room_id or new.profile_id is distinct from old.profile_id or new.left_at is distinct from old.left_at then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public.room_members_step() from public, anon, authenticated;
drop trigger if exists room_members_a_step on public.room_members;
create trigger room_members_a_step before update on public.room_members for each row execute function public.room_members_step();

-- ③ 클래스 안내의 숫자 칸은 숫자로 둔다
create or replace function public.shop_posts_nums() returns trigger
language plpgsql security invoker set search_path to 'public' as $$
declare k text; v text;
begin
  if new.extra is null or jsonb_typeof(new.extra) <> 'object' then new.extra := '{}'::jsonb; return new; end if;
  foreach k in array array['fee','material_fee','deposit','max','min','level','sessions','duration_min','pay_days'] loop
    if new.extra ? k and jsonb_typeof(new.extra->k) not in ('number', 'null') then
      v := btrim(new.extra->>k);
      new.extra := jsonb_set(new.extra, array[k], case when v ~ '^[0-9]{1,9}$' then to_jsonb(v::int) else 'null'::jsonb end);
    end if;
  end loop;
  return new;
end $$;
revoke all on function public.shop_posts_nums() from public, anon, authenticated;
drop trigger if exists shop_posts_a_nums on public.shop_posts;
create trigger shop_posts_a_nums before insert or update of extra on public.shop_posts for each row execute function public.shop_posts_nums();

-- ④ 가게 신청의 링크·서류 자리와 동네 이름은 정해진 모양으로
create or replace function public.shop_claims_form() returns trigger
language plpgsql security invoker set search_path to 'public' as $$
declare k text; v text; o jsonb := '{}';
begin
  if new.doc_path is not null and new.doc_path !~ '^[0-9a-f-]{36}/[0-9A-Za-z_-]{1,40}\.(jpg|jpeg|png)$' then
    raise exception '서류 사진을 다시 올려 주세요' using errcode = 'P0001';
  end if;
  if jsonb_typeof(new.links) = 'object' then
    foreach k in array array['instagram','naver','store','web'] loop
      if jsonb_typeof(new.links->k) = 'string' then
        v := left(btrim(translate(new.links->>k, '<>"''`\', '')), 500);
        if v <> '' and (v ~* '^https?://' or v !~ '^[A-Za-z][A-Za-z0-9+.-]*:') then o := o || jsonb_build_object(k, v); end if;
      end if;
    end loop;
    new.links := o;
  elsif new.links is not null then new.links := '{}'::jsonb;
  end if;
  return new;
end $$;
revoke all on function public.shop_claims_form() from public, anon, authenticated;
drop trigger if exists shop_claims_a_form on public.shop_claims;
create trigger shop_claims_a_form before insert or update of links, doc_path on public.shop_claims for each row execute function public.shop_claims_form();

create or replace function public.profiles_dong_form() returns trigger
language plpgsql security invoker set search_path to 'public' as $$
begin
  if new.dong_name is not null then new.dong_name := left(translate(new.dong_name, '<>"''`&\', ''), 60); end if;
  return new;
end $$;
revoke all on function public.profiles_dong_form() from public, anon, authenticated;
drop trigger if exists profiles_a_dong_form on public.profiles;
create trigger profiles_a_dong_form before insert or update of dong_name on public.profiles for each row execute function public.profiles_dong_form();

-- ⑤ 알림 주소 지우기: 기기가 준 글자 그대로도 찾는다(Android 는 대소문자를 구분)
create or replace function public.unregister_device_token(p_token text) returns void
language sql security definer set search_path to 'public' as $$
  delete from public.device_tokens where token in (p_token, lower(p_token)) and profile_id = auth.uid();
$$;

-- ⑥ 사진 보관함의 목록은 자기 폴더만(사진 주소로 보는 것은 그대로 — 공개 보관함)
drop policy if exists storage_posts_read on storage.objects;
drop policy if exists storage_public_read on storage.objects;
drop policy if exists storage_videos_read on storage.objects;
drop policy if exists storage_own_read on storage.objects;
create policy storage_own_read on storage.objects for select to authenticated
  using (bucket_id in ('posts', 'avatars', 'works', 'videos')
         and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_admin())));

-- 266. 역할별 시나리오에서 찾은 오류 중 서버만으로 되는 것 (2027-01-02 15:22 적용 — 서버의 마이그레이션 이름은 s265_role_fixes, 265 는 같은 시각의 서버 규칙 정리. 되돌리기 supabase/role_fixes_rollback.sql)
-- schema 266 (2027-01-02 대표 "서버만 고치면 되는 것부터 먼저 고쳐줘") 역할별 시나리오에서 찾은 오류 중 서버만으로 되는 것. 되돌리기: role_fixes_rollback.sql
--  깔린 앱 그대로 바로 적용된다. 표·칼럼·함수를 지우지 않고, 이미 나간 알림·회원 자료도 건드리지 않는다.
set local lock_timeout = '3s';

-- ① 가게 주인이 맨 위 매장 사진을 저장할 수 있게. 우리 보관함 사진만(작가 표지와 같은 기준)
create or replace function public._shop_cover_guard() returns trigger language plpgsql security definer set search_path to 'public' as $function$
begin
  new.cover_url := nullif(btrim(coalesce(new.cover_url,'')), '');
  if not public._own_storage_url(new.cover_url) then raise exception '사진을 다시 올려 주세요' using errcode = 'P0001'; end if;
  return new;
end $function$;
revoke all on function public._shop_cover_guard() from public, anon, authenticated;
drop trigger if exists shops_cover_guard on public.shops;
create trigger shops_cover_guard before update of cover_url on public.shops for each row when (new.cover_url is distinct from old.cover_url) execute function public._shop_cover_guard();
grant update (cover_url) on public.shops to authenticated;

-- ② 콘솔 Lab 상점: 사진을 비워 두면 첫 색 사진으로(콘솔이 따로 저장하려다 조용히 실패하던 것)
create or replace function public._first_color_photo(c jsonb) returns text language sql immutable set search_path to 'public' as $function$
  select x.v->>'photo' from jsonb_array_elements(case when jsonb_typeof(c) = 'array' then c else '[]'::jsonb end) with ordinality x(v, n) where nullif(x.v->>'photo','') is not null order by x.n limit 1 $function$;
revoke all on function public._first_color_photo(jsonb) from public, anon, authenticated;
CREATE OR REPLACE FUNCTION public.admin_product_upsert(p jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare pid uuid := nullif(p->>'id','')::uuid; cols jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  cols := coalesce(p->'colors', '[]'::jsonb);
  if (p->>'fill_colors')::boolean is true and nullif(p->>'catalog_id','') is not null then
    select coalesce(jsonb_agg(jsonb_build_object('no', y.no, 'name', y.name, 'photo', y.photo, 'hex', y.color_hex[1]) order by y.photo is null, y.no), '[]'::jsonb) into cols
      from (select * from public.yarn_colors where catalog_id = (p->>'catalog_id')::uuid order by (photo is null), no limit 12) y;
  end if;
  if pid is null then
    insert into public.shop_products(catalog_id, name, brand, descr, price, stock, ball_g, ball_m, photo, colors, is_active, sort)
      values (nullif(p->>'catalog_id','')::uuid, left(p->>'name', 80), left(p->>'brand', 40), left(p->>'descr', 1000), greatest(0, (p->>'price')::int), greatest(0, coalesce((p->>'stock')::int, 0)), (p->>'ball_g')::numeric, (p->>'ball_m')::numeric, coalesce(nullif(p->>'photo',''), public._first_color_photo(cols)), cols, coalesce((p->>'is_active')::boolean, true), coalesce((p->>'sort')::int, 0))
      returning id into pid;
  else
    update public.shop_products set catalog_id = nullif(p->>'catalog_id','')::uuid, name = left(p->>'name', 80), brand = left(p->>'brand', 40), descr = left(p->>'descr', 1000), price = greatest(0, (p->>'price')::int), stock = greatest(0, coalesce((p->>'stock')::int, 0)),
      ball_g = (p->>'ball_g')::numeric, ball_m = (p->>'ball_m')::numeric, photo = coalesce(nullif(p->>'photo',''), public._first_color_photo(case when (p->>'fill_colors')::boolean is true then cols else colors end)), colors = case when (p->>'fill_colors')::boolean is true then cols else colors end, is_active = coalesce((p->>'is_active')::boolean, true), sort = coalesce((p->>'sort')::int, 0), updated_at = now() where id = pid;
  end if;
  perform public.admin_log('product_upsert', 'product', pid::text, jsonb_build_object('name', p->>'name', 'price', p->>'price'));
  return pid;
end $function$;

-- ③ 차단한 사이의 1:1 대화방에는 새 글을 보낼 수 없게. 앱에서 직접 쓰는 글만 보고(서버가 넣는 카드는 그대로), 지기와의 방은 뺀다.
--    안내 글은 누가 차단했는지 드러내지 않는다.
create or replace function public._dm_closed(p_room uuid) returns boolean language sql stable security definer set search_path to 'public' as $function$
  select exists (select 1 from public.rooms r join public.room_members rm on rm.room_id = r.id and rm.profile_id <> auth.uid()
    where r.id = p_room and r.kind = 'direct' and rm.profile_id <> 'e120eb67-b254-4008-92d8-08c95c821e9e'::uuid
      and public.is_room_member(r.id) and public.is_blocked(auth.uid(), rm.profile_id)) $function$;
revoke all on function public._dm_closed(uuid) from public, anon;
grant execute on function public._dm_closed(uuid) to authenticated, service_role;
create or replace function public._msg_dm_guard() returns trigger language plpgsql set search_path to 'public' as $function$
begin
  if current_user = 'authenticated' and public._dm_closed(new.room_id) then raise exception '지금은 이 대화방에 글을 보낼 수 없어요' using errcode = 'P0001'; end if;
  return new;
end $function$;
revoke all on function public._msg_dm_guard() from public, anon;
drop trigger if exists messages_dm_guard on public.messages;
create trigger messages_dm_guard before insert on public.messages for each row execute function public._msg_dm_guard();

-- ④ 뜨친 관계의 상태 바꾸기를 좁힌다(앱 화면에 있는 일은 모두 그대로)
create or replace function public._friend_state_guard() returns trigger language plpgsql set search_path to 'public' as $function$
begin
  if current_user = 'authenticated' then raise exception '지금은 바꿀 수 없어요' using errcode = 'P0001'; end if;
  return new;
end $function$;
revoke all on function public._friend_state_guard() from public, anon;
drop trigger if exists friendships_state_guard on public.friendships;
create trigger friendships_state_guard before update on public.friendships for each row when (old.status = 'blocked' and new.status <> 'blocked') execute function public._friend_state_guard();

-- ⑤ 정지된 분의 클래스 신청 · 모임 열기 · 가게 소식과 클래스 올리기를 막는다(글·채팅·모임 참여는 원래 막혀 있었음)
create or replace function public._active_guard() returns trigger language plpgsql security definer set search_path to 'public' as $function$
begin
  if auth.uid() is not null and not public.is_active_user() then raise exception '이용이 제한된 계정이에요' using errcode = 'P0001'; end if;
  return new;
end $function$;
revoke all on function public._active_guard() from public, anon, authenticated;
drop trigger if exists class_applications_active on public.class_applications;
create trigger class_applications_active before insert or update of status on public.class_applications for each row when (new.status = 'applied') execute function public._active_guard();
drop trigger if exists meetups_active on public.meetups;
create trigger meetups_active before insert on public.meetups for each row execute function public._active_guard();
drop trigger if exists shop_posts_active on public.shop_posts;
create trigger shop_posts_active before insert on public.shop_posts for each row execute function public._active_guard();

-- ⑥ 알림을 누르면 맞는 화면으로: 깔린 앱이 아는 길로 적는다
--    모임 변경 알림 → 그 모임 / 가게 클래스 → 그 가게의 그 클래스 / 작가 클래스 → 그 작가(클래스 탭은 앱이 고쳐진 뒤 to 를 보고)
create or replace function public._ntf_link_fix() returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare sp record;
begin
  if new.link is null then
    if new.kind = 'notice' and new.meetup_id is not null then new.link := jsonb_build_object('type','meetup','id',new.meetup_id); end if;
  elsif new.link->>'type' = 'profile' and new.link ? 'tab' and new.link->>'id' is distinct from new.recipient_id::text then
    new.link := (new.link - 'tab') || jsonb_build_object('to', new.link->>'tab');
  elsif new.link->>'type' = 'class' then
    select p.id, p.shop_id, p.author_id into sp from public.shop_posts p where p.id::text = new.link->>'id';
    if sp.shop_id is not null then new.link := jsonb_build_object('type','shop','id',sp.shop_id,'post',sp.id,'class',sp.id);
    elsif sp.author_id is not null then new.link := jsonb_build_object('type','profile','id',sp.author_id,'to','classes','class',sp.id); end if;
  end if;
  return new;
end $function$;
revoke all on function public._ntf_link_fix() from public, anon, authenticated;
drop trigger if exists notifications_link_fix on public.notifications;
create trigger notifications_link_fix before insert on public.notifications for each row
  when ((new.link is null and new.kind = 'notice' and new.meetup_id is not null) or new.link->>'type' in ('class','profile')) execute function public._ntf_link_fix();

-- ⑦ 모임을 취소하면 확정을 기다리던 신청자에게도 알림
CREATE OR REPLACE FUNCTION public.cancel_meetup(p_meetup_id uuid, p_note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_room uuid; v_title text; v_starts timestamptz; v_note text := nullif(btrim(left(coalesce(p_note,''), 200)), '');
begin
  if auth.uid() is null then raise exception '로그인이 필요해요'; end if;
  select room_id, title, starts_at into v_room, v_title, v_starts from public.meetups where id = p_meetup_id and created_by = auth.uid();
  if v_room is null then raise exception '주최자만 취소할 수 있어요'; end if;
  if v_starts < now() then raise exception '이미 끝난 모임은 취소할 수 없어요'; end if;
  insert into public.notifications(recipient_id, actor_id, kind, snippet)
    select q.pid, auth.uid(), 'meetup_cancel', left(v_title || coalesce(' · ' || v_note, ''), 80)
    from (select rm.profile_id pid from public.room_members rm where rm.room_id = v_room
          union select a.profile_id from public.meetup_applications a where a.meetup_id = p_meetup_id and a.status = 'applied') q   -- 확정을 기다리던 분도
    where q.pid <> auth.uid() and not public.is_blocked(q.pid, auth.uid());
  delete from public.posts where meetup_id = p_meetup_id and author_id = auth.uid();
  delete from public.meetups where id = p_meetup_id;
  insert into public.messages (room_id, sender_id, body) values (v_room, auth.uid(), '❌ 모임 "' || v_title || '" 이(가) 취소됐어요' || coalesce(E'\n' || v_note, ''));
end $function$;

-- ⑧ 참여를 취소한 분이 신청자 목록에 '확정'으로 남지 않게
CREATE OR REPLACE FUNCTION public.leave_meetup(p_meetup_id uuid, p_note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_room uuid; v_host uuid; v_title text; v_note text := nullif(btrim(left(coalesce(p_note,''), 200)), '');
begin
  if auth.uid() is null then raise exception '로그인이 필요해요'; end if;
  select room_id, created_by, title into v_room, v_host, v_title from public.meetups where id = p_meetup_id;
  if v_room is null then raise exception '모임을 찾을 수 없어요'; end if;
  if v_host = auth.uid() then raise exception '주최자는 나갈 수 없어요. 모임 취소를 이용해 주세요'; end if;
  if not exists (select 1 from public.room_members where room_id = v_room and profile_id = auth.uid()) then return; end if;
  if v_note is not null and public.contains_banned(v_note) then v_note := null; end if;
  insert into public.messages (room_id, sender_id, body) values (v_room, auth.uid(), '👋 모임 참여를 취소했어요' || coalesce(E'\n' || v_note, ''));
  delete from public.room_members where room_id = v_room and profile_id = auth.uid();
  update public.meetup_applications set status = 'cancelled', decided_at = now() where meetup_id = p_meetup_id and profile_id = auth.uid() and status = 'accepted';
  perform public.push_notification(v_host, auth.uid(), 'meetup_leave', null, null, p_meetup_id, v_title || coalesce(' · ' || v_note, ''));
end $function$;

-- ============================================================
-- 267. (266 은 역할별 시나리오 고침 — 다른 브랜치) 탈퇴 신청과 차단 · AI·영상 사용 한도 (2027-01-02 대표 "두 가지 이어서 고치기")
-- 더하기만 한다 — 깔린 앱이 쓰는 길은 그대로. 되돌리기는 usage_caps_267_rollback.sql
-- 한도는 보통 쓰는 양의 여러 배로 잡아 회원이 닿을 일이 없게 했다. 숫자를 바꾸려면 이 파일의 함수와 Edge(town-cam · pattern-ai · friend-want)
set local lock_timeout = '3s';

-- 쓴 횟수 세기(서버 함수만 부른다). 한도를 처음 넘은 때 한 번 서버 오류 기록에 이름만 남긴다
create or replace function public._use_ok(p_who uuid, p_key text, p_limit integer, p_window_sec integer) returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare v_n integer; v_win timestamptz := to_timestamp(floor(extract(epoch from now()) / greatest(p_window_sec,1)) * greatest(p_window_sec,1));
begin
  if p_who is null then return true; end if;
  insert into public.api_rate(profile_id, key, win, n) values (p_who, left(p_key,30), v_win, 1)
    on conflict (profile_id, key, win) do update set n = public.api_rate.n + 1 returning n into v_n;
  if v_n = p_limit + 1 and p_key in ('sup_ai','chat_ai','claim') then
    perform public.srv_err_put('limit', case p_key when 'sup_ai' then '문의 AI 정리' when 'chat_ai' then '채팅 점검 AI' else '가게 신청' end, '한 회원이 하루 한도를 넘음');
  end if;
  return v_n <= p_limit;
exception when others then return true;   -- 세지 못했다고 원래 동작을 막지 않는다
end $$;
create or replace function public._use_over(p_who uuid, p_key text, p_limit integer, p_window_sec integer) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.api_rate where profile_id = p_who and key = p_key and n > p_limit
    and win = to_timestamp(floor(extract(epoch from now()) / greatest(p_window_sec,1)) * greatest(p_window_sec,1)));
$$;
revoke all on function public._use_ok(uuid,text,integer,integer), public._use_over(uuid,text,integer,integer) from public, anon, authenticated;
grant execute on function public._use_ok(uuid,text,integer,integer), public._use_over(uuid,text,integer,integer) to service_role;

-- ① 탈퇴 신청: 차단 줄은 지우지 않고 그대로 둔다(계정이 지워질 때 함께 지워짐). 전에 신청한 분은 맡아 둔 기록을 본다
create or replace function public._kept_block(a uuid, b uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.account_deletions d
      cross join lateral jsonb_array_elements(case when jsonb_typeof(d.friendships) = 'array' then d.friendships else '[]'::jsonb end) f
    where d.user_id in (a, b) and d.purged_at is null and f->>'status' = 'blocked'
      and ((f->>'requester_id' = a::text and f->>'addressee_id' = b::text) or (f->>'requester_id' = b::text and f->>'addressee_id' = a::text)));
$$;
revoke all on function public._kept_block(uuid,uuid) from public, anon, authenticated;
grant execute on function public._kept_block(uuid,uuid) to service_role;
CREATE OR REPLACE FUNCTION public.request_account_deletion()
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare uid uuid := auth.uid(); v_ids uuid[]; v_fr jsonb; v_vis boolean; v_wave timestamptz; v_until timestamptz := now() + interval '20 days';
begin
  if uid is null then raise exception '로그인이 필요해요'; end if;
  if exists (select 1 from public.account_deletions where user_id = uid) then
    return (select purge_after from public.account_deletions where user_id = uid);
  end if;
  select coalesce(array_agg(id), '{}') into v_ids from public.posts where author_id = uid and coalesce(hidden, false) = false;
  update public.posts set hidden = true where id = any(v_ids);
  select coalesce(jsonb_agg(to_jsonb(f)), '[]') into v_fr from public.friendships f where (f.requester_id = uid or f.addressee_id = uid) and f.status <> 'blocked';
  delete from public.friendships where (requester_id = uid or addressee_id = uid) and status <> 'blocked';
  select is_visible, wave_until into v_vis, v_wave from public.profiles where id = uid;
  update public.profiles set deleted_at = now(), is_visible = false, wave_until = null where id = uid;
  insert into public.account_deletions(user_id, purge_after, hidden_post_ids, friendships, was_visible, wave_until)
    values (uid, v_until, v_ids, v_fr, coalesce(v_vis, false), v_wave);
  return v_until;
end $function$;
CREATE OR REPLACE FUNCTION public.admin_delete_user(p_user uuid, p_reason text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_ids uuid[]; v_fr jsonb; v_vis boolean; v_wave timestamptz;
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다'; end if;
  if p_user = auth.uid() then raise exception '본인 계정은 앱의 계정 삭제로 지워 주세요'; end if;
  if exists (select 1 from public.admins where profile_id = p_user) then raise exception '관리자 계정은 지울 수 없어요(먼저 관리자에서 빼 주세요)'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception '회원을 찾을 수 없어요'; end if;
  perform public.admin_log('delete_user', 'user', p_user::text, jsonb_build_object('reason', p_reason));
  if not exists (select 1 from public.account_deletions where user_id = p_user) then
    select coalesce(array_agg(id), '{}') into v_ids from public.posts where author_id = p_user and coalesce(hidden, false) = false;
    update public.posts set hidden = true where id = any(v_ids);
    select coalesce(jsonb_agg(to_jsonb(f)), '[]') into v_fr from public.friendships f where (f.requester_id = p_user or f.addressee_id = p_user) and f.status <> 'blocked';
    delete from public.friendships where (requester_id = p_user or addressee_id = p_user) and status <> 'blocked';
    select is_visible, wave_until into v_vis, v_wave from public.profiles where id = p_user;
    update public.profiles set deleted_at = now(), is_visible = false, wave_until = null where id = p_user;
    insert into public.account_deletions(user_id, purge_after, hidden_post_ids, friendships, was_visible, wave_until)
      values (p_user, now(), v_ids, v_fr, coalesce(v_vis, false), v_wave);
  else
    update public.account_deletions set purge_after = now() where user_id = p_user;
  end if;
  perform public.jigi_remind_call('purge');   -- 몇 초 안에 Edge Function 이 파일·계정을 지움(실패하면 매일 03:30 크론이 재시도)
end $function$;
CREATE OR REPLACE FUNCTION public.guard_friend_request()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if (select count(*) from public.friendships
       where requester_id = new.requester_id and created_at > now() - interval '1 day') >= 10 then
    raise exception '하루에 보낼 수 있는 친구 신청은 10건입니다.' using errcode = 'P0001';
  end if;
  if public.is_blocked(new.requester_id, new.addressee_id)
     or (new.status = 'pending' and public._kept_block(new.requester_id, new.addressee_id)) then
    raise exception '신청할 수 없는 사용자입니다.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.friendships
              where requester_id = new.requester_id and addressee_id = new.addressee_id
                and status = 'declined' and responded_at > now() - interval '30 days') then
    raise exception '거절된 신청은 30일 후에 다시 보낼 수 있습니다.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.friendships
              where requester_id = new.addressee_id and addressee_id = new.requester_id
                and status in ('pending','accepted')) then
    raise exception '상대가 이미 보낸 신청이 있거나 친구입니다.' using errcode = 'P0001';
  end if;
  -- 30일 지난 거절 기록은 지우고 새 신청을 받는다
  delete from public.friendships
   where requester_id = new.requester_id and addressee_id = new.addressee_id and status = 'declined';
  return new;
end $function$;
CREATE OR REPLACE FUNCTION public.restore_my_account()
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare uid uuid := auth.uid(); r public.account_deletions;
begin
  if uid is null then raise exception '로그인이 필요해요'; end if;
  select * into r from public.account_deletions where user_id = uid;
  if not found then update public.profiles set deleted_at = null where id = uid; return false; end if;
  update public.posts set hidden = false where id = any(r.hidden_post_ids) and author_id = uid;
  -- 맡아 둔 줄 가운데 차단은 그사이 새로 생긴 줄보다 먼저, 나머지는 그 사이에 아무 줄도 없을 때만 되돌린다
  delete from public.friendships f using jsonb_populate_recordset(null::public.friendships, r.friendships) k
    where k.status = 'blocked' and f.status <> 'blocked'
      and ((f.requester_id = k.requester_id and f.addressee_id = k.addressee_id) or (f.requester_id = k.addressee_id and f.addressee_id = k.requester_id));
  insert into public.friendships select k.* from jsonb_populate_recordset(null::public.friendships, r.friendships) k
    where not exists (select 1 from public.friendships f
      where (f.requester_id = k.requester_id and f.addressee_id = k.addressee_id) or (f.requester_id = k.addressee_id and f.addressee_id = k.requester_id))
    on conflict do nothing;
  update public.profiles set deleted_at = null, is_visible = r.was_visible, wave_until = r.wave_until where id = uid;
  delete from public.account_deletions where user_id = uid;
  return true;
end $function$;

-- ② 지기 문의: 한 회원이 하루 30번을 넘게 보내면 그날은 AI 정리를 쉰다(글은 그대로 지기 문의함에)
create or replace function public._msg_sup_cap() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e';
begin
  begin
    if new.sender_id is not null and new.sender_id <> sup and not coalesce(new.support_seen, false)
       and exists (select 1 from public.rooms r where r.id = new.room_id and r.kind = 'direct')
       and exists (select 1 from public.room_members m where m.room_id = new.room_id and m.profile_id = sup)
       and not public._use_ok(new.sender_id, 'sup_ai', 30, 86400) then
      new.support_seen := true;
    end if;
  exception when others then null;
  end;
  return new;
end $$;
revoke all on function public._msg_sup_cap() from public, anon, authenticated;
drop trigger if exists trg_msg_sup_cap on public.messages;
create trigger trg_msg_sup_cap before insert on public.messages for each row execute function public._msg_sup_cap();
CREATE OR REPLACE FUNCTION public.support_on_message()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e'; cid bigint; v_secret text; v_ask bigint; v_over boolean := false;
begin
  begin
    if new.sender_id <> sup and exists (select 1 from public.room_members m where m.room_id = new.room_id and m.profile_id = sup)
       and exists (select 1 from public.rooms r where r.id = new.room_id and r.kind = 'direct') then
      v_over := public._use_over(new.sender_id, 'sup_ai', 30, 86400);   -- 하루 한도를 넘으면 AI 는 쉬고 글은 그대로 문의함에
      select id into cid from public.report_cases where author_id = new.sender_id and status in ('ask','review','hidden') order by id desc limit 1;
      if cid is null then
        select id into v_ask from public.yarn_asks where profile_id = new.sender_id and status = 'asked' and asked_at > now() - interval '14 days' order by id desc limit 1;
      end if;
      if v_over then null;
      elsif v_ask is not null then
        select value into v_secret from public.jigi_config where key = 'hook_secret';
        perform net.http_post(url := 'https://thfcrodfaitzrzlrxyir.supabase.co/functions/v1/yarn-ask',
          body := jsonb_build_object('ask', v_ask, 'msg', new.id),
          headers := jsonb_build_object('Content-Type','application/json','x-jigi-secret', v_secret), timeout_milliseconds := 30000);
      else
        perform public.jigi_call('support');
      end if;
      if cid is not null then
        update public.report_cases set replied_at = now(), reply_msg = new.id where id = cid;
        if new.photo_url is not null and not v_over then
          select value into v_secret from public.jigi_config where key = 'hook_secret';
          perform net.http_post(url := 'https://thfcrodfaitzrzlrxyir.supabase.co/functions/v1/report-flow',
            body := jsonb_build_object('case', cid, 'msg', new.id),
            headers := jsonb_build_object('Content-Type','application/json','x-jigi-secret', v_secret), timeout_milliseconds := 30000);
        end if;
      end if;
    end if;
  exception when others then null;
  end;
  return null;
end $function$;

-- ③ 가게 등록 신청: 등록증을 AI 가 읽으므로 한 회원이 하루 5번까지
create or replace function public._shop_claim_cap() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is not null and not public._use_ok(new.profile_id, 'claim', 5, 86400) then
    raise exception '오늘은 신청을 여러 번 하셨어요. 내일 다시 신청해 주세요' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function public._shop_claim_cap() from public, anon, authenticated;
drop trigger if exists shop_claims_b_cap on public.shop_claims;
create trigger shop_claims_b_cap before insert on public.shop_claims for each row execute function public._shop_claim_cap();

-- ④ 채팅 점검 AI · 바로 부르기 · 아침 브리핑의 한도 줄
CREATE OR REPLACE FUNCTION public.chat_scan_message()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e'; v record; v_id bigint; v_secret text;
begin
  begin
    if not public._chat_scan_on() or new.sender_id is null or new.sender_id = sup or coalesce(new.body,'') = '' then return null; end if;
    if exists (select 1 from public.room_members s where s.room_id = new.room_id and s.profile_id = sup) then return null; end if;
    select * into v from public._chat_rules(new.body, new.sender_id, new.room_id);
    if v.level is null then return null; end if;
    insert into public.chat_flags(message_id, room_id, sender_id, level, rules, warn) values (new.id, new.room_id, new.sender_id, v.level, v.rules, v.warn)
      on conflict (message_id) do nothing returning id into v_id;
    if v_id is not null and v.level in ('urgent','check') and public._use_ok(new.sender_id, 'chat_ai', 30, 86400) then
      select value into v_secret from public.jigi_config where key = 'hook_secret';
      perform net.http_post(url := 'https://thfcrodfaitzrzlrxyir.supabase.co/functions/v1/chat-scan',
        body := jsonb_build_object('flag_id', v_id), headers := jsonb_build_object('Content-Type','application/json','x-jigi-secret', v_secret), timeout_milliseconds := 8000);
    end if;
  exception when others then null;   -- 점검 실패가 채팅을 막으면 안 된다
  end;
  return null;
end $function$;
CREATE OR REPLACE FUNCTION public.jigi_call(p_route text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_secret text;
begin
  -- 한 회원이 짧은 사이에 여러 번 부르면 바로 부르지 않고 10분마다 도는 점검이 한꺼번에 본다
  if p_route in ('scan', 'support') and auth.uid() is not null and not public._use_ok(auth.uid(), 'jigi_'||p_route, 20, 600) then return; end if;
  select value into v_secret from public.jigi_config where key = 'hook_secret';
  perform net.http_post(
    url := 'https://thfcrodfaitzrzlrxyir.supabase.co/functions/v1/jigi',
    body := jsonb_build_object('route', p_route),
    headers := jsonb_build_object('Content-Type','application/json','x-jigi-secret', v_secret),
    timeout_milliseconds := 5000);
exception when others then null;   -- 호출 실패가 글쓰기를 막으면 안 된다
end $function$;
CREATE OR REPLACE FUNCTION public.err_brief_text()
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare y date := (now() at time zone 'Asia/Seoul')::date - 1; t text;
        ak int; ap int; atop text; pq int; nc int; nh int; ok int; pf int; pd int; ctop text; ltop text;
begin
  select count(distinct sig), count(distinct profile_id) into ak, ap from app_errors where day = y and not is_test and src <> 'perf';
  select count(distinct profile_id) into pq from app_errors where day = y and not is_test and src = 'perf';
  select left(msg, 70) into atop from (select msg, count(distinct profile_id) c from app_errors where day = y and not is_test and src <> 'perf' group by msg order by c desc, msg limit 1) z;
  select coalesce(sum(n) filter (where src = 'cron'), 0), coalesce(sum(n) filter (where src = 'http'), 0),
         coalesce(sum(n) filter (where src = 'pushok'), 0),
         coalesce(sum(n) filter (where src = 'push' and key not like '%기기없음%'), 0),
         coalesce(sum(n) filter (where src = 'push' and key like '%기기없음%'), 0)
    into nc, nh, ok, pf, pd from srv_errors where day = y;
  select string_agg(key, ', ') into ctop from (select key from srv_errors where day = y and src = 'cron' order by n desc limit 3) z;
  select string_agg(key, ', ' order by key) into ltop from srv_errors where day = y and src = 'limit';
  if ak = 0 and pq = 0 and nc = 0 and nh = 0 and pf = 0 and ltop is null then
    return '■ 어제 오류 기록: 없음' || case when ok + pd > 0 then ' (알림 ' || ok || '건 보냄)' else '' end;
  end if;
  t := '■ 어제 오류 기록';
  t := t || E'\n· 앱 화면: ' || case when ak = 0 then '없음' else ak || '가지 · ' || ap || '명' || coalesce(' — 가장 많은 것: ' || atop, '') end
         || case when pq > 0 then ' / 마을 화질 낮춤 ' || pq || '명' else '' end;
  t := t || E'\n· 서버: 예약 작업 실패 ' || nc || '건' || coalesce(' (' || ctop || ')', '') || ' · 요청 실패 ' || nh || '건';
  t := t || E'\n· 알림: 보냄 ' || ok || ' · 실패 ' || pf || ' · 없어진 기기 ' || pd;
  if ltop is not null then t := t || E'\n· 하루 사용 한도에 닿은 것: ' || ltop; end if;
  t := t || E'\n자세히: 콘솔 › 시스템 › 앱 오류';
  return t;
end $function$;

-- ============================================================
-- 268. 앱 오류 고치기에 필요한 서버 쪽 (2027-01-02 대표 "모든 오류 다 고쳐") — 되돌리기 supabase/app_fixes_rollback.sql. 267 은 탈퇴 신청·사용 한도(다른 세션)
--  ① 차단을 한 번에: 상대에게 신청 알림이 가지 않고 하루 신청 10건과 상관없다  ② 정지된 회원도 지기에게는 글을 보낼 수 있다
--  ③ 차단한 사이의 1:1 방은 안 읽은 수에서 뺀다(새 앱은 목록에서도 감춤)  ④ 모임은 끝나는 시각까지 참여·취소, 반복 모임은 늘 가능

-- ① 신청 검사(하루 10건 등)는 '신청'에만 건다. 회원은 정책상 신청(pending)만 넣을 수 있어 느슨해지지 않는다
drop trigger if exists friendships_guard_insert on public.friendships;
create trigger friendships_guard_insert before insert on public.friendships for each row when (new.status = 'pending') execute function public.guard_friend_request();
-- 옛 앱은 신청을 넣은 뒤 차단으로 바꾼다 → 그때 남은 신청 알림을 지운다
drop trigger if exists friendships_block_cleanup on public.friendships;
create trigger friendships_block_cleanup after update of status on public.friendships for each row
  when (old.status = 'pending' and new.status = 'blocked') execute function public.friend_request_cleanup();
create or replace function public.block_user(p_id uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_me uuid := auth.uid();
begin
  if v_me is null then raise exception '로그인이 필요해요' using errcode = 'P0001'; end if;
  if p_id is null or p_id = v_me or not exists (select 1 from public.profiles where id = p_id) then raise exception '회원을 찾을 수 없어요' using errcode = 'P0001'; end if;
  if p_id = 'e120eb67-b254-4008-92d8-08c95c821e9e'::uuid then raise exception '지기는 차단할 수 없어요' using errcode = 'P0001'; end if;
  update public.friendships set status = 'blocked'
    where status <> 'blocked' and ((requester_id = v_me and addressee_id = p_id) or (requester_id = p_id and addressee_id = v_me));
  if not exists (select 1 from public.friendships where status = 'blocked' and ((requester_id = v_me and addressee_id = p_id) or (requester_id = p_id and addressee_id = v_me))) then
    insert into public.friendships(requester_id, addressee_id, status) values (v_me, p_id, 'blocked');
  end if;
end $$;
revoke all on function public.block_user(uuid) from public, anon;
grant execute on function public.block_user(uuid) to authenticated, service_role;

-- ② 지기와의 1:1 방
create or replace function public._is_support_dm(p_room uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.rooms r
    join public.room_members a on a.room_id = r.id and a.profile_id = auth.uid()
    join public.room_members s on s.room_id = r.id and s.profile_id = 'e120eb67-b254-4008-92d8-08c95c821e9e'::uuid
    where r.id = p_room and r.kind = 'direct') $$;
revoke all on function public._is_support_dm(uuid) from public, anon;
grant execute on function public._is_support_dm(uuid) to authenticated, service_role;
drop policy if exists messages_insert_support on public.messages;
create policy messages_insert_support on public.messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and public._is_support_dm(room_id));

-- ③ 안 읽은 수
create or replace function public._dm_blocked(p_uid uuid, p_room uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.room_members o join public.friendships f on f.status = 'blocked'
      and ((f.requester_id = p_uid and f.addressee_id = o.profile_id) or (f.requester_id = o.profile_id and f.addressee_id = p_uid))
    where o.room_id = p_room and o.profile_id <> p_uid) $$;
revoke all on function public._dm_blocked(uuid, uuid) from public, anon, authenticated;
grant execute on function public._dm_blocked(uuid, uuid) to service_role;
CREATE OR REPLACE FUNCTION public.my_unread_rooms()
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select count(*)::int from public.room_members rm join public.rooms r on r.id = rm.room_id
  where rm.profile_id = auth.uid()
    and not exists (select 1 from public.room_members s where s.room_id = rm.room_id and s.profile_id = 'e120eb67-b254-4008-92d8-08c95c821e9e'::uuid)
    and not (rm.left_at is not null and r.kind <> 'direct')
    and exists (select 1 from public.messages m where m.room_id = rm.room_id and m.sender_id <> rm.profile_id
                and m.created_at > greatest(coalesce(rm.last_read_at, rm.joined_at), coalesce(rm.left_at, '-infinity'::timestamptz)))
    and not (r.kind = 'direct' and public._dm_blocked(rm.profile_id, r.id));
$function$
;
CREATE OR REPLACE FUNCTION public._push_badge(p_uid uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select (select count(*) from public.notifications n where n.recipient_id = p_uid and n.read_at is null)::int
       + (select count(*) from public.room_members rm join public.rooms r on r.id = rm.room_id
          where rm.profile_id = p_uid
            -- 지기와의 방·지기가 든 단체방(서포터즈 방 등)도 센다 — 그 방의 글도 채팅 알림으로 오므로(앱의 빨간 점은 지기 방을 뺌)
            and p_uid <> 'e120eb67-b254-4008-92d8-08c95c821e9e'::uuid
            and not (rm.left_at is not null and r.kind <> 'direct')
            and exists (select 1 from public.messages m where m.room_id = rm.room_id and m.sender_id <> rm.profile_id
                        and m.created_at > greatest(coalesce(rm.last_read_at, rm.joined_at), coalesce(rm.left_at, '-infinity'::timestamptz)))
            and not (r.kind = 'direct' and public._dm_blocked(rm.profile_id, r.id)))::int;
$function$
;

-- ④ 모임이 끝났는지: 한 번 여는 모임은 시작 + 길이, 반복 모임은 끝나지 않는다
create or replace function public._meet_over(p_meetup uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select coalesce((select coalesce(m.repeat,'once') = 'once' and m.starts_at + make_interval(mins => coalesce(m.duration_min,120)) < now() from public.meetups m where m.id = p_meetup), false) $$;
revoke all on function public._meet_over(uuid) from public, anon, authenticated;
grant execute on function public._meet_over(uuid) to service_role;
CREATE OR REPLACE FUNCTION public.join_meetup(p_meetup_id uuid, p_note text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_room uuid; v_public boolean; v_cap smallint; v_cnt integer; v_starts timestamptz; v_note text := nullif(btrim(left(coalesce(p_note,''), 200)), '');
begin
  if auth.uid() is null then raise exception '로그인이 필요해요'; end if;
  if not public.is_active_user() then raise exception '정지된 계정이에요'; end if;
  select room_id, is_public, capacity, participant_count, starts_at into v_room, v_public, v_cap, v_cnt, v_starts from public.meetups where id = p_meetup_id;
  if v_room is null then raise exception '모임을 찾을 수 없어요'; end if;
  if exists (select 1 from public.room_members where room_id = v_room and profile_id = auth.uid()) then return v_room; end if;
  if public._meet_over(p_meetup_id) then raise exception '이미 끝난 모임이에요'; end if;
  if not v_public then raise exception '초대된 사람만 참여할 수 있어요'; end if;
  if v_cap is not null and v_cnt >= v_cap then raise exception '정원이 찼어요'; end if;
  if v_note is not null and public.contains_banned(v_note) then raise exception '커뮤니티 가이드라인에 맞지 않는 표현이 있어요'; end if;
  insert into public.room_members (room_id, profile_id) values (v_room, auth.uid());
  insert into public.messages (room_id, sender_id, body) values (v_room, auth.uid(), '🙋 모임에 참여했어요' || coalesce(E'\n' || v_note, ''));
  return v_room;
end $function$
;
CREATE OR REPLACE FUNCTION public.cancel_meetup(p_meetup_id uuid, p_note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_room uuid; v_title text; v_starts timestamptz; v_note text := nullif(btrim(left(coalesce(p_note,''), 200)), '');
begin
  if auth.uid() is null then raise exception '로그인이 필요해요'; end if;
  select room_id, title, starts_at into v_room, v_title, v_starts from public.meetups where id = p_meetup_id and created_by = auth.uid();
  if v_room is null then raise exception '주최자만 취소할 수 있어요'; end if;
  if public._meet_over(p_meetup_id) then raise exception '이미 끝난 모임은 취소할 수 없어요'; end if;
  insert into public.notifications(recipient_id, actor_id, kind, snippet)
    select q.pid, auth.uid(), 'meetup_cancel', left(v_title || coalesce(' · ' || v_note, ''), 80)
    from (select rm.profile_id pid from public.room_members rm where rm.room_id = v_room
          union select a.profile_id from public.meetup_applications a where a.meetup_id = p_meetup_id and a.status = 'applied') q   -- 확정을 기다리던 분도
    where q.pid <> auth.uid() and not public.is_blocked(q.pid, auth.uid());
  delete from public.posts where meetup_id = p_meetup_id and author_id = auth.uid();
  delete from public.meetups where id = p_meetup_id;
  insert into public.messages (room_id, sender_id, body) values (v_room, auth.uid(), '❌ 모임 "' || v_title || '" 이(가) 취소됐어요' || coalesce(E'\n' || v_note, ''));
end $function$
;
CREATE OR REPLACE FUNCTION public.meetup_apply(p_meetup uuid, p_note text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare m public.meetups; v_me uuid := auth.uid(); v_note text := nullif(btrim(coalesce(p_note,'')), ''); cur text; nick text;
begin
  if v_me is null or not public.is_active_user() then raise exception '지금은 신청할 수 없어요'; end if;
  select * into m from public.meetups where id = p_meetup;
  if m.id is null or coalesce(m.hidden,false) then raise exception '모임을 찾을 수 없어요'; end if;
  if m.join_mode <> 'apply' then raise exception '바로 참여할 수 있는 모임이에요'; end if;
  if m.created_by = v_me then raise exception '내가 연 모임이에요'; end if;
  if public._meet_over(m.id) then raise exception '이미 지난 모임이에요'; end if;
  if exists (select 1 from public.friendships where status = 'blocked' and ((requester_id = v_me and addressee_id = m.created_by) or (requester_id = m.created_by and addressee_id = v_me))) then raise exception '신청할 수 없어요'; end if;
  if exists (select 1 from public.room_members where room_id = m.room_id and profile_id = v_me) then raise exception '이미 참여하고 있어요'; end if;
  if length(coalesce(v_note,'')) > 200 then raise exception '한마디는 200자까지예요'; end if;
  if v_note is not null and exists (select 1 from public.banned_words b where lower(v_note) like '%'||lower(b.word)||'%') then raise exception '사용할 수 없는 표현이 들어 있어요'; end if;
  select status into cur from public.meetup_applications where meetup_id = p_meetup and profile_id = v_me;
  if cur = 'applied' then return 'applied'; end if;
  if cur = 'rejected' then raise exception '이번 모임은 참여가 어려워요'; end if;
  insert into public.meetup_applications(meetup_id, profile_id, status, note) values (p_meetup, v_me, 'applied', v_note)
    on conflict (meetup_id, profile_id) do update set status = 'applied', note = excluded.note, created_at = now(), decided_at = null;
  select nickname into nick from public.profiles where id = v_me;
  insert into public.notifications(recipient_id, actor_id, kind, snippet, link)
    values (m.created_by, v_me, 'notice', coalesce(nick,'이웃') || '님이 모임 참여를 신청했어요: ' || left(m.title, 50), jsonb_build_object('type','meetup','id',m.id));
  return 'applied';
end $function$
;

-- ============================================================
-- 269. 새로 찾은 오류 고치기, 서버 쪽 (2027-01-02 대표 "새 오류도 모두 넘겨") — 되돌리기 supabase/more_fixes_rollback.sql
-- schema 269 (2027-01-02 대표 "새 오류도 모두 넘겨") 오류 목록 63가지 가운데 서버 쪽. 되돌리기: more_fixes_rollback.sql
--  깔린 앱 그대로 바로 적용된다. 표·칼럼·함수를 지우지 않고, 이미 있는 회원 자료(바뀐 가입일 · 글 없이 남은 작품 기록)는 건드리지 않는다.
set local lock_timeout = '3s';

-- ⑥ 차단한 사이: 서로의 공개 모임이 보이지 않고 참여되지 않고, 이름 검색에도 나오지 않는다(이미 함께 있는 모임은 그대로 보인다)
alter policy meetups_select on public.meetups using (((not hidden) and (was_room_member(room_id) or (is_public and not is_blocked((select auth.uid()), created_by)))) or created_by = (select auth.uid()));
CREATE OR REPLACE FUNCTION public.join_meetup(p_meetup_id uuid, p_note text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_room uuid; v_by uuid; v_public boolean; v_cap smallint; v_cnt integer; v_starts timestamptz; v_note text := nullif(btrim(left(coalesce(p_note,''), 200)), '');
begin
  if auth.uid() is null then raise exception '로그인이 필요해요'; end if;
  if not public.is_active_user() then raise exception '정지된 계정이에요'; end if;
  select created_by, room_id, is_public, capacity, participant_count, starts_at into v_by, v_room, v_public, v_cap, v_cnt, v_starts from public.meetups where id = p_meetup_id;
  if v_room is null then raise exception '모임을 찾을 수 없어요'; end if;
  if exists (select 1 from public.room_members where room_id = v_room and profile_id = auth.uid()) then return v_room; end if;
  if public._meet_over(p_meetup_id) then raise exception '이미 끝난 모임이에요'; end if;
  if not v_public then raise exception '초대된 사람만 참여할 수 있어요'; end if;
  if public.is_blocked(auth.uid(), v_by) then raise exception '참여할 수 없는 모임이에요'; end if;
  if v_cap is not null and v_cnt >= v_cap then raise exception '정원이 찼어요'; end if;
  if v_note is not null and public.contains_banned(v_note) then raise exception '커뮤니티 가이드라인에 맞지 않는 표현이 있어요'; end if;
  insert into public.room_members (room_id, profile_id) values (v_room, auth.uid());
  insert into public.messages (room_id, sender_id, body) values (v_room, auth.uid(), '🙋 모임에 참여했어요' || coalesce(E'\n' || v_note, ''));
  return v_room;
end $function$;
CREATE OR REPLACE FUNCTION public.search_members(p_q text, p_limit integer DEFAULT 3)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare q text := left(btrim(regexp_replace(coalesce(p_q, ''), '\s+', ' ', 'g')), 30); pat text; v_test boolean; v_n int; v_rows jsonb;
begin
  if auth.uid() is null then raise exception '로그인이 필요해요'; end if;
  if length(replace(q, ' ', '')) < 2 then return jsonb_build_object('n', 0, 'rows', '[]'::jsonb); end if;
  pat := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  select coalesce(is_test, false) into v_test from public.profiles where id = auth.uid();
  select count(*) into v_n from public.profiles p
   where p.nickname ilike pat and p.onboarded_at is not null and p.suspended_at is null and p.deleted_at is null and (not coalesce(p.is_test, false) or v_test) and not public.is_blocked(auth.uid(), p.id);
  select coalesce(jsonb_agg(to_jsonb(x) order by x.pre desc, x.cert_count desc, x.nickname), '[]'::jsonb) into v_rows from (
    select p.id, p.nickname, p.avatar_url, p.dong_name, p.level_crochet, p.level_knit, coalesce(p.is_author, false) is_author,
           coalesce(p.cert_count, 0) cert_count, (lower(p.nickname) like lower(q) || '%') pre
      from public.profiles p
     where p.nickname ilike pat and p.onboarded_at is not null and p.suspended_at is null and p.deleted_at is null and (not coalesce(p.is_test, false) or v_test) and not public.is_blocked(auth.uid(), p.id)
     order by (lower(p.nickname) like lower(q) || '%') desc, coalesce(p.cert_count, 0) desc, p.nickname
     limit least(greatest(coalesce(p_limit, 3), 1), 30)) x;
  return jsonb_build_object('n', v_n, 'rows', v_rows);
end $function$;

-- ⑧ 정지된 분의 인증 올리기 · 뜨친 신청 · 좋아요 · 리포스트를 서버가 받지 않게. 차단과 탈퇴 복구는 그대로 된다
drop trigger if exists works_active on public.works;
create trigger works_active before insert on public.works for each row execute function public._active_guard();
drop trigger if exists post_likes_active on public.post_likes;
create trigger post_likes_active before insert on public.post_likes for each row execute function public._active_guard();
drop trigger if exists post_reposts_active on public.post_reposts;
create trigger post_reposts_active before insert on public.post_reposts for each row execute function public._active_guard();
create or replace function public._friend_active_guard() returns trigger language plpgsql set search_path to 'public' as $function$
begin
  if current_user = 'authenticated' and not public.is_active_user() then raise exception '이용이 제한된 계정이에요' using errcode = 'P0001'; end if;
  return new;
end $function$;
revoke all on function public._friend_active_guard() from public, anon;
drop trigger if exists friendships_active on public.friendships;
create trigger friendships_active before insert on public.friendships for each row when (new.status = 'pending') execute function public._friend_active_guard();

-- ⑪ 완성작품 인증을 지우면 작품 기록도 함께 지운다 → 실은 실함으로 돌아오고, 인증 수가 맞고, 이어 둔 일기는 다시 '뜨는 중'이 된다
--    같은 날 다시 올리기는 지금처럼 안 된다(대표 결정 전) — 지운 날을 work_day_marks 에 적어 둔다. 이벤트·샘플 인증의 기록은 확인 자료라 남긴다
create table if not exists public.work_day_marks (profile_id uuid not null references public.profiles(id) on delete cascade, day date not null, primary key (profile_id, day));
alter table public.work_day_marks enable row level security;
revoke all on public.work_day_marks from anon, authenticated;
grant select on public.work_day_marks to authenticated;
grant all on public.work_day_marks to service_role;
drop policy if exists work_day_marks_own on public.work_day_marks;
create policy work_day_marks_own on public.work_day_marks for select to authenticated using (profile_id = (select auth.uid()));
create or replace function public._post_work_gone() returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare w public.works;
begin
  select * into w from public.works where id = old.work_id and profile_id = old.author_id;
  if w.id is null or w.event_id is not null or coalesce(w.sponsored, false) or exists (select 1 from public.posts p where p.work_id = old.work_id and p.parent_id is null) then return null; end if;
  insert into public.work_day_marks(profile_id, day) select p.id, public.kst_date(w.created_at) from public.profiles p where p.id = w.profile_id and public.kst_date(w.created_at) = public.kst_date(now()) on conflict do nothing;
  delete from public.works where id = w.id;
  return null;
end $function$;
revoke all on function public._post_work_gone() from public, anon, authenticated;
drop trigger if exists posts_work_gone on public.posts;
create trigger posts_work_gone after delete on public.posts for each row when (old.work_id is not null and old.parent_id is null) execute function public._post_work_gone();
CREATE OR REPLACE FUNCTION public.create_work(p_title text, p_photos text[], p_techniques text[], p_yarn text DEFAULT NULL::text, p_note text DEFAULT NULL::text, p_custom text[] DEFAULT '{}'::text[], p_yarn_meta jsonb DEFAULT NULL::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_work uuid; v_post uuid; v_known text[]; v_custom text[]; v_yarns jsonb; v_needles jsonb; v_item text; v_gauge text; v_level smallint; y jsonb;
  num constant text := '^[0-9]{1,5}(\.[0-9]{1,2})?$';
begin
  if auth.uid() is null then raise exception '로그인이 필요해요'; end if;
  if not coalesce((select pr.is_test from public.profiles pr where pr.id = auth.uid()), false)
     and exists (select 1 from public.works w0 where w0.profile_id = auth.uid() and public.kst_date(w0.created_at) = public.kst_date(now())
                 union all select 1 from public.work_day_marks d0 where d0.profile_id = auth.uid() and d0.day = public.kst_date(now())) then
    raise exception '완성작품 인증은 하루에 하나씩 올릴 수 있어요. 내일 다시 올려 주세요';
  end if;
  if p_photos is null or cardinality(p_photos) = 0 then raise exception '작품 사진이 필요해요'; end if;
  v_known := array(select t.id from public.techniques t where t.id = any(coalesce(p_techniques,'{}')) order by t.sort);
  v_custom := array(select distinct left(btrim(x), 30) from unnest(coalesce(p_custom,'{}')) x where btrim(x) <> '' limit 20);
  if cardinality(v_known) = 0 and cardinality(v_custom) = 0 then raise exception '사용한 기법을 하나 이상 골라 주세요'; end if;
  v_item := nullif(left(btrim(coalesce(p_yarn_meta->>'item_type','')),20),'');
  v_gauge := nullif(left(btrim(coalesce(p_yarn_meta->>'gauge','')),60),'');
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'name',   nullif(left(btrim(coalesce(q.y->>'name','')),60),''),
      'color',  nullif(left(btrim(coalesce(q.y->>'color','')),40),''),
      'amount', case when (q.y->>'amount') ~ num then (q.y->>'amount')::numeric end,
      'unit',   case when q.y->>'unit' in ('볼','g') then q.y->>'unit' end,
      'ball_g', case when (q.y->>'ball_g') ~ num then (q.y->>'ball_g')::numeric end,
      'ball_m', case when (q.y->>'ball_m') ~ num then (q.y->>'ball_m')::numeric end,
      'weight', nullif(left(btrim(coalesce(q.y->>'weight','')),20),''),
      'fiber',  nullif(left(btrim(coalesce(q.y->>'fiber','')),20),''),
      'fibers', case when jsonb_typeof(q.y->'fibers')='object' and pg_column_size(q.y->'fibers') < 300 then q.y->'fibers' end,
      'rating', case when q.y->>'rating' in ('-1','0','1') then (q.y->>'rating')::int end,
      'rating_reason', nullif(left(btrim(coalesce(q.y->>'rating_reason','')),20),''),
      'color_hex', (select jsonb_agg(h.v) from (select hx.v from jsonb_array_elements_text(case when jsonb_typeof(q.y->'color_hex')='array' then q.y->'color_hex' else '[]'::jsonb end) hx(v) where hx.v ~ '^#[0-9A-Fa-f]{6}$' limit 4) h),
      'color_mode', case when q.y->>'color_mode' in ('solid','gradient','mix','melange') then q.y->>'color_mode' end,
      'brand', nullif(left(btrim(q.y->>'brand'), 40), ''),
      'color_families', (select jsonb_agg(left(cf.v,10)) from (select fx.v from jsonb_array_elements_text(case when jsonb_typeof(q.y->'color_families')='array' then q.y->'color_families' else '[]'::jsonb end) fx(v) where btrim(fx.v) <> '' limit 4) cf),
      'stash_id', case when (q.y->>'stash_id') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then q.y->>'stash_id' end)) order by q.ord), '[]'::jsonb)
    into v_yarns
    from (select t.y, t.ord from jsonb_array_elements(case when jsonb_typeof(p_yarn_meta->'yarns')='array' then p_yarn_meta->'yarns' else '[]'::jsonb end) with ordinality as t(y, ord)
          where jsonb_typeof(t.y)='object' and btrim(coalesce(t.y->>'name','')) <> '' limit 6) q;
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'type', case when q.n->>'type' in ('코바늘','대바늘','줄바늘','레이스 바늘') then q.n->>'type' end,
      'size', nullif(left(btrim(coalesce(q.n->>'size','')),30),''))) order by q.ord), '[]'::jsonb)
    into v_needles
    from (select t.n, t.ord from jsonb_array_elements(case when jsonb_typeof(p_yarn_meta->'needles')='array' then p_yarn_meta->'needles' else '[]'::jsonb end) with ordinality as t(n, ord)
          where jsonb_typeof(t.n)='object' and btrim(coalesce(t.n->>'size','')) <> '' limit 4) q;
  insert into public.works (review_status, submitted_at, profile_id, photo_url, photos, title, yarn_info, techniques, custom_techniques, note, yarn_name, yarn_weight, needle_size, yarns, needles, gauge, finished_size, item_type)
    values ('pending', now(), auth.uid(), p_photos[1], p_photos, p_title, left(p_yarn, 200), v_known, v_custom, p_note,
            nullif(left(btrim(coalesce(p_yarn_meta->>'name','')),60),''), nullif(left(btrim(coalesce(p_yarn_meta->>'weight','')),20),''), nullif(left(btrim(coalesce(p_yarn_meta->>'needle','')),40),''),
            v_yarns, v_needles, v_gauge, nullif(left(btrim(coalesce(p_yarn_meta->>'size','')),60),''), v_item)
    returning id into v_work;
  -- 실 빅데이터 로그 + 표준 사전 매칭 (옛 앱처럼 이름만 온 경우도 1건으로 기록)
  select greatest(level_crochet, level_knit) into v_level from public.profiles where id = auth.uid();
  if jsonb_array_length(v_yarns) > 0 then
    for y in select * from jsonb_array_elements(v_yarns) loop perform public.yarn_log_entry(v_work, y, v_needles, v_gauge, v_known, v_item, v_level); end loop;
  elsif nullif(btrim(coalesce(p_yarn_meta->>'name','')),'') is not null then
    perform public.yarn_log_entry(v_work, jsonb_build_object('name', p_yarn_meta->>'name', 'weight', nullif(p_yarn_meta->>'weight','')), v_needles, v_gauge, v_known, v_item, v_level);
  end if;
  perform public.stash_consume(v_work);
  insert into public.posts (author_id, body, photos, work_id, hidden)
    values (auth.uid(), coalesce(nullif(p_note,''), p_title), p_photos, v_work, true) returning id into v_post;
  insert into public.notifications(recipient_id, actor_id, kind, post_id, snippet, link)
    values (auth.uid(), 'e120eb67-b254-4008-92d8-08c95c821e9e', 'notice', v_post,
      left('「'||coalesce(nullif(btrim(p_title),''),'작품')||'」 완성작품 인증을 잘 받았어요. knitup 이 사진과 기법을 확인한 뒤 커뮤니티에 올려 드려요. 확인이 끝나면 알려 드릴게요.', 300),
      jsonb_build_object('type','post','id',v_post,'push','0'));
  return v_post;
end $function$;

-- ⑳ 거절된 사실이 신청한 분에게 드러나지 않게(30일이 지나면 지금처럼 다시 받는다)
CREATE OR REPLACE FUNCTION public.guard_friend_request()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if (select count(*) from public.friendships
       where requester_id = new.requester_id and created_at > now() - interval '1 day') >= 10 then
    raise exception '하루에 보낼 수 있는 친구 신청은 10건입니다.' using errcode = 'P0001';
  end if;
  if public.is_blocked(new.requester_id, new.addressee_id)
     or (new.status = 'pending' and public._kept_block(new.requester_id, new.addressee_id)) then
    raise exception '신청할 수 없는 사용자입니다.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.friendships
              where requester_id = new.requester_id and addressee_id = new.addressee_id
                and status = 'declined' and responded_at > now() - interval '30 days') then
    raise exception '지금은 이분께 신청을 보낼 수 없어요. 나중에 다시 시도해 주세요' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.friendships
              where requester_id = new.addressee_id and addressee_id = new.requester_id
                and status in ('pending','accepted')) then
    raise exception '상대가 이미 보낸 신청이 있거나 친구입니다.' using errcode = 'P0001';
  end if;
  -- 30일 지난 거절 기록은 지우고 새 신청을 받는다
  delete from public.friendships
   where requester_id = new.requester_id and addressee_id = new.addressee_id and status = 'declined';
  return new;
end $function$;

-- ㉒ 주최자가 탈퇴하면 아직 안 끝난 모임은 취소로 — 참여자·신청을 기다리던 분에게 알림이 간다
CREATE OR REPLACE FUNCTION public.request_account_deletion()
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare uid uuid := auth.uid(); v_m uuid; v_ids uuid[]; v_fr jsonb; v_vis boolean; v_wave timestamptz; v_until timestamptz := now() + interval '20 days';
begin
  if uid is null then raise exception '로그인이 필요해요'; end if;
  if exists (select 1 from public.account_deletions where user_id = uid) then
    return (select purge_after from public.account_deletions where user_id = uid);
  end if;
  -- 내가 연 아직 안 끝난 모임은 취소로 알리고 닫는다(아무도 모르게 남던 것). 여기서 막혀도 탈퇴는 그대로 된다
  for v_m in select id from public.meetups where created_by = uid and not public._meet_over(id) loop
    begin perform public.cancel_meetup(v_m, '주최자 사정으로 열리지 않게 됐어요'); exception when others then raise warning '[탈퇴] 모임 취소 실패: %', sqlerrm; end;
  end loop;
  select coalesce(array_agg(id), '{}') into v_ids from public.posts where author_id = uid and coalesce(hidden, false) = false;
  update public.posts set hidden = true where id = any(v_ids);
  select coalesce(jsonb_agg(to_jsonb(f)), '[]') into v_fr from public.friendships f where (f.requester_id = uid or f.addressee_id = uid) and f.status <> 'blocked';
  delete from public.friendships where (requester_id = uid or addressee_id = uid) and status <> 'blocked';
  select is_visible, wave_until into v_vis, v_wave from public.profiles where id = uid;
  update public.profiles set deleted_at = now(), is_visible = false, wave_until = null where id = uid;
  insert into public.account_deletions(user_id, purge_after, hidden_post_ids, friendships, was_visible, wave_until)
    values (uid, v_until, v_ids, v_fr, coalesce(v_vis, false), v_wave);
  return v_until;
end $function$;

-- ㉗ 1:1 방에서 나갔다 돌아온 분도 뜨친을 초대할 수 있게 · 비공개 모임은 주최자가 초대
CREATE OR REPLACE FUNCTION public.room_invite(p_room uuid, p_ids uuid[])
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_me uuid := auth.uid(); r public.rooms; v_mt public.meetups; v_other uuid; v_ids uuid[]; v_names text; v_my text; v_room uuid; v_past timestamptz := now() - interval '30 seconds';
  sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e';
begin
  if v_me is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if not public.is_active_user() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into r from public.rooms where id = p_room;
  if r.id is null or not exists (select 1 from public.room_members where room_id = p_room and profile_id = v_me and (left_at is null or r.kind = 'direct')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(array_length(p_ids, 1), 0) = 0 then raise exception '초대할 뜨친을 골라 주세요' using errcode = 'P0001'; end if;
  if array_length(p_ids, 1) > 10 then raise exception '한 번에 10명까지 초대할 수 있어요' using errcode = 'P0001'; end if;
  -- 초대만 되는(비공개) 모임은 주최자가 자기 뜨친을 부른다 — 들어올 길이 이것뿐이다. 그 밖의 모임·클래스·문의 방은 그대로 안 된다
  select * into v_mt from public.meetups where room_id = p_room limit 1;
  if v_mt.id is not null and not v_mt.is_public and v_mt.created_by = v_me and coalesce(v_mt.join_mode, 'open') <> 'apply' then
    if public._meet_over(v_mt.id) then raise exception '이미 끝난 모임이에요' using errcode = 'P0001'; end if;
    if v_mt.capacity is not null and coalesce(v_mt.participant_count, 0) + array_length(p_ids, 1) > v_mt.capacity then raise exception '정원을 넘어요. 남은 자리는 %명이에요', greatest(0, v_mt.capacity - coalesce(v_mt.participant_count, 0)) using errcode = 'P0001'; end if;
  elsif coalesce(r.inquiry, false) or v_mt.id is not null or exists (select 1 from public.shop_posts where room_id = p_room) then
    raise exception '이 대화방에는 초대할 수 없어요' using errcode = 'P0001';
  end if;
  if r.kind = 'direct' then
    select profile_id into v_other from public.room_members where room_id = p_room and profile_id <> v_me limit 1;
    if v_other is null or v_other = sup or public.test_wall(v_me, v_other)
       or not exists (select 1 from public.profiles where id = v_other and suspended_at is null and deleted_at is null)
       or not exists (select 1 from public.friendships f where f.status = 'accepted'
                      and ((f.requester_id = v_me and f.addressee_id = v_other) or (f.requester_id = v_other and f.addressee_id = v_me))) then
      raise exception '뜨친과의 대화방에서만 초대할 수 있어요' using errcode = 'P0001';
    end if;
  end if;

  select array_agg(p.id order by p.nickname), string_agg(p.nickname, ', ' order by p.nickname) into v_ids, v_names
  from public.profiles p
  where p.id = any(p_ids) and p.id <> v_me and p.id is distinct from v_other and p.id <> sup
    and p.suspended_at is null and p.deleted_at is null
    and not public.test_wall(v_me, p.id)
    and exists (select 1 from public.friendships f where f.status = 'accepted'
                and ((f.requester_id = v_me and f.addressee_id = p.id) or (f.requester_id = p.id and f.addressee_id = v_me)))
    and not exists (select 1 from public.room_members m where m.room_id = p_room and m.profile_id = p.id and m.left_at is null)   -- 이미 있는 분(1:1 에서는 상대)
    and not exists (select 1 from public.room_members m join public.friendships f on f.status = 'blocked'
                      and ((f.requester_id = m.profile_id and f.addressee_id = p.id) or (f.requester_id = p.id and f.addressee_id = m.profile_id))
                    where m.room_id = p_room and m.left_at is null);   -- 방에 있는 누군가와 서로 차단한 사이
  if v_ids is null then raise exception '초대할 수 있는 분이 없어요' using errcode = 'P0001'; end if;

  select coalesce(nickname, '이웃') into v_my from public.profiles where id = v_me;
  if r.kind = 'direct' then
    v_room := gen_random_uuid();
    insert into public.rooms(id, kind, created_by) values (v_room, 'group', v_me);
    insert into public.room_members(room_id, profile_id) values (v_room, v_me);
    insert into public.room_members(room_id, profile_id, last_read_at) values (v_room, v_other, v_past);
    insert into public.room_members(room_id, profile_id, last_read_at) select v_room, x, v_past from unnest(v_ids) x;
    select (select nickname from public.profiles where id = v_other)||', '||v_names into v_names;
    insert into public.messages(room_id, sender_id, body, card)
      values (v_room, v_me, v_my||' 님이 '||v_names||' 님과 단체방을 만들었어요', jsonb_build_object('type', 'invite', 'ids', to_jsonb(array_prepend(v_other, v_ids)), 'made', true));
  else
    v_room := p_room;
    insert into public.room_members(room_id, profile_id, last_read_at) select v_room, x, v_past from unnest(v_ids) x
      on conflict (room_id, profile_id) do update set left_at = null, archived_at = null, joined_at = now(), last_read_at = v_past;
    insert into public.messages(room_id, sender_id, body, card)
      values (v_room, v_me, v_my||' 님이 '||v_names||' 님을 초대했어요', jsonb_build_object('type', 'invite', 'ids', to_jsonb(v_ids)));
  end if;
  return v_room;
end $function$;

-- ㉛ 클래스를 지우면 신청한 분·확정된 분에게 알린다(이미 끝난 클래스는 알리지 않음). 채팅방에도 한 줄
create or replace function public._class_gone() returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare v_uid uuid := auth.uid(); v_ts timestamptz; v_days int := 0;
begin
  if v_uid is null then return old; end if;
  begin v_ts := (old.extra->>'starts_at')::timestamptz; v_days := case when old.extra->>'type' = 'course' then greatest(1, coalesce((old.extra->>'sessions')::int, 1)) * case when old.extra->>'cycle' = 'biweekly' then 14 else 7 end else 0 end;
  exception when others then v_ts := null; end;
  if v_ts is not null and v_ts + make_interval(days => v_days, hours => 6) < now() then return old; end if;
  insert into public.notifications(recipient_id, actor_id, kind, snippet, link)
    select a.profile_id, v_uid, 'notice', left('「' || left(old.title, 40) || '」 클래스가 취소됐어요' || case when a.paid_at is not null then '. 입금하신 금액은 클래스 채팅방에서 돌려받을 방법을 확인해 주세요' when a.status = 'accepted' then '. 자세한 것은 클래스 채팅방에서 물어봐 주세요' else '' end, 200),
           case when a.status = 'accepted' and old.room_id is not null then jsonb_build_object('type','view','view','chats','room',old.room_id) end
      from public.class_applications a where a.post_id = old.id and a.status in ('applied','accepted') and a.profile_id <> v_uid;
  if old.room_id is not null and exists (select 1 from public.room_members m where m.room_id = old.room_id and m.profile_id = v_uid and m.left_at is null) then
    insert into public.messages(room_id, sender_id, body) values (old.room_id, v_uid, '❌ 클래스 "' || left(old.title, 40) || '" 이(가) 취소됐어요');
  end if;
  return old;
end $function$;
revoke all on function public._class_gone() from public, anon, authenticated;
drop trigger if exists shop_posts_class_gone on public.shop_posts;
create trigger shop_posts_class_gone before delete on public.shop_posts for each row when (old.kind = 'class') execute function public._class_gone();

-- ㉝ 취소했다 다시 신청하면 입금 확인은 처음부터
CREATE OR REPLACE FUNCTION public.apply_class(p_post uuid, p_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare uid uuid := auth.uid(); sp public.shop_posts; host uuid; ex public.class_applications; n_acc integer; mx integer; starts timestamptz;
begin
  if uid is null then raise exception '로그인이 필요해요'; end if;
  select * into sp from public.shop_posts where id = p_post;
  if sp.id is null or sp.kind <> 'class' or sp.hidden then raise exception '클래스를 찾을 수 없어요'; end if;
  host := public.class_host(p_post);
  if host = uid then raise exception '내가 연 클래스에는 신청할 수 없어요'; end if;
  starts := nullif(sp.extra->>'starts_at','')::timestamptz;
  if starts is not null and starts < now() then raise exception '이미 시작한 클래스예요'; end if;
  if sp.ends_at is not null and sp.ends_at < now() then raise exception '모집이 마감됐어요'; end if;
  select * into ex from public.class_applications where post_id = p_post and profile_id = uid;
  if ex.id is not null and ex.status in ('applied','accepted') then raise exception '이미 신청했어요'; end if;
  if ex.id is not null and ex.status = 'rejected' then raise exception '이 클래스는 다시 신청할 수 없어요'; end if;
  if ex.id is not null then update public.class_applications set status = 'applied', note = left(p_note, 300), created_at = now(), decided_at = null, host_note = null, paid_at = null where id = ex.id;
  else insert into public.class_applications(post_id, profile_id, note) values (p_post, uid, left(p_note, 300)); end if;
  mx := nullif(sp.extra->>'max','')::int; select count(*) into n_acc from public.class_applications where post_id = p_post and status = 'accepted';
  insert into public.notifications(recipient_id, actor_id, kind, snippet, link)
    values (host, uid, 'notice', format('「%s」 클래스에 신청이 왔어요 (%s). 눌러서 확정해 주세요', left(sp.title, 40), (select nickname from public.profiles where id = uid)), jsonb_build_object('type','class_manage','id',p_post));
  return jsonb_build_object('ok', true, 'accepted', n_acc, 'max', mx);
end $function$;

-- 54 가입일은 처음 가입한 날 그대로(프로필을 고칠 때마다 오늘로 바뀌던 것 — 깔린 앱도 함께 막힌다)
--    ① 이미 가입한 분에게 가입 화면이 잘못 떠서 다시 가입해도(옛 앱) 닉네임·소개·MBTI·가능 시간·경력은 지워지지 않는다.
--       가입 저장만 terms_agreed_at 과 onboarded_at 을 함께 보낸다(프로필 고치기·약관 동의 창은 둘 중 하나만)
create or replace function public._profile_keep_joined() returns trigger language plpgsql set search_path to 'public' as $function$
begin
  if current_user <> 'authenticated' or old.onboarded_at is null then return new; end if;
  if new.onboarded_at is distinct from old.onboarded_at and new.terms_agreed_at is distinct from old.terms_agreed_at then
    new.nickname := old.nickname; new.bio := old.bio; new.mbti := old.mbti; new.available := old.available; new.experience := old.experience;
  end if;
  new.onboarded_at := old.onboarded_at;
  return new;
end $function$;
revoke all on function public._profile_keep_joined() from public, anon;
drop trigger if exists profiles_a_keep_joined on public.profiles;
create trigger profiles_a_keep_joined before update of onboarded_at on public.profiles for each row execute function public._profile_keep_joined();

-- 63 이미 지워진 글을 고치려 하면 그렇게 알린다
CREATE OR REPLACE FUNCTION public.edit_post(p_post uuid, p_body text, p_photos text[], p_mentions uuid[] DEFAULT NULL::uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r public.posts; v_body text := nullif(btrim(coalesce(p_body,'')),''); v_photos text[] := coalesce(p_photos,'{}'); v_until timestamptz;
begin
  if auth.uid() is null then raise exception '로그인이 필요해요'; end if;
  if not public.is_active_user() then raise exception '지금은 글을 고칠 수 없어요'; end if;
  select post_restricted_until into v_until from public.profiles where id = auth.uid();
  if v_until is not null and v_until > now() then raise exception '글쓰기가 제한된 동안에는 고칠 수 없어요'; end if;
  select * into r from public.posts where id = p_post and author_id = auth.uid() for update;
  if not found and not exists (select 1 from public.posts where id = p_post) then raise exception '이미 지워진 글이에요'; end if;
  if r.id is null then raise exception '내 글만 고칠 수 있어요'; end if;
  if r.parent_id is not null then raise exception '댓글은 고칠 수 없어요'; end if;
  if r.meetup_id is not null then raise exception '모임 글은 모임 화면에서 고쳐 주세요'; end if;
  if r.work_id is not null then raise exception '완성작품 인증은 완성작품 인증 수정에서 고쳐 주세요'; end if;
  if exists (select 1 from public.ddeuchin_claims c where c.post_id = p_post) then raise exception '이벤트에 접수된 글은 고칠 수 없어요'; end if;
  if cardinality(v_photos) > 4 then raise exception '사진은 4장까지예요'; end if;
  if v_body is null and cardinality(v_photos) = 0 then raise exception '내용이나 사진을 넣어 주세요'; end if;
  if not public._post_photo_ok(v_photos, r.photos) then raise exception '사진을 다시 올려 주세요'; end if;
  update public.posts set body = v_body, photos = v_photos,
      mentions = case when p_mentions is null then mentions else array(select distinct m from unnest(p_mentions) m where m is not null limit 20) end,
      edited_at = now(), mod_scanned_at = null
    where id = p_post;
  begin perform public.jigi_call('scan'); exception when others then null; end;
end $function$;
CREATE OR REPLACE FUNCTION public.edit_work(p_post uuid, p_title text, p_note text, p_photos text[], p_add_techniques text[] DEFAULT '{}'::text[], p_add_custom text[] DEFAULT '{}'::text[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r public.posts; w public.works; v_title text := nullif(btrim(coalesce(p_title,'')),''); v_note text := nullif(btrim(coalesce(p_note,'')),'');
  v_photos text[] := coalesce(p_photos,'{}'); v_known text[]; v_custom text[]; v_until timestamptz;
begin
  if auth.uid() is null then raise exception '로그인이 필요해요'; end if;
  if not public.is_active_user() then raise exception '지금은 글을 고칠 수 없어요'; end if;
  select post_restricted_until into v_until from public.profiles where id = auth.uid();
  if v_until is not null and v_until > now() then raise exception '글쓰기가 제한된 동안에는 고칠 수 없어요'; end if;
  select * into r from public.posts where id = p_post and author_id = auth.uid() for update;
  if not found and not exists (select 1 from public.posts where id = p_post) then raise exception '이미 지워진 글이에요'; end if;
  if r.id is null or r.work_id is null then raise exception '내 완성작품 인증만 고칠 수 있어요'; end if;
  select * into w from public.works where id = r.work_id and profile_id = auth.uid() for update;
  if not found then raise exception '내 완성작품 인증만 고칠 수 있어요'; end if;
  if w.event_id is not null or exists (select 1 from public.ddeuchin_claims c where c.post_id = p_post) then raise exception '이벤트에 접수된 글은 고칠 수 없어요'; end if;
  if v_title is null then raise exception '작품 이름을 적어 주세요'; end if;
  if cardinality(v_photos) = 0 then raise exception '작품 사진이 필요해요'; end if;
  if cardinality(v_photos) > 4 then raise exception '사진은 4장까지예요'; end if;
  if not public._post_photo_ok(v_photos, r.photos || coalesce(w.photos,'{}')) then raise exception '사진을 다시 올려 주세요'; end if;
  v_custom := array(select distinct x from (select unnest(coalesce(w.custom_techniques,'{}')) x union all
               select left(btrim(x),30) from unnest(coalesce(p_add_custom,'{}')) x where btrim(x) <> '') q limit 20);
  if public.contains_banned(v_title) or public.contains_banned(array_to_string(v_custom,' ')) then raise exception '커뮤니티 가이드라인에 맞지 않는 표현이 있어요'; end if;
  v_known := array(select t.id from public.techniques t where t.id = any(coalesce(w.techniques,'{}') || coalesce(p_add_techniques,'{}')) order by t.sort);
  update public.works set title = v_title, note = v_note, photos = v_photos, photo_url = v_photos[1], techniques = v_known, custom_techniques = v_custom where id = w.id;
  update public.posts set body = coalesce(v_note, v_title), photos = v_photos, edited_at = now(), mod_scanned_at = null where id = p_post;
  begin perform public.jigi_call('scan'); exception when others then null; end;
end $function$;

-- 270. (2027-01-02) 콘솔 오류 점검에서 찾은 것 둘. 서버의 마이그레이션 이름 s270_console_fixes
-- ① 콘솔에서 모임을 지우면 참여자(와 확정을 기다리던 분)에게도 알림. 지난 모임은 개설자에게만, 알림 없이 지우기(p_notify=false)는 그대로 아무에게도 안 감.
--    삭제 사유는 개설자에게만 간다(참여자에게는 적지 않는다).
create or replace function public.admin_delete_meetup(p_meetup uuid, p_reason text, p_notify boolean)
 returns void language plpgsql security definer set search_path to 'public' as $function$
declare m public.meetups;
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다'; end if;
  select * into m from public.meetups where id = p_meetup;
  perform public.admin_log('delete_meetup', 'meetup', p_meetup::text, jsonb_build_object('reason', p_reason, 'notify', p_notify));
  if p_notify and m.id is not null then
    perform public.mod_notify_delete(m.created_by, '모임', p_reason);
    if m.starts_at > now() or m.repeat <> 'once' then
      insert into public.notifications(recipient_id, actor_id, kind, snippet, link)
        select q.pid, 'e120eb67-b254-4008-92d8-08c95c821e9e', 'notice',
               '참여하신 모임 「' || left(m.title, 60) || '」이(가) 취소됐어요. 궁금한 점은 마이 › 설정 › 지기에게 말하기로 물어봐 주세요.', jsonb_build_object('type','view','view','support')
        from (select rm.profile_id pid from public.room_members rm where rm.room_id = m.room_id and rm.left_at is null
              union select a.profile_id from public.meetup_applications a where a.meetup_id = m.id and a.status = 'applied') q
        where q.pid is distinct from m.created_by and q.pid <> auth.uid() and q.pid <> 'e120eb67-b254-4008-92d8-08c95c821e9e';
    end if;
  end if;
  update public.notifications set meetup_id = null where meetup_id = p_meetup;
  delete from public.posts where meetup_id = p_meetup or review_of = p_meetup;
  delete from public.meetups where id = p_meetup;
end $function$;
revoke all on function public.admin_delete_meetup(uuid, text, boolean) from public, anon;
grant execute on function public.admin_delete_meetup(uuid, text, boolean) to authenticated, service_role;

-- ② 예약한 공지 카드를 손으로 켜거나 끄면 남은 예약(on_at)은 지운다 — 미리 켰다 끈 카드가 예약일에 다시 켜지던 것
create or replace function public.admin_home_notices_toggle(p_id text, p_active boolean)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare v jsonb; n jsonb; k text; hit boolean := false; last jsonb;
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다'; end if;
  foreach k in array array['home_notices','home_notices_v2'] loop
    select value into v from public.app_config where key = k for update;
    if v is null or jsonb_typeof(v) <> 'array' or not exists (select 1 from jsonb_array_elements(v) e where e->>'id' = p_id) then continue; end if;
    select jsonb_agg(case when e->>'id' = p_id then (e - 'on_at') || jsonb_build_object('active', coalesce(p_active, false)) else e end order by ord) into n
      from jsonb_array_elements(v) with ordinality as t(e, ord);
    update public.app_config set value = n, updated_at = now() where key = k;
    hit := true; last := n;
  end loop;
  if not hit then raise exception '공지를 찾을 수 없어요'; end if;
  perform public.admin_log('home_notices_toggle', 'app_config', 'home_notices', jsonb_build_object('id', p_id, 'active', coalesce(p_active, false)));
  return last;
end $function$;
revoke all on function public.admin_home_notices_toggle(text, boolean) from public, anon;
grant execute on function public.admin_home_notices_toggle(text, boolean) to authenticated, service_role;

-- 271. (268 은 앱 오류 고치기 — 다른 브랜치, 이 절의 서버 마이그레이션 이름은 s268_seat_profile) 내 정보 불러오기 · 함께 뜨기 자리 확인 (2027-01-02 대표 "2번 5번도 시작해", 되돌리기 supabase/seat_profile_271_rollback.sql)
-- 더하기만 한다 — 깔린 앱이 쓰는 길은 그대로. 되돌리기는 seat_profile_271_rollback.sql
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

-- 272. 회원 신고 세 번: 자동 정지 → 대표 확인 (2027-01-02 적용, 서버의 마이그레이션 이름 s272_report_confirm, 되돌리기 supabase/report_confirm_272_rollback.sql)
-- schema 272 (2027-01-02 대표 "신고 세번이 쌓이면, 대표에게 알림을 줘서 꼭 확인 받도록 할 것.")
-- 회원 신고가 세 명에게서 쌓여도 저절로 정지하지 않는다 — 대표 텔레그램으로 알리고, 정지는 콘솔 › 신고함에서 사람이 정한다.
-- 이미 정지된 회원은 그대로. 글 신고 3건 자동 숨김(post_reports_apply)은 바꾸지 않는다. 되돌리기 report_confirm_272_rollback.sql
create table if not exists public.report_alerts (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  sent_at timestamptz not null default now(),
  cnt int not null
);
alter table public.report_alerts enable row level security;
revoke all on public.report_alerts from anon, authenticated;
grant all on public.report_alerts to service_role;

create or replace function public.handle_report() returns trigger
 language plpgsql security definer set search_path to 'public' as $function$
declare n int; last_sent timestamptz; nick text; why text;
begin
  begin
    perform pg_advisory_xact_lock(hashtextextended('report:'||new.reported_id::text, 0));   -- 동시에 들어와도 세 번째를 놓치지 않게
    select count(*) into n from public.reports where reported_id = new.reported_id;
    if n < 3 then return new; end if;
    select coalesce(nullif(btrim(nickname), ''), '이름 없는 회원') into nick from public.profiles
      where id = new.reported_id and suspended_at is null and deleted_at is null;
    if not found then return new; end if;
    -- 한 번 알린 뒤에는, 그 뒤에 대표가 확인(무시·정지 해제)한 적이 있고 다시 신고가 들어왔을 때만 또 알린다
    select sent_at into last_sent from public.report_alerts where profile_id = new.reported_id;
    if last_sent is not null and not exists (select 1 from public.reports where reported_id = new.reported_id and reviewed_at > last_sent) then return new; end if;
    select string_agg(k || ' ' || c || '번', ' · ' order by c desc, k) into why from (
      select case reason::text when 'spam' then '스팸·광고' when 'harassment' then '괴롭힘·불쾌한 언행' when 'inappropriate' then '부적절한 내용' when 'fake' then '사칭·허위 프로필' else '기타' end k, count(*) c
        from public.reports where reported_id = new.reported_id group by 1) z;
    insert into public.report_alerts(profile_id, sent_at, cnt) values (new.reported_id, clock_timestamp(), n)
      on conflict (profile_id) do update set sent_at = excluded.sent_at, cnt = excluded.cnt;
    insert into public.jigi_reminders(due_at, text) values (now(),
      '[회원 신고 · 대표 확인 필요] '||nick||' 님에게 서로 다른 회원의 신고가 '||n||'번 쌓였습니다.'||E'\n이유: '||why||E'\n\n'||
      '자동으로 정지하지 않았습니다. 콘솔 › 신고함에서 내용을 보고 [정지] 또는 [무시]를 정해 주세요. 정하실 때까지 아침 브리핑에 계속 나옵니다.'||E'\n'||
      'https://yesbeyesnono.github.io/knit-neighbors/admin.html#reports');
    perform public.jigi_remind_call('tick');   -- 5분 예약을 기다리지 않고 바로
  exception when others then
    begin perform public.srv_err_put('report', 'handle_report '||sqlstate, sqlerrm); exception when others then null; end;   -- 알림이 실패해도 신고는 남는다
  end;
  return new;
end $function$;
revoke all on function public.handle_report() from public, anon, authenticated;

-- 아침 브리핑: 세 번 이상 신고됐는데 아직 확인하지 않은 회원
create or replace function public.report_wait_text() returns text
 language sql stable security definer set search_path to 'public' as $function$
  select case when count(*) = 0 then '' else '■ 확인을 기다리는 회원 신고(세 번 이상): '||count(*)||'명 — '||string_agg(nick||' '||n||'번', ', ' order by n desc, nick)||E'\n콘솔 › 신고함에서 [정지] 또는 [무시]를 정해 주세요.' end
  from (select coalesce(nullif(btrim(p.nickname), ''), '이름 없는 회원') nick, count(*) n from public.reports r join public.profiles p on p.id = r.reported_id
         where p.suspended_at is null and p.deleted_at is null group by p.id, p.nickname having count(*) >= 3 and count(*) filter (where r.reviewed_at is null) > 0) z
$function$;
revoke all on function public.report_wait_text() from public, anon, authenticated;
grant execute on function public.report_wait_text() to service_role;

create or replace function public.schedule_today_text() returns text
 language plpgsql stable security definer set search_path to 'public' as $function$
declare a text := ''; b text := ''; r text := '';
begin
  begin r := coalesce(public.report_wait_text(), ''); exception when others then r := ''; end;
  begin a := coalesce(public.schedule_today_core(), ''); exception when others then a := ''; end;
  begin b := coalesce(public.err_brief_text(), ''); exception when others then b := ''; end;
  return concat_ws(E'\n\n', nullif(r, ''), nullif(a, ''), nullif(b, ''));
end $function$;

-- ============================================================
-- 273. 모임 후기 요청을 휴대폰 푸시로도 (2027-01-02 적용, 서버의 마이그레이션 이름 s273_review_push, 되돌리기 supabase/review_push_273_rollback.sql)
-- ============================================================
--   활동 목록의 알림은 지금 그대로(push='0' 이라 알림 트리거는 푸시를 보내지 않음) + 푸시만 이 표를 거쳐 한 번
--   밤 9시~아침 8시에는 표에 남겨 두었다가 8시 뒤 첫 remind-tick(8시 2분)에 보냄 · 보내는 순간에 자격을 다시 봄
create table if not exists public.review_push (
  notification_id uuid primary key references public.notifications(id) on delete cascade,
  meetup_id uuid not null references public.meetups(id) on delete cascade,   -- 모임을 취소(지움)하면 기다리던 푸시도 사라짐
  queued_at timestamptz not null default now()
);
alter table public.review_push enable row level security;
revoke all on public.review_push from public, anon, authenticated;
grant all on public.review_push to service_role;
create index if not exists review_push_meetup on public.review_push(meetup_id);

create or replace function public.review_push_send() returns integer
 language plpgsql security definer set search_path to 'public' as $function$
declare q record; n int := 0;
begin
  if public.cheer_quiet() then return 0; end if;
  for q in
    with t as (select notification_id from public.review_push order by queued_at limit 200 for update skip locked)
    delete from public.review_push p using t where p.notification_id = t.notification_id returning p.*
  loop
    continue when q.queued_at < now() - interval '24 hours';   -- 오래 밀린 것은 보내지 않음
    continue when not exists (
      select 1 from public.notifications x
        join public.profiles p on p.id = x.recipient_id and p.deleted_at is null and p.suspended_at is null
        join public.meetups m on m.id = q.meetup_id and not coalesce(m.hidden, false)
             and m.starts_at + make_interval(mins => coalesce(m.duration_min, 120)) < now()   -- 그사이 날짜를 미룬 모임 제외
        join public.room_members rm on rm.room_id = m.room_id and rm.profile_id = x.recipient_id and rm.left_at is null
       where x.id = q.notification_id
         and not exists (select 1 from public.posts r where r.review_of = m.id and r.author_id = x.recipient_id)
         and exists (select 1 from public.device_tokens d where d.profile_id = x.recipient_id and d.disabled_at is null));
    perform public._push_post(q.notification_id); n := n + 1;
  end loop;
  return n;
end $function$;
revoke all on function public.review_push_send() from public, anon, authenticated;
grant execute on function public.review_push_send() to service_role;

create or replace function public.remind_tick() returns integer
 language plpgsql security definer set search_path to 'public' as $function$
declare r record; n int := 0;
begin
  for r in select m.*, rm.profile_id uid from public.meetups m join public.room_members rm on rm.room_id = m.room_id
      where m.starts_at + make_interval(mins => coalesce(m.duration_min, 120)) + interval '2 hours' between now() - interval '40 minutes' and now() loop
    if public.cheer_send(r.uid, format('d2:%s', r.id), format('''%s'' 어땠어요? 후기를 남기면 다음 모임에 도움이 돼요.', r.title), jsonb_build_object('type','meetup','id', r.id, 'push','0'), 'remind') then
      n := n + 1;
      begin   -- 푸시 쪽이 실패해도 활동 목록의 알림은 남는다
        insert into public.review_push(notification_id, meetup_id)
          select x.id, r.id from public.notifications x
           where x.recipient_id = r.uid and x.kind = 'remind' and x.link->>'type' = 'meetup' and x.link->>'id' = r.id::text and x.created_at = now()
           limit 1 on conflict do nothing;
      exception when others then perform public.srv_err_put('push', 'remind_tick '||sqlstate, sqlerrm);
      end;
    end if;
  end loop;
  begin perform public.review_push_send();
  exception when others then perform public.srv_err_put('push', 'review_push_send '||sqlstate, sqlerrm);
  end;
  return n;
end $function$;
revoke all on function public.remind_tick() from public, anon, authenticated;
grant execute on function public.remind_tick() to service_role;
