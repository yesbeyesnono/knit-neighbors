-- 193. 온라인 함뜨 방의 연결 신호는 약속한 두 사람만 (2026-12-08, 마이그레이션 knit_dates_cam)
--   함뜨 방의 연결 신호 채널(town-cam:date:<약속 id>, 테스트 계정은 town-cam:test:date:<약속 id>)을 '잠긴 채널'로 쓴다.
--   약속의 당사자이고 · 약속이 살아 있고(set) · 들어갈 시간(5분 전~)이고 · 아직 뜨친일 때만 듣고 보낼 수 있다.
--   마을의 자리 채널(town-cam:<자리>)과 그 밖의 채널은 전과 같이 열린 채널 그대로다(추가만).

create or replace function public._kd_cam_ok(p_topic text) returns boolean language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := auth.uid(); m text[]; d public.knit_dates;
begin
  if v_me is null then return false; end if;
  m := regexp_match(p_topic, '^town-cam:(?:test:)?date:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$');
  if m is null then return false; end if;
  select * into d from public.knit_dates where id = m[1]::uuid;
  return d.id is not null and d.status = 'set' and v_me in (d.a, d.b)
     and now() >= d.at - interval '5 minutes'
     and public._kd_peer(d.room_id, v_me) is not null;
end $$;
revoke all on function public._kd_cam_ok(text) from public, anon;
grant execute on function public._kd_cam_ok(text) to authenticated;

drop policy if exists kd_cam_read on realtime.messages;
drop policy if exists kd_cam_send on realtime.messages;
create policy kd_cam_read on realtime.messages for select to authenticated using (public._kd_cam_ok(realtime.topic()));
create policy kd_cam_send on realtime.messages for insert to authenticated with check (public._kd_cam_ok(realtime.topic()));
