-- schema 259 (2026-12-30 대표): 격주 모임 카드 문구 '매격주 열려요' → '격주로 열려요' (_mt_card 한 줄, 서버 이름 s259_mt_card_biweekly_text)
do $$ declare d text := pg_get_functiondef('public._mt_card'::regproc); a text := $q$('매' || case m.repeat when 'weekly' then '주' when 'biweekly' then '격주' when 'monthly' then '달' else '번' end || ' 열려요')$q$; b text := $q$(case m.repeat when 'weekly' then '매주' when 'biweekly' then '격주로' when 'monthly' then '매달' else '매번' end || ' 열려요')$q$;
begin
  if position(a in d) = 0 then raise exception '_mt_card 의 바꿀 줄을 찾지 못함'; end if;
  execute replace(d, a, b);
end $$;
