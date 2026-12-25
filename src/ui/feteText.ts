/** 명절 넷과 이웃 생일(M9-40c)의 글. 뒤에서 받는 묶음에서만 쓴다 */
import type { FreeGift } from '../core/fete';
import type { FeteKind } from '../minigames/fete';

export const feteText = {
  tab: '명절',
  today: (name: string) => `오늘은 ${name}!`,
  next: (name: string, left: number, day: number) =>
    `다음 명절은 ${name} · ${left}일 뒤 (${day}일차)`,
  rest: '온 마을이 그냥 노는 날이에요. 이기고 지는 것도 없고, 시간도 쓰지 않아요.',
  again: '바쁘면 안 와도 괜찮아요. 다음 해에 또 와요.',
  go: '놀러 가기',
  goAgain: '더 놀러 가기',
  food: (name: string) => `그날만의 음식: ${name}`,
  ate: (name: string) => `${name} 덕에 오늘 하루 든든해요.`,
  prize: (name: string) => `처음 함께 놀면: ${name} (집 장식)`,
  got: (name: string) => `${name}, 집에 놓을 수 있어요.`,
  gotTitle: '함께 논 기념으로 받았어요',
  bye: ['실컷 놀았더니 볼이 다 얼얼해요.', '아, 잘 놀았다! 일은 내일 하죠, 뭐.'],
  peek: '잠깐 구경만 하고 왔어요. 오늘 안에는 언제든 또 가도 돼요.',
  yearTitle: '한 해의 명절',
  date: (season: string, day: number) => `${season} ${day}일째`,
  lineIn: (name: string, left: number) =>
    left === 0 ? `오늘은 ${name}! 장날 무대로 놀러 가요.` : `${left}일 뒤 ${name}이에요.`,
  big: {
    soon: (name: string, left: number) => `${left}일 뒤 ${name}`,
    now: (name: string, _left: number) => `지금은 ${name}`,
    after: (name: string, _left: number) => `${name}이 두고 간 것`,
  },
  cakeIn: (name: string) => `오늘은 ${name}의 생일이에요. 만나면 축하해 주세요.`,
  birthday: (name: string) => `${name} 생일`,
  playing:
    '누르거나 방향키로 걷고, 스페이스로 놀아요. 이웃을 누르면 말을 걸고, 아래쪽 길로 나가면 끝나요.',
  playingTouch: '눌러서 걸어요. 이웃을 누르면 말을 걸고, 아래쪽 길로 나가면 끝나요.',
  close: '집에 가져가기',
};

const COMMON = {
  exit: '나가기',
  yum: '냠냠, 맛있다!',
  more: '한 입 더!',
  full: '배가 볼록해요…',
  cheer: '와아아!',
  wet: '앗, 차가워!',
  laugh0: '하하하!',
  laugh1: '깔깔깔!',
  laugh2: '좋다, 좋아!',
  laugh3: '얼쑤!',
  laugh4: '으하하!',
  laugh5: '한 번 더!',
  join: '손 잡았다!',
  done: '실컷 놀았어요! 더 놀아도 돼요',
};

export const FETE_LABELS: Record<FeteKind, Readonly<Record<string, string>>> = {
  blossom: { ...COMMON, play: '걸어가서 큰 꽃잎을 주워 보세요' },
  river: {
    ...COMMON,
    play: '이웃을 눌러 물을 끼얹어요. 되받아도 웃기!',
    laugh0: '꺄악!',
    laugh1: '어푸푸!',
    laugh3: '에취!',
  },
  moon: {
    ...COMMON,
    play: '동그라미로 걸어가 손을 잡아요',
    spin: '누르면 거꾸로 돌아요. 점점 빨리!',
    laugh0: '어지러워!',
    laugh4: '어이쿠!',
  },
  fire: {
    ...COMMON,
    play: '하늘을 누르면 불꽃, 끌면 불빛 그림',
    laugh2: '크다, 커!',
    laugh5: '또 쏴 줘!',
  },
};

/** 명절마다 이웃이 처음 하는 말 */
export const FETE_LINES: Record<string, Record<FeteKind, string>> = {
  'neighbor.dallae': {
    blossom: '꽃전은 꽃이 예쁘라고 부치는 거예요. 맛은 덤이고요. 자, 덤부터 먹어요!',
    river: '국자로 물 끼얹기는 반칙이라고요? 주막 규칙에는 없는데요.',
    moon: '송편 예쁘게 빚으면 복이 온대서 백 개를 빚었어요. 복이 무거워서 어깨가 아파요.',
    fire: '군밤은 터지기 바로 전이 제일 맛있어요. 저는 그걸 귀로 들어요. …앗, 터졌다.',
  },
  'neighbor.moru': {
    blossom: '꽃은 두드리지 않아도 피는군. 대장장이로서는 조금 분하네.',
    river: '쇠도 물에 담가야 단단해지지. 그래서 나도 담갔네. 허허, 차구먼!',
    moon: '달을 저렇게 둥글게 두드린 이가 누군지, 만나면 절이라도 하고 싶네.',
    fire: '오늘은 불이 일을 안 해도 되는 날일세. 불도 놀아야지.',
  },
  'neighbor.salpi': {
    blossom: '쉿, 저 가지에 참새 세 마리. 쟤들도 꽃놀이 온 거야.',
    river: '사냥꾼은 물에서도 소리를 안 내. …풍덩! 봤지? 못 들은 걸로 해.',
    moon: '오늘은 토끼 안 쫓아. 달에 있는 녀석이 보고 있거든.',
    fire: '짐승들은 불을 무서워하는데 네 짐승들은 군밤만 보고 있네.',
  },
  'neighbor.ssuktteum': {
    blossom: '꽃잎 한 줌은 약이 아니네만, 꽃 보는 한 시간은 약일세.',
    river: '갓은 벗어 두라고? 안 되네. 이 안에 수박 한 쪽이 들었거든.',
    moon: '빙빙 돌면 어지럼이 오지. 처방은 하나, 반대로 도는 것일세.',
    fire: '손발이 따뜻하면 병이 반은 도망가네. 나머지 반은 군밤이 쫓지.',
  },
  'neighbor.noeul': {
    blossom: '물에 뜬 꽃잎을 세다가 배를 놓친 적이 있네. 내 배였는데 말이야.',
    river: '사공이 물에 빠지면 웃음거리라네. 그러니 오늘은 일부러 빠졌지!',
    moon: '물에도 달이 하나 떴더군. 건져 오려다 자네들 줄 송편만 적실 뻔했네.',
    fire: '바다에서도 이 불빛이 보인다네. 오늘은 마을이 통째로 등대일세.',
  },
  'neighbor.mulgyeol': {
    blossom: '바닷속에도 봄이 와. 거기선 꽃 대신 물풀이 흔들려.',
    river: '물싸움? 나 해녀야. 정말 괜찮겠어?',
    moon: '달이 크면 물이 멀리 나가. 그래서 오늘 일도 쉬는 거야. 핑계 좋지?',
    fire: '물에서 나와 제일 먼저 하는 게 불 쬐기야. 나 이거 되게 잘해.',
  },
  'neighbor.daepae': {
    blossom:
      '이 나무 평상 내가 짰어. 벚나무 밑에 놓으려고 다리 길이도 안 맞췄지. 흔들려야 졸리거든.',
    river: '나는 물에 안 들어가. 나무 냄새 빠지거든. …밀지 마, 밀지 마!',
    moon: '둥근 걸 깎는 게 제일 어려워. 그래서 저 달만 보면 한숨이 나와.',
    fire: '장작은 내가 팼어. 못난 나무도 오늘은 제일 환해.',
  },
  'neighbor.neoksal': {
    blossom: '꽃잎을 병에 담아 팔면… 아, 알았네. 오늘은 장사 이야기 안 하지.',
    river: '비싼 옷이니 물 튀기지 말… 어푸! 자네, 이건 외상으로 달아 두겠네!',
    moon: '달은 값을 못 매기겠더군. 깎아 달라는 사람도 없고 말이야.',
    fire: '돈을 태우는 것보다 장작 태우는 게 훨씬 재밌다는 걸 이제 알았네.',
  },
};

export const birthdayText = {
  title: (name: string) => `🎂 ${name}의 생일`,
  pick: '무엇을 줄까요?',
  free: {
    flower: { emoji: '💐', name: '들꽃 한 묶음' },
    letter: { emoji: '💌', name: '손편지' },
    song: { emoji: '🎵', name: '축하 노래' },
  } satisfies Record<FreeGift, { emoji: string; name: string }>,
  goods: '좋아하는 물건 하나',
  later: '이따 다시 올게요',
  more: '더 이야기하기',
  happy: (n: number) => `호감 +${n}`,
  bye: '생일 축하해요!',
};

/** 생일 아침의 말과, 선물마다 하는 말 */
export const BIRTHDAYS: Record<string, { hello: string } & Record<FreeGift | 'goods', string>> = {
  'neighbor.dallae': {
    hello:
      '어떻게 알았어요? 오늘은 내 국을 내가 안 끓이는 날이에요. 그런데 남이 끓인 국은 왜 이렇게 싱겁죠?',
    flower: '어머, 솥 옆에 꽂아 둘래요. 오늘 국에서는 꽃 냄새가 나겠다!',
    letter: '간판 없는 주막에 편지가 왔네요. 이거 간판 자리에 걸어도 돼요?',
    song: '손님들까지 다 따라 부르잖아요! 숟가락 장단은 또 누가 맞추는 거예요, 하하!',
    goods: '남이 해 준 음식이 세상에서 제일 맛있는 거 알죠? 이건 나 혼자 먹을래요!',
  },
  'neighbor.moru': {
    hello: '허, 내 생일을 아는 이가 다 있군. 나도 아침에 모루에 정강이를 찧고서야 생각났네.',
    flower: '이 손으로 쥐면 부러질 것 같은데… 자네가 저기 좀 꽂아 주겠나.',
    letter: '글씨가 꾹꾹 눌려 있군. 잘 두드린 글씨일세. 두고두고 읽겠네.',
    song: '음, 두 번째 마디가 식었네. 다시 달궈서 한 번 더! 허허허.',
    goods: '이 빛깔 좀 보게! 오늘은 두드리지 않고 그냥 바라만 보겠네.',
  },
  'neighbor.salpi': {
    hello: '발소리로 너인 줄 알았어. 근데 등 뒤에 뭘 숨긴 건진 모르겠네.',
    flower: '이거 양지쪽 비탈에만 피는 건데. 거기까지 갔구나. …고마워.',
    letter: '산에 가져가서 읽을래. 여기서 읽으면 내 얼굴 다 보이잖아.',
    song: '쉿, 새들이 듣잖아. …아냐, 계속해. 쟤들도 좋대.',
    goods: '와, 좋은 거다. 이런 건 아무한테나 안 보여 주는 건데.',
  },
  'neighbor.ssuktteum': {
    hello: '몇 살이냐고? 내 갓에게 물어보게. 갓이 나보다 두 살 많다네.',
    flower: '이 꽃은 배앓이에 좋고 저 꽃은… 아차. 그냥 예쁘다고 하면 될 것을.',
    letter: '돋보기를 어디 뒀더라. 아, 갓 안에 있었네. 허허, 눈이 다 맑아지는군.',
    song: '웃음이 나니 보약이 따로 없구먼. 하루 세 번, 밥 먹고 불러 주게.',
    goods: '향이 아주 좋네. 달이기 아까우니 머리맡에 두고 자겠네.',
  },
  'neighbor.noeul': {
    hello: '오늘 아침 바다가 잔잔하더니, 생일이라 봐준 모양일세.',
    flower: '뱃머리에 꽂겠네. 오늘은 물고기들도 돌아보겠군.',
    letter: '젖지 않게 품에 넣어 두겠네. 바람 센 날 꺼내 읽지.',
    song: '노 젓는 박자로구먼! 자, 어기영차. 한 소절 더!',
    goods: '이 녀석 때깔 보게. 한 점은 내가, 한 점은 자네가, 어떤가.',
  },
  'neighbor.mulgyeol': {
    hello: '생일마다 물속에서 숨을 나이만큼 세. 이제 꽤 오래 걸려.',
    flower: '물에 띄워도 돼? 거북이한테도 보여 주고 싶어.',
    letter: '물에 젖어도 안 번지게 조개껍데기에 넣어 둘게. 진짜로.',
    song: '물속에서는 노래를 못 들어. 그래서 오늘은 안 들어가려고.',
    goods: '이거 깊은 데서 난 거지? 고생했겠다. 고마워, 정말.',
  },
  'neighbor.daepae': {
    hello: '내 생일상 다리가 짧아서 나뭇조각 괴는 중이었어. 목수 집이 원래 이래.',
    flower: '꽃병이 없네. 잠깐만, 금방 깎을게. 진짜 금방이야!',
    letter: '종이도 나무였잖아. 이건 내가 받은 제일 고운 나무야.',
    song: '톱질 소리보다 낫네! 아니, 톱질 소리만큼 좋다는 뜻이야.',
    goods: '이음새 좀 봐. 누가 만들었는지 이틀은 들여다보겠다.',
  },
  'neighbor.neoksal': {
    hello: '선물이라면 사양하지 않… 크흠. 바쁜데 뭘 이런 걸 다 챙기나.',
    flower: '꽃값이 요즘 얼만데. …자네가 꺾었다고? 그럼 값을 못 매기겠군.',
    letter: '맞수의 편지라. 글자마다 흠을 잡으려 했는데, 하나도 없지 뭔가.',
    song: '그만, 그만! 손님들이 다 쳐다보잖나. …한 번만 더 하고 그만하게.',
    goods: '이걸 안 팔고 나한테 준다고? 자네는 장사꾼으로는 빵점, 맞수로는 백 점일세.',
  },
};
