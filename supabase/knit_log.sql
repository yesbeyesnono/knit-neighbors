-- 183. 뜨개 일기: 작품 하나를 뜨는 과정을 글로 묶어 완성작품 인증까지 잇는다 (2026-12-05 대표 확정 시안 work_journey_v3)
--   표 knit_logs(뜨는 중인 작품) · posts.log_id(이 글이 어느 일기의 기록인가) · profiles.ask_off(작가: 질문 알림 받지 않기)
--   knit_log_start(이름) · knit_log_add(일기, 글) · knit_log_remove(글) · knit_log_fold(일기, 접기) · knit_log_finish(일기, 인증 글)
--   과정 글은 보통 글 그대로(심사 없음). 옛 앱에는 보통 글로 보인다

create table if not exists public.knit_logs (
  id         uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 30),
  started_at timestamptz not null default now(),
  work_id    uuid references public.works(id) on delete set null,
  folded_at  timestamptz,
  post_count integer not null default 0,
  photos     text[] not null default '{}',     -- 기록마다 첫 사진, 오래된 순으로 네 장까지(완성 글의 과정 줄)
  last_photo text,
  created_at timestamptz not null default now()
);
create index if not exists knit_logs_profile_idx on public.knit_logs(profile_id, created_at desc);
create index if not exists knit_logs_work_idx on public.knit_logs(work_id) where work_id is not null;
alter table public.knit_logs enable row level security;
revoke all on public.knit_logs from anon, authenticated;
grant select on public.knit_logs to authenticated;
grant all on public.knit_logs to service_role;
drop policy if exists knit_logs_select on public.knit_logs;
create policy knit_logs_select on public.knit_logs for select to authenticated using (true);

alter table public.posts add column if not exists log_id uuid references public.knit_logs(id) on delete set null;
create index if not exists posts_log_idx on public.posts(log_id, created_at) where log_id is not null;

alter table public.profiles add column if not exists ask_off boolean not null default false;
grant update (ask_off) on public.profiles to authenticated;

create or replace function public._knit_log_recalc(p_log uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare n int; ph text[]; lp text; st timestamptz;
begin
  if p_log is null then return; end if;
  select count(*), min(po.created_at) into n, st from public.posts po
   where po.log_id = p_log and po.parent_id is null and not po.hidden and po.archived_at is null;
  select coalesce(array_agg(u order by ca), '{}') into ph from (
    select po.photos[1] u, po.created_at ca from public.posts po
     where po.log_id = p_log and po.parent_id is null and not po.hidden and po.archived_at is null and po.photos[1] is not null
     order by po.created_at limit 4) q;
  select po.photos[1] into lp from public.posts po
   where po.log_id = p_log and po.parent_id is null and not po.hidden and po.archived_at is null and po.photos[1] is not null
   order by po.created_at desc limit 1;
  update public.knit_logs set post_count = n, photos = ph, last_photo = lp, started_at = least(started_at, coalesce(st, started_at)) where id = p_log;
end $$;
revoke all on function public._knit_log_recalc(uuid) from public, anon, authenticated;
grant execute on function public._knit_log_recalc(uuid) to service_role;

create or replace function public._knit_log_post_trg()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if tg_op = 'DELETE' then
    if old.log_id is not null then perform public._knit_log_recalc(old.log_id); end if;
    return old;
  end if;
  if new.log_id is not null and (old.hidden is distinct from new.hidden or old.archived_at is distinct from new.archived_at or old.photos is distinct from new.photos) then
    perform public._knit_log_recalc(new.log_id);
  end if;
  return new;
end $$;
revoke all on function public._knit_log_post_trg() from public, anon, authenticated;
drop trigger if exists knit_log_post_upd on public.posts;
create trigger knit_log_post_upd after update of hidden, archived_at, photos on public.posts for each row execute function public._knit_log_post_trg();
drop trigger if exists knit_log_post_del on public.posts;
create trigger knit_log_post_del after delete on public.posts for each row execute function public._knit_log_post_trg();

create or replace function public.knit_log_start(p_title text)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); t text := btrim(regexp_replace(coalesce(p_title, ''), '\s+', ' ', 'g')); rid uuid;
begin
  if me is null or not public.is_active_user() then raise exception '로그인이 필요해요' using errcode = '42501'; end if;
  if char_length(t) < 1 or char_length(t) > 30 then raise exception '작품 이름을 30자 안으로 적어 주세요'; end if;
  if t ~* '(https?://|www\.)' then raise exception '작품 이름에는 링크를 넣을 수 없어요'; end if;
  if (select count(*) from public.knit_logs where profile_id = me and folded_at is null and work_id is null) >= 3 then
    raise exception '뜨는 중인 작품은 세 개까지예요. 완성했거나 쉬는 작품을 먼저 접어 주세요';
  end if;
  insert into public.knit_logs(profile_id, title) values (me, t) returning id into rid;
  update public.profiles set now_making = left(t, 40) where id = me;
  return rid;
end $$;

create or replace function public.knit_log_add(p_log uuid, p_post uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); old_log uuid;
begin
  if me is null then raise exception '로그인이 필요해요' using errcode = '42501'; end if;
  if not exists (select 1 from public.knit_logs where id = p_log and profile_id = me) then raise exception '내 뜨개 일기가 아니에요' using errcode = '42501'; end if;
  select log_id into old_log from public.posts where id = p_post and author_id = me and parent_id is null and work_id is null and meetup_id is null;
  if not found then raise exception '이 글은 일기에 담을 수 없어요' using errcode = '42501'; end if;
  update public.posts set log_id = p_log where id = p_post;
  perform public._knit_log_recalc(p_log);
  if old_log is not null and old_log <> p_log then perform public._knit_log_recalc(old_log); end if;
end $$;

create or replace function public.knit_log_remove(p_post uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); old_log uuid;
begin
  if me is null then raise exception '로그인이 필요해요' using errcode = '42501'; end if;
  select log_id into old_log from public.posts where id = p_post and author_id = me;
  if not found then raise exception '내 글이 아니에요' using errcode = '42501'; end if;
  update public.posts set log_id = null where id = p_post;
  perform public._knit_log_recalc(old_log);
end $$;

create or replace function public.knit_log_fold(p_log uuid, p_on boolean)
returns void language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception '로그인이 필요해요' using errcode = '42501'; end if;
  update public.knit_logs set folded_at = case when coalesce(p_on, true) then now() else null end where id = p_log and profile_id = me;
  if not found then raise exception '내 뜨개 일기가 아니에요' using errcode = '42501'; end if;
end $$;

-- 완성작품 인증을 올릴 때: 그 일기를 인증(작품)에 잇는다. 승인 여부는 works.review_status 가 말한다
create or replace function public.knit_log_finish(p_log uuid, p_post uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); wid uuid;
begin
  if me is null then raise exception '로그인이 필요해요' using errcode = '42501'; end if;
  select work_id into wid from public.posts where id = p_post and author_id = me and work_id is not null;
  if wid is null then raise exception '내 완성작품 인증이 아니에요' using errcode = '42501'; end if;
  update public.knit_logs set work_id = wid where id = p_log and profile_id = me and work_id is null;
  if not found then raise exception '내 뜨개 일기가 아니에요' using errcode = '42501'; end if;
end $$;

revoke all on function public.knit_log_start(text), public.knit_log_add(uuid, uuid), public.knit_log_remove(uuid), public.knit_log_fold(uuid, boolean), public.knit_log_finish(uuid, uuid) from public, anon;
grant execute on function public.knit_log_start(text), public.knit_log_add(uuid, uuid), public.knit_log_remove(uuid), public.knit_log_fold(uuid, boolean), public.knit_log_finish(uuid, uuid) to authenticated, service_role;

-- 글을 올릴 때 log_id 를 함께 넣는다(앱). 내 일기가 아니거나 댓글이면 비운다 · 올린 뒤 일기의 사진·개수를 다시 센다
create or replace function public._knit_log_ins_guard()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.log_id is not null and (new.parent_id is not null or not exists (select 1 from public.knit_logs k where k.id = new.log_id and k.profile_id = new.author_id)) then
    new.log_id := null;
  end if;
  return new;
end $$;
revoke all on function public._knit_log_ins_guard() from public, anon, authenticated;
drop trigger if exists knit_log_post_ins_guard on public.posts;
create trigger knit_log_post_ins_guard before insert on public.posts for each row execute function public._knit_log_ins_guard();

create or replace function public._knit_log_ins_after()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.log_id is not null then perform public._knit_log_recalc(new.log_id); end if;
  return new;
end $$;
revoke all on function public._knit_log_ins_after() from public, anon, authenticated;
drop trigger if exists knit_log_post_ins on public.posts;
create trigger knit_log_post_ins after insert on public.posts for each row execute function public._knit_log_ins_after();
