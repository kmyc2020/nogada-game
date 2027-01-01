/**
 * 장삿길 (M8-08b ②, FUN §5.4). 짐을 지고 숲길을 걸으면 옆 마을 창고에 풀 수 있고, 길에서 일이 생긴다.
 *
 * 짐은 떠날 때 창고에서 빠져 나들이(`fields.out.load`)에 실리고, 마을에 닿을 때 그 마을 창고로 들어간다.
 * 쓰러지거나 주문서로 돌아오면 짐도 떠나온 마을로 돌아온다. 짐을 다 잃는 일은 없다.
 */
import { soarOf } from './pets';
import { BOX } from './together';
import type { DoorDef, GameData, RoadEventId } from '../data';
import { seasonOf } from './calendar';
import type { RejectReason } from './events';
import { doorOpensOn, fieldNow, gatesOf, intoBag, roadOf, type FieldDay } from './field';
import { trailCut } from './hunts';
import { addToInventory, removeFromInventory } from './inventory';
import { freshnessMultiplier, qualityMultiplier } from './market';
import { isUnlocked, statValue } from './progression';
import { cargoCapacity, cargoVolume, isItemKnown, seePrices } from './region';
import { deriveRng } from './rng';
import { heldAt, ransomOf } from './trade';
import { STAT } from './statIds';
import { palsFor, palUses } from './jobs/pal';
import type { GameState, Lot } from './state';
import { minutesLeftOf, spend } from './time';

/** 짐 없이 다음 숲까지 드는 시간(분): 걸으면 30분, 흰 범 새끼를 타면 20분(M8-06c), 천마를 타면 없다(M8-06d) */
function bareMin(state: GameState, data: GameData): number {
  const pals = palsFor(state, data, data.jobs.explore.id);
  const { params } = data.fields;
  // 새끼 용의 하늘길(M8-06e)
  if (soarOf(state, data)) return 0;
  if (palUses({ pals }, 'fly') > 0) return 0;
  return palUses({ pals }, 'ride') > 0 ? params.rideMin : params.crossMin;
}

/** 숲에서 날이 저물었는지: 옆으로 건너갈 시간도 없다. 천마는 건너는 데 0분이라 남은 시간이 없을 때다 */
export const isDusk = (state: GameState, data: GameData): boolean =>
  minutesLeftOf(state, data) < Math.max(1, crossMinOf(state, data, null));

/** 그 필드로(또는 마을로) 한 칸 넘어가는 데 드는 시간(분) */
export function crossMinOf(
  state: GameState,
  data: GameData,
  to: string | null,
  loaded: boolean = (state.fields.out?.load.length ?? 0) > 0,
): number {
  const { params, road } = data.fields;
  if (!loaded) return bareMin(state, data);
  const site = data.fieldById[to ?? state.fields.out?.at ?? '']?.site;
  const hours =
    Math.floor(statValue(state, data, STAT.travelHoursCut)) + trailCut(state, data, site);
  const cut = hours * road.cutMin;
  const bridge = to !== null && state.fields.bridges.includes(to) ? road.bridge.cutMin : 0;
  // 소굴의 두목을 이긴 뒤로는 숨어 다니지 않아도 된다(M9-20c)
  const calm = (state.fields.doors[road.bandits.door] ?? 0) > 0 ? road.bandits.cutMin : 0;
  return Math.max(params.crossMin, road.loadMin - cut - bridge - calm);
}

/** 이정표 돌이 데려다주는 문: 한 번 그 앞까지 가 본 곳(M8-08d) */
export const waystones = (state: GameState, data: GameData) =>
  data.fields.fields.flatMap((field) =>
    field.doors.filter((d) => d.id in state.fields.doors).map((door) => ({ field, door })),
  );

/** 이정표 돌에 내는 값. 새끼 용이 있으면 하늘길이라 없다(M8-06e) */
export const warpFee = (state: GameState, data: GameData, door: DoorDef): number =>
  soarOf(state, data) ? 0 : door.fee;

/** 짐을 지고 걸어갈 길: 지금 마을에서 to까지 차례로 지나는 필드. 이어지지 않거나 잠긴 곳이 있으면 null */
export function roadTo(
  state: GameState,
  data: GameData,
  to: string,
): { fields: string[]; minutes: number } | null {
  const from = state.player.regionId;
  for (const gate of gatesOf(data, from)) {
    const spots = roadOf(data, gate.id, from).filter((s) => !s.side);
    if (spots.at(-1)?.id !== to || spots[0]?.id !== from) continue;
    const fields = spots.slice(1, -1).map((s) => s.id);
    if (fields.some((id) => !isUnlocked(state, data, data.fieldById[id]!.unlock))) return null;
    const minutes = [...fields, to].reduce((n, id) => n + crossMinOf(state, data, id, true), 0);
    return { fields, minutes };
  }
  return null;
}

/** 도적이 길에 나와 있는지: 두목이 쉬는 동안은 조용하다(M9-20c) */
export function banditsOut(state: GameState, data: GameData): boolean {
  const id = data.fields.road.bandits.door;
  const door = data.fields.fields.flatMap((f) => f.doors).find((d) => d.id === id)!;
  return doorOpensOn(state, data, door) === null;
}

/** 짐을 진 채 들어선 필드에 오늘의 일을 놓는다(초안을 바꾼다). 하루에 필드마다 한 번 정해진다 */
export function openRoad(draft: GameState, data: GameData): void {
  const field = fieldNow(draft, data)!;
  const today = draft.fields.days[field.id]!;
  // 붙들린 짐 행렬을 만나는 날에는 다른 일이 겹치지 않는다
  if (heldAt(draft, field.id)) return;
  if (!field.road || today.road || draft.fields.out!.load.length === 0) return;
  const { day } = draft.clock;
  const rng = deriveRng(draft.meta.seed, 'road', day, 0, field.id);
  if (!rng.chance(data.fields.road.chance)) return;
  const winter = seasonOf(data, day).id === 'season.winter';
  // 같은 날 같은 일을 두 번 만나지 않는다
  const seen = Object.values(draft.fields.days).flatMap((d) =>
    d.day === day && d.road ? [d.road.id] : [],
  );
  const pool = field.road.events.filter(
    (id) =>
      !seen.includes(id) &&
      !(id === 'bridge' && draft.fields.bridges.includes(field.id)) &&
      !(id === 'rain' && winter) &&
      !(id === 'bandits' && !banditsOut(draft, data)),
  );
  if (pool.length > 0) today.road = { id: rng.pick(pool)! };
}

/** 아직 끝내지 않은 오늘의 일. 짐이 없는 사람에게는 말을 걸지 않는다(붙들린 짐 행렬은 다르다) */
export function roadNow(state: GameState, data: GameData): RoadEventId | null {
  const here = state.fields.out && !state.fields.out.abyss && fieldNow(state, data);
  if (here && heldAt(state, here.id)) return 'caravan';
  const field = state.fields.out?.load.length ? fieldNow(state, data) : null;
  const road: FieldDay['road'] = field ? state.fields.days[field.id]?.road : undefined;
  return road && !road.done ? road.id : null;
}

/** 풀지 않으면 앞으로도 뒤로도 못 가는 일 */
export const roadBlocks = (id: RoadEventId | null) =>
  id === 'bridge' || id === 'raccoons' || id === 'bandits';

interface Qty {
  itemId: string;
  qty: number;
}
export interface RoadChoice {
  id: string;
  /** 못 고르는 까닭 */
  block: RejectReason | null;
  minutes: number;
  /** 내주는 것과 받는 것(화면이 미리 보여 준다) */
  gives: Qty[];
  gets: Qty[];
  /** 내는 돈 */
  money?: number;
}

/** 마주친 장수가 바꾸자는 것: 내 짐 가운데 값나가는 한 묶음과 장수의 물건 */
export function traderOffer(
  state: GameState,
  data: GameData,
): { give: Qty; get: Qty; lot: Lot } | null {
  const { out } = state.fields;
  const field = fieldNow(state, data);
  if (!out || !field) return null;
  const { trader } = data.fields.road;
  const rng = deriveRng(state.meta.seed, 'trader', state.clock.day, 0, field.id);
  const price = (id: string) => data.itemById[id]!.basePrice;
  // 묵었거나 품질이 다르면 그만큼 쳐서 본다. 새것이 아니면 새것 값을 받지 못한다
  const each = (l: Lot) =>
    price(l.itemId) *
    freshnessMultiplier(data, l.itemId, l.age) *
    qualityMultiplier(data, l.quality);
  const mine = new Set(out.load.map((l) => l.itemId));
  const lot = [...out.load].sort((a, b) => each(b) * b.qty - each(a) * a.qty)[0];
  if (!lot) return null;
  const { itemId } = lot;
  const qty = Math.max(1, Math.floor(lot.qty * trader.share));
  const worth = qty * each(lot);
  const value = worth * trader.bonus;
  const volume = qty * (data.itemById[itemId]!.volume ?? 1);
  const pool = data.items.flatMap((i) => {
    if (i.deprecated || i.keep || !trader.categories.includes(i.category)) return [];
    if (mine.has(i.id) || !isItemKnown(state, data, i.id)) return [];
    const n = Math.floor(value / i.basePrice);
    // 자투리 때문에 손해가 되는 물건은 내밀지 않는다
    const fair = n * i.basePrice >= worth;
    return n > 0 && fair && n * (i.volume ?? 1) <= volume * trader.bulk
      ? [{ itemId: i.id, qty: n }]
      : [];
  });
  return pool.length > 0 ? { give: { itemId, qty }, get: rng.pick(pool)!, lot } : null;
}

/** 다리를 고칠 목재: 짐에 실린 것 가운데 값싼 것부터. 모자라면 null */
function timber(state: GameState, data: GameData): Qty[] | null {
  let need = data.fields.road.bridge.wood;
  const gives: Qty[] = [];
  const lots = state.fields
    .out!.load.filter((l) => data.itemById[l.itemId]?.category === 'wood')
    .sort((a, b) => data.itemById[a.itemId]!.basePrice - data.itemById[b.itemId]!.basePrice);
  for (const l of lots) {
    const qty = Math.min(need, l.qty);
    if (qty > 0) gives.push({ itemId: l.itemId, qty });
    need -= qty;
  }
  return need > 0 ? null : gives;
}

/** 지금 만난 일에서 고를 수 있는 것들. 만난 일이 없으면 빈 목록 */
export function roadChoices(state: GameState, data: GameData): RoadChoice[] {
  const id = roadNow(state, data);
  const field = fieldNow(state, data);
  if (!id || !field) return [];
  const { road, params } = data.fields;
  const out = state.fields.out!;
  const left = minutesLeftOf(state, data);
  const choice = (name: string, more: Partial<Omit<RoadChoice, 'id'>> = {}): RoadChoice => {
    const minutes = more.minutes ?? 0;
    const block = more.block ?? (left < minutes ? ('not-enough-time' as const) : null);
    return { id: name, minutes, gives: [], gets: [], ...more, block };
  };
  /** 짐에서 가장 싼 것을 이 몫만큼 */
  const cheapest = (share: number): Qty[] => {
    const units = out.load.reduce((n, l) => n + l.qty, 0);
    const cheap = [...out.load].sort(
      (a, b) => data.itemById[a.itemId]!.basePrice - data.itemById[b.itemId]!.basePrice,
    )[0];
    const qty = cheap && Math.min(cheap.qty, Math.max(1, Math.round(units * share)));
    return cheap && qty ? [{ itemId: cheap.itemId, qty }] : [];
  };
  const roll = (key: string) =>
    deriveRng(state.meta.seed, `road.${key}`, state.clock.day, 0, field.id);
  switch (id) {
    case 'bridge': {
      const wood = timber(state, data);
      return [
        choice('fix', { block: wood ? null : 'not-enough-items', gives: wood ?? [] }),
        choice('blast', {
          block: out.bombs > 0 ? null : 'not-enough-items',
          gives: [{ itemId: data.jobs.explore.params.bombItem, qty: 1 }],
        }),
        choice('round', { minutes: road.bridge.roundMin }),
      ];
    }
    case 'raccoons': {
      // 도시락은 너구리에게 주지 않는다
      const food = out.belt.find((id) => id !== BOX);
      return [
        choice('fight', { minutes: params.fightMin }),
        choice('feed', {
          block: food ? null : 'not-enough-items',
          gives: food ? [{ itemId: food, qty: 1 }] : [],
        }),
        choice('pet', {
          block: state.pets.with.length > 0 ? null : 'unknown-pet',
          minutes: road.raccoons.petMin,
        }),
        choice('drop', { gives: cheapest(road.raccoons.lose) }),
      ];
    }
    case 'bandits':
      return [
        choice('fight', { minutes: params.fightMin }),
        choice('drop', { gives: cheapest(road.bandits.lose) }),
        choice('round', { minutes: road.bandits.roundMin }),
      ];
    case 'caravan': {
      const money = ransomOf(data, heldAt(state, field.id)!.run);
      return [
        choice('fight', { minutes: params.fightMin }),
        choice('pay', { money, block: state.player.money < money ? 'not-enough-money' : null }),
        choice('pass'),
      ];
    }
    case 'trader': {
      const offer = traderOffer(state, data);
      return [
        choice('swap', {
          block: offer ? null : 'nothing-here',
          gives: offer ? [offer.give] : [],
          gets: offer ? [offer.get] : [],
        }),
        choice('pass'),
      ];
    }
    case 'rain':
      return [choice('wait', { minutes: road.rain.waitMin }), choice('hurry')];
    case 'child':
      return [
        choice('take', {
          minutes: road.child.minutes,
          gets: road.child.gifts.map((g) => ({ itemId: g.item, qty: g.qty })),
        }),
        choice('point'),
      ];
    case 'path': {
      const { rooms } = data.trailById[field.site]!;
      const table = rooms.flatMap((r) => (r.kind === 'gather' ? r.loot : []));
      const rng = roll('path');
      const gets: Qty[] = [];
      for (let i = 0; i < road.path.finds; i++) {
        const loot = table[rng.weightedIndex(table.map((l) => l.weight))]!;
        const same = gets.find((g) => g.itemId === loot.item);
        const qty = rng.int(...loot.qty);
        if (same) same.qty += qty;
        else gets.push({ itemId: loot.item, qty });
      }
      return [choice('look', { minutes: road.path.minutes, gets }), choice('pass')];
    }
  }
}

/** 짐을 노리는 너구리 떼의 우두머리나 도적과, 이겼을 때 얻는 것 */
export function roadFoe(state: GameState, data: GameData) {
  const field = fieldNow(state, data);
  const id = roadNow(state, data);
  if (!field || (id !== 'raccoons' && id !== 'bandits' && id !== 'caravan')) return null;
  const { foe, hp, damage, loot } = data.fields.road[id === 'raccoons' ? id : 'bandits'];
  const rng = deriveRng(state.meta.seed, 'road.foe', state.clock.day, 0, field.id);
  const items = loot
    .map((l) => ({ itemId: l.item, qty: rng.int(...l.qty) }))
    .filter((l) => l.qty > 0);
  return { foeId: foe, hp, damage, loot: items };
}

/** 짐에서 덜어 낸다(초안을 바꾼다). 오래된 것부터 */
function unload(draft: GameState, { itemId, qty }: Qty): boolean {
  return removeFromInventory(draft.fields.out!.load, itemId, qty);
}

/**
 * 고른 대로 한다(초안을 바꾼다). 시간·싸움·먹을 것과 화약은 부르는 쪽(reducer)이 맡는다.
 * 거부할 까닭은 `roadChoices`가 이미 본 뒤다.
 */
export function takeRoad(draft: GameState, data: GameData, picked: RoadChoice): void {
  const field = fieldNow(draft, data)!;
  const out = draft.fields.out!;
  const caravan = heldAt(draft, field.id);
  if (caravan) {
    if (picked.id === 'pass') return;
    if (picked.money) spend(draft, picked.money);
    caravan.run.held = null;
    caravan.run.saved = true;
    draft.stats['road.caravan'] = (draft.stats['road.caravan'] ?? 0) + 1;
    return;
  }
  const { id } = draft.fields.days[field.id]!.road!;
  const { road } = data.fields;
  if (picked.id === 'fix' || picked.id === 'drop') for (const g of picked.gives) unload(draft, g);
  if (picked.id === 'fix') draft.fields.bridges.push(field.id);
  if (picked.id === 'swap') {
    const { give, get, lot } = traderOffer(draft, data)!;
    const { age, quality } = lot;
    removeFromInventory(
      out.load,
      give.itemId,
      give.qty,
      (l) => l.age === age && l.quality === quality,
    );
    addToInventory(out.load, get.itemId, get.qty);
  }
  if (picked.id === 'look' || picked.id === 'take') intoBag(draft, data, picked.gets);
  if (picked.id === 'hurry') {
    // 비를 맞으면 상하는 물건이 그만큼 묵는다
    const wet = out.load.splice(0);
    for (const l of wet) {
      const perishes = data.itemById[l.itemId]?.perish !== undefined;
      addToInventory(out.load, l.itemId, l.qty, l.age + (perishes ? road.rain.age : 0), l.quality);
    }
  }
  if (picked.id === 'wait') {
    // 주막에서 들은 소문: 이 길 끝 마을의 오늘 값
    const far = roadOf(data, field.id, draft.player.regionId).at(-1)!.id;
    if (data.regionById[far]) seePrices(draft, data, far);
  }
  draft.fields.days[field.id]!.road = { id, done: true };
  draft.stats[`road.${id}`] = (draft.stats[`road.${id}`] ?? 0) + 1;
}

/** 실을 수 없는 까닭 */
export function loadBlock(
  state: GameState,
  data: GameData,
  cargo: readonly { itemId: string; age: number; quality: number; qty: number }[],
): RejectReason | null {
  if (cargo.some((c) => !Number.isInteger(c.qty) || c.qty <= 0)) return 'invalid-amount';
  return cargoVolume(data, cargo) > cargoCapacity(state, data) ? 'cargo-limit' : null;
}
