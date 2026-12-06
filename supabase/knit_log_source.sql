-- 186. 뜨개 일기에 도안 적어 두기 (2026-12-06 대표 확정 시안 ask_author_top_v1)
--   knit_logs.source_id(선택) — 새 작품을 시작할 때나 일기 화면의 [＋ 도안 적기]로 넣는다(인증의 도안 찾기 화면 그대로)
--   knit_log_source_set(일기, 도안) · knit_log_srcs()(내 일기들의 도안 이름과, 그 도안이 묶인 앱 작가)
--   쓰임: [@ 작가에게 물어보기] 맨 위에 '이 작품의 도안 작가' · 완성작품 인증 때 도안 칸을 미리 채움
--   옛 앱은 이 칸을 모른다(아무것도 바뀌지 않음)

alter table public.knit_logs add column if not exists source_id uuid references public.work_sources(id) on delete set null;

create or replace function public.knit_log_source_set(p_log uuid, p_source uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); sid uuid;
begin
  if me is null or not public.is_active_user() then raise exception '로그인이 필요해요' using errcode = '42501'; end if;
  if p_source is not null then
    select coalesce(s.merged_into, s.id) into sid from public.work_sources s where s.id = p_source and s.kind = 'pattern' and s.status <> 'excluded';
    if sid is null then raise exception '도안을 찾을 수 없어요'; end if;
  end if;
  update public.knit_logs set source_id = sid where id = p_log and profile_id = me;
  if not found then raise exception '내 뜨개 일기가 아니에요' using errcode = '42501'; end if;
end $$;

-- 내 일기들의 도안: { 일기 id: { id, maker, title, author(그 도안이 묶인 앱 작가 계정 — 없으면 null) } }
create or replace function public.knit_log_srcs()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_object_agg(k.id, jsonb_build_object('id', t.id, 'maker', t.maker, 'title', t.title,
           'author', (select p.id from public.profiles p where p.id = t.maker_profile and p.is_author and p.deleted_at is null))), '{}'::jsonb)
    from public.knit_logs k
    join public.work_sources s on s.id = k.source_id
    join public.work_sources t on t.id = coalesce(s.merged_into, s.id)
   where auth.uid() is not null and k.profile_id = auth.uid() and t.status <> 'excluded';
$$;

revoke all on function public.knit_log_source_set(uuid, uuid), public.knit_log_srcs() from public, anon;
grant execute on function public.knit_log_source_set(uuid, uuid), public.knit_log_srcs() to authenticated, service_role;
