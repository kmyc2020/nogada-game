/** 굴의 무리 싸움에서 바뀐 몸(M9-107) */
import { describe, expect, it } from 'vitest';
import { BODY_IDS, type BodyId } from '../../core/body';
import { createRng } from '../../core/rng';
import { crowdOf } from '../horde/deep';
import { addMob, emptyHorde, ROOM, type Horde, type HordeEvent } from '../horde/horde';
import { bestDir, IDLE, type HordeInput } from '../horde/me';
import { isClear, stepHorde } from '../horde/play';
import { ate } from './ate';

const DT = 1000 / 60;
function open(id: BodyId | null, tame = true): Horde {
  const h = Object.assign(emptyHorde(), { tame });
  if (id) h.ate = ate(id);
  return h;
}
const crowd = (h: Horde) => {
  for (let i = 0; i < 12; i++)
    addMob(
      h,
      'wrig',
      { x: h.me.x + 50 + (i % 4) * 24, y: h.me.y - 24 + (i >> 2) * 24 },
      createRng('p'),
    );
};
function run(h: Horde, ms: number, act: (h: Horde) => Partial<HordeInput> = () => ({})) {
  const r = createRng('ate');
  const seen: HordeEvent[] = [];
  for (let t = 0; t < ms; t += DT) {
    stepHorde(h, { ...IDLE, ...act(h) }, r, DT);
    seen.push(...h.events);
    h.events.length = 0;
  }
  return seen;
}
const bodies = (seen: HordeEvent[]) => seen.flatMap((e) => (e.type === 'body' ? [e.e.type] : []));
const left = (h: Horde) => h.mobs.filter((m) => m.mode !== 'flat').length;
/** 오른쪽으로 한 번 구른다 */
const roll = (h: Horde, ms: number) => {
  let first = true;
  return run(h, ms, () => {
    const dash = first;
    first = false;
    return { x: dash ? 1 : 0, dash };
  });
};

describe('바뀐 몸이 무리를 헤집는다', () => {
  it('찰떡은 굴러 지나간 것을 날리고, 방 안에서만 튕긴다', () => {
    const h = open('dough');
    crowd(h);
    const seen = roll(h, 2500);
    expect(bodies(seen)).toContain('bounce');
    expect(left(h)).toBeLessThan(8);
    expect(h.me.dash).toBeNull();
    expect(h.me.x).toBeLessThanOrEqual(ROOM.w - ROOM.wall);
  });

  it('뻥튀기는 떠서 지나가고, 다시 누르면 둘레가 날아간다', () => {
    const h = open('puff');
    crowd(h);
    const up = [...roll(h, 200), ...run(h, 500, () => ({ x: 1 }))];
    expect(left(h)).toBe(12);
    expect(bodies(up)).toEqual(['roll']);
    let once = true;
    const down = run(h, 1500, () => ({ dash: once && !(once = false) }));
    expect(bodies(down)[0]).toBe('slam');
    expect(bodies(down)).not.toContain('roll');
    expect(left(h)).toBeLessThan(10);
  });

  it('얼음길을 밟은 졸개는 자빠지고, 방귀 구름은 불에 터진다', () => {
    const ice = open('ice');
    crowd(ice);
    roll(ice, 500);
    expect(ice.mobs.filter((m) => m.mode === 'held').length).toBeGreaterThan(1);
    const toot = open('toot');
    crowd(toot);
    toot.pools.push({ x: toot.me.x - 20, y: toot.me.y, r: 20, until: 1e9, tick: 1e9 });
    expect(bodies(roll(toot, 600))).toContain('boom');
    expect(left(toot)).toBeLessThan(12);
  });

  it('꿀에 붙은 놈은 구르면 떨어져 날아간다', () => {
    const h = open('honey', false);
    crowd(h);
    h.me.hp = 1e6;
    const bit = run(h, 6000);
    expect(bodies(bit)).toContain('stick');
    expect(h.ate!.stuck.length).toBeGreaterThan(0);
    expect(bodies(roll(h, 60))).toContain('shed');
    expect(h.ate!.stuck).toHaveLength(0);
  });

  // 붙은 놈이 안 떨어지거나 못 치게 되면 방이 안 끝난다
  it.each(BODY_IDS)('%s 몸으로 싸우며 방 하나를 끝낸다', (id) => {
    const h = open(id, false);
    h.seats = { near: 3, far: 1 };
    h.auto = true;
    h.queue = crowdOf(12, 24, createRng(id));
    h.might = 2;
    let t = 0;
    for (; t < 90 && !isClear(h); t++) {
      h.me.hp = 100;
      run(h, 1000, () => {
        const dir = bestDir(h);
        const near = h.t % 400 < 20;
        return { x: Math.cos(dir), y: Math.sin(dir), attack: near, dash: h.t % 2600 < 20 };
      });
    }
    expect(isClear(h)).toBe(true);
    expect(h.mobs.every((m) => m.until < 1e8)).toBe(true);
  });
});
