// 시안용 자료. 닉네임·가게 이름은 모두 지어낸 것.
// 작품 사진 주소는 works.local.js(저장소에 올리지 않음)에서 붙인다 — 없으면 그려 낸 무늬로 보인다.
const T = (pattern, c1, c2, c3) => ({ pattern, c1, c2, c3 });

// fit = 옷 모양(시안에서는 이름을 보고 손으로 정함 — 실제로는 승인할 때 고름)
// crop = 사진 가운데 정사각형에서 편물이 보이는 곳 [x, y, w, h]
export const ITEMS = [
  { id: 's1', kind: 'top', type: 'sweater', name: '페어아일 요크 스웨터', maker: '솜사탕', took: '3주', yarn: '울 100% · 6볼', lv: 4, pat: 55, kit: 62000, likes: 41, tex: T('fairisle', '#D9CBD6', '#F3EBDD', '#C7A58C'), crop: [0.08, 0.1, 0.8, 0.68], crop2: [0.15, 0.3, 0.4, 0.18], ribCrop: [0.2, 0.68, 0.5, 0.08] },
  { id: 's2', kind: 'top', type: 'sweater', fit: { wide: 1, neck: 'turtle' }, name: '블루 케이블 스웨터', maker: '모과', took: '한 달', yarn: '메리노 · 9볼', lv: 5, pat: 60, kit: 74000, likes: 37, tex: T('cable', '#5B7FD6'), crop: [0.05, 0.05, 0.9, 0.85], crop2: [0.1, 0.3, 0.4, 0.4] },
  { id: 's4', kind: 'top', type: 'cardigan', fit: { len: 'long', neck: 'v' }, name: '그레이 아란 가디건', maker: '보리차', took: '한 달', yarn: '울 혼방 · 10볼', lv: 5, pat: 60, kit: 79000, likes: 52, tex: T('cable', '#7C8794'), crop: [0.22, 0.12, 0.56, 0.75], crop2: [0.25, 0.3, 0.2, 0.4], ribCrop: [0.25, 0.86, 0.5, 0.1] },
  { id: 's6', kind: 'top', type: 'cardigan', fit: { len: 'crop', sleeve: 'puff' }, name: '파스텔 페어아일 가디건', maker: '달무리', took: '더 오래', yarn: '소프트 울 · 색 7가지', lv: 5, pat: 65, kit: 88000, likes: 68, tex: T('fairisle', '#EADFE6', '#8E7A99', '#F2D98A'), crop: [0.12, 0.16, 0.7, 0.72], crop2: [0.15, 0.4, 0.25, 0.3], base: '#E9DDE4' },
  { id: 's8', kind: 'top', type: 'cardigan', fit: { sleeve: 'bell' }, name: '아이보리 방울 가디건', maker: '콩떡', took: '3주', yarn: '코튼 울 · 8볼', lv: 4, pat: 50, kit: 66000, likes: 33, tex: T('net', '#F1E8D3', '#E4D8BC'), crop: [0.1, 0.12, 0.85, 0.68], crop2: [0.15, 0.4, 0.3, 0.3] },
  { id: 's9', kind: 'top', type: 'cardigan', fit: { neck: 'v' }, name: '민트 가디건', maker: '나', took: '2주', yarn: '메리노 · 6볼', lv: 3, pat: 40, kit: 54000, likes: 18, tex: T('plain', '#9DB8A4'), crop: [0.2, 0.14, 0.48, 0.72], crop2: [0.3, 0.4, 0.25, 0.3], ribCrop: [0.3, 0.74, 0.3, 0.05] },
  { id: 's3', kind: 'top', type: 'sweater', fit: { neck: 'collar' }, name: '차콜 카라 스웨터', maker: '밤톨', took: '3주', yarn: '울 캐시미어 · 7볼', lv: 4, pat: 50, kit: 82000, likes: 29, tex: T('plain', '#5E6676'), crop: [0.12, 0.12, 0.7, 0.82], crop2: [0.2, 0.5, 0.3, 0.3] },
  { id: 's5', kind: 'top', type: 'cardigan', fit: { len: 'long', neck: 'v', wide: 1 }, name: '크림 꽈배기 가디건', maker: '유자', took: '한 달', yarn: '울 100% · 9볼', lv: 5, pat: 60, kit: 76000, likes: 47, tex: T('cable', '#EDE6D2'), crop: [0.24, 0.3, 0.5, 0.42], crop2: [0.26, 0.34, 0.2, 0.3] },

  { id: 'h3', kind: 'hat', name: '핑크 청키 비니', maker: '나', took: '하루', yarn: '청키 울 · 1볼', lv: 2, pat: 25, kit: 21000, likes: 22, noPom: true, tex: T('garter', '#F29BC0'), crop: [0.25, 0.06, 0.5, 0.36], brim: [0.2, 0.47, 0.6, 0.13] },
  { id: 'h5', kind: 'hat', name: '눈꽃 페어아일 비니', maker: '새벽달', took: '1주', yarn: '울 · 색 4가지', lv: 4, pat: 35, kit: 32000, likes: 58, pom: '#E8DDC2', tex: T('fairisle', '#A9C0E0', '#D8262B', '#F1E8D3'), crop: [0.3, 0.26, 0.6, 0.36], brim: [0.2, 0.74, 0.6, 0.18] },
  { id: 'h6', kind: 'hat', fit: { hat: 'pixie' }, name: '노랑 요정 모자', maker: '잣송이', took: '하루', yarn: '코튼 · 1볼', lv: 2, pat: 20, kit: 18000, likes: 26, pom: '#F2CF45', tex: T('garter', '#F2CF45'), crop: [0.41, 0.19, 0.14, 0.1] },
  { id: 'h4', kind: 'hat', fit: { hat: 'bucket' }, name: '꽃무늬 코바늘 버킷햇', maker: '라떼', took: '1주', yarn: '코튼 · 2볼', lv: 3, pat: 30, kit: 26000, likes: 31, noPom: true, tex: T('net', '#CFC3AC', '#BDB098'), crop: [0.25, 0.1, 0.6, 0.6], brim: [0.1, 0.76, 0.5, 0.14] },

  { id: 'c1', kind: 'scarf', name: '아가일 목도리', maker: '보리차', took: '2주', yarn: '울 · 색 3가지', lv: 4, pat: 35, kit: 38000, likes: 44, tex: T('check', '#F3B9B4', '#7B3F2E'), crop: [0.33, 0.55, 0.35, 0.4] },
  { id: 'c4', kind: 'scarf', name: '올리브 프린지 목도리', maker: '나', took: '1주', yarn: '청키 울 · 3볼', lv: 2, pat: 25, kit: 33000, likes: 15, tex: T('plain', '#5C6B2E'), crop: [0.05, 0.5, 0.7, 0.4] },
  { id: 'c5', kind: 'scarf', name: '무지개 줄무늬 목도리', maker: '달무리', took: '2주', yarn: '삭스 얀 · 2볼', lv: 3, pat: 30, kit: 36000, likes: 39, tex: T('stripe', '#5A4FA0', '#E3C36A'), crop: [0.36, 0.06, 0.24, 0.3] },
  { id: 'c3', kind: 'scarf', name: '하늘색 목도리', maker: '콩떡', took: '1주', yarn: '알파카 · 3볼', lv: 2, pat: 20, kit: 34000, likes: 21, tex: T('plain', '#A9B8D6'), crop: [0.1, 0.1, 0.6, 0.5] },
  { id: 'c2', kind: 'scarf', name: '블루 뭉게 목도리', maker: '모과', took: '1주', yarn: '모헤어 · 2볼', lv: 3, pat: 25, kit: 41000, likes: 27, tex: T('garter', '#7DA4DD'), crop: [0.1, 0.1, 0.8, 0.8] },

  { id: 'b4', kind: 'bag', name: '깅엄 복주머니', maker: '나', took: '1주', yarn: '코튼 · 색 3가지', lv: 3, pat: 25, kit: 24000, likes: 19, tex: T('check', '#F3D9DC', '#1E2A24'), crop: [0.35, 0.3, 0.42, 0.48] },
  { id: 'b1', kind: 'bag', name: '방안뜨기 네트백', maker: '솜사탕', took: '2주', yarn: '레이스 코튼 · 2볼', lv: 4, pat: 35, kit: 29000, likes: 36, tex: T('net', '#E6DCC6', '#CFC3A8'), crop: [0.15, 0.45, 0.6, 0.4] },
  { id: 'b2', kind: 'bag', name: '보더 파우치', maker: '유자', took: '하루', yarn: '코튼 · 자투리 실', lv: 2, pat: 20, kit: 19000, likes: 24, tex: T('stripe', '#D8C6A6', '#B79AD6'), crop: [0.2, 0.45, 0.5, 0.4] },
  { id: 'b3', kind: 'bag', name: '라피아 토트', maker: '라떼', took: '1주', yarn: '라피아 · 4볼', lv: 3, pat: 35, kit: 42000, likes: 30, tex: T('garter', '#C9A66B'), crop: [0.05, 0.36, 0.6, 0.5] },
];
export const I = Object.fromEntries(ITEMS.map(i => [i.id, i]));
const fit = (top, hat, scarf, bag) => ({ top: I[top], hat: I[hat], scarf: I[scarf], bag: I[bag] });

export const ME = { name: '나', level: 3, coins: 120, mine: ['s9', 'h3', 'c4', 'b4'], look: { skin: '#FBE3D0', hair: '#4A3A30', hairStyle: 'bob', pants: '#59657A', shoes: '#F7F3EA' }, outfit: { top: 's9', bag: 'b4' } };

export const NPCS = [
  { id: 'n1', name: '솜사탕', lv: 4, look: { skin: '#FBE3D0', hair: '#6B4A3A', hairStyle: 'long', pants: '#7A6A5A' }, outfit: fit('s1', null, null, 'b1'), at: [6, 9], lines: ['요크 무늬 뜰 때 실 당김만 조심하면 돼요', '오늘 공방 모임 가세요?', '이 스웨터 3주 걸렸어요 ㅎㅎ'] },
  { id: 'n2', name: '모과', lv: 5, look: { skin: '#F4D3B8', hair: '#2E2A28', hairStyle: 'bun', pants: '#3F4756' }, outfit: fit('s2', null, 'c2', null), at: [-8, 6], lines: ['꽈배기는 보조 바늘 없이도 떠져요', '블루 실 색이 사진보다 예뻐요'] },
  { id: 'n3', name: '보리차', lv: 5, look: { skin: '#FBE3D0', hair: '#8A6A4A', hairStyle: 'pony', pants: '#4E5A4A' }, outfit: fit('s4', null, 'c1', null), at: [-11, -7], lines: ['아가일은 실 꼬임 정리가 반이에요', '가디건 단추는 나무 단추가 잘 어울려요'] },
  { id: 'n4', name: '달무리', lv: 5, look: { skin: '#FADCC8', hair: '#3A2F2A', hairStyle: 'twin', pants: '#6A5A78' }, outfit: fit('s6', null, 'c5', null), at: [10, -8], lines: ['색 일곱 가지 썼어요!', '런웨이 이번 주 주제가 겨울 모자래요'] },
  { id: 'n5', name: '콩떡', lv: 4, look: { skin: '#FBE3D0', hair: '#5B4636', hairStyle: 'bob', pants: '#8A7A66' }, outfit: fit('s8', null, 'c3', null), at: [3, -12], lines: ['방울뜨기 은근 재미있어요', '카페에서 같이 뜨실 분~'] },
  { id: 'n6', name: '새벽달', lv: 4, look: { skin: '#F4D3B8', hair: '#2E2A28', hairStyle: 'long', pants: '#3F4756' }, outfit: fit('s3', 'h5', null, null), at: [-4, 12], lines: ['눈꽃 무늬는 도안 보면 금방이에요', '모자 뜨면 겨울이 기다려져요'] },
  { id: 'n7', name: '잣송이', lv: 2, look: { skin: '#FBE3D0', hair: '#7A5A3A', hairStyle: 'bob', pants: '#6B7A8A' }, outfit: fit(null, 'h6', null, 'b2'), at: [13, 3], lines: ['저 뜨개 시작한 지 한 달이에요', '요정 모자는 하루면 떠요!'] },
  { id: 'n8', name: '라떼', lv: 3, look: { skin: '#FADCC8', hair: '#4A3A30', hairStyle: 'pony', pants: '#7A6A5A' }, outfit: fit('s5', 'h4', null, 'b3'), at: [-13, 1], lines: ['코바늘 버킷햇 여름에도 써요', '라피아는 손이 좀 아파요 ㅎㅎ'] },
];
export const STUDIO_NPCS = [
  { id: 'a1', name: '숲길 작가', tag: 'author', lv: 5, look: { skin: '#FBE3D0', hair: '#3A2F2A', hairStyle: 'bun', pants: '#4E5A4A' }, outfit: fit('s5', null, 'c1', null), seat: 0 },
  { id: 'g1', name: '유자', lv: 4, look: { skin: '#F4D3B8', hair: '#6B4A3A', hairStyle: 'long', pants: '#59657A' }, outfit: fit('s1', null, null, null), seat: 2 },
  { id: 'g2', name: '밤톨', lv: 4, look: { skin: '#FBE3D0', hair: '#2E2A28', hairStyle: 'bob', pants: '#3F4756' }, outfit: fit('s3', 'h3', null, null), seat: 3 },
  { id: 'g3', name: '보늬밤', lv: 2, look: { skin: '#FADCC8', hair: '#8A6A4A', hairStyle: 'twin', pants: '#7A6A5A' }, outfit: fit('s8', null, null, null), seat: 5 },
];
export const CAFE_NPCS = [
  { id: 'k1', name: '단팥', lv: 3, look: { skin: '#FBE3D0', hair: '#5B4636', hairStyle: 'pony', pants: '#6A5A78' }, outfit: fit('s6', null, null, null), seat: 0 },
  { id: 'k2', name: '우유', lv: 2, look: { skin: '#F4D3B8', hair: '#3A2F2A', hairStyle: 'long', pants: '#59657A' }, outfit: fit('s2', 'h6', null, null), seat: 1 },
  { id: 'k3', name: '모카', lv: 4, look: { skin: '#FBE3D0', hair: '#2E2A28', hairStyle: 'bob', pants: '#4E5A4A' }, outfit: fit('s4', null, 'c4', null), seat: 9 },
];
export const QNA = [
  { q: '소매 코 줍기가 자꾸 구멍 나요', a: '겨드랑이 쪽에서 코를 한두 개 더 주운 다음, 다음 단에서 모아뜨기로 줄여 보세요. 구멍이 싹 사라져요.' },
  { q: '게이지가 도안보다 촘촘해요', a: '바늘을 0.5mm 올려서 10cm 스와치를 다시 떠 보세요. 세탁 후에 재는 게 정확해요.' },
  { q: '꽈배기 교차 방향이 헷갈려요', a: '보조 바늘을 앞에 두면 왼쪽 위, 뒤에 두면 오른쪽 위예요. 마커로 단마다 표시해 두면 편해요.' },
];
export const CHAT_REPLY = ['와 그 가디건 직접 뜨신 거예요?', '반가워요 🧶', '오늘 뭐 뜨세요?', '도안 어디서 보셨어요?', 'ㅎㅎ 저도요!', '런웨이 같이 가요'];

const R = 31, bp = deg => ({ x: Math.round(Math.sin(deg * Math.PI / 180) * R * 10) / 10, z: Math.round(Math.cos(deg * Math.PI / 180) * R * 10) / 10 });
export const WORLD = {
  buildings: [
    { id: 'studio', name: '숲길 공방', sub: '작가와 함께 뜨는 모임', ...bp(128), wall: '#F3E6D3', roof: '#7FA58C', awn: ['#3E6B48', '#F3F1EA'], sign: '#22362A', live: '모임 중 · 4명', action: '공방 들어가기', desc: '지금 모임 중 · 대바늘 가디건' },
    { id: 'yarn', name: '털실 상점', sub: '브랜드가 입점하는 자리', ...bp(180), w: 12, wall: '#EEF1E6', roof: '#C98F7B', awn: ['#C98F7B', '#F3F1EA'], sign: '#3E6B48', action: '실 가게 들어가기', desc: '실 · 키트 · 집으로 배송' },
    { id: 'cafe', name: '뜨개 카페', sub: '아무 자리에나 앉아 함께 뜨기', ...bp(232), wall: '#F6E7DC', roof: '#D9A75C', awn: ['#D9A75C', '#fff'], sign: '#8A5A3A', live: '7명 뜨는 중', action: '카페 들어가기', desc: '수다 떨며 함께 뜨기' },
    { id: 'books', name: '도안 서점', sub: '이웃의 작품을 도안으로', ...bp(64), wall: '#E6ECF3', roof: '#8E9CC0', awn: ['#5F6FA0', '#F3F1EA'], sign: '#3A4668', action: '도안 구경하기', desc: '작품 도안 · 실타래로 구매' },
    { id: 'closet', name: '내 옷장', sub: '인증한 작품을 입어요', ...bp(296), wall: '#F3E3EC', roof: '#B58BB0', awn: ['#B58BB0', '#fff'], sign: '#6A4A6A', action: '옷장 들어가기', desc: '완성작품 인증 = 내 옷' },
  ],
  streets: [   // 광장에서 뻗어 나가는 길. 가게 이름은 모두 지어낸 것
    { id: 'studio', type: 'studio', name: '공방 거리', sub: '작가 공방 8곳', deg: 96, col: '#3E6B48', shops: ['모루 공방', '실타래 작업실', '코바늘 다락', '한코 공방', '물레 공방', '꽈배기 작업실', '단추 공방', '보풀 공방'] },
    { id: 'cafe', type: 'cafe', name: '뜨개 카페 거리', sub: '함께 뜨는 카페 8곳', deg: 264, col: '#8A5A3A', shops: ['한 단 카페', '뜨개 다방', '코코아 뜨개', '실 감는 오후', '담요 카페', '차와 바늘', '느린 카페', '털모자 다방'] },
    { id: 'yarn', type: 'yarn', name: '실 가게 거리', sub: '실 브랜드 8곳', deg: 330, col: '#C0604A', shops: ['포근 털실', '양털 구름', '색실 창고', '메리노 상회', '면사 가게', '타래 상점', '바늘과 실', '모헤어 하우스'] },
    { id: 'home', type: 'home', name: '우리 집 골목', sub: '내 집 · 이웃의 집', deg: 32, col: '#6A4A6A', shops: ['내 집', '솜사탕네', '모과네', '보리차네', '달무리네', '콩떡네', '새벽달네', '라떼네'] },
  ],
  runway: { title: '연말 갈라 런웨이', sub: '주제 · 올해 내가 뜬 옷' },
  studio: { name: '숲길 공방', board: '오늘의 모임', boardSub: '대바늘 가디건 · 소매 줍기' },
  yarnShop: { name: '털실 상점', tag: '집어서 담으면 집으로 배송' },
  cafe: { name: '뜨개 카페', tag: '오늘도 한 단씩' },
  yarns: (() => {
    const lines = [['포근 메리노', 8900, '메리노 울 100% · 50g · 대바늘 4mm'], ['보송 코튼', 5400, '면 100% · 50g · 코바늘 5호'], ['몽글 모헤어', 12800, '키드 모헤어 · 25g · 대바늘 3.5mm'], ['든든 청키', 9800, '울 혼방 · 100g · 대바늘 8mm']];
    const cols = [['크림', '#F3EBDD'], ['버터', '#F6D58A'], ['살구', '#F4B79A'], ['장미', '#E58FA0'], ['벽돌', '#C0604A'], ['라일락', '#B9A7D9'], ['하늘', '#9FC4E8'], ['바다', '#4F78C0'], ['민트', '#9DCDB4'], ['숲', '#3E6B48'], ['모래', '#C9B08A'], ['먹', '#3A3F45']];
    return lines.flatMap(([ln, price, spec], r) => cols.map(([cn, color], c) => ({ id: `y${r}_${c}`, name: `${ln} · ${cn}`, line: ln, color, price, spec })));
  })(),
  kits: [
    { id: 'k1', name: '첫 목도리 키트', price: 24000, desc: '청키 실 3볼 + 8mm 바늘 + 도안', tex: T('garter', '#C98F7B') },
    { id: 'k2', name: '줄무늬 비니 키트', price: 21000, desc: '메리노 2볼 + 도안', tex: T('stripe', '#3E6B48', '#F3F1EA') },
    { id: 'k3', name: '페어아일 장갑 키트', price: 32000, desc: '색실 4가지 + 도안', tex: T('fairisle', '#4F78C0', '#F3F1EA', '#F6D58A') },
    { id: 'k4', name: '네트백 키트', price: 19000, desc: '코튼 2볼 + 코바늘 + 도안', tex: T('net', '#F3EBDD', '#D9CDB4') },
    { id: 'k5', name: '꽈배기 조끼 키트', price: 46000, desc: '울 5볼 + 도안 + 단추', tex: T('cable', '#EDE6D2') },
  ],
  patterns: ITEMS,
};
export const CHARGE = [{ n: 100, won: 1200 }, { n: 500, won: 5900, bonus: 25 }, { n: 1200, won: 12900, bonus: 100, best: true }, { n: 3000, won: 29900, bonus: 400 }];

// 지역 마을(이름은 모두 지어낸 것). rooms = [지금 인원, 한마디] — 인원 한도는 없고, 붐비면 방이 늘어난다
export const REGIONS = [
  { id: 'santa', xmas: true, name: '산타 마을', short: '산타 마을', plaza: '큰 트리 광장', sub: '성탄절 타운 · 12월 21일~25일', online: 64, studios: 0, cafes: 12, meets: 2, live: [['cafe', '눈꽃 마을', '눈 덮인 천막 네 곳', 9], ['cafe', '산타 공방', '선물 상자 천막 네 곳', 12], ['cafe', '오로라 언덕', '별빛 천막 네 곳', 7]], col: '#B8402F', join: 1, rooms: [[64, '']], ground: '#F2F6FA',
    sky: [[0, '#0B1230'], [0.3, '#1B2A5C'], [0.46, '#3F4E86'], [0.53, '#C9869A'], [0.57, '#F3C9A8'], [1, '#DDE6F0']],
    b: { studio: ['작가의 오두막', '초청 작가와 함께 뜨기'], yarn: ['knitup 매거진 상점', '레벨업 쿠션 성탄 특별 할인'], cafe: ['벽난로 카페', '수다 떨며 함께 뜨기'], books: ['선물 우체국', '소소한 선물과 이벤트'] },
    names: ['루돌프', '눈송이', '순록', '오로라', '전나무', '방울', '썰매', '북극성'] },
  { id: 'seoul', name: '서울 성수 마을', short: '성수 마을', plaza: '실타래 광장', sub: '공방 12곳 · 오늘 모임 5개', online: 186, studios: 12, cafes: 6, meets: 5, live: [['cafe', '한 단 카페', '목도리 함께 뜨기', 9], ['studio', '숲길 공방', '아란 무늬 수업', 6], ['cafe', '감는 오후', '자유 뜨개', 11], ['yarn', '털실 상점', '겨울 실 구경 모임', 4], ['studio', '코바늘 작업실', '모티브 블랭킷', 5]], col: '#C98F7B', join: 2, rooms: [[118, ''], [68, '뜨친 2명이 있어요']], ground: '#BCD9A4',
    sky: [[0, '#6FB7E6'], [0.38, '#A9D6EE'], [0.5, '#E4F1F2'], [0.56, '#F3EEDC'], [1, '#F3EEDC']],
    b: { studio: ['숲길 공방', '작가와 함께 뜨는 모임'], yarn: ['털실 상점', '브랜드가 입점하는 자리'], cafe: ['뜨개 카페', '아무 자리에나 앉아 함께 뜨기'], books: ['도안 서점', '이웃의 작품을 도안으로'] } },
  { id: 'jeju', name: '제주 마을', short: '제주 마을', plaza: '돌담 광장', sub: '공방 4곳 · 오늘 모임 2개', online: 31, studios: 4, cafes: 2, meets: 2, live: [['cafe', '돌담 카페', '바다 보며 뜨기', 7], ['studio', '귤밭 공방', '귤색 모자 뜨기', 5]], col: '#F2A23A', join: 1, rooms: [[31, '뜨친 1명이 있어요']], ground: '#CFE0A0', sea: true,
    sky: [[0, '#3FA9E8'], [0.38, '#8FD6F2'], [0.5, '#DDF4F2'], [0.56, '#F3F0DC'], [1, '#F3F0DC']],
    b: { studio: ['귤밭 공방', '제주 작가의 모임'], yarn: ['바람 털실', '제주 실 가게'], cafe: ['돌담 카페', '바다 보며 함께 뜨기'], books: ['올레 도안 서점', '이웃의 작품을 도안으로'] },
    names: ['한라봉', '돌담', '유채', '오름', '감귤', '바당', '동백', '올레'] },
  { id: 'gangneung', name: '강릉 마을', short: '강릉 마을', plaza: '솔향 광장', sub: '공방 3곳 · 오늘 모임 1개', online: 24, studios: 3, cafes: 2, meets: 1, live: [['cafe', '솔향 카페', '커피 한 잔과 양말 뜨기', 6]], col: '#5F8FC0', join: 1, rooms: [[24, '']], ground: '#B4D4AE', sea: true,
    sky: [[0, '#6E9FDC'], [0.36, '#C9D6EE'], [0.5, '#F6DCCB'], [0.56, '#F7EBDD'], [1, '#F7EBDD']],
    b: { studio: ['솔숲 공방', '강릉 작가의 모임'], yarn: ['파도 털실', '강릉 실 가게'], cafe: ['안목 뜨개 카페', '커피 향 속에서 함께 뜨기'], books: ['바닷가 도안 서점', '이웃의 작품을 도안으로'] },
    names: ['솔향', '파도', '안목', '초당', '경포', '단오', '감자', '모래'] },
];
export const REGIONS_SOON = ['부산 마을', '전주 마을', '대구 마을'];

// 카페 주인장이 고르는 컨셉(시안): 색·가구·소품 묶음
export const CAFE_STYLES = [
  { id: 'cozy', name: '포근한 다방', sub: '살구빛 벽 · 나무 바닥', wall: '#F6E7DC', floor: '#FFFFFF', top: '#F3EBDD', stool: '#E9C9B5', counter: '#B8935F', light: '#FFE2B0' },
  { id: 'white', name: '화이트 미니멀', sub: '흰 벽 · 밝은 나무 · 군더더기 없이', wall: '#FAFAF6', floor: '#F2E6D2', top: '#FFFFFF', stool: '#E8E4DA', counter: '#EDE8DC', light: '#FFFFFF' },
  { id: 'green', name: '숲속 온실', sub: '초록 벽 · 화분 가득', wall: '#DCE8D2', floor: '#E6CFAE', top: '#F3F1EA', stool: '#8FBF8A', counter: '#6F9468', light: '#FFF3C9' },
  { id: 'hanok', name: '한옥 사랑방', sub: '창호 문살 · 짙은 나무', wall: '#EFE6D2', floor: '#B79670', top: '#6E5441', stool: '#C8B08A', counter: '#5A4433', light: '#FFD9A0' },
  { id: 'vintage', name: '빈티지 다락', sub: '겨자색 벽 · 줄 전구 · 깔개', wall: '#D9B66A', floor: '#9C7B5B', top: '#7A4E3A', stool: '#A8553F', counter: '#5E4636', light: '#FFC98A' },
];
