-- 188. Lab 도안의 편집용 원본 (2026-12-07 대표 지시 — Studio 세션 요청)
--   Lab 열쇠만 붙여 넣으면 다른 기기(아이패드)의 Studio 에서도 내 도안을 다시 열어 고칠 수 있게, 에디터 문서(JSON 문자열)를 따로 둔다.
--   lab_patterns.pkg(회원 뷰어용 꾸러미)에는 넣지 않는다 — 앱 뷰어가 무거워지지 않게. 표는 함수로만(직접 접근 없음). 크기 한도 없음 · 200개까지
--   lab_doc_put(열쇠, id, 제목, 저장한 때, 기호도 수, 문서) · lab_doc_list(열쇠) · lab_doc_get(열쇠, id) — Studio 가 로그인 없이 부름(열쇠가 맞을 때만)
--   lab_pattern_drop 이 같은 id 의 원본도 지운다

create table if not exists public.lab_docs (
  id text primary key check (char_length(id) between 1 and 60),
  title text not null check (char_length(title) between 1 and 120),
  saved_at timestamptz,
  charts integer not null default 0,
  doc text not null,
  bytes integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.lab_docs enable row level security;
revoke all on public.lab_docs from public, anon, authenticated;
grant all on public.lab_docs to service_role;

-- Studio: 편집용 원본 올리기(같은 id 면 새것으로 바꿈)
create or replace function public.lab_doc_put(p_key text, p_id text, p_title text, p_saved_at timestamptz, p_charts integer, p_doc text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public._lab_key_ok(p_key) then raise exception 'bad key' using errcode = '42501'; end if;
  if p_id is null or p_id !~ '^[A-Za-z0-9_-]{1,60}$' then raise exception 'bad id' using errcode = 'P0001'; end if;
  if p_doc is null or char_length(p_doc) < 2 then raise exception 'bad doc' using errcode = 'P0001'; end if;
  n := octet_length(p_doc);
  if not exists (select 1 from public.lab_docs where id = p_id) and (select count(*) from public.lab_docs) >= 200 then raise exception 'too many' using errcode = 'P0001'; end if;
  insert into public.lab_docs(id, title, saved_at, charts, doc, bytes)
    values (p_id, left(coalesce(nullif(btrim(p_title), ''), '이름 없는 도안'), 120), p_saved_at, greatest(coalesce(p_charts, 0), 0), p_doc, n)
  on conflict (id) do update set title = excluded.title, saved_at = excluded.saved_at, charts = excluded.charts, doc = excluded.doc, bytes = excluded.bytes, updated_at = now();
  return jsonb_build_object('ok', true, 'id', p_id, 'bytes', n);
end $$;
revoke all on function public.lab_doc_put(text, text, text, timestamptz, integer, text) from public;
grant execute on function public.lab_doc_put(text, text, text, timestamptz, integer, text) to anon, authenticated, service_role;

-- Studio: 서버에 있는 원본 목록(문서는 빼고, 최근에 저장한 것부터)
create or replace function public.lab_doc_list(p_key text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public._lab_key_ok(p_key) then raise exception 'bad key' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'title', title, 'saved_at', saved_at, 'charts', charts, 'bytes', bytes) order by saved_at desc nulls last, updated_at desc) from public.lab_docs), '[]'::jsonb);
end $$;
revoke all on function public.lab_doc_list(text) from public;
grant execute on function public.lab_doc_list(text) to anon, authenticated, service_role;

-- Studio: 원본 하나 내려받기(없으면 null)
create or replace function public.lab_doc_get(p_key text, p_id text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public._lab_key_ok(p_key) then raise exception 'bad key' using errcode = '42501'; end if;
  return (select jsonb_build_object('id', id, 'title', title, 'saved_at', saved_at, 'charts', charts, 'doc', doc) from public.lab_docs where id = p_id);
end $$;
revoke all on function public.lab_doc_get(text, text) from public;
grant execute on function public.lab_doc_get(text, text) to anon, authenticated, service_role;

-- Studio: 도안 지우기 — 편집용 원본도 함께
create or replace function public.lab_pattern_drop(p_key text, p_id text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public._lab_key_ok(p_key) then raise exception 'bad key' using errcode = '42501'; end if;
  delete from public.lab_patterns where id = p_id;
  delete from public.lab_docs where id = p_id;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.lab_pattern_drop(text, text) from public;
grant execute on function public.lab_pattern_drop(text, text) to anon, authenticated, service_role;
