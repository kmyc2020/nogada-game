/**
 * 넋의 짓 셋(M9-104, docs/design/jobs/soul.md §2.1). 꾹 눌렀다 떼면 보스가 하던 짓을 내가 한다.
 * 싸움터를 모른다: 졸개 판과 보스 판이 저마다 `SoulWorld`를 채워 준다. 그림도 소리도 모른다.
 * 숫자는 손으로 정한 목표다.
 */
import { cast, stepLine, type Line } from './pull';

export interface Point {
  x: number;
  y: number;
}
export type SoulId = 'tusk' | 'tongue' | 'scale';
export type HandId = 'sword' | 'spear' | 'club';
export interface SoulBody extends Point {
  id: number;
  r: number;
  /** 보스: 붙거나 끌려오지 않는다 */
  big: boolean;
  /** 바위·통나무 */
  still: boolean;
  /** 박혀 있어 붙지도 막지도 않는다: 지나가며 때리기만 한다 */
  pass?: boolean;
}
export type SoulEvent =
  | { type: 'go' | 'zip' | 'spit' | 'flop' | 'whiff' | 'ride' | 'slash'; at: Point; dir: number }
  /** 이마에 하나 붙었다(몇째), 혀에 물었다 */
  | { type: 'stick' | 'lick'; at: Point; n: number }
  /** 붙은 것이 모두 함께 박혔다. still이면 그 바위의 번호 */
  | { type: 'slam'; at: Point; dir: number; n: number; still: number | null }
  | { type: 'big'; at: Point; dir: number; id: number; wall: boolean }
  | { type: 'pour'; path: readonly Point[]; width: number };

export interface SoulWorld {
  me: Point & { r: number };
  bodies(): readonly SoulBody[];
  /** 벽이 없나 */
  open(x: number, y: number, r: number): boolean;
  hurt(id: number, mul: number): void;
  /** 붙잡는다: 놓을 때까지 스스로 못 움직인다 */
  grip(id: number): void;
  move(id: number, x: number, y: number): void;
  /** 붙잡은 것도 날아가면 풀린다. late만큼 뒤에 */
  fling(id: number, dir: number, speed: number, late?: number): void;
  stagger(id: number, kind: 'slip' | 'flip', ms: number): void;
  tell(e: SoulEvent): void;
}
export interface Deed {
  soul: SoulId;
  hand: HandId;
  at: number;
  dir: number;
  /** go 하는 중 / hold 물고 있다 / after 이어서 벨 수 있다 / slash 베며 옆으로 / flop 얼얼하다 */
  stage: 'go' | 'hold' | 'after' | 'slash' | 'flop' | 'done';
  until: number;
  /** 지금까지 간 거리 */
  gone: number;
  stuck: number[];
  /** 이 짓에 이미 맞은 것 */
  hit: Set<number>;
  line: Line | null;
  safe: boolean;
  /** 닿는 거리 */
  far: number;
}
export interface Stream {
  path: Point[];
  /** 길의 길이. 끝을 넘지 않게 */
  long: number;
  width: number;
  at: number;
  until: number;
  wet: Set<number>;
}
export interface DeedInput {
  tap: boolean;
  dash: boolean;
  mx: number;
  my: number;
  /** 마우스로 겨누는 쪽 */
  aim?: number | null;
}

export const HANDS: Record<
  HandId,
  { chargeMs: number; reach: number; size: number; hold: number }
> = {
  sword: { chargeMs: 390, reach: 1, size: 1, hold: 1 },
  spear: { chargeMs: 550, reach: 1.5, size: 1, hold: 3 },
  club: { chargeMs: 690, reach: 1.4, size: 1.4, hold: 1 },
};
export const TUSK = {
  speed: 420,
  far: 300,
  half: 22,
  most: 8,
  big: 1.4,
  wall: 0.5,
  wallNear: 60,
  bounce: 24,
  dizzy: 600,
  after: 400,
  slash: 90,
  slashMs: 130,
  slashR: 46,
} as const;
export const TONGUE = {
  far: 200,
  ms: 120,
  half: 8,
  held: 30,
  spit: 480,
  most: 3000,
  slack: 800,
  big: 1.1,
  calm: 250,
} as const;
export const SCALE = {
  far: 180,
  width: 40,
  ms: 3500,
  flow: 260,
  bend: 20,
  slip: 2000,
  ride: 380,
  cast: 160,
  streams: 3,
} as const;

export const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const toward = (a: Point, b: Point) => Math.atan2(b.y - a.y, b.x - a.x);

/** 떼는 순간의 쪽: 마우스 → 스틱 → 가장 가까운 적 → 보던 쪽 */
export function wayOf(w: SoulWorld, stick: Point, aim: number | null, face: number): number {
  if (aim !== null) return aim;
  if (Math.hypot(stick.x, stick.y) > 0.3) return Math.atan2(stick.y, stick.x);
  let [best, least] = [face, 1e9];
  for (const b of w.bodies()) {
    if (b.still) continue;
    const d = gap(w.me, b) - b.r;
    if (d < least) [best, least] = [toward(w.me, b), d];
  }
  return best;
}

/** 두드린 길이와 갈래가 늘린 닿는 거리의 배율까지 */
export function farOf(soul: SoulId, hand: HandId, far = 1): number {
  const { reach } = HANDS[hand];
  if (soul === 'tongue') return TONGUE.far * (hand === 'spear' ? reach : 1) * far;
  return (soul === 'tusk' ? TUSK.far : SCALE.far) * reach * far;
}

export function startDeed(
  w: SoulWorld,
  soul: SoulId,
  hand: HandId,
  dir: number,
  t: number,
  more = 1,
): Deed {
  const { hold } = HANDS[hand];
  const d: Deed = {
    soul,
    hand,
    at: t,
    dir,
    stage: 'go',
    until: 0,
    gone: 0,
    stuck: [],
    hit: new Set(),
    line: null,
    safe: soul !== 'scale',
    far: farOf(soul, hand, more),
  };
  if (soul === 'tongue') {
    const { far } = d;
    d.line = cast(w.me, dir, far, (far / TONGUE.ms) * 1000, t, hold);
    d.safe = false;
  }
  if (soul === 'scale') d.until = t + SCALE.cast;
  w.tell({ type: 'go', at: { x: w.me.x, y: w.me.y }, dir });
  return d;
}

/** 지금 붙들고 있는 것들 */
export const carried = (d: Deed): number[] =>
  d.stage === 'go' && d.line ? d.line.caught.map((c) => c.id) : d.stuck;
/** 걷거나 칠 수 있는 동안인가 */
export const isFree = (d: Deed | null): boolean =>
  !d || d.stage === 'done' || d.stage === 'after' || d.stage === 'hold' || isSlack(d);
/** 혀가 늘어져 질질 끄는 중 */
export const isSlack = (d: Deed): boolean => d.stage === 'flop' && d.soul === 'tongue';
/** 걸음의 배율 */
export const paceOf = (d: Deed | null): number =>
  !d ? 1 : d.stage === 'hold' ? 0.8 : isSlack(d) ? 0.6 : 1;

/** 짓의 한 걸음. 참이면 그 누름은 여기서 썼다(칼질로 넘기지 않는다) */
export function stepDeed(w: SoulWorld, d: Deed, input: DeedInput, t: number, dt: number): boolean {
  if (d.stage === 'done') return false;
  if (d.stage === 'flop') {
    if (t >= d.until) d.stage = 'done';
    return true;
  }
  if (d.soul === 'tusk') return ram(w, d, input, t, dt);
  if (d.soul === 'tongue') return lick(w, d, input, t, dt);
  if (t >= d.until) d.stage = 'done';
  return true;
}

// ── 엄니 ─────────────────────────────────────────────

/** 이마 앞에 겹겹이: 셋씩 한 줄 */
const seatOf = (w: SoulWorld, dir: number, i: number): Point => {
  const side = [0, -17, 17][i % 3]!;
  const far = w.me.r + 13 + Math.floor(i / 3) * 15;
  return {
    x: w.me.x + Math.cos(dir) * far - Math.sin(dir) * side,
    y: w.me.y + Math.sin(dir) * far + Math.cos(dir) * side,
  };
};

function ram(w: SoulWorld, d: Deed, input: DeedInput, t: number, dt: number): boolean {
  const { me } = w;
  if (d.stage === 'after') {
    if (t >= d.until) d.stage = 'done';
    else if (input.tap) {
      // 베며 옆으로: 스틱이 가리키는 옆, 가운데면 졸개가 많은 옆
      const lean = input.my * Math.cos(d.dir) - input.mx * Math.sin(d.dir);
      let side = Math.sign(Math.abs(lean) > 0.2 ? lean : 0);
      if (side === 0)
        for (const b of w.bodies())
          if (!b.still && gap(me, b) < 120)
            side += Math.sign((b.y - me.y) * Math.cos(d.dir) - (b.x - me.x) * Math.sin(d.dir));
      Object.assign(d, {
        stage: 'slash',
        dir: d.dir + (side < 0 ? -1 : 1) * (Math.PI / 2),
        until: t + TUSK.slashMs,
        safe: true,
        hit: new Set(),
      });
      w.tell({ type: 'slash', at: { x: me.x, y: me.y }, dir: d.dir });
      return true;
    }
    return false;
  }
  if (d.stage === 'slash') {
    slide(w, d.dir, (TUSK.slash / TUSK.slashMs) * dt);
    for (const b of w.bodies())
      if (!b.still && !d.hit.has(b.id) && gap(me, b) < TUSK.slashR + b.r) {
        d.hit.add(b.id);
        w.hurt(b.id, 1);
        if (!b.big) w.fling(b.id, toward(me, b), 420);
      }
    if (t >= d.until) finish(d);
    return true;
  }
  const { size } = HANDS[d.hand];
  const { far } = d;
  let left = Math.min((TUSK.speed * dt) / 1000, far - d.gone);
  const [cos, sin] = [Math.cos(d.dir), Math.sin(d.dir)];
  while (left > 0.01) {
    const go = Math.min(6, left);
    left -= go;
    d.gone += go;
    // 붙은 것이 있으면 맨 앞줄이 벽에 닿을 때
    const nose = d.stuck.length > 0 ? me.r + 10 + Math.floor((d.stuck.length - 1) / 3) * 15 : 0;
    const [x, y] = [me.x + cos * go, me.y + sin * go];
    const front = { x: x + cos * nose, y: y + sin * nose };
    const rock = w
      .bodies()
      .find(
        (b) => b.still && gap(b, front) < b.r + (nose > 0 ? 8 : me.r) && ahead(me, b, cos, sin),
      );
    if (rock || !w.open(front.x, front.y, nose > 0 ? 8 : me.r)) {
      // 벽을 비스듬히 스치면 벽을 따라 간다
      if (!rock && d.gone < far - 20 && slide(w, d.dir, go, nose)) {
        carry(w, d);
        continue;
      }
      return slam(w, d, front, rock?.id ?? null, t);
    }
    [me.x, me.y] = [x, y];
    for (const b of w.bodies()) {
      if (b.still || d.hit.has(b.id)) continue;
      const [dx, dy] = [b.x - me.x, b.y - me.y];
      const along = dx * cos + dy * sin;
      const off = dy * cos - dx * sin;
      const deep = me.r + b.r + 8 + (b.big ? 0 : nose * 0.8);
      if (along < -b.r || along > deep || Math.abs(off) > TUSK.half * size + b.r * 0.6) continue;
      d.hit.add(b.id);
      if (b.pass) {
        w.hurt(b.id, 1);
        continue;
      }
      if (b.big) {
        const end = TUSK.wallNear + b.r;
        const wall = !w.open(b.x + cos * end, b.y + sin * end, 1);
        w.tell({ type: 'big', at: { x: b.x, y: b.y }, dir: d.dir, id: b.id, wall });
        w.hurt(b.id, TUSK.big + (wall ? TUSK.wall : 0));
        slide(w, d.dir + Math.PI, TUSK.bounce);
        for (const [i, id] of d.stuck.entries()) w.fling(id, d.dir + 2.2 + (i % 3) * 0.6, 300);
        d.stuck = [];
        finish(d, t);
        return true;
      }
      w.hurt(b.id, 1);
      if (d.stuck.length >= TUSK.most) {
        w.fling(b.id, d.dir + Math.sign(off || 1) * 1.2, 380);
        continue;
      }
      w.grip(b.id);
      d.stuck.push(b.id);
      w.tell({ type: 'stick', at: { x: b.x, y: b.y }, n: d.stuck.length });
    }
    carry(w, d);
  }
  if (d.gone < far - 0.01) return true;
  // 벽까지 못 갔으면 앞으로 와르르 쏟는다
  for (const [i, id] of d.stuck.entries()) w.fling(id, d.dir + ((i % 3) - 1) * 0.35, 460);
  d.stuck = [];
  finish(d, t);
  return true;
}
const ahead = (a: Point, b: Point, cos: number, sin: number) =>
  (b.x - a.x) * cos + (b.y - a.y) * sin > 0;

function carry(w: SoulWorld, d: Deed): void {
  for (const [i, id] of d.stuck.entries()) {
    const p = seatOf(w, d.dir, i);
    w.move(id, p.x, p.y);
  }
}
/** 막힌 쪽은 두고 트인 쪽으로만. 거의 못 가면 거짓 */
function slide(w: SoulWorld, dir: number, go: number, nose = 0): boolean {
  const { me } = w;
  const [cx, cy] = [Math.cos(dir), Math.sin(dir)];
  const r = nose > 0 ? 8 : me.r;
  const can = (dx: number, dy: number) =>
    w.open(me.x + dx + cx * nose, me.y + dy + cy * nose, r) && w.open(me.x + dx, me.y + dy, me.r);
  if (can(cx * go, cy * go)) {
    me.x += cx * go;
    me.y += cy * go;
    return true;
  }
  for (const [dx, dy] of [
    [cx * go, 0],
    [0, cy * go],
  ] as const)
    if (Math.abs(dx + dy) > go * 0.85 && can(dx, dy)) {
      me.x += dx;
      me.y += dy;
      return true;
    }
  return false;
}
function slam(w: SoulWorld, d: Deed, at: Point, still: number | null, t: number): boolean {
  const n = d.stuck.length;
  for (const id of d.stuck) w.hurt(id, 1);
  // 붙은 놈이 차례로 떨어진다
  for (const [i, id] of d.stuck.entries())
    w.fling(id, d.dir + Math.PI + (((i * 5) % 7) / 6 - 0.5) * 1.9, 190 + (i % 3) * 45, 70 + i * 45);
  w.tell({ type: 'slam', at, dir: d.dir, n, still });
  d.stuck = [];
  if (n > 0) finish(d, t);
  else {
    d.stage = 'flop';
    d.until = t + TUSK.dizzy;
    d.safe = false;
    w.tell({ type: 'flop', at: { x: w.me.x, y: w.me.y }, dir: d.dir });
  }
  return true;
}
/** 칼이면 잠깐 이어서 벨 수 있다 */
function finish(d: Deed, t?: number): void {
  d.safe = false;
  if (d.soul === 'tusk' && d.hand === 'sword' && t !== undefined) {
    d.stage = 'after';
    d.until = t + TUSK.after;
  } else d.stage = 'done';
}

// ── 혀 ───────────────────────────────────────────────

function lick(w: SoulWorld, d: Deed, input: DeedInput, t: number, dt: number): boolean {
  const { me } = w;
  const l = d.line!;
  const mouth = (i: number): Point => {
    const far = me.r + TONGUE.held - 13 + i * 13;
    return { x: me.x + Math.cos(d.dir) * far, y: me.y + Math.sin(d.dir) * far };
  };
  if (d.stage === 'hold') {
    if (typeof input.aim === 'number') d.dir = input.aim;
    else if (Math.hypot(input.mx, input.my) > 0.3) d.dir = Math.atan2(input.my, input.mx);
    for (const [i, id] of d.stuck.entries()) {
      const p = mouth(i);
      w.move(id, p.x, p.y);
    }
    const drop = input.dash;
    if (!input.tap && !drop && t < d.until) return false;
    const n = d.stuck.length;
    for (const [i, id] of d.stuck.entries())
      w.fling(id, d.dir + (i - (n - 1) / 2) * 0.42, drop ? 120 : TONGUE.spit);
    if (!drop) w.tell({ type: 'spit', at: { x: me.x, y: me.y }, dir: d.dir });
    d.stuck = [];
    d.stage = 'done';
    // 구르기는 그대로 구른다
    return !drop;
  }
  const was = { ...l.tip };
  const how = stepLine(
    l,
    {
      me,
      catches: () =>
        w
          .bodies()
          .filter((b) => !b.pass)
          .map((b) => ({ ...b, heft: b.big || b.still ? 'heavy' : 'light' }) as const),
      open: (x, y) => w.open(x, y, 1),
      move: (id, p) => w.move(id, p.x, p.y),
      moveMe: (p) => {
        // 벽 안으로는 안 들어간다
        if (!w.open(p.x, p.y, me.r)) return false;
        [me.x, me.y] = [p.x, p.y];
        return true;
      },
      half: TONGUE.half * HANDS[d.hand].size,
      mouth: me.r + TONGUE.held - 13,
    },
    t,
    dt,
  );
  // 박힌 것은 혀끝이 스치면 맞는다
  for (const b of w.bodies()) {
    if (!b.pass || d.hit.has(b.id) || l.stage === 'reel') continue;
    const [dx, dy] = [l.tip.x - was.x, l.tip.y - was.y];
    const q = ((b.x - was.x) * dx + (b.y - was.y) * dy) / (dx * dx + dy * dy || 1);
    const k = Math.min(1, Math.max(0, q));
    if (gap(b, { x: was.x + dx * k, y: was.y + dy * k }) > b.r + TONGUE.half) continue;
    d.hit.add(b.id);
    w.hurt(b.id, 1);
  }
  if (how === 'hooked') {
    const c = l.caught.at(-1);
    if (l.stage === 'zip') {
      d.safe = true;
      w.tell({ type: 'zip', at: { ...l.tip }, dir: d.dir });
    } else if (c) {
      w.grip(c.id);
      w.hurt(c.id, 1);
      w.tell({ type: 'lick', at: { x: c.x, y: c.y }, n: l.caught.length });
    }
  }
  if (how === 'arrived' && l.stage === 'done') {
    // 날아가 닿았다. 닿은 뒤에도 잠깐은 안 맞는다
    const big = l.caught.find((c) => c.heft === 'heavy');
    const body = big && w.bodies().find((b) => b.id === big.id);
    if (body?.big) {
      w.tell({ type: 'big', at: { x: body.x, y: body.y }, dir: d.dir, id: body.id, wall: false });
      w.hurt(body.id, TONGUE.big);
    }
    d.stage = 'after';
    d.until = t + TONGUE.calm;
  } else if (how === 'arrived') {
    d.stage = 'hold';
    d.stuck = l.caught.map((c) => c.id);
    d.until = t + TONGUE.most;
  } else if (how === 'slipped') {
    d.stage = 'flop';
    d.until = t + TONGUE.slack;
    w.tell({ type: 'whiff', at: { ...l.tip }, dir: d.dir });
  } else if (d.stage === 'after') {
    if (t >= d.until) finish(d);
    return false;
  }
  return true;
}

// ── 비늘 ─────────────────────────────────────────────

/** 물길을 낸다. 가운데가 제멋대로 휘고, 벽이나 바위에서 끊긴다 */
export function pour(
  w: SoulWorld,
  hand: HandId,
  dir: number,
  bend: number,
  t: number,
  more = 1,
): Stream {
  const { size } = HANDS[hand];
  const far = farOf('scale', hand, more);
  const [cos, sin] = [Math.cos(dir), Math.sin(dir)];
  const path: Point[] = [];
  const rocks = w.bodies().filter((b) => b.still);
  for (let i = 0; i <= far; i += 6) {
    const off = Math.sin((i / far) * Math.PI) * SCALE.bend * bend;
    const p = { x: w.me.x + cos * i - sin * off, y: w.me.y + sin * i + cos * off };
    if (i > 0 && (!w.open(p.x, p.y, 10) || rocks.some((b) => gap(b, p) < b.r + 8))) break;
    path.push(p);
  }
  const s: Stream = {
    path,
    long: (path.length - 1) * 6,
    width: SCALE.width * size,
    at: t,
    until: t + SCALE.ms,
    wet: new Set(),
  };
  w.tell({ type: 'pour', path, width: s.width });
  return s;
}
/** 물길의 어디쯤에 있나. 밖이면 null */
export function onStream(s: Stream, p: Point, slack = 0): number | null {
  let [best, least] = [-1, s.width / 2 + slack];
  for (const [i, q] of s.path.entries()) {
    const d = gap(p, q);
    if (d < least) [best, least] = [i, d];
  }
  return best < 0 ? null : best;
}
/** 물길 위의 것을 끝으로 민다. 끝에 쌓인다 */
export function flow(w: SoulWorld, streams: Stream[], t: number, dt: number): Stream[] {
  const live = streams.filter((s) => t < s.until);
  for (const s of live) {
    if (s.path.length < 2) continue;
    const end = s.path.length - 1;
    for (const b of w.bodies()) {
      if (b.still) continue;
      const i = onStream(s, b, b.r * 0.4);
      if (i === null) continue;
      if (b.big) {
        if (!s.wet.has(b.id)) w.stagger(b.id, 'slip', SCALE.slip);
        s.wet.add(b.id);
        continue;
      }
      if (!s.wet.has(b.id)) {
        s.wet.add(b.id);
        w.hurt(b.id, 1);
      }
      if (b.pass) continue;
      w.stagger(b.id, 'slip', 140);
      if (i >= end - 1) continue;
      const to = s.path[Math.min(end, i + 3)]!;
      const go = Math.min(gap(b, to), (SCALE.flow * dt) / 1000);
      const a = toward(b, to);
      const [x, y] = [b.x + Math.cos(a) * go, b.y + Math.sin(a) * go];
      if (w.open(x, y, b.r * 0.6)) w.move(b.id, x, y);
    }
  }
  return live;
}
/** 물길에서 구르면 끝까지 쓸려 간다. 끝났거나 벗어났으면 거짓 */
export function rideOn(w: SoulWorld, s: Stream, hit: Set<number>, dt: number): boolean {
  const { me } = w;
  const i = onStream(s, me, 14);
  const end = s.path.length - 1;
  if (i === null || i >= end - 1) return false;
  const to = s.path[Math.min(end, i + 4)]!;
  const a = toward(me, to);
  const go = (SCALE.ride * dt) / 1000;
  const [x, y] = [me.x + Math.cos(a) * go, me.y + Math.sin(a) * go];
  if (!w.open(x, y, me.r)) return false;
  [me.x, me.y] = [x, y];
  for (const b of w.bodies()) {
    if (b.still || hit.has(b.id) || gap(me, b) > me.r + b.r + 10) continue;
    hit.add(b.id);
    w.hurt(b.id, 1);
    if (!b.big) w.fling(b.id, toward(me, b), 440);
  }
  return true;
}
