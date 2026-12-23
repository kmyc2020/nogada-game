/**
 * 미니게임 성과 모델: 숙련 프로필에 따라 '사람이 냈을 법한 성과'를 만든다.
 * 만든 성과는 게임과 똑같이 코어의 검증(job/complete)을 거친다. 불가능한 성과는 만들지 않는다.
 *
 * - 낚시: 던질 거리(프로필) → 계획의 어종이 정해짐 → 낚싯대가 감당하는 고기면 숙련·힘에 따른 확률로 끌어올림.
 * - 광맥: 판을 미리 보지 않는 봇이 실제 바위판을 숫자·금 무늬로 추론하며 판다(가끔 아무 데나 파는 실수).
 */
import { palUses } from '../src/core/jobs/pal';
import type { GameData } from '../src/data';
import {
  biteFor,
  landAt,
  shadowsOf,
  catchFor,
  type FishingCast,
  type FishingCatch,
  type FishingCatchOption,
  type FishingPlan,
  type FishingResult,
  type FishShadow,
} from '../src/core/jobs/fishing';
import {
  blastArea,
  crackNearby,
  isUnbreakable,
  liftHit,
  listenHit,
  floodedRows,
  isFlooded,
  neighbors,
  openSides,
  oreAround,
  replayMining,
  rowSound,
  sidesOf,
  veinFrom,
  veinHit,
  type MiningBlast,
  type MiningPlan,
  type MiningReplay,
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

/** 고기 떼가 온 날 노릴 그림자: 맞힐 확률 × 끌어올릴 확률 × 값이 가장 큰 것 */
function bestShadow(
  data: GameData,
  plan: FishingPlan,
  cast: FishingCast,
  profile: Profile,
  taken: boolean,
) {
  const { distanceJitter } = profile.fishing;
  const worth = (s: FishShadow) => {
    const fish = plan.catches.find((o) => o.itemId === s.itemId)!;
    const hit = distanceJitter > 0 ? Math.min(1, s.reach / distanceJitter) : 1;
    return hit * landChance(data, plan, fish, profile) * data.itemById[s.itemId]!.basePrice;
  };
  return shadowsOf(plan, cast, taken).sort((a, b) => worth(b) - worth(a))[0];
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
  /** 펫이 물어 온 고기(M8-08e) */
  let fetched = 0;
  /** 귀한 고기를 이미 낚았는지(M8-07a) */
  let taken = false;
  plan.casts.forEach((cast, castIndex) => {
    const aim = bestShadow(data, plan, cast, profile, taken)?.distance ?? f.distance;
    const gauge = clamp(aim + rng.range(-f.distanceJitter, f.distanceJitter), 0, 1);
    const distance = landAt(cast, gauge);
    const option = biteFor(plan, cast, distance, taken);
    if (option.power > plan.rod.maxPower) {
      broke += 1;
      return;
    }
    const big = option.itemId === plan.find?.itemId && plan.find.grade !== 'rare';
    const landed = rng.chance(landChance(data, plan, option, profile));
    if (!landed && !big && fetched < palUses(plan, 'fetch')) {
      fetched += 1;
      catches.push({ castIndex, distance, itemId: option.itemId });
      if (option.itemId === plan.find?.itemId) taken = true;
    } else if (landed) {
      catches.push({ castIndex, distance, itemId: option.itemId });
      if (option.itemId === plan.find?.itemId) taken = true;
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

/**
 * 전설 원석이 있는 판(M8-07f): 별빛이 새면 줄마다 돌 소리를 들어 자리를 좁히고, 곡괭이가 튕긴 칸의
 * 둘레를 파낸 뒤 들어낸다. 할 일이 없으면 null
 */
function legendMove(plan: MiningPlan, rep: MiningReplay, hits: readonly number[]): number | null {
  const { find, size } = plan;
  if (find?.grade !== 'legend' || find.cells.every((c) => rep.dug[c])) return null;
  const wet = (i: number) => isFlooded(plan, i, rep.strokesUsed);
  if (rep.felt.length > 0) {
    if (openSides(plan, rep.dug) >= plan.liftSides) {
      const cell = rep.felt[0]!;
      return wet(cell) ? null : liftHit(cell);
    }
    const around = [...new Set(find.cells.flatMap((i) => sidesOf(size, i)))].filter(
      (i) => !rep.dug[i] && !find.cells.includes(i) && !wet(i),
    );
    around.sort((a, b) => Number(plan.cells[a]!.hard) - Number(plan.cells[b]!.hard));
    return around[0] ?? null;
  }
  const row = rep.heard.find((r) => rowSound(plan, rep.dug, r).best?.itemId === find.itemId);
  if (row === undefined) {
    const next = [...Array(size).keys()].find((r) => !rep.heard.includes(r) && !wet(r * size));
    return next === undefined ? null : listenHit(next);
  }
  const line = [...Array(size).keys()].map((k) => row * size + k);
  return line.find((i) => !rep.dug[i] && !wet(i) && !hits.includes(i)) ?? null;
}

export function miningResultFor(plan: MiningPlan, profile: Profile, rng: Rng): MiningResult {
  const m = profile.mining;
  const { size, cells } = plan;
  const hits: number[] = [];
  const blasts: MiningBlast[] = [];
  for (;;) {
    const r = replayMining(plan, hits, blasts);
    if (!r.ok) throw new Error(`광맥 봇이 불가능한 수를 둠: ${r.problem}`);
    const rep = r.replay;
    if (rep.over) break;
    const wet = (i: number) => isFlooded(plan, i, rep.strokesUsed);
    const open = cells.map((_, i) => i).filter((i) => !rep.dug[i] && !wet(i));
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
      // 귀한 원석(M8-07a): 반짝이는 둘레부터, 한 귀퉁이를 찾으면 나머지 칸부터
      const { find } = plan;
      if (find && !find.cells.every((c) => rep.dug[c])) {
        if (find.cells.includes(i) && find.cells.some((c) => rep.dug[c])) s += 2;
        else if (find.glint.includes(i)) s += 0.5;
      }
      // 물 새는 굴: 곧 잠길 아래 줄부터
      if (plan.floodEvery) {
        const dry = size - floodedRows(plan, rep.strokesUsed);
        s += Math.max(0, 0.45 - 0.15 * (dry - 1 - Math.floor(i / size)));
      }
      return s;
    };

    if (rep.strokesLeft <= 0) {
      // 곡괭이 힘을 다 쓰면 남은 화약을 단서가 가장 좋은 곳에 쓴다(금 무늬가 보이는 곳은 주의한 만큼 피한다)
      let center = open[0]!;
      let centerScore = -Infinity;
      for (const c of cells.keys()) {
        const area = blastArea(plan, c).filter((i) => !rep.dug[i]);
        if (area.length === 0) continue;
        const risky = area.some((i) => crackNearby(size, cells, i));
        const v = area.reduce((a, i) => a + score(i), 0) - (risky ? 5 * m.crackCaution : 0);
        if (v > centerScore) {
          center = c;
          centerScore = v;
        }
      }
      blasts.push({ cell: center, after: hits.length });
      continue;
    }
    const legend = legendMove(plan, rep, hits);
    if (legend !== null) {
      hits.push(legend);
      continue;
    }
    // 결 따라 캐기(M8-07f): 방금 캔 광석 곁에 광석이 있을 법하면 힘 하나로 이어 캔다
    const last = hits.at(-1);
    if (plan.vein && last !== undefined && rep.dug[last] && cells[last]!.ore && !wet(last)) {
      const near = sidesOf(size, last).filter((i) => !rep.dug[i] && !wet(i));
      const sure = near.reduce((n, i) => n + Math.max(0, score(i) - 0.2), 0);
      if (sure > 0.9 && veinFrom(plan, rep.dug, last).every((i) => !isUnbreakable(plan, i))) {
        hits.push(veinHit(last));
        continue;
      }
    }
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
  return blasts.length > 0 ? { hits, blasts } : { hits };
}
