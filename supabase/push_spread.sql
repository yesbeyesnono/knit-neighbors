-- schema 263 (2027-01-02) 알림 나눠 보내기 — 되돌리기: push_spread_rollback.sql. 앱은 그대로(서버만)
--  ① 토요일 10시 추천 뜨친: 받을 분 명단을 10시에 한 번 정하고, 1분에 100명씩(약 20분) 만들어 보낸다. 받는 분·문구·횟수는 그대로.
--     한 묶음이 실패하면 그 묶음만 되돌아가 다음 분에 다시 하고, 한 분에게서 오류가 나면 그분만 건너뛰고 오류 기록에 남긴다.
--  ② 한 번에 아주 많이 들어간 알림(전체 공지 등): 활동 목록에는 바로 쌓고, 휴대폰으로 보내는 것만 처음 200건은 바로·나머지는 1분에 200건씩.
--     뜨친 신청·댓글처럼 하나씩 생기는 알림과 채팅은 이 길을 지나지 않아 늦어지지 않는다.
-- 적용 시각 주의: 토요일 10~11시(한국) 사이에는 적용하지 말 것(그날 명단을 새로 만들어 돌기 시작함)
begin;
set local lock_timeout = '3s';

create table if not exists public.friend_rec_queue (
  day date not null, profile_id uuid not null references public.profiles(id) on delete cascade, seq int not null,
  done_at timestamptz, err text, primary key (day, profile_id));
create index if not exists friend_rec_queue_wait on public.friend_rec_queue (day, seq) where done_at is null;
create table if not exists public.push_queue (
  id bigint generated always as identity primary key, notification_id uuid not null unique references public.notifications(id) on delete cascade, queued_at timestamptz not null default now());
alter table public.friend_rec_queue enable row level security;
alter table public.push_queue enable row level security;
revoke all on public.friend_rec_queue, public.push_queue from public, anon, authenticated;
grant all on public.friend_rec_queue, public.push_queue to service_role;

create or replace function public.friend_rec_weekly()
 returns integer language plpgsql security definer set search_path to 'public', 'extensions'
as $function$
declare u record; r public.friend_recs; nick text; why text; n int := 0; d date := (now() at time zone 'Asia/Seoul')::date; h int := extract(hour from now() at time zone 'Asia/Seoul'); pre text; head text := '오늘의 추천 뜨친: ';
  batch constant int := 100;
begin
  if h < 8 or h >= 21 then return 0; end if;   -- 밤에는 보내지 않는다
  if not pg_try_advisory_xact_lock(hashtext('friend_rec_weekly')) then return 0; end if;   -- 앞 묶음이 아직 돌고 있으면 쉰다
  if not exists (select 1 from public.friend_rec_queue where day = d) then   -- 오늘 처음: 받을 분 명단(조건·순서는 예전과 같음)
    delete from public.friend_rec_queue where day < d - 30;
    insert into public.friend_rec_queue(day, profile_id, seq)
    select d, q.id, row_number() over (order by q.last_seen_at desc, q.id) from (
      select p.id, p.last_seen_at from public.profiles p
       where p.onboarded_at is not null and p.deleted_at is null and p.suspended_at is null and not p.rec_off
         and p.last_seen_at > now() - interval '30 days'
         and not exists (select 1 from public.friendships f where f.requester_id = p.id and f.created_at > now() - interval '7 days')
       order by p.last_seen_at desc limit 2000) q;
  end if;
  -- 한때만 붙이는 앞말(schema 171): 기한 안일 때만
  select nullif(btrim(value->>'text'), '') into pre from public.app_config where key = 'friend_rec_prefix' and (value->>'until')::timestamptz > now();
  if pre is not null then head := left(pre, 40) || ' 오늘의 추천: '; end if;
  for u in
    select q.profile_id as id from public.friend_rec_queue q where q.day = d and q.done_at is null order by q.seq limit batch
  loop
    begin
      update public.friend_rec_queue set done_at = now() where day = d and profile_id = u.id;
      -- 기다리는 사이 추천을 껐거나 탈퇴·정지된 분은 뺀다
      continue when not exists (select 1 from public.profiles p where p.id = u.id and p.deleted_at is null and p.suspended_at is null and not p.rec_off);
      perform public._friend_rec_make(u.id, d);
      r := null; select * into r from public.friend_recs where profile_id = u.id and day = d;
      continue when r.id is null or r.rec_id is null or r.pushed_at is not null;
      continue when exists (select 1 from public.friendships f where (f.requester_id = u.id and f.addressee_id = r.rec_id) or (f.requester_id = r.rec_id and f.addressee_id = u.id));
      nick := null; select coalesce(nullif(btrim(nickname), ''), '이웃') into nick from public.profiles where id = r.rec_id and deleted_at is null and suspended_at is null;
      continue when nick is null;
      why := null; select x->>'t' into why from jsonb_array_elements(r.reasons) x limit 1;
      insert into public.notifications(recipient_id, actor_id, kind, snippet, link)
        values (u.id, r.rec_id, 'remind', left(head || nick || ' 님 · ' || coalesce(r.near, '가까운 이웃') || coalesce(' · ' || why, ''), 120),
                jsonb_build_object('type', 'profile', 'id', r.rec_id));
      update public.friend_recs set pushed_at = now() where id = r.id;
      n := n + 1;
    exception when others then   -- 한 분의 오류로 묶음 전체가 멈추지 않게. 조용히 넘기지 않고 적어 둔다
      update public.friend_rec_queue set done_at = now(), err = left(sqlerrm, 200) where day = d and profile_id = u.id;
      perform public.srv_err_put('cron', 'friend-rec-weekly 한 분 건너뜀', left(sqlerrm, 200));
    end;
  end loop;
  return n;
end $function$;

-- 알림 한 건을 휴대폰으로 보내 달라고 부르는 곳(트리거와 나눠 보내기가 함께 씀)
create or replace function public._push_post(p_id uuid)
 returns void language plpgsql security definer set search_path to 'public'
as $function$
declare v_secret text;
begin
  select value into v_secret from public.jigi_config where key = 'hook_secret';
  perform net.http_post(url := 'https://thfcrodfaitzrzlrxyir.supabase.co/functions/v1/push-send',
    body := jsonb_build_object('notification_id', p_id), headers := jsonb_build_object('Content-Type','application/json','x-jigi-secret', v_secret), timeout_milliseconds := 8000);
end $function$;

create or replace function public.push_on_notification()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
declare c int;
begin
  if new.kind = 'cheer' or coalesce(new.link->>'push','') = '0' then return null; end if;
  begin
    if exists (select 1 from public.device_tokens d where d.profile_id = new.recipient_id and d.disabled_at is null) then
      c := coalesce(nullif(current_setting('knitup.push_n', true), '')::int, 0) + 1;   -- 이 작업(트랜잭션) 하나에서 몇 번째 발송인지
      perform set_config('knitup.push_n', c::text, true);
      if c <= 200 then perform public._push_post(new.id);
      else insert into public.push_queue(notification_id) values (new.id); end if;
    end if;
  exception when others then null;
  end;
  return null;
end $function$;

create or replace function public.push_queue_drain(p_max integer default 200)
 returns integer language plpgsql security definer set search_path to 'public'
as $function$
declare q record; n int := 0; h int := extract(hour from now() at time zone 'Asia/Seoul');
begin
  for q in
    with t as (select id from public.push_queue
                where (h between 8 and 21) or queued_at > now() - interval '30 minutes'   -- 밀린 것이 밤에 뒤늦게 울리지 않게
                order by id limit p_max for update skip locked)
    delete from public.push_queue p using t where p.id = t.id returning p.notification_id
  loop
    perform public._push_post(q.notification_id); n := n + 1;
  end loop;
  return n;
end $function$;

revoke all on function public.friend_rec_weekly(), public._push_post(uuid), public.push_queue_drain(integer), public.push_on_notification() from public, anon, authenticated;
grant execute on function public.friend_rec_weekly(), public._push_post(uuid), public.push_queue_drain(integer), public.push_on_notification() to service_role;

select cron.schedule('friend-rec-weekly', '0-59 1 * * 6', $$select public.friend_rec_weekly()$$);
select cron.schedule('push-queue-drain', '* * * * *', $$select public.push_queue_drain() where exists (select 1 from public.push_queue)$$);
commit;
