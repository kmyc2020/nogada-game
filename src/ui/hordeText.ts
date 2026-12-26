/** 무리 싸움(M9-97)의 글 */
const labels: Record<string, string> = {
  'room.0': '첫째 방',
  'room.0.sub': '칼 하나',
  'room.1': '둘째 방',
  'room.1.sub': '강아지와 염소와 함께',
  'room.2': '셋째 방',
  'room.2.sub': '전설 다섯과 함께',
  'room.3': '자라 어른',
  'room.3.sub': '앞은 단단하다',
  // 단추
  hit: '때리기',
  roll: '구르기',
  run: '달리기',
  left: '남은',
  // 이어진 수
  'cheer.5': '다섯!',
  'cheer.10': '열!',
  'cheer.20': '스물!',
  'cheer.30': '서른!',
  // 안내
  'tip.three': '연달아 셋! 셋째에 날아가요',
  'tip.bowl': '날아간 놈이 또 넘어뜨려요!',
  'tip.hold': '꾹 눌렀다 놓으면 둘레를 한꺼번에! 모일 때까지 기다려요',
  'tip.pup': '모아 와! 모이면 세게 한 방',
  'tip.pick': '하나를 골라 때려요',
  'tip.soup': '버섯 둘을 때려서 솥에 넣어요',
  'tip.all': '펫 단추를 다 눌러요! 쓸어버려요',
  'tip.boss': '졸개를 날려서 자라에게 맞혀요',
  'tip.back': '뒤로 돌아가거나, 목을 뺐을 때 때려요',
  'tip.flip': '뒤집혔다! 지금이에요!',
  'tip.again': '이 방부터 다시!',
  // 터지는 글자
  tink: '팅!',
  gather: '모아 왔다!',
  flip: '벌러덩!',
  won: '이겼다!',
  // 힘 여섯
  'power.bolt': '번지는 번개',
  'power.bolt.sub': '칠 때마다 옆으로 튄다',
  'power.shoulder': '스치는 어깨',
  'power.shoulder.sub': '구르면 뚫고 날린다',
  'power.ember': '불씨 주머니',
  'power.ember.sub': '날아간 자리에 불',
  'power.echo': '메아리',
  'power.echo.sub': '꾹 치면 한 번 더 크게',
  'power.fist': '바위 주먹',
  'power.fist.sub': '더 멀리, 더 많이',
  'power.sling': '돌팔매',
  'power.sling.sub': '돌이 네 번 튕긴다',
  // 버섯국
  'soup.hi': '둘만 넣어. 많이 넣으면 넘쳐.',
  'soup.no': '그건 아직 덜 끓었어.',
  'soup.tell': '파랑에 빨강이나 점박이를 넣어 봐.',
  'soup.big': '커진다!',
  'soup.twin': '둘이 된다!',
  'soup.fire': '불을 뿜는다!',
};

/** 끝없는 굴의 층에서만(M9-101) */
const deep: Record<string, string> = {
  floor: '층',
  big: '큰 무리다!',
  full: '배불러요',
  call: '얘들아!',
  'gift.ward': '안개가 막았다',
  'gift.rise': '아직이다!',
  'gift.ripe': '빈틈!',
  'tip.mates': '펫은 알아서 재주를 써요. 단추를 누르면 바로 써요',
  'tip.chief': '졸개 셋을 날려서 맞히면 벌러덩 뒤집혀요',
  'tip.side': '앞은 단단해요. 옆이나 뒤로 돌아가 때려요',
  'tip.hole': '구멍이 열렸어요. 걸어 들어가면 다음 층이에요',
};

export const hordeText = {
  title: '무리 싸움',
  help: '이동: 스틱 또는 WASD · 겨누기: 마우스 · 때리기: 클릭 또는 Space, 꾹 눌렀다 놓으면 둘레를 한꺼번에 · 구르기: Shift 톡 · 돌: Q · 펫: 1~5, F는 모두',
  labels,
  deep: { ...labels, ...deep },
  deepHelp:
    '이동: 스틱 또는 WASD · 겨누기: 마우스 · 때리기: 클릭 또는 Space, 꾹 눌렀다 놓으면 크게 · 구르기: Shift 톡 · 돌: Q · 먹기: E · 펫: 1~5, F는 모두',
  done: '굴을 쓸어버렸어요',
  flown: (n: number) => `날린 수 ${n}`,
  best: (n: number) => `한 번에 가장 많이 ${n}`,
  /** 수 세는 이의 한마디 */
  counter: (n: number) =>
    n > 30 ? '…몇이었죠? 다시 해 주세요.' : n >= 20 ? '발가락까지 썼어요.' : '…손가락이 남네요.',
  again: '다시',
  only: '방 하나만 다시',
  room: (n: number) => ['첫째', '둘째', '셋째', '자라'][n]!,
  home: '게임으로',
  note: '맛보기예요. 저장되지 않아요.',
} as const;
