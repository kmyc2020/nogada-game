/** 얼음 위의 싸움(M9-61)의 글. 나머지는 무리 싸움의 글을 그대로 쓴다 */
import { withJosa } from './format';
import { hordeText } from './hordeText';

const labels: Record<string, string> = {
  ...hordeText.labels,
  'room.0': '얼음판 하나',
  'room.0.sub': '둘레는 다 물이에요',
  'room.1': '얼음판 셋',
  'room.1.sub': '판끼리 부딪혀요',
  'room.2': '낚시 구멍',
  'room.2.sub': '🐻 갈고리 곰',
  // 보스의 이름표
  'room.3': '갈고리 곰',
  sunk: '풍덩!',
  dunk: '풍덩!',
  snag: '걸렸다!',
  teeter: '어, 어…',
  flail: '버둥버둥',
  'tip.ice.0': '꾹 눌렀다 놓으면 보는 쪽으로 판이 기울어요. 다 쏟아 버려요',
  'tip.ice.1': '구르면 옆 판으로 건너뛰어요',
  'tip.ice.2': '갈고리를 옆으로 비켜요. 곰이 제 힘에 끌려가 빠져요',
  'tip.swell': '물결이 치면 곧 부딪혀요. 가장자리의 놈들이 떨어져요',
  'tip.thin': '금 간 얼음은 꾹 치면 구멍이 돼요',
  'tip.thud': '쿵이는 때려도 안 밀려요. 꾹 눌러 판째 엎어요',
  'tip.teeter': '물가에서 비틀거려요. 지금 한 대!',
  'tip.saved': '펫이 건져 줬어요. 빠져도 괜찮아요',
  'tip.warm': '김 나는 돌에 가서 몸을 녹여요. 다음 판으로 가요',
};

export const iceText = {
  title: '얼음 위의 싸움',
  help: '이동: 스틱 또는 WASD · 겨누기: 마우스 · 때리기: 클릭 또는 Space, 꾹 눌렀다 놓으면 판이 기운다 · 구르기: Shift 톡 · 돌: Q · 펫: 숫자 글쇠',
  labels,
  done: '곰이 낚시를 접었어요',
  only: '판 하나만 다시',
  room: (n: number) => ['판 하나', '판 셋', '갈고리 곰'][n]!,
  river: {
    with: (names: string) => `${withJosa(names, '과', '와')} 함께 가요`,
    alone: '데리고 온 싸움 펫이 없어요. 혼자서도 할 수 있어요',
    unarmed: '무기가 있어야 해요. 대장장이에게 들렀다 와요',
    rest: {
      soul: '무기의 넋은 얼음 위에서 쉬어요',
      evo: '초승달도 언 바람 속에서는 잠잠해요',
      body: '바뀐 몸도 얼음 위에서는 그대로 서 있어요',
    },
    won: '이겼어요',
    fish: (name: string) => `오늘 이기면 ${name} 하나`,
    open: (next: string) => `이겼어요! 다음은 ${next}`,
    full: '창고가 가득 찼어요. 비우고 다시 이기면 받을 수 있어요.',
    words: {
      how: [] as readonly string[],
      intro: '얼음판 위에 꼬물이들이 우글거려요. 판째 엎어 물에 쏟아요.',
      friend: '곰이 구멍 앞에 앉아 낚싯줄만 들여다보고 있어요.',
      sub: '구멍을 옮겨 다니며 낚싯대를 휘둘러요',
      shut: '앞의 판을 이기면 열려요',
      eaten: '오늘 낚은 것은 받았어요',
      again: '이겼어요!',
      first: '이겼어요! 곰이 강가에 눌러앉아 낚시를 해요. 온천에 가면 알까기도 두자고 해요.',
      got: (name: string) => `이겼어요! 곰이 ${name} 하나를 내밀어요.`,
    },
    aloneSaved: '혼자 기어올라 왔어요. 빠져도 괜찮아요',
    aloneHelp:
      '이동: 스틱 또는 WASD · 겨누기: 마우스 · 때리기: 클릭 또는 Space, 꾹 눌렀다 놓으면 판이 기운다 · 구르기: Shift 톡 · 돌: Q',
  },
} as const;
