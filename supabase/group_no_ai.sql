-- 223. 단체방에서는 지기 AI 가 자동으로 답하지 않는다 (2026-12-14 대표 [이정표 #12] "여기 단톡방에서는 ai채팅을 하지말아")
--   지기 AI 자동 응대(Edge jigi 의 supportScan)는 지기가 들어 있는 방의 '아직 안 본(support_seen=false)' 회원 글에 답한다.
--   관리자가 만든 단체방(서포터즈-1기 등)에도 지기가 들어 있어 1:1 문의처럼 답이 달렸다.
--   → 단체방(rooms.kind='group')에 들어오는 글은 처음부터 support_seen=true 로 적어 자동 응대가 집지 않게 한다.
--   1:1 지기 문의(kind='direct')는 그대로. 관리자가 지기 이름으로 보내는 글·초대 안내 등은 영향 없음(원래 true).
create or replace function public._msg_group_seen() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not new.support_seen and exists (select 1 from public.rooms r where r.id = new.room_id and r.kind = 'group') then
    new.support_seen := true;
  end if;
  return new;
end $$;
revoke all on function public._msg_group_seen() from public, anon, authenticated;

drop trigger if exists trg_msg_group_seen on public.messages;
create trigger trg_msg_group_seen before insert on public.messages
  for each row execute function public._msg_group_seen();

-- 이미 들어와 있는, 아직 안 본 단체방 글도 집지 않게 표시(지우거나 고치는 것은 이 표시 하나뿐)
update public.messages m set support_seen = true
  where m.support_seen = false and exists (select 1 from public.rooms r where r.id = m.room_id and r.kind = 'group');
