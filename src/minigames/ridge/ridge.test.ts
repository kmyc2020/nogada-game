import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import {
  BALL,
  edgeAt,
  far,
  KINDS,
  ROOMS,
  startRidge,
  stepRidge,
  topSpeed,
  turnOf,
  type Ridge,
  type RidgeEvent,
  type RidgeInput,
  type RidgeRoom,
} from './ball';
import { needOf, PIECES } from './giant';

const STILL: RidgeInput = { x: 0, y: 0, kick: false };
const DT = 1000 / 60;
/** 가까운 붙일 것을 따라가다, 다 크면 울타리나 거인에게. 제 자리와 남의 자리를 0.25초 늦게 안다 */
function hand(s: Ridge): RidgeInput {
  const { w, gate } = ROOMS[s.room];
  const b = s.giant;
  const prey = s.foes
    .filter((f) => s.r >= KINDS[f.kind].need && edgeAt(s.room, f).left > 45)
    .sort((a, c) => far(a, s) - far(c, s))[0];
  const goal =
    gate && s.r >= gate
      ? { x: w / 2, y: -40 }
      : b?.loose[0]
        ? b.loose[0]
        : b && s.r >= needOf(b) + 2
          ? b
          : (prey ?? { x: w / 2, y: ROOMS[s.room].h / 2 });
  const { left, out } = edgeAt(s.room, s);
  const d = Math.max(1, far(goal, s));
  let [x, y] = [(goal.x - s.x) / d, (goal.y - s.y) / d];
  // 벼랑으로 빠르게 가면 돌린다
  const rush = s.vx * out.x + s.vy * out.y;
  if (left < 30 + (rush > 0 ? (rush * rush) / (2 * turnOf(s.r)) + rush * 0.25 : 0)) {
    x = -out.x;
    y = -out.y;
  }
  return { x, y, kick: false };
}
function play(room: RidgeRoom, seed: string, limit = 180) {
  const rng = createRng(seed);
  const s = startRidge(room, rng);
  const late: RidgeInput[] = [];
  const all: RidgeEvent[] = [];
  while (!s.over && s.t < limit * 1000) {
    late.push(hand(s));
    all.push(...stepRidge(s, late.length > 15 ? late.shift()! : STILL, DT, rng));
  }
  return { s, all };
}

describe('눈보라 능선', () => {
  it('클수록 느리고 잘 안 꺾인다', () => {
    expect(topSpeed(100)).toBeLessThan(topSpeed(30));
    expect(turnOf(100)).toBeLessThan(turnOf(30) / 2);
  });
  it('작을 때 튕겨 나온 쿵이를 커져서 돌아와 붙인다', () => {
    const rng = createRng('a');
    const meet = (r: number) => {
      const s = startRidge(1, rng);
      s.r = r;
      s.foes = [{ ...s.foes[0]!, kind: 'thud', x: s.x, y: s.y - r - 60, mode: 'idle', rest: 1e9 }];
      const out: RidgeEvent[] = [];
      for (let i = 0; i < 90; i++) out.push(...stepRidge(s, { x: 0, y: -1, kick: false }, DT, rng));
      return { s, out };
    };
    const small = meet(30);
    expect(small.out.some((e) => e.type === 'small' && e.what === 'thud')).toBe(true);
    expect(small.s.foes.some((f) => f.kind === 'thud')).toBe(true);
    const big = meet(60);
    expect(big.out.some((e) => e.type === 'stick' && e.what === 'thud')).toBe(true);
    expect(big.s.r).toBeGreaterThan(65);
  });
  it.each([0, 1, 2] as const)(
    '손을 놓고 있으면 바람 없는 벼랑 끝에서 안 떨어진다 (%i번 방)',
    (room) => {
      const rng = createRng('edge');
      const s = startRidge(room, rng);
      s.foes = [];
      s.giant = null;
      s.gust.at = 1e9;
      s.r = 100;
      s.x = ROOMS[room].w - 60;
      s.y = ROOMS[room].h / 2;
      s.vx = 150;
      for (let i = 0; i < 240; i++) stepRidge(s, STILL, DT, rng);
      expect(s.falls).toBe(0);
    },
  );
  it('벼랑에 떨어지면 덩이만 잃고 다시 선다. 붙었던 거인의 머리는 꼭대기에 남는다', () => {
    const rng = createRng('fall');
    const s = startRidge(2, rng);
    s.giant!.on = ['chest', 'legs'];
    s.stuck = [{ what: 'head', n: [1, 0, 0], size: PIECES.head.r }];
    s.r = 70;
    s.x = 670;
    s.y = 340;
    const out: RidgeEvent[] = [];
    for (let i = 0; i < 90; i++) out.push(...stepRidge(s, { x: 1, y: 0, kick: i === 0 }, DT, rng));
    expect(out.map((e) => e.type)).toEqual(expect.arrayContaining(['fall', 'back']));
    expect(s.r).toBeLessThan(BALL.start + 12);
    expect(edgeAt(2, s).left).toBeGreaterThan(0);
    expect(s.giant!.loose.map((p) => p.id)).toEqual(['head']);
  });
  it.each([0, 1, 2] as const)('0.25초 늦은 손도 끝낸다 (%i번 방)', (room) => {
    const runs = ['a', 'b', 'c', 'd', 'e', 'f'].map((seed) => play(room, seed));
    for (const { s } of runs) expect(s.over).toBe(true);
  });
});
