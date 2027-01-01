/**
 * 빨래 줄다리기의 규칙(M9-76f, jobs/laundry.md): 빨랫줄 하나를 염소와 내가 양 끝에서 잡았다.
 * 나는 내 쪽부터 걷고 염소는 제 쪽부터 먹는다. 가운데의 앞치마에 먼저 닿는 쪽이 이긴다. 숫자는 손으로 정한 목표
 */
import type { Rng } from '../../core/rng';

export type Cloth = 'sock' | 'jacket' | 'pants' | 'quilt' | 'apron';
/** 내 쪽에서 가까운 차례대로. heave: 몇 번 당겨야 빠지나 */
export const CLOTHES: readonly { id: Cloth; heave: number }[] = [
  { id: 'sock', heave: 5 },
  { id: 'jacket', heave: 7 },
  { id: 'pants', heave: 9 },
  { id: 'quilt', heave: 11 },
  { id: 'apron', heave: 13 },
];
const QUILT = 3;
const APRON = 4;
export const LAUNDRY = {
  /** 염소 쪽에 걸린 것(행주·수건·베갯잇). 이것이 다 없어지면 앞치마 차례 */
  spare: 3,
  me: 12,
  goat: 20,
  rope: 142,
  /** 이보다 바짝 붙지는 못한다 */
  near: 62,
  stomp: 620,
  run: 205,
  /** 끌려가며 옆으로 움직이는 빠르기 */
  steer: 165,
  /** 우물거린 시간이 이만큼 쌓이면 한 장을 삼킨다 */
  eat: 10500,
  heave: 210,
  /** 귀를 눕힌 뒤 버티기까지 */
  tell: 620,
  brace: 1000,
  /** 버틸 때 당겨 올이 나간 뒤 손이 얼얼한 시간 */
  sting: 520,
  /** 두 번째에는 찢어진다 */
  rips: 2,
  /** 올이 나가면 도로 끌려가는 몫과 염소가 그 틈에 더 먹는 몫 */
  slip: 5,
  ripEat: 0.3,
  fall: 900,
  safe: 1500,
  /** 부딪쳐 넘어지는 사이 염소가 더 먹는 몫 */
  bump: 0.2,
  /** 강아지가 길을 막으면 염소가 놀라 서 있는 시간 */
  stun: 2300,
  pup: 520,
  pupRest: 8500,
  /** 이불이 바람을 안고 내려오는 시간과 염소 등에 닿는 거리 */
  drift: 1500,
  glide: 190,
  land: 46,
} as const;

export interface Pt {
  x: number;
  y: number;
}
export type GoatMode = 'stomp' | 'run' | 'chew' | 'tell' | 'brace' | 'stun' | 'drift' | 'flat';
type Beat = { mode: 'chew' | 'tell' | 'brace'; ms: number };
/** 마당의 살림. 자리는 마당 크기의 몫 */
export const THINGS = [
  { id: 'jar', x: 0.2, y: 0.24, r: 17 },
  { id: 'wood', x: 0.77, y: 0.25, r: 19 },
  { id: 'tub', x: 0.5, y: 0.5, r: 18 },
  { id: 'hen', x: 0.2, y: 0.74, r: 15 },
  { id: 'jar', x: 0.72, y: 0.72, r: 17 },
] as const;
export interface Laundry {
  w: number;
  h: number;
  t: number;
  phase: 'play' | 'end';
  /** 되찾은 빨래. CLOTHES의 몇 번째까지 */
  saved: number;
  /** 염소 쪽에 남은 빨래 */
  spare: number;
  /** 지금 한 장을 얼마나 당겼나 */
  pull: number;
  rips: number;
  eat: number;
  me: Pt & { face: number; downAt: number; pullAt: number; stingAt: number; air: boolean };
  goat: Pt & {
    mode: GoatMode;
    at: number;
    face: number;
    path: Pt[];
    beats: Beat[];
    /** 이번 몸짓이 끝나는 길이 */
    ms: number;
    /** 이 빨래로 몇 번째 서는가 */
    stops: number;
  };
  pup: Pt & { mode: 'heel' | 'dash' | 'block'; face: number; at: number; readyAt: number };
  bumps: number;
  tears: number;
  rides: number;
  blocks: number;
  won: boolean;
}
export interface LaundryInput {
  move: Pt;
  cursor: Pt | null;
  pull: boolean;
  pup: boolean;
}
export type LaundryEvent =
  | { type: 'stomp' | 'run' | 'stop' | 'tell' | 'brace' | 'calm' | 'lift' | 'drift'; at: Pt }
  | { type: 'bump'; at: Pt; thing: number }
  | { type: 'heave'; at: Pt; n: number; of: number }
  | { type: 'rip' | 'tear' | 'ride' | 'flop' | 'pup' | 'block' | 'idle'; at: Pt }
  | { type: 'got'; at: Pt; cloth: Cloth }
  | { type: 'gulp'; at: Pt; left: number }
  | { type: 'over'; won: boolean };

const far = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const thingAt = (s: { w: number; h: number }, i: number): Pt & { r: number } => {
  const q = THINGS[i]!;
  return { x: q.x * s.w, y: q.y * s.h, r: q.r };
};

export const startLaundry = (w: number, h: number, saved = 0): Laundry => ({
  w,
  h,
  t: 0,
  phase: 'play',
  saved: clamp(saved, 0, APRON),
  spare: LAUNDRY.spare,
  pull: 0,
  rips: 0,
  eat: 0,
  me: {
    x: w * 0.34,
    y: h * 0.92,
    face: 1,
    downAt: -1e9,
    pullAt: -1e9,
    stingAt: -1e9,
    air: false,
  },
  goat: {
    x: w * 0.62,
    y: h * 0.9,
    mode: 'stomp',
    at: 0,
    face: 1,
    path: [],
    beats: [],
    ms: LAUNDRY.stomp,
    stops: 0,
  },
  pup: { x: w * 0.2, y: h * 0.92, mode: 'heel', face: 1, at: 0, readyAt: 0 },
  bumps: 0,
  tears: 0,
  rides: 0,
  blocks: 0,
  won: false,
});

/** 염소가 지나갈 길. 살림은 저 혼자 비켜 가지만 끌려오는 나는 모퉁이를 가로질러 온다 */
function route(s: Laundry, rng: Rng): Pt[] {
  const blind = s.saved === APRON;
  const edge = 30;
  // 떠오를 때는 머리 위가 비어야 한다
  const top = s.saved === QUILT ? s.h * 0.34 : edge;
  const clear = (a: Pt, b: Pt) => {
    const d = far(a, b) || 1;
    return Math.min(
      ...THINGS.map((_, i) => {
        const q = thingAt(s, i);
        const k = clamp(((q.x - a.x) * (b.x - a.x) + (q.y - a.y) * (b.y - a.y)) / (d * d), 0, 1);
        return far(q, { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }) - q.r;
      }),
    );
  };
  const path: Pt[] = [];
  let at: Pt = s.goat;
  for (let n = 0; n < (blind ? 4 : 3); n++) {
    let best: Pt | null = null;
    let score = -1e9;
    for (let k = 0; k < 14; k++) {
      const p = { x: rng.range(edge, s.w - edge), y: rng.range(top, s.h - edge) };
      // 폰을 세로로 들면 오른쪽 아래에는 단추가 있다
      if (s.h > s.w && p.x > s.w * 0.66 && p.y > s.h * 0.66) continue;
      const d = far(at, p);
      const v = Math.min(clear(at, p), 24) * 3 + Math.min(d, 210);
      if (v > score) [best, score] = [p, v];
    }
    path.push(best!);
    at = best!;
  }
  return path;
}
function beatsOf(s: Laundry, rng: Rng): Beat[] {
  const chew = (ms: number): Beat => ({ mode: 'chew', ms });
  const tell: Beat = { mode: 'tell', ms: LAUNDRY.tell };
  const brace = (): Beat[] => [tell, { mode: 'brace', ms: LAUNDRY.brace * rng.range(0.85, 1.25) }];
  const odd = s.goat.stops % 2 === 1;
  switch (s.saved) {
    case 0:
      return odd ? [chew(1500), ...brace(), chew(1300)] : [chew(2500)];
    case 1:
      return [chew(1500), ...brace(), chew(1500)];
    case 2:
      return odd
        ? [chew(700), ...brace(), chew(1700)]
        : [chew(1100), ...brace(), chew(900), ...brace(), chew(1100)];
    case QUILT:
      return [...brace(), chew(1700), ...brace(), chew(900)];
    default:
      // 앞치마: 버티는 척만 하고 도로 우물거리기도 한다
      return odd
        ? [...brace(), chew(900), tell, chew(900), ...brace(), chew(900)]
        : [chew(900), tell, chew(900), ...brace(), chew(1300)];
  }
}

export function stepLaundry(s: Laundry, input: LaundryInput, dt: number, rng: Rng): LaundryEvent[] {
  const out: LaundryEvent[] = [];
  s.t += dt;
  if (s.phase !== 'play') return out;
  const { me, goat: q, pup } = s;
  const sec = dt / 1000;
  const at = (p: Pt): Pt => ({ x: p.x, y: p.y });
  const set = (mode: GoatMode, ms: number) => {
    q.mode = mode;
    q.at = s.t;
    q.ms = ms;
  };
  const over = (won: boolean) => {
    s.won = won;
    s.phase = 'end';
    me.air = false;
    set('flat', 1e9);
    out.push({ type: 'over', won });
  };
  /** 염소가 한 장 꿀꺽. 다 먹었으면 앞치마까지 */
  const gulp = () => {
    s.eat = 0;
    if (s.spare > 0) {
      s.spare--;
      out.push({ type: 'gulp', at: at(q), left: s.spare });
    } else {
      out.push({ type: 'gulp', at: at(q), left: -1 });
      over(false);
    }
  };
  const nextBeat = () => {
    const b = q.beats.shift();
    if (!b) {
      set('stomp', LAUNDRY.stomp);
      out.push({ type: 'stomp', at: at(q) });
      return;
    }
    const was = q.mode;
    set(b.mode, b.ms);
    if (b.mode === 'tell' || b.mode === 'brace') out.push({ type: b.mode, at: at(q) });
    else if (was === 'tell' || was === 'brace') out.push({ type: 'calm', at: at(q) });
  };
  const halt = () => {
    q.beats = beatsOf(s, rng);
    q.stops++;
    out.push({ type: 'stop', at: at(q) });
    nextBeat();
  };
  const got = () => {
    const cloth = CLOTHES[s.saved]!.id;
    s.saved++;
    s.pull = 0;
    s.rips = 0;
    q.stops = 0;
    out.push({ type: 'got', at: at(me), cloth });
    if (s.saved >= CLOTHES.length) over(true);
  };
  const heave = (n: number) => {
    const of = CLOTHES[s.saved]!.heave;
    s.pull = Math.min(of, s.pull + n);
    out.push({ type: 'heave', at: at(me), n: s.pull, of });
    if (s.pull >= of) got();
  };

  // ── 염소 ──
  const age = s.t - q.at;
  switch (q.mode) {
    case 'stomp':
      if (age < q.ms) break;
      q.path = route(s, rng);
      set('run', 1e9);
      out.push({ type: 'run', at: at(q) });
      if (s.saved === QUILT) {
        me.air = true;
        out.push({ type: 'lift', at: at(me) });
      }
      break;
    case 'run': {
      const to = q.path[0];
      if (!to) {
        if (me.air) {
          set('drift', LAUNDRY.drift);
          out.push({ type: 'drift', at: at(q) });
        } else halt();
        break;
      }
      const d = far(q, to);
      const go = LAUNDRY.run * sec;
      if (d <= go) {
        q.x = to.x;
        q.y = to.y;
        q.path.shift();
        break;
      }
      q.x += ((to.x - q.x) / d) * go;
      q.y += ((to.y - q.y) / d) * go;
      if (Math.abs(to.x - q.x) > 4) q.face = to.x < q.x ? -1 : 1;
      break;
    }
    case 'drift':
      if (age < q.ms) break;
      me.air = false;
      if (far(me, q) < LAUNDRY.land) {
        s.rides++;
        set('stun', LAUNDRY.stun);
        out.push({ type: 'ride', at: at(q) });
        heave(4);
      } else {
        me.downAt = s.t;
        out.push({ type: 'flop', at: at(me) });
        halt();
      }
      break;
    case 'chew':
      s.eat += dt / LAUNDRY.eat;
      if (s.eat >= 1) gulp();
      if (s.phase === 'play' && age >= q.ms) nextBeat();
      break;
    case 'stun':
    case 'tell':
    case 'brace':
      if (age >= q.ms) nextBeat();
      break;
    default:
  }
  // gulp가 판을 끝낼 수 있다
  if ((s.phase as Laundry['phase']) === 'end') return out;

  // ── 나 ──
  const down = s.t - me.downAt < LAUNDRY.fall;
  const towed = q.mode === 'run' || q.mode === 'drift';
  let move = input.move;
  if (Math.hypot(move.x, move.y) < 0.15 && input.cursor) {
    const d = far(input.cursor, me);
    if (d > 14) move = { x: (input.cursor.x - me.x) / d, y: (input.cursor.y - me.y) / d };
  }
  const n = Math.hypot(move.x, move.y);
  if (towed) {
    if (!down && n > 0.15) {
      const v = (me.air ? LAUNDRY.glide : LAUNDRY.steer) * Math.min(1, n) * sec;
      me.x += (move.x / n) * v;
      me.y += (move.y / n) * v;
    }
    const d = far(me, q);
    if (d > LAUNDRY.rope) {
      me.x = q.x + ((me.x - q.x) / d) * LAUNDRY.rope;
      me.y = q.y + ((me.y - q.y) / d) * LAUNDRY.rope;
    } else if (!me.air && d < LAUNDRY.near) {
      me.x = q.x + ((me.x - q.x) / (d || 1)) * LAUNDRY.near;
      me.y = q.y + ((me.y - q.y) / (d || 1)) * LAUNDRY.near;
    }
  } else if (q.mode === 'stun' || q.mode === 'chew') {
    // 너무 붙어 있으면 줄이 팽팽하게 물러선다
    const d = far(me, q);
    if (d < LAUNDRY.rope * 0.8 && !down) {
      const k = (60 * sec) / (d || 1);
      me.x += (d ? me.x - q.x : -1) * k;
      me.y += (d ? me.y - q.y : 0) * k;
    }
  }
  me.x = clamp(me.x, LAUNDRY.me, s.w - LAUNDRY.me);
  me.y = clamp(me.y, LAUNDRY.me + 6, s.h - LAUNDRY.me);
  me.face = q.x < me.x ? -1 : 1;
  if (q.mode === 'run' && !me.air && s.t - me.downAt > LAUNDRY.safe) {
    const i = THINGS.findIndex((_, k) => far(me, thingAt(s, k)) < thingAt(s, k).r + LAUNDRY.me);
    if (i >= 0) {
      me.downAt = s.t;
      s.bumps++;
      s.eat = Math.min(0.97, s.eat + LAUNDRY.bump);
      out.push({ type: 'bump', at: at(me), thing: i });
    }
  }
  if (input.pull && !down && s.t - me.pullAt > LAUNDRY.heave && s.t - me.stingAt > LAUNDRY.sting) {
    me.pullAt = s.t;
    if (q.mode === 'brace') {
      s.rips++;
      me.stingAt = s.t;
      s.pull = Math.max(0, s.pull - LAUNDRY.slip);
      s.eat = Math.min(0.97, s.eat + LAUNDRY.ripEat);
      if (s.rips < LAUNDRY.rips) out.push({ type: 'rip', at: at(me) });
      else {
        // 찢어진 틈에 염소가 한 장 더 삼킨다
        s.rips = 0;
        s.pull = 0;
        s.tears++;
        me.downAt = s.t;
        out.push({ type: 'tear', at: at(me) });
        gulp();
        if ((s.phase as Laundry['phase']) === 'end') return out;
      }
    } else if (q.mode === 'chew' || q.mode === 'tell' || q.mode === 'stun') heave(1);
    else out.push({ type: 'idle', at: at(me) });
    if ((s.phase as Laundry['phase']) === 'end') return out;
  }

  // ── 강아지 ──
  if (input.pup && q.mode === 'run' && !me.air && pup.mode === 'heel' && s.t >= pup.readyAt) {
    pup.mode = 'dash';
    pup.at = s.t;
    pup.readyAt = s.t + LAUNDRY.pupRest;
    out.push({ type: 'pup', at: at(pup) });
  }
  const to = q.path[0] ?? q;
  const d = far(q, to) || 1;
  const goal =
    pup.mode === 'heel'
      ? { x: me.x - me.face * 34, y: me.y + 8 }
      : { x: q.x + ((to.x - q.x) / d) * 40, y: q.y + ((to.y - q.y) / d) * 40 };
  const gap = far(pup, goal);
  const go = Math.min(gap, (pup.mode === 'heel' ? 260 : LAUNDRY.pup) * sec);
  if (pup.mode !== 'block' && gap > 6) {
    pup.x = clamp(pup.x + ((goal.x - pup.x) / gap) * go, 12, s.w - 12);
    pup.y = clamp(pup.y + ((goal.y - pup.y) / gap) * go, 12, s.h - 8);
    pup.face = goal.x < pup.x ? -1 : 1;
  }
  if (pup.mode === 'dash') {
    if (q.mode !== 'run') pup.mode = 'heel';
    else if (far(pup, goal) < 14 || s.t - pup.at > 900) {
      pup.mode = 'block';
      pup.face = -q.face;
      s.blocks++;
      q.path = [];
      q.beats = [];
      set('stun', LAUNDRY.stun);
      out.push({ type: 'block', at: at(q) });
    }
  } else if (pup.mode === 'block' && q.mode !== 'stun') pup.mode = 'heel';
  return out;
}
