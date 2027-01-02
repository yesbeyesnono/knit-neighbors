-- 권한 전수 점검 (2026-09-30, schema 66). 각 블록은 raise exception 'RESULT(rolled back): ...' 로 끝나 아무것도 남기지 않는다.
-- 블록마다 헬퍼 chk·must_fail·cnt 를 모두 만든다(어느 블록에 줄을 더해도 되게 — 2026-11-19: 헬퍼가 없는 블록에 줄이 섞여 P1·P3·P4 가 통째로 멈춰 있었음)
-- 실행: MCP execute_sql / SQL 에디터에 블록 하나씩(각 블록이 자기 헬퍼를 pg_temp 에 만든다). 통과 = RESULT 에 FAIL 이 없음.
-- demo1 = 공격자, demo2 = 피해자. 새 마이그레이션마다 다시 돌리고, 새 테이블·함수를 만들면 여기 한 줄씩 추가.

-- [P1] 회원(demo1)이 남(demo2)의 1급·2급 데이터를 읽을 수 없는가 + 회사 자산(실 사전) 직접 조회 불가 + 함수 경유는 가능
do $do$ declare d1 uuid; d2 uuid; ev uuid; app uuid; rid uuid; n int; out text := '';
begin
  execute $f$create function pg_temp.chk(o text, label text, got int, want int) returns text language sql as 'select $1 || '' | '' || case when $3 = $4 then $2||'' ok'' else ''FAIL ''||$2||'' got=''||$3 end'$f$;
  execute $f$create function pg_temp.must_fail(o text, label text, q text) returns text language plpgsql as $b$ begin begin execute q; return o || ' | FAIL '||label||' (allowed)'; exception when others then return o || ' | '||label||' blocked('||sqlstate||')'; end; end $b$$f$;
  execute $f$create function pg_temp.cnt(o text, label text, q text, want int) returns text language plpgsql as $b$ declare k int; begin begin execute q into k; return o || ' | ' || case when k = want then label||' ok' else 'FAIL '||label||' got='||k end; exception when others then return o || ' | '||label||' blocked('||sqlstate||')'; end; end $b$$f$;
  select id into d1 from auth.users where email='demo1@knit.local'; select id into d2 from auth.users where email='demo2@knit.local';
  -- 피해자 데이터 심기(postgres 권한)
  insert into public.events(title, kind, status, needs_shipping, apply_from, apply_until) values ('perm-test', 'sample', 'open', true, now()-interval '1 day', now()+interval '1 day') returning id into ev;
  insert into public.event_applications(event_id, profile_id, status) values (ev, d2, 'selected') returning id into app;
  insert into public.event_shipping(application_id, profile_id, name, phone, zip, addr) values (app, d2, '홍길동', '010-0000-0000', '00000', '테스트 주소');
  insert into public.yarn_stash(owner_id, raw_name, bought_balls, left_balls) values (d2, 'perm-test yarn', 1, 1);
  insert into public.rooms(kind, created_by) values ('group', d2) returning id into rid;
  insert into public.room_members(room_id, profile_id) values (rid, d2);
  insert into public.messages(room_id, sender_id, body) values (rid, d2, 'secret');
  insert into public.notifications(recipient_id, actor_id, kind, snippet) values (d2, d2, 'notice', 'secret');
  insert into public.support_tickets(room_id, profile_id, summary) values (rid, d2, 'secret');
  -- demo1 로
  perform set_config('request.jwt.claims', json_build_object('sub',d1,'role','authenticated')::text, true); set local role authenticated;
  select count(*) into n from public.event_shipping where profile_id = d2; out := pg_temp.chk(out, 'shipping', n, 0);
  select count(*) into n from public.yarn_stash where owner_id = d2; out := pg_temp.chk(out, 'stash', n, 0);
  select count(*) into n from public.messages where room_id = rid; out := pg_temp.chk(out, 'messages', n, 0);
  select count(*) into n from public.room_members where room_id = rid; out := pg_temp.chk(out, 'room_members', n, 0);
  select count(*) into n from public.notifications where recipient_id = d2; out := pg_temp.chk(out, 'notifications', n, 0);
  select count(*) into n from public.support_tickets; out := pg_temp.chk(out, 'support_tickets', n, 0);
  select count(*) into n from public.admin_logs; out := pg_temp.chk(out, 'admin_logs', n, 0);
  select count(*) into n from public.admins; out := pg_temp.chk(out, 'admins', n, 0);
  select count(*) into n from public.yarn_entries; out := pg_temp.chk(out, 'yarn_entries', n, 0);
  select count(*) into n from public.device_tokens where profile_id = d2; out := pg_temp.chk(out, 'device_tokens', n, 0);
  select count(*) into n from public.point_events where user_id = d2; out := pg_temp.chk(out, 'point_events', n, 0);
  select count(*) into n from public.shop_claims where profile_id = d2; out := pg_temp.chk(out, 'shop_claims', n, 0);
  select count(*) into n from public.feedback_reports where user_id = d2; out := pg_temp.chk(out, 'feedback', n, 0);
  select count(*) into n from public.event_applications where profile_id = d2; out := pg_temp.chk(out, 'event_apps', n, 0);
  select count(*) into n from public.class_applications where profile_id = d2; out := pg_temp.chk(out, 'class_apps', n, 0);
  select count(*) into n from public.referrals where invitee_user_id = d2; out := pg_temp.chk(out, 'referrals', n, 0);
  select count(*) into n from public.survey_responses where user_id = d2; out := pg_temp.chk(out, 'survey', n, 0);
  select count(*) into n from public.mod_items; out := pg_temp.chk(out, 'mod_items', n, 0);
  select count(*) into n from public.jigi_reminders; out := pg_temp.chk(out, 'jigi_reminders', n, 0);
  select count(*) into n from public.studio_inbox where profile_id = d2; out := pg_temp.chk(out, 'studio_inbox(other)', n, 0);   -- schema 74
  begin select count(*) into n from public.cheer_log; exception when others then n := 0; end; out := pg_temp.chk(out, 'cheer_log', n, 0);   -- schema 72
  select count(*) into n from public.orders where profile_id = d2; out := pg_temp.chk(out, 'orders(other)', n, 0);   -- schema 75
  select count(*) into n from public.pattern_purchases where profile_id = d2; out := pg_temp.chk(out, 'purchases(other)', n, 0);
  select count(*) into n from public.account_deletions where user_id = d2; out := pg_temp.chk(out, 'account_deletions(other)', n, 0);   -- schema 77
  select count(*) into n from public.cart_items where profile_id = d2; out := pg_temp.chk(out, 'cart(other)', n, 0);
  select count(*) into n from public.yarn_catalog; out := pg_temp.chk(out, 'yarn_catalog(asset)', n, 0);
  select count(*) into n from public.yarn_colors; out := pg_temp.chk(out, 'yarn_colors(asset)', n, 0);
  select count(*) into n from public.yarn_sellers; out := pg_temp.chk(out, 'yarn_sellers(asset)', n, 0);
  select count(*) into n from public.yarn_suggest('낙양'); out := pg_temp.chk(out, 'yarn_suggest>0', least(n,1), 1);
  select count(*) into n from public.yarn_popular(); out := pg_temp.chk(out, 'yarn_popular>0', least(n,1), 1);
  select count(*) into n from public.yarn_brands(); out := pg_temp.chk(out, 'yarn_brands>0', least(n,1), 1);   -- schema 119
  out := pg_temp.must_fail(out, 'set is_test (self)', 'update public.profiles set is_test = false where id = auth.uid()');   -- schema 122: 테스트 계정 표시는 서버만
  select count(*) into n from public.yarn_colors_of((select id from public.yarn_suggest('낙양') limit 1)); out := pg_temp.chk(out, 'yarn_colors_of>0', least(n,1), 1);
  select case when public.yarn_spec((select id from public.yarn_suggest('아임울2') limit 1)) ? 'gauge_knit' then 1 else 0 end into n; out := pg_temp.chk(out, 'yarn_spec gauge', n, 1);   -- schema 68
  reset role;
  raise exception 'RESULT(rolled back): %', out;
end $do$;

-- [P2] 회원(demo1)이 남의 데이터·서버 계산값을 고치거나 지울 수 없는가
do $do$ declare d1 uuid; d2 uuid; p2 uuid; w2 uuid; s2 uuid; r2 uuid; n int; out text := '';
begin
  execute $f$create function pg_temp.chk(o text, label text, got int, want int) returns text language sql as 'select $1 || '' | '' || case when $3 = $4 then $2||'' ok'' else ''FAIL ''||$2||'' got=''||$3 end'$f$;
  execute $f$create function pg_temp.must_fail(o text, label text, q text) returns text language plpgsql as $b$ begin begin execute q; return o || ' | FAIL '||label||' (allowed)'; exception when others then return o || ' | '||label||' blocked('||sqlstate||')'; end; end $b$$f$;
  execute $f$create function pg_temp.cnt(o text, label text, q text, want int) returns text language plpgsql as $b$ declare k int; begin begin execute q into k; return o || ' | ' || case when k = want then label||' ok' else 'FAIL '||label||' got='||k end; exception when others then return o || ' | '||label||' blocked('||sqlstate||')'; end; end $b$$f$;
  select id into d1 from auth.users where email='demo1@knit.local'; select id into d2 from auth.users where email='demo2@knit.local';
  insert into public.posts(author_id, body) values (d2, 'victim post') returning id into p2;
  insert into public.works(profile_id, photo_url, title) values (d2, 'x', 'victim work') returning id into w2;
  insert into public.yarn_stash(owner_id, raw_name, bought_balls, left_balls) values (d2, 'victim yarn', 1, 1) returning id into s2;
  insert into public.rooms(kind, created_by) values ('group', d2) returning id into r2; insert into public.room_members(room_id, profile_id) values (r2, d2);
  perform set_config('request.jwt.claims', json_build_object('sub',d1,'role','authenticated')::text, true); set local role authenticated;
  update public.profiles set nickname = 'hacked' where id = d2; get diagnostics n = row_count; out := pg_temp.chk(out, 'upd other profile', n, 0);
  delete from public.posts where id = p2; get diagnostics n = row_count; out := pg_temp.chk(out, 'del other post', n, 0);
  delete from public.works where id = w2; get diagnostics n = row_count; out := pg_temp.chk(out, 'del other work', n, 0);
  delete from public.yarn_stash where id = s2; get diagnostics n = row_count; out := pg_temp.chk(out, 'del other stash', n, 0);
  update public.yarn_stash set left_balls = 0 where id = s2; get diagnostics n = row_count; out := pg_temp.chk(out, 'upd other stash', n, 0);
  update public.posts set body = 'x' where id = p2; get diagnostics n = row_count; out := pg_temp.chk(out, 'upd other post', n, 0);
  update public.yarn_colors set name = 'x' where id = (select min(id) from public.yarn_colors); get diagnostics n = row_count; out := pg_temp.chk(out, 'upd yarn_colors', n, 0);
  out := pg_temp.must_fail(out, 'own is_author', format('update public.profiles set is_author = true where id = %L', d1));
  out := pg_temp.must_fail(out, 'own act_level', format('update public.profiles set act_level = 99 where id = %L', d1));
  out := pg_temp.must_fail(out, 'own level_crochet', format('update public.profiles set level_crochet = 5 where id = %L', d1));
  out := pg_temp.must_fail(out, 'own suspended_at', format('update public.profiles set suspended_at = null where id = %L', d1));
  out := pg_temp.must_fail(out, 'own deleted_at', format('update public.profiles set deleted_at = null where id = %L', d1));   -- schema 77
  out := pg_temp.must_fail(out, 'insert post as other', format('insert into public.posts(author_id, body) values (%L, ''spoof'')', d2));
  out := pg_temp.must_fail(out, 'insert admins', format('insert into public.admins(profile_id) values (%L)', d1));
  out := pg_temp.must_fail(out, 'insert notification to other', format('insert into public.notifications(recipient_id, actor_id, kind, snippet) values (%L, %L, ''notice'', ''spam'')', d2, d1));
  out := pg_temp.must_fail(out, 'update yarn_catalog', 'update public.yarn_catalog set product = ''x'' where false');
  out := pg_temp.must_fail(out, 'insert event_shipping', format('insert into public.event_shipping(application_id, profile_id, name, phone, zip, addr) values (gen_random_uuid(), %L, ''a'', ''b'', ''c'', ''d'')', d1));
  out := pg_temp.must_fail(out, 'insert admin_logs', 'insert into public.admin_logs(admin_id, action, target_type, target_id) values (null, ''x'', ''y'', ''z'')');
  out := pg_temp.must_fail(out, 'insert point_events', format('insert into public.point_events(supporter_id, user_id, kind, points, ref_table, ref_id, kst_date, segment) values (1, %L, ''hack'', 100, ''x'', ''y'', current_date, 1)', d1));
  out := pg_temp.must_fail(out, 'insert messages to other room', format('insert into public.messages(room_id, sender_id, body) values (%L, %L, ''x'')', r2, d1));
  out := pg_temp.must_fail(out, 'insert account_deletions direct', format('insert into public.account_deletions(user_id, purge_after) values (%L, now())', d1));   -- schema 77
  reset role;
  raise exception 'RESULT(rolled back): %', out;
end $do$;

-- [P3] 회원(demo1)이 관리자 함수·권한 상승 함수를 부를 수 없는가
do $do$ declare d1 uuid; d2 uuid; out text := ''; v jsonb; n int;
begin
  execute $f$create function pg_temp.must_fail(o text, label text, q text) returns text language plpgsql as $b$ begin begin execute q; return o || ' | FAIL '||label||' (allowed)'; exception when others then return o || ' | '||label||' blocked('||sqlstate||')'; end; end $b$$f$;
  execute $f$create function pg_temp.chk(o text, label text, got int, want int) returns text language sql as 'select $1 || '' | '' || case when $3 = $4 then $2||'' ok'' else ''FAIL ''||$2||'' got=''||$3 end'$f$;
  execute $f$create function pg_temp.cnt(o text, label text, q text, want int) returns text language plpgsql as $b$ declare k int; begin begin execute q into k; return o || ' | ' || case when k = want then label||' ok' else 'FAIL '||label||' got='||k end; exception when others then return o || ' | '||label||' blocked('||sqlstate||')'; end; end $b$$f$;
  select id into d1 from auth.users where email='demo1@knit.local'; select id into d2 from auth.users where email='demo2@knit.local';
  perform set_config('request.jwt.claims', json_build_object('sub',d1,'role','authenticated')::text, true); set local role authenticated;
  begin select count(*) into n from public.admin_find_users('demo', 5); out := out || ' | ' || case when n = 0 then 'admin_find_users empty' else 'FAIL admin_find_users rows='||n end; exception when others then out := out || ' | admin_find_users blocked('||sqlstate||')'; end;
  out := pg_temp.must_fail(out, 'admin_set_admin', format('select public.admin_set_admin(%L, true)', d1));
  out := pg_temp.must_fail(out, 'admin_suspend_user', format('select public.admin_suspend_user(%L, true, ''x'')', d2));
  out := pg_temp.must_fail(out, 'admin_stats', 'select public.admin_stats()');
  out := pg_temp.must_fail(out, 'admin_dong_overview', 'select public.admin_dong_overview()');
  out := pg_temp.must_fail(out, 'admin_broadcast_send', 'select public.admin_broadcast_send(''{}''::jsonb)');
  out := pg_temp.must_fail(out, 'admin_yarn_update', 'select public.admin_yarn_update(''{}''::jsonb)');
  out := pg_temp.must_fail(out, 'admin_yarn_overview', 'select public.admin_yarn_overview(365)');   -- schema 140
  out := pg_temp.must_fail(out, 'admin_work_review_meta', 'select public.admin_work_review_meta(1, ''{}''::jsonb)');   -- schema 147
  out := pg_temp.must_fail(out, 'work_reviews', 'select count(*) from public.work_reviews');   -- schema 147
  out := pg_temp.must_fail(out, 'admin_yarn_color_summary', 'select public.admin_yarn_color_summary()');   -- schema 141
  out := pg_temp.must_fail(out, 'yarn_ask_check', 'select public.yarn_ask_check(gen_random_uuid(), true)');   -- schema 143
  out := pg_temp.must_fail(out, 'yarn_ask_apply', $q$select public.yarn_ask_apply(1, '{}'::jsonb)$q$);   -- schema 143
  out := pg_temp.cnt(out, 'yarn_asks', 'select count(*) from public.yarn_asks', 0);   -- schema 143
  out := pg_temp.must_fail(out, 'cheer_send', format('select public.cheer_send(%L, ''x'', ''x'')', d1));   -- schema 72
  out := pg_temp.must_fail(out, 'support_msg', format('select public.support_msg(%L, ''x'', ''x'')', d1));
  out := pg_temp.must_fail(out, 'cheer_daily', 'select public.cheer_daily()');
  out := pg_temp.must_fail(out, 'admin_orders', 'select public.admin_orders(null, 5)');   -- schema 75
  out := pg_temp.must_fail(out, 'admin_order_set', 'select public.admin_order_set(gen_random_uuid(), ''paid'')');
  out := pg_temp.must_fail(out, 'admin_product_upsert', 'select public.admin_product_upsert(''{"name":"x","price":1}''::jsonb)');
  out := pg_temp.must_fail(out, 'shop_stats', 'select public.shop_stats(30)');
  out := pg_temp.must_fail(out, 'admin_pattern_sales', 'select public.admin_pattern_sales(null)');
  out := pg_temp.must_fail(out, 'update shop_products', 'update public.shop_products set price = 1 where true');
  out := pg_temp.must_fail(out, 'insert orders direct', format('insert into public.orders(no, profile_id, items, subtotal, total) values (''X1'', %L, ''[]'', 0, 0)', d1));
  out := pg_temp.must_fail(out, 'admin_yarn_set_gauge', 'select public.admin_yarn_set_gauge(gen_random_uuid(), null, null, true)');   -- schema 68
  out := pg_temp.must_fail(out, 'admin_event_apps', 'select * from public.admin_event_apps(gen_random_uuid())');
  begin v := public.admin_stash_search('a', 0); out := out || ' | ' || case when v is null then 'admin_stash_search hidden' else 'FAIL admin_stash_search visible' end; exception when others then out := out || ' | admin_stash_search blocked'; end;
  out := pg_temp.must_fail(out, 'admin_jigi_tool', 'select public.admin_jigi_tool(''get_item'', ''{}''::jsonb)');
  out := pg_temp.must_fail(out, 'admin_set_author', format('select public.admin_set_author(%L, true)', d1));
  out := pg_temp.must_fail(out, 'admin_yarn_bulk_upsert', 'select public.admin_yarn_bulk_upsert(''{}''::jsonb)');
  out := pg_temp.must_fail(out, 'admin_yarn_delete', 'select public.admin_yarn_delete(array[gen_random_uuid()], ''x'')');   -- schema 83
  out := pg_temp.must_fail(out, 'admin_delete_post', 'select public.admin_delete_post(gen_random_uuid(), ''x'')');
  out := pg_temp.must_fail(out, 'admin_delete_work', 'select public.admin_delete_work(gen_random_uuid(), ''x'')');   -- schema 79
  out := pg_temp.must_fail(out, 'admin_delete_meetup', 'select public.admin_delete_meetup(gen_random_uuid(), ''x'')');
  out := pg_temp.must_fail(out, 'admin_delete_post(notify)', 'select public.admin_delete_post(gen_random_uuid(), ''x'', true)');   -- schema 80
  out := pg_temp.must_fail(out, 'admin_delete_user', format('select public.admin_delete_user(%L, ''x'')', d2));   -- schema 82
  out := pg_temp.must_fail(out, 'mod_notify_delete', format('select public.mod_notify_delete(%L, ''글'', ''x'')', d2));
  out := pg_temp.must_fail(out, 'admin_delete_shop', 'select public.admin_delete_shop(gen_random_uuid(), ''x'', false)');   -- schema 85
  out := pg_temp.must_fail(out, 'admin_set_home_notice', 'select public.admin_set_home_notice(''{"title":"x","body":"x","active":true}''::jsonb)');   -- schema 87
  out := pg_temp.must_fail(out, 'admin_member_stats', 'select public.admin_member_stats()');   -- schema 90
  out := pg_temp.must_fail(out, 'admin_members', 'select public.admin_members(''{}''::jsonb)');
  out := pg_temp.must_fail(out, 'admin_member_edit', 'select public.admin_member_edit(gen_random_uuid(), ''clear_bio'', ''{}''::jsonb, false)');
  out := pg_temp.must_fail(out, 'admin_members_notify', 'select public.admin_members_notify(''{}''::jsonb, ''x'', false)');
  out := pg_temp.must_fail(out, '_admin_member_base(내부용)', 'select count(*) from public._admin_member_base()');
  out := pg_temp.must_fail(out, 'insert news_posts', 'insert into public.news_posts(title, body) values (''x'', ''y'')');   -- schema 91
  out := pg_temp.must_fail(out, 'update news_posts', 'update public.news_posts set title = ''x''');
  out := pg_temp.must_fail(out, 'admin_news_save', 'select public.admin_news_save(''{"title":"x","body":"y"}''::jsonb)');
  out := pg_temp.must_fail(out, 'admin_news_list', 'select count(*) from public.admin_news_list()');
  out := pg_temp.must_fail(out, 'admin_meetup_stats', 'select public.admin_meetup_stats()');   -- schema 92
  out := pg_temp.must_fail(out, 'admin_meetups', 'select public.admin_meetups(''{}''::jsonb)');
  out := pg_temp.must_fail(out, 'admin_meetup_edit', 'select public.admin_meetup_edit(gen_random_uuid(), ''hidden'', ''{}''::jsonb, false)');
  out := pg_temp.must_fail(out, 'admin_meetups_notify', 'select public.admin_meetups_notify(''{}''::jsonb, ''x'', null, false)');
  out := pg_temp.must_fail(out, '_admin_meetup_base(내부용)', 'select count(*) from public._admin_meetup_base()');
  out := pg_temp.must_fail(out, 'push_chat_payload(서버 전용)', 'select public.push_chat_payload(1)');   -- schema 93
  out := pg_temp.must_fail(out, 'chat_push(내부용)', 'select public.chat_push(1)');
  out := pg_temp.must_fail(out, 'read chat_push_log', 'select count(*) from public.chat_push_log');
  out := pg_temp.must_fail(out, 'admin_friend_stats', 'select public.admin_friend_stats()');   -- schema 94
  out := pg_temp.must_fail(out, '_friend_real(내부용)', 'select count(*) from public._friend_real()');
  out := pg_temp.must_fail(out, '_friend_pairs(내부용)', 'select public._friend_pairs()');
  out := pg_temp.must_fail(out, 'admin_talk_list', 'select public.admin_talk_list(''{}''::jsonb)');   -- schema 95
  out := pg_temp.must_fail(out, 'admin_talk_member', format('select public.admin_talk_member(%L)', d2));
  out := pg_temp.must_fail(out, 'admin_member_note_save', format('select public.admin_member_note_save(%L, ''x'', ''{}'')', d2));
  out := pg_temp.must_fail(out, 'admin_talk_send', 'select public.admin_talk_send(gen_random_uuid(), ''x'', null, true)');
  out := pg_temp.must_fail(out, 'admin_talk_remind', format('select public.admin_talk_remind(%L, 3)', d2));
  out := pg_temp.must_fail(out, 'admin_group_send', 'select public.admin_group_send(gen_random_uuid(), ''x'', null, true)');   -- schema 220
  out := pg_temp.must_fail(out, 'admin_group_create', format('select public.admin_group_create(''x'', array[%L]::uuid[])', d2));
  out := pg_temp.must_fail(out, 'admin_group_add', format('select public.admin_group_add(gen_random_uuid(), array[%L]::uuid[])', d2));
  out := pg_temp.must_fail(out, 'admin_group_remove', format('select public.admin_group_remove(gen_random_uuid(), %L)', d2));
  out := pg_temp.must_fail(out, '_admin_group_ok(내부용)', 'select public._admin_group_ok(gen_random_uuid())');
  out := pg_temp.must_fail(out, '_admin_group_pick(내부용)', format('select public._admin_group_pick(null, array[%L]::uuid[])', d2));
  out := pg_temp.must_fail(out, '_admin_group_mix(내부용)', format('select public._admin_group_mix(null, array[%L]::uuid[])', d2));
  out := pg_temp.must_fail(out, 'read member_notes', 'select count(*) from public.member_notes');
  out := pg_temp.must_fail(out, '_admin_talk_base(내부용)', 'select count(*) from public._admin_talk_base()');
  out := pg_temp.must_fail(out, 'read chat_flags', 'select count(*) from public.chat_flags');   -- schema 96
  out := pg_temp.must_fail(out, 'admin_chat_flags', 'select public.admin_chat_flags()');
  out := pg_temp.must_fail(out, 'admin_chat_flag_ctx', 'select public.admin_chat_flag_ctx(1)');
  out := pg_temp.must_fail(out, 'admin_chat_flag_resolve', 'select public.admin_chat_flag_resolve(1, ''ok'')');
  out := pg_temp.must_fail(out, 'admin_chat_room_open', 'select public.admin_chat_room_open(gen_random_uuid(), ''테스트 사유입니다'')');
  out := pg_temp.must_fail(out, 'admin_report_detail', 'select public.admin_report_detail(1)');   -- schema 192
  out := pg_temp.must_fail(out, 'admin_chat_scan_set', 'select public.admin_chat_scan_set(false)');
  out := pg_temp.must_fail(out, 'chat_flag_ai_payload(서버 전용)', 'select public.chat_flag_ai_payload(1)');
  out := pg_temp.must_fail(out, 'chat_flag_ai_apply(서버 전용)', 'select public.chat_flag_ai_apply(1, null)');
  out := pg_temp.must_fail(out, 'own chat_restricted_until', format('update public.profiles set chat_restricted_until = null where id = %L', d1));
  out := pg_temp.must_fail(out, 'admin_tags', 'select public.admin_tags()');   -- schema 97
  out := pg_temp.must_fail(out, 'admin_tag_hide', 'select public.admin_tag_hide(''x'', true)');
  out := pg_temp.must_fail(out, 'insert tag_hidden', 'insert into public.tag_hidden(tag) values (''x'')');
  out := pg_temp.must_fail(out, '_work_tags(내부용)', 'select public._work_tags(gen_random_uuid())');
  out := pg_temp.must_fail(out, 'read yarn_guess_log', 'select 1 from public.yarn_guess_log limit 1');   -- schema 98
  out := pg_temp.must_fail(out, 'insert yarn_guess_log', 'insert into public.yarn_guess_log(norm_name, raw_name, picked, profile_id) values (''x'', ''x'', false, auth.uid())');
  out := pg_temp.must_fail(out, 'admin_report_case_decide', 'select public.admin_report_case_decide(1, true)');   -- schema 124
  out := pg_temp.cnt(out, 'report_cases(read)', 'select count(*) from public.report_cases', 0);
  out := pg_temp.must_fail(out, 'admin_talk_room', 'select public.admin_talk_room(auth.uid())');   -- schema 123
  out := pg_temp.must_fail(out, 'work_set_tech_photos(not mine)', 'select public.work_set_tech_photos(''00000000-0000-0000-0000-000000000000'', ''[]''::jsonb)');   -- schema 121
  out := pg_temp.must_fail(out, 'read yarn_web_lookup', 'select 1 from public.yarn_web_lookup limit 1');   -- schema 99
  out := pg_temp.must_fail(out, 'own nickname_changed_at', 'update public.profiles set nickname_changed_at = null where id = auth.uid()');   -- schema 101
  out := pg_temp.must_fail(out, 'sync_last_seen(내부용)', 'select public.sync_last_seen()');   -- schema 104
  out := pg_temp.must_fail(out, 'room_leave(남의 방)', 'select public.room_leave(gen_random_uuid())');   -- schema 106
  out := pg_temp.must_fail(out, 'own cover_url', format('update public.profiles set cover_url = ''https://x.example/a.jpg'' where id = %L', d1));   -- schema 108
  out := pg_temp.must_fail(out, 'own author_links', format('update public.profiles set author_links = ''[]''::jsonb where id = %L', d1));
  out := pg_temp.must_fail(out, 'set_author_links(작가 아님)', 'select public.set_author_links(''["https://instagram.com/x"]''::jsonb)');
  out := pg_temp.must_fail(out, 'set_author_cover(작가 아님)', 'select public.set_author_cover(null)');
  out := pg_temp.must_fail(out, 'follow non-author', format('insert into public.author_follows(profile_id, author_id) values (%L, %L)', d1, d2));
  out := pg_temp.must_fail(out, 'follow as other', format('insert into public.author_follows(profile_id, author_id) values (%L, %L)', d2, d1));
  out := pg_temp.must_fail(out, 'open_inquiry_room(작가 아님)', format('select public.open_inquiry_room(''author'', %L)', d2));
  out := pg_temp.must_fail(out, 'insert meetup_applications', format('insert into public.meetup_applications(meetup_id, profile_id) values (gen_random_uuid(), %L)', d1));   -- schema 109
  out := pg_temp.must_fail(out, 'meetup_set_terms(남의 모임)', 'select public.meetup_set_terms(gen_random_uuid(), ''x'', ''apply'', null)');
  out := pg_temp.must_fail(out, 'meetup_decide(남의 모임)', format('select public.meetup_decide(gen_random_uuid(), %L, true)', d2));
  -- schema 110: 글 수정·고정·보관은 내 글만
  out := pg_temp.must_fail(out, 'edit_post(없는/남의 글)', $q$select public.edit_post(gen_random_uuid(), 'x', '{}', null)$q$);
  out := pg_temp.must_fail(out, 'edit_work(없는/남의 글)', $q$select public.edit_work(gen_random_uuid(), 'x', null, array['https://api.knitup.co.kr/storage/v1/object/public/posts/a.jpg'])$q$);
  out := pg_temp.must_fail(out, 'post_pin(없는/남의 글)', $q$select public.post_pin(gen_random_uuid(), true)$q$);
  out := pg_temp.must_fail(out, 'post_archive(없는/남의 글)', $q$select public.post_archive(gen_random_uuid(), true)$q$);
  -- schema 111: 모임 수정은 개설자만, 실·바늘 수정은 내 작품만
  out := pg_temp.must_fail(out, 'meetup_edit(없는/남의 모임)', $q$select public.meetup_edit(gen_random_uuid(), 't', 'p', now() + interval '1 day', true)$q$);
  out := pg_temp.must_fail(out, 'edit_work_yarn(없는/남의 글)', $q$select public.edit_work_yarn(gen_random_uuid(), 'x', '{}'::jsonb)$q$);
  out := pg_temp.must_fail(out, 'meetup_applicants(남의 모임)', 'select count(*) from public.meetup_applicants(gen_random_uuid())');
  out := pg_temp.must_fail(out, 'read ddeuchin_claims', 'select 1 from public.ddeuchin_claims limit 1');   -- schema 100
  out := pg_temp.must_fail(out, 'admin_ddeuchin_list', 'select public.admin_ddeuchin_list()');
  out := pg_temp.must_fail(out, 'admin_ddeuchin_decide', 'select public.admin_ddeuchin_decide(1, true)');
  out := pg_temp.must_fail(out, 'admin_ddeuchin_rooms', 'select public.admin_ddeuchin_rooms(1)');
  out := pg_temp.must_fail(out, 'admin_ddeuchin_send', 'select public.admin_ddeuchin_send(1, ''a'', ''b'')');
  out := pg_temp.must_fail(out, 'ddeuchin_ai_apply(내부용)', 'select public.ddeuchin_ai_apply(1, ''pass'', null)');
  out := pg_temp.must_fail(out, '_support_room(내부용)', 'select public._support_room(auth.uid())');
  out := pg_temp.must_fail(out, 'update ddeuchin_event', 'update public.app_config set value = ''{"active":true}'' where key = ''ddeuchin_event'' returning 1');
  out := pg_temp.must_fail(out, 'update app_config direct', 'do $x$ declare n int; begin update public.app_config set value = ''{}''::jsonb where key = ''home_notice''; get diagnostics n = row_count; if n = 0 then raise exception ''no rows''; end if; end $x$');
  out := pg_temp.must_fail(out, 'delete_my_shop(not owner)', format('select public.delete_my_shop((select id from public.shops where owner_id is distinct from %L limit 1))', d1));
  out := pg_temp.must_fail(out, 'open_support_room(other member)', format('select public.open_support_room(%L)', d2));
  out := pg_temp.must_fail(out, 'jigi_on_shop_claim', 'select public.jigi_on_shop_claim()');
  out := pg_temp.must_fail(out, 'friend_request_cleanup', 'select public.friend_request_cleanup()');   -- schema 160
  out := pg_temp.must_fail(out, 'yarn_add_alias', 'select public.yarn_add_alias(gen_random_uuid(), ''x'')');
  out := pg_temp.must_fail(out, 'work_sources (member direct)', 'select count(*) from public.work_sources');   -- schema 157
  out := pg_temp.must_fail(out, 'admin_source_list', 'select public.admin_source_list()');
  out := pg_temp.must_fail(out, 'admin_source_decide', 'select public.admin_source_decide(gen_random_uuid(), ''exclude'')');
  out := pg_temp.must_fail(out, 'admin_source_makers', 'select public.admin_source_makers()');   -- schema 161
  out := pg_temp.must_fail(out, 'admin_source_maker_set', 'select public.admin_source_maker_set(gen_random_uuid(), true)');
  out := pg_temp.must_fail(out, 'work_source_relink', 'select public.work_source_relink()');
  out := pg_temp.must_fail(out, '_src_maker_find', 'select public._src_maker_find(''x'')');
  out := pg_temp.must_fail(out, 'work_maker_aliases (member direct)', 'select count(*) from public.work_maker_aliases');   -- schema 162
  out := pg_temp.must_fail(out, 'admin_maker_alias', 'select public.admin_maker_alias(null, ''xx'')');
  out := pg_temp.must_fail(out, 'admin_source_maker_link', 'select public.admin_source_maker_link(gen_random_uuid(), gen_random_uuid())');
  out := pg_temp.must_fail(out, '_src_norm', 'select public._src_norm(''x'')');
  out := pg_temp.must_fail(out, 'source_ai_pending', 'select public.source_ai_pending(1)');   -- schema 159
  out := pg_temp.must_fail(out, 'source_ai_apply', 'select public.source_ai_apply(gen_random_uuid(), ''{}''::jsonb)');
  out := pg_temp.must_fail(out, 'source_ai_tick', 'select public.source_ai_tick()');
  out := pg_temp.must_fail(out, 'source_author_notify', 'select public.source_author_notify(gen_random_uuid())');   -- schema 168
  out := pg_temp.must_fail(out, 'pin_nudges (member direct)', 'select count(*) from public.pin_nudges');   -- schema 171
  out := pg_temp.must_fail(out, 'pin_nudge_send', 'select public.pin_nudge_send(gen_random_uuid())');
  out := pg_temp.must_fail(out, 'admin_leave_reasons', 'select public.admin_leave_reasons(30)');   -- schema 173
  out := pg_temp.cnt(out, 'ops_schedule (member sees 0)', 'select count(*) from public.ops_schedule', 0);   -- schema 175
  out := pg_temp.must_fail(out, 'ops_schedule insert (member)', 'insert into public.ops_schedule(kind, title) values (''todo'', ''x'')');
  out := pg_temp.must_fail(out, 'schedule_today_text', 'select public.schedule_today_text()');
  out := pg_temp.must_fail(out, 'visit_days (member direct)', 'select count(*) from public.visit_days');   -- schema 177
  out := pg_temp.must_fail(out, '_prog_events', 'select count(*) from public._prog_events()');
  out := pg_temp.must_fail(out, 'admin_progress', 'select public.admin_progress(''{}''::jsonb)');
  out := pg_temp.must_fail(out, 'admin_progress_member', 'select public.admin_progress_member(gen_random_uuid())');
  out := pg_temp.must_fail(out, 'admin_notice_stats', 'select public.admin_notice_stats(21)');
  out := pg_temp.must_fail(out, 'set_pattern_pkg(any)', 'select public.set_pattern_pkg((select id from public.patterns limit 1), null)');
  out := pg_temp.must_fail(out, 'first_intros(member)', 'select count(*) from public.first_intros');   -- schema 182
  out := pg_temp.must_fail(out, 'neighbor_waits(member)', 'select count(*) from public.neighbor_waits');
  out := pg_temp.must_fail(out, 'intro_skip(member)', 'select count(*) from public.intro_skip');
  out := pg_temp.must_fail(out, '_first_intro_pick(member)', 'select * from public._first_intro_pick(gen_random_uuid(), true)');
  out := pg_temp.must_fail(out, 'neighbor_wait_notify(member)', 'select public.neighbor_wait_notify()');
  out := pg_temp.must_fail(out, 'knit_dates(member)', 'select count(*) from public.knit_dates');   -- schema 190
  out := pg_temp.must_fail(out, 'knit_gdates(member)', 'select count(*) from public.knit_gdates');   -- schema 201
  out := pg_temp.must_fail(out, 'knit_gdate_in(member)', 'select count(*) from public.knit_gdate_in');
  out := pg_temp.must_fail(out, 'knit_gdate_tick(member)', 'select public.knit_gdate_tick()');
  out := pg_temp.must_fail(out, 'knit_gdate_now(남의 방)', 'select public.knit_gdate_now(gen_random_uuid())');
  out := pg_temp.must_fail(out, 'knit_gdate_set(남의 방)', 'select public.knit_gdate_set(gen_random_uuid(), now() + interval ''1 hour'')');
  out := pg_temp.must_fail(out, 'knit_gdate_beat(없는 약속)', 'select public.knit_gdate_beat(gen_random_uuid())');
  out := pg_temp.must_fail(out, 'knit_gdates_room(남의 방)', 'select public.knit_gdates_room(gen_random_uuid())');
  out := pg_temp.must_fail(out, 'meet_pay(member)', 'select count(*) from public.meet_pay');   -- schema 209
  out := pg_temp.must_fail(out, 'meet_pay_apps(member)', 'select count(*) from public.meet_pay_apps');
  out := pg_temp.must_fail(out, 'meet_pay_out(member)', 'select public.meet_pay_out()');
  out := pg_temp.must_fail(out, 'meet_pay_decide(member)', 'select public.meet_pay_decide(1, true)');
  out := pg_temp.must_fail(out, 'meet_pay_waiting(member)', 'select public.meet_pay_waiting()');
  out := pg_temp.must_fail(out, 'town_testers(member)', 'select count(*) from public.town_testers');   -- schema 202
  out := pg_temp.must_fail(out, 'report_alerts(member)', 'select 1 from public.report_alerts limit 1');   -- schema 272
  out := pg_temp.must_fail(out, 'report_wait_text(member)', 'select public.report_wait_text()');
  out := pg_temp.must_fail(out, 'town_here(member)', 'select count(*) from public.town_here');   -- schema 203
  out := pg_temp.must_fail(out, 'cafe_surveys(member)', 'select count(*) from public.cafe_surveys');   -- schema 204
  out := pg_temp.must_fail(out, 'cafe_invites(member)', 'select count(*) from public.cafe_invites');   -- schema 205
  out := pg_temp.must_fail(out, '_town_caps(member)', 'select public._town_caps()');
  out := pg_temp.must_fail(out, 'knit_says(member)', 'select count(*) from public.knit_says');   -- schema 200
  out := pg_temp.must_fail(out, 'knit_date_tick(member)', 'select public.knit_date_tick()');
  out := pg_temp.must_fail(out, 'nudge_diary_next(member)', 'select public.nudge_diary_next()');   -- schema 215
  out := pg_temp.must_fail(out, 'nudge_skills(member)', 'select public.nudge_skills()');   -- schema 230
  out := pg_temp.must_fail(out, 'supporter_cohort_enroll(member)', 'select public.supporter_cohort_enroll(1)');   -- schema 216
  out := pg_temp.must_fail(out, 'supporter_cohort_announce(member)', 'select public.supporter_cohort_announce(1)');   -- schema 216
  out := pg_temp.must_fail(out, 'admin_knit_dates(member)', 'select public.admin_knit_dates(30)');   -- schema 195
  out := pg_temp.must_fail(out, '_kd_peer(member)', 'select public._kd_peer(gen_random_uuid(), auth.uid())');
  out := pg_temp.must_fail(out, 'knit_dates_room(남의 방)', 'select public.knit_dates_room(gen_random_uuid())');
  out := pg_temp.must_fail(out, 'knit_date_set(남의 방)', 'select public.knit_date_set(gen_random_uuid(), now() + interval ''1 hour'')');
  out := pg_temp.must_fail(out, 'knit_date_now(남의 방)', 'select public.knit_date_now(gen_random_uuid())');   -- schema 199
  out := pg_temp.must_fail(out, 'knit_date_cancel(없는 약속)', 'select public.knit_date_cancel(gen_random_uuid())');
  out := pg_temp.must_fail(out, 'knit_date_beat(없는 약속)', 'select public.knit_date_beat(gen_random_uuid())');
  out := pg_temp.must_fail(out, 'knit_logs insert direct(member)', 'insert into public.knit_logs(profile_id, title) values (auth.uid(), ''x'')');   -- schema 183
  out := pg_temp.must_fail(out, 'knit_logs update direct(member)', 'update public.knit_logs set title = ''x''');
  out := pg_temp.must_fail(out, '_knit_log_recalc(member)', 'select public._knit_log_recalc(gen_random_uuid())');
  out := pg_temp.must_fail(out, 'knit_log_add other(member)', 'select public.knit_log_add(gen_random_uuid(), gen_random_uuid())');
  out := pg_temp.must_fail(out, 'knit_log_fold other(member)', 'select public.knit_log_fold(gen_random_uuid(), true)');
  out := pg_temp.must_fail(out, 'knit_log_source_set other(member)', 'select public.knit_log_source_set(gen_random_uuid(), null)');   -- schema 186
  out := pg_temp.must_fail(out, 'knit_log_unlink other(member)', 'select public.knit_log_unlink(gen_random_uuid())');   -- schema 260
  out := pg_temp.must_fail(out, 'knit_log_delete other(member)', 'select public.knit_log_delete(gen_random_uuid())');   -- schema 260
  out := pg_temp.must_fail(out, 'xmas_ev select direct(member)', 'select 1 from public.xmas_ev limit 1');   -- schema 223
  out := pg_temp.must_fail(out, 'xmas_ev update direct(member)', 'update public.xmas_ev set stamps = 5');
  out := pg_temp.must_fail(out, 'xmas_ev_log select direct(member)', 'select 1 from public.xmas_ev_log limit 1');
  out := pg_temp.must_fail(out, 'xmas_ev_log insert direct(member)', $q$insert into public.xmas_ev_log(profile_id, k) values (auth.uid(), 'x')$q$);
  out := pg_temp.must_fail(out, 'admin_xmas_ev_list(member)', 'select public.admin_xmas_ev_list(true)');
  out := pg_temp.must_fail(out, 'admin_xmas_ev_stats(member)', 'select public.admin_xmas_ev_stats(current_date, current_date, true)');
  out := pg_temp.must_fail(out, 'admin_xmas_ev_log(member)', 'select * from public.admin_xmas_ev_log(current_date, current_date, true, 10)');
  out := pg_temp.must_fail(out, 'xmas_draw select direct(member)', 'select 1 from public.xmas_draw limit 1');   -- schema 232
  out := pg_temp.must_fail(out, 'xmas_draw_winners select direct(member)', 'select 1 from public.xmas_draw_winners limit 1');
  out := pg_temp.must_fail(out, 'xmas_draw_winners insert direct(member)', $q$insert into public.xmas_draw_winners(kind, profile_id, tier, stamps, ord) values ('real', auth.uid(), 'needle', 5, 1)$q$);
  out := pg_temp.must_fail(out, 'xmas_draw_links select direct(member)', 'select 1 from public.xmas_draw_links limit 1');
  out := pg_temp.must_fail(out, 'xmas_draw_run(member)', $q$select public.xmas_draw_run('real', true)$q$);
  out := pg_temp.must_fail(out, 'xmas_link_send(member)', 'select public.xmas_link_send()');
  out := pg_temp.must_fail(out, 'xmas_draw_push(member)', 'select public.xmas_draw_push()');
  out := pg_temp.must_fail(out, 'xmas_result_notice(member)', 'select public.xmas_result_notice()');
  out := pg_temp.must_fail(out, '_xd_pool(member)', $q$select * from public._xd_pool('real')$q$);
  out := pg_temp.must_fail(out, 'admin_xmas_draw(member)', 'select public.admin_xmas_draw()');
  out := pg_temp.must_fail(out, 'admin_xmas_draw_done(member)', 'select public.admin_xmas_draw_done(auth.uid())');
  out := pg_temp.must_fail(out, 'town_wear_trial select direct(member)', 'select 1 from public.town_wear_trial limit 1');   -- schema 224
  out := pg_temp.must_fail(out, 'town_wear_trial insert direct(member)', $q$insert into public.town_wear_trial(profile_id) values (auth.uid())$q$);
  out := pg_temp.must_fail(out, 'town_wear select direct(member)', 'select 1 from public.town_wear limit 1');   -- schema 229
  out := pg_temp.must_fail(out, 'town_wear insert direct(member)', $q$insert into public.town_wear(work_id, profile_id, status) values (gen_random_uuid(), auth.uid(), 'ok')$q$);
  out := pg_temp.must_fail(out, 'town_wear_pending(member)', 'select public.town_wear_pending(1)');
  out := pg_temp.must_fail(out, 'town_wear_apply(member)', $q$select public.town_wear_apply(gen_random_uuid(), '{}'::jsonb)$q$);
  out := pg_temp.must_fail(out, '_tw_poke(member)', 'select public._tw_poke()');
  out := pg_temp.must_fail(out, 'town_wear_tick(member)', 'select public.town_wear_tick()');
  out := pg_temp.must_fail(out, '_xe_fresh(내부용)', 'select public._xe_fresh(gen_random_uuid())');
  out := pg_temp.must_fail(out, '_xe_bad(내부용)', $q$select public._xe_bad('{}')$q$);
  v := public.supporter_stats(); out := out || ' | ' || case when v is null then 'supporter_stats hidden' else 'FAIL supporter_stats visible' end;
  reset role;
  raise exception 'RESULT(rolled back): %', out;
end $do$;

-- [P4] 비로그인(anon)은 아무것도 못 읽는가 (app_config 만 허용)
do $do$ declare n int; out text := '';
begin
  execute $f$create function pg_temp.cnt(o text, label text, q text, want int) returns text language plpgsql as $b$ declare k int; begin begin execute q into k; return o || ' | ' || case when k = want then label||' ok' else 'FAIL '||label||' got='||k end; exception when others then return o || ' | '||label||' blocked('||sqlstate||')'; end; end $b$$f$;
  execute $f$create function pg_temp.chk(o text, label text, got int, want int) returns text language sql as 'select $1 || '' | '' || case when $3 = $4 then $2||'' ok'' else ''FAIL ''||$2||'' got=''||$3 end'$f$;
  execute $f$create function pg_temp.must_fail(o text, label text, q text) returns text language plpgsql as $b$ begin begin execute q; return o || ' | FAIL '||label||' (allowed)'; exception when others then return o || ' | '||label||' blocked('||sqlstate||')'; end; end $b$$f$;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true); set local role anon;
  out := pg_temp.cnt(out, 'profiles', 'select count(*) from public.profiles', 0);
  out := pg_temp.cnt(out, 'posts', 'select count(*) from public.posts', 0);
  out := pg_temp.cnt(out, 'works', 'select count(*) from public.works', 0);
  out := pg_temp.cnt(out, 'messages', 'select count(*) from public.messages', 0);
  out := pg_temp.cnt(out, 'meetups', 'select count(*) from public.meetups', 0);
  out := pg_temp.cnt(out, 'shops', 'select count(*) from public.shops', 0);
  out := pg_temp.cnt(out, 'techniques', 'select count(*) from public.techniques', 0);
  out := pg_temp.cnt(out, 'yarn_catalog', 'select count(*) from public.yarn_catalog', 0);
  out := pg_temp.cnt(out, 'app_config>0', 'select least(count(*),1) from public.app_config', 1);
  out := pg_temp.cnt(out, 'yarn_suggest(anon)', 'select count(*) from public.yarn_suggest(''낙양'')', 0);
  out := pg_temp.cnt(out, 'yarn_brands(anon)', 'select count(*) from public.yarn_brands()', 0);   -- schema 119
  out := pg_temp.cnt(out, 'yarn_gauge_search(anon)', 'select jsonb_array_length(public.yarn_gauge_search(''낙양'', ''crochet''))', 0);   -- schema 69
  out := pg_temp.cnt(out, 'studio_yarn_search(anon)', 'select jsonb_array_length(public.studio_yarn_search(''낙양'', ''crochet''))', 8);   -- schema 73: Studio 전용 이름·게이지 8건은 anon 허용
  out := pg_temp.cnt(out, 'studio_inbox(anon)', 'select count(*) from public.studio_inbox', 0);   -- schema 74
  out := pg_temp.cnt(out, 'studio_submit bad code(anon)', 'select case when public.studio_submit(''000000'', ''x'', ''{}''::jsonb, ''{"app":"knitup-pattern-package","charts":[{}]}''::jsonb) then 1 else 0 end', 0);   -- schema 74
  out := pg_temp.cnt(out, 'studio_inbox_take(anon)', 'select case when public.studio_inbox_take() is null then 0 else 1 end', 0);   -- schema 74
  out := pg_temp.cnt(out, 'pattern_gauge_ctx(anon)', 'select case when public.pattern_gauge_ctx((select id from public.patterns limit 1)) is null then 0 else 1 end', 0);
  out := pg_temp.cnt(out, 'my_patterns_in_progress(anon)', 'select jsonb_array_length(public.my_patterns_in_progress())', 0);   -- schema 71
  out := pg_temp.cnt(out, 'my_pattern_stats(anon)', 'select case when public.my_pattern_stats() = ''{}''::jsonb then 0 else 1 end', 0);
  out := pg_temp.cnt(out, 'yarn_spec(anon)', 'select case when public.yarn_spec(gen_random_uuid()) is null then 0 else 1 end', 0);   -- schema 68
  out := pg_temp.cnt(out, 'shop_products', 'select count(*) from public.shop_products', 0);   -- schema 75
  out := pg_temp.cnt(out, 'orders', 'select count(*) from public.orders', 0);
  out := pg_temp.cnt(out, 'purchase_pattern(anon)', 'select case when public.purchase_pattern(gen_random_uuid()) is null then 0 else 1 end', 0);
  out := pg_temp.cnt(out, 'account_deletions(anon)', 'select count(*) from public.account_deletions', 0);   -- schema 77
  out := pg_temp.cnt(out, 'request_account_deletion(anon)', 'select case when public.request_account_deletion() is null then 0 else 1 end', 0);
  out := pg_temp.cnt(out, 'partner_invites(anon)', 'select count(*) from public.partner_invites', 0);   -- schema 128
  out := pg_temp.cnt(out, 'admin_partner_list(anon)', 'select jsonb_array_length(public.admin_partner_list())', 0);
  out := pg_temp.cnt(out, 'partner_invite_hits(anon)', 'select count(*) from public.partner_invite_hits', 0);   -- schema 132
  out := pg_temp.cnt(out, 'admin_work_queue(anon)', 'select jsonb_array_length(public.admin_work_queue(''pending'')->''items'')', 0);   -- schema 133
  out := pg_temp.cnt(out, 'works not approved(anon)', 'select count(*) from public.works where review_status <> ''approved''', 0);
  out := pg_temp.cnt(out, 'admin_home_notices_toggle(anon)', 'select jsonb_array_length(public.admin_home_notices_toggle(''x'', false))', 0);   -- schema 134
  out := pg_temp.cnt(out, 'admin_auto_jobs(anon)', 'select jsonb_array_length(public.admin_auto_jobs())', 0);   -- schema 136
  out := pg_temp.cnt(out, 'shop_post_comments(anon)', 'select count(*) from public.shop_post_comments', 0);   -- schema 138
  out := pg_temp.cnt(out, 'shop_post_likes(anon)', 'select count(*) from public.shop_post_likes', 0);
  out := pg_temp.must_fail(out, 'friend_recs(anon)', 'select count(*) from public.friend_recs');   -- schema 142
  out := pg_temp.must_fail(out, '_friend_rec_make', 'select public._friend_rec_make(gen_random_uuid(), current_date)');
  out := pg_temp.must_fail(out, '_friend_rec_score', 'select public._friend_rec_score(gen_random_uuid(), gen_random_uuid())');
  out := pg_temp.must_fail(out, 'friend_rec_today(anon)', 'select public.friend_rec_today()');
  out := pg_temp.must_fail(out, 'friend_want_set(anon)', 'select public.friend_want_set(array[''near''], null)');   -- schema 144
  out := pg_temp.must_fail(out, 'work_sources(anon)', 'select count(*) from public.work_sources');   -- schema 157
  out := pg_temp.must_fail(out, 'work_source_search(anon)', 'select public.work_source_search(''pattern'', ''x'')');
  out := pg_temp.must_fail(out, 'work_source_add(anon)', 'select public.work_source_add(''pattern'', ''a'', ''bb'')');
  out := pg_temp.must_fail(out, 'work_source_suggest(anon)', 'select public.work_source_suggest(''xx'')');   -- schema 163
  out := pg_temp.must_fail(out, 'feed_near_ids(anon)', 'select public.feed_near_ids()');   -- schema 164
  out := pg_temp.must_fail(out, 'nearby_profiles_v2(anon)', 'select public.nearby_profiles_v2(37.5, 127.0)');   -- schema 180
  out := pg_temp.must_fail(out, 'search_posts(anon)', 'select public.search_posts(''xx'')');   -- schema 165
  out := pg_temp.must_fail(out, 'search_members(anon)', 'select public.search_members(''xx'')');
  out := pg_temp.must_fail(out, 'work_source_maker(anon)', 'select public.work_source_maker(''pattern'', ''xx'')');   -- schema 166
  out := pg_temp.must_fail(out, 'meetup_people(anon)', 'select public.meetup_people(array[gen_random_uuid()])');   -- schema 167
  out := pg_temp.must_fail(out, '_src_photo(anon)', 'select public._src_photo(gen_random_uuid())');
  out := pg_temp.must_fail(out, 'source_ai_pending(anon)', 'select public.source_ai_pending(1)');   -- schema 159
  out := pg_temp.must_fail(out, 'source_ai_apply(anon)', 'select public.source_ai_apply(gen_random_uuid(), ''{}''::jsonb)');
  out := pg_temp.must_fail(out, 'request_account_deletion_v2(anon)', 'select public.request_account_deletion_v2(''other'', ''x'')');   -- schema 173
  out := pg_temp.must_fail(out, 'ops_schedule(anon)', 'select count(*) from public.ops_schedule');   -- schema 175
  out := pg_temp.must_fail(out, 'admin_progress(anon)', 'select public.admin_progress(''{}''::jsonb)');   -- schema 177
  out := pg_temp.must_fail(out, 'friend_rec_refresh(anon)', 'select public.friend_rec_refresh()');
  out := pg_temp.must_fail(out, 'admin_friend_wants(anon)', 'select public.admin_friend_wants()');
  out := pg_temp.must_fail(out, 'friend_rec_weekly(anon)', 'select public.friend_rec_weekly()');   -- schema 145
  out := pg_temp.must_fail(out, 'start_works(anon)', 'select public.start_works()');   -- schema 146
  out := pg_temp.must_fail(out, 'admin_work_feature(anon)', 'select public.admin_work_feature(gen_random_uuid(), false)');
  out := pg_temp.must_fail(out, 'posts.video (anon insert)', 'insert into public.posts(author_id, body, video) values (gen_random_uuid(), ''x'', ''{}''::jsonb)');   -- schema 150
  out := pg_temp.must_fail(out, 'storage_trash(anon)', 'select count(*) from public.storage_trash');   -- schema 151
  out := pg_temp.must_fail(out, 'storage_trash_due(anon)', 'select count(*) from public.storage_trash_due(10)');
  out := pg_temp.must_fail(out, 'post_video_set(anon)', 'select public.post_video_set(gen_random_uuid(), null)');
  out := pg_temp.must_fail(out, 'video_uploads(anon)', 'select count(*) from public.video_uploads');   -- schema 152
  out := pg_temp.must_fail(out, 'video_uploads_orphans(anon)', 'select public.video_uploads_orphans()');
  out := pg_temp.must_fail(out, 'meetup_nearby_notify(anon)', 'select public.meetup_nearby_notify()');   -- schema 153
  out := pg_temp.must_fail(out, 'lab_patterns(anon)', 'select count(*) from public.lab_patterns');   -- schema 170
  out := pg_temp.must_fail(out, 'lab_keys(anon)', 'select count(*) from public.lab_keys');
  out := pg_temp.must_fail(out, 'lab_key_new(anon)', 'select public.lab_key_new()');
  out := pg_temp.must_fail(out, 'lab_key_info(anon)', 'select public.lab_key_info()');
  out := pg_temp.must_fail(out, '_lab_key_ok(anon)', 'select public._lab_key_ok(repeat(''a'', 50))');
  out := pg_temp.must_fail(out, 'lab_pattern_put(anon, 틀린 열쇠)', 'select public.lab_pattern_put(repeat(''a'', 50), ''x'', ''x'', null, ''{}''::jsonb)');
  out := pg_temp.must_fail(out, 'lab_pattern_drop(anon, 틀린 열쇠)', 'select public.lab_pattern_drop(repeat(''a'', 50), ''x'')');
  out := pg_temp.must_fail(out, 'lab_docs(anon)', 'select count(*) from public.lab_docs');   -- schema 188
  out := pg_temp.must_fail(out, 'lab_doc_put(anon, 틀린 열쇠)', 'select public.lab_doc_put(repeat(''a'', 50), ''x'', ''x'', now(), 1, ''{}'')');
  out := pg_temp.must_fail(out, 'lab_doc_list(anon, 틀린 열쇠)', 'select public.lab_doc_list(repeat(''a'', 50))');
  out := pg_temp.must_fail(out, 'lab_doc_get(anon, 틀린 열쇠)', 'select public.lab_doc_get(repeat(''a'', 50), ''x'')');
  out := pg_temp.must_fail(out, 'friend_request_remind_100(anon)', 'select public.friend_request_remind_100()');   -- schema 172
  out := pg_temp.must_fail(out, 'supporter_apply_add(anon)', 'select public.supporter_apply_add(null, ''x'')');   -- schema 179
  out := pg_temp.must_fail(out, 'admin_supporter_applies(anon)', 'select public.admin_supporter_applies()');
  out := pg_temp.must_fail(out, '_src_tidy(anon)', 'select public._src_tidy(''pattern'', '''', ''x'')');   -- schema 181
  out := pg_temp.must_fail(out, '_src_known_maker(anon)', 'select public._src_known_maker(''x'')');
  out := pg_temp.must_fail(out, 'source_auto_ok(anon)', 'select public.source_auto_ok()');   -- schema 184
  out := pg_temp.must_fail(out, 'select supporter_applies(anon)', 'select count(*) from public.supporter_applies');
  out := pg_temp.must_fail(out, 'first_intros(anon)', 'select count(*) from public.first_intros');   -- schema 182
  out := pg_temp.must_fail(out, 'neighbor_waits(anon)', 'select count(*) from public.neighbor_waits');
  out := pg_temp.must_fail(out, 'intro_skip(anon)', 'select count(*) from public.intro_skip');
  out := pg_temp.must_fail(out, 'first_intro(anon)', 'select public.first_intro()');
  out := pg_temp.must_fail(out, 'first_intro_wait(anon)', 'select public.first_intro_wait()');
  out := pg_temp.must_fail(out, 'first_intro_from(anon)', 'select public.first_intro_from(gen_random_uuid())');
  out := pg_temp.must_fail(out, '_first_intro_pick(anon)', 'select * from public._first_intro_pick(gen_random_uuid(), true)');
  out := pg_temp.must_fail(out, 'neighbor_wait_notify(anon)', 'select public.neighbor_wait_notify()');
  out := pg_temp.must_fail(out, 'knit_dates(anon)', 'select count(*) from public.knit_dates');   -- schema 190
  out := pg_temp.must_fail(out, 'knit_dates_room(anon)', 'select public.knit_dates_room(gen_random_uuid())');
  out := pg_temp.must_fail(out, 'knit_date_set(anon)', 'select public.knit_date_set(gen_random_uuid(), now() + interval ''1 hour'')');
  out := pg_temp.must_fail(out, 'knit_date_now(anon)', 'select public.knit_date_now(gen_random_uuid())');   -- schema 199
  out := pg_temp.must_fail(out, 'knit_date_cancel(anon)', 'select public.knit_date_cancel(gen_random_uuid())');
  out := pg_temp.must_fail(out, 'knit_date_beat(anon)', 'select public.knit_date_beat(gen_random_uuid())');
  out := pg_temp.must_fail(out, 'knit_date_leave(anon)', 'select public.knit_date_leave(gen_random_uuid())');
  out := pg_temp.must_fail(out, 'knit_gdates(anon)', 'select count(*) from public.knit_gdates');   -- schema 201
  out := pg_temp.must_fail(out, 'knit_gdate_now(anon)', 'select public.knit_gdate_now(gen_random_uuid())');
  out := pg_temp.must_fail(out, 'knit_gdate_beat(anon)', 'select public.knit_gdate_beat(gen_random_uuid())');
  out := pg_temp.must_fail(out, 'knit_gdates_room(anon)', 'select public.knit_gdates_room(gen_random_uuid())');
  out := pg_temp.must_fail(out, 'knit_gdates_mine(anon)', 'select public.knit_gdates_mine()');
  out := pg_temp.must_fail(out, 'knit_gdate_tick(anon)', 'select public.knit_gdate_tick()');
  out := pg_temp.must_fail(out, 'town_testers(anon)', 'select count(*) from public.town_testers');   -- schema 202
  out := pg_temp.must_fail(out, 'town_gate(anon)', 'select public.town_gate()');
  out := pg_temp.must_fail(out, 'town_here(anon)', 'select count(*) from public.town_here');   -- schema 203
  out := pg_temp.must_fail(out, 'cafe_surveys(anon)', 'select count(*) from public.cafe_surveys');   -- schema 204
  out := pg_temp.must_fail(out, 'cafe_invites(anon)', 'select count(*) from public.cafe_invites');   -- schema 205
  out := pg_temp.must_fail(out, 'town_enter(anon)', 'select public.town_enter(''santa'')');
  out := pg_temp.must_fail(out, 'town_rooms(anon)', 'select public.town_rooms(''santa'')');
  out := pg_temp.must_fail(out, 'town_move(anon)', 'select public.town_move(''santa'', 1)');
  out := pg_temp.must_fail(out, 'town_seat(anon)', 'select public.town_seat(''santa:cafe:1'')');   -- schema 221
  out := pg_temp.must_fail(out, 'town_runways(anon)', 'select count(*) from public.town_runways');   -- schema 214
  out := pg_temp.must_fail(out, 'town_runway_add(anon)', 'select public.town_runway_add(''gala'')');
  out := pg_temp.must_fail(out, 'knit_says(anon)', 'select count(*) from public.knit_says');   -- schema 200
  out := pg_temp.must_fail(out, 'knit_date_tick(anon)', 'select public.knit_date_tick()');
  out := pg_temp.must_fail(out, 'nudge_diary_next(anon)', 'select public.nudge_diary_next()');   -- schema 215
  out := pg_temp.must_fail(out, 'nudge_skills(anon)', 'select public.nudge_skills()');   -- schema 230
  out := pg_temp.must_fail(out, 'supporter_cohort_announce(anon)', 'select public.supporter_cohort_announce(1)');   -- schema 216
  out := pg_temp.must_fail(out, 'knit_dates_mine(anon)', 'select public.knit_dates_mine()');   -- schema 195
  out := pg_temp.must_fail(out, 'knit_date_say(anon)', $q$select public.knit_date_say(gen_random_uuid(), 'x')$q$);   -- schema 198
  out := pg_temp.must_fail(out, 'admin_knit_dates(anon)', 'select public.admin_knit_dates(30)');
  out := pg_temp.must_fail(out, '_kd_cam_ok(anon)', 'select public._kd_cam_ok(''town-cam:date:x'')');   -- schema 193
  out := pg_temp.must_fail(out, 'knit_logs(anon)', 'select count(*) from public.knit_logs');   -- schema 183
  out := pg_temp.must_fail(out, 'knit_log_start(anon)', 'select public.knit_log_start(''x'')');
  out := pg_temp.must_fail(out, 'knit_log_add(anon)', 'select public.knit_log_add(gen_random_uuid(), gen_random_uuid())');
  out := pg_temp.must_fail(out, 'knit_log_remove(anon)', 'select public.knit_log_remove(gen_random_uuid())');
  out := pg_temp.must_fail(out, 'knit_log_fold(anon)', 'select public.knit_log_fold(gen_random_uuid(), true)');
  out := pg_temp.must_fail(out, 'knit_log_finish(anon)', 'select public.knit_log_finish(gen_random_uuid(), gen_random_uuid())');
  out := pg_temp.must_fail(out, '_knit_log_recalc(anon)', 'select public._knit_log_recalc(gen_random_uuid())');
  out := pg_temp.must_fail(out, 'knit_log_source_set(anon)', 'select public.knit_log_source_set(gen_random_uuid(), null)');   -- schema 186
  out := pg_temp.must_fail(out, 'knit_log_srcs(anon)', 'select public.knit_log_srcs()');
  out := pg_temp.must_fail(out, 'knit_log_unlink(anon)', 'select public.knit_log_unlink(gen_random_uuid())');   -- schema 260
  out := pg_temp.must_fail(out, 'knit_log_delete(anon)', 'select public.knit_log_delete(gen_random_uuid())');   -- schema 260
  out := pg_temp.must_fail(out, 'admin_report_detail(anon)', 'select public.admin_report_detail(1)');   -- schema 192
  out := pg_temp.must_fail(out, 'test_wall(anon)', 'select public.test_wall(gen_random_uuid(), gen_random_uuid())');   -- schema 191
  out := pg_temp.must_fail(out, 'jigi_near_meets(anon)', 'select public.jigi_near_meets(gen_random_uuid())');   -- schema 208
  out := pg_temp.must_fail(out, 'meet_pay(anon)', 'select count(*) from public.meet_pay');   -- schema 209
  out := pg_temp.must_fail(out, 'meetup_pay_info(anon)', 'select public.meetup_pay_info(gen_random_uuid())');
  out := pg_temp.must_fail(out, 'meet_pay_decide(anon)', 'select public.meet_pay_decide(1, true)');
  out := pg_temp.must_fail(out, 'radar_ingest(anon)', 'select public.radar_ingest(current_date, ''{}''::jsonb, ''[]''::jsonb)');   -- schema 210
  out := pg_temp.must_fail(out, 'radar_image_done(anon)', 'select public.radar_image_done(''x'', ''x'', ''x'')');   -- schema 210
  out := pg_temp.must_fail(out, 'notice_hamtteu_on(anon)', 'select public.notice_hamtteu_on()');   -- schema 211
  out := pg_temp.must_fail(out, 'radar_items(anon select)', 'select 1 from public.radar_items limit 1');   -- schema 210
  out := pg_temp.must_fail(out, 'radar_sources(anon select)', 'select 1 from public.radar_sources limit 1');   -- schema 210
  out := pg_temp.must_fail(out, 'room_invite(anon)', $q$select public.room_invite(gen_random_uuid(), array[gen_random_uuid()])$q$);   -- schema 217
  out := pg_temp.must_fail(out, 'admin_group_create(anon)', $q$select public.admin_group_create('x', array[gen_random_uuid()])$q$);   -- schema 220
  out := pg_temp.must_fail(out, 'admin_group_send(anon)', $q$select public.admin_group_send(gen_random_uuid(), 'x', null, false)$q$);
  out := pg_temp.must_fail(out, 'admin_invites(anon select)', 'select 1 from public.admin_invites limit 1');   -- schema 218
  out := pg_temp.must_fail(out, 'admin_pw_proofs(anon select)', 'select 1 from public.admin_pw_proofs limit 1');   -- schema 218
  out := pg_temp.must_fail(out, 'admin_pw_mark(anon)', 'select public.admin_pw_mark()');   -- schema 218
  out := pg_temp.must_fail(out, 'admin_claim_invite(anon)', 'select public.admin_claim_invite()');   -- schema 218
  out := pg_temp.must_fail(out, 'xmas_wishes(anon select)', 'select 1 from public.xmas_wishes limit 1');   -- schema 222
  out := pg_temp.must_fail(out, 'xmas_wish_list(anon)', 'select public.xmas_wish_list()');
  out := pg_temp.must_fail(out, 'xmas_wish_put(anon)', $q$select public.xmas_wish_put('x')$q$);
  out := pg_temp.must_fail(out, 'xmas_wish_like(anon)', 'select public.xmas_wish_like(1, true)');
  out := pg_temp.must_fail(out, 'xmas_wish_report(anon)', 'select public.xmas_wish_report(1)');
  out := pg_temp.must_fail(out, 'xmas_ev(anon select)', 'select 1 from public.xmas_ev limit 1');   -- schema 223
  out := pg_temp.must_fail(out, 'xmas_ev_log(anon select)', 'select 1 from public.xmas_ev_log limit 1');
  out := pg_temp.must_fail(out, 'xmas_ev_get(anon)', 'select public.xmas_ev_get()');
  out := pg_temp.must_fail(out, 'xmas_draw_get(anon)', 'select public.xmas_draw_get()');   -- schema 232
  out := pg_temp.must_fail(out, 'xmas_draw_winners(anon select)', 'select 1 from public.xmas_draw_winners limit 1');
  out := pg_temp.must_fail(out, 'town_wear_trial(anon)', 'select public.town_wear_trial()');   -- schema 224
  out := pg_temp.must_fail(out, 'town_seat_peek(anon)', $q$select public.town_seat_peek('santa:cafe:1')$q$);   -- schema 225
  out := pg_temp.must_fail(out, 'town_who(anon)', $q$select public.town_who()$q$);   -- schema 231
  out := pg_temp.must_fail(out, 'town_seat_invites(anon select)', 'select 1 from public.town_seat_invites limit 1');   -- schema 227
  out := pg_temp.must_fail(out, 'town_seat_invite(anon)', $q$select public.town_seat_invite('santa:city:tent0', 'x', array[]::uuid[])$q$);
  out := pg_temp.must_fail(out, 'town_seat_invited(anon)', 'select public.town_seat_invited()');
  out := pg_temp.must_fail(out, 'town_seat_inv_state(anon)', 'select public.town_seat_inv_state(gen_random_uuid())');
  out := pg_temp.must_fail(out, 'town_friends_here(anon)', 'select public.town_friends_here()');   -- schema 234
  out := pg_temp.must_fail(out, 'town_seat_inv_come(anon)', 'select public.town_seat_inv_come(gen_random_uuid())');
  out := pg_temp.must_fail(out, 'town_seat_coming(anon)', 'select public.town_seat_coming()');
  out := pg_temp.must_fail(out, 'xmas_ev_put(anon)', $q$select public.xmas_ev_put('{}', 1)$q$);
  out := pg_temp.must_fail(out, 'xmas_ev_log_put(anon)', $q$select public.xmas_ev_log_put('[]')$q$);
  out := pg_temp.must_fail(out, 'admin_xmas_ev_list(anon)', 'select public.admin_xmas_ev_list(true)');
  out := pg_temp.must_fail(out, 'xmas_friend_made(anon select)', 'select 1 from public.xmas_friend_made limit 1');   -- schema 228
  out := pg_temp.must_fail(out, 'xmas_friend_days(anon)', 'select public.xmas_friend_days()');
  out := pg_temp.must_fail(out, 'town_wear(anon select)', 'select 1 from public.town_wear limit 1');   -- schema 229
  out := pg_temp.must_fail(out, 'town_wear_mine(anon)', 'select public.town_wear_mine()');
  out := pg_temp.must_fail(out, 'town_wear_of(anon)', 'select public.town_wear_of(array[gen_random_uuid()])');
  out := pg_temp.must_fail(out, 'work_auto_picks(anon select)', 'select 1 from public.work_auto_picks limit 1');   -- schema 235
  out := pg_temp.must_fail(out, 'work_auto_runs(anon select)', 'select 1 from public.work_auto_runs limit 1');
  out := pg_temp.must_fail(out, '_work_review_do(anon)', $q$select public._work_review_do(gen_random_uuid(), 'approve', null, null, 'auto')$q$);
  out := pg_temp.must_fail(out, 'work_auto_apply(anon)', $q$select public.work_auto_apply(gen_random_uuid(), 'approve')$q$);
  out := pg_temp.must_fail(out, 'work_auto_pending(anon)', 'select public.work_auto_pending(3, true, 0)');
  out := pg_temp.must_fail(out, 'work_auto_start(anon)', 'select public.work_auto_start()');
  out := pg_temp.must_fail(out, 'work_auto_tick(anon)', 'select public.work_auto_tick()');
  out := pg_temp.must_fail(out, 'app_errors select(anon)', 'select 1 from public.app_errors limit 1');
  out := pg_temp.must_fail(out, 'admin_app_errors(anon)', 'select public.admin_app_errors(7)');
  out := pg_temp.must_fail(out, 'app_errors_clean(anon)', 'select public.app_errors_clean()');
  out := pg_temp.must_fail(out, 'app_err_put(anon)', $q$select public.app_err_put('[]'::jsonb)$q$);
  out := pg_temp.must_fail(out, 'world_yarns select(anon)', 'select 1 from public.world_yarns limit 1');
  out := pg_temp.must_fail(out, 'world_yarn_colors select(anon)', 'select 1 from public.world_yarn_colors limit 1');
  out := pg_temp.must_fail(out, 'admin_world_overview(anon)', 'select public.admin_world_overview()');
  out := pg_temp.must_fail(out, 'admin_world_market(anon)', $q$select public.admin_world_market('TW')$q$);
  out := pg_temp.must_fail(out, 'admin_world_match(anon)', $q$select public.admin_world_match('x')$q$);
  out := pg_temp.must_fail(out, 'world_yarn_put(anon, 틀린 열쇠)', $q$select public.world_yarn_put('x','yarns','[]'::jsonb)$q$);
  out := pg_temp.must_fail(out, 'yarn_fill_log select(anon)', 'select 1 from public.yarn_fill_log limit 1');
  out := pg_temp.must_fail(out, 'yarn_fill_list(anon, 틀린 열쇠)', $q$select public.yarn_fill_list('x')$q$);
  out := pg_temp.must_fail(out, 'yarn_fill_put(anon, 틀린 열쇠)', $q$select public.yarn_fill_put('x','[]'::jsonb)$q$);
  out := pg_temp.must_fail(out, 'srv_errors select(anon)', 'select 1 from public.srv_errors limit 1');
  out := pg_temp.must_fail(out, 'report_alerts(anon)', 'select 1 from public.report_alerts limit 1');   -- schema 272
  out := pg_temp.must_fail(out, 'report_wait_text(anon)', 'select public.report_wait_text()');
  out := pg_temp.must_fail(out, 'srv_err_state select(anon)', 'select 1 from public.srv_err_state limit 1');
  out := pg_temp.must_fail(out, 'srv_err_put(anon)', $q$select public.srv_err_put('http','x','x',1)$q$);
  out := pg_temp.must_fail(out, 'srv_err_collect(anon)', 'select public.srv_err_collect()');
  out := pg_temp.must_fail(out, 'admin_srv_errors(anon)', 'select public.admin_srv_errors(7)');
  out := pg_temp.must_fail(out, 'err_brief_text(anon)', 'select public.err_brief_text()');
  out := pg_temp.must_fail(out, '_push_badge(anon)', $q$select public._push_badge('00000000-0000-0000-0000-000000000000'::uuid)$q$);
  out := pg_temp.must_fail(out, 'push_badge_payload(anon)', $q$select public.push_badge_payload('00000000-0000-0000-0000-000000000000'::uuid)$q$);
  out := pg_temp.must_fail(out, 'my_badge(anon)', 'select public.my_badge()');
  out := pg_temp.must_fail(out, 'xmas_ev_grant select(anon)', 'select 1 from public.xmas_ev_grant limit 1');
  out := pg_temp.must_fail(out, 'xmas_grant_sweep(anon)', 'select public.xmas_grant_sweep()');
  out := pg_temp.must_fail(out, '_xe_grant_sync(anon)', $q$select public._xe_grant_sync('00000000-0000-0000-0000-000000000000')$q$);
  out := pg_temp.must_fail(out, 'tg_room_links select(anon)', 'select 1 from public.tg_room_links limit 1');
  out := pg_temp.must_fail(out, 'tg_room_out select(anon)', 'select 1 from public.tg_room_out limit 1');
  out := pg_temp.must_fail(out, 'ops_draft_tidy(anon)', 'select public.ops_draft_tidy()');
  out := pg_temp.must_fail(out, 'admin_mcp_keys select(anon)', $q$select 1 from public.admin_mcp_keys limit 1$q$);
  out := pg_temp.must_fail(out, 'mcp_support_messages select(anon)', $q$select 1 from public.mcp_support_messages limit 1$q$);
  out := pg_temp.must_fail(out, 'admin_mcp_key_new(anon)', $q$select public.admin_mcp_key_new(null)$q$);
  out := pg_temp.must_fail(out, 'admin_notice_save(anon)', $q$select public.admin_notice_save('{}')$q$);
  out := pg_temp.must_fail(out, 'admin_notice_delete(anon)', $q$select public.admin_notice_delete('x')$q$);
  out := pg_temp.must_fail(out, 'admin_table_save(anon)', $q$select public.admin_table_save('ops_schedule','insert',null,'{}')$q$);
  out := pg_temp.must_fail(out, 'notice_due(anon)', $q$select public.notice_due()$q$);
  out := pg_temp.must_fail(out, 'mcp_action_src(anon)', $q$select public.mcp_action_src('admin_stats')$q$);
  out := pg_temp.must_fail(out, 'admin_room_delete(anon)', $q$select public.admin_room_delete(null)$q$);
  out := pg_temp.must_fail(out, 'mcp_sql_run(anon)', $q$select public.mcp_sql_run($s$select 1$s$)$q$);
  out := pg_temp.must_fail(out, 'mcp_do(anon)', $q$select public.mcp_do($s$a$s$,$s$b$s$)$q$);
  out := pg_temp.must_fail(out, '_mcp_run(anon)', $q$select public._mcp_run(null,null,null)$q$);
  out := pg_temp.must_fail(out, 'hidden_author_ids(anon)', 'select app_private.hidden_author_ids()');   -- schema 261
  out := pg_temp.must_fail(out, 'push_queue_drain(anon)', 'select public.push_queue_drain()');   -- schema 263
  out := pg_temp.must_fail(out, '_push_post(anon)', 'select public._push_post(gen_random_uuid())');
  out := pg_temp.must_fail(out, 'push_queue select(anon)', 'select 1 from public.push_queue limit 1');
  out := pg_temp.must_fail(out, 'friend_rec_queue select(anon)', 'select 1 from public.friend_rec_queue limit 1');
  out := pg_temp.must_fail(out, 'was_room_member(anon)', $q$select public.was_room_member('00000000-0000-0000-0000-000000000000'::uuid)$q$);   -- schema 265
  out := pg_temp.must_fail(out, 'block_user(anon)', 'select public.block_user(gen_random_uuid())');   -- schema 268
  out := pg_temp.must_fail(out, 'work_day_marks(anon)', 'select 1 from public.work_day_marks');   -- schema 269
  out := pg_temp.must_fail(out, '_is_support_dm(anon)', 'select public._is_support_dm(gen_random_uuid())');
  out := pg_temp.must_fail(out, '_dm_blocked(anon)', 'select public._dm_blocked(gen_random_uuid(), gen_random_uuid())');
  out := pg_temp.must_fail(out, '_meet_over(anon)', 'select public._meet_over(gen_random_uuid())');
  out := pg_temp.must_fail(out, '_dm_closed(anon)', 'select public._dm_closed(gen_random_uuid())');   -- schema 266
  out := pg_temp.must_fail(out, '_first_color_photo(anon)', $q$select public._first_color_photo('[]'::jsonb)$q$);
  out := pg_temp.must_fail(out, '_use_ok(anon)', $q$select public._use_ok(null,'x',1,60)$q$);   -- schema 267
  out := pg_temp.must_fail(out, 'review_push select(anon)', 'select 1 from public.review_push limit 1');   -- schema 273
  out := pg_temp.must_fail(out, 'review_push_send(anon)', 'select public.review_push_send()');
  out := pg_temp.must_fail(out, 'my_profile(anon)', 'select * from public.my_profile()');   -- schema 271
  out := pg_temp.must_fail(out, 'admin_profile(anon)', 'select * from public.admin_profile(null)');
  out := pg_temp.must_fail(out, 'cam_put(anon)', $q$select public.cam_put('xxxxxxxx',null,true)$q$);
  out := pg_temp.must_fail(out, 'cam_can(anon)', 'select public.cam_can(null,null)');
  out := pg_temp.must_fail(out, 'cam_sessions select(anon)', 'select 1 from public.cam_sessions limit 1');
  reset role;
  raise exception 'RESULT(rolled back): %', out;
end $do$;
