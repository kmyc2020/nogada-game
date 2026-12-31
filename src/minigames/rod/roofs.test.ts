/** 지붕 위의 막둥이(jobs/rod.md §8 걸음 1·2) */
import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import { IDLE, type RodInput } from './hook';
import {
  blocked,
  catchable,
  DOCK,
  ground,
  LAND,
  one,
  openRoofs,
  ROOFS,
  stepRoofs,
  type Kind,
  type Roofs,
} from './roofs';

const DT = 1000 / 60;
const rng = createRng('rod', 1);
const run = (s: Roofs, ms: number, input: Partial<RodInput> = {}) => {
  for (let t = 0; t < ms; t += DT) stepRoofs(s, { ...IDLE, ...input }, rng, DT);
};
/** 그 자리에 세워 그쪽으로 톡 */
function hook(s: Roofs, x: number, y: number, kind: Kind, wait = 1200, roof: number | null = null) {
  Object.assign(s.me, { x, y });
  s.roof = roof;
  s.hop = null;
  const o = s.things.filter((q) => q.kind === kind && catchable(s).some((c) => c.id === q.id))[0]!;
  const point = Math.atan2(o.y - y, o.x - x);
  stepRoofs(s, { ...IDLE, point, hook: true, held: true }, rng, DT);
  stepRoofs(s, { ...IDLE, point }, rng, DT);
  run(s, wait);
  return o;
}

describe('지붕 마을', () => {
  it('이웃한 지붕끼리는 가까운 용마루가 줄 안에 있다', () => {
    const ends = ROOFS.map((o) =>
      [16, o.w / 2, o.w - 16].map((x) => ({ x: o.x + x, y: o.y + 26 })),
    );
    for (const [i, a] of ends.entries()) {
      const near = Math.min(
        ...ends.flatMap((b, j) =>
          i === j ? [] : b.flatMap((q) => a.map((p) => Math.hypot(p.x - q.x, p.y - q.y))),
        ),
      );
      expect(near).toBeLessThanOrEqual(240);
    }
  });
  it('용마루에 걸면 지붕에 내려서고, 가장자리를 넘으면 빈 땅에 내려온다', () => {
    const s = openRoofs();
    hook(s, 200, 260, 'ridge');
    expect(s.roof).toBe(0);
    run(s, 1500, { x: -1 });
    expect(s.roof).toBeNull();
    expect(blocked(s.me.x, s.me.y)).toBe(false);
  });
  it('어디로 뛰어내려도 벽 안이 아니다', () => {
    for (const [i, r] of ROOFS.entries())
      for (let k = 0; k < 12; k++) {
        const s = openRoofs();
        Object.assign(s.me, { x: r.x + r.w / 2, y: r.y + 45 });
        s.roof = i;
        const a = (k / 12) * Math.PI * 2;
        for (let t = 0; t < 2500 && s.roof !== null; t += DT)
          stepRoofs(s, { ...IDLE, x: Math.cos(a), y: Math.sin(a) }, rng, DT);
        run(s, 400);
        expect(blocked(s.me.x, s.me.y)).toBe(false);
      }
    const g = ground({ x: 450, y: 700 });
    expect(blocked(g.x, g.y)).toBe(false);
  });
  it('빨래는 나를 덮고, 감은 손에 들고, 닭은 지붕에 앉는다', () => {
    const s = openRoofs();
    hook(s, 320, 240, 'laundry', 500);
    expect(s.t - s.blind).toBeLessThan(800);
    hook(s, 440, 270, 'persimmon', 2200);
    expect(s.things[s.hand!]!.kind).toBe('persimmon');
    const yard = openRoofs();
    const hen = hook(yard, 180, 500, 'chicken', 4400);
    expect(hen.mode).toBe('perch');
    run(yard, 6000);
    expect(hen.mode).toBe('rest');
  });
  it('손에 든 감을 치면 앞사람 얼굴에서 터진다', () => {
    const s = openRoofs();
    hook(s, 440, 270, 'persimmon', 2200);
    const man = one(s, 'seller');
    Object.assign(man, { x: 400, y: 508, at: s.t + 9999 });
    Object.assign(s.me, { x: 300, y: 500 });
    stepRoofs(s, { ...IDLE, attack: true, point: 0 }, rng, DT);
    run(s, 700);
    expect(man.splat).toBeGreaterThan(0);
  });
  it('모자를 낚으면 내 머리에, 두부 여섯이 굴러간다', () => {
    const s = openRoofs();
    hook(s, 300, 440, 'hat');
    expect(s.hatOn).toBe(true);
    expect(s.things.filter((o) => o.kind === 'tofu')).toHaveLength(6);
  });
  it('까치집은 잠시 뒤 까치가 되찾아 간다', () => {
    const s = openRoofs();
    const nest = hook(s, 768, 176, 'nest', 1200, 2);
    expect(s.coins).toBe(3);
    run(s, 3500);
    expect(nest.mode).toBe('rest');
  });
  it('풍경에 매달렸다 내리고, 연은 나를 E 지붕에 떨군다', () => {
    const s = openRoofs();
    hook(s, 560, 262, 'chime', 700);
    expect(s.hang).not.toBeNull();
    run(s, 2500);
    expect(s.hang).toBeNull();
    expect(blocked(s.me.x, s.me.y)).toBe(false);
    hook(s, 200, 150, 'kite', 3400, 0);
    expect(s.roof).toBe(4);
  });
  it('부채를 낚으면 쫓아오고, 세 번 피하면 배가 부르고, 배에 닿으면 숨는다', () => {
    const s = openRoofs();
    hook(s, 700, 500, 'fan', 300);
    expect(s.neoksal.mode).toBe('blank');
    // 지붕을 옮겨 다닌다
    let t = 0;
    for (let i = 0; !s.boat && t < 60_000; i++) {
      const to = i % 2 ? 4 : 3;
      hook(s, ROOFS[to]!.x + 60, ROOFS[to]!.y + 160, 'ridge', 3000);
      t += 3000;
    }
    expect(s.boat).toBe(true);
    Object.assign(s.me, { x: DOCK.x, y: DOCK.y - 10 });
    s.roof = null;
    s.hop = null;
    s.hang = null;
    run(s, 9000);
    expect(s.done).toBe(true);
  });
  it('아무 부채도 안 낚아도 90초면 넉살이 온다', () => {
    const s = openRoofs();
    run(s, 91_000);
    expect(s.neoksal.mode).not.toBe('stand');
  });
  it('마구 눌러도 얼거나 땅 밖으로 나가지 않는다', () => {
    for (const seed of ['a', 'b', 'c', 'd']) {
      const s = openRoofs();
      const dice = createRng(seed, 1);
      let input: RodInput = { ...IDLE };
      for (let i = 0; i < 60 * 90; i++) {
        if (i % 14 === 0) {
          const a = dice.next() * 6.28;
          const held = dice.next() < 0.5;
          input = {
            x: Math.cos(a),
            y: Math.sin(a),
            run: dice.next() < 0.3,
            dash: dice.next() < 0.1,
            attack: dice.next() < 0.3,
            hook: held && !input.held,
            held,
            point: dice.next() < 0.5 ? dice.next() * 6.28 : null,
          };
        }
        stepRoofs(s, input, dice, DT);
        input = { ...input, hook: false, dash: false, attack: false };
        expect(Number.isFinite(s.me.x + s.me.y)).toBe(true);
        expect(s.me.x).toBeGreaterThanOrEqual(0);
        expect(s.me.x).toBeLessThanOrEqual(LAND.width);
        s.events = [];
        if (s.done) break;
      }
      if (s.roof === null && !s.hop && !s.hang && !s.hook.line)
        expect(blocked(s.me.x, s.me.y, 5)).toBe(false);
    }
  });
});

describe('마을의 길', () => {
  it('땅 어디에서든 나루까지 걸어갈 수 있다', () => {
    const step = 4;
    const key = (x: number, y: number) => `${x},${y}`;
    const seen = new Set<string>();
    const start = ground(DOCK);
    const list = [{ x: Math.round(start.x / step) * step, y: Math.round(start.y / step) * step }];
    while (list.length > 0) {
      const { x, y } = list.pop()!;
      if (seen.has(key(x, y)) || blocked(x, y)) continue;
      seen.add(key(x, y));
      for (const [a, b] of [
        [step, 0],
        [-step, 0],
        [0, step],
        [0, -step],
      ] as const)
        list.push({ x: x + a, y: y + b });
    }
    const cut: string[] = [];
    for (let x = 0; x <= LAND.width; x += step)
      for (let y = 0; y <= LAND.height; y += step)
        if (!blocked(x, y) && !seen.has(key(x, y))) cut.push(key(x, y));
    expect(seen.size).toBeGreaterThan(1000);
    expect(cut).toEqual([]);
  });
});
