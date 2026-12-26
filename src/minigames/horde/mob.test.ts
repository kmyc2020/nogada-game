import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import {
  addMob,
  emptyHorde,
  fillGrid,
  gap,
  ROOM,
  smite,
  standing,
  toward,
  type Horde,
  type HordeEvent,
} from './horde';
import { cut, IDLE, type HordeInput } from './me';
import { isClear, startRoom, stepHorde, type Room } from './play';

const DT = 1000 / 60;
const rng = () => createRng('horde');
function run(h: Horde, ms: number, input: Partial<HordeInput> = {}, r = rng()): HordeEvent[] {
  const seen: HordeEvent[] = [];
  for (let t = 0; t < ms; t += DT) {
    stepHorde(h, { ...IDLE, ...input }, r, DT);
    seen.push(...h.events);
    h.events.length = 0;
  }
  return seen;
}
const quiet = () => Object.assign(emptyHorde(), { tame: true });

describe('덤비기', () => {
  const crowd = (room: Room, seed: number) =>
    startRoom(room, createRng('crowd', seed), 48, { powers: [], body: null });
  it('한꺼번에 덤비는 것은 넷까지, 예고 없이는 다치지 않는다', () => {
    for (const room of [0, 1, 2] as const) {
      const h = crowd(room, room);
      const r = createRng('hit', room);
      const warned = new Map<number, number>();
      let hurts = 0;
      for (let t = 0; t < 20_000 && !h.over; t += DT) {
        h.me.hp = 100;
        stepHorde(h, IDLE, r, DT);
        const busy = h.mobs.filter((m) => m.mode === 'go' || m.mode === 'wind' || m.mode === 'act');
        expect(busy.length).toBeLessThanOrEqual(4);
        for (const m of h.mobs) if (m.mode === 'wind' && !warned.has(m.id)) warned.set(m.id, h.t);
        for (const e of h.events)
          if (e.type === 'hurt') {
            hurts++;
            expect(h.t - warned.get(e.by)!).toBeGreaterThanOrEqual(480);
          }
        // 쏜 침이 날아가는 동안은 그 예고가 살아 있다
        for (const m of h.mobs)
          if (m.mode === 'ring' && !h.shots.some((s) => s.by === m.id)) warned.delete(m.id);
        h.events.length = 0;
      }
      expect(hurts).toBeGreaterThan(2);
    }
  });
  it('등딱지는 앞에서 막고 뒤에서 맞는다', () => {
    const h = quiet();
    const m = addMob(h, 'shell', { x: 320, y: 290 }, rng());
    m.mode = 'ring';
    m.dir = Math.PI;
    fillGrid(h);
    cut(h, h.me, 0, 1);
    expect(m.hp).toBe(3);
    expect(h.events.some((e) => e.type === 'tink')).toBe(true);
    m.dir = 0;
    cut(h, h.me, 0, 1);
    expect(m.hp).toBe(2);
  });
  it('쓰러진 등딱지는 한 번만 더 돌고, 자꾸 쳐도 눕는다', () => {
    const h = quiet();
    const m = addMob(h, 'shell', { x: 280, y: 290 }, rng());
    m.hp = 1;
    fillGrid(h);
    let spins = 0;
    for (let i = 0; i < 12 && m.mode !== 'flat'; i++) {
      smite(h, [m.id], 2, { dir: () => i, speed: 520 });
      let was: string = m.mode;
      for (let t = 0; t < 700; t += DT) {
        run(h, DT);
        if (m.mode === 'spin' && was !== 'spin') spins++;
        was = m.mode;
      }
    }
    expect(m.mode).toBe('flat');
    expect(spins).toBe(1);
  });
  it('셋 밑으로 남으면 등딱지도 겁먹어 앞을 못 막는다', () => {
    const h = startRoom(1, rng(), 48, { powers: [], body: null });
    run(h, DT);
    expect(h.cowed).toBe(false);
    Object.assign(h, { mobs: [], queue: [], waves: [] });
    const m = addMob(h, 'shell', { x: h.me.x + 40, y: h.me.y }, rng());
    Object.assign(m, { mode: 'ring', dir: Math.PI });
    run(h, DT);
    m.dir = Math.PI;
    fillGrid(h);
    cut(h, h.me, 0, 1);
    expect(m.hp).toBe(2);
  });
  it('뻥버섯은 맞고 0.9초 뒤에 터지고, 이어 터진다', () => {
    const h = quiet();
    h.me.x = 60;
    for (const x of [100, 160, 220]) addMob(h, 'pop', { x, y: 290 }, rng());
    for (const m of h.mobs) m.mode = 'stun';
    for (const m of h.mobs) m.until = 1e9;
    fillGrid(h);
    cut(h, h.me, 0, 1);
    const early = run(h, 800);
    expect(early.some((e) => e.type === 'pop')).toBe(false);
    const nth = run(h, 2500).flatMap((e) => (e.type === 'pop' ? [e.nth] : []));
    expect(nth).toEqual([1, 2, 3]);
  });
});

describe('펫', () => {
  it('강아지가 몰고 나면 170 안의 열에 아홉이 한 점의 50 안에 있다', () => {
    const h = quiet();
    const r = rng();
    h.pets = startRoom(1, r, 48, { powers: [], body: null }).pets;
    for (let i = 0; i < 18; i++) {
      const a = i * 2.4;
      const far = 30 + i * 7.5;
      addMob(h, 'wrig', { x: 280 + Math.cos(a) * far, y: 290 + Math.sin(a) * far }, r);
    }
    h.pets[0]!.ready = 0;
    run(h, DT, { tricks: [0] }, r);
    run(h, 2240, {}, r);
    const to = { x: h.me.x + Math.cos(h.me.dir) * 60, y: h.me.y + Math.sin(h.me.dir) * 60 };
    const close = h.mobs.filter((m) => gap(m, to) < 50).length;
    expect(close / h.mobs.length).toBeGreaterThanOrEqual(0.9);
    // 그 한 덩이에 셋째 가볍게면 열이 넘게 난다
    fillGrid(h);
    cut(h, h.me, h.me.dir, 3);
    run(h, 900, {}, r);
    expect(h.chain.best).toBeGreaterThanOrEqual(10);
  });
  it('전설 다섯이 재주를 한꺼번에 쓰면 예순이 20초 안에 빈다', () => {
    for (let seed = 0; seed < 4; seed++) {
      const r = createRng('sweep', seed);
      const h = startRoom(2, r, 48, { powers: ['bolt', 'fist'], body: 'big' });
      for (let i = 0; h.t < 40_000 && !isClear(h); i++) {
        h.me.hp = 100;
        const next = h.mobs
          .filter((m) => standing(m))
          .sort((a, b) => gap(a, h.me) - gap(b, h.me))[0];
        const a = next ? toward(h.me, next) : 0;
        stepHorde(
          h,
          {
            ...IDLE,
            x: Math.cos(a),
            y: Math.sin(a),
            attack: i % 12 === 0,
            tricks: [0, 1, 2, 3, 4],
          },
          r,
          DT,
        );
        h.events.length = 0;
      }
      expect(h.t).toBeLessThan(20_000);
    }
  });
});

describe('자라 어른', () => {
  it('앞에서 친 가벼운 칼은 막고, 날아온 졸개 셋에 뒤집힌다', () => {
    const h = quiet();
    const boss = addMob(h, 'boss', { x: 400, y: 290 }, rng());
    h.t = 5000;
    h.me.x = 335;
    boss.dir = Math.PI;
    fillGrid(h);
    cut(h, h.me, 0, 1);
    expect(boss.hp).toBe(60);
    for (let i = 0; i < 3; i++) smite(h, [boss.id], 1, null, { by: 'ball', from: h.me });
    expect(boss.hp).toBe(60 - 12);
    expect(boss.flipped).toBeGreaterThan(h.t);
    // 뒤집힌 동안은 두 배
    cut(h, h.me, 0, 1);
    expect(boss.hp).toBe(60 - 12 - 2);
  });
});

describe('볼링', () => {
  /** 한 몸이 첫 이웃만 치게, 꺾인 길에 하나씩 세운다 */
  const stairs = (power: boolean) => {
    const h = quiet();
    if (power) h.powers.add('fist');
    addMob(h, 'wrig', { x: 312, y: 290 }, rng());
    fillGrid(h);
    cut(h, h.me, 0, 3);
    const deep = new Set<number>();
    const r = rng();
    for (let t = 0; t < 1500; t += DT) {
      // 날아가는 것 바로 앞에 늘 새 것이 있다
      for (const m of h.mobs)
        if (m.ball && m.ball.age < 40 && h.mobs.length < 40)
          addMob(
            h,
            'wrig',
            { x: m.x + Math.cos(Math.atan2(m.ball.vy, m.ball.vx)) * 26, y: m.y },
            r,
          );
      stepHorde(h, IDLE, r, DT);
      for (const m of h.mobs) if (m.ball) deep.add(m.ball.links);
      if (h.me.x) h.me.y = 60;
    }
    return Math.max(...deep) + 1;
  };
  it('셋까지 이어지고 넷째 단계는 안 난다. 바위 주먹이면 넷까지', () => {
    expect(stairs(false)).toBe(3);
    expect(stairs(true)).toBe(4);
  });
  it('줄로 선 셋은 셋 다 난다', () => {
    const h = quiet();
    for (const x of [310, 340, 370]) addMob(h, 'wrig', { x, y: 290 }, rng());
    fillGrid(h);
    cut(h, h.me, 0, 3);
    run(h, 900);
    expect(h.chain.best).toBe(3);
  });
  it('벽에 박히면 한 대 더', () => {
    const h = quiet();
    h.me.x = 480;
    const m = addMob(h, 'spit', { x: 510, y: 290 }, rng());
    fillGrid(h);
    cut(h, h.me, 0, 3);
    const seen = run(h, 300);
    expect(seen.some((e) => e.type === 'wall')).toBe(true);
    expect(m.hp).toBe(0);
    expect(m.x).toBeLessThanOrEqual(ROOM.w - ROOM.wall);
  });
  it('둘러싼 열둘에 셋째 가볍게가 평균 셋 넘게 날린다', () => {
    let sum = 0;
    for (let s = 0; s < 60; s++) {
      const h = quiet();
      const r = createRng('ring', s);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + r.range(-0.2, 0.2);
        const far = r.range(30, 64);
        addMob(h, 'wrig', { x: 280 + Math.cos(a) * far, y: 290 + Math.sin(a) * far }, r);
      }
      fillGrid(h);
      cut(h, h.me, 0, 3);
      run(h, 1000, {}, r);
      sum += h.chain.best;
    }
    expect(sum / 60).toBeGreaterThan(3);
  });
  it('가볍게 둘에 누운 것도 셋째에 함께 날아간다', () => {
    const h = quiet();
    for (const y of [270, 290, 310]) addMob(h, 'wrig', { x: 312, y }, rng());
    const r = rng();
    const seen: HordeEvent[] = [];
    for (let i = 0; i < 3; i++) {
      seen.push(...run(h, DT, { attack: true, aim: 0 }, r));
      seen.push(...run(h, 290, { aim: 0 }, r));
    }
    expect(seen.filter((e) => e.type === 'fly')).toHaveLength(3);
  });
});
