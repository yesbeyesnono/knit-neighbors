// 뜨개 카페 배치(2026-12-31 대표) — 평면도(plan.mjs)와 3D(lodge.js)가 이 값 하나를 함께 쓴다. x 오른쪽 · z 입구 쪽
export const season = 'winter'; // 창밖과 마당의 계절: 'winter'(눈) · 'spring'(벚꽃) — 이 값 하나만 바꾼다
export const night = true; // 창밖은 언제나 밤(2026-12-31 대표) — 낮밤 단추는 없다
export const W = 11.6, Z0 = -9, Z1 = 7, H = 4.6, AP = 7.2, CH = 3.9; // CH = 실내 천장(낮고 평평하게)
const P = Math.PI, A = (x, z, ry, c) => ({ x, z, ry, c, r: 0.46, soft: true });
const C = { olive: '#6F7650', camel: '#B08150', rust: '#B5603A' };
// 창가: 등받이 있는 2인용 소파가 창을 바라본다(2026-12-31 대표). 창턱 밑에 낮은 선반 탁자, 그 사이로 드나든다
const win = (z, c) => ({ nm: '창가', n: 2, label: '창가 2인', x: -5.2, z, hx: 0.2, hz: 0.8, win: true, c, seats: [0.41, -0.41].map(e => ({ x: -3.85, z: z + e, ry: -P / 2, c, r: 0.3, soft: true, win: true })) });
// 넷이 둘러앉는 소파: 낮은 네모 탁자 양쪽에 둘씩
const fourX = (x, z, a, b, nm) => ({ nm, n: 4, label: '4인', x, z, hx: 0.55, hz: 0.72, seats: [A(x - 1.22, z - 0.56, P / 2, a), A(x - 1.22, z + 0.56, P / 2, b), A(x + 1.22, z - 0.56, -P / 2, b), A(x + 1.22, z + 0.56, -P / 2, a)] });
// 초록 벽: 벽을 따라 긴 소파, 맞은편은 1인 소파
const wall = (z, c) => ({ nm: '초록 벽', n: 2, label: '2인', x: 3.92, z, hx: 0.3, hz: 0.3, seats: [{ x: 4.92, z, ry: -P / 2, c: C.rust, r: 0.3, soft: true, bench: true }, A(2.96, z, P / 2, c)] });
export const bench = { x0: 4.5, x1: 5.42, z0: -3.95, z1: -0.05 };
export const windows = [-3.7, -0.35, 3.0]; // 왼쪽 창 = 창가 자리
export const groups = [
  { nm: '긴 탁자', n: 6, label: '긴', x: 0, z: 0.4, hx: 0.66, hz: 1.75, long: true, seats: [-1, 1].flatMap(e => [0, 1, 2].map(i => ({ x: e * 1.14, z: -0.75 + i * 1.15, ry: -e * P / 2, r: 0.28 }))) },
  fourX(-2.3, -6.95, C.olive, C.camel, '큰 창 앞'), fourX(2.6, -6.95, C.olive, C.rust, '큰 창 앞'), wall(-3.1, C.olive), wall(-0.9, C.olive),
  win(windows[0], C.camel), win(windows[1], C.olive), win(windows[2], C.camel)];
export const loves = groups.filter(g => g.win).map(g => [-4.29, -3.38, g.z - 0.95, g.z + 0.95]); // 2인용 소파가 놓인 바닥
export const boxes = [ // 이름 · x0 x1 z0 z1
  ['그림 벽', -1.55, 0.35, -3.7, -3.4], ['나눔 선반', 0.35, 1.7, -3.75, -3.35], ['나눔 선반', 4.3, 5.5, -4.5, -4.1], ['옷걸이', -3.9, -2.9, 6.25, 6.65], ['거울', -2.4, -1.35, 6.4, 6.7]];
export const plants = [[-5.0, -8.2, 1.25], [5.1, 0.45, 0.9], [5.15, 6.35, 1.0]]; // x z 크기(반지름 0.3)
export const board = { x: 5.42, z: 3.5, y: 2.3, w: 1.25, gap: 0.17 };  // 모임 공지 벽(들어와서 오른쪽) — 앱 공지 카드 모양 포스터, 비율 340:446
export const sale = { z: 5.42, y: 2.38, w: 1.72, style: 'b' };  // 레벨업쿠션 포스터(들어와서 왼쪽 벽, 창 다음) — 모임 포스터와 같은 340:446, style = 포스터 안(2안 'b' 로 확정 — 아래쪽 색은 허리벽 나무색)
