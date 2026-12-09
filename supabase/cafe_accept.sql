-- ============================================================
-- 205. 작가 카페 제안의 [수락] 버튼(2026-12-10 대표) — 수락한 분께만 질문지가 자동으로 간다
--   · 제안서는 홈페이지 화면이라 로그인 정보가 없다 → 받는 분마다 초대 표(cafe_invites.token)를 하나씩 두고,
--     제안서 주소(santa-cafe-<표>.html)에 실어 보낸다. [수락]을 누르면 cafe_accept(표) 가 그분의 지기 채팅에 질문지를 넣는다(한 번만)
--   · 표는 '이 제안을 받은 분'을 가리키는 것일 뿐 — 할 수 있는 일은 수락 표시와 질문지 답 보내기 둘뿐이다
--   · 질문지 답에 표(_t)가 실려 오면 누구의 답인지 서버가 적는다(닉네임을 묻지 않음)
-- ============================================================
create table if not exists public.cafe_invites (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  token text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 16),
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.cafe_invites enable row level security;
revoke all on public.cafe_invites from anon, authenticated;
grant all on public.cafe_invites to service_role;

alter table public.cafe_surveys add column if not exists profile_id uuid references public.profiles(id) on delete set null;

create or replace function public.cafe_accept(p_token text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e'; v cafe_invites; rid uuid; first boolean := false;
begin
  if p_token is null or p_token !~ '^[a-z0-9]{8,40}$' then raise exception 'token' using errcode = 'P0001'; end if;
  select * into v from cafe_invites where token = p_token for update;
  if not found then raise exception 'token' using errcode = 'P0001'; end if;
  if v.accepted_at is null then
    update cafe_invites set accepted_at = now() where profile_id = v.profile_id;
    rid := public._support_room(v.profile_id);
    insert into messages(room_id, sender_id, body, by_ai, card) values (rid, sup,
      '함께해 주셔서 고맙습니다! 작가님의 뜨개 카페를 어떤 느낌으로 꾸밀지 알려 주세요. 3분이면 되는 질문지예요. 골라 주신 대로 저희가 만들어, 이 채팅으로 먼저 보여 드릴게요.',
      false, jsonb_build_object('type', 'guide', 'url', 'https://app.knitup.co.kr/cafe-survey-' || v.token || '.html', 'label', '내 카페 꾸미기 질문지'));
    first := true;
  end if;
  return jsonb_build_object('ok', true, 'first', first);
end $$;
revoke all on function public.cafe_accept(text) from public;
grant execute on function public.cafe_accept(text) to anon, authenticated, service_role;

create or replace function public.cafe_survey_put(p_nick text, p_answers jsonb)
returns boolean
language plpgsql security definer set search_path = public as $$
declare n text := btrim(coalesce(p_nick, '')); pid uuid; t text := p_answers->>'_t';
begin
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' or octet_length(p_answers::text) > 8000 then raise exception 'answers' using errcode = 'P0001'; end if;
  if t is not null then
    select i.profile_id, p.nickname into pid, n from cafe_invites i join profiles p on p.id = i.profile_id where i.token = t;
    if pid is null then raise exception 'token' using errcode = 'P0001'; end if;
  end if;
  if char_length(n) < 1 or char_length(n) > 40 then raise exception 'nick' using errcode = 'P0001'; end if;
  if (select count(*) from cafe_surveys where created_at > now() - interval '1 day') >= 300 then raise exception 'busy' using errcode = 'P0001'; end if;
  insert into cafe_surveys(nick, answers, profile_id) values (n, p_answers - '_t', pid);
  return true;
end $$;
revoke all on function public.cafe_survey_put(text, jsonb) from public;
grant execute on function public.cafe_survey_put(text, jsonb) to anon, authenticated, service_role;
