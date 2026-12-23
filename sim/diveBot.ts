/**
 * 물질 봇(M6-04): 보이는 것만 보고 '지금 딸 만한 것'을 하나씩 고른다.
 * 돌무더기에서 무엇이 나올지는 모르므로 그 깊이의 평균값으로 친다. 올라갈 숨을 남겨 두고,
 * 더 딸 것이 없으면 올라간다. 숙련은 남기는 숨(spare)과 아무 데나 가는 실수(mistake)로 나타낸다.
 */
import type { DiveSite, GameData } from '../src/data';
import {
  moveCost,
  startDive,
  stepDive,
  type DiveMove,
  type DivePlan,
  type DiveResult,
  type DiveState,
} from '../src/core/jobs/dive';
import type { Rng } from '../src/core/rng';
import type { Profile } from './schema';

const DIRS: readonly [DiveMove, number, number][] = [
  ['D', 0, 1],
  ['L', -1, 0],
  ['R', 1, 0],
  ['U', 0, -1],
];

interface Reach {
  cost: number;
  moves: string;
}

/** 지금 자리에서 물속 칸마다 가장 적은 숨으로 가는 길 */
function reach(plan: DivePlan, s: DiveState): Map<number, Reach> {
  const at = (col: number, row: number) => row * plan.cols + col;
  const best = new Map<number, Reach>([[at(s.col, s.row), { cost: 0, moves: '' }]]);
  const queue = [at(s.col, s.row)];
  // 칸마다 새로 베끼지 않고 하나를 옮겨 쓴다
  const spot = { ...s };
  for (const i of queue) {
    const here = best.get(i)!;
    spot.col = i % plan.cols;
    spot.row = Math.floor(i / plan.cols);
    // 물 위로 나온 길은 거기서 끝난다(다시 들어가면 새 물질)
    if (spot.row === 0 && here.moves !== '' && s.row !== 0) continue;
    for (const [m, dx, dy] of DIRS) {
      const c = moveCost(plan, spot, m);
      if (c === null) continue;
      const j = at(spot.col + dx, spot.row + dy);
      const cost = here.cost + c;
      const old = best.get(j);
      if (old && old.cost <= cost) continue;
      best.set(j, { cost, moves: here.moves + m });
      queue.push(j);
    }
  }
  return best;
}

function wayUp(plan: DivePlan, s: DiveState): Reach | null {
  let best: Reach | null = null;
  for (const [i, r] of reach(plan, s)) if (i < plan.cols && (!best || r.cost < best.cost)) best = r;
  return best;
}

export function playDive(
  plan: DivePlan,
  data: GameData,
  skill: Profile['dive'],
  rng: Rng,
): DiveResult {
  const site = data.reefById[plan.siteId]!;
  const price = (id: string) => data.itemById[id]!.basePrice;
  const mean = (t: DiveSite['bands'][number]['piles']) =>
    t.reduce((n, e) => n + e.weight * price(e.item), 0) / t.reduce((n, e) => n + e.weight, 0);
  const pileValue = (row: number) =>
    mean(site.bands.find((b) => row >= b.depth[0] && row <= b.depth[1])!.piles);
  let s = startDive(plan);
  let moves = '';
  const go = (list: string) => {
    for (const m of list) {
      const step = stepDive(plan, s, m as DiveMove);
      if (!step) return;
      moves += m;
      s = step.state;
      if (step.surfaced || step.dropped) return;
    }
  };
  while (!s.over) {
    const options: { score: number; moves: string }[] = [];
    for (const [i, r] of reach(plan, s)) {
      const cell = s.cells[i]!;
      if (cell.kind === 'gate') {
        // 용궁 문(M8-07f): 숨이 절반 넘게 남게 갈 수 있으면 먼저 간다
        if (s.breath - r.cost > cell.need)
          options.push({ score: price(cell.item), moves: r.moves });
        continue;
      }
      if (cell.kind !== 'item' && cell.kind !== 'pile') continue;
      const dig = cell.kind === 'pile';
      const row = Math.floor(i / plan.cols);
      const cost = r.cost + (dig ? plan.digCost : 0);
      const there: DiveState = {
        ...s,
        col: i % plan.cols,
        row,
        // 하나 더 담았을 때 무거워지는 것까지 셈한다
        bag: [...s.bag, cell.item],
      };
      const back = wayUp(plan, there);
      if (!back || cost + back.cost + skill.spare > s.breath) continue;
      // 빛나는 것은 돌무더기 속에 있어도 보인다(M8-07a)
      const value = dig && plan.find?.at !== i ? pileValue(row) : price(cell.item);
      options.push({ score: value / (cost + 1), moves: r.moves + (dig ? 'P' : '') });
    }
    options.sort((a, b) => b.score - a.score);
    if (options.length > 0) {
      const pick = rng.chance(skill.mistake)
        ? options[rng.int(0, options.length - 1)]!
        : options[0]!;
      go(pick.moves);
    } else if (s.row > 0) go(wayUp(plan, s)?.moves ?? '');
    else break;
  }
  return { moves };
}
