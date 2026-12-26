import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { combatOf } from '../data/foes';
import {
  duelWeapon,
  foeIsOpen,
  IDLE_INPUT,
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

  it('⑭ 넋이 없으면 모아치기가 그대로 나간다', () => {
    const p = planOf();
    const s = meet(p, 'move.snort', 'recover', 3000);
    const events = letGo(p, s, 700);
    expect(s.soul).toBeUndefined();
    expect(events).toContainEqual({ type: 'swing', heavy: true });
  });
});
