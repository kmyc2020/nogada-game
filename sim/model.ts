/**
 * 미니게임 성과 모델: 숙련 프로필에 따라 '사람이 냈을 법한 성과'를 만든다.
 * 만든 성과는 게임과 똑같이 코어의 검증(job/complete)을 거친다. 불가능한 성과는 만들지 않는다.
 *
 * - 낚시: 던질 거리(프로필) → 계획의 어종이 정해짐 → 낚싯대가 감당하는 고기면 숙련·힘에 따른 확률로 끌어올림.
 * - 광맥: 판을 미리 보지 않는 봇이 실제 바위판을 숫자·금 무늬로 추론하며 판다(가끔 아무 데나 파는 실수).
 */
import type { GameData } from '../src/data';
import {
  catchFor,
  type FishingCatch,
  type FishingCatchOption,
  type FishingPlan,
  type FishingResult,
} from '../src/core/jobs/fishing';
import {
  crackNearby,
  neighbors,
  oreAround,
  replayMining,
  type MiningPlan,
  type MiningResult,
} from '../src/core/jobs/mining';
import type { Rng } from '../src/core/rng';
import type { Profile } from './schema';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** 기본 낚싯대 대비 장력 한계 배율(좋은 낚싯대일수록 끌어올리기 쉬움) */
function tensionBonus(data: GameData, plan: FishingPlan): number {
  const base = data.statById['fishing.tensionMax']?.default ?? plan.rod.tensionMax;
  return base > 0 ? plan.rod.tensionMax / base : 1;
}

/** 이 고기를 끌어올릴 확률(낚싯대가 감당하지 못하면 0) */
export function landChance(
  data: GameData,
  plan: FishingPlan,
  option: FishingCatchOption,
  profile: Profile,
): number {
  if (option.power > plan.rod.maxPower) return 0;
  const f = profile.fishing;
  const penalty = (f.landPenaltyPerPower * (option.power - 1)) / tensionBonus(data, plan);
  return clamp(f.landRate - penalty, 0.05, 1);
}

export function fishingResultFor(
  data: GameData,
  plan: FishingPlan,
  profile: Profile,
  rng: Rng,
): FishingResult {
  const f = profile.fishing;
  const catches: FishingCatch[] = [];
  let broke = 0;
  let escaped = 0;
  plan.casts.forEach((cast, castIndex) => {
    const distance = clamp(f.distance + rng.range(-f.distanceJitter, f.distanceJitter), 0, 1);
    const option = catchFor(plan.catches, distance, cast.catchRoll);
    if (option.power > plan.rod.maxPower) {
      broke += 1;
      return;
    }
    if (rng.chance(landChance(data, plan, option, profile))) {
      catches.push({ castIndex, distance, itemId: option.itemId });
    } else escaped += 1;
  });
  return { casts: plan.casts.length, catches, missed: 0, broke, escaped };
}

/** 한 판의 기대 산출 가치(기준가 합, 냥). 도구 구입 판단에 쓴다 */
export function expectedFishingValue(data: GameData, plan: FishingPlan, profile: Profile): number {
  const steps = 200;
  let sum = 0;
  for (let k = 0; k < steps; k++) {
    const option = catchFor(plan.catches, profile.fishing.distance, (k + 0.5) / steps);
    sum += landChance(data, plan, option, profile) * (data.itemById[option.itemId]?.basePrice ?? 0);
  }
  return (sum / steps) * plan.casts.length;
}

export function miningResultFor(plan: MiningPlan, profile: Profile, rng: Rng): MiningResult {
  const m = profile.mining;
  const { size, cells } = plan;
  const hits: number[] = [];
  for (;;) {
    const r = replayMining(plan, hits);
    if (!r.ok) throw new Error(`광맥 봇이 불가능한 수를 둠: ${r.problem}`);
    const rep = r.replay;
    if (rep.over) break;
    const open = cells.map((_, i) => i).filter((i) => !rep.dug[i]);
    // 치다 만 단단한 돌은 마저 깬다
    const partial = open.find((i) => (rep.hitsOn[i] ?? 0) > 0);
    if (partial !== undefined) {
      hits.push(partial);
      continue;
    }
    if (rng.chance(m.randomPickRate)) {
      hits.push(rng.pick(open)!);
      continue;
    }
    // 보이는 단서만 쓴다: 판 칸의 숫자, 금 무늬, 단단한 돌 겉모습
    const score = (i: number) => {
      let s = 0.2;
      for (const nb of neighbors(size, i)) {
        if (!rep.dug[nb] || cells[nb]!.ore) continue;
        const around = neighbors(size, nb);
        const unknown = around.filter((x) => !rep.dug[x]).length;
        const found = around.filter((x) => rep.dug[x] && cells[x]!.ore).length;
        s += (oreAround(size, cells, nb) - found) / Math.max(1, unknown);
      }
      if (crackNearby(size, cells, i)) s -= 0.6 * m.crackCaution;
      if (cells[i]!.hard) s -= 0.1;
      return s;
    };
    let best = open[0]!;
    let bestScore = -Infinity;
    for (const i of open) {
      const s = score(i);
      if (s > bestScore) {
        best = i;
        bestScore = s;
      }
    }
    hits.push(best);
  }
  return { hits };
}
