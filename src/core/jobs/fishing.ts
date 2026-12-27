/**
 * 나루 낚시: 판 계획(시드로 미리 정함) · 어종 결정 · 성과 검증 · 보상 (PLAN §4.3 ①)
 *
 * 판 계획은 (시드, 날짜, 시각, 구역)으로 정해지므로 판을 다시 시작해도 같다(리롤 불가).
 * 미니게임은 계획을 플레이해 성과만 돌려주고, 코어는 성과를 계획과 대조해 불가능한 결과를 거부한다.
 * 이 파일은 미니게임과 시뮬레이터도 쓰는 순수 함수만 담는다.
 */
import { seasonCatchMultiplier } from '../calendar';
import type { FishingBait, FishingConfig, GameData } from '../../data';
import { hasTrick } from '../fame';
import { twistFor } from '../happenings';
import { isFullMatch, legendSight, omenFor, rollLegend, type LegendOmen } from '../legends';
import { isSpoiled } from '../market';
import { computeStats, statValue } from '../progression';
import { canLand, isGreat, rollFind, type Find } from '../rarity';
import { deriveRng } from '../rng';
import type { GameState } from '../state';
import { mishapFor, mishapValid, type FishingMishap, type MishapDone } from './mishap';
import { palsFor, palUses, type Pal } from './pal';
import { STAT } from '../statIds';
import { hoursLeftOf } from '../time';

export interface FishingCatchOption {
  itemId: string;
  name: string;
  emoji: string;
  power: number;
  weightNear: number;
  weightFar: number;
}

/** 물속 그림자: 던진 거리가 reach 안이면 그 고기 */
export interface FishShadow {
  distance: number;
  reach: number;
  itemId: string;
}

/** 한 번 던질 때의 미리 정한 값 */
export interface FishingCast {
  /** 어종 고르기 [0, 1) */
  catchRoll: number;
  /** 입질 대기 시간 위치 [0, 1) */
  waitRoll: number;
  /** 건드림 시각(입질 대기 시간에 대한 비율, 오름차순) */
  nibbles: number[];
  /** 릴 감기 중 고기가 당기는 무늬용 시드 */
  pullSeed: number;
  /** 바람 부는 날(M8-07c) 가장 멀리 던지면 밀리는 거리(+ 멀리, - 가까이) */
  gust?: number;
  /** 고기 떼(M8-01): 물속 그림자. 이 안에 던지면 그 고기가 문다 */
  shadows?: FishShadow[];
  /** 바로 앞에 밑밥을 뿌렸을 때 모이는 그림자(M8-07d 비법 행위) */
  chum?: FishShadow[];
}

export interface FishingPlan {
  /** 밤바다(밤배 M8-07e, 밤낚시 M8-07f): 등불을 켠 그림 */
  night?: true;
  /** 줄 놓아주기(M8-07f 비법 행위)를 할 수 있다 */
  slack?: true;
  /** 전설의 징조: 커다란 그림자가 지나간다 */
  omen?: LegendOmen;
  jobId: string;
  zoneId: string;
  params: FishingConfig['params'];
  /** 장착한 낚싯대가 반영된 능력치 */
  rod: { tensionMax: number; reelSpeed: number; maxPower: number; hookWindowMs: number };
  /** 안전 장력 구간(절대값). 장력이 rod.tensionMax 이상이면 줄이 끊어진다 */
  safeLow: number;
  safeHigh: number;
  catches: FishingCatchOption[];
  /** 이 판에 쓰는 미끼(소모품 물건 ID, 없으면 null). 무는 것의 가중치에 이미 반영되어 있다 */
  bait: string | null;
  /** 던지기마다 미리 정한 값. 길이 = 한 판의 미끼 수 */
  casts: FishingCast[];
  /** 귀한 고기(M8-07a): cast번째부터 빛나는 그림자로 보이고, 낚을 때까지 남은 미끼마다 다시 온다 */
  find?: Find & { cast: number };
  rush: GameData['rarity']['fishing']['rush'];
  /** 안개 낀 날: 그림자가 흐릿하다 */
  haze?: boolean;
  /** 쌍낚시(명장 시험): 처음 낚은 고기가 두 마리가 된다 */
  twin?: true;
  /** 놓친 고기를 물어 오는 펫(M8-08e) */
  pals: Pal[];
  /** 낚시하다 터지는 사고(M9-83) */
  mishap?: FishingMishap;
}

export interface FishingCatch {
  /** 몇 번째로 던진 것인지(0부터) */
  castIndex: number;
  /** 던진 거리 0(가까이) ~ 1(멀리) */
  distance: number;
  itemId: string;
}

/** 미니게임 성과 */
export interface FishingResult {
  /** 던진 횟수(쓴 미끼) */
  casts: number;
  catches: FishingCatch[];
  /** 진짜 입질에 늦음 */
  missed: number;
  /** 줄이 끊어짐(낚싯대가 못 버틴 고기 포함) */
  broke: number;
  /** 느슨해서 놓침 */
  escaped: number;
  /** 쓴 미끼(소모품 물건 ID). 없거나 null이면 미끼 없이 */
  bait?: string | null;
  /** 던지지 않고 밑밥으로 뿌린 차례들(M8-07d) */
  chums?: number[];
  /** 사고가 터졌으면 어떻게 끝났는지(M9-83) */
  mishap?: MishapDone;
}

export const EMPTY_FISHING_RESULT: FishingResult = {
  casts: 0,
  catches: [],
  missed: 0,
  broke: 0,
  escaped: 0,
};

/** 진행 중인 판(state.jobs.active)의 계획. 진행 중인 낚시 판이 없으면 null */
export function fishingPlanFor(
  state: GameState,
  data: GameData,
  bait: string | null = null,
): FishingPlan | null {
  const active = state.jobs.active;
  const config = data.jobs.fishing;
  if (!active || active.jobId !== config.id) return null;
  const { zoneId, day, hour, dark } = active;
  const plan = makeFishingPlan(state, data, zoneId, day, hour, bait, dark);
  if (active.night || dark) return { ...plan, night: true };
  // 전설을 노리는 판에는 끼어들지 않는다
  const mishap = isGreat(plan.find?.grade) ? undefined : mishapFor(state, data, plan.casts.length);
  return mishap ? { ...plan, mishap } : plan;
}

/** 노을의 밤배(M8-07e): 해가 진 뒤 하루에 한 번, 시간을 쓰지 않고 낚시 한 판을 더 한다 */
export function nightBoatWaits(state: GameState, data: GameData, jobId: string): boolean {
  const { fishing } = data.jobs;
  return (
    jobId === fishing.id &&
    !state.today.nightBoat &&
    hoursLeftOf(state, data) < fishing.round.hours &&
    statValue(state, data, STAT.fishingNightBoat) > 0
  );
}

/** 밤낚시(어부 3단): 저녁부터 등불을 켜고 밤 물에서 할 수 있다 */
export const canFishDark = (state: GameState, data: GameData): boolean =>
  hasTrick(state, data, data.jobs.fishing.id, 3) &&
  state.clock.hour >= data.jobs.fishing.params.dark.fromHour;

export function baitDef(data: GameData, itemId: string): FishingBait | undefined {
  return data.jobs.fishing.baits.find((b) => b.item === itemId);
}

/** 미끼를 쓸 수 있는지: 낚시 미끼이고 한 통 이상 가졌다(상한 생선은 못 쓴다) */
export function canUseBait(state: GameState, data: GameData, itemId: string): boolean {
  if (!baitDef(data, itemId)) return false;
  return state.inventory.some(
    (l) => l.itemId === itemId && l.qty > 0 && !isSpoiled(data, itemId, l.age),
  );
}

/** 성과의 미끼 칸: 없으면 null, 문자열이면 그 값, 그 밖의 값이면 undefined(잘못된 성과) */
export function fishingResultBait(result: unknown): string | null | undefined {
  if (typeof result !== 'object' || result === null) return null;
  const bait = (result as { bait?: unknown }).bait;
  if (bait === undefined || bait === null) return null;
  return typeof bait === 'string' ? bait : undefined;
}

const scaled = ([min, max]: readonly [number, number], mul: number): [number, number] => [
  min * mul,
  max * mul,
];

/** 미끼가 어종 하나의 가중치에 곱하는 배율 */
function baitMultiplier(
  data: GameData,
  bait: FishingBait | undefined,
  itemId: string,
  power: number,
): number {
  if (!bait) return 1;
  const category = data.itemById[itemId]?.category;
  let mul = 1;
  for (const c of bait.catches) {
    const hit =
      'item' in c
        ? c.item === itemId
        : 'category' in c
          ? c.category === category
          : power >= c.minPower;
    if (hit) mul *= c.mul;
  }
  return mul;
}

export function makeFishingPlan(
  state: GameState,
  data: GameData,
  zoneId: string,
  day: number,
  hour: number,
  baitItem: string | null = null,
  dark = false,
): FishingPlan {
  const config = data.jobs.fishing;
  const bait = baitItem ? baitDef(data, baitItem) : undefined;
  if (baitItem && !bait) throw new Error(`알 수 없는 미끼: ${baitItem}`);
  const zone = data.zoneById[zoneId];
  if (!zone) throw new Error(`알 수 없는 낚시 구역: ${zoneId}`);
  const stats = computeStats(state, data);
  const stat = (id: string) => stats[id] ?? data.statById[id]?.default ?? 0;
  const rod = {
    tensionMax: stat(STAT.fishingTensionMax),
    reelSpeed: stat(STAT.fishingReelSpeed),
    maxPower: stat(STAT.fishingMaxPower),
    hookWindowMs: stat(STAT.fishingHookWindowMs) + (bait?.float?.hookWindowMs ?? 0),
  };
  const rng = deriveRng(state.meta.seed, config.id, day, hour, zoneId);
  const [nibbleMin, nibbleMax] = config.params.nibbleCount;
  const casts: FishingCast[] = [];
  // 비 오는 날 등 능력치로 미끼를 더 쓴다(뒤에 붙으므로 앞의 미끼는 그대로)
  const castCount =
    config.round.casts + Math.max(0, Math.round(statValue(state, data, STAT.fishingExtraCasts)));
  for (let i = 0; i < castCount; i++) {
    const catchRoll = rng.next();
    const waitRoll = rng.next();
    const count = rng.int(nibbleMin, nibbleMax);
    // 건드림은 대기 시간의 15~85% 사이, 서로 겹치지 않게 칸을 나눠 하나씩
    const nibbles: number[] = [];
    for (let k = 0; k < count; k++) {
      const slot = 0.7 / count;
      nibbles.push(0.15 + slot * k + slot * (0.2 + 0.6 * rng.next()));
    }
    const pullSeed = rng.int(0, 2 ** 31 - 1);
    casts.push({ catchRoll, waitRoll, nibbles: bait?.float ? [] : nibbles, pullSeed });
  }
  const catches = zone.catches.map((c): FishingCatchOption => {
    const item = data.itemById[c.item];
    // 미끼 배율 × 제철 배율(M3-01, 판을 시작한 날의 계절)
    const mul =
      baitMultiplier(data, bait, c.item, c.power) * seasonCatchMultiplier(data, day, c.item);
    return {
      itemId: c.item,
      name: item?.name ?? c.item,
      emoji: item?.emoji ?? '',
      power: c.power,
      weightNear: c.weightNear * mul,
      weightFar: c.weightFar * mul,
    };
  });
  const school = twistFor(state, data, 'school', zoneId);
  if (school) {
    const isFish = (o: FishingCatchOption) => data.itemById[o.itemId]?.category === 'fish';
    const fish = catches.filter((o) => isFish(o) && o.power <= rod.maxPower);
    const pool = fish.length > 0 ? fish : catches;
    const swim = deriveRng(state.meta.seed, 'happening.school', day, hour, zoneId);
    for (const cast of casts) cast.shadows = schoolShadows(swim, pool, school.shadows);
  }
  const pals = palsFor(state, data, config.id);
  // 아기 물범은 흐린 날처럼 큰 그림자를 불러온다
  const big = Math.round(stat(STAT.fishingShadows)) + palUses({ pals }, 'lure');
  if (big > 0 && !school) {
    // 흐린 날: 몇 번째 던지기엔가 큰 고기가 얕은 데로 올라온다
    const swim = deriveRng(state.meta.seed, 'cloud.fish', day, hour, zoneId);
    const order = casts.map((_, i) => ({ i, r: swim.next() })).sort((a, b) => a.r - b.r);
    const fish = catches.filter(
      (o) => data.itemById[o.itemId]?.category === 'fish' && o.power <= rod.maxPower,
    );
    if (fish.length > 0)
      for (const { i } of order.slice(0, big))
        casts[i]!.shadows = schoolShadows(swim, fish, config.params.bigShadow);
  }
  if (hasTrick(state, data, config.id)) {
    const swim = deriveRng(state.meta.seed, 'chum.fish', day, hour, zoneId);
    const fish = catches.filter(
      (o) => data.itemById[o.itemId]?.category !== 'junk' && o.power <= rod.maxPower,
    );
    if (fish.length > 0)
      for (const cast of casts.slice(1)) cast.chum = schoolShadows(swim, fish, config.params.chum);
  }
  const sway = stat(STAT.fishingSway);
  if (sway > 0) {
    const wind = deriveRng(state.meta.seed, 'wind.fish', day, hour, zoneId);
    for (const cast of casts) cast.gust = sway * (wind.next() < 0.5 ? -1 : 1) * wind.range(0.4, 1);
  }
  const sight = legendSight(state, data, config.id, zoneId, day, hour, baitItem);
  const legend =
    sight && isFullMatch(sight.match) ? rollLegend(state, data, sight.def, day, hour) : null;
  const night = dark ? config.params.dark : null;
  const found =
    legend ??
    rollFind(state, data, config.id, zoneId, {
      key: [day, hour],
      extraLuck: bait?.luck ?? 0,
      can: canLand(state, data),
      ...(night && { mul: night.mul, more: night.finds }),
    }) ??
    // 하늘 고래는 판마다 귀한 그림자를 하나 데려온다(M8-06d)
    (palUses({ pals }, 'shoal') > 0
      ? rollFind(state, data, config.id, zoneId, {
          key: [day, hour],
          grades: ['rare'],
          share: 1e6,
          can: canLand(state, data),
        })
      : null);
  let find: FishingPlan['find'];
  if (found) {
    const { reach } = data.rarity.fishing;
    const [near, far] = (legend && sight!.def.reach) ?? [reach, 1 - reach];
    const swim = deriveRng(state.meta.seed, 'find.fish', day, hour, zoneId);
    // 놓쳐도 다시 노릴 수 있게 판의 앞쪽에 나타난다
    const from = swim.int(0, Math.floor((casts.length - 1) / 2));
    find = { ...found, cast: from };
    // 빛나는 그림자가 맨 앞이라 다른 그림자와 겹쳐도 귀한 고기가 문다
    for (const cast of casts.slice(from)) {
      const shadow = { distance: swim.range(near, far), reach, itemId: found.itemId };
      cast.shadows = [shadow, ...(cast.shadows ?? [])];
    }
    const item = data.itemById[found.itemId]!;
    catches.push({
      itemId: item.id,
      name: item.name,
      emoji: item.emoji,
      power: legend
        ? sight!.def.power!
        : [...(data.findsBySite[zoneId] ?? []), ...config.params.dark.finds].find(
            (f) => f.item === item.id,
          )!.power!,
      weightNear: 0,
      weightFar: 0,
    });
  }
  const omen = sight && !legend ? omenFor(state, data, sight) : null;
  const rushCut = Math.max(0, Math.round(stat(STAT.fishingRushCut)));
  return {
    jobId: config.id,
    zoneId,
    params: bait?.float
      ? { ...config.params, biteWaitSec: scaled(config.params.biteWaitSec, bait.float.waitMul) }
      : config.params,
    rod,
    safeLow: rod.tensionMax * config.params.safeTensionRatio[0],
    safeHigh: rod.tensionMax * config.params.safeTensionRatio[1],
    catches,
    bait: bait ? bait.item : null,
    casts,
    ...(find && { find }),
    // 이무기 낚싯대는 에픽의 고비를 앞에서부터 덜어 준다
    rush: { ...data.rarity.fishing.rush, at: data.rarity.fishing.rush.at.slice(rushCut) },
    ...((dark || stat(STAT.fishingHaze) > 0) && { haze: true }),
    pals,
    ...(hasTrick(state, data, config.id, 2) && { slack: true }),
    ...(omen && { omen }),
    ...(stat(STAT.fishingTwin) > 0 && { twin: true as const }),
  };
}

/** 그림자들을 서로 겹치지 않게 놓는다. 큰 고기일수록 lean이 커서 힘센 쪽이 잘 뽑힌다 */
function schoolShadows(
  rng: ReturnType<typeof deriveRng>,
  fish: readonly FishingCatchOption[],
  sizes: readonly { lean: number; reach: number }[],
): FishShadow[] {
  // 물속을 그림자 수만큼 칸으로 나눠 차례를 섞는다
  const slots = sizes.map((_, i) => i);
  for (let i = slots.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [slots[i], slots[j]] = [slots[j]!, slots[i]!];
  }
  const room = 1 / sizes.length;
  return sizes.map(({ lean, reach }, i) => {
    const r = Math.min(reach, room / 2 - 0.01);
    const distance = slots[i]! * room + r + rng.next() * (room - 2 * r);
    const roll = rng.next();
    const mean = fish.reduce((n, o) => n + o.power, 0) / fish.length;
    const heavy = fish.map((o) => {
      const mul = Math.pow(o.power / mean, lean);
      return { ...o, weightNear: o.weightNear * mul, weightFar: o.weightFar * mul };
    });
    return { distance, reach: r, itemId: catchFor(heavy, distance, roll).itemId };
  });
}

/** 게이지로 고른 거리에 던졌을 때 찌가 떨어지는 거리. 멀리 던질수록 바람에 많이 밀린다 */
export const landAt = (cast: FishingCast, gauge: number): number =>
  clamp01(gauge + (cast.gust ?? 0) * clamp01(gauge));

/** 이 던지기에 보이는 그림자. 귀한 고기를 이미 낚았으면(taken) 더는 오지 않는다 */
export const shadowsOf = (
  plan: Pick<FishingPlan, 'find'>,
  cast: FishingCast,
  taken = false,
): FishShadow[] => (cast.shadows ?? []).filter((s) => !taken || s.itemId !== plan.find?.itemId);

/** 그 차례의 던지기. 바로 앞에 밑밥을 뿌렸으면 모여든 그림자로 바뀐다(귀한 고기는 그대로 있다) */
export function castAt(
  plan: Pick<FishingPlan, 'casts' | 'find'>,
  index: number,
  chums: readonly number[],
): FishingCast {
  const cast = plan.casts[index]!;
  if (!cast.chum || !chums.includes(index - 1)) return cast;
  const glow = (cast.shadows ?? []).filter((s) => s.itemId === plan.find?.itemId);
  return { ...cast, shadows: [...glow, ...cast.chum] };
}

/** 이번 차례에 밑밥을 뿌릴 수 있는지: 배운 사람이고, 뒤에 던질 미끼가 남았고, 방금 뿌리지 않았다 */
export const canChum = (
  plan: Pick<FishingPlan, 'casts'>,
  index: number,
  chums: readonly number[],
): boolean => !!plan.casts[index + 1]?.chum && !chums.includes(index - 1);

/** 새끼 이무기(M8-06c)가 찌 앞으로 몰아오는 그림자: 귀한 고기, 없으면 가장 큰 고기 */
export function herded(
  plan: Pick<FishingPlan, 'catches' | 'find'> & { pals?: readonly Pal[] },
  cast: FishingCast,
  taken = false,
): FishShadow | undefined {
  if (!plan.pals || palUses({ pals: plan.pals }, 'herd') <= 0) return undefined;
  const power = (s: FishShadow) =>
    s.itemId === plan.find?.itemId
      ? Infinity
      : (plan.catches.find((o) => o.itemId === s.itemId)?.power ?? 0);
  return shadowsOf(plan, cast, taken).reduce<FishShadow | undefined>(
    (best, s) => (best && power(best) >= power(s) ? best : s),
    undefined,
  );
}

/** 이 던지기에서 무엇이 무는지: 그림자 안이면 그 고기, 아니면 보통 때와 같다 */
export function biteFor(
  plan: Pick<FishingPlan, 'catches' | 'find'> & { pals?: readonly Pal[] },
  cast: FishingCast,
  distance: number,
  taken = false,
): FishingCatchOption {
  const d = clamp01(distance);
  const shadow = shadowsOf(plan, cast, taken).find((s) => Math.abs(s.distance - d) <= s.reach);
  const near = shadow ?? herded(plan, cast, taken);
  const hit = near && plan.catches.find((o) => o.itemId === near.itemId);
  return hit ?? catchFor(plan.catches, d, cast.catchRoll);
}

/** 던진 거리(0~1)와 미리 정한 값으로 무엇이 무는지 정한다 */
export function catchFor(
  options: readonly FishingCatchOption[],
  distance: number,
  roll: number,
): FishingCatchOption {
  const d = clamp01(distance);
  const weights = options.map((o) => Math.max(0, o.weightNear + (o.weightFar - o.weightNear) * d));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = roll * total;
  for (let i = 0; i < options.length; i++) {
    r -= weights[i]!;
    if (r < 0) return options[i]!;
  }
  // 부동소수점 오차: 마지막 양수 가중치
  for (let i = options.length - 1; i >= 0; i--) if (weights[i]! > 0) return options[i]!;
  return options[0]!;
}

/** 던진 뒤 진짜 입질까지 걸리는 시간(초) */
export function biteWaitSec(plan: FishingPlan, cast: FishingCast, distance: number): number {
  const [min, max] = plan.params.biteWaitSec;
  return min + (max - min) * cast.waitRoll + plan.params.farWaitBonusSec * clamp01(distance);
}

export type FishingResultCheck = { ok: true } | { ok: false; problem: string };

/** 성과가 계획으로 가능한지 확인한다 */
export function checkFishingResult(plan: FishingPlan, result: unknown): FishingResultCheck {
  const bad = (problem: string): FishingResultCheck => ({ ok: false, problem });
  if (typeof result !== 'object' || result === null) return bad('성과가 객체가 아님');
  const r = result as Partial<Record<keyof FishingResult, unknown>>;
  const counts = ['casts', 'missed', 'broke', 'escaped'] as const;
  for (const key of counts) {
    const v = r[key];
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0)
      return bad(`${key}가 올바르지 않음`);
  }
  const casts = r.casts as number;
  if (casts > plan.casts.length) return bad('던진 횟수가 계획보다 많음');
  if (!Array.isArray(r.catches)) return bad('catches가 배열이 아님');
  const catches = r.catches as unknown[];
  const failed = (r.missed as number) + (r.broke as number);
  const chums: unknown = r.chums ?? [];
  if (!Array.isArray(chums)) return bad('chums가 배열이 아님');
  const spread: number[] = [];
  for (const i of chums as unknown[]) {
    if (typeof i !== 'number' || !Number.isInteger(i) || i < 0 || i >= casts)
      return bad('밑밥 차례가 올바르지 않음');
    if (i <= (spread.at(-1) ?? -1) || !canChum(plan, i, spread)) return bad('밑밥을 뿌릴 수 없음');
    spread.push(i);
  }
  if (catches.length + failed + (r.escaped as number) + spread.length > casts)
    return bad('결과 수가 던진 횟수보다 많음');

  let last = -1;
  let taken = false;
  for (const raw of catches) {
    if (typeof raw !== 'object' || raw === null) return bad('잡은 것이 객체가 아님');
    const c = raw as Partial<Record<keyof FishingCatch, unknown>>;
    const index = c.castIndex;
    const distance = c.distance;
    if (typeof index !== 'number' || !Number.isInteger(index) || index <= last || index >= casts)
      return bad('castIndex가 올바르지 않음');
    if (typeof distance !== 'number' || !(distance >= 0 && distance <= 1))
      return bad('distance가 0~1이 아님');
    if (spread.includes(index)) return bad('밑밥으로 뿌린 차례에 낚았음');
    const cast = castAt(plan, index, spread);
    const expected = biteFor(plan, cast, distance, taken);
    if (c.itemId !== expected.itemId) return bad('계획과 다른 어종');
    if (expected.power > plan.rod.maxPower) return bad('낚싯대가 감당할 수 없는 고기');
    if (c.itemId === plan.find?.itemId) taken = true;
    last = index;
  }
  const at = catches.map((c) => (c as FishingCatch).castIndex);
  if (!mishapValid(plan, casts, at, r.mishap)) return bad('일어날 수 없는 사고');
  return { ok: true };
}

/** 성과 → 얻는 물건(물건 ID → 개수, 계획의 어종 순서) */
export function fishingRewards(plan: FishingPlan, result: FishingResult): Map<string, number> {
  const out = new Map<string, number>();
  for (const option of plan.catches) {
    const qty = result.catches.filter((c) => c.itemId === option.itemId).length;
    if (qty > 0) out.set(option.itemId, (out.get(option.itemId) ?? 0) + qty);
  }
  const first = plan.twin && result.catches[0]?.itemId;
  if (first && !(first === plan.find?.itemId && isGreat(plan.find.grade)))
    out.set(first, out.get(first)! + 1);
  return out;
}

function clamp01(x: number): number {
  return Math.min(1, Math.max(0, Number.isFinite(x) ? x : 0));
}
