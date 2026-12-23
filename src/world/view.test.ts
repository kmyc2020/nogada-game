/** 마을에서 권하는 일(M8-02a): 덤이 남은 자리 */
import { describe, expect, it } from 'vitest';
import { createInitialState } from '../core/state';
import { getGameData } from '../data';
import { freshPlaces, nextTodo, worldView } from './view';

const data = getGameData();
const played = () => {
  const s = createInitialState(data, { seed: 'view', now: 0 });
  s.clock.day = data.world.calm.days + 1;
  s.stats['rounds.job.fishing'] = 1;
  s.stats['spent.farm'] = 1;
  s.today.jobs['job.fishing'] = 1;
  return s;
};

describe('덤이 남은 자리', () => {
  it('덤이 큰 자리부터 권하고, 오늘 이미 한 노가다의 자리는 빠진다', () => {
    const s = played();
    const kinds = freshPlaces(s, data).map((p) => p.window.type);
    expect(kinds[0]).toBe('carry');
    expect(kinds).toContain('mining');
    expect(kinds).not.toContain('fishing');
    expect(nextTodo(s, data)).toMatchObject({ todo: { kind: 'fresh' }, placeId: 'place.carry' });
    expect(worldView(s, data).places['place.mine_shallow']!.mark).toBe('☀️');
  });

  it('첫 판을 하기 전이나, 판을 할 시간이 없으면 권하지 않는다', () => {
    const s = played();
    s.clock.hour = data.game.calendar.dayEndHour;
    expect(freshPlaces(s, data)).toEqual([]);
    expect(freshPlaces(createInitialState(data, { seed: 'v', now: 0 }), data)).toEqual([]);
  });
});
