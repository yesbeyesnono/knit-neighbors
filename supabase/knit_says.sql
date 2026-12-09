-- 200. 온라인 함뜨 — 방 안의 글은 대화방에 남기지 않고 서버에만 (2026-12-09 대표, 마이그레이션 knit_says)
--   함뜨 방 안에서 쓴 글은 그 뜨친과의 대화방에 채팅으로 남기지 않는다(대표: 그래야 대화방이 깔끔하다).
--   대신 이 표에만 적어 두고, 신고가 들어왔을 때 확인하는 자료로 쓴다. 회원·앱은 이 표를 읽지 못한다(함수로 넣기만).
--   영상·소리는 지금처럼 어디에도 저장하지 않는다. 198 에서 대화방에 이미 남은 글은 그대로 둔다(회원 데이터).
--   kind: 'date' = 둘이서 하는 함뜨(ref = knit_dates.id). 단체방 함뜨를 만들면 같은 표에 kind 를 더해 쓴다.

create table if not exists public.knit_says (
  id bigint generated always as identity primary key,
  kind text not null default 'date',
  ref uuid not null,                 -- 약속(방) id
  room_id uuid,                      -- 그 약속이 잡힌 대화방
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists knit_says_ref on public.knit_says(ref, created_at);
create index if not exists knit_says_sender on public.knit_says(sender_id, created_at desc);
alter table public.knit_says enable row level security;
revoke all on public.knit_says from anon, authenticated;
grant all on public.knit_says to service_role;

create or replace function public.knit_date_say(p_id uuid, p_text text) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); d public.knit_dates; v_t text := left(btrim(coalesce(p_text, '')), 80); v_seen timestamptz;
begin
  if v_me is null or not public.is_active_user() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into d from public.knit_dates where id = p_id;
  if d.id is null or v_me not in (d.a, d.b) then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_t = '' then return jsonb_build_object('ok', false); end if;
  if public._kd_peer(d.room_id, v_me) is null then raise exception 'not_friend' using errcode = '42501'; end if;
  v_seen := case when v_me = d.a then d.a_seen else d.b_seen end;
  if d.status <> 'set' or v_seen is null or v_seen < now() - interval '3 minutes' then return jsonb_build_object('ok', false, 'why', 'out'); end if;   -- 방에 들어와 있을 때만
  insert into public.knit_says(kind, ref, room_id, sender_id, body) values ('date', d.id, d.room_id, v_me, v_t);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.knit_date_say(uuid, text) from public, anon;
grant execute on function public.knit_date_say(uuid, text) to authenticated;
