/** 굴의 무리 싸움에서 진화한 칼(M9-89): 초승달은 줄지어 꿰뚫고, 둥근 달은 둘레를 날린다 */
import { expect, it } from 'vitest';
import type { EvoKit } from '../../core/duelEvo';
import { createRng } from '../../core/rng';
import { addMob, emptyHorde } from './horde';
import { IDLE } from './me';
import { stepHorde } from './play';
import { silverOf } from './silver';

const DT = 1000 / 60;
/** 오른쪽을 보고 한 번 휘두른다. held = 꾹 누른 시간. 멀리 한 줄로 선 졸개 가운데 맞은 수 */
function swing(kit: EvoKit | null, held: number, at: number[], times = 1) {
  const rng = createRng('silver');
  const h = Object.assign(emptyHorde(), { tame: true });
  if (kit) h.silver = silverOf(kit);
  Object.assign(h.me, { x: 150, y: 260, dir: 0 });
  for (const d of at) addMob(h, 'wrig', { x: 150 + d, y: 260 }, rng);
  const ids = new Set<number>();
  const said: string[] = [];
  for (let n = 0; n < times; n++)
    for (let t = 0; t < 2000; t += DT) {
      stepHorde(h, { ...IDLE, aim: 0, attack: t === 0, held: t < held }, rng, DT);
      for (const e of h.events) if (e.type === 'silver') said.push(e.what);
      h.events.length = 0;
      for (const m of h.mobs) if (m.mode === 'fly' || m.mode === 'down' || m.hp < 1) ids.add(m.id);
    }
  return { said, hit: ids.size, left: h.silver?.moons.length ?? 0, mobs: h.mobs };
}

it('가볍게 = 나갔다 돌아오는 초승달, 세게 = 둥근 달', () => {
  const light = swing({ level: 1 }, 40, [150, 190, 230]);
  expect(light.said).toEqual(['moon', 'back']);
  expect(light.left).toBe(0);
  const heavy = swing({ level: 1 }, 700, [95, 100]);
  expect(heavy.said).toContain('halo');
  expect(heavy.hit).toBeGreaterThan(swing(null, 700, [95, 100]).hit);
});

it('칼이 아니면 안 나가고, 진화 전에는 몇 번에 한 번만 샌다', () => {
  expect(swing({ level: 1, moon: false }, 40, [150]).said).toEqual([]);
  expect(swing({ level: 0, leak: 3 }, 40, [], 6).said).toEqual(['leak', 'leak']);
});
