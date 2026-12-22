/** 동료 그림: 그림 문자 하나를 폴짝거리게. 마을·탐험·싸움이 함께 쓴다 */
import { shadow, type Ctx } from './figure';

export interface PetPose {
  /** 바라보는 쪽(오른쪽이면 양수) */
  face?: number;
  /** 걷는 중이면 폴짝인다 */
  moving?: boolean;
  size?: number;
  /** 땅에서 뜬 높이(까치) */
  lift?: number;
}

export function drawPet(
  g: Ctx,
  emoji: string,
  x: number,
  y: number,
  now: number,
  { face = -1, moving = false, size = 22, lift = 0 }: PetPose = {},
): void {
  const hop = moving
    ? Math.abs(Math.sin(now / 85)) * 5
    : Math.max(0, Math.sin(now / 520 + x)) * 1.5;
  shadow(g, x, y + size * 0.42, size * 0.42);
  g.save();
  g.translate(x, y - hop - lift);
  // 그림 문자는 대개 왼쪽을 본다
  g.scale(face > 0 ? -1 : 1, moving ? 1 : 1 + Math.sin(now / 420 + x) * 0.03);
  g.font = `${size}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#000';
  g.fillText(emoji, 0, 0);
  g.restore();
}

/** 친해진 만큼 채워진 하트 줄 */
export function drawHearts(g: Ctx, x: number, y: number, full: number, total: number): void {
  g.font = '15px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let i = 0; i < total; i++) {
    g.fillStyle = '#000';
    g.fillText(i < full ? '❤️' : '🤍', x + (i - (total - 1) / 2) * 18, y);
  }
}
