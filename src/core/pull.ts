/**
 * 줄 하나(M9-104의 혀, 뒤에 M9-91의 낚싯바늘). 쏘고, 걸리고, 가벼우면 끌어오고 무거우면 내가 날아간다.
 * 꼴은 docs/design/jobs/rod.md §3. 여기서는 `light`와 `heavy`만 쓴다. 누구 것인지 모른다.
 */
interface Point {
  x: number;
  y: number;
}
export type Heft = 'light' | 'heavy';
export interface Catch extends Point {
  id: number;
  r: number;
  heft: Heft;
}
export interface Line {
  from: Point;
  tip: Point;
  dir: number;
  reach: number;
  speed: number;
  stage: 'out' | 'reel' | 'zip' | 'done';
  caught: Catch[];
  /** 몇까지 꿰나 */
  most: number;
  at: number;
  /** 끌려오는 것이 지금 있는 자리(그림이 쓴다) */
  pulled: Point;
}
export interface PullWorld {
  me: Point & { r: number };
  catches(): readonly Catch[];
  open(x: number, y: number): boolean;
  move(id: number, p: Point): void;
  /** 막혀서 못 가면 거짓 */
  moveMe(p: Point): boolean;
  /** 줄의 반폭과, 끌려온 것이 멎는 자리 */
  half: number;
  mouth: number;
}
export const PULL = { reel: 200, zip: 700 } as const;

export const cast = (
  me: Point,
  dir: number,
  reach: number,
  speed: number,
  t: number,
  most = 1,
): Line => ({
  from: { x: me.x, y: me.y },
  tip: { x: me.x, y: me.y },
  dir,
  reach,
  speed,
  stage: 'out',
  caught: [],
  most,
  at: t,
  pulled: { x: me.x, y: me.y },
});

export function stepLine(
  l: Line,
  w: PullWorld,
  t: number,
  dt: number,
): 'none' | 'hooked' | 'slipped' | 'arrived' {
  const { me } = w;
  const [cos, sin] = [Math.cos(l.dir), Math.sin(l.dir)];
  if (l.stage === 'out') {
    let left = Math.min((l.speed * dt) / 1000, l.reach - gone(l, me));
    while (left > 0.01) {
      const go = Math.min(6, left);
      left -= go;
      l.tip.x += cos * go;
      l.tip.y += sin * go;
      for (const c of l.caught) w.move(c.id, l.tip);
      const hit = w
        .catches()
        .filter((c) => !l.caught.some((o) => o.id === c.id))
        .find((c) => Math.hypot(c.x - l.tip.x, c.y - l.tip.y) < c.r + w.half);
      if (hit?.heft === 'light') {
        l.caught.push({ ...hit });
        if (l.caught.length >= l.most) reel(l, t);
        return 'hooked';
      }
      const wall = !w.open(l.tip.x, l.tip.y);
      if (!hit && !wall) continue;
      // 이미 꿴 것이 있으면 무거운 데서 멈추고 끌어온다
      if (l.caught.length > 0) {
        reel(l, t);
        return 'none';
      }
      if (hit) l.caught.push({ ...hit });
      l.stage = 'zip';
      l.at = t;
      return 'hooked';
    }
    if (gone(l, me) < l.reach - 0.5) return 'none';
    if (l.caught.length > 0) {
      reel(l, t);
      return 'none';
    }
    l.stage = 'done';
    return 'slipped';
  }
  if (l.stage === 'reel') {
    const q = Math.min(1, (t - l.at) / PULL.reel);
    for (const [i, c] of l.caught.entries()) {
      const far = w.mouth + i * 13;
      const to = { x: me.x + cos * far, y: me.y + sin * far };
      const p = { x: l.tip.x + (to.x - l.tip.x) * q, y: l.tip.y + (to.y - l.tip.y) * q };
      w.move(c.id, p);
      if (i === 0) l.pulled = p;
    }
    return q < 1 ? 'none' : 'arrived';
  }
  if (l.stage === 'zip') {
    const [big] = l.caught;
    const stop = big ? big.r + me.r + 2 : me.r + 2;
    const left = Math.hypot(l.tip.x - me.x, l.tip.y - me.y) + (big ? big.r + w.half : 0) - stop;
    const go = Math.min(left, (PULL.zip * dt) / 1000);
    if (go > 0.01 && w.moveMe({ x: me.x + cos * go, y: me.y + sin * go }) && go < left)
      return 'none';
    l.stage = 'done';
    return 'arrived';
  }
  return 'none';
}
const gone = (l: Line, me: Point) => Math.hypot(l.tip.x - me.x, l.tip.y - me.y);
function reel(l: Line, t: number): void {
  l.stage = 'reel';
  l.at = t;
}
