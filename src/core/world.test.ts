import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { seasonOf } from './calendar';
import { makeCarryPlan } from './jobs/carry';
import { makeFishingPlan } from './jobs/fishing';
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
  weatherOn,
} from './world';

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
        expect(weatherOn(data, `calm-${k}`, day).id).toBe(calm.weather);
        expect(eventsOn(data, `calm-${k}`, day)).toEqual([]);
      }
    }
  });

  it('같은 시드·날이면 늘 같고, 시드가 다르면 달라진다', () => {
    const a = Array.from({ length: 30 }, (_, i) => weatherOn(data, 'w', i + 1).id);
    expect(a).toEqual(Array.from({ length: 30 }, (_, i) => weatherOn(data, 'w', i + 1).id));
    expect(a).not.toEqual(Array.from({ length: 30 }, (_, i) => weatherOn(data, 'v', i + 1).id));
  });

  it('계절별 비중대로 나온다', () => {
    const counts = new Map<string, Map<string, number>>();
    for (let day = 1; day <= DAYS; day++) {
      const season = seasonOf(data, day).id;
      const m = counts.get(season) ?? new Map<string, number>();
      const id = weatherOn(data, 'freq', day).id;
      m.set(id, (m.get(id) ?? 0) + 1);
      counts.set(season, m);
    }
    for (const [season, m] of counts) {
      const weights = data.world.weather.seasons[season]!;
      const total = Object.values(weights).reduce((a, b) => a + b, 0);
      const n = [...m.values()].reduce((a, b) => a + b, 0);
      for (const [id, w] of Object.entries(weights)) {
        expect(Math.abs((m.get(id) ?? 0) / n - w / total)).toBeLessThan(0.05);
      }
    }
  });

  it('내일 예보는 forecastAccuracy 근처로 맞는다', () => {
    let hit = 0;
    for (let day = 1; day <= DAYS; day++) {
      if (forecastFor(data, 'fc', day).id === weatherOn(data, 'fc', day + 1).id) hit++;
    }
    expect(Math.abs(hit / DAYS - data.world.weather.forecastAccuracy)).toBeLessThan(0.03);
  });

  it('폭풍인 날은 낚시를 시작할 수 없다', () => {
    const seed = 'storm';
    const day = findDay((d) => isJobClosedByWeather(data, seed, d, 'job.fishing'));
    const r = reduce(
      stateOn(seed, day),
      { type: 'job/start', jobId: 'job.fishing', zoneId: 'zone.dock' },
      data,
    );
    expect(r.events[0]).toMatchObject({ type: 'action/rejected', reason: 'weather-closed' });
    const ok = findDay((d) => !isJobClosedByWeather(data, seed, d, 'job.fishing'));
    const r2 = reduce(
      stateOn(seed, ok),
      { type: 'job/start', jobId: 'job.fishing', zoneId: 'zone.dock' },
      data,
    );
    expect(r2.events[0]?.type).toBe('job/started');
  });

  it('비 오는 날은 미끼가 하나 늘고 품삯이 오르며 장터 손님이 줄어든다', () => {
    const seed = 'rainy';
    const rain = findDay((d) => weatherOn(data, seed, d).id === 'weather.rain');
    const clear = findDay((d) => weatherOn(data, seed, d).id === 'weather.clear');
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
    const base = priceOn(data, 'no-event-check', REGION, 'fish.mackerel', 0, day);
    const quiet = eventPriceMultiplier(data, 'no-event-check', day, 'fish.mackerel');
    expect(priceOn(data, seed, REGION, 'fish.mackerel', 0, day)).toBeCloseTo((base / quiet) * mul);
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
