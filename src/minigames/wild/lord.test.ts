/** 멧돼지의 머리(M9-96): 귀로 알고, 곧게 들이받고, 무서우면 달아난다 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../../data';
import { canStand, type Point } from '../../world/walk';
import { fieldWalk } from '../field/map';
import { makePoles, NEST, STOPS } from './forest';
import {
  flip,
  hurt,
  isHunting,
  LORD,
  LOUD,
  makeLord,
  setMode,
  settle,
  stepLord,
  type Lord,
  type LordEvent,
  type LordWorld,
  type Noise,
} from './lord';

const map = getGameData().fields.fields.find((f) => f.id === 'field.bamboo')!;
const walk = fieldWalk(map, 20, true);
const solid = fieldWalk(map, 14);
const DT = 1 / 60;
const world = (me: Point, act: 1 | 2 | 3 = 2): LordWorld => ({
  walk,
  solid,
  poles: makePoles(),
  noises: [],
  me: { ...me, up: false, mouth: false },
  act,
});
/** sec초. each가 그때그때의 소리와 내 자리를 정한다 */
function run(l: Lord, w: LordWorld, sec: number, each: (t: number) => Noise[] = () => []) {
  const seen: LordEvent[] = [];
  for (let n = 0; n < sec * 60; n++) {
    w.noises = each(n * DT);
    seen.push(...stepLord(l, w, DT));
  }
  return seen;
}
const types = (seen: LordEvent[]) => seen.map((e) => e.type);

describe('소리를 듣는 멧돼지', () => {
  it('가만히 서 있으면 30px 옆을 지나가도 모른다', () => {
    const l = makeLord({ x: 460, y: 700 }, 2);
    const w = world({ x: 530, y: 730 });
    let least = 1e9;
    for (let n = 0; n < 600; n++) {
      stepLord(l, w, DT);
      least = Math.min(least, Math.hypot(l.x - w.me.x, l.y - w.me.y));
    }
    expect(least).toBeLessThan(45);
    expect(l.mode).toBe('busy');
  });
  it('첫 소리에 갸웃하고, 멈추면 그 앞까지 와서 킁킁대다 돌아간다', () => {
    const l = makeLord({ x: 610, y: 700 }, 2);
    const w = world({ x: 610, y: 790 });
    const seen = run(l, w, 12, (t) => (t < 0.3 ? [{ ...w.me, reach: LOUD.walk }] : []));
    expect(types(seen)).toContain('huh');
    expect(types(seen)).not.toContain('scrape');
    expect(l.mode).toBe('busy');
  });
  it('두 번째 소리에 쫓는다', () => {
    const l = makeLord({ x: 610, y: 700 }, 2);
    const w = world({ x: 610, y: 850 });
    const seen = run(l, w, 3, (t) => (t < 0.1 || t > 1.8 ? [{ ...w.me, reach: LOUD.run }] : []));
    expect(types(seen)).toContain('scrape');
  });
  it('돌진은 1초에 40도 넘게 꺾지 않고, 받으면 알린다', () => {
    const l = makeLord({ x: 610, y: 640 }, 2);
    const w = world({ x: 610, y: 860 });
    l.ear = { ...w.me };
    l.dir = Math.PI / 2;
    setMode(l, 'charge');
    let most = 0;
    let gored = false;
    for (let n = 0; n < 90 && !gored; n++) {
      const was = l.dir;
      w.noises = [{ x: 750, y: 800, reach: 999 }];
      gored = stepLord(l, w, DT).some((e) => e.type === 'gore');
      if (l.mode === 'charge') most = Math.max(most, Math.abs(l.dir - was) / DT);
    }
    expect((most * 180) / Math.PI).toBeLessThanOrEqual(40.001);
    const b = makeLord({ x: 610, y: 640 }, 2);
    b.ear = { ...w.me };
    b.dir = Math.PI / 2;
    setMode(b, 'charge');
    expect(types(run(b, w, 1))).toContain('gore');
  });
  it('굵은 대나무를 들이받으면 부러뜨리고 멎는다', () => {
    const l = makeLord({ x: 640, y: 740 }, 2);
    const w = world({ x: 640, y: 980 });
    l.ear = { ...w.me };
    l.dir = Math.PI / 2;
    setMode(l, 'charge');
    const seen = run(l, w, 1);
    expect(seen).toContainEqual({ type: 'crash', pole: 10 });
    expect(w.poles[10]!.broken).toBe(true);
    expect(l.mode).toBe('dazed');
  });
  it('자리 넷을 막힘없이 돈다', () => {
    const l = makeLord(STOPS[0], 0);
    const w = world({ x: 480, y: 1400 });
    const been = new Set<number>();
    for (let n = 0; n < 180 * 60; n++) {
      stepLord(l, w, DT);
      if (l.stay > 1) been.add(l.stop);
      expect(canStand(walk.def, l.x, l.y, 6)).toBe(true);
    }
    expect([...been].sort()).toEqual([0, 1, 2, 3]);
  });
  it('쫓다가도 숨죽이고 있으면 놓친다', () => {
    const l = makeLord({ x: 610, y: 700 }, 2);
    const w = world({ x: 820, y: 860 });
    l.ear = { x: 610, y: 800 };
    l.quiet = 0;
    setMode(l, 'scrape');
    expect(types(run(l, w, 12))).toContain('lost');
  });
  it('뒤집히면 두 배로 아프고, 체력은 4분의 1 아래로 안 내려가며 둥지로 절뚝인다', () => {
    const l = makeLord({ x: 610, y: 700 }, 2);
    expect(flip(l)).toBe(true);
    expect(hurt(l, 50)).toBe(100);
    for (let i = 0; i < 9; i++) hurt(l, 50);
    expect(l.hp).toBeGreaterThanOrEqual(LORD.max * LORD.floor);
    expect(l.mode).toBe('limp');
    expect(types(run(l, world({ x: 480, y: 1400 }), 12))).toContain('home');
    expect(Math.hypot(l.x - NEST.x, l.y - NEST.y)).toBeLessThan(6);
  });
});

describe('셋째 장면: 달아나는 멧돼지', () => {
  it('흰 범 앞에서 1.2초 굳었다가 튄다', () => {
    const l = makeLord({ x: 610, y: 700 });
    setMode(l, 'meet');
    const w = { ...world({ x: 480, y: 940 }, 3), tiger: { x: 520, y: 930 } };
    const seen = types(run(l, w, 4)).filter((t) => t !== 'step');
    expect(seen).toEqual(['freeze', 'bolt']);
    expect(Math.hypot(l.x - 520, l.y - 930)).toBeGreaterThan(200);
  });
  it('세 번 막으면 눕는다. 안 막아도 45초면 눕는다', () => {
    const l = makeLord({ x: 610, y: 700 });
    l.goal = { x: 800, y: 400 };
    setMode(l, 'bolt');
    const w = { ...world({ x: 610, y: 900 }, 3), tiger: null };
    let blocked = 0;
    for (let n = 0; n < 60 * 20 && l.mode !== 'belly'; n++) {
      // 늘 가는 쪽 앞을 막아선다
      if (l.mode === 'bolt' && l.t > 0.35)
        Object.assign(w.me, { x: l.x + Math.cos(l.dir) * 80, y: l.y + Math.sin(l.dir) * 80 });
      blocked += stepLord(l, w, DT).filter((e) => e.type === 'blocked').length;
    }
    expect(blocked).toBe(3);
    expect(l.mode).toBe('belly');
    const free = makeLord({ x: 610, y: 700 });
    free.goal = { x: 800, y: 400 };
    setMode(free, 'bolt');
    const far = { ...world({ x: 480, y: 1450 }, 3), tiger: null };
    run(free, far, 46);
    expect(free.mode).toBe('belly');
  });

  it('받고 나면 돌아선다: 5초쯤은 곁에서 뛰어도 다시 덮치지 않는다', () => {
    const l = makeLord({ x: 480, y: 700 }, 1);
    settle(l, 1);
    const w = world({ x: 480, y: 760 }, 1);
    const seen = run(l, w, 5, () => [{ ...w.me, reach: LOUD.run }]);
    expect(types(seen)).not.toContain('scrape');
    expect(isHunting(l)).toBe(false);
  });
});
