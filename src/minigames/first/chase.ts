/**
 * 첫 5분의 쫓기(M9-72): 보따리를 문 강아지를 나루에서 뒷산 어귀까지 쫓는다. 그림을 모르는 규칙.
 * 강아지는 `ROUTE` 위의 점이라 벽에 걸리지 않고, 내가 늦으면 기다리고 내가 서면 선다. 못 잡는 것이 맞다.
 */
import { canStand, slide, type Point, type WalkMap } from '../../world/walk';

export type Prank = 'net' | 'sniff' | 'plank' | 'puddle';
export interface Walk {
  speed: number;
  radius: number;
  runMul: number;
  roll: { speed: number; ms: number; cooldownMs: number };
}
export interface Chase {
  /** 흐른 시간. 거의 잡는 순간에는 느리게 간다 */
  t: number;
  me: Point & {
    face: number;
    /** 위로 걷는 중(뒷모습) */
    back: boolean;
    moving: boolean;
    rollUntil: number;
    rollReadyAt: number;
    stuckUntil: number;
    dir: Point;
  };
  dog: Point & {
    /** 길을 따라간 거리 */
    at: number;
    /** 길에서 벗어난 만큼(보따리를 물 때와 다리 사이로 빠질 때). 달리며 줄어든다 */
    off: Point;
    face: number;
    mode: 'run' | 'wait' | 'tease' | 'slip';
    until: number;
    /** 보따리를 물었다 */
    has: boolean;
  };
  done: Partial<Record<Prank, true>>;
  /** 서 있은 시간 / 움직인 시간 / 널빤지에 부딪힌 수 */
  still: number;
  active: number;
  bumps: number;
  net: 'up' | 'down';
  plank: 'low' | 'high';
  tofuAt: number | null;
  slipFrom: Point | null;
  slipTo: Point | null;
  inPuddle: boolean;
  over: boolean;
  events: ChaseEvent[];
}
export interface ChaseEvent {
  type:
    | 'bark'
    | 'gulls'
    | 'tangle'
    | 'almost'
    | 'bonk'
    | 'under'
    | 'lift'
    | 'tofu'
    | 'splash'
    | 'wade'
    | 'arrive';
  x: number;
  y: number;
}
export interface ChaseInput {
  moveX: number;
  moveY: number;
  run: boolean;
  roll: boolean;
}

export const START: Point = { x: 488, y: 1036 };
export const BUNDLE: Point = { x: 503, y: 1044 };
/** 강아지가 숨어 있던 짐 더미 */
export const HIDE: Point = { x: 474, y: 1000 };
export const ROUTE: readonly Point[] = (
  [
    [488, 1036],
    [488, 880],
    [262, 882],
    [262, 770],
    [488, 772],
    [560, 745],
    [640, 742],
    [724, 740],
    [724, 612],
    [488, 573],
    [488, 440],
    [535, 395],
    [535, 295],
    [625, 245],
    [684, 240],
    [725, 165],
  ] as const
).map(([x, y]) => ({ x, y }));

const FAR = 140;
const NEAR = 70;
/** 이만큼 벌어지면 멈춰서 기다린다 */
const TOO_FAR = 180;
const WAIT_MS = 500;
const CLOSE = 60;
const LEAST = 150;
/** 나온 뒤: 보따리로 달려가는 때, 무는 때, 뛰기 시작하는 때 */
const COME = { from: 1200, grab: 1700, go: 2200 } as const;
const SNIFF_MS = 6000;
const REACH = 30;
export const SLIP = { ms: 500, slow: 0.35 } as const;
const TANGLE_MS = 600;
const TOFU_MS = 500;
/** 움직인 시간이 이만큼이면 끝난다. 어디로 가든 갇히지 않는다 */
const LIMIT_MS = 55_000;

/** 비스듬히 널어 둔 그물의 두 장대 */
export const NET = { a: { x: 412, y: 850 }, b: { x: 326, y: 885 } } as const;
/** 짐꾼 둘이 앞뒤로 든 널빤지 */
export const PLANK = { x: 660, y: 748, half: 48, thick: 8 } as const;
export const PUDDLE = { x: 606, y: 590, w: 110, h: 34 } as const;
const PUSH = 14;

const LEGS = ROUTE.slice(1).map((b, i) => {
  const a = ROUTE[i]!;
  return { a, b, len: Math.hypot(b.x - a.x, b.y - a.y) };
});
export const TOTAL = LEGS.reduce((n, l) => n + l.len, 0);

/** 길을 따라간 거리의 자리 */
export function routeAt(at: number): Point {
  let left = Math.max(0, at);
  for (const { a, b, len } of LEGS) {
    if (left <= len) {
      const k = left / len;
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
    }
    left -= len;
  }
  return { ...ROUTE.at(-1)! };
}
/** 그 자리에서 가장 가까운 길 위의 거리 */
export function alongOf(p: Point): number {
  let best = 0;
  let least = Infinity;
  let sum = 0;
  for (const { a, b, len } of LEGS) {
    const k = Math.max(
      0,
      Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (len * len)),
    );
    const d = Math.hypot(p.x - a.x - (b.x - a.x) * k, p.y - a.y - (b.y - a.y) * k);
    if (d < least) [least, best] = [d, sum + len * k];
    sum += len;
  }
  return best;
}
const NET_AT = alongOf({ x: 345, y: 881 });
const SNIFF_AT = alongOf({ x: 560, y: 745 });
const PLANK_AT = alongOf({ x: 676, y: 741 });
const PUDDLE_AT = alongOf({ x: PUDDLE.x, y: PUDDLE.y });

export const plankY = (c: Chase): number => PLANK.y + Math.sin(c.t / 900) * 6;
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const inPuddle = (p: Point): boolean =>
  ((p.x - PUDDLE.x) / (PUDDLE.w / 2)) ** 2 + ((p.y - PUDDLE.y) / (PUDDLE.h / 2)) ** 2 < 1;

export function startChase(): Chase {
  return {
    t: 0,
    me: {
      ...START,
      face: 1,
      back: true,
      moving: false,
      rollUntil: 0,
      rollReadyAt: 0,
      stuckUntil: 0,
      dir: { x: 0, y: -1 },
    },
    dog: {
      ...HIDE,
      at: 0,
      off: { x: HIDE.x - START.x, y: HIDE.y - START.y },
      face: 1,
      mode: 'tease',
      until: COME.go,
      has: false,
    },
    done: {},
    still: 0,
    active: 0,
    bumps: 0,
    net: 'up',
    plank: 'low',
    tofuAt: null,
    slipFrom: null,
    slipTo: null,
    inPuddle: false,
    over: false,
    events: [],
  };
}

export function stepChase(
  c: Chase,
  map: WalkMap,
  walk: Walk,
  input: ChaseInput,
  dtMs: number,
): void {
  c.events = [];
  if (c.over) return;
  const ms = c.dog.mode === 'slip' ? dtMs * SLIP.slow : dtMs;
  c.t += ms;
  stepMe(c, map, walk, input, ms);
  stepDog(c, walk, input, ms);
  if (c.tofuAt !== null && c.t >= c.tofuAt) {
    c.tofuAt = null;
    c.events.push({ type: 'tofu', x: 690, y: 728 });
  }
  if (c.still < WAIT_MS) c.active += ms;
  const there = c.dog.at >= TOTAL && gap(c.me, c.dog) < CLOSE;
  if (!there && c.active < LIMIT_MS) return;
  c.over = true;
  c.events.push({ type: 'arrive', x: c.dog.x, y: c.dog.y });
}

function stepMe(c: Chase, map: WalkMap, walk: Walk, input: ChaseInput, ms: number) {
  const { me } = c;
  const push = Math.hypot(input.moveX, input.moveY);
  const wants = push > 0.1;
  c.still = wants ? 0 : c.still + ms;
  // 강아지가 보따리를 물 때까지는 배에서 막 내린 참이다
  if (c.t < me.stuckUntil || !c.dog.has) {
    me.moving = false;
    return;
  }
  if (wants) {
    me.dir = { x: input.moveX / push, y: input.moveY / push };
    if (Math.abs(input.moveX) > 0.2) me.face = Math.sign(input.moveX);
    me.back = input.moveY < -0.4 && Math.abs(input.moveX) < Math.abs(input.moveY);
  }
  if (input.roll && c.t >= me.rollReadyAt) {
    me.rollUntil = c.t + walk.roll.ms;
    me.rollReadyAt = me.rollUntil + walk.roll.cooldownMs;
  }
  const rolling = c.t < me.rollUntil;
  me.moving = wants || rolling;
  const wet = inPuddle(me);
  if (wet && !c.inPuddle)
    c.events.push({ type: input.run || rolling ? 'splash' : 'wade', x: me.x, y: me.y });
  c.inPuddle = wet;
  if (!me.moving) return;
  const pace = rolling
    ? walk.roll.speed
    : walk.speed * Math.min(1, push) * (input.run ? walk.runMul : wet ? 0.5 : 1);
  const was = { x: me.x, y: me.y };
  const [dx, dy] = [(me.dir.x * pace * ms) / 1000, (me.dir.y * pace * ms) / 1000];
  let to = slide(map, me, dx, dy);
  if (Math.hypot(to.x - me.x, to.y - me.y) < 0.05) to = roundCorner(map, me, dx, dy);
  me.x = to.x;
  me.y = to.y;
  meetNet(c, was);
  meetPlank(c, was, rolling);
}

/** 집 모서리에 살짝 걸렸으면 옆으로 비켜 돌아간다. 쫓다가 걸려 서지 않는다 */
function roundCorner(map: WalkMap, p: Point, dx: number, dy: number): Point {
  const n = Math.hypot(dx, dy);
  const [sx, sy] = [-dy / n, dx / n];
  for (const s of [1, -1]) {
    const side = { x: p.x + sx * s * 12, y: p.y + sy * s * 12 };
    const on = { x: side.x + (dx / n) * 6, y: side.y + (dy / n) * 6 };
    if (canStand(map.def, side.x, side.y, map.radius) && canStand(map.def, on.x, on.y, map.radius))
      return slide(map, p, sx * s * n, sy * s * n);
  }
  return p;
}

/** 그물에 곧장 걸어 들어가면 뒤집어쓴다. 아래로 돌면 그냥 지나간다 */
function meetNet(c: Chase, was: Point) {
  const { a, b } = NET;
  const { me } = c;
  if (c.net === 'down' || me.x < b.x || me.x > a.x) return;
  const side = (p: Point) => p.y - (a.y + ((b.y - a.y) * (a.x - p.x)) / (a.x - b.x));
  if (Math.sign(side(me)) === Math.sign(side(was)) && Math.abs(side(me)) > 3) return;
  c.net = 'down';
  me.stuckUntil = c.t + TANGLE_MS;
  me.moving = false;
  c.events.push({ type: 'tangle', x: me.x, y: me.y });
}

function meetPlank(c: Chase, was: Point, rolling: boolean) {
  const { me } = c;
  const wide = PLANK.thick + 7;
  const y = plankY(c);
  const inside = Math.abs(me.x - PLANK.x) < wide && Math.abs(me.y - y) < PLANK.half + 8;
  if (was.x < PLANK.x && me.x >= PLANK.x && c.tofuAt === null && !c.done.plank) {
    // 어떻게든 지나갔다: 등 뒤에서 두부 판이 쏟아진다
    c.done.plank = true;
    c.tofuAt = c.t + TOFU_MS;
    if (rolling && inside) c.events.push({ type: 'under', x: me.x, y: me.y });
  }
  if (!inside || c.plank === 'high') return;
  if (rolling) {
    // 밑에서 멈추지 않는다
    me.rollUntil = Math.max(me.rollUntil, c.t + 20);
    return;
  }
  if (Math.abs(was.x - PLANK.x) < wide) {
    me.y = y + Math.sign(was.y - y) * (PLANK.half + 8);
    return;
  }
  me.x = PLANK.x + Math.sign(was.x - PLANK.x) * (wide + PUSH);
  me.stuckUntil = c.t + 240;
  me.moving = false;
  c.bumps += 1;
  c.events.push({ type: 'bonk', x: me.x, y: me.y });
  if (c.bumps < 3) return;
  c.plank = 'high';
  c.events.push({ type: 'lift', x: PLANK.x, y });
}

function stepDog(c: Chase, walk: Walk, input: ChaseInput, ms: number) {
  const { dog, me } = c;
  if (!dog.has) return grab(c);
  if (dog.mode === 'slip') {
    const k = Math.min(1, 1 - (dog.until - c.t) / (SLIP.ms * SLIP.slow));
    dog.x = c.slipFrom!.x + (c.slipTo!.x - c.slipFrom!.x) * k;
    dog.y = c.slipFrom!.y + (c.slipTo!.y - c.slipFrom!.y) * k;
    if (k < 1) return;
    const on = routeAt(dog.at);
    dog.off = { x: dog.x - on.x, y: dog.y - on.y };
    dog.mode = 'run';
    return;
  }
  const d = gap(me, dog);
  /** 내가 지름길로 앞질렀으면 서둘러 앞으로 나온다 */
  const behind = alongOf(me) - dog.at > 40;
  if (dog.mode === 'tease') {
    dog.face = Math.sign(me.x - dog.x) || 1;
    if (!c.done.sniff) {
      // 보따리를 물고 나를 본다
      if (c.t >= dog.until) dog.mode = 'run';
      return;
    }
    dog.face = 1;
    if (d < REACH) {
      dog.mode = 'slip';
      dog.until = c.t + SLIP.ms * SLIP.slow;
      const a = Math.atan2(me.y - dog.y, me.x - dog.x);
      c.slipFrom = { x: dog.x, y: dog.y };
      c.slipTo = { x: me.x + Math.cos(a) * 34, y: me.y + Math.sin(a) * 20 };
      dog.face = Math.sign(me.x - dog.x) || -1;
      c.events.push({ type: 'almost', x: me.x, y: me.y });
    } else if (c.t >= dog.until || behind) dog.mode = 'run';
    return;
  }

  const end = dog.at >= TOTAL;
  if (dog.mode === 'wait') {
    if (end) return;
    const lazy = c.still >= WAIT_MS;
    if (behind || d < CLOSE || (!lazy && d < FAR)) dog.mode = 'run';
    else {
      dog.face = Math.sign(me.x - dog.x) || 1;
      return;
    }
  } else if (end || (!behind && ((c.still >= WAIT_MS && d > CLOSE) || d > TOO_FAR))) {
    dog.mode = 'wait';
    return;
  }

  const mine = me.moving ? walk.speed * (input.run ? walk.runMul : 1) : 0;
  const pace = behind
    ? Math.max(260, mine * 1.4)
    : Math.max(LEAST, mine * (d > FAR ? 0.85 : d < NEAR ? 1.15 : 1));
  const was = dog.at;
  dog.at = Math.min(TOTAL, dog.at + (pace * ms) / 1000);
  const shrink = Math.exp(-ms / 130);
  dog.off = { x: dog.off.x * shrink, y: dog.off.y * shrink };
  const on = routeAt(dog.at);
  const x = on.x + dog.off.x;
  if (Math.abs(x - dog.x) > 0.3) dog.face = Math.sign(x - dog.x);
  dog.x = x;
  dog.y = on.y + dog.off.y;
  const past = (at: number) => was < at && dog.at >= at;
  if (past(NET_AT)) {
    c.done.net = true;
    c.events.push({ type: 'gulls', x: dog.x, y: dog.y });
  }
  if (past(SNIFF_AT)) {
    c.done.sniff = true;
    dog.mode = 'tease';
    dog.until = c.t + SNIFF_MS;
  }
  if (past(PUDDLE_AT)) c.done.puddle = true;
}

/** 짐 더미 뒤에서 튀어나와 보따리를 문다 */
function grab(c: Chase) {
  const { dog } = c;
  const k = Math.max(0, Math.min(1, (c.t - COME.from) / (COME.grab - COME.from)));
  dog.x = HIDE.x + (BUNDLE.x - HIDE.x) * k;
  dog.y = HIDE.y + (BUNDLE.y - HIDE.y) * k;
  if (k < 1) return;
  dog.has = true;
  dog.off = { x: dog.x - START.x, y: dog.y - START.y };
  c.events.push({ type: 'bark', x: dog.x, y: dog.y });
}

/** 강아지가 이만큼 지나왔으면 그 단추를 보인다 */
export const shows = (c: Chase): { dash: boolean; run: boolean } => ({
  dash: c.dog.at >= PLANK_AT - 40 && c.dog.has,
  run: c.dog.at >= PUDDLE_AT - 60 && c.dog.has,
});
