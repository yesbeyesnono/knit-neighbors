-- ============================================================
-- 230. 기법 선택 권유 — 지기 채팅으로 두 번까지 (2026-12-16 대표 [이정표 #5] 확정 시안 skills_order_v2 "권유방식은 지기 채팅만으로")
--      가입 때 기법을 묻지 않으므로(12-02~) 기법이 빈 회원에게 지기 채팅 글 + [기법 선택하기] 버튼. 활동 알림은 보내지 않는다
--      · 1번째: 앱에 들어온 날(visit_days)이 이틀 이상이고 둘째 날이 어제 이전일 때
--      · 2번째: 1번째 글을 보낸 지 7일이 지나도 비어 있을 때. 그 뒤로는 보내지 않는다(한 회원 최대 2번)
--      · 기법을 하나라도 선택했거나(skills) 인증이 승인된(cert_count) 회원 · 테스트·탈퇴·정지 회원 · 30일 넘게 안 들어온 회원 제외
--      · 지기가 그 방에 20시간 안에 글을 보냈으면 건너뜀(뜨개 일기 안내와 같은 날 겹치지 않게) · 한국 시간 08~22시에만
--      · 한 번 돌 때 150명까지(처음 켠 날 빈 회원 수백 명에게 한꺼번에 나가지 않게 — 며칠에 나눠 나감)
--      · 보냈는지는 지기 방 messages.card->>'src' = 'skills_1' / 'skills_2'
--      · 버튼: card {type:go, view:skills} — 1.0.16~ 앱은 기법 선택 화면으로 바로, 그 전 앱은 글만 보임
--      · 스위치 jigi_config.skills_nudge = on|off — **처음 값 off, 대표가 켜라고 할 때 켠다**
--      크론 skills-nudge 매일 10:40 KST (꺼져 있으면 아무것도 하지 않음)
-- ============================================================
insert into public.jigi_config(key, value) values ('skills_nudge', 'off') on conflict (key) do nothing;

create or replace function public.nudge_skills() returns integer language plpgsql security definer set search_path to 'public' as $f$
declare sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e'; r record; rid uuid; n integer := 0; h integer;
begin
  if coalesce((select value from public.jigi_config where key = 'skills_nudge'), 'off') <> 'on' then return 0; end if;
  h := extract(hour from now() at time zone 'Asia/Seoul');
  if h < 8 or h >= 22 then return 0; end if;
  for r in
    with c as (
      select pr.id,
        (select max(m.created_at) from public.messages m join public.room_members rm on rm.room_id = m.room_id and rm.profile_id = pr.id
           where m.sender_id = sup and m.card->>'src' = 'skills_1') as s1_at,
        exists (select 1 from public.messages m join public.room_members rm on rm.room_id = m.room_id and rm.profile_id = pr.id
           where m.sender_id = sup and m.card->>'src' = 'skills_2') as s2
      from public.profiles pr
      where pr.onboarded_at is not null and coalesce(pr.is_test, false) = false and pr.deleted_at is null and pr.suspended_at is null and pr.id <> sup
        and cardinality(coalesce(pr.skills, '{}')) = 0 and coalesce(pr.cert_count, 0) = 0
        and pr.last_seen_at > now() - interval '30 days'
        and (select count(*) from public.visit_days v where v.profile_id = pr.id) >= 2
        and (select v.day from public.visit_days v where v.profile_id = pr.id order by v.day offset 1 limit 1) < (now() at time zone 'Asia/Seoul')::date
    )
    select id, case when s1_at is null then 1 when not s2 and s1_at <= now() - interval '7 days' then 2 end as step
    from c where (s1_at is null or (not s2 and s1_at <= now() - interval '7 days'))
    order by s1_at nulls last limit 150
  loop
    rid := public._support_room(r.id);
    continue when exists (select 1 from public.messages m where m.room_id = rid and m.sender_id = sup and m.created_at > now() - interval '20 hours');
    insert into public.messages(room_id, sender_id, body, by_ai, support_seen, card) values (rid, sup,
      case r.step
        when 1 then E'이웃님, 사용하고 있는 뜨개 기법을 선택해 주세요 🧶\n\n선택해 두면 비슷한 실력의 이웃을 찾기 쉽고, 뜨친 추천도 더 잘 맞아요. 톡톡 누르기만 하면 돼서 1분이면 끝나요.'
        else E'이웃님, 뜨개 기법을 아직 선택하지 않으셨어요.\n\n선택해 두면 지도에서 비슷한 수준의 이웃을 바로 찾을 수 있어요. 처음이라면 ''사슬뜨기'' 하나만 눌러도 돼요.' end,
      true, true, jsonb_build_object('type','go','view','skills','label','기법 선택하기','src','skills_'||r.step));
    n := n + 1;
  end loop;
  return n;
end $f$;
revoke all on function public.nudge_skills() from public, anon, authenticated;
grant execute on function public.nudge_skills() to service_role;

select cron.schedule('skills-nudge', '40 1 * * *', $$select public.nudge_skills()$$);
