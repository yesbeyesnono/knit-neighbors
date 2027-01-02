-- schema 269 (2027-01-02 대표 "새 오류도 모두 넘겨") 오류 목록 63가지 가운데 서버 쪽. 되돌리기: more_fixes_rollback.sql
--  깔린 앱 그대로 바로 적용된다. 표·칼럼·함수를 지우지 않고, 이미 있는 회원 자료(바뀐 가입일 · 글 없이 남은 작품 기록)는 건드리지 않는다.
set local lock_timeout = '3s';

-- ⑥ 차단한 사이: 서로의 공개 모임이 보이지 않고 참여되지 않고, 이름 검색에도 나오지 않는다(이미 함께 있는 모임은 그대로 보인다)
alter policy meetups_select on public.meetups using (((not hidden) and (was_room_member(room_id) or (is_public and not is_blocked((select auth.uid()), created_by)))) or created_by = (select auth.uid()));
CREATE OR REPLACE FUNCTION public.join_meetup(p_meetup_id uuid, p_note text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_room uuid; v_by uuid; v_public boolean; v_cap smallint; v_cnt integer; v_starts timestamptz; v_note text := nullif(btrim(left(coalesce(p_note,''), 200)), '');
begin
  if auth.uid() is null then raise exception '로그인이 필요해요'; end if;
  if not public.is_active_user() then raise exception '정지된 계정이에요'; end if;
  select created_by, room_id, is_public, capacity, participant_count, starts_at into v_by, v_room, v_public, v_cap, v_cnt, v_starts from public.meetups where id = p_meetup_id;
  if v_room is null then raise exception '모임을 찾을 수 없어요'; end if;
  if exists (select 1 from public.room_members where room_id = v_room and profile_id = auth.uid()) then return v_room; end if;
  if public._meet_over(p_meetup_id) then raise exception '이미 끝난 모임이에요'; end if;
  if not v_public then raise exception '초대된 사람만 참여할 수 있어요'; end if;
  if public.is_blocked(auth.uid(), v_by) then raise exception '참여할 수 없는 모임이에요'; end if;
  if v_cap is not null and v_cnt >= v_cap then raise exception '정원이 찼어요'; end if;
  if v_note is not null and public.contains_banned(v_note) then raise exception '커뮤니티 가이드라인에 맞지 않는 표현이 있어요'; end if;
  insert into public.room_members (room_id, profile_id) values (v_room, auth.uid());
  insert into public.messages (room_id, sender_id, body) values (v_room, auth.uid(), '🙋 모임에 참여했어요' || coalesce(E'\n' || v_note, ''));
  return v_room;
end $function$;
CREATE OR REPLACE FUNCTION public.search_members(p_q text, p_limit integer DEFAULT 3)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare q text := left(btrim(regexp_replace(coalesce(p_q, ''), '\s+', ' ', 'g')), 30); pat text; v_test boolean; v_n int; v_rows jsonb;
begin
  if auth.uid() is null then raise exception '로그인이 필요해요'; end if;
  if length(replace(q, ' ', '')) < 2 then return jsonb_build_object('n', 0, 'rows', '[]'::jsonb); end if;
  pat := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  select coalesce(is_test, false) into v_test from public.profiles where id = auth.uid();
  select count(*) into v_n from public.profiles p
   where p.nickname ilike pat and p.onboarded_at is not null and p.suspended_at is null and p.deleted_at is null and (not coalesce(p.is_test, false) or v_test) and not public.is_blocked(auth.uid(), p.id);
  select coalesce(jsonb_agg(to_jsonb(x) order by x.pre desc, x.cert_count desc, x.nickname), '[]'::jsonb) into v_rows from (
    select p.id, p.nickname, p.avatar_url, p.dong_name, p.level_crochet, p.level_knit, coalesce(p.is_author, false) is_author,
           coalesce(p.cert_count, 0) cert_count, (lower(p.nickname) like lower(q) || '%') pre
      from public.profiles p
     where p.nickname ilike pat and p.onboarded_at is not null and p.suspended_at is null and p.deleted_at is null and (not coalesce(p.is_test, false) or v_test) and not public.is_blocked(auth.uid(), p.id)
     order by (lower(p.nickname) like lower(q) || '%') desc, coalesce(p.cert_count, 0) desc, p.nickname
     limit least(greatest(coalesce(p_limit, 3), 1), 30)) x;
  return jsonb_build_object('n', v_n, 'rows', v_rows);
end $function$;

-- ⑧ 정지된 분의 인증 올리기 · 뜨친 신청 · 좋아요 · 리포스트를 서버가 받지 않게. 차단과 탈퇴 복구는 그대로 된다
drop trigger if exists works_active on public.works;
create trigger works_active before insert on public.works for each row execute function public._active_guard();
drop trigger if exists post_likes_active on public.post_likes;
create trigger post_likes_active before insert on public.post_likes for each row execute function public._active_guard();
drop trigger if exists post_reposts_active on public.post_reposts;
create trigger post_reposts_active before insert on public.post_reposts for each row execute function public._active_guard();
create or replace function public._friend_active_guard() returns trigger language plpgsql set search_path to 'public' as $function$
begin
  if current_user = 'authenticated' and not public.is_active_user() then raise exception '이용이 제한된 계정이에요' using errcode = 'P0001'; end if;
  return new;
end $function$;
revoke all on function public._friend_active_guard() from public, anon;
drop trigger if exists friendships_active on public.friendships;
create trigger friendships_active before insert on public.friendships for each row when (new.status = 'pending') execute function public._friend_active_guard();

-- ⑪ 완성작품 인증을 지우면 작품 기록도 함께 지운다 → 실은 실함으로 돌아오고, 인증 수가 맞고, 이어 둔 일기는 다시 '뜨는 중'이 된다
--    같은 날 다시 올리기는 지금처럼 안 된다(대표 결정 전) — 지운 날을 work_day_marks 에 적어 둔다. 이벤트·샘플 인증의 기록은 확인 자료라 남긴다
create table if not exists public.work_day_marks (profile_id uuid not null references public.profiles(id) on delete cascade, day date not null, primary key (profile_id, day));
alter table public.work_day_marks enable row level security;
revoke all on public.work_day_marks from anon, authenticated;
grant select on public.work_day_marks to authenticated;
grant all on public.work_day_marks to service_role;
drop policy if exists work_day_marks_own on public.work_day_marks;
create policy work_day_marks_own on public.work_day_marks for select to authenticated using (profile_id = (select auth.uid()));
create or replace function public._post_work_gone() returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare w public.works;
begin
  select * into w from public.works where id = old.work_id and profile_id = old.author_id;
  if w.id is null or w.event_id is not null or coalesce(w.sponsored, false) or exists (select 1 from public.posts p where p.work_id = old.work_id and p.parent_id is null) then return null; end if;
  insert into public.work_day_marks(profile_id, day) select p.id, public.kst_date(w.created_at) from public.profiles p where p.id = w.profile_id and public.kst_date(w.created_at) = public.kst_date(now()) on conflict do nothing;
  delete from public.works where id = w.id;
  return null;
end $function$;
revoke all on function public._post_work_gone() from public, anon, authenticated;
drop trigger if exists posts_work_gone on public.posts;
create trigger posts_work_gone after delete on public.posts for each row when (old.work_id is not null and old.parent_id is null) execute function public._post_work_gone();
CREATE OR REPLACE FUNCTION public.create_work(p_title text, p_photos text[], p_techniques text[], p_yarn text DEFAULT NULL::text, p_note text DEFAULT NULL::text, p_custom text[] DEFAULT '{}'::text[], p_yarn_meta jsonb DEFAULT NULL::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_work uuid; v_post uuid; v_known text[]; v_custom text[]; v_yarns jsonb; v_needles jsonb; v_item text; v_gauge text; v_level smallint; y jsonb;
  num constant text := '^[0-9]{1,5}(\.[0-9]{1,2})?$';
begin
  if auth.uid() is null then raise exception '로그인이 필요해요'; end if;
  if not coalesce((select pr.is_test from public.profiles pr where pr.id = auth.uid()), false)
     and exists (select 1 from public.works w0 where w0.profile_id = auth.uid() and public.kst_date(w0.created_at) = public.kst_date(now())
                 union all select 1 from public.work_day_marks d0 where d0.profile_id = auth.uid() and d0.day = public.kst_date(now())) then
    raise exception '완성작품 인증은 하루에 하나씩 올릴 수 있어요. 내일 다시 올려 주세요';
  end if;
  if p_photos is null or cardinality(p_photos) = 0 then raise exception '작품 사진이 필요해요'; end if;
  v_known := array(select t.id from public.techniques t where t.id = any(coalesce(p_techniques,'{}')) order by t.sort);
  v_custom := array(select distinct left(btrim(x), 30) from unnest(coalesce(p_custom,'{}')) x where btrim(x) <> '' limit 20);
  if cardinality(v_known) = 0 and cardinality(v_custom) = 0 then raise exception '사용한 기법을 하나 이상 골라 주세요'; end if;
  v_item := nullif(left(btrim(coalesce(p_yarn_meta->>'item_type','')),20),'');
  v_gauge := nullif(left(btrim(coalesce(p_yarn_meta->>'gauge','')),60),'');
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'name',   nullif(left(btrim(coalesce(q.y->>'name','')),60),''),
      'color',  nullif(left(btrim(coalesce(q.y->>'color','')),40),''),
      'amount', case when (q.y->>'amount') ~ num then (q.y->>'amount')::numeric end,
      'unit',   case when q.y->>'unit' in ('볼','g') then q.y->>'unit' end,
      'ball_g', case when (q.y->>'ball_g') ~ num then (q.y->>'ball_g')::numeric end,
      'ball_m', case when (q.y->>'ball_m') ~ num then (q.y->>'ball_m')::numeric end,
      'weight', nullif(left(btrim(coalesce(q.y->>'weight','')),20),''),
      'fiber',  nullif(left(btrim(coalesce(q.y->>'fiber','')),20),''),
      'fibers', case when jsonb_typeof(q.y->'fibers')='object' and pg_column_size(q.y->'fibers') < 300 then q.y->'fibers' end,
      'rating', case when q.y->>'rating' in ('-1','0','1') then (q.y->>'rating')::int end,
      'rating_reason', nullif(left(btrim(coalesce(q.y->>'rating_reason','')),20),''),
      'color_hex', (select jsonb_agg(h.v) from (select hx.v from jsonb_array_elements_text(case when jsonb_typeof(q.y->'color_hex')='array' then q.y->'color_hex' else '[]'::jsonb end) hx(v) where hx.v ~ '^#[0-9A-Fa-f]{6}$' limit 4) h),
      'color_mode', case when q.y->>'color_mode' in ('solid','gradient','mix','melange') then q.y->>'color_mode' end,
      'brand', nullif(left(btrim(q.y->>'brand'), 40), ''),
      'color_families', (select jsonb_agg(left(cf.v,10)) from (select fx.v from jsonb_array_elements_text(case when jsonb_typeof(q.y->'color_families')='array' then q.y->'color_families' else '[]'::jsonb end) fx(v) where btrim(fx.v) <> '' limit 4) cf),
      'stash_id', case when (q.y->>'stash_id') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then q.y->>'stash_id' end)) order by q.ord), '[]'::jsonb)
    into v_yarns
    from (select t.y, t.ord from jsonb_array_elements(case when jsonb_typeof(p_yarn_meta->'yarns')='array' then p_yarn_meta->'yarns' else '[]'::jsonb end) with ordinality as t(y, ord)
          where jsonb_typeof(t.y)='object' and btrim(coalesce(t.y->>'name','')) <> '' limit 6) q;
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'type', case when q.n->>'type' in ('코바늘','대바늘','줄바늘','레이스 바늘') then q.n->>'type' end,
      'size', nullif(left(btrim(coalesce(q.n->>'size','')),30),''))) order by q.ord), '[]'::jsonb)
    into v_needles
    from (select t.n, t.ord from jsonb_array_elements(case when jsonb_typeof(p_yarn_meta->'needles')='array' then p_yarn_meta->'needles' else '[]'::jsonb end) with ordinality as t(n, ord)
          where jsonb_typeof(t.n)='object' and btrim(coalesce(t.n->>'size','')) <> '' limit 4) q;
  insert into public.works (review_status, submitted_at, profile_id, photo_url, photos, title, yarn_info, techniques, custom_techniques, note, yarn_name, yarn_weight, needle_size, yarns, needles, gauge, finished_size, item_type)
    values ('pending', now(), auth.uid(), p_photos[1], p_photos, p_title, left(p_yarn, 200), v_known, v_custom, p_note,
            nullif(left(btrim(coalesce(p_yarn_meta->>'name','')),60),''), nullif(left(btrim(coalesce(p_yarn_meta->>'weight','')),20),''), nullif(left(btrim(coalesce(p_yarn_meta->>'needle','')),40),''),
            v_yarns, v_needles, v_gauge, nullif(left(btrim(coalesce(p_yarn_meta->>'size','')),60),''), v_item)
    returning id into v_work;
  -- 실 빅데이터 로그 + 표준 사전 매칭 (옛 앱처럼 이름만 온 경우도 1건으로 기록)
  select greatest(level_crochet, level_knit) into v_level from public.profiles where id = auth.uid();
  if jsonb_array_length(v_yarns) > 0 then
    for y in select * from jsonb_array_elements(v_yarns) loop perform public.yarn_log_entry(v_work, y, v_needles, v_gauge, v_known, v_item, v_level); end loop;
  elsif nullif(btrim(coalesce(p_yarn_meta->>'name','')),'') is not null then
    perform public.yarn_log_entry(v_work, jsonb_build_object('name', p_yarn_meta->>'name', 'weight', nullif(p_yarn_meta->>'weight','')), v_needles, v_gauge, v_known, v_item, v_level);
  end if;
  perform public.stash_consume(v_work);
  insert into public.posts (author_id, body, photos, work_id, hidden)
    values (auth.uid(), coalesce(nullif(p_note,''), p_title), p_photos, v_work, true) returning id into v_post;
  insert into public.notifications(recipient_id, actor_id, kind, post_id, snippet, link)
    values (auth.uid(), 'e120eb67-b254-4008-92d8-08c95c821e9e', 'notice', v_post,
      left('「'||coalesce(nullif(btrim(p_title),''),'작품')||'」 완성작품 인증을 잘 받았어요. knitup 이 사진과 기법을 확인한 뒤 커뮤니티에 올려 드려요. 확인이 끝나면 알려 드릴게요.', 300),
      jsonb_build_object('type','post','id',v_post,'push','0'));
  return v_post;
end $function$;

-- ⑳ 거절된 사실이 신청한 분에게 드러나지 않게(30일이 지나면 지금처럼 다시 받는다)
CREATE OR REPLACE FUNCTION public.guard_friend_request()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if (select count(*) from public.friendships
       where requester_id = new.requester_id and created_at > now() - interval '1 day') >= 10 then
    raise exception '하루에 보낼 수 있는 친구 신청은 10건입니다.' using errcode = 'P0001';
  end if;
  if public.is_blocked(new.requester_id, new.addressee_id)
     or (new.status = 'pending' and public._kept_block(new.requester_id, new.addressee_id)) then
    raise exception '신청할 수 없는 사용자입니다.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.friendships
              where requester_id = new.requester_id and addressee_id = new.addressee_id
                and status = 'declined' and responded_at > now() - interval '30 days') then
    raise exception '지금은 이분께 신청을 보낼 수 없어요. 나중에 다시 시도해 주세요' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.friendships
              where requester_id = new.addressee_id and addressee_id = new.requester_id
                and status in ('pending','accepted')) then
    raise exception '상대가 이미 보낸 신청이 있거나 친구입니다.' using errcode = 'P0001';
  end if;
  -- 30일 지난 거절 기록은 지우고 새 신청을 받는다
  delete from public.friendships
   where requester_id = new.requester_id and addressee_id = new.addressee_id and status = 'declined';
  return new;
end $function$;

-- ㉒ 주최자가 탈퇴하면 아직 안 끝난 모임은 취소로 — 참여자·신청을 기다리던 분에게 알림이 간다
CREATE OR REPLACE FUNCTION public.request_account_deletion()
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare uid uuid := auth.uid(); v_m uuid; v_ids uuid[]; v_fr jsonb; v_vis boolean; v_wave timestamptz; v_until timestamptz := now() + interval '20 days';
begin
  if uid is null then raise exception '로그인이 필요해요'; end if;
  if exists (select 1 from public.account_deletions where user_id = uid) then
    return (select purge_after from public.account_deletions where user_id = uid);
  end if;
  -- 내가 연 아직 안 끝난 모임은 취소로 알리고 닫는다(아무도 모르게 남던 것). 여기서 막혀도 탈퇴는 그대로 된다
  for v_m in select id from public.meetups where created_by = uid and not public._meet_over(id) loop
    begin perform public.cancel_meetup(v_m, '주최자 사정으로 열리지 않게 됐어요'); exception when others then raise warning '[탈퇴] 모임 취소 실패: %', sqlerrm; end;
  end loop;
  select coalesce(array_agg(id), '{}') into v_ids from public.posts where author_id = uid and coalesce(hidden, false) = false;
  update public.posts set hidden = true where id = any(v_ids);
  select coalesce(jsonb_agg(to_jsonb(f)), '[]') into v_fr from public.friendships f where (f.requester_id = uid or f.addressee_id = uid) and f.status <> 'blocked';
  delete from public.friendships where (requester_id = uid or addressee_id = uid) and status <> 'blocked';
  select is_visible, wave_until into v_vis, v_wave from public.profiles where id = uid;
  update public.profiles set deleted_at = now(), is_visible = false, wave_until = null where id = uid;
  insert into public.account_deletions(user_id, purge_after, hidden_post_ids, friendships, was_visible, wave_until)
    values (uid, v_until, v_ids, v_fr, coalesce(v_vis, false), v_wave);
  return v_until;
end $function$;

-- ㉗ 1:1 방에서 나갔다 돌아온 분도 뜨친을 초대할 수 있게 · 비공개 모임은 주최자가 초대
CREATE OR REPLACE FUNCTION public.room_invite(p_room uuid, p_ids uuid[])
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_me uuid := auth.uid(); r public.rooms; v_mt public.meetups; v_other uuid; v_ids uuid[]; v_names text; v_my text; v_room uuid; v_past timestamptz := now() - interval '30 seconds';
  sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e';
begin
  if v_me is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if not public.is_active_user() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into r from public.rooms where id = p_room;
  if r.id is null or not exists (select 1 from public.room_members where room_id = p_room and profile_id = v_me and (left_at is null or r.kind = 'direct')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(array_length(p_ids, 1), 0) = 0 then raise exception '초대할 뜨친을 골라 주세요' using errcode = 'P0001'; end if;
  if array_length(p_ids, 1) > 10 then raise exception '한 번에 10명까지 초대할 수 있어요' using errcode = 'P0001'; end if;
  -- 초대만 되는(비공개) 모임은 주최자가 자기 뜨친을 부른다 — 들어올 길이 이것뿐이다. 그 밖의 모임·클래스·문의 방은 그대로 안 된다
  select * into v_mt from public.meetups where room_id = p_room limit 1;
  if v_mt.id is not null and not v_mt.is_public and v_mt.created_by = v_me and coalesce(v_mt.join_mode, 'open') <> 'apply' then
    if public._meet_over(v_mt.id) then raise exception '이미 끝난 모임이에요' using errcode = 'P0001'; end if;
    if v_mt.capacity is not null and coalesce(v_mt.participant_count, 0) + array_length(p_ids, 1) > v_mt.capacity then raise exception '정원을 넘어요. 남은 자리는 %명이에요', greatest(0, v_mt.capacity - coalesce(v_mt.participant_count, 0)) using errcode = 'P0001'; end if;
  elsif coalesce(r.inquiry, false) or v_mt.id is not null or exists (select 1 from public.shop_posts where room_id = p_room) then
    raise exception '이 대화방에는 초대할 수 없어요' using errcode = 'P0001';
  end if;
  if r.kind = 'direct' then
    select profile_id into v_other from public.room_members where room_id = p_room and profile_id <> v_me limit 1;
    if v_other is null or v_other = sup or public.test_wall(v_me, v_other)
       or not exists (select 1 from public.profiles where id = v_other and suspended_at is null and deleted_at is null)
       or not exists (select 1 from public.friendships f where f.status = 'accepted'
                      and ((f.requester_id = v_me and f.addressee_id = v_other) or (f.requester_id = v_other and f.addressee_id = v_me))) then
      raise exception '뜨친과의 대화방에서만 초대할 수 있어요' using errcode = 'P0001';
    end if;
  end if;

  select array_agg(p.id order by p.nickname), string_agg(p.nickname, ', ' order by p.nickname) into v_ids, v_names
  from public.profiles p
  where p.id = any(p_ids) and p.id <> v_me and p.id is distinct from v_other and p.id <> sup
    and p.suspended_at is null and p.deleted_at is null
    and not public.test_wall(v_me, p.id)
    and exists (select 1 from public.friendships f where f.status = 'accepted'
                and ((f.requester_id = v_me and f.addressee_id = p.id) or (f.requester_id = p.id and f.addressee_id = v_me)))
    and not exists (select 1 from public.room_members m where m.room_id = p_room and m.profile_id = p.id and m.left_at is null)   -- 이미 있는 분(1:1 에서는 상대)
    and not exists (select 1 from public.room_members m join public.friendships f on f.status = 'blocked'
                      and ((f.requester_id = m.profile_id and f.addressee_id = p.id) or (f.requester_id = p.id and f.addressee_id = m.profile_id))
                    where m.room_id = p_room and m.left_at is null);   -- 방에 있는 누군가와 서로 차단한 사이
  if v_ids is null then raise exception '초대할 수 있는 분이 없어요' using errcode = 'P0001'; end if;

  select coalesce(nickname, '이웃') into v_my from public.profiles where id = v_me;
  if r.kind = 'direct' then
    v_room := gen_random_uuid();
    insert into public.rooms(id, kind, created_by) values (v_room, 'group', v_me);
    insert into public.room_members(room_id, profile_id) values (v_room, v_me);
    insert into public.room_members(room_id, profile_id, last_read_at) values (v_room, v_other, v_past);
    insert into public.room_members(room_id, profile_id, last_read_at) select v_room, x, v_past from unnest(v_ids) x;
    select (select nickname from public.profiles where id = v_other)||', '||v_names into v_names;
    insert into public.messages(room_id, sender_id, body, card)
      values (v_room, v_me, v_my||' 님이 '||v_names||' 님과 단체방을 만들었어요', jsonb_build_object('type', 'invite', 'ids', to_jsonb(array_prepend(v_other, v_ids)), 'made', true));
  else
    v_room := p_room;
    insert into public.room_members(room_id, profile_id, last_read_at) select v_room, x, v_past from unnest(v_ids) x
      on conflict (room_id, profile_id) do update set left_at = null, archived_at = null, joined_at = now(), last_read_at = v_past;
    insert into public.messages(room_id, sender_id, body, card)
      values (v_room, v_me, v_my||' 님이 '||v_names||' 님을 초대했어요', jsonb_build_object('type', 'invite', 'ids', to_jsonb(v_ids)));
  end if;
  return v_room;
end $function$;

-- ㉛ 클래스를 지우면 신청한 분·확정된 분에게 알린다(이미 끝난 클래스는 알리지 않음). 채팅방에도 한 줄
create or replace function public._class_gone() returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare v_uid uuid := auth.uid(); v_ts timestamptz; v_days int := 0;
begin
  if v_uid is null then return old; end if;
  begin v_ts := (old.extra->>'starts_at')::timestamptz; v_days := case when old.extra->>'type' = 'course' then greatest(1, coalesce((old.extra->>'sessions')::int, 1)) * case when old.extra->>'cycle' = 'biweekly' then 14 else 7 end else 0 end;
  exception when others then v_ts := null; end;
  if v_ts is not null and v_ts + make_interval(days => v_days, hours => 6) < now() then return old; end if;
  insert into public.notifications(recipient_id, actor_id, kind, snippet, link)
    select a.profile_id, v_uid, 'notice', left('「' || left(old.title, 40) || '」 클래스가 취소됐어요' || case when a.paid_at is not null then '. 입금하신 금액은 클래스 채팅방에서 돌려받을 방법을 확인해 주세요' when a.status = 'accepted' then '. 자세한 것은 클래스 채팅방에서 물어봐 주세요' else '' end, 200),
           case when a.status = 'accepted' and old.room_id is not null then jsonb_build_object('type','view','view','chats','room',old.room_id) end
      from public.class_applications a where a.post_id = old.id and a.status in ('applied','accepted') and a.profile_id <> v_uid;
  if old.room_id is not null and exists (select 1 from public.room_members m where m.room_id = old.room_id and m.profile_id = v_uid and m.left_at is null) then
    insert into public.messages(room_id, sender_id, body) values (old.room_id, v_uid, '❌ 클래스 "' || left(old.title, 40) || '" 이(가) 취소됐어요');
  end if;
  return old;
end $function$;
revoke all on function public._class_gone() from public, anon, authenticated;
drop trigger if exists shop_posts_class_gone on public.shop_posts;
create trigger shop_posts_class_gone before delete on public.shop_posts for each row when (old.kind = 'class') execute function public._class_gone();

-- ㉝ 취소했다 다시 신청하면 입금 확인은 처음부터
CREATE OR REPLACE FUNCTION public.apply_class(p_post uuid, p_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare uid uuid := auth.uid(); sp public.shop_posts; host uuid; ex public.class_applications; n_acc integer; mx integer; starts timestamptz;
begin
  if uid is null then raise exception '로그인이 필요해요'; end if;
  select * into sp from public.shop_posts where id = p_post;
  if sp.id is null or sp.kind <> 'class' or sp.hidden then raise exception '클래스를 찾을 수 없어요'; end if;
  host := public.class_host(p_post);
  if host = uid then raise exception '내가 연 클래스에는 신청할 수 없어요'; end if;
  starts := nullif(sp.extra->>'starts_at','')::timestamptz;
  if starts is not null and starts < now() then raise exception '이미 시작한 클래스예요'; end if;
  if sp.ends_at is not null and sp.ends_at < now() then raise exception '모집이 마감됐어요'; end if;
  select * into ex from public.class_applications where post_id = p_post and profile_id = uid;
  if ex.id is not null and ex.status in ('applied','accepted') then raise exception '이미 신청했어요'; end if;
  if ex.id is not null and ex.status = 'rejected' then raise exception '이 클래스는 다시 신청할 수 없어요'; end if;
  if ex.id is not null then update public.class_applications set status = 'applied', note = left(p_note, 300), created_at = now(), decided_at = null, host_note = null, paid_at = null where id = ex.id;
  else insert into public.class_applications(post_id, profile_id, note) values (p_post, uid, left(p_note, 300)); end if;
  mx := nullif(sp.extra->>'max','')::int; select count(*) into n_acc from public.class_applications where post_id = p_post and status = 'accepted';
  insert into public.notifications(recipient_id, actor_id, kind, snippet, link)
    values (host, uid, 'notice', format('「%s」 클래스에 신청이 왔어요 (%s). 눌러서 확정해 주세요', left(sp.title, 40), (select nickname from public.profiles where id = uid)), jsonb_build_object('type','class_manage','id',p_post));
  return jsonb_build_object('ok', true, 'accepted', n_acc, 'max', mx);
end $function$;

-- 54 가입일은 처음 가입한 날 그대로(프로필을 고칠 때마다 오늘로 바뀌던 것 — 깔린 앱도 함께 막힌다)
--    ① 이미 가입한 분에게 가입 화면이 잘못 떠서 다시 가입해도(옛 앱) 닉네임·소개·MBTI·가능 시간·경력은 지워지지 않는다.
--       가입 저장만 terms_agreed_at 과 onboarded_at 을 함께 보낸다(프로필 고치기·약관 동의 창은 둘 중 하나만)
create or replace function public._profile_keep_joined() returns trigger language plpgsql set search_path to 'public' as $function$
begin
  if current_user <> 'authenticated' or old.onboarded_at is null then return new; end if;
  if new.onboarded_at is distinct from old.onboarded_at and new.terms_agreed_at is distinct from old.terms_agreed_at then
    new.nickname := old.nickname; new.bio := old.bio; new.mbti := old.mbti; new.available := old.available; new.experience := old.experience;
  end if;
  new.onboarded_at := old.onboarded_at;
  return new;
end $function$;
revoke all on function public._profile_keep_joined() from public, anon;
drop trigger if exists profiles_a_keep_joined on public.profiles;
create trigger profiles_a_keep_joined before update of onboarded_at on public.profiles for each row execute function public._profile_keep_joined();

-- 63 이미 지워진 글을 고치려 하면 그렇게 알린다
CREATE OR REPLACE FUNCTION public.edit_post(p_post uuid, p_body text, p_photos text[], p_mentions uuid[] DEFAULT NULL::uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r public.posts; v_body text := nullif(btrim(coalesce(p_body,'')),''); v_photos text[] := coalesce(p_photos,'{}'); v_until timestamptz;
begin
  if auth.uid() is null then raise exception '로그인이 필요해요'; end if;
  if not public.is_active_user() then raise exception '지금은 글을 고칠 수 없어요'; end if;
  select post_restricted_until into v_until from public.profiles where id = auth.uid();
  if v_until is not null and v_until > now() then raise exception '글쓰기가 제한된 동안에는 고칠 수 없어요'; end if;
  select * into r from public.posts where id = p_post and author_id = auth.uid() for update;
  if not found and not exists (select 1 from public.posts where id = p_post) then raise exception '이미 지워진 글이에요'; end if;
  if r.id is null then raise exception '내 글만 고칠 수 있어요'; end if;
  if r.parent_id is not null then raise exception '댓글은 고칠 수 없어요'; end if;
  if r.meetup_id is not null then raise exception '모임 글은 모임 화면에서 고쳐 주세요'; end if;
  if r.work_id is not null then raise exception '완성작품 인증은 완성작품 인증 수정에서 고쳐 주세요'; end if;
  if exists (select 1 from public.ddeuchin_claims c where c.post_id = p_post) then raise exception '이벤트에 접수된 글은 고칠 수 없어요'; end if;
  if cardinality(v_photos) > 4 then raise exception '사진은 4장까지예요'; end if;
  if v_body is null and cardinality(v_photos) = 0 then raise exception '내용이나 사진을 넣어 주세요'; end if;
  if not public._post_photo_ok(v_photos, r.photos) then raise exception '사진을 다시 올려 주세요'; end if;
  update public.posts set body = v_body, photos = v_photos,
      mentions = case when p_mentions is null then mentions else array(select distinct m from unnest(p_mentions) m where m is not null limit 20) end,
      edited_at = now(), mod_scanned_at = null
    where id = p_post;
  begin perform public.jigi_call('scan'); exception when others then null; end;
end $function$;
CREATE OR REPLACE FUNCTION public.edit_work(p_post uuid, p_title text, p_note text, p_photos text[], p_add_techniques text[] DEFAULT '{}'::text[], p_add_custom text[] DEFAULT '{}'::text[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r public.posts; w public.works; v_title text := nullif(btrim(coalesce(p_title,'')),''); v_note text := nullif(btrim(coalesce(p_note,'')),'');
  v_photos text[] := coalesce(p_photos,'{}'); v_known text[]; v_custom text[]; v_until timestamptz;
begin
  if auth.uid() is null then raise exception '로그인이 필요해요'; end if;
  if not public.is_active_user() then raise exception '지금은 글을 고칠 수 없어요'; end if;
  select post_restricted_until into v_until from public.profiles where id = auth.uid();
  if v_until is not null and v_until > now() then raise exception '글쓰기가 제한된 동안에는 고칠 수 없어요'; end if;
  select * into r from public.posts where id = p_post and author_id = auth.uid() for update;
  if not found and not exists (select 1 from public.posts where id = p_post) then raise exception '이미 지워진 글이에요'; end if;
  if r.id is null or r.work_id is null then raise exception '내 완성작품 인증만 고칠 수 있어요'; end if;
  select * into w from public.works where id = r.work_id and profile_id = auth.uid() for update;
  if not found then raise exception '내 완성작품 인증만 고칠 수 있어요'; end if;
  if w.event_id is not null or exists (select 1 from public.ddeuchin_claims c where c.post_id = p_post) then raise exception '이벤트에 접수된 글은 고칠 수 없어요'; end if;
  if v_title is null then raise exception '작품 이름을 적어 주세요'; end if;
  if cardinality(v_photos) = 0 then raise exception '작품 사진이 필요해요'; end if;
  if cardinality(v_photos) > 4 then raise exception '사진은 4장까지예요'; end if;
  if not public._post_photo_ok(v_photos, r.photos || coalesce(w.photos,'{}')) then raise exception '사진을 다시 올려 주세요'; end if;
  v_custom := array(select distinct x from (select unnest(coalesce(w.custom_techniques,'{}')) x union all
               select left(btrim(x),30) from unnest(coalesce(p_add_custom,'{}')) x where btrim(x) <> '') q limit 20);
  if public.contains_banned(v_title) or public.contains_banned(array_to_string(v_custom,' ')) then raise exception '커뮤니티 가이드라인에 맞지 않는 표현이 있어요'; end if;
  v_known := array(select t.id from public.techniques t where t.id = any(coalesce(w.techniques,'{}') || coalesce(p_add_techniques,'{}')) order by t.sort);
  update public.works set title = v_title, note = v_note, photos = v_photos, photo_url = v_photos[1], techniques = v_known, custom_techniques = v_custom where id = w.id;
  update public.posts set body = coalesce(v_note, v_title), photos = v_photos, edited_at = now(), mod_scanned_at = null where id = p_post;
  begin perform public.jigi_call('scan'); exception when others then null; end;
end $function$;
