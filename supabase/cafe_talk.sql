-- ============================================================
-- 206. 작가 카페 대화(2026-12-10 대표) — 수락하면 지기 AI 가 채팅에서 하나씩 물어 카페 꾸밀 재료를 받는다
--   · cafe_invites.talk_state: open(대화 중) · done(다 받음 — 뒤에 덧붙이는 말도 AI 가 받음) · off(AI 가 빠짐, 보통 문의 응대로)
--   · cafe_invites.talk: AI 가 적어 둔 것(got: 주소·느낌·벽 작품·소품·시간·메모) + 받은 사진 목록 — 운영자만 읽음(표 권한은 205 그대로)
--   · 대화는 Edge `jigi` 의 cafeTalk — 안내서(resources/plans/cafe_guide_v1.md)에 없는 것은 약속하지 않고 대표에게 넘김
--   · 한 분만 끄기: update cafe_invites set talk_state='off' where profile_id=…
-- ============================================================
alter table public.cafe_invites add column if not exists talk_state text;
alter table public.cafe_invites add column if not exists talk jsonb not null default '{}'::jsonb;
alter table public.cafe_invites add column if not exists talk_at timestamptz;

create or replace function public.cafe_accept(p_token text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e'; v cafe_invites; rid uuid; first boolean := false;
begin
  if p_token is null or p_token !~ '^[a-z0-9]{8,40}$' then raise exception 'token' using errcode = 'P0001'; end if;
  select * into v from cafe_invites where token = p_token for update;
  if not found then raise exception 'token' using errcode = 'P0001'; end if;
  if v.accepted_at is null then
    update cafe_invites set accepted_at = now(), talk_state = 'open' where profile_id = v.profile_id;
    rid := public._support_room(v.profile_id);
    -- 첫 질문은 고정 문구(지기 AI 이름으로) — 그 뒤는 Edge jigi 의 cafeTalk 이 이어 간다
    insert into messages(room_id, sender_id, body, by_ai, support_seen) values (rid, sup,
      E'함께해 주셔서 고맙습니다! 지기 AI예요. 작가님 카페를 꾸미려고 몇 가지를 하나씩 여쭤볼게요. 편하실 때 천천히 답해 주세요.\n\n먼저, 작가님 작품을 볼 수 있는 곳이 있을까요? 스토어·블로그·인스타그램 어디든 주소나 이름을 알려 주세요. 없으면 없다고 하셔도 돼요.', true, true);
    first := true;
  end if;
  return jsonb_build_object('ok', true, 'first', first);
end $$;
revoke all on function public.cafe_accept(text) from public;
grant execute on function public.cafe_accept(text) to anon, authenticated, service_role;
