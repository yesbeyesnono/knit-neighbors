-- 267. 탈퇴 신청과 차단 · AI·영상 사용 한도 (2027-01-02 대표 "두 가지 이어서 고치기")
-- 더하기만 한다 — 깔린 앱이 쓰는 길은 그대로. 되돌리기는 usage_caps_267_rollback.sql
-- 한도는 보통 쓰는 양의 여러 배로 잡아 회원이 닿을 일이 없게 했다. 숫자를 바꾸려면 이 파일의 함수와 Edge(town-cam · pattern-ai · friend-want)
set local lock_timeout = '3s';

-- 쓴 횟수 세기(서버 함수만 부른다). 한도를 처음 넘은 때 한 번 서버 오류 기록에 이름만 남긴다
create or replace function public._use_ok(p_who uuid, p_key text, p_limit integer, p_window_sec integer) returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare v_n integer; v_win timestamptz := to_timestamp(floor(extract(epoch from now()) / greatest(p_window_sec,1)) * greatest(p_window_sec,1));
begin
  if p_who is null then return true; end if;
  insert into public.api_rate(profile_id, key, win, n) values (p_who, left(p_key,30), v_win, 1)
    on conflict (profile_id, key, win) do update set n = public.api_rate.n + 1 returning n into v_n;
  if v_n = p_limit + 1 and p_key in ('sup_ai','chat_ai','claim') then
    perform public.srv_err_put('limit', case p_key when 'sup_ai' then '문의 AI 정리' when 'chat_ai' then '채팅 점검 AI' else '가게 신청' end, '한 회원이 하루 한도를 넘음');
  end if;
  return v_n <= p_limit;
exception when others then return true;   -- 세지 못했다고 원래 동작을 막지 않는다
end $$;
create or replace function public._use_over(p_who uuid, p_key text, p_limit integer, p_window_sec integer) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.api_rate where profile_id = p_who and key = p_key and n > p_limit
    and win = to_timestamp(floor(extract(epoch from now()) / greatest(p_window_sec,1)) * greatest(p_window_sec,1)));
$$;
revoke all on function public._use_ok(uuid,text,integer,integer), public._use_over(uuid,text,integer,integer) from public, anon, authenticated;
grant execute on function public._use_ok(uuid,text,integer,integer), public._use_over(uuid,text,integer,integer) to service_role;

-- ① 탈퇴 신청: 차단 줄은 지우지 않고 그대로 둔다(계정이 지워질 때 함께 지워짐). 전에 신청한 분은 맡아 둔 기록을 본다
create or replace function public._kept_block(a uuid, b uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.account_deletions d
      cross join lateral jsonb_array_elements(case when jsonb_typeof(d.friendships) = 'array' then d.friendships else '[]'::jsonb end) f
    where d.user_id in (a, b) and d.purged_at is null and f->>'status' = 'blocked'
      and ((f->>'requester_id' = a::text and f->>'addressee_id' = b::text) or (f->>'requester_id' = b::text and f->>'addressee_id' = a::text)));
$$;
revoke all on function public._kept_block(uuid,uuid) from public, anon, authenticated;
grant execute on function public._kept_block(uuid,uuid) to service_role;
CREATE OR REPLACE FUNCTION public.request_account_deletion()
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare uid uuid := auth.uid(); v_ids uuid[]; v_fr jsonb; v_vis boolean; v_wave timestamptz; v_until timestamptz := now() + interval '20 days';
begin
  if uid is null then raise exception '로그인이 필요해요'; end if;
  if exists (select 1 from public.account_deletions where user_id = uid) then
    return (select purge_after from public.account_deletions where user_id = uid);
  end if;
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
CREATE OR REPLACE FUNCTION public.admin_delete_user(p_user uuid, p_reason text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_ids uuid[]; v_fr jsonb; v_vis boolean; v_wave timestamptz;
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다'; end if;
  if p_user = auth.uid() then raise exception '본인 계정은 앱의 계정 삭제로 지워 주세요'; end if;
  if exists (select 1 from public.admins where profile_id = p_user) then raise exception '관리자 계정은 지울 수 없어요(먼저 관리자에서 빼 주세요)'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception '회원을 찾을 수 없어요'; end if;
  perform public.admin_log('delete_user', 'user', p_user::text, jsonb_build_object('reason', p_reason));
  if not exists (select 1 from public.account_deletions where user_id = p_user) then
    select coalesce(array_agg(id), '{}') into v_ids from public.posts where author_id = p_user and coalesce(hidden, false) = false;
    update public.posts set hidden = true where id = any(v_ids);
    select coalesce(jsonb_agg(to_jsonb(f)), '[]') into v_fr from public.friendships f where (f.requester_id = p_user or f.addressee_id = p_user) and f.status <> 'blocked';
    delete from public.friendships where (requester_id = p_user or addressee_id = p_user) and status <> 'blocked';
    select is_visible, wave_until into v_vis, v_wave from public.profiles where id = p_user;
    update public.profiles set deleted_at = now(), is_visible = false, wave_until = null where id = p_user;
    insert into public.account_deletions(user_id, purge_after, hidden_post_ids, friendships, was_visible, wave_until)
      values (p_user, now(), v_ids, v_fr, coalesce(v_vis, false), v_wave);
  else
    update public.account_deletions set purge_after = now() where user_id = p_user;
  end if;
  perform public.jigi_remind_call('purge');   -- 몇 초 안에 Edge Function 이 파일·계정을 지움(실패하면 매일 03:30 크론이 재시도)
end $function$;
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
    raise exception '거절된 신청은 30일 후에 다시 보낼 수 있습니다.' using errcode = 'P0001';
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
CREATE OR REPLACE FUNCTION public.restore_my_account()
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare uid uuid := auth.uid(); r public.account_deletions;
begin
  if uid is null then raise exception '로그인이 필요해요'; end if;
  select * into r from public.account_deletions where user_id = uid;
  if not found then update public.profiles set deleted_at = null where id = uid; return false; end if;
  update public.posts set hidden = false where id = any(r.hidden_post_ids) and author_id = uid;
  -- 맡아 둔 줄 가운데 차단은 그사이 새로 생긴 줄보다 먼저, 나머지는 그 사이에 아무 줄도 없을 때만 되돌린다
  delete from public.friendships f using jsonb_populate_recordset(null::public.friendships, r.friendships) k
    where k.status = 'blocked' and f.status <> 'blocked'
      and ((f.requester_id = k.requester_id and f.addressee_id = k.addressee_id) or (f.requester_id = k.addressee_id and f.addressee_id = k.requester_id));
  insert into public.friendships select k.* from jsonb_populate_recordset(null::public.friendships, r.friendships) k
    where not exists (select 1 from public.friendships f
      where (f.requester_id = k.requester_id and f.addressee_id = k.addressee_id) or (f.requester_id = k.addressee_id and f.addressee_id = k.requester_id))
    on conflict do nothing;
  update public.profiles set deleted_at = null, is_visible = r.was_visible, wave_until = r.wave_until where id = uid;
  delete from public.account_deletions where user_id = uid;
  return true;
end $function$;

-- ② 지기 문의: 한 회원이 하루 30번을 넘게 보내면 그날은 AI 정리를 쉰다(글은 그대로 지기 문의함에)
create or replace function public._msg_sup_cap() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e';
begin
  begin
    if new.sender_id is not null and new.sender_id <> sup and not coalesce(new.support_seen, false)
       and exists (select 1 from public.rooms r where r.id = new.room_id and r.kind = 'direct')
       and exists (select 1 from public.room_members m where m.room_id = new.room_id and m.profile_id = sup)
       and not public._use_ok(new.sender_id, 'sup_ai', 30, 86400) then
      new.support_seen := true;
    end if;
  exception when others then null;
  end;
  return new;
end $$;
revoke all on function public._msg_sup_cap() from public, anon, authenticated;
drop trigger if exists trg_msg_sup_cap on public.messages;
create trigger trg_msg_sup_cap before insert on public.messages for each row execute function public._msg_sup_cap();
CREATE OR REPLACE FUNCTION public.support_on_message()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e'; cid bigint; v_secret text; v_ask bigint; v_over boolean := false;
begin
  begin
    if new.sender_id <> sup and exists (select 1 from public.room_members m where m.room_id = new.room_id and m.profile_id = sup)
       and exists (select 1 from public.rooms r where r.id = new.room_id and r.kind = 'direct') then
      v_over := public._use_over(new.sender_id, 'sup_ai', 30, 86400);   -- 하루 한도를 넘으면 AI 는 쉬고 글은 그대로 문의함에
      select id into cid from public.report_cases where author_id = new.sender_id and status in ('ask','review','hidden') order by id desc limit 1;
      if cid is null then
        select id into v_ask from public.yarn_asks where profile_id = new.sender_id and status = 'asked' and asked_at > now() - interval '14 days' order by id desc limit 1;
      end if;
      if v_over then null;
      elsif v_ask is not null then
        select value into v_secret from public.jigi_config where key = 'hook_secret';
        perform net.http_post(url := 'https://thfcrodfaitzrzlrxyir.supabase.co/functions/v1/yarn-ask',
          body := jsonb_build_object('ask', v_ask, 'msg', new.id),
          headers := jsonb_build_object('Content-Type','application/json','x-jigi-secret', v_secret), timeout_milliseconds := 30000);
      else
        perform public.jigi_call('support');
      end if;
      if cid is not null then
        update public.report_cases set replied_at = now(), reply_msg = new.id where id = cid;
        if new.photo_url is not null and not v_over then
          select value into v_secret from public.jigi_config where key = 'hook_secret';
          perform net.http_post(url := 'https://thfcrodfaitzrzlrxyir.supabase.co/functions/v1/report-flow',
            body := jsonb_build_object('case', cid, 'msg', new.id),
            headers := jsonb_build_object('Content-Type','application/json','x-jigi-secret', v_secret), timeout_milliseconds := 30000);
        end if;
      end if;
    end if;
  exception when others then null;
  end;
  return null;
end $function$;

-- ③ 가게 등록 신청: 등록증을 AI 가 읽으므로 한 회원이 하루 5번까지
create or replace function public._shop_claim_cap() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is not null and not public._use_ok(new.profile_id, 'claim', 5, 86400) then
    raise exception '오늘은 신청을 여러 번 하셨어요. 내일 다시 신청해 주세요' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function public._shop_claim_cap() from public, anon, authenticated;
drop trigger if exists shop_claims_b_cap on public.shop_claims;
create trigger shop_claims_b_cap before insert on public.shop_claims for each row execute function public._shop_claim_cap();

-- ④ 채팅 점검 AI · 바로 부르기 · 아침 브리핑의 한도 줄
CREATE OR REPLACE FUNCTION public.chat_scan_message()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e'; v record; v_id bigint; v_secret text;
begin
  begin
    if not public._chat_scan_on() or new.sender_id is null or new.sender_id = sup or coalesce(new.body,'') = '' then return null; end if;
    if exists (select 1 from public.room_members s where s.room_id = new.room_id and s.profile_id = sup) then return null; end if;
    select * into v from public._chat_rules(new.body, new.sender_id, new.room_id);
    if v.level is null then return null; end if;
    insert into public.chat_flags(message_id, room_id, sender_id, level, rules, warn) values (new.id, new.room_id, new.sender_id, v.level, v.rules, v.warn)
      on conflict (message_id) do nothing returning id into v_id;
    if v_id is not null and v.level in ('urgent','check') and public._use_ok(new.sender_id, 'chat_ai', 30, 86400) then
      select value into v_secret from public.jigi_config where key = 'hook_secret';
      perform net.http_post(url := 'https://thfcrodfaitzrzlrxyir.supabase.co/functions/v1/chat-scan',
        body := jsonb_build_object('flag_id', v_id), headers := jsonb_build_object('Content-Type','application/json','x-jigi-secret', v_secret), timeout_milliseconds := 8000);
    end if;
  exception when others then null;   -- 점검 실패가 채팅을 막으면 안 된다
  end;
  return null;
end $function$;
CREATE OR REPLACE FUNCTION public.jigi_call(p_route text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_secret text;
begin
  -- 한 회원이 짧은 사이에 여러 번 부르면 바로 부르지 않고 10분마다 도는 점검이 한꺼번에 본다
  if p_route in ('scan', 'support') and auth.uid() is not null and not public._use_ok(auth.uid(), 'jigi_'||p_route, 20, 600) then return; end if;
  select value into v_secret from public.jigi_config where key = 'hook_secret';
  perform net.http_post(
    url := 'https://thfcrodfaitzrzlrxyir.supabase.co/functions/v1/jigi',
    body := jsonb_build_object('route', p_route),
    headers := jsonb_build_object('Content-Type','application/json','x-jigi-secret', v_secret),
    timeout_milliseconds := 5000);
exception when others then null;   -- 호출 실패가 글쓰기를 막으면 안 된다
end $function$;
CREATE OR REPLACE FUNCTION public.err_brief_text()
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare y date := (now() at time zone 'Asia/Seoul')::date - 1; t text;
        ak int; ap int; atop text; pq int; nc int; nh int; ok int; pf int; pd int; ctop text; ltop text;
begin
  select count(distinct sig), count(distinct profile_id) into ak, ap from app_errors where day = y and not is_test and src <> 'perf';
  select count(distinct profile_id) into pq from app_errors where day = y and not is_test and src = 'perf';
  select left(msg, 70) into atop from (select msg, count(distinct profile_id) c from app_errors where day = y and not is_test and src <> 'perf' group by msg order by c desc, msg limit 1) z;
  select coalesce(sum(n) filter (where src = 'cron'), 0), coalesce(sum(n) filter (where src = 'http'), 0),
         coalesce(sum(n) filter (where src = 'pushok'), 0),
         coalesce(sum(n) filter (where src = 'push' and key not like '%기기없음%'), 0),
         coalesce(sum(n) filter (where src = 'push' and key like '%기기없음%'), 0)
    into nc, nh, ok, pf, pd from srv_errors where day = y;
  select string_agg(key, ', ') into ctop from (select key from srv_errors where day = y and src = 'cron' order by n desc limit 3) z;
  select string_agg(key, ', ' order by key) into ltop from srv_errors where day = y and src = 'limit';
  if ak = 0 and pq = 0 and nc = 0 and nh = 0 and pf = 0 and ltop is null then
    return '■ 어제 오류 기록: 없음' || case when ok + pd > 0 then ' (알림 ' || ok || '건 보냄)' else '' end;
  end if;
  t := '■ 어제 오류 기록';
  t := t || E'\n· 앱 화면: ' || case when ak = 0 then '없음' else ak || '가지 · ' || ap || '명' || coalesce(' — 가장 많은 것: ' || atop, '') end
         || case when pq > 0 then ' / 마을 화질 낮춤 ' || pq || '명' else '' end;
  t := t || E'\n· 서버: 예약 작업 실패 ' || nc || '건' || coalesce(' (' || ctop || ')', '') || ' · 요청 실패 ' || nh || '건';
  t := t || E'\n· 알림: 보냄 ' || ok || ' · 실패 ' || pf || ' · 없어진 기기 ' || pd;
  if ltop is not null then t := t || E'\n· 하루 사용 한도에 닿은 것: ' || ltop; end if;
  t := t || E'\n자세히: 콘솔 › 시스템 › 앱 오류';
  return t;
end $function$;
