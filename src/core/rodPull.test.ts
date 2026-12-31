/** 낚싯바늘(jobs/rod.md §8 걸음 1): 가벼우면 오고, 나만 하면 휘두르고, 무거우면 내가 간다 */
import { describe, expect, it } from 'vitest';
import { aimFor, cast, ROD, stepLine, type Catch, type Heft, type PullWorld } from './pull';

const DEG = Math.PI / 180;
const at = (id: number, deg: number, far: number, heft: Heft = 'light', r = 8): Catch => ({
  id,
  r,
  heft,
  x: Math.cos(deg * DEG) * far,
  y: Math.sin(deg * DEG) * far,
});
/** 원점에서 오른쪽으로 던져 끝까지. 다른 것들은 휘두름에 닿은 것을 센다 */
function pull(target: Catch | null, lean = { mx: 0, my: 0 }, others: Catch[] = []) {
  const me = { x: 0, y: 0, r: 11 };
  const flung: number[] = [];
  const swept = new Set<number>();
  const list = target ? [target] : [];
  const w: PullWorld = {
    me,
    half: 6,
    mouth: 30,
    catches: () => list,
    open: () => true,
    move: (id, p) =>
      Object.assign(
        list.find((c) => c.id === id)!,
        { x: p.x, y: p.y },
      ),
    moveMe: (p) => (Object.assign(me, p), true),
    rod: {
      sweep: (p, r) => {
        for (const o of others) if (Math.hypot(o.x - p.x, o.y - p.y) < r + o.r) swept.add(o.id);
      },
      fling: (_id, dir) => flung.push(dir),
    },
  };
  const l = cast(me, 0, 230, 620, 0);
  const log: string[] = [];
  let t = 0;
  for (; t < 4000 && l.stage !== 'done'; t += 1000 / 60) {
    const e = stepLine(l, w, t, 1000 / 60, lean);
    if (e !== 'none') log.push(e);
  }
  return { me, target, log, flung, swept, t };
}

describe('낚싯바늘', () => {
  it('앞 60도 밖은 저절로 안 잡고, 안에서는 가깝고 똑바른 것부터', () => {
    const cone = 60 * DEG;
    const o = { x: 0, y: 0 };
    expect(aimFor(o, 0, cone, 230, [at(1, 61, 100), at(2, -70, 60)])).toBeNull();
    expect(aimFor(o, 0, cone, 230, [at(1, 59, 100)])?.id).toBe(1);
    expect(aimFor(o, 0, cone, 230, [at(1, 0, 239)])).toBeNull();
    expect(aimFor(o, 0, cone, 230, [at(1, 55, 100), at(2, 3, 130)])?.id).toBe(2);
    // 뒤를 보고 있어도 각도를 바르게 잰다
    expect(aimFor(o, Math.PI, cone, 230, [at(1, -170, 100)])?.id).toBe(1);
  });
  it('가벼운 것은 내 앞 30px까지 오고 나는 그대로다', () => {
    const r = pull(at(1, 0, 180));
    expect(r.log).toEqual(['hooked', 'arrived']);
    expect(Math.hypot(r.target!.x, r.target!.y)).toBeCloseTo(30, 0);
    expect(r.me).toMatchObject({ x: 0, y: 0 });
  });
  it('무거운 것에는 내가 그 자리까지 간다', () => {
    const r = pull(at(1, 0, 200, 'heavy'));
    expect(r.log).toEqual(['hooked', 'arrived']);
    expect(r.me.x).toBeCloseTo(200, 0);
  });
  it('나만 한 것은 옆으로 밀면 그쪽 반원을 쓸고 날아가고, 반대쪽은 안 닿는다', () => {
    const [below, above] = [at(7, 90, ROD.radius), at(8, -90, ROD.radius)];
    const r = pull(at(1, 0, 90, 'even', 12), { mx: 0, my: 1 }, [below, above]);
    expect(r.log).toEqual(['hooked', 'swung', 'done']);
    expect([...r.swept]).toEqual([7]);
    expect(r.flung).toHaveLength(1);
    expect(r.target!.x).toBeCloseTo(-ROD.radius, 0);
    expect([...pull(at(1, 0, 90, 'even', 12), { mx: 0, my: -1 }, [below, above]).swept]).toEqual([
      8,
    ]);
  });
  it('나만 한 것을 앞뒤로 밀면 코앞에 끌려오고, 안 밀면 풀린다', () => {
    const near = pull(at(1, 0, 150, 'even', 12), { mx: -1, my: 0 });
    expect(near.log).toEqual(['hooked', 'arrived']);
    expect(near.target!.x).toBeCloseTo(30, 0);
    const idle = pull(at(1, 0, 150, 'even', 12));
    expect(idle.log).toEqual(['hooked', 'slipped', 'done']);
    expect(idle.target!.x).toBeCloseTo(150);
  });
  it('미끄러운 것은 튕기고, 빈 줄도 되돌아온다', () => {
    expect(pull(at(1, 0, 150, 'slick')).log).toEqual(['slipped', 'done']);
    const empty = pull(null);
    expect(empty.log).toEqual(['done']);
    expect(empty.t).toBeLessThan(800);
  });
});
