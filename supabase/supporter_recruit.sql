-- 179. 1기 서포터즈 모집 (2026-12-01 대표 확정 시안 supporters_recruit_v1)
-- 신청은 지기 채팅에서 "서포터즈 신청" 한마디 → jigi Edge 가 supporter_apply_add 로 이름을 올린다.
-- 옛 점수제 서포터즈(supporters · supporter_cohorts)와는 별개. 인원·역할 제한 없음, 모집 12-12(토) 밤 12시까지.

create table if not exists public.supporter_applies (
  id bigint generated always as identity primary key,
  season text not null default '1기',
  user_id uuid not null references public.profiles(id) on delete cascade,
  note text,
  created_at timestamptz not null default now(),
  unique (season, user_id)
);
alter table public.supporter_applies enable row level security;
revoke all on public.supporter_applies from anon, authenticated;
grant all on public.supporter_applies to service_role;

-- 지기(서버)만 부른다. 돌려주는 값: {closed} | {new, n}
create or replace function public.supporter_apply_add(p_user uuid, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_new boolean := false; v_n int;
begin
  if p_user is null then return jsonb_build_object('error', 'no_user'); end if;
  if now() >= timestamptz '2026-12-13 00:00:00+09' then return jsonb_build_object('closed', true); end if;
  insert into public.supporter_applies(season, user_id, note) values ('1기', p_user, nullif(left(coalesce(p_note, ''), 500), ''))
    on conflict (season, user_id) do nothing;
  v_new := found;
  select count(*) into v_n from public.supporter_applies where season = '1기';
  return jsonb_build_object('new', v_new, 'n', v_n);
end $$;
revoke all on function public.supporter_apply_add(uuid, text) from public, anon, authenticated;
grant execute on function public.supporter_apply_add(uuid, text) to service_role;

-- 콘솔 › 서포터즈: 신청 명단
create or replace function public.admin_supporter_applies()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', a.id, 'user_id', a.user_id, 'nickname', p.nickname, 'dong', p.dong_name, 'note', a.note, 'at', a.created_at,
      'works', (select count(*) from public.works w where w.profile_id = a.user_id and w.review_status = 'approved'),
      'gone', p.deleted_at is not null) order by a.created_at)
    from public.supporter_applies a join public.profiles p on p.id = a.user_id where a.season = '1기'), '[]'::jsonb);
end $$;
revoke all on function public.admin_supporter_applies() from public, anon;
grant execute on function public.admin_supporter_applies() to authenticated, service_role;
