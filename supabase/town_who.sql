-- 231. 마을에서 걸어 다니는 실제 이웃을 누르면 프로필 요약 (2026-12-16 대표 — "들어온 다른 관리자를 눌렀는데 프로필이 보이지 않는다")
--   같은 마을(지역·번호)에 지금 있는 사람만 알려 준다 — 탁자 창(town_seat_peek, schema 225)과 같은 내용(닉네임·단계·작품 수·내 뜨친).
--   마을의 위치 신호에는 계정 번호를 싣지 않고, 앱이 이 목록의 닉네임으로 맞춘다. 보기만 한다.
create or replace function public.town_who()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); r public.town_here;
begin
  if me is null then raise exception 'auth' using errcode = '42501'; end if;
  select * into r from town_here where profile_id = me;
  if r.profile_id is null then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'n', q.nickname, 'f', q.fr, 'kn', q.kn, 'cr', q.cr, 'w', q.w, 'k', q.k)) from (
    select p.id, p.nickname, coalesce(p.level_knit, 0) kn, coalesce(p.level_crochet, 0) cr,
           exists (select 1 from friendships f where f.status = 'accepted'
             and ((f.requester_id = me and f.addressee_id = h.profile_id) or (f.addressee_id = me and f.requester_id = h.profile_id))) fr,
           (select count(*) from works w where w.profile_id = p.id and w.review_status = 'approved') w,
           (select count(*) from knit_logs l where l.profile_id = p.id and l.work_id is null and l.folded_at is null) k
      from town_here h join profiles p on p.id = h.profile_id
     where h.region = r.region and h.shard = r.shard and h.profile_id <> me and h.is_test = r.is_test
       and h.seen_at > now() - interval '90 seconds'
       and p.deleted_at is null and p.suspended_at is null and p.nickname is not null
       and not public.is_blocked(me, h.profile_id)
     limit 100) q), '[]'::jsonb);
end $$;
revoke all on function public.town_who() from public, anon;
grant execute on function public.town_who() to authenticated, service_role;
