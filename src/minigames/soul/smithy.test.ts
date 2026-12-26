import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import {
  FORGE,
  isShaded,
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
function aiming(from: { x: number; y: number }, me: { x: number; y: number }): Smithy {
  const s = startSmithy();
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
  it('⑨ 박을 때마다 쾅 둘이면 60초 안에 이긴다', () => {
    for (const seed of ['a', 'b', 'c', 'd', 'e']) {
      const s = startSmithy();
      let press = 0;
      let blows = 0;
      const { anvil } = FORGE;
      play(
        s,
        60_000,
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
          if (soul.does === 'charge' && !me.dash && me.dashReady <= q.t) {
            const side = soul.dir + Math.PI / 2;
            return { dash: true, x: Math.cos(side), y: Math.sin(side) };
          }
          const a = Math.atan2(soul.y - anvil.y, soul.x - anvil.x);
          return go(anvil.x + Math.cos(a) * 50, anvil.y + Math.sin(a) * 50);
        },
        seed,
      );
      expect([seed, s.over]).toEqual([seed, 'won']);
    }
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
