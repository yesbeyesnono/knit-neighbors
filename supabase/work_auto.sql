-- 235. 완성작품 인증 자동 처리 — 매일 아침 9시쯤 서버가 확인 대기 인증을 보고 승인·보완 요청을 보낸다
--   (2026-12-18 대표: "도안 정보 요청은 하지 말 것. 그 외 3가지 원인으로만 보완 요청 준비할 것. 보완 요청도 자동으로 보낼 것.")
--   보완 요청은 세 가지뿐: ① 미완성 ② 직접 찍은 사진이 아님 ③ 사진 불일치. 그 밖에는 모두 승인. 반려는 자동으로 하지 않는다.
--   판단은 Edge `work-auto`(사진을 직접 봄) → 실제 처리는 아래 work_auto_apply 가 콘솔과 같은 길(_work_review_do)로: 같은 알림 · 같은 기록.
--   work_reviews.source = 'auto', ai_used = true, ai_action = 처리, reason = 원인(unfinished · not_own · mismatch), raw_note = AI 가 본 것(대표용 한 줄)
--   스위치 jigi_config.work_auto ('on' 일 때만 돈다) · 매일 요약 jigi_config.work_auto_report ('on' = 매일 텔레그램, 'off' = 대표가 볼 것이 있을 때만)
--   테스트 계정의 인증은 건드리지 않는다. 같은 인증에 보완 요청이 이미 두 번 나갔으면 자동으로 또 보내지 않고 대표에게 넘긴다(hold).

-- ① 콘솔과 자동 처리가 함께 쓰는 몸통. admin_work_review 의 본문을 그대로 옮기고 처리한 사람(p_by)·출처(p_source)만 인자로 받는다
create or replace function public._work_review_do(p_work uuid, p_action text, p_note text, p_by uuid, p_source text)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare w public.works; v_post uuid; v_note text := nullif(left(btrim(coalesce(p_note,'')), 300), ''); v_title text; sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e';
  v_snap jsonb; v_rev bigint;
begin
  select * into w from public.works where id = p_work for update;
  if not found then raise exception '인증을 찾을 수 없어요'; end if;
  v_snap := public._work_review_snap(w.id);
  select q.id into v_post from public.posts q where q.work_id = w.id and q.parent_id is null order by q.created_at limit 1;
  v_title := '「'||coalesce(nullif(btrim(w.title),''),'작품')||'」';
  if p_action = 'approve' then
    if w.review_status = 'approved' then raise exception '이미 승인된 인증이에요'; end if;
    update public.works set review_status = 'approved', reviewed_at = now(), reviewed_by = p_by where id = w.id;
    update public.posts set hidden = false, created_at = now() where id = v_post and hidden and not coalesce(hidden_by_mod, false) and archived_at is null;
    insert into public.notifications(recipient_id, actor_id, kind, post_id, snippet, link)
      values (w.profile_id, sup, 'notice', v_post, left(v_title||' 완성작품 인증이 커뮤니티에 올라갔어요. '||coalesce(v_note, '적어 주신 이야기가 같은 작품을 뜨는 분께 큰 도움이 될 거예요.'), 400),
              case when v_post is not null then jsonb_build_object('type','post','id',v_post) else jsonb_build_object('type','view','view','my') end);
  elsif p_action = 'fix' then
    if w.review_status not in ('pending','fix') then raise exception '확인 중인 인증만 보완을 요청할 수 있어요'; end if;
    if v_note is null then raise exception '무엇을 채워야 하는지 적어 주세요'; end if;
    update public.works set review_status = 'fix', review_note = v_note, reviewed_at = now(), reviewed_by = p_by, fix_reminded_at = null where id = w.id;
    insert into public.notifications(recipient_id, actor_id, kind, post_id, snippet, link)
      values (w.profile_id, sup, 'notice', v_post, left(v_title||' 인증을 올리기 전에 하나만 부탁드려요. '||v_note||' 글을 눌러 고친 뒤 저장하면 다시 확인해 드려요.', 400),
              case when v_post is not null then jsonb_build_object('type','post','id',v_post) else jsonb_build_object('type','view','view','my') end);
  elsif p_action = 'reject' then
    if w.review_status not in ('pending','fix') then raise exception '확인 중인 인증만 반려할 수 있어요'; end if;
    if v_note is null then raise exception '사유를 적어 주세요'; end if;
    update public.works set review_status = 'rejected', review_note = v_note, reviewed_at = now(), reviewed_by = p_by where id = w.id;
    insert into public.notifications(recipient_id, actor_id, kind, post_id, snippet, link)
      values (w.profile_id, sup, 'notice', v_post, left(v_title||' 인증은 커뮤니티에 올리지 못했어요. 사유: '||v_note||' 궁금한 점은 마이 › 설정 › 지기에게 말하기로 물어봐 주세요.', 400),
              jsonb_build_object('type','view','view','support'));
  else raise exception '알 수 없는 동작입니다'; end if;
  -- 콘솔 기록: 자동 처리는 지기 이름으로 남기고 auto 표시
  insert into public.admin_logs(admin_id, action, target_type, target_id, detail)
    values (coalesce(p_by, sup), 'work_'||p_action, 'work', w.id::text,
            jsonb_build_object('title', w.title, 'profile', w.profile_id, 'note', v_note) || case when p_source = 'auto' then jsonb_build_object('auto', true) else '{}'::jsonb end);
  insert into public.work_reviews(work_id, profile_id, admin_id, action, round, note, snapshot, source)
    values (w.id, w.profile_id, p_by, p_action, (select count(*) + 1 from public.work_reviews r where r.work_id = w.id), v_note, coalesce(v_snap, '{}'::jsonb), coalesce(p_source, 'console'))
    returning id into v_rev;
  return jsonb_build_object('ok', true, 'status', (select review_status from public.works where id = w.id), 'review', v_rev);
end $function$;
revoke all on function public._work_review_do(uuid, text, text, uuid, text) from public, anon, authenticated;
grant execute on function public._work_review_do(uuid, text, text, uuid, text) to service_role;

-- 콘솔의 승인·보완·반려는 인자·동작 그대로 — 관리자 확인 뒤 몸통을 부른다
create or replace function public.admin_work_review(p_work uuid, p_action text, p_note text default null::text)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다'; end if;
  return public._work_review_do(p_work, p_action, p_note, auth.uid(), 'console');
end $function$;
revoke all on function public.admin_work_review(uuid, text, text) from public, anon;
grant execute on function public.admin_work_review(uuid, text, text) to authenticated;

-- ② 하루 한 번의 실행과 그날 볼 인증 목록
create table if not exists public.work_auto_runs (
  day date primary key,                       -- 한국 날짜
  started_at timestamptz not null default now(),
  reported_at timestamptz
);
create table if not exists public.work_auto_picks (
  work_id uuid not null references public.works(id) on delete cascade,
  day date not null references public.work_auto_runs(day) on delete cascade,
  tries int not null default 0,
  picked_at timestamptz,
  done_at timestamptz,
  result text,                                -- approve · fix · hold(대표에게 넘김) · fail(AI 가 못 봄) · skip(그 사이 다른 처리)
  reason text,                                -- 보완 원인
  note text,                                  -- 회원에게 나간 보완 글
  why text,                                   -- AI 가 본 것(대표용 한 줄) · 실패 이유
  primary key (work_id, day)
);
alter table public.work_auto_runs enable row level security;
alter table public.work_auto_picks enable row level security;
revoke all on public.work_auto_runs, public.work_auto_picks from anon, authenticated;
grant all on public.work_auto_runs, public.work_auto_picks to service_role;

insert into public.jigi_config(key, value) values ('work_auto', 'off'), ('work_auto_report', 'on') on conflict (key) do nothing;

create or replace function public._work_auto_poke() returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_secret text;
begin
  select value into v_secret from jigi_config where key = 'hook_secret';
  perform net.http_post(url := 'https://thfcrodfaitzrzlrxyir.supabase.co/functions/v1/work-auto', body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-jigi-secret', v_secret), timeout_milliseconds := 5000);
exception when others then null;
end $$;
revoke all on function public._work_auto_poke() from public, anon, authenticated;
grant execute on function public._work_auto_poke() to service_role;

-- 크론(매일 08:55 KST): 그날의 실행을 열고 확인 대기 인증을 목록에 넣은 뒤 Edge 를 깨운다
create or replace function public.work_auto_start() returns integer
language plpgsql security definer set search_path to 'public' as $$
declare v_day date := (now() at time zone 'Asia/Seoul')::date; n int;
begin
  if coalesce((select value from jigi_config where key = 'work_auto'), 'off') <> 'on' then return 0; end if;
  insert into work_auto_runs(day) values (v_day) on conflict (day) do nothing;
  if not found then return 0; end if;      -- 오늘은 이미 돌았음
  insert into work_auto_picks(work_id, day, done_at, result, why)
  select w.id, v_day,
         case when f.n >= 2 then now() end, case when f.n >= 2 then 'hold' end,
         case when f.n >= 2 then '보완 요청을 이미 두 번 보낸 인증이 다시 올라왔어요' end
    from works w join profiles p on p.id = w.profile_id
    cross join lateral (select count(*) n from work_reviews r where r.work_id = w.id and r.action = 'fix') f
   where w.review_status = 'pending' and not coalesce(p.is_test, false) and p.deleted_at is null
     and coalesce(w.submitted_at, w.created_at) < now() - interval '5 minutes'
  on conflict do nothing;
  get diagnostics n = row_count;
  perform public._work_auto_poke();
  return n;
end $$;
revoke all on function public.work_auto_start() from public, anon, authenticated;
grant execute on function public.work_auto_start() to service_role;

-- Edge 가 한 번에 몇 건씩 가져간다. p_dry = 시험(잠그지 않고 지금 확인 대기인 것을 그대로 보여 줌 — 아무것도 바꾸지 않음)
create or replace function public.work_auto_pending(p_limit integer default 3, p_dry boolean default false, p_skip integer default 0) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare ids uuid[]; r jsonb; lim int := greatest(1, least(coalesce(p_limit, 3), 6));
begin
  if p_dry then
    select array_agg(id) into ids from (
      select w.id from works w join profiles p on p.id = w.profile_id
       where w.review_status = 'pending' and not coalesce(p.is_test, false) and p.deleted_at is null
       order by w.submitted_at offset greatest(coalesce(p_skip, 0), 0) limit lim) s;
  else
    with pick as (
      select k.work_id, k.day from work_auto_picks k join work_auto_runs u on u.day = k.day and u.reported_at is null
       where k.done_at is null and k.tries < 2 and (k.picked_at is null or k.picked_at < now() - interval '4 minutes')
       order by k.day, k.work_id limit lim for update of k skip locked
    ), up as (
      update work_auto_picks k set picked_at = now(), tries = k.tries + 1 from pick where k.work_id = pick.work_id and k.day = pick.day returning k.work_id
    ) select array_agg(work_id) into ids from up;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', w.id, 'title', left(coalesce(w.title, ''), 80), 'type', coalesce(w.item_type, ''),
      'photos', to_jsonb(coalesce(w.photos, array[w.photo_url])),
      'tech_photos', (select coalesce(jsonb_agg(jsonb_build_object('photo', tp->>'photo', 'memo', left(coalesce(tp->>'memo',''), 80),
                         'techs', (select coalesce(jsonb_agg(t.name_ko), '[]'::jsonb) from techniques t where t.id in (select jsonb_array_elements_text(coalesce(tp->'techniques', '[]'::jsonb)))))), '[]'::jsonb)
                        from jsonb_array_elements(case when jsonb_typeof(w.tech_photos) = 'array' then w.tech_photos else '[]'::jsonb end) tp),
      'techs', (select coalesce(jsonb_agg(t.name_ko order by t.sort), '[]'::jsonb) from techniques t where t.id = any(w.techniques)),
      'story', left(concat_ws(' / ', nullif(btrim(w.note), ''), nullif(btrim(w.knowhow), ''), nullif(btrim(w.regret), '')), 500),
      'prev_fix', (select r2.note from work_reviews r2 where r2.work_id = w.id and r2.action = 'fix' order by r2.created_at desc limit 1)
    ) order by w.submitted_at), '[]'::jsonb) into r
    from works w where w.id = any(coalesce(ids, '{}'::uuid[]));
  return r;
end $$;
revoke all on function public.work_auto_pending(integer, boolean, integer) from public, anon, authenticated;
grant execute on function public.work_auto_pending(integer, boolean, integer) to service_role;

-- Edge 가 판단을 넘기면 여기서 실제로 처리한다. 자동으로 하는 것은 approve · fix 뿐(반려 없음). hold · fail 은 아무것도 바꾸지 않고 대표에게 알릴 목록에만 남긴다
create or replace function public.work_auto_apply(p_work uuid, p_action text, p_note text default null, p_reason text default null, p_why text default null) returns text
language plpgsql security definer set search_path to 'public' as $$
declare k work_auto_picks; v jsonb; v_status text; v_note text := nullif(left(btrim(coalesce(p_note, '')), 300), '');
begin
  if coalesce((select value from jigi_config where key = 'work_auto'), 'off') <> 'on' then return 'off'; end if;
  select x.* into k from work_auto_picks x join work_auto_runs u on u.day = x.day and u.reported_at is null
   where x.work_id = p_work and x.done_at is null order by x.day desc limit 1 for update of x;
  if not found then return 'none'; end if;
  select review_status into v_status from works where id = p_work;
  if v_status is distinct from 'pending' then
    update work_auto_picks set done_at = now(), result = 'skip', why = '그 사이 다른 처리가 됨' where work_id = k.work_id and day = k.day; return 'skip';
  end if;
  if p_action = 'fail' then
    update work_auto_picks set why = left(coalesce(p_why, ''), 200), picked_at = null,
           done_at = case when tries >= 2 then now() end, result = case when tries >= 2 then 'fail' end
     where work_id = k.work_id and day = k.day; return 'fail';
  elsif p_action = 'hold' then
    update work_auto_picks set done_at = now(), result = 'hold', why = left(coalesce(p_why, ''), 200) where work_id = k.work_id and day = k.day; return 'hold';
  elsif p_action = 'approve' or (p_action = 'fix' and v_note is not null and p_reason is not null) then
    if p_action = 'fix' and v_note ~ '도안\s*(이름|정보|출처)|어떤\s*도안' then raise exception '도안 정보는 묻지 않는다'; end if;
    v := public._work_review_do(p_work, p_action, case when p_action = 'fix' then v_note end, null, 'auto');
    update work_reviews set ai_used = true, ai_action = p_action, reason = left(p_reason, 40), raw_note = left(p_why, 600) where id = (v->>'review')::bigint;
    update work_auto_picks set done_at = now(), result = p_action, reason = left(p_reason, 40), note = case when p_action = 'fix' then v_note end, why = left(coalesce(p_why, ''), 200)
     where work_id = k.work_id and day = k.day;
    return p_action;
  end if;
  raise exception '알 수 없는 동작입니다';
end $$;
revoke all on function public.work_auto_apply(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.work_auto_apply(uuid, text, text, text, text) to service_role;

-- 남은 것이 있으면 Edge 를 다시 깨우고, 다 끝났으면 요약을 대표 텔레그램으로 보낸다(Edge 가 한 묶음 끝낼 때마다 + 크론이 5분마다)
create or replace function public.work_auto_tick() returns text
language plpgsql security definer set search_path to 'public' as $$
declare u work_auto_runs; n_ap int; n_fx int; n_hd int; n_fl int; t text; v_fix text; v_hold text; v_fail text; v_soft text;
  rs constant jsonb := '{"unfinished":"미완성","not_own":"직접 찍은 사진이 아님","mismatch":"사진 불일치"}';
begin
  select * into u from work_auto_runs where reported_at is null order by day limit 1 for update skip locked;
  if not found then return 'idle'; end if;
  if exists (select 1 from work_auto_picks where day = u.day and done_at is null and tries < 2 and (picked_at is null or picked_at < now() - interval '4 minutes')) then
    perform public._work_auto_poke(); return 'poke';
  end if;
  if exists (select 1 from work_auto_picks where day = u.day and done_at is null and picked_at >= now() - interval '4 minutes')
     and u.started_at > now() - interval '90 minutes' then return 'busy'; end if;
  update work_auto_picks set done_at = now(), result = 'fail', why = coalesce(nullif(why, ''), 'AI 가 보지 못했어요') where day = u.day and done_at is null;
  select count(*) filter (where result = 'approve'), count(*) filter (where result = 'fix'), count(*) filter (where result = 'hold'), count(*) filter (where result = 'fail')
    into n_ap, n_fx, n_hd, n_fl from work_auto_picks where day = u.day;
  update work_auto_runs set reported_at = now() where day = u.day;
  if n_ap + n_fx + n_hd + n_fl = 0 then return 'empty'; end if;
  if coalesce((select value from jigi_config where key = 'work_auto_report'), 'on') <> 'on' and n_hd + n_fl = 0 then return 'quiet'; end if;
  select string_agg('· '||coalesce(p.nickname, '회원')||' 「'||coalesce(nullif(btrim(w.title), ''), '작품')||'」 — '
           ||coalesce((select string_agg(coalesce(rs->>x, x), ' + ') from unnest(string_to_array(k.reason, ',')) x), '')||E'\n   보낸 글: '||coalesce(k.note, '')
           ||case when coalesce(k.why, '') <> '' then E'\n   AI 가 본 것: '||k.why else '' end, E'\n' order by k.done_at) into v_fix
    from work_auto_picks k join works w on w.id = k.work_id left join profiles p on p.id = w.profile_id where k.day = u.day and k.result = 'fix';
  select string_agg('· '||coalesce(p.nickname, '회원')||' 「'||coalesce(nullif(btrim(w.title), ''), '작품')||'」 — '||coalesce(k.why, ''), E'\n' order by k.done_at) into v_hold
    from work_auto_picks k join works w on w.id = k.work_id left join profiles p on p.id = w.profile_id where k.day = u.day and k.result = 'hold';
  select string_agg('· '||coalesce(p.nickname, '회원')||' 「'||coalesce(nullif(btrim(w.title), ''), '작품')||'」 — '||coalesce(k.why, ''), E'\n' order by k.done_at) into v_fail
    from work_auto_picks k join works w on w.id = k.work_id left join profiles p on p.id = w.profile_id where k.day = u.day and k.result = 'fail';
  select string_agg('· '||coalesce(p.nickname, '회원')||' 「'||coalesce(nullif(btrim(w.title), ''), '작품')||'」 — '||k.why, E'\n' order by k.done_at) into v_soft
    from work_auto_picks k join works w on w.id = k.work_id left join profiles p on p.id = w.profile_id where k.day = u.day and k.result = 'approve' and coalesce(k.why, '') <> '';
  t := '🧶 완성작품 인증 자동 처리 ('||to_char(u.day, 'MM-DD')||')'||E'\n\n'
     ||'승인 '||n_ap||'건 · 보완 요청 '||n_fx||'건'||case when n_hd > 0 then ' · 대표 확인 필요 '||n_hd||'건' else '' end||case when n_fl > 0 then ' · 못 본 것 '||n_fl||'건' else '' end
     ||case when v_fix is not null then E'\n\n[보완 요청을 보낸 인증]\n'||v_fix else '' end
     ||case when v_hold is not null then E'\n\n[대표 확인 필요 — 아무것도 보내지 않고 확인 대기에 남겨 둠]\n'||v_hold else '' end
     ||case when v_fail is not null then E'\n\n[AI 가 보지 못한 인증 — 확인 대기에 남겨 둠]\n'||v_fail else '' end
     ||case when v_soft is not null then E'\n\n[승인했지만 조금 애매했던 인증]\n'||v_soft else '' end
     ||E'\n\n보완 요청은 미완성 · 직접 찍은 사진이 아님 · 사진 불일치 세 가지일 때만 보내고, 도안 정보는 묻지 않아요. 잘못 처리된 것이 있으면 콘솔 › 인증 확인(https://yesbeyesnono.github.io/knit-neighbors/admin.html#certs)에서 고칠 수 있어요.';
  insert into jigi_reminders(due_at, text) values (now(), left(t, 3900));
  return 'report';
end $$;
revoke all on function public.work_auto_tick() from public, anon, authenticated;
grant execute on function public.work_auto_tick() to service_role;

-- 예약: 매일 08:55 KST 시작 · 그 뒤 5분마다(실행이 열려 있을 때만) 남은 것 확인과 요약
select cron.schedule('work-auto', '55 23 * * *', $$select public.work_auto_start()$$);
select cron.schedule('work-auto-tick', '*/5 * * * *', $$select public.work_auto_tick() where exists (select 1 from public.work_auto_runs where reported_at is null)$$);
