/** 눈사태 썰매 첫 판(M9-63)의 글 */
import type { HatKind } from '../data/sled';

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
  /** 솔재의 썰매 터 */
  place: {
    intro: '눈 덮인 고개 꼭대기예요. 썰매 하나가 비탈 쪽으로 놓여 있어요.',
    after: '눈사람이 내가 얹고 온 것을 그대로 쓰고 있어요.',
    with: (name: string) => `앞자리: ${name}`,
    lent: '앞자리: 고개지기네 강아지',
    go: '타고 내려가기',
    more: '또 내려가기',
    find: '끝까지 내려가면 강아지가 눈에서 하나를 파내요',
    found: '오늘 파낸 것은 받았어요. 내일 또 있어요',
    record: (n: number) => `가장 덜 부딪힌 판: ${n}번 · 한 번도 안 부딪히면 눈사람이 깃발을 들어요`,
    clean: '한 번도 안 부딪힌 적이 있어요. 눈사람이 깃발을 들고 있어요',
    first: '누가 터 앞에 눈사람을 세웠어요. 머리에 얹힌 것이 어디서 많이 본 거예요.',
    says: {
      first: '아이고, 살아서 오셨네요!',
      best: '이번엔 덜 부딪혔네요?',
      again: '거봐요, 안 무너졌죠?',
    },
    got: (name: string) => `강아지가 눈에서 파냈어요: ${name} 하나`,
    full: '창고가 가득 차 강아지가 파낸 것을 못 받았어요. 비우고 다시 오면 있어요.',
  },
  home: '게임으로',
  note: '맛보기예요. 저장되지 않아요.',
} as const;
