-- ============================================================
-- 245. 산타 마을 당첨자 발표 공지(2026-12-25 대표 확정 시안 xmas_result_notice_v1)
--   12-26 0시 추첨(xmas_draw_run)이 끝난 뒤 서버가 공지 글(news_posts 'seed:xmas-result' — 당첨자 닉네임만)을 만들고
--   시작 공지 카드 20261226-xmas-result 를 맨 앞에 켠다. 카드는 12-31 밤에 notice_expire 가 내림. 일정 줄 ref = notice:20261226-xmas-result
--   여러 번 불러도 한 번만(글이 있으면 다시 만들지 않음). 추첨 전에는 아무것도 하지 않는다.
-- ============================================================
create or replace function public.xmas_result_notice()
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare n int; body text; blk text := ''; r record;
        img constant text := 'https://app.knitup.co.kr/images/notice-xmas-result.jpg';
begin
  if not exists(select 1 from xmas_draw where kind = 'real') then return jsonb_build_object('ok', false, 'why', 'not_drawn'); end if;
  if not exists(select 1 from news_posts where src = 'seed:xmas-result') then
    select coalesce((pool->>'s5')::int, 0) into n from xmas_draw where kind = 'real';
    for r in select x.tier, x.o,
               (select string_agg(coalesce(nullif(p.nickname, ''), '이웃'), ' · ' order by w.ord) from xmas_draw_winners w join profiles p on p.id = w.profile_id where w.kind = 'real' and w.tier = x.tier) names,
               (select count(*) from xmas_draw_winners w where w.kind = 'real' and w.tier = x.tier) cnt
             from (values ('needle', 1), ('cushion', 2), ('voucher', 3)) x(tier, o) order by x.o loop
      if r.cnt > 0 then blk := blk || E'🎁 ' || public._xd_prize(r.tier) || ' · ' || r.cnt || E'명\n' || r.names || E'\n\n'; end if;
    end loop;
    body := E'메리 크리스마스! 🎄\n\n'
      || E'닷새 동안 산타 마을이 뜨개 이웃들로 북적였어요. 트리에 칭찬쪽지를 걸고, 런웨이를 걷고, 탁자에 둘러앉아 함께 뜨던 모습이 참 따뜻했습니다.\n\n'
      || '스탬프 다섯 개를 모두 모으신 ' || n || E'분 가운데, 산타가 선물의 주인공을 뽑았어요.\n\n'
      || blk
      || E'당첨되신 분들, 진심으로 축하드려요! 지기 채팅으로 안내를 보내 드렸으니 1월 4일까지 그 채팅에 답해 주세요.\n\n'
      || E'끝까지 완주하신 모든 분께는 레벨업 쿠션 1만원 할인 링크를 지기 채팅으로 보내 드렸어요.\n\n'
      || E'이번에 선물을 받지 못하신 분들도, 마을을 찾아 주신 한 분 한 분이 이번 크리스마스의 가장 큰 선물이었어요.\n\n'
      || E'함께해 주셔서 정말 고맙습니다.\n즐거운 성탄절 보내시고, 포근하고 따뜻한 연말 되시기를 knitup 팀 모두가 기원합니다. 🧶';
    insert into news_posts(kind, title, body, image_url, src, active, published_at)
      values ('notice', '산타 마을 당첨자 발표 🎄', body, img, 'seed:xmas-result', true, now());
  end if;
  update app_config set value = (select jsonb_agg(case when e->>'id' = '20261226-xmas-result' then e || '{"active":true}'::jsonb
                                                       when e->>'id' = '20261220-santa' then e || '{"active":false,"pin":false}'::jsonb else e end order by ord)
                                   from jsonb_array_elements(value) with ordinality t(e, ord))
   where key = 'home_notices_v2';
  begin perform cron.unschedule('xmas-result-notice'); exception when others then null; end;
  return jsonb_build_object('ok', true);
end $function$;
revoke all on function public.xmas_result_notice() from public, anon, authenticated;
grant execute on function public.xmas_result_notice() to service_role;

-- 카드를 꺼진 채로 맨 앞에 넣어 둔다(켜는 것은 위 함수)
update app_config set value = jsonb_build_array(jsonb_build_object(
    'id', '20261226-xmas-result', 'active', false, 'pin', true, 'kicker', '크리스마스 이벤트', 'title', '산타 마을 당첨자 발표 🎄',
    'body', E'마을을 따뜻하게 채워 주셔서 고맙습니다.\n선물의 주인공을 확인해 보세요.',
    'img', 'https://app.knitup.co.kr/images/notice-xmas-result.jpg',
    'btn2', '당첨자 보기', 'link2', jsonb_build_object('type', 'news', 'src', 'seed:xmas-result'),
    'until', '2026-12-31T23:59:00+09:00')) || value
 where key = 'home_notices_v2' and not exists(select 1 from jsonb_array_elements(value) e where e->>'id' = '20261226-xmas-result');

insert into ops_schedule(kind, title, note, d_start, d_end, at_time, start_auto, ref)
  select 'period', '산타 마을 당첨자 발표 공지 카드', '12-26 0시 추첨 직후 서버가 공지 글(seed:xmas-result — 당첨자 닉네임)과 카드를 켬(xmas_result_notice, schema 245) · 12-31 밤 12시에 자동으로 내림', date '2026-12-26', date '2026-12-31', time '00:05', true, 'notice:20261226-xmas-result'
  where not exists(select 1 from ops_schedule where ref = 'notice:20261226-xmas-result');

-- 추첨(0시) 뒤 00:02·00:05·00:15·00:35 에 시도 — 성공하면 스스로 지움
select cron.schedule('xmas-result-notice', '2,5,15,35 15 25 12 *', 'select public.xmas_result_notice()');
