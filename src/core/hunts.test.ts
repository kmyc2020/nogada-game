import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { addPet, petChances } from './pets';
import { combatOf } from '../data/foes';
import {
  ARENA,
  duelEnemy,
  markOf,
  NO_TALENTS,
  startDuel,
  stepDuel,
  withTrait,
  type DuelPlan,
} from './duel';
import { doorBoss, doorOpensOn, maxHpOf } from './field';
import { fieldTripFor } from './fieldPlan';
import { fighterOf } from './fighter';
import { engraveBlock, engraveCost, knowsTrait, makeBlock } from './gear';
import {
  huntDoors,
  isOwnSky,
  isSealed,
  natureOf,
  prepCount,
  prepsFor,
  sniffTrace,
  traceNeed,
  traceOf,
  villageChanges,
} from './hunts';
import { addToInventory } from './inventory';
import { statValue } from './progression';
import { reduce } from './reducer';
import { planTrip } from './region';
import { shopCustomerRate } from './shop';
import { repairCost } from './repair';
import { crossMinOf } from './road';
import { weatherOn } from './world';
import { createInitialState, type GameState } from './state';
import type { Action } from './actions';
import type { GameEvent } from './events';

const data = getGameData();
const { hunts } = data.fields;
const FOX = 'door.ember_fox';
const { field, door } = huntDoors(data).find((x) => x.door.id === FOX)!;

/** 대상인이고 무기·갑옷을 갖춘 사람 */
function hunter(seed = 'hunt'): GameState {
  const s = structuredClone(createInitialState(data, { seed, now: 0 }));
  s.player.gradeId = 'grade.g5';
  s.player.money = 1_000_000;
  s.tools.owned.push('tool.weapon.sword4', 'tool.armor.vest4');
  s.tools.equipped['slot.weapon'] = 'tool.weapon.sword4';
  s.tools.equipped['slot.armor'] = 'tool.armor.vest4';
  return s;
}
/** 문이 있는 필드에 선 사람 */
function atDoor(s = hunter()): GameState {
  let now = reduce(s, { type: 'field/enter', to: 'field.bamboo', foods: [], bombs: 0 }, data).state;
  now = reduce(now, { type: 'field/go', to: field.id }, data).state;
  expect(now.fields.out?.at).toBe(field.id);
  return now;
}
const fight = {
  type: 'field/door',
  door: FOX,
  result: { outcome: 'won', hp: 1, ate: 0, bombs: 0 },
} as const;
const open = (s: GameState): GameState => {
  const next = structuredClone(s);
  next.fields.traces[FOX] = { found: hunts.need, missed: 0 };
  return next;
};

describe('흔적으로 여는 문(M8-06a)', () => {
  it('늦어도 정해진 판 안에 하나씩 나오고, 다 모으면 문이 열려 더는 나오지 않는다', () => {
    for (let n = 0; n < 20; n++) {
      const s = hunter(`trace${n}`);
      const seen: GameEvent[] = [];
      let rounds = 0;
      while (isSealed(s, data, door)) {
        sniffTrace(s, data, (e) => seen.push(e));
        rounds += 1;
        expect(rounds).toBeLessThanOrEqual(hunts.within * hunts.need);
      }
      expect(seen).toHaveLength(hunts.need);
      expect(seen.at(-1)).toMatchObject({ door: FOX, field: field.id, found: hunts.need });
      // 최종 보스의 흔적은 준최종의 문이 열린 다음에야 나온다
      for (let i = 0; i < hunts.within; i++) sniffTrace(s, data, (e) => seen.push(e));
      expect(seen.filter((e) => e.type === 'hunt/trace' && e.door === FOX)).toHaveLength(
        hunts.need,
      );
      expect(traceOf(s, FOX).found).toBe(hunts.need);
    }
  });

  it('때가 되기 전이나 다른 고장에서는 나오지 않는다', () => {
    const early = hunter();
    early.player.gradeId = 'grade.g3';
    const away = hunter();
    away.player.regionId = 'region.meonmul';
    for (const s of [early, away]) {
      const seen: GameEvent[] = [];
      for (let i = 0; i < 20; i++) sniffTrace(s, data, (e) => seen.push(e));
      // 다른 고장에서는 그 고장의 큰 사냥 흔적만 나온다
      if (s === early) expect(seen).toEqual([]);
      for (const e of seen) expect(e).not.toMatchObject({ door: FOX });
      expect(traceOf(s, FOX)).toEqual({ found: 0, missed: 0 });
    }
  });

  it('직접 한 판을 끝내면 흔적을 찾아본다', () => {
    const s = hunter();
    s.fields.traces[FOX] = { found: 0, missed: hunts.within - 1 };
    const job = data.jobs.carry;
    const on = reduce(s, { type: 'job/start', jobId: job.id, zoneId: 'errand.rice_sacks' }, data);
    expect(on.state.jobs.active).not.toBeNull();
    const result = { delivered: 5, drops: [] };
    const done = reduce(on.state, { type: 'job/complete', result }, data);
    expect(done.events).toContainEqual(expect.objectContaining({ type: 'hunt/trace', found: 1 }));
  });

  it('잠긴 문은 두드릴 수 없고, 이기면 나흘 뒤에 다시 열린다', () => {
    const s = atDoor();
    expect(reduce(s, fight, data).events[0]).toMatchObject({ reason: 'door-sealed' });
    // 앞까지 가 봤어도 이정표 돌로 가서 헛걸음하지 않는다
    const home = hunter();
    home.fields.doors[FOX] = 0;
    const warp: Action = { type: 'field/warp', door: FOX, foods: [], bombs: 0 };
    expect(reduce(home, warp, data).events[0]).toMatchObject({ reason: 'door-sealed' });
    expect(reduce(open(home), warp, data).state.fields.out?.at).toBe(field.id);
    expect(fieldTripFor(s, data)!.doors.find((d) => d.id === FOX)!.hunt).toMatchObject({
      found: 0,
    });
    const { state, events } = reduce(open(s), fight, data);
    expect(events[0]).toMatchObject({ outcome: 'won', firstWin: true, rank: 'hunt' });
    expect(state.fields.out!.bag['loot.ember_tail']).toBe(1);
    expect(reduce(state, fight, data).events[0]).toMatchObject({ reason: 'door-closed' });
  });
});

describe('최종 보스 숯덩이(M8-06b)', () => {
  const COAL = 'door.charcoal';
  const coal = huntDoors(data).find((x) => x.door.id === COAL)!.door;
  const { hunt } = coal.guard!;
  /** 하늘이 맞거나 안 맞는 날 */
  const ready = (windy: boolean) => {
    const s = hunter();
    s.fields.traces[COAL] = { found: traceNeed(data, coal), missed: 0 };
    while (isOwnSky(s, data, coal) !== windy) s.clock.day += 1;
    return atDoor(s);
  };
  const go = (s: GameState, outcome: 'won' | 'lost') =>
    reduce(
      s,
      {
        type: 'field/door',
        door: COAL,
        result: { outcome, hp: outcome === 'won' ? 1 : 0, ate: 0, bombs: 0 },
      },
      data,
    );

  it('흔적 셋을 찾아야 열린다', () => {
    const s = ready(false);
    const less = structuredClone(s);
    less.fields.traces[COAL] = { found: hunts.need, missed: 0 };
    expect(go(less, 'won').events[0]).toMatchObject({ reason: 'door-sealed' });
    expect(go(s, 'won').events[0]).toMatchObject({ outcome: 'won', rank: 'final' });
  });

  it('제 날씨에는 더 세고 하나 더 주며, 져도 모닥불에서 다시 일어난다', () => {
    const [calm, windy] = [ready(false), ready(true)];
    const at = (s: GameState) => fieldTripFor(s, data)!.doors.find((d) => d.id === COAL)!;
    expect(at(windy).hp).toBeGreaterThan(at(calm).hp);
    const count = (s: GameState) => at(s).loot.find((l) => l.itemId === hunt!.sky!.more)!.qty;
    expect(count(windy)).toBe(count(calm) + 1);
    expect([at(calm).again, at(windy).again]).toEqual([false, true]);
    expect(go(calm, 'lost').state.fields.out).toBeNull();
    const after = go(windy, 'lost').state;
    expect(after.fields.out).toMatchObject({ at: field.id, hp: maxHpOf(after, data) });
    const spent = after.fields.out!.minutes - windy.fields.out!.minutes;
    expect(spent).toBe(data.fields.params.doorMin + hunts.sky.againMin);
    expect(go(after, 'won').events[0]).toMatchObject({ outcome: 'won' });
  });

  it('이기면 장터에 모닥불이 남아 궂은 날에도 손님이 줄지 않는다', () => {
    const s = hunter();
    const visitors = () => statValue(s, data, 'haggle.customers');
    while (weatherOn(data, s.meta, s.clock.day).id !== 'weather.rain') s.clock.day += 1;
    const wet = visitors();
    const stable = statValue(s, data, 'carry.stability');
    s.fields.doors[COAL] = 0;
    expect(villageChanges(s, data)).toEqual([]);
    s.fields.doors[COAL] = 1;
    expect(villageChanges(s, data)).toMatchObject([{ door: COAL, art: 'bonfire' }]);
    expect(visitors()).toBe(wet + 1);
    // 모닥불이 없는 마을에서는 그대로 준다
    s.player.regionId = 'region.soljae';
    const away = visitors();
    s.fields.doors[COAL] = 0;
    expect(visitors()).toBe(away);
    s.fields.doors[COAL] = 1;
    s.player.regionId = 'region.mulbitnaru';
    expect(statValue(s, data, 'carry.stability')).toBe(stable);
  });

  it('이겨 봐야 전설 방망이를 벼릴 수 있고, 고칠 때 전설 재료는 들지 않는다', () => {
    const club = data.toolById['tool.weapon.club7']!;
    const s = hunter();
    s.player.regionId = club.made!.region;
    for (const i of club.made!.items) addToInventory(s.inventory, i.item, i.qty);
    expect(makeBlock(s, data, club)).toBe('boss-first');
    s.fields.doors[COAL] = 1;
    expect(makeBlock(s, data, club)).toBeNull();
    const { state } = reduce(s, { type: 'tool/buy', toolId: club.id, equip: true }, data);
    expect(fighterOf(state, data)!.talents.flame).toBeGreaterThan(0);
    const broken = structuredClone(state);
    broken.gear.wear[club.id] = 100;
    const items = repairCost(broken, data, club)!.items.map((i) => i.itemId);
    expect(items).toEqual(['loot.ember_tail', 'ware.steel']);
  });
});

describe('성질과 준비 넷', () => {
  const nature = natureOf(data, door)!;
  const ready = (s: GameState) => prepsFor(s, data, nature).flatMap((p) => (p.ok ? [p.kind] : []));

  it('준비 하나마다 하나씩 켜지고, 그만큼 보스가 약해진다', () => {
    const s = hunter();
    let before = doorBoss(s, data, field, door);
    expect(ready(s)).toEqual([]);
    const steps: [string, () => void][] = [
      ['pet', () => (s.pets.with = [addPet(s, data, 'pet.otter').no])],
      ['food', () => (s.kitchen.meal = { day: s.clock.day, itemId: 'meal.sea_stew', tier: 0 })],
      ['gem', () => (s.gear.gems['tool.armor.vest4'] = ['gem.pearl'])],
      ['alloy', () => (s.gear.alloy['tool.weapon.sword4'] = 'alloy.snow')],
    ];
    steps.forEach(([kind, prepare], i) => {
      prepare();
      expect(ready(s)).toHaveLength(i + 1);
      expect(ready(s)).toContain(kind);
      const now = doorBoss(s, data, field, door);
      expect(now.hp).toBeLessThan(before.hp);
      expect(now.damage).toBeLessThan(before.damage);
      before = now;
    });
  });

  it('어제 먹은 것, 뒤에 선 펫, 벗어 둔 장비의 보석은 세지 않는다', () => {
    const s = hunter();
    s.kitchen.meal = { day: s.clock.day - 1, itemId: 'meal.sea_stew', tier: 0 };
    s.pets.with = [addPet(s, data, 'pet.puppy').no, addPet(s, data, 'pet.otter').no];
    s.tools.owned.push('tool.weapon.club4');
    s.gear.gems['tool.weapon.club4'] = ['gem.pearl'];
    expect(ready(s)).toEqual([]);
    // 망가진 칼은 들고 있어도 1단 칼로 싸우니 박은 것도 듣지 않는다
    s.gear.gems['tool.weapon.sword4'] = ['gem.pearl'];
    expect(ready(s)).toEqual(['gem']);
    s.gear.wear['tool.weapon.sword4'] = 100;
    expect(ready(s)).toEqual([]);
  });
});

describe('에픽 버릇 불씨 날', () => {
  it('이겨 봐야 배우고, 꼬리털이 따로 든다', () => {
    const s = hunter();
    const tool = data.toolById['tool.weapon.sword4']!;
    const cost = engraveCost(s, data, tool, 'trait.ember');
    expect(cost.items.map((i) => i.itemId)).toContain('loot.ember_tail');
    for (const i of cost.items) addToInventory(s.inventory, i.itemId, i.qty);
    // 대장간이 있는 솔재에서, 모루에게 새기는 법을 배웠다
    s.player.regionId = 'region.soljae';
    const smith = {
      ...data,
      statById: {
        ...data.statById,
        'gear.engrave': { ...data.statById['gear.engrave']!, default: 1 },
      },
      stats: data.stats.map((x) => (x.id === 'gear.engrave' ? { ...x, default: 1 } : x)),
    };
    expect(engraveBlock(s, smith, tool.id, 'trait.quick')).toBeNull();
    expect(engraveBlock(s, smith, tool.id, 'trait.ember')).toBe('locked');
    s.fields.doors[FOX] = 3;
    expect(engraveBlock(s, smith, tool.id, 'trait.ember')).toBeNull();
  });

  /** 불씨 날로 가만히 선 적을 때린다. frames 동안 모아치기를 every마다 */
  const swing = (enemyId: string, o: { every: number; frames: number; echo?: number }) => {
    const ember = data.gear.engrave.traits.find((x) => x.id === 'trait.ember')!;
    const config = withTrait(combatOf(data.combat), ember);
    const plan: DuelPlan = {
      config,
      enemyId,
      weaponId: 'style.sword',
      gearId: data.combat.gears[0]!.id,
      seed: 'burn',
      foe: { hp: 500, damage: 0 },
      kit: {
        hp: 9999,
        maxHp: 9999,
        attackMul: 1,
        foods: [],
        bombs: 0,
        talents: { ...NO_TALENTS, heavyEcho: o.echo ?? 0 },
      },
    };
    const s = startDuel(plan);
    const hits: { at: number; burn: boolean; heavy: boolean; amount: number; split: boolean }[] =
      [];
    for (let i = 0; i < o.frames; i++) {
      const mark = markOf(s);
      s.me.x = mark.x;
      s.me.y = Math.min(ARENA.bottom - 20, mark.y + duelEnemy(plan).radius + 20);
      const t = i % o.every;
      stepDuel(plan, s, 16, {
        moveX: 0,
        moveY: 0,
        attackHeld: t < 70,
        attackPressed: t === 0,
        dash: false,
        throw: false,
        eat: false,
        bomb: false,
        pet: false,
      });
      for (const e of s.events)
        if (e.type === 'hit')
          hits.push({
            at: s.t,
            burn: !!e.burn,
            heavy: e.heavy,
            amount: e.amount,
            split: s.foe.twins.length > 0,
          });
    }
    return hits;
  };
  const sum = (list: { amount: number }[]) => list.reduce((n, h) => n + h.amount, 0);

  it('모아치기 피해의 절반이 조금 뒤까지 더 들어가고, 이어 치거나 메아리가 쳐도 버려지지 않는다', () => {
    for (const echo of [0, 0.5])
      for (const every of [80, 200]) {
        const hits = swing('foe.boar', { every, frames: 3000, echo });
        const heavy = sum(hits.filter((h) => h.heavy));
        const burnt = sum(hits.filter((h) => h.burn));
        expect(heavy).toBeGreaterThan(200);
        // 끝날 때 덜 탄 것과 반올림만큼만 모자란다
        expect(burnt / heavy, `메아리 ${echo}, 간격 ${every}`).toBeGreaterThan(0.38);
        expect(burnt / heavy).toBeLessThan(0.58);
      }
  });

  it('둔갑한 동안에는 멈추고, 풀린 뒤에도 하나씩 탄다', () => {
    const burns = swing('foe.ember_fox', { every: 80, frames: 6000 }).filter((h) => h.burn);
    expect(burns.length).toBeGreaterThan(10);
    expect(burns.some((h) => h.split)).toBe(false);
    burns.slice(1).forEach((h, i) => expect(h.at - burns[i]!.at).toBeGreaterThan(400));
  });
});

describe('최종 보스 안개 거미(M8-06b)', () => {
  const SPIDER = 'door.mist_spider';

  it('이기면 솔재를 오가는 길만 한 시간 짧아지고, 짐을 지고 절터를 지날 때도 빨라진다', () => {
    const s = hunter();
    const hours = () => planTrip(s, data, 'region.soljae')!.hours;
    const cross = (to: string) => crossMinOf(s, data, to, true);
    const before = [hours(), cross('field.temple'), cross('field.bamboo')];
    // 길과 상관없는 변화(숯덩이의 모닥불)는 마을로 들어서는 시간도 바꾸지 않는다
    const home = cross('region.soljae');
    s.fields.doors['door.charcoal'] = 1;
    expect(cross('region.soljae')).toBe(home);
    s.fields.doors[SPIDER] = 1;
    expect(cross('region.soljae')).toBe(home);
    expect(hours()).toBe(before[0]! - 1);
    expect(cross('field.temple')).toBe(before[1]! - data.fields.road.cutMin);
    expect(cross('field.bamboo')).toBe(before[2]);
    s.player.regionId = 'region.soljae';
    expect(planTrip(s, data, 'region.mulbitnaru')!.hours).toBe(before[0]! - 1);
    const isle = planTrip(s, data, 'region.meonmul');
    s.fields.doors[SPIDER] = 0;
    expect(planTrip(s, data, 'region.meonmul')).toEqual(isle);
  });

  it('이겨 봐야 안개 옷과 안개 낚싯줄을 짓는다. 옷은 한 번 대신 맞는다', () => {
    const s = hunter();
    // 낚싯줄은 이무기 낚싯대처럼 바위굴 우두머리 다음이다
    s.explore['trail.grotto'] = { trips: 1, best: 1, dry: 0, wins: 1, tired: 0 };
    for (const id of ['tool.armor.vest7', 'tool.rod.mist']) {
      const tool = data.toolById[id]!;
      s.player.regionId = tool.made!.region;
      for (const i of tool.made!.items) addToInventory(s.inventory, i.item, i.qty);
      s.fields.doors[SPIDER] = 0;
      expect(makeBlock(s, data, tool)).toBe('boss-first');
      s.fields.doors[SPIDER] = 1;
      expect(makeBlock(s, data, tool)).toBeNull();
    }
    s.tools.owned.push('tool.armor.vest7');
    s.tools.equipped['slot.armor'] = 'tool.armor.vest7';
    expect(fighterOf(s, data)!.talents.ward).toBe(1);
  });
});

describe('최종 보스 번개 이무기(M8-06b)', () => {
  const IMUGI = 'door.thunder_imugi';

  it('폭풍이 친 날과 그 이튿날이 제 날씨다', () => {
    const s = hunter();
    const door = huntDoors(data).find(({ door }) => door.id === IMUGI)!.door;
    const stormy = (day: number) =>
      day > 0 && door.guard!.hunt!.sky!.weather!.includes(weatherOn(data, s.meta, day).id);
    let next = 0;
    for (let day = 1; day <= 400; day++) {
      s.clock.day = day;
      expect(isOwnSky(s, data, door)).toBe(stormy(day) || stormy(day - 1));
      if (!stormy(day) && stormy(day - 1)) next += 1;
    }
    expect(next).toBeGreaterThan(0);
  });

  it('이기면 솔재 광부가 가끔 귀한 원석을 더 캐 온다', () => {
    const rare = (won: boolean) => {
      let n = 0;
      for (let i = 0; i < 40; i++) {
        const s = structuredClone(createInitialState(data, { seed: `dig${i}`, now: 0 }));
        s.player.gradeId = 'grade.g5';
        s.player.money = 100_000;
        s.workers.crew = [1, 2, 3].map((id) => ({
          id,
          siteId: 'worksite.vein',
          days: 0,
          who: '',
          heard: 0,
        }));
        if (won) s.fields.doors[IMUGI] = 1;
        const next = reduce(s, { type: 'day/sleep' }, data).state;
        const got = (next.depots['region.soljae'] ?? []).filter((l) =>
          ['ore.snow_silver', 'gem.moss_jade'].includes(l.itemId),
        );
        n += got.reduce((sum, l) => sum + l.qty, 0);
      }
      return n;
    };
    expect(rare(false)).toBe(0);
    // 광부 셋이 마흔 밤, 저마다 다섯에 한 번쯤
    expect(rare(true)).toBeGreaterThan(10);
    expect(rare(true)).toBeLessThan(40);
  });

  it('이겨 봐야 번개 창과 번개 등불을 만든다', () => {
    const s = hunter();
    for (const id of ['tool.weapon.spear7', 'tool.lamp.thunder']) {
      const tool = data.toolById[id]!;
      s.player.regionId = tool.made!.region;
      for (const i of tool.made!.items) addToInventory(s.inventory, i.item, i.qty);
      expect(makeBlock(s, data, tool)).toBe('boss-first');
    }
    s.fields.doors[IMUGI] = 1;
    for (const id of ['tool.weapon.spear7', 'tool.lamp.thunder']) {
      const tool = data.toolById[id]!;
      s.player.regionId = tool.made!.region;
      expect(makeBlock(s, data, tool)).toBeNull();
    }
    s.tools.owned.push('tool.weapon.spear7');
    s.tools.equipped['slot.weapon'] = 'tool.weapon.spear7';
    expect(fighterOf(s, data)!.talents.arc).toBeGreaterThan(0);
  });
});

describe('최종 보스 흰 그늘 범(M8-06b)', () => {
  const TIGER = 'door.white_tiger';

  it('날씨가 어떻든 그믐이 제 날이다', () => {
    const s = hunter();
    const { door } = huntDoors(data).find((x) => x.door.id === TIGER)!;
    const days = Array.from({ length: 40 }, (_, i) => i + 1).filter((day) => {
      s.clock.day = day;
      return isOwnSky(s, data, door);
    });
    expect(days).toEqual([3, 13, 23, 33]);
  });

  it('이기면 가게가 밤에도 팔아 손님이 는다', () => {
    const s = hunter();
    const spot = data.shop.spots[0]!;
    const before = shopCustomerRate(s, data, spot);
    s.fields.doors[TIGER] = 1;
    expect(shopCustomerRate(s, data, spot)).toBeCloseTo(before * 1.3);
  });

  it('이겨 봐야 달 이빨 칼과 달 이빨 낫을 만든다', () => {
    const s = hunter();
    for (const id of ['tool.weapon.sword7', 'tool.hoe.fang']) {
      const tool = data.toolById[id]!;
      s.player.regionId = tool.made!.region;
      for (const i of tool.made!.items) addToInventory(s.inventory, i.item, i.qty);
      s.fields.doors[TIGER] = 0;
      expect(makeBlock(s, data, tool)).toBe('boss-first');
      s.fields.doors[TIGER] = 1;
      expect(makeBlock(s, data, tool)).toBeNull();
    }
    s.tools.owned.push('tool.weapon.sword7');
    s.tools.equipped['slot.weapon'] = 'tool.weapon.sword7';
    expect(fighterOf(s, data)!.talents.fang).toBe(1);
  });
});

describe('최종 보스 물빛 용(M8-06b)', () => {
  const DRAGON = 'door.water_dragon';
  const { field, door } = huntDoors(data).find((x) => x.door.id === DRAGON)!;
  const four = huntDoors(data)
    .filter((x) => x.door.guard!.rank === 'final' && x.door.id !== DRAGON)
    .map((x) => x.door.id);

  it('네 최종을 모두 이겨야 눈 고개 너머 얼음 폭포로 갈 수 있다', () => {
    expect(four).toHaveLength(4);
    const s = hunter();
    s.player.regionId = 'region.soljae';
    const at = reduce(s, { type: 'field/enter', to: 'field.snowpass', foods: [], bombs: 0 }, data);
    const go = (state: GameState) => reduce(state, { type: 'field/go', to: field.id }, data);
    const now = structuredClone(at.state);
    expect(now.fields.out!.at).toBe('field.snowpass');
    for (const id of four) {
      expect(go(now).events[0]).toMatchObject({ type: 'action/rejected', reason: 'locked' });
      now.fields.doors[id] = 1;
    }
    expect(go(now).state.fields.out!.at).toBe(field.id);
  });

  it('성질마다 아무 준비나 하나면 그 성질을 맞춘 것이고, 둘을 갖춰도 하나로 센다', () => {
    const s = hunter();
    const bare = doorBoss(s, data, field, door);
    expect(prepCount(s, data, door)).toBe(0);
    s.gear.gems['tool.weapon.sword4'] = ['gem.pearl'];
    expect(prepCount(s, data, door)).toBe(1);
    // 불에 맞는 것을 하나 더
    s.pets.with = [addPet(s, data, 'pet.otter').no];
    expect(prepCount(s, data, door)).toBe(1);
    s.kitchen.meal = { day: s.clock.day, itemId: 'meal.herb_soup', tier: 1 };
    s.gear.gems['tool.armor.vest4'] = ['gem.jade'];
    s.gear.alloy['tool.weapon.sword4'] = 'alloy.silver';
    expect(prepCount(s, data, door)).toBe(4);
    const now = doorBoss(s, data, field, door);
    const { hp, damage } = hunts.prep;
    expect(now.hp / bare.hp).toBeCloseTo(hp ** 4, 2);
    expect(now.damage / bare.damage).toBeCloseTo(damage ** 4, 2);
  });

  it('이기면 온 고을에 무지개가 서고 어느 일이나 귀한 것 운이 오른다', () => {
    const s = hunter();
    const luck = statValue(s, data, 'luck.all');
    s.fields.doors[DRAGON] = 1;
    expect(statValue(s, data, 'luck.all')).toBe(luck + 2);
    expect(villageChanges(s, data).map((c) => c.art)).toEqual(['rainbow']);
  });

  it('이겨 봐야 용 비늘 갑옷과 용 구슬 물옷을 짓는다. 갑옷은 큰 사냥의 적에게만 덜 다친다', () => {
    const s = hunter();
    for (const id of ['tool.armor.vest8', 'tool.dive.dragon']) {
      const tool = data.toolById[id]!;
      s.player.regionId = tool.made!.region;
      for (const i of tool.made!.items) addToInventory(s.inventory, i.item, i.qty);
      expect(makeBlock(s, data, tool)).toBe('boss-first');
      s.fields.doors[DRAGON] = 1;
      expect(makeBlock(s, data, tool)).toBeNull();
      s.fields.doors[DRAGON] = 0;
    }
    const elite = data.fields.fields
      .flatMap((f) => f.doors.map((d) => ({ f, d })))
      .find(({ d }) => d.guard?.rank === 'elite')!;
    const hurt = () => [
      doorBoss(s, data, field, door).damage,
      doorBoss(s, data, elite.f, elite.d).damage,
    ];
    const [hunt, other] = hurt();
    s.tools.owned.push('tool.armor.vest8');
    s.tools.equipped['slot.armor'] = 'tool.armor.vest8';
    expect(hurt()[0]! / hunt!).toBeCloseTo(0.85, 2);
    expect(hurt()[1]).toBe(other);
  });
});

describe('성난 물빛 용(M8-06e)', () => {
  const { field, door } = huntDoors(data).find((x) => x.door.id === 'door.water_dragon')!;
  const moon = data.world.sky.kinds.find((k) => k.id === 'sky.lunar')!;
  const on = (day: number, won: number) => {
    const s = hunter();
    s.clock.day = day;
    s.fields.doors[door.id] = won;
    return s;
  };

  it('한 번 이긴 뒤의 일식·월식에만 대신 나오고, 문이 쉬는 날이어도 열린다', () => {
    const foe = (s: GameState) => doorBoss(s, data, field, door).foeId;
    const day = moon.first + moon.every;
    expect(foe(on(day, 0))).toBe('foe.water_dragon');
    expect(foe(on(day, 1))).toBe('foe.raging_dragon');
    expect(foe(on(day + 1, 1))).toBe('foe.water_dragon');
    expect(foe(on(data.world.sky.kinds.find((k) => k.id === 'sky.solar')!.first, 1))).toBe(
      'foe.raging_dragon',
    );
    // 어제 이겨 문이 쉬는 중이어도 열리고, 오늘 이겼으면 끝이다
    expect(doorOpensOn(on(day, day - 1), data, door)).toBeNull();
    expect(doorOpensOn(on(day, day), data, door)).toBe(day + door.again);
    expect(doorOpensOn(on(day + 1, day), data, door)).toBe(day + door.again);
  });

  it('보통 날의 물빛 용보다 30% 넘게 세고 고비가 넷이다', () => {
    const [calm, mad] = ['foe.water_dragon', 'foe.raging_dragon'].map((id) =>
      combatOf(data.combat).enemies.find((e) => e.id === id)!,
    );
    const { hp, damage } = data.fields.hunts.sky;
    expect((mad!.hp * hp * damage) / calm!.hp).toBeGreaterThan(1.3);
    expect([mad!.rage, mad!.last, mad!.end].every(Boolean)).toBe(true);
  });
});

describe('성난 보스 넷(M9-20c)', () => {
  const doors = huntDoors(data).filter((x) => x.door.guard!.hunt!.sky?.fury);
  const skyDay = data.world.sky.kinds[0]!.first;
  const on = (id: string, day: number, won: number) => {
    const s = hunter();
    s.clock.day = day;
    s.fields.doors[id] = won;
    return s;
  };

  it('물빛 용 말고 네 최종 보스가 모두 성난다', () => {
    expect(doors.map((x) => x.door.id).sort()).toEqual(
      huntDoors(data)
        .filter((x) => x.door.guard!.rank === 'final' && x.door.id !== 'door.water_dragon')
        .map((x) => x.door.id)
        .sort(),
    );
  });

  it('한 번 이긴 뒤 하늘이 달라지는 날에만 대신 나오고, 문이 쉬는 날이어도 열린다', () => {
    for (const { field, door } of doors) {
      const foe = (s: GameState) => doorBoss(s, data, field, door).foeId;
      const { fury } = door.guard!.hunt!.sky!;
      expect(foe(on(door.id, skyDay, 0))).toBe(door.guard!.foe);
      expect(foe(on(door.id, skyDay, 1))).toBe(fury);
      expect(foe(on(door.id, skyDay + 1, 1))).toBe(door.guard!.foe);
      expect(doorOpensOn(on(door.id, skyDay, skyDay - 1), data, door)).toBeNull();
      expect(doorOpensOn(on(door.id, skyDay, skyDay), data, door)).toBe(skyDay + door.again);
    }
  });

  it('본디 보스가 남기는 펫을 똑같이 남긴다', () => {
    for (const { door } of doors) {
      const s = on(door.id, skyDay, 1);
      const odds = (id: string) => petChances(s, data, id, true).map((c) => [c.def.id, c.chance]);
      const { foe, hunt } = door.guard!;
      expect(odds(foe).length).toBeGreaterThan(0);
      expect(odds(hunt!.sky!.fury!)).toEqual(odds(foe));
    }
  });

  it('본디보다 고비가 하나 많고, 이겨야 배우는 버릇이 하나씩 있다', () => {
    const foe = (id: string) => combatOf(data.combat).enemies.find((e) => e.id === id)!;
    for (const { door } of doors) {
      const [calm, mad] = [foe(door.guard!.foe), foe(door.guard!.hunt!.sky!.fury!)];
      expect(calm.peak).toBeUndefined();
      expect(mad.peak).toBeDefined();
      expect(mad.moves.length).toBeGreaterThan(calm.moves.length);
      const trait = data.gear.engrave.traits.find((t) => t.from?.door === door.id && t.from.fury)!;
      const s = on(door.id, skyDay, 1);
      expect(knowsTrait(s, trait)).toBe(false);
      s.fields.furies[door.id] = 1;
      expect(knowsTrait(s, trait)).toBe(true);
    }
  });
});
