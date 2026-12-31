import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { combatOf } from '../data/foes';
import {
  duelWeapon,
  foeIsOpen,
  IDLE_INPUT,
  NO_TALENTS,
  startDuel,
  stepDuel,
  type DuelEvent,
  type DuelInput,
  type DuelPlan,
  type DuelState,
} from './duel';
import { CLASH } from './duelSoul';
import type { SoulKit } from './duelSoul';

const config = combatOf(getGameData().combat);
const STEP = 1000 / 60;
const planOf = (soul?: SoulKit): DuelPlan => ({
  config,
  seed: 't',
  enemyId: 'foe.boar',
  weaponId: `style.${soul?.hand ?? 'sword'}`,
  gearId: '',
  kit: { hp: 100, maxHp: 100, attackMul: 1, bombs: 0, foods: [], ...(soul && { soul }) },
});
const run = (p: DuelPlan, s: DuelState, ms: number, input: Partial<DuelInput> = {}) => {
  const events: DuelEvent[] = [];
  for (let t = 0; t < ms; t += STEP) {
    stepDuel(p, s, STEP, { ...IDLE_INPUT, ...input });
    events.push(...s.events);
  }
  return events;
};
/** 위에서 멧돼지가 이 행동을 하는 참, 나는 아래에 */
const meet = (p: DuelPlan, move: string, phase: DuelState['foe']['phase'], ms: number) => {
  const s = startDuel(p);
  Object.assign(s.foe, { x: 180, y: 140, queue: [move], phase, from: 0, until: ms, vx: 0, vy: 1 });
  Object.assign(s.me, { x: 180, y: 400 });
  return s;
};
const TUSK: SoulKit = { id: 'tusk', hand: 'sword' };
/** 다 모아 뗀다. 누른 채 ms가 흐른다 */
const letGo = (p: DuelPlan, s: DuelState, ms: number) => [
  ...run(p, s, ms, { attackHeld: true }),
  ...run(p, s, STEP / 2),
];
const soulsOf = (events: DuelEvent[]) =>
  events.flatMap((e) => (e.type === 'soul' ? [e.e.type] : []));

describe('보스 싸움에서 넋의 짓 (M9-104 §4)', () => {
  it('⑬ 둘 다 들이받다 만나면 멧돼지가 2.5초 뒤집히고 나는 물러설 뿐이다', () => {
    const p = planOf(TUSK);
    const s = meet(p, 'move.charge', 'windup', 700);
    const events = [...letGo(p, s, 650), ...run(p, s, 500)];
    expect(soulsOf(events)).toContain('clash');
    expect(s.me.hp).toBe(100);
    expect(s.foe.phase).toBe('stunned');
    expect(s.foe.until - s.foe.from).toBe(CLASH.ms);
    expect(foeIsOpen(p, s)).toBe(true);
    // 뒤집힌 동안은 두 배로 아프다
    const hit = events.find((e) => e.type === 'hit' && e.open);
    expect(hit).toMatchObject({ amount: duelWeapon(p).heavy.damage * CLASH.open });
  });

  it('조금 일찍 떼도, 막 달려 나온 참에 떼도 부딪힌다', () => {
    for (const wind of [560, 640, 760, 860]) {
      const p = planOf(TUSK);
      const s = meet(p, 'move.charge', 'windup', 850);
      const events = [...letGo(p, s, wind), ...run(p, s, 900)];
      expect([wind, soulsOf(events).includes('clash'), s.me.hp]).toEqual([wind, true, 100]);
    }
  });

  it('달리지 않는 멧돼지는 들이받아도 뒤집히지 않는다', () => {
    const p = planOf(TUSK);
    const s = meet(p, 'move.snort', 'recover', 3000);
    const events = [...letGo(p, s, 500), ...run(p, s, 1100)];
    expect(soulsOf(events)).toContain('big');
    expect(soulsOf(events)).not.toContain('clash');
    expect(s.soul!.deed).toBeNull();
  });

  it('달려오다 물길을 밟으면 미끄러진다', () => {
    const p = planOf({ id: 'scale', hand: 'club' });
    const s = meet(p, 'move.charge', 'windup', 760);
    letGo(p, s, 740);
    run(p, s, 260);
    expect(s.foe.phase).toBe('stunned');
    expect(s.me.hp).toBe(100);
  });

  it('혀는 멀리서도 붙어 날아가 때린다', () => {
    const p = planOf({ id: 'tongue', hand: 'spear' });
    const s = meet(p, 'move.snort', 'recover', 4000);
    s.me.y = 330;
    const events = [...letGo(p, s, 750), ...run(p, s, 600)];
    expect(soulsOf(events)).toEqual(expect.arrayContaining(['zip', 'big']));
    expect(s.foe.hp).toBeLessThan(s.foe.maxHp);
    expect(Math.hypot(s.me.x - s.foe.x, s.me.y - s.foe.y)).toBeLessThan(80);
  });

  describe('무기에 걸린 힘이 넋의 짓에도 듣는다 (M9-105)', () => {
    const ram = (
      tune: (p: DuelPlan) => void,
      phase: DuelState['foe']['phase'] = 'recover',
      soul: SoulKit = TUSK,
    ) => {
      const p = planOf(soul);
      p.config = structuredClone(config);
      p.kit!.talents = { ...NO_TALENTS };
      tune(p);
      const s = meet(p, 'move.snort', phase, 4000);
      s.me.y = 300;
      return { p, s, events: [...letGo(p, s, 760), ...run(p, s, 700)] };
    };
    const hits = (events: DuelEvent[]) => events.filter((e) => e.type === 'hit');

    it('맞는 순간 메아리·불길이 한 번만 따라 나온다', () => {
      const plain = ram(() => {});
      const { p, s, events } = ram((p) => {
        p.kit!.talents!.heavyEcho = 0.5;
        p.kit!.talents!.flame = 0.2;
      });
      expect(hits(plain.events)).toHaveLength(1);
      expect(events.filter((e) => e.type === 'hit' && e.heavy)).toHaveLength(2);
      expect(s.me.flames).toHaveLength(1);
      expect(duelWeapon(p).heavy.damage).toBeGreaterThan(0);
    });

    it('준비하던 것을 멈추고, 불이 붙고, 땅이 울린다', () => {
      const stop = ram((p) => (p.kit!.talents!.heavyStop = 600), 'windup');
      expect(stop.events.some((e) => e.type === 'interrupt')).toBe(true);
      const burn = ram((p) => (p.config.burn = 0.5));
      expect(burn.s.foe.burn?.left).toBeGreaterThan(0);
      const quake = ram((p) => (p.config.path = { kind: 'quake', power: 0.4 }));
      expect(quake.events.some((e) => e.type === 'quake')).toBe(true);
    });

    it('헛치면 아무것도 따라 나오지 않는다', () => {
      const p = planOf(TUSK);
      p.kit!.talents = { ...NO_TALENTS, heavyEcho: 0.5, flame: 0.2 };
      const s = meet(p, 'move.snort', 'recover', 4000);
      s.me.y = 300;
      run(p, s, 760, { attackHeld: true });
      const events = [...run(p, s, STEP / 2, { aim: 0 }), ...run(p, s, 700)];
      expect(hits(events)).toHaveLength(0);
      expect(s.me.flames).toHaveLength(0);
    });

    it('지나간 자리의 불씨가 꺼진다', () => {
      const p = planOf(TUSK);
      const s = meet(p, 'move.snort', 'recover', 4000);
      s.me.y = 330;
      s.hazards.push({
        kind: 'coal',
        id: 1,
        born: 0,
        x: 180,
        y: 250,
        vx: 0,
        vy: 0,
        until: 1e9,
        r: 11,
        speed: 0,
        heal: 0,
        damage: 1,
        emoji: '🔥',
      });
      const events = [...letGo(p, s, 760), ...run(p, s, 500)];
      expect(events.some((e) => e.type === 'snuff')).toBe(true);
    });

    it('두드린 길이만큼 멀리 간다', () => {
      const far = (kit: SoulKit) => {
        const p = planOf(kit);
        const s = meet(p, 'move.snort', 'recover', 4000);
        letGo(p, s, 760);
        return s.soul!.deed!.far;
      };
      expect(far({ ...TUSK, far: 1.2 })).toBeCloseTo(far(TUSK) * 1.2);
    });
  });

  it('⑭ 넋이 없으면 모아치기가 그대로 나간다', () => {
    const p = planOf();
    const s = meet(p, 'move.snort', 'recover', 3000);
    const events = letGo(p, s, 700);
    expect(s.soul).toBeUndefined();
    expect(events).toContainEqual({ type: 'swing', heavy: true });
  });
});
