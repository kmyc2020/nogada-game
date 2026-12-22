import { describe, expect, it } from 'vitest';
import { getGameData } from './index';
import { packGameData, unpackGameData } from './pack';

describe('데이터 싸기(M7-06)', () => {
  const data = getGameData();
  const packed = packGameData(data);
  const back = unpackGameData(packed);
  it('풀면 원래와 같고, 같은 물건은 같은 객체다', () => {
    expect(JSON.parse(JSON.stringify(back))).toEqual(JSON.parse(JSON.stringify(data)));
    for (const item of back.items) expect(back.itemById[item.id]).toBe(item);
    for (const tool of back.tools) expect(back.toolById[tool.id]).toBe(tool);
    expect(back.jobs.explore.sites[0]).toBe(back.trailById[back.jobs.explore.sites[0]!.id]);
  });
  it('두 번 적지 않아 원본보다 크게 늘지 않는다', () => {
    expect(packed.length).toBeLessThan(JSON.stringify(data).length * 0.75);
  });
});
