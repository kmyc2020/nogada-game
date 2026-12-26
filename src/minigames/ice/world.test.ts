import { describe, expect, it } from 'vitest';
import {
  dunksLeft,
  foesLeft,
  GIANT_LIVES,
  HEARTS,
  IDLE,
  JUMP_TIME,
  startWave,
  step,
  tileAt,
  WAVE_COUNT,
  type Body,
  type IceInput,
  type World,
} from './world';

const run = (w: World, secs: number, input: (w: World) => IceInput = () => IDLE) => {
  const seen = [];
  for (let i = 0; i < secs * 60 && !w.done; i++) {
    step(w, input(w), 1 / 60);
    seen.push(...w.events);
    w.events.length = 0;
  }
  return seen;
};
/** 적 없이 나만 */
const alone = (wave = 0) => {
  const w = startWave('t', wave);
  w.bodies = [];
  w.later = [['imp']];
  // 새 무리가 오지 않게 하나를 멀리 얼려 둔다
  return w;
};
const foe = (w: World, x: number, y: number): Body => {
  const b = w.bodies.find((o) => o.kind === 'imp')!;
  Object.assign(b, { x, y, vx: 0, vy: 0, mode: 'walk', wait: 99 });
  w.bodies = [b];
  w.later = [];
  return b;
};

describe('빙판 밀치기(M9-61)', () => {
  it('걸어서도, 휘두르면서도 빠지지 않는다. 가장자리를 비비고 다녀도', () => {
    for (let k = 0; k < 16; k++) {
      const w = alone();
      const a = (k / 16) * Math.PI * 2;
      const walk = (u: World): IceInput => ({
        ...IDLE,
        moveX: Math.cos(a + Math.sin(u.time) * 1.4),
        moveY: Math.sin(a + Math.sin(u.time) * 1.4),
        attack: Math.floor(u.time * 60) % 23 === 0,
      });
      w.later = [];
      w.bodies = [];
      for (let i = 0; i < 900; i++) {
        step(w, walk(w), 1 / 60);
        w.done = null;
        expect(w.hero.mode).not.toBe('sink');
      }
      expect(w.hearts).toBe(HEARTS);
    }
  });

  it('손을 대기 전에는 아무도 달려들지 않는다', () => {
    for (let wave = 0; wave < WAVE_COUNT; wave++) {
      const w = startWave('t', wave);
      run(w, 20);
      expect(w.hearts).toBe(HEARTS);
      const was = w.bodies.map((b) => [b.x, b.y]);
      step(w, { ...IDLE, moveX: 0.1 }, 1 / 60);
      run(w, 2);
      expect(w.bodies.map((b) => [b.x, b.y])).not.toEqual(was);
    }
  });

  it('미끄러지는 동안은 물구멍을 건너뛰고, 바깥으로 미끄러지면 가장자리에서 선다', () => {
    const over = alone();
    over.later = [];
    Object.assign(over.hero, { x: 0, y: 52 });
    const up: IceInput = { ...IDLE, moveY: -1 };
    step(over, { ...up, dash: true }, 1 / 60);
    for (let i = 0; i < 40; i++) step(over, up, 1 / 60);
    expect(over.hero.mode).not.toBe('sink');
    expect(over.hero.y).toBeLessThan(-30);

    const out = alone();
    out.later = [];
    Object.assign(out.hero, { x: 0, y: 160 });
    const down: IceInput = { ...IDLE, moveY: 1 };
    step(out, { ...down, dash: true }, 1 / 60);
    for (let i = 0; i < 40; i++) step(out, down, 1 / 60);
    expect(out.hearts).toBe(HEARTS);
    expect(tileAt(out, out.hero.x, out.hero.y - 6)).not.toBeNull();
  });

  it('밀려나도 한 번은 가장자리를 붙잡고, 곧바로 또 밀리면 빠진다', () => {
    const w = alone();
    w.later = [];
    const shoved = () => {
      Object.assign(w.hero, { vx: 0, vy: 300, mode: 'slide', t: 0 });
      return run(w, 0.8);
    };
    Object.assign(w.hero, { x: 0, y: 150 });
    w.bodies = [{ ...startWave('t', 0).bodies[0]!, x: 0, y: -150, mode: 'climb', t: -99 }];
    expect(shoved().some((e) => e.type === 'grab')).toBe(true);
    expect(w.hearts).toBe(HEARTS);
    expect(shoved().some((e) => e.type === 'splash')).toBe(true);
    expect(w.hearts).toBe(HEARTS - 1);
  });

  it('같은 판을 다시 할수록 하트가 늘고, 셋에서 멈춘다', () => {
    expect([0, 1, 2, 3, 9].map((help) => startWave('t', 0, 0, 0, help).hearts)).toEqual([
      HEARTS,
      HEARTS + 1,
      HEARTS + 2,
      HEARTS + 3,
      HEARTS + 3,
    ]);
  });

  it('치는 쪽을 가까운 물 쪽으로 조금 틀어 준다', () => {
    const w = startWave('t', 0);
    const b = foe(w, 0, 100);
    Object.assign(w.hero, { x: -40, y: 100, face: 0 });
    step(w, { ...IDLE, attack: true }, 1 / 60);
    expect(b.vx).toBeGreaterThan(0);
    // 바로 옆이 아니라 더 가까운 비스듬한 아래쪽 물로
    expect(b.vy).toBeGreaterThan(20);
  });

  it('마우스로 겨누면 그쪽을 친다', () => {
    const w = startWave('t', 0);
    const b = foe(w, 40, 100);
    Object.assign(w.hero, { x: 80, y: 100, face: 0 });
    step(w, { ...IDLE, attack: true, aim: Math.PI }, 1 / 60);
    expect(Math.cos(w.hero.face)).toBeLessThan(-0.9);
    expect(b.vx).toBeLessThan(0);
  });

  it('살살 치면 밀리기만 하고, 물 쪽으로 힘껏 치면 빠진다', () => {
    const w = startWave('t', 0);
    const b = foe(w, 60, 100);
    Object.assign(w.hero, { x: 20, y: 100, face: 0 });
    step(w, { ...IDLE, attack: true }, 1 / 60);
    expect(b.mode).toBe('slide');
    run(w, 0.3);
    expect(b.x).toBeGreaterThan(80);

    const far = startWave('t', 0);
    foe(far, 60, 100);
    Object.assign(far.hero, { x: 20, y: 100, face: 0 });
    far.charge = 1;
    const seen = run(far, 2);
    expect(seen.some((e) => e.type === 'splash')).toBe(true);
    expect(far.done).toBe('clear');
  });

  it('벼르는 끝에 배밀이는 살살 쳐서는 버티고, 조무래기는 언제든 밀린다', () => {
    for (const [kind, charge, moved] of [
      ['belly', null, false],
      ['belly', 1, true],
      ['imp', null, true],
    ] as const) {
      const w = startWave('t', 0);
      const b = foe(w, 60, 100);
      Object.assign(b, { kind, mode: 'aim', t: 0.7 });
      Object.assign(w.hero, { x: 20, y: 100, face: 0 });
      w.charge = charge;
      step(w, { ...IDLE, attack: charge === null }, 1 / 60);
      expect(b.mode === 'slide').toBe(moved);
    }
  });

  it('얼음덩이는 여럿을 쓸고 가고, 잇달아 빠지면 센다', () => {
    const w = startWave('t', 2);
    const block = w.bodies.find((b) => b.kind === 'block' && b.x === 0)!;
    Object.assign(block, { vx: 0, vy: -520 });
    w.later = [];
    run(w, 1.2);
    expect(w.bodies.filter((b) => b.mode === 'slide' || b.mode === 'sink').length).toBeGreaterThan(
      2,
    );
  });

  it('쿵이가 두 번 내려찍은 얼음은 깨진다', () => {
    const w = startWave('t', 3);
    const b = w.bodies.find((o) => o.kind === 'stomper')!;
    w.bodies = [b];
    w.later = [];
    w.awake = true;
    const spot = { x: 80, y: 0 };
    for (let i = 0; i < 2; i++) {
      Object.assign(b, {
        ...spot,
        vx: 0,
        vy: 0,
        mode: 'jump',
        t: JUMP_TIME - 0.35,
        mark: { ...spot },
      });
      for (let k = 0; k < 30; k++) step(w, IDLE, 1 / 60);
    }
    expect(tileAt(w, spot.x, spot.y)).toBeNull();
  });

  it('장사는 세 번 빠뜨려야 끝난다', () => {
    const w = startWave('t', WAVE_COUNT - 1);
    expect(dunksLeft(w)).toBe(GIANT_LIVES);
    const b = w.bodies[0]!;
    for (let left = GIANT_LIVES - 1; left >= 0; left--) {
      Object.assign(b, { x: 0, y: -400, z: 0, mode: 'slide', vx: 0, vy: -300 });
      for (let i = 0; i < 6; i++) step(w, IDLE, 1 / 60);
      expect(b.mode).toBe('sink');
      expect(dunksLeft(w)).toBe(left);
      for (let i = 0; i < (left ? 100 : 20); i++) step(w, IDLE, 1 / 60);
    }
    expect(foesLeft(w)).toBe(0);
    expect(w.done).toBe('clear');
  });

  it('물에서 나올 때는 얼음 위에 선다. 세 번 빠지면 진다', () => {
    const w = alone();
    w.later = [];
    for (let left = HEARTS - 1; left > 0; left--) {
      Object.assign(w.hero, { x: 300, y: 0, vx: 200, mode: 'slide', t: 0 });
      for (let i = 0; i < 80; i++) step(w, IDLE, 1 / 60);
      w.done = null;
      expect(w.hearts).toBe(left);
      expect(tileAt(w, w.hero.x, w.hero.y)).not.toBeNull();
    }
    Object.assign(w.hero, { x: 300, y: 0, vx: 200, mode: 'slide', t: 0 });
    for (let i = 0; i < 30; i++) step(w, IDLE, 1 / 60);
    expect(w.done).toBe('lost');
  });

  /** 아무 생각 없이 가까운 것을 두드린다 */
  it('마구 두드리기만 해서는 끝까지 못 간다', () => {
    let through = 0;
    for (let i = 0; i < 12; i++) {
      const w = startWave(`mash${i}`, WAVE_COUNT - 1);
      run(w, 60, (u) => {
        const f = u.bodies.find((b) => b.kind !== 'block' && b.mode !== 'sink');
        if (!f) return IDLE;
        const d = Math.hypot(f.x - u.hero.x, f.y - u.hero.y) || 1;
        return {
          ...IDLE,
          moveX: (f.x - u.hero.x) / d,
          moveY: (f.y - u.hero.y) / d,
          attack: d < 70 && Math.floor(u.time * 60) % 12 === 0,
        };
      });
      if (w.done === 'clear') through++;
    }
    expect(through).toBeLessThan(3);
  });
});
