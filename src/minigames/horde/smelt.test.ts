/** 큰 빙어(M9-62): 빛을 꾀어 솟게 하고, 벌린 입에 쳐 넣는다 */
import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import type { Ctx } from '../../gfx/figure';
import type { Stamps } from './art';
import { addMob, gap, smite, type Horde, type HordeEvent } from './horde';
import { drawFloe, drawIceMe, drawIceWarn, drawSinks } from './iceArt';
import { IDLE, type HordeInput } from './me';
import { stepHorde } from './play';
import { SMELT, startSmelt } from './smelt';
import { drawFill, drawSmelt, drawSwallow } from './smeltArt';

const DT = 1000 / 60;
/** 졸개도 펫의 재주도 없이 */
function on(part: 1 | 2): Horde {
  const h = startSmelt(part, createRng('smelt'), 36);
  h.queue = [];
  h.waves = [];
  h.auto = false;
  return h;
}
const wrig = (h: Horde, x: number, y: number) => {
  const m = addMob(h, 'wrig', { x, y }, createRng('m'));
  Object.assign(m, { mode: 'held', until: 1e9 });
  return m;
};
const s = (h: Horde) => h.floe!.smelt!;
const boss = (h: Horde) => h.mobs.find((m) => m.kind === 'boss')!;
function run(
  h: Horde,
  until: () => boolean,
  act: (t: number) => Partial<HordeInput> = () => ({}),
  most = 20_000,
) {
  const r = createRng('run');
  const seen: HordeEvent[] = [];
  for (let t = 0; t < most && !until(); t += DT) {
    stepHorde(h, { ...IDLE, ...act(t) }, r, DT);
    seen.push(...h.events);
    h.events.length = 0;
  }
  return seen;
}
const told = (seen: HordeEvent[], what: string) =>
  seen.filter((e) => e.type === 'smelt' && e.what === what).length;

describe('발밑의 빛', () => {
  it('가만히 있으면 밑까지 와서 솟구치고, 그 자리는 구멍이 된다', () => {
    const h = on(1);
    run(h, () => s(h).does === 'glow');
    expect(gap(s(h).spot, h.me)).toBeLessThan(SMELT.under + 1);
    run(h, () => s(h).does === 'leap');
    expect(h.me.hp).toBeLessThan(100);
    expect(h.floe!.holes).toHaveLength(1);
  });
  it('붉은 자리에서 걸어 나오면 안 아프다', () => {
    const h = on(1);
    run(h, () => s(h).does === 'glow');
    run(
      h,
      () => s(h).does === 'leap',
      () => ({ x: 1 }),
    );
    expect(h.me.hp).toBe(100);
  });
  it('졸개들 밑으로 꾀면 졸개가 다 날아간다', () => {
    const h = on(1);
    run(h, () => s(h).does === 'glow');
    const { spot } = s(h);
    for (let i = 0; i < 8; i++)
      wrig(h, spot.x + Math.cos(i * 0.8) * 60, spot.y + Math.sin(i * 0.8) * 60);
    run(
      h,
      () => s(h).does === 'flop',
      () => ({ x: 1 }),
    );
    expect(h.chain.best).toBeGreaterThanOrEqual(8);
  });
  it('뛰어다녀도 오래 안 솟지는 않는다', () => {
    const h = on(1);
    run(
      h,
      () => s(h).does === 'glow',
      (t) => ({ x: Math.cos(t / 700), y: Math.sin(t / 700), run: true }),
    );
    expect(h.t).toBeLessThan(SMELT.tired + 100);
  });
  it('재주를 쓴 펫을 쫓아간다', () => {
    const h = on(1);
    s(h).lure = { pet: 0, until: 1e9 };
    Object.assign(h.me, { x: 420, y: 300 });
    run(h, () => s(h).does === 'glow');
    expect(gap(s(h).spot, h.pets[0]!)).toBeLessThan(60);
  });
  it('내 코앞에 떨어지지 않고, 구멍은 넷까지만 남는다', () => {
    const h = on(1);
    for (let i = 0; i < 7; i++) {
      Object.assign(h.me, { x: 180 + ((i * 67) % 200), y: 180 + ((i * 41) % 170), hp: 100 });
      run(h, () => s(h).does === 'leap');
      run(h, () => s(h).does === 'flop');
      expect(gap(boss(h), h.me)).toBeGreaterThan(70);
      run(h, () => s(h).does === 'seek');
    }
    expect(h.floe!.holes.length).toBeLessThanOrEqual(SMELT.holes);
  });
  it('퍼덕일 때 꾹 치면 못을 가로질러 졸개를 쓸고 둑에 박는다', () => {
    const h = on(1);
    const m = boss(h);
    Object.assign(s(h), { does: 'flop', at: 0, until: SMELT.flop });
    Object.assign(m, { x: 200, y: 262, flipped: SMELT.flop });
    for (let i = 0; i < 5; i++) wrig(h, 290 + i * 16, 262 + (i % 2) * 14);
    smite(h, [m.id], 2, { dir: () => 0, speed: 1 });
    const hp = m.hp;
    const seen = run(h, () => s(h).does === 'slip');
    expect(told(seen, 'bonk')).toBeGreaterThanOrEqual(1);
    expect(m.hp).toBeLessThanOrEqual(hp - SMELT.bonk);
    expect(h.chain.best).toBeGreaterThanOrEqual(5);
  });
  it('아무리 세게 맞아도 고비를 건너뛰지 않는다', () => {
    const h = on(1);
    boss(h).hp = 90;
    run(h, () => s(h).part === 2);
    expect(boss(h).hp).toBe(SMELT.two);
  });
});

describe('벌린 입', () => {
  const gaping = () => {
    const h = on(2);
    run(h, () => s(h).does === 'suck');
    return h;
  };
  it('어느 쪽으로 쳐도 입으로 빨려 들어간다. 안 친 것은 그대로다', () => {
    const h = gaping();
    const hit = [wrig(h, 250, 250), wrig(h, 300, 250)];
    const idle = wrig(h, 280, 330);
    smite(
      h,
      hit.map((m) => m.id),
      1,
      { dir: () => s(h).dir, speed: 520 },
    );
    run(h, () => s(h).eaten.length === 2, undefined, 900);
    expect(s(h).eaten).toHaveLength(2);
    expect(h.mobs).toContain(idle);
  });
  it('다섯을 먹이면 뒤집혀 오래 누워 있다', () => {
    const h = gaping();
    const five = Array.from({ length: 5 }, (_, i) => wrig(h, 220 + i * 24, 262).id);
    smite(h, five, 1, null);
    run(h, () => s(h).does === 'flop', undefined, 4000);
    expect(s(h).belly).toBe(true);
    expect(s(h).until - h.t).toBeGreaterThan(SMELT.over - 100);
  });
  it('못다 먹인 수는 다음 입에도 남는다', () => {
    const h = gaping();
    smite(h, [wrig(h, 280, 262).id], 1, null);
    run(h, () => s(h).does === 'swim');
    run(h, () => s(h).does === 'suck');
    expect(s(h).eaten).toHaveLength(1);
  });
  it('나는 안 끌려가고, 입 앞에 서면 삼켰다 뱉는다', () => {
    const h = gaping();
    const was = { x: h.me.x, y: h.me.y };
    run(h, () => s(h).does === 'shut');
    expect(gap(was, h.me)).toBeLessThan(1);
    run(h, () => s(h).does === 'suck');
    const { spot, dir } = s(h);
    Object.assign(h.me, { x: spot.x + Math.cos(dir) * 60, y: spot.y + Math.sin(dir) * 60 });
    const seen = run(h, () => s(h).does === 'shut');
    expect(told(seen, 'spit')).toBe(1);
    expect(gap(h.me, spot)).toBeGreaterThan(SMELT.near);
  });
  it('끝에는 나까지 삼키고 이긴다', () => {
    const h = on(2);
    boss(h).hp = 70;
    wrig(h, 280, 262);
    const seen = run(h, () => h.over !== null);
    expect(h.over).toBe('won');
    expect(told(seen, 'end')).toBe(1);
  });
});

/** 브라우저처럼 음수 반지름을 받으면 멈추는 가짜 그림판 */
function strict(): Ctx {
  const need = (...radii: number[]) => {
    for (const r of radii) if (!(r >= 0)) throw new RangeError(`반지름 ${r}`);
  };
  const checks: Record<string, (...a: number[]) => unknown> = {
    arc: (_x, _y, r) => need(r!),
    ellipse: (_x, _y, rx, ry) => need(rx!, ry!),
    createRadialGradient: (_a, _b, r0, _c, _d, r1) => (need(r0!, r1!), { addColorStop() {} }),
    createLinearGradient: () => ({ addColorStop() {} }),
    measureText: () => ({ width: 10 }),
  };
  return new Proxy({} as Record<string, unknown>, {
    get: (o, k: string) => o[k] ?? checks[k] ?? (() => undefined),
  }) as unknown as Ctx;
}
/** 서툰 사람: 느리게 고쳐 겨누고, 붉은 자리에서만 걸어 나오고, 꾹과 톡을 섞는다 */
function clumsy(h: Horde, t: number): HordeInput {
  const at = s(h);
  const { me } = h;
  const beat = t % 1700;
  const press = { attack: beat < 17 || (beat > 1100 && beat % 300 < 17), held: beat < 750 };
  const away = Math.atan2(me.y - at.spot.y, me.x - at.spot.x);
  const flee = (at.does === 'glow' || at.does === 'suck') && gap(me, at.spot) < 105;
  if (flee && (at.does === 'suck' || h.t - at.at > 450))
    return { ...IDLE, x: Math.cos(away), y: Math.sin(away) };
  const foe =
    at.does === 'flop'
      ? boss(h)
      : h.mobs
          .filter((m) => m.kind !== 'boss' && m.mode !== 'flat' && m.mode !== 'down')
          .sort((a, b) => gap(a, me) - gap(b, me))[0];
  if (!foe) return { ...IDLE };
  const a = Math.atan2(foe.y - me.y, foe.x - me.x);
  const far = gap(foe, me) > (at.does === 'flop' ? 70 : 46);
  return { ...IDLE, ...press, x: far ? Math.cos(a) : 0, y: far ? Math.sin(a) : 0, aim: a };
}
describe('끝까지', () => {
  it.each(['a', 'b', 'c', 'd'])('서툰 사람이 끝까지 가고, 그림이 멈추지 않는다 (%s)', (seed) => {
    const g = strict();
    const st = { draw() {} } as unknown as Stamps;
    const rng = createRng(seed);
    const h = startSmelt(1, rng, 36);
    for (let t = 0; t < 240_000 && !h.over; t += DT) {
      stepHorde(h, clumsy(h, t), rng, DT);
      h.events.length = 0;
      drawFloe(g, h, t);
      drawSinks(g, h, st);
      drawIceWarn(g, h, boss(h));
      drawSmelt(g, h, boss(h), t, st);
      drawFill(g, h, 200, 20);
      drawIceMe(g, h);
    }
    drawSwallow(g, 360, 640, 900, '');
    expect(h.over).toBe('won');
  });
});
