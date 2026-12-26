/**
 * 달을 찧는 토끼(M9-80b): 8초 동안 적의 시간만 거의 멈춘다. 때린 것은 들어가지 않고 달 자국으로 쌓이고,
 * 멈춘 불덩이는 치면 돌아선다. 풀리면 한꺼번에 터진다. 숫자는 손으로 정한 목표(docs/design/jobs/max.md §3).
 */
import type { DuelEvent, DuelState, Spot } from './duel';

export const HOLD = {
  /** 뛰어올라 공이를 내리치기까지. 그동안 적은 아예 굳는다 */
  leapMs: 600,
  /** 멈춘 동안 적의 빠르기 */
  slow: 0.12,
  /** 풀리기 전의 고요 → 자국이 차례로 터짐 → 불덩이가 날아감 */
  hushMs: 300,
  popMs: 1200,
  popEach: 120,
  flyMs: 500,
  /** 돌려세운 불덩이 하나. 등만 치는 것보다 뛰어다니며 섞는 것이 뚜렷이 세야 한다 */
  fire: 450,
  mul: 1.5,
  /** 한 방을 맞고 넘어져 있는 시간 */
  fallMs: 2000,
  /** 풀린 뒤 잠깐은 안 다친다 */
  safeMs: 700,
} as const;
/** 남은 시간이 이만큼일 때 째깍 */
const TICKS = [1000, 667, 333] as const;

/** 시간을 멈추는 펫의 힘 */
export interface HoldPower {
  ms: number;
  /** 곁에서 저절로 차는 시간 */
  fillMs: number;
  /** 달 자국 하나마다 더 터지는 피해. 누가 어떻게 때렸든 같다 */
  mark?: number;
  /** 돌려세운 불덩이 하나. 없으면 `HOLD.fire` */
  fire?: number;
}

export interface HoldMark {
  /** 적의 한가운데에서 본 자리 */
  x: number;
  y: number;
  hit: number;
  by: 'me' | 'mate';
}
export type HoldPhase = 'leap' | 'on' | 'hush' | 'pop' | 'fly';
export interface Hold {
  /** 멈춘 펫과, 뛰어오른 자리 */
  i: number;
  from: Spot;
  phase: HoldPhase;
  /** 지금 단계에 들어선 때 */
  at: number;
  /** 멈춘 시간의 남은 것과 처음의 길이 */
  left: number;
  full: number;
  marks: HoldMark[];
  /** 돌려세운 불덩이 */
  turned: Spot[];
  popped: number;
  ticks: number;
  mark: number;
  fire: number;
}

export type HoldEvent =
  | { type: 'holdLeap'; i: number }
  | { type: 'holdOn'; x: number; y: number }
  | { type: 'holdMark'; x: number; y: number; hit: number; by: 'me' | 'mate'; heavy: boolean }
  | { type: 'holdTurn'; x: number; y: number; n: number }
  | { type: 'holdTick' }
  | { type: 'holdHush' }
  | { type: 'holdPop'; x: number; y: number; n: number }
  | { type: 'holdFly'; n: number }
  | { type: 'holdEnd'; x: number; y: number; amount: number };

const tell = (s: DuelState, e: DuelEvent) => s.events.push(e);

export function startHold(s: DuelState, i: number, power: HoldPower, from: Spot): void {
  const { ms, mark = 0, fire = HOLD.fire } = power;
  const base = { popped: 0, ticks: 0, marks: [], turned: [], mark, fire };
  s.hold = { ...base, i, from: { ...from }, phase: 'leap', at: s.t, left: ms, full: ms };
  tell(s, { type: 'holdLeap', i });
}

/** 지금 때린 것이 자국으로 남는가 */
export const catching = (h: Hold): boolean => h.phase === 'leap' || h.phase === 'on';

/** 맞은 자리에 달 자국이 박힌다. 풀리는 동안 때린 것은 사라진다 */
export function stamp(
  s: DuelState,
  hit: number,
  by: HoldMark['by'],
  x: number,
  y: number,
  heavy = false,
): void {
  const h = s.hold!;
  if (!catching(h)) return;
  const all = hit + h.mark;
  h.marks.push({ x: x - s.foe.x, y: y - s.foe.y, hit: all, by });
  tell(s, { type: 'holdMark', x, y, hit: all, by, heavy });
}

/** 칼이 닿은 불덩이를 적 쪽으로 돌려세운다. 하나에 한 번 */
export function turnBack(s: DuelState, struck: (x: number, y: number) => boolean): void {
  const h = s.hold;
  if (!h || !catching(h)) return;
  s.hazards = s.hazards.filter((v) => {
    if (v.kind !== 'mark' || s.t < v.born || !struck(v.x, v.y)) return true;
    h.turned.push({ x: v.x, y: v.y });
    tell(s, { type: 'holdTurn', x: v.x, y: v.y, n: h.turned.length });
    return false;
  });
}

/** 적의 시간을 늦춘다: 적의 동작과 떨어지는 것의 시각을 뒤로 민다. rate 0이면 아예 굳는다 */
export function holdFoe(s: DuelState, dtMs: number, rate: number): void {
  const push = dtMs * (1 - rate);
  s.foe.from += push;
  s.foe.until += push;
  if (s.foe.dive) {
    s.foe.dive.at += push;
    s.foe.dive.until += push;
  }
  for (const h of s.hazards) {
    h.born += push;
    if ('at' in h) h.at += push;
    if ('until' in h) h.until += push;
  }
  const { pack } = s;
  if (pack?.opening) {
    pack.opening.from += push;
    pack.opening.until += push;
  }
  if (pack?.due) pack.due.at += push;
}

/** 풀릴 때 한 번에 줄 피해 */
export const release = ({
  marks,
  turned,
  fire = HOLD.fire,
}: Pick<Hold, 'marks' | 'turned'> & { fire?: number }): number =>
  Math.round((marks.reduce((n, v) => n + v.hit, 0) + fire * turned.length) * HOLD.mul);

/** 자국 하나가 터지는 간격. 많아도 모두 1.2초 안 */
export const popEvery = (h: Hold): number =>
  Math.min(HOLD.popEach, HOLD.popMs / Math.max(1, h.marks.length));

/** 한 간격. rate는 이번에 적의 시간이 흐르는 빠르기, ended면 한 방을 줄 차례 */
export function stepHold(s: DuelState, h: Hold, dtMs: number): { rate: number; ended: boolean } {
  const go = (phase: HoldPhase) => {
    h.phase = phase;
    h.at = s.t;
  };
  // 넉넉히 밀어 둔다. 조금씩 밀면 줄곧 깜빡인다
  s.me.safeUntil = Math.max(s.me.safeUntil, s.t + 5000);
  const age = s.t - h.at;
  if (h.phase === 'leap') {
    if (age >= HOLD.leapMs) {
      // 아직 안 보이던 불덩이도 모두 하늘에 걸린다
      for (const v of s.hazards)
        if (v.kind === 'mark' && v.born > s.t) {
          // 이번 간격에 뒤로 밀려도 바로 보이게 조금 앞당긴다
          v.at -= v.born - s.t + 50;
          v.born = s.t - 50;
        }
      go('on');
      tell(s, { type: 'holdOn', x: s.foe.x, y: s.foe.y });
    }
    return { rate: 0, ended: false };
  }
  if (h.phase === 'on') {
    h.left = Math.max(0, h.left - dtMs);
    while (h.ticks < TICKS.length && h.left <= TICKS[h.ticks]!) {
      h.ticks += 1;
      tell(s, { type: 'holdTick' });
    }
    if (h.left <= 0) {
      go('hush');
      tell(s, { type: 'holdHush' });
    }
    return { rate: HOLD.slow, ended: false };
  }
  if (h.phase === 'hush' && age >= HOLD.hushMs) go('pop');
  if (h.phase === 'pop') {
    const every = popEvery(h);
    while (h.popped < h.marks.length && s.t - h.at >= h.popped * every) {
      const v = h.marks[h.popped]!;
      h.popped += 1;
      tell(s, { type: 'holdPop', x: s.foe.x + v.x, y: s.foe.y + v.y, n: h.popped });
    }
    if (h.popped < h.marks.length || s.t - h.at < h.marks.length * every)
      return { rate: 0, ended: false };
    if (h.turned.length === 0) return { rate: 0, ended: true };
    go('fly');
    tell(s, { type: 'holdFly', n: h.turned.length });
  }
  return { rate: 0, ended: h.phase === 'fly' && s.t - h.at >= HOLD.flyMs };
}
