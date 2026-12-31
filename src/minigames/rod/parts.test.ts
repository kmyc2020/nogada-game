/** 소굴·멧돼지·비질(jobs/rod.md §8 걸음 3~5) */
import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import { BOAR, openHunt, slips, stepHunt, type Hunt } from './boar';
import { BANK, catchable as catchBugs, hatAt, openBroom, stepBroom } from './broom';
import { LOOK, LOOT, looking, openDen, stepDen, type Den, type Loot } from './den';
import { IDLE, type RodInput } from './hook';

const DT = 1000 / 60;
const to = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.atan2(b.y - a.y, b.x - a.x);
const wrapTo = (s: Den, id: Loot, rng = createRng('d', 1)) => {
  // 돌아선 바로 뒤를 기다려 던진다
  const point = to(s.me, LOOT[id]);
  const step = (o: Partial<RodInput> = {}) => stepDen(s, { ...IDLE, point, ...o }, rng, DT);
  let looked = false;
  for (let i = 0; i < 60 * 12; i++) {
    const now = looking(s);
    if (looked && !now) break;
    looked = now;
    step();
  }
  const n = s.got.length;
  step({ hook: true, held: true });
  for (let i = 0; i < 80 && s.got.length === n; i++) step();
};

describe('이불말이', () => {
  it('들썩임 없이는 돌아보지 않는다', () => {
    const s = openDen();
    const rng = createRng('x', 1);
    const stirred = new Map<number, number>();
    let looks = 0;
    for (let i = 0; i < 60 * 60; i++) {
      stepDen(s, IDLE, rng, DT);
      for (const e of s.events) {
        if (e.type === 'stir') stirred.set(e.id, s.t);
        if (e.type === 'look') {
          looks += 1;
          expect(s.t - stirred.get(e.id)!).toBeGreaterThanOrEqual(LOOK.stir - 1);
        }
      }
      s.events = [];
    }
    expect(looks).toBeGreaterThan(10);
  });
  it('돌아선 직후에 던지면 안 들키고, 어떤 차례로 낚아도 셋째에 풀린다', () => {
    const all: Loot[] = ['key', 'lid', 'sash'];
    for (const a of all)
      for (const b of all)
        for (const c of all) {
          if (new Set([a, b, c]).size < 3) continue;
          const s = openDen();
          const rng = createRng(a + b, 1);
          for (const [i, id] of [a, b, c].entries()) {
            wrapTo(s, id, rng);
            expect(s.got).toHaveLength(i + 1);
            expect(s.phase === 'roll').toBe(i === 2);
          }
          expect(s.tucks).toBe(0);
        }
  });
  it('보고 있을 때 던지면 여며 주지만 낚은 것은 그대로다', () => {
    const s = openDen();
    const rng = createRng('y', 1);
    wrapTo(s, 'key', rng);
    while (!looking(s)) stepDen(s, IDLE, rng, DT);
    stepDen(s, { ...IDLE, hook: true, held: true }, rng, DT);
    for (let i = 0; i < 10; i++) stepDen(s, IDLE, rng, DT);
    expect(s.phase).toBe('tuck');
    for (let i = 0; i < 180; i++) stepDen(s, IDLE, rng, DT);
    expect(s.phase).toBe('wrap');
    expect(s.got).toEqual(['key']);
  });
  it('문 앞의 셋을 휘두르고 치면 저마다 두 번 날고 문이 열린다', () => {
    const s = openDen('door');
    const rng = createRng('z', 1);
    let i = 0;
    for (; i < 60 * 60 && !s.done; i++) {
      const b = s.bros.filter((o) => o.mode === 'walk')[0];
      const goal = s.phase === 'out' ? { x: 180, y: 90 } : null;
      const a = goal ? to(s.me, goal) : 0;
      const taut = s.hook.line?.stage === 'taut';
      const across = s.hook.line ? s.hook.line.dir + Math.PI / 2 : 0;
      stepDen(
        s,
        {
          ...IDLE,
          point: b ? to(s.me, b) : null,
          x: goal ? Math.cos(a) : taut ? Math.cos(across) : 0,
          y: goal ? Math.sin(a) : taut ? Math.sin(across) : 0,
          hook: i % 40 === 0,
        },
        rng,
        DT,
      );
    }
    expect(s.done).toBe(true);
    expect(s.scarf).not.toBeNull();
  });
});

describe('멧돼지', () => {
  it('앞 100도에서는 미끄러지고 옆과 뒤에서는 걸린다', () => {
    const b = { x: 0, y: 0, dir: 0, mode: 'charge' as const, at: 0 };
    const at = (deg: number) => ({
      x: Math.cos((deg * Math.PI) / 180) * 99,
      y: Math.sin((deg * Math.PI) / 180) * 99,
    });
    for (const d of [0, 49, -49]) expect(slips(b, at(d))).toBe(true);
    for (const d of [51, -51, 90, 180]) expect(slips(b, at(d))).toBe(false);
  });
  const ride = (s: Hunt) => {
    const rng = createRng('h', 1);
    for (let i = 0; i < 60 * 90 && !s.done; i++) {
      const b = s.boar;
      const side = b.mode === 'charge' || b.mode === 'scrape' ? to(b, s.me) + Math.PI / 2 : null;
      const free = !slips(b, s.me) && Math.hypot(b.x - s.me.x, b.y - s.me.y) < 220;
      stepHunt(
        s,
        {
          ...IDLE,
          point: to(s.me, b),
          x: side === null ? 0 : Math.cos(side),
          y: side === null ? 0 : Math.sin(side),
          run: true,
          hook: free && i % 20 === 0,
          attack: s.ride !== null && i % 15 === 0,
        },
        rng,
        DT,
      );
    }
  };
  it('세 번 타고 네 대면 주저앉는다', () => {
    const s = openHunt();
    ride(s);
    expect(s.done).toBe(true);
    expect(s.rides).toBe(3);
    expect(s.slaps).toBe(BOAR.need);
  });
  it('가만히 있어도 받힐 뿐 끝나지 않고, 밖으로 안 나간다', () => {
    const s = openHunt();
    const rng = createRng('i', 1);
    let hits = 0;
    for (let i = 0; i < 60 * 40; i++) {
      stepHunt(s, IDLE, rng, DT);
      hits += s.events.filter((e) => e.type === 'hit').length;
      s.events = [];
      expect(s.me.x).toBeGreaterThan(20);
      expect(s.me.x).toBeLessThan(460);
    }
    expect(hits).toBeGreaterThan(1);
  });
});

describe('비질', () => {
  it('다섯 번 쓸기에 서른이 모두 빠진다. 어디에 서 있어도', () => {
    for (const [x, y] of [
      [0, 0],
      [-1, 0],
      [1, -1],
      [0, 1],
    ] as const) {
      const s = openBroom(createRng(`b${x}${y}`, 1));
      let swishes = 0;
      for (let i = 0; i < 60 * 40 && !s.done; i++) {
        stepBroom(s, { ...IDLE, x, y, attack: i % 30 === 0, hook: i % 50 === 0 }, DT);
        swishes += s.events.filter((e) => e.type === 'swish').length;
        s.events = [];
      }
      expect(s.done).toBe(true);
      expect(swishes).toBe(5);
      expect(s.wet).toBe(30);
      expect(s.bugs.every((b) => b.mode === 'swim')).toBe(true);
    }
  });
  it('모자는 백 번을 던져도 안 걸린다', () => {
    let tries = 0;
    for (let n = 0; tries < 100 && n < 60; n++) {
      const s = openBroom(createRng(`h${n}`, 1));
      for (let i = 0; i < 60 * 30 && !s.done; i++) {
        if (s.him && s.him.x > 20) Object.assign(s.me, { x: Math.min(380, s.him.x + 90), y: 420 });
        const point = s.him ? to(s.me, hatAt(s.him)) : 0;
        stepBroom(s, { ...IDLE, point, hook: !!s.him && i % 25 === 0 }, DT);
        for (const e of s.events)
          if (e.type === 'hook' && e.e.type === 'hooked') expect(e.e.c.id).toBeLessThan(30);
        s.events = [];
      }
      tries += s.tries;
      expect(s.candy).toBe(Math.floor(s.tries / 3));
    }
    expect(tries).toBeGreaterThanOrEqual(100);
    expect(BANK.river).toBeLessThan(BANK.w);
    expect(catchBugs(openBroom(createRng('q', 1))).some((c) => c.heft === 'slick')).toBe(false);
  });
});
