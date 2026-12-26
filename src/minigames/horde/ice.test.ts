/** 얼음 위의 싸움(M9-61): 미끄러짐은 적에게만 벌이고 나에게는 이득이다 */
import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import { BEAR } from './bear';
import { addMob, gap, smite, type Horde, type HordeEvent, type Kind } from './horde';
import { AIM, climb, dry, SAVE, shoveMe, thinOut, TILT, warmSpot } from './ice';
import { CLASH, startIce, type IceRoom } from './iceRooms';
import { IDLE, SWORD, type HordeInput } from './me';
import { isClear, stepHorde } from './play';

const DT = 1000 / 60;
/** 빈 방: 졸개도 펫의 재주도 없이 */
function on(room: IceRoom): Horde {
  const h = startIce(room, createRng('ice'), 36);
  h.queue = [];
  h.waves = [];
  h.tame = true;
  h.auto = false;
  return h;
}
const put = (h: Horde, kind: Kind, x: number, y: number) => {
  const m = addMob(h, kind, { x, y }, createRng('m'));
  Object.assign(m, { mode: 'held', until: 1e9 });
  return m;
};
/** 내 둘레에 n마리 */
const crowd = (h: Horde, n: number) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const far = 45 + (i % 3) * 22;
    return put(h, 'wrig', h.me.x + Math.cos(a) * far, h.me.y + Math.sin(a) * far);
  });
function run(h: Horde, ms: number, act: (t: number) => Partial<HordeInput> = () => ({})) {
  const r = createRng('run');
  const seen: HordeEvent[] = [];
  for (let t = 0; t < ms; t += DT) {
    stepHorde(h, { ...IDLE, ...act(t) }, r, DT);
    seen.push(...h.events);
    h.events.length = 0;
  }
  return seen;
}
/** 꾹 눌렀다 놓기. hold: 누르고 있는 시간 */
const heavy =
  (hold: number, more: Partial<HordeInput> = {}) =>
  (t: number) => ({ ...more, attack: t === 0, held: t < hold });
const plops = (seen: HordeEvent[]) => seen.filter((e) => e.type === 'plop').length;

describe('풍덩', () => {
  it('날아간 놈은 물에 닿으면 끝나고 이어진 수에 센다', () => {
    const h = on(0);
    Object.assign(h.me, { x: 380, y: 260, combo: 2, comboUntil: 1e9 });
    const m = put(h, 'shell', 410, 260);
    m.hp = 50;
    const seen = run(h, 900, (t) => ({ attack: t === 0, aim: 0 }));
    expect(plops(seen)).toBe(1);
    expect(h.mobs).toHaveLength(0);
    expect(h.chain.best).toBe(1);
  });
  it('제 발로 걷는 놈과 나는 물에 안 들어간다', () => {
    const h = on(0);
    addMob(h, 'wrig', { x: 180, y: 260 }, createRng('w'));
    const seen = run(h, 3000, () => ({ x: 1, run: true }));
    expect(plops(seen)).toBe(0);
    expect(dry(h.floe!, h.me)).toBe(true);
    expect(h.floe!.sunk).toBeNull();
  });
});

describe('판을 엎는다', () => {
  it('꾹 치면 보는 쪽으로 기울어 열둘 가운데 여덟 넘게 한 번에 빠지고, 나는 그대로 선다', () => {
    const h = on(0);
    crowd(h, 12);
    const at = { x: h.me.x, y: h.me.y };
    const seen = run(h, 2400, heavy(SWORD.charge + 60, { aim: 0 }));
    expect(seen.some((e) => e.type === 'tilt')).toBe(true);
    expect(plops(seen)).toBeGreaterThanOrEqual(8);
    expect(h.chain.best).toBeGreaterThanOrEqual(8);
    expect(gap(h.me, at)).toBeLessThan(1);
  });
  it('엎고 나면 쉬는 동안은 안 기운다', () => {
    const h = on(0);
    run(h, 700, heavy(SWORD.charge + 30));
    const again = run(h, 700, heavy(SWORD.charge + 30));
    expect(again.some((e) => e.type === 'tilt')).toBe(false);
    run(h, TILT.ms + TILT.rest);
    const later = run(h, 700, heavy(SWORD.charge + 30));
    expect(later.some((e) => e.type === 'tilt')).toBe(true);
  });
  it('살얼음은 세게 치면 구멍이 되고 위에 섰던 놈이 빠진다', () => {
    const h = on(2);
    h.mobs = h.mobs.filter((m) => m.kind !== 'boss');
    Object.assign(h.me, { x: 160, y: 262 });
    const m = put(h, 'wrig', 160, 215);
    const seen = run(h, 700, heavy(SWORD.charge + 30, { aim: 0 }));
    expect(seen.some((e) => e.type === 'crackle')).toBe(true);
    expect(h.mobs).not.toContain(m);
    expect(h.floe!.holes).toHaveLength(2);
  });
});

describe('겨누기', () => {
  it('다 모으고 있으면 느려지고 하얀 길이 뜨며 발이 멈춘다. 2.5초까지만', () => {
    const h = on(0);
    crowd(h, 9);
    run(h, SWORD.charge + 300, heavy(1e9, { x: 1 }));
    expect(h.floe!.aim!.n).toBeGreaterThanOrEqual(6);
    expect(h.floe!.aim!.rays.length).toBeGreaterThan(0);
    const [t, x] = [h.t, h.me.x];
    run(h, 1000, () => ({ held: true, x: 1 }));
    expect(h.t - t).toBeCloseTo(1000 * AIM.slow, -2);
    expect(h.me.x).toBe(x);
    run(h, AIM.most, () => ({ held: true }));
    const late = h.t;
    run(h, 500, () => ({ held: true, x: 1 }));
    expect(h.t - late).toBeCloseTo(500, -2);
    expect(h.me.x).toBeGreaterThan(x);
  });
  it('바로 놓으면 안 느려진다', () => {
    const h = on(0);
    run(h, 800, heavy(SWORD.charge + 40));
    expect(h.floe!.slow).toBe(0);
    expect(h.t).toBeCloseTo(800, -2);
  });
  it('쪽을 안 정하면 가장 많이 빠지는 쪽을 스스로 고른다', () => {
    const h = on(0);
    Object.assign(h.me, { x: 200, y: 260, dir: 0 });
    for (let i = 0; i < 4; i++) put(h, 'wrig', 175 - i * 6, 240 + i * 14);
    h.floe!.plates[0]!.ready = 1e9;
    const seen = run(h, 1500, heavy(SWORD.charge + 60));
    expect(plops(seen)).toBeGreaterThanOrEqual(3);
  });
});

it('작은 판에 구멍이 겹쳐도 설 자리가 남고, 발밑이 뚫려도 나는 안 빠진다', () => {
  const h = on(1);
  h.floe!.clashAt = Infinity;
  const { me } = h;
  for (const [x, y] of [
    [150, 350],
    [180, 380],
    [110, 330],
    [150, 300],
  ] as const) {
    Object.assign(me, { x, y });
    thinOut(h, me);
    run(h, 900, heavy(SWORD.charge + 30));
    expect(dry(h.floe!, me)).toBe(true);
  }
  expect(h.floe!.holes.length).toBeLessThanOrEqual(2);
  expect(h.floe!.sunk).toBeNull();
});

it('구멍을 사이에 두고 똑바로 걸어도 돌아서 지나간다', () => {
  const h = on(2);
  h.mobs = [];
  Object.assign(h.me, { x: 280, y: 200 });
  h.floe!.holes[0]!.y = 262;
  run(h, 2500, () => ({ y: 1 }));
  expect(h.me.y).toBeGreaterThan(320);
});
it('김 나는 돌은 구멍 위에 안 솟는다', () => {
  const h = on(0);
  const at = warmSpot(h);
  h.floe!.holes.push({ ...at, r: 44, from: 0, until: Infinity });
  expect(dry(h.floe!, warmSpot(h), 20)).toBe(true);
});

it('튀어 오르다 맞은 놈도 판에 내리면 다시 미끄러진다', () => {
  const h = on(0);
  const m = climb(h, 'shell', 0, 0, createRng('c'));
  m.hp = 50;
  run(h, 300);
  expect(m.mode).toBe('hop');
  smite(h, [m.id], 1, { dir: () => Math.PI, speed: 200 }, { by: 'pet' });
  run(h, 1200);
  expect(m.mode).not.toBe('flat');
  const seen = run(h, 2400, heavy(SWORD.charge + 60, { aim: 0 }));
  expect(plops(seen)).toBe(1);
});

describe('판 셋', () => {
  it('닿을 판이 있으면 구르기가 반드시 옮겨 탄다', () => {
    const h = on(1);
    h.floe!.clashAt = Infinity;
    const [a, b] = h.floe!.plates;
    h.me.x = a!.x + 80;
    run(h, 700, (t) => ({ x: 1, dash: t === 0 }));
    expect(gap(h.me, b!)).toBeLessThan(b!.r);
    // 물뿐인 쪽이면 물가에 선다
    h.me.dashReady = 0;
    run(h, 700, (t) => ({ y: 1, dash: t === 0 }));
    expect(dry(h.floe!, h.me)).toBe(true);
    expect(h.floe!.sunk).toBeNull();
  });
  it('부딪히기 1.2초 전에 물결이 일고, 가장자리의 놈만 떨어진다', () => {
    const h = on(1);
    const b = h.floe!.plates[1]!;
    const rim = put(h, 'wrig', b.x + 80, b.y);
    const mid = put(h, 'wrig', b.x, b.y);
    const seen = run(h, CLASH.first + CLASH.warn + CLASH.go + 1200);
    const [swell, bang] = ['swell', 'clash'].map((k) => seen.findIndex((e) => e.type === k));
    expect(swell).toBeGreaterThanOrEqual(0);
    expect(bang).toBeGreaterThan(swell!);
    expect(h.mobs).not.toContain(rim);
    expect(h.mobs).toContain(mid);
    expect(h.floe!.sunk).toBeNull();
  });
  it('다른 판의 놈은 건너뛰어 나를 따라온다', () => {
    const h = on(1);
    h.floe!.clashAt = Infinity;
    const [a, b] = h.floe!.plates;
    const m = addMob(h, 'wrig', { x: b!.x, y: b!.y }, createRng('w'));
    run(h, 5000);
    expect(gap(m, a!)).toBeLessThan(a!.r);
  });
});

describe('얼음에서만 나오는 둘', () => {
  it('배밀이는 비키면 제가 끝까지 미끄러져 빠진다', () => {
    const h = on(0);
    h.tame = false;
    addMob(h, 'belly', { x: 200, y: 260 }, createRng('b'));
    let warned = false;
    const seen = run(h, 7000, () => {
      warned ||= h.mobs[0]?.mode === 'wind';
      return warned ? { y: 1, run: true } : {};
    });
    expect(seen.some((e) => e.type === 'hurt')).toBe(false);
    expect(plops(seen)).toBe(1);
  });
  it('쿵이가 찍은 자리는 살얼음이 된다', () => {
    const h = on(0);
    h.tame = false;
    addMob(h, 'thud', { x: 200, y: 260 }, createRng('b'));
    const seen = run(h, 7000, () => ({ x: h.me.x < 380 ? 1 : 0 }));
    expect(seen.some((e) => e.type === 'stomp')).toBe(true);
    expect(h.floe!.thin.length).toBeGreaterThan(0);
  });
});

describe('갈고리 곰', () => {
  const alone = () => {
    const h = on(2);
    h.tame = false;
    h.pets = [];
    return h;
  };
  const bear = (h: Horde) => h.mobs.find((m) => m.kind === 'boss')!;
  it('갈고리를 비키면 곰이 끌려가 풍덩하고 체력의 3할을 잃은 뒤 딴 데로 나온다', () => {
    const h = alone();
    h.floe!.bear!.last = 'sweep';
    const seen = run(h, 7000, () =>
      ['hook', 'throw'].includes(h.floe!.bear!.does) ? { x: 1, run: true } : {},
    );
    const did = seen.flatMap((e) => (e.type === 'bear' ? [e.what] : []));
    expect(did).toContain('dunk');
    expect(did).toContain('climb');
    expect(seen.some((e) => e.type === 'hurt')).toBe(false);
    expect(bear(h).hp).toBeCloseTo(BEAR.hp * 0.7, 5);
    expect(dry(h.floe!, bear(h))).toBe(true);
  });
  it('물가까지 밀리면 등을 보이며 버티고, 그때는 가볍게 쳐도 빠진다', () => {
    const h = alone();
    const m = bear(h);
    h.floe!.bear!.until = 1e9;
    Object.assign(m, { x: 280, y: 440 });
    Object.assign(h.me, { x: 280, y: 385 });
    const seen = run(h, 1500, heavy(SWORD.charge + 60, { aim: Math.PI / 2 }));
    expect(seen.some((e) => e.type === 'bear' && e.what === 'teeter')).toBe(true);
    expect(h.floe!.bear!.does).toBe('teeter');
    h.me.combo = 0;
    const next = run(h, 200, (t) => ({ attack: t === 0, aim: Math.PI / 2 }));
    expect(next.some((e) => e.type === 'bear' && e.what === 'dunk')).toBe(true);
  });
  it('그냥 때리기만 해도 이긴다', () => {
    const h = alone();
    h.hurt = 0;
    const seen = run(h, 90000, (t) => {
      const m = bear(h);
      const far = gap(m, h.me);
      const go = m.x > -500 && far > 60;
      return {
        x: go ? (m.x - h.me.x) / far : 0,
        y: go ? (m.y - h.me.y) / far : 0,
        attack: Math.floor(t / 300) !== Math.floor((t - DT) / 300),
      };
    });
    expect(h.over).toBe('won');
    expect(seen.length).toBeGreaterThan(0);
  });
});

describe('빠져도 진 것이 아니다', () => {
  it('큰 짓에 밀려 빠지면 펫이 건지고 체력 하나만큼만 잃는다', () => {
    const h = on(0);
    Object.assign(h.me, { x: 400, y: 260, hp: 5 });
    shoveMe(h, 0, 100);
    const seen = run(h, 1500);
    expect(seen.map((e) => e.type)).toContain('sunk');
    expect(seen.map((e) => e.type)).toContain('saved');
    expect(h.me.hp).toBe(1);
    expect(h.over).toBeNull();
    expect(dry(h.floe!, h.me)).toBe(true);
    expect(h.me.safe).toBeGreaterThan(h.t);
    expect(h.floe!.coldUntil - h.t).toBeLessThan(SAVE.cold);
  });
  it('졸개에게 맞아도 안 밀린다', () => {
    const h = on(0);
    h.tame = false;
    addMob(h, 'wrig', { x: 320, y: 260 }, createRng('w'));
    const at = { x: h.me.x, y: h.me.y };
    const seen = run(h, 6000);
    expect(seen.some((e) => e.type === 'hurt')).toBe(true);
    expect(gap(h.me, at)).toBeLessThan(2);
  });
});

it('엎기만 하는 서툰 손으로 첫 방과 둘째 방을 비운다', () => {
  for (const room of [0, 1] as const) {
    const h = startIce(room, createRng(`all${room}`), 36);
    run(h, 120000, (t) => ({ attack: t % 1400 < DT, held: t % 1400 < 900 }));
    expect([room, isClear(h), h.over]).toEqual([room, true, null]);
  }
});
