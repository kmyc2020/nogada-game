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

const blob = (g: Ctx, color: string, x: number, y: number, rx: number, ry: number, turn = 0) => {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  g.fill();
};
const line = (g: Ctx, color: string, width: number, points: readonly number[]) => {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  for (let i = 0; i < points.length; i += 2) g.lineTo(points[i]!, points[i + 1]!);
  g.stroke();
};
const eye = (g: Ctx, x: number, y: number, color = '#1b1b1b') => {
  blob(g, color, x, y, 1.3, 1.7);
  blob(g, '#fff', x - 0.4, y - 0.6, 0.5, 0.5);
};

/** 전설 펫(M8-06c)은 직접 그린다. 폭 22쯤, 왼쪽을 본다 */
const ART: Record<string, (g: Ctx, now: number) => void> = {
  // 숯돼지: 까만 몸의 틈마다 불빛, 등에 숯불
  '🐖': (g, now) => {
    const hot = 0.6 + Math.sin(now / 260) * 0.4;
    for (const [dx, h] of [
      [-1, 7],
      [3, 10],
      [7, 6],
    ] as const) {
      const lick = h + Math.sin(now / 90 + dx) * 2;
      blob(g, '#f76707', dx, -6 - lick / 2, 2.4, lick / 2 + 1);
      blob(g, '#ffd43b', dx, -5 - lick / 3, 1.2, lick / 3);
    }
    for (const x of [-4, 0, 5, 9]) blob(g, '#211a18', x, 8, 1.9, 3.4);
    blob(g, '#352a27', 3, 1.5, 10, 7.5);
    blob(g, '#40332f', -7, -0.5, 6.4, 6);
    blob(g, '#211a18', -4.5, -6.5, 2.4, 3.2, 0.5);
    blob(g, '#211a18', -9.5, -6, 2, 2.8, -0.5);
    line(g, `rgba(255,120,30,${hot})`, 1.3, [0, -3, 3, 0, 1, 3, 5, 6]);
    line(g, `rgba(255,170,60,${hot})`, 1.1, [7, -3, 9, 1, 7, 4]);
    blob(g, '#e8896b', -12, 1.5, 2.6, 2.2);
    blob(g, '#6b2f22', -12.8, 1.5, 0.5, 0.8);
    blob(g, '#6b2f22', -11.2, 1.5, 0.5, 0.8);
    eye(g, -8, -1.5, '#ff922b');
    line(g, '#352a27', 1.6, [12.5, 0, 15, -2, 14, -4]);
  },
  // 꼬마 거미: 안개빛 털, 초롱초롱한 눈, 은실
  '🕷️': (g, now) => {
    for (const side of [-1, 1])
      for (let i = 0; i < 4; i++) {
        const step = Math.sin(now / 130 + i * 1.7 + side) * 1.3;
        const at = 3 + i * 2.6;
        line(g, '#5b4d7d', 1.7, [
          side * 4,
          1,
          side * (at + 5),
          -5 + i * 2.6 + step,
          side * (at + 6),
          6 + i + step,
        ]);
      }
    blob(g, '#7d6ba6', 4, -2, 7.5, 7);
    blob(g, '#b7a6dc', 4, -4.5, 3.4, 2.4);
    line(g, 'rgba(255,255,255,0.8)', 0.8, [1, -2, 4, 1, 7, -2]);
    blob(g, '#927fbd', -4.5, 1.5, 6, 5.4);
    eye(g, -7, 0.5);
    eye(g, -3, 0.5);
    eye(g, -8.6, -2.2);
    eye(g, -1.8, -2.4);
    blob(g, '#f4a7b9', -8.6, 3.4, 1.2, 0.8);
    blob(g, '#f4a7b9', -1.4, 3.4, 1.2, 0.8);
  },
  // 새끼 이무기: 푸른 몸을 세 번 굽이치고 작은 뿔과 여의주
  '🐍': (g, now) => {
    for (let i = 13; i >= 0; i--) {
      const x = -5 + i * 1.5;
      const y = 5 - Math.sin(i * 0.75 + now / 240) * 3.4 - (i < 4 ? (4 - i) * 2.2 : 0);
      blob(g, i % 2 ? '#1c7ed6' : '#228be6', x, y, 4.4 - i * 0.2, 4.2 - i * 0.2);
      if (i % 3 === 0) blob(g, '#a5d8ff', x, y + 2, 2.4 - i * 0.1, 1.3);
    }
    line(g, '#ffe066', 1.6, [-5, -9, -3.4, -13, -1.5, -14]);
    line(g, '#ffe066', 1.6, [-8, -9, -8.4, -13]);
    blob(g, '#339af0', -7.5, -5, 5.6, 4.8);
    blob(g, '#74c0fc', -11, -3.5, 3.2, 2.6);
    eye(g, -7.8, -6);
    line(g, '#ffe066', 0.9, [-12, -2.5, -15, -1 + Math.sin(now / 200)]);
    const spark = 0.6 + Math.sin(now / 110) * 0.4;
    blob(g, `rgba(255,236,153,${spark * 0.6})`, -13, 6, 4.4, 4.4);
    blob(g, '#fff3bf', -13, 6, 2.4, 2.4);
  },
  // 흰 범 새끼: 하얀 털에 푸른 줄무늬
  '🐯': (g, now) => {
    const wag = Math.sin(now / 260) * 3;
    line(g, '#f1f3f9', 3, [10, 2, 15, -2, 15 + wag * 0.4, -8]);
    line(g, '#5c6fb1', 3, [15 + wag * 0.3, -6.4, 15 + wag * 0.4, -8]);
    for (const x of [-3, 1, 6, 10]) blob(g, '#dfe4f2', x, 8, 2.1, 3.4);
    blob(g, '#f8f9fd', 4, 1.5, 10, 6.6);
    for (const x of [2, 6, 10]) line(g, '#5c6fb1', 1.5, [x, -4.4, x - 1, 0.5]);
    blob(g, '#f8f9fd', -11, -9.4, 2.4, 2.4);
    blob(g, '#f8f9fd', -2.6, -9.4, 2.4, 2.4);
    blob(g, '#f6b8c4', -11, -9.2, 1.2, 1.2);
    blob(g, '#f6b8c4', -2.6, -9.2, 1.2, 1.2);
    blob(g, '#ffffff', -7, -3.5, 7, 6.3);
    line(g, '#5c6fb1', 1.4, [-7, -9.4, -7, -7]);
    line(g, '#5c6fb1', 1.4, [-1, -4, -3, -3.4]);
    line(g, '#5c6fb1', 1.4, [-13, -4, -11.4, -3.4]);
    eye(g, -9.8, -3.6, '#1864ab');
    eye(g, -5, -3.6, '#1864ab');
    blob(g, '#e8798f', -7.4, -1, 1.2, 0.9);
    line(g, '#495057', 0.8, [-9, 1, -7.4, 0.2, -5.8, 1]);
  },
};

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
  const art = ART[emoji];
  if (art) {
    g.save();
    g.scale(size / 22, size / 22);
    art(g, now);
    g.restore();
  } else g.fillText(emoji, 0, 0);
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
