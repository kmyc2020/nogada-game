import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import type { Action } from './actions';
import { reduce } from './reducer';
import { waystones } from './road';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const act = (s: GameState, a: Action) => reduce(s, a, data);
const no = (s: GameState, a: Action) => {
  const e = act(s, a).events[0];
  return e?.type === 'action/rejected' ? e.reason : null;
};
const warp = (door = 'door.toad'): Action => ({ type: 'field/warp', door, foods: [], bombs: 0 });

function traveler(change: (s: GameState) => void = () => {}): GameState {
  const s = createInitialState(data, { seed: 'stone', now: 0 });
  s.player.gradeId = 'grade.g4';
  s.player.money = 1000;
  s.tools.owned.push('tool.weapon.sword1');
  s.tools.equipped['slot.weapon'] = 'tool.weapon.sword1';
  s.fields.doors['door.toad'] = 0;
  change(s);
  return s;
}

describe('이정표 돌(M8-08d)', () => {
  it('불이 켜진 문만 고를 수 있고, 삯과 30분을 내면 그 필드에 선다', () => {
    const s = traveler();
    expect(waystones(s, data).map((w) => w.door.id)).toEqual(['door.toad']);
    expect(no(s, warp('door.boar'))).toBe('unknown-field');
    const { state } = act(s, warp());
    expect(state.player.money).toBe(600);
    expect(state.fields.out).toMatchObject({ at: 'field.mossbog', minutes: 30, load: [] });
    expect(state.player.regionId).toBe(s.player.regionId);
    // 걸어 나간 것과 똑같이 우두머리와 싸우고 돌아온다
    const won = act(state, {
      type: 'field/door',
      door: 'door.toad',
      result: { outcome: 'won', hp: 1, ate: 0, bombs: 0 },
    }).state;
    expect(won.explore['trail.foggy']!.wins).toBe(1);
  });

  it('돈·시간·무기가 모자라거나 문이 닫혀 있거나 이미 숲이면 갈 수 없다', () => {
    expect(
      no(
        traveler((s) => (s.player.money = 399)),
        warp(),
      ),
    ).toBe('not-enough-money');
    const late = data.game.calendar.dayEndHour - 1;
    expect(
      no(
        traveler((s) => (s.clock.hour = late)),
        warp(),
      ),
    ).toBe('not-enough-time');
    expect(
      no(
        traveler((s) => delete s.tools.equipped['slot.weapon']),
        warp(),
      ),
    ).toBe('no-tool');
    expect(
      no(
        traveler((s) => (s.fields.doors['door.toad'] = s.clock.day)),
        warp(),
      ),
    ).toBe('door-closed');
    expect(no(act(traveler(), warp()).state, warp())).not.toBeNull();
  });
});
