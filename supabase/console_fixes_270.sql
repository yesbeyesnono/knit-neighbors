-- 270. (2027-01-02) 콘솔 오류 점검에서 찾은 것 둘. 서버의 마이그레이션 이름 s270_console_fixes
-- ① 콘솔에서 모임을 지우면 참여자(와 확정을 기다리던 분)에게도 알림. 지난 모임은 개설자에게만, 알림 없이 지우기(p_notify=false)는 그대로 아무에게도 안 감.
--    삭제 사유는 개설자에게만 간다(참여자에게는 적지 않는다).
create or replace function public.admin_delete_meetup(p_meetup uuid, p_reason text, p_notify boolean)
 returns void language plpgsql security definer set search_path to 'public' as $function$
declare m public.meetups;
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다'; end if;
  select * into m from public.meetups where id = p_meetup;
  perform public.admin_log('delete_meetup', 'meetup', p_meetup::text, jsonb_build_object('reason', p_reason, 'notify', p_notify));
  if p_notify and m.id is not null then
    perform public.mod_notify_delete(m.created_by, '모임', p_reason);
    if m.starts_at > now() or m.repeat <> 'once' then
      insert into public.notifications(recipient_id, actor_id, kind, snippet, link)
        select q.pid, 'e120eb67-b254-4008-92d8-08c95c821e9e', 'notice',
               '참여하신 모임 「' || left(m.title, 60) || '」이(가) 취소됐어요. 궁금한 점은 마이 › 설정 › 지기에게 말하기로 물어봐 주세요.', jsonb_build_object('type','view','view','support')
        from (select rm.profile_id pid from public.room_members rm where rm.room_id = m.room_id and rm.left_at is null
              union select a.profile_id from public.meetup_applications a where a.meetup_id = m.id and a.status = 'applied') q
        where q.pid is distinct from m.created_by and q.pid <> auth.uid() and q.pid <> 'e120eb67-b254-4008-92d8-08c95c821e9e';
    end if;
  end if;
  update public.notifications set meetup_id = null where meetup_id = p_meetup;
  delete from public.posts where meetup_id = p_meetup or review_of = p_meetup;
  delete from public.meetups where id = p_meetup;
end $function$;
revoke all on function public.admin_delete_meetup(uuid, text, boolean) from public, anon;
grant execute on function public.admin_delete_meetup(uuid, text, boolean) to authenticated, service_role;

-- ② 예약한 공지 카드를 손으로 켜거나 끄면 남은 예약(on_at)은 지운다 — 미리 켰다 끈 카드가 예약일에 다시 켜지던 것
create or replace function public.admin_home_notices_toggle(p_id text, p_active boolean)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare v jsonb; n jsonb; k text; hit boolean := false; last jsonb;
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다'; end if;
  foreach k in array array['home_notices','home_notices_v2'] loop
    select value into v from public.app_config where key = k for update;
    if v is null or jsonb_typeof(v) <> 'array' or not exists (select 1 from jsonb_array_elements(v) e where e->>'id' = p_id) then continue; end if;
    select jsonb_agg(case when e->>'id' = p_id then (e - 'on_at') || jsonb_build_object('active', coalesce(p_active, false)) else e end order by ord) into n
      from jsonb_array_elements(v) with ordinality as t(e, ord);
    update public.app_config set value = n, updated_at = now() where key = k;
    hit := true; last := n;
  end loop;
  if not hit then raise exception '공지를 찾을 수 없어요'; end if;
  perform public.admin_log('home_notices_toggle', 'app_config', 'home_notices', jsonb_build_object('id', p_id, 'active', coalesce(p_active, false)));
  return last;
end $function$;
revoke all on function public.admin_home_notices_toggle(text, boolean) from public, anon;
grant execute on function public.admin_home_notices_toggle(text, boolean) to authenticated, service_role;
