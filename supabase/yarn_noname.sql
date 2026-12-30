-- schema 258 (2026-12-30 대표 확정 시안 yarn_noname_v1): 이름 모르는 실
-- 볼밴드 없이 실만 찍은 실함도 인증에서 고를 수 있게 — 앱은 이름 자리에 '이름 모르는 실'을 넣어 보낸다.
-- ① 그 이름은 실 기록·사전 후보로 남기지 않음 ② 콘솔 '정리할 것'에 이름도 규격도 없는 줄은 넣지 않음 ③ 뜨친 추천의 '같은 실' 이유에서 뺌
do $d$ declare s text; t text;
begin
  s := pg_get_functiondef('public.yarn_log_entry(uuid,jsonb,jsonb,text,text[],text,smallint)'::regprocedure);
  t := replace(s, 'if k is null then return null; end if;', 'if k is null or k = ''이름모르는실'' then return null; end if;');
  if t = s then raise exception 'yarn_log_entry no change'; end if; execute t;

  s := pg_get_functiondef('public.admin_yarn_queue()'::regprocedure);
  t := replace(s, 'from public.yarn_stash s where s.catalog_id is null
', 'from public.yarn_stash s where s.catalog_id is null
      and (s.raw_name is not null or s.read_status = ''pending'' or coalesce(s.read_json->>''brand'', s.read_json->>''product'', s.read_json->>''ball_g'', s.read_json->>''ball_m'') is not null)
');
  if t = s then raise exception 'admin_yarn_queue no change'; end if; execute t;

  s := pg_get_functiondef('public._friend_rec_score(uuid,uuid)'::regprocedure);
  t := replace(s, 'coalesce(btrim(y->>''name''),'''') <> ''''', 'coalesce(btrim(y->>''name''),'''') not in ('''', ''이름 모르는 실'')');
  if t = s then raise exception 'friend_rec no change'; end if; execute t;
end $d$;
