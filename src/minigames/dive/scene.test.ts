import { describe, expect, it } from 'vitest';
import { getGameData } from '../../data';
import { makeDivePlan, replayDive, type DivePlan, type DiveResult } from '../../core/jobs/dive';
import { createInitialState } from '../../core/state';
import type { InputFrame, PadKey, PadPointer } from '../engine/types';
import { createDiveScene, GLIDE } from './index';

const data = getGameData();
const STEP = 1000 / 60;
const real = makeDivePlan(
  createInitialState(data, { seed: 's', now: 0 }),
  data,
  'reef.meonmul',
  1,
  8,
);
const plan: DivePlan = {
  ...real,
  cells: real.cells.map((_, i) =>
    i === real.cols * 2 + real.start
      ? { kind: 'pile', item: 'sea.abalone' }
      : i === real.cols * 1 + real.start
        ? { kind: 'item', item: 'sea.conch' }
        : { kind: 'water' },
  ),
};

function harness(using: DivePlan = plan) {
  let finished: DiveResult | null = null;
  const scene = createDiveScene(
    { plan: using, items: {} },
    { finish: (r) => (finished = r), labels: {} },
  );
  let t = 0;
  const run = (ms: number, pad: { keys?: PadKey[]; pressKey?: PadKey; at?: PadPointer }) => {
    for (let k = 0; k * STEP < ms; k++) {
      t += STEP;
      const input: InputFrame = {
        events: [],
        isDown: false,
        heldMs: 0,
        x: 0,
        y: 0,
        dragDx: 0,
        moveDx: 0,
        axis: 0,
        pad: {
          pointers: pad.at ? [pad.at] : [],
          pressed: pad.at && k === 0 ? [{ ...pad.at, x: pad.at.startX, y: pad.at.startY }] : [],
          keys: new Set(pad.keys ?? []),
          keyPressed: k === 0 && pad.pressKey ? [pad.pressKey] : [],
        },
      };
      scene.update(STEP, input, t);
    }
  };
  return { scene, run, view: () => scene.inspect!(), result: () => finished as DiveResult | null };
}

describe('물질 장면', () => {
  it('가만히 있으면 아무리 기다려도 숨이 줄지 않는다', () => {
    const h = harness();
    h.run(300, { pressKey: 'down' });
    expect(h.view()).toMatchObject({ row: 1, breath: plan.breath - 1, bag: 1 });
    h.run(20_000, {});
    expect(h.view()).toMatchObject({ row: 1, breath: plan.breath - 1 });
  });

  it('톡 누르면 한 칸, 누르고 있으면 이어서 간다', () => {
    const h = harness();
    h.run(250, { pressKey: 'down' });
    expect(h.view().row).toBe(1);
    h.run(900, { keys: ['down'] });
    expect(h.view().row as number).toBeGreaterThanOrEqual(4);
  });

  it('물 위에서는 단추로 들어가고, 돌무더기에서는 캔다. 세 번 나오면 끝난다', () => {
    const h = harness();
    h.run(300, { pressKey: 'attack' });
    h.run(300, { pressKey: 'down' });
    h.run(500, { pressKey: 'attack' });
    expect(h.view().bag).toBe(2);
    h.run(700, { keys: ['up'] });
    expect(h.view()).toMatchObject({ row: 0, kept: 2, divesLeft: plan.dives - 1 });
    for (let i = 1; i < plan.dives; i++) {
      h.run(300, { pressKey: 'down' });
      h.run(600, { pressKey: 'up' });
    }
    h.run(2000, {});
    expect(h.result()).not.toBeNull();
    expect(replayDive(plan, h.result())!.kept).toEqual(['sea.conch', 'sea.abalone']);
  });

  it('왼쪽 스틱을 아래로 끌면 내려가고, 오른쪽을 누르면 단추로 친다', () => {
    const h = harness();
    h.run(500, { at: { id: 1, startX: 74, startY: 562, x: 74, y: 600 } });
    const row = h.view().row as number;
    expect(row).toBeGreaterThanOrEqual(2);
    h.run(300, {});
    expect(h.view().row).toBe(row);
  });

  it('물길 타기를 켜고 내려가면 세 칸을 숨 하나로 가고, 물질마다 한 번이다', () => {
    const taught = { ...plan, glide: 3 };
    const h = harness(taught);
    const at = { id: 2, startX: GLIDE.x, startY: GLIDE.y, x: GLIDE.x, y: GLIDE.y };
    h.run(100, { at });
    expect(h.view()).toMatchObject({ gliding: true, row: 0 });
    h.run(300, { pressKey: 'down' });
    // 두 번째 줄의 돌무더기는 그냥 지난다. 지나는 소라는 담긴다
    expect(h.view()).toMatchObject({ row: 3, breath: taught.breath - 1, bag: 1, glide: null });
    h.run(300, { pressKey: 'dash' });
    expect(h.view().gliding).toBe(false);
  });
});
