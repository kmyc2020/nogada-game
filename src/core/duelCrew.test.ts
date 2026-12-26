/** 열 층 보스 곁의 졸개(M9-101 라): 규칙마다 하나씩 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { combatOf } from '../data/foes';
import { IDLE_INPUT, startDuel, stepDuel, threats, type DuelInput, type DuelPlan } from './duel';
import type { DuelEvent, DuelState } from './duel';
import { CREW, holdCrew, knockCrew, type CrewMob } from './duelCrew';

const DT = 1000 / 60;
const plan: DuelPlan = {
  config: combatOf(getGameData().combat),
  seed: 'crew',
  enemyId: 'foe.boar',
  weaponId: 'style.sword',
  gearId: 'gear.cheap',
  crew: true,
};
const run = (s: DuelState, ms: number, input: Partial<DuelInput> = {}, p = plan) => {
  const seen: DuelEvent[] = [];
  for (let t = 0; t < ms; t += DT) {
    stepDuel(p, s, DT, { ...IDLE_INPUT, ...input });
    seen.push(...s.events);
  }
  return seen;
};
/** 한 번 톡 친다 */
const tap = (s: DuelState) => [
  ...run(s, DT, { attackPressed: true, attackHeld: true }),
  ...run(s, 100),
];
const crewOf = (seen: DuelEvent[], what: string) =>
  seen.filter((e) => e.type === 'crew' && e.what === what);
/** 졸개를 부른 뒤, 보스는 오래 숨을 고르고 나는 안 다친다 */
function called(): DuelState {
  const s = startDuel(plan);
  s.foe.hp = s.foe.maxHp / 2;
  Object.assign(s.foe, { phase: 'gap', until: 1e9, x: 180, y: 140 });
  Object.assign(s.me, { x: 180, y: 380, safeUntil: 1e9 });
  run(s, CREW.call + 100);
  return s;
}
const only = (s: DuelState, x: number, y: number): CrewMob => {
  const m = s.crew!.mobs[0]!;
  Object.assign(m, { x, y, mode: 'come' });
  s.crew!.mobs = [m];
  s.crew!.left = 0;
  s.crew!.tossAt = s.crew!.biteAt = 1e9;
  return m;
};

describe('열 층 보스 곁의 졸개', () => {
  it('절반이 남아야 열둘이 쏟아지고, 줄면 이어서 떨어져 모두 스물이다', () => {
    const s = startDuel(plan);
    Object.assign(s.foe, { phase: 'gap', until: 1e9 });
    run(s, 500);
    expect(s.crew!.made).toBe(0);
    s.foe.hp = s.foe.maxHp / 2;
    const left = s.foe.until - s.t;
    expect(crewOf(run(s, 1000), 'call')).toHaveLength(1);
    expect(s.crew!.mobs).toHaveLength(CREW.first);
    // 부르는 동안 보스의 시계는 멎는다
    expect(s.foe.until - s.t).toBeCloseTo(left, -2);
    run(s, 1000);
    s.crew!.mobs = [];
    run(s, 50);
    s.crew!.mobs = [];
    run(s, 50);
    expect([s.crew!.made, s.crew!.left]).toEqual([CREW.all, 0]);
  });
  it('안 켜면 아무도 안 온다', () => {
    const p = { ...plan, crew: false };
    const s = startDuel(p);
    s.foe.hp = s.foe.maxHp / 3;
    run(s, 3000, {}, p);
    expect(s.crew).toBeNull();
  });
  it('가볍게 쳐도 보스에게 휘어 날아가고, 셋을 맞히면 보스가 주저앉는다', () => {
    const s = called();
    const { hp } = s.foe;
    Object.assign(s.me, { x: 180, y: 260 });
    for (let i = 0; i < CREW.stun.hits; i++) {
      expect(s.foe.phase).toBe('gap');
      only(s, 205, 235);
      s.crew!.mobs[0]!.mode = 'come';
      s.foe.x = 200;
      const seen = tap(s);
      seen.push(...run(s, 700));
      expect(crewOf(seen, 'hit')).toHaveLength(1);
      s.crew!.mobs.push({ ...called().crew!.mobs[0]! });
    }
    expect(s.foe.hp).toBeLessThan(hp);
    expect(s.foe.phase).toBe('stunned');
  });
  it('집어 던지는 동안 보스는 다른 것을 안 하고, 떨어질 자리가 처음부터 보인다', () => {
    const s = called();
    only(s, 200, 170);
    s.crew!.tossAt = 0;
    s.me.safeUntil = 0;
    const seen = run(s, 100);
    expect(crewOf(seen, 'lift')).toHaveLength(1);
    expect(threats(plan, s)).toContainEqual(
      expect.objectContaining({ kind: 'circle', r: CREW.toss.r, x: s.me.x, y: s.me.y }),
    );
    s.foe.until = s.t + 50;
    const later = run(s, CREW.toss.lift + CREW.toss.air - 150);
    expect(s.foe.phase).toBe('gap');
    expect([...later, ...run(s, 100)].some((e) => e.type === 'hurt')).toBe(true);
  });
  it('날아오는 졸개를 치면 보스에게 되돌아가 세게 맞힌다', () => {
    const s = called();
    only(s, 200, 170);
    s.crew!.tossAt = 0;
    run(s, CREW.toss.lift + CREW.toss.air - 120);
    const { hp } = s.foe;
    const seen = tap(s);
    seen.push(...run(s, 900));
    expect(crewOf(seen, 'back')).toHaveLength(1);
    expect(hp - s.foe.hp).toBeGreaterThan(plan.config.weapons[0]!.light.damage * 1.5);
  });
  it('보스가 큰 공격을 하는 동안에는 물지 않는다', () => {
    const bites = (phase: 'gap' | 'windup') => {
      const s = called();
      const m = only(s, 200, 400);
      s.crew!.biteAt = 0;
      Object.assign(s.foe, { phase, until: 1e9 });
      let told = false;
      for (let t = 0; t < 1500; t += DT) {
        stepDuel(plan, s, DT, IDLE_INPUT);
        told ||= m.mode === 'tell';
      }
      return told;
    };
    expect([bites('gap'), bites('windup')]).toEqual([true, false]);
  });
  it('달 토끼가 시간을 멈추면 던진 졸개도 멎는다', () => {
    const s = called();
    const m = only(s, 200, 170);
    s.crew!.tossAt = 0;
    run(s, CREW.toss.lift + 60);
    expect(m.mode).toBe('thrown');
    const left = m.until - s.t;
    s.hold = { i: 0, from: s.t, until: 1e9, marks: [], taken: [], dealt: 0 } as never;
    holdCrew(s, 5000);
    s.t += 5000;
    expect(m.until - s.t).toBeCloseTo(left);
  });
  it('가짜 사이에 숨은 보스 쪽으로는 휘지 않는다', () => {
    const s = called();
    Object.assign(s.me, { x: 180, y: 300 });
    s.foe.twins = [{ x: 60, y: 140 }] as never;
    const m = only(s, 205, 275);
    knockCrew(s, 0, () => () => true);
    expect(m.mode).toBe('fly');
    expect(m.dir).toBeCloseTo(-Math.PI / 4);
  });
  it('던진 돌은 졸개를 날리고도 보스에게 닿는다', () => {
    const s = called();
    s.crew!.left = 0;
    only(s, 180, 300);
    const seen = run(s, DT, { throw: true });
    seen.push(...run(s, 900));
    expect(crewOf(seen, 'fly')).toHaveLength(1);
    expect(seen.filter((e) => e.type === 'hit').length).toBeGreaterThanOrEqual(2);
  });
});
