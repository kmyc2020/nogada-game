/** 나무 넘기기(M9-82): 대패를 이기면 배운다. 나무 앞에서 공격하면 내가 미는 쪽으로 쓰러져 깔아뭉개고 다리가 된다 */
import type { FieldDef as FieldMap } from '../../data';
import { paletteOf } from '../../world/art';
import { groundAt, type Point } from '../../world/walk';

type Ctx = CanvasRenderingContext2D;
type Prop = FieldMap['props'][number];

/** near·turn = 이만큼 가깝고 이만큼 앞에 있어야 넘긴다. 길이와 폭은 손으로 정한 목표 */
export const FELL = { near: 48, turn: 1.75, len: 132, wide: 20, fallMs: 620 } as const;

export interface Felled {
  tree: Prop;
  dir: number;
  at: number;
  landed: boolean;
}

/** 앞에 있어 넘길 수 있는 나무 */
export function treeAhead(
  props: readonly Prop[],
  gone: ReadonlySet<Prop>,
  feet: Point,
  dir: number,
): Prop | null {
  let best: Prop | null = null;
  let bestD: number = FELL.near;
  for (const p of props) {
    if ((p.kind !== 'tree' && p.kind !== 'pine') || gone.has(p)) continue;
    const d = Math.hypot(p.x - feet.x, p.y - feet.y);
    if (d >= bestD) continue;
    const off = Math.atan2(p.y - feet.y, p.x - feet.x) - dir;
    if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > FELL.turn) continue;
    best = p;
    bestD = d;
  }
  return best;
}

/** 쓰러지는 줄에 들었나 */
export function underTree(tree: Point, dir: number, p: Point, radius: number): boolean {
  const [dx, dy] = [p.x - tree.x, p.y - tree.y];
  const along = dx * Math.cos(dir) + dy * Math.sin(dir);
  const across = Math.abs(dy * Math.cos(dir) - dx * Math.sin(dir));
  return along > 0 && along < FELL.len + radius && across < FELL.wide + radius;
}

/** 물 위로 쓰러진 만큼 걸어 다니는 땅이 된다 */
export function bridgeOf(map: FieldMap, tree: Point, dir: number): FieldMap['areas'] {
  const half = 18;
  const out: FieldMap['areas'] = [];
  for (let d = 0; d <= FELL.len; d += 8) {
    const x = Math.round(tree.x + Math.cos(dir) * d);
    const y = Math.round(tree.y + Math.sin(dir) * d);
    if (groundAt(map, x, y) === 'sea')
      out.push({ kind: 'pier', x: x - half, y: y - half, w: half * 2, h: half * 2 });
  }
  return out;
}

/** 쓰러질 자리를 땅에 미리 보여 준다 */
export function drawFellAim(g: Ctx, tree: Point, dir: number, now: number): void {
  g.save();
  g.translate(tree.x, tree.y);
  g.rotate(dir);
  g.fillStyle = 'rgba(255,214,60,0.26)';
  g.strokeStyle = '#ffd43b';
  g.lineWidth = 3;
  g.setLineDash([10, 7]);
  g.lineDashOffset = -now / 40;
  g.beginPath();
  g.roundRect(8, -FELL.wide, FELL.len - 8, FELL.wide * 2, 14);
  g.fill();
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = '#ffd43b';
  g.beginPath();
  g.moveTo(FELL.len + 12, 0);
  g.lineTo(FELL.len - 6, -13);
  g.lineTo(FELL.len - 6, 13);
  g.fill();
  g.restore();
}

/** 줄기에서 옆으로 뻗은 가지: 밑동에서의 거리, 쪽, 길이 */
const BOUGHS = [
  [46, 1, 20],
  [60, -1, 24],
  [76, 1, 26],
  [90, -1, 26],
  [102, 1, 22],
] as const;

/** 밑동과 쓰러지는(쓰러진) 나무. 서 있는 나무를 땅 쪽으로 눕힌다 */
export function drawFelled(g: Ctx, f: Felled, season: string, now: number, calm: boolean): void {
  const { tree, dir } = f;
  const t = f.landed || calm ? 1 : Math.min(1, (now - f.at) / FELL.fallMs);
  // 버티며 떨다가 갑자기 넘어간다
  const lean = (t ** 2.6 * Math.PI) / 2;
  const shake = t < 1 ? Math.sin(t * 46) * (1 - t) * 1.6 : 0;
  const tall = 56 + (FELL.len - 56) * Math.sin(lean);
  const flat = tall * Math.sin(lean);
  const tipX = Math.cos(dir) * flat + shake;
  const tipY = Math.sin(dir) * flat - tall * Math.cos(lean);
  const len = Math.hypot(tipX, tipY);
  const bark = tree.kind === 'pine' ? '#6d5135' : '#7a5a3a';
  const down = Math.sin(lean);
  g.save();
  g.translate(tree.x, tree.y);
  // 땅에 누운 그림자
  g.save();
  g.rotate(dir);
  g.fillStyle = `rgba(40,50,30,${0.24 * down})`;
  g.beginPath();
  g.ellipse(flat * 0.55, 5, flat * 0.52, 15, 0, 0, 7);
  g.fill();
  g.restore();
  g.translate(0, -4);
  g.rotate(Math.atan2(tipY, tipX) + Math.PI / 2);
  g.scale(1, Math.max(0.12, len / tall));
  // 줄기는 밑동에서 조금 떨어져 부러져 있다
  g.fillStyle = bark;
  g.fillRect(-5, -tall + 36, 10, tall - 36 - 10 * down);
  g.fillStyle = 'rgba(255,235,200,0.28)';
  g.fillRect(-3, -tall + 38, 3, tall - 52);
  g.strokeStyle = bark;
  g.lineWidth = 3;
  const pal = paletteOf(season);
  const leaf = tree.kind === 'pine' ? pal.pine : pal.leaf;
  for (const [at, side, long] of BOUGHS) {
    const [x, y] = [side * long * down, -at - long * 0.5 * down];
    if (at > tall - 14) continue;
    g.beginPath();
    g.moveTo(0, -at);
    g.lineTo(x, y);
    g.stroke();
    g.fillStyle = leaf;
    g.beginPath();
    g.arc(x, y, 9 * down, 0, 7);
    g.arc(x + side * 6, y + 7, 7 * down, 0, 7);
    g.fill();
  }
  g.fillStyle = leaf;
  g.beginPath();
  if (tree.kind === 'pine')
    for (let i = 0; i < 3; i++) {
      const [w, by] = [18 - i * 4, 44 - i * 13 - tall];
      g.moveTo(-w, by);
      g.lineTo(0, by - 20);
      g.lineTo(w, by);
    }
  else {
    g.arc(0, 24 - tall, 19, 0, 7);
    g.arc(-9, 18 - tall, 12, 0, 7);
    g.arc(9, 17 - tall, 12, 0, 7);
    g.arc(0, 11 - tall, 11, 0, 7);
  }
  g.fill();
  g.restore();
  // 밑동
  g.fillStyle = bark;
  g.beginPath();
  g.roundRect(tree.x - 9, tree.y - 9, 18, 12, 3);
  g.fill();
  g.fillStyle = '#e6c48f';
  g.beginPath();
  g.ellipse(tree.x, tree.y - 9, 9, 5, 0, 0, 7);
  g.fill();
  g.strokeStyle = '#b98a55';
  g.lineWidth = 1.2;
  g.beginPath();
  g.ellipse(tree.x, tree.y - 9, 4.5, 2.4, 0, 0, 7);
  g.stroke();
}
