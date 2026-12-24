import { fateOf } from './calendar';
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { comingSkies, isSkyKnown, moonOn, nextSkyDay, seasonOf, skyOn } from './calendar';
import { makeCarryPlan } from './jobs/carry';
import { landAt, makeFishingPlan } from './jobs/fishing';
import { findChance } from './rarity';
import { makeHagglePlan } from './jobs/haggle';
import { priceOn } from './market';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';
import {
  eventPriceMultiplier,
  eventsOn,
  eventStartingOn,
  forecastFor,
  isJobClosedByWeather,
  rumorsOn,
  sourceReliability,
  weatherLeft,
  weatherOn,
  weatherPriceMultiplier,
} from './world';
import { facilityBatch } from './workshop';

const data = getGameData();
const REGION = 'region.mulbitnaru';
const DAYS = 4000;

/** 조건에 맞는 첫 날 */
function findDay(pred: (day: number) => boolean, from = 1): number {
  for (let day = from; day < from + DAYS; day++) if (pred(day)) return day;
  throw new Error('조건에 맞는 날이 없습니다');
}

/** seed로 시작해 day까지 시계만 옮긴 상태 */
function stateOn(seed: string, day: number, gradeId?: string): GameState {
  const s = createInitialState(data, { seed, now: 0 });
  s.clock.day = day;
  if (gradeId) s.player.gradeId = gradeId;
  return s;
}

describe('날씨', () => {
  it('새 게임 처음 며칠은 정한 날씨이고 사건이 없다', () => {
    const { calm } = data.world;
    expect(calm.days).toBeGreaterThan(0);
    for (let k = 0; k < 50; k++) {
      for (let day = 1; day <= calm.days; day++) {
        expect(weatherOn(data, fateOf(`calm-${k}`), day).id).toBe(calm.weather);
        expect(eventsOn(data, `calm-${k}`, day)).toEqual([]);
      }
    }
  });

  it('같은 시드·날이면 늘 같고, 시드가 다르면 달라진다', () => {
    const a = Array.from({ length: 30 }, (_, i) => weatherOn(data, fateOf('w'), i + 1).id);
    expect(a).toEqual(Array.from({ length: 30 }, (_, i) => weatherOn(data, fateOf('w'), i + 1).id));
    expect(a).not.toEqual(
      Array.from({ length: 30 }, (_, i) => weatherOn(data, fateOf('v'), i + 1).id),
    );
  });

  it('철마다 정한 카드 장수만큼 꼭 나온다', () => {
    for (let k = 0; k < 60; k++) {
      for (let nth = 0; nth < 8; nth++) {
        const start = nth * data.game.calendar.seasonLength + 1;
        const count: Record<string, number> = {};
        for (let d = 0; d < data.game.calendar.seasonLength; d++) {
          const { id } = weatherOn(data, fateOf(`deck-${k}`), start + d);
          count[id] = (count[id] ?? 0) + 1;
        }
        expect(count).toEqual(data.world.weather.cards[seasonOf(data, start).id]);
      }
    }
  });

  it('하늘의 날에는 낚시를 막는 날씨가 오지 않는다', () => {
    for (let k = 0; k < 200; k++)
      for (let day = 1; day <= 160; day++)
        if (skyOn(data, fateOf(''), day).length > 0)
          expect(isJobClosedByWeather(data, fateOf(`sky-${k}`), day, 'job.fishing')).toBe(false);
  });

  it('남은 카드는 내일부터 이번 철 끝까지를 센다', () => {
    const left = weatherLeft(data, 'left', 45);
    expect(left.reduce((n, c) => n + c.count, 0)).toBe(15);
    expect(weatherLeft(data, 'left', 60)).toEqual([]);
  });

  it('하늘의 날은 정한 날짜에 오고, 닷새 전부터 알려진다', () => {
    const days = (id: string) =>
      Array.from({ length: 160 }, (_, i) => i + 1).filter((d) =>
        skyOn(data, fateOf(''), d).some((s) => s.id === id),
      );
    expect(days('sky.meteors')).toEqual([12, 37, 62, 87, 112, 137]);
    expect(days('sky.sea_road')).toEqual([23, 53, 83, 113, 143]);
    expect(days('sky.snow_moon')).toEqual([48, 78, 108, 138]);
    expect(days('sky.solar')).toEqual([33, 73, 113, 153]);
    expect(days('sky.lunar')).toEqual([18, 58, 98, 138]);
    // 일식은 그믐, 월식과 눈 보름은 보름
    for (const d of days('sky.solar')) expect(moonOn(data, d)).toBe('new');
    for (const id of ['sky.lunar', 'sky.snow_moon'])
      for (const d of days(id)) expect(moonOn(data, d)).toBe('full');
    const meteors = data.world.sky.kinds.find((s) => s.id === 'sky.meteors')!;
    expect(isSkyKnown(data, meteors, 6)).toBe(false);
    expect(comingSkies(data, 7)).toEqual([{ sky: meteors, day: 12 }]);
    expect(isSkyKnown(data, meteors, 13)).toBe(true);
    expect(nextSkyDay(meteors, 12)).toBe(37);
  });

  it('바람과 땡볕에는 건조대가 더 많이 말리고, 다른 설비는 그대로다', () => {
    const seed = 'drying';
    const make = (weather: string, tool: string, slot: string) => {
      const s = stateOn(
        seed,
        findDay((d) => weatherOn(data, fateOf(seed), d).id === weather),
      );
      s.tools.equipped[slot] = tool;
      return facilityBatch(s, data, slot);
    };
    const rack = data.tools.find((t) => t.slot === 'slot.rack')!.id;
    const kitchen = data.tools.find((t) => t.slot === 'slot.kitchen')!.id;
    const base = make('weather.clear', rack, 'slot.rack');
    expect(make('weather.wind', rack, 'slot.rack')).toBe(Math.floor(base * 1.5));
    expect(make('weather.heat', rack, 'slot.rack')).toBe(base * 2);
    expect(make('weather.heat', kitchen, 'slot.kitchen')).toBe(
      make('weather.clear', kitchen, 'slot.kitchen'),
    );
    const none = stateOn(
      seed,
      findDay((d) => weatherOn(data, fateOf(seed), d).id === 'weather.heat'),
    );
    expect(facilityBatch(none, data, 'slot.rack')).toBe(0);
  });

  it('흐린 날은 큰 그림자 하나, 안개는 흐린 물속과 에픽 1.5배, 바람은 멀리 던질수록 밀린다', () => {
    const seed = 'fishing-weather';
    const on = (weather: string) => {
      const day = findDay((d) => weatherOn(data, fateOf(seed), d).id === weather);
      const s = stateOn(seed, day, 'grade.g3');
      s.stats['finds.rare'] = 1;
      s.today.jobs['job.fishing'] = 1;
      return { s, plan: makeFishingPlan(s, data, 'zone.dock', day, 8) };
    };
    const big = (p: ReturnType<typeof on>['plan']) =>
      p.casts.filter((c) => c.shadows?.some((x) => x.itemId !== p.find?.itemId)).length;
    const clear = on('weather.clear');
    const cloudy = on('weather.cloudy');
    const fog = on('weather.fog');
    const wind = on('weather.wind');
    expect([clear, cloudy, fog, wind].map((x) => big(x.plan))).toEqual([0, 1, 0, 0]);
    expect([clear.plan.haze, fog.plan.haze]).toEqual([undefined, true]);
    const epic = (x: typeof clear) => findChance(x.s, data, 'job.fishing', 'epic');
    expect(epic(clear)).toBeGreaterThan(0);
    expect(epic(fog)).toBeCloseTo(epic(clear) * 1.5);
    expect(clear.plan.casts.every((c) => landAt(c, 0.8) === 0.8)).toBe(true);
    for (const c of wind.plan.casts) {
      expect(landAt(c, 0)).toBe(0);
      expect(Math.abs(landAt(c, 0.8) - 0.8)).toBeGreaterThan(0.02);
      expect(Math.abs(landAt(c, 0.8) - 0.8)).toBeLessThanOrEqual(0.16);
    }
  });

  it('땡볕인 날 밤에는 생선만 하루 더 묵는다', () => {
    const seed = 'heat';
    const night = (weather: string) => {
      const s = stateOn(
        seed,
        findDay((d) => weatherOn(data, fateOf(seed), d).id === weather),
      );
      s.inventory = [
        { itemId: 'fish.mackerel', qty: 2, age: 0, quality: 0 },
        { itemId: 'crop.radish', qty: 1, age: 0, quality: 0 },
      ];
      const next = reduce(s, { type: 'day/sleep' }, data).state;
      return Object.fromEntries(next.inventory.map((l) => [l.itemId, l.age]));
    };
    expect(night('weather.clear')).toEqual({ 'fish.mackerel': 1, 'crop.radish': 1 });
    expect(night('weather.heat')).toEqual({ 'fish.mackerel': 2, 'crop.radish': 1 });
  });

  it('눈 오는 날은 석탄과 목재가 비싸다', () => {
    const seed = 'snowy';
    const day = findDay((d) => weatherOn(data, fateOf(seed), d).id === 'weather.snow');
    expect(seasonOf(data, day).id).toBe('season.winter');
    expect(weatherPriceMultiplier(data, fateOf(seed), day, 'ore.coal')).toBe(1.25);
    expect(weatherPriceMultiplier(data, fateOf(seed), day, 'wood.pine')).toBe(1.25);
    expect(weatherPriceMultiplier(data, fateOf(seed), day, 'fish.mackerel')).toBe(1);
  });

  it('내일 예보는 forecastAccuracy 근처로 맞는다', () => {
    let hit = 0;
    for (let day = 1; day <= DAYS; day++) {
      if (forecastFor(data, fateOf('fc'), day).id === weatherOn(data, fateOf('fc'), day + 1).id)
        hit++;
    }
    expect(Math.abs(hit / DAYS - data.world.weather.forecastAccuracy)).toBeLessThan(0.03);
  });

  it('폭풍인 날은 낚시를 시작할 수 없다', () => {
    const seed = 'storm';
    const day = findDay((d) => isJobClosedByWeather(data, fateOf(seed), d, 'job.fishing'));
    const r = reduce(
      stateOn(seed, day),
      { type: 'job/start', jobId: 'job.fishing', zoneId: 'zone.dock' },
      data,
    );
    expect(r.events[0]).toMatchObject({ type: 'action/rejected', reason: 'weather-closed' });
    const ok = findDay((d) => !isJobClosedByWeather(data, fateOf(seed), d, 'job.fishing'));
    const r2 = reduce(
      stateOn(seed, ok),
      { type: 'job/start', jobId: 'job.fishing', zoneId: 'zone.dock' },
      data,
    );
    expect(r2.events[0]?.type).toBe('job/started');
  });

  it('비 오는 날은 미끼가 하나 늘고 품삯이 오르며 장터 손님이 줄어든다', () => {
    const seed = 'rainy';
    const rain = findDay((d) => weatherOn(data, fateOf(seed), d).id === 'weather.rain');
    const clear = findDay((d) => weatherOn(data, fateOf(seed), d).id === 'weather.clear');
    const hour = data.game.calendar.dayStartHour;
    const casts = (day: number) =>
      makeFishingPlan(stateOn(seed, day), data, 'zone.dock', day, hour).casts.length;
    expect(casts(rain)).toBe(casts(clear) + 1);

    const errand = data.jobs.carry.errands[0]!;
    const pay = (day: number) =>
      makeCarryPlan(stateOn(seed, day), data, errand.id, day, hour).payPerBox;
    expect(pay(clear)).toBe(errand.payPerBox);
    expect(pay(rain)).toBe(Math.round(errand.payPerBox * 1.25));

    // 같은 날 같은 난수로 손님 수만 비교하려고, 시계는 비 오는 날·맑은 날로 바꾸고 계획 날짜는 고정한다
    const stall = data.jobs.haggle.stalls[0]!.id;
    const customers = (clockDay: number) =>
      makeHagglePlan(stateOn(seed, clockDay, 'grade.g2'), data, stall, clear, hour).customers
        .length;
    expect(customers(rain)).toBe(Math.max(1, customers(clear) - 1));
  });
});

describe('사건', () => {
  it('날마다 startChance 근처로 새 사건이 시작하고, 기간 동안 이어진다', () => {
    let starts = 0;
    for (let day = 1; day <= DAYS; day++) {
      const ev = eventStartingOn(data, 'ev', day);
      if (!ev) continue;
      starts++;
      const [lo, hi] = ev.def.duration;
      expect(ev.days).toBeGreaterThanOrEqual(lo);
      expect(ev.days).toBeLessThanOrEqual(hi);
      for (let d = day; d < day + ev.days; d++) {
        expect(eventsOn(data, 'ev', d)).toContainEqual(ev);
      }
      expect(eventsOn(data, 'ev', day + ev.days)).not.toContainEqual(ev);
    }
    expect(Math.abs(starts / DAYS - data.world.events.startChance)).toBeLessThan(0.03);
  });

  it('사건 배율이 시세에 곱해진다', () => {
    const seed = 'feast';
    const day = findDay((d) => eventsOn(data, seed, d).some((e) => e.def.id === 'event.feast'));
    const mul = eventPriceMultiplier(data, seed, day, 'fish.mackerel');
    expect(mul).toBeGreaterThan(1);
    const base = priceOn(data, fateOf('no-event-check'), REGION, 'fish.mackerel', 0, day);
    const quiet = eventPriceMultiplier(data, 'no-event-check', day, 'fish.mackerel');
    expect(priceOn(data, fateOf(seed), REGION, 'fish.mackerel', 0, day)).toBeCloseTo(
      (base / quiet) * mul,
    );
  });
});

describe('소문', () => {
  it('진짜 소문은 사건보다 먼저 돌고, 말한 날이 지나면 사라진다', () => {
    for (let day = 1; day <= 400; day++) {
      for (const r of rumorsOn(data, 'rm', day)) {
        expect(r.heard).toBeLessThanOrEqual(day);
        expect(r.day).toBeGreaterThan(day);
        if (r.isTrue) expect(eventStartingOn(data, 'rm', r.day)?.def.id).toBe(r.def.id);
      }
    }
  });

  it('출처별로 실제로 맞는 비율이 화면에 보여 주는 신뢰도와 가깝다', () => {
    const seen = new Map<string, { t: number; n: number }>();
    for (let k = 0; k < 6; k++) {
      const seed = `rel-${k}`;
      const counted = new Set<string>();
      for (let day = 1; day <= 2000; day++) {
        for (const r of rumorsOn(data, seed, day)) {
          const key = `${r.def.id}|${r.day}|${r.heard}`;
          if (counted.has(key)) continue;
          counted.add(key);
          const s = seen.get(r.sourceId) ?? { t: 0, n: 0 };
          s.n++;
          if (r.isTrue) s.t++;
          seen.set(r.sourceId, s);
        }
      }
    }
    for (const src of data.world.rumors.sources) {
      const s = seen.get(src.id)!;
      expect(s.n).toBeGreaterThan(200);
      expect(Math.abs(s.t / s.n - sourceReliability(data, src.id))).toBeLessThan(0.06);
    }
    const [a, b] = data.world.rumors.sources.map((s) => sourceReliability(data, s.id));
    expect(a).toBeGreaterThan(b!);
  });
});
