/**
 * 오늘의 일 (M8-01, PLAN §4.12): 아침마다 하나씩 생기는 마을의 일.
 *
 * - 새 날이 되면 시드·날짜와 그때 상태(지역·등급·어제 날씨)로 하나를 고르고 상태에 적어 둔다.
 *   낮에 승급해도 오늘의 일은 바뀌지 않는다.
 * - 노가다를 바꾸는 일(고기 떼·물 새는 굴·이삿짐)은 그날 판 계획에 들어가고, 탐험지의 새 길도 그렇다.
 * - 마을에서 바로 하는 일은 `happening/do`로 조각(버섯 한 송이, 거래 한 건)마다 한 번씩 받는다.
 * - 하지 않아도 잃는 것은 없고, 다음 날 사라진다. 시간은 쓰지 않는다.
 */
import type { Condition, GameData, HappeningDef, HappeningPlay } from '../data';
import { seasonOf } from './calendar';
import { currentGrade, isUnlocked } from './progression';
import { createRng, type Rng } from './rng';
import type { GameState } from './state';
import { storageFree } from './storage';
import { eventStartingOn, isJobClosedByWeather, weatherOn } from './world';

export interface TodayHappening {
  /** 오늘의 일(없으면 null) */
  id: string | null;
  /** 오늘 받을 선물 묶음 번호(선물이 없는 일이면 0) */
  gift: number;
  /** 아침의 등급 순서(떠돌이 장수의 거래 크기) */
  rank: number;
  /** 끝낸 조각 번호 */
  done: number[];
  /** 지난 며칠의 일(가까운 날부터) */
  recent: string[];
}

export const NO_HAPPENING: TodayHappening = { id: null, gift: 0, rank: 1, done: [], recent: [] };

type PlayOf<K extends HappeningPlay['kind']> = Extract<HappeningPlay, { kind: K }>;

const rngOf = (state: GameState, purpose: string): Rng =>
  createRng(state.meta.seed, 'happening', purpose, state.clock.day);

export const happeningDef = (state: GameState, data: GameData): HappeningDef | null =>
  (state.happening.id && data.happeningById[state.happening.id]) || null;

/** 지금 있는 지역에서 벌어지는 오늘의 일(다른 지역에 와 있으면 null) */
export function happeningHere(state: GameState, data: GameData): HappeningDef | null {
  const def = happeningDef(state, data);
  return def && inRegion(def, state.player.regionId) ? def : null;
}
const inRegion = (def: HappeningDef, region: string) => !def.spots || !!def.spots[region];

/** 거든 값으로 받을 수 있는 선물들(선물이 없는 일이면 null) */
export function giftsOf(data: GameData, play: HappeningPlay) {
  return 'gifts' in play ? play.gifts : 'pool' in play ? data.happenings.pools[play.pool]! : null;
}

/**
 * 오늘의 일이 놓인 자리(M9-30g). 정해진 자리가 없으면 그 지역의 빈자리를 날마다 섞어,
 * 첫째가 일이 있는 곳이고 나머지는 깃발·흩어진 것·숨은 아이의 자리가 된다.
 */
export function happeningSpots(
  state: GameState,
  data: GameData,
  def: HappeningDef,
): readonly (readonly [number, number])[] {
  const region = state.player.regionId;
  const at = def.spots?.[region]?.at;
  if (at) return [at];
  const rest = [...data.happenings.corners[region]!];
  const rng = rngOf(state, 'corner');
  const out: [number, number][] = [];
  while (rest.length > 0) out.push(...rest.splice(rng.int(0, rest.length - 1), 1));
  return out;
}

/** 노가다 판을 바꾸는 일이면 그 놀이. 자리가 맞지 않으면 null */
export function twistFor<K extends 'school' | 'leak' | 'moving'>(
  state: GameState,
  data: GameData,
  kind: K,
  zoneId: string,
): PlayOf<K> | null {
  const play = happeningDef(state, data)?.play;
  if (play?.kind !== kind || state.jobs.active?.field) return null;
  return twistZones(play).includes(zoneId) ? (play as PlayOf<K>) : null;
}

/** 탐험지에 생긴 버섯 길 */
export function mushroomTrail(
  state: GameState,
  data: GameData,
  siteId: string,
): PlayOf<'mushroom'> | null {
  const play = happeningDef(state, data)?.play;
  return play?.kind === 'mushroom' && play.site === siteId ? play : null;
}

/** 오늘의 일이 판을 바꾸는 노가다 자리들(마을에서 하는 일이면 빈 목록) */
export function twistZones(play: HappeningPlay): readonly string[] {
  if (play.kind === 'school') return play.zones;
  if (play.kind === 'leak') return play.layers;
  if (play.kind === 'moving') return play.errands;
  return [];
}

export function twistJob(data: GameData, play: HappeningPlay): string | null {
  if (play.kind === 'school') return data.jobs.fishing.id;
  if (play.kind === 'leak') return data.jobs.mining.id;
  if (play.kind === 'moving') return data.jobs.carry.id;
  return null;
}

/** 이 노가다 자리의 판이 오늘 바뀌어 있는지 */
export function isTwisted(state: GameState, data: GameData, zoneId: string): boolean {
  const def = happeningDef(state, data);
  return !!def && !state.jobs.active?.field && twistZones(def.play).includes(zoneId);
}

/** 마을에서 하는 일의 조각 수(노가다를 바꾸는 일은 0) */
export function happeningParts(def: HappeningDef): number {
  switch (def.play.kind) {
    case 'mushroom':
    case 'gather':
    case 'hide':
      return def.play.patch;
    case 'barter':
      return def.play.tiers.length - 1;
    case 'magpie':
    case 'calf':
    case 'crate':
    case 'board':
    case 'herd':
    case 'lead':
      return 1;
    default:
      return 0;
  }
}

/** 오늘 할 것을 다 했는지. 노가다를 바꾸는 일은 한 판이라도 했으면 끝난 것으로 본다 */
export function isHappeningDone(state: GameState, data: GameData): boolean {
  const def = happeningDef(state, data);
  return !def || state.happening.done.length >= Math.max(1, happeningParts(def));
}

// ── 물물교환 ───────────────────────────────────────────────

export interface Deal {
  give: { itemId: string; qty: number };
  get: { itemId: string; qty: number };
}

/**
 * 떠돌이 장수의 거래들. 앞 거래에서 받은 것을 그대로 다음 거래에 낼 수 있게 이어진다.
 * 값어치는 기준가로 재고, 거래마다 gain배쯤 받는다.
 */
export function barterDeals(state: GameState, data: GameData, play: PlayOf<'barter'>): Deal[] {
  const rng = rngOf(state, 'barter');
  const price = (id: string) => data.itemById[id]!.basePrice;
  const { tiers, gain, base, maxQty } = play;
  let value = base[Math.min(base.length, state.happening.rank) - 1]!;
  /** 값어치에 맞는 것 하나: 하나만 받아도 너무 비싼 물건은 뺀다 */
  const pick = (tier: readonly string[], worth: number) => {
    const fits = tier.filter((id) => price(id) <= worth * 1.25);
    // 창고를 가득 채울 만큼 많이 오가지 않게, 되도록 개수가 적은 것으로 고른다
    const few = fits.filter((id) => worth / price(id) <= maxQty);
    const itemId = fits.length
      ? rng.pick(few.length > 0 ? few : fits)!
      : [...tier].sort((a, b) => price(a) - price(b))[0]!;
    return { itemId, qty: Math.max(1, Math.round(worth / price(itemId))) };
  };
  let give = pick(tiers[0]!, value);
  value = give.qty * price(give.itemId);
  return tiers.slice(1).map((tier) => {
    const get = pick(tier, value * gain);
    const deal = { give, get };
    give = get;
    value = get.qty * price(get.itemId);
    return deal;
  });
}

/** 조각 하나로 받는 것과 내는 것 */
export function happeningTrade(
  state: GameState,
  data: GameData,
  part: number,
): {
  give: { itemId: string; qty: number }[];
  get: { itemId: string; qty: number }[];
  reputation: number;
} | null {
  const def = happeningDef(state, data);
  if (!def || part < 0 || part >= happeningParts(def)) return null;
  const { play } = def;
  if (play.kind === 'barter') {
    const deal = barterDeals(state, data, play)[part]!;
    return { give: [deal.give], get: [deal.get], reputation: 0 };
  }
  if (play.kind === 'mushroom')
    return { give: [], get: [{ itemId: play.item, qty: 1 }], reputation: 0 };
  const gifts = giftsOf(data, play);
  if (!gifts) return null;
  // 여러 조각으로 된 일은 마지막 조각까지 마쳐야 고맙다는 말을 듣는다
  if (state.happening.done.length < happeningParts(def) - 1)
    return { give: [], get: [], reputation: 0 };
  const gift = gifts[state.happening.gift] ?? gifts[0]!;
  return {
    give: [],
    get: gift.items.map((x) => ({ itemId: x.item, qty: x.qty })),
    reputation: 'reputation' in play ? play.reputation : 0,
  };
}

/** 조각 하나로 받는 것이 창고에 들어가는지 */
export function hasRoomFor(state: GameState, data: GameData, part: number): boolean {
  const trade = happeningTrade(state, data, part);
  if (!trade) return true;
  const volume = (list: typeof trade.get) =>
    list.reduce((n, x) => n + x.qty * data.itemById[x.itemId]!.volume, 0);
  const more = volume(trade.get) - volume(trade.give);
  // 창고가 넘쳐 있어도 짐이 줄어드는 교환은 된다
  return more <= 0 || more <= storageFree(state, data);
}

// ── 고르기 ─────────────────────────────────────────────────

/** 오늘 이 지역에서 벌어질 수 있는 일인지 */
function canHappen(state: GameState, data: GameData, def: HappeningDef): boolean {
  const { day } = state.clock;
  const region = state.player.regionId;
  if (!inRegion(def, region)) return false;
  if (def.season && seasonOf(data, day).id !== def.season) return false;
  if (def.unlock && !isUnlocked(state, data, def.unlock)) return false;
  if (def.not?.includes(weatherOn(data, state.meta, day).id)) return false;
  if (def.after && (day < 2 || !def.after.includes(weatherOn(data, state.meta, day - 1).id)))
    return false;
  const jobId = twistJob(data, def.play);
  if (!jobId) return true;
  if (isJobClosedByWeather(data, state.meta, day, jobId)) return false;
  if (!isUnlocked(state, data, data.jobById[jobId]!.unlock)) return false;
  // 바뀐 판을 할 수 있는 자리가 이 지역에 하나는 열려 있어야 한다
  const sites: Record<string, { region: string; unlock: Condition } | undefined> = {
    ...data.zoneById,
    ...data.layerById,
    ...data.errandById,
  };
  return twistZones(def.play).some((id) => {
    const site = sites[id];
    return site?.region === region && isUnlocked(state, data, site.unlock);
  });
}

/** 새 날의 일을 고른다(정산 뒤, 날짜가 바뀐 상태에서 부른다) */
export function rollHappening(state: GameState, data: GameData): TodayHappening {
  const { fromDay, noRepeat, kinds } = data.happenings;
  const { day } = state.clock;
  const last = state.happening;
  const recent = (last.id ? [last.id, ...last.recent] : last.recent).slice(0, noRepeat);
  const rank = currentGrade(state, data).order;
  const none: TodayHappening = { id: null, gift: 0, rank, done: [], recent };
  if (day < fromDay) return none;
  const open = kinds.filter((k) => canHappen(state, data, k));
  const event = eventStartingOn(data, state.meta.seed, day)?.def.id;
  // 할 만한 일이 다 최근 것이면 가장 오래된 것부터 다시 낸다
  let old = recent;
  while (old.length > 0 && open.every((k) => old.includes(k.id))) old = old.slice(0, -1);
  const fresh = open.filter((k) => !old.includes(k.id));
  const rng = rngOf(state, 'pick');
  const def =
    open.find((k) => k.event !== undefined && k.event === event) ??
    fresh[rng.weightedIndex(fresh.map((k) => k.weight))];
  if (!def) return none;
  let gift = 0;
  const gifts = giftsOf(data, def.play);
  if (gifts) {
    const can = gifts
      .map((_, i) => i)
      .filter((i) => {
        const { unlock } = gifts[i]!;
        return !unlock || isUnlocked(state, data, unlock);
      });
    gift = rng.pick(can) ?? 0;
  }
  return { ...none, id: def.id, gift };
}
