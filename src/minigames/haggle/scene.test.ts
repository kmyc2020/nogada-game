import { describe, expect, it } from 'vitest';
import { getGameData } from '../../data';
import { addToInventory } from '../../core/inventory';
import {
  checkHaggleResult,
  makeHagglePlan,
  replayHaggle,
  type HaggleLotKey,
  type HaggleResult,
} from '../../core/jobs/haggle';
import { createInitialState } from '../../core/state';
import type { InputEvent, InputFrame } from '../engine/types';
import { createHaggleScene, HAGGLE_LAYOUT as L, type HaggleSetup } from './index';

const data = getGameData();
const STEP = 1000 / 60;

function setupFor(hour = 8): HaggleSetup {
  const s = createInitialState(data, { seed: 'haggle-scene', now: 0 });
  s.player.gradeId = 'grade.g2';
  addToInventory(s.inventory, 'fish.rockfish', 6);
  addToInventory(s.inventory, 'ore.iron', 8);
  const plan = makeHagglePlan(s, data, 'stall.ferry_market', 2, hour);
  const display: HaggleLotKey[] = [
    { itemId: 'fish.rockfish', age: 0, quality: 0 },
    { itemId: 'ore.iron', age: 0, quality: 0 },
  ];
  const items = Object.fromEntries(data.items.map((i) => [i.id, { name: i.name, emoji: i.emoji }]));
  return { plan, display, items };
}

function frame(over: Partial<InputFrame> = {}): InputFrame {
  return {
    events: [],
    isDown: false,
    heldMs: 0,
    x: 180,
    y: 320,
    dragDx: 0,
    moveDx: 0,
    axis: 0,
    ...over,
  };
}

function harness(setup = setupFor()) {
  let finished: HaggleResult | null = null;
  const scene = createHaggleScene(setup, { finish: (r) => (finished = r), labels: {} });
  let t = 0;
  const step = (over: Partial<InputFrame> = {}) => {
    t += STEP;
    scene.update(STEP, frame(over), t);
  };
  const send = (...events: InputEvent[]) => step({ events });
  const tapAt = (r: { x: number; y: number; w: number; h: number }) =>
    send({ type: 'tap', t, x: r.x + r.w / 2, y: r.y + r.h / 2 });
  const key = () => send({ type: 'tap', t, x: 0, y: 0, byKey: true });
  const cmd = (command: 'left' | 'right' | 'up' | 'down' | 'mark' | 'tool') =>
    send({ type: 'command', t, command });
  const info = () => scene.inspect!() as Record<string, unknown>;
  return { scene, step, send, tapAt, key, cmd, info, result: () => finished, setup };
}

describe('흥정 장면', () => {
  it('처음 값은 장터 값 × startPrice, ←→는 1냥, ↑↓는 5%씩', () => {
    const h = harness();
    const i0 = h.info();
    expect(i0.phase).toBe('bargain');
    const market = i0.marketPrice as number;
    expect(i0.price).toBe(Math.round(market * h.setup.plan.startPrice));
    h.cmd('right');
    expect(h.info().price).toBe((i0.price as number) + 1);
    h.cmd('left');
    h.cmd('left');
    expect(h.info().price).toBe((i0.price as number) - 1);
    h.cmd('up');
    expect(h.info().price).toBe((i0.price as number) - 1 + Math.max(1, Math.round(market * 0.05)));
  });

  it('장터 값 × gouge.ratio 이상을 부르면 바가지로 표시한다', () => {
    const h = harness();
    const market = h.info().marketPrice as number;
    expect(h.info().gouge).toBe(false);
    while ((h.info().price as number) < market * h.setup.plan.gouge.ratio) h.cmd('right');
    expect(h.info().gouge).toBe(true);
    h.cmd('left');
    expect(h.info().gouge).toBe((h.info().price as number) >= market * h.setup.plan.gouge.ratio);
  });

  it('슬라이더를 끌면 값이 바뀌고, 범위 밖으로 나가지 않는다', () => {
    const h = harness();
    const s = L.slider;
    h.step({ events: [{ type: 'press', t: 0, x: s.x + 1, y: s.y + s.h / 2 }], isDown: true });
    h.step({ isDown: true, x: s.x - 100, y: s.y });
    const low = h.info().price as number;
    h.step({ isDown: true, x: s.x + s.w + 100, y: s.y });
    const high = h.info().price as number;
    expect(high).toBeGreaterThan(low);
    const market = h.info().marketPrice as number;
    expect(low).toBe(Math.max(1, Math.floor(market * h.setup.plan.priceMin)));
    expect(high).toBe(Math.ceil(market * h.setup.plan.priceMax));
    h.send({ type: 'release', t: 0, x: 0, y: 0, heldMs: 100, cancelled: false });
    h.step({ x: s.x + 1, y: s.y });
    expect(h.info().price).toBe(high);
  });

  it('너무 비싸게 부르면 역제안이 나오고, 받으면 팔린다(버튼·F 키)', () => {
    const h = harness();
    const s = L.slider;
    h.send({ type: 'press', t: 0, x: s.x + s.w, y: s.y + s.h / 2 });
    h.send({ type: 'release', t: 0, x: 0, y: 0, heldMs: 50, cancelled: false });
    h.tapAt(L.offer);
    const after = h.info();
    if (after.status === 'bargain') {
      expect(after.counter).not.toBeNull();
      expect(after.reaction).toBe('outrageous');
      h.cmd('mark');
      expect(h.info().status).toBe('sold');
      expect(h.info().phase).toBe('outcome');
      expect(h.info().money).toBe((after.counter as number) * (after.qty as number));
    } else {
      expect(after.status).toBe('left');
    }
  });

  it('"안 팔아!"로 되돌아온 손님이 부른 값까지 막대가 닿는다(M9-82)', () => {
    const setup = setupFor();
    // 장터 값도 못 부르는 짧은 막대
    setup.plan = { ...setup.plan, refuses: 1, startPrice: 1, priceMax: 0.8 };
    setup.plan.customers = setup.plan.customers.map((c) => ({ ...c, mult: 0.7 }));
    const h = harness(setup);
    h.tapAt(L.offer);
    h.tapAt(L.ask);
    const { counter, price, marketPrice, refusesLeft } = h.info() as Record<string, number>;
    expect(refusesLeft).toBe(0);
    expect(counter!).toBeGreaterThan(marketPrice! * 0.8);
    expect(price!).toBeGreaterThanOrEqual(counter!);
  });

  it('끝까지 하면 결과가 코어 검증을 통과하고, 장면의 판 돈과 재생 결과가 같다', () => {
    for (const hour of [8, 11, 15]) {
      const h = harness(setupFor(hour));
      for (let k = 0; k < 200 && !h.result(); k++) {
        const i = h.info();
        if (i.phase === 'bargain') {
          // 값을 조금 내려 가며 부르고, 역제안이 있으면 받는다
          if (i.counter !== null && k % 2 === 1) h.cmd('mark');
          else h.key();
        } else {
          h.key();
        }
        h.step();
      }
      const r = h.result();
      expect(r).not.toBeNull();
      expect(checkHaggleResult(h.setup.plan, r).ok).toBe(true);
      const replay = replayHaggle(h.setup.plan, r);
      expect(replay.ok && replay.session.money).toBe(h.info().money);
    }
  });

  it('보내기(B 키)는 팔지 않고 다음 손님으로', () => {
    const h = harness();
    h.cmd('tool');
    expect(h.info().status).toBe('passed');
    expect(h.info().phase).toBe('outcome');
    h.tapAt(L.next);
    expect(h.info().shown).toBe(1);
  });

  it('중간에 끝내도 그때까지의 기록이 검증을 통과한다', () => {
    const h = harness();
    h.key();
    const r = h.scene.currentResult();
    expect(r.moves).toHaveLength(1);
    expect(checkHaggleResult(h.setup.plan, r).ok).toBe(true);
  });
});

describe('내 가게의 까다로운 손님(M9-30a)', () => {
  const shop = () => {
    const s = createInitialState(data, { seed: 'fussy-scene', now: 0 });
    s.player.gradeId = 'grade.g3';
    s.shop.spotId = 'spot.naru_main';
    addToInventory(s.inventory, 'ore.iron', 60);
    const plan = makeHagglePlan(s, data, 'stall.shop_main', 2, 9);
    // 까다로운 손님이 맨 먼저 오게
    plan.customers.splice(0, 1);
    const display = [{ itemId: 'ore.iron', age: 0, quality: 0 }];
    return harness({ plan, display, items: { 'ore.iron': { name: '철광석', emoji: '⚙️' } } });
  };

  it('걷는 동안의 첫 손짓은 걸음만 건너뛰고, 그다음에 고른 값을 부른다', () => {
    const h = shop();
    h.step();
    expect(h.info()).toMatchObject({ walking: true, phase: 'bargain' });
    expect(h.info().fussy).toBeTruthy();
    h.tapAt(L.tiers[3]!);
    expect(h.info()).toMatchObject({ moves: 0, walking: false });
    h.tapAt(L.tiers[0]!);
    expect(h.info()).toMatchObject({ moves: 1, status: 'sold', phase: 'outcome' });
  });

  it('키보드로도 값을 고르고, 너무 부르면 한 번에 떠난다', () => {
    const h = shop();
    const { mood } = h.setup.plan.customers[0]!.fussy!;
    h.step();
    h.cmd('up');
    for (let i = 0; i < 4; i++) h.cmd('up');
    h.key();
    expect(h.info()).toMatchObject({ moves: 1, status: mood === 3 ? 'sold' : 'left' });
    expect(checkHaggleResult(h.setup.plan, h.scene.currentResult!()).ok).toBe(true);
  });
});
