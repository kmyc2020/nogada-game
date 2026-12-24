/** M9-20a: 내 요리 — 맛을 섞어 짓고, 이름을 붙이고, 먹으면 그 힘이 듣는다 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { groupOf, makeFirePlan } from './cooking';
import { natureOfMeal } from './hunts';
import { OWN_FIRE, ownEffects, ownPicks, tastePairs, tastesIn, withOwn } from './ownDish';
import { statValue } from './progression';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';
import { playFire } from './testing/cookBot';

const data = getGameData();
const { own, tiers } = data.cooking;
const pick = (itemId: string) => ({ itemId, age: 0, quality: 0 });
const cooked = ['fish.goby', 'fish.goby', 'fish.mackerel'];

function kitchen(change: (s: GameState) => void = () => {}): GameState {
  const s = structuredClone(createInitialState(data, { seed: 'own', now: 0 }));
  s.stats['money.earned'] = 5000;
  s.inventory = own.tastes.flatMap((t) =>
    t.items.slice(0, 2).map((itemId) => ({ itemId, age: 0, quality: 0, qty: 9 })),
  );
  change(s);
  return s;
}
const cook = (s: GameState, ids: string[], auto = false) =>
  reduce(
    s,
    {
      type: 'cook/own',
      picks: ids.map(pick),
      result: auto ? null : playFire(makeFirePlan(s, data, OWN_FIRE), 0),
    },
    data,
  );

describe('내 요리', () => {
  it('같은 맛이 많을수록 그 힘이 세지고, 어울리는 두 맛이 만나면 힘이 하나 더 붙는다', () => {
    expect(tastesIn(data, cooked).map((x) => [x.taste.id, x.n])).toEqual([
      ['cool', 2],
      ['salty', 1],
    ]);
    expect(tastePairs(data, cooked).map((p) => p.name)).toEqual(['바다 내음']);
    const casts = (ids: string[]) => {
      const e = ownEffects(data, ids).find((x) => x.stat === 'fishing.extraCasts')!;
      return 'add' in e ? e.add : [];
    };
    const one = casts(['fish.goby', 'fish.mackerel', 'fish.mackerel']);
    const three = casts(['fish.goby', 'fish.goby', 'fish.goby']);
    three.forEach((x, i) => {
      expect(Number.isInteger(x)).toBe(true);
      expect(x).toBeGreaterThan(one[i]!);
    });
  });

  it('지으면 자리가 하나 차고, 재료의 맛을 알게 되고, 같은 재료로 또 끓이면 같은 음식이다', () => {
    const first = cook(kitchen(), cooked);
    expect(first.events[0]).toMatchObject({ type: 'cook/made', itemId: own.items[0], fresh: true });
    expect(first.state.kitchen.tasted.slice().sort()).toEqual(['fish.goby', 'fish.mackerel']);
    const again = cook(first.state, ['fish.mackerel', 'fish.goby', 'fish.goby'], true);
    expect(again.events[0]).toMatchObject({ itemId: own.items[0], fresh: false });
    expect(ownPicks(first.state, data, first.state.kitchen.own[0]!)).toHaveLength(3);
    // 처음 짓는 것은 맡길 수 없다
    expect(cook(kitchen(), cooked, true).events[0]).toMatchObject({ reason: 'invalid-result' });
  });

  it('이름을 붙이면 어디서나 그 이름이고, 먹은 날에는 그 힘이 듣는다', () => {
    let s = cook(kitchen(), cooked).state;
    s = reduce(s, { type: 'cook/name', slot: 0, name: '  노을 \n 국밥 ', emoji: '🥘' }, data).state;
    const item = withOwn(s, data).itemById[own.items[0]!]!;
    expect([item.name, item.emoji]).toEqual(['노을 국밥', '🥘']);
    expect(data.itemById[own.items[0]!]!.name).toBe('내 요리');
    const lot = s.inventory.find((l) => l.itemId === own.items[0])!;
    const before = statValue(s, data, 'dive.breath');
    s = reduce(s, { type: 'meal/eat', ...lot }, data).state;
    expect(statValue(s, data, 'dive.breath')).toBeGreaterThan(before);
    // 오늘 먹은 것은 못 지우고, 이튿날에는 지울 수 있다
    const forget = { type: 'cook/forget', slot: 0 } as const;
    expect(reduce(s, forget, data).events[0]).toMatchObject({ reason: 'own-in-use' });
    s = structuredClone(s);
    s.clock.day += 1;
    expect(reduce(s, forget, data).state.kitchen.own[0]).toBeNull();
  });

  it('여섯 자리가 다 차면 새로 지을 수 없다', () => {
    let s = kitchen();
    const ids = own.tastes.map((t) => t.items[0]!);
    for (let i = 0; i < own.items.length; i++) s = cook(s, [ids[i]!, ids[i]!, ids[i]!]).state;
    expect(s.kitchen.own.filter(Boolean)).toHaveLength(own.items.length);
    expect(cook(s, [ids[7]!, ids[7]!, ids[0]!]).events[0]).toMatchObject({ reason: 'own-full' });
  });

  it('맛과 짝마다 가장 높은 등급에서는 반드시 힘이 있다', () => {
    const top = tiers.length - 1;
    for (const e of [...own.tastes, ...own.pairs].map((x) => x.effect))
      expect('add' in e ? e.add[top]! > 0 : e.mul[top]! > 1).toBe(true);
  });

  it('실린 재료에는 모두 맛이 적혀 있다', () => {
    for (const x of data.items)
      if (!x.keep && !x.deprecated && groupOf(data, x.id))
        expect(
          own.tastes.filter((t) => t.items.includes(x.id)),
          x.id,
        ).toHaveLength(1);
  });

  it('다른 고을 창고에 그릇이 남아 있으면 못 지운다', () => {
    const s = structuredClone(cook(kitchen(), cooked).state);
    s.inventory = [];
    const forget = { type: 'cook/forget', slot: 0 } as const;
    s.depots['region.away'] = [{ itemId: own.items[0]!, age: 0, quality: 0, qty: 1 }];
    expect(reduce(s, forget, data).events[0]).toMatchObject({ reason: 'own-in-use' });
    s.depots = {};
    expect(reduce(s, forget, data).state.kitchen.own[0]).toBeNull();
  });

  it('지우고 다시 지어도 처음 만든 경험치를 또 주지 않는다', () => {
    const first = cook(kitchen(), cooked).state;
    const s = structuredClone(first);
    s.inventory = kitchen().inventory;
    s.kitchen.own[0] = null;
    const again = cook(s, cooked).state;
    expect(first.self.xp - kitchen().self.xp).toBeGreaterThan(again.self.xp - s.self.xp);
  });

  it('산삼을 넣은 내 요리도 산삼 음식으로 쳐 준다', () => {
    const nature = data.fields.hunts.natures.find((n) => n.food.items.length > 0)!;
    const s = kitchen((k) => {
      k.kitchen.own = [
        { name: '보약', emoji: '🍲', items: [nature.food.items[0]!, 'fish.goby', 'fish.goby'] },
      ];
    });
    expect(natureOfMeal(withOwn(s, data), own.items[0]!)?.id).toBe(nature.id);
  });
});
