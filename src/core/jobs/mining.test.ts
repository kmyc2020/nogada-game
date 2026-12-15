import { describe, expect, it } from 'vitest';
import { getGameData } from '../../data';
import { reduce } from '../reducer';
import { createInitialState, type GameState } from '../state';
import {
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
const fresh = () => createInitialState(data, { seed: 'mine', now: 0 });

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
      const ores = plan.cells.filter((c) => c.ore).length;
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
