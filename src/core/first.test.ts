/** M9-72: 새 게임의 첫 5분이 끝나면 강아지가 따라오고, 달래의 첫 부탁을 받은 채로 마을에 선다 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { currentFavor, isFavorHeard, neighborsHere } from './neighbors';
import { reduce } from './reducer';
import { createInitialState, isFreshStart, type GameState } from './state';
import { todos } from './todo';

const data = getGameData();
const dallae = data.neighborById['neighbor.dallae']!;
const fresh = () => createInitialState(data, { seed: 'first', now: 0 });
const meet = (s: GameState, name: string | null) => reduce(s, { type: 'first/meet', name }, data);

describe('첫 5분을 마치면', () => {
  it('이름 지은 강아지가 곁에 붙고, 달래가 나와 있고, 첫 부탁을 이미 들었다', () => {
    const before = fresh();
    expect(neighborsHere(before, data)).not.toContain(dallae);
    const { state: s } = meet(before, '  두부 ');
    expect(s.pets.owned).toMatchObject([{ kind: 'pet.puppy', name: '두부', locked: true }]);
    expect(s.pets.with).toEqual([s.pets.owned[0]!.no]);
    expect(neighborsHere(s, data)).toContain(dallae);
    expect(currentFavor(s, dallae)).toBe(dallae.favors[0]);
    expect(isFavorHeard(s, dallae)).toBe(true);
    expect(s.player.money).toBe(before.player.money);
  });

  it('건너뛰어 이름이 없어도 강아지는 온다', () => {
    expect(meet(fresh(), '').state.pets.owned).toMatchObject([{ kind: 'pet.puppy', name: null }]);
  });

  it('한 번뿐이고, 이미 하던 게임에는 끼어들지 않는다', () => {
    const { state: once } = meet(fresh(), '두부');
    expect(isFreshStart(once)).toBe(false);
    expect(meet(once, '콩').state).toBe(once);
    const played = fresh();
    played.stats['rounds.job.fishing'] = 1;
    const later = fresh();
    later.clock.day = 2;
    for (const s of [played, later]) {
      expect(isFreshStart(s)).toBe(false);
      expect(meet(s, '콩').state).toBe(s);
    }
  });

  it('달래에게 줄 고기가 모일 때까지 낚시로 이끌고, 그 고기를 먼저 팔라고 하지 않는다', () => {
    const s = structuredClone(meet(fresh(), '두부').state);
    const first = () => todos(s, data)[0];
    expect(first()).toEqual({ kind: 'first-favor', at: 'fishing', count: 4 });
    s.stats['rounds.job.fishing'] = 1;
    s.inventory.push({ itemId: 'fish.goby', qty: 3, age: 0, quality: 0 });
    expect(first()).toMatchObject({ kind: 'first-favor', count: 1 });
    s.inventory[0]!.qty = 4;
    expect(first()?.kind).not.toBe('first-favor');
    // 며칠 지나도 안 하면 더 조르지 않는다
    s.inventory = [];
    s.clock.day = data.world.calm.days + 1;
    expect(todos(s, data).map((t) => t.kind)).not.toContain('first-favor');
  });
});
