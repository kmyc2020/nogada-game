/** 판에 함께 온 펫(M8-08e): 한쪽에 앉아 있다가 재주를 부리면 튀어 오른다. 남은 횟수는 발자국으로 보인다 */
import type { Pal } from '../../core/jobs/pal';
import { drawPet } from '../../gfx/pet';

const LEAP_MS = 700;

export interface PalSpot {
  x: number;
  y: number;
  size?: number;
  /** 재주를 부릴 때 달려가는 자리 */
  to?: { x: number; y: number } | undefined;
}

export interface PalActor {
  /** 재주를 부린 때를 적는다 */
  act: (now: number) => void;
  /** 방금 재주를 부렸는지(소식을 띄울 때) */
  acting: (now: number, ms?: number) => boolean;
  draw: (g: CanvasRenderingContext2D, now: number, spot: PalSpot, left: number) => void;
}

export function palActor(pal: Pal | undefined): PalActor {
  let at = -Infinity;
  return {
    act: (now) => (at = now),
    acting: (now, ms = LEAP_MS) => now - at < ms,
    draw(g, now, { x, y, size = 28, to }, left) {
      if (!pal) return;
      const k = Math.max(0, Math.min(1, (now - at) / LEAP_MS));
      // 갔다가 돌아온다
      const go = k > 0 && k < 1 ? Math.sin(k * Math.PI) : 0;
      const dx = to ? (to.x - x) * go : 0;
      const dy = to ? (to.y - y) * go : -34 * go;
      drawPet(g, pal.emoji, x + dx, y + dy, now, {
        size,
        moving: go > 0,
        face: to ? Math.sign(to.x - x) || 1 : 1,
        glow: pal.glow,
      });
      if (left <= 0) return;
      g.save();
      g.font = '11px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('🐾'.repeat(left), x, y + size * 0.82);
      g.restore();
    },
  };
}
