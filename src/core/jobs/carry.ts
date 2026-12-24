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
import { twistFor } from '../happenings';
import { statValue } from '../progression';
import { guestChance } from '../reputation';
import { deriveRng } from '../rng';
import type { GameState } from '../state';
import { palsFor, palUses, type Pal } from './pal';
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

/** 이삿짐(M8-01) 상자 하나 */
export type BoxKind = 'plain' | 'heavy' | 'fragile';
export interface CarryBox {
  kind: BoxKind;
  /** 무게(보통 1) */
  weight: number;
  /** 품삯 배율(보통 1) */
  pay: number;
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
  /** 이삿짐: 이 가운데 boxes개를 골라 아래부터 싣는다. 없으면 모두 보통 상자 */
  pile?: CarryBox[];
  /** 보물 짐(M8-07d): 맨 위에 얹힌다. 하나도 안 떨어뜨리면 이만큼 더 받는다(냥) */
  treasure?: number;
  /** 떨어지는 상자를 받아 주는 펫(M8-08e) */
  pals: Pal[];
}

/** 미니게임 성과: 배달한 상자 수와 상자가 떨어진 판 시간 */
export interface CarryResult {
  delivered: number;
  drops: number[];
  /** 이삿짐: 실은 상자 번호(plan.pile), 맨 아래부터 */
  load?: number[];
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
  const pals = palsFor(state, data, config.id);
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

  // 겹지게(명장 시험)를 배웠으면 하나를 더 진다
  const boxes = errand.boxes + Math.round(statValue(state, data, STAT.carryExtraBox));
  const moving = twistFor(state, data, 'moving', errandId);
  let pile: CarryBox[] | undefined;
  if (moving) {
    const pick = deriveRng(state.meta.seed, 'happening.moving', day, hour, errandId);
    const kinds = (['plain', 'heavy', 'fragile'] as const).flatMap((kind) => {
      const k = moving.kinds[kind];
      return k ? [{ kind, ...k }] : [];
    });
    const shares = kinds.map((k) => k.share);
    pile = Array.from({ length: boxes + moving.extra }, () => {
      const { kind, weight, pay } = kinds[pick.weightedIndex(shares)]!;
      return { kind, weight, pay };
    });
  }

  // 믿을 만한 짐꾼에게는 귀한 손님이 보물 상자를 맡긴다. 한 번 떨어뜨리면 끝이다
  const payPerBox = carryPayPerBox(state, data, errand.payPerBox);
  const guest = deriveRng(state.meta.seed, 'guest.carry', day, hour, errandId);
  const treasure = !moving && guest.chance(guestChance(state, data, p.treasure.chance));

  return {
    jobId: config.id,
    errandId,
    errandName: errand.name,
    boxes,
    payPerBox,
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
    pals,
    ...(pile ? { pile } : {}),
    ...(treasure && { treasure: Math.round(boxes * payPerBox * p.treasure.payMul) }),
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
  /** 펫이 상자를 받아 준 횟수 */
  caught: number;
  /** 이 시각까지 추스르는 중(흔들림 없음) */
  recoverUntil: number;
  /** 쌓은 상자들(아래부터). 이삿짐일 때만 */
  stack?: readonly CarryBox[];
}

export function initialCarryBody(plan: CarryPlan, load?: readonly number[]): CarryBody {
  const body = {
    t: 0,
    lean: 0,
    vel: 0,
    support: 0,
    boxes: plan.boxes,
    drops: [],
    caught: 0,
    recoverUntil: 0,
  };
  return plan.pile ? { ...body, stack: stackOf(plan, load) } : body;
}

// ── 이삿짐 쌓기(M8-01) ───────────────────────────────────

const PLAIN_BOX: CarryBox = { kind: 'plain', weight: 1, pay: 1 };

/** 실은 순서대로의 상자들(아래부터). 짐을 고르지 않는 판이면 보통 상자 boxes개 */
export function stackOf(plan: CarryPlan, load: readonly number[] = []): CarryBox[] {
  const { pile } = plan;
  if (!pile) return Array.from({ length: plan.boxes }, () => PLAIN_BOX);
  const order = load.length > 0 ? load : pile.map((_, i) => i).slice(0, plan.boxes);
  return order.map((i) => pile[i]!);
}

/** 바로 위에 무거운 상자가 올라가 깨진 상자인지 */
export const isCrushed = (stack: readonly CarryBox[], i: number): boolean =>
  stack[i]?.kind === 'fragile' && stack[i + 1]?.kind === 'heavy';

/** 무거운 것이 위에 있을수록 커지는 흔들림 배율(고르게 쌓은 짐이 1) */
export function topHeavy(stack: readonly CarryBox[], boxes: number): number {
  const on = stack.slice(0, boxes);
  const mass = on.reduce((n, b) => n + b.weight, 0);
  if (mass <= 0) return 1;
  const middle = on.reduce((n, b, i) => n + b.weight * (i + 1), 0) / mass;
  return (middle / ((on.length + 1) / 2)) ** 2;
}

/** 좋은 쌓기: 비싼 상자부터 고르고, 무거운 것을 아래·깨지는 것을 위에 */
export function neatLoad(plan: CarryPlan): number[] {
  const pile = plan.pile ?? [];
  const rank: Record<BoxKind, number> = { heavy: 0, plain: 1, fragile: 2 };
  return pile
    .map((b, i) => ({ b, i }))
    .sort((x, y) => y.b.pay - x.b.pay || x.i - y.i)
    .slice(0, plan.boxes)
    .sort((x, y) => rank[x.b.kind] - rank[y.b.kind] || x.i - y.i)
    .map((x) => x.i);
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
  let { lean, vel, boxes, recoverUntil, caught } = body;
  let drops = body.drops;

  if (t <= recoverUntil || boxes === 0) {
    // 추스르는 중(또는 빈 지게): 짐이 받침 위로 천천히 돌아온다
    lean += (support - lean) * Math.min(1, dt * 4);
    vel = 0;
  } else {
    for (const b of plan.bumps) if (b.atMs > t0 && b.atMs <= t) vel += b.dir * ph.bumpImpulse;
    const accel =
      carryGravity(plan, boxes) *
        (body.stack ? topHeavy(body.stack, boxes) : 1) *
        (lean - support) -
      ph.damping * vel +
      carryOuterAccel(plan, t);
    vel += accel * dt;
    lean += vel * dt;
    const off = lean - support;
    if (Math.abs(off) > ph.dropLean) {
      if (caught < palUses(plan, 'catch')) caught += 1;
      else {
        boxes -= 1;
        drops = [...drops, Math.round(t)];
      }
      lean = support + Math.sign(off) * ph.dropLean * 0.3;
      vel = 0;
      recoverUntil = t + ph.recoverMs;
    }
  }
  return { ...body, t, lean, vel, support, boxes, drops, caught, recoverUntil };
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
  if (r.load !== undefined) {
    const { pile } = plan;
    if (!pile) return bad('고를 짐이 없는 판임');
    const load = r.load as unknown[];
    if (!Array.isArray(load) || load.length !== plan.boxes || new Set(load).size !== load.length)
      return bad('실은 짐이 올바르지 않음');
    if (!load.every((i) => typeof i === 'number' && pile[i])) return bad('없는 짐을 실었음');
  }
  return { ok: true };
}

/** 가져온 상자들의 품삯 몫(보통 상자 하나 = 1). 깨진 상자는 품삯이 없다 */
export function carryUnits(plan: CarryPlan, result: CarryResult): number {
  // 위에서부터 떨어지므로 아래쪽 delivered개를 가져왔다
  const stack = stackOf(plan, result.load);
  return stack
    .slice(0, result.delivered)
    .reduce((n, b, i) => n + (isCrushed(stack, i) ? 0 : b.pay), 0);
}

/** 받을 보수(냥): 배달한 상자 × 상자당 보수, 하나도 안 떨어뜨리면 덤 */
export function carryPay(plan: CarryPlan, result: CarryResult): number {
  const units = carryUnits(plan, result);
  const base = Math.round(units * plan.payPerBox);
  const bonus =
    result.delivered === plan.boxes && plan.boxes > 0
      ? Math.round(units * plan.payPerBox * plan.fullBonusRatio)
      : 0;
  return base + bonus + (result.delivered === plan.boxes ? (plan.treasure ?? 0) : 0);
}
