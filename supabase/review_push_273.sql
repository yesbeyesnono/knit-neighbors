-- schema 273: 모임이 끝난 뒤의 후기 요청을 휴대폰 푸시로도 (2027-01-02 대표 "모임 후기 푸시 실서버에 적용해 줘", 되돌리기 supabase/review_push_273_rollback.sql)
--   활동 목록의 알림은 지금 그대로(push='0' 이라 알림 트리거는 푸시를 보내지 않음) + 푸시만 이 표를 거쳐 한 번
--   밤 9시~아침 8시에는 표에 남겨 두었다가 8시 뒤 첫 remind-tick(8시 2분)에 보냄 · 보내는 순간에 자격을 다시 봄
create table if not exists public.review_push (
  notification_id uuid primary key references public.notifications(id) on delete cascade,
  meetup_id uuid not null references public.meetups(id) on delete cascade,   -- 모임을 취소(지움)하면 기다리던 푸시도 사라짐
  queued_at timestamptz not null default now()
);
alter table public.review_push enable row level security;
revoke all on public.review_push from public, anon, authenticated;
grant all on public.review_push to service_role;
create index if not exists review_push_meetup on public.review_push(meetup_id);

create or replace function public.review_push_send() returns integer
 language plpgsql security definer set search_path to 'public' as $function$
declare q record; n int := 0;
begin
  if public.cheer_quiet() then return 0; end if;
  for q in
    with t as (select notification_id from public.review_push order by queued_at limit 200 for update skip locked)
    delete from public.review_push p using t where p.notification_id = t.notification_id returning p.*
  loop
    continue when q.queued_at < now() - interval '24 hours';   -- 오래 밀린 것은 보내지 않음
    continue when not exists (
      select 1 from public.notifications x
        join public.profiles p on p.id = x.recipient_id and p.deleted_at is null and p.suspended_at is null
        join public.meetups m on m.id = q.meetup_id and not coalesce(m.hidden, false)
             and m.starts_at + make_interval(mins => coalesce(m.duration_min, 120)) < now()   -- 그사이 날짜를 미룬 모임 제외
        join public.room_members rm on rm.room_id = m.room_id and rm.profile_id = x.recipient_id and rm.left_at is null
       where x.id = q.notification_id
         and not exists (select 1 from public.posts r where r.review_of = m.id and r.author_id = x.recipient_id)
         and exists (select 1 from public.device_tokens d where d.profile_id = x.recipient_id and d.disabled_at is null));
    perform public._push_post(q.notification_id); n := n + 1;
  end loop;
  return n;
end $function$;
revoke all on function public.review_push_send() from public, anon, authenticated;
grant execute on function public.review_push_send() to service_role;

create or replace function public.remind_tick() returns integer
 language plpgsql security definer set search_path to 'public' as $function$
declare r record; n int := 0;
begin
  for r in select m.*, rm.profile_id uid from public.meetups m join public.room_members rm on rm.room_id = m.room_id
      where m.starts_at + make_interval(mins => coalesce(m.duration_min, 120)) + interval '2 hours' between now() - interval '40 minutes' and now() loop
    if public.cheer_send(r.uid, format('d2:%s', r.id), format('''%s'' 어땠어요? 후기를 남기면 다음 모임에 도움이 돼요.', r.title), jsonb_build_object('type','meetup','id', r.id, 'push','0'), 'remind') then
      n := n + 1;
      begin   -- 푸시 쪽이 실패해도 활동 목록의 알림은 남는다
        insert into public.review_push(notification_id, meetup_id)
          select x.id, r.id from public.notifications x
           where x.recipient_id = r.uid and x.kind = 'remind' and x.link->>'type' = 'meetup' and x.link->>'id' = r.id::text and x.created_at = now()
           limit 1 on conflict do nothing;
      exception when others then perform public.srv_err_put('push', 'remind_tick '||sqlstate, sqlerrm);
      end;
    end if;
  end loop;
  begin perform public.review_push_send();
  exception when others then perform public.srv_err_put('push', 'review_push_send '||sqlstate, sqlerrm);
  end;
  return n;
end $function$;
revoke all on function public.remind_tick() from public, anon, authenticated;
grant execute on function public.remind_tick() to service_role;
