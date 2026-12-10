-- 209. 참가비 입금 확인 모임(2026-12-10 대표 확정 시안 meet_xmas_v2) — knitup 이 여는 모임
--   · 모임 화면 [계좌 보기] → meetup_pay_info (계좌는 표 meet_pay 에만 — 저장소에 적지 않는다)
--   · 신청이 들어오면 바로 대표 텔레그램으로(밤 10시~아침 8시 신청은 아침 8시에 알리고 그때부터 1시간)
--   · 대표가 그 알림에 답장으로 "입금 확인되었음" → 확정 + 지기 채팅으로 확정 글 + 모임 채팅방 입장 / "취소" → 신청 취소
--   · 1시간이 지나도 자동 취소는 하지 않는다(텔레그램으로 알리기만 — 취소는 대표가)
--   · 신청은 입금 대기까지 합쳐 seats 명에서 닫힘
--   · 모임 안내 글 한도 300 → 2000자(긴 안내)
alter table public.meetups drop constraint if exists meetups_descr_check;
alter table public.meetups add constraint meetups_descr_check check (descr is null or char_length(descr) <= 2000);

create table if not exists public.meet_pay (
  meetup_id   uuid primary key references public.meetups(id) on delete cascade,
  seats       smallint not null default 5,
  bank        text not null,
  acct        text not null,
  holder      text not null,
  amount      text not null,
  note        text,
  accept_msg  text,
  created_at  timestamptz not null default now()
);
create table if not exists public.meet_pay_apps (
  no           bigint generated always as identity primary key,
  meetup_id    uuid not null references public.meetups(id) on delete cascade,
  profile_id   uuid not null references public.profiles(id) on delete cascade,
  applied_at   timestamptz not null default now(),
  notify_at    timestamptz not null,
  due_at       timestamptz not null,
  night        boolean not null default false,
  state        text not null default 'wait' check (state in ('wait','paid','cancelled','left')),
  tg_sent_at   timestamptz,
  late_sent_at timestamptz,
  left_sent_at timestamptz,
  decided_at   timestamptz
);
create index if not exists meet_pay_apps_who_idx on public.meet_pay_apps (meetup_id, profile_id);
create index if not exists meet_pay_apps_wait_idx on public.meet_pay_apps (state) where state in ('wait','left');
alter table public.meet_pay enable row level security;
alter table public.meet_pay_apps enable row level security;
revoke all on public.meet_pay, public.meet_pay_apps from anon, authenticated;
grant all on public.meet_pay, public.meet_pay_apps to service_role;

create or replace function public._kst_hm(t timestamptz) returns text language sql immutable as $fn$
  select case when extract(hour from t at time zone 'Asia/Seoul') < 12 then '오전 ' else '오후 ' end
      || to_char(t at time zone 'Asia/Seoul', 'FMHH12') || ':' || to_char(t at time zone 'Asia/Seoul', 'MI') $fn$;

-- 신청은 입금 대기까지 합쳐 seats 명까지
create or replace function public._meet_pay_gate() returns trigger language plpgsql security definer set search_path to 'public' as $fn$
declare v_seats int;
begin
  if new.status <> 'applied' or (tg_op = 'UPDATE' and old.status = 'applied') then return new; end if;
  select seats into v_seats from public.meet_pay where meetup_id = new.meetup_id for update;
  if v_seats is null then return new; end if;
  if (select count(*) from public.meetup_applications where meetup_id = new.meetup_id and profile_id <> new.profile_id and status in ('applied','accepted')) >= v_seats then
    raise exception '신청이 마감됐어요. 자리가 나면 다시 신청할 수 있어요' using errcode = 'P0001';
  end if;
  return new;
end $fn$;
drop trigger if exists meetup_applications_pay_gate on public.meetup_applications;
create trigger meetup_applications_pay_gate before insert or update of status on public.meetup_applications
  for each row execute function public._meet_pay_gate();

-- 신청·취소가 생기면: 입금 대기 줄을 만들고, 신청한 분께 지기 채팅으로 계좌를 알리고, 대표에게 알릴 것을 쌓는다
create or replace function public._meet_pay_on_app() returns trigger language plpgsql security definer set search_path to 'public' as $fn$
declare pay public.meet_pay; m public.meetups; kst timestamp := now() at time zone 'Asia/Seoul'; h int := extract(hour from (now() at time zone 'Asia/Seoul'));
  v_notify timestamptz := now(); v_night boolean := false; v_due timestamptz; v_line text;
begin
  select * into pay from public.meet_pay where meetup_id = new.meetup_id;
  if pay.meetup_id is null then return null; end if;
  select * into m from public.meetups where id = new.meetup_id;
  if public.test_wall(new.profile_id, m.created_by) then return null; end if;
  if new.status = 'applied' and (tg_op = 'INSERT' or old.status is distinct from 'applied') then
    if h >= 22 then v_night := true; v_notify := (date_trunc('day', kst) + interval '1 day 8 hours') at time zone 'Asia/Seoul';
    elsif h < 8 then v_night := true; v_notify := (date_trunc('day', kst) + interval '8 hours') at time zone 'Asia/Seoul'; end if;
    v_due := v_notify + interval '1 hour';
    update public.meet_pay_apps set state = 'cancelled', decided_at = now() where meetup_id = new.meetup_id and profile_id = new.profile_id and state = 'wait';
    insert into public.meet_pay_apps(meetup_id, profile_id, notify_at, due_at, night) values (new.meetup_id, new.profile_id, v_notify, v_due, v_night);
    v_line := case when v_night
      then '밤 시간에 신청하셔서 아침 8시부터 1시간(' || public._kst_hm(v_due) || '까지) 안에 입금해 주세요. 그때까지 입금하지 않으면 신청 취소 됩니다.'
      else '신청 이후 1시간 이내(' || public._kst_hm(v_due) || '까지)에 입금하지 않으면 신청 취소 됩니다.' end;
    perform public._jigi_say(new.profile_id,
      '🎄 「' || m.title || '」 참여 신청이 접수되었어요.' || E'\n\n' ||
      '참가비 ' || pay.amount || '을 아래 계좌로 보내 주세요.' || E'\n' ||
      pay.bank || ' ' || pay.acct || E'\n' || '예금주 ' || pay.holder || E'\n\n' || v_line || E'\n\n' ||
      '입금이 확인되면 이 채팅으로 확정을 알려 드릴게요. 신청한 닉네임과 입금자 이름이 다르면 이 채팅에 입금자 이름을 알려 주세요.');
    if not v_night then perform public.jigi_call('meetpay'); end if;
  elsif tg_op = 'UPDATE' and old.status = 'applied' and new.status <> 'applied' then
    -- 회원이 스스로 취소했거나 앱에서 개설자 화면으로 정한 경우(텔레그램 답장으로 정한 것은 이미 닫혀 있다)
    update public.meet_pay_apps set state = case new.status when 'accepted' then 'paid' when 'cancelled' then 'left' else 'cancelled' end, decided_at = now()
      where meetup_id = new.meetup_id and profile_id = new.profile_id and state = 'wait';
    if found and new.status = 'cancelled' then perform public.jigi_call('meetpay'); end if;
  end if;
  return null;
end $fn$;
drop trigger if exists meetup_applications_pay_note on public.meetup_applications;
create trigger meetup_applications_pay_note after insert or update of status on public.meetup_applications
  for each row execute function public._meet_pay_on_app();

-- 대표 텔레그램으로 보낼 글을 꺼낸다(꺼낸 것은 보낸 것으로 적음). Edge jigi 의 route 'meetpay' 가 부름
create or replace function public.meet_pay_out() returns jsonb language plpgsql security definer set search_path to 'public' as $fn$
declare o jsonb := '[]'::jsonb; r record; v_cnt int; v_note text; n_night int;
begin
  select count(*) into n_night from public.meet_pay_apps where state = 'wait' and tg_sent_at is null and notify_at <= now() and night;
  if n_night >= 2 then
    o := o || to_jsonb((select '🌙 밤사이 신청 ' || n_night || '건 (오후 10시~오전 8시)' || E'\n' || '지금부터 1시간을 재요 — 기한 ' || public._kst_hm(min(a.due_at)) || E'\n'
        || string_agg('· ' || coalesce(p.nickname, '회원') || ' (' || public._kst_hm(a.applied_at) || ' 신청)', E'\n' order by a.applied_at) || E'\n' || '한 분씩 알림이 따로 이어져요.'
      from public.meet_pay_apps a join public.profiles p on p.id = a.profile_id
      where a.state = 'wait' and a.tg_sent_at is null and a.notify_at <= now() and a.night));
  end if;
  for r in select a.no, a.meetup_id, a.profile_id, a.applied_at, a.due_at, a.night, m.title, coalesce(p.nickname, '회원') nick, pay.seats
             from public.meet_pay_apps a join public.meetups m on m.id = a.meetup_id join public.meet_pay pay on pay.meetup_id = a.meetup_id
             join public.profiles p on p.id = a.profile_id
            where a.state = 'wait' and a.tg_sent_at is null and a.notify_at <= now() order by a.applied_at for update of a loop
    select count(*) into v_cnt from public.meetup_applications where meetup_id = r.meetup_id and status in ('applied','accepted');
    select left(regexp_replace(regexp_replace(coalesce(note, ''), '[\w.+-]+@[\w-]+\.[\w.]+', '[이메일]', 'g'), '01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}', '[전화번호]', 'g'), 200) into v_note
      from public.meetup_applications where meetup_id = r.meetup_id and profile_id = r.profile_id;
    o := o || to_jsonb('🎄 ' || r.title || E'\n' || '신청 #신청' || r.no || ' (' || v_cnt || '/' || r.seats || ')' || E'\n'
      || '닉네임: ' || r.nick || E'\n'
      || '신청: ' || public._kst_hm(r.applied_at) || case when r.night then ' (밤사이)' else '' end || case when coalesce(v_note, '') <> '' then ' · 한마디 "' || v_note || '"' else '' end || E'\n'
      || '입금 기한: ' || public._kst_hm(r.due_at) || E'\n\n'
      || '이 메시지에 답장으로' || E'\n' || '· 입금 확인되었음 → 확정' || E'\n' || '· 취소 → 신청 취소');
    update public.meet_pay_apps set tg_sent_at = now() where no = r.no;
  end loop;
  for r in select a.no, a.due_at, coalesce(p.nickname, '회원') nick
             from public.meet_pay_apps a join public.profiles p on p.id = a.profile_id
            where a.state = 'wait' and a.tg_sent_at is not null and a.late_sent_at is null and a.due_at <= now() order by a.due_at for update of a loop
    o := o || to_jsonb('⏰ ' || r.nick || ' 님이 1시간이 지났어요 (기한 ' || public._kst_hm(r.due_at) || '). #신청' || r.no || E'\n'
      || '이 메시지에 답장으로 ''취소'' 하시면 신청이 취소되고 자리가 다시 열려요. 입금이 확인되면 ''입금 확인되었음''이라고 답해 주세요. 그대로 두면 계속 기다려요.');
    update public.meet_pay_apps set late_sent_at = now() where no = r.no;
  end loop;
  for r in select a.no, a.tg_sent_at, coalesce(p.nickname, '회원') nick
             from public.meet_pay_apps a join public.profiles p on p.id = a.profile_id
            where a.state = 'left' and a.left_sent_at is null for update of a loop
    if r.tg_sent_at is not null then o := o || to_jsonb('↩️ ' || r.nick || ' 님이 신청을 스스로 취소했어요. (신청 ' || r.no || '번) 자리가 다시 열렸어요.'); end if;
    update public.meet_pay_apps set left_sent_at = now() where no = r.no;
  end loop;
  return o;
end $fn$;

-- 대표가 텔레그램에서 정함: 확정(입금 확인) / 취소
create or replace function public.meet_pay_decide(p_no bigint, p_accept boolean) returns text language plpgsql security definer set search_path to 'public' as $fn$
declare a public.meet_pay_apps; m public.meetups; pay public.meet_pay; cur text; nick text; v_cnt int;
begin
  select * into a from public.meet_pay_apps where no = p_no for update;
  if a.no is null then return '신청 ' || p_no || '번을 찾지 못했어요.'; end if;
  select coalesce(nickname, '회원') into nick from public.profiles where id = a.profile_id;
  if a.state <> 'wait' then return nick || ' 님 신청은 이미 처리됐어요(' || case a.state when 'paid' then '확정' when 'left' then '스스로 취소' else '취소' end || ').'; end if;
  select * into m from public.meetups where id = a.meetup_id;
  select * into pay from public.meet_pay where meetup_id = a.meetup_id;
  select status into cur from public.meetup_applications where meetup_id = a.meetup_id and profile_id = a.profile_id for update;
  if cur is distinct from 'applied' then
    update public.meet_pay_apps set state = 'cancelled', decided_at = now() where no = p_no;
    return nick || ' 님은 기다리는 신청이 아니에요.';
  end if;
  if p_accept then
    update public.meet_pay_apps set state = 'paid', decided_at = now() where no = p_no;
    update public.meetup_applications set status = 'accepted', decided_at = now() where meetup_id = a.meetup_id and profile_id = a.profile_id;
    insert into public.room_members(room_id, profile_id) values (m.room_id, a.profile_id) on conflict do nothing;
    perform public._jigi_say(a.profile_id, coalesce(pay.accept_msg, '「' || m.title || '」 참여가 확정되었어요! 자세한 이야기는 모임 채팅방에서 나눠요.'));
    select count(*) into v_cnt from public.meetup_applications where meetup_id = a.meetup_id and status = 'accepted';
    return '✅ ' || nick || ' 님 확정했어요. 확정 안내를 보냈고 모임 채팅방에 들어왔어요. (확정 ' || v_cnt || '/' || pay.seats || ')';
  end if;
  update public.meet_pay_apps set state = 'cancelled', decided_at = now() where no = p_no;
  update public.meetup_applications set status = 'cancelled', decided_at = now() where meetup_id = a.meetup_id and profile_id = a.profile_id;
  perform public._jigi_say(a.profile_id, '「' || m.title || '」 참가비 입금이 확인되지 않아 신청이 취소되었어요. 자리가 남아 있으면 모임 화면에서 다시 신청하실 수 있어요.');
  select count(*) into v_cnt from public.meetup_applications where meetup_id = a.meetup_id and status in ('applied','accepted');
  return nick || ' 님 신청을 취소했어요. 취소 안내를 보냈고 자리가 다시 열렸어요. (신청·확정 ' || v_cnt || '/' || pay.seats || ')';
end $fn$;

-- 답장 없이 "입금 확인되었음"만 왔을 때: 기다리는 신청 목록
create or replace function public.meet_pay_waiting() returns jsonb language sql stable security definer set search_path to 'public' as $fn$
  select coalesce(jsonb_agg(jsonb_build_object('no', a.no, 'nick', coalesce(p.nickname, '회원'), 'due', public._kst_hm(a.due_at)) order by a.applied_at), '[]'::jsonb)
    from public.meet_pay_apps a join public.profiles p on p.id = a.profile_id where a.state = 'wait' and a.tg_sent_at is not null $fn$;

-- 앱 [계좌 보기]
create or replace function public.meetup_pay_info(p_meetup uuid) returns jsonb language plpgsql stable security definer set search_path to 'public' as $fn$
declare pay public.meet_pay; v_due timestamptz;
begin
  if auth.uid() is null or not public.is_active_user() then return null; end if;
  select p.* into pay from public.meet_pay p join public.meetups m on m.id = p.meetup_id where p.meetup_id = p_meetup and not coalesce(m.hidden, false);
  if pay.meetup_id is null then return null; end if;
  select due_at into v_due from public.meet_pay_apps where meetup_id = p_meetup and profile_id = auth.uid() and state = 'wait' order by no desc limit 1;
  return jsonb_build_object('bank', pay.bank, 'acct', pay.acct, 'holder', pay.holder, 'amount', pay.amount, 'note', pay.note,
    'due', case when v_due is not null then public._kst_hm(v_due) end,
    'closed', (select count(*) from public.meetup_applications where meetup_id = p_meetup and status in ('applied','accepted')) >= pay.seats);
end $fn$;

revoke all on function public._kst_hm(timestamptz), public._meet_pay_gate(), public._meet_pay_on_app(), public.meet_pay_out(), public.meet_pay_decide(bigint, boolean), public.meet_pay_waiting(), public.meetup_pay_info(uuid) from public, anon, authenticated;
grant execute on function public.meet_pay_out(), public.meet_pay_decide(bigint, boolean), public.meet_pay_waiting(), public._kst_hm(timestamptz) to service_role;
grant execute on function public.meetup_pay_info(uuid) to authenticated, service_role;

-- 놓친 알림 줍기(아침 8시 묶음 · 1시간 지남) — 할 일이 있을 때만 부른다
select cron.unschedule('meet-pay-tick') where exists (select 1 from cron.job where jobname = 'meet-pay-tick');
select cron.schedule('meet-pay-tick', '* * * * *', $$select public.jigi_call('meetpay') where exists (select 1 from public.meet_pay_apps where (state = 'wait' and ((tg_sent_at is null and notify_at <= now()) or (tg_sent_at is not null and late_sent_at is null and due_at <= now()))) or (state = 'left' and left_sent_at is null))$$);
