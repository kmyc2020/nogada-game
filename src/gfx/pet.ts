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
  /** 별식으로 자란 방향: 목도리 색, 몸집, 빛나는 정도(M8-02c) */
  ribbon?: { color: string; size: number; rank: number } | null;
  /** 레어부터 몸을 감싸는 속성 빛(M8-08e) */
  glow?: string | null;
}

export function drawPet(
  g: Ctx,
  emoji: string,
  x: number,
  y: number,
  now: number,
  {
    face = -1,
    moving = false,
    size: base = 22,
    lift = 0,
    ribbon = null,
    glow = null,
  }: PetPose = {},
): void {
  const size = base * (ribbon?.size ?? 1);
  const hop = moving
    ? Math.abs(Math.sin(now / 85)) * 5
    : Math.max(0, Math.sin(now / 520 + x)) * 1.5;
  shadow(g, x, y + size * 0.42, size * 0.42);
  if (glow) {
    const r = size * (0.95 + Math.sin(now / 480) * 0.06);
    const light = g.createRadialGradient(x, y - hop - lift, size * 0.2, x, y - hop - lift, r);
    light.addColorStop(0, `${glow}cc`);
    light.addColorStop(0.55, `${glow}66`);
    light.addColorStop(1, `${glow}00`);
    g.fillStyle = light;
    g.beginPath();
    g.arc(x, y - hop - lift, r, 0, Math.PI * 2);
    g.fill();
  }
  g.save();
  g.translate(x, y - hop - lift);
  // 그림 문자는 대개 왼쪽을 본다
  g.scale(face > 0 ? -1 : 1, moving ? 1 : 1 + Math.sin(now / 420 + x) * 0.03);
  g.font = `${size}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#000';
  g.fillText(emoji, 0, 0);
  if (ribbon) {
    // 목도리
    g.strokeStyle = ribbon.color;
    g.lineWidth = size * 0.16;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(0, size * 0.08, size * 0.4, 0.5, Math.PI - 0.5);
    g.stroke();
    g.beginPath();
    g.moveTo(size * 0.2, size * 0.4);
    g.lineTo(size * 0.32, size * 0.62);
    g.stroke();
    if (ribbon.rank > 1 && Math.sin(now / 300) > -0.3) {
      g.font = `${size * 0.4}px system-ui, sans-serif`;
      g.fillText('✨', size * 0.42, -size * 0.42);
    }
  }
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
