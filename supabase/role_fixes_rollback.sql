-- schema 266 되돌리기 (role_fixes.sql 적용 전 모습으로)
set local lock_timeout = '3s';
revoke update (cover_url) on public.shops from authenticated;
drop trigger if exists shops_cover_guard on public.shops;
drop trigger if exists messages_dm_guard on public.messages;
drop trigger if exists friendships_state_guard on public.friendships;
drop trigger if exists class_applications_active on public.class_applications;
drop trigger if exists meetups_active on public.meetups;
drop trigger if exists shop_posts_active on public.shop_posts;
drop trigger if exists notifications_link_fix on public.notifications;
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
      values (nullif(p->>'catalog_id','')::uuid, left(p->>'name', 80), left(p->>'brand', 40), left(p->>'descr', 1000), greatest(0, (p->>'price')::int), greatest(0, coalesce((p->>'stock')::int, 0)), (p->>'ball_g')::numeric, (p->>'ball_m')::numeric, p->>'photo', cols, coalesce((p->>'is_active')::boolean, true), coalesce((p->>'sort')::int, 0))
      returning id into pid;
  else
    update public.shop_products set catalog_id = nullif(p->>'catalog_id','')::uuid, name = left(p->>'name', 80), brand = left(p->>'brand', 40), descr = left(p->>'descr', 1000), price = greatest(0, (p->>'price')::int), stock = greatest(0, coalesce((p->>'stock')::int, 0)),
      ball_g = (p->>'ball_g')::numeric, ball_m = (p->>'ball_m')::numeric, photo = p->>'photo', colors = case when (p->>'fill_colors')::boolean is true then cols else colors end, is_active = coalesce((p->>'is_active')::boolean, true), sort = coalesce((p->>'sort')::int, 0), updated_at = now() where id = pid;
  end if;
  perform public.admin_log('product_upsert', 'product', pid::text, jsonb_build_object('name', p->>'name', 'price', p->>'price'));
  return pid;
end $function$;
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
    select rm.profile_id, auth.uid(), 'meetup_cancel', left(v_title || coalesce(' · ' || v_note, ''), 80)
    from public.room_members rm where rm.room_id = v_room and rm.profile_id <> auth.uid() and not public.is_blocked(rm.profile_id, auth.uid());
  delete from public.posts where meetup_id = p_meetup_id and author_id = auth.uid();
  delete from public.meetups where id = p_meetup_id;
  insert into public.messages (room_id, sender_id, body) values (v_room, auth.uid(), '❌ 모임 "' || v_title || '" 이(가) 취소됐어요' || coalesce(E'\n' || v_note, ''));
end $function$;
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
  perform public.push_notification(v_host, auth.uid(), 'meetup_leave', null, null, p_meetup_id, v_title || coalesce(' · ' || v_note, ''));
end $function$;
drop function if exists public._shop_cover_guard(), public._msg_dm_guard(), public._dm_closed(uuid), public._friend_state_guard(), public._active_guard(), public._ntf_link_fix(), public._first_color_photo(jsonb);
