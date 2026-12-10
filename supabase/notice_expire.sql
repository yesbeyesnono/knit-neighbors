-- 공지 자동 내림 (2026-12-10 대표 · Studio 세션에서 적용 — migration notice_expire)
-- 켜진 공지(app_config.home_notices_v2) 중 아래는 10분마다 active=false + expired_at 기록:
--  ① until(ISO 시각)이 지난 것   예: "until":"2026-12-20T23:59:00+09:00"
--  ② link.type=meetup 이고 한 번만 열리는 모임이 끝난 것(시작 + 진행 시간). 매달 모임은 until 로 정할 것
--  ③ 연결된 모임이 지워졌거나 숨겨진 것
create or replace function public.notice_expire() returns int
language plpgsql security definer set search_path = public as $$
declare v jsonb; n jsonb; outv jsonb := '[]'::jsonb; cnt int := 0; endt timestamptz; m record; mid uuid;
begin
  select value into v from app_config where key = 'home_notices_v2' for update;
  if v is null or jsonb_typeof(v) <> 'array' then return 0; end if;
  for n in select e from jsonb_array_elements(v) e loop
    endt := null;
    if coalesce((n->>'active')::boolean, false) then
      if n ? 'until' then
        begin endt := (n->>'until')::timestamptz; exception when others then endt := null; end;
      elsif n->'link'->>'type' = 'meetup' then
        begin mid := (n->'link'->>'id')::uuid; exception when others then mid := null; end;
        select starts_at, duration_min, repeat, hidden into m from meetups where id = mid;
        if not found or m.hidden then endt := now() - interval '1 second';
        elsif coalesce(m.repeat, 'once') = 'once' then endt := m.starts_at + make_interval(mins => coalesce(m.duration_min, 120));
        end if;
      end if;
      if endt is not null and endt < now() then
        n := jsonb_set(n, '{active}', 'false'::jsonb) || jsonb_build_object('expired_at', now());
        cnt := cnt + 1;
      end if;
    end if;
    outv := outv || jsonb_build_array(n);
  end loop;
  if cnt > 0 then update app_config set value = outv where key = 'home_notices_v2'; end if;
  return cnt;
end $$;
revoke all on function public.notice_expire() from public, anon, authenticated;
select cron.schedule('notice-expire', '*/10 * * * *', 'select public.notice_expire()');
