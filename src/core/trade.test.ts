import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import type { Action } from './actions';
import { freshnessMultiplier } from './market';
import { inventoryValue, stockValue } from './selectors';
import { spoilingTomorrow } from './todo';
import { roadChoices, roadNow } from './road';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';
import {
  ambushSpots,
  backBlock,
  grandRent,
  guestsOf,
  headPower,
  pairId,
  shareOf,
  STALLS,
  touching,
} from './trade';

const data = getGameData();
const { grand, stages, house } = data.trade;
const HOME = 'region.mulbitnaru';
const SOL = 'region.soljae';
const FISH = 'fish.mackerel';

const act = (s: GameState, a: Action) => reduce(s, a, data);
const no = (s: GameState, a: Action) => {
  const e = act(s, a).events[0];
  return e?.type === 'action/rejected' ? e.reason : null;
};
const run = (s: GameState, ...actions: Action[]): GameState =>
  actions.reduce((now, a) => {
    expect(no(now, a), a.type).toBeNull();
    return act(now, a).state;
  }, s);
function rich(edit?: (s: GameState) => void): GameState {
  const s = structuredClone(createInitialState(data, { seed: 'trade', now: 0 }));
  s.player.gradeId = 'grade.g6';
  s.player.money = 1_000_000;
  s.clock.day = 60;
  s.works.projects['project.grand'] = { paid: 1, items: {}, startedDay: 1 };
  edit?.(s);
  return s;
}

describe('큰장 자리 짜기 (M9-30f)', () => {
  it('큰장이 서기 전에는 아무도 앉힐 수 없다', () => {
    const s = rich((x) => void delete x.works.projects['project.grand']);
    expect(no(s, { type: 'grand/seat', spot: 0, who: 'tea' })).toBe('locked');
  });

  it('어울리는 짝을 맞대면 손님이 늘고 짝이 적힌다. 자리를 옮기면 서로 바뀐다', () => {
    const one = run(rich(), { type: 'grand/seat', spot: 0, who: 'tteok' });
    const { state, events } = act(one, { type: 'grand/seat', spot: 1, who: 'tea' });
    expect(events[0]).toMatchObject({ type: 'grand/seated', pairs: [pairId('tteok', 'tea')] });
    const draw = (id: string) => grand.merchants.find((m) => m.id === id)!.draw;
    expect(guestsOf(data, state.trade.stalls)).toBe(draw('tteok') + draw('tea') + grand.pair);
    const moved = run(state, { type: 'grand/seat', spot: 7, who: 'tteok' });
    expect(moved.trade.stalls[0]).toBeNull();
    expect(guestsOf(data, moved.trade.stalls)).toBe(draw('tteok') + draw('tea'));
    expect(moved.trade.found).toEqual([pairId('tteok', 'tea')]);
    expect(no(moved, { type: 'grand/seat', spot: STALLS, who: null })).toBe('nothing-here');
    // 별이 있어야 오는 장사꾼
    expect(no(moved, { type: 'grand/seat', spot: 3, who: 'lamp' })).toBe('locked');
  });

  it('별마다 그때 부를 수 있는 장사꾼만으로 채울 수 있다', () => {
    const good = new Set(grand.pairs.map(([a, b]) => pairId(a, b)));
    const bad = new Set(grand.clashes.map(([a, b]) => pairId(a, b)));
    expect(touching(grand.cols)).toHaveLength(10);
    const near = touching(grand.cols);
    grand.stars.forEach(({ guests }, star) => {
      const pool = grand.merchants.filter((m) => m.star <= star).map((m) => m.id);
      // 자리를 하나씩 바꿔 가장 나은 쪽으로(여러 번 다시 시작)
      let best = 0;
      for (let t = 0; t < 40 && best < guests; t++) {
        const at = pool.map((id, i) => ({ id, k: Math.sin((i + 1) * (t + 1) * 12.9898) }));
        const seats = at.sort((a, b) => a.k - b.k).map((x) => x.id);
        const score = () => {
          let n = 0;
          for (let i = 0; i < STALLS; i++)
            n += grand.merchants.find((m) => m.id === seats[i])!.draw;
          for (const [a, b] of near) {
            const id = pairId(seats[a]!, seats[b]!);
            n += good.has(id) ? grand.pair : bad.has(id) ? -grand.clash : 0;
          }
          return n;
        };
        let now = score();
        for (let again = true; again;) {
          again = false;
          for (let i = 0; i < STALLS; i++)
            for (let j = i + 1; j < seats.length; j++) {
              [seats[i], seats[j]] = [seats[j]!, seats[i]!];
              const next = score();
              if (next > now) {
                now = next;
                again = true;
              } else [seats[i], seats[j]] = [seats[j]!, seats[i]!];
            }
        }
        best = Math.max(best, now);
      }
      expect(best, `별 ${star + 1}`).toBeGreaterThanOrEqual(guests);
    });
  });

  it('밤마다 손님 수만큼 자릿세가 들어온다', () => {
    const s = run(rich(), { type: 'grand/seat', spot: 0, who: 'soup' });
    const next = run(s, { type: 'day/sleep' });
    expect(next.lastReport!.trade!.rent).toBe(grandRent(data, s.trade.stalls));
  });
});

describe('이웃 가게에 밑천 대기 (M9-30f)', () => {
  const who = 'neighbor.dallae';
  const { hearts } = data.neighbors.bond;
  const friend = (n: number) =>
    rich((s) => void (s.neighbors[who] = { ...s.neighbors[who]!, step: 0, bond: hearts[n - 1]! }));
  it('친한 만큼 단계를 올리고, 밤마다 이익을 나눈다', () => {
    const back: Action = { type: 'neighbor/back', id: who };
    expect(no(friend(1), back)).toBe('locked');
    const one = run(friend(stages[0]!.hearts), back);
    expect(one.trade.backed[who]).toBe(1);
    expect(backBlock(one, data, who)).toBe('locked');
    const all = run(friend(5), back, back, back);
    expect(no(all, back)).toBe('already-done');
    expect(shareOf(all, data)).toBe(stages.at(-1)!.share);
    expect(run(all, { type: 'day/sleep' }).lastReport!.trade!.share).toBe(shareOf(all, data));
  });
});

describe('내 상단 (M9-30f)', () => {
  const lots = [{ itemId: FISH, qty: 10, age: 0, quality: 0 }];
  const open = (seed = 'trade') =>
    rich((s) => {
      s.meta.seed = seed;
      s.inventory = structuredClone(lots);
      s.tools.owned.push('tool.weapon.sword3');
      s.tools.equipped['slot.weapon'] = 'tool.weapon.sword3';
      s.workers.crew = [{ id: 1, siteId: 'worksite.fishery', days: 30, who: 'crew.p01', heard: 0 }];
      s.trade.branches[SOL] = { head: { neighbor: 'neighbor.moru' }, sold: 0 };
    });
  const send: Action = { type: 'house/send', to: SOL, cargo: lots };

  it('이 마을에 지점을 열고 일꾼을 앉히면 일터를 떠난다. 비우면 돌아온다', () => {
    const s = run(open(), { type: 'house/open' }, { type: 'house/head', pick: { worker: 1 } });
    expect(s.workers.crew).toEqual([]);
    const { head } = s.trade.branches[HOME]!;
    expect(headPower(s, data, head!)).toBeCloseTo(house.crew.base + house.crew.level * 2);
    expect(run(s, { type: 'house/head', pick: null }).workers.crew[0]!.days).toBe(30);
    expect(no(s, { type: 'house/open' })).toBe('already-done');
    expect(no(s, { type: 'house/head', pick: { neighbor: 'neighbor.dallae' } })).toBe('locked');
  });

  it('길에 있는 짐은 상하지 않으니 알리지 않고, 순자산에는 그대로 든다', () => {
    const s = open('worth');
    // 내일이면 상하는 생선
    let age = 0;
    while (freshnessMultiplier(data, FISH, age + 1) > 0) age++;
    s.inventory = [{ itemId: FISH, qty: 5, age, quality: 0 }];
    expect(spoilingTomorrow(s, data)).toBe(5);
    const old = { itemId: FISH, qty: 5, age, quality: 0 };
    const gone = run(s, { type: 'house/send', to: SOL, cargo: [old] });
    expect(gone.inventory).toEqual([]);
    expect(spoilingTomorrow(gone, data)).toBe(0);
    expect(inventoryValue(gone, data)).toBe(stockValue(gone, data, SOL, [old]));
    expect(inventoryValue(gone, data)).toBeGreaterThan(0);
  });

  it('보낸 짐은 하룻밤에 팔리거나, 길에서 붙들려 그대로 기다린다', () => {
    let sold = 0;
    let held: GameState | null = null;
    for (let i = 0; i < 40; i++) {
      const s = run(open(`t${i}`), send);
      expect(s.inventory).toEqual([]);
      expect(no(s, send)).toBe('already-done');
      const next = run(s, { type: 'day/sleep' });
      const report = next.lastReport!.trade!;
      if (report.held.length > 0) held ??= next;
      else {
        sold++;
        expect(report.sold[0]!.money).toBeGreaterThan(0);
        expect(next.trade.runs).toEqual({});
      }
    }
    expect(sold).toBeGreaterThan(20);
    const field = held!.trade.runs[SOL]!.held!;
    expect(ambushSpots(held!, data, HOME, SOL)).toContain(field);
    // 며칠이 지나도 잃지 않는다
    const later = run(held!, { type: 'day/sleep' }, { type: 'day/sleep' });
    expect(later.trade.runs[SOL]!.load).toEqual(lots);

    // 그 숲에 가면 만난다. 다시 오겠다고 해도 그대로이고, 구하면 그날 밤에 닿는다
    const there = structuredClone(later);
    there.trade.runs[SOL]!.held = 'field.bamboo';
    there.inventory = [];
    const met = run(there, { type: 'field/enter', to: 'field.bamboo', foods: [], bombs: 0 });
    expect(roadNow(met, data)).toBe('caravan');
    expect(roadChoices(met, data).map((c) => c.id)).toEqual(['fight', 'pay', 'pass']);
    const wait = run(met, { type: 'field/road', choice: 'pass' });
    expect(roadNow(wait, data)).toBe('caravan');
    const paid = run(met, { type: 'field/road', choice: 'pay' });
    expect(paid.player.money).toBeLessThan(met.player.money);
    const won = run(met, {
      type: 'field/road',
      choice: 'fight',
      result: { outcome: 'won', hp: 5, ate: 0, bombs: 0 },
    });
    expect(roadNow(won, data)).toBeNull();
    const home = run(won, { type: 'field/go', to: HOME }, { type: 'day/sleep' });
    expect(home.lastReport!.trade!.sold[0]!.to).toBe(SOL);
  });
});
