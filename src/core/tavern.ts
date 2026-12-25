/**
 * 저녁 주막(M9-30b, IDEAS 9가): 날마다 네 사람이 와서 먹고 싶은 것을 돌려 말한다. 말을 듣고 가진 음식 가운데
 * 맞는 것을 낸다. 오늘 올 사람과 첫마디는 아침부터 알 수 있어, 듣고 나서 끓여 두어도 된다.
 * 음식의 결(뜨끈함·국물·생선…)은 data/tavern.json, 말은 화면 글(ui/tavernText.ts)에 있다.
 */
import type { GameData, Patron, PatronNeed } from '../data';
import { dishFor, FULL_MATCH, secretKnown } from './cooking';
import type { RejectReason } from './events';
import { tasteOf } from './ownDish';
import { deriveRng } from './rng';
import type { GameState } from './state';
import { canSpendHours } from './time';

export interface TavernState {
  /** 상을 차리고 있는 날. 하다 나가도 그날 안에는 처음부터 다시 한다 */
  at: number;
  /** 마지막으로 끝낸 날 */
  done: number;
  /** 사람마다 만난 횟수와 딱 맞힌 횟수 */
  notes: Record<string, { met: number; hits: number }>;
}
export const NEW_TAVERN: TavernState = { at: 0, done: 0, notes: {} };

export interface TavernGuest {
  patron: Patron;
  need: PatronNeed;
}
/** 낸 음식. 빈손으로 보냈으면 null */
export type Serving = { itemId: string; quality: number } | null;
/** 2 딱 맞음 / 1 그럭저럭 / 0 아니었다 */
export type Verdict = 0 | 1 | 2;

/** 그날 오는 네 사람 */
export function tavernGuests(state: GameState, data: GameData, day = state.clock.day) {
  const { patrons, perDay } = data.tavern;
  const rng = deriveRng(state.meta.seed, 'tavern', day, 0);
  const pool = [...patrons];
  const out: TavernGuest[] = [];
  while (out.length < perDay && pool.length > 0) {
    const [patron] = pool.splice(rng.int(0, pool.length - 1), 1);
    out.push({ patron: patron!, need: patron!.needs[rng.int(0, patron!.needs.length - 1)]! });
  }
  return out;
}

export const isPatron = (state: Pick<GameState, 'tavern'>, data: GameData, id: string): boolean =>
  (state.tavern.notes[id]?.hits ?? 0) >= data.tavern.regularAt;

/** 음식의 결. 내 요리는 재료로 가장 가까운 음식의 결에 단맛을 더한다 */
export function dishTraits(state: GameState, data: GameData, itemId: string): readonly string[] {
  const fixed = data.tavern.traits[itemId];
  if (fixed) return fixed;
  const own = state.kitchen.own[data.cooking.own.items.indexOf(itemId)];
  if (!own) return [];
  const base = data.tavern.traits[dishFor(data, own.items).item] ?? [];
  const sweet = own.items.some((id) => tasteOf(data, id)?.id === 'sweet');
  return sweet && !base.includes('sweet') ? [...base, 'sweet'] : base;
}

export function judgeDish(need: PatronNeed, traits: readonly string[]): Verdict {
  if (need.no && traits.includes(need.no)) return 0;
  const n = need.want.filter((t) => traits.includes(t)).length;
  return n === need.want.length ? 2 : n > 0 ? 1 : 0;
}

/** 낼 수 있는 음식 */
export const trayOf = (state: GameState, data: GameData): GameState['inventory'] =>
  state.inventory.filter((l) => l.qty > 0 && data.itemById[l.itemId]?.category === 'meal');

export function tavernBlock(state: GameState, data: GameData): RejectReason | null {
  const { tavern } = data;
  if (state.player.regionId !== tavern.region) return 'nothing-here';
  if (state.jobs.active) return 'job-in-progress';
  const { day } = state.clock;
  if (state.tavern.at === day || state.tavern.done === day) return 'already-done';
  if (state.clock.hour < tavern.fromHour) return 'too-early';
  if (trayOf(state, data).length === 0) return 'not-enough-items';
  return canSpendHours(state, data, tavern.hours) ? null : 'not-enough-time';
}

/** 받는 값: 음식의 등급이 정하고, 그럭저럭이면 반, 단골이면 더 */
export function tavernPay(
  data: GameData,
  quality: number,
  verdict: Verdict,
  regular: boolean,
): number {
  const { pay, half, regularPay } = data.tavern;
  if (verdict === 0) return 0;
  const full = pay[Math.min(quality, pay.length - 1)]!;
  return Math.round(full * (verdict === 1 ? half : 1) * (regular ? regularPay : 1));
}

export interface Rumor {
  /** 비법 음식 */
  dish: string;
  /** 들은 재료 */
  item: string;
  bit: number;
}
/** 손님이 흘린 비법 재료 하나. 다 알면 없다 */
export function tavernRumor(state: GameState, data: GameData, day: number): Rumor | null {
  const rng = deriveRng(state.meta.seed, 'rumor', day, 0);
  const open = data.cooking.secrets.flatMap((s) => {
    const known = secretKnown(state, data, s);
    return known === FULL_MATCH ? [] : [{ s, known }];
  });
  if (open.length === 0) return null;
  // 듣다 만 비법부터 마저 듣는다
  const begun = open.filter((x) => x.known > 0);
  const from = begun.length > 0 ? begun : open;
  const { s, known } = from[rng.int(0, from.length - 1)]!;
  const at = s.items.findIndex((_, i) => !(known & (1 << i)));
  return { dish: s.item, item: s.items[at]!, bit: 1 << at };
}
