import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { canStand } from '../world/walk';
import { bigGift, bigNews, bigNow, bigOfSeason, bigToHelp, isBigReady } from './bigWeather';
import { fateOf, seasonOf } from './calendar';
import { openField } from './field';
import { reduce } from './reducer';
import { createInitialState } from './state';
import { weatherOn } from './world';

const data = getGameData();
const { big } = data.world;
const seeds = Array.from({ length: 60 }, (_, i) => `big-${i}`);
const at = (seed: string, day: number) => {
  const s = createInitialState(data, { seed, now: 0 });
  s.clock.day = day;
  return s;
};

describe('큰 날씨 (M9-50a)', () => {
  it('한 해에 많아야 두 번, 어울리는 철과 날씨에만 오고 셋 다 나온다', () => {
    const seen = new Set<string>();
    let years = 0;
    for (const seed of seeds) {
      const found = [0, 1, 2, 3].flatMap((nth) => bigOfSeason(data, seed, nth) ?? []);
      expect(found.length).toBeLessThanOrEqual(2);
      if (found.length > 0) years += 1;
      for (const { def, start } of found) {
        seen.add(def.id);
        expect(seasonOf(data, start - big.lead).id).toBe(def.season);
        expect(seasonOf(data, start + def.days + big.after - 1).id).toBe(def.season);
        for (let d = 0; d < def.days; d++)
          expect(def.skies).toContain(weatherOn(data, fateOf(seed), start + d).id);
      }
    }
    expect([...seen].sort()).toEqual(big.kinds.map((k) => k.id).sort());
    expect(years / seeds.length).toBeGreaterThan(0.9);
  });

  it('사흘 전부터 소문이 돌고, 지나간 뒤까지 이어지다 조용히 끝난다', () => {
    const { def, start } = seeds.flatMap((s) => bigOfSeason(data, s, 1) ?? [])[0]!;
    const seed = seeds.find((s) => bigOfSeason(data, s, 1))!;
    const phase = (day: number) => bigNow(data, seed, day)?.phase ?? null;
    expect(phase(start - big.lead - 1)).toBeNull();
    expect(bigNow(data, seed, start - big.lead)).toMatchObject({ phase: 'soon', left: big.lead });
    expect(phase(start)).toBe('now');
    expect(phase(start + def.days)).toBe('after');
    expect(phase(start + def.days + big.after)).toBeNull();
  });

  it('거들면 평판이 한 번 오르고, 지나간 뒤 며칠 숲에 하나가 더 있다. 안 거들면 그대로다', () => {
    for (const def of big.kinds) {
      const nth = data.game.calendar.seasons.findIndex((s) => s.id === def.season);
      const seed = seeds.find((s) => bigOfSeason(data, s, nth)?.def.id === def.id)!;
      const { start } = bigOfSeason(data, seed, nth)!;
      const s = at(seed, start - 1);
      expect(bigToHelp(s, data)?.def.id).toBe(def.id);
      const { state: ready } = reduce(s, { type: 'big/ready' }, data);
      expect(ready.player.reputation - s.player.reputation).toBe(big.reputation);
      expect(ready.player.money).toBe(s.player.money);
      expect(bigToHelp(ready, data)).toBeNull();
      const again = reduce(ready, { type: 'big/ready' }, data);
      expect(again.events[0]?.type).toBe('action/rejected');

      const field = data.fieldById[def.gift.field]!;
      const nodes = (from: typeof s) => {
        const later = structuredClone(from);
        later.clock.day = start + def.days;
        const draft = structuredClone(later);
        openField(draft, later, data, field);
        return { later, nodes: draft.fields.days[field.id]!.nodes };
      };
      const [plain, gifted] = [nodes(s), nodes(ready)];
      expect(gifted.nodes.slice(0, -1)).toEqual(plain.nodes);
      expect(gifted.nodes.at(-1)).toMatchObject({ art: def.gift.art, itemId: def.gift.item });
      expect(bigGift(plain.later, data, field.id)).toBeNull();
      expect(bigNews(plain.later, data)).toBeNull();
      expect(bigNews(gifted.later, data)).toBe(def.news.after);
      expect(isBigReady(gifted.later, bigNow(data, seed, start)!)).toBe(true);
    }
  });

  it('일손을 찾는 사람 앞까지 걸어갈 수 있다', () => {
    const map = data.mapByRegion[big.region]!;
    for (const {
      at: [x, y],
    } of big.kinds) {
      expect(canStand(map, x, y + 20, 10)).toBe(true);
      // 거드는 창과 겹치는 문이 없다
      for (const p of map.places) expect(Math.hypot(p.at[0] - x, p.at[1] - y)).toBeGreaterThan(45);
    }
  });
});
