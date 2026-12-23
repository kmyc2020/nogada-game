/** 장면이 모든 단계에서 오류 없이 그려지는지: 가짜 캔버스에 처음 몇 초를 그려 본다 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { NO_HAPPENING } from '../core/happenings';
import { makeFirePlan, replayFire, type CookResult } from '../core/cooking';
import { makeCarryPlan } from '../core/jobs/carry';
import { makeFishingPlan } from '../core/jobs/fishing';
import { makeFarmcarePlan } from '../core/jobs/farmcare';
import { defaultDisplay, makeHagglePlan } from '../core/jobs/haggle';
import { makeMiningPlan } from '../core/jobs/mining';
import { addToInventory } from '../core/inventory';
import { addPet } from '../core/pets';
import { makeWorkshopPlan } from '../core/jobs/workshop';
import { createInitialState, type GameState } from '../core/state';
import { createCarryScene } from './carry';
import { createCookingScene } from './cooking';
import { loadLayout } from './carry/layout';
import type { InputEvent, InputFrame, Scene } from './engine/types';
import { CHUM_BUTTON, createFishingScene } from './fishing';
import { createFarmcareScene } from './farmcare';
import { createHaggleScene } from './haggle';
import { createMiningScene, miningLayout } from './mining';
import { createWorkshopScene, workshopLayout } from './workshop';

const data = getGameData();

/** 무엇을 불러도 되는 2D 캔버스. 글자 너비만 어림해 준다 */
function fakeCanvas() {
  const texts: string[] = [];
  const store: Record<string | symbol, unknown> = {
    measureText: (s: string) => ({ width: s.length * 8 }),
    fillText: (s: string) => void texts.push(s),
  };
  const any: unknown = new Proxy(() => any, {
    get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : any),
    apply: () => any,
  });
  const g = new Proxy(store, {
    get: (o, k) => (k in o ? o[k] : () => any),
    set: (o, k, v) => ((o[k] = v), true),
  }) as unknown as CanvasRenderingContext2D;
  return { g, texts };
}

const today = (id: string | null) => {
  const s = structuredClone(createInitialState(data, { seed: 'draw', now: 0 }));
  s.clock.day = 9;
  s.player.gradeId = 'grade.g3';
  s.tools.owned.push('tool.weapon.sword1');
  s.tools.equipped['slot.weapon'] = 'tool.weapon.sword1';
  s.happening = { ...NO_HAPPENING, id: id && `happening.${id}` };
  return s;
};

/** 정해진 때에 한 번씩 누르며 sec초를 그린다 */
function run(scene: Scene<unknown>, taps: readonly (readonly [number, number])[], sec = 6) {
  const { g, texts } = fakeCanvas();
  const STEP = 1000 / 60;
  const every = 20;
  for (let n = 1; n < (sec * 1000) / STEP; n++) {
    const t = n * STEP;
    const k = Math.floor(n / every) - 1;
    const at = taps.length > 0 ? taps[Math.max(0, k) % taps.length]! : ([180, 320] as const);
    const phase = n % every;
    const [x, y] = at;
    const events: InputEvent[] = [];
    if (k >= 0 && taps.length > 0) {
      if (phase === 0) events.push({ type: 'press', t, x, y });
      if (phase === 6) {
        events.push({ type: 'release', t, x, y, heldMs: 100, cancelled: false });
        events.push({ type: 'tap', t, x, y } as InputEvent);
      }
    }
    const isDown = k >= 0 && phase < 6 && taps.length > 0;
    const input: InputFrame = {
      events,
      isDown,
      heldMs: isDown ? phase * STEP : 0,
      x,
      y,
      dragDx: 0,
      moveDx: 0,
      axis: 0,
    };
    scene.update(STEP, input, t);
    scene.render(g, { width: 360, height: 640 } as Parameters<typeof scene.render>[1]);
  }
  return texts;
}

/** 여섯 분야에서 모두 이름난 사람(M8-07d): 비법 행위 그림까지 그려 본다 */
const famed = (id: string | null) => {
  const s = today(id);
  for (const f of data.fame.fields) s.fame.points[f.id] = data.fame.tiers[0]!.min;
  return s;
};

const ctx = () => ({ finish: () => {}, labels: {} });
const mid = (r: { x: number; y: number; w: number; h: number }) =>
  [r.x + r.w / 2, r.y + r.h / 2] as const;

describe('장면 그리기', () => {
  for (const id of [null, 'school'])
    it(`낚시 (${id ?? '보통 날'})`, () => {
      const plan = makeFishingPlan(today(id), data, 'zone.dock', 9, 8);
      const texts = run(createFishingScene(plan, ctx()) as Scene<unknown>, [[180, 320]], 15);
      expect(texts.includes('school')).toBe(id === 'school');
    });

  for (const id of [null, 'leak'])
    it(`광맥 (${id ?? '보통 날'})`, () => {
      const plan = makeMiningPlan(today(id), data, 'mine.backhill', 9, 8);
      const taps = Array.from({ length: 16 }, (_, i) => [40 + (i % 8) * 38, 260] as const);
      expect(run(createMiningScene(plan, ctx()) as Scene<unknown>, taps).length).toBeGreaterThan(0);
    });

  for (const id of [null, 'moving'])
    it(`짐 나르기 (${id ?? '보통 날'})`, () => {
      const plan = makeCarryPlan(today(id), data, 'errand.rice_sacks', 9, 8);
      const spots = plan.pile && loadLayout(plan.pile.length);
      const taps = spots
        ? [...spots.crates.slice(0, plan.boxes).map(mid), mid(spots.depart)]
        : [[180, 320] as const];
      const scene = createCarryScene(plan, ctx()) as Scene<unknown>;
      run(scene, taps, 12);
      expect(scene.inspect!()!.phase).not.toBe('loading');
    });

  it('불 보기: 다 끓을 때까지 그리고 기록을 돌려준다', () => {
    const plan = { ...makeFirePlan(today(null), data, 'meal.hotpot'), emojis: ['🐟', '🐟', '🥬'] };
    let done: CookResult | null = null;
    const scene = createCookingScene(plan, { finish: (r) => (done = r), labels: {} });
    expect(run(scene as Scene<unknown>, [[180, 320]], 15)).toContain('🥬');
    expect(done).not.toBeNull();
    expect(replayFire(plan, done)).toBeCloseTo(scene.inspect!()!.score as number, 10);
  });

  it('이름난 사람의 낚시·광맥·공방(비법 행위)', () => {
    const fish = createFishingScene(makeFishingPlan(famed(null), data, 'zone.dock', 9, 8), ctx());
    expect(run(fish as Scene<unknown>, [mid(CHUM_BUTTON)], 5)).toContain('chum');
    const mine = makeMiningPlan(famed(null), data, 'mine.backhill', 9, 8);
    const at = miningLayout(mine.size, 360, mine.blasts > 0, true).listenButton!;
    const texts = run(createMiningScene(mine, ctx()) as Scene<unknown>, [mid(at), [60, 180]]);
    expect(texts).toContain('listenModeOn');
    const s = famed(null);
    s.tools.equipped['slot.rack'] = 'tool.rack.bamboo';
    s.inventory.push({ itemId: 'fish.mackerel', qty: 99, age: 0, quality: 0 });
    const craft = makeWorkshopPlan(s, data, data.recipeById['recipe.dried_mackerel']!, 9, 8);
    const work = createWorkshopScene({ ...craft, extra: { drift: 1, band: [40, 60] } }, ctx());
    expect(run(work as Scene<unknown>, [mid(workshopLayout().buttons[0]!)])).toContain('extraAsk');
  });
});

describe('판에 함께 온 펫(M8-08e)', () => {
  const withPet = (id: string) => {
    const s = today(null);
    s.pets.with = [addPet(s, data, id).no];
    return s;
  };
  const drawn = (texts: string[], emoji: string) => texts.some((x) => x.includes(emoji));

  it('다섯 판 모두 펫을 그린다', () => {
    const scenes: [string, (s: GameState) => Scene<unknown>][] = [
      [
        'pet.pony',
        (s) =>
          createCarryScene(makeCarryPlan(s, data, data.jobs.carry.errands[0]!.id, 9, 8), ctx()),
      ],
      ['pet.otter', (s) => createFishingScene(makeFishingPlan(s, data, 'zone.dock', 9, 8), ctx())],
      [
        'pet.badger',
        (s) =>
          createMiningScene(makeMiningPlan(s, data, data.jobs.mining.layers[0]!.id, 9, 8), ctx()),
      ],
      [
        'pet.goat',
        (s) =>
          createFarmcareScene(
            makeFarmcarePlan(s, data, data.jobs.farmcare.fields[0]!.id, 9, 8),
            ctx(),
          ),
      ],
      [
        'pet.cat',
        (s) => {
          const plan = makeHagglePlan(s, data, data.jobs.haggle.stalls[0]!.id, 9, 8);
          return createHaggleScene(
            { plan, display: defaultDisplay(plan), items: data.itemById },
            ctx(),
          );
        },
      ],
    ];
    for (const [id, make] of scenes) {
      const s = withPet(id);
      addToInventory(s.inventory, 'fish.rockfish', 6);
      expect(drawn(run(make(s), [[180, 600]], 5), data.petById[id]!.emoji), id).toBe(true);
    }
  });
});
