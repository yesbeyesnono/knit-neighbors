-- schema 272 되돌리기(신고 3건이면 바로 정지하던 옛 동작으로)
create or replace function public.handle_report() returns trigger language plpgsql security definer set search_path to 'public' as $function$
begin
  if (select count(*) from public.reports where reported_id = new.reported_id) >= 3 then
    update public.profiles set suspended_at = coalesce(suspended_at, now()) where id = new.reported_id;
  end if;
  return new;
end $function$;
create or replace function public.schedule_today_text() returns text language plpgsql stable security definer set search_path to 'public' as $function$
declare a text := ''; b text := '';
begin
  begin a := coalesce(public.schedule_today_core(), ''); exception when others then a := ''; end;
  begin b := coalesce(public.err_brief_text(), ''); exception when others then b := ''; end;
  return case when a <> '' and b <> '' then a || E'\n\n' || b else a || b end;
end $function$;
drop function if exists public.report_wait_text();
drop table if exists public.report_alerts;
