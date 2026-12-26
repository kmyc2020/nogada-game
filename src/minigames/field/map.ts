/** 필드의 땅과 싸움터 자리 (M8-08a). 순수 함수 */
import { ARENA } from '../../core/duel';
import type { FieldDef, PetRide } from '../../data/schema';
import { buildWalkMap, groundAt, type Land, type Point, type WalkMap } from '../../world/walk';

/** 땅만(적·줍는 것은 그날의 계획에 있다) */
export type FieldMap = Pick<FieldDef, 'width' | 'height' | 'areas' | 'props'>;

export type FieldWalk = WalkMap<Land>;

type Prop = FieldMap['props'][number];

/** 타고 가는 땅(M9-05 ③): 그 펫이 지나는 물·비탈·바위·나무는 없는 셈 친다. broken = 이미 부순 바위 */
export function rideWalk(
  map: FieldMap,
  radius: number,
  pass: PetRide['pass'] = [],
  broken: ReadonlySet<Prop> = new Set(),
): FieldWalk {
  const can = (way: PetRide['pass'][number]) => pass.includes(way);
  const open = (kind: Prop['kind']) =>
    (kind === 'rock' && can('rock')) || ((kind === 'tree' || kind === 'pine') && can('tree'));
  return fieldWalk(
    {
      ...map,
      areas: map.areas.map((a) =>
        (a.kind === 'sea' && can('water')) || (a.kind === 'hill' && can('cliff'))
          ? { ...a, kind: 'road' }
          : a,
      ),
      props: map.props.filter((p) => !broken.has(p) && !open(p.kind)),
    },
    radius,
  );
}

/** 걷는 땅. 대나무는 헤치고 지나간다. bare면 나무·바위도 없는 셈 친다(싸울 때는 비켜서 있다) */
export function fieldWalk(map: FieldMap, radius: number, bare = false): FieldWalk {
  const props = bare ? [] : map.props.filter((p) => p.kind !== 'bamboo');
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

/** 싸움터가 다 보이는 화면의 왼쪽 위 구석. 위에는 체력 막대, 세로 화면의 아래에는 단추가 있다 */
export function arenaCorner(origin: Point, view: { width: number; height: number }): Point {
  const { width: w, height: h } = view;
  return {
    x: origin.x + 180 - w / 2,
    y: origin.y + ARENA.top - (h > w ? 78 + (h - 640) * 0.35 : 66 + (h - 480) / 2),
  };
}
