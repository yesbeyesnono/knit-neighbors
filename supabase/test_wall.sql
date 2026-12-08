-- 191. 심사·테스트 계정의 벽 (2026-12-08 대표: 스토어 심사 때 demo1 이 실제 회원에게 뜨친 신청·신고를 보냄)
--   테스트 계정(profiles.is_test)이 한 일이 실제 회원(관리자 제외)에게 닿지 않게 한다. 심사 화면에서는 기능이 그대로 동작해 보인다.
--   · 뜨친 신청 → 신청 대신 '서로 안 보임(blocked)'으로 바뀜(상대에게 신청·알림 없음, 차단 버튼도 그대로 동작)
--   · 신고 → 저장하지 않음(콘솔·신고 수·자동 정지에 안 들어감), 신고한 쪽 화면에서만 상대가 숨겨짐
--   · 알림 → 테스트 계정이 일으킨 알림은 실제 회원에게 가지 않음(모든 길의 마지막 문)
--   · 클래스·모임 참여 신청 → 저장하지 않음 / 실제 가게·작가 문의, 실제 모임 참여, 실제 가게 소식 댓글 → 안내 문구로 막음
--   테스트 계정끼리, 테스트 계정이 가진 예시 가게·작가에게는 모두 그대로 된다. 실제 회원 → 테스트 계정 방향은 막지 않는다.

create or replace function public.test_wall(p_actor uuid, p_target uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select p_actor is not null and p_target is not null and p_actor <> p_target
     and coalesce((select is_test from public.profiles where id = p_actor), false)
     and not coalesce((select is_test from public.profiles where id = p_target), false)
     and not exists (select 1 from public.admins where profile_id = p_target);
$$;
revoke all on function public.test_wall(uuid, uuid) from public, anon, authenticated;
grant execute on function public.test_wall(uuid, uuid) to service_role;

-- 조용히 버리는 것: 신고 · 알림 · 클래스 신청 · 모임 참여 신청 / 안내하고 막는 것: 가게 소식 댓글
create or replace function public.test_wall_drop()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare a uuid; t uuid;
begin
  if tg_table_name = 'reports' then a := new.reporter_id; t := new.reported_id;
  elsif tg_table_name = 'notifications' then a := new.actor_id; t := new.recipient_id;
  elsif tg_table_name = 'class_applications' then a := new.profile_id; t := public.class_host(new.post_id);
  elsif tg_table_name = 'meetup_applications' then a := new.profile_id; select created_by into t from public.meetups where id = new.meetup_id;
  elsif tg_table_name = 'shop_post_comments' then a := new.author_id;
    select coalesce((select s.owner_id from public.shops s where s.id = sp.shop_id), sp.author_id) into t from public.shop_posts sp where sp.id = new.post_id;
  end if;
  if not public.test_wall(a, t) then return new; end if;
  if tg_table_name = 'shop_post_comments' then
    raise exception '심사·테스트 계정에서는 실제 가게 소식에 댓글을 남길 수 없어요' using errcode = 'P0001';
  end if;
  if tg_table_name = 'reports' then   -- 신고한 쪽 화면에서는 상대가 숨겨지게
    begin
      insert into public.friendships(requester_id, addressee_id, status) values (a, t, 'blocked')
        on conflict (requester_id, addressee_id) do update set status = 'blocked';
    exception when others then null;
    end;
  end if;
  return null;
end $$;
revoke all on function public.test_wall_drop() from public, anon, authenticated;

drop trigger if exists reports_test_wall on public.reports;
create trigger reports_test_wall before insert on public.reports for each row execute function public.test_wall_drop();
drop trigger if exists notifications_test_wall on public.notifications;
create trigger notifications_test_wall before insert on public.notifications for each row execute function public.test_wall_drop();
drop trigger if exists class_applications_test_wall on public.class_applications;
create trigger class_applications_test_wall before insert on public.class_applications for each row execute function public.test_wall_drop();
drop trigger if exists meetup_applications_test_wall on public.meetup_applications;
create trigger meetup_applications_test_wall before insert on public.meetup_applications for each row execute function public.test_wall_drop();
drop trigger if exists shop_post_comments_test_wall on public.shop_post_comments;
create trigger shop_post_comments_test_wall before insert on public.shop_post_comments for each row execute function public.test_wall_drop();

-- 뜨친 신청: 넣은 뒤 바로 '서로 안 보임'으로(넣는 순간의 권한 검사는 pending 만 받으므로 뒤에서 바꾼다)
create or replace function public.test_wall_friend()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.status = 'pending' and public.test_wall(new.requester_id, new.addressee_id) then
    update public.friendships set status = 'blocked', message = null
     where requester_id = new.requester_id and addressee_id = new.addressee_id and status = 'pending';
  end if;
  return null;
end $$;
revoke all on function public.test_wall_friend() from public, anon, authenticated;
drop trigger if exists friendships_test_wall on public.friendships;
create trigger friendships_test_wall after insert on public.friendships for each row execute function public.test_wall_friend();

-- 대화방: 실제 가게·작가 문의방, 실제 회원이 연 모임방에는 들어가지 못한다
create or replace function public.test_wall_room()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_by uuid; v_inq boolean; v_host uuid;
begin
  select created_by, coalesce(inquiry, false) into v_by, v_inq from public.rooms where id = new.room_id;
  if v_inq and public.test_wall(v_by, new.profile_id) then
    raise exception '심사·테스트 계정에서는 실제 가게·작가에게 문의를 보낼 수 없어요' using errcode = 'P0001';
  end if;
  select created_by into v_host from public.meetups where room_id = new.room_id limit 1;
  if v_host is not null and public.test_wall(new.profile_id, v_host) then
    raise exception '심사·테스트 계정은 실제 회원이 연 모임에 참여할 수 없어요' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function public.test_wall_room() from public, anon, authenticated;
drop trigger if exists room_members_test_wall on public.room_members;
create trigger room_members_test_wall before insert on public.room_members for each row execute function public.test_wall_room();
