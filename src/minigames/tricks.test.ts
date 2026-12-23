/** M8-07d 비법 행위: 판 화면의 단추와 T 키로 쓰고, 그 성과가 코어 검증을 통과한다 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { checkFishingResult, fishingPlanFor, type FishingResult } from '../core/jobs/fishing';
import {
  checkMiningResult,
  liftHit,
  listenHit,
  makeMiningPlan,
  sidesOf,
  veinHit,
  type MiningResult,
} from '../core/jobs/mining';
import { makeWorkshopPlan, replayWorkshop, type WorkshopResult } from '../core/jobs/workshop';
import { createInitialState, type GameState } from '../core/state';
import { inRect, type Rect } from './engine/grid';
import type { InputEvent, Scene } from './engine/types';
import { CHUM_BUTTON, createFishingScene, SLACK_BUTTON } from './fishing';
import { createMiningScene, miningLayout } from './mining';
import { createWorkshopScene, workshopLayout } from './workshop';

const data = getGameData();
const STEP = 1000 / 60;

function knownAt(tier: number, ...fields: string[]): GameState {
  const s = createInitialState(data, { seed: 'trick', now: 0 });
  s.player.gradeId = 'grade.g3';
  for (const f of fields) s.fame.points[f] = data.fame.tiers[tier - 1]!.min;
  return s;
}
const known = (...fields: string[]) => knownAt(1, ...fields);

function harness<R>(make: (finish: (r: R) => void) => Scene<R>) {
  let finished: R | null = null;
  const scene = make((r) => (finished = r));
  let t = 0;
  let down = false;
  const step = (events: object[] = []) => {
    t += STEP;
    const input = events.map((e) => ({ t: t - STEP / 2, ...e })) as InputEvent[];
    const idle = { isDown: down, heldMs: 0, x: 0, y: 0, dragDx: 0, moveDx: 0, axis: 0 as const };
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
    hold: (on: boolean) => {
      down = on;
    },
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

describe('줄 놓아주기', () => {
  it('버틸 때 단추를 누르면 그 버티기가 끝나고, 누른 손으로는 감기지 않는다', () => {
    const s = knownAt(2, 'fame.fisher');
    s.jobs.active = { jobId: data.jobs.fishing.id, zoneId: 'zone.dock', day: 1, hour: 8 };
    const real = fishingPlanFor(s, data)!;
    expect(real.slack).toBe(true);
    // 첫 그림자가 에픽이고 줄이 끊어지지 않는 판으로 바꾼다
    const itemId = data.rarity.finds.find((f) => data.itemById[f.item]!.rarity === 'epic')!.item;
    const option = { ...real.catches[0]!, itemId, power: 1 };
    const plan = {
      ...real,
      catches: [option, ...real.catches],
      find: { itemId, grade: 'epic' as const, color: '#fff', cast: 0 },
      casts: real.casts.map((c) => ({ ...c, shadows: [{ distance: 0.5, reach: 1, itemId }] })),
      rod: { ...real.rod, tensionMax: 1e6 },
      safeLow: -1,
      safeHigh: 1e6,
    };
    const h = harness<FishingResult>((finish) => createFishingScene(plan, { finish, labels: {} }));
    h.step([{ type: 'press', x: 100, y: 300 }]);
    h.step([{ type: 'release', x: 100, y: 300 }]);
    for (let k = 0; k < 3000 && h.view().phase !== 'bite'; k++) h.step();
    h.step([{ type: 'press', x: 100, y: 300 }]);
    expect(h.view().phase).toBe('reeling');
    h.hold(true);
    for (let k = 0; k < 3000 && h.view().rush !== 'on'; k++) h.step();
    expect(h.view()).toMatchObject({ rush: 'on', slackReady: true });
    const at = { x: SLACK_BUTTON.x + 5, y: SLACK_BUTTON.y + 5 };
    const tension = h.view().tension as number;
    h.step([{ type: 'press', ...at }]);
    expect(h.view()).toMatchObject({ rush: null, slackReady: false });
    h.wait(100);
    expect(h.view().tension as number).toBeLessThan(tension);
  });
});

describe('결 따라 캐기와 통째로 들어내기', () => {
  const planAt = (tier: number) =>
    makeMiningPlan(knownAt(tier, 'fame.miner'), data, 'mine.backhill', 1, 8);
  const cellRect = (size: number, i: number, layout: ReturnType<typeof miningLayout>): Rect => ({
    x: layout.x0 + (i % size) * (layout.cell + layout.gap),
    y: layout.y0 + Math.floor(i / size) * (layout.cell + layout.gap),
    w: layout.cell,
    h: layout.cell,
  });

  it('캐낸 광석을 두 번 두드리면 이어진 것이 함께 나온다', () => {
    const base = planAt(2);
    const ore = base.ores[0]!.itemId;
    const plan = {
      ...base,
      revealed: [],
      cells: base.cells.map((_, i) => ({
        ore: i < 3 || i > 40 ? ore : null,
        cracked: false,
        hard: false,
      })),
    };
    delete (plan as { find?: unknown }).find;
    const h = harness<MiningResult>((finish) => createMiningScene(plan, { finish, labels: {} }));
    const { layout } = h.view() as { layout: ReturnType<typeof miningLayout> };
    const first = cellRect(plan.size, 0, layout);
    h.tap(first);
    h.tap(first);
    expect(h.view()).toMatchObject({ veinPick: 0, collected: 1 });
    h.tap(first);
    expect(h.view()).toMatchObject({ collected: 3, strokesLeft: plan.strokes - 2 });
    expect(h.now().hits).toEqual([0, veinHit(0)]);
    expect(checkMiningResult(plan, h.now())).toEqual({ ok: true });
  });

  it('명인은 단추가 넷이고 서로 겹치지 않으며, 튕긴 원석을 들어낼 수 있다', () => {
    const base = planAt(3);
    expect(base.lift).toBe(true);
    const gem = base.size * 2 + 2;
    const itemId = data.legendById['legend.night_sky']!.item;
    const plan = {
      ...base,
      revealed: sidesOf(base.size, gem),
      cells: base.cells.map((c, i) => ({
        ...c,
        ore: i === gem ? itemId : i === 0 ? base.ores[0]!.itemId : null,
        cracked: false,
        hard: false,
      })),
      find: { itemId, grade: 'legend' as const, color: '#fff', cells: [gem], glint: [] },
    };
    const h = harness<MiningResult>((finish) => createMiningScene(plan, { finish, labels: {} }));
    const { layout } = h.view() as { layout: ReturnType<typeof miningLayout> };
    const all = miningLayout(base.size, 360, true, true, true);
    const buttons = [
      all.markButton,
      all.blastButton!,
      all.listenButton!,
      all.liftButton!,
      all.quitButton,
    ];
    buttons.forEach((b, i) => {
      expect(b.w).toBeGreaterThanOrEqual(44);
      if (i > 0) expect(b.x).toBeGreaterThanOrEqual(buttons[i - 1]!.x + buttons[i - 1]!.w);
    });
    h.tap(cellRect(plan.size, gem, layout));
    expect(h.view()).toMatchObject({ felt: [gem], note: 'unbroken' });
    h.trick();
    h.trick();
    expect(h.view().liftMode).toBe(true);
    h.tap(cellRect(plan.size, gem, layout));
    expect(h.view()).toMatchObject({ note: 'lifted', liftMode: false, collected: 1 });
    expect(h.now().hits).toEqual([gem, liftHit(gem)]);
    expect(checkMiningResult(plan, h.now())).toEqual({ ok: true });
  });
});
