/**
 * 넉살과 장사 겨루기(M9-30c, IDEAS 10가)의 규칙. 판과 함께 받는다.
 * 두 좌판이 같은 물건 세 가지를 같은 만큼 들고 나온다. 차례마다 둘이 함께 값을 붙이면
 * 손님은 싼 쪽으로 가고, 값이 같으면 마음이 기운 쪽으로 간다. 남긴 돈이 많은 쪽이 그날을 이긴다.
 * 넉살의 값은 그날의 버릇이 정한다. 난수가 아니라서 읽으면 맞힐 수 있다.
 */
import { GOODS, STOCK, TURNS } from './feud';
import { createRng } from './rng';

/** 붙일 수 있는 값(냥) */
export const PRICES = [2, 3, 4, 5] as const;
/** 물건 하나를 들여온 값 */
export const COST = 2;
const CROWD = 6;

/** 버릇: 깎기 · 따라 하기 · 손님 몰이 · 기다리기 · 심술 */
export const HABITS = ['under', 'copy', 'crowd', 'late', 'spite'] as const;
export type Habit = (typeof HABITS)[number];

export interface Shopper {
  want: number;
  /** 낼 수 있는 값 3~5 */
  purse: number;
  /** 값이 같을 때 가는 쪽 */
  lean: 'me' | 'him';
  look: number;
}
export type Tags = readonly number[];
export interface Sale {
  to: 'me' | 'him' | null;
  paid: number;
}
export interface FeudGame {
  habits: readonly Habit[];
  crowds: Shopper[][];
  turn: number;
  mine: number;
  his: number;
  stock: number[];
  rival: number[];
  /** 지난 차례의 값표 */
  lastMine: number[] | null;
  lastHis: number[] | null;
  sales: Sale[];
}
export interface FeudSetup {
  seed: string;
  /** 물건 세 가지의 그림 */
  goods: readonly string[];
  /** 앞의 버릇으로 시작한다. 둘이면 셋째 차례부터 둘째 버릇으로 바꾼다 */
  habits: readonly Habit[];
}
/** 그 철의 몇째 날(0부터)의 버릇. 첫날은 하나, 다음 날부터는 도중에 바꾼다 */
export function habitsOn(seed: string, no: number, day: number): Habit[] {
  const rng = createRng(seed, 'feud', 'habit', no);
  const list = [...HABITS];
  for (let i = list.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return day === 0 ? [list[0]!] : [list[day * 2 - 1]!, list[day * 2]!];
}
/** 버릇을 바꾸는 차례 */
export const TURN_OVER = 2;

export function startFeud({ seed, habits }: Pick<FeudSetup, 'seed' | 'habits'>): FeudGame {
  const rng = createRng(seed, 'feud');
  return {
    habits,
    crowds: Array.from({ length: TURNS }, () => {
      const crowd = Array.from({ length: CROWD }, (_, i): Shopper => ({
        // 차례마다 유난히 많이 찾는 물건이 생긴다
        want: rng.int(0, GOODS - 1),
        purse: rng.int(3, 5),
        lean: i % 2 ? 'me' : 'him',
        look: rng.int(0, 5),
      }));
      return crowd.sort((a, b) => a.want - b.want);
    }),
    turn: 0,
    mine: 0,
    his: 0,
    stock: Array.from({ length: GOODS }, () => STOCK),
    rival: Array.from({ length: GOODS }, () => STOCK),
    lastMine: null,
    lastHis: null,
    sales: [],
  };
}

export const habitNow = (game: FeudGame): Habit =>
  game.habits[game.turn >= TURN_OVER ? game.habits.length - 1 : 0]!;

/** 넉살이 이번에 붙일 값표 */
export function hisTags(game: FeudGame): number[] {
  const { lastMine, stock, crowds, turn } = game;
  const wants = (g: number) => (crowds[turn] ?? []).filter((s) => s.want === g).length;
  const all = Array.from({ length: GOODS }, (_, g) => g);
  const top = (of: (g: number) => number) => all.reduce((a, g) => (of(g) > of(a) ? g : a), 0);
  switch (habitNow(game)) {
    case 'under':
      return all.map((g) => (lastMine ? Math.max(3, lastMine[g]! - 1) : 3));
    case 'copy':
      return all.map((g) => lastMine?.[g] ?? 3);
    case 'crowd': {
      const best = top(wants);
      return all.map((g) => (g === best ? 3 : 4));
    }
    case 'late':
      return all.map(() => (turn < TURN_OVER ? 4 : 3));
    case 'spite': {
      const most = top((g) => stock[g]!);
      return all.map((g) => (g === most ? 3 : 4));
    }
  }
}

/** 한 차례. 재고가 없는 쪽은 그 물건을 팔지 못한다 */
export function openStalls(game: FeudGame, tags: Tags): FeudGame {
  const crowd = game.crowds[game.turn];
  if (!crowd) return game;
  const his = hisTags(game);
  const stock = [...game.stock];
  const rival = [...game.rival];
  let mine = game.mine;
  let theirs = game.his;
  const sales = crowd.map(({ want, purse, lean }): Sale => {
    const a = stock[want]! > 0 && tags[want]! <= purse ? tags[want]! : Infinity;
    const b = rival[want]! > 0 && his[want]! <= purse ? his[want]! : Infinity;
    if (a === Infinity && b === Infinity) return { to: null, paid: 0 };
    if (a < b || (a === b && lean === 'me')) {
      stock[want]!--;
      mine += a - COST;
      return { to: 'me', paid: a };
    }
    rival[want]!--;
    theirs += b - COST;
    return { to: 'him', paid: b };
  });
  return {
    ...game,
    turn: game.turn + 1,
    mine,
    his: theirs,
    stock,
    rival,
    lastMine: [...tags],
    lastHis: his,
    sales,
  };
}

/** 그날을 이겼는지. 같으면 넉살이 우긴다 */
export const feudWon = (game: FeudGame): boolean | null =>
  game.turn < TURNS ? null : game.mine > game.his;
