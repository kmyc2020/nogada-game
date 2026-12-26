/** 새 무기 활: 멀리서 당긴 만큼 세지고, 바짝 붙으면 약하다 (M9-03) */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { combatOf } from '../data/foes';
import { DUEL_SKILLS, runDuel } from '../../sim/duelBot';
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

const data = getGameData();
const config = combatOf(data.combat);
const { bow } = config.weapons.find((w) => w.id === 'style.bow')!;
const STEP = 1000 / 60;

const planOf = (talents: Partial<DuelTalents> = {}, enemyId = 'foe.boar'): DuelPlan => ({
  config,
  seed: 't',
  enemyId,
  weaponId: 'style.bow',
  gearId: '',
  foe: { hp: 1000, damage: 1 },
  kit: {
    hp: 100,
    maxHp: 100,
    attackMul: 10,
    foods: [],
    bombs: 0,
    talents: { ...NO_TALENTS, ...talents },
  },
});
/** 적을 세워 두고 몸 가장자리에서 gap만큼 떨어져 선다 */
function apart(p: DuelPlan, gap: number, move?: string): DuelState {
  const s = startDuel(p);
  if (move) s.foe.queue = [move];
  s.foe.phase = move ? 'act' : 'recover';
  s.foe.from = s.t;
  s.foe.until = 1e9;
  const r = config.enemies.find((e) => e.id === p.enemyId)!.radius;
  Object.assign(s.foe, { x: 180, y: 160 });
  Object.assign(s.me, { x: 180, y: 160 + r + config.player.radius + gap });
  return s;
}
const run = (p: DuelPlan, s: DuelState, ms: number, input: Partial<DuelInput> = {}) => {
  const events = [];
  for (let t = 0; t < ms; t += STEP) {
    stepDuel(p, s, STEP, { ...IDLE_INPUT, ...input });
    events.push(...s.events);
  }
  return events;
};
/** ms 동안 당겼다 놓아 들어간 피해들 */
const shoot = (p: DuelPlan, s: DuelState, ms: number) => [
  ...run(p, s, ms, { attackHeld: true }),
  ...run(p, s, 900),
];
const amounts = (events: ReturnType<typeof run>) =>
  events.flatMap((e) => (e.type === 'hit' ? [e.amount] : []));
const { chargeMs } = config.player;

describe('활', () => {
  it('화살이 날아가는 동안에는 안 맞고, 닿으면 맞는다', () => {
    const p = planOf();
    const s = apart(p, 150);
    stepDuel(p, s, STEP, { ...IDLE_INPUT, attackPressed: true });
    expect(amounts(run(p, s, 150))).toEqual([]);
    expect(s.rocks).toHaveLength(1);
    expect(amounts(run(p, s, 500))).toHaveLength(1);
    expect(s.rocks).toHaveLength(0);
  });

  it('오래 당길수록 세고, 살짝 당기면 나가지 않는다', () => {
    const p = planOf();
    const by = [0.2, 0.5, 0.8, 1.1].map((k) => amounts(shoot(p, apart(p, 150), chargeMs * k)));
    expect(by[0]).toEqual([]);
    expect(by[1]![0]).toBeGreaterThan(0);
    expect(by[2]![0]).toBeGreaterThan(by[1]![0]!);
    expect(by[3]![0]).toBeGreaterThan(by[2]![0]!);
  });

  it('바짝 붙은 적에게는 약하다', () => {
    const p = planOf();
    const [far] = amounts(shoot(p, apart(p, bow!.near + 10), chargeMs * 1.1));
    const [near] = amounts(shoot(p, apart(p, bow!.near - 20), chargeMs * 1.1));
    expect(near! / far!).toBeCloseTo(bow!.nearMul, 1);
  });

  it('웅크린 고슴도치를 쏘아도 가시에 찔리지 않는다', () => {
    const p = planOf({}, 'foe.hedgehog');
    const s = apart(p, 120, 'move.curl');
    const events = shoot(p, s, chargeMs * 1.1);
    expect(events.some((e) => e.type === 'blocked')).toBe(true);
    expect(s.me.hp).toBe(100);
  });

  it('물빛 용 활: 끝까지 당긴 화살만 되돌아와 한 번 더 맞힌다', () => {
    const p = planOf({ back: 0.2 });
    const [first, again, ...more] = amounts(shoot(p, apart(p, 150), chargeMs * 1.1));
    expect(again! / first!).toBeCloseTo(0.2, 1);
    expect(more).toEqual([]);
    expect(amounts(shoot(p, apart(p, 150), chargeMs * 0.6))).toHaveLength(1);
  });

  it('숯불·메아리 재주도 화살로 이어진다', () => {
    const p = planOf({ heavyEcho: 0.3, flame: 0.1 });
    const s = apart(p, 150);
    const { x, y } = s.foe;
    const [first] = amounts(shoot(p, s, chargeMs * 1.1));
    const plain = planOf({ heavyEcho: 0.3 });
    const [, echo] = amounts(shoot(plain, apart(plain, 150), chargeMs * 1.1));
    expect(echo! / first!).toBeCloseTo(0.3, 1);
    expect(s.me.flames[0]).toMatchObject({ x, y });
  });

  it('방망이보다 덜 맞고, 걸리는 시간은 비슷하다', () => {
    const foes = ['foe.fox', 'foe.boar', 'foe.thunder_eel', 'foe.mist_moth', 'foe.imugi'];
    const sum = (weaponId: string) => {
      let [ms, hits] = [0, 0];
      for (const enemyId of foes)
        // 여섯 판만 재면 비율이 0.05씩 흔들린다
        for (let i = 0; i < 12; i++) {
          const gearId = config.gears.at(-1)!.id;
          const r = runDuel(
            { config, seed: `b${i}`, enemyId, weaponId, gearId },
            DUEL_SKILLS.normal,
          );
          ms += r.ms;
          hits += r.hitsTaken;
        }
      return { ms, hits };
    };
    const [club, bow] = [sum('style.club'), sum('style.bow')];
    expect(bow.hits).toBeLessThan(club.hits);
    expect(bow.ms / club.ms).toBeGreaterThan(0.85);
    expect(bow.ms / club.ms).toBeLessThan(1.3);
  });

  it('대장간에서 단계마다 벼리고, 전설 활은 물빛 용을 이겨야 벼린다', () => {
    const bows = data.tools.filter((t) => t.style === 'style.bow');
    expect(bows.map((t) => t.tier)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(bows.at(-1)!.made!.door).toBe('door.water_dragon');
    expect(bows.at(-1)!.awake).toBeDefined();
  });
});

it('활을 들면 두 손이 묶여 같은 것에 맞아도 더 아프다', () => {
  const hurt = (weaponId: string) => {
    const p = { ...planOf(), weaponId };
    const s = apart(p, 0);
    s.hazards = [
      {
        kind: 'mark',
        id: 1,
        born: s.t,
        at: s.t + 10,
        follow: false,
        x: s.me.x,
        y: s.me.y,
        r: 40,
        stay: 0,
        damage: 20,
        emoji: '',
      },
    ];
    s.me.safeUntil = 0;
    run(p, s, 200);
    return 100 - s.me.hp;
  };
  expect(hurt('style.sword')).toBe(20);
  expect(hurt('style.bow')).toBe(20 * bow!.hurtMul);
});
