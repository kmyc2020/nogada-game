/**
 * 싸움 앞의 연습(jobs/brawl.md §4.1): 하나를 설명하고, 짚 인형으로 해 볼 때까지 기다린다.
 * 다치지 않고 시간도 재지 않는다
 */
import { addFoe, startBrawl, type Brawl, type BrawlEvent, type Who } from './brawl';

export const LESSONS = ['tap', 'send', 'rally', 'belly', 'stuck'] as const;
export type LessonName = (typeof LESSONS)[number];
export interface Drill {
  s: Brawl;
  step: number;
  /** 해낸 때. 조금 뒤 다음 것으로 */
  doneAt: number | null;
  over: boolean;
}

const doll = (s: Brawl, who: Who, x: number, y: number, mode: 'walk' | 'dizzy' | 'wind') => {
  s.foes = [];
  const f = addFoe(s, who);
  Object.assign(f, { x, y, mode, at: s.t });
  return f;
};
function setup(d: Drill): void {
  const { s } = d;
  const name = LESSONS[d.step]!;
  const [mid, low] = [s.w / 2, s.h * 0.62];
  s.pushes = s.waste = 0;
  s.pushAt = null;
  if (name === 'tap') doll(s, 'small', mid, s.h * 0.42, 'walk');
  // 앞에서 어질해진 그 인형을 그대로 날린다
  if (name === 'send' && !s.foes.some((f) => f.mode === 'dizzy'))
    doll(s, 'small', mid, s.h * 0.42, 'dizzy');
  if (name === 'rally') doll(s, 'middle', mid, s.h * 0.42, 'dizzy');
  if (name === 'belly') {
    const f = doll(s, 'small', s.w - 190, low, 'wind');
    f.dir = 0;
    [s.me.x, s.me.y] = [s.w - 80, low];
  }
  if (name === 'stuck') {
    const f = doll(s, 'big', mid, 16, 'walk');
    f.mode = 'stuck';
  }
}
export function startDrill(w: number, h: number): Drill {
  const s = startBrawl(w, h);
  s.drill = true;
  s.nextAt = null;
  const d: Drill = { s, step: 0, doneAt: null, over: false };
  setup(d);
  return d;
}
const did = (name: LessonName, e: BrawlEvent): boolean =>
  name === 'tap'
    ? e.type === 'dizzy'
    : name === 'send'
      ? e.type === 'clang'
      : name === 'rally'
        ? e.type === 'clang' && e.last
        : name === 'belly'
          ? e.type === 'dizzy' && e.by === 'wall'
          : e.type === 'out';

/** 방금 해냈거나 다음 것으로 넘어갔으면 알려 준다 */
export function stepDrill(d: Drill, evs: readonly BrawlEvent[]): 'done' | 'next' | 'over' | null {
  const { s } = d;
  if (d.over) return null;
  if (d.doneAt === null) {
    if (evs.some((e) => did(LESSONS[d.step]!, e))) {
      d.doneAt = s.t;
      return 'done';
    }
    // 엉뚱한 데로 나가 버렸으면 새 인형으로 다시
    if (s.foes.every((f) => f.mode === 'out')) setup(d);
    return null;
  }
  if (s.t - d.doneAt < (LESSONS[d.step] === 'tap' ? 700 : 1500)) return null;
  d.doneAt = null;
  if (++d.step >= LESSONS.length) {
    d.over = true;
    return 'over';
  }
  setup(d);
  return 'next';
}
