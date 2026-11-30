-- 176. 시작 공지 카드를 켜고 끄면 콘솔 › 일정의 막대도 함께 바뀐다 (2026-11-30 대표 지시 — 마이그레이션 notice_schedule_sync)
--   공지 목록(app_config.home_notices_v2)이 어디서 바뀌든(콘솔의 체크 · SQL · 예약 작업) 같은 카드를 가리키는 일정(ops_schedule.ref = 'notice:<카드 id>')을 맞춘다.
--   켜짐: 일정이 없으면 오늘부터 '끝이 정해지지 않은' 막대를 만들고, 이미 끝난 막대면 다시 연다. 계획보다 먼저 켜면 시작일을 오늘로 당긴다.
--   꺼짐: 막대를 오늘까지로 끝내고, 그 막대에 묶인 '… 내리기' 할 일을 끝냄으로 바꾼다(다른 일이 함께 적힌 할 일은 그대로 둔다).
--   계획한 날이 지났는데 아직 켜져 있는 카드는 콘솔 일정 화면이 '아직 켜져 있어요'로 알려 준다(일정이 카드를 끄지는 않는다).

alter table public.ops_schedule add column if not exists ref text;   -- 'notice:<home_notices_v2 의 id>'
create index if not exists ops_schedule_ref on public.ops_schedule(ref) where ref is not null;

create or replace function public.trg_notice_schedule_sync()
 returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare d date := (now() at time zone 'Asia/Seoul')::date; x jsonb; o jsonb; v_id text; was boolean; isnow boolean; r public.ops_schedule;
  v_old jsonb := case when tg_op = 'UPDATE' and jsonb_typeof(old.value) = 'array' then old.value else '[]'::jsonb end;
  v_new jsonb := case when jsonb_typeof(new.value) = 'array' then new.value else '[]'::jsonb end;
begin
  if new.key <> 'home_notices_v2' then return null; end if;
  -- 새 목록에 있는 카드 + 목록에서 빠진 카드(꺼진 것으로 본다)
  for x in select e from jsonb_array_elements(v_new) e
           union all select o2 || '{"active":false}'::jsonb from jsonb_array_elements(v_old) o2 where not exists (select 1 from jsonb_array_elements(v_new) n where n->>'id' = o2->>'id') loop
    v_id := x->>'id'; if v_id is null then continue; end if;
    isnow := coalesce(x->>'active', 'true') = 'true';
    select e into o from jsonb_array_elements(v_old) e where e->>'id' = v_id limit 1;
    was := o is not null and coalesce(o->>'active', 'true') = 'true';
    if isnow = was then continue; end if;
    r := null; select * into r from public.ops_schedule where ref = 'notice:' || v_id order by id desc limit 1;
    if isnow then
      if r.id is null then
        insert into public.ops_schedule(kind, title, note, d_start, open_end, ref)
          values ('period', left(coalesce(nullif(btrim(x->>'title'), ''), '공지') || ' 카드', 80), '공지 화면에서 켬 · 내릴 날 미정', d, true, 'notice:' || v_id);
      elsif r.d_end is not null and r.d_end < d then
        update public.ops_schedule set d_end = null, open_end = true where id = r.id;
      elsif r.d_start is not null and r.d_start > d then
        update public.ops_schedule set d_start = d where id = r.id;
      end if;
    elsif r.id is not null then
      if r.d_start is not null and (r.d_end is null or r.d_end >= d) then
        update public.ops_schedule set d_end = greatest(d, r.d_start), open_end = false where id = r.id;
      end if;
      update public.ops_schedule set done_at = now() where parent = r.id and kind = 'todo' and done_at is null and title like '%내리기' and title not like '%·%';
    end if;
  end loop;
  return null;
exception when others then return null;   -- 일정 맞추기가 공지 저장을 막으면 안 된다
end $function$;
revoke all on function public.trg_notice_schedule_sync() from public, anon, authenticated;

drop trigger if exists app_config_notice_schedule on public.app_config;
create trigger app_config_notice_schedule after insert or update of value on public.app_config
  for each row when (new.key = 'home_notices_v2') execute function public.trg_notice_schedule_sync();

-- 지금 있는 일정을 카드와 잇는다
update public.ops_schedule set ref = 'notice:20261127-ddeuchin100' where ref is null and kind = 'period' and title = '뜨친 100쌍 기념 카드';
update public.ops_schedule set ref = 'notice:20261202-ddeuchin-coupon' where ref is null and kind = 'period' and title = '쿠폰 발송 공지 카드';
update public.ops_schedule set ref = 'notice:20261117-mimisalon' where ref is null and kind = 'period' and title like '미미살롱 소식 카드%';
-- 뜨친 이벤트 공지 카드는 이벤트 막대와 따로 한 줄(12월 1일에 내림)
insert into public.ops_schedule(kind, title, note, d_start, d_end, ref)
  select 'period', '뜨친 이벤트 공지 카드', '12월 1일에 내림', '2026-11-14', '2026-11-30', 'notice:20261114-ddeuchin'
  where not exists (select 1 from public.ops_schedule where ref = 'notice:20261114-ddeuchin');
