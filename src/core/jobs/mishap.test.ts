import { describe, expect, it } from 'vitest';
import { getGameData } from '../../data';
import { reduce } from '../reducer';
import { createInitialState, type GameState } from '../state';
import {
  biteFor,
  EMPTY_FISHING_RESULT,
  fishingPlanFor,
  type FishingPlan,
  type FishingResult,
} from './fishing';
import type { MishapEnd, MishapWho } from './mishap';

const data = getGameData();
const JOB = 'job.fishing';

const begin = (s: GameState) =>
  reduce(s, { type: 'job/start', jobId: JOB, zoneId: 'zone.dock' }, data).state;
/** 하루에 한 판씩. 앞의 판에서 쓴 기운과 시각은 되돌린다 */
const morrow = (s: GameState): GameState => {
  const next = structuredClone(s);
  const start = createInitialState(data, { seed: s.meta.seed, now: 0 });
  next.clock = { ...structuredClone(start.clock), day: s.clock.day + 1 };
  next.today = structuredClone(start.today);
  next.inventory = structuredClone(start.inventory);
  return next;
};
const plain = (plan: FishingPlan, casts = plan.casts.length, n = 0): FishingResult => ({
  ...EMPTY_FISHING_RESULT,
  casts,
  missed: casts - n,
  catches: Array.from({ length: n }, (_, castIndex) => ({
    castIndex,
    distance: 0.5,
    itemId: biteFor(plan, plan.casts[castIndex]!, 0.5).itemId,
  })),
});
/** 사고가 있으면 그렇게 끝내고, 없으면 그냥 끝낸다 */
function round(s: GameState, end: MishapEnd) {
  const at = begin(s);
  const plan = fishingPlanFor(at, data);
  // 장이 쉬는 날
  if (!plan) return null;
  const { mishap } = plan;
  const how = mishap?.who === 'friend' ? 'visit' : end;
  const r = plain(plan);
  const result = mishap ? { ...r, mishap: { end: how, at: mishap.cast } } : r;
  const done = reduce(at, { type: 'job/complete', result }, data);
  const ev = done.events.find((e) => e.type === 'job/completed');
  if (ev?.type !== 'job/completed') throw new Error(JSON.stringify(done.events));
  return { who: mishap?.who ?? null, mishap, ev, state: done.state };
}
function days(n: number, end: (who: MishapWho | null) => MishapEnd, seed = 'boat') {
  let s = createInitialState(data, { seed, now: 0 });
  const out: NonNullable<ReturnType<typeof round>>[] = [];
  while (out.length < n) {
    const r = round(s, end(out.at(-1)?.who ?? null));
    if (r) out.push(r);
    s = morrow(r?.state ?? s);
    if (s.clock.day > n * 4) throw new Error('낚시를 못 하는 날이 너무 많다');
  }
  return out;
}

describe('끌려가는 배: 언제 누가 오나', () => {
  it('태어나 처음 하는 낚시에는 꼭 오고, 셋째 던지기부터다', () => {
    for (const seed of ['a', 'b', 'c', 'd']) {
      const s = begin(createInitialState(data, { seed, now: 0 }));
      expect(fishingPlanFor(s, data)!.mishap).toMatchObject({
        who: 'small',
        cast: 2,
        first: true,
        soft: 0,
      });
      expect(fishingPlanFor(s, data)).toEqual(fishingPlanFor(s, data));
    }
  });
  it('그 뒤로는 세 판에 한 번쯤, 세 판을 넘게 그냥 지나지 않는다', () => {
    const met = days(90, () => 'let').map((r) => r.who !== null);
    const often = met.filter(Boolean).length;
    expect(often).toBeGreaterThan(25);
    expect(often).toBeLessThan(55);
    expect(met.join()).not.toContain('false,false,false,false');
  });
  it('이길 때마다 더 센 놈이 오고, 터줏대감까지 이기면 놀러 온 그놈과 아우가 번갈아 온다', () => {
    const who = days(40, () => 'won')
      .map((r) => r.who)
      .filter(Boolean);
    expect(who.slice(0, 7)).toEqual([
      'small',
      'big',
      'master',
      'friend',
      'brother',
      'friend',
      'brother',
    ]);
  });
  it('지면 같은 놈이 다시 오고 바위 사이가 넓어진다. 이기면 되돌아온다', () => {
    let lost = 0;
    const met = days(30, () => (lost++ < 6 ? 'lost' : 'won')).filter((r) => r.mishap);
    expect(met[1]!.mishap).toMatchObject({ who: 'small', soft: 1, first: false });
    const big = met.find((r) => r.who === 'big')!;
    expect(big.mishap!.soft).toBe(0);
  });
});

describe('끌려가는 배: 얻고 잃는 것', () => {
  const first = () => {
    const fresh = createInitialState(data, { seed: 'boat', now: 0 });
    // 하루 첫 판의 덤은 여기서 보지 않는다
    fresh.today.jobs[JOB] = 1;
    const s = begin(fresh);
    return { s, plan: fishingPlanFor(s, data)! };
  };
  const finish = (s: GameState, result: FishingResult) => {
    const { events } = reduce(s, { type: 'job/complete', result }, data);
    return events.find((e) => e.type === 'job/completed');
  };
  it('이기면 큰 잉어와 구경값, 뒤집히면 낚은 것을 놓치고 놓으면 그대로다', () => {
    const { s, plan } = first();
    const kept = plain(plan, 5, 2);
    expect(finish(s, { ...kept, mishap: { end: 'won', at: 2 } })).toMatchObject({
      money: data.jobs.fishing.mishap.who.small!.least,
      items: expect.arrayContaining([expect.objectContaining({ itemId: 'fish.arm_carp', qty: 1 })]),
    });
    expect(finish(s, { ...plain(plan, 3, 2), mishap: { end: 'lost', at: 2 } })).toMatchObject({
      items: [],
    });
    const let_ = finish(s, { ...kept, mishap: { end: 'let', at: 2 } });
    const none = finish(s, kept);
    expect(let_).not.toHaveProperty('money');
    expect(let_?.type === 'job/completed' && let_.items).toEqual(
      none?.type === 'job/completed' && none.items,
    );
  });
  it('말이 안 되는 끝은 받지 않는다', () => {
    const { s, plan } = first();
    const base = plain(plan, 5, 3);
    for (const mishap of [
      { end: 'won', at: 1 },
      { end: 'won', at: 2 },
      { end: 'visit', at: 3 },
      { end: 'won', at: 9 },
      { end: 'lost', at: 2 },
      { end: '아무거나', at: 3 },
    ])
      expect(finish(s, { ...base, mishap } as FishingResult)).toBeUndefined();
  });
});
