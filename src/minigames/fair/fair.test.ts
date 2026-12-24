/** 겨루기 네 판이 누르는 것만으로 끝까지 가고, 어디서도 멈추거나 작은 단추가 나오지 않는다 (M8-04) */
import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import { getGameData } from '../../data';
import { fairText } from '../../ui/fairText';
import type { InputFrame } from '../engine/types';
import { createFairScene, type FairPlan, type FairResult, type InnPlan } from './index';

interface Pad {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  off: boolean;
}

const RIVAL = { name: '맞수', look: { shirt: '#333333', hat: 'gat' } } as const;
const fairPlan = (kind: FairPlan['kind'], n: number): FairPlan => ({
  kind,
  seed: `${kind}${n}`,
  level: n % 4,
  edge: n % 4,
  rival: RIVAL,
});

function play(plan: FairPlan | InnPlan, n: number) {
  let ended: FairResult | null = null;
  const scene = createFairScene(plan, {
    labels: fairText.labels,
    finish: (r: FairResult) => (ended = r),
  } as never);
  const small: Pad[] = [];
  const rng = createRng(`tap${n}`);
  for (let t = 0; t < 600_000 && !ended; t += 100) {
    const { phase, buttons } = scene.inspect!() as { phase: string; buttons: Pad[] };
    const live = buttons.filter((b) => !b.off);
    small.push(...buttons.filter((b) => b.w < 44 || b.h < 44 || b.x < 0 || b.x + b.w > 360));
    const b = live[Math.floor(rng.next() * live.length)];
    const at = phase === 'over' || !b ? { x: 180, y: 300 } : { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    const input = {
      events: [{ type: 'tap', t, ...at }],
      isDown: false,
      heldMs: 0,
      ...at,
    } as unknown as InputFrame;
    scene.update(100, input, t);
  }
  return { ended, small };
}

describe.each(['cook', 'race', 'wrestle', 'trade'] as const)('%s 판', (kind) => {
  it('아무거나 눌러도 끝까지 가고, 누르는 곳은 44px보다 작지 않다', () => {
    for (let n = 0; n < 12; n++) {
      const { ended, small } = play(fairPlan(kind, n), n);
      expect(ended, `${kind} ${n}`).not.toBeNull();
      expect(small).toEqual([]);
    }
  });
});

it('주막 씨름도 열두 장사 모두 끝까지 간다', () => {
  getGameData().inn.rivals.forEach((rival, n) => {
    const setup = { seed: `inn${n}`, rival, edge: n % 4 };
    const { ended, small } = play({ kind: 'inn', setup, rival, tip: rival.tips[1] }, n);
    expect(ended, rival.name).not.toBeNull();
    expect(small).toEqual([]);
  });
});
