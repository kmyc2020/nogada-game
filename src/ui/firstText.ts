/** 새로 짠 첫 5분(M9-72)의 글. 가르치는 글은 '등을 때려요' 하나뿐이다 */
const labels: Record<string, string> = {
  bark: '멍!',
  almost: '잡…!',
  bonk: '쿵!',
  lift: '어이쿠, 지나가시오!',
  tofu: '내 두부!',
  splash: '아이고, 봄이다 봄이야',
  // 단추
  roll: '구르기',
  run: '달리기',
  hit: '때리기',
  share: '나눠 먹기',
  eat: '먹기',
  growl: '으르…',
  send: '내보내기!',
  'tip.back': '등을 때려요',
  'foe.angry': '꼬꼬댁!!',
  hungry: '꼬르륵…',
};

export const firstText = {
  title: '첫 5분',
  help: '이동: 왼쪽 스틱 또는 WASD · 때리기: Space · 구르기: Shift 톡 · 달리기: Shift 꾹 · 먹기: E · 강아지: 1',
  labels,
  name: '보따리',
  nameLabel: '강아지 이름',
  nameOk: '좋아',
  done: '다음 이야기는 짓는 중이에요',
  again: '처음부터',
  home: '게임으로',
  note: '맛보기예요. 저장되지 않아요.',
} as const;
