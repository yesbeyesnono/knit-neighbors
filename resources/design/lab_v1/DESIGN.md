# knitup Design System

<!-- design-md:section experience -->
## 1. Experience

<!-- design-md:claim scope kind=product-surface lang=en -->
### Scope

knitup 은 뜨개 하는 이웃을 만나는 동네 앱이다. 화면은 뜨개 책처럼 차분하고 글자가 크며, 한 화면에서 할 일은 하나다. 지금 앱은 글자 크기 40여 가지·카드 모양 여러 가지가 섞여 복잡하게 느껴진다는 회원 의견이 있어, 색은 그대로 두고 글꼴과 배치 규칙을 다시 잡는다.
<!-- design-md:claim-end -->

<!-- design-md:claim primary-tasks kind=user-outcomes count=4 lang=en -->
### Primary tasks

- 동네 이웃의 뜨개 이야기를 읽고 댓글을 단다

- 가까운 모임을 찾아 참여한다

- 뜨친과 대화하고 온라인으로 함께 뜬다

- 완성작품을 인증하고 내 뜨개 단계를 확인한다
<!-- design-md:claim-end -->

### Design direction

- 차분한

- 글자가 큰

- 여백이 넉넉한

- 따뜻한

### Principles

- 한 화면에 할 일 하나, 큰 버튼 하나

- 글자 크기는 여섯 가지, 굵기는 세 가지만 쓴다

- 묶음은 선이 아니라 여백으로 나눈다

- 카드 모양은 한 가지 — 바탕 위의 흰 판

- 그림 단추에는 이름을 붙인다

- 숫자·등급 표시는 꼭 필요한 화면에서만 보인다

### Avoid

- 13px 보다 작은 글자

- 한 화면에 서로 다른 카드 모양 섞기

- 알약 속 알약 같은 겹친 테두리

- 이름 없는 그림 단추

- 화면에 영어 메뉴 이름

- 회원 인증 사진·실제 회원 정보를 시안에 넣기

- '여성 전용' 표현

<!-- design-md:section foundations -->
## 2. Foundations

<!-- design-md:claim foundations kind=rules-or-constraints lang=en -->
### Semantic tokens

- **color.bg**: `#F3F1EA` — 화면 바탕(크림)
- **color.ink**: `#22362A` — 제목과 본문 글자
- **color.ink-sub**: `#55604F` — 보조 글자(동네·시간·설명)
- **color.line**: `#E2DFD5` — 탭 아래와 입력 칸의 가는 선
- **color.meet**: `#FFD95C` — 버터 옐로 — 뜨친 신청·축하 창과 지도의 모임 핀에만
- **color.primary**: `#3E6B48` — 누를 수 있는 것과 고른 상태에만 쓰는 숲 그린
- **color.primary-soft**: `#DDE8D6` — 얼굴 바탕·그림 단추 바탕
- **color.surface**: `#FFFFFF` — 글·카드가 놓이는 흰 판
- **motion.fast**: `160ms` — 누름·펼침의 짧은 움직임
- **radius.card**: `16px` — 카드
- **radius.control**: `12px` — 단추·입력 칸·사진
- **radius.pill**: `999px` — 꼬리표와 얼굴에만
- **size.tap**: `48px` — 누르는 곳의 최소 높이
- **space.1**: `4px` — 글자와 글자 사이
- **space.2**: `8px` — 카드와 카드 사이
- **space.3**: `12px` — 한 카드 안의 묶음 사이
- **space.4**: `16px` — 카드 안쪽 여백
- **space.5**: `24px` — 탭·단추 사이
- **space.6**: `32px` — 큰 묶음 사이
- **space.gutter**: `20px` — 화면 양옆 여백

### Contrast pairs

- color.ink on color.surface: minimum 4.5:1
- color.ink on color.bg: minimum 4.5:1
- color.ink-sub on color.surface: minimum 4.5:1
- color.ink-sub on color.bg: minimum 4.5:1
- color.surface on color.primary: minimum 4.5:1

### Reduced motion

Required.

### Foundation rules

- 색은 CSS 변수로만 쓴다. 숲 그린 토큰 여섯 개(primary·primary-dark·primary-light·bg·surface·text-muted)는 바꾸지 않는다.

- 숲 그린은 누를 수 있는 것과 고른 상태에만 쓴다. 맨 윗줄은 짙은 띠가 아니라 바탕색이다.

- 글자색은 ink 와 ink-sub 두 가지. 더 옅은 회녹색은 글자에 쓰지 않는다(대비 부족).

- 버터 옐로는 뜨친 신청·축하 창과 지도의 모임 핀에만 쓴다.

- 간격은 4·8·12·16·24·32 여섯 가지와 양옆 20 만 쓴다.

- 모서리는 12(단추·사진)·16(카드)·알약(꼬리표·얼굴) 세 가지.

- 그림자는 화면 위에 뜨는 창에만 쓴다. 카드에는 그림자·테두리를 넣지 않는다.
<!-- design-md:claim-end -->

<!-- design-md:section typography-assets -->
## 3. Typography & Assets

### Type roles

| Role | Usage | Size | Weight | Line height | Tracking |
|---|---|---|---|---|---|
| display | 화면 제목(마이·설정 같은 화면 이름) | 24px | 700 | 1.3 | -0.02em |
| title | 묶음 제목, 프로필의 닉네임 | 20px | 700 | 1.35 | -0.02em |
| headline | 카드 제목, 글쓴이 이름, 탭, 단추 글자 | 17px | 600 | 1.4 | -0.01em |
| body | 글 본문, 대화, 목록의 한 줄 | 17px | 400 | 1.6 | -0.01em |
| sub | 설명 한두 줄, 좋아요·댓글 숫자 | 15px | 400 | 1.5 | -0.01em |
| caption | 동네·단계·시간, 꼬리표, 아래 메뉴 이름 — 가장 작은 글자 | 13px | 500 | 1.4 | -0.01em |

### Assets

| Asset | Kind | Source status | License status | Source | Notes |
|---|---|---|---|---|---|
| ts-title | font | project-owned | not-required | docs/index.html 의 TS.svg | 털실체 — 맨 윗줄 제목에만(자동 변환). 본문·단추에는 쓰지 않는다. |

### Rules

- 글꼴은 기기 기본 글꼴을 쓴다(아이폰 Apple SD Gothic Neo · 안드로이드 Noto Sans KR). 새 글꼴 파일을 앱에 싣지 않는다.

- 글자 크기는 24·20·17·17·15·13 여섯 역할만 쓴다. 그 사이 값을 새로 만들지 않는다.

- 굵기는 400·600·700 세 가지만 쓴다.

- 13px 보다 작은 글자는 쓰지 않는다.

- 본문은 왼쪽 정렬, 줄 간격 1.6. 한글은 낱말 단위로 줄바꿈한다(word-break: keep-all).

- 한 화면에서 굵은 글자는 제목과 이름까지만. 본문 안에서 굵기로 꾸미지 않는다.

- 털실체는 맨 윗줄 제목에만 쓴다.

<!-- design-md:section components-states -->
## 4. Components & States

### Component: primary-button

**Semantics:** 한 화면에 하나만 두는 큰 버튼. 높이 48 이상, 가로를 가득 채운다.

- Anatomy: 글자
- Variants: 기본, 테두리만
- States: default, hover, focus-visible, disabled, loading, error, success
- Token references: color.primary, color.surface, radius.control, size.tap

- Interaction kind: interactive

#### State applicability

| State | Applicability | Reason |
|---|---|---|
| default | applicable |  |
| hover | not-applicable | 손으로 누르는 모바일 앱 화면이라 올려 두는 상태가 없다 |
| focus-visible | applicable |  |
| disabled | applicable |  |
| loading | applicable |  |
| error | applicable |  |
| success | applicable |  |

### Component: post-card

**Semantics:** 글 하나는 흰 판 한 장. 이름 한 줄과 보조 한 줄 아래에 본문이 화면 폭을 다 쓴다. 글 사이는 8 여백으로 나누고 세로선·구분선은 쓰지 않는다. 활동 레벨(Lv.)은 프로필에서만 보인다.

- Anatomy: 얼굴, 이름, 동네·단계·시간 한 줄, 본문, 사진, 모임·인증 상자, 좋아요·댓글·리포스트
- States: default
- Token references: color.surface, space.gutter, space.4, space.2, radius.control

- Interaction kind: interactive

#### State applicability

| State | Applicability | Reason |
|---|---|---|
| default | applicable |  |
| hover | not-applicable | 모바일 앱 화면 |
| focus-visible | applicable |  |
| disabled | not-applicable | 글 카드는 꺼지는 상태가 없다 |
| loading | not-applicable | 목록 전체가 불러오는 중을 보여 준다 |
| error | not-applicable | 오류는 한 줄 알림으로 알린다 |
| success | not-applicable | 결과는 숫자와 색으로 바로 보인다 |

### Component: list-card

**Semantics:** 마이·설정의 줄. 테두리 없는 흰 판 한 가지 모양만 쓴다(점선·실선 카드를 섞지 않는다).

- Anatomy: 그림 칸 40, 제목, 설명 한두 줄, 화살표 또는 스위치
- States: default
- Token references: color.surface, color.primary-soft, radius.card, space.4

- Interaction kind: interactive

#### State applicability

| State | Applicability | Reason |
|---|---|---|
| default | applicable |  |
| hover | not-applicable | 모바일 앱 화면 |
| focus-visible | applicable |  |
| disabled | not-applicable | 쓸 수 없는 줄은 보이지 않는다 |
| loading | not-applicable | 줄 단위로 불러오지 않는다 |
| error | not-applicable | 오류는 한 줄 알림으로 알린다 |
| success | not-applicable | 결과는 다음 화면에서 보인다 |

### Component: tabs

**Semantics:** 글자와 밑줄만으로 된 탭. 알약 바탕을 쓰지 않는다. 한 줄에 여섯 개까지.

- Anatomy: 글자, 고른 탭의 밑줄
- States: default
- Token references: color.ink, color.ink-sub, color.line, size.tap

- Interaction kind: interactive

#### State applicability

| State | Applicability | Reason |
|---|---|---|
| default | applicable |  |
| hover | not-applicable | 모바일 앱 화면 |
| focus-visible | applicable |  |
| disabled | not-applicable | 탭은 꺼지지 않는다 |
| loading | not-applicable | 탭 아래 목록이 불러오는 중을 보여 준다 |
| error | not-applicable | 오류는 목록 자리에 보인다 |
| success | not-applicable | 고른 상태가 곧 결과다 |

### Component: bottom-nav

**Semantics:** 아래 메뉴는 그림 아래에 이름(커뮤니티·지도·채팅·마이)을 붙인다. 메뉴의 개수와 순서는 바꾸지 않는다.

- Anatomy: 그림, 이름, 가운데 글쓰기 단추
- States: default
- Token references: color.ink, color.ink-sub, color.primary, color.surface

- Interaction kind: interactive

#### State applicability

| State | Applicability | Reason |
|---|---|---|
| default | applicable |  |
| hover | not-applicable | 모바일 앱 화면 |
| focus-visible | applicable |  |
| disabled | not-applicable | 메뉴는 꺼지지 않는다 |
| loading | not-applicable | 메뉴는 불러오지 않는다 |
| error | not-applicable | 메뉴에는 오류 상태가 없다 |
| success | not-applicable | 고른 상태가 곧 결과다 |

### Rules

- 한 줄 알림은 toast, 확인은 가운데 작은 창(왼쪽 취소·오른쪽 실행, 지우는 일은 빨강), 고르기·입력만 아래에서 올라오는 창 — 지금 앱의 창 규칙을 그대로 따른다.

- 큰 묶음과 그 안의 항목을 같은 꼬리표 모양으로 두지 않는다.

- 할 일 목록은 다음에 할 일 하나만 펼쳐 보이고, 끝낸 것은 접는다.

<!-- design-md:section layout-platforms -->
## 5. Layout & Platforms

### Responsive constraints

- Minimum supported width: 320px
- Reflow target: 200% zoom

### Layout rules

- 기준 폭은 420. 화면 양옆 여백은 20.

- 위에서 아래로 한 줄 흐름 — 제목, 탭, 내용, 아래 메뉴.

- 누르는 곳은 높이 48 이상, 서로 8 이상 떨어뜨린다.

- 맨 아래 붙는 줄은 기기 안전 영역(safe-area)만큼 띄운다.

- PC 웹용 넓은 화면은 따로 만들지 않는다. 패드·폴드의 넓은 화면은 지금 틀을 그대로 쓰고 글자·카드 규칙만 같게 한다.

### Platform: ios

- Lab 앱(kr.co.firmtech.knitneighbors.lab)에서만 켠다.
- 노치와 홈 막대 여백을 지킨다.

### Platform: web

- 웹에서는 주소에 ?edition=full 을 붙인 Lab 판에서만 켠다. 공개 웹 앱의 화면은 바꾸지 않는다.

<!-- design-md:section content-locales -->
## 6. Content & Locales

### Voice

- 해요체

- 짧게

- 한 문장에 한 가지

- 우리말 먼저

### Terminology

| Term | Preferred form |
|---|---|
| N단계 | 뜨개 실력. 'Lv.'는 활동 레벨에만 쓴다 |
| 댓글 | 댓글('답글'이 아니다) |
| 뜨친 | 맺어진 뜨개 친구. 'N팀'으로 센다 |
| 완성작품 인증 | 탭 이름의 짧은 '인증'은 그대로 |

### Locale: ko (supported)

- 낱말 가운데에서 줄을 바꾸지 않는다.
- 제목은 한 줄, 설명은 두 줄까지.
- 숫자와 단위는 붙여 쓴다(3단계, 2시간).

<!-- design-md:section governance -->
## 7. Governance

<!-- design-md:claim authority kind=project-system lang=en -->
### Authority

This document is the project design contract for the declared scope.
<!-- design-md:claim-end -->

<!-- design-md:claim application-priority order=prompt-fact,repository-fact,system-contract,reference-inspiration lang=en -->
### Application priority

1. Direct user instructions for the requested scope.
2. Repository facts.
3. This system contract.
4. Reference inspiration.
<!-- design-md:claim-end -->

<!-- design-md:claim unknowns policy=absent-at-smallest-unresolved-boundary lang=en -->
### Unknowns

Omit only the smallest unresolved value or group. Do not replace it with a plausible default.
<!-- design-md:claim-end -->

<!-- design-md:claim changes policy=review-record-validate-before-adoption lang=en -->
### Changes

Record, review, and validate changes before adoption.
<!-- design-md:claim-end -->

### Project priority details

1. 대표의 직접 지시

2. 저장소의 CLAUDE.md 와 확정된 시안

3. 이 문서

4. 다른 회사 디자인(참고만)

### Additional change rules

- 화면·색·문구가 바뀌는 일은 시안을 먼저 보이고 대표 확정 뒤에 만든다.

- 이 규칙은 Lab 판에서만 켠다. 공개 앱에 옮기는 것은 대표가 따로 정한다.

- 규칙을 바꿀 때는 이 문서와 Lab 용 CSS 를 같은 커밋에서 고친다.

### Decision provenance

- foundations.tokens.color.primary — repository-fact; value: {"$description":"누를 수 있는 것과 고른 상태에만 쓰는 숲 그린","$type":"color","$value":"#3E6B48"}; evidence: docs/index.html :root 의 숲 그린 토큰, CLAUDE.md 2절 색
- experience.summary — prompt-fact; value: "knitup 은 뜨개 하는 이웃을 만나는 동네 앱이다. 화면은 뜨개 책처럼 차분하고 글자가 크며, 한 화면에서 할 일은 하나다. 지금 앱은 글자 크기 40여 가지·카드 모양 여러 가지가 섞여 복잡하게 느껴진다는 회원 의견이 있어, 색은 그대로 두고 글꼴과 배치 규칙을 다시 잡는다."; evidence: 대표 2026-12-15: 지금 디자인을 회원들이 복잡하게 느낀다 · 글꼴·배치 규칙을 새로
- identity.scope — prompt-fact; value: "knitup Lab 판(KN_EDITION full)의 모바일 앱 화면 — 공개 앱(meet)에는 적용하지 않는다"; evidence: 대표 2026-12-15: 지금 앱(main)에는 절대 적용하지 말고 Lab 같은 따로 된 버전에만
- typography_assets.roles.3.size — agent-proposed-greenfield-decision; value: "17px"; evidence: docs/index.html 의 글자 크기 40여 가지(가장 많이 쓰는 값 12.5px)를 세어 본 결과, resources/mockups/design_refresh_v1/compare.png
- typography_assets.rules.0 — repository-fact; value: "글꼴은 기기 기본 글꼴을 쓴다(아이폰 Apple SD Gothic Neo · 안드로이드 Noto Sans KR). 새 글꼴 파일을 앱에 싣지 않는다."; evidence: docs/index.html body 의 font-family(기기 기본 글꼴)
- foundations.tokens.space.gutter — agent-proposed-greenfield-decision; value: {"$description":"화면 양옆 여백","$type":"dimension","$value":"20px"}; evidence: resources/mockups/design_refresh_v1/lab-design.css
- foundations.tokens.radius.card — agent-proposed-greenfield-decision; value: {"$description":"카드","$type":"dimension","$value":"16px"}; evidence: docs/index.html 의 모서리 값 20가지를 세어 본 결과
- components_states.rules.2 — agent-proposed-greenfield-decision; value: "할 일 목록은 다음에 할 일 하나만 펼쳐 보이고, 끝낸 것은 접는다."; evidence: resources/mockups/design_refresh_v1/compare.png
- layout_platforms.rules.0 — repository-fact; value: "기준 폭은 420. 화면 양옆 여백은 20."; evidence: CLAUDE.md 6절 시안 규칙(420px)
- layout_platforms.rules.4 — repository-fact; value: "PC 웹용 넓은 화면은 따로 만들지 않는다. 패드·폴드의 넓은 화면은 지금 틀을 그대로 쓰고 글자·카드 규칙만 같게 한다."; evidence: CLAUDE.md 7절 PC 웹용 넓은 화면은 만들지 않는다
- content_locales.voice.0 — repository-fact; value: "해요체"; evidence: CLAUDE.md 1절(해요체)·6절 말
- experience.design_direction.2 — verified-reference-inspiration; value: "여백이 넉넉한"; evidence: oh-my-design 레퍼런스 karrot · toss (2026-12-15 읽음) — 본문 크기와 여백으로 묶는 방식, 기기 기본 글꼴만 참고. 색·부품 값은 가져오지 않음
