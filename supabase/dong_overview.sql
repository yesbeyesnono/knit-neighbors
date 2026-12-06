-- schema 187 — 콘솔 › 동네 분포(전국 인포그래픽)를 한눈에 (2026-12-06 대표 확정 시안 dong_overview_v4)
-- 동네마다 회원 수 · 이번 주 가입 · 요즘 오는 이웃(7일) · 손 든 이웃, 전체 합계, '모임이 열릴 만한 곳'
-- 탈퇴·테스트 계정은 뺀다. 읽기만 하는 관리자 함수(추가만 — 옛 admin_dong_map 은 그대로 둠: 상세 지도 탭이 씀)

create or replace function public.admin_dong_overview()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $fn$
declare
  out jsonb;
  spots jsonb := '[]'::jsonb;
  picked geography[] := '{}';
  r record;
  g geography;
  near boolean;
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다'; end if;

  create temp table _dov on commit drop as
    select id, dong_name, location,
           st_clusterdbscan(location::geometry, eps := 0.1, minpoints := 1) over (partition by dong_name) as grp,  -- 이름이 같은 다른 도시의 동네(동구·중앙동)를 가름
           (created_at > now() - interval '7 days') as is_new,
           (last_seen_at > now() - interval '7 days') as is_act,
           (wave_until > now()) as is_wave,
           (coalesce(cert_count, 0) > 0) as is_cert
    from profiles
    where location is not null and dong_name is not null and onboarded_at is not null
      and deleted_at is null and not coalesce(is_test, false);
  create index on _dov using gist (location);

  -- 모임이 열릴 만한 곳: 동네 중심에서 5km 안에 요즘 오는 이웃이 10명 넘고, 5km 안에 예정된 모임이 없는 곳(서로 5km 넘게 떨어진 곳만 다섯 곳까지)
  for r in
    select c.dong_name, c.center,
           (select count(*) from _dov p where p.is_act and st_dwithin(p.location, c.center, 5000)) as act,
           (select count(*) from _dov p where p.is_wave and st_dwithin(p.location, c.center, 5000)) as wave
    from (select dong_name, st_centroid(st_collect(location::geometry))::geography as center from _dov group by dong_name, grp) c
    where not exists (select 1 from meetups m where m.location is not null and m.starts_at > now() and not coalesce(m.hidden, false) and st_dwithin(m.location, c.center, 5000))
    order by 3 desc, 1
  loop
    exit when r.act <= 10 or jsonb_array_length(spots) >= 5;
    near := false;
    foreach g in array picked loop
      if st_dwithin(g, r.center, 5000) then near := true; exit; end if;
    end loop;
    if not near then
      picked := picked || r.center;
      spots := spots || jsonb_build_object('dong', r.dong_name, 'lat', st_y(r.center::geometry), 'lng', st_x(r.center::geometry), 'act', r.act, 'waving', r.wave);
    end if;
  end loop;

  select jsonb_build_object(
    'dongs', (select coalesce(jsonb_agg(jsonb_build_object('dong', dong_name, 'n', n, 'new7', nw, 'act7', ac, 'waving', w, 'lat', lat, 'lng', lng) order by n desc), '[]'::jsonb) from (
        select dong_name, count(*) n, count(*) filter (where is_new) nw, count(*) filter (where is_act) ac, count(*) filter (where is_wave) w,
               avg(st_y(location::geometry)) lat, avg(st_x(location::geometry)) lng
        from _dov group by dong_name, grp) t),
    'totals', (select jsonb_build_object(
        'total', count(*), 'new7', count(*) filter (where is_new), 'act7', count(*) filter (where is_act),
        'certed', count(*) filter (where is_cert), 'waving', count(*) filter (where is_wave),
        'alone', count(*) filter (where not exists (select 1 from _dov o where o.id <> a.id and o.is_act and st_dwithin(o.location, a.location, 10000))))
      from _dov a),
    'spots', spots
  ) into out;
  return out;
end $fn$;

revoke all on function public.admin_dong_overview() from public, anon;
grant execute on function public.admin_dong_overview() to authenticated, service_role;
