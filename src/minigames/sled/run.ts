/**
 * 눈사태 썰매(M9-63)의 규칙과 길. 화면도 난수도 모른다: 길은 손으로 놓았다(지시서 `jobs/sled.md`).
 * 뒤에서 하얀 벽이 따라오고, 부딪히면 벽이 다가온다. 벽에 덮여도 그 자리에서 이어 간다
 */
import { HATS_MAX, type HatKind } from '../../data/sled';

export const HALF = 152;
const SLED_R = 11;
const SPEED = { snow: 260, ice: 280, tuck: 1.25, hurt: 0.5 } as const;
const SIDE = { v: 250, tuck: 0.7, snow: 0.09, ice: 0.35 } as const;
const HURT_MS = 1000;
const SAFE_MS = 1100;
export const AIR = { hop: 420, ramp: 350, big: 1100 } as const;
/** 둔덕 이만큼 앞에서부터 누르면 웅크렸다가 둔덕에서 뛴다 */
export const CROUCH = 210;
export const WALL = { start: 210, most: 250, v: 248 } as const;
export const BURY_MS = 1500;
const HELP = { y: 190, v: 90 } as const;
/** 벼랑에서 눈사태가 양옆으로 좁혀 오는 길의 반 폭 */
const NARROW = 84;

/** 고비가 시작하는 곳과 벼랑 끝 */
export const PARTS = [0, 4200, 8700, 13300] as const;
export const EDGE = 16600;
export type Part = 0 | 1 | 2 | 3;
export const partAt = (y: number): Part =>
  (y < PARTS[1] ? 0 : y < PARTS[2] ? 1 : y < PARTS[3] ? 2 : 3) as Part;

export type RowKind = 'pine' | 'hole' | 'rock' | 'crack';
export interface Row {
  y: number;
  kind: RowKind;
  /** 빈 문의 가운데와 폭 */
  gap: number;
  w: number;
  items: { x: number; r: number }[];
}

/** 빈 문 말고는 다 막힌 줄 */
function wallRow(y: number, kind: RowKind, gap: number, w: number, r: number): Row {
  const items: Row['items'] = [];
  const step = r * 2 + 12;
  for (let x = gap - w / 2 - r; x > -HALF - 40; x -= step) items.push({ x, r });
  for (let x = gap + w / 2 + r; x < HALF + 40; x += step) items.push({ x, r });
  return { y, kind, gap, w, items };
}
const holes = (y: number, xs: readonly number[], gap: number, w: number): Row => ({
  y,
  kind: 'hole',
  gap,
  w,
  items: xs.map((x) => ({ x, r: 34 })),
});

const WOODS = [0, 50, -30, -100, -40, 60, 105, 20, -60, -110, -20, 80, 20];
export const RAMPS = [9200, 10250, 11300, 12400] as const;
export const ROWS: readonly Row[] = [
  ...WOODS.map((gap, i) => wallRow(600 + i * 280, 'pine', gap, 152 - i * 2.8, 13)),
  holes(4760, [0], 85, 96),
  holes(5260, [70], -40, 110),
  holes(5760, [-80, 10], 95, 100),
  holes(6260, [90, 0], -90, 104),
  holes(6760, [-100, 100], 0, 120),
  holes(7260, [-10, 80], -95, 96),
  holes(7760, [-90, 0], 90, 100),
  holes(8240, [40, 126], -50, 110),
  // 둔덕 너머의 바위: 뛰거나 빈 문으로 비킨다
  wallRow(RAMPS[0] + 175, 'rock', -50, 112, 17),
  wallRow(RAMPS[1] + 175, 'rock', 60, 108, 17),
  wallRow(RAMPS[2] + 175, 'rock', -70, 108, 17),
  wallRow(RAMPS[3] + 175, 'rock', 40, 108, 17),
  wallRow(14000, 'crack', 40, 100, 20),
  wallRow(14850, 'crack', -36, 96, 20),
  wallRow(15600, 'crack', 20, 96, 20),
];
export const SNOWMAN = { x: 100, y: 600 + 6 * 280 + 140 } as const;
/** 셋째 둔덕 너머 바위 줄 뒤에서 자는 곰 */
export const BEAR = { x: 70, y: RAMPS[2] + 270 } as const;

/** 길의 반 폭. 벼랑에서는 양옆으로 눈사태가 앞지른다 */
export function halfAt(y: number): number {
  const q = Math.max(0, Math.min(1, (y - PARTS[3]) / 700));
  return HALF + (NARROW - HALF) * q * q * (3 - 2 * q);
}

export interface Run {
  x: number;
  y: number;
  vx: number;
  v: number;
  t: number;
  /** 하얀 벽까지의 거리 */
  dist: number;
  /** 떠 있는 동안: 언제 떠서 언제 내리나 */
  upAt: number;
  downAt: number;
  crouch: boolean;
  hurtUntil: number;
  safeUntil: number;
  /** 지나친 줄과 둔덕 */
  passed: number;
  ramps: number;
  bumps: number;
  buried: number;
  /** 묻혀 있는 동안 */
  digUntil: number;
  /** 머리에 얹힌 것, 아래부터 */
  hats: HatKind[];
  snowman: boolean;
  end: boolean;
}
export type RunEvent =
  | { type: 'bump'; kind: RowKind }
  | { type: 'graze' | 'pass' | 'crouch' | 'hop' | 'big' | 'land' | 'snowman' | 'swept' | 'dug' }
  | { type: 'buried' | 'edge' };

export function startRun(from: Part = 0): Run {
  const y = PARTS[from];
  return {
    x: 0,
    y,
    vx: 0,
    v: 120,
    t: 0,
    dist: WALL.start,
    upAt: -1,
    downAt: -1,
    crouch: false,
    hurtUntil: 0,
    safeUntil: 0,
    passed: ROWS.filter((r) => r.y <= y).length,
    ramps: RAMPS.filter((r) => r <= y).length,
    bumps: 0,
    buried: 0,
    digUntil: 0,
    hats: [],
    snowman: y > SNOWMAN.y,
    end: false,
  };
}
export const inAir = (r: Run): boolean => r.t < r.downAt;
/** 떠 있는 높이 0~1. 큰 뛰기가 1 */
export function heightOf(r: Run): number {
  if (!inAir(r)) return 0;
  const all = r.downAt - r.upAt;
  return Math.sin(((r.t - r.upAt) / all) * Math.PI) * (all / AIR.big);
}
/** 머리가 넘치지 않게 다섯까지. 눈은 둘까지만 쌓여, 뒤에 얹히는 우스운 것의 자리가 남는다 */
function wear(r: Run, hat: HatKind): void {
  const same = r.hats.filter((h) => h === hat).length;
  if (r.hats.length < HATS_MAX && same < (hat === 'snow' ? 2 : 1)) r.hats.push(hat);
}
function fly(r: Run, ms: number): void {
  r.upAt = r.t;
  r.downAt = r.t + ms;
  r.crouch = false;
}

export function stepRun(
  r: Run,
  input: { steer: number; tuck: boolean; jump: boolean },
  dt: number,
): RunEvent[] {
  const out: RunEvent[] = [];
  if (r.end) return out;
  const s = dt / 1000;
  r.t += dt;
  if (r.digUntil > 0) {
    if (r.t < r.digUntil) return out;
    r.digUntil = 0;
    r.safeUntil = r.t + 1500;
    r.v = 160;
    r.vx = 0;
    r.dist = WALL.start;
    out.push({ type: 'dug' });
  }
  const flying = inAir(r);
  const icy = partAt(r.y) === 1;
  const hurt = r.t < r.hurtUntil;
  const tuck = input.tuck && !hurt;
  const goal = (icy ? SPEED.ice : SPEED.snow) * (hurt ? SPEED.hurt : 1) * (tuck ? SPEED.tuck : 1);
  r.v += (goal - r.v) * Math.min(1, s / (hurt ? 0.06 : 0.35));
  let want = Math.max(-1, Math.min(1, input.steer)) * SIDE.v * (tuck ? SIDE.tuck : 1);
  const ahead = ROWS[r.passed];
  if (Math.abs(input.steer) < 0.15 && ahead && ahead.y - r.y < HELP.y) {
    // 거의 맞춘 손은 강아지가 문 가운데로 조금 당겨 준다
    const off = ahead.gap - r.x;
    if (Math.abs(off) > 6 && Math.abs(off) < ahead.w / 2 + 12) want = Math.sign(off) * HELP.v;
  }
  r.vx += (want - r.vx) * Math.min(1, s / (icy && !flying ? SIDE.ice : SIDE.snow));
  r.x += r.vx * s;
  r.y += r.v * s;

  const half = halfAt(r.y);
  if (Math.abs(r.x) > half) {
    r.x = Math.sign(r.x) * half;
    if (half < HALF - 10 && r.vx * r.x > 0) {
      r.vx = -Math.sign(r.x) * 160;
      out.push({ type: 'swept' });
    } else r.vx = 0;
  }

  // 벽: 부딪혀 잃는 것은 묻힐 때마다 줄어든다
  const drift = (r.v - WALL.v) * s;
  const soft = drift < 0 ? Math.max(0.4, 1 - r.buried * 0.3) : 1;
  r.dist = Math.min(WALL.most, r.dist + drift * soft);

  // 뛰기
  const ramp = RAMPS[r.ramps];
  if (input.jump && !flying && !r.crouch) {
    if (ramp !== undefined && ramp - r.y < CROUCH) {
      r.crouch = true;
      out.push({ type: 'crouch' });
    } else {
      fly(r, AIR.hop);
      out.push({ type: 'hop' });
    }
  }
  if (ramp !== undefined && r.y >= ramp) {
    r.ramps++;
    const big = r.crouch;
    // 떠서 둔덕을 넘어간 것은 그대로 둔다
    if (big || !inAir(r)) {
      fly(r, big ? AIR.big : AIR.ramp);
      out.push({ type: big ? 'big' : 'hop' });
    }
  }
  if (flying && !inAir(r)) out.push({ type: 'land' });

  if (!r.snowman && r.y > SNOWMAN.y - 14) {
    r.snowman = true;
    if (Math.abs(r.x - SNOWMAN.x) < 34 && !inAir(r)) {
      wear(r, 'bucket');
      out.push({ type: 'snowman' });
    }
  }
  const row = ROWS[r.passed];
  if (row && r.y > row.y - 12) {
    const over = inAir(r) && row.kind !== 'pine';
    const near = Math.min(...row.items.map((i) => Math.abs(i.x - r.x) - i.r - SLED_R));
    if (near < 0 && !over && r.t >= r.safeUntil) {
      r.bumps++;
      r.hurtUntil = r.t + HURT_MS;
      r.safeUntil = r.t + SAFE_MS;
      r.vx = Math.sign(row.gap - r.x || 1) * 200;
      if (row.kind === 'pine') wear(r, r.hats.includes('nest') ? 'snow' : 'nest');
      else wear(r, row.kind === 'hole' ? 'fish' : 'snow');
      out.push({ type: 'bump', kind: row.kind });
    }
    if (r.y > row.y + 12) {
      r.passed++;
      const close = near >= 0 && near < 9 && !over && r.t >= r.safeUntil;
      out.push({ type: close ? 'graze' : 'pass' });
    }
  }
  if (r.y >= EDGE) {
    r.end = true;
    out.push({ type: 'edge' });
  } else if (r.dist <= 0 && !inAir(r)) {
    r.buried++;
    r.digUntil = r.t + BURY_MS;
    r.crouch = false;
    out.push({ type: 'buried' });
  }
  return out;
}

/** 강아지가 볼 곳: 다음 줄의 빈 문. 이미 그 안이면 null */
export function safeSide(r: Run, look = 620): { x: number; row: number } | null {
  const row = ROWS[r.passed];
  if (!row || row.y - r.y > look) return null;
  return { x: row.gap, row: r.passed };
}
