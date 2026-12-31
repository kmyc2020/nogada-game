/** 큰 빙어(M9-62)의 글. 나머지는 얼음 위의 싸움과 무리 싸움의 글을 그대로 쓴다 */
import { iceText } from './iceText';

const labels: Record<string, string> = {
  ...iceText.labels,
  'room.0': '못 한가운데',
  'room.0.sub': '얼음 밑이 환해요',
  'room.1': '벌린 입',
  'room.1.sub': '뭐든 쳐 넣어요',
  'room.3': '큰 빙어',
  bonk: '쿵!',
  flop: '퍼덕퍼덕!',
  over: '끄윽!',
  spit: '퉤!',
  gulp: '꿀꺽.',
  'tip.smelt.0': '빛이 나를 쫓아와요. 졸개들 밑으로 꾀어 봐요',
  'tip.smelt.1': '아무거나 쳐요! 겨누지 않아도 입으로 빨려 가요',
  'tip.flop': '퍼덕일 때 쳐요! 꾹 치면 멀리 미끄러져요',
  'tip.over': '배를 보였어요. 마음껏 때려요!',
  'tip.spit': '입 바로 앞에서는 나도 삼켜요. 떨어져서 쳐요',
};

export const smeltText = {
  title: '큰 빙어',
  help: iceText.help,
  labels,
  done: '…꿀꺽.',
  words: {
    how: [] as readonly string[],
    intro: '',
    friend: '',
    sub: '강 밑이 환해요. 큰 것이 돌아다녀요',
    shut: '곰과 동굴의 박쥐를 다 이기면 강 밑이 환해져요',
    eaten: '오늘 뱉은 것은 받았어요',
    again: '…꿀꺽. …퉤! 또 강가에 뱉어졌어요.',
    first: '…꿀꺽. …퉤! 강가에 뱉어졌어요.',
    got: (name: string) => `…꿀꺽. …퉤! 강가에 뱉어졌어요. 옆에 ${name} 하나도 뱉어 놨어요.`,
  },
  after: '뱃속은 다음에 이어서 해요',
  only: '고비 하나만 다시',
  part: (n: number) => ['발밑의 빛', '벌린 입'][n]!,
} as const;
