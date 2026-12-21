-- 240. 인증 즉시 게시 — '잘 받았어요 · 확인한 뒤 올려 드려요' 알림을 뺀다 (2026-12-21 대표 "승인이 없으니 일반 글처럼 마무리")
-- create_work 는 그대로 두고(옛 앱 호환), 이미 게시된(hidden=false) 인증 글에 대한 그 알림만 들어오지 않게 막는다.
-- 테스트 계정 인증은 즉시 게시가 아니라 hidden 으로 남으므로 알림이 그대로 간다.
create or replace function public.trg_ntf_work_recv_skip() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'notice' and new.post_id is not null
     and new.snippet like '%완성작품 인증을 잘 받았어요%'
     and exists (select 1 from public.posts p where p.id = new.post_id and p.work_id is not null and coalesce(p.hidden,false) = false) then
    return null;
  end if;
  return new;
end $$;
revoke all on function public.trg_ntf_work_recv_skip() from public, anon, authenticated;
drop trigger if exists ntf_work_recv_skip on public.notifications;
create trigger ntf_work_recv_skip before insert on public.notifications
  for each row execute function public.trg_ntf_work_recv_skip();
