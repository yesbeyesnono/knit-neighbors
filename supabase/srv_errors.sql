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
