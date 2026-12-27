/**
 * 도감(M6-06): 한 번이라도 손에 넣은 물건·친구·쫓아낸 우두머리. 따로 저장하지 않고
 * 누적 기록(state.stats의 '접두어.물건ID')과 지금 가진 것에서 센다.
 */
import { giftsOf } from './happenings';
import type { GameData, ItemDef } from '../data';
import { knewPet } from './pets';
import { allStocks } from './region';
import type { GameState } from './state';

/** 물건을 손에 넣거나 다뤘다는 기록의 접두어 */
export const FOUND_PREFIXES = [
  'caught.',
  'mined.',
  'harvested.',
  'crafted.',
  'looted.',
  'gathered.',
  'bought.',
  'sold.',
  'found.',
] as const;

/** 도감에 오르는 물건(소모품과 남의 물건은 뺀다) */
export const collectibles = (data: GameData): ItemDef[] =>
  data.items.filter((i) => !i.deprecated && !i.keep && i.category !== 'supply');

export function isFound(state: GameState, itemId: string): boolean {
  return (
    FOUND_PREFIXES.some((p) => (state.stats[p + itemId] ?? 0) > 0) ||
    allStocks(state).some((s) => s.lots.some((l) => l.itemId === itemId))
  );
}

export interface Collection {
  items: { found: number; total: number };
  friends: { found: number; total: number };
  bosses: { found: number; total: number };
  /** 모두 합친 비율 0~1 */
  ratio: number;
}

export function collection(state: GameState, data: GameData): Collection {
  const items = collectibles(data);
  const pets = data.pets.pets;
  const { sites } = data.jobs.explore;
  const out = {
    items: { found: items.filter((i) => isFound(state, i.id)).length, total: items.length },
    friends: { found: pets.filter((p) => knewPet(state, p.id)).length, total: pets.length },
    bosses: {
      found: sites.filter((s) => (state.explore[s.id]?.wins ?? 0) > 0).length,
      total: sites.length,
    },
  };
  const all = Object.values(out);
  const sum = (k: 'found' | 'total') => all.reduce((n, x) => n + x[k], 0);
  return { ...out, ratio: sum('found') / Math.max(1, sum('total')) };
}

/** 어디서 얻는지(자리 이름들). 아직 못 찾은 물건의 실마리 */
export function itemSources(data: GameData, itemId: string): { emoji: string; name: string }[] {
  const { fishing, mining, dive, workshop, explore } = data.jobs;
  const category = data.itemById[itemId]?.category ?? '';
  const out: { emoji: string; name: string }[] = [];
  const add = (emoji: string, names: readonly { name: string }[]) =>
    names.forEach(({ name }) => out.push({ emoji, name }));
  // 귀한 것(M8-07a): 어느 자리에 숨는지
  const hides = data.rarity.finds.find((f) => f.item === itemId)?.sites ?? [];
  const at = (id: string, own: boolean) => own || hides.includes(id);
  add(
    fishing.emoji,
    fishing.zones.filter((z) =>
      at(
        z.id,
        z.catches.some((c) => c.item === itemId),
      ),
    ),
  );
  // 낚시하다 끌려가서 건진 것(M9-83)은 어느 자리에서나
  if (Object.values(fishing.mishap?.who ?? {}).some((w) => w.item === itemId))
    add(fishing.emoji, [fishing]);
  add(
    mining.emoji,
    mining.layers.filter((l) =>
      at(
        l.id,
        l.ores.some((o) => o.item === itemId),
      ),
    ),
  );
  add(
    dive.emoji,
    dive.sites.filter((s) =>
      at(
        s.id,
        s.bands.some((b) => [...b.items, ...b.piles].some((e) => e.item === itemId)),
      ),
    ),
  );
  // 큰 사냥의 보스가 주는 것(M8-06a)
  add(
    '👑',
    data.fields.fields
      .flatMap((f) => f.doors)
      .filter((d) => d.guard?.hunt && d.guard.loot.some((l) => l.item === itemId))
      .map((d) => data.enemyById[d.guard!.foe]!),
  );
  add(
    '🌱',
    data.farm.crops
      .filter((c) => at(c.id, c.item === itemId))
      .map((c) => ({
        name: hides.includes(c.id)
          ? data.itemById[c.item]!.name
          : data.jobs.farmcare.fields[0]!.name,
      })),
  );
  const { trees, animals, flowers } = data.grove;
  add(
    '🌳',
    [...trees, ...animals, ...flowers].filter(
      (x) => x.item === itemId || ('treasure' in x && x.treasure === itemId),
    ),
  );
  add(
    workshop.emoji,
    workshop.recipes.filter((r) => !r.deprecated && r.output.item === itemId),
  );
  add(
    explore.emoji,
    explore.sites.filter((s) =>
      at(s.id, s.rare === itemId || JSON.stringify(s.rooms).includes(`"${itemId}"`)),
    ),
  );
  add(
    '✨',
    data.happenings.kinds.filter(
      ({ play }) =>
        (play.kind === 'mushroom' && play.item === itemId) ||
        (play.kind === 'barter' && play.tiers.slice(1).some((t) => t.includes(itemId))) ||
        (giftsOf(data, play) ?? []).some((g) => g.items.some((x) => x.item === itemId)),
    ),
  );
  // 전설은 실마리로 찾아간다(M8-07f)
  add(
    '📜',
    data.legends.legends.filter((l) => l.item === itemId).map(() => data.legends.book),
  );
  add(
    '🏪',
    data.regions.filter((r) => !r.deprecated && r.specialties.includes(category)),
  );
  return out;
}
