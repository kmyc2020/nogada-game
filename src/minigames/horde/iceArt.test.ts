/** 그리다가 멈추면 게임이 통째로 언다: 방 셋을 돌리며 매 순간 그려 본다 */
import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import type { Ctx } from '../../gfx/figure';
import type { Stamps } from './art';
import { addMob, KINDS } from './horde';
import {
  drawBear,
  drawFloe,
  drawIceMe,
  drawIceWarn,
  drawRays,
  drawSinks,
  drawWarmStone,
} from './iceArt';
import { startIce, type IceRoom } from './iceRooms';
import { IDLE } from './me';
import { isClear, stepHorde } from './play';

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

describe('얼음 위의 그림', () => {
  it('예고가 시작되는 바로 그 순간이 어느 시각이든 멈추지 않는다', () => {
    const g = strict();
    const h = startIce(0, createRng('a'), 36);
    for (const kind of ['thud', 'belly'] as const) {
      const m = addMob(h, kind, { x: 250, y: 250 }, createRng('m'));
      m.mode = 'wind';
      // 시각이 8192 같은 자리를 넘을 때만 끝자리가 어긋난다
      for (h.t = 1000 / 60; h.t < 40_000; h.t += 1000 / 60) {
        m.until = h.t + KINDS[kind].wind;
        drawIceWarn(g, h, m);
      }
    }
  });
  it.each([0, 1, 2] as const)('방 %i: 어느 순간에 그려도 멈추지 않는다', (room: IceRoom) => {
    const g = strict();
    const st = { draw() {} } as unknown as Stamps;
    for (const seed of ['a', 'b', 'c', 'd']) {
      const rng = createRng(seed);
      const h = startIce(room, rng, 36);
      let frames = 0;
      for (let t = 0; t < 40_000 && !isClear(h); t += 1000 / 60) {
        const beat = t % 1600;
        const far = Math.floor(t / 3000) % 4;
        const [x, y] = [
          [1, 0],
          [0, 1],
          [-1, 0],
          [0, -1],
        ][far]!;
        stepHorde(
          h,
          { ...IDLE, x: x!, y: y!, attack: beat < 17, held: beat < 900 },
          rng,
          1000 / 60,
        );
        h.events.length = 0;
        h.me.hp = 100;
        drawFloe(g, h, t);
        drawSinks(g, h, st);
        drawRays(g, h, t);
        drawIceMe(g, h);
        drawWarmStone(g, h.me, t, h.me);
        for (const m of h.mobs) {
          drawIceWarn(g, h, m);
          if (m.kind === 'boss') drawBear(g, h, m, t, m.mode === 'flat');
        }
        frames++;
      }
      expect(frames).toBeGreaterThan(60);
    }
  });
});
