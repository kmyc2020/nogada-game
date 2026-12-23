import { describe, expect, it } from 'vitest';
import { getGameData, type GameData } from '../data';
import { itemUses, linkProblems, luckSources } from './links';

const data = getGameData();

describe('연결 세기(M8-07a)', () => {
  it('배포하는 데이터에는 쓰임새가 모자란 귀한 것이 없다', () => {
    expect(linkProblems(data)).toEqual([]);
  });

  it('귀한 재료마다 서로 다른 쓰임새가 정한 수 이상이다', () => {
    for (const { item } of data.rarity.finds) {
      const kinds = new Set(itemUses(data, item).map((u) => u.kind));
      expect(kinds.size, item).toBeGreaterThanOrEqual(data.rarity.links.itemUses);
    }
  });

  it('일마다 운을 올려 주는 곳이 정한 수 이상이다', () => {
    for (const jobId of Object.keys(data.rarity.luck)) {
      const sources = new Set(luckSources(data, jobId));
      expect(sources.size, jobId).toBeGreaterThanOrEqual(data.rarity.links.luckSources);
    }
  });

  it('쓸 곳이 없는 귀한 것이 들어오면 잡아낸다', () => {
    const find = { ...data.rarity.finds[0]!, item: 'tool.nowhere' };
    const broken: GameData = { ...data, rarity: { ...data.rarity, finds: [find] } };
    expect(linkProblems(broken).join()).toContain('tool.nowhere');
  });
});
