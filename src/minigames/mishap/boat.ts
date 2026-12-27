/**
 * 끌려가는 배(M9-83)의 규칙: 바위를 비키며 줄을 당겨 고기를 지치게 하고, 지친 놈이 뱃전으로 오면 노로 친다.
 * 당기는 동안에는 배가 잘 안 꺾인다: 곧은 물에서 당기고 바위 앞에서 늦춘다
 */
import type { Rng } from '../../core/rng';

/** 배는 화면의 이 높이에 붙어 있고 물이 흘러내린다 */
export const BOAT_Y = 470;
const EDGE: readonly [number, number] = [48, 312];
const BOAT_R = 15;
const SLACK = { v: 140, side: 210, tire: 1 } as const;
const PULL = { v: 220, side: 100, tire: 8 } as const;
/** 빠르기가 바뀌는 데 걸리는 시간 */
const SHIFT_S = 0.4;
/** 기운이 이만큼 남으면 마지막으로 날뛴다 */
export const RAGE = { at: 40, v: 35 } as const;
const SAFE_MS = 900;
/** 바위 줄의 앞뒤 두께 */
const THICK = 16;
/** 이만큼 가까이 스치면 '휙!' */
const GRAZE = 12;
export const CRACKS = 3;
const GAP_X: readonly [number, number] = [62, 298];

export interface Row {
  /** 떠난 곳에서부터의 거리 */
  y: number;
  gap: number;
  w: number;
  kind: 'rock' | 'stake';
}
export interface Drag {
  x: number;
  /** 지나온 길 */
  at: number;
  v: number;
  /** 고기의 기운 100 → 0 */
  tired: number;
  cracks: number;
  safeUntil: number;
  /** 부딪힌 뒤 빈 문 쪽으로 튕기는 빠르기 */
  shove: number;
  rows: Row[];
  /** 이미 지나친 줄 */
  passed: number;
  /** 마지막에 날뛰는 놈인지 */
  wild: boolean;
  t: number;
  end: 'caught' | 'sunk' | null;
}
export type DragEvent = { type: 'bump' | 'graze' | 'pass' | 'caught' | 'sunk'; x: number };

/** ease: 뒤집힌 횟수. 그만큼 문이 넓어진다. tired: 하던 데부터 */
export function startDrag(rng: Rng, ease = 0, tired = 100, wild = true): Drag {
  const rows: Row[] = [];
  const wide = Math.min(48, ease * 16);
  let y = 420;
  let gap = 180;
  for (let i = 0; i < 400; i++) {
    const step = rng.int(50, 150) * (rng.chance(0.5) ? 1 : -1);
    const next = gap + step;
    gap = next < GAP_X[0] || next > GAP_X[1] ? gap - step : next;
    gap = Math.max(GAP_X[0], Math.min(GAP_X[1], gap));
    rows.push({ y, gap, w: rng.int(118, 142) + wide, kind: rng.chance(0.35) ? 'stake' : 'rock' });
    y += rng.int(180, 245);
  }
  return {
    x: 180,
    at: 0,
    v: SLACK.v,
    tired,
    cracks: 0,
    safeUntil: 0,
    shove: 0,
    rows,
    passed: 0,
    wild,
    t: 0,
    end: null,
  };
}
const clamp = (x: number) => Math.max(EDGE[0], Math.min(EDGE[1], x));

export function stepDrag(d: Drag, steer: number, pull: boolean, dt: number): DragEvent[] {
  const out: DragEvent[] = [];
  if (d.end) return out;
  const s = dt / 1000;
  d.t += dt;
  const how = pull ? PULL : SLACK;
  const most = ((PULL.v - SLACK.v) / SHIFT_S) * s;
  const goal = how.v + (d.wild && d.tired < RAGE.at ? RAGE.v : 0);
  d.v += Math.max(-most, Math.min(most, goal - d.v));
  d.at += d.v * s;
  d.x = clamp(d.x + (Math.max(-1, Math.min(1, steer)) * how.side + d.shove) * s);
  d.shove *= Math.exp(-s * 6);
  d.tired = Math.max(0, d.tired - how.tire * s);
  const row = d.rows[d.passed];
  if (row && d.at > row.y - THICK) {
    const off = Math.abs(d.x - row.gap) - (row.w / 2 - BOAT_R);
    if (off > 0 && d.t >= d.safeUntil) {
      d.cracks++;
      d.safeUntil = d.t + SAFE_MS;
      d.v = 80;
      d.shove = Math.sign(row.gap - d.x) * 420;
      out.push({ type: 'bump', x: d.x });
      if (d.cracks >= CRACKS) {
        d.end = 'sunk';
        out.push({ type: 'sunk', x: d.x });
        return out;
      }
    }
    if (d.at > row.y + THICK) {
      d.passed++;
      const near = off > -GRAZE && d.t >= d.safeUntil;
      out.push({ type: near ? 'graze' : 'pass', x: d.x });
    }
  }
  // 바위 사이에서 끝나지 않는다
  if (d.tired <= 0 && (!row || d.at < row.y - 60)) {
    d.end = 'caught';
    out.push({ type: 'caught', x: d.x });
  }
  return out;
}

// ── 뱃전 ─────────────────────────────────────────

export const HITS = 3;
export const RING = 96;
const BOIL_MS = 900;
const UP_MS = 1600;
const BITE_MS = 1000;
const RAM_MS = 700;
const REACH = (50 / 180) * Math.PI;
/** 노를 헛치면 이만큼 못 친다 */
const MISS_MS = 420;

export interface Side {
  /** 고기가 있는 쪽(라디안) */
  angle: number;
  mode: 'circle' | 'boil' | 'up' | 'ram' | 'done';
  /** 지금 모습이 끝나는 때 */
  until: number;
  spin: 1 | -1;
  hits: number;
  cracks: number;
  bite: 'ready' | 'on' | 'rest';
  /** 강아지가 쉬는 동안 남은 솟음 */
  rest: number;
  /** 다음에 노를 들 수 있는 때 */
  ready: number;
  end: 'landed' | 'sunk' | null;
  t: number;
}
export type SideEvent = {
  type: 'boil' | 'up' | 'hit' | 'miss' | 'bite' | 'ram' | 'landed' | 'sunk';
};

export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const round = (s: Side) => 3200 - s.hits * 400;
/** 두 바퀴를 채우기 전에 멈춘다 */
const roam = (s: Side, rng: Rng) => s.t + round(s) * (0.7 + rng.next() * 0.8);

export function startSide(rng: Rng, cracks: number, hits = 0): Side {
  const s: Side = {
    angle: -Math.PI / 2,
    mode: 'circle',
    until: 0,
    spin: 1,
    hits,
    // 금이 둘이면 강아지가 물을 퍼내 하나로 줄여 준다
    cracks: Math.min(1, cracks),
    bite: 'ready',
    rest: 0,
    ready: 0,
    end: null,
    t: 0,
  };
  s.until = roam(s, rng);
  return s;
}

/** face: 바라보는 쪽(라디안). dog: 강아지를 내보낸다 */
export function stepSide(
  s: Side,
  face: number,
  swing: boolean,
  dog: boolean,
  rng: Rng,
  dt: number,
): SideEvent[] {
  const out: SideEvent[] = [];
  if (s.end) return out;
  s.t += dt;
  if (dog && s.bite === 'ready') s.bite = 'on';
  const circle = () => {
    s.mode = 'circle';
    s.spin = rng.chance(0.5) ? 1 : -1;
    s.until = roam(s, rng);
    if (s.bite === 'rest' && --s.rest <= 0) s.bite = 'ready';
  };
  if (swing && s.t >= s.ready && s.mode !== 'ram') {
    if (s.mode === 'up' && Math.abs(wrap(face - s.angle)) <= REACH) {
      s.hits++;
      out.push({ type: 'hit' });
      if (s.hits >= HITS) {
        s.mode = 'done';
        s.end = 'landed';
        out.push({ type: 'landed' });
        return out;
      }
      circle();
      return out;
    }
    s.ready = s.t + MISS_MS;
    out.push({ type: 'miss' });
  }
  if (s.mode === 'circle') s.angle = wrap(s.angle + ((s.spin * Math.PI * 2) / round(s)) * dt);
  if (s.t < s.until) return out;
  switch (s.mode) {
    case 'circle':
      s.mode = 'boil';
      s.until = s.t + BOIL_MS;
      out.push({ type: 'boil' });
      break;
    case 'boil':
      s.mode = 'up';
      s.until = s.t + UP_MS;
      out.push({ type: 'up' });
      if (s.bite === 'on') {
        s.until += BITE_MS;
        s.bite = 'rest';
        s.rest = 2;
        out.push({ type: 'bite' });
      }
      break;
    case 'up':
      s.mode = 'ram';
      s.until = s.t + RAM_MS;
      s.cracks++;
      out.push({ type: 'ram' });
      if (s.cracks >= CRACKS) {
        s.end = 'sunk';
        out.push({ type: 'sunk' });
      }
      break;
    case 'ram':
      circle();
      break;
    default:
  }
  return out;
}
