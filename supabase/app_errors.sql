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
