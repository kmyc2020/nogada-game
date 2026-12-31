/** 큰 빙어의 그림(jobs/smelt.md §5): 눈 둑과 사람들, 얼음 밑의 빛, 투명한 몸, 벌린 입 */
import type { Ctx } from '../../gfx/figure';
import type { Point } from '../../world/walk';
import { disc, emojiAt, textAt } from '../duel/draw';
import { drawWarn, type Stamps } from './art';
import { TAU, type Horde, type Mob } from './horde';
import { past, SMELT, type Smelt } from './smelt';

const INK = '#22304f';
const EMBER = ['#fff3bf', '#ffc04d', '#ff7a2f'] as const;
const speck = (i: number, k = 1): number => {
  const v = Math.sin(i * 91.7 + k * 213.3) * 43758.5453;
  return v - Math.floor(v);
};
const oval = (g: Ctx, x: number, y: number, rx: number, ry: number, fill: string, a = 0) => {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), a, 0, TAU);
  g.fill();
};
const glow = (g: Ctx, x: number, y: number, r: number, color: string, k: number) => {
  if (r <= 0 || k <= 0) return;
  const v = g.createRadialGradient(x, y, 0, x, y, r);
  v.addColorStop(0, `rgba(${color},${Math.min(1, k).toFixed(3)})`);
  v.addColorStop(0.45, `rgba(${color},${(Math.min(1, k) * 0.45).toFixed(3)})`);
  v.addColorStop(1, `rgba(${color},0)`);
  g.fillStyle = v;
  g.fillRect(x - r, y - r, r * 2, r * 2);
};

// ── 못 둑과 사람들 ─────────────────────────────────────

const COATS = ['#8a5a7d', '#4f7a8c', '#a0683f', '#5c7a4c', '#7a5c9c', '#b05a4c'] as const;
function villager(g: Ctx, i: number, at: Point, scared: number, joy: boolean, now: number): void {
  const coat = COATS[i % COATS.length]!;
  const small = i % 3 === 2 ? 0.8 : 1;
  g.save();
  g.translate(at.x, at.y - Math.abs(Math.sin(now / 90 + i)) * 9 * Math.max(scared, joy ? 0.8 : 0));
  g.scale(small, small);
  oval(g, 0, 15, 13, 4, 'rgba(70,100,140,0.3)');
  const arm = joy ? -15 + Math.sin(now / 80 + i) * 5 : scared > 0.1 ? -10 : 5;
  for (const s of [-1, 1]) {
    g.strokeStyle = INK;
    g.lineWidth = 7;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(8 * s, 1);
    g.lineTo(14 * s, arm);
    g.stroke();
    g.strokeStyle = coat;
    g.lineWidth = 4;
    g.stroke();
  }
  oval(g, 0, 5, 12.5, 12, INK);
  oval(g, 0, 5, 10.5, 10, coat);
  oval(g, 0, -10, 10.5, 10, INK);
  oval(g, 0, -10, 8.5, 8, '#f7d9bd');
  oval(g, 0, -15.5, 10, 5.5, INK);
  oval(g, 0, -16, 8.5, 4.2, '#efe6da');
  disc(g, -3, -9, 1.4, INK);
  disc(g, 3, -9, 1.4, INK);
  if (scared > 0.1 || joy) oval(g, 0, -5, 2, 2.6, '#7a2f2f');
  g.restore();
}
function house(g: Ctx, x: number, y: number, now: number, i: number, drop: number): void {
  g.fillStyle = INK;
  g.fillRect(x - 33, y - 32, 66, 40);
  g.fillStyle = '#9b7355';
  g.fillRect(x - 30, y - 30, 60, 35);
  g.fillStyle = '#4b3527';
  g.fillRect(x - 7, y - 18, 14, 23);
  for (const s of [-1, 1]) {
    g.fillStyle = `rgba(255,205,110,${(0.75 + Math.sin(now / 300 + i + s) * 0.15).toFixed(2)})`;
    g.fillRect(x + s * 19 - 5, y - 19, 10, 10);
  }
  oval(g, x, y - 38 + drop * 5, 43, 20 - drop * 5, INK);
  oval(g, x, y - 39 + drop * 5, 40, 17.5 - drop * 5, '#ffffff');
  // 큰 놈이 솟으면 지붕의 눈이 떨어진다
  if (drop > 0)
    for (let k = 0; k < 5; k++)
      disc(g, x - 34 + k * 17, y - 28 + (1 - drop) * 42, 5 * drop + 1, '#ffffff');
}
/** 둑의 바깥에서 못을 들여다보는 자리 */
const SEATS = [-2.65, -2.25, -0.9, -0.5, -0.05, 0.42, 2.72, 3.2, 1.05, 2.1] as const;
export function drawBank(g: Ctx, h: Horde, now: number): void {
  const s = h.floe!.smelt!;
  const p = h.floe!.plates[0]!;
  const r = p.r + SMELT.moat;
  g.fillStyle = '#e8f1fa';
  g.beginPath();
  g.rect(-260, -260, 1080, 1040);
  g.arc(p.x, p.y, r, 0, TAU, true);
  g.fill('evenodd');
  g.strokeStyle = '#a9c9e4';
  g.lineWidth = 9;
  g.beginPath();
  g.arc(p.x, p.y, r + 3, 0, TAU);
  g.stroke();
  g.strokeStyle = '#ffffff';
  g.lineWidth = 7;
  g.beginPath();
  g.arc(p.x, p.y, r + 9, 0, TAU);
  g.stroke();
  for (let i = 0; i < 70; i++) {
    const x = -240 + speck(i) * 1040;
    const y = -240 + speck(i, 2) * 1000;
    if (Math.hypot(x - p.x, y - p.y) < r + 26) continue;
    oval(g, x, y, 14 + speck(i, 3) * 20, 5 + speck(i, 4) * 5, i % 3 ? '#ffffff' : '#d3e3f2');
  }
  const scared = Math.max(0, 1 - (h.t - s.fright) / 1100);
  const joy = s.does === 'flop' && scared <= 0.1;
  [
    [118, 20],
    [442, 18],
    [20, 150],
    [544, 160],
  ].forEach(([x, y], i) => house(g, x!, y!, now, i, scared));
  // 화로: 못가의 불
  glow(g, p.x, p.y - r - 34, 60, '255,150,50', 0.5);
  oval(g, p.x, p.y - r - 26, 19, 9, INK);
  oval(g, p.x, p.y - r - 28, 16, 7, '#6d5a57');
  emojiAt(g, '🔥', p.x + Math.sin(now / 90), p.y - r - 38, 25);
  SEATS.forEach((a, i) => {
    const far = r + 27 + scared * 13;
    const at = { x: p.x + Math.cos(a) * far, y: p.y + Math.sin(a) * far };
    villager(g, i, at, scared, joy, now);
  });
}

// ── 얼음 밑 ──────────────────────────────────────────

/** 물속의 그림자와 그 안의 빛 */
function shade(g: Ctx, at: Point, dir: number, now: number, k: number): void {
  g.save();
  g.translate(at.x, at.y);
  glow(g, 0, 0, 104 * k, '255,170,60', 0.85);
  g.rotate(dir);
  const sway = Math.sin(now / 170) * 9;
  g.fillStyle = 'rgba(24,58,104,0.36)';
  g.beginPath();
  g.moveTo(74 * k, 0);
  g.quadraticCurveTo(30 * k, -34 * k, -40 * k, -13 * k + sway * 0.4);
  g.lineTo(-86 * k, -25 * k + sway);
  g.lineTo(-74 * k, sway);
  g.lineTo(-86 * k, 25 * k + sway);
  g.lineTo(-40 * k, 13 * k + sway * 0.4);
  g.quadraticCurveTo(30 * k, 34 * k, 74 * k, 0);
  g.fill();
  coals(g, 8, 0, k, now);
  g.restore();
}
/** 뱃속의 불씨 셋 */
function coals(g: Ctx, x: number, y: number, k: number, now: number): void {
  for (let i = 0; i < 3; i++) {
    const [cx, cy] = [x + (i - 1) * 17 * k, y + Math.sin(now / 240 + i * 2) * 4 * k];
    const r = (9 + Math.sin(now / 130 + i) * 1.4) * k;
    disc(g, cx, cy, r * 1.5, 'rgba(255,140,40,0.35)');
    disc(g, cx, cy, r, EMBER[2]);
    disc(g, cx, cy, r * 0.66, EMBER[1]);
    disc(g, cx, cy, r * 0.32, EMBER[0]);
  }
}
/** 얼음 밑에 있는 동안. 판을 뚫고 비친다 */
export function drawDeep(g: Ctx, h: Horde, now: number): void {
  const s = h.floe!.smelt!;
  const q = past(h, s);
  const p = h.floe!.plates[0]!;
  if (s.does !== 'seek' && s.does !== 'swim' && s.does !== 'glow' && s.does !== 'slip') return;
  g.save();
  g.beginPath();
  g.arc(p.x, p.y, p.r + SMELT.moat, 0, TAU);
  g.clip();
  if (s.does === 'slip') shade(g, s.from, s.dir, now, 0.5 + q * 0.5);
  else if (s.does === 'glow') {
    shade(g, s.spot, s.dir + q * 5, now, 1 - q * 0.35);
    glow(g, s.spot.x, s.spot.y, 60 + q * 60, '255,120,30', 0.4 + q * 0.5);
    // 금이 자리의 끝까지 퍼진다
    g.strokeStyle = `rgba(255,255,255,${(0.5 + q * 0.5).toFixed(2)})`;
    g.lineWidth = 2.6;
    g.lineCap = 'round';
    g.beginPath();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + 0.3;
      const far = SMELT.r * q * (0.8 + speck(i) * 0.3);
      const bend = a + (speck(i, 4) - 0.5) * 0.8;
      g.moveTo(s.spot.x, s.spot.y);
      g.lineTo(s.spot.x + Math.cos(a) * far * 0.5, s.spot.y + Math.sin(a) * far * 0.5);
      g.lineTo(s.spot.x + Math.cos(bend) * far, s.spot.y + Math.sin(bend) * far);
    }
    g.stroke();
  } else shade(g, s.light, s.dir, now, 1);
  g.restore();
}
/** 솟을 자리와, 들이마시는 입 앞 */
export function smeltWarn(g: Ctx, h: Horde): void {
  const s = h.floe!.smelt!;
  if (s.does === 'glow') drawWarn(g, s.spot, 0, SMELT.r, Math.PI, past(h, s));
  else if (s.does === 'rise') drawWarn(g, s.spot, 0, SMELT.near, Math.PI, past(h, s));
  else if (s.does === 'suck') drawWarn(g, s.spot, 0, SMELT.near, Math.PI, 0);
}

// ── 몸 ──────────────────────────────────────────────

/** 옆으로 누운 몸. 원점은 배의 가운데, 머리는 오른쪽 */
function body(g: Ctx, s: Smelt, now: number, o: { bend: number; white: boolean; st: Stamps }) {
  const { bend, white } = o;
  const fat = s.belly ? 1.45 : 1;
  const tail = bend * 26;
  const skin = () => {
    g.beginPath();
    g.moveTo(98, 4 - bend * 8);
    g.quadraticCurveTo(84, -24 * fat, 40, -34 * fat);
    g.quadraticCurveTo(-18, -44 * fat, -70, -11 + tail * 0.5);
    g.quadraticCurveTo(-88, -6 + tail * 0.8, -120, -33 + tail);
    g.quadraticCurveTo(-106, tail, -120, 33 + tail);
    g.quadraticCurveTo(-88, 10 + tail * 0.8, -70, 12 + tail * 0.5);
    g.quadraticCurveTo(-18, 46 * fat, 40, 33 * fat);
    g.quadraticCurveTo(84, 26 * fat, 98, 4 - bend * 8);
    g.closePath();
  };
  // 등지느러미
  g.fillStyle = 'rgba(150,205,235,0.75)';
  g.strokeStyle = INK;
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(-2, -36 * fat);
  g.quadraticCurveTo(-18, -66 * fat, -40, -58 * fat);
  g.lineTo(-34, -27 * fat);
  g.closePath();
  g.fill();
  g.stroke();
  skin();
  g.fillStyle = white ? '#ffffff' : 'rgba(196,232,250,0.74)';
  g.fill();
  g.save();
  g.clip();
  if (!white) {
    glow(g, 4, 2, 78 * fat, '255,165,60', 0.8);
    // 투명해서 가시가 다 보인다
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(52, -8);
    g.quadraticCurveTo(-10, -14, -84, tail * 0.6);
    for (let i = 0; i < 8; i++) {
      const x = 38 - i * 15;
      const y = -11 + (i / 8) * 6 + (tail * i * i) / 130;
      g.moveTo(x, y);
      g.quadraticCurveTo(x - 6, y + 14, x - 12, y + 22 * fat);
      g.moveTo(x, y);
      g.quadraticCurveTo(x - 4, y - 9, x - 9, y - 15);
    }
    g.stroke();
    coals(g, 2, 10, 1, now);
    s.eaten.slice(0, 9).forEach((kind, i) => {
      const [x, y] = [34 - (i % 5) * 19, (i < 5 ? 26 : -20) + Math.sin(now / 150 + i * 2) * 4];
      if (kind === 'stone') return emojiAt(g, '🪨', x, y, 15);
      if (kind === 'boss') return;
      g.save();
      g.translate(x, y);
      g.rotate(now / 500 + i);
      g.scale(0.8, 0.8);
      o.st.draw(g, kind, 0, 0, false);
      g.restore();
    });
  }
  g.restore();
  skin();
  g.strokeStyle = INK;
  g.lineWidth = 3.6;
  g.stroke();
  // 윗등의 빛
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineWidth = 5;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(56, -20 * fat);
  g.quadraticCurveTo(24, -31 * fat, -14, -29 * fat);
  g.stroke();
  // 아가미와 얼굴
  g.strokeStyle = 'rgba(34,48,79,0.65)';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(44, 2, 20, -1.1, 1.1);
  g.stroke();
  disc(g, 73, -8, 11.5, INK);
  disc(g, 73, -8, 9.5, '#ffffff');
  if (s.belly) {
    g.strokeStyle = INK;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(68, -13);
    g.lineTo(78, -3);
    g.moveTo(78, -13);
    g.lineTo(68, -3);
    g.stroke();
  } else disc(g, 73 + Math.sin(now / 70) * 2.5, -8 + Math.cos(now / 55) * 2, 5, INK);
  oval(g, 90, 11 - bend * 6, 7, 5 + Math.abs(bend) * 6, INK);
  oval(g, 90, 11 - bend * 6, 4.5, 3 + Math.abs(bend) * 5, '#c4566a');
  // 가슴지느러미
  g.fillStyle = 'rgba(170,218,242,0.9)';
  g.strokeStyle = INK;
  g.lineWidth = 2.6;
  g.beginPath();
  g.ellipse(22, 22 * fat, 19, 8, 0.7 + Math.sin(now / 60) * 0.5, 0, TAU);
  g.fill();
  g.stroke();
}

/** 물가에서 내민 머리. 원점은 입, 오른쪽이 못 */
function maw(g: Ctx, s: Smelt, now: number, wide: number, white: boolean): void {
  const chew = s.does === 'shut' || s.does === 'full' ? Math.sin(now / 90) * 0.06 : 0;
  const puff = s.does === 'full' ? 1.2 + Math.sin(now / 45) * 0.05 : 1;
  g.scale(puff + chew, puff - chew);
  // 머리
  oval(g, -14, 0, 52, 54, INK);
  oval(g, -14, 0, 48, 50, white ? '#ffffff' : '#c3e6f8');
  glow(g, -26, 0, 58, '255,165,60', 0.55);
  // 눈은 양옆에
  for (const d of [-1, 1]) {
    disc(g, -10, 43 * d, 13.5, INK);
    disc(g, -10, 43 * d, 11, '#ffffff');
    disc(g, -6, 43 * d - d, 6, INK);
    disc(g, -4, 43 * d - d - 2, 2, '#ffffff');
  }
  const r = 7 + wide * 31;
  oval(g, 12, 0, r * 0.92 + 5, r + 5, INK);
  oval(g, 12, 0, r * 0.92 + 1, r + 1, '#e58a9b');
  oval(g, 10, 0, r * 0.76, r * 0.82, '#4c1630');
  if (wide > 0.3) {
    glow(g, 4, 0, r * 0.9, '255,150,50', 0.9);
    g.fillStyle = '#ffffff';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      g.beginPath();
      g.moveTo(12 + Math.cos(a - 0.14) * r * 0.86, Math.sin(a - 0.14) * r * 0.94);
      g.lineTo(12 + Math.cos(a + 0.14) * r * 0.86, Math.sin(a + 0.14) * r * 0.94);
      g.lineTo(12 + Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.68);
      g.fill();
    }
  }
}
/** 입으로 빨려 드는 바람 */
function draft(g: Ctx, s: Smelt, now: number, far: number, k: number): void {
  g.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const q = (now / 620 + speck(i)) % 1;
    const a = s.dir + (speck(i, 2) - 0.5) * 2;
    const d = 46 + (1 - q) ** 1.4 * far;
    g.strokeStyle = `rgba(255,255,255,${(0.8 * k * Math.sin(q * Math.PI)).toFixed(3)})`;
    g.lineWidth = 2 + speck(i, 3) * 2.4;
    g.beginPath();
    g.moveTo(s.spot.x + Math.cos(a) * d, s.spot.y + Math.sin(a) * d);
    g.lineTo(s.spot.x + Math.cos(a) * (d + 20), s.spot.y + Math.sin(a) * (d + 20));
    g.stroke();
  }
}

export function drawSmelt(g: Ctx, h: Horde, m: Mob, now: number, st: Stamps): void {
  const s = h.floe!.smelt!;
  const q = past(h, s);
  const white = h.t - m.hitAt < 80;
  const lying = (at: Point, up: number, bend: number, turnBy = 0) => {
    oval(g, at.x, at.y + 26, 78 * (1 - up / 400), 20 * (1 - up / 400), 'rgba(20,60,110,0.28)');
    g.save();
    g.translate(at.x, at.y - up);
    if (Math.cos(s.dir) < 0) g.scale(-1, 1);
    g.rotate(turnBy);
    // 뒤집히면 배가 위로
    if (s.belly) g.scale(1, -1);
    body(g, s, now, { bend, white, st });
    g.restore();
  };
  if (s.does === 'leap') {
    const at = { x: s.from.x + (s.to.x - s.from.x) * q, y: s.from.y + (s.to.y - s.from.y) * q };
    lying(at, Math.sin(q * Math.PI) * 120, Math.sin(now / 45), -1.1 + q * 1.1);
  } else if (s.does === 'flop') {
    const beat = s.belly ? 260 : 135;
    const wave = Math.sin(h.t / beat);
    lying(m, s.belly ? 0 : Math.max(0, wave) * 15, wave * (s.belly ? 0.35 : 1), wave * 0.1);
    for (let i = 0; i < 3; i++) {
      const a = now / 190 + (i / 3) * TAU;
      textAt(g, '★', m.x + Math.cos(a) * 50, m.y - 62 + Math.sin(a) * 11, 20, '#ffd43b');
    }
  } else if (s.does === 'slip' && q < 0.6 && s.from.x > -500) {
    g.save();
    g.globalAlpha = 1 - q / 0.6;
    g.translate(s.from.x, s.from.y + q * 40);
    g.scale(1 - q * 0.5, 1 - q * 0.8);
    g.translate(-s.from.x, -s.from.y);
    lying(s.from, 0, 0.6);
    g.restore();
  } else if (['rise', 'suck', 'shut', 'full', 'last'].includes(s.does)) {
    const open =
      s.does === 'suck'
        ? 1
        : s.does === 'last'
          ? 1 + q * 0.9
          : s.does === 'rise'
            ? Math.max(0, q * 2 - 1)
            : s.does === 'shut'
              ? Math.max(0, 1 - q * 6)
              : 0;
    if (s.does === 'suck' || s.does === 'last')
      draft(g, s, now, s.does === 'last' ? 380 : 270, s.does === 'last' ? 1 : 0.85);
    g.save();
    g.translate(s.spot.x, s.spot.y);
    g.rotate(s.dir);
    if (s.does === 'rise') g.translate(-46 * (1 - q) ** 2, 0);
    if (s.does === 'last') g.scale(1 + q * 0.55, 1 + q * 0.55);
    maw(g, s, now, open, white);
    g.restore();
  }
  // 빨려 가는 것들
  for (const o of s.morsels) {
    const t = Math.min(1, Math.max(0, (h.t - o.at) / SMELT.fly));
    const e = t * t;
    const x = o.from.x + (s.spot.x - o.from.x) * e;
    const y = o.from.y + (s.spot.y - o.from.y) * e - Math.sin(t * Math.PI) * 30;
    g.save();
    g.translate(x, y);
    g.rotate(t * 12);
    g.scale(1.15 - e * 0.5, 1.15 - e * 0.5);
    if (o.kind === 'stone') emojiAt(g, '🪨', 0, 0, 18);
    else if (o.kind !== 'boss') st.draw(g, o.kind, 0, 0, false);
    g.restore();
  }
}
/** 다섯을 먹으면 뒤집힌다: 남은 수를 늘 보여 준다 */
export function drawFill(g: Ctx, h: Horde, x: number, y: number): void {
  const s = h.floe!.smelt!;
  if (s.part === 1) return;
  for (let i = 0; i < SMELT.full; i++) {
    const on = i < s.eaten.length;
    disc(g, x - (SMELT.full - 1 - i) * 17, y, 7.5, on ? '#fff3bf' : '#8d859c');
    disc(g, x - (SMELT.full - 1 - i) * 17, y, 5.5, on ? '#ff922b' : '#3a3446');
  }
}
/** 마지막에 화면이 둥글게 닫힌다 */
export function drawSwallow(g: Ctx, w: number, hh: number, t: number, word: string): void {
  const r = Math.max(0, 1 - t / 420) * Math.hypot(w, hh) * 0.55;
  g.fillStyle = '#12060e';
  g.beginPath();
  g.rect(0, 0, w, hh);
  g.arc(w / 2, hh / 2, r, 0, TAU, true);
  g.fill('evenodd');
  if (t > 800) textAt(g, word, w / 2, hh * 0.45, 34, '#fff3e0', false);
}
