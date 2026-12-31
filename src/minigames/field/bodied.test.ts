/** 바뀐 몸으로 숲을 걷기(M9-107) */
import { describe, expect, it } from 'vitest';
import { BODY_IDS, type BodyId } from '../../core/body';
import { createRng } from '../../core/rng';
import { getGameData } from '../../data';
import { canStand, slide } from '../../world/walk';
import { createBodied, type Bug } from './bodied';
import type { FieldMap } from './map';

const data = getGameData();
const DT = 1000 / 60;
const [R, FEET] = [8, 12];

function walker(id: BodyId, map: FieldMap, x: number, y: number, bugs: Bug[] = []) {
  const me = { x, y: y - FEET, dir: 0, moving: false };
  const seen = { bumped: [] as number[], slipped: [] as number[], shooed: [] as number[] };
  const b = createBodied(id, {
    map,
    r: R,
    feet: FEET,
    me,
    bugs: () => bugs,
    bump: (n) => seen.bumped.push(n),
    slip: (n) => seen.slipped.push(n),
    shoo: (n) => seen.shooed.push(n),
  });
  let t = 0;
  return {
    b,
    me,
    seen,
    ok: () => canStand(b.land().def, me.x, me.y + FEET, R),
    /** 그쪽으로 걷는다 */
    walk(dx: number, dy: number, ms: number) {
      for (const end = t + ms; t < end; t += DT) {
        const go = (160 * b.pace() * DT) / 1000;
        const to = slide(b.land(), { x: me.x, y: me.y + FEET }, dx * go, dy * go);
        [me.x, me.y] = [to.x, to.y - FEET];
        b.step(DT, t, { mx: dx, my: dy, tap: false });
        b.floor(t, []);
      }
    },
    /** 구르고 멎을 때까지 */
    roll(dir: number, mx = 0, my = 0) {
      b.roll(dir);
      for (let i = 0; i < 400 && b.rolling(); i++, t += DT) {
        b.step(DT, t, { mx, my, tap: false });
        b.floor(t, []);
      }
      expect(b.rolling()).toBe(false);
    },
  };
}
const bamboo = data.fieldById['field.bamboo']!;
const down = Math.PI / 2;

describe('몸마다 닿는 데가 다르다', () => {
  it('얼음은 냇물 위를 걸어 건너고, 물 위에 길이 남는다', () => {
    const w = walker('ice', bamboo, 200, 990);
    w.walk(0, 1, 700);
    expect(w.b.peek().trails).toBeGreaterThan(5);
    expect(w.me.y).toBeGreaterThan(1070);
    const dry = walker('dough', bamboo, 200, 990);
    dry.walk(0, 1, 700);
    expect(dry.me.y).toBeLessThan(1014);
  });
  it('꿀은 비탈을 타고 넘고, 방귀와 뻥튀기는 날아 넘는다', () => {
    const honey = walker('honey', bamboo, 160, 640);
    honey.walk(0, -1, 1600);
    expect(honey.me.y).toBeLessThan(500);
    const toot = walker('toot', bamboo, 200, 1100);
    toot.roll(-down);
    expect(toot.me.y).toBeLessThan(1010);
    const puff = walker('puff', bamboo, 160, 640);
    puff.roll(-down, 0, -1);
    expect(puff.me.y).toBeLessThan(520);
    expect(puff.ok()).toBe(true);
  });
  it('찰떡은 냇물에 튕기고, 구르다 적에게 닿으면 먼저 친 것이 된다', () => {
    const w = walker('dough', bamboo, 200, 960);
    w.roll(down);
    expect(w.me.y).toBeLessThan(1014);
    const foe = walker('dough', bamboo, 480, 1300, [{ id: 7, x: 480, y: 1220, r: 14 }]);
    foe.roll(-down);
    expect(foe.seen.bumped).toEqual([7]);
  });
  it('얼음길의 적은 자빠지고, 방귀 냄새를 맡은 적은 달아난다', () => {
    const bug = [{ id: 3, x: 480, y: 1290 - FEET, r: 14 }];
    const ice = walker('ice', bamboo, 480, 1300, bug);
    ice.walk(0, 0, 200);
    expect(ice.seen.slipped).toContain(3);
    const toot = walker('toot', bamboo, 480, 1300, bug);
    toot.roll(-down);
    expect(toot.seen.shooed).toContain(3);
  });

  // 어디서 어느 쪽으로 굴러도 물속이나 벼랑 안에 남지 않는다
  it.each(BODY_IDS)('%s: 숲마다 마구 굴러도 늘 설 수 있는 데에 멎는다', (id) => {
    const rng = createRng(id);
    for (const map of data.fields.fields) {
      const w = walker(id, map, map.spawn[0], map.spawn[1] + FEET);
      for (let i = 0; i < 12; i++) {
        const a = rng.range(0, Math.PI * 2);
        w.roll(a, Math.cos(a), Math.sin(a));
        expect(w.ok(), `${map.id} ${w.me.x},${w.me.y}`).toBe(true);
        w.walk(Math.cos(a), Math.sin(a), 200);
      }
    }
  });
});
