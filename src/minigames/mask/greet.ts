/** 어깨 인사(M9-109, docs/design/jobs/mask.md §2.3): 보여 주고, 그 자세로 기다려 준다. 숫자는 손으로 정한 목표 */
import type { Rng } from '../../core/rng';

export type Bump = 'shoulder' | 'elbow' | 'hip';
export const BUMPS: readonly Bump[] = ['shoulder', 'hip', 'elbow'];
export const GREET = {
  one: 600,
  gap: 250,
  wait: 3000,
  huh: 2000,
  bump: 420,
  rest: 900,
  hums: 2,
} as const;

export interface Greet {
  /** 막내 0, 둘째 1, 맏이 2 */
  who: 0 | 1 | 2;
  show: Bump[];
  done: number;
  phase: 'show' | 'wait' | 'huh' | 'bump' | 'rest' | 'over';
  at: number;
  until: number;
  /** 틀려도 봐주는 수 */
  hums: number;
  busted: boolean;
  /** 지금까지 보여 준 수 */
  told: number;
  /** 방금 부딪힌 짓 */
  last: Bump | null;
}
export type GreetEvent =
  | { type: 'show'; bump: Bump; n: number }
  | { type: 'bump'; bump: Bump; who: number }
  | { type: 'huh' | 'excused' | 'again' | 'busted' | 'over' }
  | { type: 'next'; who: 0 | 1 | 2 };

const any = (rng: Rng): Bump => BUMPS[rng.int(0, 2)]!;
/** 하나, 둘, 셋. 막내는 늘 어깨, 맏이의 끝은 늘 엉덩이 */
export const movesOf = (who: 0 | 1 | 2, rng: Rng): Bump[] =>
  who === 0 ? ['shoulder'] : who === 1 ? [any(rng), any(rng)] : [any(rng), any(rng), 'hip'];
const showMs = (n: number) => n * (GREET.one + GREET.gap);

export function openGreet(rng: Rng, t: number, who: 0 | 1 | 2 = 0): Greet {
  const show = movesOf(who, rng);
  return {
    who,
    show,
    done: 0,
    phase: 'show',
    at: t,
    until: t + showMs(show.length),
    hums: GREET.hums,
    busted: false,
    told: 0,
    last: null,
  };
}
/** 지금 보여 주고 있는 짓 */
export function shown(g: Greet, t: number): Bump | null {
  if (g.phase !== 'show') return null;
  const i = Math.floor((t - g.at) / (GREET.one + GREET.gap));
  return t - g.at - i * (GREET.one + GREET.gap) < GREET.one ? (g.show[i] ?? null) : null;
}

export function stepGreet(
  g: Greet,
  input: { bump: Bump | null; hum: boolean },
  rng: Rng,
  t: number,
): GreetEvent[] {
  const out: GreetEvent[] = [];
  const to = (phase: Greet['phase'], ms: number) =>
    Object.assign(g, { phase, at: t, until: t + ms, ...(phase === 'show' && { told: 0 }) });
  const pass = (bump: Bump) => {
    g.done++;
    g.last = bump;
    to('bump', GREET.bump);
    out.push({ type: 'bump', bump, who: g.who });
  };
  const again = () => {
    g.done = 0;
    to('show', showMs(g.show.length));
    out.push({ type: 'again' });
  };
  const slip = () => {
    if (g.hums <= 0) {
      g.busted = true;
      to('over', 1e9);
      out.push({ type: 'busted' });
      return;
    }
    g.hums--;
    to('huh', GREET.huh);
    out.push({ type: 'huh' });
  };
  // 다 보여 준 뒤에는 그 자세가 풀리기 전에 눌러도 받는다
  if (g.phase === 'show' && input.bump && g.told >= g.show.length && t > g.until - GREET.one)
    to('wait', GREET.wait);
  switch (g.phase) {
    case 'show': {
      const i = Math.floor((t - g.at) / (GREET.one + GREET.gap));
      if (i >= g.told && g.show[i]) {
        g.told = i + 1;
        out.push({ type: 'show', bump: g.show[i], n: i });
      }
      if (t >= g.until) to('wait', GREET.wait);
      break;
    }
    case 'wait':
      if (input.bump) {
        if (input.bump === g.show[g.done]) pass(input.bump);
        else slip();
      } else if (t >= g.until) slip();
      break;
    case 'huh':
      // 둘째가 받아 준다. 아무 말도 안 하면 처음부터 다시 보여 준다
      if (input.hum) {
        out.push({ type: 'excused' });
        pass(g.show[g.done]!);
      } else if (t >= g.until) again();
      break;
    case 'bump':
      if (t < g.until) break;
      if (g.done < g.show.length) to('wait', GREET.wait);
      else to('rest', GREET.rest);
      break;
    case 'rest':
      if (t < g.until) break;
      if (g.who === 2) {
        to('over', 1e9);
        out.push({ type: 'over' });
        break;
      }
      g.who = (g.who + 1) as 1 | 2;
      g.show = movesOf(g.who, rng);
      g.done = 0;
      to('show', showMs(g.show.length));
      out.push({ type: 'next', who: g.who });
      break;
    case 'over':
  }
  return out;
}
