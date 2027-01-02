# knitup 서버 멈춤 경보

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/yesbeyesnono/knit-neighbors/tree/main/tools/uptime)

Cloudflare 가 서버 밖에서 매분 앱 서버의 데이터베이스를 한 줄 읽어 본다. 2번 이어서 실패하면 텔레그램으로 알리고, 살아나면 한 번 더 알린다. AI 없음 · 무료 한도 안.

**설치(대표)**: 위 버튼 → Cloudflare 로그인 → GitHub 연결(새 저장소는 비공개로) → 두 칸 채우기 → Deploy
- `TG_BOT_TOKEN` : 텔레그램 BotFather › `/mybots` › 지기 봇 › API Token (Revoke 는 누르지 말 것 — 지금 쓰는 알림이 끊긴다)
- `TG_CHAT_ID` : 대표의 텔레그램 번호(숫자)
- 1~2분 뒤 "멈춤 경보를 켰어요"가 오면 끝. 값은 Cloudflare 에만 들어가고 이 저장소에는 적지 않는다.

**시험**: Cloudflare D1 `knitup-uptime` 에서 `update state set test = 1` → 2~3분 뒤 [시험] 경보 → `test = 0` → [시험] 회복. 서버는 건드리지 않는다.
**잘 도는지**: 같은 표의 `last_at`(마지막으로 본 시각)이 매분 바뀐다. **끄기**: Cloudflare › Workers › knitup-uptime 삭제.
**고칠 때**: 버튼이 만든 새 저장소(거기서 배포됨)와 이 폴더를 함께 고친다. 못 잡는 것: Cloudflare 전체나 텔레그램이 멈춘 때.
