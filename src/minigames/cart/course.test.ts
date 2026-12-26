/** 숲 여섯의 수레 길(M9-84): 어느 쪽으로든 끝까지 끌고 갈 수 있는가, 지키는 펫의 단계마다 무엇이 다른가 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../../data';
import { fillFieldProps } from '../../data/fieldProps';
import { canStand } from '../../world/walk';
import { fieldWalk } from '../field/map';
import { alongOf, COURSES, dirAt, longOf, onCourse, turnBack, type Course } from './course';
import { IDLE, startRoad, step, type CartEvent, type Power, type World } from './world';

const data = getGameData();
fillFieldProps(data);
const DT = 1000 / 60;
const walkOf = (id: string) =>
  fieldWalk(
    data.fields.fields.find((f) => f.id === id)!,
    7,
  );
const ROADS = Object.entries(COURSES).flatMap(([id, c]): [string, string, Course][] => [
  [id, '가는 길', c],
  [id, '오는 길', turnBack(c)],
]);

/** 길의 가운데 줄을 따라 끈다. 도적은 한 대씩 친다(사람보다 굼뜨게) */
function haul(
  id: string,
  course: Course,
  power: Power,
  o: { layers?: number; raid?: boolean; wagon?: boolean } = {},
) {
  const map = walkOf(id);
  const { layers = 4, raid = true, wagon = false } = o;
  const w = startRoad({
    course,
    worth: Array.from({ length: layers }, () => 100),
    power,
    wagon,
    grabMs: raid ? 1100 : null,
    sacks: true,
    bell: false,
  });
  const seen: CartEvent[] = [];
  let thought = 0;
  let dodge = 0;
  for (let n = 0; n < 150 * 60 && !w.done; n++) {
    const input = { ...IDLE };
    const go = (to: { x: number; y: number }) => {
      const d = Math.hypot(to.x - w.me.x, to.y - w.me.y) || 1;
      // 바위에 걸리면 옆으로 비켜 돈다
      const turn = n < dodge ? 1.3 : 0;
      const a = Math.atan2(to.y - w.me.y, to.x - w.me.x) + turn;
      Object.assign(input, { mx: Math.cos(a), my: Math.sin(a) });
      return d;
    };
    const foes = w.thieves.filter((th) =>
      ['come', 'grab', 'haul', 'windup', 'dizzy', 'bit'].includes(th.mode),
    );
    const lying = w.bundles.find((b) => b.at === 'ground');
    if (w.raid === 'on' && foes.length > 0) {
      const near = foes.sort(
        (a, b) =>
          Number(b.carry.length > 0) - Number(a.carry.length > 0) ||
          Math.hypot(a.x - w.me.x, a.y - w.me.y) - Math.hypot(b.x - w.me.x, b.y - w.me.y),
      )[0]!;
      input.run = near.mode === 'haul';
      if (go(near) < 40 && w.t - thought > 500) {
        thought = w.t;
        input.attack = true;
      }
    } else if (lying) {
      if (go(lying) < 26) input.use = n % 6 === 0;
    } else if (!wagon && !w.me.holding) {
      const g = { x: w.axle.x + Math.cos(w.dir) * 46, y: w.axle.y + Math.sin(w.dir) * 46 };
      if (go(g) < 28) input.use = n % 6 === 0;
    } else go(onCourse(course, (wagon ? w.rail : alongOf(course, w.me).d) + 24));
    const was = { ...w.me };
    step(w, map, input, DT);
    if (input.mx && w.me.x === was.x && w.me.y === was.y && n >= dodge) dodge = n + 25;
    seen.push(...w.events);
  }
  return { w, seen };
}
const count = (seen: CartEvent[], type: CartEvent['type']) =>
  seen.filter((e) => e.type === type).length;
const carried = (w: World) => w.stack.length;

describe('숲 여섯의 길', () => {
  it.each(ROADS)('%s %s: 가운데 줄 위에 거침새가 놓였다', (id, _, course) => {
    const map = walkOf(id);
    for (let d = 0; d <= longOf(course); d += 8) {
      const p = onCourse(course, d);
      expect(canStand(map.def, p.x, p.y, 7), `${p.x},${p.y}`).toBe(true);
    }
    for (const s of course.stones) expect(alongOf(course, s).off).toBeLessThan(16);
    for (const z of [...course.bridges, ...course.mud, ...course.up, ...course.down]) {
      const mid = { x: (z.x0 + z.x1) / 2, y: (z.y0 + z.y1) / 2 };
      expect(alongOf(course, mid).off).toBeLessThan(16);
      expect(Math.abs(Math.sin(2 * dirAt(course, z)))).toBeLessThan(0.01);
    }
  });

  it.each(ROADS)('%s %s: 혼자서도 도적을 물리치고 끝에 닿는다', (id, _, course) => {
    const { w } = haul(id, course, 'none');
    expect(w.done).toBe(true);
    expect(carried(w)).toBeGreaterThanOrEqual(2);
    // 떨어진 것은 다 주워 온다
    expect(carried(w) + w.tally.lost).toBe(4);
  });

  it.each(ROADS)('%s %s: 펫이 끄는 달구지는 쏟지 않는다', (id, _, course) => {
    const { w, seen } = haul(id, course, 'none', { wagon: true, layers: 14 });
    expect(w.done).toBe(true);
    expect(count(seen, 'spill')).toBe(0);
  });
});

describe('지키는 펫의 단계', () => {
  const road = (power: Power, wagon = false) =>
    haul('field.flatrock', COURSES['field.flatrock']!, power, { wagon });

  it('막아 냄: 수레로 온 놈을 날리고 하나도 안 뺏긴다', () => {
    const { w, seen } = road('block');
    expect(count(seen, 'shove')).toBeGreaterThan(0);
    expect(count(seen, 'fly')).toBeGreaterThan(0);
    expect(w.tally.lost).toBe(0);
    expect(w.done).toBe(true);
  });

  it('쓸어버림: 셋이 날아가고 돈주머니 셋이 떨어진다', () => {
    for (const wagon of [false, true]) {
      const { w, seen } = road('sweep', wagon);
      expect(count(seen, 'pounce')).toBe(3);
      expect(count(seen, 'sack')).toBe(3);
      expect(carried(w)).toBe(4);
    }
  });

  it('절함: 아무도 안 덤비고, 뒤에서 밀어 주어 더 빨리 닿는다', () => {
    const plain = haul('field.flatrock', COURSES['field.flatrock']!, 'none', { raid: false });
    for (const wagon of [false, true]) {
      const { w, seen } = road('bow', wagon);
      expect(count(seen, 'bow')).toBe(1);
      expect(count(seen, 'push')).toBe(1);
      expect(count(seen, 'grab')).toBe(0);
      expect(w.thieves.every((th) => th.mode === 'push')).toBe(true);
      if (!wagon) expect(w.t).toBeLessThan(plain.w.t);
    }
  });
});

it('펫이 덮치는 사이에 내가 먼저 날린 도적은 돈주머니를 한 번만 떨군다', () => {
  const map = walkOf('field.bamboo');
  const course = COURSES['field.bamboo']!;
  const w = startRoad({
    course,
    worth: [100, 100, 100, 100],
    power: 'sweep',
    wagon: true,
    grabMs: 1100,
    sacks: true,
    bell: false,
  });
  let sacks = 0;
  for (let n = 0; n < 60 * 60 && !w.done; n++) {
    const last = w.thieves[2]!;
    const input = { ...IDLE };
    if (w.raid === 'before') Object.assign(w.me, { x: w.axle.x + 30, y: w.axle.y });
    if (last.mode === 'look' || last.mode === 'dizzy') {
      // 막내 곁에 서서 세게 친다
      Object.assign(w.me, { x: last.x + 20, y: last.y });
      if (w.me.charge === null) input.attack = true;
      input.held = w.me.charge === null || w.t - w.me.charge < 560;
    } else Object.assign(w.me, { x: w.axle.x + 30, y: w.axle.y });
    step(w, map, input, DT);
    sacks += w.events.filter((e) => e.type === 'sack').length;
  }
  expect(w.done).toBe(true);
  expect(sacks).toBe(3);
});
