-- ============================================================
-- 204. 작가 카페 질문지(2026-12-10 대표) — 작가가 '내 카페를 어떤 느낌으로' 적어 보내는 답
--   · 질문지는 홈페이지 app.knitup.co.kr/cafe-survey.html (지기 채팅의 안내 카드로 열림 — 앱 밖 화면이라 로그인 정보가 없다)
--   · 그래서 답은 로그인 없이 받는다: cafe_survey_put(닉네임, 답) — 쓰기만, 읽기는 운영자(service_role)만
--   · 장난 막기: 닉네임 40자 · 답 8KB · 하루 300건까지
-- ============================================================
create table if not exists public.cafe_surveys (
  id bigint generated always as identity primary key,
  nick text not null,
  answers jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.cafe_surveys enable row level security;
revoke all on public.cafe_surveys from anon, authenticated;
grant all on public.cafe_surveys to service_role;

create or replace function public.cafe_survey_put(p_nick text, p_answers jsonb)
returns boolean
language plpgsql security definer set search_path = public as $$
declare n text := btrim(coalesce(p_nick, ''));
begin
  if char_length(n) < 1 or char_length(n) > 40 then raise exception 'nick' using errcode = 'P0001'; end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' or octet_length(p_answers::text) > 8000 then raise exception 'answers' using errcode = 'P0001'; end if;
  if (select count(*) from cafe_surveys where created_at > now() - interval '1 day') >= 300 then raise exception 'busy' using errcode = 'P0001'; end if;
  insert into cafe_surveys(nick, answers) values (n, p_answers);
  return true;
end $$;
revoke all on function public.cafe_survey_put(text, jsonb) from public;
grant execute on function public.cafe_survey_put(text, jsonb) to anon, authenticated, service_role;
