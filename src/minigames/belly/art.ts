/** 큰 빙어의 뱃속 그림(jobs/belly.md §4). 방은 통째로 돌리고, 안의 것은 늘 아래로 선다 */
import { drawFigure, HERO, type Ctx } from '../../gfx/figure';
import { disc, textAt } from '../duel/draw';
import type { Stamps } from '../horde/art';
import { BELLY, gillDoes, R, ROOMS, TAU, type Belly, type Body } from './belly';

const INK = '#22304f';
const oval = (g: Ctx, x: number, y: number, rx: number, ry: number, color: string, turn = 0) => {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), turn, 0, TAU);
  g.fill();
};
function glow(g: Ctx, x: number, y: number, r: number, rgb: string, k: number): void {
  if (k <= 0 || r <= 0) return;
  const f = g.createRadialGradient(x, y, 0, x, y, r);
  f.addColorStop(0, `rgba(${rgb},${k.toFixed(3)})`);
  f.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = f;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
}
const speck = (i: number, k = 1) => (Math.sin(i * 12.9898 * k + k * 78.233) * 43758.5453) % 1;
const part = (i: number, k = 1) => Math.abs(speck(i, k));

/** 투명한 몸 너머로 보이는 못 밑 */
export function drawLake(g: Ctx, w: number, h: number, now: number, light: number): void {
  const f = g.createLinearGradient(0, 0, 0, h);
  f.addColorStop(0, '#1b4668');
  f.addColorStop(1, '#0a1a30');
  g.fillStyle = f;
  g.fillRect(-20, -20, w + 40, h + 40);
  for (let i = 0; i < 34; i++) {
    const y = h - ((now * (0.012 + part(i, 2) * 0.02) + part(i) * h * 3) % (h + 20));
    g.globalAlpha = 0.12 + part(i, 3) * 0.3;
    disc(g, part(i, 4) * w, y, 1.2 + part(i, 5) * 3, '#bfe6fb');
  }
  g.globalAlpha = 1;
  glow(g, w / 2, h * 0.42, w * 0.75, '255,150,60', light * 0.32);
}

export interface RoomLook {
  now: number;
  /** 0~1: 불씨가 살아 밝아진 만큼 */
  light: number;
  /** 벽을 친 자리와 때 */
  dent: { at: number; since: number };
  /** 노려보는 벽: 어디가 바닥이 되나 */
  aim: { at: number; k: number; ready: boolean } | null;
  /** 웃느라 떠는 정도 */
  giggle: number;
}
const edge = (a: number, v: RoomLook, r: number) => {
  let off = Math.sin(a * 7 + v.now / 620) * 2.2 + Math.sin(a * 11 - v.now / 410) * 1.3;
  off += Math.sin(a * 16 + v.now / 34) * 4 * v.giggle;
  const age = v.now - v.dent.since;
  if (age < 520) {
    const d = Math.atan2(Math.sin(a - v.dent.at), Math.cos(a - v.dent.at));
    off += Math.exp(-d * d * 7) * 26 * Math.sin((1 - age / 520) * Math.PI) * (1 - age / 520);
  }
  return r + off;
};
function ring(g: Ctx, v: RoomLook, r: number): void {
  g.beginPath();
  for (let i = 0; i <= 90; i++) {
    const a = (i / 90) * TAU;
    const d = edge(a, v, r);
    g.lineTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  g.closePath();
}
/** 부채꼴 띠 */
const band = (g: Ctx, at: number, half: number, r: number, wide: number, color: string) => {
  g.strokeStyle = color;
  g.lineWidth = wide;
  g.lineCap = 'round';
  g.beginPath();
  g.arc(0, 0, r, at - half, at + half);
  g.stroke();
};

/** 방. 원점은 방 한가운데이고 이미 돌려져 있다 */
export function drawRoom(g: Ctx, s: Belly, v: RoomLook): void {
  const plan = ROOMS[s.room];
  // 말랑한 벽
  ring(g, v, R + 24);
  g.fillStyle = 'rgba(196,232,250,0.5)';
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 3.5;
  g.stroke();
  ring(g, v, R + 14);
  g.fillStyle = '#d98a9e';
  g.fill();
  ring(g, v, R + 1);
  const f = g.createRadialGradient(0, 0, 10, 0, 0, R + 4);
  const warm = v.light;
  f.addColorStop(0, warm > 0.6 ? '#b0676a' : warm > 0.3 ? '#7c4a62' : '#4c3557');
  f.addColorStop(1, warm > 0.6 ? '#7c3b4d' : warm > 0.3 ? '#54304d' : '#33233f');
  g.fillStyle = f;
  g.fill();
  g.save();
  g.clip();
  // 주름
  g.strokeStyle = 'rgba(255,190,205,0.13)';
  g.lineWidth = 5;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + 0.13;
    g.beginPath();
    g.moveTo(Math.cos(a) * R, Math.sin(a) * R);
    g.quadraticCurveTo(
      Math.cos(a + 0.1) * 118,
      Math.sin(a + 0.1) * 118,
      Math.cos(a - 0.05) * 92,
      Math.sin(a - 0.05) * 92,
    );
    g.stroke();
  }
  const fire = s.litAt !== null ? 1 : s.puffs / plan.puffs;
  const flare = Math.max(0, 1 - (s.t - s.puffAt) / 700);
  const at = { x: Math.cos(plan.ember) * R, y: Math.sin(plan.ember) * R };
  glow(g, at.x, at.y, 90 + fire * 120 + flare * 90, '255,160,60', 0.3 + fire * 0.35 + flare * 0.3);
  g.restore();
  if (v.aim) {
    const { at: a, k, ready } = v.aim;
    const wave = ready ? 0.75 + Math.sin(v.now / 60) * 0.25 : 0.35 + k * 0.4;
    band(g, a, 0.52, R + 12, 15, `rgba(255,224,102,${wave.toFixed(3)})`);
  }
  pouch(g, s, v.now, fire, flare);
  plan.gills.forEach((q, i) => gill(g, q.at, gillDoes(s, i), v.now));
  for (const l of plan.ribs) {
    for (const [wide, color] of [
      [15, INK],
      [10, '#f3f6ea'],
    ] as const) {
      g.strokeStyle = color;
      g.lineWidth = wide;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(l.a.x, l.a.y);
      g.lineTo(l.b.x, l.b.y);
      g.stroke();
    }
  }
}
/** 바람주머니와 그 위의 불씨 */
function pouch(g: Ctx, s: Belly, now: number, fire: number, flare: number): void {
  const plan = ROOMS[s.room];
  g.save();
  g.rotate(plan.ember - Math.PI / 2);
  g.translate(0, R);
  const load = Math.min(1, s.weight / plan.need);
  const fat = s.flat ? 5 : 15 * (1 - load * 0.6) + Math.sin(now / 420) * 0.8;
  oval(g, 0, 6, 80, 9 + fat, INK);
  oval(g, 0, 6, 77, 6 + fat, '#f0a24f');
  g.strokeStyle = 'rgba(120,60,20,0.55)';
  g.lineWidth = 2.5;
  for (const x of [-52, -28, 28, 52]) {
    g.beginPath();
    g.moveTo(x, 6 - fat * 0.7);
    g.quadraticCurveTo(x * 1.06, 6, x, 6 + fat * 0.7);
    g.stroke();
  }
  // 불씨 셋
  for (const [i, x] of [-13, 0, 13].entries()) {
    const y = 4 - (i === 1 ? 5 : 0);
    oval(g, x, y, 10, 8, '#2b2233');
    const hot = 0.25 + fire * 0.75 + flare * 0.4;
    g.globalAlpha = Math.min(1, hot * (0.8 + Math.sin(now / 130 + i * 2) * 0.2));
    oval(g, x, y, 7.5, 5.5, fire > 0.9 ? '#ffc04d' : '#ff7a2f');
    g.globalAlpha = 1;
  }
  const tall = fire * 26 + flare * 46;
  if (tall > 2)
    for (const [k, color] of [
      [1, '#ff7a2f'],
      [0.68, '#ffc04d'],
      [0.36, '#fff3bf'],
    ] as const) {
      const sway = Math.sin(now / 90) * 5 * k;
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(-20 * k, 0);
      g.quadraticCurveTo(-17 * k, -tall * k * 0.7, sway, -tall * k * 1.5);
      g.quadraticCurveTo(17 * k, -tall * k * 0.7, 20 * k, 0);
      g.fill();
    }
  g.restore();
}
function gill(g: Ctx, at: number, does: string, now: number): void {
  const half = BELLY.gill * R;
  g.save();
  g.rotate(at - Math.PI / 2);
  g.translate(0, R + 7);
  if (does === 'shiver') g.translate(Math.sin(now / 18) * 3, 0);
  const wide = does === 'open' ? 15 : does === 'shiver' ? 4 : 1.5;
  oval(g, 0, 0, half + 9, wide + 8, INK);
  oval(g, 0, 0, half + 6, wide + 5, does === 'shut' ? '#a8425c' : '#ff8787');
  oval(g, 0, 0, half, wide, does === 'open' ? '#8fd3f7' : INK);
  if (does === 'open') {
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = 3;
    g.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const q = (now / 320 + i / 7) % 1;
      const x = (i - 3) * 9;
      g.beginPath();
      g.moveTo(x * (1.5 - q * 0.6), -60 + q * 62);
      g.lineTo(x * (1.4 - q * 0.6), -46 + q * 62);
      g.stroke();
    }
  }
  g.restore();
}

/** 흰 담비. 원점은 발밑, 오른쪽을 본다 */
export function drawKit(g: Ctx, now: number, o: { moving: boolean; face: number; k?: number }) {
  g.save();
  g.scale(o.face * (o.k ?? 1), o.k ?? 1);
  const hop = o.moving ? Math.abs(Math.sin(now / 75)) * 6 : 0;
  const bend = o.moving ? Math.sin(now / 75) * 5 : 0;
  g.translate(0, -hop);
  // 꼬리 끝만 까맣다
  for (const [wide, color] of [
    [9, INK],
    [5.5, '#ffffff'],
  ] as const) {
    g.strokeStyle = color;
    g.lineWidth = wide;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-14, -8);
    g.quadraticCurveTo(-25, -10, -29, -20 + Math.sin(now / 200) * 3);
    g.stroke();
  }
  disc(g, -29, -20 + Math.sin(now / 200) * 3, 4.6, INK);
  g.strokeStyle = INK;
  g.lineWidth = 4;
  for (const x of [-12, -7, 8, 12]) {
    g.beginPath();
    g.moveTo(x, -6);
    g.lineTo(x + bend * (x < 0 ? -0.5 : 0.5), 0);
    g.stroke();
  }
  oval(g, -1, -9 - Math.abs(bend) * 0.6, 18, 8.5, INK);
  oval(g, -1, -9 - Math.abs(bend) * 0.6, 15.8, 6.3, '#ffffff');
  for (const x of [9, 17]) disc(g, x, -26, 4.4, INK);
  for (const x of [9, 17]) disc(g, x, -26, 2.4, '#ffc9d6');
  oval(g, 14, -19, 10.5, 9, INK);
  oval(g, 14, -19, 8.4, 7, '#ffffff');
  const shut = now % 2600 < 110;
  if (shut) oval(g, 16, -20, 2.4, 0.8, INK);
  else disc(g, 16, -20, 2.3, INK);
  if (!shut) disc(g, 16.8, -20.8, 0.8, '#ffffff');
  disc(g, 22.5, -18, 1.9, '#ff8787');
  g.restore();
}
export function drawIce(g: Ctx, r: number): void {
  const at = [0, 1, 2, 3, 4, 5].map((i) => {
    const a = (i / 6) * TAU + 0.3;
    const d = r * (i % 2 ? 1.06 : 0.94);
    return [Math.cos(a) * d, Math.sin(a) * d] as const;
  });
  g.beginPath();
  for (const [x, y] of at) g.lineTo(x, y);
  g.closePath();
  g.fillStyle = '#a9ddf7';
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 3;
  g.lineJoin = 'round';
  g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.95)';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(-r * 0.45, -r * 0.1);
  g.lineTo(-r * 0.1, -r * 0.5);
  g.moveTo(-r * 0.2, r * 0.2);
  g.lineTo(r * 0.25, -r * 0.35);
  g.stroke();
}
/** 졸개나 얼음덩이. 원점은 몸 한가운데 */
export function drawBody(g: Ctx, st: Stamps, o: Body, now: number, dizzy: boolean): void {
  if (o.kind === 'ice') {
    g.rotate(o.spin);
    return drawIce(g, o.r);
  }
  if (o.grip) {
    // 배를 벽에 붙이고 꼭 매달렸다
    g.translate(0, 2);
    g.scale(0.86, 0.86);
    st.draw(
      g,
      'wrig',
      o.face < 0 ? Math.PI : 0,
      (Math.floor(now / 150 + o.id) % 2) as 0 | 1,
      false,
    );
    return;
  }
  g.save();
  g.rotate(o.spin);
  g.scale(0.86, 0.86);
  st.draw(g, 'wrig', o.id % 2 ? 0 : Math.PI, (Math.floor(now / 90 + o.id) % 2) as 0 | 1, false);
  g.restore();
  if (dizzy && o.id % 3 === 0)
    textAt(
      g,
      '★',
      Math.cos(now / 160 + o.id) * 9,
      -17 + Math.sin(now / 160 + o.id) * 3,
      10,
      '#ffd43b',
    );
}
/** 나. 원점은 발밑 */
export function drawHero(
  g: Ctx,
  now: number,
  o: { face: number; moving: boolean; swat: number; squat: number },
): void {
  g.save();
  g.translate(0, -15 * (1 - o.squat * 0.25));
  g.scale(1 + o.squat * 0.12, 1 - o.squat * 0.25);
  drawFigure(g, HERO, {
    look: o.face * 0.8,
    step: o.moving ? Math.sin(now / 70) : 0,
    blink: now % 3100 < 120,
  });
  g.restore();
  if (o.swat < 1) {
    // 막대기가 크게 한 바퀴
    g.strokeStyle = `rgba(255,255,255,${((1 - o.swat) * 0.9).toFixed(3)})`;
    g.lineWidth = 9 * (1 - o.swat) + 2;
    g.lineCap = 'round';
    const a = -Math.PI * 0.95 + o.swat * 2.4;
    g.beginPath();
    g.arc(0, -16, 46, o.face > 0 ? a : Math.PI - a - 1.5, o.face > 0 ? a + 1.5 : Math.PI - a);
    g.stroke();
  }
}
/** 방이 어느 쪽으로 도는지: 벽 밖의 굽은 화살표. 화면 자리 그대로 */
export function drawSpinArrow(g: Ctx, way: 'left' | 'right' | 'flip', k: number, now: number) {
  const r = R - 34;
  const dir = way === 'right' ? 1 : -1;
  const long = way === 'flip' ? 2.6 : 1.25;
  const start = -Math.PI / 2 - (dir * long) / 2 + Math.sin(now / 160) * 0.06 * dir;
  g.globalAlpha = 0.35 + k * 0.6;
  for (const [wide, color] of [
    [15, INK],
    [9, '#ffe066'],
  ] as const) {
    g.strokeStyle = g.fillStyle = color;
    g.lineWidth = wide;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(0, 0, r, Math.min(start, start + dir * long), Math.max(start, start + dir * long));
    g.stroke();
    const end = start + dir * long;
    const grow = wide > 10 ? 4 : 0;
    g.save();
    g.translate(Math.cos(end) * r, Math.sin(end) * r);
    g.rotate(end + (dir > 0 ? Math.PI / 2 : -Math.PI / 2));
    g.beginPath();
    g.moveTo(-6 - grow, -15 - grow);
    g.lineTo(21 + grow * 1.6, 0);
    g.lineTo(-6 - grow, 15 + grow);
    g.closePath();
    g.fill();
    g.restore();
  }
  g.globalAlpha = 1;
}

// ── 재채기 뒤 ──────────────────────────────────────

/** 얼음 못과 하늘. up: 구경하는 높이 0(땅)~1(구름 위) */
export function drawAbove(g: Ctx, w: number, h: number, up: number, now: number): number {
  const f = g.createLinearGradient(0, 0, 0, h);
  f.addColorStop(0, '#4a9fdc');
  f.addColorStop(1, '#d6f0ff');
  g.fillStyle = f;
  g.fillRect(-20, -20, w + 40, h + 40);
  disc(g, w * 0.82, 70 + up * 40, 32, '#fff3bf');
  for (let i = 0; i < 7; i++) {
    const y = ((part(i) * 1.6 - 0.8 + up * 1.7) % 1.7) * h;
    const x = part(i, 2) * w + Math.sin(now / 3000 + i) * 12;
    for (const [dx, r] of [
      [-26, 17],
      [0, 25],
      [27, 16],
    ] as const)
      disc(g, x + dx, y, r, 'rgba(255,255,255,0.9)');
  }
  const ground = h * 0.66 + up * h * 1.2;
  if (ground < h + 90) {
    g.fillStyle = '#a7bfd8';
    for (let i = 0; i < 6; i++) {
      const x = (i / 5) * w;
      g.beginPath();
      g.moveTo(x - 120, ground + 4);
      g.lineTo(x, ground - 60 - part(i, 7) * 70);
      g.lineTo(x + 120, ground + 4);
      g.fill();
    }
    g.fillStyle = '#f6fbff';
    g.fillRect(-20, ground, w + 40, h * 2);
  }
  return ground;
}
/** 못의 구멍에서 내민 빙어. 원점은 구멍 */
export function drawPeek(g: Ctx, now: number, k: number, o: { sneeze: boolean; sulk: boolean }) {
  oval(g, 0, 0, 74, 21, '#8fc3e4');
  oval(g, 0, 2, 68, 17, '#1f5f8f');
  if (k <= 0) return;
  g.save();
  g.beginPath();
  g.rect(-120, -260, 240, 264);
  g.clip();
  g.translate(Math.sin(now / 300) * 2, 78 * (1 - k));
  oval(g, 0, -14, 46, 66, INK);
  oval(g, 0, -14, 42, 62, '#c3e6f8');
  glow(g, 0, 14, 60, '255,165,60', 0.75);
  for (const d of [-1, 1]) {
    disc(g, 25 * d, -40, 13, INK);
    disc(g, 25 * d, -40, 10.5, '#ffffff');
    if (o.sneeze) oval(g, 25 * d, -40, 8, 2, INK);
    else disc(g, 25 * d + 2, -42, 5, INK);
    if (o.sulk) {
      g.strokeStyle = INK;
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(13 * d, -51);
      g.lineTo(35 * d, -58);
      g.stroke();
    }
  }
  if (o.sneeze) {
    oval(g, 0, -18, 25, 28, INK);
    oval(g, 0, -18, 20, 23, '#e58a9b');
  } else oval(g, 0, -20, 11, 4, INK);
  g.restore();
}
