/** 달래와 씨름꾼 쫓아내기의 규칙(jobs/brawl.md §5) */
import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import {
  BRAWL,
  startBrawl,
  stepBrawl,
  type Brawl,
  type BrawlEvent,
  type BrawlInput,
} from './brawl';

import { LESSONS, startDrill, stepDrill } from './drill';

const DT = 1000 / 60;
const STILL: BrawlInput = { move: { x: 0, y: 0 }, cursor: null, hit: false, roll: false };
const far = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);
type Hand = (s: Brawl, n: number) => Partial<BrawlInput>;
function play(hand: Hand, wide = false, limit = 180) {
  const s = wide ? startBrawl(560, 300) : startBrawl(340, 400);
  const rng = createRng('brawl');
  const seen: BrawlEvent[] = [];
  let ms = 0;
  for (let n = 0; !s.over && ms < limit * 1000; n++, ms += DT)
    seen.push(...stepBrawl(s, { ...STILL, ...hand(s, n) }, DT, rng));
  return { s, seen, sec: ms / 1000 };
}
/** 가장 가까운 놈에게 걸어가 느긋하게 친다. 비키지 않는다 */
const clumsy =
  (toDallae: boolean, bats = true): Hand =>
  (s, n) => {
    const foe = s.foes
      .filter((f) => ['walk', 'wind', 'dizzy', 'charge'].includes(f.mode))
      .sort((a, b) => far(a, s.me) - far(b, s.me))[0];
    const ball = s.foes.some((f) => f.mode === 'back');
    if (ball) return { hit: bats && n % 25 === 0 };
    const plug = s.foes.find((f) => f.mode === 'stuck');
    if (plug) return { move: { x: 0, y: s.me.y > 80 ? -1 : 0 }, hit: n % 20 === 0 };
    if (!foe) return {};
    const d = far(foe, s.me);
    const go = d > 60 ? { x: (foe.x - s.me.x) / d, y: (foe.y - s.me.y) / d } : { x: 0, y: 0 };
    const aim = toDallae && foe.mode === 'dizzy' && d < 80;
    return {
      move: go,
      cursor: aim ? { x: s.dallae.x + 14, y: s.dallae.y } : null,
      hit: n % 25 === 0,
    };
  };

describe('달래와 씨름꾼 쫓아내기', () => {
  it.each([false, true])('느리고 안 비키는 손도 달래에게 보내면 끝난다(가로 %s)', (wide) => {
    // 사람은 봇의 두세 배 걸린다
    const { s, seen, sec } = play(clumsy(true), wide);
    expect(s.over).toBe(true);
    expect(sec).toBeGreaterThan(20);
    expect(sec).toBeLessThan(150);
    expect(seen.filter((e) => e.type === 'clang' && e.last).length).toBeGreaterThanOrEqual(3);
    // 맏형과는 네 번 오간다
    expect(s.best).toBeGreaterThanOrEqual(4);
  });
  it('되돌아온 놈을 한 번도 못 쳐도 끝난다', () => {
    const { s, seen } = play(clumsy(true, false));
    expect(seen.some((e) => e.type === 'miss')).toBe(true);
    expect(s.over).toBe(true);
  });
  it('겨누지 않고 치기만 해도 언젠가는 끝난다', () => {
    expect(play(clumsy(false), false, 900).s.over).toBe(true);
  });
  it('배치기는 예고가 있고, 비키면 벽에 박고 어질하다', () => {
    const { seen } = play(
      (s) => {
        const f = s.foes.find((x) => x.mode === 'charge');
        const side = f ? { x: -Math.sin(f.dir), y: Math.cos(f.dir) } : { x: 0, y: 0 };
        return { move: side, roll: !!f };
      },
      false,
      40,
    );
    expect(seen.some((e) => e.type === 'dizzy' && e.by === 'wall')).toBe(true);
  });
  it('맏형은 문에 끼고, 달래와 번갈아 밀어야 나간다', () => {
    const { seen } = play(clumsy(true));
    const pushes = seen.filter((e) => e.type === 'push');
    expect(seen.filter((e) => e.type === 'stuck')).toHaveLength(1);
    expect(pushes.filter((e) => e.by === 'dallae')).toHaveLength(BRAWL.stuck);
  });
  it('무거운 놈은 바로 문으로 보내도 버틴다', () => {
    const s = startBrawl(340, 400, 2);
    const rng = createRng('b');
    for (let i = 0; i < 150; i++) stepBrawl(s, STILL, DT, rng);
    const foe = s.foes[0]!;
    Object.assign(foe, { mode: 'dizzy', at: s.t - 400, x: 170, y: 250 });
    [s.me.x, s.me.y] = [170, 310];
    [s.dallae.x, s.dallae.y] = [60, 340];
    stepBrawl(s, { ...STILL, hit: true }, DT, rng);
    expect(foe.to).toBe('door');
    for (let i = 0; i < 90; i++) stepBrawl(s, STILL, DT, rng);
    expect(foe.mode).toBe('dizzy');
    expect(s.over).toBe(false);
  });
});

describe('싸움 앞의 연습', () => {
  const run = (
    hand: (s: Brawl, name: string, n: number) => Partial<BrawlInput>,
    w = 340,
    h = 400,
  ) => {
    const d = startDrill(w, h);
    const rng = createRng('drill');
    let n = 0;
    for (; !d.over && n < 60 * 120; n++)
      stepDrill(d, stepBrawl(d.s, { ...STILL, ...hand(d.s, LESSONS[d.step]!, n) }, DT, rng));
    return { d, sec: n / 60 };
  };
  it('시킨 대로 하면 다섯 가지를 다 배우고, 다치지 않는다', () => {
    for (const [w, h] of [
      [340, 400],
      [560, 300],
    ] as const) {
      const { d, sec } = run(
        (s, name, n) => {
          if (name === 'belly') return { move: { x: 0, y: -1 } };
          const side = s.w / 2 - s.me.x;
          if (name === 'stuck' && Math.abs(side) > 40)
            return { move: { x: Math.sign(side), y: 0 } };
          return clumsy(true)(s, n);
        },
        w,
        h,
      );
      expect(d.over).toBe(true);
      expect(d.s.falls).toBe(0);
      expect(sec).toBeLessThan(60);
    }
  });
  it('아무것도 안 하면 재촉하지 않고 첫째에서 기다린다', () => {
    const { d } = run(() => ({}));
    expect(d.step).toBe(0);
    expect(d.s.falls).toBe(0);
  });
  it('되돌아온 놈과 배치기는 내가 할 때까지 멈춰 있다', () => {
    const { d } = run((s, name, n) =>
      name === 'belly' || s.foes.some((f) => f.mode === 'back') ? {} : clumsy(true)(s, n),
    );
    expect(LESSONS[d.step]).toBe('rally');
    expect(d.s.falls).toBe(0);
  });
});
