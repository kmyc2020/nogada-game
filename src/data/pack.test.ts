import { describe, expect, it } from 'vitest';
import { getGameData } from './index';
import { dropNotes, packGameData, unpackGameData } from './pack';
import { giveWords, takeWords } from './wordPlaces';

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
  it('개발 메모만 빼고, 화면에 나오는 메모와 원본은 그대로 둔다', () => {
    const slim = dropNotes(data);
    expect(slim.stats.some((s) => 'note' in s)).toBe(false);
    expect(slim.statById[slim.stats[0]!.id]).toBe(slim.stats[0]);
    expect(slim.world).toEqual(data.world);
    expect(slim.reputation).toEqual(data.reputation);
    expect(slim.bank).toEqual(data.bank);
    expect(data.stats.some((s) => 'note' in s)).toBe(true);
  });
  it('설명 글은 따로 떼어 두었다가 싸고 푼 뒤에 제자리에 채운다(M9-20)', () => {
    const slim = dropNotes(data);
    const whole = structuredClone(slim);
    const words = takeWords(slim);
    expect(words.length).toBeGreaterThan(400);
    expect(slim.tools.every((x) => x.desc === '')).toBe(true);
    expect(slim.world).toEqual(data.world);
    const there = unpackGameData(packGameData(slim));
    giveWords(there, words);
    expect(JSON.parse(JSON.stringify(there))).toEqual(JSON.parse(JSON.stringify(whole)));
  });
  it('두 번 적지 않아 원본보다 크게 늘지 않는다', () => {
    expect(packed.length).toBeLessThan(JSON.stringify(data).length * 0.75);
  });
});
