/** 끝없는 굴의 힘 마흔 가지와 짝 힘 (M9-03) */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { combatOf } from '../data/foes';
import { boonOffer, boonTalents, pairsWith } from './abyss';
import { DEN_STATS, type DenStat } from './denStats';
import {
  IDLE_INPUT,
  NO_TALENTS,
  startDuel,
  stepDuel,
  type DuelInput,
  type DuelPlan,
  type DuelState,
  type DuelTalents,
} from './duel';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const { boons } = data.abyss;
const config = combatOf(data.combat);
const STEP = 1000 / 60;

const inside = (list: string[]): GameState => {
  const s = structuredClone(createInitialState(data, { seed: 'den', now: 0 }));
  const abyss = { floor: 3, day: 1, boons: list, picks: 0, beaten: [], trial: null };
  s.fields.out = { at: data.abyss.at, abyss } as unknown as GameState['fields']['out'];
  return s;
};
const planWith = (
  den: Partial<Record<DenStat, number>> | null,
  more: Partial<DuelTalents> = {},
  kit: Partial<DuelPlan['kit']> = {},
): DuelPlan => ({
  config,
  seed: 't',
  enemyId: 'foe.boar',
  weaponId: 'style.sword',
  gearId: '',
  foe: { hp: 100, damage: 1 },
  kit: {
    hp: 1000,
    maxHp: 1000,
    attackMul: 10,
    foods: [],
    bombs: 0,
    talents: {
      ...NO_TALENTS,
      ...more,
      ...(den && {
        den: {
          ...(Object.fromEntries(DEN_STATS.map((k) => [k, 0])) as Record<DenStat, number>),
          ...den,
        },
      }),
    },
    ...kit,
  },
});
const near = (p: DuelPlan, gap = 45): DuelState => {
  const s = startDuel(p);
  s.foe.phase = 'recover';
  s.foe.until = 1e9;
  s.me.x = s.foe.x;
  s.me.y = s.foe.y + gap;
  return s;
};
const run = (p: DuelPlan, s: DuelState, ms: number, input: Partial<DuelInput> = {}) => {
  const events = [];
  for (let t = 0; t < ms; t += STEP) {
    stepDuel(p, s, STEP, { ...IDLE_INPUT, ...input });
    events.push(...s.events);
  }
  return events;
};
/** 한 번 쳐서(모아치기면 모았다 떼서) 깎은 체력 */
function hit(p: DuelPlan, s: DuelState, heavy = false): number {
  const before = s.foe.hp;
  if (heavy) run(p, s, 1500, { attackHeld: true });
  else run(p, s, STEP, { attackPressed: true });
  run(p, s, 500);
  return before - s.foe.hp;
}
const dealt = (
  den: Partial<Record<DenStat, number>>,
  heavy = false,
  set?: (s: DuelState) => void,
) => {
  const p = planWith(den);
  const s = near(p);
  // 첫 한 대가 아니게
  s.foe.hp -= 1;
  set?.(s);
  return hit(p, s, heavy);
};

describe('힘 마흔 가지', () => {
  it('마흔 가지이고, 짝 힘은 두 짝을 다 지녀야 맨 앞에 나온다', () => {
    expect(boons).toHaveLength(40);
    for (const b of boons.filter((x) => x.pair)) {
      const [one, two] = b.pair!;
      expect(boonOffer(inside([one]), data).some((x) => x.pair)).toBe(false);
      expect(boonOffer(inside([one, two]), data)[0]!.id).toBe(b.id);
      expect(boonOffer(inside([one, two, b.id]), data).some((x) => x.id === b.id)).toBe(false);
      const partner = boons.find((x) => x.id === two)!;
      const run = inside([one]).fields.out!.abyss!;
      expect(pairsWith(data, run, partner).map((x) => x.id)).toContain(b.id);
    }
  });

  it('어느 힘이든 싸움이나 굴에 쓰이는 값으로 이어진다', () => {
    const base = boonTalents(inside([]), data, NO_TALENTS);
    // 싸움 재주 밖에서 쓰는 것(체력·전리품·동료 …)
    const outside = ['attack', 'hp', 'guard', 'spring', 'pal', 'food', 'loot'];
    for (const b of boons) {
      if (outside.includes(b.stat)) continue;
      const list = b.stat === 'range' ? ['boon.echo', b.id] : [b.id];
      const from = b.stat === 'range' ? boonTalents(inside(['boon.echo']), data, NO_TALENTS) : base;
      expect(boonTalents(inside(list), data, NO_TALENTS), b.name).not.toEqual(from);
    }
  });

  it('때에 맞을 때만 더 아프다', () => {
    const plain = dealt({});
    expect(dealt({ light: 0.5 }) / plain).toBeCloseTo(1.5, 1);
    expect(dealt({ heavy: 0.5 })).toBe(plain);
    expect(dealt({ heavy: 0.5 }, true) / dealt({}, true)).toBeCloseTo(1.5, 1);
    expect(dealt({ opener: 2 })).toBe(plain);
    expect(dealt({ opener: 2 }, false, (s) => (s.foe.hp = s.foe.maxHp)) / plain).toBeCloseTo(3, 1);
    expect(dealt({ finish: 0.5 })).toBe(plain);
    expect(dealt({ finish: 0.5 }, false, (s) => (s.foe.hp *= 0.2)) / plain).toBeCloseTo(1.5, 1);
    expect(dealt({ fury: 0.5 })).toBe(plain);
    expect(dealt({ fury: 0.5 }, false, (s) => (s.me.hp = 300)) / plain).toBeCloseTo(1.5, 1);
    expect(dealt({ calm: 0.5 }) / plain).toBeCloseTo(1.5, 1);
    expect(dealt({ calm: 0.5 }, false, (s) => (s.hitsTaken = 1))).toBe(plain);
  });

  it('짝 힘: 터지는 불꽃과 달그림자 베기', () => {
    expect(dealt({ burst: 0.5 }, true) / dealt({}, true)).toBeCloseTo(1.5, 1);
    const twice = (twin: number) => {
      const p = planWith({ twin }, { fang: 0.5 });
      const s = near(p);
      s.me.fangUntil = 1e9;
      return hit(p, s);
    };
    expect(twice(1) / twice(0)).toBeCloseTo(2, 1);
  });

  it('짝 힘: 돌벼락은 셋을 던지고, 솟는 샘은 가만히 있어도 찬다', () => {
    const p = planWith({ volley: 2, well: 0.01 });
    const s = near(p, 200);
    s.me.hp = 500;
    stepDuel(p, s, STEP, { ...IDLE_INPUT, throw: true });
    expect(s.rocks).toHaveLength(3);
    s.rocks = [];
    run(p, s, 6100);
    expect(s.me.hp).toBe(520);
  });

  it('짝 힘: 거북 장수는 한 대에 잃는 몫을 막고, 안개 되받기는 되갚고 구르기를 채운다', () => {
    const smash = (den: Partial<Record<DenStat, number>>, ward = 0) => {
      const p = { ...planWith(den, { ward }), foe: { hp: 100, damage: 100 } };
      const s = near(p, 70);
      s.foe.phase = 'gap';
      s.foe.until = 0;
      s.me.dashSlots = [1e9];
      s.me.dashReadyAt = 1e9;
      for (let i = 0; i < 1200 && s.hitsTaken + s.me.warded === 0; i++)
        stepDuel(p, s, STEP, IDLE_INPUT);
      return s;
    };
    expect(smash({}).me.hp).toBe(0);
    expect(smash({ turtle: 0.35 }).me.hp).toBe(650);
    const misty = smash({ mist: 1 }, 1);
    expect(misty.me.hp).toBe(1000);
    expect(misty.me.dashReadyAt).toBe(0);
    expect(misty.events.some((e) => e.type === 'blast')).toBe(true);
  });

  it('굴 밖의 싸움은 그대로다', () => {
    const go = (p: DuelPlan) => hit(p, near(p));
    expect(go(planWith(null))).toBe(go(planWith({})));
  });
});
