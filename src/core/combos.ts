/**
 * 조합 사전(LOOP §8): 음식과 비법 음식, 섞어 심기, 보석 짝, 쇠 섞기, 펫 짝패를 한자리에서 찾는다.
 * 저마다의 규칙은 제 파일에 있고, 여기서는 아는 것인지와 지금 되는지만 모은다.
 */
import type { AlloyDef, DishDef, GameData, GemPair, PetDuo, SecretDish } from '../data';
import { canAlloy } from './gear';
import { gemUse, pairRecord, socketsOf, type GemUse } from './gems';
import { activeDuo, duoPets, knowsDuo } from './petUp';
import { itemCount } from './selectors';
import {
  cookableLots,
  dishEffects,
  dishFor,
  dishOf,
  FULL_MATCH,
  groupOf,
  picksValue,
  planCook,
  secretKnown,
  secretSkill,
  type Ingredient,
} from './cooking';
import { canGrow, canMix, freePlots, isFarmUnlocked } from './farm';
import { isUnlocked } from './progression';
import type { GameState } from './state';
import type { FarmConfig } from '../data';

export interface DishCombo {
  kind: 'dish';
  id: string;
  dish: DishDef;
  /** 재료 셋이 꼭 맞아야 하는 비법 음식(M8-10a) */
  secret?: SecretDish;
  /** 만들어 봐서 아는 음식인지 */
  known: boolean;
  /** 지금 가진 것으로 만드는 가장 싼 재료 셋. 없으면 null */
  picks: Ingredient[] | null;
  /** 가장 높은 등급에서 오르는 능력치 */
  stats: string[];
}
export interface MixCombo {
  kind: 'mix';
  id: string;
  pair: FarmConfig['pairs'][number];
  known: boolean;
  /** 오늘 바로 심을 수 있는지 */
  ready: boolean;
}
/** 보석 짝(M8-09b): 두 자리에 박은 보석의 성질 */
export interface GemCombo {
  kind: 'gem';
  id: string;
  use: GemUse;
  pair: GemPair;
  /** 박아 봐서 아는 짝인지 */
  known: boolean;
  /** 보석 둘과 박을 도구가 다 있는지 */
  ready: boolean;
}
export interface AlloyCombo {
  kind: 'alloy';
  id: string;
  alloy: AlloyDef;
  known: boolean;
  /** 재료가 다 있는지 */
  ready: boolean;
}
/** 펫 짝패(M8-10b) */
export interface DuoCombo {
  kind: 'duo';
  id: string;
  duo: PetDuo;
  known: boolean;
  /** 둘 다 있고 아직 함께 다니지 않는지 */
  ready: boolean;
}
export type Combo = DishCombo | MixCombo | GemCombo | AlloyCombo | DuoCombo;

/** 이 음식이 나오는 가장 싼 재료. 비법 음식이 되어 버리면 그 재료를 하나씩 빼고 다시 고른다 */
export function dishPicks(state: GameState, data: GameData, dish: DishDef): Ingredient[] | null {
  const plain = (picks: readonly Ingredient[]) =>
    !planCook(
      state,
      data,
      picks.map((p) => p.itemId),
    ).secret;
  const first = cheapPicks(state, data, dish);
  if (!first || plain(first)) return first;
  for (const { itemId } of first) {
    const other = cheapPicks(state, data, dish, itemId);
    if (other && plain(other)) return other;
  }
  return null;
}

/** 앞선 음식에 걸리지 않게 나머지 자리를 채운다 */
function cheapPicks(
  state: GameState,
  data: GameData,
  dish: DishDef,
  without?: string,
): Ingredient[] | null {
  const stock = cookableLots(state, data)
    .filter(
      (l) => l.itemId !== without && data.itemById[l.itemId]?.rarity !== data.cooking.sky.grade,
    )
    .flatMap((l) =>
      Array.from({ length: Math.min(l.qty, data.cooking.slots) }, () => ({
        itemId: l.itemId,
        age: l.age,
        quality: l.quality,
      })),
    )
    .sort((a, b) => picksValue(data, [a]) - picksValue(data, [b]));
  const picks: Ingredient[] = [];
  const take = (ok: (i: Ingredient) => boolean) => {
    const at = stock.findIndex(ok);
    if (at < 0) return false;
    picks.push(...stock.splice(at, 1));
    return true;
  };
  for (const [group, n] of Object.entries(dish.needs))
    for (let i = 0; i < n; i++)
      if (!take((x) => groupOf(data, x.itemId)?.id === group)) return null;
  const makes = (list: readonly Ingredient[]) =>
    dishFor(
      data,
      list.map((p) => p.itemId),
    ).item === dish.item;
  while (picks.length < data.cooking.slots) if (!take((x) => makes([...picks, x]))) return null;
  return makes(picks) ? picks : null;
}

/** 비법 재료 셋을 가진 것에서 고른다. 싼 품질부터. 모자라면 null */
export function secretPicks(
  state: GameState,
  data: GameData,
  secret: SecretDish,
): Ingredient[] | null {
  const stock = cookableLots(state, data)
    .map((l) => ({ ...l }))
    .sort((a, b) => a.quality - b.quality || b.age - a.age);
  const picks: Ingredient[] = [];
  for (const id of secret.items) {
    const lot = stock.find((l) => l.itemId === id && l.qty > 0);
    if (!lot) return null;
    lot.qty -= 1;
    picks.push({ itemId: id, age: lot.age, quality: lot.quality });
  }
  return picks;
}

export function combos(state: GameState, data: GameData): Combo[] {
  const kitchen = isUnlocked(state, data, data.cooking.unlock);
  const mix = canMix(state, data);
  const farmHere = isFarmUnlocked(state, data) && state.player.regionId === data.farm.region;
  const canSow = farmHere && freePlots(state, data) >= 2;
  return [
    ...data.cooking.dishes.map((dish): DishCombo => ({
      kind: 'dish',
      id: dish.item,
      dish,
      known: state.kitchen.known[dish.item] !== undefined,
      picks: kitchen ? dishPicks(state, data, dish) : null,
      stats: dishEffects(dish, data.cooking.tiers.length - 1).map((e) => e.stat),
    })),
    ...data.cooking.secrets.map((secret): DishCombo => {
      const dish = dishOf(data, secret.item)!;
      return {
        kind: 'dish',
        id: secret.item,
        dish,
        secret,
        known: secretKnown(state, data, secret) === FULL_MATCH,
        picks:
          kitchen && secretSkill(state, data, secret) ? secretPicks(state, data, secret) : null,
        stats: dishEffects(dish, secret.tier).map((e) => e.stat),
      };
    }),
    ...data.farm.pairs.map((pair): MixCombo => ({
      kind: 'mix',
      id: pair.crops.join('+'),
      pair,
      known: mix,
      ready: mix && canSow && pair.crops.every((id) => canGrow(state, data, data.cropById[id]!)),
    })),
    ...gemCombos(state, data),
    ...data.gear.alloys.list.map((alloy): AlloyCombo => ({
      kind: 'alloy',
      id: alloy.id,
      alloy,
      known: canAlloy(state, data),
      ready:
        canAlloy(state, data) &&
        alloy.items.every(({ item, qty }) => itemCount(state, item) >= qty),
    })),
    ...data.pets.duos.map((duo): DuoCombo => ({
      kind: 'duo',
      id: `duo.${duo.pets.join('+')}`,
      duo,
      known: knowsDuo(state, duo),
      ready: activeDuo(state, data) !== duo && duoPets(state, data, duo) !== null,
    })),
  ];
}

function gemCombos(state: GameState, data: GameData): GemCombo[] {
  const { natures, pairs } = data.gear.gems;
  const have = Object.fromEntries(
    natures.map((n) => [n.id, n.items.reduce((sum, id) => sum + itemCount(state, id), 0)]),
  );
  const tools = state.tools.owned.map((id) => data.toolById[id]!);
  return (['gear', 'work'] as const).flatMap((use) => {
    const worthy = tools.some((x) => gemUse(data, x) === use && socketsOf(state, data, x) >= 2);
    return pairs.map((pair): GemCombo => {
      const [a, b] = pair.natures;
      const record = pairRecord(use, pair);
      return {
        kind: 'gem',
        id: record,
        use,
        pair,
        known: (state.stats[record] ?? 0) > 0,
        ready: worthy && have[a]! >= (a === b ? 2 : 1) && have[b]! >= 1,
      };
    });
  });
}
