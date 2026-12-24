/**
 * 주막 씨름판(M9-03, IDEAS 5가)의 규칙. 판과 함께 뒤에서 받는다.
 *
 * 밀고 들고 당기는 셈은 큰 장날 씨름(fairPlay)과 같다. 다른 것은 상대가 무엇을 걸지 정하는 **버릇**이고,
 * 버릇은 그 사람의 것이라 저녁이 바뀌어도 그대로다. 그래서 한 번 읽어 낸 사람은 다음에도 읽힌다.
 */
import type { InnRival, InnStyle } from '../data/schema';
import { BOUTS, TIP_OVER, type Answer, type Hold } from './fairPlay';
import { createRng } from './rng';

export interface InnSetup {
  seed: string;
  rival: Pick<InnRival, 'style' | 'hold' | 'turn' | 'hurt' | 'rest'>;
  /** 준비한 것 0~3 */
  edge: number;
}

export interface InnShow {
  /** null이면 몸짓이 보이지 않는다 */
  hold: Hold | null;
  /** 어깨를 들썩인다 */
  twitch: boolean;
  /** 숨을 고른다. 무엇이든 통한다 */
  tired: boolean;
  /** 하품한다. 숨을 고르는 것처럼 보일 뿐이다 */
  yawn: boolean;
}

export interface InnGame {
  setup: InnSetup;
  /** 오늘 이 상대의 첫 자세(판마다 다르다) */
  lean: number;
  power: number;
  maxPower: number;
  turn: number;
  won: number;
  lost: number;
  /** 이 판에서 지난 차례 */
  since: number;
  /** 지금까지 들썩인 횟수, 이 판에서 오뚝이처럼 다시 선 적이 있는지 */
  twitches: number;
  rose: boolean;
  show: InnShow;
  /** 이번에 정말로 걸 기술. 화면에는 보이지 않는다 */
  real: Hold | null;
  last: {
    real: Hold | null;
    show: InnShow;
    answer: Answer;
    hit: boolean;
    move: number;
    /** 넘어갈 뻔하다 다시 섰다 / 새 판이 시작됐다 */
    rose: boolean;
    fell: boolean;
  } | null;
  /** 이 판의 지난 차례들. 버릇을 읽는 실마리다 */
  past: { show: InnShow; real: Hold | null; answer: Answer }[];
}

const step = (hold: number, by: number): Hold => ((((hold + by) % 3) + 3) % 3) as Hold;
const open = (hold: Hold, twitch = false) => ({
  show: { hold, twitch, tired: false, yawn: false },
  real: hold,
});
const hidden = (real: Hold) => ({
  show: { hold: null, twitch: false, tired: false, yawn: false },
  real,
});
const REST = { show: { hold: null, twitch: false, tired: true, yawn: false }, real: null };

type Read = Pick<InnGame, 'setup' | 'turn' | 'since' | 'past' | 'twitches' | 'won' | 'lost'>;

/** 판막음 장사는 판마다 버릇을 바꾼다 */
const MIXED: readonly InnStyle[] = ['fixed', 'reverse', 'flip'];
export const styleNow = ({ setup, won, lost }: Read): InnStyle =>
  setup.rival.style === 'mix' ? MIXED[(won + lost) % MIXED.length]! : setup.rival.style;

/** 이 차례에 보이는 몸짓과 정말로 거는 기술 */
function nextMove(g: Read): Pick<InnGame, 'show' | 'real'> {
  const { hold: own, turn: dir, rest } = g.setup.rival;
  if (rest > 0 && g.since % rest === rest - 1) return REST;
  const rng = createRng(g.setup.seed, 'inn', g.turn);
  const any = rng.int(0, 2) as Hold;
  const moves = g.past.filter((p) => p.real !== null);
  const before = moves.at(-1);
  switch (styleNow(g)) {
    // 보이는 대로 건다
    case 'plain':
      return open(any);
    // 셋을 늘 같은 차례로 돈다. 한 번 걸러 등을 돌린다
    case 'cycle': {
      if (!before) return open(any);
      const real = step(before.real!, dir);
      return moves.length % 2 ? hidden(real) : open(real);
    }
    // 들썩이면 무엇을 하는 척하든 늘 제가 아끼는 기술이다
    case 'fixed': {
      if (!rng.chance(0.55)) return open(any);
      return { ...open(step(own, rng.int(1, 2)), true), real: own };
    }
    // 같은 기술을 꼭 두 번 건다. 두 번째는 숨긴다
    case 'twice':
      return moves.length % 2 ? hidden(before!.real!) : open(any);
    // 하품은 쉬는 게 아니다. 방금 건 것을 또 건다
    case 'yawn':
      return before && rng.chance(0.5)
        ? { show: { hold: null, twitch: false, tired: false, yawn: true }, real: before.real }
        : open(any);
    // 들썩이면 정말로 아무것도 모른다. 버티는 것이 답이다
    case 'heavy':
      return rng.chance(0.5) ? { ...open(any, true), real: step(any, rng.int(1, 2)) } : open(any);
    // 거꾸로: 들썩이면 진짜, 얌전하면 거짓
    case 'reverse': {
      if (rng.chance(0.45)) return open(any, true);
      return { ...open(any), real: step(any, dir) };
    }
    // 내가 방금 쓴 기술을 보고 고른다
    case 'mirror': {
      if (!before) return open(any);
      const mine = [...g.past].reverse().find((p) => p.answer !== 'brace')?.answer;
      return hidden(mine === undefined ? before.real! : step(mine as Hold, dir));
    }
    // 넘어갈 듯하면 한 번은 다시 선다. 들썩이면 속임수
    case 'bounce':
      return rng.chance(0.5) ? { ...open(any, true), real: step(any, dir) } : open(any);
    // 들썩일 때마다 속이는 쪽이 바뀐다
    case 'flip': {
      if (!rng.chance(0.55)) return open(any);
      return { ...open(any, true), real: step(any, g.twitches % 2 ? -dir : dir) };
    }
    // 한 번도 보여 주지 않는다. 차례로 돌다가 숨을 고르고 나면 거꾸로 돈다
    case 'dark': {
      if (!before) return open(any);
      const rests = g.past.length - moves.length;
      return hidden(step(before.real!, rests % 2 ? -dir : dir));
    }
    case 'mix':
      return open(any);
  }
}

export function startInn(setup: InnSetup): InnGame {
  const maxPower = 4 + Math.min(3, setup.edge);
  const start = {
    setup,
    lean: 0,
    power: maxPower,
    maxPower,
    turn: 0,
    won: 0,
    lost: 0,
    since: 0,
    twitches: 0,
    rose: false,
    last: null,
    past: [],
  };
  return { ...start, ...nextMove(start) };
}

export function grappleInn(game: InnGame, answer: Answer): InnGame {
  if (innWon(game) !== null) return game;
  if (answer !== 'brace' && game.power < 1) return game;
  const { setup, real, show } = game;
  const brace = answer === 'brace';
  const hit = !brace && (real === null || answer === real);
  const move = brace ? (real === null ? 0 : -1) : hit ? (real === null ? 3 : 2) : -setup.rival.hurt;
  const lean = game.lean + move;
  const rose = lean >= TIP_OVER && styleNow(game) === 'bounce' && !game.rose;
  const fell = Math.abs(lean) >= TIP_OVER && !rose;
  const next = {
    ...game,
    lean: fell ? 0 : rose ? 1 : lean,
    power: fell ? game.maxPower : Math.min(game.maxPower, brace ? game.power + 2 : game.power - 1),
    won: game.won + (fell && lean > 0 ? 1 : 0),
    lost: game.lost + (fell && lean < 0 ? 1 : 0),
    turn: game.turn + 1,
    since: fell ? 0 : game.since + 1,
    twitches: fell ? 0 : game.twitches + (show.twitch ? 1 : 0),
    rose: !fell && (game.rose || rose),
    last: { real, show, answer, hit, move, rose, fell },
    past: fell ? [] : [...game.past, { show, real, answer }],
  };
  return { ...next, ...nextMove(next) };
}

/** 세 판에서 두 판 먼저 */
export const innWon = (game: InnGame): boolean | null =>
  game.won >= BOUTS ? true : game.lost >= BOUTS ? false : null;
