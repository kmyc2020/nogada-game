/** 그림자와 싸우다 그만둬도 깎은 데까지는 남는다(M9-89) */
import { expect, it } from 'vitest';
import { getGameData } from '../../data';
import { combatOf } from '../../data/foes';
import type { InputFrame, PadKey } from '../engine/types';
import { createSelfScene } from './index';

it('싸우다 그만두면 그때까지 깎은 것이 결과에 남는다', () => {
  const words = { name: '', moons: '', halo: '', behind: '', rage: '' };
  const scene = createSelfScene(
    { seed: 'quit', config: combatOf(getGameData().combat), words, from: 'shadow' },
    { finish: () => {}, labels: {}, report: () => ({ ok: true }) },
  );
  const outcome = () => (scene.inspect!() as { outcome?: string }).outcome;
  let left = 1;
  for (let t = 16, n = 0; t < 40_000 && left === 1; t += 16, n++) {
    // 다가가며 벤다
    const keys = new Set<PadKey>(['up', ...(n % 20 < 3 ? (['attack'] as const) : [])]);
    const pad = {
      pointers: [],
      pressed: [],
      keys,
      keyPressed: n % 20 === 0 ? (['attack'] as PadKey[]) : [],
    };
    const frame = { events: [], isDown: false, heldMs: 0, x: 180, y: 320, pad };
    scene.update(16, { ...frame, dragDx: 0, moveDx: 0, axis: 0 } as InputFrame, t);
    if (outcome() === 'lost') break;
    left = scene.currentResult().left!;
  }
  expect(left).toBeLessThan(1);
  expect(left).toBeGreaterThan(0.5);
  expect(scene.currentResult().won).toBe(false);
});
