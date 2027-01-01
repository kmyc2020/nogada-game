/**
 * 이웃 (PLAN §4.12, M8-01): 이름 있는 사람들의 부탁 셋으로 이어지는 짧은 이야기.
 *
 * - 부탁은 늘 다른 일의 것이다. 기한이 없고, 안 들어줘도 사이가 식지 않는다.
 * - 다음 부탁은 하루 지난 뒤에 한다. 다 들어주면 돈으로 못 사는 능력을 늘 얻는다(능력치 효과).
 * - 호감(M8-07e)은 하던 일을 하면 따라 오르고, 내려가는 일은 없다. 하트가 차면 찾아갔을 때 이야기를 들려준다.
 */
import { inBundle } from './inventory';
import type { Effect, FavorDef, GameData, NeighborDef } from '../data';
import type { RejectReason } from './events';
import { isSpoiled } from './market';
import { companion } from './pets';
import { isUnlocked } from './progression';
import { lotRarity } from './rarity';
import { allStocks } from './region';
import type { GameState } from './state';

export interface NeighborRecord {
  /** 들어준 부탁 수 */
  step: number;
  /** 들은 부탁 수. step보다 크면 지금 부탁을 들은 것 */
  heard: number;
  /** 마지막 부탁을 들어준 날(다음 부탁은 그다음 날부터) */
  day: number;
  /** 호감 (M8-07e) */
  bond: number;
  /** 들은 하트 이야기 수 */
  told: number;
  /** 보여 준 귀한 것(물건 ID, 잘 만든 것은 `물건 ID@등급`) */
  shown: string[];
}
export type NeighborsState = Record<string, NeighborRecord>;

export const NEW_NEIGHBOR: NeighborRecord = {
  step: 0,
  heard: 0,
  day: 0,
  bond: 0,
  told: 0,
  shown: [],
};
export const neighborRecord = (state: GameState, id: string): NeighborRecord =>
  state.neighbors[id] ?? NEW_NEIGHBOR;

export const isNeighborDone = (state: GameState, def: NeighborDef) =>
  neighborRecord(state, def.id).step >= def.favors.length;

/** 말을 나눈 적이 있는지. 만나기 전에도 그 이웃의 의뢰를 하면 호감은 쌓인다 */
export const talkedTo = (state: GameState, id: string): boolean => {
  const r = state.neighbors[id];
  return !!r && r.heard + r.told + r.shown.length > 0;
};

/** 만날 수 있는 이웃인지(한번 말을 나눴으면 늘 있다) */
export const isNeighborMet = (state: GameState, data: GameData, def: NeighborDef) =>
  talkedTo(state, def.id) || isUnlocked(state, data, def.unlock);

/** 지금 마을에 나와 있는 이웃 */
export const neighborsHere = (state: GameState, data: GameData): NeighborDef[] =>
  data.neighbors.people.filter(
    (n) => n.region === state.player.regionId && isNeighborMet(state, data, n),
  );

/** 지금 하고 있는 부탁(오늘은 쉬는 날이거나 다 들어줬으면 null) */
export function currentFavor(state: GameState, def: NeighborDef): FavorDef | null {
  const { step, day } = neighborRecord(state, def.id);
  if (step > 0 && state.clock.day <= day) return null;
  return def.favors[step] ?? null;
}

export const isFavorHeard = (state: GameState, def: NeighborDef) => {
  const { step, heard } = neighborRecord(state, def.id);
  return heard > step;
};

const freshLots = (state: GameState, data: GameData, itemId: string) =>
  state.inventory.filter((l) => l.itemId === itemId && !isSpoiled(data, l.itemId, l.age));

/** 부탁 물건마다 지금 가진 수 */
export const favorCounts = (state: GameState, data: GameData, favor: FavorDef): number[] =>
  favor.needs.map((need) =>
    need.items.reduce((n, id) => n + freshLots(state, data, id).reduce((m, l) => m + l.qty, 0), 0),
  );

export function favorBlock(state: GameState, data: GameData, favor: FavorDef): RejectReason | null {
  if (favor.withPet && !companion(state, data)) return 'no-companion';
  const have = favorCounts(state, data, favor);
  return favor.needs.some((need, i) => have[i]! < need.qty) ? 'not-enough-items' : null;
}

/** 물건을 건넨다. 섞어 낼 수 있으면 적힌 차례로, 오래된 것부터 */
export function giveFavor(
  draft: GameState,
  data: GameData,
  favor: FavorDef,
): { itemId: string; qty: number }[] {
  const given: { itemId: string; qty: number }[] = [];
  for (const need of favor.needs) {
    let left = need.qty;
    for (const itemId of need.items) {
      let qty = 0;
      const lots = freshLots(draft, data, itemId).sort(
        (a, b) => b.age - a.age || a.quality - b.quality,
      );
      for (const lot of lots) {
        const take = Math.min(lot.qty, left);
        lot.qty -= take;
        left -= take;
        qty += take;
      }
      if (qty > 0) given.push({ itemId, qty });
    }
    if (left > 0) throw new Error('부탁 물건이 모자랍니다');
  }
  draft.inventory = draft.inventory.filter((l) => l.qty > 0);
  return given;
}

/** 다 들어준 이웃이 주는 효과 */
export const neighborEffects = (state: GameState, data: GameData): Effect[] =>
  data.neighbors.people.flatMap((n) => [
    ...(isNeighborDone(state, n) ? n.reward.effects : []),
    ...n.hearts.slice(0, neighborRecord(state, n.id).told).flatMap((h) => h.gift?.effects ?? []),
  ]);

// ── 호감 (M8-07e) ────────────────────────────────────────────

export const heartsFor = (data: GameData, bond: number): number =>
  data.neighbors.bond.hearts.filter((min) => bond >= min).length;

export const heartsOf = (state: GameState, data: GameData, id: string): number =>
  heartsFor(data, neighborRecord(state, id).bond);

/** 아직 못 들은 하트 이야기(번호). 없으면 null */
export function untoldHeart(state: GameState, data: GameData, def: NeighborDef): number | null {
  const { told } = neighborRecord(state, def.id);
  return told < heartsOf(state, data, def.id) ? told : null;
}

export const clientNeighbor = (data: GameData, clientId: string): NeighborDef | undefined =>
  data.neighbors.people.find((n) => n.clients.includes(clientId));

/** 이 이웃에게 아직 안 보여 준, 지금 가진 귀한 것(종류마다 하나) */
export function showable(
  state: GameState,
  data: GameData,
  def: NeighborDef,
): { itemId: string; quality: number; key: string }[] {
  const { shown } = neighborRecord(state, def.id);
  const out = new Map<string, { itemId: string; quality: number; key: string }>();
  for (const { itemId, quality, qty } of state.inventory) {
    const item = data.itemById[itemId];
    if (qty <= 0 || !item || !def.loves.includes(item.category)) continue;
    const grade = lotRarity(data, itemId, quality);
    if (!grade) continue;
    const key = grade === item.rarity ? itemId : `${itemId}@${grade}`;
    if (!shown.includes(key) && !out.has(key)) out.set(key, { itemId, quality, key });
  }
  return [...out.values()];
}

/** 호감을 더한다(초안을 바꾼다). 하트가 새로 차면 그 수를 돌려준다 */
export function addBond(
  draft: GameState,
  data: GameData,
  id: string,
  points: number,
): number | null {
  const record = (draft.neighbors[id] ??= { ...NEW_NEIGHBOR, shown: [] });
  const before = heartsFor(data, record.bond);
  record.bond += points;
  const after = heartsFor(data, record.bond);
  return after > before ? after : null;
}

/** 이 산길에서 찾을 수 있는 잃은 물건(부탁을 들었고 아직 못 찾았을 때) */
export function lostItemAt(state: GameState, data: GameData, siteId: string): string | null {
  for (const def of data.neighbors.people) {
    const lost = def.favors[neighborRecord(state, def.id).step]?.lost;
    if (lost?.site !== siteId || !isFavorHeard(state, def)) continue;
    if (inBundle(state, lost.item)) continue;
    if (!allStocks(state).some((s) => s.lots.some((l) => l.itemId === lost.item))) return lost.item;
  }
  return null;
}
