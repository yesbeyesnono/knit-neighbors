-- schema 268 되돌리기: 콘솔 모임 삭제 알림을 개설자에게만 · 공지 카드 켜고 끌 때 예약을 남기던 옛 모양
create or replace function public.admin_delete_meetup(p_meetup uuid, p_reason text, p_notify boolean)
 returns void language plpgsql security definer set search_path to 'public' as $function$
declare v_host uuid;
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다'; end if;
  select created_by into v_host from public.meetups where id = p_meetup;
  perform public.admin_log('delete_meetup', 'meetup', p_meetup::text, jsonb_build_object('reason', p_reason, 'notify', p_notify));
  if p_notify then perform public.mod_notify_delete(v_host, '모임', p_reason); end if;
  update public.notifications set meetup_id = null where meetup_id = p_meetup;
  delete from public.posts where meetup_id = p_meetup or review_of = p_meetup;
  delete from public.meetups where id = p_meetup;
end $function$;
