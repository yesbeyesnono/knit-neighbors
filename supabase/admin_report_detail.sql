-- 192. 콘솔 신고 자세히: 신고 내용 한 묶음 (2026-12-08 대표 확정 시안 console_report_detail_v1)
--   신고한 사람·언제·이유·적은 내용·붙은 메시지(신고된 한 건) + 두 사람의 1:1 대화방 id(있을 때만 — 여는 것은 admin_chat_room_open 이 사유를 받고 기록)
create or replace function public.admin_report_detail(p_report bigint)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare r public.reports; v_room uuid;
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다'; end if;
  select * into r from public.reports where id = p_report;
  if r.id is null then return jsonb_build_object('found', false); end if;
  select ro.id into v_room from public.rooms ro
    join public.room_members a on a.room_id = ro.id and a.profile_id = r.reporter_id
    join public.room_members b on b.room_id = ro.id and b.profile_id = r.reported_id
   where ro.kind = 'direct' order by ro.created_at desc limit 1;
  return jsonb_build_object('found', true, 'at', r.created_at, 'reason', r.reason, 'detail', r.detail,
    'reporter_id', r.reporter_id,
    'reporter', (select nickname from public.profiles where id = r.reporter_id),
    'reporter_test', coalesce((select is_test from public.profiles where id = r.reporter_id), false),
    'msg', (select jsonb_build_object('body', m.body, 'photo', m.photo_url is not null, 'at', m.created_at) from public.messages m where m.id = r.message_id),
    'room', v_room);
end $$;
revoke all on function public.admin_report_detail(bigint) from public, anon;
grant execute on function public.admin_report_detail(bigint) to authenticated, service_role;
