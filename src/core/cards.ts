/**
 * 그림패(M9-20d, IDEAS 5나): 저녁마다 주막에서 이웃과 겨루는 속임수 놀이. 돈은 걸지 않는다.
 * 놀이의 규칙은 cardPlay.ts(판과 함께 받는다). 여기서는 누구와 둘 수 있는지와 내 묶음만 정한다.
 */
import type { GameData } from '../data';
import type { CardRival } from '../data/schema';
import type { RejectReason } from './events';
import { isNeighborMet } from './neighbors';
import type { GameState } from './state';
import { canSpendHours } from './time';

export interface CardsState {
  /** 지금까지 앉은 횟수. 판의 씨앗이 된다 */
  bouts: number;
  /** 두고 있는 상대. 하다 나가도 같은 판을 처음부터 다시 둔다 */
  at: string | null;
  wins: Record<string, number>;
  losses: Record<string, number>;
  /** 내가 짠 묶음(그림 → 장수). null이면 처음 받은 묶음 */
  deck: Record<string, number> | null;
}
export const NEW_CARDS: CardsState = { bouts: 0, at: null, wins: {}, losses: {}, deck: null };

export const cardRival = (data: GameData, id: string): CardRival | undefined =>
  data.cards.rivals.find((r) => r.id === id);

/** 자리에 나온 이웃: 만난 사람만 */
export const cardRivals = (state: GameState, data: GameData): CardRival[] =>
  data.cards.rivals.filter((r) =>
    isNeighborMet(
      state,
      data,
      data.neighbors.people.find((n) => n.id === r.who)!,
    ),
  );
/** 다음에 이길 이웃. 없으면 null */
export const nextCardRival = (state: GameState, data: GameData): CardRival | null =>
  cardRivals(state, data).find((r) => !state.cards.wins[r.id]) ?? null;

/** 가진 패: 처음 묶음에 이긴 이웃마다 받은 것을 더한다 */
export function ownCards(state: GameState, data: GameData): Record<string, number> {
  const out: Record<string, number> = { ...data.cards.starter };
  for (const r of data.cards.rivals)
    if (state.cards.wins[r.id])
      for (const [id, n] of Object.entries(r.prize)) out[id] = (out[id] ?? 0) + n;
  return out;
}
export const cardDeck = (state: GameState, data: GameData): Record<string, number> =>
  state.cards.deck ?? data.cards.starter;

/** 이대로 둘 수 있는 묶음인지: 장수, 그림 종류, 가진 만큼, 말할 수 있는 그림이 둘은 있는지 */
export function isDeckReady(
  state: GameState,
  data: GameData,
  deck: Readonly<Record<string, number>>,
): boolean {
  const { cards } = data;
  const own = ownCards(state, data);
  const list = Object.entries(deck);
  return (
    list.every(([id, n]) => Number.isInteger(n) && n > 0 && n <= (own[id] ?? 0)) &&
    list.reduce((sum, [, n]) => sum + n, 0) === cards.deck &&
    list.length <= cards.kinds &&
    list.filter(([id]) => !cards.cards.find((c) => c.id === id)!.wild).length >= 2
  );
}

/** 진 만큼 들은 버릇. 한 번 이긴 상대는 다 안다 */
export function cardTips(state: GameState, data: GameData, rival: CardRival): string[] {
  const { wins, losses } = state.cards;
  if (wins[rival.id]) return [...rival.tips];
  return rival.tips.filter((_, i) => (losses[rival.id] ?? 0) >= data.cards.tipAfter[i]!);
}

export function cardBlock(state: GameState, data: GameData, who: string): RejectReason | null {
  const { cards } = data;
  if (state.player.regionId !== cards.region) return 'nothing-here';
  const rival = cardRivals(state, data).find((r) => r.id === who);
  if (!rival) return 'unknown-item';
  if (!state.cards.wins[who] && nextCardRival(state, data) !== rival) return 'locked';
  if (state.jobs.active) return 'job-in-progress';
  if (state.cards.at) return 'already-done';
  if (state.clock.hour < cards.fromHour) return 'too-early';
  return canSpendHours(state, data, cards.hours) ? null : 'not-enough-time';
}
