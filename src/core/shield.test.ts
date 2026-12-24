/** M9-20b: 방패와 되받아치기 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { combatOf } from '../data/foes';
import {
  IDLE_INPUT,
  NO_TALENTS,
  startDuel,
  stepDuel,
  type DuelEvent,
  type DuelInput,
  type DuelPlan,
  type DuelState,
} from './duel';
import { fighterOf, shieldOf } from './fighter';
import { reduce } from './reducer';
import { createInitialState } from './state';

const data = getGameData();
const config = combatOf(data.combat);
const { guard } = config.player;
const STEP = 1000 / 60;
const plan = (name: string | null): DuelPlan => ({
  config,
  seed: 'shield',
  enemyId: 'foe.boar',
  weaponId: 'style.sword',
  gearId: '',
  kit: {
    hp: 100,
    maxHp: 200,
    attackMul: 1,
    foods: [],
    bombs: 0,
    talents: {
      ...NO_TALENTS,
      shield: name ? shieldOf(data.toolById[`tool.shield.${name}`]!) : null,
    },
  },
});

/** 곁의 적이 후려치기까지 wait밀리초 남기고 막는다. null이면 막지 않는다 */
function fight(p: DuelPlan, wait: number | null, shot = false) {
  const s = startDuel(p);
  s.foe.x = s.me.x;
  s.foe.y = s.me.y - 60;
  s.foe.phase = 'recover';
  s.foe.until = 1e9;
  const events: DuelEvent[] = [];
  const go = (input: Partial<DuelInput> = {}) => {
    stepDuel(p, s, STEP, { ...IDLE_INPUT, ...input });
    events.push(...s.events);
  };
  if (wait !== null) go({ throw: true });
  for (let t = 0; t < (wait ?? 0); t += STEP) go();
  if (shot) s.foe.y = s.me.y - 200;
  s.shots.push({ x: s.me.x, y: s.me.y - 12, vx: 0, vy: 100, damage: 30, emoji: '🌰' });
  go();
  return { s, events, go, has: (type: DuelEvent['type']) => events.some((e) => e.type === type) };
}

describe('방패(M9-20b)', () => {
  it('맞기 직전에 막으면 다치지 않고, 곁의 상대가 하던 것을 멈추고 흔들린다', () => {
    const { s, has } = fight(plan('wood'), guard.parryMs * 0.5);
    expect(has('parry')).toBe(true);
    expect(s.me.hp).toBe(100);
    expect(s.foe.phase).toBe('stunned');
    expect(s.foe.hp).toBeLessThan(s.foe.maxHp);
    // 막기가 바로 다시 찬다
    expect(s.me.throwReadyAt).toBeLessThanOrEqual(s.t);
  });

  it('일찍 들면 덜 아프기만 하고, 내린 뒤에는 한동안 다시 못 든다', () => {
    const bare = fight(plan(null), null).s;
    const { s, has, go } = fight(plan('wood'), guard.parryMs + 120);
    expect(has('fend')).toBe(true);
    expect(200 - s.me.hp).toBeLessThan(200 - bare.me.hp);
    expect(s.me.hp).toBeLessThan(100);
    expect(s.foe.phase).toBe('recover');
    for (let t = 0; t < guard.ms; t += STEP) go();
    go({ throw: true });
    expect(s.me.guard).toBeNull();
  });

  it('방패가 있으면 돌을 던지지 않고, 없으면 막지 못한다', () => {
    const lift = (p: DuelPlan): DuelState => {
      const s = startDuel(p);
      stepDuel(p, s, STEP, { ...IDLE_INPUT, throw: true });
      return s;
    };
    const [held, bare] = [lift(plan('wood')), lift(plan(null))];
    expect([held.rocks.length, !!held.me.guard]).toEqual([0, true]);
    expect([bare.rocks.length, !!bare.me.guard]).toEqual([1, false]);
  });

  it('방패마다 다르다: 가시는 그냥 막아도 아프게, 거울은 되쏘고, 거북은 숨이 차고, 징은 오래 울린다', () => {
    const late = guard.parryMs + 120;
    const thorn = fight(plan('thorn'), late).s;
    expect(thorn.foe.hp).toBeLessThan(thorn.foe.maxHp);
    const back = (name: string) => fight(plan(name), 100, true).s.rocks[0]!.damage;
    expect(back('mirror')).toBeGreaterThan(back('wood') * 2);
    expect(fight(plan('shell'), 100).s.me.hp).toBeGreaterThan(100);
    const stun = (name: string) => {
      const { s } = fight(plan(name), 100);
      return s.foe.until - s.t;
    };
    expect(stun('gong')).toBeGreaterThan(stun('wood'));
  });

  it('활을 들면 방패를 쓰지 못하고, 벗어 두면 다시 돌을 던진다', () => {
    const s = createInitialState(data, { seed: 's', now: 0 });
    const wear = ['tool.weapon.sword1', 'tool.shield.wood'];
    s.tools.owned.push(...wear, 'tool.weapon.bow1');
    for (const id of wear) s.tools.equipped[data.toolById[id]!.slot] = id;
    expect(fighterOf(s, data)!.talents.shield?.cut).toBe(0.6);
    const bow = reduce(s, { type: 'tool/equip', toolId: 'tool.weapon.bow1' }, data).state;
    expect(fighterOf(bow, data)!.talents.shield).toBeNull();
    const off = reduce(s, { type: 'tool/unequip', slotId: 'slot.shield' }, data).state;
    expect(fighterOf(off, data)!.talents.shield).toBeNull();
    // 무기는 벗어 둘 수 없다
    const no = reduce(s, { type: 'tool/unequip', slotId: 'slot.weapon' }, data);
    expect(no.events[0]).toMatchObject({ type: 'action/rejected' });
  });
});
