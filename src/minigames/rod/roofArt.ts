/** 지붕 마을의 그림(jobs/rod.md §2.2·§6) */
import { shadow, type Ctx } from '../../gfx/figure';
import { drawGround, drawProp, shade } from '../../world/art';
import type { Point } from '../../world/walk';
import { drawBody, NEOKSAL } from '../brag/art';
import { disc } from '../duel/draw';
import { box, drawFan, drawPersimmon, drawSplat, drawTopHat, star } from './art';
import { DOCK, KITE, LAND, one, ROOFS, TREE, WALL, type Roofs, type Thing } from './roofs';

const TAU = Math.PI * 2;
const SEASON = 'season.autumn';
const COLORS = ['#5f7382', '#8a5a4a', '#56795f', '#6d6a8c', '#9a7440'] as const;
const CLOTH = ['#e9ecef', '#d9688a', '#7fb3d5', '#f2d28b'] as const;

const TERRAIN = {
  width: LAND.width,
  height: LAND.height,
  areas: [
    { kind: 'road', x: 20, y: 484, w: 860, h: 44 },
    { kind: 'road', x: 40, y: 250, w: 820, h: 26 },
    { kind: 'road', x: 448, y: 262, w: 30, h: 280 },
  ],
} as unknown as Parameters<typeof drawGround>[1];

export function bakeVillage(k: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(LAND.width * k);
  canvas.height = Math.ceil(LAND.height * k);
  const g = canvas.getContext('2d')!;
  g.scale(k, k);
  drawGround(g, TERRAIN, SEASON, { x: 0, y: 0, w: LAND.width, h: LAND.height });
  // 물가
  const water = LAND.height - LAND.river;
  box(g, -10, LAND.river - 5, LAND.width + 20, water + 20, 0, '#d9c48f');
  box(g, -10, LAND.river, LAND.width + 20, water + 20, 0, '#4f94b8');
  g.fillStyle = 'rgba(255,255,255,0.35)';
  for (let x = 20; x < LAND.width; x += 74)
    box(g, x, LAND.river + 12 + ((x / 74) % 3) * 9, 26, 2, 1, 'rgba(255,255,255,0.35)');
  // 나루
  for (let i = 0; i < 5; i++)
    box(g, DOCK.x - 26, DOCK.y + 2 + i * 9, 52, 8, 2, i % 2 ? '#a67c4a' : '#b98d58');
  return canvas;
}
/** 집 한 채. 지붕(걷는 데)이 앞벽 위로 넓게 덮는다 */
export function drawHome(g: Ctx, i: number, now: number) {
  const r = ROOFS[i]!;
  const color = COLORS[i]!;
  const bottom = r.y + r.h + WALL;
  g.fillStyle = 'rgba(60,50,20,0.2)';
  g.fillRect(r.x - 2, bottom - 6, r.w + 12, 12);
  box(g, r.x + 6, r.y + r.h - 12, r.w - 12, WALL + 12, 3, '#f0e2c2');
  g.fillStyle = 'rgba(90,60,30,0.2)';
  g.fillRect(r.x + 6, r.y + r.h, r.w - 12, 7);
  for (const x of [r.x + 8, r.x + r.w - 14]) box(g, x, r.y + r.h - 6, 6, WALL + 6, 1, '#8d6b45');
  const mid = r.x + r.w / 2;
  box(g, mid - 13, bottom - 31, 26, 31, 2, '#6d4f31');
  box(g, mid - 11, bottom - 29, 22, 29, 2, '#d9b77f');
  g.strokeStyle = '#8d6b45';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(mid, bottom - 29);
  g.lineTo(mid, bottom);
  g.stroke();
  for (const x of [r.x + 36, r.x + r.w - 36]) {
    box(g, x - 10, bottom - 28, 20, 16, 2, '#6d4f31');
    box(g, x - 8, bottom - 26, 16, 12, 1, '#fff1c9');
    g.fillStyle = '#6d4f31';
    g.fillRect(x - 0.7, bottom - 26, 1.4, 12);
  }
  // 지붕: 처마 끝이 살짝 들린 기와
  const slope = (inset: number, drop: number) => {
    g.beginPath();
    g.moveTo(r.x - 8 + inset, r.y + r.h - 3 + drop);
    g.quadraticCurveTo(mid, r.y + r.h - 12 + drop, r.x + r.w + 8 - inset, r.y + r.h - 3 + drop);
    g.lineTo(r.x + r.w - 6, r.y + 10);
    g.lineTo(r.x + 6, r.y + 10);
    g.closePath();
    g.fill();
  };
  g.fillStyle = shade(color, -38);
  slope(0, 7);
  g.fillStyle = color;
  slope(0, 0);
  g.strokeStyle = shade(color, -20);
  g.lineWidth = 2.4;
  g.beginPath();
  const n = Math.round(r.w / 15);
  for (let j = 1; j < n; j++) {
    const t = j / n;
    g.moveTo(r.x + 6 + (r.w - 12) * t, r.y + 14);
    g.lineTo(r.x - 8 + (r.w + 16) * t, r.y + r.h - 7);
  }
  g.stroke();
  g.strokeStyle = shade(color, 14);
  g.lineWidth = 1.2;
  for (const y of [34, 52, 70]) {
    g.beginPath();
    g.moveTo(r.x + 4 - y * 0.12, r.y + y);
    g.quadraticCurveTo(mid, r.y + y - 4, r.x + r.w - 4 + y * 0.12, r.y + y);
    g.stroke();
  }
  box(g, r.x + 2, r.y + 3, r.w - 4, 10, 5, shade(color, -30));
  box(g, r.x + 2, r.y + 1, r.w - 4, 8, 4, shade(color, 26));
  if (i === 2) {
    // 까치집이 얹힌 굴뚝
    box(g, r.x + r.w - 32, r.y - 6, 24, 24, 2, '#9b8a78');
    box(g, r.x + r.w - 35, r.y - 9, 30, 6, 2, '#7d6e5e');
  }
  if (i === 4) for (let j = 0; j < 3; j++) smoke(g, r.x + 24, r.y - 8, now + j * 900);
}
function smoke(g: Ctx, x: number, y: number, now: number) {
  const q = (now % 2700) / 2700;
  g.globalAlpha = 0.35 * (1 - q);
  disc(g, x + Math.sin(q * 5) * 7, y - q * 46, 5 + q * 9, '#ffffff');
  g.globalAlpha = 1;
}
/** 용마루 끝의 기와 장식: 바늘이 걸리는 데 */
export function drawRidge(g: Ctx, o: Point) {
  const y = o.y - 24;
  box(g, o.x - 7, y - 9, 14, 13, 4, '#3f4a52');
  disc(g, o.x, y - 9, 6, '#3f4a52');
  disc(g, o.x, y - 9, 3, '#f2c14e');
}
export function drawTree(g: Ctx, now: number) {
  const { x, y } = TREE;
  shadow(g, x, y, 24);
  g.strokeStyle = '#6b4a2c';
  g.lineCap = 'round';
  g.lineWidth = 9;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x, y - 34);
  g.stroke();
  g.lineWidth = 4;
  g.beginPath();
  for (const [dx, dy] of [
    [-26, -52],
    [24, -50],
    [0, -66],
  ] as const) {
    g.moveTo(x, y - 30);
    g.quadraticCurveTo(x + dx * 0.4, y - 44, x + dx, y + dy);
  }
  g.stroke();
  const s = Math.sin(now / 900) * 1.5;
  for (const [dx, dy, r] of [
    [-22, -52, 15],
    [22, -50, 15],
    [0, -64, 17],
    [-2, -46, 15],
  ] as const)
    disc(g, x + dx + s, y + dy, r, dy < -60 ? '#7d9a48' : '#6b8a3e');
}
/** 빨랫줄과 연줄 */
export function drawPoles(g: Ctx) {
  g.strokeStyle = '#6b4520';
  g.lineWidth = 4;
  g.lineCap = 'round';
  g.beginPath();
  for (const x of [286, 354]) {
    g.moveTo(x, 148);
    g.lineTo(x, 98);
  }
  g.stroke();
  g.strokeStyle = '#fff6e0';
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(286, 100);
  g.quadraticCurveTo(320, 108, 354, 100);
  g.stroke();
}
export function cloth(g: Ctx, x: number, y: number, hue: number, now: number, k = 1) {
  const s = Math.sin(now / 320 + hue) * 2.5;
  g.fillStyle = CLOTH[hue % 4]!;
  g.strokeStyle = 'rgba(70,50,40,0.45)';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(x - 8 * k, y - 11 * k);
  g.lineTo(x + 8 * k, y - 11 * k);
  g.quadraticCurveTo(x + 9 * k + s, y, x + 8 * k + s, y + 12 * k);
  g.quadraticCurveTo(x + s, y + 9 * k, x - 8 * k + s, y + 12 * k);
  g.closePath();
  g.fill();
  g.stroke();
}
export function hen(
  g: Ctx,
  o: Pick<Thing, 'x' | 'look' | 'mode' | 'vx' | 'id'>,
  y: number,
  now: number,
  mad: boolean,
) {
  const flap = o.mode !== 'rest' ? Math.sin(now / 38) : 0;
  const peck = o.mode === 'rest' && !o.vx ? Math.max(0, Math.sin(now / 170 + o.id)) * 3 : 0;
  g.save();
  g.translate(o.x, y);
  g.scale(o.look, 1);
  g.fillStyle = '#fffaf0';
  g.strokeStyle = '#7a6a55';
  g.lineWidth = 1.2;
  g.beginPath();
  g.ellipse(0, -8, 11, 8, -0.15, 0, TAU);
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(-8, -10);
  g.lineTo(-16, -19);
  g.lineTo(-13, -8);
  g.fill();
  disc(g, 9, -15 + peck, 5, '#fffaf0');
  disc(g, 9, -21 + peck, 2.6, '#e03131');
  disc(g, 6.5, -20 + peck, 2.2, '#e03131');
  g.fillStyle = '#f59f00';
  g.beginPath();
  g.moveTo(13, -16 + peck);
  g.lineTo(18, -14.5 + peck);
  g.lineTo(13, -13 + peck);
  g.fill();
  disc(g, 10.5, -16 + peck, 1.2, '#222');
  if (mad) {
    g.strokeStyle = '#222';
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(7.5, -19);
    g.lineTo(12, -17);
    g.stroke();
  }
  g.fillStyle = '#e9dcc6';
  g.beginPath();
  g.ellipse(-2, -9 - flap * 4, 7, 4, -flap * 0.9, 0, TAU);
  g.fill();
  g.strokeStyle = '#f59f00';
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(-2, -1);
  g.lineTo(-2, 3);
  g.moveTo(3, -1);
  g.lineTo(3, 3);
  g.stroke();
  g.restore();
}
function tofu(g: Ctx, x: number, y: number) {
  box(g, x - 7, y - 11, 14, 11, 2, '#e8dfc8');
  box(g, x - 7, y - 12, 14, 6, 2, '#fffdf4');
}
export function nest(g: Ctx, x: number, y: number, now: number, full: boolean) {
  g.fillStyle = '#6b4a2c';
  g.beginPath();
  g.ellipse(x, y, 14, 7, 0, 0, TAU);
  g.fill();
  g.strokeStyle = '#a07a4a';
  g.lineWidth = 1.4;
  g.beginPath();
  for (let i = 0; i < 9; i++) {
    const a = i * 2.3;
    g.moveTo(x + Math.cos(a) * 13, y + Math.sin(a) * 6);
    g.lineTo(x - Math.cos(a + 0.6) * 12, y - Math.sin(a + 0.4) * 5);
  }
  g.stroke();
  if (!full) return;
  const k = Math.sin(now / 200) > 0.6 ? 1 : 0.4;
  star(g, x - 4, y - 4, 5 * k + 2);
  disc(g, x + 4, y - 2, 3, '#f2c14e');
}
export function chime(g: Ctx, o: Point, hung: boolean, now: number) {
  const a = Math.sin(now / (hung ? 90 : 700)) * (hung ? 0.5 : 0.12);
  g.save();
  g.translate(o.x, o.y - 22);
  g.rotate(a);
  g.strokeStyle = '#5c4a30';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(0, -4);
  g.lineTo(0, 6);
  g.stroke();
  g.fillStyle = '#c9962e';
  g.beginPath();
  g.moveTo(-3, 4);
  g.quadraticCurveTo(-6, 13, -9, 17);
  g.lineTo(9, 17);
  g.quadraticCurveTo(6, 13, 3, 4);
  g.fill();
  g.fillStyle = '#7fb3a5';
  g.beginPath();
  g.ellipse(0, 26, 6, 3, 0, 0, TAU);
  g.moveTo(6, 26);
  g.lineTo(11, 22);
  g.lineTo(11, 30);
  g.fill();
  g.restore();
}
function kite(g: Ctx, o: Thing, now: number) {
  const s = Math.sin(now / 420) * 5;
  g.strokeStyle = 'rgba(255,255,255,0.8)';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(o.x, o.y);
  g.quadraticCurveTo(o.x - 40, o.y + 70, KITE.x - 44, 190);
  g.stroke();
  g.save();
  g.translate(o.x + s, o.y - 6);
  g.rotate(s * 0.03);
  kiteBody(g);
  g.restore();
}
/** 방패연의 몸 */
export function kiteBody(g: Ctx) {
  box(g, -15, -19, 30, 38, 2, '#fff6e0');
  g.fillStyle = '#e03131';
  g.fillRect(-15, -19, 30, 8);
  g.fillStyle = '#3b6ea5';
  g.fillRect(-15, 11, 30, 8);
  disc(g, 0, 0, 6, '#8fc1e3');
  g.strokeStyle = '#5c3d12';
  g.lineWidth = 1.4;
  g.strokeRect(-15, -19, 30, 38);
}
/** 걸 것 하나. 사람은 people에서 */
export function drawThing(g: Ctx, s: Roofs, o: Thing, now: number) {
  if (o.mode === 'gone') return;
  const flying = o.mode === 'pull' || o.mode === 'fly';
  const y = o.y - o.z;
  if (o.z > 2 || o.mode === 'down') shadow(g, o.x, o.y + 2, 7);
  g.save();
  if (flying && o.kind !== 'chicken') {
    g.translate(o.x, y);
    g.rotate(now / 60);
    g.translate(-o.x, -y);
  }
  switch (o.kind) {
    case 'laundry':
      if (s.float !== o.id || now === 0) cloth(g, o.x, y, o.hue, now);
      break;
    case 'persimmon': {
      const grown = o.mode === 'rest' ? Math.min(1, (s.t - o.at) / 500 + (o.at ? 0 : 1)) : 1;
      drawPersimmon(g, o.x, y, grown);
      break;
    }
    case 'chicken':
      hen(g, o, y, now, o.mode === 'perch' || o.mode === 'float');
      break;
    case 'fan':
      if (o.mode !== 'rest') drawFan(g, o.x, y, 0, 1);
      break;
    case 'hat':
      if (o.mode === 'pull') drawTopHat(g, o.x, y);
      break;
    case 'tofu':
      tofu(g, o.x, y);
      break;
    case 'nest':
      if (o.mode === 'hand') nest(g, s.me.x + s.me.look * 12, s.me.y - 6, now, true);
      else nest(g, o.x, y - 14, now, true);
      break;
    case 'chime':
      chime(g, o, s.hang?.id === o.id, now);
      break;
    case 'kite':
      kite(g, o, now);
      break;
    default:
  }
  g.restore();
}
/** 넉살·두부 장수·지나가는 이 */
export function drawPerson(g: Ctx, s: Roofs, o: Thing, now: number) {
  const lying = o.mode === 'down';
  const n = s.neoksal;
  const boss = o.kind === 'neoksal';
  const walks = boss ? n.mode === 'chase' && o.mode === 'rest' : o.mode === 'rest' && s.t > o.at;
  const look = boss
    ? NEOKSAL
    : o.kind === 'seller'
      ? { shirt: '#c08a3a', hat: 'none' as const }
      : { shirt: '#7a6a9a', hat: 'scarf' as const };
  const up = o.z;
  g.save();
  if (o.mode === 'roll') {
    shadow(g, o.x, o.y, 11);
    g.translate(o.x, o.y - up - 12);
    g.rotate(now / 55);
    g.translate(-o.x, -(o.y - up) + 12);
  }
  drawBody(g, look, o.x, o.y - up, now, {
    face: o.look,
    moving: walks,
    ...(lying && { down: 'lie' as const }),
    red: boss && n.mode === 'rest',
    back: boss && n.mode === 'ladder',
  });
  g.restore();
  if (lying || o.mode === 'roll') {
    if (lying)
      for (let i = 0; i < 3; i++)
        star(
          g,
          o.x + Math.cos(now / 240 + i * 2.1) * 13,
          o.y - 22 + Math.sin(now / 240 + i * 2.1) * 4,
          4,
        );
    return;
  }
  const head = o.y - 28;
  if (boss) {
    const fan = one(s, 'fan');
    if (fan.mode === 'rest')
      drawFan(g, o.x + o.look * 14, o.y - 10, Math.sin(now / 140) * 0.35 + o.look * 0.3, 1);
    if (n.mode === 'rest') sweat(g, o.x, head, now);
  }
  if (o.kind === 'seller') {
    if (!s.hatOn && one(s, 'hat').mode === 'rest') drawTopHat(g, o.x, o.y - 40);
    // 어깨에 멘 두부 판
    box(g, o.x - 20, o.y - 13, 40, 5, 2, '#8d6b45');
    if (!s.hatOn) for (const dx of [-12, 0, 12]) tofu(g, o.x + dx, o.y - 13);
  }
  if (s.t - o.splat < 2600)
    drawSplat(g, o.x + o.look * 2, head + 1, Math.min(1, (2600 - (s.t - o.splat)) / 500));
  if (s.t - o.sheet < 1600) cloth(g, o.x, head + 6, 0, now, 1.5);
}
function sweat(g: Ctx, x: number, y: number, now: number) {
  for (const i of [0, 1]) {
    const q = (now / 420 + i * 0.5) % 1;
    g.globalAlpha = 1 - q;
    disc(g, x + (i ? 13 : -13), y - 6 - q * 12, 2.6, '#74c0fc');
  }
  g.globalAlpha = 1;
}
/** 사다리를 걸치고 오르는 중 */
export function drawLadder(g: Ctx, s: Roofs) {
  const n = s.neoksal;
  if (n.mode !== 'ladder' || n.roof === null) return;
  const r = ROOFS[n.roof]!;
  const at = one(s, 'neoksal');
  const x = Math.min(r.x + r.w - 20, Math.max(r.x + 20, at.x));
  const [y0, y1] = [r.y + r.h + WALL + 8, r.y + r.h - 8];
  g.strokeStyle = '#a5813f';
  g.lineWidth = 3.4;
  g.beginPath();
  for (const d of [-8, 8]) {
    g.moveTo(x + d, y0);
    g.lineTo(x + d, y1);
  }
  for (let y = y0 - 6; y > y1; y -= 9) {
    g.moveTo(x - 8, y);
    g.lineTo(x + 8, y);
  }
  g.stroke();
}
/** 나루의 배와 꽃이불 */
export function drawBoat(g: Ctx, s: Roofs, now: number, off = 0) {
  const x = DOCK.x + 62 - off;
  const y = DOCK.y + 34 + Math.sin(now / 600) * 2;
  g.fillStyle = 'rgba(20,50,70,0.25)';
  g.beginPath();
  g.ellipse(x, y + 10, 48, 8, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#8a5f34';
  g.beginPath();
  g.moveTo(x - 50, y - 10);
  g.quadraticCurveTo(x, y + 2, x + 50, y - 10);
  g.quadraticCurveTo(x + 34, y + 14, x, y + 14);
  g.quadraticCurveTo(x - 34, y + 14, x - 50, y - 10);
  g.fill();
  const stir = s.boat && s.hidAt === null ? Math.max(0, Math.sin(now / 90)) * 5 : 0;
  const hid = s.hidAt !== null && s.t - s.hidAt > 500 ? 7 + Math.sin(now / 500) * 1.5 : 0;
  g.fillStyle = '#d98a9a';
  g.beginPath();
  g.moveTo(x - 32, y);
  g.quadraticCurveTo(x - 26, y - 14 - stir - hid, x, y - 14 - stir - hid);
  g.quadraticCurveTo(x + 26, y - 14 - stir * 0.4 - hid, x + 32, y);
  g.quadraticCurveTo(x, y + 6, x - 32, y);
  g.fill();
  for (const [dx, dy] of [
    [-18, -5],
    [-6, -9],
    [6, -4],
    [17, -8],
  ] as const)
    disc(g, x + dx, y + dy - stir * 0.6 - hid * 0.6, 2.4, '#fff');
  g.strokeStyle = '#e8d6b0';
  g.lineWidth = 1.6;
  if (off < 6) {
    g.beginPath();
    g.moveTo(x - 46, y - 8);
    g.quadraticCurveTo(x - 50, y + 4, DOCK.x + 18, DOCK.y + 22);
    g.stroke();
  }
}
/** 되찾으러 온 까치 */
export function drawMagpie(g: Ctx, s: Roofs, now: number) {
  if (!s.magpie) return;
  const q = (s.t - s.magpie.at - 1700) / 1500;
  if (q < 0) return;
  const { me } = s;
  const [x, y] = [me.x + 170 * (1 - q), me.y - 40 - 90 * (1 - q)];
  const f = Math.sin(now / 45) * 9;
  g.fillStyle = '#1f2430';
  g.beginPath();
  g.ellipse(x, y, 10, 5, 0.2, 0, TAU);
  g.moveTo(x + 8, y);
  g.lineTo(x + 26, y - 3);
  g.lineTo(x + 24, y + 3);
  g.moveTo(x - 4, y);
  g.lineTo(x + 6, y - 6 - f);
  g.lineTo(x + 7, y);
  g.fill();
  disc(g, x - 1, y + 3, 4, '#ffffff');
  disc(g, x - 9, y - 3, 4.5, '#1f2430');
  g.fillStyle = '#444';
  g.beginPath();
  g.moveTo(x - 13, y - 4);
  g.lineTo(x - 19, y - 2);
  g.lineTo(x - 13, y - 1);
  g.fill();
}
export const plants = (g: Ctx, add: (y: number, draw: () => void) => void, now: number) => {
  for (const [kind, x, y] of [
    ['tree', 60, 200],
    ['tree', 840, 330],
    ['bush', 330, 300],
    ['tree', 830, 90],
    ['bush', 760, 460],
    ['lamp', 490, 530],
    ['tree', 60, 440],
    ['bush', 120, 330],
    ['crate', 600, 470],
    ['crate', 622, 474],
  ] as const)
    add(y, () => drawProp(g, { kind, x, y } as never, SEASON, now, 1.2));
};
/** 뒤집어쓴 빨래: 나와 둘레를 덮고 화면 가장자리는 보인다 */
export function drawBlind(g: Ctx, x: number, y: number, k: number, hue: number, now: number) {
  g.save();
  g.translate(x, y);
  g.rotate(Math.sin(now / 120) * 0.06);
  const pop = Math.min(1, (1 - k) * 8, k * 6);
  g.scale(pop, pop);
  const [w, h] = [118, 104];
  g.beginPath();
  g.moveTo(-w * 0.8, -h);
  g.quadraticCurveTo(0, -h * 1.25, w * 0.8, -h);
  g.quadraticCurveTo(w * 1.15, 0, w, h * 0.8);
  for (let i = 4; i >= 0; i--)
    g.quadraticCurveTo(
      -w + (w * 2 * (i + 0.5)) / 5,
      h * (i % 2 ? 1.1 : 0.72) + Math.sin(now / 70 + i) * 6,
      -w + (w * 2 * i) / 5,
      h * 0.8,
    );
  g.quadraticCurveTo(-w * 1.15, 0, -w * 0.8, -h);
  g.fillStyle = CLOTH[hue % 4]!;
  g.fill();
  g.strokeStyle = 'rgba(90,60,50,0.22)';
  g.lineWidth = 7;
  g.lineCap = 'round';
  g.beginPath();
  for (const i of [-2, -1, 1, 2]) {
    g.moveTo(i * 26, -h * 0.7);
    g.quadraticCurveTo(i * 34, 0, i * 40, h * 0.6);
  }
  g.stroke();
  g.restore();
}
