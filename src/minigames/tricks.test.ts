/** M8-07d 비법 행위: 판 화면의 단추와 T 키로 쓰고, 그 성과가 코어 검증을 통과한다 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { checkFishingResult, fishingPlanFor, type FishingResult } from '../core/jobs/fishing';
import {
  checkMiningResult,
  listenHit,
  makeMiningPlan,
  type MiningResult,
} from '../core/jobs/mining';
import { makeWorkshopPlan, replayWorkshop, type WorkshopResult } from '../core/jobs/workshop';
import { createInitialState, type GameState } from '../core/state';
import { inRect, type Rect } from './engine/grid';
import type { InputEvent, Scene } from './engine/types';
import { CHUM_BUTTON, createFishingScene } from './fishing';
import { createMiningScene, miningLayout } from './mining';
import { createWorkshopScene, workshopLayout } from './workshop';

const data = getGameData();
const STEP = 1000 / 60;

function known(...fields: string[]): GameState {
  const s = createInitialState(data, { seed: 'trick', now: 0 });
  s.player.gradeId = 'grade.g3';
  for (const f of fields) s.fame.points[f] = data.fame.tiers[0]!.min;
  return s;
}

function harness<R>(make: (finish: (r: R) => void) => Scene<R>) {
  let finished: R | null = null;
  const scene = make((r) => (finished = r));
  let t = 0;
  const step = (events: object[] = []) => {
    t += STEP;
    const input = events.map((e) => ({ t: t - STEP / 2, ...e })) as InputEvent[];
    const idle = { isDown: false, heldMs: 0, x: 0, y: 0, dragDx: 0, moveDx: 0, axis: 0 as const };
    scene.update(STEP, { events: input, ...idle }, t);
  };
  const at = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
  return {
    step,
    tap: (r: Rect) =>
      step([
        { type: 'press', ...at(r) },
        { type: 'tap', ...at(r) },
      ]),
    trick: () => step([{ type: 'command', command: 'trick' }]),
    wait: (ms: number) => {
      for (let k = 0; k < ms / STEP + 1 && !finished; k++) step();
    },
    view: () => scene.inspect!() as Record<string, unknown>,
    now: () => scene.currentResult!(),
    result: () => finished,
  };
}

describe('밑밥 뿌리기', () => {
  const planOf = (s: GameState) => {
    s.jobs.active = { jobId: data.jobs.fishing.id, zoneId: 'zone.dock', day: 1, hour: 8 };
    return fishingPlanFor(s, data)!;
  };
  const scene = (plan: ReturnType<typeof planOf>) =>
    harness<FishingResult>((finish) => createFishingScene(plan, { finish, labels: {} }));

  it('단추를 누르면 미끼 하나로 그림자가 모이고, 바로 또 뿌릴 수는 없다', () => {
    const plan = planOf(known('fame.fisher'));
    const h = scene(plan);
    expect(h.view().chumReady).toBe(true);
    const before = (h.view().shadows as number[]).length;
    h.tap(CHUM_BUTTON);
    expect(h.view().phase).toBe('chumming');
    h.wait(1000);
    expect(h.view()).toMatchObject({ phase: 'ready', baitLeft: plan.casts.length - 1 });
    expect((h.view().shadows as number[]).length).toBeGreaterThanOrEqual(Math.max(3, before));
    expect(h.view().chumReady).toBe(false);
    expect(h.now()).toMatchObject({ casts: 1, chums: [0] });
    expect(checkFishingResult(plan, h.now())).toEqual({ ok: true });
  });

  it('배우지 않았으면 그 자리를 눌러도 그냥 던진다', () => {
    const h = scene(planOf(known()));
    h.tap(CHUM_BUTTON);
    expect(h.view().phase).toBe('charging');
  });
});

describe('돌 소리 듣기', () => {
  it('듣기로 바꿔 줄을 두드리면 힘 하나로 그 줄의 광석 수가 붙는다', () => {
    const plan = makeMiningPlan(known('fame.miner'), data, 'mine.backhill', 1, 8);
    const h = harness<MiningResult>((finish) => createMiningScene(plan, { finish, labels: {} }));
    const layout = miningLayout(plan.size, 360, plan.blasts > 0, true);
    expect(layout.listenButton).not.toBeNull();
    expect(inRect(layout.quitButton, layout.listenButton!.x + 1, layout.listenButton!.y + 1)).toBe(
      false,
    );
    h.tap(layout.listenButton!);
    expect(h.view().listenMode).toBe(true);
    const cell = { x: layout.x0, y: layout.y0, w: layout.cell, h: layout.cell };
    h.tap(cell);
    const count = plan.cells.slice(0, plan.size).filter((c) => c.ore).length;
    expect(h.view()).toMatchObject({
      listenMode: false,
      strokesLeft: plan.strokes - 1,
      heard: [{ row: 0, count }],
    });
    expect(h.now().hits).toEqual([listenHit(0)]);
    expect(checkMiningResult(plan, h.now())).toEqual({ ok: true });
    // 키보드로도: T로 듣기, 커서가 있는 줄을 Space로
    h.trick();
    h.step([{ type: 'command', command: 'down' }]);
    h.step([{ type: 'tap', x: 0, y: 0, byKey: true }]);
    expect(h.view().heard).toHaveLength(2);
  });
});

describe('한 번 더 벼리기', () => {
  const recipe = data.recipeById['recipe.dried_mackerel']!;
  const planOf = () => {
    const s = known('fame.maker');
    s.tools.equipped['slot.rack'] = data.tools.find((t) => t.slot === 'slot.rack')!.id;
    for (const i of recipe.inputs)
      s.inventory.push({ itemId: i.item, qty: i.qty * 20, age: 0, quality: 0 });
    return makeWorkshopPlan(s, data, recipe, 1, 8);
  };
  const plan = planOf();
  const layout = workshopLayout();
  const start = () => {
    const h = harness<WorkshopResult>((finish) =>
      createWorkshopScene(plan, { finish, labels: {} }),
    );
    for (let i = 0; i < plan.bands.length; i++) h.tap(layout.buttons[0]!);
    return h;
  };

  it('차례를 다 마치면 덤 차례를 고를 수 있고, 고른 손질이 성과에 남는다', () => {
    const h = start();
    expect(h.view().phase).toBe('extra');
    h.tap(layout.buttons[2]!);
    expect(h.view().phase).toBe('over');
    h.wait(3000);
    expect(h.result()).toMatchObject({ extra: 2 });
    expect(replayWorkshop(plan, h.result()).ok).toBe(true);
  });

  it('이대로 마치면 덤 재료를 쓰지 않는다', () => {
    const h = start();
    h.tap(layout.finish);
    h.wait(3000);
    expect(h.result()).toEqual({ choices: plan.bands.map(() => 0) });
  });
});
