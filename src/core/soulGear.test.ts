/** M9-105: 이긴 보스의 넋을 대장간에서 이겨 무기에 넣고, 공짜로 옮기고 뺀다 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import type { Action } from './actions';
import { fighterOf } from './fighter';
import { reduce } from './reducer';
import { soulGot } from './soulGear';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const SWORD = 'tool.weapon.sword1';
const SPEAR = 'tool.weapon.spear1';
const BOW = data.tools.find((t) => t.style === 'style.bow')!.id;

function start(doors: Record<string, number> = {}): GameState {
  const s = structuredClone(createInitialState(data, { seed: 'soul', now: 0 }));
  s.fields.doors = doors;
  s.tools.owned = [...new Set([...s.tools.owned, SWORD, SPEAR, BOW])];
  s.tools.equipped['slot.weapon'] = SWORD;
  return s;
}
const act = (s: GameState, a: Action) => reduce(s, a, data);
const why = (s: GameState, a: Action) => {
  const r = act(s, a);
  expect(r.state).toBe(s);
  return r.events.find((e) => e.type === 'action/rejected');
};
const kit = (s: GameState) => fighterOf(s, data)!.soul;

describe('넋 무기', () => {
  it('넋마다 진짜 보스의 문이 있고 짓이 저마다 다르다', () => {
    expect(data.gear.souls.map((x) => x.kit)).toEqual(['tusk', 'tongue', 'scale']);
    for (const x of data.gear.souls)
      expect(data.fields.fields.some((f) => f.doors.some((d) => d.id === x.door && !d.guard))).toBe(
        true,
      );
  });

  it('보스를 이기기 전에는 대장간에서 덤빌 수 없다', () => {
    const go = { type: 'gear/soul-won', toolId: SWORD, soulId: 'soul.tusk' } as const;
    expect(why(start(), go)).toMatchObject({ reason: 'boss-first' });
    // 길만 튼 문은 이긴 것이 아니다
    expect(why(start({ 'door.boar': 0 }), go)).toMatchObject({ reason: 'boss-first' });
  });

  it('보스만 이긴 저장은 넋이 있어도 모아치기가 그대로다', () => {
    const s = start({ 'door.boar': 3 });
    expect(soulGot(s, data.gear.souls[0]!)).toBe(true);
    expect(kit(s)).toBeNull();
    expect(why(s, { type: 'gear/soul', toolId: SWORD, soulId: 'soul.tusk' })).toMatchObject({
      reason: 'requirements-not-met',
    });
  });

  it('대장간에서 이기면 든 무기에 들고, 다른 무기로 공짜로 옮기고 뺀다', () => {
    const s = start({ 'door.boar': 3, 'door.toad': 4 });
    const won = act(s, { type: 'gear/soul-won', toolId: SWORD, soulId: 'soul.tusk' });
    expect(won.events).toContainEqual({
      type: 'gear/souled',
      toolId: SWORD,
      soulId: 'soul.tusk',
      won: true,
    });
    expect(kit(won.state)).toMatchObject({ id: 'tusk', hand: 'sword' });
    expect(
      why(won.state, { type: 'gear/soul-won', toolId: SWORD, soulId: 'soul.tusk' }),
    ).toBeTruthy();

    const moved = act(won.state, { type: 'gear/soul', toolId: SPEAR, soulId: 'soul.tusk' }).state;
    expect(moved.gear.soulOf).toEqual({ [SPEAR]: 'soul.tusk' });
    expect(kit(moved)).toBeNull();
    expect(moved.player.money).toBe(s.player.money);
    expect(moved.clock).toEqual(s.clock);

    const out = act(moved, { type: 'gear/soul', toolId: SPEAR, soulId: null }).state;
    expect(out.gear.soulOf).toEqual({});
    expect(out.gear.souls).toEqual({ 'soul.tusk': s.clock.day });
  });

  it('무기 하나에 넋 하나. 새로 넣으면 있던 것은 단지로 돌아간다', () => {
    let s = start({ 'door.boar': 3, 'door.toad': 4 });
    s = act(s, { type: 'gear/soul-won', toolId: SWORD, soulId: 'soul.tusk' }).state;
    s = act(s, { type: 'gear/soul-won', toolId: SWORD, soulId: 'soul.tongue' }).state;
    expect(s.gear.soulOf).toEqual({ [SWORD]: 'soul.tongue' });
    expect(Object.keys(s.gear.souls)).toEqual(['soul.tusk', 'soul.tongue']);
  });

  it('활과 없는 무기에는 못 넣는다', () => {
    const s = start({ 'door.boar': 3 });
    const put = (toolId: string) => why(s, { type: 'gear/soul-won', toolId, soulId: 'soul.tusk' });
    expect(put(BOW)).toMatchObject({ reason: 'unknown-tool' });
    expect(put('tool.weapon.club3')).toMatchObject({ reason: 'tool-not-owned' });
  });
});
