import { expect, it } from 'vitest';
import { getGameData } from '../../data';
import { addToInventory } from '../inventory';
import { createInitialState } from '../state';
import { applyHaggleMove, isGouge, makeHagglePlan, startHaggle } from './haggle';

const data = getGameData();
const plan = (won: number) => {
  const s = createInitialState(data, { seed: 'refuse', now: 0 });
  addToInventory(s.inventory, 'fish.rockfish', 20);
  s.stats['rivals.neoksal'] = won;
  return makeHagglePlan(s, data, 'stall.ferry_market', 2, 8);
};
const start = (won: number) => {
  const r = startHaggle(plan(won), [{ itemId: 'fish.rockfish', age: 0, quality: 0 }]);
  if (!r.ok) throw new Error(r.problem);
  return r.session;
};

it('"안 팔아!"는 넉살을 이겨야, 비싸다고 한 손님에게, 한 판에 한 번(M9-82)', () => {
  expect(applyHaggleMove(start(0), { kind: 'refuse' }).ok).toBe(false);
  const s = start(1);
  const v = s.visits[s.current]!;
  expect(applyHaggleMove(s, { kind: 'refuse' }).ok).toBe(false);
  applyHaggleMove(s, { kind: 'offer', price: v.wtp + 1 });
  expect(v).toMatchObject({ status: 'bargain', offers: 1 });
  const [wtp, counter] = [v.wtp, v.counter!];
  expect(applyHaggleMove(s, { kind: 'refuse' }).ok).toBe(true);
  expect(v.wtp).toBeGreaterThan(wtp * 1.2);
  expect(v.counter!).toBeGreaterThan(counter);
  expect(v.counter!).toBeGreaterThan(wtp);
  expect(v.patienceLeft).toBe(s.plan.customers[v.customer]!.patience);
  expect(isGouge(s.plan, { ...v, price: v.marketPrice * 5 })).toBe(false);
  expect(applyHaggleMove(s, { kind: 'refuse' }).ok).toBe(false);
  expect(applyHaggleMove(s, { kind: 'accept' }).ok).toBe(true);
  expect(s.money).toBe(v.price * v.qty);
});
