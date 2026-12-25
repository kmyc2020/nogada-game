/** 고을 원님과 철마다 하나 고르기의 글(M9-40h). 다툼의 글은 data/cases.json */
import type { CourtState } from '../core/court';
import { withJosa } from './format';

export const courtText = {
  tab: '관아',
  title: '관아 마당',
  help: {
    pointer: '사람이나 물건을 누르면 다시 듣고 다시 봐요. 방향키와 Space로도 됩니다.',
    touch: '사람이나 물건을 누르면 다시 듣고 다시 봐요. 시간은 재지 않아요.',
  },
  later: '나중에',
  laterSay: '두 사람이 멍석에 앉아 기다리기로 했어요. 언제든 오세요.',
  intro: '두 사람의 말을 듣고, 물건을 살피고, 세 가지를 물은 뒤 판결해요.',
  free: '시간도 돈도 들지 않고, 가지 않아도 잃는 것이 없어요.',
  waiting: '원님 자리가 비었네. 자네가 좀 앉아 주게!',
  go: '원님 자리에 앉는다',
  rest: (n: number) => `마을이 조용해요. ${n}일 뒤에 원님 자리가 또 비어요.`,
  done: '다툼 스물네 가지를 모두 풀었어요. 이제 마을 사람들이 스스로 풀어 보겠대요.',
  locked: '이름난 사람이 되면 마을이 원님 자리를 맡겨요.',
  count: (n: number, all: number, right: number) => `판결 ${n}/${all}, 바로 짚은 것 ${right}`,
  judged: (right: boolean) =>
    right ? '잘 들었다는 소문이 났어요. 평판 +1' : '잘못 짚었지만 다들 웃고 돌아갔어요.',
  prize: (name: string) =>
    `마을이 ${withJosa(name, '을', '를')} 선물했어요. 방 안에 놓을 수 있어요.`,
  ruleTitle: '원님이 정하는 마을 일',
  ruleHelp: '언제든 바꿀 수 있고, 마을에 바로 보여요.',
  ruleLocked: (n: number) => `판결 ${n}번 뒤에 정할 수 있어요`,
  ruled: (name: string) => `${name}, 좋소! 그리 하겠소. 마을에 나가 보시오.`,
  pickTitle: '마을이 묻습니다',
  pickAsk: '철이 바뀌었으니 하나만 지읍시다. 어느 쪽이 좋겠소?',
  pickNote: '돈은 마을이 냅니다. 고르지 않은 쪽은 짓지 않아요.',
  picked: (name: string) => `${name}! 오늘 짓기 시작해서 내일 아침이면 서 있을 거예요.`,
  pickedList: '우리가 고른 것',
  view: '마을에 걸려 있어요',
  line: { court: '조합에서 원님을 찾고 있어요', pick: '마을이 둘 가운데 하나를 묻고 있어요' },
};

/** 판에서 쓰는 말 */
export const COURT_LABELS: Record<string, string> = {
  next: '계속 듣는다',
  tale: '오늘의 다툼',
  start: '이제 살펴보자',
  startSay: '물음은 셋까지. 사람과 물건을 눌러 다시 듣고 볼 수 있다.',
  left: '물음 {n}',
  asked: '물었음',
  noAsk: '더 묻지 않는다',
  book: '적은 것',
  bookTitle: '들은 말과 본 것',
  close: '덮는다',
  judge: '판결한다',
  who: '누가 거짓말을 했는가?',
  whoSay: '사실과 어긋난 말을 한 사람을 고른다. 오해였다면 둘 다 참말이다.',
  lied: '{name}의 거짓말',
  both: '둘 다 참말, 오해였다',
  back: '더 살핀다',
  how: '어떻게 시킬까?',
  howLiar: '모두 숨을 죽이고 원님 입만 본다.',
  crowd: '구경꾼',
  unseen: '아직 안 본 물건: {name}',
  right: '바로 짚었다!',
  wrong: '아차, 잘못 짚었다',
  wrongSay: '그날 저녁, 모두 모여 이야기하다 사실이 드러났다.',
  after: '그 뒤로',
  end: '자리에서 일어난다',
};

/** 원님의 버릇에 따라 붙는 이름과 마을 사람의 말. 가장 많이 고른 쪽(0 갚기, 1 일, 2 화해) */
export const MOODS: { emoji: string; name: string; lines: string[] }[] = [
  {
    emoji: '🪙',
    name: '반듯한 원님',
    lines: [
      '우리 원님은 셈이 반듯해요. 빌린 엿도 갚았다니까요.',
      '잘못하면 꼭 갚아야 한대요. 어제 웃은 것도 갚아야 하나?',
      '원님 앞에서는 주머니부터 여민다오.',
    ],
  },
  {
    emoji: '🧹',
    name: '부지런한 원님',
    lines: [
      '우리 원님 덕에 마을이 깨끗해요. 다들 벌로 쓸었거든요.',
      '벌로 물을 길었더니 팔이 굵어졌어요. 또 잘못할까?',
      '요즘 빗자루가 모자라오. 원님 때문이오.',
    ],
  },
  {
    emoji: '🍡',
    name: '떡 원님',
    lines: [
      '우리 원님 판결은 늘 먹는 걸로 끝나요. 그래서 구경 가요.',
      '싸우면 떡이 나온다길래 형이랑 싸워 봤어요.',
      '원님이 앉는 날은 아침을 굶고 가오.',
    ],
  },
];
/** 판결한 날과 그 이튿날 도는 소문 */
export const TALK_RIGHT = [
  '원님이 말 한마디로 다 알아냈대요. 저도 찔려요.',
  '어제 관아 마당 봤소? 나는 까치발로 봤소.',
];
export const TALK_WRONG = ['원님도 틀릴 때가 있다니 마음이 놓여요. 저만 그런 줄 알았어요.'];

export function moodOf(court: CourtState): number | null {
  const n = [0, 0, 0];
  for (const { way } of Object.values(court.cases)) n[way] = (n[way] ?? 0) + 1;
  const top = Math.max(...n);
  return top >= 2 && n.filter((x) => x === top).length === 1 ? n.indexOf(top) : null;
}

export const RULES: Record<
  string,
  { emoji: string; name: string; options: Record<string, { emoji: string; name: string }> }
> = {
  'rule.play': {
    emoji: '🎠',
    name: '놀이터 자리',
    options: {
      plaza: { emoji: '⛲', name: '너른 마당' },
      beach: { emoji: '🏖️', name: '모래밭' },
      hill: { emoji: '⛰️', name: '언덕 위' },
    },
  },
  'rule.lamp': {
    emoji: '🏮',
    name: '등불 켜는 길',
    options: {
      shore: { emoji: '🌊', name: '바닷길' },
      farm: { emoji: '🌾', name: '논둑길' },
      ridge: { emoji: '🌲', name: '언덕길' },
    },
  },
  'rule.fair': {
    emoji: '🎪',
    name: '장날 꾸밈',
    options: {
      kite: { emoji: '🪁', name: '연' },
      flower: { emoji: '🌼', name: '종이꽃' },
      cloth: { emoji: '🎏', name: '오색 천' },
    },
  },
};

/** 고를 것. wish = 바라는 이웃의 말, happy = 골라 줬을 때, sulk = 다른 쪽을 골랐을 때(호감은 그대로) */
export const PICKS: Record<
  string,
  { emoji: string; name: string; wish: string; happy: string; sulk: string }
> = {
  rail: {
    emoji: '🪵',
    name: '잔교 난간',
    wish: '잔교에 난간이 있어야 하네. 지난달에 셋이 빠졌네. 둘은 나였고.',
    happy: '난간이 섰더군! 이제 기대서 바다를 봐도 안 빠지네.',
    sulk: '난간은 다음이라고? 허허, 헤엄이 또 늘겠군.',
  },
  school: {
    emoji: '🏫',
    name: '서당 새 지붕',
    wish: '서당 지붕이 새서 아이들이 우산 쓰고 글을 읽어요.',
    happy: '서당에 비가 안 새요! 아이들은 조금 아쉬워해요.',
    sulk: '서당 지붕은 다음이군요. 우산 쓰고 읽는 글도… 운치는 있죠.',
  },
  mill: {
    emoji: '🎡',
    name: '작은 물레방아',
    wish: '물레방아를 돌려 보고 싶어. 나무가 도는 소리, 그게 노래야.',
    happy: '물레방아 소리 들었어? 삐걱도 가락이야.',
    sulk: '물레방아는 접었어. 눈에 톱밥이 들어갔을 뿐이야.',
  },
  scarecrow: {
    emoji: '🧑‍🌾',
    name: '허수아비 식구',
    wish: '허수아비 하나는 외로워 보이네. 식구를 만들어 주면 어떻겠나.',
    happy: '허수아비네 막내가 제일 무섭다더군. 참새한테 들었네.',
    sulk: '허수아비는 올해도 혼자로군. 내가 말동무해 주지.',
  },
  oven: {
    emoji: '🍠',
    name: '군고구마 화덕',
    wish: '겨울에는 군고구마지! 화덕 하나면 온 마을 손이 따뜻해질 걸세.',
    happy: '화덕이 따끈하더군. 껍질은 내가 더 빨리 깔 걸세!',
    sulk: '흥, 화덕이 없다고? 고구마는 품에 넣어 데우면 되지.',
  },
  snowman: {
    emoji: '⛄',
    name: '돌 눈사람 식구',
    wish: '녹지 않는 눈사람을 세우자. 돌로 만들면 여름에도 있잖아.',
    happy: '돌 눈사람한테 여름 모자도 씌워 줬어. 봤어?',
    sulk: '눈사람은 안 세우는구나. 괜찮아. 이건 콧물이야.',
  },
  sundial: {
    emoji: '🕛',
    name: '꽃 해시계',
    wish: '꽃으로 두른 해시계가 어떻겠나. 쇠바늘은 내가 두드려 줌세.',
    happy: '해시계가 딱 맞더군. 흐린 날은 쉬는 날이고.',
    sulk: '해시계 바늘을 벌써 두드려 놨는데… 부지깽이로 쓰지, 뭐.',
  },
  cherry: {
    emoji: '🌸',
    name: '늙은 벚나무',
    wish: '벚나무를 심어요. 꽃 질 때 그 밑에서 국수를 먹고 싶어요.',
    happy: '국수에 벚꽃잎이 앉았어요. 그대로 먹었어요.',
    sulk: '벚나무는 마음에만 심어 둘게요. 거기는 늘 봄이에요.',
  },
  swing: {
    emoji: '🪢',
    name: '긴 그네',
    wish: '긴 그네를 매자. 높이 오르면 숲 너머까지 보일 거야.',
    happy: '그네 타 봤어? 바다까지 보여. 토끼도 두 마리 봤어.',
    sulk: '그네는 다음이래. 나뭇가지에 매달리지, 뭐.',
  },
  brook: {
    emoji: '🦶',
    name: '발 담그는 물길',
    wish: '발 담글 물길을 내면 어떻겠나. 발이 시원하면 온몸이 낫는다네.',
    happy: '물길에 발을 담그고 있으면 하루가 다 가네. 정말로 다 갔네.',
    sulk: '물길은 안 내는구먼. 물통에 한 발씩 넣겠네.',
  },
  sotdae: {
    emoji: '🪿',
    name: '나무 오리 솟대',
    wish: '장대 끝에 나무 오리를 앉히세. 먼 바다 소식을 물어다 줄 걸세.',
    happy: '솟대 오리가 북쪽을 보더군. 누가 오려나 보네.',
    sulk: '솟대는 안 서는군. 먼 데 소식은 바람한테 물어보겠네.',
  },
  drum: {
    emoji: '🥁',
    name: '마을 큰북',
    wish: '큰북을 달아 두세. 밥때마다 둥! 얼마나 좋은가.',
    happy: '밥때마다 북이 울리니 하루에 다섯 번 먹게 되더군.',
    sulk: '큰북은 물 건너갔군. 배에서 나는 소리로 대신하지.',
  },
  feeder: {
    emoji: '🐦',
    name: '새 모이집',
    wish: '겨울엔 새들도 배고파. 내가 모이집을 짜 줄게, 이 층으로!',
    happy: '모이집에 새가 줄을 섰어. 새치기도 해!',
    sulk: '모이집은 안 짓는구나. 내 주먹밥 반 줘야겠다.',
  },
  chime: {
    emoji: '🎐',
    name: '바람 종 길',
    wish: '바람 종을 죽 달아 보세. 눈 오는 밤도 덜 심심할 걸세.',
    happy: '바람 종 소리 들었나? 내 노래보다 조금 못하더군.',
    sulk: '바람 종을 접었다고? 흥, 숟가락이라도 달아 둘 걸세.',
  },
  pinwheel: {
    emoji: '🌀',
    name: '바람개비 언덕',
    wish: '바람개비를 죽 꽂아요. 바람이 얼마나 부는지 눈으로 보게요.',
    happy: '바람개비가 다 돌면 모자를 꼭 잡아야 해요. 이제 한눈에 알아요!',
    sulk: '바람개비는 없군요. 침 바른 손가락으로 계속 재 볼게요.',
  },
  cairn: {
    emoji: '🪨',
    name: '소원 돌탑',
    wish: '돌탑을 쌓자. 한 사람이 하나씩, 소원도 하나씩.',
    happy: '돌탑에 소원 올렸어. 뭔지는 비밀이야. 새 톱이야.',
    sulk: '돌탑은 안 쌓는구나. 소원은 주머니에 넣어 둘게.',
  },
};
