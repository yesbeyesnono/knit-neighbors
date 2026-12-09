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
