/** 땅마다 다른 졸개와 업둥이(M9-101 다): 짓마다 하나씩 */
import { describe, expect, it } from 'vitest';
import type { LandTrait } from '../../data/schema';
import { createRng } from '../../core/rng';
import { crowdOf } from './deep';
import { addMob, emptyHorde, KINDS, type Horde, type HordeEvent, type Kind } from './horde';
import { ICE, MIST, RIDE } from './lands';
import { IDLE, type HordeInput } from './me';
import { isClear, leftOf, stepHorde } from './play';

const DT = 1000 / 60;
const on = (...land: LandTrait[]) =>
  Object.assign(emptyHorde(), { tame: true, land: new Set(land) }) as Horde;
const put = (h: Horde, kind: Kind, x: number, y: number) => {
  const m = addMob(h, kind, { x, y }, createRng('m'));
  // 제자리에 세워 둔다
  Object.assign(m, { mode: 'held', until: 1e9 });
  return m;
};
function run(h: Horde, ms: number, act: (h: Horde) => Partial<HordeInput> = () => ({})) {
  const r = createRng('land');
  const seen: HordeEvent[] = [];
  for (let t = 0; t < ms; t += DT) {
    stepHorde(h, { ...IDLE, ...act(h) }, r, DT);
    seen.push(...h.events);
    h.events.length = 0;
  }
  return seen;
}
const once = (input: Partial<HordeInput>) => {
  let first = true;
  return () => {
    const now = first ? input : {};
    first = false;
    return now;
  };
};

describe('땅의 짓', () => {
  it('안개: 셋에 하나가 흐릿하고, 가볍게 치면 옆에서 다시 나타나 그다음엔 맞는다', () => {
    const h = on('mist');
    const all = Array.from({ length: 30 }, () => put(h, 'wrig', 60, 60));
    expect(all.filter((m) => m.misty)).toHaveLength(30 / MIST.one);
    h.mobs = [];
    const m = put(h, 'wrig', 312, 290);
    Object.assign(m, { misty: true, mode: 'stun' });
    const seen = run(h, 100, once({ attack: true, aim: 0 }));
    expect(seen.some((e) => e.type === 'haze')).toBe(true);
    expect([m.hp, m.misty, m.mode]).toEqual([1, false, 'stun']);
    expect(Math.hypot(m.x - h.me.x, m.y - h.me.y)).toBeCloseTo(MIST.side, 0);
    const aim = Math.atan2(m.y - h.me.y, m.x - h.me.x);
    run(h, 500);
    run(h, 100, once({ attack: true, aim }));
    expect(m.hp).toBeLessThanOrEqual(0);
  });
  it('안개: 펫이 붙든 것은 흐려져 빠져나가지 못한다', () => {
    const h = on('mist');
    const m = put(h, 'wrig', 312, 290);
    m.misty = true;
    const seen = run(h, 100, once({ attack: true, aim: 0 }));
    expect(seen.some((e) => e.type === 'haze')).toBe(false);
    expect(m.hp).toBeLessThanOrEqual(0);
  });
  it('안개: 꾹 치기는 흐릿한 것도 날린다', () => {
    const h = on('mist');
    const m = put(h, 'wrig', 312, 290);
    m.misty = true;
    let t = 0;
    // 첫 치기는 빈 데로
    run(h, 900, () => ({ attack: t === 0, held: (t += DT) < 700, aim: Math.PI }));
    expect(m.hp).toBeLessThanOrEqual(0);
  });
  it('달: 북 곁에서 쓰러지면 둘로 갈라지고, 갈라진 것과 북이 먼 것은 그대로 쓰러진다', () => {
    const fall = (drumX: number) => {
      const h = on('split');
      put(h, 'drum', drumX, 420);
      put(h, 'wrig', 312, 290);
      run(h, 1700, once({ attack: true, aim: 0 }));
      return h;
    };
    const h = fall(312);
    const halves = h.mobs.filter((m) => m.half);
    expect(halves).toHaveLength(2);
    for (const m of halves) m.hp = 0;
    h.mobs[0]!.mode = 'held';
    for (const m of halves) Object.assign(m, { mode: 'down', until: h.t });
    run(h, 600);
    expect(h.mobs.map((m) => m.kind)).toEqual(['drum']);
    expect(fall(60).mobs.filter((m) => m.half)).toHaveLength(0);
  });
  it('얼음: 날린 것이 훨씬 멀리 가고, 구르기만 길어진다', () => {
    const far = (icy: boolean) => {
      const h = on('ice');
      if (icy)
        for (let x = 40; x < 540; x += 40) h.ice.push({ x, y: 290, r: 60, from: 0, until: 1e9 });
      h.me.x = 100;
      const m = put(h, 'wrig', 130, 290);
      let t = 0;
      run(h, 660, () => ({ attack: t === 0, held: (t += DT) < 600, aim: Math.PI }));
      let most = 0;
      run(h, 900, () => {
        most = Math.max(most, m.x - 130);
        return {};
      });
      const from = h.me.x;
      run(h, 600, once({ dash: true, x: 1 }));
      const rolled = h.me.x - from;
      run(h, 300, () => ({ x: 1 }));
      return { most, rolled, walked: h.me.x - from - rolled };
    };
    const [ice, dry] = [far(true), far(false)];
    expect(ice.most).toBeGreaterThan(dry.most * 1.6);
    expect(ice.rolled / dry.rolled).toBeCloseTo(ICE.dash, 1);
    expect(ice.walked).toBeCloseTo(dry.walked, 0);
  });
  it('얼음: 쓰러진 자리가 얼었다가 녹는다', () => {
    const h = on('ice');
    put(h, 'wrig', 312, 290);
    run(h, 1500, once({ attack: true, aim: 0 }));
    expect(h.ice).toHaveLength(1);
    run(h, ICE.ms);
    expect(h.ice).toHaveLength(0);
  });
});

describe('업둥이', () => {
  const topple = () => {
    const h = on();
    const m = put(h, 'tote', 325, 290);
    expect(leftOf(h)).toBe(1 + RIDE.kids);
    m.hp = 1;
    const seen = run(h, 60, once({ attack: true, aim: 0 }));
    return { h, m, seen };
  };
  it('날아가지 않고 버티다가, 넘어지면 업힌 넷이 쏟아지고 등딱지가 남는다', () => {
    const h = on();
    const m = put(h, 'tote', 325, 290);
    let t = 0;
    run(h, 900, () => ({ attack: t === 0, held: (t += DT) < 700, aim: 0 }));
    expect(m.mode).not.toBe('fly');
    expect(m.hp).toBeLessThan(KINDS.tote.hp);
    const after = topple();
    expect(after.seen.some((e) => e.type === 'spill')).toBe(true);
    expect(after.h.mobs.map((o) => o.kind)).toEqual(Array(RIDE.kids).fill('wrig'));
    expect(after.h.rides).toHaveLength(1);
    expect(leftOf(after.h)).toBe(RIDE.kids);
    expect(isClear(after.h)).toBe(false);
  });
  it('등딱지를 타면 닿는 것을 다 날리고 안 다치며, 구르면 내린다', () => {
    const { h } = topple();
    h.mobs = [];
    h.tame = false;
    for (let i = 0; i < 12; i++) addMob(h, 'wrig', { x: 90 + i * 34, y: 200 }, createRng('r'));
    run(h, 400, () => ({ x: 1 }));
    expect(h.me.ride).not.toBeNull();
    const seen = run(h, RIDE.ms - 600);
    expect(seen.filter((e) => e.type === 'fly').length).toBeGreaterThan(4);
    expect(h.me.hp).toBe(100);
    run(h, 50, once({ dash: true, x: 1 }));
    expect(h.me.ride).toBeNull();
    expect(h.me.dash).not.toBeNull();
  });
  it('41층부터 스물에 하나, 다섯 몫으로 센다', () => {
    const kinds = crowdOf(41, 40, createRng('c'));
    expect(kinds.filter((k) => k === 'tote')).toHaveLength(2);
    expect(kinds).toHaveLength(40 - 2 * RIDE.kids);
    expect(crowdOf(40, 40, createRng('c'))).not.toContain('tote');
  });
});
