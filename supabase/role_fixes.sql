-- schema 266 (2027-01-02 대표 "서버만 고치면 되는 것부터 먼저 고쳐줘") 역할별 시나리오에서 찾은 오류 중 서버만으로 되는 것. 되돌리기: role_fixes_rollback.sql
--  깔린 앱 그대로 바로 적용된다. 표·칼럼·함수를 지우지 않고, 이미 나간 알림·회원 자료도 건드리지 않는다.
set local lock_timeout = '3s';

-- ① 가게 주인이 맨 위 매장 사진을 저장할 수 있게. 우리 보관함 사진만(작가 표지와 같은 기준)
create or replace function public._shop_cover_guard() returns trigger language plpgsql security definer set search_path to 'public' as $function$
begin
  new.cover_url := nullif(btrim(coalesce(new.cover_url,'')), '');
  if not public._own_storage_url(new.cover_url) then raise exception '사진을 다시 올려 주세요' using errcode = 'P0001'; end if;
  return new;
end $function$;
revoke all on function public._shop_cover_guard() from public, anon, authenticated;
drop trigger if exists shops_cover_guard on public.shops;
create trigger shops_cover_guard before update of cover_url on public.shops for each row when (new.cover_url is distinct from old.cover_url) execute function public._shop_cover_guard();
grant update (cover_url) on public.shops to authenticated;

-- ② 콘솔 Lab 상점: 사진을 비워 두면 첫 색 사진으로(콘솔이 따로 저장하려다 조용히 실패하던 것)
create or replace function public._first_color_photo(c jsonb) returns text language sql immutable set search_path to 'public' as $function$
  select x.v->>'photo' from jsonb_array_elements(case when jsonb_typeof(c) = 'array' then c else '[]'::jsonb end) with ordinality x(v, n) where nullif(x.v->>'photo','') is not null order by x.n limit 1 $function$;
revoke all on function public._first_color_photo(jsonb) from public, anon, authenticated;
CREATE OR REPLACE FUNCTION public.admin_product_upsert(p jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare pid uuid := nullif(p->>'id','')::uuid; cols jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  cols := coalesce(p->'colors', '[]'::jsonb);
  if (p->>'fill_colors')::boolean is true and nullif(p->>'catalog_id','') is not null then
    select coalesce(jsonb_agg(jsonb_build_object('no', y.no, 'name', y.name, 'photo', y.photo, 'hex', y.color_hex[1]) order by y.photo is null, y.no), '[]'::jsonb) into cols
      from (select * from public.yarn_colors where catalog_id = (p->>'catalog_id')::uuid order by (photo is null), no limit 12) y;
  end if;
  if pid is null then
    insert into public.shop_products(catalog_id, name, brand, descr, price, stock, ball_g, ball_m, photo, colors, is_active, sort)
      values (nullif(p->>'catalog_id','')::uuid, left(p->>'name', 80), left(p->>'brand', 40), left(p->>'descr', 1000), greatest(0, (p->>'price')::int), greatest(0, coalesce((p->>'stock')::int, 0)), (p->>'ball_g')::numeric, (p->>'ball_m')::numeric, coalesce(nullif(p->>'photo',''), public._first_color_photo(cols)), cols, coalesce((p->>'is_active')::boolean, true), coalesce((p->>'sort')::int, 0))
      returning id into pid;
  else
    update public.shop_products set catalog_id = nullif(p->>'catalog_id','')::uuid, name = left(p->>'name', 80), brand = left(p->>'brand', 40), descr = left(p->>'descr', 1000), price = greatest(0, (p->>'price')::int), stock = greatest(0, coalesce((p->>'stock')::int, 0)),
      ball_g = (p->>'ball_g')::numeric, ball_m = (p->>'ball_m')::numeric, photo = coalesce(nullif(p->>'photo',''), public._first_color_photo(case when (p->>'fill_colors')::boolean is true then cols else colors end)), colors = case when (p->>'fill_colors')::boolean is true then cols else colors end, is_active = coalesce((p->>'is_active')::boolean, true), sort = coalesce((p->>'sort')::int, 0), updated_at = now() where id = pid;
  end if;
  perform public.admin_log('product_upsert', 'product', pid::text, jsonb_build_object('name', p->>'name', 'price', p->>'price'));
  return pid;
end $function$;

-- ③ 차단한 사이의 1:1 대화방에는 새 글을 보낼 수 없게. 앱에서 직접 쓰는 글만 보고(서버가 넣는 카드는 그대로), 지기와의 방은 뺀다.
--    안내 글은 누가 차단했는지 드러내지 않는다.
create or replace function public._dm_closed(p_room uuid) returns boolean language sql stable security definer set search_path to 'public' as $function$
  select exists (select 1 from public.rooms r join public.room_members rm on rm.room_id = r.id and rm.profile_id <> auth.uid()
    where r.id = p_room and r.kind = 'direct' and rm.profile_id <> 'e120eb67-b254-4008-92d8-08c95c821e9e'::uuid
      and public.is_room_member(r.id) and public.is_blocked(auth.uid(), rm.profile_id)) $function$;
revoke all on function public._dm_closed(uuid) from public, anon;
grant execute on function public._dm_closed(uuid) to authenticated, service_role;
create or replace function public._msg_dm_guard() returns trigger language plpgsql set search_path to 'public' as $function$
begin
  if current_user = 'authenticated' and public._dm_closed(new.room_id) then raise exception '지금은 이 대화방에 글을 보낼 수 없어요' using errcode = 'P0001'; end if;
  return new;
end $function$;
revoke all on function public._msg_dm_guard() from public, anon;
drop trigger if exists messages_dm_guard on public.messages;
create trigger messages_dm_guard before insert on public.messages for each row execute function public._msg_dm_guard();

-- ④ 뜨친 관계의 상태 바꾸기를 좁힌다(앱 화면에 있는 일은 모두 그대로)
create or replace function public._friend_state_guard() returns trigger language plpgsql set search_path to 'public' as $function$
begin
  if current_user = 'authenticated' then raise exception '지금은 바꿀 수 없어요' using errcode = 'P0001'; end if;
  return new;
end $function$;
revoke all on function public._friend_state_guard() from public, anon;
drop trigger if exists friendships_state_guard on public.friendships;
create trigger friendships_state_guard before update on public.friendships for each row when (old.status = 'blocked' and new.status <> 'blocked') execute function public._friend_state_guard();

-- ⑤ 정지된 분의 클래스 신청 · 모임 열기 · 가게 소식과 클래스 올리기를 막는다(글·채팅·모임 참여는 원래 막혀 있었음)
create or replace function public._active_guard() returns trigger language plpgsql security definer set search_path to 'public' as $function$
begin
  if auth.uid() is not null and not public.is_active_user() then raise exception '이용이 제한된 계정이에요' using errcode = 'P0001'; end if;
  return new;
end $function$;
revoke all on function public._active_guard() from public, anon, authenticated;
drop trigger if exists class_applications_active on public.class_applications;
create trigger class_applications_active before insert or update of status on public.class_applications for each row when (new.status = 'applied') execute function public._active_guard();
drop trigger if exists meetups_active on public.meetups;
create trigger meetups_active before insert on public.meetups for each row execute function public._active_guard();
drop trigger if exists shop_posts_active on public.shop_posts;
create trigger shop_posts_active before insert on public.shop_posts for each row execute function public._active_guard();

-- ⑥ 알림을 누르면 맞는 화면으로: 깔린 앱이 아는 길로 적는다
--    모임 변경 알림 → 그 모임 / 가게 클래스 → 그 가게의 그 클래스 / 작가 클래스 → 그 작가(클래스 탭은 앱이 고쳐진 뒤 to 를 보고)
create or replace function public._ntf_link_fix() returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare sp record;
begin
  if new.link is null then
    if new.kind = 'notice' and new.meetup_id is not null then new.link := jsonb_build_object('type','meetup','id',new.meetup_id); end if;
  elsif new.link->>'type' = 'profile' and new.link ? 'tab' and new.link->>'id' is distinct from new.recipient_id::text then
    new.link := (new.link - 'tab') || jsonb_build_object('to', new.link->>'tab');
  elsif new.link->>'type' = 'class' then
    select p.id, p.shop_id, p.author_id into sp from public.shop_posts p where p.id::text = new.link->>'id';
    if sp.shop_id is not null then new.link := jsonb_build_object('type','shop','id',sp.shop_id,'post',sp.id,'class',sp.id);
    elsif sp.author_id is not null then new.link := jsonb_build_object('type','profile','id',sp.author_id,'to','classes','class',sp.id); end if;
  end if;
  return new;
end $function$;
revoke all on function public._ntf_link_fix() from public, anon, authenticated;
drop trigger if exists notifications_link_fix on public.notifications;
create trigger notifications_link_fix before insert on public.notifications for each row
  when ((new.link is null and new.kind = 'notice' and new.meetup_id is not null) or new.link->>'type' in ('class','profile')) execute function public._ntf_link_fix();

-- ⑦ 모임을 취소하면 확정을 기다리던 신청자에게도 알림
CREATE OR REPLACE FUNCTION public.cancel_meetup(p_meetup_id uuid, p_note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_room uuid; v_title text; v_starts timestamptz; v_note text := nullif(btrim(left(coalesce(p_note,''), 200)), '');
begin
  if auth.uid() is null then raise exception '로그인이 필요해요'; end if;
  select room_id, title, starts_at into v_room, v_title, v_starts from public.meetups where id = p_meetup_id and created_by = auth.uid();
  if v_room is null then raise exception '주최자만 취소할 수 있어요'; end if;
  if v_starts < now() then raise exception '이미 끝난 모임은 취소할 수 없어요'; end if;
  insert into public.notifications(recipient_id, actor_id, kind, snippet)
    select q.pid, auth.uid(), 'meetup_cancel', left(v_title || coalesce(' · ' || v_note, ''), 80)
    from (select rm.profile_id pid from public.room_members rm where rm.room_id = v_room
          union select a.profile_id from public.meetup_applications a where a.meetup_id = p_meetup_id and a.status = 'applied') q   -- 확정을 기다리던 분도
    where q.pid <> auth.uid() and not public.is_blocked(q.pid, auth.uid());
  delete from public.posts where meetup_id = p_meetup_id and author_id = auth.uid();
  delete from public.meetups where id = p_meetup_id;
  insert into public.messages (room_id, sender_id, body) values (v_room, auth.uid(), '❌ 모임 "' || v_title || '" 이(가) 취소됐어요' || coalesce(E'\n' || v_note, ''));
end $function$;

-- ⑧ 참여를 취소한 분이 신청자 목록에 '확정'으로 남지 않게
CREATE OR REPLACE FUNCTION public.leave_meetup(p_meetup_id uuid, p_note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_room uuid; v_host uuid; v_title text; v_note text := nullif(btrim(left(coalesce(p_note,''), 200)), '');
begin
  if auth.uid() is null then raise exception '로그인이 필요해요'; end if;
  select room_id, created_by, title into v_room, v_host, v_title from public.meetups where id = p_meetup_id;
  if v_room is null then raise exception '모임을 찾을 수 없어요'; end if;
  if v_host = auth.uid() then raise exception '주최자는 나갈 수 없어요. 모임 취소를 이용해 주세요'; end if;
  if not exists (select 1 from public.room_members where room_id = v_room and profile_id = auth.uid()) then return; end if;
  if v_note is not null and public.contains_banned(v_note) then v_note := null; end if;
  insert into public.messages (room_id, sender_id, body) values (v_room, auth.uid(), '👋 모임 참여를 취소했어요' || coalesce(E'\n' || v_note, ''));
  delete from public.room_members where room_id = v_room and profile_id = auth.uid();
  update public.meetup_applications set status = 'cancelled', decided_at = now() where meetup_id = p_meetup_id and profile_id = auth.uid() and status = 'accepted';
  perform public.push_notification(v_host, auth.uid(), 'meetup_leave', null, null, p_meetup_id, v_title || coalesce(' · ' || v_note, ''));
end $function$;
