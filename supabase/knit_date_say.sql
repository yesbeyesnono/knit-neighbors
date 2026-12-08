-- 198. 온라인 함뜨 — 방 안에서 나눈 글을 그 뜨친과의 대화방에 남긴다 (2026-12-08 대표: "저장되어야 나중에 신고할 때 쓸 수 있다", 시안 friend_knit_type_v4, 마이그레이션 knit_date_say)
--   knit_date_say: 함뜨 방에 들어와 있는 사람이 쓴 글을 대화방 메시지로 넣는다. 금칙어·채팅 제한은 메시지의 기존 트리거가 그대로 막는다.
--   방 안의 글마다 상대에게 푸시가 가지 않게, 이 함수로 넣은 메시지는 push_on_message 가 건너뛴다(같은 트랜잭션 안의 표시 knitup.quiet).
--   영상·소리는 지금처럼 저장하지 않는다.

create or replace function public.push_on_message() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('knitup.quiet', true), '') = '1' then return null; end if;   -- 함뜨 방 안의 글(schema 198)
  if new.sender_id is not null and new.sender_id <> 'e120eb67-b254-4008-92d8-08c95c821e9e'::uuid then perform public.chat_push(new.id); end if;
  return null;
end $$;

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
  perform set_config('knitup.quiet', '1', true);
  insert into public.messages(room_id, sender_id, body) values (d.room_id, v_me, v_t);
  perform set_config('knitup.quiet', '', true);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.knit_date_say(uuid, text) from public, anon;
grant execute on function public.knit_date_say(uuid, text) to authenticated;
