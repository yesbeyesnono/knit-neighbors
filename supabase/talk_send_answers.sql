-- 196. 지기 문의함: 대화 칸에서 답하면 그 방의 '답변 대기' 문의도 답변한 것으로 (2026-12-08 대표 — 마이그레이션 talk_send_answers)
--   지금까지는 'AI가 정리한 문의' 칸에서 답해야만 문의가 닫혀, 대화 칸에서 답한 방이 계속 '답장 필요'로 남았다.
--   admin_talk_send 가 답을 보낸 뒤 그 방의 waiting_admin 문의를 answered 로 바꾼다(AI 가 파악 중인 open 은 그대로).
--   followup_at 은 비워 둔다 — '해결되셨나요?' 자동 메시지는 보내지 않고, 답이 없으면 기존 규칙대로 조용히 종료.

create or replace function public.admin_talk_send(p_room uuid, p_body text default null::text, p_photo text default null::text, p_bell boolean default true)
 returns bigint
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare mid bigint; v_user uuid; tk record; sup constant uuid := 'e120eb67-b254-4008-92d8-08c95c821e9e';
begin
  if not public.is_admin() then raise exception '관리자만 가능합니다'; end if;
  mid := public.admin_reply_support(p_room, p_body, p_photo);
  for tk in select id from public.support_tickets where room_id = p_room and status = 'waiting_admin' loop
    update public.support_tickets set admin_answer = coalesce(nullif(left(btrim(coalesce(p_body,'')),1000),''), admin_answer, '(사진)'),
      answered_by = auth.uid(), answered_at = now(), status = 'answered', followup_at = null, updated_at = now() where id = tk.id;
    insert into public.support_events(ticket_id, actor, kind, body) values (tk.id, 'admin', 'answer', left(coalesce(nullif(btrim(coalesce(p_body,'')),''),'(사진)'),1000));
    update public.mod_items set status='done', resolved_at=now(), resolved_by='admin', resolution='답변' where kind='support' and target_id = tk.id::text and status='open';
  end loop;
  if p_bell then
    select profile_id into v_user from public.room_members where room_id = p_room and profile_id <> sup limit 1;
    if v_user is not null then
      insert into public.notifications(recipient_id, actor_id, kind, snippet, link)
        values (v_user, sup, 'notice', left('지기가 답장을 보냈어요: '||coalesce(nullif(regexp_replace(coalesce(p_body,''), '\s+', ' ', 'g'), ''), '사진'), 200),
                jsonb_build_object('type','view','view','support','push','0'));
    end if;
  end if;
  return mid;
end $function$;
revoke all on function public.admin_talk_send(uuid, text, text, boolean) from public, anon;
grant execute on function public.admin_talk_send(uuid, text, text, boolean) to authenticated, service_role;

-- 이미 대화 칸에서 답한 문의(넘어온 뒤 대표가 직접 답을 보낸 것)도 같은 상태로
with a as (
  select t.id, lm.body, lm.created_at
  from public.support_tickets t
  join lateral (select m.body, m.created_at from public.messages m
                where m.room_id = t.room_id and m.sender_id = 'e120eb67-b254-4008-92d8-08c95c821e9e' and m.by_ai is not true and m.created_at > t.updated_at
                order by m.created_at desc limit 1) lm on true
  where t.status = 'waiting_admin'
), u as (
  update public.support_tickets t set admin_answer = coalesce(nullif(left(btrim(coalesce(a.body,'')),1000),''), t.admin_answer, '(사진)'),
    answered_at = a.created_at, status = 'answered', followup_at = null, updated_at = now()
  from a where t.id = a.id returning t.id, a.body
), e as (
  insert into public.support_events(ticket_id, actor, kind, body) select id, 'admin', 'answer', left(coalesce(nullif(btrim(coalesce(body,'')),''),'(사진)'),1000) from u returning ticket_id
)
update public.mod_items mi set status='done', resolved_at=now(), resolved_by='admin', resolution='답변'
  from u where mi.kind='support' and mi.target_id = u.id::text and mi.status='open';
