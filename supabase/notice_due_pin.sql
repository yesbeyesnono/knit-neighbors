-- 예약한 공지 카드가 켜질 때 pin 카드는 목록 맨 앞으로 (2026-12-30, schema 257)
-- 까닭: 꺼진 채 기다리는 카드는 meetup_cards_sync 가 켜진 카드 뒤로 보내, 켜진 뒤 다른 pin 카드보다 뒤에 보였음(12-30 감사 카드)
create or replace function public.notice_due() returns integer language plpgsql security definer set search_path = public as $f$
declare v jsonb; c int;
begin
  select value into v from public.app_config where key = 'home_notices_v2' for update;
  select count(*) into c from jsonb_array_elements(coalesce(v, '[]'::jsonb)) e where e ? 'on_at' and (e->>'on_at')::timestamptz <= now();
  if c = 0 then return 0; end if;
  update public.app_config set updated_at = now(), value = (select jsonb_agg(case when due then (e - 'on_at') || '{"active":true}'::jsonb else e end
      order by (due and coalesce((e->>'pin')::boolean, false)) desc, i)
    from (select e, i, (e ? 'on_at' and (e->>'on_at')::timestamptz <= now()) due from jsonb_array_elements(v) with ordinality t(e, i)) q) where key = 'home_notices_v2';
  return c;
end $f$;
