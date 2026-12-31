/** 세 번 진화하는 나의 첫째(M9-89 가): 거울이 빛나는 때, 새는 힘, 진화한 힘이 싸움까지 닿나 */
import { expect, it } from 'vitest';
import { getGameData } from '../data';
import { startDuel, stepDuel, IDLE_INPUT, type DuelPlan } from './duel';
import { canEvolve, evoKit, evoShown, leakOf, shadowLeft } from './evolve';
import { fighterOf } from './fighter';
import { xpForLevel } from './growth';
import { reduce } from './reducer';
import { createInitialState } from './state';
import { todos } from './todo';
import type { Action } from './actions';
import type { GameState } from './state';

const data = getGameData();
const at = (level: number): GameState => {
  const s = createInitialState(data, { seed: 'evo', now: 0 });
  s.self.xp = xpForLevel(data, level);
  s.tools.owned.push('tool.weapon.sword1');
  s.tools.equipped['slot.weapon'] = 'tool.weapon.sword1';
  return s;
};
const act = (s: GameState, action: Action) => reduce(s, action, data);
const TOP = data.level.evolve.level;

it('거울은 그 레벨에 빛나고, 지면 남은 체력을 기억하고, 이기면 한 번만 진화한다', () => {
  expect(canEvolve(at(TOP - 1), data)).toBe(false);
  expect(todos(at(TOP - 1), data).some((t) => t.kind === 'evolve')).toBe(false);
  const low = act(at(TOP - 1), { type: 'self/shadow', won: true, left: 0 });
  expect(low.state.stats['self.evo']).toBeUndefined();

  const s = at(TOP);
  expect(todos(s, data).some((t) => t.kind === 'evolve')).toBe(true);
  expect(shadowLeft(s)).toBeNull();
  const lost = act(s, { type: 'self/shadow', won: false, left: 40 }).state;
  // 다음에 더 못해도 가장 잘한 것이 남고, 시간도 돈도 그대로다
  const again = act(lost, { type: 'self/shadow', won: false, left: 90 }).state;
  expect(shadowLeft(again)).toBe(0.4);
  expect(again.clock).toEqual(s.clock);
  expect(again.player.money).toBe(s.player.money);
  const won = act(again, { type: 'self/shadow', won: true, left: 0 }).state;
  expect(canEvolve(won, data)).toBe(false);
  expect(evoShown(won)).toBe(true);
  expect(evoShown(act(won, { type: 'self/plain', on: true }).state)).toBe(false);
  expect(act(won, { type: 'self/shadow', won: true, left: 0 }).events[0]!.type).toBe(
    'action/rejected',
  );
});

it('진화에 가까울수록 자주 새고, 초승달은 칼에서만 나온다', () => {
  const every = data.level.evolve.leak.map(([level]) => leakOf(at(level), data));
  expect(every).toEqual([...every].sort((a, b) => b - a));
  expect(leakOf(at(data.level.evolve.leak[0]![0] - 1), data)).toBe(0);
  const near = at(TOP - 1);
  expect(evoKit(near, data, 'style.sword')).toMatchObject({ level: 0 });
  expect(evoKit(near, data, 'style.spear')).toBeNull();
  const done = at(TOP);
  done.stats['self.evo'] = 1;
  expect(fighterOf(done, data)!.evo).toEqual({ level: 1, moon: true });
  expect(evoKit(done, data, 'style.club')).toEqual({ level: 1, moon: false });
});

it('새는 힘은 정해진 번째 가볍게에만, 겨눈 데서 비껴 날아가 돌아오지 않는다', async () => {
  const { shadowDuel } = await import('../minigames/self/shadow');
  const { combatOf } = await import('../data/foes');
  const words = { name: '', moons: '', halo: '', behind: '', rage: '' };
  const p = shadowDuel(combatOf(data.combat), words, 'x', 1);
  const plan: DuelPlan = { ...p, kit: { ...p.kit!, evo: { level: 0, leak: 4 } } };
  const s = startDuel(plan);
  Object.assign(s.foe, { x: 180, y: 130, phase: 'gap', from: 0, until: 9e9 });
  const leaks: number[] = [];
  let backs = 0;
  for (let n = 1; n <= 8; n++)
    for (let t = 0; t < 1500; t += 16) {
      const press = t === 0 && { attackPressed: true, attackHeld: true };
      Object.assign(s.me, { x: 180, y: 480 });
      s.foe.until = s.t + 9e9;
      stepDuel(plan, s, 16, { ...IDLE_INPUT, ...press });
      for (const e of s.events) {
        if (e.type === 'moon') leaks.push(n);
        if (e.type === 'moonBack') backs++;
      }
    }
  expect(leaks).toEqual([4, 8]);
  expect(backs).toBe(0);
});
