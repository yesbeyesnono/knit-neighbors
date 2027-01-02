-- schema 262(알림 나눠 보내기) 되돌리기 — 2027-01-02 운영 서버에서 읽은 정의 그대로. 남은 휴대폰 알림은 먼저 내보낸다
begin;
select public.push_queue_drain(100000);
CREATE OR REPLACE FUNCTION public.friend_rec_weekly()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare u record; r public.friend_recs; nick text; why text; n int := 0; d date := (now() at time zone 'Asia/Seoul')::date; pre text; head text := '오늘의 추천 뜨친: ';
begin
  -- 한때만 붙이는 앞말(schema 171): 기한 안일 때만
  select nullif(btrim(value->>'text'), '') into pre from public.app_config where key = 'friend_rec_prefix' and (value->>'until')::timestamptz > now();
  if pre is not null then head := left(pre, 40) || ' 오늘의 추천: '; end if;
  for u in
    select p.id from public.profiles p
     where p.onboarded_at is not null and p.deleted_at is null and p.suspended_at is null and not p.rec_off
       and p.last_seen_at > now() - interval '30 days'
       and not exists (select 1 from public.friendships f where f.requester_id = p.id and f.created_at > now() - interval '7 days')
     order by p.last_seen_at desc limit 2000
  loop
    perform public._friend_rec_make(u.id, d);
    select * into r from public.friend_recs where profile_id = u.id and day = d;
    continue when r.id is null or r.rec_id is null or r.pushed_at is not null;
    continue when exists (select 1 from public.friendships f where (f.requester_id = u.id and f.addressee_id = r.rec_id) or (f.requester_id = r.rec_id and f.addressee_id = u.id));
    select coalesce(nullif(btrim(nickname), ''), '이웃') into nick from public.profiles where id = r.rec_id and deleted_at is null and suspended_at is null;
    continue when nick is null;
    select x->>'t' into why from jsonb_array_elements(r.reasons) x limit 1;
    insert into public.notifications(recipient_id, actor_id, kind, snippet, link)
      values (u.id, r.rec_id, 'remind', left(head || nick || ' 님 · ' || coalesce(r.near, '가까운 이웃') || coalesce(' · ' || why, ''), 120),
              jsonb_build_object('type', 'profile', 'id', r.rec_id));
    update public.friend_recs set pushed_at = now() where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $function$;

CREATE OR REPLACE FUNCTION public.push_on_notification()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_secret text;
begin
  if new.kind = 'cheer' or coalesce(new.link->>'push','') = '0' then return null; end if;
  begin
    if exists (select 1 from public.device_tokens d where d.profile_id = new.recipient_id and d.disabled_at is null) then
      select value into v_secret from public.jigi_config where key = 'hook_secret';
      perform net.http_post(url := 'https://thfcrodfaitzrzlrxyir.supabase.co/functions/v1/push-send',
        body := jsonb_build_object('notification_id', new.id), headers := jsonb_build_object('Content-Type','application/json','x-jigi-secret', v_secret), timeout_milliseconds := 8000);
    end if;
  exception when others then null;
  end;
  return null;
end $function$;

select cron.schedule('friend-rec-weekly', '0 1 * * 6', $$select public.friend_rec_weekly()$$);
select cron.unschedule('push-queue-drain');
drop function public.push_queue_drain(integer);
drop function public._push_post(uuid);
drop table public.push_queue;
drop table public.friend_rec_queue;
commit;
