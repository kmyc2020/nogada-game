/** 내 배로 바다(M9-60a)의 그림: 배, 섬 열, 바위와 고래. 섬은 (0,0)이 물에 닿는 가운데, 너비 약 200 */
import { drawFigure, HERO, type Ctx } from '../../gfx/figure';
import { disc, emojiAt } from '../duel/draw';

const oval = (g: Ctx, x: number, y: number, rx: number, ry: number, color: string, a = 0) => {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, a, 0, 7);
  g.fill();
};
const blob = (g: Ctx, color: string, points: number[]) => {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(points[0]!, points[1]!);
  for (let i = 2; i < points.length; i += 2) g.lineTo(points[i]!, points[i + 1]!);
  g.closePath();
  g.fill();
};
const line = (g: Ctx, color: string, width: number, points: number[]) => {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(points[0]!, points[1]!);
  for (let i = 2; i < points.length; i += 2) g.lineTo(points[i]!, points[i + 1]!);
  g.stroke();
};
const eyes = (g: Ctx, x: number, y: number, gap: number, r: number, shut = false) => {
  for (const s of [-1, 1])
    if (shut) line(g, '#3a2c22', 2.5, [x + s * gap - r, y, x + s * gap, y + 2, x + s * gap + r, y]);
    else disc(g, x + s * gap, y, r, '#3a2c22');
};
const shore = (g: Ctx, sand: string, green: string | null) => {
  oval(g, 0, 4, 108, 32, 'rgba(255,255,255,0.45)');
  oval(g, 0, 0, 100, 27, sand);
  if (green) oval(g, 0, -7, 84, 20, green);
};

export function gull(g: Ctx, x: number, y: number, s: number, flap: number, face = 1) {
  g.save();
  g.translate(x, y);
  g.scale(s * face, s);
  line(g, '#ffffff', 5, [-17, -8 * flap, -7, -5 * Math.max(0, flap), 0, 0]);
  line(g, '#ffffff', 5, [17, -8 * flap, 7, -5 * Math.max(0, flap), 0, 0]);
  line(g, '#6f7d86', 4, [-17, -8 * flap, -14, -7 * flap]);
  line(g, '#6f7d86', 4, [17, -8 * flap, 14, -7 * flap]);
  oval(g, 1, 1, 8, 4.5, '#ffffff');
  blob(g, '#f59f00', [8, 0, 14, 2, 8, 3]);
  g.restore();
}

const boulder = (g: Ctx, x: number, h: number, w: number, color: string, open: boolean) => {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x - w, 0);
  g.bezierCurveTo(x - w * 1.1, -h * 1.2, x + w * 0.8, -h * 1.3, x + w, 0);
  g.fill();
  eyes(g, x, -h * 0.62, w * 0.35, 3);
  oval(g, x, -h * 0.35, w * 0.24, open ? w * 0.26 : 2.5, '#4a3b34');
};
const jar = (g: Ctx, x: number, y: number, s: number) => {
  oval(g, x, y - 17 * s, 15 * s, 18 * s, '#6b3f26');
  oval(g, x - 5 * s, y - 21 * s, 3 * s, 8 * s, 'rgba(255,220,180,0.35)');
  oval(g, x, y - 34 * s, 13 * s, 5 * s, '#8a5636');
  oval(g, x, y - 37 * s, 5 * s, 3 * s, '#8a5636');
};
const COLORS = ['#e64980', '#fab005', '#7950f2', '#ff922b', '#f06595', '#ffffff'];
export const flower = (g: Ctx, x: number, y: number, s: number, i: number, open: number) => {
  line(g, '#4f8f3f', 4 * s, [x, y, x + 2 * s, y - 24 * s]);
  oval(g, x + 8 * s, y - 9 * s, 7 * s, 3 * s, '#5fa84c', -0.5);
  const top = y - 28 * s;
  const color = COLORS[i % COLORS.length]!;
  if (open < 0.5) {
    oval(g, x, top, 6 * s, 10 * s, color);
    blob(g, '#4f8f3f', [x - 6 * s, top + 2 * s, x, top + 11 * s, x + 6 * s, top + 2 * s]);
    return;
  }
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * 6.283;
    disc(g, x + Math.cos(a) * 9 * s, top + Math.sin(a) * 9 * s, 7 * s, color);
  }
  disc(g, x, top, 6 * s, i % 6 === 1 ? '#a0522d' : '#ffe066');
};
const pole = (g: Ctx, x: number, color: string, hat: boolean, lady: boolean) => {
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x - 17, -104, 34, 108, 9);
  g.fill();
  for (const s of [-1, 1]) {
    disc(g, x + s * 8, -78, 7, '#fff8e7');
    disc(g, x + s * 8, -77, 3, '#3a2c22');
  }
  oval(g, x, -65, 5, 8, '#c98b5b');
  g.fillStyle = '#fff8e7';
  g.fillRect(x - 10, -51, 20, 6);
  line(g, '#5a3420', 2, [x - 10, -48, x + 10, -48]);
  if (lady) {
    disc(g, x, -108, 10, '#3a2c22');
    for (const s of [-1, 1]) disc(g, x + s * 13, -64, 4, '#e8705a');
  }
  if (hat) topHat(g, x, -102);
};
/** 갓 */
export const topHat = (g: Ctx, x: number, y: number, tilt = 0) => {
  g.save();
  g.translate(x, y);
  g.rotate(tilt);
  oval(g, 0, 0, 30, 6, '#2b2b33');
  g.fillStyle = '#2b2b33';
  g.fillRect(-12, -20, 24, 20);
  oval(g, 0, -20, 12, 3.5, '#45454f');
  g.restore();
};

export interface IsleLook {
  now: number;
  /** 놀이를 해냈다 */
  won: boolean;
  /** 안에서 크게 볼 때 노래하는 바위·켜진 등(없으면 -1) */
  lit?: number;
}

const DRAW: Record<string, (g: Ctx, o: IsleLook) => void> = {
  'isle.gull': (g, { now }) => {
    shore(g, '#b9b2a6', null);
    blob(g, '#8d8880', [-80, 0, -58, -46, -30, -40, -8, -92, 24, -84, 38, -40, 64, -34, 82, 0]);
    blob(g, '#a7a299', [-8, -92, 24, -84, 10, -50, -14, -56]);
    blob(g, '#f4f4ef', [-8, -92, 24, -84, 18, -76, 4, -80, -10, -74]);
    for (const [x, y] of [
      [-50, -48],
      [58, -40],
      [6, -96],
    ] as const) {
      oval(g, x, y, 15, 5, '#a9793f');
      oval(g, x, y - 9, 11, 8, '#ffffff');
      disc(g, x + 9, y - 17, 6, '#ffffff');
      disc(g, x + 11, y - 18, 1.6, '#222');
      blob(g, '#f59f00', [x + 14, y - 18, x + 21, y - 15, x + 14, y - 14]);
    }
    gull(g, -20 + Math.sin(now / 900) * 40, -122, 0.8, Math.sin(now / 170));
  },
  'isle.echo': (g, { now, lit = -1 }) => {
    shore(g, '#d9cbb0', '#93b56b');
    [
      [-62, 52, 24, '#8f8aa0'],
      [-20, 88, 26, '#a08f86'],
      [26, 66, 22, '#7f94a0'],
      [64, 42, 20, '#9a9f80'],
    ].forEach(([x, h, w, c], i) =>
      boulder(
        g,
        x as number,
        h as number,
        w as number,
        c as string,
        lit < 0 ? Math.floor(now / 700) % 4 === i : lit === i,
      ),
    );
  },
  'isle.jar': (g) => {
    shore(g, '#e3cfa2', '#a5bd6c');
    g.fillStyle = '#d8b98a';
    g.fillRect(-26, -62, 58, 48);
    g.fillStyle = '#6b4a30';
    g.fillRect(-6, -44, 18, 30);
    blob(g, '#c99a3c', [-42, -56, 3, -98, 48, -56]);
    line(g, '#a87c2a', 3, [-20, -62, 3, -92, 26, -62]);
    for (const [x, y, s] of [
      [-72, -8, 0.8],
      [-50, -4, 1],
      [46, -10, 0.85],
      [70, -6, 1],
      [-28, 6, 0.7],
      [30, 8, 0.8],
    ] as const)
      jar(g, x, y, s);
  },
  'isle.cat': (g, { now }) => {
    shore(g, '#ecd9ae', '#9fc46f');
    // 식빵처럼 웅크린 고양이 모양 언덕
    blob(g, '#e8984a', [-66, -46, -60, -84, -40, -62]);
    blob(g, '#e8984a', [-22, -62, -4, -84, 2, -46]);
    g.fillStyle = '#f0a85c';
    g.beginPath();
    g.moveTo(-76, -6);
    g.bezierCurveTo(-86, -80, -24, -72, 0, -58);
    g.bezierCurveTo(60, -92, 96, -40, 84, -6);
    g.fill();
    for (const x of [20, 42, 62]) line(g, '#d07e30', 6, [x, -62 + (x - 20) * 0.12, x + 3, -44]);
    const nap = Math.sin(now / 1300) > -0.6;
    eyes(g, -34, -38, 15, 4, nap);
    blob(g, '#c2566a', [-38, -30, -30, -30, -34, -26]);
    for (const s of [-1, 1])
      for (const d of [0, 6])
        line(g, '#fff3df', 2, [-34 + s * 16, -28 + d, -34 + s * 34, -31 + d * 1.6]);
    line(g, '#e8984a', 12, [80, -10, 98, -20, 94 + Math.sin(now / 600) * 6, -42]);
  },
  'isle.light': (g, { now }) => {
    shore(g, '#cfc6b4', '#8fb57a');
    const a = Math.sin(now / 1400);
    g.fillStyle = 'rgba(255,240,150,0.4)';
    g.beginPath();
    g.moveTo(0, -126);
    g.lineTo(a * 150, -150);
    g.lineTo(a * 150, -96);
    g.fill();
    blob(g, '#fbf6ea', [-20, -8, -13, -112, 13, -112, 20, -8]);
    blob(g, '#d9534a', [-18, -36, -16, -62, 16, -62, 18, -36]);
    blob(g, '#d9534a', [-14.6, -86, -13, -110, 13, -110, 14.6, -86]);
    g.fillStyle = '#ffe58a';
    g.fillRect(-10, -134, 20, 22);
    blob(g, '#5a4a5f', [-17, -132, 0, -152, 17, -132]);
    g.fillStyle = '#e8d3a6';
    g.fillRect(30, -40, 40, 30);
    blob(g, '#7a5a86', [24, -38, 50, -62, 76, -38]);
  },
  'isle.flower': (g, { won }) => {
    shore(g, '#f0dfb4', '#8cc365');
    oval(g, 0, -26, 66, 32, '#7ab556');
    for (let i = 0; i < 15; i++) {
      const row = i % 3;
      flower(
        g,
        -62 + (i % 5) * 31 + row * 5,
        -34 + row * 18 + Math.abs((i % 5) - 2) * 5,
        0.75,
        i,
        won || i % 4 === 0 ? 1 : 0,
      );
    }
  },
  'isle.turtle': (g, { now, won }) => {
    oval(g, 0, 6, 112, 30, 'rgba(255,255,255,0.4)');
    const swim = Math.sin(now / 700) * 6;
    oval(g, -74, 6, 26, 10, '#7ba05b', 0.4 + swim * 0.02);
    oval(g, 70, 8, 26, 10, '#7ba05b', -0.4 - swim * 0.02);
    oval(g, 104, -20, 24, 19, '#8bb368');
    line(g, '#8bb368', 20, [78, -4, 98, -14]);
    if (won) eyes(g, 110, -24, 7, 4, true);
    else eyes(g, 110, -24, 7, 3.4);
    line(g, '#4d6b37', 2.5, [104, -12, 112, -10, 119, -13]);
    g.fillStyle = '#5f7f42';
    g.beginPath();
    g.ellipse(0, 0, 88, 76, 0, Math.PI, 0);
    g.fill();
    g.strokeStyle = '#8fae68';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(-28, -2);
    g.lineTo(-22, -40);
    g.lineTo(22, -40);
    g.lineTo(28, -2);
    g.moveTo(-22, -40);
    g.lineTo(-40, -64);
    g.moveTo(22, -40);
    g.lineTo(40, -64);
    g.moveTo(-26, -20);
    g.lineTo(-80, -24);
    g.moveTo(26, -20);
    g.lineTo(80, -24);
    g.stroke();
    line(g, '#7a5230', 6, [-8, -72, -4, -98]);
    for (const [x, y] of [
      [-18, -100],
      [6, -104],
      [-6, -114],
    ] as const)
      oval(g, x, y, 17, 9, '#2f7a4f');
  },
  'isle.pebble': (g) => {
    shore(g, '#c9c3bb', null);
    for (let i = 0; i < 26; i++)
      oval(
        g,
        Math.cos(i * 2.4) * (30 + i * 2.4),
        -2 + Math.sin(i * 2.4) * 17,
        7,
        4,
        ['#9aa5ad', '#b7a99a', '#e4ded6', '#8f8a94'][i % 4]!,
      );
    for (const [x, n] of [
      [-46, 4],
      [2, 7],
      [48, 5],
    ] as const)
      for (let i = 0; i < n; i++)
        oval(
          g,
          x + Math.sin(i * 2.1) * 3,
          -10 - i * 13,
          22 - i * 2.4,
          8,
          i % 2 ? '#a9b0b5' : '#8c949a',
        );
  },
  'isle.totem': (g, { won }) => {
    shore(g, '#dfc997', '#86ad5e');
    pole(g, -36, '#a8623a', won, false);
    pole(g, 36, '#8c5a3c', false, true);
    for (const x of [-78, 0, 80]) {
      oval(g, x, -10, 16, 11, '#5f9148');
      oval(g, x + 7, -16, 10, 8, '#6fa355');
    }
  },
  'isle.octopus': (g, { now }) => {
    shore(g, '#e9d2a8', null);
    for (let i = 0; i < 6; i++) {
      const x = -84 + i * 33.6;
      const w = Math.sin(now / 500 + i) * 5;
      line(g, '#a3569b', 13, [x * 0.35, -16, x * 0.8, -4, x, 6, x + w, -14]);
      disc(g, x + w, -14, 3, '#e3a7da');
    }
    oval(g, 0, -56, 42, 44, '#b565ad');
    oval(g, -14, -74, 10, 14, 'rgba(255,255,255,0.22)');
    g.lineWidth = 3;
    g.strokeStyle = '#3a2c22';
    for (const s of [-1, 1]) {
      disc(g, s * 15, -50, 10, '#ffffff');
      disc(g, s * 15 + 2, -49, 4, '#3a2c22');
      g.beginPath();
      g.arc(s * 15, -50, 12, 0, 7);
      g.stroke();
    }
    oval(g, 0, -29, 6, 5, '#7c3a75');
    topHat(g, 0, -94);
    g.fillStyle = '#3f5a4a';
    g.fillRect(62, -78, 50, 36);
    line(g, '#fff', 2, [70, -66, 90, -66]);
    line(g, '#fff', 2, [70, -56, 102, -56]);
    line(g, '#8a5a34', 4, [70, -42, 66, -6]);
    line(g, '#8a5a34', 4, [104, -42, 108, -6]);
  },
};
export const drawIsle = (g: Ctx, id: string, look: IsleLook) => DRAW[id]?.(g, look);

/** 위에서 비스듬히 본 돛단배. sail 0~1 = 돛을 편 만큼 */
export function drawBoat(g: Ctx, o: { face: number; tilt: number; sail: number; spin: number }) {
  g.save();
  g.rotate(o.tilt + o.spin);
  g.scale(o.face, 1);
  oval(g, 0, 14, 42, 11, 'rgba(20,60,90,0.22)');
  blob(g, '#8a5a34', [-38, -4, 44, -8, 30, 15, -28, 15]);
  blob(g, '#a9713f', [-38, -4, 44, -8, 40, 0, -36, 3]);
  line(g, '#5f3d20', 4, [4, -6, 4, -62]);
  const w = 14 + o.sail * 24;
  g.fillStyle = '#fff6e0';
  g.beginPath();
  g.moveTo(6, -60);
  g.quadraticCurveTo(6 + w, -40, 8 + w * 0.6, -14);
  g.lineTo(6, -12);
  g.fill();
  line(g, '#d9534a', 3, [7, -36, 6 + w * 0.7, -34]);
  blob(g, '#d9534a', [4, -62, -11, -57, 4, -52]);
  g.translate(-16, -16);
  drawFigure(g, HERO, { step: 0, look: 1 });
  g.restore();
}

export function drawRock(g: Ctx, r: number, now: number) {
  oval(g, 0, 5, r * 1.35 + Math.sin(now / 500) * 2, r * 0.6, 'rgba(255,255,255,0.55)');
  blob(g, '#6d7680', [-r, 4, -r * 0.6, -r * 0.7, 0, -r, r * 0.7, -r * 0.5, r, 5, 0, r * 0.45]);
  blob(g, '#8b959f', [-r * 0.6, -r * 0.7, 0, -r, r * 0.2, -r * 0.3, -r * 0.4, -r * 0.1]);
}
export function drawWhale(g: Ctx, now: number, face: number) {
  g.save();
  g.scale(face, 1);
  oval(g, 0, 10, 66, 17, 'rgba(255,255,255,0.35)');
  g.fillStyle = '#4d7ea8';
  g.beginPath();
  g.ellipse(0, 6, 56, 34, 0, Math.PI, 0);
  g.fill();
  blob(g, '#4d7ea8', [-50, 4, -80, -22, -66, -18, -58, -30, -44, -6]);
  disc(g, 34, -8, 3.5, '#22333f');
  line(g, '#2f5876', 2.5, [32, 0, 42, 2, 50, -2]);
  const up = (now % 2600) / 2600;
  if (up < 0.5)
    for (const s of [-1, 0, 1])
      disc(g, 6 + s * 14 * up * 2, -34 - Math.sin(up * 6.28) * 26, 5, 'rgba(235,250,255,0.9)');
  g.restore();
}
export function drawPier(g: Ctx) {
  g.fillStyle = '#8a6a42';
  g.fillRect(-26, -120, 52, 150);
  for (let y = -110; y < 30; y += 16) line(g, '#6d5230', 2, [-26, y, 26, y]);
  for (const s of [-1, 1]) {
    g.fillStyle = '#5f4427';
    g.fillRect(s * 26 - 5, 4, 10, 34);
    emojiAt(g, '🏮', s * 26, -6, 20);
  }
}
/** 덮개: 눌러 보는 곳. on = 무엇이 들어 있다, up = 이미 눌렀다 */
export function drawCover(
  g: Ctx,
  isle: string,
  i: number,
  o: { on: boolean; up: boolean; now: number },
) {
  const { on, up, now } = o;
  if (isle === 'isle.gull') {
    oval(g, 0, 8, 32, 14, '#8a5f2f');
    oval(g, 0, 3, 25, 9, '#5f3f1e');
    for (let k = -2; k < 3; k++) line(g, '#b98947', 3, [k * 13 - 6, 14, k * 13 + 7, 4]);
    if (up && on) emojiAt(g, ['🥄', '👓', '🔔', '🧦', '🗝️'][i % 5]!, 0, -10, 30);
    else if (up) emojiAt(g, i % 2 ? '🥚' : '🪶', 0, -4, 22);
    else if (on) {
      const s = 4 + Math.abs(Math.sin(now / 420 + i)) * 7;
      blob(g, '#ffe066', [0, -4 - s, 3, -4, 0, -4 + s, -3, -4]);
      blob(g, '#ffe066', [-s, -4, 0, -7, s, -4, 0, -1]);
    }
  } else if (isle === 'isle.cat') {
    if (!up && on)
      line(g, i % 2 ? '#e8984a' : '#5a5560', 8, [
        18,
        8,
        38,
        2,
        36 + Math.sin(now / 330 + i) * 5,
        -16,
      ]);
    if (up) emojiAt(g, on ? (i % 2 ? '😺' : '😼') : i % 2 ? '🦀' : '🐟', 0, -10, 32);
    blob(
      g,
      '#c08a48',
      up ? [-30, 0, 30, 0, 23, 24, -23, 24] : [-23, -16, 23, -16, 30, 24, -30, 24],
    );
    line(g, '#8f6128', 2.5, [-26, 6, 26, 6]);
    line(g, '#8f6128', 2.5, [-25, 15, 25, 15]);
  } else if (isle === 'isle.turtle') {
    oval(g, 0, 0, 31, 24, i % 2 ? '#6d8f4c' : '#76994f');
    g.strokeStyle = '#9dbd74';
    g.lineWidth = 3;
    g.stroke();
    if (up && on) emojiAt(g, '😌', 0, 0, 26);
    else if (up) emojiAt(g, '🌿', 0, 0, 20);
    else if (on) {
      const s = Math.sin(now / 260 + i) * 3;
      for (const x of [-10, 0, 10]) line(g, '#e8705a', 4, [x + s, -8, x - 4 + s, 0, x + s, 8]);
    }
  } else flower(g, 0, 22, 1.25, i, up ? 1 : 0);
}
