-- 175. 콘솔 › 일정 (2026-11-30 대표 확정 시안 console_calendar_v2 — 간트 모양, 마이그레이션 ops_schedule)
--   이벤트·공지 카드·기한처럼 날짜가 있는 운영 일정을 한 표에 적고, 콘솔에서 막대표(간트) + 할 일 목록으로 본다. 관리자만 읽고 쓴다.
--   kind: period(켜져 있는 기간 — 막대) · todo(손으로 할 일 — 노란 동그라미, 끝내면 done_at) · auto(서버가 자동으로 하는 일 — 녹색 동그라미) · deadline(기한)
--   parent: 할 일을 어떤 기간에 묶으면 그 막대와 같은 줄에 그린다(예: '기념 카드' 막대 끝의 '내리기')
--   아침 텔레그램 브리핑에 붙일 한 토막은 schedule_today_text() — Edge Function jigi 의 brief 가 부른다

create table if not exists public.ops_schedule (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('period','todo','auto','deadline')),
  title text not null check (char_length(title) between 1 and 80),
  note text check (note is null or char_length(note) <= 300),
  d_start date,                                   -- 비면 '날짜가 정해지지 않은 일'
  d_end date,                                     -- 기간의 마지막 날(그날까지 켜져 있음) · 여러 날 걸리는 할 일의 끝
  open_end boolean not null default false,        -- 끝나는 날이 정해지지 않음
  at_time time,                                   -- 시각(선택)
  start_auto boolean not null default false,      -- 기간의 시작을 서버가 자동으로 켬
  parent bigint references public.ops_schedule(id) on delete cascade,
  done_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (d_end is null or d_start is null or d_end >= d_start)
);
create index if not exists ops_schedule_start on public.ops_schedule(d_start);
alter table public.ops_schedule enable row level security;
revoke all on public.ops_schedule from anon, authenticated;
grant select, insert, update, delete on public.ops_schedule to authenticated;
grant all on public.ops_schedule to service_role;
drop policy if exists ops_schedule_admin on public.ops_schedule;
create policy ops_schedule_admin on public.ops_schedule for all to authenticated using (public.is_admin()) with check (public.is_admin());
comment on table public.ops_schedule is '콘솔 › 일정 — 운영 일정(이벤트·공지 카드·기한). 관리자만(RLS is_admin)';

-- 아침 브리핑에 붙일 글: 오늘 할 일 · 오늘 자동으로 되는 일 · 밀린 일 · 내일 · 2주 안의 기한. 없으면 null
create or replace function public.schedule_today_text()
 returns text language plpgsql stable security definer set search_path to 'public' as $function$
declare d date := (now() at time zone 'Asia/Seoul')::date; t text := ''; a text; n int;
begin
  select count(*), string_agg('· ' || title || coalesce(' (' || to_char(at_time, 'HH24:MI') || ')', ''), E'\n' order by at_time nulls last, id) into n, a
    from public.ops_schedule where kind = 'todo' and done_at is null and d_start is not null and d_start <= d and coalesce(d_end, d_start) >= d;
  if n > 0 then t := t || '📅 오늘 할 일 ' || n || '건' || E'\n' || a; end if;
  select string_agg('· ' || title || coalesce(' ' || to_char(at_time, 'HH24:MI'), ''), E'\n' order by at_time nulls last, id) into a
    from public.ops_schedule where (kind = 'auto' or (kind = 'period' and start_auto)) and d_start = d;
  if a is not null then t := t || case when t <> '' then E'\n' else '📅 ' end || '오늘 자동으로 되는 일' || E'\n' || a; end if;
  select string_agg(title || ' (' || to_char(coalesce(d_end, d_start), 'FMMM/FMDD') || ')', ' / ' order by d_start) into a
    from public.ops_schedule where kind = 'todo' and done_at is null and coalesce(d_end, d_start) < d;
  if a is not null then t := t || case when t <> '' then E'\n' else '📅 ' end || '밀린 일: ' || a; end if;
  select string_agg(title, ' / ' order by id) into a from public.ops_schedule where kind in ('todo','auto') and done_at is null and d_start = d + 1;
  if a is not null then t := t || case when t <> '' then E'\n' else '📅 ' end || '내일: ' || a; end if;
  select string_agg(title || ' (' || to_char(d_start, 'FMMM/FMDD') || ')', ' / ' order by d_start) into a
    from public.ops_schedule where kind = 'deadline' and done_at is null and d_start between d and d + 14;
  if a is not null then t := t || case when t <> '' then E'\n' else '📅 ' end || '다가오는 기한: ' || a; end if;
  return nullif(t, '');
end $function$;
revoke all on function public.schedule_today_text() from public, anon, authenticated;
grant execute on function public.schedule_today_text() to service_role;

-- 처음 넣어 두는 일정(2026-11-30 기준으로 실제 잡혀 있는 것). 표가 비어 있을 때만
do $seed$
declare p1 bigint; p2 bigint; p7 bigint;
begin
  if exists (select 1 from public.ops_schedule) then return; end if;
  insert into public.ops_schedule(kind, title, note, d_start, d_end) values ('period', '뜨친 이벤트', '11월 30일 자정까지 · 통과 4쌍(8명)', '2026-11-14', '2026-11-30') returning id into p1;
  insert into public.ops_schedule(kind, title, note, d_start, parent) values ('todo', '뜨친 이벤트 끄기 · 이벤트 공지 카드 내리기', '기념 카드 윗글도 ''함께 뜨는 동네 친구''로 바꾸기 (공지 목록 셋 모두)', '2026-12-01', p1);
  insert into public.ops_schedule(kind, title, note, d_start, d_end) values ('period', '뜨친 100쌍 기념 카드', '12월 7일에 내림', '2026-11-27', '2026-12-06') returning id into p2;
  insert into public.ops_schedule(kind, title, note, d_start, parent) values ('todo', '뜨친 100쌍 기념 카드 내리기', '쿠폰 공지 카드를 언제 내릴지도 함께 정하기', '2026-12-07', p2);
  insert into public.ops_schedule(kind, title, note, d_start, d_end) values ('todo', '뜨친 쿠폰 보내기 (4쌍 · 8명)', '12월 2일 10시 공지 카드가 켜지기 전까지 · 콘솔 › 이벤트 › 뜨친 인증', '2026-12-01', '2026-12-02');
  insert into public.ops_schedule(kind, title, note, d_start, open_end, at_time, start_auto) values ('period', '쿠폰 발송 공지 카드', '''뜨친 이벤트가 끝났어요 ☕'' — 서버가 자동으로 켬 · 내릴 날은 미정', '2026-12-02', true, '10:00', true);
  insert into public.ops_schedule(kind, title, note, d_start, open_end) values ('period', '미미살롱 소식 카드 (겨울에 뭐뜨지)', '내릴 날 미정', '2026-11-17', true);
  insert into public.ops_schedule(kind, title, note, d_start) values ('todo', '안암동 모임 공지 카드 올리기', '11월 28일에 올리기로 했던 것 — 사진 자르기(A·B)를 먼저 정하기. 12월 5일 모임 뒤 내림', '2026-11-28');
  insert into public.ops_schedule(kind, title, note, d_start, d_end) values ('period', '안암동스벅뜨개모임 (모임 날)', '낮 12시', '2026-12-05', '2026-12-05');
  insert into public.ops_schedule(kind, title, note, d_start, d_end) values ('period', '채팅 성탄 배경', '12월 31일까지', '2026-11-16', '2026-12-31');
  insert into public.ops_schedule(kind, title, note, d_start, open_end) values ('period', '1.0.13 스토어 심사', '양쪽 스토어 심사 중', '2026-11-29', true) returning id into p7;
  insert into public.ops_schedule(kind, title, note, parent) values ('todo', '1.0.13 이 공개되면 버전 번호 올리기', '저장소 1.0.14 / versionCode 22', p7);
  insert into public.ops_schedule(kind, title, note, d_start) values
    ('deadline', 'Play 위치 권한 정책', '정밀 위치 권한(ACCESS_FINE_LOCATION) 빼기 검토', '2027-01-27'),
    ('deadline', 'Apple 로그인 열쇠 만료', 'tools/apple-secret.js 로 새로 만들기', '2027-03-13'),
    ('deadline', 'Xcode 27 로 빌드해야 App Store 에 올릴 수 있음', 'codemagic.yaml 의 Xcode 버전', '2027-04-01'),
    ('deadline', 'iPhone Duo 스크린샷 필수', null, '2027-04-01');
end $seed$;
