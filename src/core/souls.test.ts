import { describe, expect, it } from 'vitest';
import {
  flow,
  gap,
  isFree,
  pour,
  startDeed,
  stepDeed,
  TUSK,
  wayOf,
  type Deed,
  type HandId,
  type SoulBody,
  type SoulEvent,
  type SoulId,
  type SoulWorld,
} from './souls';

/** 400 × 400의 빈 방. 몸은 번호대로 */
function room(list: Partial<SoulBody>[], at = { x: 200, y: 200 }) {
  const bodies = list.map(
    (b, i) => ({ id: i + 1, x: 0, y: 0, r: 12, big: false, still: false, ...b }) as SoulBody,
  );
  const hurt = new Map<number, number>();
  const flung: { id: number; dir: number; late: number }[] = [];
  const events: SoulEvent[] = [];
  const w: SoulWorld = {
    me: { ...at, r: 13 },
    bodies: () => bodies,
    open: (x, y, r) => x >= r && y >= r && x <= 400 - r && y <= 400 - r,
    hurt: (id, mul) => void hurt.set(id, (hurt.get(id) ?? 0) + mul),
    grip: () => {},
    move: (id, x, y) =>
      void Object.assign(
        bodies.find((b) => b.id === id)!,
        { x, y },
      ),
    fling: (id, dir, _speed, late = 0) => void flung.push({ id, dir, late }),
    stagger: () => {},
    tell: (e) => void events.push(e),
  };
  let t = 0;
  const run = (soul: SoulId, hand: HandId, dir: number, most = 3000): Deed => {
    const d = startDeed(w, soul, hand, dir, t);
    const idle = { tap: false, dash: false, mx: 0, my: 0 };
    for (const end = t + most; t < end && !isFree(d); t += 16) stepDeed(w, d, idle, t, 16);
    return d;
  };
  return { w, bodies, hurt, flung, events, run };
}

describe('떼는 순간의 쪽', () => {
  it('스틱이 가운데면 가까운 적 쪽, 밀었으면 스틱 쪽, 마우스가 먼저', () => {
    const { w } = room([
      { x: 300, y: 200 },
      { x: 200, y: 60 },
      { x: 180, y: 200, still: true },
    ]);
    expect(wayOf(w, { x: 0, y: 0 }, null, 2)).toBeCloseTo(0);
    expect(wayOf(w, { x: 0, y: 1 }, null, 2)).toBeCloseTo(Math.PI / 2);
    expect(wayOf(w, { x: 0, y: 1 }, -1, 2)).toBe(-1);
  });
});

describe('엄니', () => {
  it('300px에서 멈추고, 벽이면 그 앞에서 멈춘다', () => {
    const far = room([], { x: 50, y: 200 });
    far.run('tusk', 'club', 0);
    // 방망이는 1.4배까지 가지만 방이 끝난다
    expect(far.w.me.x).toBeGreaterThan(380);
    const short = room([], { x: 50, y: 200 });
    short.run('tusk', 'sword', 0);
    expect(short.w.me.x).toBeCloseTo(50 + TUSK.far, 0);
    expect(short.events.some((e) => e.type === 'flop')).toBe(false);
    const wall = room([], { x: 250, y: 200 });
    wall.run('tusk', 'sword', 0);
    expect(wall.events.some((e) => e.type === 'flop')).toBe(true);
  });
  it('붙은 셋이 벽에서 모두 두 대째를 맞고 차례로 떨어진다', () => {
    const r = room([
      { x: 240, y: 200 },
      { x: 270, y: 214 },
      { x: 300, y: 188 },
    ]);
    r.run('tusk', 'sword', 0);
    expect([...r.hurt.values()]).toEqual([2, 2, 2]);
    expect(r.events.find((e) => e.type === 'slam')).toMatchObject({ n: 3 });
    expect(r.flung.map((f) => f.late)).toEqual([70, 115, 160]);
    // 붙은 채로 벽까지 왔다
    for (const b of r.bodies) expect(b.x).toBeGreaterThan(340);
  });
  it('바위에도 박히고, 이마에 붙는 것은 여덟까지다', () => {
    const many = Array.from({ length: 10 }, (_, i) => ({ x: 150 + i * 14, y: 200 + (i % 3) * 8 }));
    const r = room([...many, { x: 370, y: 200, r: 20, still: true }], { x: 100, y: 200 });
    r.run('tusk', 'sword', 0);
    expect(r.events.find((e) => e.type === 'slam')).toMatchObject({ n: 8, still: 11 });
  });
  it('달리는 동안은 안 맞고, 끝나면 맞는다', () => {
    const { w } = room([]);
    const d = startDeed(w, 'tusk', 'sword', 0, 0);
    expect(d.safe).toBe(true);
    const idle = { tap: false, dash: false, mx: 0, my: 0 };
    for (let t = 0; t < 1500; t += 16) stepDeed(w, d, idle, t, 16);
    expect([d.safe, d.stage]).toEqual([false, 'done']);
  });
  it('비스듬한 벽은 벽을 따라 미끄러진다', () => {
    const r = room([], { x: 60, y: 30 });
    r.run('tusk', 'sword', -0.2);
    expect(r.w.me.x).toBeGreaterThan(300);
  });
});

describe('혀', () => {
  it('⑩ 벽으로 날아가 벽 안에 안 박힌다', () => {
    const r = room([], { x: 300, y: 200 });
    r.run('tongue', 'sword', 0);
    expect(r.w.me.x).toBeGreaterThan(370);
    expect(r.w.me.x).toBeLessThanOrEqual(387);
  });
  it('가벼운 것은 코앞으로 끌려오고 뱉으면 날아간다', () => {
    const r = room([{ x: 320, y: 205 }]);
    const d = r.run('tongue', 'sword', 0);
    expect(d.stage).toBe('hold');
    expect(gap(r.w.me, r.bodies[0]!)).toBeLessThan(40);
    stepDeed(r.w, d, { tap: true, dash: false, mx: 0, my: -1 }, 900, 16);
    expect(r.flung[0]!.dir).toBeCloseTo(-Math.PI / 2);
    expect(d.stage).toBe('done');
  });
  it('⑪ 창은 셋까지 꿰어 부채꼴로 뱉는다', () => {
    const r = room([250, 280, 310, 340].map((x) => ({ x, y: 200 })));
    const d = r.run('tongue', 'spear', 0);
    expect(d.stuck).toEqual([1, 2, 3]);
    stepDeed(r.w, d, { tap: true, dash: false, mx: 1, my: 0 }, 900, 16);
    expect(new Set(r.flung.map((f) => f.dir)).size).toBe(3);
  });
  it('보스에게는 내가 날아가고 닿은 뒤에도 잠깐은 안 맞는다', () => {
    const r = room([{ x: 340, y: 200, r: 30, big: true }]);
    const d = r.run('tongue', 'sword', 0);
    expect(gap(r.w.me, r.bodies[0]!)).toBeLessThan(50);
    expect(d.safe).toBe(true);
    expect(r.hurt.get(1)).toBeCloseTo(1.1);
  });
  it('허탕이면 혀가 늘어진다', () => {
    const r = room([], { x: 100, y: 200 });
    const d = r.run('tongue', 'sword', 0);
    expect(d.stage).toBe('flop');
  });
});

describe('비늘', () => {
  it('⑫ 물길 위의 졸개가 마르기 전에 끝에 모인다', () => {
    const r = room(
      [120, 150, 180, 210].map((x, i) => ({ x, y: 200 + (i % 2) * 10 })),
      { x: 90, y: 200 },
    );
    const s = pour(r.w, 'club', 0, 1, 0);
    const end = s.path.at(-1)!;
    let live = [s];
    for (let t = 0; t < 3400; t += 16) live = flow(r.w, live, t, 16);
    for (const b of r.bodies) expect(gap(b, end)).toBeLessThan(26);
    expect([...r.hurt.values()]).toEqual([1, 1, 1, 1]);
    expect(flow(r.w, live, 3600, 16)).toHaveLength(0);
  });
  it('벽과 바위에서 끊긴다', () => {
    const r = room([{ x: 200, y: 200, r: 25, still: true }], { x: 90, y: 200 });
    expect(pour(r.w, 'sword', 0, 1, 0).path.at(-1)!.x).toBeLessThan(175);
  });
});
