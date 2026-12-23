import { expect, it } from 'vitest';
import { getGameData } from '../data';
import { text } from './text.ko';
import { conditionText } from './village/kit';

const data = getGameData();

it("잠긴 곳은 무엇을 하면 열리는지 모두 말로 알려 준다('잠김'만 뜨지 않는다)", () => {
  const found: object[] = [];
  JSON.stringify(data, (key, value: unknown) => {
    if (key === 'unlock' && value && typeof value === 'object' && Object.keys(value).length > 0)
      found.push(value);
    return value;
  });
  expect(found.length).toBeGreaterThan(20);
  for (const unlock of found) {
    const words = conditionText(data, unlock as Parameters<typeof conditionText>[1]);
    if ('all' in unlock && (unlock.all as object[]).length === 0) continue;
    expect(words, JSON.stringify(unlock)).not.toBe(text.work.locked);
  }
});
