/**
 * 짐 나르기 규칙(PLAN §4.3 ②, M2-02): 판 계획, 균형 물리(장면·시뮬·테스트가 같이 쓴다), 성과 검증, 보수.
 *
 * - 짐꾼은 길을 저절로 걸어간다. 판의 길이는 길의 길이(walkSec)이고 실시간 제한·실패 종료가 없다.
 * - 짐더미의 기울기(lean)는 받침(support)에서 벗어난 만큼 스스로 커진다(거꾸로 세운 막대).
 *   플레이어는 받침을 좌우로 옮겨 짐 밑을 받친다. 화면에 보이는 기울기 = lean − support.
 * - 받침과 짐의 기울기 차이가 dropLean을 넘으면 맨 위 상자 하나만 떨어지고, 잠시 추스른 뒤 계속 걷는다.
 * - 길의 턱(한 번 밀침)·비탈(한동안 한쪽으로 밂)은 판 계획에 있고 warnSec 전에 화면에 보인다.
 * - 보수는 돈으로 바로 받는다(장터에 팔지 않으므로 판매 포화가 없다).
 */
import type { GameData } from '../../data';
import { statValue } from '../progression';
import { deriveRng } from '../rng';
import type { GameState } from '../state';
import { STAT } from '../statIds';

export interface CarryBump {
  /** 턱을 밟는 판 시간(ms) */
  atMs: number;
  /** 미는 방향(-1 왼쪽, +1 오른쪽) */
  dir: -1 | 1;
}

export interface CarrySlope {
  fromMs: number;
  toMs: number;
  dir: -1 | 1;
}

/** 걸음 흔들림 성분(사인파). 판마다 시드로 정한다 */
export interface CarrySway {
  /** 진동수(Hz) */
  freq: number;
  phase: number;
  /** 가속도 크기(rad/s²) */
  amp: number;
}

/** 이 판의 물리 값(능력치·일감 배율을 반영한 최종값) */
export interface CarryPhysics {
  gravity: number;
  gravityPerBox: number;
  damping: number;
  dropLean: number;
  pointerSensitivity: number;
  keySpeed: number;
  bumpImpulse: number;
  slopeAccel: number;
  warnMs: number;
  recoverMs: number;
}

export interface CarryPlan {
  jobId: string;
  errandId: string;
  errandName: string;
  boxes: number;
  payPerBox: number;
  fullBonusRatio: number;
  walkMs: number;
  physics: CarryPhysics;
  bumps: CarryBump[];
  slopes: CarrySlope[];
  sway: CarrySway[];
}

/** 미니게임 성과: 배달한 상자 수와 상자가 떨어진 판 시간 */
export interface CarryResult {
  delivered: number;
  drops: number[];
}

export const EMPTY_CARRY_RESULT: CarryResult = { delivered: 0, drops: [] };

/** 오늘의 상자당 품삯(궂은 날 품삯 배율 반영, 반올림) */
export function carryPayPerBox(state: GameState, data: GameData, base: number): number {
  return Math.round(base * Math.max(0, statValue(state, data, STAT.carryPayMul)));
}

/** 진행 중인 판(state.jobs.active)의 계획. 진행 중인 짐 나르기 판이 없으면 null */
export function carryPlanFor(state: GameState, data: GameData): CarryPlan | null {
  const active = state.jobs.active;
  if (!active || active.jobId !== data.jobs.carry.id) return null;
  return makeCarryPlan(state, data, active.zoneId, active.day, active.hour);
}

export function makeCarryPlan(
  state: GameState,
  data: GameData,
  errandId: string,
  day: number,
  hour: number,
): CarryPlan {
  const config = data.jobs.carry;
  const errand = data.errandById[errandId];
  if (!errand) throw new Error(`알 수 없는 일감: ${errandId}`);
  const p = config.params;
  const stability = Math.max(0.1, statValue(state, data, STAT.carryStability));
  const grip = Math.max(0.1, statValue(state, data, STAT.carryGrip));
  const rng = deriveRng(state.meta.seed, config.id, day, hour, errandId);
  const walkMs = Math.round(p.walkSec * 1000);

  // 턱: 판의 15%~90% 사이, 서로 2.5초 넘게 떨어지게
  const bumpCount = rng.int(errand.bumps[0], errand.bumps[1]);
  const bumps: CarryBump[] = [];
  const lo = walkMs * 0.15;
  const hi = walkMs * 0.9;
  for (let tries = 0; bumps.length < bumpCount && tries < 50; tries++) {
    const atMs = Math.round(lo + rng.next() * (hi - lo));
    if (bumps.every((b) => Math.abs(b.atMs - atMs) > 2500)) {
      bumps.push({ atMs, dir: rng.next() < 0.5 ? -1 : 1 });
    }
  }
  bumps.sort((a, b) => a.atMs - b.atMs);

  // 비탈: 3~5초, 판의 10%~95% 안
  const slopeCount = rng.int(errand.slopes[0], errand.slopes[1]);
  const slopes: CarrySlope[] = [];
  for (let k = 0; k < slopeCount; k++) {
    const len = Math.round(3000 + rng.next() * 2000);
    const fromMs = Math.round(walkMs * 0.1 + rng.next() * (walkMs * 0.85 - len));
    slopes.push({ fromMs, toMs: fromMs + len, dir: rng.next() < 0.5 ? -1 : 1 });
  }
  slopes.sort((a, b) => a.fromMs - b.fromMs);

  // 걸음 흔들림: 느린 성분 + 걸음 성분
  const swayBase = (p.swayAccel * errand.wobble) / stability;
  const sway: CarrySway[] = [
    { freq: 0.25 + rng.next() * 0.15, phase: rng.next() * Math.PI * 2, amp: swayBase * 0.7 },
    { freq: 0.9 + rng.next() * 0.3, phase: rng.next() * Math.PI * 2, amp: swayBase * 0.5 },
  ];

  return {
    jobId: config.id,
    errandId,
    errandName: errand.name,
    boxes: errand.boxes,
    payPerBox: carryPayPerBox(state, data, errand.payPerBox),
    fullBonusRatio: p.fullBonusRatio,
    walkMs,
    physics: {
      gravity: (p.gravity * errand.wobble) / stability,
      gravityPerBox: p.gravityPerBox,
      damping: p.damping,
      dropLean: p.dropLean,
      pointerSensitivity: p.pointerSensitivity,
      keySpeed: p.keySpeed,
      bumpImpulse: (p.bumpImpulse * errand.wobble) / grip,
      slopeAccel: (p.slopeAccel * errand.wobble) / stability,
      warnMs: Math.round(p.warnSec * 1000),
      recoverMs: Math.round(p.recoverSec * 1000),
    },
    bumps,
    slopes,
    sway,
  };
}

// ── 균형 물리 ────────────────────────────────────────────

export interface CarryBody {
  /** 판 시간(ms) */
  t: number;
  /** 짐더미 기울기(rad, 오른쪽 +) */
  lean: number;
  /** 기울기 속도(rad/s) */
  vel: number;
  /** 받침 위치(rad, 오른쪽 +) */
  support: number;
  /** 지고 있는 상자 수 */
  boxes: number;
  /** 상자가 떨어진 판 시간 */
  drops: number[];
  /** 이 시각까지 추스르는 중(흔들림 없음) */
  recoverUntil: number;
}

export function initialCarryBody(plan: CarryPlan): CarryBody {
  return { t: 0, lean: 0, vel: 0, support: 0, boxes: plan.boxes, drops: [], recoverUntil: 0 };
}

/** 지금 받는 바깥 힘(걸음 흔들림 + 비탈) — rad/s² */
export function carryOuterAccel(plan: CarryPlan, tMs: number): number {
  const s = tMs / 1000;
  let a = 0;
  for (const w of plan.sway) a += w.amp * Math.sin(2 * Math.PI * w.freq * s + w.phase);
  for (const slope of plan.slopes) {
    if (tMs >= slope.fromMs && tMs < slope.toMs) a += slope.dir * plan.physics.slopeAccel;
  }
  return a;
}

/** 상자 수에 따른 기우는 세기 */
export function carryGravity(plan: CarryPlan, boxes: number): number {
  const { gravity, gravityPerBox } = plan.physics;
  return gravity * (1 + gravityPerBox * Math.max(0, boxes - 3));
}

/**
 * 고정 간격 한 번. supportDelta = 이번 간격에 플레이어가 옮긴 받침(rad).
 * 걸음이 끝났으면(t ≥ walkMs) 아무것도 바꾸지 않는다.
 */
export function stepCarry(
  plan: CarryPlan,
  body: CarryBody,
  dtMs: number,
  supportDelta: number,
): CarryBody {
  if (body.t >= plan.walkMs) return body;
  const ph = plan.physics;
  const t0 = body.t;
  const t = Math.min(plan.walkMs, t0 + dtMs);
  const dt = (t - t0) / 1000;
  // 받침 위치에는 한계가 없다: 짐과 받침의 상대 기울기(lean − support)만 판정한다
  const support = body.support + supportDelta;
  let { lean, vel, boxes, recoverUntil } = body;
  let drops = body.drops;

  if (t <= recoverUntil || boxes === 0) {
    // 추스르는 중(또는 빈 지게): 짐이 받침 위로 천천히 돌아온다
    lean += (support - lean) * Math.min(1, dt * 4);
    vel = 0;
  } else {
    for (const b of plan.bumps) if (b.atMs > t0 && b.atMs <= t) vel += b.dir * ph.bumpImpulse;
    const accel =
      carryGravity(plan, boxes) * (lean - support) - ph.damping * vel + carryOuterAccel(plan, t);
    vel += accel * dt;
    lean += vel * dt;
    const off = lean - support;
    if (Math.abs(off) > ph.dropLean) {
      boxes -= 1;
      drops = [...drops, Math.round(t)];
      lean = support + Math.sign(off) * ph.dropLean * 0.3;
      vel = 0;
      recoverUntil = t + ph.recoverMs;
    }
  }
  return { t, lean, vel, support, boxes, drops, recoverUntil };
}

// ── 성과 검증·보수 ───────────────────────────────────────

export type CarryResultCheck = { ok: true } | { ok: false; problem: string };

export function checkCarryResult(plan: CarryPlan, result: unknown): CarryResultCheck {
  const bad = (problem: string): CarryResultCheck => ({ ok: false, problem });
  if (typeof result !== 'object' || result === null) return bad('성과가 객체가 아님');
  const r = result as Partial<Record<keyof CarryResult, unknown>>;
  const delivered = r.delivered;
  if (typeof delivered !== 'number' || !Number.isInteger(delivered) || delivered < 0)
    return bad('delivered가 올바르지 않음');
  if (delivered > plan.boxes) return bad('배달한 상자가 계획보다 많음');
  if (!Array.isArray(r.drops)) return bad('drops가 배열이 아님');
  if (r.drops.length !== plan.boxes - delivered) return bad('떨어진 상자 수가 맞지 않음');
  for (const d of r.drops as unknown[]) {
    if (typeof d !== 'number' || !Number.isFinite(d) || d < 0 || d > plan.walkMs)
      return bad('떨어진 시각이 올바르지 않음');
  }
  return { ok: true };
}

/** 받을 보수(냥): 배달한 상자 × 상자당 보수, 하나도 안 떨어뜨리면 덤 */
export function carryPay(plan: CarryPlan, result: CarryResult): number {
  const base = result.delivered * plan.payPerBox;
  const bonus =
    result.delivered === plan.boxes && plan.boxes > 0
      ? Math.round(plan.boxes * plan.payPerBox * plan.fullBonusRatio)
      : 0;
  return base + bonus;
}
