import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { heroWear, OUTFIT_PARTS, outfitForJob, wearsAll } from './outfit';
import { statValue } from './progression';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const rich = (grade = 'grade.g5'): GameState => {
  const s = createInitialState(data, { seed: 'wear', now: 0 });
  s.player.gradeId = grade;
  s.player.money = 1_000_000;
  return s;
};
const own = (s: GameState, setId: string) =>
  OUTFIT_PARTS.reduce((at, part) => reduce(at, { type: 'outfit/buy', setId, part }, data).state, s);

describe('일옷(M9-20b)', () => {
  it('사면 바로 입고, 조각마다 듣고, 한 벌이면 더 듣는다', () => {
    const s = rich();
    const one = reduce(s, { type: 'outfit/buy', setId: 'wear.fisher', part: 'hat' }, data).state;
    expect(one.player.money).toBeLessThan(s.player.money);
    expect(statValue(one, data, 'luck.fishing')).toBe(statValue(s, data, 'luck.fishing') + 1);
    expect(statValue(one, data, 'fishing.extraCasts')).toBe(
      statValue(s, data, 'fishing.extraCasts'),
    );
    const full = own(s, 'wear.fisher');
    expect(wearsAll(full, 'wear.fisher')).toBe(true);
    expect(statValue(full, data, 'fishing.extraCasts')).toBe(
      statValue(s, data, 'fishing.extraCasts') + 1,
    );
  });

  it('다른 옷으로 한 번에 갈아입고, 벗으면 힘도 모습도 사라진다', () => {
    const both = own(own(rich(), 'wear.fisher'), 'wear.miner');
    expect(wearsAll(both, 'wear.miner')).toBe(true);
    const back = reduce(both, { type: 'outfit/wear', setId: 'wear.fisher' }, data).state;
    expect(wearsAll(back, 'wear.fisher')).toBe(true);
    expect(heroWear(back, data, false).hat).toBe('cone');
    const bare = reduce(back, { type: 'outfit/wear', setId: null }, data).state;
    expect(statValue(bare, data, 'luck.fishing')).toBe(statValue(rich(), data, 'luck.fishing'));
    expect(heroWear(bare, data, false).hat).toBeUndefined();
  });

  it('일터에 들어설 때 갈아입을 옷을 고른다. 끄거나 이미 입었으면 그대로', () => {
    const both = own(own(rich(), 'wear.fisher'), 'wear.miner');
    expect(outfitForJob(both, data, 'job.fishing')?.id).toBe('wear.fisher');
    expect(outfitForJob(both, data, 'job.mining')).toBeNull();
    expect(outfitForJob(both, data, 'job.carry')).toBeNull();
    const off = reduce(both, { type: 'outfit/auto', on: false }, data).state;
    expect(outfitForJob(off, data, 'job.fishing')).toBeNull();
  });

  it('돈이 모자라거나 아직 잠겼거나 이미 가졌으면 사지 못한다', () => {
    const reason = (s: GameState, setId: string) =>
      reduce(s, { type: 'outfit/buy', setId, part: 'hat' }, data).events.map((e) =>
        e.type === 'action/rejected' ? e.reason : e.type,
      );
    expect(reason(rich('grade.g1'), 'wear.hunter')).toEqual(['locked']);
    const poor = rich();
    poor.player.money = 1;
    expect(reason(poor, 'wear.fisher')).toEqual(['not-enough-money']);
    expect(reason(own(rich(), 'wear.fisher'), 'wear.fisher')).toEqual(['already-owned']);
  });
});
