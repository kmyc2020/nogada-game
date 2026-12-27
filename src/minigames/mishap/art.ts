/** 끌려가는 배(M9-83)의 그림: 흐르는 물과 바위, 위에서 본 배, 배만 한 잉어, 나루 */
import { drawFigure, HERO, type Ctx } from '../../gfx/figure';
import { drawPup } from '../../gfx/pupArt';
import { drawPet } from '../../gfx/pet';
import type { PetLook } from '../../core/pets';
import type { Look } from '../../data/schema';
import { disc, emojiAt } from '../duel/draw';
import { person } from '../fair/frame';
import { drawPier, drawRock } from '../sail/art';
import { BOAT_Y, type Row } from './boat';

const TAU = Math.PI * 2;
export const NOEUL: Look = { shirt: '#d9803a', hat: 'straw', beard: true };
const FOLK: readonly Look[] = [
  { shirt: '#d9688a', hat: 'none' },
  { shirt: '#5d7a3f', hat: 'straw' },
  { shirt: '#c98a2b', hat: 'scarf' },
  { shirt: '#6b5b95', hat: 'none' },
  { shirt: '#3f7f8f', hat: 'scarf' },
];
const GOLD = '#d9a441';
const GOLD_DARK = '#a8742a';

const oval = (g: Ctx, x: number, y: number, rx: number, ry: number, color: string, a = 0) => {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), a, 0, TAU);
  g.fill();
};
const line = (g: Ctx, color: string, width: number, points: readonly number[]) => {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(points[0]!, points[1]!);
  for (let i = 2; i < points.length; i += 2) g.lineTo(points[i]!, points[i + 1]!);
  g.stroke();
};
/** 함께 탄 녀석. 진짜 판에서는 데리고 다니는 펫, 맛보기에서는 강아지. y는 발밑 */
export function drawMate(
  g: Ctx,
  x: number,
  y: number,
  now: number,
  k: number,
  o: { face: number; moving?: boolean; sit?: boolean; nod?: number },
  look?: PetLook,
) {
  if (!look) return drawPup(g, 'pup', x, y, now, { ...o, k, bare: true });
  const size = k * 110;
  drawPet(g, look.emoji, x, y - size * 0.42, now, {
    ...look,
    size,
    face: o.face,
    moving: o.moving ?? false,
  });
}
/** 지난번에 그놈 머리에 꽂고 온 내 노 */
const stuckOar = (g: Ctx, x: number, y: number) => {
  line(g, '#7a5230', 5, [x, y, x + 20, y - 46]);
  oval(g, x + 23, y - 53, 6, 13, '#c79b66', 0.4);
};
/** 되풀이되는 세로 자리 */
const loop = (v: number, span: number) => ((v % span) + span) % span;

// ── 물 ────────────────────────────────────────────

/** at: 지나온 길. fast: 0(잔잔) ~ 1(끌려감) */
export function drawWater(g: Ctx, w: number, h: number, at: number, fast: number, now: number) {
  g.fillStyle = '#3f8fae';
  g.fillRect(-60, -60, w + 120, h + 120);
  g.lineCap = 'round';
  for (let i = 0; i < 42; i++) {
    const layer = i % 3;
    const x = 34 + ((i * 83) % 292) + Math.sin(now / 900 + i) * 3;
    const y = loop(i * 131 + at * (0.8 + layer * 0.16), h + 120) - 60;
    const long = 5 + fast * (18 + layer * 14);
    g.strokeStyle = ['rgba(255,255,255,0.28)', 'rgba(190,230,245,0.35)', 'rgba(20,70,100,0.25)'][
      layer
    ]!;
    g.lineWidth = 2 + fast * 2 + (layer === 0 ? 1 : 0);
    g.beginPath();
    if (fast < 0.1) {
      g.moveTo(x - 9, y);
      g.quadraticCurveTo(x, y - 4, x + 9, y);
    } else {
      g.moveTo(x, y);
      g.lineTo(x, y + long);
    }
    g.stroke();
  }
}
export function drawBanks(g: Ctx, w: number, h: number, at: number) {
  for (const side of [0, 1]) {
    g.fillStyle = '#6f9a4c';
    g.beginPath();
    g.moveTo(side ? w + 60 : -60, -60);
    for (let y = -60; y <= h + 60; y += 20) {
      const q = 20 + Math.sin((y - at) / 47 + side * 2) * 5;
      g.lineTo(side ? w - q : q, y);
    }
    g.lineTo(side ? w + 60 : -60, h + 60);
    g.fill();
    for (let i = 0; i < 6; i++) {
      const y = loop(i * 137 + side * 60 + at, h + 160) - 80;
      const x = side ? w - 13 : 13;
      for (const lean of [-5, 0, 5]) line(g, '#4d7335', 3, [x, y + 12, x + lean, y - 12]);
      if (i % 2) disc(g, x + 5, y - 13, 3.5, '#8a5a34');
    }
  }
}
export const rowY = (r: Row, at: number) => BOAT_Y - (r.y - at);
/** 막힌 데는 바위나 말뚝, 빈 문은 물빛이 밝다 */
export function drawRow(g: Ctx, r: Row, y: number, w: number, i: number, now: number) {
  g.save();
  g.translate(r.gap, y);
  g.scale(r.w / 2, 74);
  const lit = g.createRadialGradient(0, 0, 0.1, 0, 0, 1);
  lit.addColorStop(0, 'rgba(215,247,255,0.62)');
  lit.addColorStop(1, 'rgba(215,247,255,0)');
  g.fillStyle = lit;
  g.fillRect(-1, -1, 2, 2);
  g.restore();
  // 물살이 빠져나가는 쪽
  for (let n = 0; n < 2; n++) {
    const v = y + 34 - n * 26 - ((now / 14) % 26);
    line(g, 'rgba(255,255,255,0.75)', 4, [r.gap - 15, v + 9, r.gap, v, r.gap + 15, v + 9]);
  }
  for (const side of [-1, 1]) {
    let x = r.gap + (side * r.w) / 2;
    for (let n = 0; n < 12 && x > 8 && x < w - 8; n++) {
      const rough = ((i * 7 + n * 5 + (side + 1) * 3) % 7) / 6;
      if (r.kind === 'rock') {
        const size = 18 + rough * 9;
        g.save();
        g.translate(x + side * size, y + (n ? (rough - 0.5) * 22 : 0));
        drawRock(g, size, now + n * 300);
        g.restore();
        x += side * size * 1.75;
      } else {
        const cx = x + side * 9;
        const cy = y + (n ? (rough - 0.5) * 14 : 0);
        oval(g, cx, cy + 5, 14, 6, 'rgba(255,255,255,0.5)');
        g.fillStyle = '#7a5230';
        g.beginPath();
        g.roundRect(cx - 7, cy - 22, 14, 28, 5);
        g.fill();
        oval(g, cx, cy - 22, 7, 4, '#c79b66');
        x += side * 23;
      }
    }
  }
}

// ── 배 ────────────────────────────────────────────

export interface BoatPose {
  x: number;
  y: number;
  k?: number;
  /** 기울기(라디안) */
  tilt?: number;
  cracks?: number;
  /** 물보라의 세기 0~1 */
  spray?: number;
  /** 얼마나 가라앉았나 0~1 */
  sunk?: number;
  /** 낚싯대: 휜 정도 0~1. 없으면 안 들었다 */
  rod?: number;
  /** 노: 든 쪽(라디안)과 휘두른 정도 0~1 */
  oar?: { face: number; swing: number };
  /** 함께 탄 녀석이 보는 쪽과 뛴 높이. 없으면 배에 없다 */
  dog?: { face: number; hop: number; sleep?: boolean; look?: PetLook };
  look?: number;
  back?: boolean;
  arms?: boolean;
}
/** 낚싯대 끝의 자리(배 가운데에서) */
export const tipOf = (bend: number) => ({ x: 15 - bend * 7, y: -58 + bend * 14 });

export function drawBoat(g: Ctx, o: BoatPose, now: number) {
  const k = o.k ?? 1;
  g.save();
  g.translate(o.x, o.y);
  g.scale(k, k);
  if (o.spray) {
    for (const s of [-1, 1]) {
      g.fillStyle = `rgba(255,255,255,${0.2 + o.spray * 0.3})`;
      g.beginPath();
      g.moveTo(s * 8, -40);
      g.quadraticCurveTo(s * (24 + o.spray * 14), -6, s * (30 + o.spray * 34), 78);
      g.quadraticCurveTo(s * 22, 36, s * 15, 34);
      g.fill();
      for (let i = 0; i < 4; i++) {
        const q = (now / 260 + i / 4) % 1;
        disc(g, s * (18 + q * 30 * (0.6 + o.spray)), -18 + q * 80, 4.5 * (1 - q), '#ffffff');
      }
    }
  }
  g.rotate(o.tilt ?? 0);
  oval(g, 0, 6, 25, 47, 'rgba(15,50,75,0.3)');
  const hull = (w: number, h: number) => {
    g.beginPath();
    g.moveTo(0, -h);
    g.quadraticCurveTo(w * 1.12, -h * 0.35, w * 0.86, h * 0.72);
    g.quadraticCurveTo(0, h * 1.06, -w * 0.86, h * 0.72);
    g.quadraticCurveTo(-w * 1.12, -h * 0.35, 0, -h);
  };
  g.fillStyle = '#8a5a34';
  hull(21, 46);
  g.fill();
  g.fillStyle = '#b98a55';
  hull(16, 38);
  g.fill();
  const wet = Math.max((o.cracks ?? 0) / 4, o.sunk ?? 0);
  if (wet > 0) {
    g.fillStyle = `rgba(90,170,205,${0.35 + wet * 0.5})`;
    hull(16 * (0.55 + wet * 0.45), 38 * (0.55 + wet * 0.45));
    g.fill();
  }
  for (const y of [-14, 18]) line(g, '#7a4d2b', 5, [-15, y, 15, y]);
  for (let i = 0; i < (o.cracks ?? 0); i++) {
    const s = i % 2 ? -1 : 1;
    const y = -20 + i * 18;
    line(g, '#24150c', 3, [s * 19, y, s * 11, y + 6, s * 14, y + 13, s * 4, y + 20]);
  }
  if (o.dog) {
    const { face, hop, sleep, look } = o.dog;
    drawMate(g, 0, -21 - hop, now, 0.19, { face, sit: true, nod: sleep ? 0.5 : 0 }, look);
    if (sleep) {
      const q = (now / 1600) % 1;
      g.globalAlpha = 1 - q;
      g.font = '700 12px system-ui, sans-serif';
      g.fillStyle = '#ffffff';
      g.fillText('z', 12 + q * 8, -40 - q * 14);
      g.globalAlpha = 1;
    }
  }
  if (o.oar) drawOar(g, o.oar.face, o.oar.swing);
  g.save();
  g.translate(0, 8);
  drawFigure(g, HERO, { look: o.look ?? 0, back: o.back ?? false, step: 0 });
  g.restore();
  if (o.arms)
    for (const s of [-1, 1])
      line(g, '#f1c9a0', 4.5, [s * 9, 4, s * 15, -12 + Math.sin(now / 90) * 3]);
  if (o.rod !== undefined) {
    const tip = tipOf(o.rod);
    line(g, '#f1c9a0', 4.5, [-7, 6, 5, 0]);
    line(g, '#f1c9a0', 4.5, [9, 6, 6, -4]);
    g.strokeStyle = '#6b4423';
    g.lineWidth = 3.2;
    g.beginPath();
    g.moveTo(4, 8);
    g.quadraticCurveTo(12 + o.rod * 9, -34, tip.x, tip.y);
    g.stroke();
  }
  if (o.sunk) {
    // 뱃전까지 찰랑이는 물
    g.globalAlpha = 0.75 * o.sunk;
    g.strokeStyle = '#d8f1fb';
    g.lineWidth = 4;
    hull(20 + Math.sin(now / 240), 45 + Math.sin(now / 240));
    g.stroke();
    g.globalAlpha = 1;
  }
  g.restore();
}
function drawOar(g: Ctx, face: number, swing: number) {
  const a = face - 1.15 + swing * 2.3;
  g.save();
  g.translate(0, 6);
  if (swing > 0 && swing < 1) {
    g.fillStyle = 'rgba(255,255,255,0.5)';
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, 74, face - 1.15, a);
    g.fill();
  }
  g.rotate(swing > 0 ? a : face - 0.5);
  line(g, '#6b4423', 5, [2, 0, 54, 0]);
  oval(g, 62, 0, 15, 7, '#c79b66');
  g.restore();
}
/** 낚싯줄: 늘어지면 휘고, 당기면 곧고 붉어진다 */
export function drawLine(
  g: Ctx,
  from: { x: number; y: number },
  to: { x: number; y: number },
  taut: number,
) {
  g.strokeStyle = taut > 0.5 ? '#ff6b57' : '#fdf6e3';
  g.lineWidth = 1.6 + taut * 1.6;
  g.beginPath();
  g.moveTo(from.x, from.y);
  g.quadraticCurveTo(
    (from.x + to.x) / 2 + (1 - taut) * 34,
    (from.y + to.y) / 2 + (1 - taut) * 20,
    to.x,
    to.y,
  );
  g.stroke();
}

// ── 낚시 ──────────────────────────────────────────

export function drawFloat(g: Ctx, x: number, y: number, dip: number, now: number) {
  const r = 9 + ((now / 28) % 26);
  g.strokeStyle = `rgba(255,255,255,${0.5 * (1 - (r - 9) / 26)})`;
  g.lineWidth = 2;
  g.beginPath();
  g.ellipse(x, y + 3, r, r * 0.5, 0, 0, TAU);
  g.stroke();
  if (dip >= 1) return;
  const up = (1 - dip) * 12 + Math.sin(now / 420) * 1.5;
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.roundRect(x - 4.5, y - up, 9, up + 3, 4);
  g.fill();
  g.fillStyle = '#e04f3f';
  g.beginPath();
  g.roundRect(x - 4.5, y - up, 9, Math.max(3, up * 0.55), 4);
  g.fill();
}
/** 찌 둘레에 번지는 검은 물 */
export function drawDark(g: Ctx, x: number, y: number, k: number, now: number) {
  if (k <= 0) return;
  for (let i = 0; i < 5; i++) {
    const r = (28 + i * 16) * k * (1 + Math.sin(now / 340 + i) * 0.05);
    oval(
      g,
      x + Math.sin(now / 700 + i * 2) * 5,
      y,
      r,
      r * 0.86,
      `rgba(8,22,38,${0.24 * k + 0.05})`,
    );
  }
}
/** 위에서 본 큰 고기. 앞은 위쪽. tired: 1이면 지쳐 옆으로 눕는다 */
export function drawBeast(
  g: Ctx,
  x: number,
  y: number,
  o: { turn: number; tired: number; beat: number; dark?: boolean; k?: number; oar?: boolean },
  now: number,
) {
  const { tired } = o;
  const wag = Math.sin(o.beat) * (0.5 - tired * 0.36);
  g.save();
  g.translate(x, y);
  g.rotate(o.turn + (tired > 0.9 ? Math.sin(now / 300) * 0.16 : 0));
  if (o.k) g.scale(o.k, o.k);
  const ink = o.dark ? 'rgba(10,28,44,0.62)' : `rgba(12,34,52,${0.6 - tired * 0.2})`;
  // 꼬리
  g.save();
  g.translate(0, 58);
  g.rotate(wag);
  g.fillStyle = ink;
  g.beginPath();
  g.moveTo(-9, -8);
  g.quadraticCurveTo(-4, 14, -26, 44);
  g.quadraticCurveTo(0, 32, 26, 44);
  g.quadraticCurveTo(4, 14, 9, -8);
  g.fill();
  g.restore();
  for (const s of [-1, 1]) oval(g, s * 27, -14, 17, 8, ink, s * (0.7 + Math.sin(o.beat) * 0.15));
  oval(g, 0, 0, 27, 68, ink);
  if (!o.dark && tired > 0.05) {
    // 지칠수록 등이 물 위로 드러난다
    g.save();
    g.globalAlpha = Math.min(1, tired * 1.4);
    oval(g, 0, -4, 8 + tired * 15, 28 + tired * 32, GOLD);
    g.strokeStyle = GOLD_DARK;
    g.lineWidth = 1.6;
    for (let r = -2; r < 4; r++)
      for (let c = -1; c <= 1; c++) {
        if (Math.abs(c) * 11 > 4 + tired * 12) continue;
        g.beginPath();
        g.arc(c * 11 + (r % 2 ? 5 : 0), r * 13, 6, 0.2, Math.PI - 0.2);
        g.stroke();
      }
    line(g, GOLD_DARK, 4, [0, -26 - tired * 14, 0, 12 + tired * 12]);
    g.restore();
  }
  if (o.oar) stuckOar(g, 0, -46);
  g.restore();
  if (tired > 0.85)
    for (let i = 0; i < 4; i++) {
      const q = (now / 900 + i / 4) % 1;
      g.strokeStyle = `rgba(255,255,255,${1 - q})`;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(x + (i - 1.5) * 13, y - 62 - q * 14, 3 + q * 5, 0, TAU);
      g.stroke();
    }
}

// ── 뱃전 ──────────────────────────────────────────

export function drawFin(g: Ctx, x: number, y: number, dir: number, now: number) {
  oval(g, x - dir * 14, y + 6, 40, 12, 'rgba(12,34,52,0.42)');
  g.fillStyle = 'rgba(255,255,255,0.7)';
  g.beginPath();
  g.moveTo(x + dir * 18, y + 6);
  g.lineTo(x - dir * 40, y + 1 + Math.sin(now / 70) * 2);
  g.lineTo(x - dir * 40, y + 12);
  g.fill();
  g.fillStyle = GOLD_DARK;
  g.beginPath();
  g.moveTo(x + dir * 15, y + 5);
  g.quadraticCurveTo(x - dir * 2, y - 20, x - dir * 18, y - 23);
  g.quadraticCurveTo(x - dir * 9, y - 6, x - dir * 15, y + 5);
  g.fill();
  line(g, GOLD, 2, [x + dir * 6, y + 2, x - dir * 11, y - 16]);
}
/** 솟기 전의 거품. k: 0 → 1 */
export function drawBoil(g: Ctx, x: number, y: number, k: number, now: number) {
  oval(g, x, y, 42, 27, `rgba(12,34,52,${0.2 + k * 0.35})`);
  g.strokeStyle = '#ffd43b';
  g.lineWidth = 4;
  g.beginPath();
  g.ellipse(x, y, 54 - k * 10, 36 - k * 7, 0, 0, TAU);
  g.stroke();
  for (let i = 0; i < 11; i++) {
    const q = (now / 420 + i * 0.37) % 1;
    const a = i * 2.4;
    disc(
      g,
      x + Math.cos(a) * 30 * (0.3 + ((i * 3) % 7) / 9),
      y + Math.sin(a) * 18 - q * 16,
      (3 + (i % 3) * 2) * (0.4 + k * 0.8) * (1 - q * 0.5),
      'rgba(255,255,255,0.9)',
    );
  }
}
/** 물 위로 솟은 머리. up: 0 → 1, hurt: 방금 맞음, gape: 입 벌린 정도 */
export function drawHead(
  g: Ctx,
  x: number,
  y: number,
  o: {
    up: number;
    look: number;
    hurt: boolean;
    gape: number;
    bitten: boolean;
    k?: number;
    oar?: boolean;
    mate?: PetLook;
  },
  now: number,
) {
  oval(g, x, y + 22, 62, 21, 'rgba(255,255,255,0.6)');
  g.save();
  g.beginPath();
  g.rect(x - 90, y - 120, 180, 146);
  g.clip();
  g.translate(x, y + (1 - o.up) * 84 + Math.sin(now / 260) * 2);
  if (o.k) g.scale(o.k, o.k);
  if (o.hurt) g.scale(1.14, 0.84);
  if (o.oar) stuckOar(g, 14, -38);
  oval(g, 0, 0, 45, 47, GOLD);
  oval(g, 0, 22, 34, 24, '#f0d08c');
  g.strokeStyle = GOLD_DARK;
  g.lineWidth = 2;
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.arc(s * (32 - i), -12 + i * 14, 8, s > 0 ? -1.2 : 1.9, s > 0 ? 1.4 : 4.4);
      g.stroke();
    }
  // 이마의 이끼
  oval(g, -4, -43, 21, 9, '#5f8a3e');
  for (let i = -2; i <= 2; i++)
    line(g, '#76a34e', 4, [i * 8 - 4, -42, i * 9 - 4, -33 + (i % 2) * 4]);
  for (const s of [-1, 1]) {
    disc(g, s * 23, -14, 12, '#fffdf2');
    if (o.hurt) {
      line(g, '#3a2414', 3.4, [s * 23 - 6, -20, s * 23 + 6, -8]);
      line(g, '#3a2414', 3.4, [s * 23 + 6, -20, s * 23 - 6, -8]);
    } else {
      disc(g, s * 23 + o.look * 4, -11, 5.6, '#2a1a10');
      line(g, '#6b4a1c', 5, [s * 12, -24, s * 34, -31]);
    }
  }
  oval(g, 0, 17, 21, 7 + o.gape * 12, '#7a2f2a');
  g.strokeStyle = '#e8b878';
  g.lineWidth = 6;
  g.beginPath();
  g.ellipse(0, 17, 22, 8 + o.gape * 12, 0, 0, TAU);
  g.stroke();
  for (const s of [-1, 1])
    for (const n of [0, 1]) {
      const w = Math.sin(now / 200 + n + s) * 4;
      g.strokeStyle = GOLD_DARK;
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(s * 20, 10 + n * 10);
      g.quadraticCurveTo(s * 48, 2 + n * 18, s * (58 - n * 8), 24 + n * 14 + w);
      g.stroke();
    }
  g.restore();
  if (o.bitten)
    drawMate(
      g,
      x + 40 * (o.k ?? 1),
      y - 6 + Math.sin(now / 60) * 4,
      now,
      0.24,
      { face: -1 },
      o.mate,
    );
}
/** 뒤집힌 배와 헤엄치는 녀석. mate가 null이면 나 혼자 */
export function drawCapsized(g: Ctx, x: number, y: number, now: number, mate?: PetLook | null) {
  const b = Math.sin(now / 300) * 4;
  oval(g, x, y + 10, 66, 24, 'rgba(255,255,255,0.4)');
  g.save();
  g.translate(x, y + b);
  g.rotate(0.12);
  oval(g, 0, 0, 58, 22, '#6f4526');
  oval(g, 0, -5, 52, 15, '#8a5a34');
  line(g, '#5b371c', 4, [-50, -5, 50, -5]);
  g.restore();
  line(g, '#7a5230', 5, [x - 96, y + 52 - b, x - 60, y + 46 - b]);
  oval(g, x - 54, y + 45 - b, 11, 5, '#c79b66', -0.2);
  // 나: 머리에 물풀, 강아지가 옷깃을 물었다
  const mx = x + 26;
  const my = y + 74 - b;
  g.save();
  g.beginPath();
  g.rect(mx - 70, my - 60, 150, 64);
  g.clip();
  g.save();
  g.translate(mx, my + 4);
  g.scale(1.7, 1.7);
  drawFigure(g, HERO, { blink: true });
  g.restore();
  for (const s of [-1, 0, 1]) line(g, '#5f8a3e', 4, [mx + s * 8, my - 40, mx + s * 12, my - 26]);
  if (mate !== null) drawMate(g, mx - 38, my + 10, now, 0.32, { face: 1, moving: true }, mate);
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,0.8)';
  g.lineWidth = 3;
  g.beginPath();
  g.ellipse(mx - 14, my + 3, 54 + b, 11, 0, 0, TAU);
  g.stroke();
}

// ── 나루 ──────────────────────────────────────────

/** 옆으로 누운 잉어. len: 길이 */
export function drawCarp(g: Ctx, x: number, y: number, len: number, flap: number, silver = false) {
  const k = len / 150;
  const [body, edge, belly] = silver
    ? ['#c9d6dd', '#8fa3ae', '#f4f9fb']
    : [GOLD, GOLD_DARK, '#f0d08c'];
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.save();
  g.translate(52, 0);
  g.rotate(Math.sin(flap) * 0.35);
  g.fillStyle = edge;
  g.beginPath();
  g.moveTo(-8, -6);
  g.quadraticCurveTo(12, -4, 30, -26);
  g.quadraticCurveTo(22, 0, 30, 26);
  g.quadraticCurveTo(12, 4, -8, 6);
  g.fill();
  g.restore();
  g.fillStyle = edge;
  g.beginPath();
  g.moveTo(-18, -18);
  g.quadraticCurveTo(4, -40, 26, -14);
  g.fill();
  oval(g, 0, 0, 58, 24, body);
  oval(g, -4, 9, 48, 13, belly);
  g.strokeStyle = edge;
  g.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    g.beginPath();
    g.arc(-18 + (i % 5) * 14 + (i > 4 ? 7 : 0), -9 + (i > 4 ? 10 : 0), 7, -1.2, 1.2);
    g.stroke();
  }
  disc(g, -42, -6, 6, '#fffdf2');
  disc(g, -43, -5, 3, '#2a1a10');
  line(g, edge, 3, [-57, 4, -66, 12]);
  line(g, edge, 3, [-54, 8, -60, 18]);
  g.restore();
}
/** 저녁 나루. come: 사람들이 달려 나온 정도 0~1, wet: 물벼락 0~1 */
export function drawHarbor(g: Ctx, w: number, h: number, come: number, wet: number, now: number) {
  drawWater(g, w, h, now * 0.012, 0, now);
  const glow = g.createLinearGradient(0, 90, 0, h);
  glow.addColorStop(0, 'rgba(255,170,90,0.4)');
  glow.addColorStop(1, 'rgba(60,40,110,0.28)');
  g.fillStyle = glow;
  g.fillRect(-60, -60, w + 120, h + 120);
  g.fillStyle = '#e3c58c';
  g.beginPath();
  g.moveTo(-60, -60);
  g.lineTo(-60, 128);
  for (let x = -60; x <= w + 60; x += 30) g.lineTo(x, 128 + Math.sin(x / 40) * 7);
  g.lineTo(w + 60, -60);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.75)';
  g.lineWidth = 5;
  g.beginPath();
  for (let x = -60; x <= w + 60; x += 12)
    g.lineTo(x, 133 + Math.sin(x / 40) * 7 + Math.sin(now / 500) * 2);
  g.stroke();
  g.save();
  g.translate(w / 2, 226);
  drawPier(g);
  g.restore();
  FOLK.forEach((look, i) => {
    const q = Math.min(1, Math.max(0, come * 1.6 - i * 0.12));
    const side = i % 2 ? 1 : -1;
    const to = w / 2 + side * (48 + Math.floor(i / 2) * 46);
    const x = to + side * (1 - q) * 210;
    const jump = q >= 1 ? Math.max(0, Math.sin(now / 130 + i * 1.7)) * 9 : 0;
    person(g, look, x, 92 + (i % 3) * 9, 1.6, {
      look: -side,
      step: q < 1 ? Math.sin(now / 60 + i) : 0,
      hop: jump,
    });
    if (wet > 0 && i < 2)
      for (let n = 0; n < 6; n++)
        disc(
          g,
          x - 16 + n * 6,
          60 + ((n * 17) % 20) + (1 - wet) * 50,
          4 * wet,
          'rgba(190,232,250,0.95)',
        );
  });
  person(g, NOEUL, w / 2, 214 - (1 - Math.min(1, come * 1.4)) * 110, 1.7, {
    step: come < 0.7 ? Math.sin(now / 60) : 0,
    hop: 0,
  });
}
export function drawNoeulBoat(g: Ctx, x: number, y: number, now: number) {
  oval(g, x, y + 20, 46, 13, 'rgba(255,255,255,0.45)');
  g.save();
  g.translate(x, y + 2);
  g.rotate(Math.sin(now / 130) * 0.14);
  person(g, NOEUL, 0, -14, 1.35, { look: -0.8, hop: Math.max(0, Math.sin(now / 90)) * 5 });
  g.fillStyle = '#7a5230';
  g.beginPath();
  g.moveTo(-42, 0);
  g.lineTo(42, 0);
  g.lineTo(30, 19);
  g.lineTo(-30, 19);
  g.fill();
  g.restore();
}
export function drawDucks(g: Ctx, y: number, away: number) {
  for (let i = 0; i < 3; i++) {
    const q = Math.max(0, away - i * 0.1);
    emojiAt(g, '🦆', 52 + i * 17 - q * 90, y + (i % 2) * 14 - q * 130, 20 + q * 8);
  }
}
