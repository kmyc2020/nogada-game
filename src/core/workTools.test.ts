/** M8-09a ②③: 전리품으로 만드는 준비물(가짜 미끼·깃털 찌·받침대)과 에픽 작업 도구 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { NEW_TRAIL } from './explore';
import { jobRules } from './jobs';
import { makeDivePlan, moveCost, startDive } from './jobs/dive';
import { applyTap, cloneBoard, makeFarmcarePlan, tapKind } from './jobs/farmcare';
import { biteWaitSec, makeFishingPlan } from './jobs/fishing';
import { hitsNeeded, makeMiningPlan, replayMining, type MiningPlan } from './jobs/mining';
import { reduce } from './reducer';
import { itemCount } from './selectors';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const wearing = (seed: string, ...tools: string[]): GameState => {
  const s = structuredClone(createInitialState(data, { seed, now: 0 }));
  s.player.gradeId = 'grade.g5';
  s.player.money = 1_000_000;
  for (const id of tools) {
    s.tools.owned.push(id);
    s.tools.equipped[data.toolById[id]!.slot] = id;
  }
  return s;
};
const give = (s: GameState, itemId: string, qty: number) =>
  s.inventory.push({ itemId, qty, age: 0, quality: 0 });
const seeds = Array.from({ length: 60 }, (_, i) => `w${i}`);

describe('준비물', () => {
  const ZONE = 'zone.breakwater';
  const finish = (s: GameState, bait: string, broke: number) => {
    const started = reduce(
      s,
      { type: 'job/start', jobId: 'job.fishing', zoneId: ZONE },
      data,
    ).state;
    const result = { casts: 1, catches: [], missed: 0, broke, escaped: 1 - broke, bait };
    return jobRules(data, 'job.fishing')!.rewards(started, data, result)!;
  };

  it('가짜 미끼는 줄이 끊어진 판에서만 줄어든다', () => {
    const s = wearing('lure');
    give(s, 'supply.lure', 1);
    expect(finish(s, 'supply.lure', 0).consume).toBeUndefined();
    expect(finish(s, 'supply.lure', 1).consume).toEqual(new Map([['supply.lure', 1]]));
  });

  it('깃털 찌를 쓰면 가짜 입질이 없고 진짜 입질이 빨리 온다', () => {
    const s = wearing('float');
    const plain = makeFishingPlan(s, data, ZONE, 1, 8);
    const float = makeFishingPlan(s, data, ZONE, 1, 8, 'supply.float');
    expect(plain.casts.some((c) => c.nibbles.length > 0)).toBe(true);
    expect(float.casts.every((c) => c.nibbles.length === 0)).toBe(true);
    // 같은 던지기는 그대로다
    expect(float.casts.map((c) => c.pullSeed)).toEqual(plain.casts.map((c) => c.pullSeed));
    expect(float.rod.hookWindowMs).toBe(plain.rod.hookWindowMs + 400);
    expect(biteWaitSec(float, float.casts[0]!, 0.5)).toBeLessThan(
      biteWaitSec(plain, plain.casts[0]!, 0.5),
    );
  });

  it('받침대는 안전모 다음에 낙석을 막고, 막았을 때만 줄어든다', () => {
    const s = wearing('prop', 'tool.helmet.leather');
    give(s, 'supply.prop', 3);
    s.player.regionId = 'region.soljae';
    const st = reduce(
      s,
      { type: 'job/start', jobId: 'job.mining', zoneId: 'mine.soljae_pit' },
      data,
    ).state;
    const { day, hour } = st.jobs.active!;
    const plan = makeMiningPlan(st, data, 'mine.soljae_pit', day, hour);
    expect([plan.helmets, plan.props]).toEqual([2, 1]);
    const cracks = plan.cells.flatMap((c, i) => (c.cracked ? [i] : []));
    const consume = (hits: number[]) =>
      jobRules(data, 'job.mining')!.rewards(st, data, { hits })!.consume;
    expect(consume(cracks.slice(0, 1))!.size).toBe(0);
    expect(consume(cracks.slice(0, 2))).toEqual(new Map([['supply.prop', 1]]));
  });

  it('모루가 재료를 받고 만들어 준다', () => {
    const s = wearing('make');
    give(s, 'loot.shell', 2);
    const r = reduce(s, { type: 'supply/buy', itemId: 'supply.prop', qty: 2 }, data);
    expect(itemCount(r.state, 'supply.prop')).toBe(4);
    expect(itemCount(r.state, 'loot.shell')).toBe(0);
  });
});

describe('작업 도구', () => {
  it('적힌 마을에서 재료를 내고 만들며, 품질은 붙지 않는다', () => {
    const s = wearing('hoe');
    for (const { id } of data.jobs.explore.sites) s.explore[id] = { ...NEW_TRAIL, wins: 1 };
    const buy = { type: 'tool/buy', toolId: 'tool.hoe.horn', equip: true } as const;
    for (const m of data.toolById['tool.hoe.horn']!.made!.items)
      s.inventory.push({ itemId: m.item, qty: m.qty, age: 0, quality: 2 });
    const away = reduce(s, buy, data).events[0]!;
    expect(away).toMatchObject({ type: 'action/rejected', reason: 'wrong-region' });
    s.player.regionId = 'region.soljae';
    const r = reduce(s, buy, data).state;
    expect(r.tools.equipped['slot.hoe']).toBe('tool.hoe.horn');
    expect(r.gear.quality).toEqual({});
    expect(itemCount(r, 'loot.horn')).toBe(0);
    const poor = structuredClone(s);
    poor.inventory = [];
    expect(reduce(poor, buy, data).events[0]).toMatchObject({ reason: 'not-enough-items' });
  });

  it('이무기 낚싯대는 에픽의 고비를 하나 덜고 전설은 그대로다', () => {
    const at = (s: GameState) => makeFishingPlan(s, data, 'zone.breakwater', 1, 8).rush;
    const [plain, rod] = [at(wearing('r')), at(wearing('r', 'tool.rod.imugi'))];
    expect(rod.at).toEqual(plain.at.slice(1));
    expect(rod.legendAt).toEqual(plain.legendAt);
  });

  const mine = (seed: string, ...tools: string[]): MiningPlan =>
    makeMiningPlan(wearing(seed, ...tools), data, 'mine.soljae_pit', 1, 8);

  it('발톱 곡괭이는 단단한 돌 바로 아래 단단한 돌까지 깬다', () => {
    let seen = 0;
    for (const seed of seeds) {
      const plan = mine(seed, 'tool.pickaxe.claw');
      const total = plan.size * plan.size;
      const i = plan.cells.findIndex((c, k) => {
        const below = plan.cells[k + plan.size];
        return c.hard && below?.hard && k + plan.size < total && !plan.revealed.includes(k);
      });
      if (i < 0 || plan.find?.grade === 'legend') continue;
      const r = replayMining(plan, Array(hitsNeeded(plan, i)).fill(i));
      if (!r.ok) throw new Error(r.problem);
      expect(r.replay.cleaved).toEqual([i + plan.size]);
      expect(r.replay.dug[i + plan.size]).toBe(true);
      expect(r.replay.strokesUsed).toBe(hitsNeeded(plan, i));
      seen += 1;
    }
    expect(seen).toBeGreaterThan(20);
  });

  it('구슬 등불은 귀한 원석이 있는 줄을 밝히고, 전설은 밝히지 않는다', () => {
    let seen = 0;
    for (const seed of seeds) {
      const plan = mine(seed, 'tool.lamp.pearl');
      expect(mine(seed, 'tool.lamp.kerosene').glow).toEqual([]);
      if (!plan.find || plan.find.grade === 'legend') {
        expect(plan.glow).toEqual([]);
        continue;
      }
      seen += 1;
      expect(plan.glow).toEqual([
        ...new Set(plan.find.cells.map((i) => Math.floor(i / plan.size))),
      ]);
    }
    expect(seen).toBeGreaterThan(3);
  });

  it('사슴뿔 호미는 오른쪽 칸까지 돌보고, 줄 끝에서는 넘어가지 않는다', () => {
    const field = data.jobs.farmcare.fields[0]!.id;
    const plan = makeFarmcarePlan(wearing('f', 'tool.hoe.horn'), data, field, 1, 8);
    const board = cloneBoard(plan.start);
    board.bugs = [];
    board.cells.forEach((c) => Object.assign(c, { dry: true, weed: 0, weedTimer: 0 }));
    const dry = (tap: number) =>
      applyTap(plan, board, tap)!.board.cells.flatMap((c, i) => (c.dry ? [] : [i]));
    expect(dry(6)).toEqual([6, 7]);
    expect(dry(plan.size - 1)).toEqual([plan.size - 1]);
    // 누른 칸에 할 일이 없으면 옆 칸만 돌볼 수는 없다
    board.cells[6]!.dry = false;
    expect(tapKind(plan, board, 6)).toBeNull();
    expect(applyTap(plan, board, 6)).toBeNull();
  });

  it('허물 물옷을 입으면 해파리 칸도 숨 하나로 지난다', () => {
    const jelly = (...tools: string[]) => {
      const plan = makeDivePlan(wearing('d', ...tools), data, 'reef.meonmul', 1, 8);
      const start = startDive(plan);
      const cells = [...start.cells];
      cells[plan.cols + start.col] = { kind: 'jelly' };
      return moveCost(plan, { ...start, cells }, 'D');
    };
    expect(jelly('tool.dive.suit')).toBe(1 + data.jobs.dive.params.jellyCost);
    expect(jelly('tool.dive.skin')).toBe(1);
  });
});
