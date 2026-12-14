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
