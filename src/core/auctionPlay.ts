/**
 * 귀한 물건 경매(M9-30d, IDEAS 10나)의 규칙. 판과 함께 받는다.
 * 궤짝 안에 같은 물건이 몇 개 들었는지 아무도 모른다. 값은 '몇 개 값'으로 부른다.
 * 저마다 다르게 어림하므로, 맞수가 언제 손을 떼는지가 곧 귀띔이다. 든 것보다 비싸게 사면 진다.
 */
import type { Look } from '../data/schema';
import { lotsInside, MAX_IN, MIN_IN } from './feud';
import { createRng, type Rng } from './rng';

/** 크게 부르면 한 번에 이만큼 */
export const LEAP = 3;
/** 내 어림의 폭. 속을 들여다보면 좁아진다 */
const WIDE = 5;
const NARROW = 1;

/** 맞수 셋: 신중한 이 · 허풍쟁이 · 욱하는 이 */
export const MINDS = ['wary', 'bluff', 'hot'] as const;
export type Mind = (typeof MINDS)[number];

export interface Bidder {
  mind: Mind;
  /** 그가 어림한 개수 */
  guess: number;
  /** 가진 돈으로 부를 수 있는 끝값 */
  purse: number;
}
export interface Lot {
  /** 든 개수 */
  inside: number;
  /** 내 어림의 아래와 위 */
  low: number;
  high: number;
  /** 들여다본 뒤의 어림 */
  peekLow: number;
  peekHigh: number;
  bidders: Bidder[];
  /** 땀을 흘릴지 정하는 난수. 값마다 하나 */
  sweat: number[][];
}
export interface AuctionSetup {
  seed: string;
  /** 가진 돈(냥) */
  money: number;
  lots: readonly { emoji: string; name: string; unit: number }[];
  /** 맞수 셋(MINDS의 차례) */
  people: readonly { name: string; look: Look }[];
  peeks: number;
}

const range = (rng: Rng, inside: number, width: number): [number, number] => {
  const low = Math.max(MIN_IN, Math.min(MAX_IN - width, inside - rng.int(0, width)));
  return [low, low + width];
};

export function makeLots(seed: string): Lot[] {
  const rng = createRng(seed, 'auction', 'lots');
  return lotsInside(seed).map((inside) => {
    const [low, high] = range(rng, inside, WIDE);
    const [peekLow, peekHigh] = range(rng, inside, NARROW);
    return {
      inside,
      low,
      high,
      peekLow: Math.max(low, peekLow),
      peekHigh: Math.min(high, peekHigh),
      bidders: MINDS.map((mind) => ({
        mind,
        guess: Math.max(1, inside + rng.int(-1, 1)),
        purse: [3, 6, 9][rng.int(0, 2)]!,
      })),
      sweat: MINDS.map(() => Array.from({ length: MAX_IN + 6 }, () => rng.next())),
    };
  });
}

export interface AuctionGame {
  lot: Lot;
  price: number;
  /** 지금 값을 부른 사람. 'me'나 맞수의 자리 */
  holder: 'me' | number | null;
  /** 아직 남은 맞수 */
  in: boolean[];
  /** 이 궤짝에서 내가 크게 부른 적이 있다 */
  loud: boolean;
  meIn: boolean;
  /** 끝났으면 가져간 사람 */
  sold: 'me' | number | null;
  over: boolean;
}

export const startLot = (lot: Lot): AuctionGame => ({
  lot,
  price: 0,
  holder: null,
  in: lot.bidders.map(() => true),
  loud: false,
  meIn: true,
  sold: null,
  over: false,
});

/** 그 맞수가 부를 수 있는 끝값 */
export function limitOf({ lot, loud }: AuctionGame, i: number): number {
  const b = lot.bidders[i]!;
  const will =
    b.mind === 'wary'
      ? b.guess - (loud ? 4 : 2)
      : b.mind === 'bluff'
        ? b.guess + 1
        : b.guess - 1 + (loud ? 3 : 0);
  return Math.min(b.purse, Math.max(1, will));
}

/** 허풍쟁이는 제 어림을 넘겨 부르고 있을 때 땀을 흘린다. 가끔은 더워서 흘린다 */
export function isSweating(game: AuctionGame, i: number): boolean {
  const { lot, price } = game;
  const b = lot.bidders[i]!;
  if (b.mind !== 'bluff' || !game.in[i] || price < 1) return false;
  return lot.sweat[i]![price]! < (price > b.guess - 1 ? 0.9 : 0.12);
}

/** 맞수들의 차례: 손을 뗄 이는 떼고, 남은 이 가운데 하나가 한 개 값을 더 부른다 */
export function rivalsTurn(game: AuctionGame): AuctionGame {
  if (game.over) return game;
  const next = game.price + 1;
  const stay = game.in.map((on, i) => on && (game.holder === i || limitOf(game, i) >= next));
  const calling = stay.flatMap((on, i) => (on && game.holder !== i ? [i] : []));
  const out = { ...game, in: stay };
  if (calling.length === 0) {
    // 아무도 더 부르지 않는다
    if (game.holder !== null && (game.holder === 'me' || !game.meIn))
      return { ...out, over: true, sold: game.holder };
    if (game.holder === null && !game.meIn) return { ...out, over: true };
    return out;
  }
  return { ...out, price: next, holder: calling[next % calling.length]! };
}

/** 내가 부른다. 크게 부르면 신중한 이가 겁을 먹고, 욱하는 이는 성을 낸다 */
export function call(game: AuctionGame, leap: boolean): AuctionGame {
  if (game.over || !game.meIn || game.holder === 'me') return game;
  return {
    ...game,
    price: game.price + (leap ? LEAP : 1),
    holder: 'me',
    loud: game.loud || leap,
  };
}

/** 손을 뗀다. 남은 이들끼리 끝까지 부른다 */
export function fold(game: AuctionGame): AuctionGame {
  let g: AuctionGame = { ...game, meIn: false };
  while (!g.over) g = rivalsTurn(g);
  return g;
}
