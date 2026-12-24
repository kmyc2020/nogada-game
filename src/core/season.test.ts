import { fateOf } from './calendar';
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { loadGameData } from '../data/load';
import { rawGameData } from '../data/raw';
import {
  daysUntilNextSeason,
  seasonCatchMultiplier,
  seasonOf,
  seasonPriceMultiplier,
} from './calendar';
import { makeFishingPlan } from './jobs/fishing';
import { priceOn } from './market';
import { createInitialState } from './state';

const data = getGameData();
const { seasonLength } = data.game.calendar;
/** 계절 i의 첫날 */
const firstDayOf = (i: number) => i * seasonLength + 1;

describe('계절(M3-01)', () => {
  it('다음 계절까지 남은 일수: 계절 마지막 날이면 1', () => {
    expect(daysUntilNextSeason(data, 1)).toBe(seasonLength);
    expect(daysUntilNextSeason(data, seasonLength)).toBe(1);
    expect(daysUntilNextSeason(data, seasonLength + 1)).toBe(seasonLength);
  });

  it('계절 시세 배율은 데이터의 물건·분류 배율을 곱한 값이고, 해당 없는 물건은 1', () => {
    data.game.calendar.seasons.forEach((season, i) => {
      const day = firstDayOf(i);
      for (const item of data.items) {
        let want = 1;
        for (const p of season.prices)
          if ('item' in p ? p.item === item.id : p.category === item.category) want *= p.mul;
        expect(seasonPriceMultiplier(data, day, item.id), `${season.id} ${item.id}`).toBeCloseTo(
          want,
          10,
        );
      }
    });
  });

  it('시세에 계절 배율이 곱해진다(같은 변동·장날 아님·사건 없는 시드에서 비교)', () => {
    // 사건이 없도록 사건 확률을 0으로 만든 데이터
    const raw = structuredClone(rawGameData) as typeof rawGameData & {
      world: { events: { startChance: number } };
    };
    raw.world.events.startChance = 0;
    const d = loadGameData(raw);
    const summer = data.game.calendar.seasons.findIndex((s) => s.prices.length > 0);
    expect(summer).toBeGreaterThan(0);
    const day = firstDayOf(summer) + 1; // 장날(5의 배수)을 피한다
    const season = seasonOf(d, day);
    const target = season.prices[0]!;
    const itemId =
      'item' in target ? target.item : d.items.find((x) => x.category === target.category)!.id;
    const ratio =
      priceOn(d, fateOf('seed'), 'region.mulbitnaru', itemId, 0, day) /
      priceOn(d, fateOf('seed'), 'region.mulbitnaru', itemId, 0, 2);
    expect(ratio).toBeCloseTo(seasonPriceMultiplier(d, day, itemId), 10);
  });

  it('제철 어종은 낚시 가중치가 계절 배율만큼 커진다', () => {
    const s = createInitialState(data, { seed: 'season-seed', now: 0 });
    data.game.calendar.seasons.forEach((season, i) => {
      for (const c of season.catches) {
        const zone = data.jobs.fishing.zones.find((z) => z.catches.some((x) => x.item === c.item));
        if (!zone) continue;
        const day = firstDayOf(i);
        const base = makeFishingPlan(s, data, zone.id, 2, 8).catches.find(
          (x) => x.itemId === c.item,
        )!;
        const inSeason = makeFishingPlan(s, data, zone.id, day, 8).catches.find(
          (x) => x.itemId === c.item,
        )!;
        const spring = seasonCatchMultiplier(data, 2, c.item);
        expect(inSeason.weightNear).toBeCloseTo((base.weightNear / spring) * c.mul, 10);
        expect(inSeason.weightFar).toBeCloseTo((base.weightFar / spring) * c.mul, 10);
      }
    });
  });

  it('모든 계절에 플레이어용 설명이 있다', () => {
    for (const season of data.game.calendar.seasons) expect(season.desc.length).toBeGreaterThan(0);
  });
});
