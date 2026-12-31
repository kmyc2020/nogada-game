/** 얼음 동굴(M9-62b): 벽이 대신 때려 주고, 보스가 공이 된다 */
import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import type { Ctx } from '../../gfx/figure';
import { BAT, cryAt, inGap, type BatDo } from './bat';
import { BLOCK, DARK, isLit, MID, startCave, trace, type CaveRoom, type CaveTell } from './cave';
import { drawBat, drawGloom, drawIceReady, drawIcicles } from './caveArt';
import { addMob, gap, KINDS, smite, type Horde, type HordeEvent, type Kind } from './horde';
import { heavyWay } from './ice';
import { drawFloe, drawIceWarn, drawRays } from './iceArt';
import { IDLE, SWORD, type HordeInput } from './me';
import { isClear, stepHorde } from './play';

const DT = 1000 / 60;
function on(room: CaveRoom): Horde {
  const h = startCave(room, createRng('cave'), 36);
  h.queue = [];
  h.waves = [];
  h.pets = [];
  h.tame = true;
  h.auto = false;
  return h;
}
const cave = (h: Horde) => h.floe!.cave!;
const bat = (h: Horde) => cave(h).bat!;
const boss = (h: Horde) => h.mobs.find((m) => m.kind === 'boss')!;
const put = (h: Horde, kind: Kind, x: number, y: number, hp = KINDS[kind].hp) => {
  const m = addMob(h, kind, { x, y }, createRng('m'));
  return Object.assign(m, { mode: 'held' as const, until: 1e9, hp });
};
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
const heavy =
  (more: Partial<HordeInput> = {}) =>
  (t: number) => ({ ...more, attack: t === 0, held: t < SWORD.charge + 60 });
const told = (seen: HordeEvent[], what: CaveTell) =>
  seen.filter((e) => e.type === 'cave' && e.what === what);
const inside = (h: Horde) =>
  [...h.mobs, h.me, ...cave(h).blocks].every((p) => gap(p, MID) <= h.floe!.plates[0]!.r + 1);

describe('튕기기', () => {
  it('벽에 닿으면 한 대 더 맞고 방 안으로 돌아온다', () => {
    const h = on(0);
    cave(h).blocks = [];
    const m = put(h, 'wrig', 420, 262, 9);
    smite(h, [m.id], 1, { dir: () => 0, speed: 620 });
    const seen = run(h, 1700);
    expect(told(seen, 'ping').length).toBeGreaterThanOrEqual(1);
    expect(m.hp).toBe(8 - told(seen, 'ping').length);
    expect(m.x).toBeLessThan(420);
    expect(inside(h)).toBe(true);
  });
  it('튕겨 돌아오며 뒤에 있던 놈들까지 쓴다', () => {
    const h = on(0);
    cave(h).blocks = [];
    const back = [300, 330, 360].map((x) => put(h, 'wrig', x, 262));
    const m = put(h, 'wrig', 400, 262, 9);
    smite(h, [m.id], 1, { dir: () => 0, speed: 620 });
    run(h, 1700);
    expect(back.filter((b) => b.hp <= 0 || !h.mobs.includes(b)).length).toBeGreaterThanOrEqual(2);
  });
  it('나와 제 발로 걷는 놈은 벽에서 멎을 뿐이다', () => {
    const h = on(0);
    addMob(h, 'wrig', { x: 200, y: 262 }, createRng('w'));
    const seen = run(h, 2500, () => ({ x: 1, run: true }));
    expect(told(seen, 'ping')).toHaveLength(0);
    expect(h.floe!.sunk).toBeNull();
    expect(inside(h)).toBe(true);
  });
});

describe('얼음덩이', () => {
  it('꾹 치면 여섯 번 넘게 안 튕기고, 닿은 졸개를 날리며, 나는 안 다친다', () => {
    const h = on(0);
    cave(h).blocks = [cave(h).blocks[0]!];
    const [b] = cave(h).blocks;
    Object.assign(b!, { x: 330, y: 290 });
    Array.from({ length: 12 }, (_, i) =>
      put(h, 'wrig', 280 + Math.cos(i * 0.52) * 130, 262 + Math.sin(i * 0.52) * 130, 3),
    );
    const seen = run(h, 6500, heavy({ aim: 0.4 }));
    expect(told(seen, 'kick').filter((e) => 'n' in e && e.n === 1)).toHaveLength(1);
    expect(told(seen, 'bonk')).toHaveLength(BLOCK.bounces);
    expect(h.chain.best).toBeGreaterThanOrEqual(5);
    expect(h.me.hp).toBe(100);
    expect([b!.vx, b!.vy]).toEqual([0, 0]);
  });
  it('덩이끼리는 넘겨준다', () => {
    const h = on(0);
    const [a, b] = cave(h).blocks;
    Object.assign(a!, { x: 200, y: 262, vx: 600, vy: 0, left: 6 });
    Object.assign(b!, { x: 300, y: 262 });
    run(h, 300);
    expect(b!.vx).toBeGreaterThan(300);
    expect(Math.abs(a!.vx)).toBeLessThan(60);
  });
});

describe('하얀 길', () => {
  it('보여 준 길 그대로 간다', () => {
    const h = on(0);
    cave(h).blocks = [];
    run(h, DT);
    const m = put(h, 'wrig', 320, 290, 50);
    const dir = heavyWay(h.me, m, 0.5);
    const { legs } = trace(h, m, dir, {
      r: KINDS.wrig.r,
      speed: (t) => 620 * Math.max(0, 1 - t / (500 / 0.3)),
      ms: 500 / 0.3,
      bends: 9,
    });
    h.me.charge = -1e3;
    run(h, 1690, () => ({ aim: 0.5 }));
    expect(legs.length).toBeGreaterThanOrEqual(2);
    expect(gap(m, legs[legs.length - 1]!.to)).toBeLessThan(45);
  });
  it('겨누는 동안 두 번 꺾인 데까지 보인다', () => {
    const h = on(0);
    cave(h).blocks = [];
    put(h, 'wrig', 310, 290, 50);
    run(h, SWORD.charge + 40, (t) => ({ attack: t === 0, held: true, aim: 0.5 }));
    const nth = h.floe!.aim!.rays.map((r) => r.nth);
    expect(nth.length).toBeGreaterThanOrEqual(2);
    expect(Math.max(...nth)).toBeLessThanOrEqual(2);
  });
});

describe('캄캄한 방', () => {
  it('꾹 치면 환해지고 고드름이 졸개에게만 떨어진다', () => {
    const h = on(1);
    cave(h).litUntil = 0;
    run(h, 50);
    expect(isLit(h)).toBe(false);
    const far = [0, 1, 2, 3, 4].map((i) =>
      put(h, 'wrig', 280 + Math.cos(i) * 150, 262 + Math.sin(i) * 150),
    );
    const seen = run(h, 2200, heavy());
    expect(isLit(h)).toBe(true);
    expect(told(seen, 'icicle').length).toBeGreaterThanOrEqual(3);
    expect(told(seen, 'icicle').length).toBeLessThanOrEqual(DARK.most);
    expect(far.filter((m) => m.hp > 0)).toHaveLength(0);
    expect(h.me.hp).toBe(100);
    run(h, 3000);
    expect(isLit(h)).toBe(false);
  });
});

describe('메아리 박쥐', () => {
  /** 그 짓에 들어갈 때까지 */
  function until(h: Horde, does: BatDo, act: () => Partial<HordeInput> = () => ({})) {
    const seen: HordeEvent[] = [];
    for (let i = 0; i < 900 && bat(h).does !== does; i++) seen.push(...run(h, DT, act));
    expect(bat(h).does).toBe(does);
    return seen;
  }
  it('비키면 부리가 박히고, 꾹 치면 네 번 튕기며 체력이 준다', () => {
    const h = on(2);
    cave(h).pillars = [];
    h.tame = false;
    until(h, 'hang');
    until(h, 'stuck', () => ({ x: 1 }));
    expect(h.me.hp).toBe(100);
    h.tame = true;
    const m = boss(h);
    Object.assign(h.me, { x: m.x + 62, y: m.y });
    const was = m.hp;
    const seen = run(h, 5200, heavy({ aim: 2.4 }));
    expect(told(seen, 'launch')).toHaveLength(1);
    expect(told(seen, 'bounce')).toHaveLength(BAT.bounces);
    expect(told(seen, 'dizzy')).toHaveLength(1);
    expect(was - m.hp).toBeGreaterThanOrEqual(BAT.hp * BAT.wall * 4);
    expect(inside(h)).toBe(true);
  });
  it('기둥에 박으면 더 아프고, 기둥은 부서졌다가 다시 자란다', () => {
    const h = on(2);
    const m = boss(h);
    const [p] = cave(h).pillars;
    Object.assign(m, { x: p!.x, y: p!.y + 150 });
    Object.assign(bat(h), { does: 'stuck', until: 1e9 });
    Object.assign(h.me, { x: m.x, y: m.y + 62 });
    const seen = run(h, 1100, heavy({ aim: -Math.PI / 2 }));
    expect(told(seen, 'smash').length).toBeGreaterThanOrEqual(1);
    expect(p!.back).toBeGreaterThan(0);
    expect(BAT.hp - m.hp).toBeGreaterThanOrEqual(BAT.hp * BAT.pillar);
    run(h, 10_000);
    expect(p!.back).toBe(0);
  });
  it('겨누면 기둥 쪽으로 붙고 튕길 길이 보인다', () => {
    const h = on(2);
    const m = boss(h);
    Object.assign(m, { x: 280, y: 270 });
    Object.assign(bat(h), { does: 'stuck', until: 1e9 });
    Object.assign(h.me, { x: 280, y: 332 });
    run(h, SWORD.charge + 40, (t) => ({ attack: t === 0, held: true }));
    const mine = h.floe!.aim!.rays.filter((r) => r.big === 'bat');
    expect(mine.length).toBeGreaterThanOrEqual(3);
    h.events.length = 0;
    const seen = run(h, 3000);
    expect(told(seen, 'smash').length).toBeGreaterThanOrEqual(1);
  });
  it('둥근 소리는 틈에 서면 두 번 다 지나가고, 틈 밖이면 맞는다', () => {
    const stand = (off: number) => {
      const h = on(2);
      cave(h).pillars = [];
      const m = boss(h);
      Object.assign(m, { x: MID.x, y: MID.y });
      Object.assign(bat(h), { does: 'swell', until: h.t + 10, base: 0 });
      Object.assign(h.me, {
        x: MID.x + Math.cos(off) * 130,
        y: MID.y + Math.sin(off) * 130,
      });
      const seen = run(h, 2600);
      return { h, seen };
    };
    expect(stand(0).h.me.hp).toBe(100);
    expect(stand(1.05).h.me.hp).toBeLessThan(100);
  });
  it('체력이 절반이면 메아리가 한 번 더 온다', () => {
    const h = on(2);
    const m = boss(h);
    m.hp = BAT.hp / 2 - 1;
    Object.assign(m, { x: MID.x, y: MID.y });
    Object.assign(bat(h), { does: 'swell', until: h.t + 10, base: 0 });
    const seen = run(h, 4700);
    expect(told(seen, 'again')).toHaveLength(1);
    expect(told(seen, 'who')).toHaveLength(4);
    expect(bat(h).does).toBe('fly');
  });
  it('날아온 졸개 셋에 맞으면 떨어져 박힌다', () => {
    const h = on(2);
    run(h, 2600);
    const m = boss(h);
    const b = { ...{ vx: 1, vy: 0, spin: 0, turned: 0, age: 0, links: 0 }, hit: new Set<number>() };
    for (let i = 0; i < 3; i++) smite(h, [m.id], 1, null, { by: 'ball', ball: b });
    run(h, 50);
    expect(bat(h).does).toBe('stuck');
  });
});

/** 서툰 사람: 가까운 놈에게 걸어가 꾹과 톡을 섞는다. 붉은 자리와 틈 밖에서는 늦게 걸어 나온다 */
export function clumsy(h: Horde, t: number): HordeInput {
  const { me } = h;
  const beat = t % 1700;
  const press = { attack: beat < 17 || (beat > 1100 && beat % 300 < 17), held: beat < 750 };
  const b = cave(h).bat;
  if (b?.does === 'hang' && h.t - b.at > 450 && gap(me, b.spot) < 80) {
    const a = Math.atan2(me.y - b.spot.y || 1, me.x - b.spot.x);
    return { ...IDLE, x: Math.cos(a), y: Math.sin(a) };
  }
  const next = b?.cries[0];
  if (b && (b.does === 'swell' || next)) {
    const a = Math.atan2(me.y - MID.y, me.x - MID.x);
    const base = next?.base ?? b.base;
    let off = 9;
    for (const i of [-1, 0, 1, 2]) {
      const d = base + (i * Math.PI * 2) / 3 - a;
      const w = Math.atan2(Math.sin(d), Math.cos(d));
      if (Math.abs(w) < Math.abs(off)) off = w;
    }
    if (Math.abs(off) > 0.2) {
      const w = a + (Math.sign(off) * Math.PI) / 2;
      return { ...IDLE, x: Math.cos(w), y: Math.sin(w) };
    }
    return { ...IDLE };
  }
  const stuck = b?.does === 'stuck' || b?.does === 'dizzy';
  const foe = stuck
    ? boss(h)
    : h.mobs
        .filter((m) => m.kind !== 'boss' && m.mode !== 'flat' && m.mode !== 'down')
        .sort((x, y) => gap(x, me) - gap(y, me))[0];
  if (!foe) return { ...IDLE };
  const a = Math.atan2(foe.y - me.y, foe.x - me.x);
  const far = gap(foe, me) > (stuck ? 72 : 46);
  return { ...IDLE, ...press, x: far ? Math.cos(a) : 0, y: far ? Math.sin(a) : 0 };
}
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
describe('끝까지', () => {
  const rooms = [0, 1, 2] as const;
  it.each(rooms.flatMap((r) => ['a', 'b', 'c'].map((s) => [r, s] as const)))(
    '서툰 사람이 방 %i을 비우고, 아무도 벽 밖에 없고, 그림이 멈추지 않는다 (%s)',
    (room, seed) => {
      const g = strict();
      const rng = createRng(seed);
      const h = startCave(room, rng, 36);
      let t = 0;
      for (; t < 240_000 && !h.over && !isClear(h); t += DT) {
        stepHorde(h, clumsy(h, t), rng, DT);
        h.events.length = 0;
        drawFloe(g, h, t);
        drawIcicles(g, h, t);
        drawGloom(g, h, t);
        drawIceReady(g, h, 0, 0);
        if (room === 2) {
          drawIceWarn(g, h, boss(h));
          drawBat(g, h, boss(h), t);
        }
        drawRays(g, h, t);
        const out = h.mobs.find((m) => m.mode !== 'hop' && gap(m, MID) > h.floe!.plates[0]!.r + 3);
        expect(out && [out.kind, out.mode]).toBeUndefined();
        expect(Number.isFinite(h.me.x)).toBe(true);
      }
      expect(h.over).toBe(room === 2 ? 'won' : null);
    },
  );
  it('틈은 셋이고 소리는 벽에서 되돌아온다', () => {
    const h = on(2);
    const c = { at: h.t, inward: false, base: 0, hit: false };
    h.t += (222 / BAT.wave) * 1000 * 1.5;
    expect(cryAt(h, c)).toBeCloseTo(111, 0);
    expect(inGap(c, 0.3)).toBe(true);
    expect(inGap(c, 1.05)).toBe(false);
  });
});
