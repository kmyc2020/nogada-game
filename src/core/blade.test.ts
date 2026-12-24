/** 칼 맞대기의 규칙(M9-20c) */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import {
  answerBlade,
  bladeStyle,
  isOpening,
  isTrap,
  linesOf,
  MAX_STEPS,
  startBlade,
  type BladeGame,
  type BladeSetup,
} from './blade';

const { people } = getGameData().wanderers;
const setup = (n: number, seed = 'a', edge = 0): BladeSetup => ({
  seed,
  foe: people[n]!,
  edge,
  known: 0,
});
/** 이번 초식을 다 받아친다 */
const parryAll = (g: BladeGame): BladeGame => {
  while (!isOpening(g)) g = answerBlade(g, linesOf(g)[g.at]!);
  return g;
};
/** 함정이거나 아닌 빈틈이 나올 때까지 */
const until = (g: BladeGame, trap: boolean): BladeGame => {
  g = parryAll(g);
  while (isTrap(g) !== trap) g = parryAll(answerBlade(g, 'wait'));
  return g;
};

describe('칼 맞대기', () => {
  it('받아치면 기세가 쌓이고, 빈틈에서 모은 만큼 크게 벤다', () => {
    const g = until(startBlade(setup(0)), false);
    expect(g.spirit).toBeGreaterThanOrEqual(3);
    const cut = answerBlade(g, 'cut');
    expect(cut.foeHp).toBe(g.foeHp - 1 - g.spirit);
    expect(cut).toMatchObject({ spirit: 0, at: 0, round: g.round + 1 });
  });
  it('틀리면 다치고 기세가 꺼진다. 물러서면 안 맞지만 걸음이 준다', () => {
    let g = startBlade(setup(0));
    const wrong = ((linesOf(g)[0]! + 1) % 3) as 0 | 1 | 2;
    expect(answerBlade(g, wrong)).toMatchObject({ hp: g.hp - 1, spirit: 0 });
    g = answerBlade(g, 'back');
    expect(g).toMatchObject({ hp: g.maxHp, steps: MAX_STEPS - 1 });
    expect(answerBlade(g, linesOf(g)[g.at]!).steps).toBe(MAX_STEPS);
  });
  it('함정에 베면 다치고, 지켜보면 기세가 오른다. 끝까지 본 초식은 수첩에 남는다', () => {
    const g = until(startBlade(setup(0)), true);
    expect(answerBlade(g, 'cut')).toMatchObject({ hp: g.hp - 1, foeHp: g.foeHp });
    const saw = answerBlade({ ...g, spirit: 1 }, 'wait');
    expect(saw.spirit).toBe(2);
    expect(saw.known & (1 << g.form)).toBeTruthy();
  });
  it('속이는 법: 들썩이면 그쪽으로는 안 오고, 앞서가는 몸은 다음 칼을 보여 준다', () => {
    for (let s = 0; s < 40; s++) {
      let g = answerBlade(startBlade(setup(2, `f${s}`)), 'back');
      expect(g.show.feint).toBe(true);
      expect(g.show.line).not.toBe(linesOf(g)[1]);
      g = startBlade(setup(3, `e${s}`));
      expect(g.show.line).toBe(linesOf(g)[1]);
      // 거꾸로 쓰는 초식
      g = startBlade(setup(4, `m${s}`));
      const { lines } = g.setup.foe.forms[g.form]!;
      expect(linesOf(g)).toEqual(g.flip ? [...lines].reverse() : lines);
    }
  });
  it('마지막 고수는 다칠 때마다 속이는 법이 바뀐다', () => {
    const g = startBlade(setup(5));
    const at = (foeHp: number) => bladeStyle({ ...g, foeHp });
    expect([at(27), at(18), at(9), at(1)]).toEqual(['hide', 'early', 'flip', 'flip']);
  });
});
