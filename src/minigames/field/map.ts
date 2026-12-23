/** 필드의 땅과 싸움터 자리 (M8-08a ①). 순수 함수 */
import { ARENA } from '../../core/duel';
import type { RegionMap } from '../../data/schema';
import { buildWalkMap, groundAt, type Land, type Point, type WalkMap } from '../../world/walk';

export type NodeArt = 'bush' | 'rock';
type AreaKind = RegionMap['areas'][number]['kind'];
type PropKind = RegionMap['props'][number]['kind'] | 'bamboo';

export interface FieldProp {
  kind: PropKind;
  x: number;
  y: number;
}

export interface FieldMap {
  id: string;
  name: string;
  width: number;
  height: number;
  spawn: [number, number];
  fire: [number, number];
  /** 걷는 빠르기(px/초): 나, 어슬렁거리는 적, 쫓는 적, 돌아가는 적 */
  speed: { walk: number; roam: number; chase: number; back: number };
  /** notice: 알아보는 거리, noticeMs: 놀라 멈춘 시간, lose: 놓치는 거리, leash: 집에서 가장 멀리 */
  sight: { notice: number; noticeMs: number; lose: number; leash: number };
  areas: { kind: AreaKind; x: number; y: number; w: number; h: number }[];
  foes: {
    id: string;
    at: [number, number];
    hp: number;
    damage: number;
    item: string;
    qty: number;
  }[];
  nodes: { art: NodeArt; at: [number, number]; item: string }[];
  props: FieldProp[];
}

export type FieldWalk = WalkMap<Land>;

/** 걷는 땅. 대나무는 헤치고 지나간다. bare면 나무·바위도 없는 셈 친다(싸울 때는 비켜서 있다) */
export function fieldWalk(map: FieldMap, radius: number, bare = false): FieldWalk {
  const props: Land['props'] = [];
  if (!bare)
    for (const { kind, x, y } of map.props) if (kind !== 'bamboo') props.push({ kind, x, y });
  const { width, height, areas } = map;
  return buildWalkMap<Land>({ width, height, areas, places: [], props }, radius);
}

const W = ARENA.right - ARENA.left;
const H = ARENA.bottom - ARENA.top;
/** 싸움을 시작할 때 둘이 테두리에서 떨어져 있을 거리 */
const INSET = 52;
const STEP = 12;

/**
 * 둘을 모두 품는 싸움터를 놓는다. 비탈·물·지도 밖이 가장 적게 들어가는 자리, 같으면 둘의 한가운데.
 * 돌려주는 값을 싸움 규칙의 좌표에 더하면 필드의 좌표가 된다.
 */
export function placeArena(map: FieldMap, a: Point, b: Point): Point {
  const mid = { x: (a.x + b.x) / 2 - W / 2, y: (a.y + b.y) / 2 - H / 2 };
  const span = (p: number, q: number, size: number) => {
    const lo = Math.max(p, q) + INSET - size;
    const hi = Math.min(p, q) - INSET;
    return lo <= hi ? ([lo, hi] as const) : ([(lo + hi) / 2, (lo + hi) / 2] as const);
  };
  const [x0, x1] = span(a.x, b.x, W);
  const [y0, y1] = span(a.y, b.y, H);
  let best = mid;
  let bestCost = Infinity;
  for (let x = x0; x <= x1; x += STEP)
    for (let y = y0; y <= y1; y += STEP) {
      let bad = 0;
      for (let px = x; px <= x + W; px += 24)
        for (let py = y; py <= y + H; py += 24) {
          const inside = px >= 0 && py >= 0 && px <= map.width && py <= map.height;
          const g = inside ? groundAt(map, px, py) : 'sea';
          if (g === 'hill' || g === 'sea') bad += 1;
        }
      const cost = bad * 1000 + Math.hypot(x - mid.x, y - mid.y);
      if (cost < bestCost) [best, bestCost] = [{ x, y }, cost];
    }
  return { x: best.x - ARENA.left, y: best.y - ARENA.top };
}
