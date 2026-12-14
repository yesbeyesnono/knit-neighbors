-- 219. 담당자 관리자 로그인: 이메일·비밀번호 + 메일 인증번호 (2026-12-14 대표 [이정표 #11])
--   서버의 마이그레이션 이름은 s218_admin_pw_login(같은 날 #10 이 218 을 먼저 써서 기록 번호는 219)
--   대표: "관리자의 경우 아이디/패스워드로 가입을 우선 시키고, 이차인증으로 이메일로 보낸 인증번호를 넣는 방식" · 권한은 모든 권한
--   · admins.mfa_email = true 인 관리자(담당자)는 is_admin() 이 '비밀번호 확인 + 그 뒤 10분 안에 메일 인증번호로 로그인한 세션'에서만 참
--       ① 비밀번호로 로그인한 세션이 admin_pw_mark() → admin_pw_proofs 에 시각을 남김(세션의 amr 에 5분 안의 password 가 있어야 함)
--       ② 그 세션을 이 기기에서만 닫고 메일 인증번호(signInWithOtp → verifyOtp)로 다시 로그인
--       ③ is_admin(): 세션 amr 의 otp 시각 10분 전 ~ otp 시각 사이에 ① 기록이 있어야 참
--     → 비밀번호만 알거나, 메일함만 열어서는(비밀번호를 새로 정하지 않는 한) 관리자 화면이 열리지 않는다
--   · 기존 관리자(mfa_email = false — 대표·지기·팀원의 구글/애플 로그인)는 그대로
--   · 초대: admin_invites 에 이메일을 넣어 두면(서버에서 SQL) 그 메일함으로 인증번호를 받아 비밀번호를 정한 사람이
--     admin_claim_invite() 로 스스로 관리자(mfa_email = true)가 된다. 비밀번호를 누가 대신 정해 전달하지 않는다
--   · 추가만: is_admin 은 같은 이름·같은 반환으로 바꿈(기존 행은 결과가 같음), 새 칼럼 기본값 false
--   · 메일은 Supabase 인증 메일(Magic Link / Confirm signup 템플릿에 {{ .Token }})로 나간다 — 서버 메일 설정은 대표가 대시보드에서

alter table public.admins add column if not exists mfa_email boolean not null default false;

create table if not exists public.admin_pw_proofs (
  id bigserial primary key,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists admin_pw_proofs_pa on public.admin_pw_proofs(profile_id, at desc);
alter table public.admin_pw_proofs enable row level security;
revoke all on public.admin_pw_proofs from anon, authenticated;
grant all on public.admin_pw_proofs to service_role;
revoke all on sequence public.admin_pw_proofs_id_seq from anon, authenticated;
grant all on sequence public.admin_pw_proofs_id_seq to service_role;

create table if not exists public.admin_invites (
  email text primary key check (email = lower(btrim(email))),
  note text,
  invited_by uuid references public.profiles(id) on delete set null,
  invited_at timestamptz not null default now(),
  claimed_by uuid references public.profiles(id) on delete set null,
  claimed_at timestamptz
);
alter table public.admin_invites enable row level security;
revoke all on public.admin_invites from anon, authenticated;
grant all on public.admin_invites to service_role;

-- 세션 amr 에서 한 방법(method)의 시각들
create or replace function public._jwt_amr_at(p_method text)
returns setof timestamptz language sql stable set search_path to 'public' as $f$
  select to_timestamp((e->>'timestamp')::double precision)
  from jsonb_array_elements(case when jsonb_typeof(auth.jwt()->'amr') = 'array' then auth.jwt()->'amr' else '[]'::jsonb end) e
  where jsonb_typeof(e) = 'object' and e->>'method' = p_method and (e->>'timestamp') ~ '^[0-9]+(\.[0-9]+)?$';
$f$;
revoke all on function public._jwt_amr_at(text) from public, anon, authenticated;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path to 'public' as $function$
  select exists (
    select 1 from public.admins a
    where a.profile_id = auth.uid()
      and ( not a.mfa_email
            or exists (select 1 from public._jwt_amr_at('otp') t
                       join public.admin_pw_proofs p on p.profile_id = a.profile_id
                        and p.at between t - interval '10 minutes' and t + interval '5 seconds') )
  );
$function$;

-- ① 비밀번호 로그인 직후: 담당자 관리자면 기록을 남기고 true
create or replace function public.admin_pw_mark()
returns boolean language plpgsql security definer set search_path to 'public' as $f$
begin
  if auth.uid() is null then return false; end if;
  if not exists (select 1 from public.admins where profile_id = auth.uid() and mfa_email) then return false; end if;
  if not exists (select 1 from public._jwt_amr_at('password') t where t > now() - interval '5 minutes') then return false; end if;
  insert into public.admin_pw_proofs(profile_id) values (auth.uid());
  delete from public.admin_pw_proofs where profile_id = auth.uid() and at < now() - interval '90 days';
  return true;
end $f$;
revoke all on function public.admin_pw_mark() from public, anon;
grant execute on function public.admin_pw_mark() to authenticated;

-- 처음 들어오기·비밀번호 다시 정하기 화면: 이 주소로 인증번호를 보내도 되는지(초대됐거나 담당자 관리자인 주소만)
create or replace function public.admin_invite_check(p_email text)
returns boolean language sql stable security definer set search_path to 'public' as $f$
  select exists (select 1 from public.admin_invites where email = lower(btrim(p_email)))
      or exists (select 1 from public.admins a join auth.users u on u.id = a.profile_id
                 where a.mfa_email and lower(u.email) = lower(btrim(p_email)));
$f$;
revoke all on function public.admin_invite_check(text) from public;
grant execute on function public.admin_invite_check(text) to anon, authenticated;

-- 메일 인증번호로 들어와 비밀번호를 정한 뒤: 초대된 주소면 담당자 관리자로(이미 담당자면 그대로 true)
create or replace function public.admin_claim_invite()
returns boolean language plpgsql security definer set search_path to 'public' as $f$
declare v_uid uuid := auth.uid(); v_email text; v_pw boolean; inv public.admin_invites;
begin
  if v_uid is null then return false; end if;
  select lower(email), coalesce(encrypted_password, '') <> '' into v_email, v_pw from auth.users where id = v_uid and email_confirmed_at is not null;
  if v_email is null or not v_pw then return false; end if;
  if not exists (select 1 from public._jwt_amr_at('otp') t where t > now() - interval '10 minutes') then return false; end if;
  if exists (select 1 from public.admins where profile_id = v_uid and mfa_email) then return true; end if;
  select * into inv from public.admin_invites where email = v_email and claimed_at is null;
  if inv.email is null then return false; end if;
  insert into public.admins(profile_id, added_by, mfa_email) values (v_uid, inv.invited_by, true)
    on conflict (profile_id) do update set mfa_email = true;
  update public.admin_invites set claimed_by = v_uid, claimed_at = now() where email = v_email;
  insert into public.admin_logs(admin_id, action, target_type, target_id, detail)
    values (v_uid, 'claim_admin_invite', 'user', v_uid::text, jsonb_build_object('email', v_email));
  return true;
end $f$;
revoke all on function public.admin_claim_invite() from public, anon;
grant execute on function public.admin_claim_invite() to authenticated;

-- 콘솔 '관리자로 지정'으로 넣는 계정이 구글·애플 로그인이 없는 계정(이메일·비밀번호 계정)이면 담당자 방식(mfa_email)으로
--   — 비밀번호만으로 관리자 화면이 열리는 일이 없게. 구글·애플 계정은 지금처럼(mfa_email = false)
create or replace function public.admin_set_admin(p_user uuid, p_add boolean)
 returns void language plpgsql security definer set search_path to 'public' as $function$
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다'; end if;
  if p_add then
    insert into public.admins(profile_id, added_by, mfa_email)
      values (p_user, auth.uid(), not exists (select 1 from auth.identities i where i.user_id = p_user and i.provider in ('google','apple')))
      on conflict do nothing;
  else
    if p_user = auth.uid() then raise exception '자기 자신은 해제할 수 없어요'; end if;
    delete from public.admins where profile_id = p_user;
  end if;
  perform public.admin_log(case when p_add then 'add_admin' else 'remove_admin' end, 'user', p_user::text, null);
end $function$;
