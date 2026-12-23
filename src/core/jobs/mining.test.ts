import { describe, expect, it } from 'vitest';
import { getGameData } from '../../data';
import { reduce } from '../reducer';
import { createInitialState, type GameState } from '../state';
import {
  blastArea,
  checkMiningResult,
  crackNearby,
  hitsNeeded,
  makeMiningPlan,
  miningPlanFor,
  miningRewards,
  neighbors,
  oreAround,
  replayMining,
  type MiningPlan,
} from './mining';

const data = getGameData();
const LAYER = 'mine.backhill';
const MINING = 'job.mining';
/** 하루 첫 판 덤은 variety.test.ts에서 따로 본다 */
const fresh = () => {
  const s = createInitialState(data, { seed: 'mine', now: 0 });
  s.today.jobs[MINING] = 1;
  return s;
};

/** 금 간 칸을 피해 광석 칸만 깨지도록 친 순서 */
function digOres(plan: MiningPlan, limit = Infinity): number[] {
  const hits: number[] = [];
  plan.cells.forEach((cell, i) => {
    if (!cell.ore || hits.length >= limit) return;
    for (let k = 0; k < hitsNeeded(plan, i); k++) hits.push(i);
  });
  return hits.slice(0, Math.min(limit, plan.strokes));
}

function started(state = fresh()) {
  const r = reduce(state, { type: 'job/start', jobId: MINING, zoneId: LAYER }, data);
  expect(r.events[0]?.type).toBe('job/started');
  return r.state;
}

describe('광맥 판 계획', () => {
  it('같은 시드·날짜·시각·층이면 같고, 시각이 다르면 다르다', () => {
    const s = fresh();
    const a = makeMiningPlan(s, data, LAYER, 1, 8);
    expect(makeMiningPlan(s, data, LAYER, 1, 8)).toEqual(a);
    expect(makeMiningPlan(s, data, LAYER, 1, 9).cells).not.toEqual(a.cells);
  });

  it('광석·금 간 칸 수가 데이터 구간 안이고, 미리 판 칸은 안전하다', () => {
    const layer = data.layerById[LAYER]!;
    const { size, startRevealed } = data.jobs.mining.params;
    for (let hour = 6; hour < 20; hour++) {
      const plan = makeMiningPlan(fresh(), data, LAYER, 2, hour);
      expect(plan.cells).toHaveLength(size * size);
      const ores = plan.cells.filter((c) => c.ore && c.ore !== plan.find?.itemId).length;
      const cracks = plan.cells.filter((c) => c.cracked).length;
      expect(ores).toBeGreaterThanOrEqual(layer.oreCount[0]);
      expect(ores).toBeLessThanOrEqual(layer.oreCount[1]);
      expect(cracks).toBeGreaterThanOrEqual(layer.crackCount[0]);
      expect(cracks).toBeLessThanOrEqual(layer.crackCount[1]);
      // 한 칸에 광석과 금이 같이 있지 않고, 금 간 칸은 단단하지 않다
      for (const c of plan.cells) {
        expect(c.ore !== null && c.cracked).toBe(false);
        expect(c.cracked && c.hard).toBe(false);
      }
      expect(plan.revealed).toHaveLength(startRevealed);
      for (const i of plan.revealed) {
        expect(plan.cells[i]!.ore).toBeNull();
        expect(plan.cells[i]!.cracked).toBe(false);
      }
    }
  });

  it('숫자 단서는 이웃 8칸의 광석, 금 무늬는 자신과 이웃의 금 간 칸을 본다(무늬 없는 칸은 안전)', () => {
    expect(neighbors(6, 0).sort((a, b) => a - b)).toEqual([1, 6, 7]);
    expect(neighbors(6, 14)).toHaveLength(8);
    const plan = makeMiningPlan(fresh(), data, LAYER, 1, 8);
    for (let i = 0; i < plan.cells.length; i++) {
      const n = neighbors(plan.size, i);
      expect(oreAround(plan.size, plan.cells, i)).toBe(n.filter((j) => plan.cells[j]!.ore).length);
      expect(crackNearby(plan.size, plan.cells, i)).toBe(
        plan.cells[i]!.cracked || n.some((j) => plan.cells[j]!.cracked),
      );
    }
  });
});

describe('광맥 성과 재생', () => {
  const plan = makeMiningPlan(fresh(), data, LAYER, 1, 8);
  const crack = plan.cells.findIndex((c) => c.cracked);
  const hard = plan.cells.findIndex((c, i) => c.hard && !plan.revealed.includes(i));

  it('광석 칸을 깨면 캐고, 단단한 칸은 여러 번 쳐야 깨진다', () => {
    const hits = digOres(plan);
    const r = replayMining(plan, hits);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const dugOres = plan.cells.filter((c, i) => c.ore && r.replay.dug[i]).length;
    expect(r.replay.collected).toHaveLength(dugOres);
    expect(dugOres).toBeGreaterThan(0);
    expect(r.replay.kept).toEqual(r.replay.collected);
    expect(r.replay.strokesUsed).toBe(hits.length);
    if (hard >= 0) {
      const once = replayMining(plan, [hard]);
      expect(once.ok && once.replay.dug[hard]).toBe(plan.hardHits <= 1);
      const enough = replayMining(
        plan,
        Array.from({ length: plan.hardHits }, () => hard),
      );
      expect(enough.ok && enough.replay.dug[hard]).toBe(true);
    }
  });

  it('곡괭이 힘을 다 쓰거나 광석을 다 캐면 판이 끝나고, 그 뒤에 치면 거부한다', () => {
    const empties = plan.cells
      .map((_, i) => i)
      .filter((i) => !plan.cells[i]!.cracked && !plan.revealed.includes(i));
    const hits: number[] = [];
    for (const i of empties) {
      for (let k = 0; k < hitsNeeded(plan, i) && hits.length < plan.strokes; k++) hits.push(i);
    }
    const r = replayMining(plan, hits);
    expect(r.ok && r.replay.over).toBe(true);
    expect(r.ok && r.replay.strokesLeft).toBe(0);
    const next = empties.find((i) => r.ok && !r.replay.dug[i]);
    if (next !== undefined) expect(replayMining(plan, [...hits, next]).ok).toBe(false);
  });

  it('금 간 칸을 치면 낙석: 판이 끝나고 캔 것의 일부만 남는다', () => {
    // 광석 두 개를 캔 뒤 금 간 칸을 친다(광석을 다 캐면 판이 먼저 끝난다)
    const twoOres = plan.cells.flatMap((c, i) => (c.ore ? [i] : [])).slice(0, 2);
    const ores = twoOres.flatMap((i) => Array.from({ length: hitsNeeded(plan, i) }, () => i));
    const r = replayMining(plan, [...ores, crack]);
    expect(r.ok && r.replay.collected).toHaveLength(2);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.replay.rockfallAt).toBe(crack);
    expect(r.replay.over).toBe(true);
    const n = r.replay.collected.length;
    expect(r.replay.kept).toEqual(
      r.replay.collected.slice(0, Math.ceil(n * plan.rockfallKeepRatio)),
    );
  });

  it('잘못된 칸 번호·이미 판 칸·배열이 아닌 성과는 거부한다', () => {
    expect(checkMiningResult(plan, { hits: [-1] }).ok).toBe(false);
    expect(checkMiningResult(plan, { hits: [plan.cells.length] }).ok).toBe(false);
    expect(checkMiningResult(plan, { hits: [0.5] }).ok).toBe(false);
    expect(checkMiningResult(plan, { hits: [plan.revealed[0]] }).ok).toBe(false);
    expect(checkMiningResult(plan, { hits: 'x' }).ok).toBe(false);
    expect(checkMiningResult(plan, null).ok).toBe(false);
    expect(checkMiningResult(plan, { hits: [] }).ok).toBe(true);
  });

  it('보상은 남은 광석을 물건별로 센다', () => {
    const hits = digOres(plan);
    const rewards = miningRewards(plan, { hits });
    const r = replayMining(plan, hits);
    const total = [...rewards.values()].reduce((a, b) => a + b, 0);
    expect(r.ok && total).toBe(r.ok ? r.replay.kept.length : -1);
  });
});

describe('광맥 판 액션', () => {
  it('처음부터 뒷산에서 캘 수 있고, 끝내면 광석·시간·통계가 쌓인다', () => {
    const s0 = fresh();
    const s1 = started(s0);
    const plan = miningPlanFor(s1, data)!;
    expect(plan.layerId).toBe(LAYER);
    const hits = digOres(plan);
    const expected = miningRewards(plan, { hits });
    const r = reduce(s1, { type: 'job/complete', result: { hits } }, data);
    const done = r.events.find((e) => e.type === 'job/completed');
    expect(done).toBeDefined();
    const s2: GameState = r.state;
    expect(s2.jobs.active).toBeNull();
    expect(s2.clock.hour).toBe(s0.clock.hour + data.jobs.mining.round.hours);
    for (const [itemId, qty] of expected) {
      expect(s2.inventory.find((e) => e.itemId === itemId)?.qty).toBe(qty);
      expect(s2.stats[`mined.${itemId}`]).toBe(qty);
    }
    expect(s2.stats[`rounds.${MINING}`]).toBe(1);
  });

  it('불가능한 성과는 거부하고 판은 그대로 남는다', () => {
    const s1 = started();
    const plan = miningPlanFor(s1, data)!;
    const r = reduce(s1, { type: 'job/complete', result: { hits: [plan.revealed[0]!] } }, data);
    expect(r.events[0]).toMatchObject({ type: 'action/rejected', reason: 'invalid-result' });
    expect(r.state.jobs.active).not.toBeNull();
  });

  it('낚시 자리를 광맥 층으로(또는 반대로) 넘기면 거부한다', () => {
    const r = reduce(fresh(), { type: 'job/start', jobId: MINING, zoneId: 'zone.dock' }, data);
    expect(r.events[0]).toMatchObject({ type: 'action/rejected', reason: 'unknown-zone' });
    const r2 = reduce(fresh(), { type: 'job/start', jobId: 'job.fishing', zoneId: LAYER }, data);
    expect(r2.events[0]).toMatchObject({ type: 'action/rejected', reason: 'unknown-zone' });
  });

  it('광석은 썩지 않고 시세 품목으로 팔 수 있다', () => {
    for (const o of data.layerById[LAYER]!.ores) {
      const item = data.itemById[o.item]!;
      expect(item.perish).toBeUndefined();
      expect(item.basePrice).toBeGreaterThan(0);
    }
  });
});

// ── M2-03: 도구·화약·깊은 층 ─────────────────────────────

const DEEP = 'mine.pinepass';
const DYNAMITE = data.jobs.mining.params.blastItem;

/** 도구를 장착한 상태(가진 것으로 치고 장착만) */
function equipped(toolIds: string[], state = fresh()): GameState {
  for (const id of toolIds) {
    const tool = data.toolById[id]!;
    state.tools.owned.push(id);
    state.tools.equipped[tool.slot] = id;
  }
  return state;
}

function withDynamite(qty: number, state = fresh()): GameState {
  state.inventory.push({ itemId: DYNAMITE, qty, age: 0, quality: 0 });
  return state;
}

describe('광맥 도구', () => {
  it('곡괭이는 곡괭이 힘을 더하고, 강철 곡괭이는 단단한 돌을 덜 친다', () => {
    const base = makeMiningPlan(fresh(), data, LAYER, 1, 8);
    const iron = makeMiningPlan(equipped(['tool.pickaxe.iron']), data, LAYER, 1, 8);
    const steel = makeMiningPlan(equipped(['tool.pickaxe.steel']), data, LAYER, 1, 8);
    expect(iron.strokes).toBe(base.strokes + 3);
    expect(steel.strokes).toBe(base.strokes + 5);
    expect(steel.hardHits).toBe(base.hardHits - 1);
    // 바위판 자체는 도구와 무관하게 같다
    expect(iron.cells).toEqual(base.cells);
  });

  it('등불은 단서가 있는 안전한 칸을 더 파 놓는다', () => {
    const base = makeMiningPlan(fresh(), data, LAYER, 1, 8);
    const lamp = makeMiningPlan(equipped(['tool.lamp.oil']), data, LAYER, 1, 8);
    expect(lamp.revealed.length).toBe(base.revealed.length + 2);
    for (const i of lamp.revealed) {
      expect(lamp.cells[i]!.ore).toBeNull();
      expect(lamp.cells[i]!.cracked).toBe(false);
    }
    for (const i of base.revealed) expect(lamp.revealed).toContain(i);
  });

  it('안전모는 금 간 돌 한 번을 막고, 두 번째는 낙석이다', () => {
    const s = equipped(['tool.helmet.leather']);
    s.player.gradeId = 'grade.g2';
    const plan = makeMiningPlan(s, data, DEEP, 1, 8);
    const cracks = plan.cells.flatMap((c, i) => (c.cracked ? [i] : []));
    expect(cracks.length).toBeGreaterThanOrEqual(2);
    const once = replayMining(plan, [cracks[0]!]);
    expect(once.ok && once.replay.rockfallAt).toBeNull();
    expect(once.ok && once.replay.helmetSaves).toEqual([cracks[0]]);
    expect(once.ok && once.replay.over).toBe(false);
    const twice = replayMining(plan, [cracks[0]!, cracks[1]!]);
    expect(twice.ok && twice.replay.rockfallAt).toBe(cracks[1]);
  });
});

describe('화약', () => {
  const g2 = () => {
    const s = fresh();
    s.player.gradeId = 'grade.g2';
    return s;
  };

  it('쓸 수 있는 화약 = 가진 것과 한 판 한도 중 작은 것', () => {
    expect(makeMiningPlan(fresh(), data, LAYER, 1, 8).blasts).toBe(0);
    expect(makeMiningPlan(withDynamite(2), data, LAYER, 1, 8).blasts).toBe(2);
    expect(makeMiningPlan(withDynamite(99), data, LAYER, 1, 8).blasts).toBe(
      data.jobs.mining.params.maxBlasts,
    );
  });

  it('3×3 안의 돌을 곡괭이질 없이 한 번에 무너뜨리고 광석을 캔다(단단한 돌도)', () => {
    const plan = makeMiningPlan(withDynamite(3, g2()), data, DEEP, 1, 8);
    // 금 간 칸이 없는 3×3 중심을 찾는다
    const center = plan.cells.findIndex(
      (_, i) =>
        blastArea(plan, i).length === 9 && blastArea(plan, i).every((j) => !plan.cells[j]!.cracked),
    );
    expect(center).toBeGreaterThanOrEqual(0);
    const area = blastArea(plan, center);
    const r = replayMining(plan, [], [{ cell: center, after: 0 }]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    for (const i of area) expect(r.replay.dug[i]).toBe(true);
    expect(r.replay.collected.length).toBe(area.filter((i) => plan.cells[i]!.ore).length);
    expect(r.replay.strokesUsed).toBe(0);
    expect(r.replay.blastsUsed).toBe(1);
  });

  it('금 간 돌이 3×3 안에 있으면 낙석(안전모가 있으면 막는다)', () => {
    const plan = makeMiningPlan(withDynamite(3, g2()), data, DEEP, 1, 8);
    const crack = plan.cells.findIndex((c) => c.cracked);
    const r = replayMining(plan, [], [{ cell: crack, after: 0 }]);
    expect(r.ok && r.replay.rockfallAt).not.toBeNull();
    const helmeted = makeMiningPlan(
      withDynamite(3, equipped(['tool.helmet.leather'], g2())),
      data,
      DEEP,
      1,
      8,
    );
    const inArea = blastArea(helmeted, crack).filter((i) => helmeted.cells[i]!.cracked).length;
    const r2 = replayMining(helmeted, [], [{ cell: crack, after: 0 }]);
    expect(r2.ok && r2.replay.rockfallAt === null).toBe(inArea <= 1);
  });

  it('가진 것보다 많이 쓰거나, 순서가 틀리거나, 판이 끝난 뒤에 쓰면 거부한다', () => {
    const plan = makeMiningPlan(withDynamite(1, g2()), data, DEEP, 1, 8);
    const safe = plan.revealed[0]!;
    expect(
      replayMining(
        plan,
        [],
        [
          { cell: safe, after: 0 },
          { cell: safe, after: 0 },
        ],
      ).ok,
    ).toBe(false);
    expect(replayMining(plan, [], [{ cell: safe, after: 3 }]).ok).toBe(false);
    expect(replayMining(plan, [], [{ cell: -1, after: 0 }]).ok).toBe(false);
    const crack = plan.cells.findIndex((c) => c.cracked);
    expect(replayMining(plan, [crack], [{ cell: safe, after: 1 }]).ok).toBe(false);
  });

  it('곡괭이 힘을 다 써도 화약이 남으면 판이 끝나지 않는다', () => {
    const plan = makeMiningPlan(withDynamite(1, g2()), data, DEEP, 1, 8);
    const safe = plan.cells
      .map((_, i) => i)
      .filter((i) => !plan.cells[i]!.cracked && !plan.cells[i]!.ore && !plan.revealed.includes(i));
    const hits: number[] = [];
    for (const i of safe) {
      for (let k = 0; k < hitsNeeded(plan, i) && hits.length < plan.strokes; k++) hits.push(i);
      if (hits.length >= plan.strokes) break;
    }
    const r = replayMining(plan, hits);
    expect(r.ok && r.replay.strokesLeft).toBe(0);
    expect(r.ok && r.replay.over).toBe(false);
  });

  it('판을 끝내면 쓴 화약만큼 재고에서 빠지고, 마을에서 G2부터 살 수 있다', () => {
    const r0 = reduce(fresh(), { type: 'supply/buy', itemId: DYNAMITE, qty: 2 }, data);
    expect(r0.events[0]).toMatchObject({ type: 'action/rejected', reason: 'locked' });

    const s = g2();
    s.player.money = 1000;
    const price = data.supplyByItem[DYNAMITE]!.price;
    const bought = reduce(s, { type: 'supply/buy', itemId: DYNAMITE, qty: 2 }, data);
    expect(bought.events[0]).toEqual({
      type: 'supply/bought',
      itemId: DYNAMITE,
      qty: 2,
      price: price * 2,
    });
    expect(bought.state.player.money).toBe(1000 - price * 2);
    const bad = reduce(s, { type: 'supply/buy', itemId: DYNAMITE, qty: 0 }, data);
    expect(bad.events[0]).toMatchObject({ reason: 'invalid-amount' });

    const s1 = reduce(bought.state, { type: 'job/start', jobId: MINING, zoneId: DEEP }, data).state;
    const plan = miningPlanFor(s1, data)!;
    expect(plan.blasts).toBe(2);
    const during = reduce(s1, { type: 'supply/buy', itemId: DYNAMITE, qty: 1 }, data);
    expect(during.events[0]).toMatchObject({ reason: 'job-in-progress' });
    const center = plan.revealed[0]!;
    const result = { hits: [], blasts: [{ cell: center, after: 0 }] };
    expect(checkMiningResult(plan, result).ok).toBe(true);
    const done = reduce(s1, { type: 'job/complete', result }, data);
    const ev = done.events.find((e) => e.type === 'job/completed');
    expect(ev).toMatchObject({ consumed: [{ itemId: DYNAMITE, qty: 1 }] });
    const left = done.state.inventory
      .filter((l) => l.itemId === DYNAMITE)
      .reduce((n, l) => n + l.qty, 0);
    expect(left).toBe(1);
    expect(done.state.stats[`used.${DYNAMITE}`]).toBe(1);
  });
});
