-- 256. 모임 카드 그림을 GitHub 예약 작업 대신 서버가 만든다(2026-12-30 대표) — Edge meetup-card
--   · GitHub 예약은 제때를 보장하지 않아 3~9시간에 한 번 돌았음. 새 카드의 img = 보관함 posts/meetup/<모임 id>.jpg
create or replace function public.meetup_card_todo()
returns jsonb language sql stable security definer set search_path to 'public' as $f$
  select coalesce(jsonb_agg(q), '[]'::jsonb) from jsonb_array_elements(public.meetup_card_queue()) q
   where q->>'lat' is not null
     and exists (select 1 from app_config c, jsonb_array_elements(c.value) e where c.key = 'home_notices_v2' and e->>'id' = 'meetup-' || (q->>'id') and e->>'img' like '%/public/posts/meetup/%')
     and not exists (select 1 from storage.objects o where o.bucket_id = 'posts' and o.name = 'meetup/' || (q->>'id') || '.jpg')
$f$;
create or replace function public.meetup_card_poke()
returns void language plpgsql security definer set search_path to 'public' as $f$
declare s text;
begin
  if public.meetup_card_todo() = '[]'::jsonb then return; end if;
  select value into s from jigi_config where key = 'hook_secret';
  perform net.http_post(url := 'https://thfcrodfaitzrzlrxyir.supabase.co/functions/v1/meetup-card', body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-jigi-secret', s), timeout_milliseconds := 30000);
end $f$;
revoke all on function public.meetup_card_todo(), public.meetup_card_poke() from public, anon, authenticated;
grant execute on function public.meetup_card_todo(), public.meetup_card_poke() to service_role;
do $d$ declare s text; t text;
begin
  s := pg_get_functiondef('public.meetup_cards_sync()'::regprocedure);
  t := replace(s, 'https://app.knitup.co.kr/images/meetup-', 'https://api.knitup.co.kr/storage/v1/object/public/posts/meetup/');
  t := replace(t, '그림은 자동으로 만들어짐(몇 시간 걸릴 수 있으니 그림이 보이면 켤 것)', '그림은 몇 분 안에 자동으로 만들어짐');
  if t = s then raise exception 'no change'; end if;
  execute t;
end $d$;
select cron.schedule('meetup-card-img', '4-59/5 * * * *', 'select public.meetup_card_poke()');
