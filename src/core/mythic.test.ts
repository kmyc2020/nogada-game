/** M8-06d: 초전설 재료 다섯과 전설 장비 깨우기 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { buildWalkMap, canStand, findPath } from '../world/walk';
import { mapOn, skyOn } from './calendar';
import { standIn } from './field.testkit';
import { fieldTripFor } from './fieldPlan';
import { isAwake, toolEffects, toolName } from './gear';
import { traceNeed } from './hunts';
import { makeDivePlan } from './jobs/dive';
import { makeFishingPlan } from './jobs/fishing';
import {
  cluesOf,
  gatherClues,
  harvestLater,
  harvestSight,
  isFullMatch,
  isLegendKnown,
  isLegendTime,
  legendChance,
  legendsToday,
} from './legends';
import { itemUses } from './links';
import { statValue } from './progression';
import { reduce } from './reducer';
import { createInitialState, type GameState, type Planting } from './state';
import { STAT } from './statIds';
import { todos } from './todo';

const data = getGameData();
const by = (id: string) => data.legendById[`legend.${id}`]!;
const mythics = data.legends.legends.filter((l) => data.itemById[l.item]!.rarity === 'mythic');
const master = (s: GameState, job: string) => {
  s.fame.points[data.fameByJob[job]!.id] = data.fame.tiers[2]!.min;
  return s;
};
/** 큰상인. day는 그 전설의 하늘이 뜨는 첫날 */
const under = (id: string) => {
  const s = createInitialState(data, { seed: 'mythic', now: 0 });
  s.player.gradeId = 'grade.g5';
  s.player.money = 1_000_000;
  s.tools.owned.push('tool.weapon.sword1');
  s.tools.equipped['slot.weapon'] = 'tool.weapon.sword1';
  while (!isLegendTime(s, data, by(id), s.clock.day)) s.clock.day += 1;
  return s;
};
const sure = (s: GameState, id: string) => {
  s.legends.misses[`legend.${id}`] = 9;
  return s;
};

describe('초전설 재료 다섯', () => {
  it('저마다 다른 하늘과 다른 분야에서 나오고, 쓸 곳이 둘 넘게 있다', () => {
    expect(mythics).toHaveLength(5);
    expect(new Set(mythics.map((l) => l.when.sky)).size).toBe(5);
    expect(new Set(mythics.map((l) => l.job)).size).toBe(5);
    for (const l of mythics) expect(itemUses(data, l.item).length, l.item).toBeGreaterThan(1);
  });

  it('검은 해 가오리: 일식 날 먼바다에서 명인이 던지면 미끼와 상관없이 나온다', () => {
    const s = sure(master(under('black_sun_ray'), 'job.fishing'), 'black_sun_ray');
    const { day } = s.clock;
    const item = by('black_sun_ray').item;
    const plan = (x: GameState, zone: string, on = day) =>
      makeFishingPlan(x, data, zone, on, 10, null).find;
    expect(plan(s, 'zone.offshore')).toMatchObject({ itemId: item, grade: 'mythic' });
    expect(plan(s, 'zone.breakwater')?.itemId).not.toBe(item);
    expect(plan(s, 'zone.offshore', day + 1)?.itemId).not.toBe(item);
    const novice = structuredClone(s);
    novice.fame.points = {};
    expect(plan(novice, 'zone.offshore')?.itemId).not.toBe(item);
  });

  it('하루에 하나만 만난다', () => {
    const s = sure(master(under('black_sun_ray'), 'job.fishing'), 'black_sun_ray');
    s.legends.last['legend.black_sun_ray'] = s.clock.day;
    const plan = makeFishingPlan(s, data, 'zone.offshore', s.clock.day, 14, null);
    expect(plan.find?.grade).not.toBe('mythic');
  });

  it.each([
    ['meteor_iron', 'secret.flatrock_meteor', 'field.flatrock'],
    ['snow_elixir', 'secret.snowpass_peak', 'field.snowpass'],
  ])('%s: 제 하늘이 뜬 날에만 자리가 생기고, 솜씨가 있으면 반드시 캔다', (id, secret, at) => {
    const def = by(id);
    const field = data.fieldById[at]!;
    const there = (skilled: boolean, day?: number) => {
      const s = under(id);
      if (skilled) master(s, def.job);
      if (day !== undefined) s.clock.day += day;
      return standIn(s, data, field);
    };
    const seen = (s: GameState) => fieldTripFor(s, data)!.secrets.some((x) => x.def.id === secret);
    expect(seen(there(false))).toBe(true);
    expect(seen(there(true, 5))).toBe(false);
    const take = (s: GameState) => reduce(s, { type: 'field/secret', secret }, data);
    expect(take(there(true, 5)).events[0]).toMatchObject({ reason: 'unknown-field' });
    expect(take(there(false)).events[0]).toMatchObject({ reason: 'locked' });
    const got = take(there(true));
    expect(got.state.fields.out!.bag[def.item]).toBe(1);
    expect(got.state.stats[`legends.${def.id}`]).toBe(1);
    expect(isLegendKnown(got.state, def)).toBe(true);
    // 유성우는 이튿날까지 남지만 한 번뿐이다
    const next = structuredClone(got.state);
    next.clock.day += 1;
    expect(take(next).events[0]?.type).toBe('action/rejected');
  });

  it('푸른 바다 심장: 바닷길이 열린 날, 모랫길 끝의 맨 아래에 문이 있다', () => {
    const s = sure(master(under('sea_heart'), 'job.dive'), 'sea_heart');
    const { day } = s.clock;
    const plan = (x: GameState) => makeDivePlan(x, data, 'reef.sea_road', day, 10);
    const { cells, breath } = plan(s);
    const at = cells.findIndex((c) => c.kind === 'gate');
    expect(Math.floor(at / data.jobs.dive.params.cols)).toBe(12);
    expect(cells[at]).toMatchObject({ item: 'gem.sea_heart', need: breath * 0.4 });
    s.fame.points = {};
    expect(plan(s).cells.some((c) => c.kind === 'gate')).toBe(false);
  });

  it('붉은 달 무: 월식 날 저녁, 무 네 칸을 농부 명인이 거둔다', () => {
    const s = master(under('red_moon_radish'), 'job.farmcare');
    const ripe = (cropId: string, n: number): Planting[] =>
      Array.from({ length: n }, (_, i) => ({
        id: i + 1,
        cropId,
        sownDay: 1,
        moss: false,
      })) as unknown as Planting[];
    const full = (x: GameState, list: Planting[]) => {
      const sight = harvestSight(x, data, list);
      return !!sight && sight.def.id === 'legend.red_moon_radish' && isFullMatch(sight.match);
    };
    s.clock.hour = 17;
    expect(full(s, ripe('crop.radish', 4))).toBe(false);
    s.clock.hour = 18;
    expect(full(s, ripe('crop.radish', 4))).toBe(true);
    expect(full(s, ripe('crop.radish', 3))).toBe(false);
    expect(full(s, ripe('crop.potato', 4))).toBe(false);
    s.fame.points = {};
    expect(full(s, ripe('crop.radish', 4))).toBe(false);
  });

  it('붉은 달 무: 저녁이 되기 전에는 거두라고 부르지 않고 기다리라고 한다', () => {
    const s = master(under('red_moon_radish'), 'job.farmcare');
    s.legends.clues['legend.red_moon_radish'] = [0, 1, 2, 3];
    s.clock.day += 40;
    s.farm.plantings = Array.from({ length: 4 }, (_, i) => ({
      id: i + 1,
      cropId: 'crop.radish',
      sownDay: 1,
      moss: false,
    })) as unknown as Planting[];
    const kinds = () => todos(s, data).map((x) => x.kind);
    s.clock.hour = 8;
    expect(harvestLater(s, data)?.id).toBe('legend.red_moon_radish');
    expect(kinds()).not.toContain('legend');
    expect(kinds()).not.toContain('ripe');
    s.clock.hour = 18;
    expect(harvestLater(s, data)).toBeNull();
    expect(kinds()).toContain('legend');
  });

  it('실마리는 그 분야의 전설을 찾거나, 이웃과 끝까지 친해지면 한꺼번에 듣는다', () => {
    const s = under('meteor_iron');
    const listen = (x: GameState) => {
      const draft = structuredClone(x);
      gatherClues(x, draft, data, []);
      return mythics.filter((l) => cluesOf(draft, l.id).length === l.clues.length).map((l) => l.id);
    };
    expect(listen(s)).toEqual([]);
    s.stats['legends.legend.night_sky'] = 1;
    expect(listen(s)).toEqual(['legend.meteor_iron']);
    const field = data.fameByJob['job.dive']!.id;
    const friend = data.neighbors.people.find((n) => n.field === field)!;
    const t = under('sea_heart');
    t.neighbors[friend.id] = {
      ...t.neighbors[friend.id]!,
      told: friend.hearts.length,
    };
    expect(listen(t)).toContain('legend.sea_heart');
  });

  it('다 아는 초전설은 그날 할 일에 뜨고, 숨은 곳이면 그 필드로 이끈다', () => {
    const s = master(under('meteor_iron'), 'job.mining');
    s.legends.clues['legend.meteor_iron'] = [0, 1, 2, 3];
    s.explore['trail.backhill'] = { trips: 1, wins: 1, tired: 0 } as never;
    expect(legendsToday(s, data).map((l) => l.id)).toContain('legend.meteor_iron');
    expect(todos(s, data).find((x) => x.kind === 'legend')).toMatchObject({
      at: 'field',
      site: 'field.flatrock',
    });
    // 꺼낸 날도, 별똥이 아직 남는 이튿날도 빈 구덩이로는 부르지 않는다
    s.fields.secrets['secret.flatrock_meteor'] = s.clock.day;
    expect(legendsToday(s, data)).toEqual([]);
    s.clock.day += 1;
    expect(isLegendTime(s, data, by('meteor_iron'), s.clock.day)).toBe(true);
    expect(legendsToday(s, data)).toEqual([]);
  });

  it('초전설의 확률은 따로 오른다', () => {
    const s = under('sea_heart');
    expect(legendChance(s, data, by('sea_heart'))).toBeCloseTo(0.5);
    s.legends.misses['legend.sea_heart'] = 1;
    expect(legendChance(s, data, by('sea_heart'))).toBeCloseTo(0.75);
  });
});

describe('바닷길', () => {
  it('열린 날에만 모랫길 끝까지 걸어갈 수 있다', () => {
    const s = under('sea_heart');
    const { seaIsle } = data.mapByRegion['region.meonmul']!;
    const [x, y] = seaIsle!.place.at;
    const open = mapOn(data, s.meta, 'region.meonmul', s.clock.day, 0);
    const shut = mapOn(data, s.meta, 'region.meonmul', s.clock.day + 1, 0);
    expect(skyOn(data, s.meta, s.clock.day).some((k) => k.look === 'searoad')).toBe(true);
    const path = findPath(buildWalkMap(open, 9), { x: 380, y: 690 }, { x, y });
    expect(path?.at(-1)).toMatchObject({ x, y });
    expect(canStand(shut, x, y, 9)).toBe(false);
    expect(open.places.at(-1)!.id).toBe(seaIsle!.place.id);
    expect(shut.places.some((p) => p.id === seaIsle!.place.id)).toBe(false);
    expect(mapOn(data, s.meta, 'region.meonmul', s.clock.day, 0)).toBe(open);
  });
});

describe('전설 장비 깨우기', () => {
  const SWORD = 'tool.weapon.sword7';
  const owner = (toolId = SWORD) => {
    const s = createInitialState(data, { seed: 'awake', now: 0 });
    s.player.gradeId = 'grade.g5';
    s.player.regionId = 'region.meonmul';
    s.tools.owned.push(toolId);
    s.tools.equipped[data.toolById[toolId]!.slot] = toolId;
    s.inventory.push({ itemId: 'gem.sea_heart', qty: 1, age: 0, quality: 0 });
    return s;
  };
  const awaken = (s: GameState, toolId = SWORD, itemId = 'gem.sea_heart') =>
    reduce(s, { type: 'gear/awaken', toolId, itemId }, data);

  it('열한 가지 모두 최종 보스의 문에서 온 것이다', () => {
    const list = data.tools.filter((x) => x.awake);
    expect(list).toHaveLength(11);
    for (const x of list) expect(x.made?.door, x.id).toBeDefined();
  });

  it('초전설 재료 하나를 쓰고, 더하는 힘은 두 배 곱하는 힘은 1.4배가 된다', () => {
    const s = owner();
    const { state, events } = awaken(s);
    expect(events[0]).toMatchObject({ type: 'gear/awakened', toolId: SWORD, by: 'item' });
    expect(state.inventory.some((l) => l.itemId === 'gem.sea_heart')).toBe(false);
    expect(toolName(state, data.toolById[SWORD]!)).toBe('보름달 이빨 칼');
    const ratio = statValue(state, data, STAT.combatAttack) / statValue(s, data, STAT.combatAttack);
    expect(ratio).toBeCloseTo(1.4);
    expect(statValue(state, data, STAT.combatFang)).toBe(2);
    expect(awaken(state).events[0]).toMatchObject({ reason: 'already-done' });
  });

  it('작업 도구도 깨어난다', () => {
    const { state } = awaken(owner('tool.lamp.thunder'), 'tool.lamp.thunder');
    const extra = toolEffects(state, data, data.toolById['tool.lamp.thunder']!);
    expect(extra).toContainEqual({ stat: 'mining.lantern', add: 16 });
  });

  it('전설이 아닌 것, 없는 재료, 초전설이 아닌 재료로는 못 깨운다', () => {
    const s = owner();
    s.tools.owned.push('tool.weapon.sword1');
    s.inventory.push({ itemId: 'gem.night_sky', qty: 1, age: 0, quality: 0 });
    expect(awaken(s, 'tool.weapon.sword1').events[0]).toMatchObject({ reason: 'unknown-tool' });
    expect(awaken(s, SWORD, 'gem.meteor_iron').events[0]).toMatchObject({
      reason: 'not-enough-items',
    });
    expect(awaken(s, SWORD, 'gem.night_sky').events[0]).toMatchObject({ reason: 'unknown-item' });
    s.player.regionId = 'region.mulbitnaru';
    expect(awaken(s).events[0]).toMatchObject({ reason: 'wrong-region' });
  });

  it('최종 보스를 이기면 가끔 깨어난 채로 얻고, 못 얻을 때마다 확률이 쌓인다', () => {
    const COAL = 'door.charcoal';
    const CLUB = 'tool.weapon.club7';
    const field = data.fields.fields.find((f) => f.doors.some((d) => d.id === COAL))!;
    const door = field.doors.find((d) => d.id === COAL)!;
    const base = createInitialState(data, { seed: 'drop', now: 0 });
    base.player.gradeId = 'grade.g5';
    base.tools.owned.push('tool.weapon.sword1');
    base.tools.equipped['slot.weapon'] = 'tool.weapon.sword1';
    base.fields.traces[COAL] = { found: traceNeed(data, door), missed: 0 };
    const win = (missed: number) => {
      const s = structuredClone(base);
      if (missed) s.gear.awakeMiss[CLUB] = missed;
      const result = { outcome: 'won' as const, hp: 1, ate: 0, bombs: 0 };
      return reduce(standIn(s, data, field), { type: 'field/door', door: COAL, result }, data);
    };
    const { base: rate, sky } = data.gear.awake.drop;
    const missed = win(0).state.gear.awakeMiss[CLUB]!;
    expect([rate, sky]).toContain(missed);
    const { state, events } = win(100);
    expect(events).toContainEqual({ type: 'gear/awakened', toolId: CLUB, by: 'boss' });
    expect(state.tools.owned).toContain(CLUB);
    expect(isAwake(state, CLUB)).toBe(true);
    expect(state.gear.awakeMiss).toEqual({});
  });
});
