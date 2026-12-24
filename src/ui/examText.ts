/** 명장 시험(M9-20d)의 글. 뒤에서 받는 묶음에서만 쓴다 */
import type { ExamLine } from '../core/examPlay';

const LINE: Record<ExamLine['what'], [name: string, unit: string]> = {
  fish: ['낚은 능성어', '마리'],
  ore: ['캐 온 광석', '개'],
  box: ['성하게 온 상자', '개'],
  sold: ['물건을 산 손님', '명'],
  price: ['장터 값에 견준 값', '%'],
  care: ['돌봄 점수', '점'],
  craft: ['솜씨 점수', '점'],
  shell: ['전복과 진주', '개'],
  fire: ['맞춘 불', '%'],
};

export const examText = {
  passedCount: (n: number, all: number) => `붙은 시험 ${n} / ${all}`,
  exams: '여덟 명장',
  passed: '✅ 붙음',
  ready: '볼 수 있어요',
  needShort: (n: number, need: number) => `${n}/${need}판`,
  practice: '🪵 연습하기',
  go: (hours: number) => `📜 시험 보기 (${hours}시간)`,
  resume: '📜 보던 시험 이어 보기',
  need: (n: number, need: number, kitchen: boolean) =>
    kitchen ? `음식을 ${need}번 끓여야 해요 (${n})` : `그 일을 ${need}판 해 봐야 해요 (${n})`,
  late: '오늘은 시간이 모자라요',
  busy: '하던 일을 먼저 끝내세요',
  done: '이미 붙은 시험이에요',
  resumeFirst: '보던 시험이 있어요',
  skill: '붙으면 얻는 재주',
  learned: '배운 재주',
  goal: '붙으려면',
  help: '시험은 명장이 내준 연장으로 봐요. 내 장비와 펫과 비법은 듣지 않아요. 떨어져도 잃는 것은 시간뿐이고, 몇 번이든 다시 볼 수 있어요. 연습은 시간이 들지 않아요.',
  wonTitle: '붙었어요!',
  lostTitle: '아깝게 떨어졌어요',
  practiceTitle: '연습 끝',
  practiceWon: '시험이었다면 붙었어요!',
  practiceLost: '시험이었다면 떨어졌어요.',
  line: ({ what, got, need }: ExamLine) => `${LINE[what][0]} ${got} / ${need}${LINE[what][1]}`,
  close: '닫기',
  board: (title: string) => `명장 시험 · ${title}`,
  try: {
    title: '명장 시험 맛보기',
    note: '여덟 가지 일의 어려운 판이에요. 저장은 건드리지 않아요.',
    back: '게임으로',
  },
};
