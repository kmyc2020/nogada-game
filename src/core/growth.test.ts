/** M8-07b: 내 레벨과 스탯 */
import { describe, expect, it } from 'vitest';
import { getGameData, type SelfStat } from '../data';
import { mealEffects } from './cooking';
import {
  autoSpend,
  levelForXp,
  levelProgress,
  pointsLeft,
  selfLevel,
  selfStat,
  xpForLevel,
  xpFrom,
} from './growth';
import { carryPlanFor } from './jobs/carry';
import { customerFace, hagglePlanFor } from './jobs/haggle';
import { statValue } from './progression';
import { reduce } from './reducer';
import { findChance } from './rarity';
import { STAT } from './statIds';
import { createInitialState, type GameState } from './state';
import { handBonus } from './variety';

const data = getGameData();
const fresh = (seed = 'grow') => createInitialState(data, { seed, now: 0 });
const withPoints = (points: Partial<Record<SelfStat, number>>, s = fresh()): GameState => ({
  ...s,
  self: {
    ...s.self,
    xp: xpForLevel(data, 1 + Object.values(points).reduce((n, v) => n + v, 0)),
    points: { ...s.self.points, ...points },
  },
});

/** 이 무게의 판을 하나 끝낸다(짐 나르기) */
const carry = (s0: GameState) => {
  const jobId = data.jobs.carry.id;
  const s = reduce(s0, { type: 'job/start', jobId, zoneId: 'errand.rice_sacks' }, data).state;
  const { boxes } = carryPlanFor(s, data)!;
  return reduce(s, { type: 'job/complete', result: { delivered: boxes, drops: [] } }, data);
};

describe('레벨', () => {
  it('다음 레벨까지 필요한 경험치가 조금씩 늘고, 레벨과 경험치가 서로 맞는다', () => {
    const { base, perLevel } = data.level.next;
    for (let lv = 1; lv <= 120; lv++) {
      const at = xpForLevel(data, lv);
      expect(xpForLevel(data, lv + 1) - at).toBe(base + perLevel * lv);
      expect(levelForXp(data, at)).toBe(lv);
      if (at > 0) expect(levelForXp(data, at - 1)).toBe(lv - 1);
    }
  });

  it('레벨이 오르면 점수가 하나씩 생기고, 다 찍으면 더 찍을 수 없다', () => {
    const s = { ...fresh(), self: { ...fresh().self, xp: xpForLevel(data, 4) } };
    expect(selfLevel(s, data)).toBe(4);
    expect(pointsLeft(s, data)).toBe(3);
    const a = reduce(s, { type: 'self/spend', stat: 'might', qty: 2 }, data);
    expect(a.state.self.points.might).toBe(2);
    expect(pointsLeft(a.state, data)).toBe(1);
    const b = reduce(a.state, { type: 'self/spend', stat: 'eye', qty: 2 }, data);
    expect(b.events).toEqual([expect.objectContaining({ reason: 'no-points' })]);
    // 되돌리기는 공짜이고 점수가 모두 돌아온다
    const c = reduce(a.state, { type: 'self/reset' }, data);
    expect(pointsLeft(c.state, data)).toBe(3);
    expect(c.state.player.money).toBe(s.player.money);
  });

  it('알아서 찍기를 켜면 고르게 찍고, 레벨이 오를 때도 이어 찍는다', () => {
    const s = { ...fresh(), self: { ...fresh().self, xp: xpForLevel(data, 8) - 1 } };
    const on = reduce(s, { type: 'self/auto', on: true }, data).state;
    expect(pointsLeft(on, data)).toBe(0);
    const { state, events } = carry(on);
    expect(events).toContainEqual({ type: 'self/leveled', level: 8, points: 1 });
    expect(pointsLeft(state, data)).toBe(0);
    const n = Object.values(state.self.points);
    expect(Math.max(...n) - Math.min(...n)).toBeLessThanOrEqual(1);
  });
});

describe('경험치', () => {
  it('직접 한 판은 정한 폭 안에서 얻고, 빠른 작업은 적게 얻는다', () => {
    const { round, quick } = data.level.xp;
    const { state, events } = carry(fresh());
    expect(events.find((e) => e.type === 'self/gained')).toEqual({
      type: 'self/gained',
      xp: round[1],
    });
    expect(levelProgress(state, data).got).toBe(round[1]);
    const s = fresh();
    const base = { type: 'job/completed', jobId: 'job.carry', zoneId: 'x', items: [] } as const;
    const xp = (e: object) => xpFrom(s, s, data, [{ ...base, ...e } as never]);
    expect(xp({ quick: true })).toBe(quick);
    expect(xp({ money: 0 })).toBe(round[0]);
    expect(xp({ care: { score: 0.4 } })).toBe(round[0] + 2);
  });

  it('펫이 보탠 몫은 내 솜씨로 치지 않는다(M8-08e)', () => {
    const s = fresh();
    s.jobs.recent['job.mining/x'] = [{ items: { 'ore.iron': 9 }, money: 0 }];
    const mined = (qty: number, extra: number) =>
      xpFrom(s, s, data, [
        {
          type: 'job/completed',
          jobId: 'job.mining',
          zoneId: 'x',
          items: [{ itemId: 'ore.iron', qty: qty + extra }],
          ...(extra > 0 && {
            help: [
              {
                petId: 'pet.mole',
                items: [{ itemId: 'ore.iron', qty: extra, quality: 0 }],
                money: 0,
              },
            ],
          }),
        } as never,
      ]);
    expect(mined(6, 3)).toBe(mined(6, 0));
    expect(mined(6, 3)).toBeLessThan(mined(9, 0));
  });

  it('의뢰는 등급이 높을수록 더 주고, 처음 얻은 물건은 한 번만 친다', () => {
    const { quest, first } = data.level.xp;
    const s = fresh();
    const e = [{ type: 'quest/delivered' }] as never;
    expect(xpFrom(s, s, data, e)).toBe(quest.base);
    const last = data.grades.at(-1)!.id;
    const rich = { ...s, player: { ...s.player, gradeId: last } };
    expect(xpFrom(rich, rich, data, e)).toBe(
      Math.min(quest.max, quest.base + quest.perGrade * (data.gradeById[last]!.order - 1)),
    );
    const got = (stats: Record<string, number>) => ({ ...s, stats });
    expect(xpFrom(s, got({ 'caught.fish.rockfish': 2 }), data, [])).toBe(first);
    expect(
      xpFrom(got({ 'caught.fish.rockfish': 2 }), got({ 'caught.fish.rockfish': 3 }), data, []),
    ).toBe(0);
    // 이미 다른 길로 얻어 본 물건, 사 온 물건은 처음이 아니다
    expect(
      xpFrom(
        got({ 'caught.fish.rockfish': 1 }),
        got({ 'caught.fish.rockfish': 1, 'found.fish.rockfish': 1 }),
        data,
        [],
      ),
    ).toBe(0);
    expect(xpFrom(s, got({ 'bought.fish.rockfish': 1 }), data, [])).toBe(0);
  });
});

describe('스탯', () => {
  it('점수만큼 능력치가 오르고, 끝이 있는 것은 거기서 멈춘다', () => {
    const stat = (points: Partial<Record<SelfStat, number>>, id: string) =>
      statValue(withPoints(points), data, id);
    expect(stat({ might: 20 }, STAT.combatAttack) / stat({}, STAT.combatAttack)).toBeCloseTo(1.4);
    expect(stat({ body: 10 }, STAT.combatHp) / stat({}, STAT.combatHp)).toBeCloseTo(1.3);
    expect(stat({ nimble: 200 }, STAT.combatQuick)).toBe(0.5);
    expect(stat({ nimble: 200 }, STAT.walkSpeed)).toBe(1.25);
    expect(stat({ eye: 10 }, STAT.hagglePriceMul) / stat({}, STAT.hagglePriceMul)).toBeCloseTo(
      1.05,
    );
  });

  it('재주는 그 점수에 닿아야 생긴다', () => {
    for (const def of data.level.stats)
      for (const x of def.talents)
        for (const e of x.effects) {
          if (!('add' in e)) continue;
          const at = (n: number) => selfStat(withPoints({ [def.id]: n }), data, e.stat);
          expect(at(x.at) - at(x.at - 1)).toBeGreaterThanOrEqual(e.add);
        }
  });

  it('손재주: 얻는 양이 많이 재면 비율만큼 늘고, 귀한 것은 늘지 않는다', () => {
    const s = withPoints({ craft: 30 });
    let extra = 0;
    for (let i = 0; i < 400; i++) {
      const at = { ...s, meta: { ...s.meta, seed: `h${i}` } };
      const items = [{ itemId: 'fish.rockfish', qty: 5 }];
      extra += handBonus(at, data, data.jobs.fishing.id, items)?.items[0]?.qty ?? 0;
    }
    expect(extra / 400 / 5).toBeCloseTo(0.3, 1);
    const rare = data.items.find((i) => i.rarity)!.id;
    expect(handBonus(s, data, data.jobs.fishing.id, [{ itemId: rare, qty: 9 }])).toBeNull();
    expect(handBonus(fresh(), data, data.jobs.fishing.id, [{ itemId: rare, qty: 9 }])).toBeNull();
  });

  it('손재주: 먹은 음식의 효과가 세진다', () => {
    const dish = data.cooking.dishes[0]!;
    const eat = (s: GameState): GameState => ({
      ...s,
      kitchen: { ...s.kitchen, meal: { day: s.clock.day, itemId: dish.item, tier: 2 } },
    });
    const size = (s: GameState) =>
      mealEffects(eat(s), data).reduce((n, e) => n + ('add' in e ? e.add : e.mul - 1), 0);
    expect(size(withPoints({ craft: 100 }))).toBeCloseTo(size(fresh()) * 2);
  });

  it('눈썰미: 귀한 것이 더 잘 나오고, 하루 첫 판은 두 배다', () => {
    const job = data.jobs.fishing.id;
    const p = (s: GameState) => findChance(s, data, job, 'rare');
    expect(p(withPoints({ eye: 20 })) / p(fresh())).toBeCloseTo(1.2);
    const all = withPoints({ eye: 50 });
    const later = { ...all, today: { ...all.today, jobs: { [job]: 1 } } };
    expect(p(all) / p(later)).toBeCloseTo(2);
  });

  it('사람 보는 눈: 좌판 손님의 얼굴로 낼 마음을 짐작한다', () => {
    const visit = { wtp: 100 };
    expect([80, 100, 120].map((n) => customerFace(visit, n))).toEqual(['glad', 'fine', 'pricey']);
    const plan = (s: GameState) => {
      const stall = data.jobs.haggle.stalls[0]!;
      const r = reduce(
        s,
        { type: 'job/start', jobId: data.jobs.haggle.id, zoneId: stall.id },
        data,
      );
      return hagglePlanFor(r.state, data)!;
    };
    const goods = (s: GameState): GameState => ({
      ...s,
      inventory: [{ itemId: 'fish.rockfish', qty: 3, age: 0, quality: 0 }],
      player: { ...s.player, gradeId: data.grades[1]!.id },
    });
    expect(plan(goods(withPoints({ eye: 24 }))).insight).toBe(false);
    expect(plan(goods(withPoints({ eye: 25 }))).insight).toBe(true);
  });

  it('알아서 찍기는 남은 점수만 쓴다', () => {
    const s = structuredClone(withPoints({ might: 3 }));
    s.self.xp = xpForLevel(data, 11);
    autoSpend(s, data);
    expect(s.self.points.might).toBe(3);
    expect(pointsLeft(s, data)).toBe(0);
  });
});
