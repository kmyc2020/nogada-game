import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import type { SoulId } from '../../core/souls';
import {
  FORGE,
  isShaded,
  lureOf,
  push,
  startKnead,
  startSmithy,
  stepKnead,
  stepSmithy,
  type ForgeEvent,
  type ForgeInput,
  type Smithy,
} from './smithy';

const IDLE: ForgeInput = {
  x: 0,
  y: 0,
  run: false,
  attack: false,
  held: false,
  dash: false,
  pick: false,
};
function play(s: Smithy, ms: number, hand: (s: Smithy) => Partial<ForgeInput>, seed = 'forge') {
  const rng = createRng(seed, 1);
  const log: ForgeEvent[] = [];
  for (let t = 0; t < ms && !s.over; t += 16) {
    stepSmithy(s, { ...IDLE, ...hand(s) }, rng, 16);
    log.push(...s.events.splice(0));
  }
  return log;
}
/** 넋이 지금 덤비려는 참 */
function aiming(
  from: { x: number; y: number },
  me: { x: number; y: number },
  kind: SoulId = 'tusk',
): Smithy {
  const s = startSmithy(0, kind);
  s.hailed = true;
  s.turn = 1;
  Object.assign(s.soul, from, { does: 'aim', until: 700 });
  Object.assign(s.me, me);
  return s;
}

describe('대장간', () => {
  it('⑤ 쇠받침이 사이에 있으면 안 덤비고 콧방귀를 뀌며 돌아 나온다', () => {
    const s = startSmithy();
    s.hailed = true;
    Object.assign(s.soul, { x: 180, y: 200, does: 'rest', until: 0 });
    Object.assign(s.me, { x: 180, y: 400 });
    expect(isShaded(s.soul, s.me)).toBe(true);
    const log = play(s, 3000, () => ({}));
    const first = log.findIndex((e) => e.type === 'tell');
    expect(log.findIndex((e) => e.type === 'snort')).toBeLessThan(first);
    expect(log.some((e) => e.type === 'clang')).toBe(false);
  });
  it('⑥ 쇠받침 앞에 서 있다 비키면 박고 어질하다', () => {
    const s = aiming({ x: 180, y: 150 }, { x: 180, y: 252 });
    const log = play(s, 1500, (q) =>
      q.soul.does === 'charge' && !q.me.dash ? { dash: true, x: 1 } : {},
    );
    expect(log.map((e) => e.type)).toContain('clang');
    expect(log.map((e) => e.type)).not.toContain('hurt');
  });
  it('안 비키면 받혀서 밀릴 뿐 다치지 않고, 넋은 안 박힌다', () => {
    const s = aiming({ x: 180, y: 150 }, { x: 180, y: 252 });
    const types = play(s, 1500, () => ({})).map((e) => e.type);
    expect(types).toContain('hurt');
    expect(types).not.toContain('clang');
  });
  it('⑦ 문을 보는 동안 톡이면 문에 안 박고 다음은 덤빔이다', () => {
    const s = startSmithy();
    s.hailed = true;
    s.turn = 4;
    Object.assign(s.soul, { x: 118, y: 206, does: 'doorAim', until: 900 });
    Object.assign(s.me, { x: 118, y: 250 });
    const log = play(s, 1800, (q) => ({ attack: q.t < 40 }));
    expect(log.map((e) => e.type)).not.toContain('door');
    expect(log.find((e) => e.type === 'tell')).toMatchObject({ what: 'charge' });
  });
  it('⑧ 가만히 두면 언젠가 문이 세 번 박혀 진다', () => {
    const s = startSmithy();
    Object.assign(s.me, { x: 40, y: 440 });
    const log = play(s, 90_000, () => ({}));
    expect(s.over).toBe('lost');
    expect(log.filter((e) => e.type === 'door')).toHaveLength(3);
  });
  it.each<SoulId>(['tusk', 'tongue', 'scale'])(
    '⑨ %s: 어질할 때마다 쾅 둘이면 70초 안에 이긴다',
    (kind) => {
      for (const seed of ['a', 'b', 'c', 'd', 'e']) {
        const s = startSmithy(0, kind);
        let press = 0;
        let blows = 0;
        const { anvil } = FORGE;
        play(
          s,
          70_000,
          (q) => {
            const { me, soul } = q;
            const go = (x: number, y: number) => {
              const [dx, dy] = [x - me.x, y - me.y];
              const d = Math.hypot(dx, dy);
              return d < 6 ? {} : { x: dx / d, y: dy / d };
            };
            if (me.hold) return go(anvil.x, anvil.y);
            if (soul.does === 'flap') return { ...go(soul.x, soul.y), pick: true };
            if (soul.does === 'dizzy') {
              const near = Math.hypot(me.x - soul.x, me.y - soul.y) < 60;
              if (!near) return go(soul.x, soul.y);
              if (blows >= 2) return {};
              if (!press) press = q.t;
              const held = q.t - press < 540;
              if (!held) [press, blows] = [0, blows + 1];
              return { attack: q.t === press, held };
            }
            [press, blows] = [0, 0];
            if (soul.does === 'doorWalk' || soul.does === 'doorAim')
              return { ...go(soul.x, soul.y), attack: true };
            if (['charge', 'lash', 'pour'].includes(soul.does) && !me.dash && me.dashReady <= q.t) {
              const side = soul.dir + Math.PI / 2;
              return { dash: true, x: Math.cos(side), y: Math.sin(side) };
            }
            const at = lureOf(kind);
            const a = Math.atan2(soul.y - at.y, soul.x - at.x);
            return go(at.x + Math.cos(a) * 50, at.y + Math.sin(a) * 50);
          },
          seed,
        );
        expect([seed, s.over]).toEqual([seed, 'won']);
      }
    },
  );
  it('혀: 쇠받침 앞에서 비키면 혀가 달군 쇠에 붙어 딸려 와 어질하다', () => {
    const s = aiming({ x: 180, y: 110 }, { x: 180, y: 252 }, 'tongue');
    const types = play(s, 1700, (q) =>
      q.soul.does === 'lash' && !q.me.dash ? { dash: true, x: 1 } : {},
    ).map((e) => e.type);
    expect(types).not.toContain('hurt');
    expect(types.indexOf('burnt')).toBeLessThan(types.indexOf('clang'));
    expect(s.soul.does).toBe('dizzy');
  });
  it('혀: 안 비키면 혀에 맞고 끌려간다', () => {
    const s = aiming({ x: 180, y: 110 }, { x: 180, y: 252 }, 'tongue');
    const types = play(s, 1700, () => ({})).map((e) => e.type);
    expect(types).toContain('hurt');
    expect(types).not.toContain('burnt');
    expect(s.me.y).toBeLessThan(252);
  });
  it('비늘: 화덕 앞에서 비키면 물길이 김이 되어 철퍼덕, 쇠받침은 안 통한다', () => {
    const dodge = (q: Smithy) =>
      q.soul.does === 'pour' && !q.me.dash ? { dash: true, x: -0.6, y: 0.8 } : {};
    const s = aiming({ x: 250, y: 250 }, { x: 105, y: 174 }, 'scale');
    const types = play(s, 2200, dodge).map((e) => e.type);
    expect(types.indexOf('steam')).toBeLessThan(types.indexOf('clang'));
    expect(types).not.toContain('hurt');
    expect(s.soul.does).toBe('dizzy');
    const w = aiming({ x: 180, y: 130 }, { x: 180, y: 252 }, 'scale');
    const slid = play(w, 2200, dodge).map((e) => e.type);
    expect(slid).toContain('slip');
    expect(slid).not.toContain('clang');
  });
  it.each<SoulId>(['tongue', 'scale'])('%s: 가만히 두면 문이 세 번 박혀 진다', (kind) => {
    const s = startSmithy(0, kind);
    Object.assign(s.me, { x: 40, y: 440 });
    play(s, 120_000, () => ({}));
    expect(s.over).toBe('lost');
  });
  it('혀: 바닥의 연장을 멀리서 집어 던진다', () => {
    const s = startSmithy(0, 'tongue');
    s.hailed = true;
    s.tipped = new Set(['tub', 'rack']);
    Object.assign(s.soul, { x: 100, y: 200, does: 'bite', at: 0, until: 2600 });
    Object.assign(s.me, { x: 60, y: 440 });
    s.tools = [{ id: 0, x: 260, y: 200, vx: 0, vy: 0, foul: false, kicked: false, spin: 0 }];
    const types = play(s, 1500, () => ({})).map((e) => e.type);
    expect(types).toContain('spit');
    expect(s.soul.x).toBeLessThan(120);
  });
  it('선반을 엎으면 연장이 쏟아지고, 걷어찬 것이 넋에 맞으면 한 어치다', () => {
    const s = startSmithy();
    Object.assign(s.soul, { x: 100, y: 420, does: 'rest', until: 1e9 });
    Object.assign(s.me, { x: 220, y: 420, dir: Math.PI });
    s.tools = [{ id: 0, x: 200, y: 420, vx: 0, vy: 0, foul: false, kicked: false, spin: 0 }];
    const log = play(s, 700, () => ({ x: -1 }));
    expect(log.map((e) => e.type)).toEqual(['kick', 'dent']);
    expect(s.soul.dents).toBe(1);
  });
  it('진 다음에는 한 단계 납작한 채로 시작한다', () => {
    expect([startSmithy(0).soul.flat, startSmithy(1).soul.flat]).toEqual([0, 1]);
  });
});

describe('밀어 넣기', () => {
  it('불룩한 자리만 듣고 세 번이면 끝난다', () => {
    const rng = createRng('knead', 1);
    const k = startKnead(rng);
    for (let t = 0; t < 400; t += 16) stepKnead(k, rng, 16);
    expect(push(k, (k.spot + 1) % 3, rng)).toBe(false);
    for (let i = 0; i < 3; i++) {
      expect(push(k, k.spot, rng)).toBe(true);
      for (let t = 0; t < 400; t += 16) stepKnead(k, rng, 16);
    }
    expect(k.done).toBe(3);
    expect(push(k, k.spot, rng)).toBe(false);
  });
});
