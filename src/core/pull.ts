/**
 * 줄 하나(M9-104의 혀, 뒤에 M9-91의 낚싯바늘). 쏘고, 걸리고, 가벼우면 끌어오고 무거우면 내가 날아간다.
 * 꼴은 docs/design/jobs/rod.md §3. 누구 것인지 모른다. 혀는 `light`와 `heavy`만 쓰고,
 * 낚싯바늘(`w.rod`)은 나만 한 것을 휘두르고(`even`), 미끄러지고(`slick`), 빈 줄이 되돌아온다.
 */
interface Point {
  x: number;
  y: number;
}
export type Heft = 'light' | 'even' | 'heavy' | 'slick';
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
  stage: 'out' | 'back' | 'reel' | 'taut' | 'swing' | 'zip' | 'done';
  caught: Catch[];
  /** 몇까지 꿰나 */
  most: number;
  at: number;
  /** 끌려오는 것이 지금 있는 자리(그림이 쓴다) */
  pulled: Point;
  /** 휘두르는 쪽(1이면 시계 방향) */
  side: -1 | 0 | 1;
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
  /** 낚싯바늘일 때만 */
  rod?: {
    /** 끌려오거나 휘둘리는 것이 지나간 자리. dir은 가는 쪽 */
    sweep(at: Point, r: number, dir: number): void;
    /** 휘두른 끝에서 놓았다 */
    fling(id: number, dir: number): void;
  };
}
export const PULL = { reel: 200, zip: 700 } as const;
/** 낚싯바늘의 숫자(jobs/rod.md §2.1) */
export const ROD = {
  reel: 520,
  back: 900,
  taut: 150,
  hold: 1200,
  swing: 500,
  radius: 120,
  /** 이만큼은 옆으로 밀어야 휘두른다 */
  lean: 0.35,
} as const;

/** 보는 쪽 앞 cone(라디안) 안에서 던지면 걸릴 것. 가깝고 똑바른 것이 먼저다 */
export function aimFor(
  me: Point,
  dir: number,
  cone: number,
  reach: number,
  list: readonly Catch[],
): Catch | null {
  let best: Catch | null = null;
  let least = Infinity;
  for (const c of list) {
    const d = Math.hypot(c.x - me.x, c.y - me.y);
    const off = Math.abs(turn(Math.atan2(c.y - me.y, c.x - me.x) - dir));
    if (d > reach + c.r || off > cone) continue;
    const score = d * (1 + off / cone);
    if (score < least) [best, least] = [c, score];
  }
  return best;
}
/** -π ~ π */
export const turn = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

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
  side: 0,
});

export function stepLine(
  l: Line,
  w: PullWorld,
  t: number,
  dt: number,
  lean: { mx: number; my: number } = { mx: 0, my: 0 },
): 'none' | 'hooked' | 'slipped' | 'arrived' | 'swung' | 'done' {
  const { me } = w;
  if (w.rod && l.stage !== 'out') return stepRod(l, w, w.rod, t, dt, lean);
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
      if (w.rod && hit && hit.heft !== 'heavy') {
        l.at = t;
        l.stage = hit.heft === 'slick' ? 'back' : 'taut';
        if (hit.heft === 'slick') return 'slipped';
        l.caught.push({ ...hit });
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
    if (w.rod) {
      l.stage = 'back';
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

/** 낚싯바늘: 걸린 다음 */
function stepRod(
  l: Line,
  w: PullWorld,
  rod: NonNullable<PullWorld['rod']>,
  t: number,
  dt: number,
  lean: { mx: number; my: number },
): 'none' | 'slipped' | 'arrived' | 'swung' | 'done' {
  const { me } = w;
  const [held] = l.caught;
  // 걸린 것이 움직이면 줄도 따라간다. 사라졌으면 놓친 것이다
  if (held && l.stage !== 'back') {
    const now = w.catches().find((c) => c.id === held.id);
    if (now && l.stage !== 'swing') Object.assign(l.tip, { x: now.x, y: now.y });
    if (!now && l.stage !== 'reel' && l.stage !== 'swing') {
      l.stage = 'back';
      return 'slipped';
    }
  }
  const far = gone(l, me);
  const back = Math.atan2(me.y - l.tip.y, me.x - l.tip.x);
  const come = (speed: number, stop: number) => {
    const go = Math.max(0, Math.min(far - stop, (speed * dt) / 1000));
    l.tip.x += Math.cos(back) * go;
    l.tip.y += Math.sin(back) * go;
    return far - go <= stop + 0.5;
  };
  switch (l.stage) {
    case 'back':
      if (!come(ROD.back, me.r)) return 'none';
      l.stage = 'done';
      return 'done';
    case 'reel': {
      const here = come(ROD.reel, w.mouth);
      if (held) {
        w.move(held.id, l.tip);
        rod.sweep(l.tip, held.r, back);
      }
      l.pulled = { ...l.tip };
      if (!here) return 'none';
      l.stage = 'done';
      return 'arrived';
    }
    case 'taut': {
      const past = t - l.at;
      if (past < ROD.taut) return 'none';
      if (past > ROD.hold) {
        l.stage = 'back';
        return 'slipped';
      }
      l.dir = back + Math.PI;
      const across = Math.cos(l.dir) * lean.my - Math.sin(l.dir) * lean.mx;
      const along = Math.cos(l.dir) * lean.mx + Math.sin(l.dir) * lean.my;
      if (Math.max(Math.abs(across), Math.abs(along)) < ROD.lean) return 'none';
      l.at = t;
      if (Math.abs(across) < Math.abs(along) * 0.6) l.stage = 'reel';
      else {
        l.stage = 'swing';
        l.side = across > 0 ? 1 : -1;
        l.reach = far;
      }
      return 'none';
    }
    case 'swing': {
      const q = Math.min(1, (t - l.at) / ROD.swing);
      const a = l.dir + l.side * Math.PI * q;
      const long = l.reach + (ROD.radius - l.reach) * Math.min(1, q * 3);
      const to = a + (l.side * Math.PI) / 2;
      Object.assign(l.tip, { x: me.x + Math.cos(a) * long, y: me.y + Math.sin(a) * long });
      w.move(held!.id, l.tip);
      rod.sweep(l.tip, held!.r, to);
      if (q < 1) return 'none';
      rod.fling(held!.id, to);
      l.stage = 'back';
      return 'swung';
    }
    case 'zip': {
      const go = Math.min(far, (PULL.zip * dt) / 1000);
      w.moveMe({ x: me.x - Math.cos(back) * go, y: me.y - Math.sin(back) * go });
      if (far - go > 1) return 'none';
      l.stage = 'done';
      return 'arrived';
    }
    default:
      return 'none';
  }
}
