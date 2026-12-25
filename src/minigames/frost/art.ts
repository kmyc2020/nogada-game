/** 얼음 고장의 그림(M9-60d): 얼음집, 화롯불, 얼음 기둥, 오로라, 물고기, 썰매 */
import type { PetLook } from '../../core/pets';
import type { FrostFish } from '../../data/frost';
import { drawPet } from '../../gfx/pet';
import { box, write, type Ctx } from '../fair/frame';
import { drawFire, speck } from '../sand/art';

/** 낮은 소리(붉음)에서 높은 소리(푸름)로 */
export const TONES = ['#ff7285', '#ffb35c', '#f3ec7a', '#63e0b0', '#7ab8ff'] as const;

export const disc = (g: Ctx, x: number, y: number, rx: number, ry: number, fill: string): void => {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
};

/** 북쪽 밤하늘과 별 */
export function drawNight(g: Ctx, w: number, h: number, now: number): void {
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#0b1538');
  sky.addColorStop(0.7, '#1f3a72');
  sky.addColorStop(1, '#4a6fa5');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#ffffff';
  const n = Math.min(160, Math.round((w * h) / 900));
  for (let i = 0; i < n; i++) {
    g.globalAlpha = 0.35 + 0.4 * speck(i, 4) + 0.15 * Math.sin(now / 600 + i * 1.7);
    const r = 1 + speck(i, 3) * 1.4;
    g.fillRect(speck(i) * w, speck(i, 2) * h * 0.9, r, r);
  }
  g.globalAlpha = 1;
}

/** 오로라 장막. power 0~1 */
export function drawAurora(
  g: Ctx,
  w: number,
  h: number,
  now: number,
  power: number,
  tones: readonly string[] = ['#5fe3b4', '#7ab8ff', '#b58cff'],
): void {
  if (power <= 0) return;
  g.save();
  g.globalCompositeOperation = 'lighter';
  const step = w > 900 ? 8 : 6;
  tones.forEach((tone, b) => {
    const tall = h * (0.5 + 0.12 * (b % 2));
    const veil = g.createLinearGradient(0, 0, 0, tall);
    veil.addColorStop(0, `${tone}00`);
    veil.addColorStop(0.72, `${tone}99`);
    veil.addColorStop(0.9, `${tone}cc`);
    veil.addColorStop(1, `${tone}00`);
    g.fillStyle = veil;
    for (let x = -step; x < w + step; x += step) {
      const u = x / 130 + b * 2.1;
      const y = h * (0.02 + b * 0.11) + Math.sin(u + now / 2600) * h * 0.09;
      const wave = 0.5 + 0.5 * Math.sin(x / 47 + b * 3 - now / 900);
      g.globalAlpha = power * (0.14 + 0.4 * wave);
      g.save();
      g.translate(x, y + Math.sin(u * 2.3 - now / 1700) * h * 0.04);
      g.fillRect(0, 0, step, tall);
      g.restore();
    }
  });
  g.restore();
}

/** 떨어지는 눈 */
export function drawSnow(g: Ctx, w: number, h: number, now: number, n: number): void {
  g.fillStyle = '#ffffff';
  for (let i = 0; i < n; i++) {
    const fall = 0.02 + speck(i, 5) * 0.035;
    const y = (speck(i, 2) * h + now * fall) % (h + 10);
    const x = (speck(i) * w + Math.sin(now / 1400 + i) * 14 + w) % w;
    g.globalAlpha = 0.45 + speck(i, 3) * 0.45;
    g.beginPath();
    g.arc(x, y - 5, 1.2 + speck(i, 7) * 1.8, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
}

/** 얼음집. 안에 불이 들면 벽돌 틈과 문이 노랗게 빛난다. 원점은 문 앞바닥 */
export function drawIgloo(g: Ctx, lit: boolean, size: number): void {
  g.save();
  g.scale(size, size);
  disc(g, 0, 2, 62, 14, 'rgba(40,60,110,0.25)');
  const dome = g.createLinearGradient(-50, -60, 50, 0);
  dome.addColorStop(0, '#ffffff');
  dome.addColorStop(1, lit ? '#f3d9ae' : '#a9c3e0');
  g.fillStyle = dome;
  g.beginPath();
  g.moveTo(-54, 0);
  g.bezierCurveTo(-54, -76, 54, -76, 54, 0);
  g.closePath();
  g.fill();
  g.strokeStyle = lit ? 'rgba(226,150,60,0.7)' : 'rgba(96,128,176,0.55)';
  g.lineWidth = 1.8;
  g.stroke();
  g.save();
  g.clip();
  for (const y of [-15, -30, -44]) {
    g.beginPath();
    g.moveTo(-56, y + 2);
    g.quadraticCurveTo(0, y - 7, 56, y + 2);
    g.stroke();
  }
  for (let r = 0; r < 4; r++)
    for (let i = -3; i <= 3; i++) {
      const x = i * 17 + (r % 2) * 8;
      g.beginPath();
      g.moveTo(x, -r * 15 - 1);
      g.lineTo(x * 0.96, -r * 15 - 17);
      g.stroke();
    }
  g.restore();
  // 문굴
  g.fillStyle = '#dfeaf6';
  g.beginPath();
  g.ellipse(0, 0, 23, 30, 0, Math.PI, 0);
  g.fill();
  g.stroke();
  g.fillStyle = lit ? '#ffc65a' : '#2b3c63';
  g.beginPath();
  g.ellipse(0, 0, 15, 22, 0, Math.PI, 0);
  g.fill();
  if (lit) {
    g.fillStyle = 'rgba(255,214,120,0.35)';
    g.beginPath();
    g.moveTo(-15, 0);
    g.lineTo(15, 0);
    g.lineTo(28, 22);
    g.lineTo(-28, 22);
    g.fill();
  }
  g.restore();
}

/** 큰 화롯불. 따뜻해질수록 커진다 */
export function drawHearth(g: Ctx, stage: number, now: number): void {
  disc(g, 0, 4, 46, 17, '#5a6684');
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    disc(g, Math.cos(a) * 41, 4 + Math.sin(a) * 14, 9, 7, i % 2 ? '#8d97ab' : '#a9b2c3');
  }
  disc(g, 0, 4, 30, 9, '#3b2a2a');
  g.save();
  g.scale(0.6 + stage * 0.2, 0.6 + stage * 0.2);
  drawFire(g, now, true);
  g.restore();
  for (let i = 0; i < 3 + stage * 2; i++) {
    const k = (now / 1500 + speck(i)) % 1;
    g.globalAlpha = 1 - k;
    g.fillStyle = '#ffd27a';
    g.fillRect(
      (speck(i, 2) - 0.5) * 40 + Math.sin(now / 300 + i) * 5,
      -20 - k * (50 + stage * 14),
      2.6,
      2.6,
    );
  }
  g.globalAlpha = 1;
}

export function drawLog(g: Ctx): void {
  g.fillStyle = '#7b4b2a';
  g.beginPath();
  g.roundRect(-16, -5, 32, 10, 5);
  g.fill();
  disc(g, 15, 0, 4, 5, '#d9a066');
  g.strokeStyle = '#8f5a33';
  g.lineWidth = 1.2;
  g.beginPath();
  g.arc(15, 0, 2, 0, Math.PI * 2);
  g.stroke();
}

/** 얼음 기둥. i가 클수록 짧고 소리가 높다. 원점은 바닥 가운데 */
export function drawPillar(g: Ctx, i: number, size: number, glow: number): void {
  const w = 15 * size;
  const h = (92 - i * 11) * size;
  disc(g, 0, 2, w * 1.5, w * 0.5, 'rgba(40,60,110,0.3)');
  const ice = g.createLinearGradient(-w, 0, w, 0);
  ice.addColorStop(0, '#eefaff');
  ice.addColorStop(0.5, '#b8dcf2');
  ice.addColorStop(1, '#7fa9d0');
  const shape = () => {
    g.beginPath();
    g.moveTo(-w, 0);
    g.lineTo(-w * 0.8, -h * 0.82);
    g.lineTo(-w * 0.1, -h);
    g.lineTo(w * 0.8, -h * 0.8);
    g.lineTo(w, 0);
    g.quadraticCurveTo(0, w * 0.6, -w, 0);
    g.closePath();
  };
  shape();
  g.fillStyle = ice;
  g.fill();
  g.save();
  g.globalAlpha = 0.28 + glow * 0.6;
  g.fillStyle = TONES[i]!;
  g.fill();
  g.restore();
  g.strokeStyle = glow > 0 ? '#ffffff' : 'rgba(255,255,255,0.75)';
  g.lineWidth = 2 + glow * 2;
  g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.7)';
  g.lineWidth = 2.5 * size;
  g.beginPath();
  g.moveTo(-w * 0.45, -h * 0.72);
  g.lineTo(-w * 0.55, -h * 0.2);
  g.stroke();
}

/** 줄에 매단 등불 */
export function drawLanterns(
  g: Ctx,
  from: readonly [number, number],
  to: readonly [number, number],
  now: number,
): void {
  g.strokeStyle = '#5b4a3a';
  g.lineWidth = 4;
  for (const [x, y] of [from, to]) {
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x, y - 78);
    g.stroke();
  }
  const mid = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 - 78 + 34] as const;
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(from[0], from[1] - 78);
  g.quadraticCurveTo(mid[0], mid[1], to[0], to[1] - 78);
  g.stroke();
  for (let i = 1; i < 6; i++) {
    const k = i / 6;
    const x = (1 - k) ** 2 * from[0] + 2 * k * (1 - k) * mid[0] + k * k * to[0];
    const y = (1 - k) ** 2 * (from[1] - 78) + 2 * k * (1 - k) * mid[1] + k * k * (to[1] - 78);
    const s = 1 + Math.sin(now / 700 + i) * 0.08;
    disc(g, x, y + 9, 17 * s, 17 * s, 'rgba(255,200,100,0.28)');
    disc(g, x, y + 9, 6.5, 8, ['#ffb347', '#ff8f6b', '#ffd76a'][i % 3]!);
  }
}

export function drawSnowman(g: Ctx): void {
  disc(g, 0, 14, 18, 7, 'rgba(40,60,110,0.25)');
  disc(g, 0, 2, 16, 15, '#ffffff');
  disc(g, 0, -18, 11, 11, '#f4f8ff');
  g.fillStyle = '#d8483c';
  g.fillRect(-10, -10, 20, 5);
  g.fillRect(5, -8, 5, 13);
  disc(g, -4, -20, 1.6, 1.6, '#333');
  disc(g, 4, -20, 1.6, 1.6, '#333');
  g.fillStyle = '#f08a3c';
  g.beginPath();
  g.moveTo(0, -18);
  g.lineTo(9, -15);
  g.lineTo(0, -14);
  g.fill();
}

/** 성에가 깎은 것. 받침 위에 오리나 데리고 온 동료의 모습 */
export function drawStatue(g: Ctx, look: PetLook | null, now: number): void {
  disc(g, 0, 4, 26, 9, 'rgba(40,60,110,0.25)');
  g.fillStyle = '#bcd6ea';
  g.beginPath();
  g.roundRect(-20, -12, 40, 16, 4);
  g.fill();
  g.strokeStyle = '#ffffff';
  g.lineWidth = 1.8;
  g.stroke();
  if (look) {
    g.save();
    g.globalAlpha = 0.9;
    // 얼음빛으로 바랜 모습
    g.filter = 'grayscale(1) brightness(1.35) sepia(0.4) hue-rotate(165deg) saturate(1.8)';
    drawPet(g, look.emoji, 0, -30, 0, { size: 30 });
    g.filter = 'none';
    g.restore();
  } else {
    g.fillStyle = '#e4f4ff';
    g.strokeStyle = '#8fb6d8';
    g.beginPath();
    g.ellipse(2, -23, 17, 11, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.beginPath();
    g.arc(-10, -38, 8.5, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(-17, -39);
    g.lineTo(-27, -35);
    g.lineTo(-17, -33);
    g.fill();
    g.stroke();
    disc(g, -12, -40, 1.5, 1.5, '#4a6c94');
  }
  const k = (now / 1300) % 2;
  if (k < 1) sparkle(g, 14 - k * 20, -44 + k * 12, 6 * Math.sin(k * Math.PI));
}

export function sparkle(g: Ctx, x: number, y: number, r: number, fill = '#ffffff'): void {
  g.fillStyle = fill;
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const d = i % 2 ? r * 0.28 : r;
    g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  g.fill();
}

export function drawPot(g: Ctx, now: number): void {
  disc(g, 0, 6, 26, 9, 'rgba(40,60,110,0.25)');
  g.fillStyle = '#3f4654';
  g.beginPath();
  g.moveTo(-22, -16);
  g.quadraticCurveTo(-24, 8, 0, 8);
  g.quadraticCurveTo(24, 8, 22, -16);
  g.fill();
  disc(g, 0, -16, 22, 7, '#59617a');
  disc(g, 0, -16, 18, 5, '#e6b56a');
  for (let i = 0; i < 4; i++) {
    const k = (now / 1900 + i / 4) % 1;
    g.globalAlpha = 0.5 * (1 - k);
    disc(g, Math.sin(now / 500 + i * 2) * 8, -24 - k * 44, 6 + k * 9, 5 + k * 7, '#ffffff');
  }
  g.globalAlpha = 1;
}

export function drawFeast(g: Ctx): void {
  disc(g, 0, 16, 84, 14, 'rgba(40,60,110,0.25)');
  g.fillStyle = '#7b4b2a';
  g.fillRect(-66, 0, 7, 16);
  g.fillRect(59, 0, 7, 16);
  box(g, -78, -22, 156, 26, '#c98a52', '#7b4b2a', 8);
  g.font = '22px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#000';
  ['🍲', '🍡', '🥔', '🍲', '🍢'].forEach((e, i) => g.fillText(e, -60 + i * 30, -20));
}

export function drawSled(g: Ctx): void {
  g.strokeStyle = '#6b4327';
  g.lineWidth = 4;
  g.lineCap = 'round';
  for (const x of [-13, 13]) {
    g.beginPath();
    g.moveTo(x, -22);
    g.lineTo(x, 20);
    g.quadraticCurveTo(x, 29, x * 0.6, 30);
    g.stroke();
  }
  g.lineWidth = 6;
  g.strokeStyle = '#d8483c';
  for (const y of [-15, -4, 7, 17]) {
    g.beginPath();
    g.moveTo(-15, y);
    g.lineTo(15, y);
    g.stroke();
  }
}

/** 물고기. 원점은 몸 가운데, 왼쪽을 본다 */
export function drawFish(g: Ctx, f: FrostFish, len: number, now: number): void {
  const w = len / 2;
  const h = len * (f.id === 'smelt' ? 0.12 : f.id === 'sleepy' ? 0.22 : 0.19);
  const flick = Math.sin(now / 140) * h * 0.35;
  let skin: string | CanvasGradient = f.color;
  if (f.id === 'aurora') {
    const glow = g.createLinearGradient(-w, 0, w, 0);
    ['#7fe0c0', '#7ab8ff', '#c59bff', '#ff9ecb'].forEach((c, i) => glow.addColorStop(i / 3, c));
    skin = glow;
  }
  g.fillStyle = skin;
  g.strokeStyle = 'rgba(25,45,85,0.6)';
  g.lineWidth = Math.max(1.4, len / 60);
  // 꼬리
  g.beginPath();
  g.moveTo(w * 0.72, 0);
  g.lineTo(w * 1.18, -h * 0.95 + flick);
  g.quadraticCurveTo(w * 1.02, flick * 0.6, w * 1.18, h * 0.95 + flick);
  g.closePath();
  g.fill();
  g.stroke();
  // 등지느러미
  g.beginPath();
  g.moveTo(-w * 0.15, -h * 0.85);
  g.quadraticCurveTo(w * 0.15, -h * 1.75, w * 0.42, -h * 0.6);
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(-w, 0);
  g.quadraticCurveTo(-w * 0.45, -h * 1.5, w * 0.8, -h * 0.12);
  g.quadraticCurveTo(w * 0.8, h * 0.12, w * 0.78, h * 0.14);
  g.quadraticCurveTo(-w * 0.45, h * 1.5, -w, 0);
  g.fill();
  g.stroke();
  g.save();
  g.clip();
  g.fillStyle = 'rgba(255,255,255,0.4)';
  g.fillRect(-w, h * 0.3, len, h);
  if (f.id === 'spot' || f.id === 'aurora')
    for (let i = 0; i < 12; i++)
      disc(
        g,
        (speck(i, 3) - 0.35) * w * 1.3,
        (speck(i, 5) - 0.65) * h * 1.4,
        len / 45,
        len / 45,
        f.id === 'spot' ? 'rgba(90,45,25,0.75)' : 'rgba(255,255,255,0.9)',
      );
  g.restore();
  const ex = -w * 0.68;
  const ey = -h * 0.2;
  const er = Math.max(2.6, len / 28);
  if (f.id === 'sleepy') {
    g.beginPath();
    g.arc(ex, ey - er * 0.4, er, 0.2, Math.PI - 0.2);
    g.stroke();
  } else {
    disc(g, ex, ey, er, er, '#ffffff');
    disc(g, ex - er * 0.15, ey, er * 0.6, er * 0.6, f.id === 'redeye' ? '#d8262a' : '#222');
  }
  if (f.id === 'sleepy' || f.id === 'elder') {
    // 수염
    g.strokeStyle = f.id === 'elder' ? '#ffffff' : '#4a4638';
    g.lineWidth = Math.max(1.6, len / 70);
    for (const s of f.id === 'elder' ? [0.6, 1, 1.4] : [0.7, 1.1]) {
      g.beginPath();
      g.moveTo(-w * 0.92, h * 0.2);
      g.quadraticCurveTo(-w * 1.05, h * s, -w * (0.6 + s * 0.15), h * (1 + s * 0.6) + flick * 0.4);
      g.stroke();
    }
  }
}

/** 판 왼쪽 위의 '그만' 단추 */
export const QUIT = { x: 10, y: 10, w: 66, h: 44 } as const;
export const hitsQuit = (p: { x: number; y: number }): boolean =>
  p.x >= QUIT.x && p.x <= QUIT.x + QUIT.w && p.y >= QUIT.y && p.y <= QUIT.y + QUIT.h;
export function drawQuit(g: Ctx, label: string): void {
  box(g, QUIT.x, QUIT.y, QUIT.w, QUIT.h, 'rgba(255,255,255,0.92)', '#5f7fae', 14);
  write(g, label, QUIT.x + QUIT.w / 2, QUIT.y + QUIT.h / 2 + 1, 15, '#2b3c63');
}
/** 판 위쪽의 말 한 줄. 좁으면 '그만' 단추 아래, 넓으면 그 옆 */
export function say(
  g: Ctx,
  w: number,
  s: string,
  y = w > 500 ? 14 : 62,
  tone = 'rgba(28,42,84,0.88)',
): void {
  g.font = 'bold 16px system-ui, sans-serif';
  const wide = Math.min(w - 16, g.measureText(s).width + 30);
  box(g, (w - wide) / 2, y, wide, 36, tone, '#ffffff', 18);
  write(g, s, w / 2, y + 19, 16, '#ffffff', 'center', true, wide - 16);
}
