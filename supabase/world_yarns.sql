-- 246. 해외 실 사전(서버 마이그레이션 이름은 s245_world_yarns) (2026-12-26 대표 "관리자 콘솔에서 확인이 되도록" · "제대로 만들어. 바로")
--   목적: 한국 도안의 실을 일본·유럽 등 현지에서 살 수 있는 실로 바꿔 보여 주기. 지금은 콘솔(관리자)에서 보기만.
--   world_yarns / world_yarn_colors: 한국 실 사전(yarn_catalog)과 같은 칸(굵기 7단계 · 소재 한국어 이름 · 촉감 · 맞는 작품 · 시즌 · 색 17계열).
--     규격(g·m·바늘·게이지)은 출처 그대로, 촉감·맞는 작품·시즌·색 계열은 추정(est). 사진은 비공개 R2 보관함의 자리(img)와 출처 주소(img_url).
--   회원 앱·지기 AI 와 잇지 않는다. 읽기는 관리자 함수로만, 넣기는 연결 열쇠(world_yarn_put — 서버에는 해시만 jigi_config.world_yarn_key_hash).
--   호환 계산 admin_world_match: 한국 yarn_similar 와 같은 원칙(촉감 같음 + 맞는 작품 겹침이 필수) + 게이지·바늘을 점수에 더함.

create table if not exists public.world_yarns (
  key text primary key, src text not null, country text, brand text, name text, source_url text,
  ball_g numeric, ball_m numeric, m_per_100g numeric, weight_class text, weight_est boolean default false, weight_class_raw text,
  fibers jsonb, fiber_main text, fibers_raw text, texture text, use_tags text[] default '{}', season text, est boolean default true,
  needle_min numeric, needle_max numeric, hook_min numeric, hook_max numeric,
  gauge_st_min numeric, gauge_st_max numeric, gauge_row_min numeric, gauge_row_max numeric,
  needle_raw text, hook_raw text, gauge_raw text, price_raw text, discontinued boolean default false,
  n_colors integer default 0, img text, img_url text, updated_at timestamptz default now());
create index if not exists world_yarns_src_idx on public.world_yarns (src);
create index if not exists world_yarns_country_idx on public.world_yarns (country, texture, m_per_100g);

create table if not exists public.world_yarn_colors (
  yarn_key text not null references public.world_yarns(key) on delete cascade, ord integer not null,
  no text, name text, img text, img_url text, hex text[], mode text, family text,
  primary key (yarn_key, ord));
create index if not exists world_yarn_colors_family_idx on public.world_yarn_colors (family);

alter table public.world_yarns enable row level security;
alter table public.world_yarn_colors enable row level security;
revoke all on public.world_yarns, public.world_yarn_colors from anon, authenticated;
grant all on public.world_yarns, public.world_yarn_colors to service_role;

-- 넣기: 노트북의 tools/yarn_world/db_put.py 가 연결 열쇠와 함께 부른다
create or replace function public.world_yarn_put(p_key text, p_kind text, p_rows jsonb)
 returns integer language plpgsql security definer set search_path to 'public'
as $function$
declare n integer := 0; h text := (select value from jigi_config where key = 'world_yarn_key_hash');
begin
  if h is null or p_key is null or encode(sha256(convert_to(p_key, 'utf8')), 'hex') <> h then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 2000 then raise exception 'bad rows'; end if;
  if p_kind = 'yarns' then
    insert into world_yarns as w (key, src, country, brand, name, source_url, ball_g, ball_m, m_per_100g, weight_class, weight_est,
      weight_class_raw, fibers, fiber_main, fibers_raw, texture, use_tags, season, est, needle_min, needle_max, hook_min, hook_max,
      gauge_st_min, gauge_st_max, gauge_row_min, gauge_row_max, needle_raw, hook_raw, gauge_raw, price_raw, discontinued, n_colors, img, img_url, updated_at)
    select r.key, r.src, r.country, r.brand, r.name, r.source_url, r.ball_g, r.ball_m, r.m_per_100g, r.weight_class, coalesce(r.weight_est, false),
      r.weight_class_raw, r.fibers, r.fiber_main, r.fibers_raw, r.texture, coalesce(r.use_tags, '{}'), r.season, coalesce(r.est, true),
      r.needle_min, r.needle_max, r.hook_min, r.hook_max, r.gauge_st_min, r.gauge_st_max, r.gauge_row_min, r.gauge_row_max,
      r.needle_raw, r.hook_raw, r.gauge_raw, r.price_raw, coalesce(r.discontinued, false), coalesce(r.n_colors, 0), r.img, r.img_url, now()
    from jsonb_to_recordset(p_rows) as r(key text, src text, country text, brand text, name text, source_url text, ball_g numeric, ball_m numeric,
      m_per_100g numeric, weight_class text, weight_est boolean, weight_class_raw text, fibers jsonb, fiber_main text, fibers_raw text, texture text,
      use_tags text[], season text, est boolean, needle_min numeric, needle_max numeric, hook_min numeric, hook_max numeric,
      gauge_st_min numeric, gauge_st_max numeric, gauge_row_min numeric, gauge_row_max numeric, needle_raw text, hook_raw text, gauge_raw text,
      price_raw text, discontinued boolean, n_colors integer, img text, img_url text)
    where r.key is not null and r.src is not null
    on conflict (key) do update set src = excluded.src, country = excluded.country, brand = excluded.brand, name = excluded.name,
      source_url = excluded.source_url, ball_g = excluded.ball_g, ball_m = excluded.ball_m, m_per_100g = excluded.m_per_100g,
      weight_class = excluded.weight_class, weight_est = excluded.weight_est, weight_class_raw = excluded.weight_class_raw,
      fibers = excluded.fibers, fiber_main = excluded.fiber_main, fibers_raw = excluded.fibers_raw, texture = excluded.texture,
      use_tags = excluded.use_tags, season = excluded.season, est = excluded.est, needle_min = excluded.needle_min, needle_max = excluded.needle_max,
      hook_min = excluded.hook_min, hook_max = excluded.hook_max, gauge_st_min = excluded.gauge_st_min, gauge_st_max = excluded.gauge_st_max,
      gauge_row_min = excluded.gauge_row_min, gauge_row_max = excluded.gauge_row_max, needle_raw = excluded.needle_raw, hook_raw = excluded.hook_raw,
      gauge_raw = excluded.gauge_raw, price_raw = excluded.price_raw, discontinued = excluded.discontinued, n_colors = excluded.n_colors,
      img = excluded.img, img_url = excluded.img_url, updated_at = now();
    get diagnostics n = row_count;
  elsif p_kind = 'colors' then
    insert into world_yarn_colors (yarn_key, ord, no, name, img, img_url, hex, mode, family)
    select r.yarn_key, r.ord, r.no, r.name, r.img, r.img_url, r.hex, r.mode, r.family
    from jsonb_to_recordset(p_rows) as r(yarn_key text, ord integer, no text, name text, img text, img_url text, hex text[], mode text, family text)
    where exists (select 1 from world_yarns w where w.key = r.yarn_key)
    on conflict (yarn_key, ord) do update set no = excluded.no, name = excluded.name, img = excluded.img, img_url = excluded.img_url,
      hex = excluded.hex, mode = excluded.mode, family = excluded.family;
    get diagnostics n = row_count;
  else raise exception 'bad kind';
  end if;
  return n;
end $function$;
revoke all on function public.world_yarn_put(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.world_yarn_put(text, text, jsonb) to anon, service_role;

-- 글로 적힌 바늘("3.5~4.5mm")의 가운데 값(mm)
create or replace function public._wy_mm(p text) returns numeric language sql immutable set search_path to 'public' as $function$
  select case when p ~* 'mm' then (select avg(x[1]::numeric) from regexp_matches(split_part(lower(p), 'mm', 1), '([0-9]+(?:\.[0-9]+)?)', 'g') x where x[1]::numeric between 1 and 25) end;
$function$;
revoke all on function public._wy_mm(text) from public, anon, authenticated;

create or replace function public.admin_world_overview()
 returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'yarns', (select count(*) from world_yarns), 'colors', (select count(*) from world_yarn_colors),
    'photos', (select count(*) from world_yarn_colors where img is not null) + (select count(*) from world_yarns where img is not null),
    'spec', (select count(*) from world_yarns where m_per_100g is not null),
    'brands', coalesce((select jsonb_agg(b order by b->>'country', b->>'brand') from (
      select jsonb_build_object('src', src, 'country', min(country), 'brand', case when count(distinct brand) = 1 then min(brand) else split_part(src, '/', 2) || ' (가게)' end,
        'yarns', count(*), 'colors', sum(n_colors), 'spec', count(*) filter (where m_per_100g is not null),
        'gauge', count(*) filter (where gauge_st_min is not null)) b
      from world_yarns group by src) t), '[]'::jsonb));
end $function$;

create or replace function public.admin_world_yarns(p_src text default null, p_q text default null, p_limit integer default 200)
 returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(t)) from (
    select key, src, country, brand, name, ball_g, ball_m, m_per_100g, weight_class, fibers, fibers_raw, texture, n_colors, img, img_url
    from world_yarns
    where (p_src is null or src = p_src)
      and (coalesce(btrim(p_q), '') = '' or name ilike '%' || btrim(p_q) || '%' or brand ilike '%' || btrim(p_q) || '%')
    order by brand, name limit least(greatest(p_limit, 1), 500)) t), '[]'::jsonb);
end $function$;

create or replace function public.admin_world_yarn(p_key text)
 returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return (select to_jsonb(w) || jsonb_build_object('colors', coalesce((
      select jsonb_agg(jsonb_build_object('no', c.no, 'name', c.name, 'img', c.img, 'img_url', c.img_url, 'hex', c.hex, 'family', c.family, 'mode', c.mode) order by c.ord)
      from world_yarn_colors c where c.yarn_key = w.key), '[]'::jsonb))
    from world_yarns w where w.key = p_key);
end $function$;

-- 호환되는 실: 기준 = 해외 실(p_key) 또는 한국 실 사전의 실(p_catalog). 후보 = 해외 실(p_country 로 나라를 좁힘).
create or replace function public.admin_world_match(p_key text default null, p_catalog uuid default null, p_country text default null,
    p_limit integer default 20, p_family text default null, p_strict boolean default true)
 returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
declare b record;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_key is not null then
    select w.key as bkey, w.country, w.brand, w.name, w.m_per_100g m100, public.yarn_fiber_norm(w.fibers) fibers, w.texture, w.use_tags,
           (w.needle_min + w.needle_max) / 2 needle, (w.gauge_st_min + w.gauge_st_max) / 2 gst, w.weight_class, w.ball_g, w.ball_m
      into b from world_yarns w where w.key = p_key;
  else
    select null::text as bkey, 'KR'::text country, c.brand, c.product as name, c.m_per_100g m100, public.yarn_fiber_norm(c.fibers) fibers, c.texture,
           coalesce(c.use_tags, '{}') use_tags, public._wy_mm(coalesce(c.gauge_knit->>'needle', c.needle_knit)) needle,
           nullif(c.gauge_knit->>'sts', '')::numeric gst, c.weight_class, c.ball_g, c.ball_m
      into b from yarn_catalog c where c.id = p_catalog;
  end if;
  if not found then return null; end if;
  return jsonb_build_object('base', to_jsonb(b), 'list', coalesce((
    select jsonb_agg(to_jsonb(s) order by s.score desc) from (
      select k.*, round((k.fsim * 0.40 + k.ushare * 0.10 + (1 - least(coalesce(k.dpct, 25), 30) / 30) * 0.25
               + (1 - least(coalesce(k.gdiff, 2.5), 5) / 5) * 0.15 + (1 - least(coalesce(k.ndiff, 0.75), 1.5) / 1.5) * 0.10)::numeric, 3) score,
        case when k.fsim >= 0.7 and coalesce(k.dpct, 99) <= 10 and coalesce(k.gdiff, 0) <= 1.5 then '거의 같은 느낌'
             when k.fsim >= 0.5 and coalesce(k.dpct, 99) <= 20 then '비슷한 느낌'
             when k.dpct is null then '재질은 맞아요 · 굵기 확인 필요'
             when k.fsim < 0.5 then '용도는 같지만 소재가 달라요'
             else '재질은 맞아요 · 굵기가 달라요' end verdict,
        (select jsonb_build_object('no', c.no, 'name', c.name, 'img', c.img, 'img_url', c.img_url, 'hex', c.hex)
           from world_yarn_colors c where p_family is not null and c.yarn_key = k.key and c.family = p_family order by c.ord limit 1) color
      from (
        select w.key, w.country, w.brand, w.name, w.ball_g, w.ball_m, w.m_per_100g, w.weight_class, w.fibers, w.fibers_raw, w.texture, w.use_tags,
          w.needle_raw, w.gauge_raw, w.needle_min, w.needle_max, w.gauge_st_min, w.gauge_st_max, w.img, w.img_url, w.source_url, w.n_colors, w.discontinued,
          case when w.fibers is not null and b.fibers is not null and b.fibers <> '{}'::jsonb
               then (select coalesce(sum(least((f.fn->>x)::numeric, (b.fibers->>x)::numeric)), 0) / 100 from jsonb_object_keys(f.fn) x where b.fibers ? x)
               else 0.3 end fsim,
          case when cardinality(b.use_tags) > 0 then (select count(*) from unnest(w.use_tags) u where u = any(b.use_tags))::numeric / cardinality(b.use_tags) else 0.5 end ushare,
          case when w.m_per_100g is not null and b.m100 is not null then round(abs(w.m_per_100g - b.m100) / b.m100 * 100, 1) end dpct,
          case when w.gauge_st_min is not null and b.gst is not null then round(abs((w.gauge_st_min + w.gauge_st_max) / 2 - b.gst), 1) end gdiff,
          case when w.needle_min is not null and b.needle is not null then round(abs((w.needle_min + w.needle_max) / 2 - b.needle), 2) end ndiff
        from world_yarns w, lateral (select public.yarn_fiber_norm(w.fibers) fn) f
        where (b.bkey is null or w.key <> b.bkey)
          and (p_country is null or w.country = p_country)
          and not w.discontinued
          and (not p_strict or b.texture is null or w.texture = b.texture)
          and (not p_strict or cardinality(b.use_tags) = 0 or w.use_tags && b.use_tags)
          and (b.m100 is null or w.m_per_100g is null or abs(w.m_per_100g - b.m100) / b.m100 <= 0.30)
          and (p_family is null or exists (select 1 from world_yarn_colors c where c.yarn_key = w.key and c.family = p_family))
      ) k
      order by score desc limit least(greatest(p_limit, 1), 50)) s), '[]'::jsonb));
end $function$;

-- 한국 실 사전에서 기준 실 고르기(콘솔의 '한국 실에서 시작')
create or replace function public.admin_world_kr_search(p_q text)
 returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(t)) from (
    select c.id, c.brand, c.product, c.ball_g, c.ball_m, c.m_per_100g, c.weight_class, c.texture, c.fiber_main
    from yarn_catalog c where c.merged_into is null and c.m_per_100g is not null
      and (c.product ilike '%' || btrim(p_q) || '%' or c.brand ilike '%' || btrim(p_q) || '%')
    order by c.uses desc nulls last limit 12) t), '[]'::jsonb);
end $function$;

revoke all on function public.admin_world_overview(), public.admin_world_yarns(text, text, integer), public.admin_world_yarn(text),
  public.admin_world_match(text, uuid, text, integer, text, boolean), public.admin_world_kr_search(text) from public, anon;
grant execute on function public.admin_world_overview(), public.admin_world_yarns(text, text, integer), public.admin_world_yarn(text),
  public.admin_world_match(text, uuid, text, integer, text, boolean), public.admin_world_kr_search(text) to authenticated, service_role;
