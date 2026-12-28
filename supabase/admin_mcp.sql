-- 253. 관리자 전용 Claude 연결(2026-12-28 대표: "라우럴 님의 클로드에서도 동일하게 관리")
--   라우럴 님 같은 담당자가 자기 Claude 에서 뜨개동네를 관리한다. Edge Function admin-mcp 가 받아 아래 함수들만 부른다(service_role 만 실행).
--   · 열쇠는 콘솔에서 본인이 만들고 한 번만 보임(서버에는 해시만) · 부르는 것은 콘솔과 같은 admin_* 함수 — 그 관리자의 이름으로 돌고 admin_logs 에 남음
--   · 조회(SQL)는 읽기만 하는 역할 mcp_reader 로 — 열쇠·토큰 표와 회원끼리의 채팅 본문은 볼 수 없음 · 바꾸는 일은 미리 보기 → 확인 번호 두 단계

create table if not exists public.admin_mcp_keys (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  key_hash text not null unique,
  label text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create table if not exists public.admin_mcp_pending (
  code text primary key,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  fn text not null, args jsonb not null,
  created_at timestamptz not null default now(),
  used_at timestamptz
);
create table if not exists public.admin_mcp_logs (
  id bigint generated always as identity primary key,
  profile_id uuid references public.profiles(id) on delete set null,
  tool text not null, target text, ok boolean not null default true, err text,
  created_at timestamptz not null default now()
);
create index if not exists admin_mcp_logs_at on public.admin_mcp_logs(created_at desc);
alter table public.admin_mcp_keys enable row level security;
alter table public.admin_mcp_pending enable row level security;
alter table public.admin_mcp_logs enable row level security;
revoke all on public.admin_mcp_keys, public.admin_mcp_pending, public.admin_mcp_logs from public, anon, authenticated;
grant all on public.admin_mcp_keys, public.admin_mcp_pending, public.admin_mcp_logs to service_role;

-- 콘솔: 내 열쇠 만들기(한 사람 하나 — 새로 만들면 앞의 것은 끊김) · 목록 · 끊기
create or replace function public.admin_mcp_key_new(p_label text default null)
returns text language plpgsql security definer set search_path to 'public', 'extensions' as $f$
declare k text; uid uuid := auth.uid();
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다' using errcode = '42501'; end if;
  if exists (select 1 from public.admins where profile_id = uid and mfa_email) then
    raise exception '메일 인증번호로 로그인하는 관리자는 아직 이 연결을 쓸 수 없어요' using errcode = 'P0001'; end if;
  update public.admin_mcp_keys set revoked_at = now() where profile_id = uid and revoked_at is null;
  k := 'knk_' || encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.admin_mcp_keys(profile_id, key_hash, label) values (uid, encode(extensions.digest(k, 'sha256'), 'hex'), left(nullif(btrim(coalesce(p_label,'')),''), 60));
  perform public.admin_log('mcp_key_new', 'admin', uid::text, null);
  return k;
end $f$;

create or replace function public.admin_mcp_key_list()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $f$
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'nick', p.nickname, 'mine', k.profile_id = auth.uid(), 'at', k.created_at, 'used', k.last_used_at,
      'n', (select count(*) from public.admin_mcp_logs l where l.profile_id = k.profile_id and l.created_at >= k.created_at)) order by k.id desc), '[]'::jsonb)
    from public.admin_mcp_keys k join public.profiles p on p.id = k.profile_id where k.revoked_at is null);
end $f$;

create or replace function public.admin_mcp_key_revoke(p_id bigint)
returns void language plpgsql security definer set search_path to 'public' as $f$
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다' using errcode = '42501'; end if;
  update public.admin_mcp_keys set revoked_at = now() where id = p_id and revoked_at is null;
  perform public.admin_log('mcp_key_revoke', 'admin', p_id::text, null);
end $f$;

-- 단체방 지우기(콘솔에는 없던 것 — 2026-12-28 대표가 방 하나를 지운 일과 같은 일). 모임·클래스 방은 안 됨
create or replace function public.admin_room_delete(p_room uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare r public.rooms; n int; m jsonb;
begin
  r := public._admin_group_ok(p_room);
  if exists (select 1 from public.meetups where room_id = p_room) or exists (select 1 from public.shop_posts where room_id = p_room) or exists (select 1 from public.tg_room_links where room_id = p_room) then
    raise exception '모임·클래스 방이나 텔레그램과 이은 방은 여기서 지울 수 없어요' using errcode = 'P0001'; end if;
  select count(*) into n from public.messages where room_id = p_room;
  select coalesce(jsonb_agg(p.nickname), '[]'::jsonb) into m from public.room_members rm join public.profiles p on p.id = rm.profile_id where rm.room_id = p_room and rm.left_at is null;
  delete from public.rooms where id = p_room;
  perform public.admin_log('room_delete', 'room', p_room::text, jsonb_build_object('title', r.title, 'messages', n, 'members', m));
  return jsonb_build_object('title', r.title, 'messages', n, 'members', m);
end $f$;

revoke all on function public.admin_mcp_key_new(text), public.admin_mcp_key_list(), public.admin_mcp_key_revoke(bigint), public.admin_room_delete(uuid) from public, anon;
grant execute on function public.admin_mcp_key_new(text), public.admin_mcp_key_list(), public.admin_mcp_key_revoke(bigint), public.admin_room_delete(uuid) to authenticated, service_role;

-- ---------- 아래는 Edge Function(service_role)만 부른다 ----------
create or replace function public._mcp_uid(p_key text)
returns uuid language sql stable security definer set search_path to 'public', 'extensions' as $f$
  select k.profile_id from public.admin_mcp_keys k
    join public.admins a on a.profile_id = k.profile_id and not a.mfa_email
    join public.profiles p on p.id = k.profile_id and p.deleted_at is null and p.suspended_at is null
   where k.revoked_at is null and k.key_hash = encode(extensions.digest(p_key, 'sha256'), 'hex')
$f$;

create or replace function public.mcp_who(p_key text)
returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare uid uuid := public._mcp_uid(p_key);
begin
  if uid is null then return null; end if;
  update public.admin_mcp_keys set last_used_at = now() where profile_id = uid and revoked_at is null;
  return (select jsonb_build_object('id', id, 'nick', nickname) from public.profiles where id = uid);
end $f$;

-- 관리자 함수의 종류: deny 여기서는 못 함 · read 보기 · write 바꾸기 · danger 되돌리기 어렵거나 여러 회원에게 닿음
create or replace function public._mcp_risk(p_fn text)
returns text language sql immutable set search_path to 'public' as $f$
  select case
    when p_fn !~ '^admin_[a-z_]+$' then 'deny'
    when p_fn ~ '^admin_mcp_' or p_fn in ('admin_set_admin','admin_pw_mark','admin_claim_invite','admin_invite_check','admin_log','admin_chat_scan_set','admin_jigi_tool') then 'deny'
    when p_fn in ('admin_app_errors','admin_auto_jobs','admin_bc_options','admin_broadcast_history','admin_broadcast_preview','admin_chat_flag_ctx','admin_chat_flags','admin_ddeuchin_list','admin_ddeuchin_rooms',
      'admin_dong_map','admin_dong_overview','admin_event_apps','admin_find_users','admin_friend_stats','admin_friend_wants','admin_knit_dates','admin_leave_reasons','admin_meetup_stats','admin_meetups',
      'admin_member_stats','admin_members','admin_news_list','admin_notice_stats','admin_orders','admin_partner_list','admin_pattern_sales','admin_progress','admin_progress_member','admin_report_detail',
      'admin_source_list','admin_source_makers','admin_srv_errors','admin_stash_search','admin_stats','admin_support_stats','admin_supporter_applies','admin_tags','admin_talk_list','admin_talk_member','admin_talk_room',
      'admin_work_queue','admin_world_kr_search','admin_world_market','admin_world_match','admin_world_overview','admin_world_yarn','admin_world_yarns','admin_xmas_draw','admin_xmas_ev_list','admin_xmas_ev_log',
      'admin_xmas_ev_stats','admin_yarn_color_summary','admin_yarn_demand','admin_yarn_detail_stats','admin_yarn_overview','admin_yarn_queue','admin_yarn_stats') then 'read'
    when p_fn ~ '(delete|suspend|broadcast|notify|merge|lottery|remove|bulk)' or p_fn in ('admin_xmas_draw_done','admin_member_edit','admin_meetup_edit','admin_chat_flag_resolve','admin_chat_room_open','admin_set_home_notice','admin_home_notices_toggle','admin_news_save','admin_set_author') then 'danger'
    else 'write' end
$f$;

create or replace function public.mcp_actions()
returns jsonb language sql stable security definer set search_path to 'public' as $f$
  select coalesce(jsonb_agg(jsonb_build_object('action', p.proname, 'args', pg_get_function_arguments(p.oid), 'kind', public._mcp_risk(p.proname)) order by p.proname, p.pronargs), '[]'::jsonb)
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.proname like 'admin\_%' and public._mcp_risk(p.proname) <> 'deny'
$f$;

-- 관리자 함수 하나를 그 관리자의 이름으로 부른다
create or replace function public._mcp_run(p_uid uuid, p_fn text, p_args jsonb)
returns jsonb language plpgsql security definer set search_path to 'public', 'extensions' as $f$
declare pr record; parts text[] := '{}'; i int; nm text; ty text; res jsonb; ks text[];
begin
  if public._mcp_risk(p_fn) = 'deny' then raise exception '이 연결에서는 할 수 없는 일이에요: %', p_fn using errcode = 'P0001'; end if;
  p_args := coalesce(p_args, '{}'::jsonb);
  if jsonb_typeof(p_args) <> 'object' then raise exception 'args 는 {"이름": 값} 모양이어야 해요' using errcode = 'P0001'; end if;
  select coalesce(array_agg(k), '{}') into ks from jsonb_object_keys(p_args) k;
  select p.oid, p.pronargs, p.pronargdefaults, p.proretset, p.prorettype, p.proargtypes::oid[] as at, p.proargnames as an into pr
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.proname = p_fn
     and ks <@ coalesce(p.proargnames[1:p.pronargs], '{}')
     and coalesce(p.proargnames[1:p.pronargs - p.pronargdefaults], '{}') <@ ks
   order by p.pronargs limit 1;
  if pr.oid is null then raise exception '이름이나 필요한 값이 맞지 않아요: %', p_fn using errcode = 'P0001'; end if;
  for i in 1..pr.pronargs loop
    nm := pr.an[i]; continue when not (nm = any(ks));
    ty := format_type(pr.at[i - 1 + array_lower(pr.at, 1)], null);
    parts := parts || case
      when ty in ('jsonb','json') then format('%I => ($1->%L)::%s', nm, nm, ty)
      when ty like '%[]' then format('%I => (case when jsonb_typeof($1->%L) = ''array'' then (select coalesce(array_agg(v), ''{}'') from jsonb_array_elements_text($1->%L) v)::%s end)', nm, nm, nm, ty)
      else format('%I => ($1->>%L)::%s', nm, nm, ty) end;
  end loop;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_uid::text, true);
  if not public.is_admin() then raise exception '관리자만 가능합니다' using errcode = '42501'; end if;
  if pr.prorettype = 'void'::regtype then
    execute format('select null::jsonb from (select public.%I(%s)) x', p_fn, array_to_string(parts, ', ')) into res using p_args;
    res := jsonb_build_object('ok', true);
  elsif pr.proretset then
    execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from public.%I(%s) t', p_fn, array_to_string(parts, ', ')) into res using p_args;
  else
    execute format('select to_jsonb(public.%I(%s))', p_fn, array_to_string(parts, ', ')) into res using p_args;
  end if;
  return coalesce(res, 'null'::jsonb);
end $f$;

create or replace function public.mcp_look(p_key text, p_fn text, p_args jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare uid uuid := public._mcp_uid(p_key); r jsonb;
begin
  if uid is null then raise exception 'NO_KEY' using errcode = '42501'; end if;
  if public._mcp_risk(p_fn) <> 'read' then raise exception '보는 일이 아니에요 — do_action 을 쓰세요: %', p_fn using errcode = 'P0001'; end if;
  r := public._mcp_run(uid, p_fn, p_args);
  insert into public.admin_mcp_logs(profile_id, tool, target) values (uid, 'look', p_fn);
  return r;
end $f$;

-- 바꾸는 일 1단계: 확인 번호(10분, 한 번만). 무엇을 하는지는 Edge 가 되돌려 보여 준다
create or replace function public.mcp_prepare(p_key text, p_fn text, p_args jsonb)
returns jsonb language plpgsql security definer set search_path to 'public', 'extensions' as $f$
declare uid uuid := public._mcp_uid(p_key); c text; k text := public._mcp_risk(p_fn);
begin
  if uid is null then raise exception 'NO_KEY' using errcode = '42501'; end if;
  if k not in ('write','danger') then raise exception '이 연결에서는 할 수 없는 일이에요: %', p_fn using errcode = 'P0001'; end if;
  if not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = p_fn) then raise exception '없는 이름이에요: %', p_fn using errcode = 'P0001'; end if;
  delete from public.admin_mcp_pending where created_at < now() - interval '1 day';
  c := upper(encode(extensions.gen_random_bytes(4), 'hex'));
  insert into public.admin_mcp_pending(code, profile_id, fn, args) values (c, uid, p_fn, coalesce(p_args, '{}'::jsonb));
  return jsonb_build_object('code', c, 'kind', k);
end $f$;

create or replace function public.mcp_do(p_key text, p_code text)
returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare uid uuid := public._mcp_uid(p_key); d public.admin_mcp_pending; r jsonb;
begin
  if uid is null then raise exception 'NO_KEY' using errcode = '42501'; end if;
  update public.admin_mcp_pending set used_at = now() where code = upper(btrim(p_code)) and profile_id = uid and used_at is null and created_at > now() - interval '10 minutes' returning * into d;
  if d.code is null then raise exception '확인 번호가 없거나 지났어요(10분) — 처음부터 다시 해 주세요' using errcode = 'P0001'; end if;
  r := public._mcp_run(uid, d.fn, d.args);
  insert into public.admin_mcp_logs(profile_id, tool, target) values (uid, 'do', d.fn);
  return jsonb_build_object('action', d.fn, 'result', r);
end $f$;

create or replace function public.mcp_log(p_key text, p_tool text, p_target text, p_err text)
returns void language sql security definer set search_path to 'public' as $f$
  insert into public.admin_mcp_logs(profile_id, tool, target, ok, err) values (public._mcp_uid(p_key), left(p_tool, 40), left(p_target, 600), p_err is null, left(p_err, 300))
$f$;

-- ---------- 읽기 전용 조회 ----------
do $d$ begin if not exists (select 1 from pg_roles where rolname = 'mcp_reader') then create role mcp_reader nologin bypassrls; end if; end $d$;
grant mcp_reader to postgres;
grant usage on schema public to mcp_reader;

-- 채팅: 지기가 든 방의 글만 본문까지, 나머지는 언제 누가 보냈는지만(회원끼리의 대화 본문은 이 연결로 보지 않는다)
create or replace view public.mcp_support_messages as
  select m.id, m.room_id, m.sender_id, m.body, m.photo_url, m.by_ai, m.created_at, m.card->>'type' as card_type
    from public.messages m where exists (select 1 from public.room_members rm where rm.room_id = m.room_id and rm.profile_id = 'e120eb67-b254-4008-92d8-08c95c821e9e');
create or replace view public.mcp_message_meta as
  select m.id, m.room_id, m.sender_id, m.by_ai, m.created_at, m.photo_url is not null as has_photo, m.card->>'type' as card_type from public.messages m;
revoke all on public.mcp_support_messages, public.mcp_message_meta from public, anon, authenticated;

do $d$ declare t text; begin
  for t in select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p','v') loop
    if t in ('messages','knit_says','chat_flags','jigi_config','jigi_chat','lab_keys','lab_docs','lab_patterns','device_tokens','mod_pending','cafe_invites','cafe_surveys','admin_invites','admin_pw_proofs',
             'admin_mcp_keys','admin_mcp_pending','api_rate','partner_invites','partner_invite_hits','pattern_contents','radar_sources','orders','event_shipping','shop_claims','meet_pay','chat_push_log','xmas_draw_winners',
             'geography_columns','geometry_columns','spatial_ref_sys')
       then execute format('revoke all on public.%I from mcp_reader', t);
    else execute format('grant select on public.%I to mcp_reader', t); end if;
  end loop;
end $d$;

create or replace function public.mcp_sql_run(p_sql text)
returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare r jsonb;
begin
  -- net 표에는 서버가 보낸 요청의 열쇠가 남을 수 있는데 누구나 읽게 되어 있어(권한을 뺄 수 없음) 이름으로 막는다. 글로 만든 SQL 을 돌리는 함수도 막아야 돌아가는 길이 없다
  if p_sql ~* '(http_request_queue|_http_response|u&"|_xml|xmltable|ts_stat|ts_rewrite|crosstab|dblink|pg_read|pg_ls|pg_stat|lo_get|lo_import|set_config|current_setting|\mprosrc\M|pg_get_functiondef)' then
    raise exception '이 조회는 할 수 없어요' using errcode = 'P0001'; end if;
  set transaction read only;
  execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from (select * from (%s) q limit 500) t', p_sql) into r;
  return r;
end $f$;
-- 회원 위치 칸은 빼고
do $d$ begin revoke select on public.profiles from mcp_reader;
  execute (select format('grant select (%s) on public.profiles to mcp_reader', string_agg(quote_ident(attname), ', ')) from pg_attribute where attrelid = 'public.profiles'::regclass and attnum > 0 and not attisdropped and attname <> 'location'); end $d$;
grant create on schema public to mcp_reader;
alter function public.mcp_sql_run(text) owner to mcp_reader;
revoke create on schema public from mcp_reader;

revoke all on function public._mcp_uid(text), public.mcp_who(text), public._mcp_risk(text), public.mcp_actions(), public._mcp_run(uuid, text, jsonb), public.mcp_look(text, text, jsonb),
  public.mcp_prepare(text, text, jsonb), public.mcp_do(text, text), public.mcp_log(text, text, text, text), public.mcp_sql_run(text) from public, anon, authenticated;
grant execute on function public.mcp_who(text), public.mcp_actions(), public.mcp_look(text, text, jsonb), public.mcp_prepare(text, text, jsonb), public.mcp_do(text, text),
  public.mcp_log(text, text, text, text), public.mcp_sql_run(text) to service_role;
revoke all on function public._mcp_run(uuid, text, jsonb), public._mcp_uid(text) from service_role;
