-- schema 269 되돌리기 — 서버 함수 town-cam 을 이 판 앞의 것으로 먼저 되돌린 뒤 돌릴 것. 앱은 my_profile 이 없으면 옛 길로 읽는다
set local lock_timeout = '3s';
create or replace function public._kd_cam_ok(p_topic text)
returns boolean language plpgsql stable security definer set search_path to 'public' as $function$
declare v_me uuid := auth.uid(); m text[]; d public.knit_dates; g public.knit_gdates;
begin
  if v_me is null then return false; end if;
  m := regexp_match(p_topic, '^town-cam:(?:test:)?gdate:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$');
  if m is not null then
    select * into g from public.knit_gdates where id = m[1]::uuid;
    return g.id is not null and g.status = 'set' and now() >= g.at - interval '5 minutes'
       and public._kg_role(g.room_id, v_me) in ('host', 'friend');
  end if;
  m := regexp_match(p_topic, '^town-cam:(?:test:)?date:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$');
  if m is null then return false; end if;
  select * into d from public.knit_dates where id = m[1]::uuid;
  return d.id is not null and d.status = 'set' and v_me in (d.a, d.b)
     and now() >= d.at - interval '5 minutes'
     and public._kd_peer(d.room_id, v_me) is not null;
end $function$;
drop function if exists public.cam_can(uuid, text[]);
drop function if exists public.cam_put(text, uuid, boolean);
drop function if exists public._cam_same(uuid, uuid);
drop table if exists public.cam_sessions;
drop function if exists public.admin_profile(uuid);
drop function if exists public.my_profile();
