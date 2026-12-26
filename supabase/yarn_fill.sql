-- 247. 한국 실 사전 빈칸 채우기(2026-12-26 대표 "한국 실 빈칸부터 채워")
--   가게 상세 페이지·상세 그림에 적힌 규격을 노트북에서 읽어(tools/yarn/fill_*.py) 빈칸에만 넣는다.
--   이미 값이 있는 칸은 건드리지 않는다. 넣은 칸마다 yarn_fill_log 에 한 줄(되돌릴 재료).
--   연결 열쇠는 해외 실과 같은 것(jigi_config.world_yarn_key_hash) — 서버에는 해시만.

create table if not exists public.yarn_fill_log (
  id bigint generated always as identity primary key,
  catalog_id uuid not null, field text not null, value text, src text, at timestamptz not null default now());
create index if not exists yarn_fill_log_cat_idx on public.yarn_fill_log (catalog_id);
alter table public.yarn_fill_log enable row level security;
revoke all on public.yarn_fill_log from anon, authenticated;
grant all on public.yarn_fill_log to service_role;

create or replace function public._yarn_fill_ok(p_key text) returns boolean
 language sql stable security definer set search_path to 'public' as $function$
  select p_key is not null and encode(sha256(convert_to(p_key, 'utf8')), 'hex') = (select value from jigi_config where key = 'world_yarn_key_hash');
$function$;
revoke all on function public._yarn_fill_ok(text) from public, anon, authenticated;

-- 빈칸이 있는 확정 실 목록
create or replace function public.yarn_fill_list(p_key text)
 returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
begin
  if not _yarn_fill_ok(p_key) then raise exception 'forbidden' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'shop', shop, 'brand', brand, 'product', product, 'url', source_url,
      'ball_g', ball_g, 'ball_m', ball_m, 'fibers', fibers, 'needle_knit', needle_knit, 'needle_crochet', needle_crochet,
      'gauge', gauge, 'use_tags', use_tags, 'texture', texture, 'season', season, 'weight_class', weight_class)), '[]'::jsonb)
    from yarn_catalog
    where merged_into is null and status = 'verified' and source_url is not null
      and (ball_m is null or ball_g is null or fibers is null or fibers = '{}'::jsonb
        or (needle_knit is null and needle_crochet is null) or use_tags is null or cardinality(use_tags) = 0 or gauge is null));
end $function$;
revoke all on function public.yarn_fill_list(text) from public, anon, authenticated;
grant execute on function public.yarn_fill_list(text) to anon, service_role;

-- 빈칸에만 넣기. rows: [{id, src, ball_g, ball_m, fibers, needle_knit, needle_crochet, gauge, use_tags}]
create or replace function public.yarn_fill_put(p_key text, p_rows jsonb)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare r record; c yarn_catalog; n_rows int := 0; n_f int := 0; fm text; ok_tags text[] := array['의류','방한 소품','여름 의류·소품','가방·바구니','인형','블랭킷·쿠션','코스터·매트','수세미','아기용품']; t text[];
begin
  if not _yarn_fill_ok(p_key) then raise exception 'forbidden' using errcode = '42501'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 2000 then raise exception 'bad rows'; end if;
  for r in select * from jsonb_to_recordset(p_rows) as x(id uuid, src text, ball_g numeric, ball_m numeric, fibers jsonb,
      needle_knit text, needle_crochet text, gauge text, use_tags text[]) loop
    select * into c from yarn_catalog where id = r.id and merged_into is null for update;
    if not found then continue; end if;
    n_rows := n_rows + 1;
    if c.ball_g is null and r.ball_g between 5 and 5000 then
      update yarn_catalog set ball_g = r.ball_g where id = c.id;
      insert into yarn_fill_log (catalog_id, field, value, src) values (c.id, 'ball_g', r.ball_g::text, r.src); n_f := n_f + 1;
    end if;
    if c.ball_m is null and r.ball_m between 3 and 20000 then
      update yarn_catalog set ball_m = r.ball_m where id = c.id;
      insert into yarn_fill_log (catalog_id, field, value, src) values (c.id, 'ball_m', r.ball_m::text, r.src); n_f := n_f + 1;
    end if;
    -- 굵기 단계가 비어 있고 1볼 g·m 을 알게 되면 한국 사전 기준으로 채운다(추정 표시가 있던 것은 트리거가 고침)
    update yarn_catalog set weight_class = case when ball_m / ball_g * 100 >= 600 then '레이스·극세' when ball_m / ball_g * 100 >= 350 then '합세(Fingering)'
        when ball_m / ball_g * 100 >= 250 then '중세(Sport)' when ball_m / ball_g * 100 >= 200 then '합태(DK)'
        when ball_m / ball_g * 100 >= 120 then '병태(Worsted)' when ball_m / ball_g * 100 >= 60 then '극태(Bulky)' else '초극태' end
      where id = c.id and weight_class is null and ball_g > 0 and ball_m > 0;
    if (c.fibers is null or c.fibers = '{}'::jsonb) and jsonb_typeof(r.fibers) = 'object' and r.fibers <> '{}'::jsonb
       and (select sum(value::numeric) from jsonb_each_text(r.fibers)) between 97 and 103 then
      select key into fm from jsonb_each_text(r.fibers) order by value::numeric desc, key limit 1;
      update yarn_catalog set fibers = r.fibers, fiber_main = coalesce(fiber_main, fm) where id = c.id;
      insert into yarn_fill_log (catalog_id, field, value, src) values (c.id, 'fibers', r.fibers::text, r.src); n_f := n_f + 1;
    end if;
    if c.needle_knit is null and nullif(btrim(r.needle_knit), '') is not null then
      update yarn_catalog set needle_knit = left(btrim(r.needle_knit), 40) where id = c.id;
      insert into yarn_fill_log (catalog_id, field, value, src) values (c.id, 'needle_knit', r.needle_knit, r.src); n_f := n_f + 1;
    end if;
    if c.needle_crochet is null and nullif(btrim(r.needle_crochet), '') is not null then
      update yarn_catalog set needle_crochet = left(btrim(r.needle_crochet), 40) where id = c.id;
      insert into yarn_fill_log (catalog_id, field, value, src) values (c.id, 'needle_crochet', r.needle_crochet, r.src); n_f := n_f + 1;
    end if;
    if c.gauge is null and nullif(btrim(r.gauge), '') is not null then
      update yarn_catalog set gauge = left(btrim(r.gauge), 80) where id = c.id;
      insert into yarn_fill_log (catalog_id, field, value, src) values (c.id, 'gauge', r.gauge, r.src); n_f := n_f + 1;
    end if;
    if (c.use_tags is null or cardinality(c.use_tags) = 0) and r.use_tags is not null then
      t := array(select u from unnest(r.use_tags) u where u = any(ok_tags));
      if cardinality(t) > 0 then
        update yarn_catalog set use_tags = t where id = c.id;
        insert into yarn_fill_log (catalog_id, field, value, src) values (c.id, 'use_tags', array_to_string(t, ','), r.src); n_f := n_f + 1;
      end if;
    end if;
  end loop;
  return jsonb_build_object('rows', n_rows, 'fields', n_f);
end $function$;
revoke all on function public.yarn_fill_put(text, jsonb) from public, anon, authenticated;
grant execute on function public.yarn_fill_put(text, jsonb) to anon, service_role;
