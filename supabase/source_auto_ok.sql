-- 184. 도안 후보: 멀쩡한 것은 서버가 스스로 [확인] 한다 (2026-12-05 대표 지시)
--   조건: 승인된 인증에 붙어 있고 · AI 가 이미 견줘 봤고('같아 보여요'가 걸려 있지 않고) · 작가 '같아 보여요'도 걸려 있지 않고
--         · 만든 곳과 이름이 다 있거나(또는 아는 만든 곳만 적은 줄, 또는 이름만 적었지만 두 작품 넘게 쓰인 것)
--         · 뜻이 불분명한 말(유튜브·영상·서적·추천·AI 이름·물음표 등)이 들어 있지 않을 때
--   불분명한 것은 후보로 남겨 대표가 본다. 자동으로 확인한 줄은 ai_result.auto_ok = true (콘솔에서 [다시 후보로] 가능)
create or replace function public.source_auto_ok() returns integer
 language plpgsql security definer set search_path to 'public' as $f$
declare n integer;
begin
  update public.work_sources s
     set status = 'ok', decided_at = now(), ai_result = coalesce(s.ai_result, '{}'::jsonb) || jsonb_build_object('auto_ok', true)
   where s.status = 'candidate' and s.merged_into is null
     and s.ai_at is not null
     -- AI '같아 보여요'가 걸려 있어도, 그 짝이 이미 다른 곳에 합쳐졌거나 어느 인증에도 안 붙은 오타 초안이면 막지 않는다 (schema 189)
     and ( coalesce(s.ai_result->>'same', 'false') <> 'true'
        or not exists (select 1 from public.work_sources t
                        where t.id::text = s.ai_result->>'into' and t.merged_into is null
                          and (t.status = 'ok' or exists (select 1 from public.works w where w.source_id = t.id))) )
     and s.maker_guess is null
     and exists (select 1 from public.works w where w.source_id = s.id and w.review_status = 'approved')
     and ( (s.maker <> '' and length(s.tnorm) >= 2)
        or (s.title = '' and public._src_known_maker(s.mnorm))
        or (s.maker = '' and length(s.tnorm) >= 2 and (select count(*) from public.works w where w.source_id = s.id and w.review_status = 'approved') >= 2) )
     and (s.maker || ' ' || s.title) !~* '(유튜브|유투브|youtube|영상|서적|도서|추천|제미나이|gemini|gpt|챗지|모름|몰라|모르|여러|해외|작가분|\?)'
     and s.title !~ '^(디자인|도안|패턴)$';
  get diagnostics n = row_count;
  return n;
end $f$;
revoke all on function public.source_auto_ok() from public, anon, authenticated;
grant execute on function public.source_auto_ok() to service_role;

select cron.unschedule('source-auto-ok') where exists (select 1 from cron.job where jobname = 'source-auto-ok');
select cron.schedule('source-auto-ok', '17 * * * *', $$select public.source_auto_ok()$$);
