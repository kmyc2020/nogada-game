/** 펫 단추(M9-70): 손가락이 조금 빗나가도 옆 단추가 눌리지 않고, 그으면 이어서 나간다 */
import { describe, expect, it } from 'vitest';
import type { InputFrame, PadFrame, PadPointer } from '../engine/types';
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
const finger = (x: number, y: number, from = { x, y }): PadPointer => ({
  id: 1,
  x,
  y,
  startX: from.x,
  startY: from.y,
});
const none = { bomb: false, pet: false };
const team = (n: number, out = false) => Array.from({ length: n }, () => ({ out, can: !out }));

describe('펫 단추', () => {
  it('셋이 있을 때 가운데에서 17px 빗나가게 눌러도 그 펫이다', () => {
    for (let i = 0; i < 3; i++)
      for (let a = 0; a < 8; a++) {
        const c = new Controls();
        c.mates = team(3);
        const b = c.mateSpot(i);
        const t = (a / 8) * Math.PI * 2;
        const p = finger(b.x + Math.cos(t) * 17, b.y + Math.sin(t) * 17);
        c.read(frame({ pointers: [p], pressed: [p] }), none);
        expect(c.take().mates, `${i}번 ${a * 45}도`).toEqual([{ i, out: true }]);
      }
  });

  it('첫 단추에서 셋째까지 그으면 셋이 모두 나간다', () => {
    const c = new Controls();
    c.mates = team(3);
    const [a, b, d] = [0, 1, 2].map((i) => c.mateSpot(i));
    const start = finger(a!.x, a!.y);
    c.read(frame({ pointers: [start], pressed: [start] }), none);
    c.read(frame({ pointers: [finger(b!.x, b!.y, a)] }), none);
    c.read(frame({ pointers: [finger(d!.x, d!.y, a)] }), none);
    expect(c.take().mates?.map((m) => m.i)).toEqual([0, 1, 2]);
  });

  it('F는 모두 내보내고, 모두 나가 있으면 모두 부른다', () => {
    const c = new Controls();
    c.mates = team(3);
    c.read(frame({ keyPressed: ['pet'] }), none);
    expect(c.take().mates).toHaveLength(3);
    c.mates = team(3, true);
    c.read(frame({ keyPressed: ['pet'] }), none);
    expect(c.take().mates?.every((m) => !m.out)).toBe(true);
  });
});
