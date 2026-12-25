import { expect, it } from 'vitest';
import { getGameData } from '../../data';
import { auctionPlan, feudPlan } from '../../ui/windows/feud';
import type { InputFrame } from '../engine/types';
import { createFairScene, type AuctionPlan, type FeudPlan } from './index';

const data = getGameData();
type Seen = { buttons: { id: string; x: number; y: number; w: number; h: number; off: boolean }[] };

function play(plan: FeudPlan | AuctionPlan) {
  const scene = createFairScene(plan, { finish: () => {}, labels: {} });
  let t = 0;
  const step = (events: InputFrame['events']) =>
    scene.update(
      16,
      { events, isDown: false, heldMs: 0, x: 0, y: 0, dragDx: 0, moveDx: 0, axis: 0 },
      (t += 3000),
    );
  // 그린 때를 시계로 쓴다. 그림은 보지 않는다
  const g = new Proxy({} as Record<string | symbol, unknown>, {
    get: (o, k) => o[k] ?? (() => ({ width: 10, addColorStop: () => {} })),
    set: (o, k, v) => ((o[k] = v), true),
  }) as unknown as CanvasRenderingContext2D;
  const seen = () => scene.inspect!() as unknown as Seen & Record<string, unknown>;
  const press = (id: string) => {
    step([]);
    scene.render(g, { width: 360, height: 640 } as never);
    const b = seen().buttons.find((x) => x.id === id && !x.off)!;
    step([{ type: 'tap', t, x: b.x + b.w / 2, y: b.y + b.h / 2 } as never]);
    scene.render(g, { width: 360, height: 640 } as never);
  };
  return { scene, press, seen };
}

it('장사 겨루기를 도중에 그만두면 앞서고 있어도 이긴 것이 아니다', () => {
  let ahead = 0;
  for (let i = 0; i < 20; i++) {
    const { scene, press, seen } = play(feudPlan(data, `s${i}`, data.feud.war.firstDay));
    for (const g of [0, 1, 2]) press(`tag-${g}-3`);
    press('open');
    const [mine, his] = scene.currentResult().score!;
    if (Number(seen().mine) > Number(seen().his)) ahead++;
    expect(mine).toBe(seen().mine);
    expect(his).toBeGreaterThanOrEqual(mine);
  }
  // 앞선 판이 있어야 이 시험에 뜻이 있다
  expect(ahead).toBeGreaterThan(0);
});

it('궤짝의 속을 본 뒤에 그만두어도 산 것은 산 것이다', () => {
  const lots = data.feud.auction.pool.slice(0, 3);
  const { scene, press, seen } = play(auctionPlan(data, 'q', lots, 1_000_000));
  for (let i = 0; i < 20 && !seen().open; i++) press('leap');
  expect(seen().sold).toBe('me');
  expect(scene.currentResult().bids).toEqual([seen().price, null, null]);
  press('next');
  expect(scene.currentResult().bids![0]).toBeGreaterThan(0);
  expect(scene.currentResult().bids).toHaveLength(3);
});
