/** 모래 고장의 그림(M9-60c): 낙타, 옛 도읍의 다섯 자리, 천막과 좌판, 낮하늘과 밤하늘 */
import type { Ctx } from '../fair/frame';

export const INK = '#5b3a22';
const TAU = Math.PI * 2;

/** 자리마다 늘 같은 흩뿌림(0~1) */
export const speck = (i: number, k = 1): number => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

const oval = (g: Ctx, x: number, y: number, rx: number, ry: number, turn = 0) => {
  g.beginPath();
  g.ellipse(x, y, rx, ry, turn, 0, TAU);
};

/** 낮의 긴 그림자: 발밑에서 오른쪽 아래로 길게 눕는다 */
export function longShadow(g: Ctx, x: number, y: number, wide: number, long: number): void {
  g.fillStyle = 'rgba(120,62,40,0.24)';
  g.beginPath();
  g.moveTo(x - wide / 2, y);
  g.quadraticCurveTo(x, y + wide * 0.22, x + wide / 2, y);
  g.lineTo(x + wide * 0.36 + long, y + long * 0.34);
  g.quadraticCurveTo(x + long, y + long * 0.46, x - wide * 0.3 + long, y + long * 0.38);
  g.closePath();
  g.fill();
}

export interface CamelPose {
  face: 1 | -1;
  /** 걸음(라디안) */
  gait: number;
  moving?: boolean;
  sleep?: boolean;
  rug?: string;
  tilt?: number;
}

/** 옆모습 낙타. (x, y)는 발밑 */
export function drawCamel(g: Ctx, x: number, y: number, size: number, pose: CamelPose): void {
  g.save();
  g.translate(x, y);
  g.scale(size * pose.face, size);
  g.rotate((pose.tilt ?? 0) * pose.face);
  const fur = '#c98f52';
  const dark = '#a8703a';
  const down = pose.sleep ? 17 : 0;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (!pose.sleep)
    for (const [i, lx] of [-13, -7, 9, 15].entries()) {
      const s = pose.moving ? Math.sin(pose.gait + (i % 2) * Math.PI + (i > 1 ? 0.7 : 0)) : 0;
      g.strokeStyle = i % 2 ? fur : dark;
      g.lineWidth = 4.4;
      g.beginPath();
      g.moveTo(lx, -20);
      g.lineTo(lx + s * 4 + 1, -10);
      g.lineTo(lx + s * 7, -1 - Math.max(0, s) * 3);
      g.stroke();
    }
  g.translate(0, down);
  const bob = pose.moving ? Math.abs(Math.sin(pose.gait)) * 1.4 : 0;
  g.translate(0, -bob);
  // 꼬리
  g.strokeStyle = dark;
  g.lineWidth = 2.2;
  g.beginPath();
  g.moveTo(-20, -28);
  g.quadraticCurveTo(-27, -24, -25, -14);
  g.stroke();
  // 몸과 혹
  g.fillStyle = fur;
  oval(g, 0, -27, 21, 11);
  g.fill();
  oval(g, -3, -38, 9.5, 10);
  g.fill();
  // 목과 머리
  const nod = pose.sleep ? 14 : pose.moving ? Math.sin(pose.gait) * 1.2 : 0;
  g.strokeStyle = fur;
  g.lineWidth = 8;
  g.beginPath();
  g.moveTo(17, -28);
  g.quadraticCurveTo(29, -22, 30, -44 + nod);
  g.stroke();
  g.fillStyle = fur;
  oval(g, 35, -47 + nod, 9, 5.6, 0.14);
  g.fill();
  g.fillStyle = dark;
  oval(g, 28, -52 + nod, 2, 3.4, -0.5);
  g.fill();
  oval(g, 42, -45 + nod, 3, 3);
  g.fill();
  // 졸린 눈과 속눈썹
  g.strokeStyle = '#3a2415';
  g.lineWidth = 1.5;
  g.beginPath();
  if (pose.sleep) g.arc(34, -49 + nod, 2, 0.1, Math.PI - 0.1);
  else {
    g.moveTo(32, -50 + nod);
    g.lineTo(36.5, -49.4 + nod);
  }
  g.stroke();
  if (!pose.sleep) {
    g.fillStyle = '#2b1a10';
    oval(g, 34.4, -48.4 + nod, 1.5, 1.6);
    g.fill();
  }
  // 깔개와 술
  g.fillStyle = pose.rug ?? '#b8413a';
  g.beginPath();
  g.moveTo(-13, -37);
  g.quadraticCurveTo(-3, -52, 7, -37);
  g.lineTo(10, -21);
  g.quadraticCurveTo(-2, -17, -15, -21);
  g.closePath();
  g.fill();
  g.strokeStyle = '#ffd98a';
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(-14, -26);
  g.quadraticCurveTo(-2, -22, 9, -26);
  g.moveTo(-13, -31);
  g.quadraticCurveTo(-2, -27, 8, -31);
  g.stroke();
  g.restore();
}

const STONE = '#e2c190';
const STONE_DARK = '#b98d5c';
const LINE = '#8a5f3a';

function block(g: Ctx, x: number, y: number, w: number, h: number, fill = STONE): void {
  g.fillStyle = fill;
  g.beginPath();
  g.roundRect(x, y, w, h, 2.5);
  g.fill();
  g.strokeStyle = LINE;
  g.lineWidth = 1.4;
  g.stroke();
}

/** 옛 도읍의 한 자리. 바닥 가운데가 (0, 0)이고 가로 110, 세로 110 안에 든다. now는 물결과 종에만 쓴다 */
export const RUIN_ART: Record<string, (g: Ctx, now: number) => void> = {
  pillar(g) {
    block(g, -24, -10, 48, 10, STONE_DARK);
    block(g, -17, -92, 34, 82);
    block(g, -25, -104, 50, 13, STONE_DARK);
    g.strokeStyle = LINE;
    g.lineWidth = 1.6;
    g.beginPath();
    // 키를 잰 금
    for (const [i, h] of [22, 29, 33, 41, 46, 55, 62, 78].entries()) {
      g.moveTo(-14, -h);
      g.lineTo(-14 + 9 + speck(i) * 9, -h);
    }
    g.stroke();
    // 까치발 든 아이
    g.fillStyle = '#b8413a';
    oval(g, 8, -70, 3.4, 3.4);
    g.fill();
    g.fillRect(5.6, -66, 5, 10);
    g.strokeStyle = '#b8413a';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(6.5, -56);
    g.lineTo(6, -49);
    g.moveTo(9.5, -56);
    g.lineTo(10, -49);
    g.moveTo(8, -63);
    g.lineTo(1, -72);
    g.stroke();
  },
  gate(g) {
    block(g, -52, -84, 24, 84);
    block(g, 28, -84, 24, 84);
    g.fillStyle = 'rgba(70,40,30,0.72)';
    g.beginPath();
    g.moveTo(-28, 0);
    g.lineTo(-28, -56);
    g.quadraticCurveTo(0, -88, 28, -56);
    g.lineTo(28, 0);
    g.fill();
    block(g, -55, -102, 110, 20, STONE_DARK);
    // 활짝 열린 문짝
    g.fillStyle = '#7d5233';
    g.fillRect(-28, -54, 8, 54);
    g.fillRect(20, -54, 8, 54);
    // 물그릇 무늬
    g.strokeStyle = '#2f7f9c';
    g.lineWidth = 2.4;
    for (const x of [-32, 0, 32]) {
      g.beginPath();
      g.arc(x, -95, 7, 0, Math.PI);
      g.closePath();
      g.stroke();
    }
    g.fillStyle = '#2f7f9c';
    g.fillRect(-46, -60, 12, 3);
    g.fillRect(-46, -52, 12, 3);
    g.fillRect(34, -60, 12, 3);
    g.fillRect(34, -52, 12, 3);
  },
  mural(g) {
    block(g, -54, -100, 108, 100);
    g.fillStyle = '#f2dcae';
    g.fillRect(-48, -94, 96, 86);
    g.fillStyle = '#e59a54';
    oval(g, 33, -80, 8, 8);
    g.fill();
    g.fillStyle = '#d9b272';
    g.beginPath();
    g.moveTo(-48, -30);
    g.quadraticCurveTo(-20, -44, 6, -30);
    g.quadraticCurveTo(28, -42, 48, -30);
    g.lineTo(48, -8);
    g.lineTo(-48, -8);
    g.fill();
    const man = (x: number, y: number, c: string, h: number) => {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(x - 7, y);
      g.lineTo(x - 3.5, y - h);
      g.lineTo(x + 3.5, y - h);
      g.lineTo(x + 7, y);
      g.fill();
      oval(g, x, y - h - 4.5, 5, 5);
      g.fill();
    };
    man(-32, -16, '#8a5a8c', 24);
    man(-6, -16, '#2f7f9c', 26);
    man(30, -16, '#c0503f', 24);
    // 내민 물그릇
    g.strokeStyle = '#2f7f9c';
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(-9, -36);
    g.lineTo(-19, -36);
    g.moveTo(-28, -34);
    g.lineTo(-22, -34);
    g.stroke();
    g.fillStyle = '#45a7c4';
    g.beginPath();
    g.arc(-20, -39, 5, 0, Math.PI);
    g.fill();
    // 졸고 있는 임금님
    g.fillStyle = '#e5b53c';
    g.beginPath();
    g.moveTo(24, -47);
    g.lineTo(24, -55);
    g.lineTo(27.5, -51);
    g.lineTo(30, -57);
    g.lineTo(32.5, -51);
    g.lineTo(36, -55);
    g.lineTo(36, -47);
    g.fill();
    g.fillStyle = LINE;
    g.font = 'bold 9px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('쿨', 41, -52);
  },
  bell(g, now) {
    block(g, -40, -8, 80, 8, STONE_DARK);
    block(g, -38, -88, 11, 80);
    block(g, 27, -88, 11, 80);
    block(g, -46, -101, 92, 14, STONE_DARK);
    g.save();
    g.translate(0, -87);
    g.rotate(Math.sin(now / 700) * 0.05);
    g.fillStyle = '#6f8f7a';
    g.beginPath();
    g.moveTo(-9, 3);
    g.quadraticCurveTo(-13, 30, -21, 46);
    g.lineTo(21, 46);
    g.quadraticCurveTo(13, 30, 9, 3);
    g.closePath();
    g.fill();
    g.strokeStyle = '#3f5a4a';
    g.lineWidth = 2;
    g.stroke();
    // 김 나는 국그릇 무늬
    g.strokeStyle = '#d6e8c8';
    g.beginPath();
    g.arc(0, 27, 7, 0, Math.PI);
    g.closePath();
    g.moveTo(-3, 22);
    g.quadraticCurveTo(-6, 18, -3, 14);
    g.moveTo(3, 22);
    g.quadraticCurveTo(0, 18, 3, 14);
    g.stroke();
    g.fillStyle = '#3f5a4a';
    oval(g, 0, 49, 4, 4);
    g.fill();
    g.restore();
  },
  spring(g, now) {
    g.fillStyle = STONE_DARK;
    oval(g, 0, -20, 54, 22);
    g.fill();
    g.strokeStyle = LINE;
    g.lineWidth = 1.6;
    g.stroke();
    g.fillStyle = '#3f9fc0';
    oval(g, 0, -23, 43, 15.5);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineWidth = 1.6;
    for (const i of [0, 1]) {
      const k = (now / 2600 + i / 2) % 1;
      g.globalAlpha = 1 - k;
      oval(g, 0, -23, 6 + 34 * k, 2 + 12 * k);
      g.stroke();
    }
    g.globalAlpha = 1;
    // 남겨 둔 그릇과 작은 풀
    g.fillStyle = '#f4ead4';
    g.beginPath();
    g.arc(30, -40, 9, 0, Math.PI);
    g.fill();
    g.fillStyle = '#45a7c4';
    oval(g, 30, -40, 9, 2.6);
    g.fill();
    g.strokeStyle = '#5f9a4a';
    g.lineWidth = 3;
    g.beginPath();
    for (const [i, x] of [-46, -40, -35, -28].entries()) {
      g.moveTo(x, -28);
      g.quadraticCurveTo(x - 2, -44, x + (i - 1.5) * 5, -52 - speck(i) * 12);
    }
    g.stroke();
    block(g, -12, -92, 24, 40);
    g.fillStyle = '#2f7f9c';
    for (const y of [-84, -76, -68, -60]) g.fillRect(-7, y, 14 - ((-y % 3) + 1) * 2, 3);
  },
};

/** 아직 묻혀 있는 자리: 모래 둔덕. next면 깃발이 섰다 */
export function drawMound(g: Ctx, next: boolean, now: number): void {
  g.fillStyle = '#e0b871';
  g.beginPath();
  g.moveTo(-58, 2);
  g.quadraticCurveTo(-34, -32, 0, -34);
  g.quadraticCurveTo(34, -30, 58, 2);
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(150,92,50,0.25)';
  g.beginPath();
  g.moveTo(0, -34);
  g.quadraticCurveTo(34, -30, 58, 2);
  g.lineTo(12, 2);
  g.quadraticCurveTo(18, -18, 0, -34);
  g.fill();
  block(g, -20, -39, 18, 11, STONE_DARK);
  if (!next) return;
  g.strokeStyle = INK;
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(16, -24);
  g.lineTo(16, -78);
  g.stroke();
  const f = Math.sin(now / 300) * 4;
  g.fillStyle = '#d8483c';
  g.beginPath();
  g.moveTo(17, -78);
  g.quadraticCurveTo(32, -82 + f, 46, -70 + f);
  g.quadraticCurveTo(32, -66 + f, 17, -58);
  g.fill();
}

/** 줄무늬 천막 */
export function drawTent(g: Ctx, night: boolean): void {
  const tone = ['#f4e6c6', '#c25a44'];
  for (let i = 0; i < 6; i++) {
    const a = -62 + (124 / 6) * i;
    g.fillStyle = tone[i % 2]!;
    g.beginPath();
    g.moveTo((a * 14) / 62, -92);
    g.lineTo(((a + 20.7) * 14) / 62, -92);
    g.lineTo(a + 20.7, 0);
    g.lineTo(a, 0);
    g.fill();
  }
  g.fillStyle = night ? '#ffcf7a' : '#6b4030';
  g.beginPath();
  g.moveTo(0, -58);
  g.lineTo(17, 0);
  g.lineTo(-17, 0);
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(0, -90);
  g.lineTo(0, -108);
  g.stroke();
}

/** 차양 친 좌판. 닫혀 있으면 보자기를 덮는다 */
export function drawStall(g: Ctx, tone: string, goods: string, open: boolean): void {
  g.fillStyle = '#8a5a34';
  g.fillRect(-46, -30, 92, 30);
  g.fillStyle = '#a8744a';
  g.fillRect(-50, -36, 100, 9);
  if (!open) {
    g.fillStyle = '#c9b28a';
    g.beginPath();
    g.moveTo(-50, -34);
    g.quadraticCurveTo(-20, -58, 0, -46);
    g.quadraticCurveTo(24, -60, 50, -34);
    g.lineTo(46, -14);
    g.lineTo(-46, -14);
    g.fill();
    return;
  }
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(-46, -30);
  g.lineTo(-46, -92);
  g.moveTo(46, -30);
  g.lineTo(46, -92);
  g.stroke();
  for (let i = 0; i < 6; i++) {
    g.fillStyle = i % 2 ? '#fbeed2' : tone;
    g.beginPath();
    g.roundRect(-56 + (112 / 6) * i, -100, 112 / 6, 24, [0, 0, 8, 8]);
    g.fill();
  }
  g.font = '19px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  [...goods.split(' ')].forEach((e, i) => g.fillText(e, -30 + i * 30, -36));
}

export function drawWell(g: Ctx, now: number): void {
  g.fillStyle = '#b58b5f';
  oval(g, 0, -12, 38, 20);
  g.fill();
  g.fillRect(-38, -30, 76, 18);
  g.fillStyle = '#d8b182';
  oval(g, 0, -30, 38, 17);
  g.fill();
  g.strokeStyle = LINE;
  g.lineWidth = 1.6;
  g.stroke();
  g.fillStyle = '#2f87a8';
  oval(g, 0, -30, 28, 11);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.6)';
  oval(g, -8 + Math.sin(now / 900) * 5, -32, 9, 2);
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(-34, -26);
  g.lineTo(-34, -86);
  g.lineTo(34, -86);
  g.lineTo(34, -26);
  g.stroke();
  g.lineWidth = 1.8;
  g.beginPath();
  g.moveTo(0, -86);
  g.lineTo(0, -58);
  g.stroke();
  g.fillStyle = '#8a5a34';
  g.beginPath();
  g.moveTo(-10, -58);
  g.lineTo(10, -58);
  g.lineTo(7, -42);
  g.lineTo(-7, -42);
  g.fill();
}

export function drawFire(g: Ctx, now: number, lit: boolean): void {
  g.strokeStyle = '#6b4327';
  g.lineWidth = 7;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-17, 2);
  g.lineTo(15, -7);
  g.moveTo(17, 2);
  g.lineTo(-15, -7);
  g.stroke();
  if (!lit) return;
  for (const [i, c] of ['#ef6a32', '#ffa53d', '#ffe48a'].entries()) {
    const k = 1 - i * 0.28;
    const f = Math.sin(now / (120 + i * 34) + i * 2);
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(-16 * k, -4);
    g.quadraticCurveTo(-20 * k, -26 * k, f * 5 * k, (-52 - f * 5) * k);
    g.quadraticCurveTo(20 * k, -26 * k, 16 * k, -4);
    g.quadraticCurveTo(0, 5, -16 * k, -4);
    g.fill();
  }
}

export function drawCactus(g: Ctx, tall: number): void {
  g.strokeStyle = '#5f8f55';
  g.lineCap = 'round';
  g.lineWidth = 11;
  g.beginPath();
  g.moveTo(0, -4);
  g.lineTo(0, -tall);
  g.stroke();
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(0, -tall * 0.4);
  g.quadraticCurveTo(-15, -tall * 0.4, -14, -tall * 0.75);
  g.moveTo(0, -tall * 0.55);
  g.quadraticCurveTo(14, -tall * 0.55, 13, -tall * 0.85);
  g.stroke();
  g.fillStyle = '#f07a8f';
  oval(g, 0, -tall - 5, 4.5, 3.5);
  g.fill();
}

/** 먼 언덕 한 겹 */
export function ridge(
  g: Ctx,
  w: number,
  base: number,
  amp: number,
  shift: number,
  fill: string,
  bottom: number,
): void {
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(-10, bottom);
  for (let x = -10; x <= w + 16; x += 14) {
    const u = (x + shift) / 150;
    g.lineTo(x, base - amp * (Math.sin(u) * 0.6 + Math.sin(u * 2.3 + 1) * 0.28 + 0.4));
  }
  g.lineTo(w + 16, bottom);
  g.fill();
}

/** 하늘: 낮에는 이글거리는 해, 밤에는 은하수와 별 */
export function drawSky(g: Ctx, w: number, h: number, night: boolean, now: number): void {
  const sky = g.createLinearGradient(0, 0, 0, h);
  if (night) {
    sky.addColorStop(0, '#0b1036');
    sky.addColorStop(0.65, '#27306b');
    sky.addColorStop(1, '#6a4a7d');
  } else {
    sky.addColorStop(0, '#63b7d8');
    sky.addColorStop(0.6, '#bfe0d6');
    sky.addColorStop(1, '#ffe2ab');
  }
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  if (night) {
    g.save();
    g.translate(w * 0.5, h * 0.42);
    g.rotate(-0.24);
    const milk = g.createLinearGradient(0, -h * 0.2, 0, h * 0.2);
    milk.addColorStop(0, 'rgba(190,200,255,0)');
    milk.addColorStop(0.5, 'rgba(200,205,255,0.24)');
    milk.addColorStop(1, 'rgba(190,200,255,0)');
    g.fillStyle = milk;
    g.fillRect(-w, -h * 0.2, w * 2, h * 0.4);
    g.restore();
    const n = Math.min(220, Math.round((w * h) / 700));
    for (let i = 0; i < n; i++) {
      const r = 0.6 + speck(i, 3) * 1.1;
      g.globalAlpha = 0.45 + 0.4 * speck(i, 4) + 0.15 * Math.sin(now / 500 + i * 1.7);
      g.fillStyle = i % 7 ? '#ffffff' : '#ffe2a8';
      g.fillRect(speck(i) * w, speck(i, 2) * h, r * 1.6, r * 1.6);
    }
    g.globalAlpha = 1;
    return;
  }
  const [sx, sy] = [w * 0.16, h * 0.44];
  const glow = g.createRadialGradient(sx, sy, 4, sx, sy, h * 1.1);
  glow.addColorStop(0, 'rgba(255,250,210,0.95)');
  glow.addColorStop(0.16, 'rgba(255,240,170,0.6)');
  glow.addColorStop(1, 'rgba(255,230,150,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#fffbe2';
  oval(g, sx, sy, 15, 15);
  g.fill();
}

/** 초승달 */
export function drawMoon(g: Ctx, x: number, y: number, r: number): void {
  g.fillStyle = '#fff2c4';
  g.beginPath();
  g.arc(x, y, r, 0.6, Math.PI * 1.6);
  g.quadraticCurveTo(x - r * 0.5, y + r * 0.1, x + r * Math.cos(0.6), y + r * Math.sin(0.6));
  g.fill();
}

/** 아지랑이: 이미 그린 화면의 가로 띠를 조금씩 밀어 어른거리게 한다 */
export function shimmer(g: Ctx, w: number, top: number, bottom: number, now: number): void {
  const { a, d } = g.getTransform();
  const { canvas } = g;
  for (let y = top; y < bottom; y += 4) {
    const k = 1 - (y - top) / (bottom - top);
    const dx = Math.sin(now / 260 + y / 7) * 2.2 * k;
    g.drawImage(canvas, 0, y * d, w * a, 4 * d, dx, y, w, 4.4);
  }
}
