-- schema 273 되돌리기: 후기 요청을 다시 활동 알림만으로
create or replace function public.remind_tick() returns integer
 language plpgsql security definer set search_path to 'public' as $function$
declare r record; n int := 0;
begin
  for r in select m.*, rm.profile_id uid from public.meetups m join public.room_members rm on rm.room_id = m.room_id
      where m.starts_at + make_interval(mins => coalesce(m.duration_min, 120)) + interval '2 hours' between now() - interval '40 minutes' and now() loop
    if public.cheer_send(r.uid, format('d2:%s', r.id), format('''%s'' 어땠어요? 후기를 남기면 다음 모임에 도움이 돼요.', r.title), jsonb_build_object('type','meetup','id', r.id, 'push','0'), 'remind') then n := n + 1; end if;
  end loop; return n;
end $function$;
drop function if exists public.review_push_send();
drop table if exists public.review_push;
