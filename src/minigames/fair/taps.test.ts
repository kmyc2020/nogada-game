import { expect, it } from 'vitest';
import { getGameData } from '../../data';
import { tavernLines } from '../../ui/tavernText';
import type { InputFrame } from '../engine/types';
import { createFairScene } from './index';

it('화면이 버벅여 누름 둘이 한꺼번에 와도 둘 다 듣는다', () => {
  const data = getGameData();
  const patron = data.tavern.patrons[0]!;
  const need = patron.needs[0]!;
  const scene = createFairScene(
    {
      kind: 'tavern',
      setup: {
        asks: 1,
        seats: [
          {
            name: patron.name,
            look: patron.look,
            need,
            lines: tavernLines[need.id]!,
            regular: false,
          },
        ],
        tray: [],
      },
    },
    { finish: () => {}, labels: {} },
  );
  const tap = { type: 'tap', t: 1, x: 100, y: 600 } as const;
  const input: InputFrame = {
    events: [tap, tap],
    isDown: false,
    heldMs: 0,
    x: 100,
    y: 600,
    dragDx: 0,
    moveDx: 0,
    axis: 0,
  };
  // 끝내기는 두 번 눌러야 한다
  scene.update(16, input, 16);
  scene.update(16, { ...input, events: [] }, 32);
  expect(scene.inspect!()).toMatchObject({ phase: 'over' });
});
