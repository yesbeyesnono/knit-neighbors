-- 252. 해외 실 시장 자료(2026-12-27 대표 — 대만부터): 파는 곳·원산지·가격 숫자(100g 당)·브랜드 표기 통일·같은 실 묶음(grp)
--      줄은 지우지 않는다 — '실 하나 + 파는 곳 여럿'으로 보여 주기 위한 칸만 더한다. 값은 tools/yarn_world/market.py 가 출처 글에서 읽음
--      원산지·가격은 출처에 적힌 것만. brand_est = 가게가 브랜드를 비워 둔 줄을 상품 이름에서 읽어 채운 것
alter table public.world_yarns
  add column if not exists shop text,
  add column if not exists origin text,
  add column if not exists origin_raw text,
  add column if not exists price_num numeric,
  add column if not exists price_cur text,
  add column if not exists price_set boolean default false,
  add column if not exists price_100g numeric,
  add column if not exists brand_std text,
  add column if not exists brand_est boolean default false,
  add column if not exists grp text,
  add column if not exists grp_n integer;
update public.world_yarns set grp = key, grp_n = 1 where grp is null;
create index if not exists world_yarns_grp on public.world_yarns(grp);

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
      gauge_st_min, gauge_st_max, gauge_row_min, gauge_row_max, needle_raw, hook_raw, gauge_raw, price_raw, discontinued, n_colors, img, img_url,
      shop, origin, origin_raw, price_num, price_cur, price_set, price_100g, brand_std, brand_est, grp, grp_n, updated_at)
    select r.key, r.src, r.country, r.brand, r.name, r.source_url, r.ball_g, r.ball_m, r.m_per_100g, r.weight_class, coalesce(r.weight_est, false),
      r.weight_class_raw, r.fibers, r.fiber_main, r.fibers_raw, r.texture, coalesce(r.use_tags, '{}'), r.season, coalesce(r.est, true),
      r.needle_min, r.needle_max, r.hook_min, r.hook_max, r.gauge_st_min, r.gauge_st_max, r.gauge_row_min, r.gauge_row_max,
      r.needle_raw, r.hook_raw, r.gauge_raw, r.price_raw, coalesce(r.discontinued, false), coalesce(r.n_colors, 0), r.img, r.img_url,
      r.shop, r.origin, r.origin_raw, r.price_num, r.price_cur, coalesce(r.price_set, false), r.price_100g, r.brand_std, coalesce(r.brand_est, false), coalesce(r.grp, r.key), coalesce(r.grp_n, 1), now()
    from jsonb_to_recordset(p_rows) as r(key text, src text, country text, brand text, name text, source_url text, ball_g numeric, ball_m numeric,
      m_per_100g numeric, weight_class text, weight_est boolean, weight_class_raw text, fibers jsonb, fiber_main text, fibers_raw text, texture text,
      use_tags text[], season text, est boolean, needle_min numeric, needle_max numeric, hook_min numeric, hook_max numeric,
      gauge_st_min numeric, gauge_st_max numeric, gauge_row_min numeric, gauge_row_max numeric, needle_raw text, hook_raw text, gauge_raw text,
      price_raw text, discontinued boolean, n_colors integer, img text, img_url text,
      shop text, origin text, origin_raw text, price_num numeric, price_cur text, price_set boolean, price_100g numeric, brand_std text, brand_est boolean, grp text, grp_n integer)
    where r.key is not null and r.src is not null
    on conflict (key) do update set src = excluded.src, country = excluded.country, brand = excluded.brand, name = excluded.name,
      source_url = excluded.source_url, ball_g = excluded.ball_g, ball_m = excluded.ball_m, m_per_100g = excluded.m_per_100g,
      weight_class = excluded.weight_class, weight_est = excluded.weight_est, weight_class_raw = excluded.weight_class_raw,
      fibers = excluded.fibers, fiber_main = excluded.fiber_main, fibers_raw = excluded.fibers_raw, texture = excluded.texture,
      use_tags = excluded.use_tags, season = excluded.season, est = excluded.est, needle_min = excluded.needle_min, needle_max = excluded.needle_max,
      hook_min = excluded.hook_min, hook_max = excluded.hook_max, gauge_st_min = excluded.gauge_st_min, gauge_st_max = excluded.gauge_st_max,
      gauge_row_min = excluded.gauge_row_min, gauge_row_max = excluded.gauge_row_max, needle_raw = excluded.needle_raw, hook_raw = excluded.hook_raw,
      gauge_raw = excluded.gauge_raw, price_raw = excluded.price_raw, discontinued = excluded.discontinued, n_colors = excluded.n_colors,
      img = excluded.img, img_url = excluded.img_url,
      shop = excluded.shop, origin = excluded.origin, origin_raw = excluded.origin_raw, price_num = excluded.price_num, price_cur = excluded.price_cur, price_set = excluded.price_set, price_100g = excluded.price_100g, brand_std = excluded.brand_std, brand_est = excluded.brand_est, grp = excluded.grp, grp_n = excluded.grp_n, updated_at = now();
    get diagnostics n = row_count;
  elsif p_kind = 'colors' then
    insert into world_yarn_colors (yarn_key, ord, no, name, img, img_url, hex, mode, family)
    select r.yarn_key, r.ord, r.no, r.name, r.img, r.img_url, r.hex, r.mode, r.family
    from jsonb_to_recordset(p_rows) as r(yarn_key text, ord integer, no text, name text, img text, img_url text, hex text[], mode text, family text)
    where exists (select 1 from world_yarns w where w.key = r.yarn_key)
    on conflict (yarn_key, ord) do update set no = excluded.no, name = excluded.name, img = excluded.img, img_url = excluded.img_url,
      hex = excluded.hex, mode = excluded.mode, family = excluded.family;
    get diagnostics n = row_count;
  elsif p_kind = 'colors_del' then   -- 색이 아닌 줄(행사 문구 등)로 걸러진 것만 지운다
    delete from world_yarn_colors c using jsonb_to_recordset(p_rows) as r(yarn_key text, ord integer)
     where c.yarn_key = r.yarn_key and c.ord = r.ord;
    get diagnostics n = row_count;
  else raise exception 'bad kind';
  end if;
  return n;
end $function$;

create or replace function public.admin_world_yarns(p_src text default null, p_q text default null, p_limit integer default 200)
 returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(t)) from (
    select key, src, country, brand, name, ball_g, ball_m, m_per_100g, weight_class, fibers, fibers_raw, texture, n_colors, img, img_url, brand_std, shop, origin, price_num, price_cur, price_set, price_100g, grp_n
    from world_yarns
    where (p_src is null or src = p_src)
      and (coalesce(btrim(p_q), '') = '' or name ilike '%' || btrim(p_q) || '%' or brand ilike '%' || btrim(p_q) || '%' or brand_std ilike '%' || btrim(p_q) || '%')
    order by brand, name limit least(greatest(p_limit, 1), 500)) t), '[]'::jsonb);
end $function$;

create or replace function public.admin_world_yarn(p_key text)
 returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return (select to_jsonb(w) || jsonb_build_object('colors', coalesce((
      select jsonb_agg(jsonb_build_object('no', c.no, 'name', c.name, 'img', c.img, 'img_url', c.img_url, 'hex', c.hex, 'family', c.family, 'mode', c.mode) order by c.ord)
      from world_yarn_colors c where c.yarn_key = w.key), '[]'::jsonb),
      'shops', coalesce((select jsonb_agg(jsonb_build_object('key', s.key, 'shop', coalesce(s.shop, s.src), 'name', s.name, 'url', s.source_url,
        'price', s.price_num, 'cur', s.price_cur, 'set', s.price_set, 'p100', s.price_100g) order by s.price_100g nulls last)
      from world_yarns s where s.grp = w.grp), '[]'::jsonb))
    from world_yarns w where w.key = p_key);
end $function$;

create or replace function public.admin_world_match(p_key text default null, p_catalog uuid default null, p_country text default null,
    p_limit integer default 20, p_family text default null, p_strict boolean default true)
 returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
declare b record;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_key is not null then
    select w.key as bkey, w.country, w.brand, w.name, w.m_per_100g m100, public.yarn_fiber_norm(w.fibers) fibers, w.texture, w.use_tags,
           (w.needle_min + w.needle_max) / 2 needle, (w.hook_min + w.hook_max) / 2 hook, (w.gauge_st_min + w.gauge_st_max) / 2 gst, w.weight_class, w.ball_g, w.ball_m
      into b from world_yarns w where w.key = p_key;
  else
    select null::text as bkey, 'KR'::text country, c.brand, c.product as name, c.m_per_100g m100, public.yarn_fiber_norm(c.fibers) fibers, c.texture,
           coalesce(c.use_tags, '{}') use_tags, public._wy_mm(coalesce(c.gauge_knit->>'needle', c.needle_knit)) needle, public._wy_hook_mm(c.needle_crochet) hook,
           coalesce(nullif(c.gauge_knit->>'sts', '')::numeric, coalesce((regexp_match(split_part(c.gauge, '코바늘', 1), '([0-9]+(?:\.[0-9]+)?)\s*코'))[1], (regexp_match(c.gauge, '대바늘.*?([0-9]+(?:\.[0-9]+)?)\s*코'))[1])::numeric) gst, c.weight_class, c.ball_g, c.ball_m
      into b from yarn_catalog c where c.id = p_catalog;
  end if;
  if not found then return null; end if;
  return jsonb_build_object('base', to_jsonb(b), 'list', coalesce((
    select jsonb_agg(to_jsonb(s) order by s.score desc) from (
      select k.*, coalesce((select jsonb_agg(jsonb_build_object('key', s.key, 'shop', coalesce(s.shop, s.src), 'name', s.name, 'url', s.source_url,
        'price', s.price_num, 'cur', s.price_cur, 'set', s.price_set, 'p100', s.price_100g) order by s.price_100g nulls last)
      from world_yarns s where s.grp = k.grp), '[]'::jsonb) shops,
        round((k.fsim * 0.40 + k.ushare * 0.10 + (1 - least(coalesce(k.dpct, least(coalesce(k.ndiff, k.hdiff) * 20, 30), 25), 30) / 30) * 0.25
               + (1 - least(coalesce(k.gdiff, 2.5), 5) / 5) * 0.15 + (1 - least(coalesce(k.ndiff, 0.75), 1.5) / 1.5) * 0.10)::numeric, 3) score,
        case when k.fsim >= 0.7 and coalesce(k.dpct, 99) <= 10 and coalesce(k.gdiff, 0) <= 1.5 then '거의 같은 느낌'
             when k.fsim >= 0.5 and coalesce(k.dpct, 99) <= 20 then '비슷한 느낌'
             when k.dpct is null and k.fsim >= 0.5 and coalesce(k.ndiff, k.hdiff, 9) <= 0.5 then '비슷한 느낌 · 바늘 기준(길이 미표기)'
             when k.dpct is null then '재질은 맞아요 · 굵기 확인 필요'
             when k.fsim < 0.5 then '용도는 같지만 소재가 달라요'
             else '재질은 맞아요 · 굵기가 달라요' end verdict,
        (select jsonb_build_object('no', c.no, 'name', c.name, 'img', c.img, 'img_url', c.img_url, 'hex', c.hex)
           from world_yarn_colors c where p_family is not null and c.yarn_key = k.key and c.family = p_family order by c.ord limit 1) color
      from (
        select w.key, w.country, w.brand, w.name, w.ball_g, w.ball_m, w.m_per_100g, w.weight_class, w.fibers, w.fibers_raw, w.texture, w.use_tags,
          w.needle_raw, w.gauge_raw, w.needle_min, w.needle_max, w.gauge_st_min, w.gauge_st_max, w.img, w.img_url, w.source_url, w.n_colors, w.discontinued, w.grp, w.brand_std, w.origin,
          -- 같은 실을 여러 가게가 팔면 한 줄로(사진·색이 많은 가게를 대표로) — 파는 곳은 shops 에
          row_number() over (partition by w.grp order by (w.img is not null) desc, w.n_colors desc, w.key) gr,
          case when w.fibers is not null and b.fibers is not null and b.fibers <> '{}'::jsonb
               then (select coalesce(sum(least((f.fn->>x)::numeric, (b.fibers->>x)::numeric)), 0) / 100 from jsonb_object_keys(f.fn) x where b.fibers ? x)
               else 0.3 end fsim,
          case when cardinality(b.use_tags) > 0 then (select count(*) from unnest(w.use_tags) u where u = any(b.use_tags))::numeric / cardinality(b.use_tags) else 0.5 end ushare,
          case when w.m_per_100g is not null and b.m100 is not null then round(abs(w.m_per_100g - b.m100) / b.m100 * 100, 1) end dpct,
          case when w.gauge_st_min is not null and b.gst is not null then round(abs((w.gauge_st_min + w.gauge_st_max) / 2 - b.gst), 1) end gdiff,
          case when w.needle_min is not null and b.needle is not null then round(abs((w.needle_min + w.needle_max) / 2 - b.needle), 2) end ndiff,
          case when w.hook_min is not null and b.hook is not null then round(abs((w.hook_min + w.hook_max) / 2 - b.hook), 2) end hdiff
        from world_yarns w, lateral (select public.yarn_fiber_norm(w.fibers) fn) f
        where (b.bkey is null or w.grp is distinct from (select z.grp from world_yarns z where z.key = b.bkey))
          and (p_country is null or w.country = p_country)
          and not w.discontinued
          and (not p_strict or b.texture is null or w.texture = b.texture)
          and (not p_strict or cardinality(b.use_tags) = 0 or w.use_tags && b.use_tags)
          and (b.m100 is null or w.m_per_100g is null or abs(w.m_per_100g - b.m100) / b.m100 <= 0.30)
          -- 기준 실에 길이가 없으면(한국 가게는 길이를 안 적는 곳이 많다) 바늘·코바늘·굵기 단계로 좁힌다
          and (b.m100 is not null or b.needle is null or w.needle_min is null or abs((w.needle_min + w.needle_max) / 2 - b.needle) <= 1.0)
          and (b.m100 is not null or b.needle is not null or b.hook is null or w.hook_min is null or abs((w.hook_min + w.hook_max) / 2 - b.hook) <= 1.0)
          and (b.m100 is not null or b.weight_class is null or w.weight_class is null
               or abs(array_position(array['초극태','극태(Bulky)','병태(Worsted)','합태(DK)','중세(Sport)','합세(Fingering)','레이스·극세'], w.weight_class)
                    - array_position(array['초극태','극태(Bulky)','병태(Worsted)','합태(DK)','중세(Sport)','합세(Fingering)','레이스·극세'], b.weight_class)) <= 1)
          and (p_family is null or exists (select 1 from world_yarn_colors c where c.yarn_key = w.key and c.family = p_family))
      ) k
      where k.gr = 1
      order by score desc limit least(greatest(p_limit, 1), 50)) s), '[]'::jsonb));
end $function$;

-- 나라별 시장 숫자: 같은 실은 한 번만 센다(묶음 기준). 가격은 묶음 상품을 뺀 100g 당 값
create or replace function public.admin_world_market(p_country text)
 returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return (with g as (
      select distinct on (grp) grp, brand_std, origin, weight_class, fiber_main, price_cur,
        (select percentile_cont(0.5) within group (order by z.price_100g) from world_yarns z where z.grp = w.grp and z.price_100g is not null) p
      from world_yarns w where country = p_country order by grp, (origin is not null) desc, n_colors desc)
    select jsonb_build_object('rows', (select count(*) from world_yarns where country = p_country), 'yarns', (select count(*) from g),
      'cur', (select price_cur from world_yarns where country = p_country and price_cur is not null group by 1 order by count(*) desc limit 1),
      'price', (select jsonb_build_object('n', count(p), 'p25', percentile_cont(0.25) within group (order by p), 'p50', percentile_cont(0.5) within group (order by p),
                 'p75', percentile_cont(0.75) within group (order by p)) from g where p is not null),
      'by_weight', (select jsonb_agg(t order by t.n desc) from (select weight_class k, count(*) n, percentile_cont(0.5) within group (order by p) p50 from g group by 1) t),
      'by_fiber', (select jsonb_agg(t order by t.n desc) from (select fiber_main k, count(*) n, percentile_cont(0.5) within group (order by p) p50 from g group by 1) t),
      'by_origin', (select jsonb_agg(t order by t.n desc) from (select origin k, count(*) n, percentile_cont(0.5) within group (order by p) p50 from g group by 1) t),
      'by_brand', (select jsonb_agg(t order by t.n desc) from (select brand_std k, count(*) n, percentile_cont(0.5) within group (order by p) p50 from g group by 1 order by 2 desc limit 40) t)));
end $function$;

revoke all on function public.world_yarn_put(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.world_yarn_put(text, text, jsonb) to anon, service_role;
revoke all on function public.admin_world_yarns(text, text, integer), public.admin_world_yarn(text), public.admin_world_market(text),
  public.admin_world_match(text, uuid, text, integer, text, boolean) from public, anon;
grant execute on function public.admin_world_yarns(text, text, integer), public.admin_world_yarn(text), public.admin_world_market(text),
  public.admin_world_match(text, uuid, text, integer, text, boolean) to authenticated, service_role;
