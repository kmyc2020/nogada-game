import { describe, expect, it } from 'vitest';
import { getGameData, type WorkSite } from '../data';
import { CREW_STORIES } from '../ui/crewText';
import type { Action } from './actions';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';
import { storageCapacity, storageUsed } from './storage';
import {
  candidates,
  handPower,
  isBonded,
  nextResource,
  siteOutput,
  steadyState,
  totalWage,
} from './workers';

const data = getGameData();
const FISH = 'worksite.fishery';
const VEIN = 'worksite.vein';
const SHOP = 'worksite.workshop';
type Gather = Extract<WorkSite, { kind: 'gather' }>;
const gatherSites = data.workers.sites.filter((s): s is Gather => s.kind === 'gather');
const fishery = data.workSiteById[FISH] as Gather;

const g4 = (edit?: (s: GameState) => void): GameState => {
  const s = structuredClone(createInitialState(data, { seed: 'workers', now: 0 }));
  s.player.gradeId = 'grade.g4';
  s.player.money = 100_000;
  edit?.(s);
  return s;
};
const act = (s: GameState, a: Action) => reduce(s, a, data);
const reason = (r: ReturnType<typeof act>) =>
  r.events[0]?.type === 'action/rejected' ? r.events[0].reason : null;
const sleep = (s: GameState) => act(s, { type: 'day/sleep' }).state;
const crew = (n: number, siteId = FISH, days = 0) =>
  Array.from({ length: n }, (_, i) => ({ id: i + 1, siteId, days, who: '', heard: 0 }));
const newbies = (n: number) => crew(n).map(() => ({ days: 0 }));

describe('고용', () => {
  it('G4부터, 일터가 있는 지역에서, 한도까지만 고용한다', () => {
    const hire = { type: 'worker/hire', siteId: FISH } as const;
    expect(
      reason(
        act(
          g4((s) => void (s.player.gradeId = 'grade.g3')),
          hire,
        ),
      ),
    ).toBe('locked');
    expect(reason(act(g4(), { type: 'worker/hire', siteId: VEIN }))).toBe('wrong-region');
    expect(reason(act(g4(), { type: 'worker/hire', siteId: 'worksite.none' }))).toBe(
      'unknown-worksite',
    );
    expect(
      reason(
        act(
          g4((s) => void (s.player.money = 10)),
          hire,
        ),
      ),
    ).toBe('not-enough-money');
    expect(
      reason(
        act(
          g4((s) => void (s.workers.crew = crew(6))),
          hire,
        ),
      ),
    ).toBe('worker-limit');
    const s = act(g4(), hire).state;
    expect(s.player.money).toBe(100_000 - fishery.hireFee);
    expect(s.workers.crew).toMatchObject([{ id: 1, siteId: FISH, days: 0, heard: 0 }]);
    const fired = act(s, { type: 'worker/fire', workerId: 1 }).state;
    expect(fired.workers.crew).toEqual([]);
    expect(reason(act(fired, { type: 'worker/fire', workerId: 1 }))).toBe('unknown-worker');
    // 번호는 다시 쓰지 않는다
    expect(act(fired, hire).state.workers.crew[0]!.id).toBe(2);
  });
});

describe('이름과 버릇 (M9-30f)', () => {
  const start = g4();
  it('날마다 다른 세 사람이 찾아오고, 온 사람만 고용할 수 있다', () => {
    const came = candidates(start, data, FISH);
    expect(new Set(came.map((p) => p.id)).size).toBe(3);
    const away = data.workers.people.find((p) => !came.includes(p))!;
    expect(reason(act(start, { type: 'worker/hire', siteId: FISH, who: away.id }))).toBe(
      'unknown-worker',
    );
    const next = act(start, { type: 'worker/hire', siteId: FISH, who: came[2]!.id }).state;
    expect(next.workers.crew[0]!.who).toBe(came[2]!.id);
    // 이미 일하는 사람은 다시 찾아오지 않는다
    expect(candidates(next, data, FISH)).not.toContain(came[2]);
  });

  it('사람마다 버릇이 하나씩 듣는다', () => {
    const hand = (quirk: string) => ({
      days: 0,
      who: data.workers.people.find((p) => p.quirk === quirk && p.knack !== FISH)!.id,
    });
    const plain = { days: 0 };
    const [loner, buddy] = [hand('loner'), hand('buddy')];
    expect(handPower(data, FISH, [loner], loner)).toBeCloseTo(1.3);
    expect(handPower(data, FISH, [loner, plain], loner)).toBeCloseTo(1);
    expect(handPower(data, FISH, [buddy], buddy)).toBeCloseTo(1);
    expect(handPower(data, FISH, [buddy, plain], buddy)).toBeCloseTo(1.12);
    // 콧노래는 곁의 사람에게도 듣는다
    expect(handPower(data, FISH, [hand('singer'), plain], plain)).toBeCloseTo(1.04);
  });

  it('오래 함께하면 사연을 하나씩 듣고, 다 들으면 단짝이 된다', () => {
    const { days } = data.workers.story;
    const at = (n: number) =>
      g4(
        (x) =>
          void (x.workers.crew = [{ id: 1, siteId: FISH, days: n, who: 'crew.p02', heard: 0 }]),
      );
    const listen: Action = { type: 'worker/listen', workerId: 1 };
    expect(reason(act(at(days[0]! - 1), listen))).toBe('already-done');
    let s = at(days.at(-1)!);
    for (const _ of days) s = act(s, listen).state;
    const w = s.workers.crew[0]!;
    expect(isBonded(data, w)).toBe(true);
    expect(reason(act(s, listen))).toBe('already-done');
    expect(handPower(data, FISH, [w], w)).toBeGreaterThan(
      handPower(data, FISH, [w], { ...w, heard: 0 }),
    );
  });

  it('모든 사람에게 사연이 셋씩 있다', () => {
    for (const p of data.workers.people) expect(CREW_STORIES[p.id]).toHaveLength(3);
  });
});

describe('생산과 일당', () => {
  it('밤마다 흔한 물건이 일터 지역 창고에 들어오고 일당이 나간다', () => {
    const s = g4(
      (x) =>
        void (x.workers.crew = [...crew(2), { id: 3, siteId: VEIN, days: 0, who: '', heard: 0 }]),
    );
    const wage = totalWage(s, data);
    const next = sleep(s);
    const report = next.lastReport!.workers!;
    expect(report.wage).toBe(wage);
    expect(next.player.money).toBe(s.player.money - wage);
    expect(report.sites.map((l) => l.siteId)).toEqual([FISH, VEIN]);
    const fish = report.sites[0]!.made.reduce((n, m) => n + m.qty, 0);
    expect(Math.abs(fish - fishery.output * 2)).toBeLessThanOrEqual(1);
    expect(next.inventory.reduce((n, l) => n + l.qty, 0)).toBe(fish);
    expect(next.depots['region.soljae']!.every((l) => l.itemId.startsWith('ore.'))).toBe(true);
    expect(next.workers.crew.every((w) => w.days === 1)).toBe(true);
  });

  it('창고가 차면 멈추고, 못 캔 만큼은 자원도 줄지 않는다', () => {
    const s = g4((x) => {
      x.workers.crew = crew(2);
      x.inventory = [{ itemId: 'ore.iron', qty: storageCapacity(x, data) - 5, age: 0, quality: 0 }];
    });
    const next = sleep(s);
    const line = next.lastReport!.workers!.sites[0]!;
    expect(line.stopped).toBe('storage');
    expect(storageUsed(next, data)).toBeLessThanOrEqual(storageCapacity(next, data));
    expect(next.resources[FISH]).toBe(nextResource(fishery.resource, fishery.resource.capacity, 5));
  });

  it('일당은 예금에서도 내고, 모자라면 늦게 온 일꾼부터 그만두며 빚이 생기지 않는다', () => {
    const w = fishery.wage;
    const s = g4((x) => {
      x.workers.crew = crew(3);
      x.player.money = w;
      x.bank.deposit = w + 10;
    });
    const next = sleep(s);
    expect(next.lastReport!.workers).toMatchObject({ left: 1, wage: w * 2 });
    expect(next.workers.crew.map((c) => c.id)).toEqual([1, 2]);
    expect(next.player.money).toBeGreaterThanOrEqual(0);
    expect(next.bank.deposit).toBeGreaterThanOrEqual(0);
  });

  it('밭 일꾼은 그 철의 작물만 만든다', () => {
    const s = sleep(g4((x) => void (x.workers.crew = crew(1, 'worksite.field'))));
    const made = s.lastReport!.workers!.sites[0]!.made.map((m) => m.itemId);
    expect(made.length).toBeGreaterThan(0);
    for (const id of made) {
      expect(data.farm.crops.find((c) => c.item === id)!.seasons).toContain('season.spring');
    }
  });

  it('공방 일손은 정해 준 레시피를 재료가 있는 만큼 만든다', () => {
    const recipe = data.recipeById['recipe.dried_mackerel']!;
    const set = { type: 'worker/recipe', siteId: SHOP, recipeId: recipe.id } as const;
    expect(reason(act(g4(), set))).toBe('no-facility');
    const base = g4((x) => {
      x.workers.crew = crew(1, SHOP);
      x.tools.owned.push('tool.rack.bamboo');
      x.tools.equipped['slot.rack'] = 'tool.rack.bamboo';
      x.inventory = [{ itemId: 'fish.mackerel', qty: 9, age: 0, quality: 0 }];
    });
    expect(sleep(base).lastReport!.workers!.sites[0]!.stopped).toBe('recipe');
    const line = sleep(act(base, set).state).lastReport!.workers!.sites[0]!;
    expect(line).toMatchObject({
      used: [{ itemId: 'fish.mackerel', qty: 8 }],
      made: [{ itemId: 'craft.dried_mackerel', qty: 4 }],
      stopped: 'input',
    });
  });
});

describe('자원량 (M4-05)', () => {
  it('사람을 늘릴수록 오래 둔 뒤 한 사람당 생산이 줄고, 너무 많으면 전체도 준다', () => {
    for (const site of gatherSites) {
      const steady = [1, 2, 3, 4, 5, 6].map((n) => steadyState(data, site, newbies(n)));
      for (let i = 1; i < steady.length; i++) {
        expect(steady[i]!.ratio).toBeLessThan(steady[i - 1]!.ratio);
        expect(steady[i]!.output / (i + 1)).toBeLessThan(steady[i - 1]!.output / i);
      }
      const totals = steady.map((x) => x.output);
      const best = totals.indexOf(Math.max(...totals)) + 1;
      expect(best, site.name).toBeGreaterThanOrEqual(2);
      expect(best, site.name).toBeLessThan(6);
    }
  });

  it('정산을 거듭하면 어림(steadyState)에 가까워지고, 일꾼을 빼면 회복한다', () => {
    let s = g4((x) => {
      x.workers.crew = crew(3, FISH, 100);
      x.player.money = 1_000_000;
    });
    for (let i = 0; i < 60; i++) {
      s = structuredClone(sleep(s));
      s.inventory = [];
    }
    const target = steadyState(data, fishery, s.workers.crew);
    expect(s.resources[FISH]! / fishery.resource.capacity).toBeCloseTo(target.ratio, 1);
    expect(siteOutput(data, fishery, newbies(1), s.resources[FISH]!)).toBeLessThan(fishery.output);
    const low = s.resources[FISH]!;
    s.workers.crew = [];
    for (let i = 0; i < 40; i++) s = sleep(s);
    expect(s.resources[FISH]!).toBeGreaterThan(low);
    expect(s.resources[FISH]! / fishery.resource.capacity).toBeGreaterThan(0.95);
  });

  it('바닥까지 캐도 0이 되지 않는다', () => {
    const { resource } = fishery;
    const bottom = nextResource(resource, resource.capacity * 0.1, resource.capacity);
    expect(bottom).toBeGreaterThan(0);
    expect(nextResource(resource, bottom, 0)).toBeGreaterThan(bottom);
  });
});
