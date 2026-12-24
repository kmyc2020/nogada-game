/** 판에 함께 온 펫(M8-08e): 한쪽에 앉아 있다가 재주를 부리면 튀어 오른다. 남은 횟수는 발자국으로 보인다 */
import { palLeft, palName, palTeam, type Pal, type PalTrick } from '../../core/jobs/pal';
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
  /** 함께 온 마릿수 */
  count: number;
  /** 이 재주를 가진 펫이 나선다. spent = 이번까지 쓴 횟수(적으면 그 차례의 펫만 나선다) */
  act: (now: number, trick: PalTrick | readonly PalTrick[], spent?: number) => void;
  /** 방금 나선 펫의 이름 */
  who: () => string;
  /** 방금 재주를 부렸는지(소식을 띄울 때) */
  acting: (now: number, ms?: number) => boolean;
  /** 여럿이면 왼쪽으로 나란히 앉는다. spent = 남은 횟수를 보일 재주와 지금까지 쓴 횟수 */
  draw: (
    g: CanvasRenderingContext2D,
    now: number,
    spot: PalSpot,
    spent?: Partial<Record<PalTrick, number>>,
  ) => void;
}

export function palActor(pals: readonly Pal[]): PalActor {
  let at = -Infinity;
  let doing: readonly Pal[] = [];
  // 재주가 여럿이어도 한 마리로 그린다(M8-10b)
  const team = palTeam(pals);
  return {
    count: team.length,
    act: (now, trick, spent) => {
      at = now;
      const tricks = typeof trick === 'string' ? [trick] : trick;
      doing = pals.filter((p) => tricks.includes(p.trick));
      if (spent === undefined || typeof trick !== 'string') return;
      const [before, after] = [palLeft(pals, trick, spent - 1), palLeft(pals, trick, spent)];
      doing = pals.filter((_, i) => before[i]! > after[i]!);
    },
    who: () => palName(doing),
    acting: (now, ms = LEAP_MS) => now - at < ms,
    draw(g, now, { x: x0, y, size = 28, to }, spent = {}) {
      const k = Math.max(0, Math.min(1, (now - at) / LEAP_MS));
      team.forEach((pal, i) => {
        const x = x0 - i * size * 1.15;
        // 갔다가 돌아온다
        const go = doing.some((p) => p.no === pal.no) && k > 0 && k < 1 ? Math.sin(k * Math.PI) : 0;
        const dx = to ? (to.x - x) * go : 0;
        const dy = to ? (to.y - y) * go : -34 * go;
        drawPet(g, pal.emoji, x + dx, y + dy, now, {
          size,
          moving: go > 0,
          face: to ? Math.sign(to.x - x) || 1 : 1,
          glow: pal.glow,
        });
        const paws = pals.reduce((n, p, at) => {
          const used = p.no === pal.no ? spent[p.trick] : undefined;
          return n + (used === undefined ? 0 : palLeft(pals, p.trick, used)[at]!);
        }, 0);
        if (paws <= 0) return;
        g.save();
        g.font = '11px system-ui, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('🐾'.repeat(paws), x, y + size * 0.82);
        g.restore();
      });
    },
  };
}
