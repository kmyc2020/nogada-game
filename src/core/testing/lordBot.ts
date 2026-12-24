/** 물의 주인과 겨루는 봇(M9-20a). 규칙의 난이도를 재고 시험하는 데 쓴다 */
import {
  canDo,
  COLS,
  isEdge,
  isRough,
  lordWon,
  neighbors,
  playLord,
  RAGE_MAX,
  ROWS,
  startLord,
  toEdge,
  type LordAct,
  type LordGame,
  type Way,
} from '../lordFight';
import type { LordRules } from '../../data/schema';
import { createRng } from '../rng';

/** 지금까지 본 것에 맞는 가장 짧은 되풀이로 다음을 짚는다. 뒤집은 뒤에는 거꾸로 읽는다 */
function guess(g: LordGame): Way | null {
  const p = g.rules.pattern;
  const turned = g.rules.turnAt > 0 && g.held >= g.rules.turnAt;
  const since = turned ? g.step : g.seen.length;
  const old = turned ? g.seen.slice(0, g.seen.length - since) : g.seen;
  if (turned) return since < old.length ? (old.at(-2 - (since % p)) ?? null) : null;
  return old.length >= p ? old[old.length - p]! : null;
}

export function wiseLord(g: LordGame): LordAct {
  if (g.stage === 0) {
    const way = guess(g);
    if (way === null) return g.watch > 0 ? { do: 'watch' } : { do: 'hold', way: 1 };
    return { do: 'hold', way };
  }
  if (g.stage === 1) {
    // 주인의 가장 짧은 길을 가장 많이 늘리는 칸을 막는다
    let best = -1;
    let top = -Infinity;
    for (let cell = 0; cell < COLS * ROWS; cell++) {
      if (!canDo(g, { do: 'block', cell })) continue;
      const far = toEdge([...g.blocks, cell]);
      const near = neighbors(g.fish).filter((n) => !g.blocks.includes(n) && n !== cell);
      const steps = near.map((n) => far[n]!).sort((a, b) => a - b);
      const score =
        far[g.fish] === Infinity
          ? 1e6
          : (steps[0] ?? 99) * 10 +
            Math.min(steps[1] ?? 20, 20) * 2 -
            steps.filter((s) => s === steps[0]).length +
            (isEdge(cell) ? 0.1 : 0);
      if (score > top) [top, best] = [score, cell];
    }
    return { do: 'block', cell: best };
  }
  // 숨이 거친지만 보인다. 가장 크게 오를 때를 셈해 넘칠 것 같으면 늦춘다
  const worst = isRough(g) ? 4 : 2;
  if (g.dist <= 3 || g.rage + worst < RAGE_MAX) return { do: 'reel' };
  if (g.dist <= 1) return { do: 'ease' };
  return { do: 'slack' };
}

/** 설렁설렁 하는 사람: 가끔 잊고, 바로 앞만 막고, 아슬아슬할 때까지 감는다 */
export function lazyLord(seed: string): (g: LordGame) => LordAct {
  const rng = createRng(seed, 'lazy');
  return (g) => {
    if (g.stage === 0)
      return rng.chance(0.25) ? { do: 'hold', way: rng.int(0, 2) as Way } : wiseLord(g);
    if (g.stage === 1) {
      if (rng.chance(0.5)) return wiseLord(g);
      const far = toEdge(g.blocks);
      const near = neighbors(g.fish).filter((n) => !g.blocks.includes(n));
      return { do: 'block', cell: near.sort((a, b) => far[a]! - far[b]!)[0]! };
    }
    if (g.dist <= 3 || g.rage < 7) return { do: 'reel' };
    return { do: 'slack' };
  };
}

export function wildLord(seed: string): (g: LordGame) => LordAct {
  const rng = createRng(seed, 'wild');
  return (g) => {
    if (g.stage === 0) return { do: 'hold', way: rng.int(0, 2) as Way };
    if (g.stage === 2) return rng.chance(0.7) ? { do: 'reel' } : { do: 'ease' };
    const open = [...Array(COLS * ROWS).keys()].filter((cell) => canDo(g, { do: 'block', cell }));
    return { do: 'block', cell: rng.pick(open)! };
  };
}

export function lordBout(rules: LordRules, seed: string, bot: (g: LordGame) => LordAct): LordGame {
  let g = startLord(rules, seed);
  for (let i = 0; i < 300 && lordWon(g) === null; i++) {
    const act = bot(g);
    if (!canDo(g, act)) throw new Error(`둘 수 없는 수: ${JSON.stringify(act)}`);
    g = playLord(g, act);
  }
  return g;
}
