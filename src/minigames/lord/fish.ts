/** 물의 주인 넷의 그림(M9-20a). 오른쪽을 보고, 몸 길이가 100인 자리에 그린다 */
import type { LordDef } from '../../data/schema';
import type { Ctx } from '../fair/frame';

export type LordArt = Pick<LordDef, 'kind' | 'colors'>;

function eye(g: Ctx, x: number, y: number, r: number) {
  g.fillStyle = '#fff7d6';
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
  g.fillStyle = '#1b1a1f';
  g.beginPath();
  g.arc(x + r * 0.25, y, r * 0.55, 0, 7);
  g.fill();
}

export function drawLord(
  g: Ctx,
  art: LordArt,
  x: number,
  y: number,
  o: { size: number; now: number; turn?: number; flip?: boolean; shadow?: number },
): void {
  const [dark, pale] = art.colors;
  const wag = Math.sin(o.now / 210) * 0.16;
  g.save();
  g.translate(x, y);
  g.rotate(o.turn ?? 0);
  g.scale((o.flip ? -1 : 1) * (o.size / 100), o.size / 100);
  // shadow = 물속에 잠긴 만큼(0 다 보임 ~ 1 그림자만)
  const deep = o.shadow ?? 0;
  g.globalAlpha *= 1 - deep * 0.45;
  const back = deep > 0.6 ? '#12324a' : dark;
  const belly = deep > 0.6 ? '#12324a' : pale;
  g.lineJoin = 'round';
  g.strokeStyle = 'rgba(20,24,30,0.75)';
  g.lineWidth = 2;

  if (art.kind === 'ribbon') {
    // 물결치는 긴 띠
    const mid = (i: number) => Math.sin(o.now / 260 - i * 0.75) * 7 * (1 - i / 14);
    g.beginPath();
    g.moveTo(54, 2);
    for (let i = 0; i <= 12; i++) g.lineTo(40 - i * 8.6, mid(i) - (13 - i * 0.95));
    for (let i = 12; i >= 0; i--) g.lineTo(40 - i * 8.6, mid(i) + (12 - i * 0.92));
    g.closePath();
    g.fillStyle = back;
    g.fill();
    g.stroke();
    if (deep <= 0.6) {
      g.strokeStyle = belly;
      g.lineWidth = 6;
      g.beginPath();
      for (let i = 0; i <= 11; i++) g.lineTo(36 - i * 8.6, mid(i) + 2);
      g.stroke();
      g.strokeStyle = '#e9d27a';
      g.lineWidth = 3;
      g.beginPath();
      for (let i = 0; i <= 11; i++) g.lineTo(34 - i * 8.6, mid(i) - (14 - i * 0.95));
      g.stroke();
      g.fillStyle = '#f7ecc0';
      g.beginPath();
      g.arc(34, -20, 7, 0.6, 5.2);
      g.arc(37, -21, 5, 4.6, 1.2, true);
      g.fill();
      eye(g, 42, -3, 4.5);
      g.strokeStyle = '#20242c';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(54, 3);
      g.lineTo(43, 6);
      g.stroke();
    }
    g.restore();
    return;
  }

  // 꼬리
  g.save();
  g.translate(-40, 0);
  g.rotate(wag);
  g.fillStyle = back;
  g.beginPath();
  g.moveTo(6, 0);
  g.lineTo(-20, -20);
  g.quadraticCurveTo(-10, 0, -20, 20);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
  // 등지느러미
  g.fillStyle = back;
  g.beginPath();
  g.moveTo(-22, -18);
  for (let i = 0; i < 6; i++) {
    g.lineTo(-18 + i * 8, -34 + Math.abs(i - 2.5) * 2);
    g.lineTo(-14 + i * 8, -22);
  }
  g.closePath();
  g.fill();
  g.stroke();
  // 몸
  const body = () => {
    g.beginPath();
    g.moveTo(50, 2);
    g.bezierCurveTo(38, -30, -14, -30, -44, -3);
    g.bezierCurveTo(-16, 30, 36, 28, 50, 2);
    g.closePath();
  };
  body();
  g.fillStyle = back;
  g.fill();
  if (deep <= 0.6) {
    g.save();
    body();
    g.clip();
    g.fillStyle = belly;
    g.beginPath();
    g.ellipse(6, 24, 52, 17, 0, 0, 7);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.14)';
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 6; c++) {
        g.beginPath();
        g.arc(-26 + c * 9 + (r % 2) * 4, -13 + r * 8, 4, 0, Math.PI);
        g.fill();
      }
    g.restore();
  }
  body();
  g.stroke();
  // 옆지느러미
  g.save();
  g.translate(12, 9);
  g.rotate(0.5 + wag);
  g.fillStyle = back;
  g.beginPath();
  g.ellipse(-8, 3, 12, 6, 0, 0, 7);
  g.fill();
  g.stroke();
  g.restore();
  if (art.kind === 'mossback') {
    // 등에 자란 이끼와 소나무 한 그루
    g.fillStyle = deep > 0.6 ? back : '#7f9a52';
    g.beginPath();
    g.ellipse(2, -21, 27, 8, 0, 0, 7);
    g.fill();
    g.fillStyle = deep > 0.6 ? back : '#6d4a2c';
    g.fillRect(-1, -48, 5, 28);
    g.fillStyle = deep > 0.6 ? back : '#3f6b3a';
    for (const [px, py, w] of [
      [2, -50, 17],
      [-8, -42, 13],
      [13, -40, 12],
    ] as const) {
      g.beginPath();
      g.ellipse(px, py, w, 6, 0, 0, 7);
      g.fill();
    }
  }
  if (deep <= 0.6) {
    if (art.kind === 'barnacle')
      for (const [px, py, r] of [
        [-24, -8, 4],
        [-12, -16, 5],
        [2, -19, 4],
        [14, -14, 5],
        [-4, -6, 3.4],
        [22, -4, 3.4],
        [-30, 3, 3],
      ] as const) {
        g.fillStyle = '#e9e4d6';
        g.beginPath();
        g.arc(px, py, r, 0, 7);
        g.fill();
        g.fillStyle = '#6b7377';
        g.beginPath();
        g.arc(px, py, r * 0.4, 0, 7);
        g.fill();
      }
    eye(g, 34, -6, art.kind === 'whisker' ? 6 : 5);
    g.strokeStyle = '#20242c';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(49, 4);
    g.quadraticCurveTo(41, 11, 34, 8);
    g.stroke();
    if (art.kind === 'whisker') {
      g.strokeStyle = '#f4ecd0';
      g.lineWidth = 2.4;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(47, 6);
        g.quadraticCurveTo(46 + s * 14, 20, 30 + s * 22, 30 + wag * 20);
        g.stroke();
      }
      // 흰 눈썹
      g.beginPath();
      g.moveTo(27, -14);
      g.lineTo(40, -16);
      g.stroke();
    }
  }
  g.restore();
}
