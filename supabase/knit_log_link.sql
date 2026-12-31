-- 260. 뜨개 일기: 이미 올린 인증과 잇기 · 잇기 풀기 · 일기 지우기 (2026-12-30 대표 확정 시안 diary_link_v1, 1기 서포터즈 후기)
--   knit_log_finish: 다른 일기와 이미 이어진 작품은 거절(한 작품 = 한 일기) — 그 밖은 그대로
--   knit_log_unlink(일기): 인증은 그대로 두고 잇기만 푼다
--   knit_log_delete(일기): 일기만 지운다. 글·사진·댓글은 남고 posts.log_id 만 빈다(on delete set null)
create or replace function public.knit_log_finish(p_log uuid, p_post uuid) returns void
language plpgsql security definer set search_path to 'public' as $function$
declare me uuid := auth.uid(); wid uuid;
begin
  if me is null then raise exception '로그인이 필요해요' using errcode = '42501'; end if;
  select work_id into wid from public.posts where id = p_post and author_id = me and work_id is not null;
  if wid is null then raise exception '내 완성작품 인증이 아니에요' using errcode = '42501'; end if;
  if exists (select 1 from public.knit_logs where work_id = wid and id <> p_log) then raise exception '다른 일기와 이미 이어진 작품이에요'; end if;
  update public.knit_logs set work_id = wid where id = p_log and profile_id = me and work_id is null;
  if not found then raise exception '내 뜨개 일기가 아니에요' using errcode = '42501'; end if;
end $function$;

create or replace function public.knit_log_unlink(p_log uuid) returns void
language plpgsql security definer set search_path to 'public' as $function$
declare me uuid := auth.uid();
begin
  if me is null then raise exception '로그인이 필요해요' using errcode = '42501'; end if;
  update public.knit_logs set work_id = null where id = p_log and profile_id = me;
  if not found then raise exception '내 뜨개 일기가 아니에요' using errcode = '42501'; end if;
end $function$;

create or replace function public.knit_log_delete(p_log uuid) returns void
language plpgsql security definer set search_path to 'public' as $function$
declare me uuid := auth.uid(); t text;
begin
  if me is null then raise exception '로그인이 필요해요' using errcode = '42501'; end if;
  delete from public.knit_logs where id = p_log and profile_id = me returning title into t;
  if not found then raise exception '내 뜨개 일기가 아니에요' using errcode = '42501'; end if;
  update public.profiles set now_making = null where id = me and now_making = left(t, 40);   -- 일기를 시작할 때 적힌 '뜨는 중'도 함께 비운다
end $function$;

revoke all on function public.knit_log_unlink(uuid), public.knit_log_delete(uuid) from public, anon;
grant execute on function public.knit_log_unlink(uuid), public.knit_log_delete(uuid) to authenticated, service_role;
