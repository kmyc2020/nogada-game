/**
 * 곶감 서리의 뒷골목(M9-91): 순수 규칙. 위에서 본 칸 지도.
 * 돌쇠가 앞장서 뛰고, 막다른 곳 둘에서 문을 걷어차고 물통을 엎는다. 포졸은 내가 지나온 자취를 따라 늘 뒤에서 쫓는다.
 */
export const TILE = 40;
export const ALLEY: readonly string[] = [
  '################',
  '#S....#.......X#',
  '####.#########.#',
  '#....#..#....#.#',
  '#.####.##.##.#.#',
  '#......#..#..#.#',
  '######.#.##.##.#',
  '#..BD..#.#..#..#',
  '#.###.##.#.##.##',
  '#.....#..#.....#',
  '#.#####.######.#',
  '#.......#C.....#',
  '################',
];
export interface Cell {
  x: number;
  y: number;
}
export type Point = Cell;
type Turn = readonly [number, number];

/** 돌쇠가 뛰는 길(칸) */
export const DOL_ROUTE: readonly Turn[] = [
  [1, 1],
  [4, 1],
  [4, 3],
  [1, 3],
  [1, 5],
  [6, 5],
  [6, 7],
  [5, 7],
  [5, 9],
  [1, 9],
  [1, 7],
  [3, 7],
  [5, 7],
  [5, 9],
  [1, 9],
  [1, 11],
  [7, 11],
  [7, 9],
  [8, 9],
  [8, 5],
  [9, 5],
  [9, 3],
  [12, 3],
  [12, 5],
  [11, 5],
  [11, 7],
  [10, 7],
  [10, 9],
  [14, 9],
  [14, 11],
  [9, 11],
  [14, 11],
  [14, 9],
  [13, 9],
  [13, 7],
  [14, 7],
  [14, 1],
];
/** 막다른 문과 물통이 있는 꺾이는 곳의 번호, 통을 굴리는 곳 */
const DOOR_TURN = 11;
const TUB_TURN = 30;
const ROLL_TURN = 27;
const THIRD_TURN = 22;
export const DOOR: Cell = { x: 4, y: 7 };
export const TUB: Cell = { x: 9, y: 11 };
const EXIT: Cell = { x: 14, y: 1 };
const THIRD_FROM: Cell = { x: 14, y: 7 };

export const CHASE = {
  me: 152,
  slow: 0.015,
  radius: 9,
  ahead: 60,
  lost: 160,
  guard: 138,
  /** 이보다 처지면 조금 빨리 뛴다 */
  trail: 150,
  hurry: 1.14,
  lord: 90,
  after: [2, 3.2],
  lordAfter: 4,
  touch: 18,
  grab: 1,
  /** 줄이 없을 때 잡히기까지 */
  caught: 0.7,
  /** 빈손일 때와, 붙잡혔다 다시 할 때마다 포졸이 이만큼씩 느려진다 */
  tired: 0.9,
  munch: 1.2,
  slip: 2.2,
  roll: 1.8,
  dead: 0.55,
  /** 날아간 문짝에 맞아 넘어져 있는 시간 */
  panel: 1.8,
} as const;

export const mid = (c: Cell): Point => ({ x: (c.x + 0.5) * TILE, y: (c.y + 0.5) * TILE });
export const cellAt = (p: Point): Cell => ({
  x: Math.floor(p.x / TILE),
  y: Math.floor(p.y / TILE),
});
export const isOpen = (c: Cell, doorOpen: boolean): boolean => {
  const at = ALLEY[c.y]?.[c.x] ?? '#';
  return at !== '#' && (at !== 'D' || doorOpen);
};
const SIDES: readonly Turn[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** 넓이 우선 찾기. 떠나는 칸은 빼고, 못 가면 빈 길 */
export function wayTo(from: Cell, to: Cell, doorOpen: boolean): Cell[] {
  const key = (c: Cell) => c.y * 16 + c.x;
  const came = new Map<number, Cell | null>([[key(from), null]]);
  const line = [from];
  for (let i = 0; i < line.length; i++) {
    const at = line[i]!;
    if (at.x === to.x && at.y === to.y) {
      const path: Cell[] = [];
      for (let c: Cell | null = at; c && c !== from; c = came.get(key(c))!) path.unshift(c);
      return path;
    }
    for (const [dx, dy] of SIDES) {
      const next = { x: at.x + dx, y: at.y + dy };
      if (came.has(key(next)) || !isOpen(next, doorOpen)) continue;
      came.set(key(next), at);
      line.push(next);
    }
  }
  return [];
}

/** 꺾이는 곳마다 시작점에서의 길이(px) */
const MARKS = DOL_ROUTE.reduce<number[]>((marks, [x, y], i) => {
  const [px, py] = DOL_ROUTE[Math.max(0, i - 1)]!;
  marks.push((marks[i - 1] ?? 0) + (Math.abs(x - px) + Math.abs(y - py)) * TILE);
  return marks;
}, []);
export const ROUTE_LONG = MARKS[MARKS.length - 1]!;
export function onRoute(s: number): Point {
  const at = Math.max(0, Math.min(ROUTE_LONG, s));
  let i = 1;
  while (i < MARKS.length - 1 && MARKS[i]! < at) i++;
  const k = (at - MARKS[i - 1]!) / Math.max(1, MARKS[i]! - MARKS[i - 1]!);
  const [ax, ay] = DOL_ROUTE[i - 1]!;
  const [bx, by] = DOL_ROUTE[i]!;
  return mid({ x: ax + (bx - ax) * k, y: ay + (by - ay) * k });
}

export interface Guard extends Point {
  /** 나오는 때. 셋째는 부를 때까지 기다린다 */
  from: number;
  out: boolean;
  /** 이때까지 넘어져 있다 / 곶감을 본다 */
  down: number;
  munch: number;
  /** 닿아 있은 시간 */
  touch: number;
  face: number;
  slipped: boolean;
  /** 내 자취의 몇 번째를 밟고 있나. null이면 가장 짧은 길로 온다(마주 오는 셋째) */
  step: number | null;
}
export interface Chase {
  me: Point & { face: number; moving: boolean; hop: number };
  /** s 길에서의 자리. wait 막다른 곳에서 멈칫. chasing 뒤처진 나에게 돌아오는 중 */
  dol: Point & { s: number; face: number; wait: number; moving: boolean; far: number };
  /** 내가 길의 어디쯤인가 */
  mine: number;
  /** 내가 지나온 자취 */
  trail: Point[];
  guards: Guard[];
  lord: Point & { out: boolean; face: number };
  strings: number;
  doorOpen: boolean;
  /** 물이 번진 때 */
  spill: number | null;
  /** 굴러가는 통 */
  barrel: { s: number; done: boolean } | null;
  /** 날아가는 문짝 */
  panel: { s: number; done: boolean } | null;
  dead: number;
  /** 붙잡힌 적이 있는 수 */
  tries: number;
  t: number;
  end: 'out' | 'caught' | null;
}
export type ChaseEvent =
  | { type: 'dead'; nth: 1 | 2 }
  | { type: 'kick' | 'spill' | 'roll' | 'hop' | 'out' | 'caught' | 'lord' | 'beckon' }
  | { type: 'slip' | 'bowled' | 'grab' | 'guard'; i: number };

export function startChase(strings: number, tries = 0): Chase {
  const s = mid({ x: 1, y: 1 });
  const guard = (from: number): Guard => ({
    ...s,
    from,
    out: false,
    down: 0,
    munch: 0,
    touch: 0,
    face: 1,
    slipped: false,
    step: 0,
  });
  const third = { ...guard(Infinity), ...mid(THIRD_FROM), face: -1, step: null };
  return {
    me: { ...s, face: 1, moving: false, hop: 0 },
    dol: { ...onRoute(CHASE.ahead), s: CHASE.ahead, face: 1, wait: 0, moving: true, far: 0 },
    mine: 0,
    trail: [s],
    guards: [guard(CHASE.after[0]), guard(CHASE.after[1]), third],
    lord: { ...s, out: false, face: 1 },
    strings,
    doorOpen: false,
    spill: null,
    barrel: null,
    panel: null,
    dead: 0,
    tries,
    t: 0,
    end: null,
  };
}

export const mySpeed = (strings: number): number => CHASE.me * (1 - CHASE.slow * strings);
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

const free = (p: Point, open: boolean) => {
  const r = CHASE.radius;
  return SIDES.every(([dx, dy]) =>
    [-1, 1].every((k) => isOpen(cellAt({ x: p.x + r * (dx || k), y: p.y + r * (dy || k) }), open)),
  );
};
/** 벽을 따라 미끄러진다. 모퉁이에 걸리면 칸의 가운데로 당겨 준다 */
function walk(c: Chase, vx: number, vy: number, step: number): void {
  const { me } = c;
  const len = Math.hypot(vx, vy);
  me.moving = len > 0.1;
  if (!me.moving) return;
  const go = step * Math.min(1, len);
  const dx = (vx / len) * go;
  const dy = (vy / len) * go;
  const before = { x: me.x, y: me.y };
  if (free({ x: me.x + dx, y: me.y }, c.doorOpen)) me.x += dx;
  if (free({ x: me.x, y: me.y + dy }, c.doorOpen)) me.y += dy;
  if (Math.abs(vx) > 0.2) me.face = Math.sign(vx);
  const left = go - far(me, before);
  if (left < go * 0.3) return;
  const home = mid(cellAt(me));
  const [wantX, wantY] = [Math.abs(vx) >= Math.abs(vy), Math.abs(vy) > Math.abs(vx)];
  const cell = cellAt(me);
  if (wantX && isOpen({ x: cell.x + Math.sign(vx), y: cell.y }, c.doorOpen))
    me.y += Math.max(-left, Math.min(left, home.y - me.y));
  if (wantY && isOpen({ x: cell.x, y: cell.y + Math.sign(vy) }, c.doorOpen))
    me.x += Math.max(-left, Math.min(left, home.x - me.x));
}

/** 칸을 따라 가장 짧은 길로 한 걸음 */
function hunt(p: Point & { face: number }, to: Point, step: number, doorOpen: boolean): void {
  let left = step;
  while (left > 0.01) {
    const from = cellAt(p);
    const next = wayTo(from, cellAt(to), doorOpen)[0];
    const home = mid(from);
    // 꺾기 전에 칸 가운데를 지난다
    const goal = !next
      ? to
      : (next.x !== from.x && Math.abs(p.y - home.y) > 1) ||
          (next.y !== from.y && Math.abs(p.x - home.x) > 1)
        ? home
        : mid(next);
    const d = far(p, goal);
    if (d < 0.5) return;
    const go = Math.min(left, d);
    if (Math.abs(goal.x - p.x) > 1) p.face = Math.sign(goal.x - p.x);
    p.x += ((goal.x - p.x) / d) * go;
    p.y += ((goal.y - p.y) / d) * go;
    left -= go;
    if (!next) return;
  }
}

/** 내가 길의 어디까지 왔나. 앞으로만 간다 */
function track(c: Chase): void {
  let best = 34;
  let at = c.mine;
  for (let s = c.mine; s <= Math.min(ROUTE_LONG, c.mine + 90); s += 6) {
    const d = far(c.me, onRoute(s));
    if (d < best) [best, at] = [d, s];
  }
  c.mine = Math.max(c.mine, at);
}

function stepDol(c: Chase, dt: number, out: ChaseEvent[]): void {
  const { dol, me } = c;
  dol.moving = false;
  const gone = far(dol, me);
  dol.far = gone > CHASE.lost ? dol.far + dt : 0;
  if (dol.far > 0 && dol.far - dt === 0) out.push({ type: 'beckon' });
  if (dol.wait > 0) {
    dol.wait -= dt;
    if (dol.wait > 0) return;
    if (c.dead === 1 && !c.doorOpen) {
      c.doorOpen = true;
      c.panel = { s: dol.s, done: false };
      out.push({ type: 'kick' });
    }
    if (c.dead === 2 && c.spill === null) {
      c.spill = c.t;
      // 되돌아오는 길: 내 자리를 돌아가는 쪽으로 뒤집는다
      c.mine = Math.max(
        c.mine,
        MARKS[TUB_TURN]! + Math.min(120, far(me, onRoute(MARKS[TUB_TURN]!))),
      );
      out.push({ type: 'spill' });
    }
    return;
  }
  const deadAt = c.dead === 0 ? MARKS[DOOR_TURN]! : c.dead === 1 ? MARKS[TUB_TURN]! : Infinity;
  const goal = Math.min(ROUTE_LONG, c.mine + CHASE.ahead, deadAt);
  // 나와 함께 뛴다. 되돌아 나올 때는 나를 앞질러야 해서 조금 더 빠르다
  const step = Math.min(goal - dol.s, mySpeed(c.strings) * 1.25 * dt);
  if (step > 0) {
    dol.s += step;
    const to = onRoute(dol.s);
    if (Math.abs(to.x - dol.x) > 0.3) dol.face = Math.sign(to.x - dol.x);
    dol.x = to.x;
    dol.y = to.y;
    dol.moving = true;
  }
  if (dol.s >= deadAt - 0.5) {
    c.dead++;
    dol.wait = CHASE.dead;
    out.push({ type: 'dead', nth: c.dead as 1 | 2 });
  }
}

/** 물이 번진 골목 */
export const isWet = (p: Point): boolean => {
  const c = cellAt(p);
  return c.y === TUB.y && c.x > TUB.x;
};

const ROLL = 260;
/** 문 앞의 골목. 문짝이 도는 동안 여기로 들어서는 포졸도 걸려 넘어진다 */
const inLobby = (p: Point): boolean => {
  const c = cellAt(p);
  return (c.x === 6 && c.y >= 5 && c.y <= 7) || (c.x === 5 && c.y >= 7 && c.y <= 9);
};
/** 걷어찬 문짝이 길을 따라 날아가며 마주 오던 포졸을 넘어뜨린다 */
function stepPanel(c: Chase, dt: number, out: ChaseEvent[]): void {
  const p = c.panel;
  if (!p || p.done) return;
  p.s += 1.3 * ROLL * dt;
  const at = onRoute(p.s);
  for (const [i, g] of c.guards.entries()) {
    if (!g.out || c.t < g.down || !(inLobby(g) || far(g, at) < 22)) continue;
    knock(c, g, CHASE.panel);
    out.push({ type: 'bowled', i });
  }
  p.done = p.s > MARKS[DOOR_TURN + 4]!;
}
function knock(c: Chase, g: Guard, sec: number): void {
  g.down = c.t + sec;
  g.touch = 0;
  g.step = null;
}

function stepBarrel(c: Chase, dt: number, out: ChaseEvent[]): void {
  const third = c.guards[2]!;
  if (!third.out && c.mine >= MARKS[THIRD_TURN]! - 20) {
    third.out = true;
    out.push({ type: 'guard', i: 2 });
  }
  if (!c.barrel) {
    const near = third.out && third.down === 0 && c.dol.s > MARKS[ROLL_TURN]! - 30;
    if (!near || cellAt(third).y !== cellAt(c.dol).y || c.spill !== null) return;
    c.barrel = { s: c.dol.s, done: false };
    out.push({ type: 'roll' });
  }
  const b = c.barrel!;
  if (b.done) return;
  b.s += ROLL * dt;
  if (far(onRoute(b.s), third) < 24) {
    b.done = true;
    knock(c, third, CHASE.roll);
    out.push({ type: 'bowled', i: 2 });
  } else if (b.s > MARKS[ROLL_TURN + 2]!) b.done = true;
}

const TRAIL_GAP = 8;
function leaveTrail(c: Chase): void {
  if (far(c.trail[c.trail.length - 1]!, c.me) >= TRAIL_GAP) c.trail.push({ x: c.me.x, y: c.me.y });
}
/** 자취를 밟아 온다. 바로 뒤까지 왔으면 곧장 나에게. 물이 번진 뒤에는 미끄러질 때까지 자취만 본다 */
function tail(c: Chase, g: Guard, step: number): void {
  const last = c.trail.length - 1;
  const blind = c.spill !== null && !g.slipped;
  if (!blind && far(g, c.me) < 26) {
    g.step = last;
    hunt(g, c.me, step, c.doorOpen);
    return;
  }
  let at = g.step!;
  let left = step * ((last - at) * TRAIL_GAP > CHASE.trail ? CHASE.hurry : 1);
  while (left > 0.01) {
    const goal = c.trail[Math.min(at, last)]!;
    const d = far(g, goal);
    const go = Math.min(left, d);
    if (Math.abs(goal.x - g.x) > 1) g.face = Math.sign(goal.x - g.x);
    if (d > 0) {
      g.x += ((goal.x - g.x) / d) * go;
      g.y += ((goal.y - g.y) / d) * go;
    }
    left -= go;
    if (d - go > 0.01) break;
    if (at >= last) break;
    at++;
  }
  g.step = at;
}
/** 넘어졌던 셋째도 이제 자취를 따라온다 */
function joinTrail(c: Chase, g: Guard): void {
  let best = Infinity;
  for (const [i, p] of c.trail.entries()) if (far(p, g) <= best) [best, g.step] = [far(p, g), i];
}

function stepGuards(c: Chase, dt: number, out: ChaseEvent[]): void {
  const { me } = c;
  const pace = CHASE.guard * CHASE.tired ** (Math.min(3, c.tries) + (c.strings === 0 ? 1 : 0));
  for (const [i, g] of c.guards.entries()) {
    if (!g.out) {
      if (c.t < g.from) continue;
      g.out = true;
      out.push({ type: 'guard', i });
    }
    if (c.t < g.down) {
      if (far(g, me) < 16 && me.hop <= 0 && me.moving) {
        me.hop = 0.4;
        out.push({ type: 'hop' });
      }
      continue;
    }
    if (c.spill !== null && !g.slipped && c.t > c.spill + 0.1 && isWet(g)) {
      g.slipped = true;
      g.down = c.t + CHASE.slip;
      g.touch = 0;
      out.push({ type: 'slip', i });
      continue;
    }
    if (c.t < g.munch) continue;
    // 앞의 포졸과 겹치지 않게
    const jam = c.guards.some(
      (o, j) => j < i && o.out && far(o, g) < 20 && far(o, me) < far(g, me),
    );
    const step = pace * (jam ? 0.6 : 1) * dt;
    if (g.step === null && g.down > 0) joinTrail(c, g);
    if (g.step === null) hunt(g, me, step, c.doorOpen);
    else tail(c, g, step);
    const passing = c.spill !== null && !g.slipped;
    if (passing || far(g, me) > CHASE.touch) {
      g.touch = Math.max(0, g.touch - dt);
      continue;
    }
    g.touch += dt;
    if (c.strings === 0 ? g.touch < CHASE.caught : g.touch < CHASE.grab) continue;
    g.touch = 0;
    if (c.strings === 0) {
      c.end = 'caught';
      out.push({ type: 'caught' });
      return;
    }
    c.strings--;
    g.munch = c.t + CHASE.munch;
    out.push({ type: 'grab', i });
  }
}

export function stepChase(c: Chase, vx: number, vy: number, dt: number): ChaseEvent[] {
  const out: ChaseEvent[] = [];
  if (c.end) return out;
  c.t += dt;
  c.me.hop = Math.max(0, c.me.hop - dt);
  walk(c, vx, vy, mySpeed(c.strings) * dt);
  leaveTrail(c);
  track(c);
  stepDol(c, dt, out);
  stepPanel(c, dt, out);
  stepBarrel(c, dt, out);
  stepGuards(c, dt, out);
  if (!c.lord.out && c.t >= CHASE.lordAfter) {
    c.lord.out = true;
    out.push({ type: 'lord' });
  }
  if (c.lord.out && far(c.lord, c.me) > 40) hunt(c.lord, c.me, CHASE.lord * dt, c.doorOpen);
  const at = cellAt(c.me);
  if (!c.end && at.x === EXIT.x && at.y === EXIT.y) {
    c.end = 'out';
    out.push({ type: 'out' });
  }
  return out;
}
