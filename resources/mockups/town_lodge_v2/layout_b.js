// 뜨개 카페 배치(2026-12-31 대표) — 평면도(plan.mjs)와 3D(lodge.js)가 이 값 하나를 함께 쓴다. x 오른쪽 · z 입구 쪽
export const W = 11.6, Z0 = -9, Z1 = 7, H = 4.6, AP = 7.2, CH = 3.9; // CH = 실내 천장(낮고 평평하게)
const P = Math.PI, A = (x, z, ry, c) => ({ x, z, ry, c, r: 0.46, soft: true });
const C = { olive: '#6F7650', camel: '#B08150', rust: '#B5603A' };
// 창가 둘씩: 마주 보는 코듀로이 1인 소파
const pair = (x, z, a, b, nm) => ({ nm, n: 2, label: '2인', x, z, hx: 0.34, hz: 0.34, seats: [A(x, z - 0.98, 0, a), A(x, z + 0.98, P, b)] });
// 넷이 둘러앉는 소파: 낮은 네모 탁자 양쪽에 둘씩
const fourX = (x, z, a, b, nm) => ({ nm, n: 4, label: '4인', x, z, hx: 0.55, hz: 0.72, seats: [A(x - 1.22, z - 0.56, P / 2, a), A(x - 1.22, z + 0.56, P / 2, b), A(x + 1.22, z - 0.56, -P / 2, b), A(x + 1.22, z + 0.56, -P / 2, a)] });
// 초록 벽: 벽을 따라 긴 소파, 맞은편은 1인 소파
const wall = (z, c) => ({ nm: '초록 벽', n: 2, label: '2인', x: 3.92, z, hx: 0.3, hz: 0.3, seats: [{ x: 4.92, z, ry: -P / 2, c: C.rust, r: 0.3, soft: true, bench: true }, A(2.96, z, P / 2, c)] });
export const bench = { x0: 4.5, x1: 5.42, z0: -4.4, z1: 0.0 };
export const groups = [
  { nm: '모임 자리', n: 8, label: '8인 모임 자리', x: 0, z: -1.1, hx: 0.72, hz: 1.7, rug: true, seats: [...[-1, 1].flatMap(e => [-1.05, 0, 1.05].map((q, i) => A(e * 1.42, -1.1 + q, -e * P / 2, i % 2 ? C.camel : C.olive))), A(0, -3.5, 0, C.camel), A(0, 1.3, P, C.camel)] },
  { nm: '긴 탁자', n: 6, label: '긴', x: -0.8, z: -6.78, hx: 1.8, hz: 0.5, long: true, seats: [-1, 1].flatMap(e => [-1.15, 0, 1.15].map(q => ({ x: -0.8 + q, z: -6.78 + e * 0.95, ry: 0, r: 0.28 }))) },
  fourX(3.4, -6.9, C.olive, C.rust, '큰 창 앞'), wall(-3.7, C.olive), wall(-2.2, C.olive), wall(-0.7, C.olive),
  pair(-4.7, -5.4, C.camel, C.olive, '창가'), pair(-4.7, -1.9, C.olive, C.olive, '창가'), pair(-4.7, 1.3, C.olive, C.camel, '창가')];
export const boxes = [ // 이름 · x0 x1 z0 z1
  ['그림 벽', -0.95, 0.95, -4.95, -4.65], ['나눔 선반', -2.3, -0.95, -5.0, -4.6], ['나눔 선반', 0.95, 2.3, -5.0, -4.6], ['나눔 선반', 4.15, 5.5, -5.1, -4.7], ['실 선반', -5.5, -5.0, 4.1, 6.4], ['옷걸이', -5.4, -4.9, 2.95, 3.85], ['거울', -2.3, -1.25, 6.4, 6.7]];
export const plants = [[-5.0, -8.2, 1.25], [5.1, 0.6, 1], [5.05, 6.2, 1.15], [1.75, 6.25, 0.9], [-3.5, 6.2, 0.8]]; // x z 크기(반지름 0.3)
export const board = { x: 5.42, z: 3.1, w: 3.5, h: 2.1, y: 2.15 };  // 모임 공지 벽(들어와서 오른쪽)
