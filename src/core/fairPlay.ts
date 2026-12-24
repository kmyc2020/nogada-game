/**
 * 큰 장날 겨루기 네 가지의 규칙(M8-04, FUN §5.5). 판과 함께 뒤에서 받는다.
 *
 * - 모두 고르는 놀이다. 시간 제한도 돈 걸기도 없고, 같은 씨앗이면 같은 판이다.
 * - 먹거리와 배 젓기는 먼저 가장 잘한 답을 찾은 뒤 맞수를 그보다 조금 못하게 둔다. 그래서 이길 길이 늘 있다.
 * - 준비(edge 0~3)는 판을 조금 넉넉하게 해 준다. 이기고 지는 것은 고르는 솜씨가 정한다.
 */
import { createRng, type Rng } from './rng';

export type FairKind = 'cook' | 'race' | 'wrestle' | 'trade';

export interface FairSetup {
  seed: string;
  /** 0 이웃, 1 맞수 넉살, 2 고장 으뜸, 3 먼 고장의 명인 */
  level: number;
  /** 준비한 것 0~3 */
  edge: number;
}

const shuffled = <T>(rng: Rng, list: readonly T[]): T[] => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
};
const at = <T>(list: readonly T[], level: number): T => list[Math.min(level, list.length - 1)]!;

// ── 봄: 먹거리 겨루기 ──────────────────────────────────────

/** 맛 다섯 가지: 담백 · 달콤 · 매콤 · 향긋 · 고소 */
export const TASTES = 5;
export const PLATE = 3;

export interface Bite {
  taste: number;
  /** 좋은 정도 1~4 */
  q: number;
}
export interface Judge {
  loves: number;
  likes: number;
  hates: number;
}
export interface CookGame {
  tray: Bite[];
  judges: Judge[];
  /** 심사위원마다 맞수의 점수 */
  rival: number[];
  used: number[];
  /** 지금까지 낸 내 점수 */
  mine: number[];
}

/** 한 접시의 점수. 세 가지 맛이 모두 다르면 어울림 +3 */
export function plateScore(judge: Judge, plate: readonly Bite[]): number {
  let sum = 0;
  for (const b of plate)
    sum +=
      b.taste === judge.loves
        ? b.q * 3
        : b.taste === judge.likes
          ? b.q * 2
          : b.taste === judge.hates
            ? -2
            : b.q;
  const all = plate.length === PLATE && new Set(plate.map((b) => b.taste)).size === PLATE;
  return Math.max(0, sum + (all ? 3 : 0));
}

function triples(ids: readonly number[]): number[][] {
  const out: number[][] = [];
  for (let a = 0; a < ids.length; a++)
    for (let b = a + 1; b < ids.length; b++)
      for (let c = b + 1; c < ids.length; c++) out.push([ids[a]!, ids[b]!, ids[c]!]);
  return out;
}

/** 아홉 가지를 세 접시로 가장 잘 나눈 점수 */
function bestPlates(tray: readonly Bite[], judges: readonly Judge[]): number[] {
  let best: number[] = [0, 0, 0];
  let top = -1;
  const all = tray.map((_, i) => i);
  const score = (j: number, ids: readonly number[]) =>
    plateScore(
      judges[j]!,
      ids.map((i) => tray[i]!),
    );
  for (const a of triples(all)) {
    const rest = all.filter((i) => !a.includes(i));
    for (const b of triples(rest)) {
      const s = [score(0, a), score(1, b)];
      s.push(
        score(
          2,
          rest.filter((i) => !b.includes(i)),
        ),
      );
      const sum = s[0]! + s[1]! + s[2]!;
      if (sum > top) [top, best] = [sum, s];
    }
  }
  return best;
}

export function startCook({ seed, level, edge }: FairSetup): CookGame {
  const rng = createRng(seed, 'fair', 'cook');
  const tray: Bite[] = shuffled(rng, [0, 1, 2, 3, 4, 0, 1, 2, 3]).map((taste) => ({
    taste,
    q: rng.int(1, 3),
  }));
  const judges = Array.from({ length: 3 }, (): Judge => {
    const [loves, likes, hates] = shuffled(rng, [0, 1, 2, 3, 4]) as [number, number, number];
    return { loves, likes, hates };
  });
  const cut = at([0.66, 0.78, 0.86, 0.94], level);
  const rival = bestPlates(tray, judges).map((x) => Math.max(3, Math.round(x * cut)));
  // 준비한 만큼 재료가 좋아진다
  for (const i of shuffled(
    rng,
    tray.map((_, i) => i),
  ).slice(0, edge))
    tray[i]!.q++;
  return { tray, judges, rival, used: [], mine: [] };
}

export function servePlate(game: CookGame, picks: readonly number[]): CookGame {
  const judge = game.judges[game.mine.length];
  if (!judge || picks.length !== PLATE || new Set(picks).size !== PLATE) return game;
  if (picks.some((i) => !game.tray[i] || game.used.includes(i))) return game;
  const got = plateScore(
    judge,
    picks.map((i) => game.tray[i]!),
  );
  return { ...game, used: [...game.used, ...picks], mine: [...game.mine, got] };
}

/** 심사위원 셋 가운데 둘의 마음을 얻으면 이긴다. 점수가 같으면 내 접시다 */
export function cookWon(game: CookGame): boolean | null {
  const mine = game.mine.filter((x, i) => x >= game.rival[i]!).length;
  if (mine >= 2) return true;
  return game.mine.length - mine >= 2 ? false : null;
}

// ── 여름: 물놀이(배 젓기) ─────────────────────────────────

export type Water = 'calm' | 'flow' | 'rock';
export const LANES = 3;
export const RIVER = 22;
/** 앞으로 보이는 칸 */
export const SIGHT = 5;

export interface Boat {
  lane: number;
  pos: number;
  breath: number;
}
export interface RaceGame {
  /** water[pos][lane] */
  water: Water[][];
  me: Boat;
  maxBreath: number;
  turn: number;
  /** 차례마다 맞수 배의 자리 */
  rival: { lane: number; pos: number }[];
  /** 방금 바위에 부딪쳤나 */
  bumped: boolean;
}

export interface Stroke {
  /** 옮겨 갈 줄: -1·0·1 */
  side: number;
  hard: boolean;
}

export const STROKES: readonly Stroke[] = [false, true].flatMap((hard) =>
  [-1, 0, 1].map((side) => ({ side, hard })),
);

/** 힘껏은 두 칸(숨 2), 고르게는 한 칸(숨 +1). 물살에 닿으면 두 칸 더, 바위는 그 앞에서 멈추고 숨을 잃는다 */
export function rowBoat(
  water: readonly Water[][],
  maxBreath: number,
  boat: Boat,
  { side, hard }: Stroke,
): { boat: Boat; bumped: boolean } | null {
  const lane = boat.lane + side;
  if (lane < 0 || lane >= LANES || (hard && boat.breath < 2)) return null;
  let pos = boat.pos;
  let left = hard ? 2 : 1;
  let ridden = false;
  let bumped = false;
  while (left > 0 && pos < RIVER) {
    const next = pos + 1;
    const kind = water[next]?.[lane] ?? 'calm';
    if (kind === 'rock') {
      bumped = true;
      break;
    }
    pos = next;
    left--;
    if (kind === 'flow' && !ridden) {
      ridden = true;
      left += 2;
    }
  }
  const breath = boat.breath + (hard ? -2 : 1) - (bumped ? 1 : 0);
  // 바위 앞에 섰으면 옆줄로 비켜 갈 수 있다
  return {
    boat: { lane, pos: Math.min(RIVER, pos), breath: Math.max(0, Math.min(maxBreath, breath)) },
    bumped,
  };
}

/** 가장 빠른 길(차례마다의 자리). 폭을 넓혀 가며 찾는다 */
function fastest(water: readonly Water[][], maxBreath: number, from: Boat): Boat[] {
  const key = (b: Boat) => b.pos * 100 + b.lane * 10 + b.breath;
  const seen = new Set([key(from)]);
  let edge: Boat[][] = [[from]];
  while (edge.length) {
    const next: Boat[][] = [];
    for (const path of edge)
      for (const stroke of STROKES) {
        const got = rowBoat(water, maxBreath, path.at(-1)!, stroke);
        if (!got || seen.has(key(got.boat))) continue;
        const line = [...path, got.boat];
        if (got.boat.pos >= RIVER) return line;
        seen.add(key(got.boat));
        next.push(line);
      }
    edge = next;
  }
  return [from];
}

export function startRace({ seed, level, edge }: FairSetup): RaceGame {
  const rng = createRng(seed, 'fair', 'race');
  const water: Water[][] = [];
  let open = 1;
  for (let pos = 0; pos <= RIVER; pos++) {
    const row: Water[] = Array.from({ length: LANES }, () => 'calm');
    if (pos >= 2 && pos < RIVER) {
      // 늘 한 줄은 뚫려 있고, 그 줄은 한 칸씩만 옮겨 간다
      open = Math.max(0, Math.min(LANES - 1, open + rng.int(-1, 1)));
      for (let lane = 0; lane < LANES; lane++) {
        const x = rng.next();
        if (lane !== open && x < 0.4 && water[pos - 1]![open] !== 'rock') row[lane] = 'rock';
        else if (x > 0.84) row[lane] = 'flow';
      }
    }
    water.push(row);
  }
  const base = 4;
  const from: Boat = { lane: 1, pos: 0, breath: base };
  const path = fastest(water, base, from);
  // 맞수는 가장 빠른 길보다 몇 차례 늦는다
  const late = at([4, 3, 2, 1], level);
  const turns = path.length - 1 + late;
  const rival = Array.from({ length: turns + 1 }, (_, t) => {
    const b = path[Math.round((t * (path.length - 1)) / turns)]!;
    return { lane: b.lane, pos: b.pos };
  });
  const maxBreath = base + edge;
  return { water, me: { ...from, breath: maxBreath }, maxBreath, turn: 0, rival, bumped: false };
}

export function row(game: RaceGame, stroke: Stroke): RaceGame {
  if (raceWon(game) !== null) return game;
  const got = rowBoat(game.water, game.maxBreath, game.me, stroke);
  if (!got) return game;
  return { ...game, me: got.boat, bumped: got.bumped, turn: game.turn + 1 };
}

export const rivalBoat = (game: RaceGame) =>
  game.rival[Math.min(game.turn, game.rival.length - 1)]!;

/** 같이 닿으면 내가 이긴다 */
export function raceWon(game: RaceGame): boolean | null {
  if (game.me.pos >= RIVER) return true;
  return rivalBoat(game).pos >= RIVER ? false : null;
}

// ── 가을: 씨름 ────────────────────────────────────────────

/** 상대가 거는 기술: 밀기 · 들기 · 당기기 */
export type Hold = 0 | 1 | 2;
/** 내 기술. i번 기술은 상대의 i번 기술에 통한다: 흘리기 · 다리 걸기 · 밀어붙이기. 버티기는 숨을 고른다 */
export type Answer = Hold | 'brace';

export const TIP_OVER = 5;
export const BOUTS = 2;
/** 버릇: 눈속임 뒤에 나오는 진짜가 보이는 것의 다음(+1)인지 그 앞(-1)인지. 상대마다 하나로 정해져 있다 */
export type Habit = 1 | 2;

export interface WrestleGame {
  setup: FairSetup;
  habit: Habit;
  /** +면 상대가 기운 것 */
  lean: number;
  power: number;
  maxPower: number;
  turn: number;
  won: number;
  lost: number;
  /** 지금 보이는 몸짓. tired면 숨을 고르는 중이라 무엇이든 통한다 */
  show: { hold: Hold; twitch: boolean; tired: boolean };
  /** 방금 일어난 일 */
  last: { real: Hold | null; answer: Answer; hit: boolean; move: number } | null;
}

/** 이 차례에 상대가 정말로 거는 기술. 어깨를 들썩이면 눈속임일 때가 많다 */
function moveOf(setup: FairSetup, habit: Habit, turn: number) {
  const rng = createRng(setup.seed, 'fair', 'wrestle', turn);
  const hold = rng.int(0, 2) as Hold;
  const tired = turn % 5 === 4;
  const twitch = !tired && rng.chance(at([0.2, 0.4, 0.55, 0.65], setup.level));
  const feint = twitch && rng.chance(0.8);
  return { hold, tired, twitch, real: (feint ? (hold + habit) % 3 : hold) as Hold };
}

const showing = (setup: FairSetup, habit: Habit, turn: number): WrestleGame['show'] => {
  const { hold, tired, twitch } = moveOf(setup, habit, turn);
  return { hold, tired, twitch };
};

export function startWrestle(setup: FairSetup): WrestleGame {
  const habit = createRng(setup.seed, 'fair', 'habit').int(1, 2) as Habit;
  const maxPower = 4 + Math.min(2, setup.edge);
  return {
    setup,
    habit,
    lean: setup.edge >= 3 ? 1 : 0,
    power: maxPower,
    maxPower,
    turn: 0,
    won: 0,
    lost: 0,
    show: showing(setup, habit, 0),
    last: null,
  };
}

export function grapple(game: WrestleGame, answer: Answer): WrestleGame {
  if (wrestleWon(game) !== null) return game;
  if (answer !== 'brace' && game.power < 1) return game;
  const { setup, habit, turn } = game;
  const now = moveOf(setup, habit, turn);
  const brace = answer === 'brace';
  const hit = !brace && (now.tired || answer === now.real);
  const hurt = at([1, 2, 2, 3], setup.level);
  const move = brace ? (now.tired ? 0 : -1) : hit ? (now.tired ? 3 : 2) : -hurt;
  const power = Math.min(game.maxPower, brace ? game.power + 2 : game.power - 1);
  const lean = game.lean + move;
  const over = Math.abs(lean) >= TIP_OVER;
  return {
    ...game,
    lean: over ? 0 : lean,
    power: over ? game.maxPower : power,
    won: game.won + (lean >= TIP_OVER ? 1 : 0),
    lost: game.lost + (lean <= -TIP_OVER ? 1 : 0),
    turn: turn + 1,
    show: showing(setup, habit, turn + 1),
    last: { real: now.tired ? null : now.real, answer, hit, move },
  };
}

/** 세 판에서 두 판 먼저 */
export const wrestleWon = (game: WrestleGame): boolean | null =>
  game.won >= BOUTS ? true : game.lost >= BOUTS ? false : null;

// ── 겨울: 장사 겨루기 ─────────────────────────────────────

/** 값 세 가지: 싸게 · 제값 · 비싸게 */
export const PRICES = [10, 16, 24] as const;
export const GOODS = 3;
export const BUYERS = 9;

export interface Buyer {
  want: number;
  look: number;
  /** 낼 수 있는 가장 높은 값 0~2 */
  purse: number;
  /** 주머니가 두둑해 보이나. 두둑하면 1~2, 얇으면 0~1 */
  rich: boolean;
  /** 맞수의 단골이면 값이 같을 때 맞수에게 간다 */
  regular: boolean;
  /** 맞수가 정말로 받는 값 0~2. 팔고 난 뒤에야 보인다 */
  rival: number;
  /** 맞수가 외치는 값 0~2 */
  call: number;
  /** 헛기침. 하면 외친 값이 허풍일 때가 많다 */
  cough: boolean;
}
export interface TradeGame {
  /** 허풍 버릇: 외친 값보다 한 칸 싸게(-1), 비싸게(+1). 한 맞수에게서 늘 같다 */
  habit: -1 | 1;
  buyers: Buyer[];
  turn: number;
  stock: number[];
  /** 남은 덤. 얹으면 한 칸 싼 값처럼 보인다 */
  extras: number;
  /** 주머니 속까지 알아보는 손님 수(소문) */
  known: number;
  mine: number;
  rival: number;
  last: { to: 'me' | 'rival' | 'none'; paid: number } | null;
}
export type Offer = { price: number; extra: boolean } | 'pass';

const COUGH = [0.25, 0.45, 0.6, 0.7];
/** 외치는 값의 비중(싸게 · 제값 · 비싸게). 맞수도 손님의 주머니를 보고 부른다 */
const CALLS = { thin: [5, 5, 1], rich: [1, 5, 4] };
const HEAD_START = [25, 32, 38, 42];

export function startTrade({ seed, level, edge }: FairSetup): TradeGame {
  const rng = createRng(seed, 'fair', 'trade');
  const habit = rng.chance(0.5) ? 1 : -1;
  const buyers = Array.from({ length: BUYERS }, (_, i): Buyer => {
    const rich = rng.chance(0.5);
    const cough = rng.chance(at(COUGH, level));
    const call = rng.weightedIndex(rich ? CALLS.rich : CALLS.thin);
    const real = call + (cough && rng.chance(0.85) ? habit : 0);
    return {
      want: i % GOODS,
      look: rng.int(0, 5),
      rich,
      purse: (rich ? 1 : 0) + rng.int(0, 1),
      regular: rng.chance(at([0.15, 0.3, 0.4, 0.5], level)),
      rival: Math.max(0, Math.min(2, real)),
      call,
      cough,
    };
  });
  return {
    habit,
    buyers: shuffled(rng, buyers),
    turn: 0,
    stock: [2, 2, 2],
    extras: 2 + Math.min(2, edge),
    known: edge >= 3 ? 3 : 0,
    mine: 0,
    // 솜씨 좋은 맞수는 아침부터 팔고 있었다
    rival: at(HEAD_START, level),
    last: null,
  };
}

export function offer(game: TradeGame, choice: Offer): TradeGame {
  const b = game.buyers[game.turn];
  if (!b) return game;
  const next = { ...game, turn: game.turn + 1 };
  if (choice !== 'pass') {
    if (!game.stock[b.want] || (choice.extra && game.extras < 1)) return game;
    if (choice.extra) next.extras--;
    const feels = choice.price - (choice.extra ? 1 : 0);
    if (feels <= b.purse && (feels < b.rival || (feels === b.rival && !b.regular))) {
      const paid = PRICES[choice.price]!;
      next.mine += paid;
      next.stock = game.stock.map((n, i) => (i === b.want ? n - 1 : n));
      next.last = { to: 'me', paid };
      return next;
    }
  }
  if (b.rival <= b.purse) {
    const paid = PRICES[b.rival]!;
    next.rival += paid;
    next.last = { to: 'rival', paid };
  } else next.last = { to: 'none', paid: 0 };
  return next;
}

export const tradeWon = (game: TradeGame): boolean | null =>
  game.turn < game.buyers.length ? null : game.mine >= game.rival;
