/** M8-08e ③: 노가다 판에서 펫이 부리는 재주 — 규칙이 정한 만큼만 돕고, 성과 검증을 그대로 통과한다 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../../data';
import { growDays, pollinate, ripeDay } from '../farm';
import { addToInventory } from '../inventory';
import { addPet } from '../pets';
import { createInitialState, type GameState, type Planting } from '../state';
import {
  checkCarryResult,
  makeCarryPlan,
  initialCarryBody,
  stepCarry,
  type CarryPlan,
} from './carry';
import { boardDamage, idleDamage, makeFarmcarePlan, replayFarmcare, settleBoard } from './farmcare';
import { makeFishingPlan } from './fishing';
import {
  applyHaggleMove,
  currentVisit,
  defaultDisplay,
  makeHagglePlan,
  startHaggle,
} from './haggle';
import { checkMiningResult, EMPTY_MINING_RESULT, makeMiningPlan, replayMining } from './mining';
import { palFor } from './pal';

const data = getGameData();
const { carry, fishing, mining, haggle, farmcare } = data.jobs;

function withPet(petId?: string, seed = 'pal'): GameState {
  const s = createInitialState(data, { seed, now: 0 });
  s.player.gradeId = 'grade.g3';
  for (const id of ['fish.rockfish', 'ore.iron', 'gem.amethyst'])
    addToInventory(s.inventory, id, 6);
  if (petId) {
    const { no } = addPet(s, data, petId);
    s.pets.with = [no];
  }
  return s;
}

describe('판 재주', () => {
  it('모든 펫이 재주를 하나는 갖고, 데리고 있을 때만 제 일에서 돕는다', () => {
    for (const def of data.pets.pets) {
      const s = withPet(def.id);
      for (const x of def.play) expect(palFor(s, data, x.job)).toMatchObject({ petId: def.id });
      s.pets.with = [];
      for (const x of def.play) expect(palFor(s, data, x.job)).toBeUndefined();
    }
  });

  it('강아지는 한 번, 조랑말은 두 번 떨어지는 상자를 받는다', () => {
    /** 손을 놓고 끝까지 걷는다 */
    const walk = (plan: CarryPlan) => {
      let body = initialCarryBody(plan);
      while (body.t < plan.walkMs) body = stepCarry(plan, body, 1000 / 60, 0);
      return body;
    };
    const errand = data.jobs.carry.errands[0]!.id;
    const plan = (id?: string) => makeCarryPlan(withPet(id), data, errand, 1, 8);
    const alone = walk(plan());
    expect(alone.drops.length).toBeGreaterThan(2);
    for (const [id, n] of [
      ['pet.puppy', 1],
      ['pet.pony', 2],
    ] as const) {
      const p = plan(id);
      const b = walk(p);
      expect(b.caught).toBe(n);
      expect(b.drops.length + b.boxes).toBe(p.boxes);
      // 받아 준 만큼 첫 상자가 늦게 떨어진다
      expect(b.drops[0] ?? Infinity).toBe(alone.drops[n]);
      expect(checkCarryResult(p, { delivered: b.boxes, drops: b.drops })).toEqual({ ok: true });
    }
  });

  it('두더지는 안전한 칸 둘을 미리 파 두고, 나머지 판은 그대로다', () => {
    const layer = mining.layers[0]!.id;
    for (let day = 1; day <= 20; day++) {
      const alone = makeMiningPlan(withPet(), data, layer, day, 8);
      const plan = makeMiningPlan(withPet('pet.mole'), data, layer, day, 8);
      expect(plan.cells).toEqual(alone.cells);
      expect(plan.burrowed).toHaveLength(2);
      expect(plan.revealed).toHaveLength(alone.revealed.length + 2);
      for (const i of plan.burrowed) {
        expect(alone.revealed).not.toContain(i);
        expect(plan.cells[i]).toMatchObject({ cracked: false });
      }
    }
  });

  it('오소리는 단단한 칸 하나를 곡괭이질 없이 단번에 판다', () => {
    const layer = mining.layers.at(-1)!.id;
    const plan = Array.from({ length: 40 }, (_, d) =>
      makeMiningPlan(withPet('pet.badger'), data, layer, d + 1, 8),
    ).find((p) => p.cells.filter((c) => c.hard && !c.cracked).length >= 2)!;
    const [a, b] = plan.cells.flatMap((c, i) => (c.hard && !c.cracked ? [i] : []));
    const r = replayMining(plan, [a!, b!]);
    if (!r.ok) throw new Error(r.problem);
    expect(r.replay.helped).toEqual([a]);
    expect(r.replay.dug[a!]).toBe(true);
    // 둘째 칸부터는 제 힘으로 친다
    expect(r.replay.dug[b!]).toBeFalsy();
    expect(r.replay.strokesUsed).toBe(1);
    expect(checkMiningResult(plan, { ...EMPTY_MINING_RESULT, hits: [a!, b!] })).toEqual({
      ok: true,
    });
  });

  it('염소가 먹은 만큼 돌봄 점수가 오른다(점수는 먹기 전의 밭과 견준다)', () => {
    const field = farmcare.fields[0]!.id;
    const alone = makeFarmcarePlan(withPet(), data, field, 3, 8);
    const plan = makeFarmcarePlan(withPet('pet.goat'), data, field, 3, 8);
    expect(plan.grazed).toHaveLength(1);
    expect(plan.start.cells[plan.grazed[0]!]!.weed).toBe(0);
    expect(alone.start.cells[plan.grazed[0]!]!.weed).toBeGreaterThan(0);
    expect(idleDamage(plan)).toBe(idleDamage(alone));
    expect(boardDamage(plan, settleBoard(plan, plan.start))).toBeLessThan(idleDamage(plan));
    expect(replayFarmcare(plan, { taps: [] })).toMatchObject({ ok: true });
  });

  it('꿀벌은 많이 남은 칸부터 하루 앞당기고, 한 번 심은 것은 한 번만', () => {
    const s = withPet();
    const crop = data.farm.crops.find((c) => c.growthDays >= 4)!;
    const sow = (id: number, sownDay: number): Planting => ({
      id,
      cropId: crop.id,
      sownDay,
      care: [],
      find: null,
      strain: 0,
    });
    s.farm.plantings = [sow(1, 1), sow(2, 2), sow(3, 2)];
    const before = growDays(data, s.farm.plantings[1]!);
    expect(pollinate(s, data, 2, 2)).toBe(2);
    expect(s.farm.plantings.map((p) => !!p.pollen)).toEqual([false, true, true]);
    expect(ripeDay(data, s.farm.plantings[1]!)).toBe(2 + before - 1);
    expect(pollinate(s, data, 2, 4)).toBe(1);
    expect(pollinate(s, data, 2, 4)).toBe(0);
  });

  it('까치는 손님의 마지막 값을 한 번 알려 준다', () => {
    const stall = haggle.stalls[0]!.id;
    expect(makeHagglePlan(withPet(), data, stall, 1, 8).asks).toBe(0);
    const plan = makeHagglePlan(withPet('pet.magpie'), data, stall, 1, 8);
    const start = startHaggle(plan, defaultDisplay(plan));
    if (!start.ok) throw new Error(start.problem);
    const v = currentVisit(start.session)!;
    expect(applyHaggleMove(start.session, { kind: 'ask' }).ok).toBe(true);
    expect(v.counter).toBe(v.wtp);
    expect(applyHaggleMove(start.session, { kind: 'ask' }).ok).toBe(false);
  });

  it('고양이는 떠나려는 손님을 한 판에 한 번 붙잡는다', () => {
    const stall = haggle.stalls[0]!.id;
    const plan = makeHagglePlan(withPet('pet.cat'), data, stall, 1, 8);
    const start = startHaggle(plan, defaultDisplay(plan));
    if (!start.ok) throw new Error(start.problem);
    const { session } = start;
    const v = currentVisit(session)!;
    const shout = () => applyHaggleMove(session, { kind: 'offer', price: v.wtp * 50 });
    while (session.held === 0) shout();
    expect(v).toMatchObject({ status: 'bargain', patienceLeft: 1 });
    expect(v.counter).not.toBeNull();
    shout();
    expect(v.status).toBe('left');
    expect(session.held).toBe(1);
  });

  it('수달·가마우지는 낚시 판에 함께 온다', () => {
    const zone = fishing.zones[0]!.id;
    const uses = (id: string) => makeFishingPlan(withPet(id), data, zone, 1, 8).pal?.uses;
    expect([uses('pet.otter'), uses('pet.cormorant')]).toEqual([1, 2]);
    expect(
      makeCarryPlan(withPet('pet.otter'), data, carry.errands[0]!.id, 1, 8).pal,
    ).toBeUndefined();
  });
});
