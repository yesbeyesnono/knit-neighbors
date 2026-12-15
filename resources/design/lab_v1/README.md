# knitup 글꼴·배치 규칙 초안 (Lab 전용 · 대표 확정 전)

2026-12-15 대표 지시로 만든 **초안**이다. 앱(`docs/`)에는 아무것도 적용하지 않았다.

- `DESIGN.md` — oh-my-design(`oh-my-design-cli` 2.0.6)의 `omd design-md prepare-review` 가 만든 미리보기. 손으로 고치지 말 것(고칠 때는 `input-graph.json` 을 고쳐 다시 만든다). `omd design-md validate` 통과.
- `input-graph.json` · `provenance.json` · `coverage.json` · `review-request.*` — 그 미리보기의 원본과 검토 요청. 대표가 확정하면 `approve-review` → `compile --adopt` 로 저장소 루트 `DESIGN.md` 가 된다(확정 전에는 하지 않는다).
- 비교 시안: `resources/mockups/design_refresh_v1.png`(지금 / 새 규칙 나란히), 덧씌운 CSS `resources/mockups/design_refresh_v1/lab-design.css`.

지킨 것: 색 토큰(숲 그린)·글꼴(기기 기본)·메뉴 개수와 순서는 그대로. 다른 회사 디자인(당근·토스 레퍼런스)은 본문 크기와 여백으로 묶는 방식만 참고. 도구의 설치 기능(훅·스킬·CLAUDE.md 덧붙이기)은 쓰지 않았다 — 저장소 설정을 바꾸기 때문.

적용할 때: Lab 판(`KN_EDITION='full'`)에서만 켜지는 `<style id="labDesign" media="not all">` 로(넓은 화면 `wideCss` 와 같은 방식). 공개 앱(meet)과 main 에는 넣지 않는다.
