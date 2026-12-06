-- 185. 콘솔 통계: 채팅은 메시지 건수가 아니라 '대화가 오간 대화방 수'로 (2026-12-06 대표 지시)
--   지기가 보낸 자동 안내·지기 채팅방은 집계에서 뺀다. daily 에 rooms_active, totals 에 rooms_talked · rooms_talked7 을 더한다(옛 칸은 그대로)
do $do$
declare d text; n text;
  jg constant text := 'e120eb67-b254-4008-92d8-08c95c821e9e';
  nosup constant text := 'not exists (select 1 from room_members s where s.room_id = m.room_id and s.profile_id = ''e120eb67-b254-4008-92d8-08c95c821e9e'')';
begin
  select pg_get_functiondef('public.admin_stats()'::regprocedure) into d;
  if position('rooms_active' in d) > 0 then return; end if;
  n := replace(d, '''works'', w, ''messages'', m)', '''works'', w, ''messages'', m, ''rooms_active'', ra)');
  if n = d then raise exception 'admin_stats: daily 묶는 자리를 찾지 못했어요'; end if; d := n;
  n := replace(d, '(select count(*) from messages where created_at::date = d::date) m',
    '(select count(*) from messages m where m.created_at::date = d::date and ' || nosup || ') m,' || E'\n        ' ||
    '(select count(distinct m.room_id) from messages m where m.created_at::date = d::date and ' || nosup || ') ra');
  if n = d then raise exception 'admin_stats: daily 메시지 자리를 찾지 못했어요'; end if; d := n;
  n := replace(d, '''rooms_member'',',
    '''rooms_talked'', (select count(distinct m.room_id) from messages m where ' || nosup || '),' || E'\n      ' ||
    '''rooms_talked7'', (select count(distinct m.room_id) from messages m where m.created_at > now() - interval ''7 days'' and ' || nosup || '),' || E'\n      ' ||
    '''rooms_member'',');
  if n = d then raise exception 'admin_stats: totals 자리를 찾지 못했어요'; end if;
  execute n;
end $do$;
