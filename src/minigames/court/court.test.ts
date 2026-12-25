/** 관아 마당(M9-40h): 누르는 곳이 넉넉하고, 셋까지만 묻고, 고른 대로 판결이 나온다. 글이 빠진 곳이 없다 */
import { describe, expect, it } from 'vitest';
import { CASES } from '../../core/courtCases';
import { getGameData } from '../../data';
import { COURT_LABELS, PICKS, RULES } from '../../ui/courtText';
import { BUILT, SPOTS } from '../../world/court';
import type { InputFrame } from '../engine/types';
import { createCourtScene, type CourtResult } from './index';

type See = {
  phase: string;
  asked: number;
  right: boolean;
  buttons: { id: string; x: number; y: number; w: number; h: number; off: boolean }[];
};
function yard(def = CASES[0]!) {
  let result: CourtResult | null = null;
  const scene = createCourtScene({ def }, {
    labels: COURT_LABELS,
    finish: (r: CourtResult) => (result = r),
  } as never);
  let now = 0;
  const see = () => scene.inspect!() as See;
  const tap = (id: string) => {
    const b = see().buttons.find((x) => x.id === id)!;
    now += 500;
    const e = { type: 'tap', t: now, x: b.x + b.w / 2, y: b.y + b.h / 2 };
    scene.update(16, { events: [e] } as unknown as InputFrame, now);
  };
  return { tap, see, result: () => result };
}

describe('관아 마당', () => {
  it('듣고, 보고, 셋을 묻고, 판결한다', () => {
    const g = yard();
    const sizes: See['buttons'] = [];
    const tap = (id: string) => {
      sizes.push(...g.see().buttons);
      g.tap(id);
    };
    for (let i = 0; i < 5; i++) tap('next');
    for (const id of ['proof0', 'proof1', 'side0', 'ask0', 'ask1', 'ask1', 'ask2', 'ask3']) tap(id);
    expect(g.see().asked).toBe(3);
    expect(g.see().buttons.find((b) => b.id === 'ask3')!.off).toBe(true);
    for (const id of ['book', 'close', 'judge', 'back', 'judge', 'who1', 'way2']) tap(id);
    expect(g.see()).toMatchObject({ phase: 'truth', right: true });
    tap('after');
    expect(g.result()).toBeNull();
    tap('end');
    expect(g.result()).toEqual({ verdict: { blame: 1, way: 2 } });
    for (const b of sizes) expect(Math.min(b.w, b.h), b.id).toBeGreaterThanOrEqual(46);
  });

  it('오해인 다툼은 둘 다 참말이 맞다', () => {
    const g = yard(CASES.find((c) => c.liar === null));
    for (let i = 0; i < 5; i++) g.tap('next');
    for (const id of ['judge', 'both', 'way0']) g.tap(id);
    expect(g.see().right).toBe(true);
  });

  it('고를 것과 정할 것마다 글과 그림과 자리가 있다', () => {
    const { court } = getGameData();
    for (const id of court.picks.flatMap((p) => p.options)) {
      expect(PICKS[id], id).toBeDefined();
      expect(BUILT[id], id).toBeDefined();
      expect(SPOTS[id], id).toBeDefined();
    }
    for (const r of court.rules)
      expect(Object.keys(RULES[r.id]!.options).sort()).toEqual([...r.options].sort());
  });
});
