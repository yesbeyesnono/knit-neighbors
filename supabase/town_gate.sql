-- ============================================================
-- 202. 뜨개 마을 문 — 공개 앱에 붙여 두고 정한 날에 연다 (2026-12-09 대표)
--   · 여는 때: app_config 'town_open' {at:'…'} — 그 시각이 지나면 모두에게 열림(새 빌드 없이)
--   · 그 전에는 내부 테스터만: 콘솔 관리자 · 심사용 테스트 계정 · town_testers 에 넣은 회원
--   · 앱은 town_gate() 한 번으로 묻는다(명단은 회원이 읽지 못함)
-- ============================================================
create table if not exists public.town_testers (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  note text,
  added_at timestamptz not null default now()
);
alter table public.town_testers enable row level security;
revoke all on public.town_testers from anon, authenticated;
grant all on public.town_testers to service_role;

insert into public.app_config(key, value)
values ('town_open', jsonb_build_object('at', '2026-12-21T00:00:00+09:00'))
on conflict (key) do nothing;

create or replace function public.town_gate()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); t timestamptz; tst boolean := false;
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  begin
    select (value->>'at')::timestamptz into t from app_config where key = 'town_open';
  exception when others then t := null; end;
  tst := exists(select 1 from admins where profile_id = me)
      or exists(select 1 from town_testers where profile_id = me)
      or exists(select 1 from profiles where id = me and is_test);
  return jsonb_build_object('open', t is not null and now() >= t, 'at', t, 'tester', tst);
end $$;
revoke all on function public.town_gate() from public, anon;
grant execute on function public.town_gate() to authenticated, service_role;
