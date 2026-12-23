/** 불 보기 봇: 알맞은 불보다 낮으면 부채질한다. delayTicks만큼 늦게 알아차린다 */
import { fireTarget, startFire, stepFire, type CookResult, type FirePlan } from '../cooking';

export function playFire(plan: FirePlan, delayTicks: number, aim = 0): CookResult {
  const presses: number[] = [];
  const seen: { heat: number; v: number }[] = [];
  let f = startFire();
  let fanning = false;
  while (f.tick < plan.ticks) {
    seen.push({ heat: f.heat, v: f.v });
    const past = seen[Math.max(0, seen.length - 1 - delayTicks)]!;
    const want = past.heat + past.v * 20 < fireTarget(plan, f.tick) + aim;
    if (want !== fanning) {
      presses.push(f.tick);
      fanning = want;
    }
    f = stepFire(plan, f, fanning);
  }
  return { presses };
}
