/**
 * 곶감 서리의 장독대(M9-91): 순수 규칙. 둘이 항아리 하나에 들어가 항아리째 걷는다.
 * 포졸은 한 번에 하나만 돌아본다. 돌아보기 전에 어깨가 먼저 움직인다. 보는 동안 멈춰 있으면 모른다.
 */
import type { Point } from './chase';

/** 마당(360×640 화면의 좌표) */
export const YARD = { left: 26, right: 334, top: 176, bottom: 548 } as const;
export const JAR = {
  r: 24,
  speed: 62,
  /** 들어가기 전에 걷는 빠르기 */
  walk: 130,
  /** 이만큼 가까우면 뛰어들 수 있다 */
  near: 46,
  /** 다른 항아리와의 사이 */
  gap: 38,
  open: 2.4,
  shoulder: 0.5,
  look: 1.4,
  /** 고개가 다 돌아오기까지 */
  blink: 0.12,
  scene: 2.6,
  rest: 1.5,
  /** 이만큼 들키면 포졸이 먼저 뒤돌아 준다 */
  kind: 3,
  /** 뛰어든 뒤 포졸이 들어오기까지 */
  arrive: 0.7,
} as const;
export const JARS: readonly Point[] = [250, 340, 430].flatMap((y, row) =>
  [58, 142, 226, 310].map((x) => ({ x: x + (row === 1 ? 6 : 0), y })),
);
/** 우리가 들어오는 곳과 뒷문 */
export const ENTER: Point = { x: 40, y: 520 };
export const GATE: Point = { x: 300, y: 184 };
/** 포졸이 처음 들여다보는 항아리 */
const FIRST = [2, 7, 9] as const;

export interface JarGuard {
  jar: number;
  mode: 'open' | 'turn' | 'look';
  t: number;
}
export interface Jars {
  me: Point & { face: number; moving: boolean };
  /** 우리가 든 항아리의 번호 */
  inJar: number | null;
  /** 뛰어든 뒤 흐른 시간 */
  t: number;
  guards: JarGuard[];
  /** 누가 돌아볼 차례인가 */
  turn: number;
  seen: number;
  /** 들킨 장면이 끝날 때까지, 그 뒤 쉬는 시간까지 남은 것 */
  freeze: number;
  end: boolean;
}
export type JarEvent =
  | { type: 'in' | 'arrive' | 'out' | 'again' | 'kind' }
  | { type: 'turn' | 'look' | 'seen'; i: number };

export const startJars = (): Jars => ({
  me: { ...ENTER, face: 1, moving: false },
  inJar: null,
  t: 0,
  guards: [],
  turn: 0,
  seen: 0,
  freeze: 0,
  end: false,
});

const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const nearJar = (j: Jars): number | null => {
  if (j.inJar !== null) return null;
  let best: number | null = null;
  let least: number = JAR.near;
  for (const [i, p] of JARS.entries()) if (far(p, j.me) < least) [best, least] = [i, far(p, j.me)];
  return best;
};
/** 지금 우리를 보는 포졸 */
export const looking = (j: Jars): number =>
  j.guards.findIndex((g) => g.mode === 'look' && g.t > JAR.blink);

function walk(j: Jars, vx: number, vy: number, dt: number): void {
  const { me } = j;
  const len = Math.hypot(vx, vy);
  me.moving = len > 0.15;
  if (!me.moving) return;
  const go = ((j.inJar === null ? JAR.walk : JAR.speed) * dt) / Math.max(1, len);
  me.x += vx * go;
  me.y += vy * go;
  if (Math.abs(vx) > 0.2) me.face = Math.sign(vx);
  const gap = j.inJar === null ? 30 : JAR.gap;
  for (const [i, p] of JARS.entries()) {
    const d = far(p, me);
    if (i === j.inJar || d >= gap || d === 0) continue;
    // 부딪히면 옆으로 미끄러진다
    me.x = p.x + ((me.x - p.x) / d) * gap;
    me.y = p.y + ((me.y - p.y) / d) * gap;
  }
  me.x = Math.max(YARD.left, Math.min(YARD.right, me.x));
  me.y = Math.max(YARD.top, Math.min(YARD.bottom, me.y));
}

/** 다음에 열어 볼 항아리: 우리 것과 다른 포졸의 것은 건너뛴다 */
function nextJar(j: Jars, from: number): number {
  for (let k = 5; k < 5 + JARS.length; k++) {
    const i = (from + k) % JARS.length;
    const near = far(JARS[i]!, j.me) < 60;
    if (i !== j.inJar && !near && !j.guards.some((g) => g.jar === i)) return i;
  }
  return from;
}

function stepGuards(j: Jars, dt: number, out: JarEvent[]): void {
  const i = j.turn;
  const g = j.guards[i]!;
  for (const o of j.guards) o.t += dt;
  const go = (mode: JarGuard['mode']) => {
    g.mode = mode;
    g.t = 0;
  };
  if (g.mode === 'open' && g.t >= JAR.open) {
    if (j.seen >= JAR.kind) {
      go('open');
      return;
    }
    go('turn');
    out.push({ type: 'turn', i });
  } else if (g.mode === 'turn' && g.t >= JAR.shoulder) {
    go('look');
    out.push({ type: 'look', i });
  } else if (g.mode === 'look' && g.t >= JAR.look) {
    go('open');
    g.jar = nextJar(j, g.jar);
    j.turn = (i + 1) % j.guards.length;
    // 다음 사람은 그동안 뚜껑을 열고 있었다
    j.guards[j.turn]!.t = 0;
  }
}

export function stepJars(j: Jars, vx: number, vy: number, dive: boolean, dt: number): JarEvent[] {
  const out: JarEvent[] = [];
  if (j.end) return out;
  if (j.freeze > 0) {
    j.freeze -= dt;
    j.me.moving = false;
    if (j.freeze > 0) return out;
    out.push({ type: j.seen >= JAR.kind ? 'kind' : 'again' });
  }
  walk(j, vx, vy, dt);
  if (j.inJar === null) {
    const at = nearJar(j);
    if (dive && at !== null) {
      j.inJar = at;
      Object.assign(j.me, JARS[at]!, { moving: false });
      out.push({ type: 'in' });
    }
    return out;
  }
  j.t += dt;
  if (j.guards.length === 0) {
    if (j.t < JAR.arrive) return out;
    j.guards = FIRST.map((jar) => ({ jar: jar === j.inJar ? jar + 1 : jar, mode: 'open', t: 0 }));
    out.push({ type: 'arrive' });
  }
  stepGuards(j, dt, out);
  const eye = looking(j);
  if (eye >= 0 && j.me.moving) {
    j.seen++;
    j.freeze = JAR.scene + JAR.rest;
    const g = j.guards[eye]!;
    g.mode = 'open';
    g.t = 0;
    j.turn = (eye + 1) % j.guards.length;
    out.push({ type: 'seen', i: eye });
    return out;
  }
  if (far(j.me, GATE) < 26) {
    j.end = true;
    out.push({ type: 'out' });
  }
  return out;
}
