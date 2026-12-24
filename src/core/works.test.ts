import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import type { Action } from './actions';
import { canGrow } from './farm';
import { marketDepth } from './market';
import { conditionProgress, isUnlocked, statValue } from './progression';
import { reduce } from './reducer';
import { netWorth } from './selectors';
import { createInitialState, type GameState } from './state';
import { skySteps } from './calendar';
import { STAT } from './statIds';
import { boostedSite, builtCount, isBuilt, projectStage, totalUpkeep } from './works';

const data = getGameData();
const rich = (edit: (s: GameState) => void = () => {}): GameState => {
  const s = createInitialState(data, { seed: 'works', now: 0 });
  s.player.gradeId = 'grade.g5';
  s.player.money = 500_000;
  s.stats['money.earned'] = 1500;
  edit(s);
  return s;
};
const run = (s: GameState, ...actions: Action[]) => {
  let state = s;
  const events = [];
  for (const a of actions) {
    const r = reduce(state, a, data);
    state = r.state;
    events.push(...r.events);
  }
  return { state, events };
};
const reason = (s: GameState, a: Action) => {
  const e = reduce(s, a, data).events[0];
  return e?.type === 'action/rejected' ? e.reason : null;
};
/** 돈과 물건을 모두 낸다 */
const fundAll = (id: string): Action[] => {
  const p = data.projectById[id]!;
  return [
    { type: 'project/fund', projectId: id, amount: p.money },
    ...p.needs.map((n, i): Action => ({
      type: 'project/deliver',
      projectId: id,
      need: i,
      qty: n.qty,
    })),
  ];
};
const stock = (s: GameState, id: string) => {
  for (const n of data.projectById[id]!.needs)
    s.inventory.push({
      itemId: n.item ?? data.items.find((i) => i.category === n.category && !i.perish)!.id,
      qty: n.qty,
      age: 0,
      quality: n.quality,
    });
};

describe('설비 (M6-01)', () => {
  const [boat] = data.works.assets;

  it('G5부터 사업소에서 산다. 두 번 사거나 다른 지역에서는 살 수 없다', () => {
    const buy: Action = { type: 'works/buy', assetId: boat!.id };
    expect(
      reason(
        rich((s) => (s.player.gradeId = 'grade.g4')),
        buy,
      ),
    ).toBe('locked');
    expect(
      reason(
        rich((s) => (s.player.regionId = 'region.soljae')),
        buy,
      ),
    ).toBe('wrong-region');
    expect(
      reason(
        rich((s) => (s.player.money = 10)),
        buy,
      ),
    ).toBe('not-enough-money');
    const before = rich();
    const { state } = run(before, buy);
    expect(state.player.money).toBe(500_000 - boat!.price);
    expect(netWorth(state, data)).toBe(netWorth(before, data) - boat!.price / 2);
    expect(reason(state, buy)).toBe('already-owned');
  });

  it('일터 생산과 자원량이 늘고, 쉬게 하면 유지비와 함께 사라진다', () => {
    const site = data.workSiteById[boat!.site!.id]!;
    const { state } = run(rich(), { type: 'works/buy', assetId: boat!.id });
    expect(boostedSite(state, data, site).output).toBeCloseTo(site.output * boat!.site!.output);
    expect(totalUpkeep(state, data)).toBe(boat!.upkeep);
    const slept = run(state, { type: 'works/rest', assetId: boat!.id, resting: true }).state;
    expect(boostedSite(slept, data, site)).toEqual(site);
    expect(totalUpkeep(slept, data)).toBe(0);
  });

  it('밤마다 유지비가 나가고, 못 내면 빚 없이 쉰다', () => {
    const { state } = run(rich(), { type: 'works/buy', assetId: boat!.id }, { type: 'day/sleep' });
    expect(state.lastReport!.works!.upkeep).toBe(boat!.upkeep);
    const poor = run(structuredClone({ ...state, player: { ...state.player, money: 5 } }), {
      type: 'day/sleep',
    }).state;
    expect(poor.lastReport!.works!.stopped).toEqual([boat!.id]);
    expect(poor.works.assets[boat!.id]!.resting).toBe(true);
    expect(poor.player.money).toBe(5);
  });

  it('온실이 있으면 철이 아니어도 심는다', () => {
    const off = data.farm.crops.find((c) => !c.seasons.includes('season.spring'))!;
    expect(canGrow(rich(), data, off)).toBe(false);
    const { state } = run(rich(), { type: 'works/buy', assetId: 'asset.greenhouse' });
    expect(canGrow(state, data, off)).toBe(true);
    const sow: Action = { type: 'farm/sow', cropId: off.id, plots: 1 };
    expect(reason(rich(), sow)).toBe('out-of-season');
    expect(reason(state, sow)).toBeNull();
  });

  it('어선이 밤마다 생선을 들여오고, 창고가 차면 들어가는 만큼만 들인다', () => {
    const { state } = run(rich(), { type: 'works/buy', assetId: boat!.id }, { type: 'day/sleep' });
    expect(state.lastReport!.works!.made).toEqual(
      boat!.make!.items.map(({ item, qty }) => ({ itemId: item, qty })),
    );
    const full = run(
      rich((s) => s.inventory.push({ itemId: 'ore.coal', qty: 5000, age: 0, quality: 0 })),
      { type: 'works/buy', assetId: boat!.id },
      { type: 'day/sleep' },
    ).state;
    expect(full.lastReport!.works!.made).toEqual([]);
  });

  it('건조장이 밤에 창고의 생선을 말린다(정한 묶음까지)', () => {
    const { auto } = data.assetById['asset.dryer']!;
    const recipe = data.recipeById[auto!.recipes[0]!]!;
    const input = recipe.inputs[0]!;
    const { state } = run(
      rich((s) =>
        s.inventory.push({
          itemId: input.item,
          qty: input.qty * auto!.batches + 1,
          age: 0,
          quality: 0,
        }),
      ),
      { type: 'works/buy', assetId: 'asset.dryer' },
      { type: 'day/sleep' },
    );
    expect(state.lastReport!.works!.made).toEqual([
      { itemId: recipe.output.item, qty: recipe.output.qty * auto!.batches },
    ]);
    expect(state.inventory.find((l) => l.itemId === input.item)?.qty).toBe(1);
  });
});

describe('마을 사업 (M6-02)', () => {
  it('나누어 내고, 다 모인 날부터 공사해 정한 날 뒤 완공된다', () => {
    const p = data.projectById['project.bridge']!;
    const s = rich((d) => stock(d, p.id));
    const first = run(s, { type: 'project/fund', projectId: p.id, amount: 1000 });
    expect(projectStage(first.state, p)).toBe('funding');
    expect(reason(first.state, { type: 'project/fund', projectId: p.id, amount: p.money })).toBe(
      'invalid-amount',
    );
    const rest = fundAll(p.id).map((a) =>
      a.type === 'project/fund' ? { ...a, amount: p.money - 1000 } : a,
    );
    const { state, events } = run(first.state, ...rest);
    expect(events.at(-1)).toMatchObject({ type: 'project/delivered', started: true });
    expect(state.inventory).toEqual([]);
    expect(projectStage(state, p)).toBe('building');
    const cut = statValue(state, data, STAT.travelHoursCut);
    let later = state;
    for (let i = 0; i < p.days; i++) later = run(later, { type: 'day/sleep' }).state;
    expect(later.lastReport!.works!.built).toEqual([p.id]);
    expect(isBuilt(later, data, p.id)).toBe(true);
    expect(isUnlocked(later, data, { project: p.id })).toBe(true);
    expect(statValue(later, data, STAT.travelHoursCut)).toBe(cut + 1);
    expect(conditionProgress(later, data, { record: 'projects.done', min: 3 })[0]).toMatchObject({
      current: 1,
      met: false,
    });
    const paid = run(later, { type: 'day/sleep' }).state;
    expect(paid.lastReport!.works!.dividend).toBe(p.dividend);
    expect(reason(paid, { type: 'project/fund', projectId: p.id, amount: 1 })).toBe(
      'already-owned',
    );
  });

  it('분류로 받는 물건은 아무거나, 값싼 것부터 낸다', () => {
    const crafts = data.items.filter((i) => i.category === 'craft');
    const cheap = crafts.reduce((a, b) => (a.basePrice <= b.basePrice ? a : b));
    const dear = crafts.reduce((a, b) => (a.basePrice > b.basePrice ? a : b));
    const s = rich((d) => {
      for (const i of [dear, cheap]) d.inventory.push({ itemId: i.id, qty: 5, age: 0, quality: 0 });
    });
    const { state } = run(s, {
      type: 'project/deliver',
      projectId: 'project.festival',
      need: 0,
      qty: 6,
    });
    expect(state.inventory).toEqual([{ itemId: dear.id, qty: 4, age: 0, quality: 0 }]);
  });

  it('잔치 효과는 며칠만, 지붕 효과는 계속 이어진다', () => {
    const at = (id: string, day: number) =>
      rich((s) => {
        s.clock.day = day;
        s.works.projects[id] = { paid: 1, items: {}, startedDay: 1 };
      });
    const plain = (day: number) => rich((s) => (s.clock.day = day));
    const ratio = (id: string, day: number) =>
      marketDepth(at(id, day), data, 'fish.goby') / marketDepth(plain(day), data, 'fish.goby');
    const party = data.projectById['project.festival']!;
    const opens = 1 + party.days;
    expect(ratio(party.id, opens - 1)).toBe(1);
    expect(ratio(party.id, opens)).toBeCloseTo(1.5);
    expect(ratio(party.id, opens + party.lastDays! - 1)).toBeCloseTo(1.5);
    expect(ratio(party.id, opens + party.lastDays!)).toBe(1);
    expect(ratio('project.roof', 80)).toBeCloseTo(1.3);
  });

  it('얼음 창고가 있으면 이틀에 한 번만 나이를 먹는다', () => {
    let s = rich((d) => {
      d.works.projects['project.icehouse'] = { paid: 1, items: {}, startedDay: 1 };
      d.clock.day = 21;
      d.inventory.push({ itemId: 'fish.goby', qty: 1, age: 0, quality: 0 });
    });
    const ages = [];
    for (let i = 0; i < 4; i++) {
      s = run(s, { type: 'day/sleep' }).state;
      ages.push(s.inventory[0]?.age);
    }
    expect(ages).toEqual([0, 1, 1, 2]);
  });
});

describe('하늘 나루 (M8-11b)', () => {
  const steps = data.works.projects.filter((p) => p.sky);
  const finale = data.works.projects.find((p) => p.finale)!;
  const ended = () =>
    rich((s) => {
      s.player.money = 50_000_000;
      s.works.projects[finale.id] = { paid: finale.money, items: {}, startedDay: 1 - finale.days };
      finale.needs.forEach((n, i) => (s.works.projects[finale.id]!.items[i] = n.qty));
    });
  const fund = (id: string): Action => ({
    type: 'project/fund',
    projectId: id,
    amount: data.projectById[id]!.money,
  });

  it('큰장을 지은 뒤 앞 단계가 완공되어야 다음을 짓는다', () => {
    expect(steps).toHaveLength(5);
    expect(reason(rich(), fund(steps[0]!.id))).not.toBeNull();
    let s = ended();
    const villageCount = builtCount(s, data);
    steps.forEach((p, i) => {
      expect(skySteps(s, data)).toBe(i);
      const next = steps[i + 1];
      s = run(s, fund(p.id)).state;
      expect(projectStage(s, p)).toBe('building');
      if (next) expect(reason(s, fund(next.id))).not.toBeNull();
      s = structuredClone(s);
      s.clock.day += p.days;
    });
    expect(skySteps(s, data)).toBe(5);
    // 마을 사업을 세는 조건에는 들어가지 않는다
    expect(builtCount(s, data)).toBe(villageCount);
  });

  it('장터는 아무리 팔아도 값이 그대로이고, 밭은 철을 가리지 않고, 펫은 두 배로 자란다', () => {
    const s = structuredClone(ended());
    const item = data.items.find((i) => i.category === 'fish')!;
    const depth = marketDepth(s, data, item.id);
    for (const p of steps)
      s.works.projects[p.id] = { paid: p.money, items: {}, startedDay: s.clock.day - p.days };
    expect(marketDepth(s, data, item.id)).toBeGreaterThan(depth * 100_000);
    for (const crop of data.farm.crops) expect(canGrow(s, data, crop)).toBe(true);
    expect(statValue(s, data, STAT.petsXpMul)).toBe(2);
  });
});
