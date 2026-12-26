/** 알까기 상대 셋(ICE §9.3). 봐주는 이는 없지만 저마다 버릇이 있고, 버릇을 알면 이긴다 */
import type { Rng } from '../../core/rng';
import { leftOf, settle, toEdge, type Board, type Kind, type Stone } from './rules';

export type FoeId = 'granpa' | 'kid' | 'bear';
export interface Move {
  id: number;
  dir: number;
  power: number;
  /** 눈이 보는 알 */
  target: number;
}
export const FOES: Readonly<
  Record<FoeId, { stones: readonly Kind[]; prize: Kind; shake: number }>
> = {
  granpa: { stones: ['clear', 'clear', 'clear', 'clear', 'clear'], prize: 'flat', shake: 3 },
  kid: { stones: ['clear', 'clear', 'clear', 'clear', 'clear'], prize: 'bouncy', shake: 9 },
  bear: { stones: ['ember'], prize: 'ember', shake: 6 },
};
export const ORDER: readonly FoeId[] = ['granpa', 'kid', 'bear'];

const POWERS: Readonly<Record<FoeId, readonly number[]>> = {
  granpa: [0.3, 0.4, 0.5],
  kid: [1],
  bear: [0.35, 0.45, 0.6],
};

/** 고를 수 있는 수: 제 알마다 내 알을 곧게, 그리고 조금 비켜서 겨눈다 */
function tries(b: Board, foe: FoeId): Move[] {
  const own = b.stones.filter((s) => s.side === 1 && !s.out);
  const mine = b.stones.filter((s) => s.side === 0 && !s.out);
  return own.flatMap((s) =>
    mine.flatMap((t) => {
      const dir = Math.atan2(t.y - s.y, t.x - s.x);
      const off = Math.asin(Math.min(0.9, t.r / Math.hypot(t.x - s.x, t.y - s.y)));
      return [-0.8, 0, 0.8].flatMap((k) =>
        POWERS[foe].map((power) => ({ id: s.id, dir: dir + off * k, power, target: t.id })),
      );
    }),
  );
}

export function choose(b: Board, foe: FoeId, rng: Rng): Move {
  const [mine, own] = [leftOf(b, 0), leftOf(b, 1)];
  const near = (s: Stone) => toEdge(s);
  const worth = (m: Move): number => {
    const t = b.stones.find((s) => s.id === m.target)!;
    const end = settle(b, m.id, m.dir, m.power);
    const sunk = mine - leftOf(end, 0);
    const lost = own - leftOf(end, 1);
    // 꼬마는 제 알이 빠지는 것을 셈하지 않는다
    if (foe === 'kid') return sunk * 5 + rng.range(0, 9);
    // 할아범은 끝에 가까운 알부터 살살 밀어 낸다
    if (foe === 'granpa') return sunk * 10 - lost * 14 - near(t) / 12 + rng.range(0, 5);
    // 곰은 많이 맞는 쪽으로 굴린다. 구멍에 제가 빠지는 것은 조금만 겁낸다
    const moved = end.stones.filter((s, i) => {
      const was = b.stones[i]!;
      return s.side === 0 && !was.out && Math.hypot(s.x - was.x, s.y - was.y) > 6;
    }).length;
    return moved * 6 + sunk * 5 - lost * 20 + rng.range(0, 6);
  };
  let best: Move | null = null;
  let top = -Infinity;
  for (const m of tries(b, foe)) {
    const w = worth(m);
    if (w > top) [best, top] = [m, w];
  }
  const m = best!;
  const shake = (FOES[foe].shake * Math.PI) / 180;
  return { ...m, dir: m.dir + rng.range(-shake, shake) };
}
