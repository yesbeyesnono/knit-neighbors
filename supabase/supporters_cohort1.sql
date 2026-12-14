-- 216. 1기 서포터즈 선정 반영 (2026-12-13 대표 [이정표 #6], 마이그레이션 supporters_cohort1 · 시안 supporters1_badge_v1 A안)
--   · supporter_cohorts.ends_at(활동 끝 — 앱이 프로필의 '함께하고 있어요/함께했어요'를 가름. 끝나도 배지는 남는다)
--   · supporter_cohort_enroll(기수): 그 기수 신청자(supporter_applies)를 supporters 에 등록 + profiles.supporter_badge = '<기수 이름> 서포터즈'
--     (앱의 배지·지도 리본은 이 글을 그대로 읽는다 — 2기가 생기면 코드 수정 없이 '2기')
--   · supporter_cohort_announce(기수): 단체방 '서포터즈-<기수>'(방장 지기 + 대표 + 선정된 분) · 공지 글(그 시점 닉네임) · 시작 공지 카드 · 지기 메모
--   · 옛 점수제(등급 finalize_supporters · supporters_enabled)는 그대로 꺼 둔다 — 이 파일은 켜지 않는다
--   · 둘 다 서버(예약·SQL)만 부른다. 여러 번 불러도 같은 결과

alter table public.supporter_cohorts add column if not exists ends_at timestamptz;
update public.supporter_cohorts set ends_at = '2027-03-01 00:00:00+09' where id = 1 and ends_at is null;   -- 1기 활동 ~2027-02-28

create or replace function public.supporter_cohort_enroll(p_cohort integer)
returns integer language plpgsql security definer set search_path to 'public' as $fn$
declare c public.supporter_cohorts; r record; code text; n integer := 0;
begin
  select * into c from public.supporter_cohorts where id = p_cohort;
  if c.id is null then raise exception 'no cohort'; end if;
  for r in select a.user_id from public.supporter_applies a join public.profiles p on p.id = a.user_id
            where a.season = c.name and p.deleted_at is null and not coalesce(p.is_test, false)
              and not exists (select 1 from public.supporters s where s.user_id = a.user_id and s.cohort_id = c.id)
            order by a.created_at loop
    loop code := upper(substr(encode(extensions.gen_random_bytes(4), 'hex'), 1, 6)); exit when not exists (select 1 from public.supporters where ref_code = code); end loop;
    insert into public.supporters(user_id, cohort_id, started_at, ends_at, ref_code)
      values (r.user_id, c.id, now(), coalesce(c.ends_at, now() + interval '90 days'), code);
    n := n + 1;
  end loop;
  update public.profiles p set supporter_badge = c.name || ' 서포터즈'
    from public.supporters s where s.user_id = p.id and s.cohort_id = c.id and s.status = 'active'
     and p.supporter_badge is distinct from c.name || ' 서포터즈';
  return n;
end $fn$;

create or replace function public.supporter_cohort_announce(p_cohort integer)
returns jsonb language plpgsql security definer set search_path to 'public' as $fn$
declare
  sup  constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e';   -- 뜨개동네 지기(방장)
  boss constant uuid := 'bfde3b69-abb7-4aa1-ae98-8a0246882fa7';   -- 대표 계정
  c public.supporter_cohorts; rid uuid; names text; n integer; v_room text; v_title text; v_src text; v_cid text; v_img text; card jsonb;
begin
  select * into c from public.supporter_cohorts where id = p_cohort;
  if c.id is null then raise exception 'no cohort'; end if;
  select count(*), string_agg(p.nickname, ' · ' order by s.id) into n, names
    from public.supporters s join public.profiles p on p.id = s.user_id
   where s.cohort_id = c.id and s.status = 'active' and p.deleted_at is null;
  if n = 0 then return jsonb_build_object('error', 'EMPTY'); end if;
  v_room  := '서포터즈-' || c.name;
  v_title := '니트업 ' || c.name || ' 서포터즈를 소개합니다';
  v_src   := 'seed:supporters' || c.id;
  v_cid   := to_char(now() at time zone 'Asia/Seoul', 'YYYYMMDD') || '-supporters' || c.id || '-intro';
  v_img   := 'https://app.knitup.co.kr/images/notice-supporters' || c.id || '-intro.jpg';

  -- ① 단체방
  select id into rid from public.rooms where kind = 'group' and title = v_room and created_by = sup limit 1;
  if rid is null then insert into public.rooms(kind, title, created_by) values ('group', v_room, sup) returning id into rid; end if;
  insert into public.room_members(room_id, profile_id)
    select rid, x.id from (select sup as id union select boss
      union select s.user_id from public.supporters s join public.profiles p on p.id = s.user_id
             where s.cohort_id = c.id and s.status = 'active' and p.deleted_at is null) x
    on conflict do nothing;
  if not exists (select 1 from public.messages where room_id = rid) then
    insert into public.messages(room_id, sender_id, body, support_seen) values (rid, sup,
      format(E'%s 방이 열렸어요.\n%s 서포터즈로 함께해 주셔서 고맙습니다. 앞으로의 활동을 이 방에서 함께 이야기해요.', v_room, c.name), true);
  end if;

  -- ② 공지 글 (닉네임은 지금 시점의 것)
  insert into public.news_posts(kind, title, body, image_url, src)
    values ('notice', v_title,
      format(E'%s 서포터즈 %s분이 선정되었어요. 함께해 주셔서 고맙습니다.\n\n%s\n\n다음 업데이트부터 지도와 프로필에서 %s 서포터즈 배지를 볼 수 있어요.\n\n선정되신 분들은 "%s" 방에서 앞으로의 활동을 함께 이야기해요.', c.name, n, names, c.name, v_room),
      v_img, v_src)
    on conflict (src) do update set title = excluded.title, body = excluded.body, image_url = excluded.image_url, active = true;

  -- ③ 시작 공지 카드 (이미 같은 기수의 소개 카드가 있으면 다시 넣지 않는다)
  if not exists (select 1 from public.app_config, jsonb_array_elements(value) e where key = 'home_notices_v2' and e->>'id' like '%-supporters' || c.id || '-intro') then
    card := jsonb_build_object('id', v_cid, 'img', v_img, 'kicker', '서포터즈', 'title', v_title,
      'body', format(E'%s 서포터즈 %s분이 선정되었어요.\n함께해 주셔서 고맙습니다.', c.name, n), 'active', true);
    update public.app_config set value = jsonb_build_array(card || jsonb_build_object('btn2', '소개 보기', 'link2', jsonb_build_object('type', 'news', 'src', v_src))) || value where key = 'home_notices_v2';
    update public.app_config set value = jsonb_build_array(card) || value where key = 'home_notices' and jsonb_typeof(value) = 'array';
  end if;

  -- ④ 지기 메모(문의 응대가 읽는 공개된 사실)
  update public.jigi_config set value = regexp_replace(value, '· ' || c.name || ' 서포터즈:[^\n]*',
      format('· %s 서포터즈: 모집은 끝났고 %s분이 선정되어 공지로 소개했어요. 활동은 2027년 2월 28일까지. 배지는 다음 업데이트부터 지도와 프로필에 보여요. 선정된 분들은 채팅의 "%s" 방에서 이야기해요. 첫 만남 날짜·장소와 선물·혜택은 아직 정해지지 않았으니 말하지 않아요.', c.name, n, v_room))
   where key = 'sup_notes' and c.id = 1;

  begin perform cron.unschedule('supporters' || c.id || '-announce'); exception when others then null; end;   -- 한 번 하고 예약을 지운다
  return jsonb_build_object('room', rid, 'members', n, 'card', v_cid);
end $fn$;

revoke all on function public.supporter_cohort_enroll(integer), public.supporter_cohort_announce(integer) from public, anon, authenticated;
grant execute on function public.supporter_cohort_enroll(integer), public.supporter_cohort_announce(integer) to service_role;
