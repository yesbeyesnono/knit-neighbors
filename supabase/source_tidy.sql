-- 181. 도안 후보: 회원은 지금처럼 막 적고, 서버가 받아서 정리한다 (2026-12-03 대표 지시)
--   ① 기호(/ | · : -)로 붙여 적은 것은 만든 곳과 이름으로 풀기 ② 아는 만든 곳만 적은 것은 '만든 곳만' 줄로(앱 작가면 바로 연결)
--   ③ "모래시계 조끼"처럼 앞 낱말이 모르는 이름이고 뒤가 흔한 옷 이름이면 통째로 도안 이름
--   ④ 어느 인증에도 붙지 않은 후보는 콘솔 목록에 올리지 않는다(한 시간 지난 것)
--   앱은 바꾸지 않는다(옛 앱도 그대로 적용) — work_source_add 가 받은 값을 _src_tidy 로 한 번 다듬는다.

-- 아는 만든 곳: 앱 작가·가게·다른 이름과 똑같거나, 이미 확인된 줄의 만든 곳이거나, 두 번 넘게 만든 곳으로 적힌 이름
create or replace function public._src_known_maker(p_mn text) returns boolean
 language sql stable security definer set search_path to 'public' as $f$
  select length(coalesce(p_mn, '')) >= 2 and (
    exists (select 1 from public.profiles p where coalesce(p.is_author, false) and not coalesce(p.is_test, false) and public._src_norm(split_part(p.nickname, '@', 1)) = p_mn)
    or exists (select 1 from public.shops s where coalesce(s.is_active, true) and public._src_norm(s.name) = p_mn)
    or exists (select 1 from public.work_maker_aliases a where a.anorm = p_mn)
    or exists (select 1 from public.work_sources s where s.mnorm = p_mn and s.status = 'ok')
    or (select count(*) from public.work_sources s where s.mnorm = p_mn and s.status <> 'excluded') >= 2);
$f$;
revoke all on function public._src_known_maker(text) from public, anon, authenticated;
grant execute on function public._src_known_maker(text) to service_role;

create or replace function public._src_tidy(p_kind text, p_maker text, p_title text, out o_maker text, out o_title text)
 language plpgsql stable security definer set search_path to 'public' as $f$
declare m text := btrim(coalesce(p_maker, '')); t text := btrim(coalesce(p_title, '')); q text; r text[]; a text; b text;
  generic constant text[] := array['조끼','베스트','스웨터','가디건','카디건','풀오버','스카프','목도리','머플러','숄','모자','비니','양말','장갑','가방','백','파우치','인형','코스터','원피스','탑','scarf','sweater','cardigan','vest','hat','beanie','socks','bag','shawl','pullover','top'];
begin
  o_maker := m; o_title := t;
  if p_kind <> 'pattern' then return; end if;   -- 영상·수업은 만든 곳과 이름을 따로 받는다
  -- ① 기호로 붙여 적은 것(만든 곳 칸이 비었거나, 이름이 기호로 시작할 때만 — 따로 적은 이름 속의 기호는 건드리지 않는다)
  if m = '' or t ~ '^[/|·:]' then
    q := btrim(m || ' ' || t);
    r := regexp_match(q, '^\s*([^/|·:]+?)\s*[/|·:]\s*([^/|·:]+?)\s*$');
    if r is null and q !~ '\s' then r := regexp_match(q, '^([^-]+)-([^-]+)$'); end if;
    if r is not null and length(public._src_norm(r[1])) >= 2 and length(public._src_norm(r[2])) >= 2 then
      a := btrim(r[1]); b := btrim(r[2]);
      if public._src_known_maker(public._src_norm(b)) and not public._src_known_maker(public._src_norm(a)) then o_maker := b; o_title := a;
      else o_maker := a; o_title := b; end if;
      return;
    end if;
  end if;
  -- ② 아는 만든 곳만 적은 것 → 만든 곳만 있는 줄
  if m = '' and public._src_known_maker(public._src_norm(t)) then o_maker := t; o_title := ''; return; end if;
  -- ③ 앞 낱말이 모르는 이름 + 뒤가 흔한 옷 이름 한 낱말 → 통째로 도안 이름
  if m <> '' and position(' ' in m) = 0 and lower(t) = any (generic) and not public._src_known_maker(public._src_norm(m)) then
    o_maker := ''; o_title := m || ' ' || t;
  end if;
end $f$;
revoke all on function public._src_tidy(text, text, text) from public, anon, authenticated;
grant execute on function public._src_tidy(text, text, text) to service_role;

-- work_source_add: 받은 값을 다듬은 뒤 넣는다. 만든 곳만 남은 줄은 이름 없이도 받는다
do $do$
declare d text; n text;
begin
  select pg_get_functiondef('public.work_source_add(text,text,text)'::regprocedure) into d;
  if position('_src_tidy' in d) = 0 then
    n := replace(d, 'mn := public._src_norm(v_m); tn := public._src_norm(v_t);',
      'select left(o_maker, 40), left(o_title, 40) into v_m, v_t from public._src_tidy(p_kind, v_m, v_t);' || E'\n  ' || 'mn := public._src_norm(v_m); tn := public._src_norm(v_t);');
    if n = d then raise exception 'work_source_add: 다듬기 자리를 찾지 못했어요'; end if;
    d := n;
    n := replace(d, 'if length(tn) < 2 then raise exception', 'if length(tn) < 2 and not (v_t = '''' and length(mn) >= 2 and public._src_known_maker(mn)) then raise exception');
    if n = d then raise exception 'work_source_add: 이름 길이 자리를 찾지 못했어요'; end if;
    execute n;
  end if;
end $do$;

-- 콘솔 목록: 어느 인증에도 붙지 않은 후보는 올리지 않는다(적다가 고친 흔적). 한 시간은 기다린다 — 인증을 올리는 중일 수 있다
do $do$
declare d text; n text;
begin
  select pg_get_functiondef('public.admin_source_list()'::regprocedure) into d;
  if position('적다가 고친 흔적' in d) = 0 then
    n := replace(d, 'from public.work_sources s where s.merged_into is null) x)',
      'from public.work_sources s where s.merged_into is null' || E'\n        ' ||
      'and not (s.status = ''candidate'' and s.created_at < now() - interval ''1 hour''   -- 적다가 고친 흔적은 올리지 않는다(schema 181)' || E'\n          ' ||
      'and not exists (select 1 from public.works w where w.source_id = s.id) and not exists (select 1 from public.work_sources k where k.merged_into = s.id))) x)');
    if n = d then raise exception 'admin_source_list: 고칠 자리를 찾지 못했어요'; end if;
    execute n;
  end if;
end $do$;
