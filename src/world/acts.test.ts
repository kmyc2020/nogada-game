import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { createActs, type Body } from './acts';
import { groundAt, type Point } from './walk';

const map = getGameData().mapByRegion['region.mulbitnaru']!;

function setup(bodies: Body[] = [], on = map) {
  const ouch: unknown[] = [];
  const acts = createActs({
    map: () => on,
    season: () => 'season.spring',
    bodies: () => bodies,
    onOuch: (b) => ouch.push(b.key),
    onStrike: () => {},
  });
  let now = 1000;
  const run = (me: Point, ms: number) => {
    for (let t = 0; t < ms; t += 16) {
      now += 16;
      acts.update(me, 0.016, now);
    }
  };
  return { acts, ouch, run, now: () => now };
}

/** 걸을 수 있는 풀밭이 아니라도 그림일 뿐이라 자리는 아무 데나 좋다 */
const open: Point = { x: 480, y: 480 };

/** 부딪힐 것이 없는 지도 */
const bare = { ...map, props: [], places: [] };

describe('마을 몸짓', () => {
  it('휘두르면 앞에 있는 사람만 놀란다', () => {
    const t = setup([
      { ...open, x: open.x + 25, key: 'front' },
      { ...open, x: open.x - 25, key: 'back' },
    ]);
    expect(t.acts.swing(0, t.now())).toBe(true);
    // 휘두르는 중에는 또 휘두르지 못한다
    expect(t.acts.swing(0, t.now())).toBe(false);
    t.run(open, 400);
    expect(t.ouch).toEqual(['front']);
    expect(t.acts.swinging()).toBe(false);
  });

  it('나무를 치면 흔들린다', () => {
    const tree = map.props.find((p) => p.kind === 'tree')!;
    const t = setup();
    const me = { x: tree.x - 25, y: tree.y };
    t.acts.swing(0, t.now());
    t.run(me, 130);
    expect(t.acts.shake(tree, t.now())).not.toBe(0);
    t.run(me, 600);
    expect(t.acts.shake(tree, t.now())).toBe(0);
  });

  it('던진 돌은 날아가 사람을 놀라게 하고, 땅과 바다 어디에 떨어져도 사라진다', () => {
    const t = setup([{ ...open, x: open.x + 160, key: 'far' }], bare);
    t.acts.throwStone(open, 0, t.now());
    t.run(open, 3000);
    expect(t.ouch).toEqual(['far']);
    expect(t.acts.stones()).toBe(0);

    const sea = map.areas.find((a) => a.kind === 'sea')!;
    const shore = { x: sea.x + sea.w * 0.3, y: sea.y + sea.h - 60 };
    expect(groundAt(map, shore.x, shore.y)).toBe('sea');
    const s = setup();
    s.acts.throwStone(shore, 0, s.now());
    s.run(shore, 4000);
    expect(s.acts.stones()).toBe(0);
  });
});
