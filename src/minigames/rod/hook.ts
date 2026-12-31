/**
 * 막둥이의 몸과 낚싯바늘(M9-113, docs/design/jobs/rod.md §2.1). 네 장면이 함께 쓴다.
 * 톡 누르면 앞에서 걸릴 것에 저절로, 꾹 누르면 세상이 느려지고 겨눈 쪽으로.
 */
import { aimFor, cast, stepLine, type Catch, type Line, type PullWorld } from '../../core/pull';
import type { Point } from '../../world/walk';

export const HOOK = {
  reach: 230,
  speed: 620,
  /** 저절로 잡아 주는 폭: 보는 쪽에서 좌우로 */
  cone: (60 * Math.PI) / 180,
  /** 이보다 오래 누르면 겨누기 */
  hold: 250,
  slow: 0.5,
  half: 6,
  mouth: 30,
  /** 날아가 닿은 뒤 안 맞는 동안 */
  safe: 250,
} as const;
export const ME = { r: 11, walk: 150, run: 1.6, dash: 330, dashMs: 280, dashWait: 600 } as const;

export interface Me extends Point {
  r: number;
  /** 보는 쪽(라디안)과 그림의 좌우 */
  dir: number;
  look: -1 | 1;
  moving: boolean;
  running: boolean;
  dash: { dir: number; at: number } | null;
  dashAt: number;
  /** 이때까지 못 움직인다 */
  stun: number;
  /** 이때까지 안 맞는다 */
  safe: number;
  swungAt: number;
}
export interface Hook {
  line: Line | null;
  readyAt: number;
  pressAt: number | null;
  /** 겨누는 쪽. 겨누지 않으면 null */
  aim: number | null;
  /** 지금 톡 누르면 걸릴 것 */
  pick: Catch | null;
  casts: number;
  reach: number;
}
export interface RodInput {
  x: number;
  y: number;
  run: boolean;
  dash: boolean;
  attack: boolean;
  hook: boolean;
  held: boolean;
  /** 마우스나 단추를 끈 쪽 */
  point: number | null;
}
export const IDLE: RodInput = {
  x: 0,
  y: 0,
  run: false,
  dash: false,
  attack: false,
  hook: false,
  held: false,
  point: null,
};
export const newMe = (x: number, y: number): Me => ({
  x,
  y,
  r: ME.r,
  dir: Math.PI / 2,
  look: 1,
  moving: false,
  running: false,
  dash: null,
  dashAt: -1e9,
  stun: 0,
  safe: 0,
  swungAt: -1e9,
});
export const newHook = (reach: number = HOOK.reach): Hook => ({
  reach,
  line: null,
  readyAt: 0,
  pressAt: null,
  aim: null,
  pick: null,
  casts: 0,
});
/** 줄이 나를 붙들고 있나: 휘두르거나 날아가는 동안에는 걷지 않는다 */
export const tied = (h: Hook): boolean =>
  h.line !== null && ['taut', 'swing', 'zip'].includes(h.line.stage);

/** 걸음. 막힌 곳은 place가 정한다 */
export function stepMe(
  me: Me,
  h: Hook,
  input: RodInput,
  t: number,
  dt: number,
  place: (to: Point) => void,
): 'dash' | null {
  const far = Math.hypot(input.x, input.y);
  me.moving = false;
  if (t < me.stun || tied(h)) return null;
  if (far > 0.15 && !me.dash) {
    me.dir = Math.atan2(input.y, input.x);
    if (Math.abs(input.x) > 0.2) me.look = input.x > 0 ? 1 : -1;
  }
  let out: 'dash' | null = null;
  if (input.dash && !me.dash && t > me.dashAt + ME.dashWait) {
    me.dash = { dir: me.dir, at: t };
    me.dashAt = t;
    me.safe = Math.max(me.safe, t + ME.dashMs);
    out = 'dash';
  }
  if (me.dash) {
    if (t - me.dash.at > ME.dashMs) me.dash = null;
    else {
      const go = (ME.dash * dt) / 1000;
      place({ x: me.x + Math.cos(me.dash.dir) * go, y: me.y + Math.sin(me.dash.dir) * go });
      return out;
    }
  }
  if (far < 0.15 || h.aim !== null) return out;
  me.moving = true;
  me.running = input.run;
  const go = (ME.walk * (input.run ? ME.run : 1) * Math.min(1, far) * dt) / 1000;
  place({ x: me.x + (input.x / far) * go, y: me.y + (input.y / far) * go });
  return out;
}

export type HookEvent =
  | { type: 'cast' }
  | { type: 'hooked'; c: Catch }
  | { type: 'slipped' | 'arrived' | 'swung'; c: Catch | null };

/** 누르고 떼는 것과 줄의 한 걸음. wait: 다시 던지기까지 */
export function stepHook(
  h: Hook,
  me: Me,
  w: PullWorld,
  input: RodInput,
  t: number,
  dt: number,
  wait: number,
): HookEvent[] {
  const out: HookEvent[] = [];
  const free = !h.line && t >= h.readyAt && t >= me.stun;
  if (input.hook) h.pressAt = t;
  const toward = input.point ?? me.dir;
  h.pick = free ? aimFor(me, toward, HOOK.cone, h.reach, w.catches()) : null;
  if (h.pressAt !== null) {
    const long = t - h.pressAt > HOOK.hold;
    if (long && input.held && free) {
      const lean = Math.hypot(input.x, input.y) > 0.3 ? Math.atan2(input.y, input.x) : null;
      h.aim = input.point ?? lean ?? h.aim ?? me.dir;
    }
    if (!input.held) {
      if (free) {
        const at = h.aim === null ? h.pick : null;
        const dir = h.aim ?? (at ? Math.atan2(at.y - me.y, at.x - me.x) : toward);
        h.line = cast(me, dir, h.reach + (at?.r ?? 0), HOOK.speed, t);
        h.casts += 1;
        me.dir = dir;
        if (Math.abs(Math.cos(dir)) > 0.15) me.look = Math.cos(dir) > 0 ? 1 : -1;
        out.push({ type: 'cast' });
        h.pressAt = null;
        h.pick = null;
      } else if (t - h.pressAt > 300) h.pressAt = null; // 조금 일찍 누른 것은 기억한다
      h.aim = null;
    }
  }
  const { line } = h;
  if (!line) return out;
  const e = stepLine(line, w, t, dt, { mx: input.x, my: input.y });
  const c = line.caught[0] ?? null;
  if (e === 'hooked') out.push({ type: 'hooked', c: c! });
  else if (e === 'slipped' || e === 'arrived' || e === 'swung') {
    out.push({ type: e, c });
    if (e === 'arrived' && c?.heft === 'heavy') me.safe = Math.max(me.safe, t + HOOK.safe);
  }
  if (line.stage === 'zip') me.safe = Math.max(me.safe, t + 60);
  if (line.stage === 'done') {
    h.line = null;
    h.readyAt = t + wait;
  }
  return out;
}
