import { describe, expect, it } from 'vitest';
import { getGameData } from '.';
import { foeIssues } from './foeCheck';
import raw from './foes.json';

const { combat } = getGameData();

describe('적의 버릇(foes.json)', () => {
  it('지금 데이터에 잘못이 없다', () => expect(foeIssues(combat)).toEqual([]));

  it('빠진 적, 없는 적, 없는 행동을 찾아낸다', () => {
    const foes = structuredClone(raw) as unknown as {
      foes: Record<string, { phrases: { moves: string[] }[] }>;
    };
    const [first, second] = Object.keys(foes.foes) as [string, string];
    foes.foes[second]!.phrases[0]!.moves = ['move.none'];
    foes.foes['foe.ghost'] = foes.foes[first]!;
    delete foes.foes[first];
    expect(foeIssues(combat, foes)).toEqual([
      `foes.json에 없는 적입니다: ${first}`,
      `${second}: 없는 행동입니다: move.none`,
      'combat.json에 없는 적입니다: foe.ghost',
    ]);
  });

  it('형식이 틀리면 알려 준다', () => {
    expect(
      foeIssues(combat, { note: 'x', foes: { 'foe.a': {} }, raging: {} }).length,
    ).toBeGreaterThan(0);
  });
});
