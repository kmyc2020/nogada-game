/**
 * 마을 걷기 규칙 (MV-01, PLAN §4.7) — 순수 함수.
 * 지도(`maps.json`)를 잔 칸으로 나눠 설 수 있는 곳을 미리 구하고, 길찾기와 미끄러지는 걸음을 계산한다.
 */
import type { Place, RegionMap } from '../data';

export interface Point {
  x: number;
  y: number;
}

/** 걷는 데 필요한 땅. 마을과 필드가 함께 쓴다 */
export type Land = Pick<RegionMap, 'width' | 'height' | 'areas' | 'places' | 'props'>;

export interface WalkMap<D extends Land = RegionMap> {
  def: D;
  cols: number;
  rows: number;
  /** 1이면 그 칸 가운데에 설 수 없다 */
  blocked: Uint8Array;
  radius: number;
}

export const CELL = 10;

/** 몸으로 막는 그림. 나머지(고갯길·샛길·낚시 자리)는 밟고 지나간다 */
const SOLID_ART = new Set<Place['art']['kind']>([
  'house',
  'hall',
  'shop',
  'bank',
  'stall',
  'cart',
  'wagon',
  'board',
  'pile',
  'sky',
  'farm',
  'yard',
  'cave',
  'lighthouse',
  'hearth',
  'waystone',
  'stage',
  'spa',
  'ice',
  'icecave',
  'ridge',
  'sled',
  'skiff',
  'ring',
  'tower',
  'masters',
]);
/** 줄기만 막는 소품과 그 크기 */
const PROP_RADIUS: Partial<Record<RegionMap['props'][number]['kind'], number>> = {
  tree: 6,
  pine: 6,
  rock: 9,
  well: 13,
  pagoda: 12,
  spike: 9,
  crystal: 8,
  tent: 20,
  stake: 12,
  crate: 10,
};

/** 땅: 마지막에 적힌 것이 위에 있다. 비탈과 바다에는 설 수 없다 */
export function groundAt(def: Pick<Land, 'areas'>, x: number, y: number): string {
  let kind = 'grass';
  for (const a of def.areas)
    if (x >= a.x && x <= a.x + a.w && y >= a.y && y <= a.y + a.h) kind = a.kind;
  return kind;
}

/** 몸 반지름을 생각해 이 자리에 설 수 있는지(정밀) */
export function canStand(def: Land, x: number, y: number, r: number): boolean {
  if (x < r || y < r || x > def.width - r || y > def.height - r) return false;
  for (const [dx, dy] of [
    [0, 0],
    [-r, 0],
    [r, 0],
    [0, -r],
    [0, r],
  ] as const) {
    const g = groundAt(def, x + dx, y + dy);
    if (g === 'hill' || g === 'sea' || g === 'sky') return false;
  }
  for (const p of def.places) {
    if (!SOLID_ART.has(p.art.kind)) continue;
    const { x: ax, y: ay, w, h } = p.art;
    if (x > ax - r && x < ax + w + r && y > ay - r && y < ay + h + r * 0.6) return false;
  }
  for (const p of def.props) {
    const pr = PROP_RADIUS[p.kind];
    if (pr !== undefined && Math.hypot(p.x - x, (p.y - y) * 1.4) < pr + r) return false;
  }
  return true;
}

export function buildWalkMap<D extends Land>(def: D, radius: number): WalkMap<D> {
  const cols = Math.ceil(def.width / CELL);
  const rows = Math.ceil(def.height / CELL);
  const blocked = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      if (!canStand(def, (c + 0.5) * CELL, (r + 0.5) * CELL, radius)) blocked[r * cols + c] = 1;
  return { def, cols, rows, blocked, radius };
}

const cellOf = (map: WalkMap<Land>, p: Point) => ({
  c: Math.min(map.cols - 1, Math.max(0, Math.floor(p.x / CELL))),
  r: Math.min(map.rows - 1, Math.max(0, Math.floor(p.y / CELL))),
});
const centerOf = (map: WalkMap<Land>, i: number): Point => ({
  x: ((i % map.cols) + 0.5) * CELL,
  y: (Math.floor(i / map.cols) + 0.5) * CELL,
});

/** 가장 가까운, 설 수 있는 칸(지붕이나 바다를 눌러도 그 근처까지 간다) */
export function nearestFree(map: WalkMap<Land>, p: Point): number | null {
  const { c, r } = cellOf(map, p);
  let best: number | null = null;
  let bestD = Infinity;
  const limit = Math.max(map.cols, map.rows);
  for (let ring = 0; ring <= limit; ring++) {
    if (best !== null && (ring - 1) * CELL > bestD) break;
    for (let dr = -ring; dr <= ring; dr++)
      for (let dc = -ring; dc <= ring; dc++) {
        if (Math.max(Math.abs(dr), Math.abs(dc)) !== ring) continue;
        const rr = r + dr;
        const cc = c + dc;
        if (rr < 0 || cc < 0 || rr >= map.rows || cc >= map.cols) continue;
        const i = rr * map.cols + cc;
        if (map.blocked[i]) continue;
        const q = centerOf(map, i);
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
  }
  return best;
}

/** 두 점 사이를 곧장 걸어갈 수 있는지 */
export function clearLine(map: WalkMap<Land>, a: Point, b: Point): boolean {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (CELL / 2)));
  for (let i = 0; i <= n; i++) {
    const { c, r } = cellOf(map, {
      x: a.x + ((b.x - a.x) * i) / n,
      y: a.y + ((b.y - a.y) * i) / n,
    });
    if (map.blocked[r * map.cols + c]) return false;
  }
  return true;
}

const NEIGHBORS = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
] as const;

/** 길찾기(A*). 갈 수 없는 곳이면 null. 돌려주는 길에는 출발점이 없다 */
export function findPath(map: WalkMap<Land>, from: Point, to: Point): Point[] | null {
  const start = nearestFree(map, from);
  const goal = nearestFree(map, to);
  if (start === null || goal === null) return null;
  const n = map.cols * map.rows;
  const g = new Float64Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const done = new Uint8Array(n);
  const gc = goal % map.cols;
  const gr = Math.floor(goal / map.cols);
  const h = (i: number) => {
    const dc = Math.abs((i % map.cols) - gc);
    const dr = Math.abs(Math.floor(i / map.cols) - gr);
    return Math.max(dc, dr) + (Math.SQRT2 - 1) * Math.min(dc, dr);
  };
  // 작은 힙
  const heap: [number, number][] = [];
  const push = (f: number, i: number) => {
    heap.push([f, i]);
    let k = heap.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (heap[p]![0] <= heap[k]![0]) break;
      [heap[p], heap[k]] = [heap[k]!, heap[p]!];
      k = p;
    }
  };
  const pop = () => {
    const top = heap[0]!;
    const last = heap.pop()!;
    if (heap.length > 0) {
      heap[0] = last;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1;
        let m = k;
        if (l < heap.length && heap[l]![0] < heap[m]![0]) m = l;
        if (l + 1 < heap.length && heap[l + 1]![0] < heap[m]![0]) m = l + 1;
        if (m === k) break;
        [heap[m], heap[k]] = [heap[k]!, heap[m]!];
        k = m;
      }
    }
    return top[1];
  };
  g[start] = 0;
  push(h(start), start);
  while (heap.length > 0) {
    const i = pop();
    if (i === goal) break;
    if (done[i]) continue;
    done[i] = 1;
    const c = i % map.cols;
    const r = Math.floor(i / map.cols);
    for (const [dc, dr, cost] of NEIGHBORS) {
      const cc = c + dc;
      const rr = r + dr;
      if (cc < 0 || rr < 0 || cc >= map.cols || rr >= map.rows) continue;
      const j = rr * map.cols + cc;
      if (map.blocked[j]) continue;
      // 모서리를 비집고 지나가지 않는다
      if (
        dc !== 0 &&
        dr !== 0 &&
        (map.blocked[r * map.cols + cc] || map.blocked[rr * map.cols + c])
      )
        continue;
      const next = g[i]! + cost;
      if (next < g[j]!) {
        g[j] = next;
        prev[j] = i;
        push(next + h(j), j);
      }
    }
  }
  if (goal !== start && prev[goal] === -1) return null;
  const cells: Point[] = [];
  for (let i = goal; i !== -1; i = prev[i]!) cells.push(centerOf(map, i));
  cells.reverse();
  // 곧장 갈 수 있는 구간은 줄인다
  const out: Point[] = [];
  let at: Point = cells[0]!;
  let k = 0;
  while (k < cells.length - 1) {
    let j = cells.length - 1;
    while (j > k + 1 && !clearLine(map, at, cells[j]!)) j--;
    at = cells[j]!;
    out.push(at);
    k = j;
  }
  if (out.length === 0) out.push(at);
  // 끝점 자체에 설 수 있으면 칸 가운데가 아니라 바로 그 자리에 선다
  if (canStand(map.def, to.x, to.y, map.radius)) out[out.length - 1] = { x: to.x, y: to.y };
  return out;
}

/** 한 걸음. 막히면 벽을 따라 미끄러진다 */
export function slide(map: WalkMap<Land>, p: Point, dx: number, dy: number): Point {
  const ok = (x: number, y: number) => canStand(map.def, x, y, map.radius);
  if (ok(p.x + dx, p.y + dy)) return { x: p.x + dx, y: p.y + dy };
  if (dx !== 0 && ok(p.x + dx, p.y)) return { x: p.x + dx, y: p.y };
  if (dy !== 0 && ok(p.x, p.y + dy)) return { x: p.x, y: p.y + dy };
  // 끼었으면(예: 지도 고침 뒤) 가까운 빈 칸으로 뺀다
  if (!ok(p.x, p.y)) {
    const free = nearestFree(map, p);
    if (free !== null) return centerOf(map, free);
  }
  return p;
}

/** 가까이 있어 들어갈 수 있는 장소 */
export function placeNear(def: RegionMap, p: Point, reach = 40): Place | null {
  let best: Place | null = null;
  let bestD = reach;
  for (const place of def.places) {
    const d = Math.hypot(place.at[0] - p.x, place.at[1] - p.y);
    if (d < bestD) {
      best = place;
      bestD = d;
    }
  }
  return best;
}

/** 누른 곳에 있는 장소(그림 위나 이름표) */
export function placeAt(def: RegionMap, p: Point): Place | null {
  let hit: Place | null = null;
  for (const place of def.places) {
    const { x, y, w, h } = place.art;
    if (p.x >= x - 6 && p.x <= x + w + 6 && p.y >= y - 24 && p.y <= y + h + 6)
      if (!hit || y + h > hit.art.y + hit.art.h) hit = place;
  }
  return hit;
}
