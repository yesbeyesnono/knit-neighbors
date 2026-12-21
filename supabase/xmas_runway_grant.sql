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
