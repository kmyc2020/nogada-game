/** 게임 상태 → 마을 그림에 필요한 것만(순수). 같은 값이면 화면이 다시 그려지지 않는다 */
import { isMarketDay, seasonOf } from '../core/calendar';
import { isBankUnlocked } from '../core/bank';
import { farmPlots, isFarmUnlocked, ripeDay } from '../core/farm';
import { isUnlocked } from '../core/progression';
import { isQuestBoardUnlocked } from '../core/quests';
import { isShopUnlocked } from '../core/shop';
import type { GameState } from '../core/state';
import { todos, type Todo } from '../core/todo';
import { crewAt, isWorkersUnlocked } from '../core/workers';
import { isWorkshopUnlocked } from '../core/workshop';
import { eventsOn, isJobClosedByWeather, rumorsOn, weatherOn } from '../core/world';
import type { GameData, Place } from '../data';
import type { PlotLook } from './art';

export interface PlaceState {
  /** 아직 못 쓰는 곳(들어가면 언제 열리는지 알려 준다) */
  locked: boolean;
  /** 건물 위 풍선 그림 */
  mark: string | null;
}

export interface WorldView {
  regionId: string;
  day: number;
  hour: number;
  seasonId: string;
  weatherId: string;
  marketDay: boolean;
  places: Record<string, PlaceState>;
  plots: { total: number; crops: PlotLook[] };
  /** 일터 ID → 일하는 사람 수 */
  crews: Record<string, number>;
  shop: { spotId: string; goods: string[]; clerk: boolean } | null;
  /** 주민을 누르면 하는 말 */
  gossip: string[];
}

const TODO_MARK: Record<Todo['kind'], string> = {
  spoil: '⏰',
  'quest-ready': '🎁',
  promote: '⭐',
  'day-over': '🌙',
  ripe: '🧺',
  'quest-due': '⌛',
  'loan-due': '💸',
  sell: '💰',
  'first-job': '❗',
};

/** 다른 지역으로 가는 길이 열렸는지 */
export function isTravelOpen(state: GameState, data: GameData): boolean {
  return data.regions.some(
    (r) => r.id !== data.game.start.regionId && !r.deprecated && isUnlocked(state, data, r.unlock),
  );
}

export function isPlaceLocked(state: GameState, data: GameData, place: Place): boolean {
  const { type, site } = place.window;
  switch (type) {
    case 'fishing':
      return !isUnlocked(state, data, data.zoneById[site!]!.unlock);
    case 'mining':
      return !isUnlocked(state, data, data.layerById[site!]!.unlock);
    case 'stall':
      return !isUnlocked(state, data, data.stallById[site!]!.unlock);
    case 'workshop':
      return !isWorkshopUnlocked(state, data);
    case 'farm':
      return !isFarmUnlocked(state, data);
    case 'shop':
      return !isShopUnlocked(state, data);
    case 'workers':
      return !isWorkersUnlocked(state, data);
    case 'board':
      return !isQuestBoardUnlocked(state, data);
    case 'bank':
      return !isBankUnlocked(state, data);
    case 'travel':
      return !isTravelOpen(state, data);
    default:
      return false;
  }
}

export function worldView(state: GameState, data: GameData): WorldView {
  const day = state.clock.day;
  const seed = state.meta.seed;
  const regionId = state.player.regionId;
  const map = data.mapByRegion[regionId]!;
  const list = todos(state, data);
  const weather = weatherOn(data, seed, day);
  const active = state.jobs.active;
  const places: Record<string, PlaceState> = {};
  for (const place of map.places) {
    const todo = list.find((t) => t.at === place.window.type);
    const { type, site } = place.window;
    const closed =
      type === 'fishing' && isJobClosedByWeather(data, seed, day, data.jobs.fishing.id);
    const locked = isPlaceLocked(state, data, place);
    places[place.id] = {
      locked,
      mark: locked
        ? null
        : active && active.zoneId === site
          ? '▶️'
          : closed
            ? weather.emoji
            : todo
              ? TODO_MARK[todo.kind]
              : null,
    };
  }
  return {
    regionId,
    day,
    hour: state.clock.hour,
    seasonId: seasonOf(data, day).id,
    weatherId: weather.id,
    marketDay: isMarketDay(data, day),
    places,
    plots: isFarmUnlocked(state, data)
      ? {
          total: farmPlots(state, data),
          crops: state.farm.plantings.map((p) => {
            const crop = data.cropById[p.cropId];
            const ripe = ripeDay(data, p);
            return {
              emoji: data.itemById[crop?.item ?? '']?.emoji ?? '🌱',
              growth: Math.min(1, (day - p.sownDay) / Math.max(1, ripe - p.sownDay)),
            };
          }),
        }
      : { total: 0, crops: [] },
    crews: Object.fromEntries(
      Object.keys(map.crews).map((siteId) => [siteId, crewAt(state, siteId).length]),
    ),
    shop: state.shop.spotId
      ? {
          spotId: state.shop.spotId,
          goods: state.shop.slots.flatMap((s) =>
            s ? [data.itemById[s.itemId]?.emoji ?? '📦'] : [],
          ),
          clerk: state.shop.clerk,
        }
      : null,
    gossip: [
      ...rumorsOn(data, seed, day).map((r) => r.def.rumor),
      ...eventsOn(data, seed, day).map((e) => e.def.news),
    ],
  };
}
