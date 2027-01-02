-- schema 270 되돌리기: 콘솔 모임 삭제 알림을 개설자에게만 · 공지 카드 켜고 끌 때 예약을 남기던 옛 모양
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

create or replace function public.admin_home_notices_toggle(p_id text, p_active boolean)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare v jsonb; n jsonb; k text; hit boolean := false; last jsonb;
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다'; end if;
  foreach k in array array['home_notices','home_notices_v2'] loop
    select value into v from public.app_config where key = k for update;
    if v is null or jsonb_typeof(v) <> 'array' or not exists (select 1 from jsonb_array_elements(v) e where e->>'id' = p_id) then continue; end if;
    select jsonb_agg(case when e->>'id' = p_id then e || jsonb_build_object('active', coalesce(p_active, false)) else e end order by ord) into n
      from jsonb_array_elements(v) with ordinality as t(e, ord);
    update public.app_config set value = n, updated_at = now() where key = k;
    hit := true; last := n;
  end loop;
  if not hit then raise exception '공지를 찾을 수 없어요'; end if;
  perform public.admin_log('home_notices_toggle', 'app_config', 'home_notices', jsonb_build_object('id', p_id, 'active', coalesce(p_active, false)));
  return last;
end $function$;
