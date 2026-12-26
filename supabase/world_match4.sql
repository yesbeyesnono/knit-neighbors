-- 251. (250 을 고침) 해외 실 호환: 한국 실의 글로 적힌 게이지도 계산에 쓰되 **코바늘 게이지는 대바늘 게이지로 쓰지 않는다**(2026-12-26) — '코바늘' 앞의 첫 '코' 숫자, 없으면 '대바늘' 뒤의 첫 '코' 숫자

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
      select k.*, round((k.fsim * 0.40 + k.ushare * 0.10 + (1 - least(coalesce(k.dpct, least(coalesce(k.ndiff, k.hdiff) * 20, 30), 25), 30) / 30) * 0.25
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
          w.needle_raw, w.gauge_raw, w.needle_min, w.needle_max, w.gauge_st_min, w.gauge_st_max, w.img, w.img_url, w.source_url, w.n_colors, w.discontinued,
          case when w.fibers is not null and b.fibers is not null and b.fibers <> '{}'::jsonb
               then (select coalesce(sum(least((f.fn->>x)::numeric, (b.fibers->>x)::numeric)), 0) / 100 from jsonb_object_keys(f.fn) x where b.fibers ? x)
               else 0.3 end fsim,
          case when cardinality(b.use_tags) > 0 then (select count(*) from unnest(w.use_tags) u where u = any(b.use_tags))::numeric / cardinality(b.use_tags) else 0.5 end ushare,
          case when w.m_per_100g is not null and b.m100 is not null then round(abs(w.m_per_100g - b.m100) / b.m100 * 100, 1) end dpct,
          case when w.gauge_st_min is not null and b.gst is not null then round(abs((w.gauge_st_min + w.gauge_st_max) / 2 - b.gst), 1) end gdiff,
          case when w.needle_min is not null and b.needle is not null then round(abs((w.needle_min + w.needle_max) / 2 - b.needle), 2) end ndiff,
          case when w.hook_min is not null and b.hook is not null then round(abs((w.hook_min + w.hook_max) / 2 - b.hook), 2) end hdiff
        from world_yarns w, lateral (select public.yarn_fiber_norm(w.fibers) fn) f
        where (b.bkey is null or w.key <> b.bkey)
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
      order by score desc limit least(greatest(p_limit, 1), 50)) s), '[]'::jsonb));
end $function$;

revoke all on function public.admin_world_match(text, uuid, text, integer, text, boolean) from public, anon;
grant execute on function public.admin_world_match(text, uuid, text, integer, text, boolean) to authenticated, service_role;
