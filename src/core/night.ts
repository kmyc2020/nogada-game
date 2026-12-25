/**
 * 도깨비 야시장 (M9-30i, IDEAS 33가): 며칠에 한 번, 자기 전에 한 번 들르는 밤 장터.
 *
 * 도깨비는 돈을 싫어해 물건끼리만 바꾼다. 셈이 서툴러 후하게도 박하게도 부르고,
 * "조금만 더"는 성미에 따라 통하기도 하고 판을 걷어 버리기도 한다. 성미는 말투로 안다.
 * 하루의 길이와는 상관없다(시간을 쓰지 않고, 다녀오면 잔다).
 */
import type { GameData } from '../data';
import type { NightRival } from '../data/schema';
import { affairHave, affairShare } from './affairs';
import { isSpoiled } from './market';
import { rarityOf } from './rarity';
import { createRng } from './rng';
import type { GameState } from './state';
import { storageFree } from './storage';

export interface NightState {
  /** 들어와 있는 밤(나오면 null) */
  at: number | null;
  /** 마지막으로 들른 날 */
  gone: number;
  wins: number;
}
export const NEW_NIGHT: NightState = { at: null, gone: 0, wins: 0 };

/** 통 크다: 더 준다 / 욱한다: 판을 걷는다 / 변덕: 반반 */
export const TEMPERS = ['big', 'hot', 'coin'] as const;
export type Temper = (typeof TEMPERS)[number];

export interface NightStall {
  name: string;
  shirt: string;
  temper: Temper;
  /** 말투 여럿 가운데 몇째 */
  line: number;
  want: { itemId: string; qty: number };
  give: { itemId: string; qty: number };
  /** '조금만 더'의 답: 더 얹은 수, 판을 걷으면 null */
  more: number | null;
}
/** 도깨비 하나와의 거래. asked = 조금만 더 달라고 했다 */
export interface NightDeal {
  stall: number;
  asked: boolean;
}

export function isNightOn(data: GameData, seed: string, day: number): boolean {
  const { every, fromDay } = data.night;
  if (day < fromDay) return false;
  const block = Math.floor((day - 1) / every);
  return (day - 1) % every === createRng(seed, 'night', block).int(1, every - 1);
}

export type NightBlock = 'nothing-here' | 'already-done' | 'job-in-progress';
export function nightBlock(state: GameState, data: GameData): NightBlock | null {
  const { day } = state.clock;
  if (state.fields.out || !isNightOn(data, state.meta.seed, day)) return 'nothing-here';
  if (state.night.gone === day && state.night.at !== day) return 'already-done';
  return state.jobs.active ? 'job-in-progress' : null;
}

const priceOf = (data: GameData, id: string) => data.itemById[id]!.basePrice;

/** 오늘 밤의 도깨비들. 가진 것 가운데 흔한 것부터 탐낸다 */
export function nightStalls(state: GameState, data: GameData): NightStall[] {
  const { night } = data;
  const rng = createRng(state.meta.seed, 'night-stall', state.clock.day);
  const cap = affairShare(state, data) * night.share;
  const own = [
    ...new Set(
      state.inventory
        .filter(
          ({ itemId, age }) =>
            night.takes.includes(data.itemById[itemId]!.category) &&
            !rarityOf(data, itemId) &&
            !isSpoiled(data, itemId, age),
        )
        .map((l) => l.itemId),
    ),
  ].sort();
  const from = rng.int(0, night.names.length - 1);
  const asked = new Set<string>();
  return Array.from({ length: night.stalls }, (_, i) => {
    const pool = (own.some((id) => !asked.has(id)) ? own : night.wants).filter(
      (id) => !asked.has(id),
    );
    const itemId = rng.pick(pool)!;
    asked.add(itemId);
    const price = priceOf(data, itemId);
    const have = Math.max(1, affairHave(state, data, itemId) || 3);
    const qty = Math.max(1, Math.min(have, Math.round((cap * rng.range(0.5, 1)) / price)));
    const worth = qty * price * rng.pick(night.mul)!;
    // 부른 값에 가까운 것 가운데서 내놓는다. 너무 싼 것을 산더미로 주지는 않는다
    const fits = night.goods.filter((id) => {
      const n = worth / priceOf(data, id);
      return id !== itemId && n >= 0.8 && n <= 12;
    });
    const got = rng.pick(fits.length > 0 ? fits : [night.goods[0]!])!;
    const n = Math.max(1, Math.round(worth / priceOf(data, got)));
    const temper = rng.pick(TEMPERS)!;
    const yes = temper === 'big' || (temper === 'coin' && rng.chance(0.5));
    const who = (from + i) % night.names.length;
    return {
      name: night.names[who]!,
      shirt: night.shirts[who]!,
      temper,
      line: rng.int(0, 2),
      want: { itemId, qty },
      give: { itemId: got, qty: n },
      more: yes ? Math.max(1, Math.round(n * night.more)) : null,
    };
  });
}

/** 이 거래로 받는 수. 판이 걷혔으면 null */
export const dealQty = (stall: NightStall, asked: boolean): number | null =>
  !asked ? stall.give.qty : stall.more === null ? null : stall.give.qty + stall.more;

/** 바꾸면 창고에서 더 차지하는 칸(줄면 음수) */
export const dealRoom = (data: GameData, stall: NightStall, qty: number): number =>
  qty * data.itemById[stall.give.itemId]!.volume -
  stall.want.qty * data.itemById[stall.want.itemId]!.volume;

/** 할 수 있는 거래만 차례로 추린다 */
export function fairDeals(state: GameState, data: GameData, deals: readonly NightDeal[]) {
  const stalls = nightStalls(state, data);
  let free = storageFree(state, data);
  const seen = new Set<number>();
  return deals.flatMap(({ stall: i, asked }) => {
    const stall = stalls[i];
    const qty = stall ? dealQty(stall, asked) : null;
    if (!stall || qty === null || seen.has(i)) return [];
    const room = dealRoom(data, stall, qty);
    if (affairHave(state, data, stall.want.itemId) < stall.want.qty) return [];
    if (room > 0 && room > free) return [];
    seen.add(i);
    free -= room;
    return [{ want: stall.want, give: { itemId: stall.give.itemId, qty } }];
  });
}

/** 오늘 밤 씨름을 거는 도깨비. 이길수록 센 도깨비가 나온다 */
export const nightRival = (state: GameState, data: GameData): NightRival =>
  data.night.rivals[Math.min(state.night.wins, data.night.rivals.length - 1)]!;

/** 이미 다 꺾은 뒤에 이기면 받는 것 */
export function wrestleGift(state: GameState, data: GameData): { itemId: string; qty: number } {
  const { goods, again } = data.night;
  const worth = affairShare(state, data) * again;
  const fits = goods.filter((id) => priceOf(data, id) <= worth && worth / priceOf(data, id) <= 12);
  const rng = createRng(state.meta.seed, 'night-gift', state.clock.day);
  const itemId = rng.pick(fits.length > 0 ? fits : [goods[0]!])!;
  return { itemId, qty: Math.max(1, Math.round(worth / priceOf(data, itemId))) };
}
