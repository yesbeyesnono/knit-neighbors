# 자동 검사

코드를 브랜치에 올릴 때와 main 에 합치기 전(PR)에 GitHub 이 저절로 돌린다(`.github/workflows/check.yml`). **결과만 보여 주고 막지 않는다.**
보는 곳: 저장소 › Actions › 자동 검사 (또는 커밋 옆의 ✓ / ✗).

| 검사 | 보는 것 |
|---|---|
| 정적 검사(몇 초) | `docs`·`supabase/functions`·`tools` 의 스크립트 문법 · `docs/*.html` 버튼 코드 문법 · 한 화면 안에서 겹치는 id |
| 누름 시험 | `tools/audit/flows.mjs`(기존 — 글·댓글·뜨친·채팅·화면 열기) · `flows_signup.mjs`(가입) · `flows_photo.mjs`(사진 칸마다 첨부 · 완성작품 인증 · 클래스·가게 소식 게시 · 채팅 사진) |
| 역할별 시나리오 | `flows_role_*.mjs` — `author`(작가 신청 → 클래스 → 수강생) · `shop`(가게 등록 → 관리 → 소식 → 삭제) · `meetup`(여는 분·참가자·단체방) · `member`(신고·차단·정지·탈퇴·서포터즈) · `admin`(콘솔 모든 화면과 처리) |

## 운영 서버에 닿지 않는다
- 시험용 서버(Supabase)를 GitHub 의 컴퓨터 안에 새로 세우고 끝나면 통째로 사라진다. 계정·비밀번호는 돌 때마다 새로 만든다. 비밀 값(secrets)을 쓰지 않는다 — 넣지 말 것.
- 브라우저는 자기 컴퓨터(127.0.0.1) 말고는 접속하지 못하고, 서버가 바깥으로 보내는 요청(푸시·텔레그램·AI)은 기록만 하는 가짜다.
- 구조는 `supabase/snapshot/` + 그 뒤의 `supabase_schema.sql` 절로 세운다. **서버를 바꾸고 기록(`supabase_schema.sql`)을 빼먹으면 검사가 옛 서버를 보게 된다.**

## 손으로 돌리기 (도커 필요)
```
cd tools/ci && npm ci && npx supabase start
node static.mjs
node run.mjs                     # 모두
node run.mjs --only photo        # flows · screens · photo · signup · author · shop · meetup · member · admin 중 골라서
node run.mjs --app <docs 폴더>   # 다른 판의 코드로
npx supabase stop --no-backup    # 끄기
```
- 노트북에서 스테이징에 대고 `tools/audit/flows.mjs` 를 그대로 돌리면 **운영 서버에 쓴다**. 비밀번호는 파일에서 지웠으니 환경 변수 `KN_PW` 로 넘길 것.
- 검사가 오류를 잡는지 다시 보려면 커밋 메시지에 `[증명]` 을 적어 브랜치에 올린다(클래스 사진 오류가 있던 옛 코드로 돌려 '실패해야 통과').

## 고칠 때
- 사진 칸을 새로 만들면 `flows_photo.mjs` 에 한 줄 더할 것.
- 앱 오류를 알지만 아직 안 고칠 때만 `flows_lib.mjs` 의 `KNOWN_APP` 에 적는다(결과에 '아는 앱 문제'로 남음). 고치면 지울 것. 역할별 시나리오에서는 그 단계를 `step` 대신 `bug(…, '무엇이 안 되는지')` 로 적는다 — 고쳐지면 시험이 실패로 바뀌어 알려 주니 그때 `step` 으로 바꿀 것.

## main 을 막는 설정 켜기 (지금은 꺼져 있음 — 대표가 정할 것)
1. 저장소 › Settings › Rules › Rulesets › New ruleset › New branch ruleset
2. 이름 `main 검사` · Enforcement status `Active` · Target branches › Add target › Include default branch
3. `Require status checks to pass` 에 체크 › Add checks › `정적 검사`, `누름 시험` 을 더함 › Create
4. 끄기: 같은 화면에서 Enforcement status 를 `Disabled` 로

켜면 달라지는 것: main 에 올리려는 바로 그 커밋이 브랜치에서 먼저 통과해야 한다. 즉 ① 브랜치에 올려 통과를 본 뒤 main 에 올리고 ② **`[skip ci]` 커밋은 검사도 건너뛰므로 main 에 올릴 수 없다**(콘솔·기록만 올리는 지금 방식이 막힘 — 쓰려면 2번에서 Bypass list 에 Repository admin 을 넣을 것).
