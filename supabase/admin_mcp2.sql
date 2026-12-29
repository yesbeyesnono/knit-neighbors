-- 254. 라우럴 님 연결에서 빠져 있던 일 채우기(2026-12-29 대표 "권한 다 주라고"·"권한을 제대로 주고 연결하라고")
--   · 시작 공지 카드 만들기·고치기·예약(admin_notice_save) · 지우기(admin_notice_delete) · 올린 그림 목록(admin_notice_images)
--   · 콘솔이 표에 바로 쓰던 일(일정·실 색·판매처 등) = admin_table_save · 오늘 화면의 처리(admin_jigi_tool)와 관리자 더하기·빼기도 연다
--   · 남긴 것: 채팅 자동 점검 켜기(대표가 따로 말할 때만), 연결 열쇠 만들기(콘솔에서 본인만)

-- 공지 그림: 공개 보관함 posts 의 notices/ 자리(깔린 앱이 이미 아는 주소라 새 앱 없이 보임). 홈페이지 images/ 로도 10분마다 복사됨(공지 글 그림용)
drop policy if exists storage_posts_notices_admin on storage.objects;
create policy storage_posts_notices_admin on storage.objects for all to authenticated
  using (bucket_id = 'posts' and (storage.foldername(name))[1] = 'notices' and public.is_admin())
  with check (bucket_id = 'posts' and (storage.foldername(name))[1] = 'notices' and public.is_admin());

create or replace function public.notice_image_queue()
returns jsonb language sql stable security definer set search_path to 'public' as $f$
  select coalesce(jsonb_agg(x.n), '[]'::jsonb) from (select split_part(o.name, '/', 2) n from storage.objects o
    where o.bucket_id = 'posts' and o.name ~ '^notices/up-[a-z0-9-]+\.jpg$' order by o.created_at desc limit 60) x
$f$;
revoke all on function public.notice_image_queue() from public;
grant execute on function public.notice_image_queue() to anon, authenticated, service_role;

create or replace function public.admin_notice_images()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $f$
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('uploaded_at', to_char(x.created_at at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI'), 'by', x.nick,
      'card_img', 'https://api.knitup.co.kr/storage/v1/object/public/posts/' || x.name, 'news_image_url', 'https://app.knitup.co.kr/images/' || split_part(x.name, '/', 2)) order by x.created_at desc), '[]'::jsonb)
    from (select o.name, o.created_at, (select nickname from public.profiles where id::text = o.owner_id) nick from storage.objects o
           where o.bucket_id = 'posts' and o.name ~ '^notices/up-' order by o.created_at desc limit 20) x);
end $f$;

create or replace function public._notice_ts(t text)
returns timestamptz language sql immutable set search_path to 'public' as $f$
  select case when nullif(btrim(t),'') is null then null when btrim(t) ~ '(Z|[+-][0-9]{2}:?[0-9]{2})$' then btrim(t)::timestamptz else btrim(t)::timestamp at time zone 'Asia/Seoul' end
$f$;

create or replace function public.admin_notice_save(p jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare v jsonb; o jsonb; n jsonb; v_id text := nullif(btrim(coalesce(p->>'id','')),''); l jsonb; ty text; ok boolean; s timestamptz; u timestamptz; act boolean; d date := (now() at time zone 'Asia/Seoul')::date; r public.ops_schedule; k text;
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다' using errcode = '42501'; end if;
  select value into v from public.app_config where key = 'home_notices_v2' for update;
  if v is null or jsonb_typeof(v) <> 'array' then v := '[]'::jsonb; end if;
  if v_id is not null then select e into o from jsonb_array_elements(v) e where e->>'id' = v_id limit 1; end if;
  if v_id is not null and o is null and v_id !~ '^[0-9]{8}-[a-z0-9-]{2,40}$' then raise exception 'id 는 20261231-thanks 같은 모양이어야 해요' using errcode = 'P0001'; end if;
  if v_id is null then v_id := to_char(now() at time zone 'Asia/Seoul', 'YYYYMMDD') || '-' || substr(md5(random()::text), 1, 6); end if;
  n := coalesce(o, jsonb_build_object('id', v_id, 'active', false, 'kicker', '', 'body', ''));
  foreach k in array array['kicker','title','body'] loop if p ? k then n := n || jsonb_build_object(k, btrim(coalesce(p->>k,''))); end if; end loop;
  if coalesce(n->>'title','') = '' then raise exception '제목을 적어 주세요' using errcode = 'P0001'; end if;
  if length(n->>'title') > 40 or length(n->>'body') > 160 or length(n->>'kicker') > 40 then raise exception '제목 40자 · 문구 160자(두 줄) · 작은 제목 40자까지예요' using errcode = 'P0001'; end if;
  if p ? 'img' then
    if nullif(btrim(coalesce(p->>'img','')),'') is null then n := n - 'img';
    elsif p->>'img' !~ '^https://(app\.knitup\.co\.kr/images/[A-Za-z0-9._-]+|api\.knitup\.co\.kr/storage/v1/object/public/(posts|shops)/[A-Za-z0-9._/-]+)\.(jpg|jpeg|webp|png)$' then
      raise exception '그림은 콘솔 › 공지·알림 보내기에서 올린 것이나 홈페이지 images 의 파일만 쓸 수 있어요' using errcode = 'P0001';
    else n := n || jsonb_build_object('img', p->>'img'); end if;
  end if;
  -- 버튼 하나: 공지 글(news)은 btn2·link2, 홈페이지 화면(web)은 btn3·link3 자리로 — 그 종류를 모르는 옛 앱에는 [확인했어요]만 보인다
  if p ? 'btn' or p ? 'link' then
    n := n - 'btn' - 'link' - 'btn2' - 'link2' - 'btn3' - 'link3'; l := p->'link'; ty := l->>'type';
    if nullif(btrim(coalesce(p->>'btn','')),'') is not null then
      if jsonb_typeof(l) is distinct from 'object' then raise exception '버튼을 누르면 이동할 곳(link)이 필요해요' using errcode = 'P0001'; end if;
      if ty in ('post','meetup','event','shop','pattern','news') and coalesce(l->>'id','') ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$' then
        execute format('select exists(select 1 from public.%I where id = $1)', case ty when 'post' then 'posts' when 'meetup' then 'meetups' when 'event' then 'events' when 'shop' then 'shops' when 'pattern' then 'patterns' else 'news_posts' end) into ok using (l->>'id')::uuid;
        l := jsonb_build_object('type', ty, 'id', l->>'id');
      elsif ty = 'news' and l->>'src' is not null then ok := exists(select 1 from public.news_posts where src = l->>'src'); l := jsonb_build_object('type','news','src', l->>'src');
      elsif ty = 'web' then ok := coalesce(l->>'url','') ~ '^https://app\.knitup\.co\.kr/[a-z0-9-]+\.html$'; l := jsonb_build_object('type','web','url', l->>'url');
      elsif ty = 'view' then ok := coalesce(l->>'view','') in ('map','comm','chats','my','skills','stash','cert','support'); l := jsonb_strip_nulls(jsonb_build_object('type','view','view', l->>'view', 'tab', l->>'tab'));
      else ok := false; end if;
      if not coalesce(ok, false) then raise exception '버튼이 갈 곳을 찾지 못했어요 — link 를 다시 봐 주세요' using errcode = 'P0001'; end if;
      k := case ty when 'news' then '2' when 'web' then '3' else '' end;
      n := n || jsonb_build_object('btn' || k, left(btrim(p->>'btn'), 20), 'link' || k, l);
    end if;
  end if;
  if p ? 'pin' then n := n || jsonb_build_object('pin', coalesce((p->>'pin')::boolean, false)); end if;
  if p ? 'strip' then n := n || jsonb_build_object('strip', coalesce((p->>'strip')::boolean, false)); end if;
  if p ? 'until' then u := public._notice_ts(p->>'until'); n := case when u is null then n - 'until' else n || jsonb_build_object('until', u) end; end if;
  if n ? 'until' then u := (n->>'until')::timestamptz; end if;
  if p ? 'start_at' then s := public._notice_ts(p->>'start_at'); n := n - 'on_at'; end if;
  act := case when p ? 'active' then coalesce((p->>'active')::boolean, false) else coalesce((n->>'active')::boolean, false) end;
  if s is not null and s > now() then n := n || jsonb_build_object('on_at', s); act := false; end if;
  if p ? 'active' and act then n := n - 'on_at'; end if;
  if s is not null and s <= now() then act := true; end if;
  if u is not null and (act or n ? 'on_at') and u <= greatest(now(), coalesce(s, now())) then raise exception '내리는 때가 올리는 때보다 빨라요' using errcode = 'P0001'; end if;
  n := (n || jsonb_build_object('active', act)) - 'expired_at';
  -- 일정 표의 막대도 같이(ref) — 켜지고 꺼질 때의 맞춤은 트리거가 이어서 한다
  if act or n ? 'on_at' then
    s := coalesce((n->>'on_at')::timestamptz, now());
    select * into r from public.ops_schedule where ref = 'notice:' || v_id order by id desc limit 1;
    if r.id is null then
      insert into public.ops_schedule(kind, title, note, d_start, d_end, open_end, at_time, start_auto, ref, created_by)
        values ('period', left((n->>'title') || ' 카드', 80), case when n ? 'on_at' then '예약한 시각에 서버가 켬' else '공지 화면에서 켬' end, (s at time zone 'Asia/Seoul')::date, (u at time zone 'Asia/Seoul')::date, u is null,
                case when n ? 'on_at' then (s at time zone 'Asia/Seoul')::time end, n ? 'on_at', 'notice:' || v_id, auth.uid());
    else update public.ops_schedule set title = left((n->>'title') || ' 카드', 80), d_start = case when n ? 'on_at' then (s at time zone 'Asia/Seoul')::date else least(coalesce(r.d_start, d), d) end, d_end = (u at time zone 'Asia/Seoul')::date, open_end = u is null where id = r.id; end if;
  end if;
  if o is null then v := jsonb_build_array(n) || v;
  else v := (select jsonb_agg(case when e->>'id' = v_id then n else e end order by i) from jsonb_array_elements(v) with ordinality t(e, i)); end if;
  insert into public.app_config(key, value) values ('home_notices_v2', v) on conflict (key) do update set value = excluded.value, updated_at = now();
  perform public.admin_log('notice_save', 'app_config', v_id, n);
  return n;
end $f$;

create or replace function public.admin_notice_delete(p_id text)
returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare v jsonb; o jsonb;
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다' using errcode = '42501'; end if;
  select value into v from public.app_config where key = 'home_notices_v2' for update;
  select e into o from jsonb_array_elements(v) e where e->>'id' = p_id limit 1;
  if o is null then raise exception '공지를 찾을 수 없어요' using errcode = 'P0001'; end if;
  update public.app_config set value = coalesce((select jsonb_agg(e order by i) from jsonb_array_elements(v) with ordinality t(e, i) where e->>'id' <> p_id), '[]'::jsonb), updated_at = now() where key = 'home_notices_v2';
  if o ? 'on_at' then delete from public.ops_schedule where ref = 'notice:' || p_id; end if;
  perform public.admin_log('notice_delete', 'app_config', p_id, o);
  return o;
end $f$;

-- 예약한 카드 켜기(5분마다)
create or replace function public.notice_due()
returns int language plpgsql security definer set search_path to 'public' as $f$
declare v jsonb; c int;
begin
  select value into v from public.app_config where key = 'home_notices_v2' for update;
  select count(*) into c from jsonb_array_elements(coalesce(v, '[]'::jsonb)) e where e ? 'on_at' and (e->>'on_at')::timestamptz <= now();
  if c = 0 then return 0; end if;
  update public.app_config set updated_at = now(), value = (select jsonb_agg(case when e ? 'on_at' and (e->>'on_at')::timestamptz <= now() then (e - 'on_at') || '{"active":true}'::jsonb else e end order by i)
    from jsonb_array_elements(v) with ordinality t(e, i)) where key = 'home_notices_v2';
  return c;
end $f$;
revoke all on function public.notice_due(), public._notice_ts(text) from public, anon, authenticated;
select cron.schedule('notice-due', '*/5 * * * *', 'select public.notice_due()');

-- 콘솔이 표에 바로 쓰던 일(정해진 표만, 고치기·지우기는 한 줄씩)
create or replace function public.admin_table_save(p_table text, p_op text, p_key jsonb default null, p_row jsonb default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare cols text; sets text; wh text; r jsonb; c int; t regclass;
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다' using errcode = '42501'; end if;
  if p_table not in ('ops_schedule','broadcast_segments','yarn_colors','yarn_sellers','yarn_brand_aliases','shop_products') then raise exception '이 표는 여기서 고칠 수 없어요: %', p_table using errcode = 'P0001'; end if;
  t := ('public.' || p_table)::regclass;
  if p_op in ('insert','update') then
    if jsonb_typeof(p_row) is distinct from 'object' or exists (select 1 from jsonb_object_keys(p_row) k where not exists (select 1 from pg_attribute where attrelid = t and attname = k and attnum > 0 and not attisdropped)) then raise exception '칸 이름이 맞지 않아요' using errcode = 'P0001'; end if;
    select string_agg(quote_ident(k), ', '), string_agg(format('%1$I = s.%1$I', k), ', ') into cols, sets from jsonb_object_keys(p_row) k;
  end if;
  if p_op in ('update','delete') then
    if jsonb_typeof(p_key) is distinct from 'object' then raise exception '어느 줄인지(p_key)가 필요해요' using errcode = 'P0001'; end if;
    select string_agg(format('to_jsonb(x)->>%L = $1->>%L', k, k), ' and ') into wh from jsonb_object_keys(p_key) k;
    if wh is null then raise exception '어느 줄인지(p_key)가 필요해요' using errcode = 'P0001'; end if;
    execute format('select count(*), jsonb_agg(to_jsonb(x))->0 from %s x where %s', t, wh) into c, r using p_key;
    if c <> 1 then raise exception '한 줄만 고칠 수 있어요(지금 %줄)', c using errcode = 'P0001'; end if;
  end if;
  if p_op = 'insert' then execute format('with i as (insert into %1$s as z (%2$s) select %2$s from jsonb_populate_record(null::%1$s, $1) returning to_jsonb(z) j) select j from i', t, cols) into r using p_row;
  elsif p_op = 'update' then execute format('with i as (update %1$s x set %2$s from jsonb_populate_record(null::%1$s, $2) s where %3$s returning to_jsonb(x) j) select j from i', t, sets, wh) into r using p_key, p_row;
  elsif p_op = 'delete' then execute format('delete from %s x where %s', t, wh) using p_key;
  else raise exception 'p_op 은 insert · update · delete 예요' using errcode = 'P0001'; end if;
  perform public.admin_log('table_' || p_op, p_table, coalesce(r->>'id', p_key::text), jsonb_build_object('key', p_key, 'row', p_row));
  return r;
end $f$;

revoke all on function public.admin_notice_images(), public.admin_notice_save(jsonb), public.admin_notice_delete(text), public.admin_table_save(text, text, jsonb, jsonb) from public, anon;
grant execute on function public.admin_notice_images(), public.admin_notice_save(jsonb), public.admin_notice_delete(text), public.admin_table_save(text, text, jsonb, jsonb) to authenticated, service_role;

comment on function public.admin_notice_save(jsonb) is '앱을 열면 뜨는 시작 공지 카드 만들기·고치기·예약. p = {id(고칠 때 또는 20261231-thanks 모양), kicker 작은 제목, title 40자, body 두 줄(\n), img(admin_notice_images 의 card_img), btn 버튼 글, link 갈 곳, start_at 켤 때(예 2026-12-31T09:00+09:00 — 미래면 예약), until 내릴 때, pin 맨 앞, strip 홈 공지 줄, active 바로 켜기}. 넣은 칸만 바뀜. link: {type:news,id} 공지 글 · {type:post|meetup|event|shop|pattern,id} · {type:view,view:comm|map|cert|support…} · {type:web,url:https://app.knitup.co.kr/○○.html}';
comment on function public.admin_notice_images() is '콘솔에서 올린 공지 그림 목록(최근 20장). card_img 는 카드에, news_image_url 은 공지 글에(올린 뒤 15분쯤 걸림)';
comment on function public.admin_news_save(jsonb) is '앱 안 공지·새 소식 글. p = {id(고칠 때), kind notice|update, title 60자, body 1000자, image_url(admin_notice_images 의 news_image_url), active, published_at(예 2026-12-31T09:00+09:00 — 그때부터 보임)}. 돌려주는 값이 글 id → 카드의 link {type:news,id}';
comment on function public.admin_set_home_notice(jsonb) is '아주 옛 앱용 고정 공지(그림 없음) — 쓰지 말 것. 카드는 admin_notice_save';
comment on function public.admin_home_notices_toggle(text, boolean) is '이미 있는 시작 공지 카드를 바로 켜고 끄기';
comment on function public.admin_table_save(text, text, jsonb, jsonb) is '정해진 표에 한 줄 넣기·고치기·지우기: ops_schedule(콘솔 일정) · broadcast_segments · yarn_colors · yarn_sellers · yarn_brand_aliases · shop_products. p_op insert|update|delete, p_key {id:…}, p_row {칸:값}';
comment on function public.admin_jigi_tool(text, jsonb) is '콘솔 오늘 화면(mod_items)의 처리. p_name: dismiss_item {item_id} 문제없음으로 닫기 · hide_temp/unhide {post_id} 글 숨김·풀기 · send_warning · restrict_posting · revert_action {action_id} 되돌리기 등';

-- 종류: 관리자 화면의 함수 가운데 admin_ 으로 시작하지 않는 것 몇 개도 연다
create or replace function public._mcp_risk(p_fn text)
returns text language sql immutable set search_path to 'public' as $f$
  select case
    when p_fn in ('shop_stats','supporter_stats','class_applicants','meetup_applicants') then 'read'
    when p_fn !~ '^admin_[a-z_]+$' then 'deny'
    when p_fn ~ '^admin_mcp_' or p_fn in ('admin_pw_mark','admin_claim_invite','admin_invite_check','admin_log','admin_chat_scan_set') then 'deny'
    when p_fn in ('admin_app_errors','admin_auto_jobs','admin_bc_options','admin_broadcast_history','admin_broadcast_preview','admin_chat_flag_ctx','admin_chat_flags','admin_ddeuchin_list','admin_ddeuchin_rooms',
      'admin_dong_map','admin_dong_overview','admin_event_apps','admin_find_users','admin_friend_stats','admin_friend_wants','admin_knit_dates','admin_leave_reasons','admin_meetup_stats','admin_meetups',
      'admin_member_stats','admin_members','admin_news_list','admin_notice_images','admin_notice_stats','admin_orders','admin_partner_list','admin_pattern_sales','admin_progress','admin_progress_member','admin_report_detail',
      'admin_source_list','admin_source_makers','admin_srv_errors','admin_stash_search','admin_stats','admin_support_stats','admin_supporter_applies','admin_tags','admin_talk_list','admin_talk_member','admin_talk_room',
      'admin_work_queue','admin_world_kr_search','admin_world_market','admin_world_match','admin_world_overview','admin_world_yarn','admin_world_yarns','admin_xmas_draw','admin_xmas_ev_list','admin_xmas_ev_log',
      'admin_xmas_ev_stats','admin_yarn_color_summary','admin_yarn_demand','admin_yarn_detail_stats','admin_yarn_overview','admin_yarn_queue','admin_yarn_stats') then 'read'
    when p_fn ~ '(delete|suspend|broadcast|notify|merge|lottery|remove|bulk)' or p_fn in ('admin_set_admin','admin_notice_save','admin_jigi_tool','admin_xmas_draw_done','admin_member_edit','admin_meetup_edit','admin_chat_flag_resolve','admin_chat_room_open','admin_set_home_notice','admin_home_notices_toggle','admin_news_save','admin_set_author') then 'danger'
    else 'write' end
$f$;
create or replace function public.mcp_actions()
returns jsonb language sql stable security definer set search_path to 'public' as $f$
  select coalesce(jsonb_agg(jsonb_build_object('action', p.proname, 'args', pg_get_function_arguments(p.oid), 'kind', public._mcp_risk(p.proname), 'about', obj_description(p.oid, 'pg_proc')) order by p.proname, p.pronargs), '[]'::jsonb)
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and public._mcp_risk(p.proname) <> 'deny'
$f$;
-- p jsonb 하나만 받는 기능은 어떤 칸을 받는지 본문을 봐야 안다(이 저장소에 공개된 것과 같은 내용)
create or replace function public.mcp_action_src(p_fn text)
returns text language sql stable security definer set search_path to 'public' as $f$
  select string_agg(p.prosrc, E'\n----\n') from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = p_fn and public._mcp_risk(p_fn) <> 'deny'
$f$;
revoke all on function public.mcp_action_src(text) from public, anon, authenticated;
grant execute on function public.mcp_action_src(text) to service_role;

-- 조회: 콘솔에서 관리자가 보는 신청서·주문·당첨 표도(조회 글은 admin_mcp_logs 에 남음)
grant select on public.shop_claims, public.orders, public.event_shipping, public.meet_pay, public.xmas_draw_winners to mcp_reader;
