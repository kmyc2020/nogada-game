import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import { createGrove, GROVE, type GroveEvent, type GroveInput } from './grove';

const STEP = 1000 / 60;
const NONE: GroveInput = { x: 0, y: 0, run: false, dash: false, attack: false, held: false };

/** 가까운 적에게 걸어가 벤다. wait: 다 벤 뒤에는 가만히 있는다 */
function play(seed: string, last: boolean, wait = false) {
  const g = createGrove(createRng(seed), last);
  const events: GroveEvent[] = [];
  while (!g.done && g.t < 120_000) {
    const live = g.mobs.filter((m) => m.deadAt === null && g.t >= m.born);
    const to = live.sort(
      (a, b) => Math.hypot(a.x - g.me.x, a.y - g.me.y) - Math.hypot(b.x - g.me.x, b.y - g.me.y),
    )[0];
    const input = { ...NONE };
    if (to) {
      const [dx, dy] = [to.x - g.me.x, to.y - g.me.y];
      const d = Math.hypot(dx, dy) || 1;
      if (d > (last ? 110 : 46)) Object.assign(input, { x: dx / d, y: dy / d });
      input.attack = d < (last ? 170 : 58) && !g.me.swing;
    } else input.attack = !wait && !g.me.swing;
    events.push(...g.step(input, STEP));
  }
  return { g, events };
}

describe('밤의 대숲', () => {
  it('처음: 새는 것은 꼭 한 번이고 대나무 하나가 눕는다', () => {
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f'])
      for (const wait of [false, true]) {
        const { g, events } = play(seed, false, wait);
        expect(g.done).toBe(true);
        expect(g.t).toBeLessThan(45_000);
        expect(g.score().kills).toBe(6);
        expect(events.filter((e) => e.type === 'leak')).toHaveLength(1);
        expect(events.filter((e) => e.type === 'gazed')).toHaveLength(1);
        expect(g.score().cuts).toBe(1);
      }
  });
  it('아홉째 휘두르기에 샌다', () => {
    const g = createGrove(createRng('n'), false);
    let at = 0;
    for (let i = 1; at === 0 && i < 12; i++) {
      const events = g.step({ ...NONE, attack: true }, STEP);
      for (let k = 0; k < 30; k++) events.push(...g.step(NONE, STEP));
      if (events.some((e) => e.type === 'leak')) at = i;
    }
    expect(at).toBe(GROVE.leak.swing);
  });
  it('나중: 아흔을 20~45초에 베고 숲이 다 눕는다', () => {
    for (const seed of ['a', 'b', 'c', 'd']) {
      const { g } = play(seed, true);
      expect(g.done).toBe(true);
      expect(g.score().kills).toBe(90);
      expect(g.score().cuts).toBe(g.bamboos.length);
      expect(g.t).toBeGreaterThan(20_000);
      expect(g.t).toBeLessThan(45_000);
    }
  });
  it('꾹 눌렀다 떼면 둥근 달이 한꺼번에 벤다', () => {
    const g = createGrove(createRng('h'), true);
    for (let k = 0; k < 130; k++) g.step(NONE, STEP);
    for (let k = 0; k < 40; k++) g.step({ ...NONE, held: true }, STEP);
    const events = g.step(NONE, STEP);
    for (let k = 0; k < 40; k++) events.push(...g.step(NONE, STEP));
    expect(events.some((e) => e.type === 'swing' && e.heavy)).toBe(true);
    expect(g.score().kills).toBeGreaterThan(1);
  });
});
