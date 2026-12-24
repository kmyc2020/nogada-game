/** 큰 장날 겨루기를 두는 봇 셋: 아무거나 / 보통(눈에 보이는 대로) / 꼼꼼(버릇과 앞날까지) */
import {
  cookWon,
  grapple,
  offer,
  plateScore,
  PRICES,
  raceWon,
  RIVER,
  row,
  rowBoat,
  servePlate,
  SIGHT,
  startCook,
  startRace,
  startTrade,
  startWrestle,
  STROKES,
  tradeWon,
  wrestleWon,
  type Boat,
  type Buyer,
  type FairKind,
  type FairSetup,
  type Hold,
  type Offer,
  type RaceGame,
  type TradeGame,
} from '../src/core/fairPlay';
import { createRng, type Rng } from '../src/core/rng';

export type Skill = 'random' | 'casual' | 'careful';

function cook(setup: FairSetup, skill: Skill, rng: Rng) {
  let g = startCook(setup);
  while (cookWon(g) === null) {
    const judge = g.judges[g.mine.length]!;
    const free = g.tray.map((_, i) => i).filter((i) => !g.used.includes(i));
    const all: number[][] = [];
    for (const a of free)
      for (const b of free) for (const c of free) if (a < b && b < c) all.push([a, b, c]);
    const score = (ids: number[]) =>
      plateScore(
        judge,
        ids.map((i) => g.tray[i]!),
      );
    let best = rng.pick(all)!;
    if (skill === 'casual') best = all.reduce((x, y) => (score(y) > score(x) ? y : x));
    if (skill === 'careful') {
      // 이기는 접시 가운데 남은 심사위원에게 가장 좋은 재료를 남기는 것
      const need = g.rival[g.mine.length]!;
      const rest = g.judges.slice(g.mine.length + 1);
      const keep = (ids: number[]) => {
        const left = free.filter((i) => !ids.includes(i));
        let ok = score(ids) >= need ? 1 : 0;
        rest.forEach((j, k) => {
          let top = 0;
          for (const a of left)
            for (const b of left)
              for (const c of left)
                if (a < b && b < c)
                  top = Math.max(
                    top,
                    plateScore(
                      j,
                      [a, b, c].map((i) => g.tray[i]!),
                    ),
                  );
          ok += Math.min(1.2, top / g.rival[g.mine.length + 1 + k]!);
        });
        return ok;
      };
      best = all.reduce((x, y) => (keep(y) > keep(x) ? y : x));
    }
    g = servePlate(g, best);
  }
  return cookWon(g)!;
}

/** 보이는 만큼만 앞을 보고 가장 멀리 가는 수 */
function look(g: RaceGame, boat: Boat, depth: number): number {
  if (depth === 0 || boat.pos >= RIVER) return boat.pos + boat.breath * 0.3 + depth * 2;
  let best = -1;
  for (const s of STROKES) {
    const got = rowBoat(g.water, g.maxBreath, boat, s);
    if (got) best = Math.max(best, look(g, got.boat, depth - 1));
  }
  return best;
}
function race(setup: FairSetup, skill: Skill, rng: Rng) {
  let g = startRace(setup);
  while (raceWon(g) === null) {
    const can = STROKES.filter((s) => rowBoat(g.water, g.maxBreath, g.me, s));
    let pick = rng.pick(can)!;
    if (skill !== 'random') {
      const depth = skill === 'casual' ? 0 : Math.min(2, SIGHT);
      const value = (s: (typeof STROKES)[number]) =>
        look(g, rowBoat(g.water, g.maxBreath, g.me, s)!.boat, depth);
      pick = can.reduce((x, y) => (value(y) > value(x) ? y : x));
    }
    g = row(g, pick);
  }
  return raceWon(g)!;
}

function wrestle(setup: FairSetup, skill: Skill, rng: Rng) {
  let g = startWrestle(setup);
  let habit: 1 | 2 | null = null;
  while (wrestleWon(g) === null) {
    const { hold, twitch, tired } = g.show;
    let a: Hold | 'brace' = rng.pick([0, 1, 2, 'brace'] as const)!;
    if (skill === 'casual') a = hold;
    if (skill === 'careful')
      a = tired || !twitch ? hold : habit ? (((hold + habit) % 3) as Hold) : 'brace';
    if (g.power < 1) a = 'brace';
    g = grapple(g, a);
    const real = g.last?.real;
    if (twitch && real != null && real !== hold) habit = ((real - hold + 3) % 3) as 1 | 2;
  }
  return wrestleWon(g)!;
}

function trade(setup: FairSetup, skill: Skill, rng: Rng) {
  let g = startTrade(setup);
  let habit = 0;
  while (tradeWon(g) === null) {
    const b = g.buyers[g.turn]!;
    g = offer(g, price(g, skill, rng, habit));
    if (b.rival !== b.call) habit = b.rival - b.call;
  }
  return tradeWon(g)!;
}
/** 맞수가 정말로 받을 값의 가능성. 버릇을 알면 그쪽으로 기운다 */
function guess(b: Buyer, habit: number): [number, number][] {
  if (!b.cough) return [[b.call, 1]];
  const lie = (h: number) => Math.max(0, Math.min(2, b.call + h));
  return habit
    ? [
        [b.call, 0.15],
        [lie(habit), 0.85],
      ]
    : [
        [b.call, 0.15],
        [lie(-1), 0.425],
        [lie(1), 0.425],
      ];
}
function price(g: TradeGame, skill: Skill, rng: Rng, habit: number): Offer {
  const b = g.buyers[g.turn]!;
  if (!g.stock[b.want]) return 'pass';
  if (skill === 'random') return { price: rng.int(0, 2), extra: g.extras > 0 && rng.chance(0.3) };
  if (skill === 'casual') return { price: b.call, extra: b.regular && g.extras > 0 };
  const purses = g.known > g.turn ? [b.purse] : b.rich ? [1, 2] : [0, 1];
  const later = g.buyers.slice(g.turn + 1).filter((x) => x.want === b.want).length;
  /** 내가 번 돈에서 맞수가 번 돈을 뺀 것의 기댓값 */
  const value = (o: Offer) => {
    let v = 0;
    for (const purse of purses)
      for (const [his, chance] of guess(b, habit)) {
        const feels = o === 'pass' ? 9 : o.price - +o.extra;
        const mine = feels <= purse && (feels < his || (feels === his && !b.regular));
        const got = mine
          ? PRICES[(o as { price: number }).price]!
          : his <= purse
            ? -PRICES[his]!
            : 0;
        v += (got - (mine && later >= g.stock[b.want]! ? 10 : 0)) * (chance / purses.length);
      }
    return v - (o !== 'pass' && o.extra ? 5 : 0);
  };
  const all: Offer[] = ['pass'];
  for (const p of [0, 1, 2])
    for (const extra of [false, true]) if (!extra || g.extras) all.push({ price: p, extra });
  return all.reduce((x, y) => (value(y) > value(x) ? y : x));
}

export const playFair = (kind: FairKind, setup: FairSetup, skill: Skill): boolean =>
  ({ cook, race, wrestle, trade })[kind](setup, skill, createRng(setup.seed, 'bot'));
