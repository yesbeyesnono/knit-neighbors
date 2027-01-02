-- schema 272 (2027-01-02 대표 "신고 세번이 쌓이면, 대표에게 알림을 줘서 꼭 확인 받도록 할 것.")
-- 회원 신고가 세 명에게서 쌓여도 저절로 정지하지 않는다 — 대표 텔레그램으로 알리고, 정지는 콘솔 › 신고함에서 사람이 정한다.
-- 이미 정지된 회원은 그대로. 글 신고 3건 자동 숨김(post_reports_apply)은 바꾸지 않는다. 되돌리기 report_confirm_272_rollback.sql
create table if not exists public.report_alerts (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  sent_at timestamptz not null default now(),
  cnt int not null
);
alter table public.report_alerts enable row level security;
revoke all on public.report_alerts from anon, authenticated;
grant all on public.report_alerts to service_role;

create or replace function public.handle_report() returns trigger
 language plpgsql security definer set search_path to 'public' as $function$
declare n int; last_sent timestamptz; nick text; why text;
begin
  begin
    perform pg_advisory_xact_lock(hashtextextended('report:'||new.reported_id::text, 0));   -- 동시에 들어와도 세 번째를 놓치지 않게
    select count(*) into n from public.reports where reported_id = new.reported_id;
    if n < 3 then return new; end if;
    select coalesce(nullif(btrim(nickname), ''), '이름 없는 회원') into nick from public.profiles
      where id = new.reported_id and suspended_at is null and deleted_at is null;
    if not found then return new; end if;
    -- 한 번 알린 뒤에는, 그 뒤에 대표가 확인(무시·정지 해제)한 적이 있고 다시 신고가 들어왔을 때만 또 알린다
    select sent_at into last_sent from public.report_alerts where profile_id = new.reported_id;
    if last_sent is not null and not exists (select 1 from public.reports where reported_id = new.reported_id and reviewed_at > last_sent) then return new; end if;
    select string_agg(k || ' ' || c || '번', ' · ' order by c desc, k) into why from (
      select case reason::text when 'spam' then '스팸·광고' when 'harassment' then '괴롭힘·불쾌한 언행' when 'inappropriate' then '부적절한 내용' when 'fake' then '사칭·허위 프로필' else '기타' end k, count(*) c
        from public.reports where reported_id = new.reported_id group by 1) z;
    insert into public.report_alerts(profile_id, sent_at, cnt) values (new.reported_id, clock_timestamp(), n)
      on conflict (profile_id) do update set sent_at = excluded.sent_at, cnt = excluded.cnt;
    insert into public.jigi_reminders(due_at, text) values (now(),
      '[회원 신고 · 대표 확인 필요] '||nick||' 님에게 서로 다른 회원의 신고가 '||n||'번 쌓였습니다.'||E'\n이유: '||why||E'\n\n'||
      '자동으로 정지하지 않았습니다. 콘솔 › 신고함에서 내용을 보고 [정지] 또는 [무시]를 정해 주세요. 정하실 때까지 아침 브리핑에 계속 나옵니다.'||E'\n'||
      'https://yesbeyesnono.github.io/knit-neighbors/admin.html#reports');
    perform public.jigi_remind_call('tick');   -- 5분 예약을 기다리지 않고 바로
  exception when others then
    begin perform public.srv_err_put('report', 'handle_report '||sqlstate, sqlerrm); exception when others then null; end;   -- 알림이 실패해도 신고는 남는다
  end;
  return new;
end $function$;
revoke all on function public.handle_report() from public, anon, authenticated;

-- 아침 브리핑: 세 번 이상 신고됐는데 아직 확인하지 않은 회원
create or replace function public.report_wait_text() returns text
 language sql stable security definer set search_path to 'public' as $function$
  select case when count(*) = 0 then '' else '■ 확인을 기다리는 회원 신고(세 번 이상): '||count(*)||'명 — '||string_agg(nick||' '||n||'번', ', ' order by n desc, nick)||E'\n콘솔 › 신고함에서 [정지] 또는 [무시]를 정해 주세요.' end
  from (select coalesce(nullif(btrim(p.nickname), ''), '이름 없는 회원') nick, count(*) n from public.reports r join public.profiles p on p.id = r.reported_id
         where p.suspended_at is null and p.deleted_at is null group by p.id, p.nickname having count(*) >= 3 and count(*) filter (where r.reviewed_at is null) > 0) z
$function$;
revoke all on function public.report_wait_text() from public, anon, authenticated;
grant execute on function public.report_wait_text() to service_role;

create or replace function public.schedule_today_text() returns text
 language plpgsql stable security definer set search_path to 'public' as $function$
declare a text := ''; b text := ''; r text := '';
begin
  begin r := coalesce(public.report_wait_text(), ''); exception when others then r := ''; end;
  begin a := coalesce(public.schedule_today_core(), ''); exception when others then a := ''; end;
  begin b := coalesce(public.err_brief_text(), ''); exception when others then b := ''; end;
  return concat_ws(E'\n\n', nullif(r, ''), nullif(a, ''), nullif(b, ''));
end $function$;
