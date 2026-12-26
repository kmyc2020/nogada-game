/** 마우스로 겨누기(M9-96b) */
import { describe, expect, it } from 'vitest';
import type { InputFrame, PadFrame, PadPointer } from '../engine/types';
import { toField } from './aim';
import { Controls } from './controls';

const frame = (pad: Partial<PadFrame>): InputFrame => ({
  events: [],
  isDown: false,
  heldMs: 0,
  x: 0,
  y: 0,
  dragDx: 0,
  moveDx: 0,
  axis: 0,
  pad: { pointers: [], pressed: [], keys: new Set(), keyPressed: [], ...pad },
});
const point = (x: number, y: number, mouse: boolean): PadPointer => ({
  id: 1,
  x,
  y,
  startX: x,
  startY: y,
  ...(mouse && { mouse }),
});
const fight = { bomb: false, pet: false, aim: true };
const click = (c: Controls, x: number, y: number, extras = fight) => {
  const p = point(x, y, true);
  c.read(frame({ pointers: [p], pressed: [p], cursor: { x, y } }), extras);
};

describe('마우스로 겨누고 치기', () => {
  it('싸움터 어디를 눌러도 공격이고 그쪽을 겨눈다', () => {
    for (const x of [60, 180, 300]) {
      const c = new Controls();
      click(c, x, 200);
      expect(c.cursor).toEqual({ x, y: 200 });
      const k = c.take();
      expect([k.attackPressed, k.attackHeld, k.moveX]).toEqual([true, true, 0]);
    }
  });

  it('걸어 다니는 판에서도 걷기가 아니라 공격이다', () => {
    const c = new Controls();
    c.roaming = true;
    click(c, 100, 200);
    expect(c.take().attackPressed).toBe(true);
  });

  it('겨누지 않는 곳과 손가락은 예전 그대로다', () => {
    const c = new Controls();
    c.roaming = true;
    click(c, 100, 200, { bomb: false, pet: false, aim: false });
    expect(c.take().attackPressed).toBe(false);
    expect(c.cursor).toBeNull();
    const d = new Controls();
    const p = point(60, 300, false);
    d.read(frame({ pointers: [p], pressed: [p] }), fight);
    expect(d.take().attackPressed).toBe(false);
  });

  it('Space로 치면 알아서 겨누고, 마우스를 움직이면 다시 마우스로 겨눈다', () => {
    const c = new Controls();
    click(c, 200, 200);
    c.read(frame({ keyPressed: ['attack'], cursor: { x: 200, y: 200 } }), fight);
    expect(c.cursor).toBeNull();
    c.read(frame({ cursor: { x: 210, y: 200 } }), fight);
    expect(c.cursor).toBeNull();
    c.read(frame({ cursor: { x: 240, y: 200 } }), fight);
    expect(c.cursor).toEqual({ x: 240, y: 200 });
  });

  it('글쇠로 걷기 시작하면 스틱 자리도 공격으로 듣는다', () => {
    const c = new Controls();
    click(c, 74, 562);
    expect(c.take().attackPressed).toBe(false);
    const d = new Controls();
    d.read(frame({ keyPressed: ['up'], keys: new Set(['up']) }), fight);
    click(d, 74, 562);
    expect(d.take().attackPressed).toBe(true);
  });
});

it('화면이 커지고 싸움터가 옮겨져도 마우스가 가리키는 곳을 안다', () => {
  // 화면은 2배, 싸움터는 (170, -12)만큼 옮겨 1.5배로 그렸다
  const screen = { a: 2, b: 0, c: 0, d: 2, e: 0, f: 0 };
  const field = { a: 3, b: 0, c: 0, d: 3, e: 340, f: -24 };
  const at = toField({ x: 170 + 100 * 1.5, y: -12 + 80 * 1.5 }, screen, field);
  expect(at.x).toBeCloseTo(100);
  expect(at.y).toBeCloseTo(80);
});
