-- schema 263 (2027-01-01) knitup cafe 음악 보관함 — 2027-01-02 운영 서버에 적용함(마이그레이션 s263_cafe_music)
-- 비공개 보관함 하나와 읽기 규칙 하나. 로그인한 회원만 짧은 주소로 읽고, 넣기 · 지우기는 운영자만(Supabase 화면). 음원 파일은 공개 저장소에 두지 않는다
-- 되돌리기: drop policy if exists cafe_music_read on storage.objects; 그리고 Supabase 화면에서 보관함 cafe-music 지우기
insert into storage.buckets(id, name, public) values ('cafe-music', 'cafe-music', false) on conflict (id) do nothing;
create policy cafe_music_read on storage.objects for select to authenticated using (bucket_id = 'cafe-music');
