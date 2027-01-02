-- 265. 서버 규칙 정리 (2027-01-02 대표 "여섯 가지 먼저 고치기")
-- 더하기만 한다 — 깔린 앱이 쓰는 길은 그대로. 되돌리기는 rules_tidy_265_rollback.sql
set local lock_timeout = '3s';

-- ① 뜨친 줄: 앱이 직접 고칠 때는 상태만, 정해진 순서로만 바뀐다(서버 함수는 그대로)
create or replace function public.friendships_step() returns trigger
language plpgsql security invoker set search_path to 'public' as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if new.requester_id is distinct from old.requester_id or new.addressee_id is distinct from old.addressee_id then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if old.status = 'blocked' and new.status is distinct from old.status then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public.friendships_step() from public, anon, authenticated;
drop trigger if exists friendships_a_step on public.friendships;
create trigger friendships_a_step before update on public.friendships for each row execute function public.friendships_step();

-- ② 대화방 참여: 단체방은 지금 방에 있는 분만. 1:1 은 나갔다가도 새 글이 오면 이어지므로 그대로
create or replace function public.is_room_member(p_room_id uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.room_members m
    where m.room_id = p_room_id and m.profile_id = auth.uid()
      and (m.left_at is null or exists (select 1 from public.rooms r where r.id = m.room_id and r.kind = 'direct'))
  );
$$;
-- 지난 모임 화면은 대화방을 나간 뒤에도 보인다(지금처럼)
create or replace function public.was_room_member(p_room_id uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.room_members where room_id = p_room_id and profile_id = auth.uid());
$$;
revoke all on function public.was_room_member(uuid) from public, anon;
grant execute on function public.was_room_member(uuid) to authenticated, service_role;
alter policy meetups_select on public.meetups
  using (((not hidden) and (is_public or public.was_room_member(room_id))) or (created_by = (select auth.uid())));
-- 내 참여 줄은 언제나 보인다
alter policy room_members_select on public.room_members
  using (public.is_room_member(room_id) or profile_id = (select auth.uid()));
-- 앱이 직접 고치는 것은 읽은 때·보관뿐(나가기·초대는 서버 함수로)
create or replace function public.room_members_step() returns trigger
language plpgsql security invoker set search_path to 'public' as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if new.room_id is distinct from old.room_id or new.profile_id is distinct from old.profile_id or new.left_at is distinct from old.left_at then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public.room_members_step() from public, anon, authenticated;
drop trigger if exists room_members_a_step on public.room_members;
create trigger room_members_a_step before update on public.room_members for each row execute function public.room_members_step();

-- ③ 클래스 안내의 숫자 칸은 숫자로 둔다
create or replace function public.shop_posts_nums() returns trigger
language plpgsql security invoker set search_path to 'public' as $$
declare k text; v text;
begin
  if new.extra is null or jsonb_typeof(new.extra) <> 'object' then new.extra := '{}'::jsonb; return new; end if;
  foreach k in array array['fee','material_fee','deposit','max','min','level','sessions','duration_min','pay_days'] loop
    if new.extra ? k and jsonb_typeof(new.extra->k) not in ('number', 'null') then
      v := btrim(new.extra->>k);
      new.extra := jsonb_set(new.extra, array[k], case when v ~ '^[0-9]{1,9}$' then to_jsonb(v::int) else 'null'::jsonb end);
    end if;
  end loop;
  return new;
end $$;
revoke all on function public.shop_posts_nums() from public, anon, authenticated;
drop trigger if exists shop_posts_a_nums on public.shop_posts;
create trigger shop_posts_a_nums before insert or update of extra on public.shop_posts for each row execute function public.shop_posts_nums();

-- ④ 가게 신청의 링크·서류 자리와 동네 이름은 정해진 모양으로
create or replace function public.shop_claims_form() returns trigger
language plpgsql security invoker set search_path to 'public' as $$
declare k text; v text; o jsonb := '{}';
begin
  if new.doc_path is not null and new.doc_path !~ '^[0-9a-f-]{36}/[0-9A-Za-z_-]{1,40}\.(jpg|jpeg|png)$' then
    raise exception '서류 사진을 다시 올려 주세요' using errcode = 'P0001';
  end if;
  if jsonb_typeof(new.links) = 'object' then
    foreach k in array array['instagram','naver','store','web'] loop
      if jsonb_typeof(new.links->k) = 'string' then
        v := left(btrim(translate(new.links->>k, '<>"''`\', '')), 500);
        if v <> '' and (v ~* '^https?://' or v !~ '^[A-Za-z][A-Za-z0-9+.-]*:') then o := o || jsonb_build_object(k, v); end if;
      end if;
    end loop;
    new.links := o;
  elsif new.links is not null then new.links := '{}'::jsonb;
  end if;
  return new;
end $$;
revoke all on function public.shop_claims_form() from public, anon, authenticated;
drop trigger if exists shop_claims_a_form on public.shop_claims;
create trigger shop_claims_a_form before insert or update of links, doc_path on public.shop_claims for each row execute function public.shop_claims_form();

create or replace function public.profiles_dong_form() returns trigger
language plpgsql security invoker set search_path to 'public' as $$
begin
  if new.dong_name is not null then new.dong_name := left(translate(new.dong_name, '<>"''`&\', ''), 60); end if;
  return new;
end $$;
revoke all on function public.profiles_dong_form() from public, anon, authenticated;
drop trigger if exists profiles_a_dong_form on public.profiles;
create trigger profiles_a_dong_form before insert or update of dong_name on public.profiles for each row execute function public.profiles_dong_form();

-- ⑤ 알림 주소 지우기: 기기가 준 글자 그대로도 찾는다(Android 는 대소문자를 구분)
create or replace function public.unregister_device_token(p_token text) returns void
language sql security definer set search_path to 'public' as $$
  delete from public.device_tokens where token in (p_token, lower(p_token)) and profile_id = auth.uid();
$$;

-- ⑥ 사진 보관함의 목록은 자기 폴더만(사진 주소로 보는 것은 그대로 — 공개 보관함)
drop policy if exists storage_posts_read on storage.objects;
drop policy if exists storage_public_read on storage.objects;
drop policy if exists storage_videos_read on storage.objects;
drop policy if exists storage_own_read on storage.objects;
create policy storage_own_read on storage.objects for select to authenticated
  using (bucket_id in ('posts', 'avatars', 'works', 'videos')
         and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_admin())));
