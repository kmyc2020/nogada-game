/** 무리 싸움의 그림(M9-97 §6). 졸개는 처음 한 번 작은 캔버스에 그려 두고 찍는다: 매번 그리면 폰에서 느리다 */
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import type { Point } from '../../world/walk';
import { disc, emojiAt, textAt } from '../duel/draw';
import type { LandTrait } from '../../data/schema';
import { KINDS, ROOM, TAU, type Kind, type Mob } from './horde';
import { bakeLand, floorOf } from './landArt';

type Small = Exclude<Kind, 'boss'>;
/** 보는 쪽: 오른쪽·아래·왼쪽·위 */
type Face = 0 | 1 | 2 | 3;
const SIZE = 64;
const MID = { x: 32, y: 38 };
const INK = '#2b2233';

const oval = (g: Ctx, x: number, y: number, rx: number, ry: number, color: string, turn = 0) => {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, turn, 0, TAU);
  g.fill();
};
/** 두꺼운 테를 두른 덩어리: 어두운 바닥에서도 모양이 또렷하게 */
const lump = (g: Ctx, x: number, y: number, rx: number, ry: number, color: string, turn = 0) => {
  oval(g, x, y, rx + 2, ry + 2, INK, turn);
  oval(g, x, y, rx, ry, color, turn);
};
/** 이름 없는 굴에서는 얼굴이 없다. 찍을 그림을 그리는 동안만 켠다 */
let faceless = false;
function eyes(g: Ctx, x: number, y: number, face: Face, size = 3.4, wide = 5) {
  if (face === 3 || faceless) return;
  const [dx, dy] = face === 0 ? [1.4, 0] : face === 2 ? [-1.4, 0] : [0, 1.2];
  for (const s of [-1, 1]) {
    const at = x + s * wide * (face === 1 ? 1 : 0.62) + dx;
    disc(g, at, y, size, '#fff');
    disc(g, at + dx, y + dy, size * 0.55, INK);
  }
}
const line = (g: Ctx, color: string, width: number, ...p: number[]) => {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(p[0]!, p[1]!);
  for (let i = 2; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!);
  g.stroke();
};

const BODY: Record<Small, (g: Ctx, face: Face, step: 0 | 1) => void> = {
  // 길쭉한 꼬물이
  wrig(g, face, step) {
    const hump = step ? 5 : 1;
    if (face === 0 || face === 2) {
      const s = face === 0 ? 1 : -1;
      for (const x of [-15, -7, 1]) line(g, INK, 3, x * s, 6, x * s, 10);
      lump(g, -15 * s, 2, 7, 6.5, '#6fa03a');
      lump(g, -6 * s, 1 - hump, 8, 7.5, '#8cc152');
      line(g, INK, 2, 8 * s, -10, 12 * s, -18);
      disc(g, 12 * s, -19, 2.6, '#ff8a5c');
      lump(g, 7 * s, -2, 10, 9.5, '#a6d86a');
      eyes(g, 9 * s, -4, face);
      line(g, INK, 1.8, 11 * s, 3, 14 * s, 2);
      return;
    }
    const [tail, head] = face === 1 ? [-14, 2] : [9, -4];
    lump(g, 0, tail, 7, 6, '#6fa03a');
    lump(g, 0, (tail + head) / 2 - hump * 0.5, 8.5, 7, '#8cc152');
    for (const s of [-1, 1]) {
      line(g, INK, 2, 4 * s, head - 8, 7 * s, head - 16);
      disc(g, 7 * s, head - 17, 2.4, '#ff8a5c');
    }
    lump(g, 0, head, 10.5, 9.5, '#a6d86a');
    eyes(g, 0, head - 1, face);
    if (face === 1) line(g, INK, 1.8, -3, head + 5, 0, head + 6.5, 3, head + 5);
  },
  // 떠 있는 날쌘이
  dart(g, face, step) {
    const up = step ? -9 : 7;
    for (const s of [-1, 1]) {
      g.fillStyle = INK;
      g.beginPath();
      g.moveTo(4 * s, -5);
      g.quadraticCurveTo(14 * s, up - 12, 27 * s, up - 3);
      g.quadraticCurveTo(21 * s, up + 1, 19 * s, up + 7);
      g.quadraticCurveTo(13 * s, up + 1, 4 * s, 7);
      g.fill();
      g.fillStyle = '#7d63c9';
      g.beginPath();
      g.moveTo(5 * s, -3);
      g.quadraticCurveTo(14 * s, up - 8, 23 * s, up - 2);
      g.quadraticCurveTo(14 * s, up + 1, 5 * s, 4);
      g.fill();
      g.fillStyle = INK;
      g.beginPath();
      g.moveTo(2 * s, -8);
      g.lineTo(8 * s, -18);
      g.lineTo(10 * s, -6);
      g.fill();
    }
    lump(g, 0, 0, 9, 9, '#9d86e0');
    eyes(g, 0, -2, face, 3.6, 4.6);
    if (face !== 3)
      for (const s of [-1, 1]) {
        g.fillStyle = '#fff';
        g.beginPath();
        g.moveTo(1.5 * s, 4);
        g.lineTo(4.5 * s, 4);
        g.lineTo(3 * s, 8);
        g.fill();
      }
  },
  // 배를 깔고 엎드린 물짐승
  belly(g, face, step) {
    const wag = step ? 4 : -4;
    if (face === 0 || face === 2) {
      const s = face === 0 ? 1 : -1;
      g.fillStyle = INK;
      g.beginPath();
      g.moveTo(-12 * s, 2);
      g.lineTo(-27 * s, -8 + wag);
      g.lineTo(-22 * s, 2 + wag * 0.4);
      g.lineTo(-27 * s, 9 + wag);
      g.fill();
      lump(g, -2 * s, 2, 17, 9.5, '#4a6fa8');
      oval(g, 1 * s, 7, 12, 4, '#eaf4ff');
      line(g, INK, 5, 1 * s, 7, -6 * s, 13 + wag * 0.4);
      lump(g, 12 * s, -4, 9.5, 9, '#4a6fa8');
      eyes(g, 13 * s, -6, face, 3.2);
      disc(g, 21 * s, -2, 2.8, '#ff9d5c');
      return;
    }
    for (const s of [-1, 1]) line(g, INK, 5, 10 * s, 2, 19 * s, 8 + wag * s * 0.6);
    lump(g, 0, face === 1 ? -4 : 5, 13, 12, '#4a6fa8');
    lump(g, 0, face === 1 ? 4 : -6, 11, 9.5, '#4a6fa8');
    if (face === 3) return;
    oval(g, 0, 9, 7, 4, '#eaf4ff');
    eyes(g, 0, 1, face, 3.2);
    disc(g, 0, 7, 2.8, '#ff9d5c');
  },
  // 머리에 눈을 인 바위 덩치
  thud(g, face, step) {
    const lift = step ? 2 : 0;
    for (const s of [-1, 1]) {
      g.fillStyle = INK;
      g.beginPath();
      g.roundRect(s * 9 - 6, 9 + (s > 0 ? lift : -lift), 12, 9, 4);
      g.fill();
    }
    for (const [d, color] of [
      [2.4, INK],
      [0, '#3f8b99'],
    ] as const) {
      g.fillStyle = color;
      g.beginPath();
      g.roundRect(-19 - d, -20 - d, 38 + d * 2, 32 + d * 2, 12);
      g.fill();
    }
    g.fillStyle = '#ffffff';
    g.strokeStyle = INK;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(-20, -12);
    g.bezierCurveTo(-19, -30, 19, -30, 20, -12);
    g.quadraticCurveTo(14, -6, 9, -12);
    g.quadraticCurveTo(2, -5, -5, -12);
    g.quadraticCurveTo(-14, -5, -20, -12);
    g.fill();
    g.stroke();
    eyes(g, 0, -3, face, 4, 7);
    if (face !== 3) line(g, INK, 2.4, -5 + (face === 0 ? 4 : face === 2 ? -4 : 0), 6, 5, 6);
  },
  // 짚을 훔치는 너구리
  coon(g, face, step) {
    const s = face === 2 ? -1 : 1;
    const wag = step ? 3 : -3;
    const tail = face === 1 ? [0, -14] : face === 3 ? [0, 14] : [-17 * s, 2];
    lump(g, tail[0]! + wag * 0.5, tail[1]!, 8, 8, '#8a7a6c');
    lump(g, tail[0]! * 1.35 + wag, tail[1]! * 1.2, 5, 5, '#3f342d');
    for (const o of [-1, 1]) line(g, INK, 5, 6 * o, 8, 7 * o, 14 - (step ? o : -o) * 2);
    lump(g, 0, 3, 12, 10.5, '#9c8b7b');
    const x = face === 0 || face === 2 ? 7 * s : 0;
    for (const o of [-1, 1]) lump(g, x + 8 * o, -16, 4, 4.4, '#6d5e52');
    lump(g, x, -7, 11.5, 10, '#b3a190');
    if (face === 3) return;
    oval(g, x, -8, 10.5, 4.4, '#3f342d');
    eyes(g, x, -8, face, 3, 5);
    oval(g, x + (face === 1 ? 0 : 5 * s), -1, 4.4, 3.2, '#f3e8dc');
    disc(g, x + (face === 1 ? 0 : 7 * s), -3, 2, INK);
  },
  // 넓적한 등딱지
  shell(g, face, step) {
    const lift = step ? 3 : 0;
    for (const s of [-1, 1]) {
      for (const i of [0, 1, 2])
        line(
          g,
          INK,
          3.4,
          12 * s,
          2 + i * 3,
          (21 - i) * s,
          9 + i * 2 - (i % 2 ? lift : -lift) * 0.6,
        );
      const [cx, cy] = face === 3 ? [19 * s, -13] : [21 * s, -8 - lift];
      line(g, INK, 6, 13 * s, 0, cx, cy);
      line(g, '#e8590c', 3, 13 * s, 0, cx, cy);
      lump(g, cx, cy - 3, 6.5, 7, '#ff7a3d');
      g.fillStyle = INK;
      g.beginPath();
      g.moveTo(cx, cy - 4);
      g.lineTo(cx - 3, cy - 13);
      g.lineTo(cx + 3, cy - 13);
      g.fill();
    }
    lump(g, 0, 1, 18, 11, '#e8590c');
    oval(g, 0, -3, 13, 5, '#ff8f57');
    for (const x of [-7, 0, 7]) disc(g, x, face === 3 ? 0 : -5, 2, '#c2410c');
    if (face === 3) return;
    const dx = face === 0 ? 4 : face === 2 ? -4 : 0;
    for (const s of [-1, 1]) line(g, INK, 3, 5 * s + dx, -6, 5 * s + dx, -14);
    eyes(g, dx, -15, face, 3.8, 5);
  },
  // 뿔 둘 달린 침뱉이
  spit(g, face, step) {
    const s = face === 2 ? -1 : 1;
    const dx = face === 0 || face === 2 ? 6 * s : 0;
    oval(g, -dx * 0.6, 8, 17 + step, 6, INK);
    oval(g, -dx * 0.6, 7, 15 + step, 4.6, '#38a39a');
    for (const o of [-1, 1]) {
      line(g, INK, 5.4, dx + 5 * o, -8, dx + 9 * o, -21);
      line(g, '#5fd3c6', 2.6, dx + 5 * o, -8, dx + 9 * o, -21);
      disc(g, dx + 9 * o, -22, 4, INK);
      disc(g, dx + 9 * o, -22, 2.4, '#ffe066');
    }
    lump(g, dx, 0, 12, 11, '#5fd3c6');
    eyes(g, dx, -3, face);
    if (face === 3) return;
    disc(g, dx + (face === 1 ? 0 : 5 * s), 5, 3, INK);
    for (const o of [-1, 1]) disc(g, dx + 8 * o, 3, 2.6, 'rgba(255,120,120,0.55)');
  },
  // 등에 큰 북을 진 북재비
  drum(g, face, step) {
    const s = face === 2 ? -1 : 1;
    const flat = face === 0 || face === 2;
    const drum = () => {
      const [x, y] = flat ? [-11 * s, -6] : [0, -7];
      const rx = flat ? 9 : 18;
      lump(g, x, y, rx, 16, '#c92a2a');
      oval(g, x, y, rx * 0.72, 12.5, '#fff3d6');
      oval(g, x, y, rx * 0.25, 4.5, '#e8590c');
    };
    if (face !== 3) drum();
    for (const o of [-1, 1]) line(g, INK, 4, 4 * o, 9, 4 * o, 13 - (step ? o : -o));
    lump(g, flat ? 3 * s : 0, 3, 10, 10, '#d9a066');
    if (face === 3) return drum();
    const x = flat ? 5 * s : 0;
    for (const o of [-1, 1]) lump(g, x + 7 * o, -7, 3, 3.4, '#b57a43');
    oval(g, x, 6, 6, 5, '#fbe9cf');
    eyes(g, x, 0, face, 3, 4.4);
    // 북채
    line(g, INK, 4, x + 10 * s, 6, x + 15 * s, step ? -8 : 0);
    disc(g, x + 15 * s, step ? -9 : -1, 3.6, '#ffe066');
  },
  // 등에 금을 덕지덕지 붙인 금딱지
  gold(g, face, step) {
    const s = face === 2 ? -1 : 1;
    for (const o of [-1, 1]) line(g, INK, 4, 6 * o, 7, 7 * o + (step ? 2 : -2) * o, 13);
    lump(g, 0, 0, 14, 12, '#f5b301');
    oval(g, -3 * s, -5, 8, 4, '#ffe27a');
    for (const [x, y] of [
      [-8, 3],
      [7, -7],
      [1, -10],
    ] as const) {
      g.fillStyle = INK;
      g.fillRect(x * s - 4, y - 4, 8, 8);
      g.fillStyle = '#ffd43b';
      g.fillRect(x * s - 2.5, y - 2.5, 5, 5);
    }
    eyes(g, face === 1 || face === 3 ? 0 : 6 * s, 0, face, 3.4, 4.6);
  },
  // 꼬물이 넷을 업은 업둥이
  tote(g, face, step) {
    const s = face === 2 ? -1 : 1;
    const flat = face === 0 || face === 2;
    for (const o of [-1, 1]) lump(g, 12 * o, 8 + (step ? o : -o), 4.5, 4.5, '#74b816');
    const head = () => {
      const [x, y] = flat ? [18 * s, -1] : [0, face === 3 ? -9 : 9];
      lump(g, x, y, 7.5, 7, '#94d82d');
      eyes(g, x, y - 1, face, 2.8, 3.6);
    };
    if (face === 3) head();
    lump(g, 0, 0, 18, 11, '#5c940d');
    oval(g, 0, -3, 14, 6.5, '#82c91e');
    for (const [x, y] of [
      [-10, -9],
      [10, -9],
      [-4, -14],
      [5, -13],
    ] as const) {
      lump(g, x, y - (step && x < 0 ? 1.5 : 0), 5, 4.6, '#a6d86a');
      if (face !== 3) eyes(g, x, y - 1, 1, 1.5, 2);
    }
    if (face !== 3) head();
  },
  // 우산 같은 뻥버섯
  pop(g, face, step) {
    lump(g, 0, 6, 7.5, 7, '#ffeccc');
    eyes(g, 0, 5, face, 2.8, 4);
    const y = -5 + (step ? 1.5 : 0);
    g.fillStyle = INK;
    g.beginPath();
    g.ellipse(0, y + 2, 21, 17, 0, Math.PI, 0);
    g.quadraticCurveTo(0, y + 10, -21, y + 2);
    g.fill();
    g.fillStyle = '#d6336c';
    g.beginPath();
    g.ellipse(0, y + 1, 18.5, 14.5, 0, Math.PI, 0);
    g.quadraticCurveTo(0, y + 7, -18.5, y + 1);
    g.fill();
    for (const [x, dy, r] of [
      [-9, -5, 3.4],
      [2, -9, 4],
      [11, -3, 2.8],
    ] as const)
      disc(g, x, y + dy, r, '#fff');
  },
};

/** 종류마다 보는 쪽 넷 × 걸음 둘 × 보통·하얗게 */
export function createStamps(k: number, blank = false) {
  const made = new Map<string, HTMLCanvasElement>();
  const stamp = (kind: Small, face: Face, step: 0 | 1, white: boolean) => {
    const key = `${kind}${face}${step}${white ? 'w' : ''}`;
    const old = made.get(key);
    if (old) return old;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = Math.ceil(SIZE * k);
    const g = canvas.getContext('2d')!;
    g.setTransform(k, 0, 0, k, MID.x * k, MID.y * k);
    faceless = blank;
    BODY[kind](g, face, step);
    faceless = false;
    if (blank) {
      // 빛깔이 바래 저희끼리 닮았다
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(196,192,210,0.66)';
      g.fillRect(-SIZE, -SIZE, SIZE * 2, SIZE * 2);
    }
    if (white) {
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(255,255,255,0.88)';
      g.fillRect(-SIZE, -SIZE, SIZE * 2, SIZE * 2);
    }
    made.set(key, canvas);
    return canvas;
  };
  return {
    k,
    blank,
    draw(g: Ctx, kind: Small, dir: number, step: 0 | 1, white: boolean) {
      const face = (((Math.round(dir / (Math.PI / 2)) % 4) + 4) % 4) as Face;
      g.drawImage(stamp(kind, face, step, white), -MID.x, -MID.y, SIZE, SIZE);
    },
  };
}
export type Stamps = ReturnType<typeof createStamps>;

/** 졸개 하나. now: 화면의 시각, t: 규칙의 시각 */
export function drawMob(g: Ctx, s: Stamps, m: Mob, t: number, now: number): void {
  const kind = m.kind as Small;
  const { r } = KINDS[kind];
  const white =
    t - m.hitAt < 90 || (m.fuse > 0 && Math.sin(((m.fuse - t) / 900) ** -0.6 * 9) > 0.2);
  const step = (Math.floor((now + m.id * 77) / (m.moving ? 110 : 260)) % 2) as 0 | 1;
  const glow = m.glow > t;
  if (glow) disc(g, m.x, m.y - 4, r + 15 + Math.sin(now / 40) * 3, 'rgba(255,60,50,0.6)');
  const air =
    m.kind === 'dart' && m.mode !== 'down' && m.mode !== 'flat'
      ? 17 + Math.sin(now / 130 + m.id) * 3
      : 0;
  // 고래가 띄운 것은 1.5초 동안 떠올라 있다
  const up = m.aloft > t ? Math.min(1, (m.aloft - t) / 120, (1500 - (m.aloft - t)) / 350) * 46 : 0;
  const hop =
    up +
    Math.max(0, 1 - Math.abs((t - m.hopAt - 220) / 220)) * 34 +
    (m.mode === 'ring' && !air ? Math.abs(Math.sin(now / 150 + m.id)) * 3 : 0);
  g.save();
  if (m.mode === 'fly' && m.ball) {
    const lift = Math.sin(Math.min(1, m.ball.age / 500) * Math.PI) * 24;
    shadow(g, m.x, m.y + 6, r * 0.8);
    // 뒤로 흰 줄
    const a = Math.atan2(m.ball.vy, m.ball.vx);
    const long = 40 * (1 - m.ball.age / 560);
    g.strokeStyle = 'rgba(255,255,255,0.55)';
    g.lineWidth = r;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(m.x - Math.cos(a) * 8, m.y - lift - Math.sin(a) * 8);
    g.lineTo(m.x - Math.cos(a) * (8 + long), m.y - lift - Math.sin(a) * (8 + long));
    g.stroke();
    g.translate(m.x, m.y - lift);
    g.rotate(m.ball.turned * 1.5);
    s.draw(g, kind, 0, 1, white || m.ball.age < 60);
    g.restore();
    return;
  }
  shadow(g, m.x, m.y + 9, r * (air ? 0.7 : 1.05));
  g.translate(m.x, m.y - air - hop);
  switch (m.mode) {
    case 'wind': {
      // 몸을 젖혔다가
      const left = Math.max(0, m.until - t) / KINDS[kind].wind;
      if (kind === 'dart') g.translate(Math.sin(now / 18) * 2.4, 0);
      else {
        g.translate(-Math.cos(m.dir) * 6 * (1 - left), -Math.sin(m.dir) * 4 * (1 - left));
        g.scale(1 + 0.16 * (1 - left), 1 + 0.2 * (1 - left));
      }
      break;
    }
    case 'act':
      if (kind === 'belly') g.scale(1.25, 0.8);
      else if (kind !== 'dart' && kind !== 'thud') {
        const q = Math.sin(Math.min(1, Math.max(0, 1 - (m.until - t) / 200)) * Math.PI);
        g.translate(Math.cos(m.dir) * 17 * q, Math.sin(m.dir) * 14 * q);
      }
      break;
    case 'spin':
      g.rotate((now / 1000) * 18);
      g.scale(1, -1);
      break;
    case 'down':
      // 벌렁 누워 버둥거린다
      g.translate(0, 4);
      g.rotate(Math.PI + Math.sin(now / 70 + m.id) * 0.22);
      break;
    case 'flat':
      g.translate(0, 9);
      g.globalAlpha = Math.max(0, Math.min(1, (m.until - t) / 200));
      g.scale(1.35, 0.32);
      break;
    case 'fuse': {
      const q = 1 - Math.max(0, m.fuse - t) / 900;
      g.scale(1 + q * 0.55, 1 + q * 0.55);
      break;
    }
    case 'herd':
      g.translate(0, -Math.abs(Math.sin(now / 60 + m.id)) * 6);
      break;
    case 'tied':
      g.scale(0.8, 0.8);
      break;
    default:
      break;
  }
  // 갈라져 나온 것은 작고, 업둥이는 크다
  const big = m.half ? 0.7 : kind === 'tote' ? 1.4 : 1;
  if (big !== 1) g.scale(big, big);
  if (m.misty) g.globalAlpha *= 0.5 + Math.sin(now / 260 + m.id) * 0.12;
  const back = t - m.hazeAt;
  if (back < 300) g.globalAlpha *= Math.max(0.1, back / 300);
  s.draw(g, kind, m.dir, step, white);
  g.restore();
  if (m.mode === 'stun' || m.mode === 'down') {
    const a = now / 150 + m.id;
    textAt(g, '★', m.x + Math.cos(a) * 11, m.y - 20 + Math.sin(a) * 3, 11, '#ffd43b');
  }
  if (m.fire > t) emojiAt(g, '🔥', m.x, m.y - 16, 17);
  if (m.mode === 'amok')
    for (const s of [0, 2.1, 4.2])
      emojiAt(
        g,
        '🐝',
        m.x + Math.cos(now / 70 + s) * 15,
        m.y - 12 + Math.sin(now / 50 + s) * 8,
        13,
      );
  else if (m.mode === 'dark') textAt(g, '?', m.x, m.y - 22, 16, '#d0bfff');
  else if (m.mode === 'held' && !up) disc(g, m.x, m.y + 11, 5, '#fff3bf');
}

/** 덤비기 전에 바닥에 붉게. 졸개보다 위에 그린다. q: 0 → 1 */
export function drawWarn(
  g: Ctx,
  at: Point,
  dir: number,
  reach: number,
  half: number,
  q: number,
): void {
  g.save();
  g.translate(at.x, at.y);
  g.rotate(dir);
  const fan = (r: number) => {
    g.beginPath();
    if (half < Math.PI) g.moveTo(0, 0);
    g.arc(0, 0, r, -half, half);
    g.closePath();
  };
  g.fillStyle = 'rgba(255,50,40,0.28)';
  fan(reach);
  g.fill();
  g.fillStyle = 'rgba(255,40,30,0.5)';
  // 끝자리 때문에 아주 조금 음수가 되면 그리기가 멈추고 게임이 언다
  fan(reach * Math.max(0, q));
  g.fill();
  g.strokeStyle = '#ff5b4d';
  g.lineWidth = 2.5;
  fan(reach);
  g.stroke();
  g.restore();
}
export function drawLane(
  g: Ctx,
  at: Point,
  dir: number,
  from: number,
  long: number,
  half: number,
  q: number,
) {
  g.save();
  g.translate(at.x, at.y);
  g.rotate(dir);
  g.fillStyle = 'rgba(255,50,40,0.26)';
  g.fillRect(from, -half, long, half * 2);
  g.fillStyle = 'rgba(255,40,30,0.5)';
  g.fillRect(from, -half, long * Math.max(0, q), half * 2);
  g.strokeStyle = '#ff5b4d';
  g.lineWidth = 2.5;
  g.strokeRect(from, -half, long, half * 2);
  g.restore();
}

/** 돌바닥과 둘레 벽, 졸개가 나오는 구멍 넷. 한 번 구워 둔다 */
export function bakeRoom(
  k: number,
  room: number,
  land: ReadonlySet<LandTrait> = new Set(),
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(ROOM.w * k);
  canvas.height = Math.ceil(ROOM.h * k);
  const g = canvas.getContext('2d')!;
  g.setTransform(k, 0, 0, k, 0, 0);
  g.fillStyle = '#2a2632';
  g.fillRect(0, 0, ROOM.w, ROOM.h);
  const { wall } = ROOM;
  g.save();
  g.beginPath();
  g.rect(wall, wall, ROOM.w - wall * 2, ROOM.h - wall * 2);
  g.clip();
  const floor = floorOf(land) ?? ['#3b3644', '#403747', '#383a4c', '#453540'][room]!;
  g.fillStyle = floor;
  g.fillRect(0, 0, ROOM.w, ROOM.h);
  for (let row = 0, y = wall; y < ROOM.h; y += 48, row++)
    for (let x = wall - (row % 2) * 34, i = 0; x < ROOM.w; x += 68, i++) {
      const tone = ((row * 7 + i * 13) % 5) / 5;
      g.fillStyle = tone > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
      g.beginPath();
      g.roundRect(x + 2, y + 2, 64, 44, 7);
      g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.16)';
      g.lineWidth = 2;
      g.stroke();
    }
  bakeLand(g, land);
  // 벽 밑의 그늘
  for (const [x, y, w, h] of [
    [wall, wall, ROOM.w, 14],
    [wall, wall, 9, ROOM.h],
  ] as const) {
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(x, y, w, h);
  }
  g.restore();
  g.fillStyle = '#4a4356';
  for (let x = 0; x < ROOM.w; x += 40) {
    g.fillRect(x + 1, 1, 37, 10);
    g.fillRect(x + 1 - 18, 12, 37, 7);
    g.fillRect(x + 1, ROOM.h - 10, 37, 9);
  }
  for (let y = 20; y < ROOM.h - 12; y += 34) {
    g.fillRect(1, y + 1, 9, 31);
    g.fillRect(ROOM.w - 10, y + 1, 9, 31);
  }
  for (const [x, y, a] of [
    [ROOM.w / 2, wall, 0],
    [ROOM.w - wall, ROOM.h / 2, Math.PI / 2],
    [ROOM.w / 2, ROOM.h - wall, Math.PI],
    [wall, ROOM.h / 2, -Math.PI / 2],
  ] as const) {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.fillStyle = '#5b5268';
    g.beginPath();
    g.ellipse(0, 0, 36, 24, 0, 0, Math.PI);
    g.fill();
    g.fillStyle = '#0d0a12';
    g.beginPath();
    g.ellipse(0, -1, 30, 18, 0, 0, Math.PI);
    g.fill();
    g.fillRect(-30, -20, 60, 20);
    g.restore();
  }
  return canvas;
}

/** 벽에 박힌 자국 */
export function drawCrack(g: Ctx, x: number, y: number, dir: number, i: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(dir + Math.PI);
  g.strokeStyle = 'rgba(10,6,14,0.85)';
  g.lineWidth = 2;
  g.beginPath();
  for (let n = 0; n < 5; n++) {
    const a = (n - 2) * 0.62 + ((i * 7) % 5) * 0.08;
    const r = 11 + ((i + n) % 3) * 5;
    g.moveTo(0, 0);
    g.lineTo(Math.cos(a) * r * 0.5 + 1, Math.sin(a) * r * 0.5 - 2);
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.stroke();
  g.restore();
}

/** 자라 어른: 등딱지에 이끼, 흰 눈썹과 수염. 목이 늘어난다 */
export function drawBoss(g: Ctx, m: Mob, t: number, now: number, dead: boolean): void {
  const flipped = m.flipped > t || dead;
  const { r } = KINDS.boss;
  const white = t - m.hitAt < 80;
  if (m.glow > t) disc(g, m.x, m.y, r + 18, 'rgba(255,60,50,0.55)');
  shadow(g, m.x, m.y + 26, r + 6);
  g.save();
  g.translate(
    m.x,
    m.y +
      (m.act === 'slam' && m.mode === 'wind' ? -Math.min(1, (900 - (m.until - t)) / 700) * 30 : 0),
  );
  if (m.act === 'spin' && m.mode !== 'ring') {
    const spin = m.mode === 'act';
    g.rotate(now / (spin ? 40 : 160));
  } else if (flipped) g.rotate(Math.PI + Math.sin(now / 90) * 0.12);
  const tucked = m.act === 'spin' && m.mode !== 'ring';
  const dx = Math.cos(m.dir);
  const dy = Math.sin(m.dir);
  const walk = m.moving ? Math.sin(now / 130) * 4 : 0;
  if (!tucked)
    for (const [i, s] of [
      [0, 0.75],
      [1, -0.75],
      [2, 2.35],
      [3, -2.35],
    ] as const) {
      const a = m.dir + s;
      const kick = flipped ? Math.sin(now / 60 + i * 2) * 6 : i % 2 ? walk : -walk;
      lump(g, Math.cos(a) * 42 + kick, Math.sin(a) * 34 + 4, 13, 11, '#7a9a5a');
    }
  const shell = () => {
    lump(g, 0, 0, r + 2, r - 7, '#4f6b3a');
    oval(g, 0, -5, r - 7, r - 17, '#6b8a4b');
    g.strokeStyle = 'rgba(30,40,18,0.6)';
    g.lineWidth = 3;
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      g.moveTo(Math.cos(a) * 14, -5 + Math.sin(a) * 10);
      g.lineTo(Math.cos(a) * (r - 5), -4 + Math.sin(a) * (r - 14));
    }
    g.ellipse(0, -5, 14, 10, 0, 0, TAU);
    g.stroke();
    for (const [x, y, k] of [
      [-22, -16, 7],
      [16, -20, 9],
      [24, 4, 6],
    ] as const)
      oval(g, x, y, k, k * 0.6, '#9ccc65');
    if (flipped) oval(g, 0, -2, r - 10, r - 19, '#e6d9a8');
  };
  const head = () => {
    if (tucked) return;
    const out =
      m.act === 'butt' && m.mode === 'act'
        ? 84
        : m.act === 'butt' && m.mode === 'wind'
          ? 34 + Math.sin(now / 25) * 2
          : 50;
    const [hx, hy] = [dx * out, dy * out * 0.85 - 6];
    line(g, INK, 25, dx * 24, dy * 20 - 2, hx, hy);
    line(g, '#8fae6b', 20, dx * 24, dy * 20 - 2, hx, hy);
    lump(g, hx, hy, 18, 16, '#9dbd78');
    if (dy < -0.75) return;
    const ex = dx * 6;
    for (const s of [-1, 1]) {
      if (flipped) textAt(g, '×', hx + ex + s * 7, hy - 3, 15, INK, false);
      else {
        disc(g, hx + ex + s * 7, hy - 2, 4.6, '#fff');
        disc(g, hx + ex + s * 7 + dx * 1.6, hy - 1.4, 2.4, INK);
      }
      line(
        g,
        '#fff',
        4.5,
        hx + ex + s * 3,
        hy - 8,
        hx + ex + s * 13,
        hy - 7 + (m.mode === 'wind' ? -3 : 2),
      );
    }
    // 수염
    g.fillStyle = '#fff';
    g.beginPath();
    g.moveTo(hx + ex - 9, hy + 6);
    g.quadraticCurveTo(hx + ex, hy + 12, hx + ex + 9, hy + 6);
    g.lineTo(hx + ex + 2 + Math.sin(now / 240) * 2, hy + 25);
    g.closePath();
    g.fill();
  };
  if (dy < -0.2) {
    head();
    shell();
  } else {
    shell();
    head();
  }
  if (white) {
    g.globalAlpha = 0.5;
    oval(g, 0, 0, r, r - 8, '#fff');
  }
  g.restore();
  if (flipped)
    for (let i = 0; i < 4; i++) {
      const a = now / 190 + (i * Math.PI) / 2;
      textAt(g, '★', m.x + Math.cos(a) * 34, m.y - 50 + Math.sin(a) * 8, 19, '#ffd43b');
    }
}

/** 솥 젓는 이: 등이 굽은 두꺼비 할멈. 국자가 제 키만 하다 */
export function drawGranny(g: Ctx, x: number, y: number, now: number, stir: number): void {
  // 솥
  shadow(g, x, y + 26, 42);
  g.fillStyle = '#1d1a24';
  g.beginPath();
  g.ellipse(x, y + 6, 40, 30, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#322c3d';
  g.beginPath();
  g.ellipse(x - 6, y + 6, 26, 20, 0, 0, TAU);
  g.fill();
  oval(g, x, y - 12, 38, 13, '#15121b');
  oval(g, x, y - 12, 32, 9.5, stir > 0 ? '#e599f7' : '#94d82d');
  for (let i = 0; i < 5; i++) {
    const q = (now / 900 + i / 5) % 1;
    g.globalAlpha = 1 - q;
    disc(g, x - 20 + i * 10, y - 13 - q * 20, 3 + q * 4, stir > 0 ? '#f3d9fa' : '#d8f5a2');
  }
  g.globalAlpha = 1;
  for (const s of [-1, 0, 1]) emojiAt(g, '🔥', x + s * 20, y + 33, 17);
  // 할멈
  const a = now / (stir > 0 ? 110 : 520);
  const hx = x + 66;
  shadow(g, hx, y + 26, 20);
  lump(g, hx + 5, y + 6, 20, 19, '#7048a8');
  lump(g, hx + 9, y - 8, 14, 11, '#8559c4');
  lump(g, hx - 10, y - 10, 16, 13, '#8aa84f');
  for (const s of [-1, 1]) {
    lump(g, hx - 11 + s * 8, y - 22, 5.4, 5.4, '#8aa84f');
    disc(g, hx - 12 + s * 8, y - 22, 3.4, '#ffe066');
    line(g, INK, 2, hx - 14 + s * 8, y - 22, hx - 10 + s * 8, y - 22);
  }
  line(g, INK, 2, hx - 21, y - 6, hx - 13, y - 3, hx - 3, y - 6);
  for (const [wx, wy] of [
    [-2, -14],
    [-18, -12],
  ] as const)
    disc(g, hx + wx, y + wy, 1.8, '#5f7a2f');
  oval(g, hx + 3, y - 25, 11, 6, '#e9ecef', 0.5);
  // 국자
  const [tx, ty] = [x + Math.cos(a) * 16, y - 13 + Math.sin(a) * 4];
  line(g, INK, 6, hx + 2, y - 44, tx, ty);
  line(g, '#c9a26b', 3.4, hx + 2, y - 44, tx, ty);
}

/** 힘의 돌: 솟아오르며 그 힘의 빛을 낸다 */
export function drawStone(
  g: Ctx,
  x: number,
  y: number,
  icon: string,
  glow: string,
  q: number,
  now: number,
) {
  const up = (1 - q) * 60;
  shadow(g, x, y + 24, 26 * q);
  g.save();
  g.beginPath();
  g.rect(x - 60, y - 90, 120, 118);
  g.clip();
  disc(g, x, y - 6 + up, 34 + Math.sin(now / 260) * 3, `${glow}55`);
  g.fillStyle = INK;
  g.beginPath();
  g.roundRect(x - 25, y - 37 + up, 50, 66, 15);
  g.fill();
  g.fillStyle = '#77708a';
  g.beginPath();
  g.roundRect(x - 22, y - 34 + up, 44, 60, 13);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.14)';
  g.fillRect(x - 17, y - 27 + up, 7, 44);
  emojiAt(g, icon, x, y - 4 + up, 29);
  g.restore();
}
const CAPS = { red: '#e03131', blue: '#339af0', spot: '#f08c00' } as const;
export type Shroom = keyof typeof CAPS;
export function drawShroom(g: Ctx, x: number, y: number, id: Shroom, k = 1): void {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  lump(g, 0, 9, 9, 10, '#ffeccc');
  g.fillStyle = INK;
  g.beginPath();
  g.ellipse(0, 2, 24, 21, 0, Math.PI, 0);
  g.quadraticCurveTo(0, 9, -24, 2);
  g.fill();
  g.fillStyle = CAPS[id];
  g.beginPath();
  g.ellipse(0, 1, 21, 18, 0, Math.PI, 0);
  g.quadraticCurveTo(0, 6, -21, 1);
  g.fill();
  if (id === 'spot')
    for (const [dx, dy, r] of [
      [-10, -6, 4],
      [3, -10, 4.6],
      [12, -3, 3],
    ] as const)
      disc(g, dx, dy, r, '#fff');
  else {
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.beginPath();
    g.ellipse(-8, -8, 6, 3.6, -0.6, 0, TAU);
    g.fill();
  }
  g.restore();
}

/** 수 세는 이: 안경 쓴 작은 두더지(끝 화면) */
export function drawCounter(g: Ctx, now: number): void {
  g.clearRect(0, 0, 120, 110);
  shadow(g, 60, 98, 30);
  lump(g, 60, 66, 28, 31, '#6b5a4e');
  oval(g, 60, 78, 17, 18, '#8d7868');
  const count = Math.floor(now / 340) % 6;
  for (const s of [-1, 1]) {
    lump(g, 60 + s * 29, 66 - (s > 0 ? 10 : 0), 8, 7, '#e8b4a0');
    for (let i = 0; i < 3; i++)
      if (i + (s > 0 ? 3 : 0) <= count)
        line(
          g,
          '#e8b4a0',
          4,
          60 + s * 29 + (i - 1) * 5,
          60 - (s > 0 ? 10 : 0),
          60 + s * 29 + (i - 1) * 6,
          50 - (s > 0 ? 10 : 0),
        );
    g.strokeStyle = '#ffd43b';
    g.lineWidth = 3;
    disc(g, 60 + s * 11, 48, 9, '#fff');
    g.beginPath();
    g.arc(60 + s * 11, 48, 9.5, 0, TAU);
    g.stroke();
    disc(g, 60 + s * 11 + (count > 2 ? 3 : -3), 49, 3.4, INK);
  }
  line(g, '#ffd43b', 3, 58, 47, 62, 47);
  disc(g, 60, 59, 5, '#ff8787');
}

export interface HeroLook {
  x: number;
  y: number;
  dir: number;
  moving: boolean;
  running?: boolean;
  scale?: number;
  grown?: boolean;
  /** 구르는 정도 0~1 */
  roll?: number | null;
  /** 휘두른 지 얼마나(ms), 몇째 */
  swing?: { age: number; dir: number; n: number; reach: number } | null;
  dead?: boolean;
  blink?: boolean;
  /** 엉성한 나 */
  odd?: boolean;
  cheer?: boolean;
  hot?: boolean;
  /** 바뀐 몸(M9-107)이 입혀 그린다 */
  wear?: (figure: () => void, lift: number) => void;
}
export function drawMe(g: Ctx, v: HeroLook, now: number): void {
  const k = v.scale ?? 1;
  const jump = v.cheer ? Math.abs(Math.sin(now / 150)) * 16 : 0;
  const figure = () =>
    drawFigure(g, v.odd ? { ...HERO, shirt: '#a66a2f' } : HERO, {
      step: v.moving ? Math.sin(now / (v.running ? 48 : 66)) : 0,
      look: Math.cos(v.dir),
      back: Math.sin(v.dir) < -0.75 && !v.dead,
    });
  const wear = v.dead || k !== 1 ? undefined : v.wear;
  if (!wear) shadow(g, v.x, v.y + 13, 12 * k);
  if (v.grown && !v.odd) {
    // 등 뒤의 금빛 띠
    for (const s of [-1, 1]) {
      const back = v.dir + Math.PI + s * 0.35;
      g.strokeStyle = s < 0 ? '#ffd43b' : '#fcc419';
      g.lineWidth = 4.5 * k;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(v.x, v.y - 6 * k);
      const wave = Math.sin(now / 120 + s) * 7;
      g.quadraticCurveTo(
        v.x + Math.cos(back) * 18 * k,
        v.y - 6 * k + Math.sin(back) * 14 * k + wave,
        v.x + Math.cos(back) * 34 * k,
        v.y - 4 * k + Math.sin(back) * 24 * k - wave,
      );
      g.stroke();
    }
  }
  g.save();
  if (v.blink) g.globalAlpha = 0.45;
  if (wear) wear(figure, jump);
  else {
    g.translate(v.x, v.y + 14 - 14 * k - jump);
    g.scale(k, k);
    if (v.roll !== null && v.roll !== undefined)
      g.rotate(v.roll * TAU * (Math.cos(v.dir) < 0 ? -1 : 1));
    if (v.dead) g.rotate(Math.PI / 2);
    if (v.odd) g.rotate(Math.sin(now / 210) * 0.16);
    figure();
  }
  g.restore();
  const s = v.swing;
  if (!s || s.age > 210 || v.dead) return;
  const q = s.age / 210;
  const heavy = s.n === 0;
  const half = heavy ? Math.PI : (55 * Math.PI) / 180;
  const flip = s.n === 2 ? -1 : 1;
  const wide = (s.n === 3 || heavy ? 17 : 11) * (1 - q * 0.6);
  g.globalAlpha = (1 - q * q) * (v.odd ? 0.6 : 1);
  g.lineCap = 'round';
  for (const [color, w] of [
    [v.hot ? '#ff922b' : v.grown ? '#ffe066' : '#bfe3ff', wide + 6],
    ['#ffffff', wide],
  ] as const) {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    const from = s.dir - half * flip;
    const to = from + half * 2 * flip * Math.min(1, 0.25 + q * 2.6);
    g.arc(v.x, v.y - 4, s.reach - 8, from, to, flip < 0);
    g.stroke();
  }
  g.globalAlpha = 1;
}
