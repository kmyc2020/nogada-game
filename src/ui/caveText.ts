/** 얼음 동굴(M9-62b)의 글. 나머지는 얼음 위의 싸움과 무리 싸움의 글을 그대로 쓴다 */
import { iceText } from './iceText';

const labels: Record<string, string> = {
  ...iceText.labels,
  'room.0': '둥근 방',
  'room.0.sub': '벽이 대신 때려 줘요',
  'room.1': '캄캄한 방',
  'room.1.sub': '쿵 치면 울려요',
  'room.2': '메아리 방',
  'room.2.sub': '🦇 메아리 박쥐',
  'room.3': '메아리 박쥐',
  stuck: '콕!',
  boing: '팅!',
  smash: '와장창!',
  who: '누구야!',
  me: '…나지?',
  'tip.cave.0': '꾹 눌렀다 놓아요. 날아간 놈이 벽에 튕기며 또 맞아요',
  'tip.cave.1': '꾹 치면 울려서 다 보이고 고드름이 떨어져요',
  'tip.cave.2': '그림자를 비켜요. 부리가 박히면 꾹 쳐서 날려요',
  'tip.block': '얼음덩이는 여섯 번 튕겨요. 나는 안 다쳐요',
  'tip.shell': '등딱지는 앞이 단단해요. 꾹 쳐서 튕겨요',
  'tip.stuck': '박혔어요! 꾹 눌러 겨누고 기둥에 박아요',
  'tip.cry': '초록 자리로 들어가요. 소리가 갔다가 돌아와요',
  'tip.warm': '김 나는 돌에 가서 몸을 녹여요. 다음 방으로 가요',
};

export const caveText = {
  title: '얼음 동굴',
  help: iceText.help.replace('판이 기운다', '겨눈 쪽으로 날린다'),
  labels,
  done: '박쥐가 뻗었어요',
  only: '방 하나만 다시',
  words: {
    how: ['stuck', 'cry'] as readonly string[],
    intro: '안에서 무언가 튕기는 소리가 나요. 통, 통, 통.',
    friend: '박쥐가 처마에 매달려 자고 있어요. 다가가면 한쪽 눈만 떠요.',
    sub: '제 메아리와 다투고 있어요',
    shut: '앞의 방을 이기면 열려요',
    eaten: '오늘 주운 것은 받았어요',
    again: '이겼어요!',
    first: '이겼어요! 어지러운 박쥐가 동굴 앞에 거꾸로 매달려 잠들었어요.',
    got: (name: string) => `이겼어요! 박쥐가 주워 둔 ${name} 하나를 떨어뜨려요.`,
  },
  room: (n: number) => ['둥근 방', '캄캄한 방', '메아리 박쥐'][n]!,
} as const;
