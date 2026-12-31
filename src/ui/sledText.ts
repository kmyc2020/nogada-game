/** 눈사태 썰매 첫 판(M9-63)의 글 */
import type { HatKind } from '../minigames/sled/run';

export const HAT_NAMES: Readonly<Record<HatKind, string>> = {
  snow: '눈 한 무더기',
  nest: '새 둥지',
  bucket: '눈사람의 양동이',
  fish: '물고기',
};

export const sledText = {
  title: '눈 고개',
  help: '마우스나 ← → 로 기울이기 · 클릭이나 Space로 뛰기 · ↓ 로 더 빨리',
  labels: {
    jump: '뛰기',
    bark: '왕!',
    bump: '쿵!',
    splash: '첨벙!',
    graze: '휙!',
    snowman: '퍽!',
    buried: '푹!',
    big1: '난다아—!',
    big2: '또 난다!',
    big3: '훨훨!',
    big4: '높다아!',
    'say.hush': '조용하네.',
    'say.no': '…설마.',
    'say.run': '으아아!',
    'say.dug1': '푸하!',
    'say.dug2': '고, 고마워!',
    'say.dug3': '또?!',
    'say.pal': '…?',
    'say.pal2': '…?!',
    'say.edge': '어. 길이…',
    'say.alive': '…살았나?',
    'tip.tuck': '스틱을 아래로! 더 빨라져요',
    'tip.tuck.pc': '↓ 를 눌러요! 더 빨라져요',
  } as Record<string, string>,
  done: '떨어졌다!',
  stopped: '여기까지',
  time: (s: number) => `${s}초 동안 쏟아져 내려옴`,
  hits: (n: number, buried: number) =>
    n === 0 ? '한 번도 안 부딪힘!' : `부딪힘 ${n}번${buried ? ` · 눈에 묻힘 ${buried}번` : ''}`,
  hats: (names: readonly string[]) => `머리에 남은 것: ${names.join(', ')}`,
  parts: ['처음부터', '언 개울', '둔덕', '벼랑'],
  home: '게임으로',
  note: '맛보기예요. 저장되지 않아요.',
} as const;
