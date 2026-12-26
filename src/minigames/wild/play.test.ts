/** 숲의 주인(M9-96)의 판: 봇이 세 장면을 끝까지 해 본다 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../../data';
import type { Point } from '../../world/walk';
import { findPath } from '../../world/walk';
import { ESCAPE } from './forest';
import { LORD } from './lord';
import {
  aimed,
  atNest,
  carrying,
  IDLE,
  startWild,
  step,
  useOf,
  type PlayEvent,
  type PlayInput,
  type World,
} from './play';

const map = getGameData().fields.fields.find((f) => f.id === 'field.bamboo')!;
const DT = 1 / 60;
const toward = (a: Point, b: Point) => {
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { mx: (b.x - a.x) / d, my: (b.y - a.y) / d };
};
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** act가 끝(참)을 돌려줄 때까지. 너무 길면 실패 */
function drive(w: World, sec: number, act: (w: World) => Partial<PlayInput> | true): PlayEvent[] {
  const seen: PlayEvent[] = [];
  for (let n = 0; n < sec * 60; n++) {
    const input = act(w);
    if (input === true) return seen;
    step(w, { ...IDLE, ...input }, DT);
    seen.push(...w.events);
  }
  throw new Error(`${sec}초가 지났다: ${JSON.stringify({ me: w.me, move: w.move, lord: w.lord })}`);
}
/** 길을 따라 걷는다 */
const walkTo = (w: World, to: Point, near = 12, sec = 30, run = false) => {
  let path = findPath(w.walk, w.me, to)!;
  return drive(w, sec, () => {
    if (gap(w.me, to) < near) return true;
    if (path.length > 1 && gap(w.me, path[0]!) < 8) path = path.slice(1);
    return w.move.mode === 'walk' ? { ...toward(w.me, path[0] ?? to), run } : {};
  });
};
/** 이 대나무로 날아가 붙잡는다: 뒤로 밀고 그림자가 노래지면 놓는다 */
const flyTo = (w: World, pole: number) => {
  let pressed = w.move.mode === 'hug';
  return drive(w, 6, () => {
    const m = w.move;
    if ((m.mode === 'hug' && m.pole === pole) || w.end !== null) return true;
    if (m.mode === 'air') return { use: true };
    if (m.mode === 'walk' && pressed && !aimed(w)) pressed = false;
    if (m.mode === 'walk') {
      pressed = true;
      return { use: true, tapUse: true };
    }
    const to = toward(w.poles[pole]!, w.me);
    const at = aimed(w);
    return { ...to, use: !(at?.ready && at.catch === pole) };
  });
};

describe('숲의 주인 세 장면', () => {
  it('① 산삼을 뽑아 대나무를 타고 어귀로 달아난다', () => {
    const w = startWild(map, 1);
    walkTo(w, w.poles[13]!, 8);
    expect(useOf(w)).toBe('pull');
    // 끝까지 당겨 물을 건넌다
    let first = true;
    const seen = drive(w, 5, () => {
      if (w.move.mode === 'walk' && w.leaps > 0) return true;
      const tapUse = first;
      first = false;
      return { my: 1, use: (aimed(w)?.pull ?? 0) < 1 && w.leaps === 0, tapUse };
    });
    expect(w.me.y).toBeLessThan(1000);
    expect(seen.map((e) => e.type)).toContain('leap');
    drive(w, 0.1, () => (w.lord ? true : {}));
    // 산삼까지 날아올라 간다: 7 → 10 → 4 → 1
    walkTo(w, w.poles[7]!, 10);
    for (const p of [10, 4, 1]) flyTo(w, p);
    drive(w, 2, () => (w.move.mode === 'walk' ? true : toward(w.me, w.roots[0]!)));
    walkTo(w, w.roots[0]!, 20, 20);
    const pulled = drive(w, 6, () => (carrying(w) ? true : { use: true }));
    expect(pulled.map((e) => e.type)).toContain('scream');
    walkTo(w, w.poles[ESCAPE[0]]!, 20, 10, true);
    for (const p of ESCAPE.slice(1)) flyTo(w, p);
    drive(w, 5, () => (w.end !== null ? true : {}));
    expect(carrying(w)).not.toBeNull();
    expect(w.best).toBeGreaterThanOrEqual(4);
    expect(w.t).toBeLessThan(90);
  });

  it('② 돌로 불러 대나무로 뒤집고, 때리면 둥지로 간다', () => {
    const w = startWild(map, 2);
    // 7번 곁에서 돌을 던져 부르고, 휜 채로 기다린다
    walkTo(w, w.poles[13]!, 8);
    let first = true;
    drive(w, 5, () => {
      if (w.move.mode === 'walk' && w.leaps > 0) return true;
      const tapUse = first;
      first = false;
      return { my: 1, use: (aimed(w)?.pull ?? 0) < 1 && w.leaps === 0, tapUse };
    });
    let flips = 0;
    drive(w, 110, () => {
      const l = w.lord!;
      if (l.mode === 'home') return true;
      if (l.mode === 'limp') return {};
      if (l.mode === 'flip') {
        flips += l.t <= DT ? 1 : 0;
        if (w.move.mode === 'hug') return {};
        const near = gap(w.me, l) < 40;
        return {
          ...toward(w.me, l),
          attack: near && Math.floor(w.t * 60) % 20 === 0,
        };
      }
      const pole = w.poles.filter((p) => !p.broken).sort((a, b) => gap(a, w.me) - gap(b, w.me))[0]!;
      if (w.move.mode === 'walk') {
        if (gap(w.me, pole) > 20) return toward(w.me, findPath(w.walk, w.me, pole)![0]!);
        return { use: true, tapUse: true };
      }
      if (w.move.mode !== 'hug') return {};
      // 멧돼지 쪽으로 튕기게 뒤로 당기고, 앞에 오면 놓아 버린다
      const back = toward(l, w.me);
      const near = gap(l, pole) < 135;
      if (l.quiet > 3 && !near) return { use: false };
      return { ...back, use: true, roll: near && (aimed(w)?.ready ?? false) };
    });
    expect(flips).toBeGreaterThanOrEqual(1);
    expect(w.lord!.hp).toBeGreaterThanOrEqual(LORD.max * LORD.floor);
    walkTo(w, w.lord!, 70, 40);
    drive(w, 1, () => (atNest(w) ? true : {}));
  });

  it('③ 멈칫하고 달아난 멧돼지를 막아 눕히고, 긁고, 타고 나간다', () => {
    const w = startWild(map, 3);
    const seen = walkTo(w, { x: 480, y: 960 }, 14);
    seen.push(...drive(w, 8, () => (w.lord!.mode === 'bolt' ? true : {})));
    const names = seen.map((e) => e.type);
    expect(names.indexOf('notice')).toBeLessThan(names.indexOf('freeze'));
    // 막아선다: 가는 곳을 앞질러 간다
    drive(w, 50, () => {
      const l = w.lord!;
      if (l.mode === 'belly') return true;
      const ahead = { x: l.x + Math.cos(l.dir) * 90, y: l.y + Math.sin(l.dir) * 90 };
      return w.move.mode === 'walk' ? { ...toward(w.me, ahead), run: true } : {};
    });
    walkTo(w, w.lord!, 40, 20, true);
    expect(useOf(w)).toBe('rub');
    drive(w, 3, () => (w.rubbed ? true : { use: true }));
    drive(w, 0.1, () => (w.move.mode === 'ride' ? true : { use: true, tapUse: true }));
    let path = findPath(w.big, w.me, { x: 480, y: 1460 })!;
    drive(w, 25, () => {
      if (w.end !== null) return true;
      if (path.length > 1 && gap(w.me, path[0]!) < 14) path = path.slice(1);
      return toward(w.me, path[0]!);
    });
    expect(w.bowled).toBeGreaterThanOrEqual(8);
  });

  it.each([467, 480, 492])('탄 채 다리 앞에 비껴 서서(%i) 아래로만 눌러도 다리를 건넌다', (x) => {
    const w = startWild(map, 3);
    Object.assign(w.lord!, { mode: 'belly', x, y: 980 });
    Object.assign(w.me, { x, y: 980, dir: Math.PI / 2 });
    w.move = { mode: 'ride' } as typeof w.move;
    drive(w, 4, () => (w.me.y > 1200 ? true : { mx: 0, my: 1 }));
    expect(w.me.y).toBeGreaterThan(1200);
  });

  it('받혀도 잃는 것은 산삼을 떨어뜨리는 것뿐이고, 다시 질 수 있다', () => {
    const w = startWild(map, 1);
    Object.assign(w.me, { x: 500, y: 215 });
    drive(w, 3, () => (carrying(w) ? true : { use: true }));
    const l = w.lord!;
    Object.assign(l, {
      x: 500,
      y: 330,
      mode: 'charge',
      dir: -Math.PI / 2,
      ran: 0,
      ear: { ...w.me },
    });
    const seen = drive(w, 3, () => (w.move.mode === 'dizzy' ? true : {}));
    expect(seen.map((e) => e.type)).toEqual(expect.arrayContaining(['gore', 'drop']));
    expect(carrying(w)).toBeNull();
    Object.assign(l, { x: 800, y: 400, mode: 'busy', stop: 0, ear: null });
    walkTo(w, w.roots[0]!, 12, 10);
    const again = drive(w, 1, () => (carrying(w) ? true : { use: true }));
    expect(again.map((e) => e.type)).not.toContain('scream');
  });
});

describe('마우스로 겨누기', () => {
  it('걷는 쪽과 상관없이 가리킨 쪽을 벤다', () => {
    const w = startWild(map, 2);
    step(w, { ...IDLE, mx: 1, attack: true, aim: Math.PI }, DT);
    expect(w.swing!.dir).toBe(Math.PI);
    step(w, { ...IDLE, attack: true }, DT * 60);
    expect(w.swing!.dir).toBe(w.me.dir);
  });

  it('대나무를 당기는 동안 가리킨 쪽으로 난다', () => {
    const w = startWild(map, 1);
    const pole = w.poles[13]!;
    walkTo(w, pole);
    const up = -Math.PI / 2;
    drive(
      w,
      3,
      () => (aimed(w)?.pull ?? 0) >= 1 || { use: true, tapUse: w.move.mode === 'walk', aim: up },
    );
    step(w, { ...IDLE, aim: up }, DT);
    expect(w.move.mode).toBe('air');
    drive(w, 3, () => w.move.mode === 'walk' || {});
    expect(w.me.y).toBeLessThan(pole.y - 200);
  });
});
