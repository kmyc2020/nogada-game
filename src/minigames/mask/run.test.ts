import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import { getGameData } from '../../data';
import { findPath, type Point } from '../../world/walk';
import { clings, openRun, RUN, stepRun, type Run, type RunEvent } from './run';
import {
  BOTTLES,
  CHIEF,
  denOf,
  denWalk,
  gap,
  GATE,
  HALL,
  HOME,
  LAND,
  NECK,
  ROW,
  START,
} from './land';

const den = denOf(getGameData().fields.fields.find((f) => f.id === 'field.den')!);
const walk = denWalk(den);
const DT = 1000 / 60;
const STOPS: Point[] = [
  { x: NECK.x, y: NECK.y - 30 },
  { x: NECK.x, y: NECK.y + 50 },
  { x: GATE.x, y: GATE.y - 20 },
  { x: GATE.x, y: 1090 },
  HOME,
];
/** 곧장 달리며 솥뚜껑만 친다. ring: 언제 치나 */
function flee(seed: string, ring: (r: Run) => boolean) {
  const rng = createRng(seed, 1);
  const r = openRun({ x: CHIEF.x, y: CHIEF.y + 34 }, rng);
  const all: RunEvent[] = [];
  let k = 0;
  let path: Point[] = [];
  while (!r.over && r.t < 60_000) {
    if (gap(r.me, STOPS[k]!) < 24 && k < STOPS.length - 1) {
      k++;
      path = [];
    }
    if (path.length === 0) path = findPath(walk, r.me, STOPS[k]!) ?? [STOPS[k]!];
    while (path.length > 1 && gap(r.me, path[0]!) < 8) path.shift();
    const to = path[0]!;
    const d = Math.max(1, gap(r.me, to));
    all.push(
      ...stepRun(
        r,
        walk,
        { x: (to.x - r.me.x) / d, y: (to.y - r.me.y) / d, lid: ring(r), roll: false },
        rng,
        DT,
      ),
    );
  }
  return { r, all };
}
const often = (ring: (r: Run) => boolean) =>
  Array.from({ length: 60 }, (_, i) => flee(`run${i}`, ring));

describe('소굴의 땅', () => {
  it('시작에서 문·마당·길목·두목 앞까지 걸어서 닿는다', () => {
    let at: Point = START;
    for (const p of [LAND, GATE, ...ROW, HALL, NECK, ...BOTTLES, { x: CHIEF.x, y: CHIEF.y + 34 }]) {
      const path = findPath(walk, at, p);
      expect(path, `${p.x},${p.y}`).not.toBeNull();
      expect(gap(path!.at(-1)!, p)).toBeLessThan(14);
      at = p;
    }
  });
});
describe('달아나기', () => {
  it('⑧ 가만히 있으면 하나씩 매달려 다섯에 넘어진다', () => {
    const rng = createRng('still', 1);
    const r = openRun({ x: 500, y: 380 }, rng);
    const seen: number[] = [];
    while (!r.over && r.t < 20_000)
      for (const e of stepRun(r, walk, { x: 0, y: 0, lid: false, roll: false }, rng, DT))
        if (e.type === 'cling') seen.push(r.t);
    expect(r.over).toBe('fell');
    expect(clings(r)).toBe(RUN.fall);
    for (let i = 1; i < seen.length; i++)
      expect(seen[i]! - seen[i - 1]!).toBeGreaterThanOrEqual(RUN.every - 1);
  });
  it('⑨⑩ 뎅을 1.6초마다 치며 곧장 달리면 60번에 45번 넘게, 8~25초에 나간다', () => {
    const runs = often((r) => r.t >= r.lidReady);
    const won = runs.filter((o) => o.r.over === 'out');
    const ms = won.map((o) => o.r.t).sort((a, b) => a - b);
    expect(won.length, `${won.length}/60 ${ms[0]}~${ms.at(-1)}`).toBeGreaterThan(45);
    expect(ms[0]).toBeGreaterThan(8000);
    expect(ms.at(-1)).toBeLessThan(25_000);
  });
  it('안 치면 길목에서 못 나간다', () => {
    expect(often(() => false).filter((o) => o.r.over === 'out').length).toBeLessThan(6);
  });
  it('막는 것 셋과 샛길이 모두 나온다', () => {
    const types = new Set(flee('all', (r) => r.t >= r.lidReady).all.map((e) => e.type));
    for (const k of ['neck', 'barrel', 'bolt', 'astray', 'chief']) expect(types).toContain(k);
  });
});
