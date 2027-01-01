/**
 * 마을 밖 필드 (M8-08, LOOP §5). 마을 문을 걸어 나가 이어진 필드를 돌아다닌다.
 *
 * 땅의 모양은 늘 같고, 날마다 처음 들어갈 때 그날의 적과 줍는 것이 정해져 상태에 적힌다(하루에 한 번씩).
 * 얻은 것은 배낭(bag)에 모였다가 마을에 돌아올 때 창고로 들어가고, 나들이 하나가 탐험 한 판으로 셈해진다.
 * 화면(world/wilds)은 어느 적과 싸워 어떻게 끝났는지, 무엇을 주웠는지만 알려 준다.
 */
import { bigGift } from './bigWeather';
import { isOwnSky, ragingFoe, prepMul, type HuntTrace } from './hunts';
import { practice } from './paths';
import { gearInUse, wearByFight, type FightKind } from './repair';
import type { DoorDef, FieldDef, GameData } from '../data';
import type { RoadRoll } from '../data/schema';
import type { RejectReason } from './events';
import { BOX } from './together';
import { togetherData } from '../data/together';
import { bossTired, foodHeal, trailRecord } from './explore';
import { mushroomTrail } from './happenings';
import { lostItemAt } from './neighbors';
import { palsFor, palUses } from './jobs/pal';
import { petsToMeet } from './pets';
import { statValue } from './progression';
import { rollFind } from './rarity';
import { deriveRng, type Rng } from './rng';
import { STAT } from './statIds';
import { usableLot } from './workshop';
import { boonSum, type AbyssRun } from './abyss';
import type { GameState, Lot } from './state';
import type { LordRecord } from './wild';
import { peakWeatherOn } from './world';

/** 그날 나온 적 하나. at = 어슬렁거리는 자리 번호, room = explore.json의 싸움터 방 */
export interface FieldFoe {
  at: number;
  room: string;
  loot: { itemId: string; qty: number }[];
  /** 귀환 주문서를 떨어뜨린다 */
  scroll?: true | undefined;
  done?: true | undefined;
}

/** 뒤의 셋은 큰 날씨가 지나간 자리(core/bigWeather) */
export type FieldNodeArt =
  'bush' | 'rock' | 'mud' | 'mushroom' | 'cache' | 'log' | 'spring' | 'persimmon';

/** 그날 나는 것 하나. at = 자리 번호 */
export interface FieldNode {
  at: number;
  art: FieldNodeArt;
  itemId: string;
  qty: number;
  /** 함께 나오는 희귀 재료 */
  rare?: string | undefined;
  done?: true | undefined;
}

export interface FieldDay {
  day: number;
  foes: FieldFoe[];
  nodes: FieldNode[];
  /** 오늘 모닥불에서 쉬었는지 / 만난 동물에게 먹이를 줬는지 */
  rested: boolean;
  fed: boolean;
  /** 짐을 지고 지나다 만난 일(core/road) */
  road?: { id: RoadRoll; done?: true | undefined } | undefined;
}

/** 나가 있는 동안의 나들이 */
export interface Outing {
  /** 지금 있는 필드 */
  at: string;
  hp: number;
  /** 허리춤에 찬 먹을 것(앞에서부터 먹는다)과 화약 수 */
  belt: string[];
  bombs: number;
  /** 처음 챙긴 것. 야영한 다음 날 이만큼 다시 챙긴다 */
  pack: { foods: string[]; bombs: number };
  /** 얻은 것과 쓴 것 */
  bag: Record<string, number>;
  used: Record<string, number>;
  met: { petId: string; friend: boolean }[];
  fights: number;
  /** 나와서 흐른 시간(분) */
  minutes: number;
  /** 이긴 우두머리의 산길(first = 처음 이김) */
  won: { site: string; first: boolean } | null;
  rare: boolean;
  /** 지고 가는 장삿짐(core/road). 닿은 마을의 창고에 푼다 */
  load: Lot[];
  /** 노가다 자리에서 얻은 것. 마을에 닿거나 쓰러져 실려 오면 창고에 푼다 */
  haul: Lot[];
  /** 싸우며 닳은 장비(M8-09a): 도구 ID → 닳은 만큼. 마을에 닿을 때 셈한다 */
  wear: Record<string, number>;
  /** 끝없는 굴에 내려가 있으면 그 층(core/abyss). at은 구멍이 있는 필드 그대로다 */
  abyss: AbyssRun | null;
}

/** 쓰러진 자리에 남은 보따리(M9-76d, WILD 1.8). 되찾을 때까지 없어지지 않고 상하지도 않는다 */
export interface Bundle {
  no: number;
  field: string;
  at: [number, number];
  day: number;
  /** 그 나들이에서 얻은 것과, 노가다 자리에서 얻은 것 */
  bag: Record<string, number>;
  haul: Lot[];
}

export interface FieldsState {
  out: Outing | null;
  /** 가 본 필드 → 마지막으로 정해진 날의 모습 */
  days: Record<string, FieldDay>;
  /** 불이 켜진(앞까지 가 본) 문 → 마지막으로 이긴 날(0 = 아직) */
  doors: Record<string, number>;
  /** 큰 사냥의 문 → 찾은 흔적과 못 찾은 판 수(core/hunts) */
  traces: Record<string, HuntTrace>;
  /** 큰 사냥의 문 → 성난 것을 이긴 횟수(M9-20c) */
  furies: Record<string, number>;
  /** 다리를 고쳐 둔 필드. 짐을 지고 건너는 시간이 줄어든다 */
  bridges: string[];
  /** 가까이서 본 숨은 곳 → 마지막으로 꺼낸 날(0 = 보기만 함). core/secrets */
  secrets: Record<string, number>;
  /** 끝없는 굴에서 비워 본 가장 깊은 층 */
  abyss: number;
  /** 필드 → 그 숲의 주인과 나 사이(core/wild) */
  wild: Record<string, LordRecord>;
  bundles: Bundle[];
}

export const NEW_FIELDS: FieldsState = {
  out: null,
  days: {},
  doors: {},
  traces: {},
  furies: {},
  bridges: [],
  secrets: {},
  abyss: 0,
  wild: {},
  bundles: [],
};

/** 이 마을에서 걸어 나갈 수 있는 필드 */
export const gatesOf = (data: GameData, regionId: string): FieldDef[] =>
  data.fields.fields.filter((f) => f.exits.some((e) => e.to === regionId));

/**
 * 이 필드가 놓인 길(M8-08b): 마을에서 옆 마을까지 걷는 차례. 샛길로 빠진 곳은 갈라지는 곳 바로 뒤에 온다.
 * 옆 마을로 이어지지 않는 길이면 가장 먼 곳까지다.
 */
export function roadOf(
  data: GameData,
  fieldId: string,
  startRegion: string = data.game.start.regionId,
): { id: string; side: boolean }[] {
  const next = (id: string) =>
    data.fieldById[id]?.exits.map((e) => e.to) ?? gatesOf(data, id).map((f) => f.id);
  // 이 필드와 필드로만 이어진 덩어리
  const block = new Set([fieldId]);
  for (const id of block) for (const to of next(id)) if (data.fieldById[to]) block.add(to);
  const ends = data.regions.map((r) => r.id).filter((r) => next(r).some((f) => block.has(f)));
  const from = ends.includes(startRegion) ? startRegion : ends[0]!;
  const back = new Map<string, string | null>([[from, null]]);
  for (const id of back.keys())
    for (const to of next(id))
      if (!back.has(to) && (block.has(to) || (id !== from && ends.includes(to)))) back.set(to, id);
  const goal = ends.find((r) => r !== from) ?? [...back.keys()].at(-1)!;
  const main: string[] = [];
  for (let id: string | null = goal; id; id = back.get(id) ?? null) main.unshift(id);
  // 두 길목이 다 닿는 샛길(달 우물)은 먼저 닿는 곳에 한 번만 적는다
  const told = new Set(main);
  return main.flatMap((id) => [
    { id, side: false },
    ...(block.has(id)
      ? next(id).flatMap((to) =>
          block.has(to) && !told.has(to) && told.add(to) ? [{ id: to, side: true }] : [],
        )
      : []),
  ]);
}

/** 지금 걸어 다니는 곳: 필드에 나가 있으면 필드 ID, 아니면 마을 지역 ID */
export const whereAt = (state: GameState): string => state.fields.out?.at ?? state.player.regionId;

export const fieldNow = (state: GameState, data: GameData): FieldDef | null =>
  data.fieldById[state.fields.out?.at ?? ''] ?? null;

export const maxHpOf = (state: GameState, data: GameData): number =>
  Math.round(statValue(state, data, STAT.combatHp) * (1 + boonSum(state, data, 'hp')));

/** 허리춤에서 꺼내 먹은 것이 낫게 하는 체력. 달래의 도시락은 늘 절반(M9-76) */
export const healOf = (state: GameState, data: GameData, itemId: string): number =>
  itemId === BOX
    ? maxHpOf(state, data) * togetherData.box
    : foodHeal(data, itemId) * foodMulOf(state, data);

/** 먹은 것이 낫게 하는 양의 배율 */
export const foodMulOf = (state: GameState, data: GameData): number =>
  statValue(state, data, STAT.combatFoodMul) * (1 + boonSum(state, data, 'food'));

/** 이 문이 오늘 열려 있는지. 아니면 다시 열리는 날 */
export function doorOpensOn(state: GameState, data: GameData, door: DoorDef): number | null {
  const won = state.fields.doors[door.id] ?? 0;
  // 불새가 오늘 다시 불러냈다(M9-05)
  if (state.pets.favor.day === state.clock.day && state.pets.favor.door === door.id) return null;
  // 성난 용은 문이 쉬는 날에도 나온다(M8-06e). 이긴 그날은 끝이다
  if (won < state.clock.day && ragingFoe(state, data, door)) return null;
  const next = won > 0 ? won + door.again : 0;
  return next > state.clock.day ? next : null;
}

// ── 챙기기 ─────────────────────────────────────────────────

const stockOf = (state: GameState, data: GameData, itemId: string) =>
  state.inventory.reduce((n, l) => n + (l.itemId === itemId && usableLot(data, l) ? l.qty : 0), 0);

/** 챙기고 싶은 것 가운데 창고에 있는 만큼 */
export function packable(
  state: GameState,
  data: GameData,
  want: { foods: readonly string[]; bombs: number },
): { foods: string[]; bombs: number } {
  const { foods, params } = data.jobs.explore;
  const left = new Map<string, number>();
  const belt = want.foods
    .filter((id) => {
      if (!foods.some((f) => f.item === id)) return false;
      const n = left.get(id) ?? stockOf(state, data, id);
      left.set(id, n - 1);
      return n > 0;
    })
    .slice(0, params.packFood);
  const bombs = Math.min(
    Math.max(0, Math.floor(want.bombs) || 0),
    params.packBombs,
    stockOf(state, data, params.bombItem),
  );
  return { foods: belt, bombs };
}

export const scrollsLeft = (state: GameState, data: GameData): number =>
  stockOf(state, data, data.fields.params.scroll);

/** 높은 산의 오늘 하늘. 마을과 같은 하늘인 곳은 null */
export const fieldSky = (state: GameState, data: GameData, field: FieldDef) =>
  field.high ? peakWeatherOn(data, state.meta, state.clock.day) : null;

/** 눈보라 치는 날이면 적이 세지고 전리품이 느는 정도, 아니면 null */
export function blizzardAt(state: GameState, data: GameData, field: FieldDef) {
  const { blizzard } = data.fields.params;
  return fieldSky(state, data, field)?.id === blizzard.weather ? blizzard : null;
}

// ── 그날의 필드 ────────────────────────────────────────────

const pickWeighted = (rooms: Record<string, number>, rng: Rng): string => {
  const list = Object.entries(rooms);
  return list[rng.weightedIndex(list.map(([, w]) => w))]![0];
};

/** 오늘 모습이 정해져 있으면 그것, 아니면 null */
export const fieldToday = (state: GameState, fieldId: string): FieldDay | null => {
  const today = state.fields.days[fieldId];
  return today?.day === state.clock.day ? today : null;
};

/** 필드에 들어섰을 때: 오늘 모습이 없으면 정한다(초안을 바꾼다). before = 바꾸기 전 상태 */
export function openField(draft: GameState, before: GameState, data: GameData, field: FieldDef) {
  const { day } = draft.clock;
  const site = data.trailById[field.site]!;
  const config = data.jobs.explore.params;
  const key = [before.meta.seed, 'field', day, 0] as const;
  let today = fieldToday(draft, field.id);
  if (!today) {
    const rng = deriveRng(...key, field.id);
    const draw = (from: number[]) => from.splice(rng.int(0, from.length - 1), 1)[0]!;
    const spots = field.foes.spots.map((_, i) => i);
    const lootMul = blizzardAt(draft, data, field)?.loot ?? 1;
    const foes = Array.from({ length: rng.int(...field.foes.count) }, (): FieldFoe => {
      const id = pickWeighted(field.foes.rooms, rng);
      const room = site.rooms.find((r) => r.id === id)!;
      const loot = (room.kind === 'fight' ? rollLoot(room.loot, rng) : []).map((l) => ({
        ...l,
        qty: l.qty * lootMul,
      }));
      const scroll = rng.chance(data.fields.params.scrollChance);
      return { at: draw(spots), room: id, loot, ...(scroll && { scroll }) };
    });
    const free = field.nodes.spots.map((_, i) => i);
    const nodes: FieldNode[] = Array.from({ length: rng.int(...field.nodes.count) }, () => {
      const id = pickWeighted(field.nodes.rooms, rng);
      const room = site.rooms.find((r) => r.id === id)!;
      if (room.kind !== 'gather') throw new Error(`줍는 곳이 아닙니다: ${room.id}`);
      const loot = room.loot[rng.weightedIndex(room.loot.map((l) => l.weight))]!;
      return { at: draw(free), art: room.art, itemId: loot.item, qty: rng.int(...loot.qty) };
    });
    const find = rollFind(before, data, data.jobs.explore.id, field.site, {
      key: [day, data.fields.fields.indexOf(field)],
      share: data.fields.params.findShare,
    });
    if (find) {
      const node = nodes[rng.int(0, nodes.length - 1)]!;
      node.itemId = find.itemId;
      node.qty = 1;
    }
    // 그날그날의 덤은 남는 자리에 놓는다
    const more = (node: Omit<FieldNode, 'at'>) =>
      free.length > 0 && nodes.push({ at: draw(free), ...node });
    const mushrooms = mushroomTrail(before, data, field.site);
    if (mushrooms && field.meets.forks.includes(mushrooms.fork))
      for (let i = rng.int(...mushrooms.nodes); i > 0; i--)
        more({ art: 'mushroom', itemId: mushrooms.item, qty: 1 });
    if (field.deep) {
      if (statValue(before, data, STAT.exploreSecret) > 0) {
        // 살피가 숨겨 둔 자리(M8-01): 이 산길에서 나는 것이 배로 나온다
        const { secret } = config;
        const table = site.rooms.flatMap((r) => (r.kind === 'gather' ? r.loot : []));
        const rare = rng.chance(secret.rareChance) ? site.rare : undefined;
        for (let i = rng.int(...secret.nodes); i > 0; i--) {
          const loot = table[rng.weightedIndex(table.map((l) => l.weight))]!;
          more({
            art: 'cache',
            itemId: loot.item,
            qty: rng.int(...loot.qty) * secret.qtyMul,
            ...(i === 1 && rare && { rare }),
          });
        }
      }
      // 희귀 재료: 안쪽 어딘가에 섞여 있다. 없던 날이 이어지면 꼭 나온다
      const record = trailRecord(draft, field.site);
      if (record.dry + 1 >= config.rareBy || rng.chance(config.rareChance)) {
        const plain = nodes.filter((n) => !n.rare && n.art !== 'mushroom');
        plain[rng.int(0, plain.length - 1)]!.rare = site.rare;
      } else draft.explore[field.site] = { ...record, dry: record.dry + 1 };
    }
    const { tip } = before.pets;
    const sure = tip?.day === day && tip.field === field.id;
    meetOdd(data, field, foes, deriveRng(...key, `${field.id}/odd`), sure, hasScent(before, data));
    // 앞에서 정한 것이 달라지지 않게 맨 뒤에 더한다
    const gift = bigGift(before, data, field.id);
    if (gift) more({ art: gift.art, itemId: gift.item, qty: gift.qty });
    today = { day, foes, nodes, rested: false, fed: false };
    draft.fields.days[field.id] = today;
  }
  // 이웃이 산에서 잃은 물건은 부탁을 들은 뒤라야 보인다
  const lost = field.deep ? lostItemAt(before, data, field.site) : null;
  if (lost && !today.nodes.some((n) => n.itemId === lost) && !draft.fields.out?.bag[lost]) {
    const taken = new Set(today.nodes.filter((n) => !n.done).map((n) => n.at));
    const free = field.nodes.spots.map((_, i) => i).filter((i) => !taken.has(i));
    if (free.length > 0) {
      const at = free[deriveRng(...key, `${field.id}/lost`).int(0, free.length - 1)]!;
      draft.fields.days[field.id]!.nodes.push({ at, art: 'cache', itemId: lost, qty: 1 });
    }
  }
}

/** 특이한 적의 냄새를 맡는 펫과 함께인지(흰 범 새끼, M8-06c) */
export const hasScent = (state: GameState, data: GameData): boolean =>
  palUses({ pals: palsFor(state, data, data.jobs.explore.id) }, 'scent') > 0;

/** 특이한 적: 가끔 오늘의 적 하나가 빛깔이 다른 것으로 바뀐다. sure = 순찰하던 펫이 보아 둔 자리 */
function meetOdd(
  data: GameData,
  field: FieldDef,
  foes: FieldFoe[],
  rng: Rng,
  sure: boolean,
  scent: boolean,
) {
  const chance = data.fields.params.odd[scent ? 'scent' : 'chance'];
  const site = data.trailById[field.site]!;
  const odd = site.rooms.flatMap((r) =>
    r.kind === 'fight' && r.odd && r.odd in field.foes.rooms ? [r] : [],
  );
  if (odd.length === 0 || (!rng.chance(chance) && !sure)) return;
  const room = odd[rng.int(0, odd.length - 1)]!;
  foes[0] = { ...foes[0]!, room: room.id, loot: rollLoot(room.loot, rng) };
}

const rollLoot = (
  loot: readonly { item: string; qty: [number, number]; chance?: number | undefined }[],
  rng: Rng,
) =>
  loot
    .filter((l) => l.chance === undefined || rng.chance(l.chance))
    .map((l) => ({ itemId: l.item, qty: rng.int(...l.qty) }))
    .filter((l) => l.qty > 0);

/** 이 문을 지키는 적. 문에 따로 적혀 있지 않으면 그 산길의 우두머리다 */
export const doorFoeId = (data: GameData, field: FieldDef, door: DoorDef): string =>
  door.guard?.foe ?? data.trailById[field.site]!.boss.foe;

/** 이 문의 적을 이겨 본 적이 있는지 */
export const doorBeaten = (state: GameState, field: FieldDef, door: DoorDef): boolean =>
  door.guard ? (state.fields.doors[door.id] ?? 0) > 0 : trailRecord(state, field.site).wins > 0;

/** 문 안의 적: 체력·피해 배율과 이겼을 때 얻는 것 */
export function doorBoss(state: GameState, data: GameData, field: FieldDef, door: DoorDef) {
  const site = data.trailById[field.site]!;
  const { boss } = site;
  const rng = deriveRng(state.meta.seed, 'field', state.clock.day, 0, door.id);
  if (door.guard) {
    const { foe, hp, damage, loot } = door.guard;
    const prep = prepMul(state, data, door);
    const more = isOwnSky(state, data, door) && door.guard.hunt?.sky?.more;
    return {
      foeId: ragingFoe(state, data, door) ?? foe,
      hp: hp * prep.hp,
      damage: damage * prep.damage,
      loot: rollLoot(loot, rng).map((l) => (l.itemId === more ? { ...l, qty: l.qty + 1 } : l)),
    };
  }
  const fresh = 1 - bossTired(state, data, site.id);
  return {
    foeId: boss.foe,
    hp: boss.hp * fresh,
    damage: boss.damage * fresh,
    loot: [...rollLoot(boss.loot, rng), { itemId: site.rare, qty: 1 }],
  };
}

/** 이 필드에서 오늘 만날 수 있는 동물(먹이를 준 날은 없다) */
export function petHere(state: GameState, data: GameData, field: FieldDef) {
  if (fieldToday(state, field.id)?.fed) return null;
  return petsToMeet(state, data, field.site, field.meets.forks)[0] ?? null;
}

// ── 싸움의 결과 ────────────────────────────────────────────

export interface FightResult {
  outcome: 'won' | 'lost';
  hp: number;
  /** 먹은 것(가방 앞에서부터 센 개수)과 던진 화약 수 */
  ate: number;
  bombs: number;
  /** 맞은 수. 이어 달리기의 기록이 된다(M8-11b) */
  hits?: number;
  /** 무리 싸움(M9-101): 한 번에 가장 많이 날린 수 */
  chain?: number;
  /** 금딱지 굴에서 잡은 수(0~8), 무너지는 방에서 일부러 떨어졌나 */
  gold?: number;
  fell?: boolean;
  /** 싸운 펫의 남은 체력(0~1)과, 한 번이라도 나갔는지(M9-73) */
  mates?: readonly { no: number; hp: number; out: boolean }[];
}

/** 싸움의 결과가 말이 되는지 보고 체력·먹은 것을 적는다(초안을 바꾼다). 아니면 까닭 */
export function applyFight(
  draft: GameState,
  data: GameData,
  result: FightResult,
  eat: (itemId: string, qty: number) => boolean,
  kind: FightKind,
): RejectReason | null {
  const out = draft.fields.out!;
  const { outcome, hp, ate, bombs } = result;
  const count = (n: number, max: number) => Number.isInteger(n) && n >= 0 && n <= max;
  if (outcome !== 'won' && outcome !== 'lost') return 'invalid-result';
  if (!count(ate, out.belt.length) || !count(bombs, out.bombs)) return 'invalid-result';
  if (
    !count(result.hits ?? 0, 9999) ||
    !count(result.chain ?? 0, 9999) ||
    !count(result.gold ?? 0, 8)
  )
    return 'invalid-result';
  if (!Number.isFinite(hp) || hp < 0 || hp > maxHpOf(draft, data)) return 'invalid-result';
  if ((outcome === 'lost') !== hp <= 0) return 'invalid-result';
  for (const m of result.mates ?? [])
    if (!Number.isFinite(m.hp) || m.hp < 0 || m.hp > 1 || !fights(draft, data, m.no))
      return 'invalid-result';
  const eaten = out.belt.splice(0, ate);
  for (const id of eaten) if (!eat(id, 1)) return 'invalid-result';
  if (bombs > 0 && !eat(data.jobs.explore.params.bombItem, bombs)) return 'invalid-result';
  out.bombs -= bombs;
  // 먹고 나은 만큼은 더 맞은 것이다
  const healed = eaten.reduce((n, id) => n + healOf(draft, data, id), 0);
  const hurt = (out.hp + healed - hp) / maxHpOf(draft, data);
  // 무기는 손에 든 그대로다. 이겨야 손에 익는다
  const style = gearInUse(draft, data, data.jobs.explore.toolSlot)?.style;
  // 무리는 숲의 적 셋을 이긴 것과 같다
  for (let i = result.chain === undefined ? 1 : 3; style && outcome === 'won' && i > 0; i--)
    practice(draft, data, style, kind);
  if (result.chain) draft.stats[CHAIN_STAT] = Math.max(draft.stats[CHAIN_STAT] ?? 0, result.chain);
  wearByFight(draft, data, { kind, lost: outcome === 'lost', hurt });
  out.hp = Math.ceil(hp);
  for (const { no, hp: left } of result.mates ?? [])
    draft.pets.owned.find((p) => p.no === no)!.hp = left > 0 ? Math.max(0.01, roundHp(left)) : 0;
  if (result.mates?.some((m) => m.out)) draft.stats[PACK_STAT] = (draft.stats[PACK_STAT] ?? 0) + 1;
  return null;
}
const roundHp = (n: number) => Math.round(n * 100) / 100;
/** 굴의 무리를 한 번에 가장 많이 날린 수 */
export const CHAIN_STAT = 'abyss.chain';
/** 펫을 내보내 싸운 횟수. 처음 몇 번은 어떻게 하는지 알려 준다 */
export const PACK_STAT = 'pack.fights';
/** 이 펫이 싸움터에 있을 수 있나: 데리고 다니거나 하늘에서 따라온다 */
const fights = (state: GameState, data: GameData, no: number): boolean => {
  const own = state.pets.owned.find((p) => p.no === no);
  return !!own && (state.pets.with.includes(no) || !!data.petById[own.kind]!.soar);
};

/** 배낭에 넣는다(초안을 바꾼다) */
export function intoBag(
  draft: GameState,
  data: GameData,
  items: readonly { itemId: string; qty: number }[],
): void {
  const out = draft.fields.out!;
  for (const { itemId, qty } of items) {
    out.bag[itemId] = (out.bag[itemId] ?? 0) + qty;
    const field = fieldNow(draft, data)!;
    if (itemId === data.trailById[field.site]!.rare) {
      out.rare = true;
      draft.explore[field.site] = { ...trailRecord(draft, field.site), dry: 0 };
    }
  }
}
