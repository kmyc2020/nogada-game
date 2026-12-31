/** 바뀐 몸으로 보스와 싸우기(M9-107) */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { combatOf } from '../data/foes';
import type { BodyId } from './body';
import {
  ARENA,
  duelWeapon,
  IDLE_INPUT,
  startDuel,
  stepDuel,
  type DuelEvent,
  type DuelInput,
  type DuelPlan,
  type DuelState,
} from './duel';

const config = combatOf(getGameData().combat);
const STEP = 1000 / 60;
const planOf = (body?: BodyId): DuelPlan => ({
  config,
  seed: 't',
  enemyId: 'foe.boar',
  weaponId: 'style.sword',
  gearId: '',
  kit: { hp: 100, maxHp: 100, attackMul: 1, bombs: 0, foods: [], ...(body && { body }) },
});
/** 멧돼지는 가만히 서 있고, 나는 아래에 */
const meet = (p: DuelPlan, gap = 120): DuelState => {
  const s = startDuel(p);
  Object.assign(s.foe, {
    x: 180,
    y: 200,
    phase: 'windup',
    from: 0,
    until: 1e9,
    hp: 9999,
    maxHp: 9999,
  });
  Object.assign(s.me, { x: 180, y: 200 + gap });
  return s;
};
const run = (p: DuelPlan, s: DuelState, ms: number, input: Partial<DuelInput> = {}) => {
  const events: DuelEvent[] = [];
  for (let t = 0; t < ms; t += STEP) {
    stepDuel(p, s, STEP, { ...IDLE_INPUT, ...input });
    events.push(...s.events);
  }
  return events;
};
const roll = (p: DuelPlan, s: DuelState, moveX: number, moveY: number) =>
  run(p, s, STEP / 2, { dash: true, moveX, moveY });
const bodies = (events: DuelEvent[]) =>
  events.flatMap((e) => (e.type === 'body' ? [e.e.type] : []));

describe('보스 앞에서 구르기가 몸대로 바뀐다', () => {
  it('찰떡: 공이 되어 벽에 튕기며 멧돼지를 치고, 그동안은 안 맞는다', () => {
    const p = planOf('dough');
    const s = meet(p);
    const events = [...roll(p, s, 0, -1), ...run(p, s, 1500)];
    expect(bodies(events).filter((x) => x === 'bounce').length).toBeGreaterThan(0);
    expect(events.filter((e) => e.type === 'hit').length).toBeGreaterThan(1);
    expect(s.me.dash).toBeNull();
    expect(s.me.y).toBeLessThanOrEqual(ARENA.bottom);
  });

  it('뻥튀기: 다시 누르면 그 자리에 엉덩방아를 찧는다', () => {
    const p = planOf('puff');
    const s = meet(p, 60);
    const up = [...roll(p, s, 0, -1), ...run(p, s, 400, { moveY: -1 })];
    expect(up.some((e) => e.type === 'hit')).toBe(false);
    const down = run(p, s, STEP / 2, { dash: true });
    expect(bodies(down)).toContain('slam');
    const hit = down.find((e) => e.type === 'hit');
    expect(hit).toMatchObject({ amount: duelWeapon(p).light.damage * 2 });
    // 눌러 내려앉은 누름이 곧바로 또 뜨게 하지는 않는다
    expect(bodies(run(p, s, 300))).not.toContain('roll');
  });

  it('방귀는 두 배 멀리, 얼음은 길을 얼리고 밟은 보스가 자빠진다', () => {
    const far = (body?: BodyId) => {
      const p = planOf(body);
      const s = meet(p, 250);
      const x = (s.me.x = ARENA.left + 20);
      roll(p, s, 1, 0);
      run(p, s, 600);
      return s.me.x - x;
    };
    expect(far('toot')).toBeGreaterThan(far() * 2);
    const p = planOf('ice');
    const s = meet(p, 90);
    const events = [...roll(p, s, 0, -1), ...run(p, s, 700)];
    expect(s.body!.trails.length).toBeGreaterThan(3);
    expect(bodies(events).filter((x) => x === 'slip')).toHaveLength(1);
    expect(s.foe.phase).toBe('stunned');
  });

  it('불: 가볍게 세 번째마다 입에서 불이 나와 보스가 탄다', () => {
    const p = planOf('fire');
    const s = meet(p, 50);
    const blows = [];
    for (let i = 0; i < 3; i++)
      blows.push(...run(p, s, STEP / 2, { attackPressed: true }), ...run(p, s, 600));
    expect(bodies(blows).filter((x) => x === 'breath')).toHaveLength(1);
    expect(run(p, s, 1500).some((e) => e.type === 'hit' && e.burn)).toBe(true);
  });

  it('꿀: 나를 때린 보스가 들러붙어 멈칫하고, 잇달아서는 안 붙는다 / 찰떡은 안 밀린다', () => {
    const bitten = (body?: BodyId) => {
      const p = planOf(body);
      const s = meet(p, 60);
      Object.assign(s.foe, {
        queue: ['move.charge'],
        phase: 'windup',
        from: 0,
        until: 100,
        vx: 0,
        vy: 1,
      });
      const events = run(p, s, 700);
      expect(events.some((e) => e.type === 'hurt')).toBe(true);
      return { s, events };
    };
    expect(bodies(bitten('honey').events)).toContain('stick');
    expect(bodies(bitten('dough').events)).toContain('stretch');
    expect(bodies(bitten().events)).toEqual([]);
  });

  it('쉬는 것은 멎은 때부터 세고, 여느 몸의 싸움은 그대로다', () => {
    const p = planOf('dough');
    const s = meet(p);
    roll(p, s, 0, 1);
    while (s.me.dash) run(p, s, STEP / 2);
    expect(s.me.dashReadyAt - s.t).toBeGreaterThan(300);
    expect(startDuel(planOf()).body).toBeUndefined();
  });
});
