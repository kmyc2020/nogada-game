/** 명장 시험 봇(M9-20d): 초보·보통·고수가 시험에 붙는 비율을 잰다. 낚시는 장면이 필요해 시험 파일에서 따로 잰다 */
import {
  fireTarget,
  startFire,
  stepFire,
  type CookResult,
  type FirePlan,
} from '../src/core/cooking';
import type { ExamPlan } from '../src/core/examPlay';
import {
  applyHaggleMove,
  currentVisit,
  defaultDisplay,
  startHaggle,
  type HaggleMove,
  type HagglePlan,
  type HaggleResult,
} from '../src/core/jobs/haggle';
import { createRng, type Rng } from '../src/core/rng';
import type { GameData } from '../src/data';
import { playCarry } from './carryBot';
import { playDive } from './diveBot';
import { playFarmcare } from './farmcareBot';
import { playHaggle } from './haggleBot';
import { miningResultFor } from './model';
import type { Profile } from './schema';
import { playWorkshop } from './workshopBot';

/** 불꽃을 보고 부치는 사람: 늦게 알아채고(late), 불꽃이 갈 곳을 내다본다(ahead) */
export function playFire(plan: FirePlan, late: number, ahead: number): CookResult {
  const presses: number[] = [];
  const seen: { heat: number; v: number }[] = [];
  let f = startFire();
  let fan = false;
  while (f.tick < plan.ticks) {
    seen.push({ heat: f.heat, v: f.v });
    const { heat, v } = seen[Math.max(0, seen.length - 1 - late)]!;
    const want = heat + v * ahead < fireTarget(plan, f.tick);
    if (want !== fan) {
      fan = want;
      presses.push(f.tick);
    }
    f = stepFire(plan, f, fan);
  }
  return { presses };
}

/** 손님을 알아보고 값을 부르는 사람: 깐깐한 이에게는 낮게, 들뜬 이에게는 높게 */
const ASK: Record<string, number> = {
  'customer.elder': 1.09,
  'customer.regular': 1.17,
  'customer.cook': 1.19,
  'customer.sightseer': 1.5,
};
export function readCustomers(plan: HagglePlan): HaggleResult {
  const display = defaultDisplay(plan);
  const start = startHaggle(plan, display);
  if (!start.ok) throw new Error(start.problem);
  const { session } = start;
  const moves: HaggleMove[] = [];
  for (let v = currentVisit(session); v; v = currentVisit(session)) {
    const first = ASK[plan.customers[v.customer]!.typeId]!;
    const move: HaggleMove =
      v.counter !== null && v.counter >= v.marketPrice * (first - 0.08)
        ? { kind: 'accept' }
        : { kind: 'offer', price: Math.floor(v.marketPrice * (first - 0.06 * v.offers)) };
    applyHaggleMove(session, move);
    moves.push(move);
  }
  return { display, moves };
}

const FIRE = { novice: [26, 0], normal: [18, 12], expert: [12, 22] } as const;

export function playExam(at: ExamPlan, data: GameData, who: Profile, seed: string): unknown {
  const rng: Rng = createRng(seed, `exam-bot.${who.id}`);
  switch (at.kind) {
    case 'mining':
      return miningResultFor(at.plan, who, rng);
    case 'carry':
      return playCarry(at.plan, who.carry, rng);
    case 'haggle':
      if (who.id === 'expert') return readCustomers(at.plan);
      return playHaggle(at.plan, defaultDisplay(at.plan), who.haggle, rng);
    case 'farmcare':
      return playFarmcare(at.plan, who.farmcare.mistake, rng);
    case 'workshop':
      return playWorkshop(at.plan, who.workshop.mistake, rng);
    case 'dive':
      return playDive(at.plan, data, who.dive, rng);
    case 'kitchen': {
      const [late, ahead] = FIRE[who.id as keyof typeof FIRE];
      return playFire(at.plan, late, ahead);
    }
    case 'fishing':
      throw new Error('낚시는 장면으로 잰다');
  }
}
