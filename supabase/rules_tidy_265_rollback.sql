-- 265 되돌리기
set local lock_timeout = '3s';
drop trigger if exists friendships_a_step on public.friendships;
drop trigger if exists room_members_a_step on public.room_members;
drop trigger if exists shop_posts_a_nums on public.shop_posts;
drop trigger if exists shop_claims_a_form on public.shop_claims;
drop trigger if exists profiles_a_dong_form on public.profiles;
create or replace function public.is_room_member(p_room_id uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.room_members where room_id = p_room_id and profile_id = auth.uid());
$$;
alter policy meetups_select on public.meetups
  using (((not hidden) and (is_public or public.is_room_member(room_id))) or (created_by = (select auth.uid())));
alter policy room_members_select on public.room_members using (public.is_room_member(room_id));
create or replace function public.unregister_device_token(p_token text) returns void
language sql security definer set search_path to 'public' as $$
  delete from public.device_tokens where token = lower(p_token) and profile_id = auth.uid();
$$;
drop policy if exists storage_own_read on storage.objects;
create policy storage_posts_read on storage.objects for select to public using (bucket_id = 'posts');
create policy storage_public_read on storage.objects for select to public using (bucket_id in ('avatars', 'works'));
create policy storage_videos_read on storage.objects for select to public using (bucket_id = 'videos');
