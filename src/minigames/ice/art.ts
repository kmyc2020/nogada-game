/** 빙판의 그림: 물, 얼음 조각, 나무 주걱을 든 나, 도깨비와 얼음 장사 */
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import {
  CHARGE_TIME,
  JUMP_TIME,
  HEX,
  SWEEP_REACH,
  SWEEP_TIME,
  type Body,
  type Tile,
  type World,
} from './world';

const TAU = Math.PI * 2;
/** 같은 씨에는 늘 같은 0~1 */
export const speck = (i: number, k = 1): number => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const oval = (g: Ctx, x: number, y: number, rx: number, ry: number, fill: string, a = 0) => {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, rx, ry, a, 0, TAU);
  g.fill();
};
const mix = (a: readonly number[], b: readonly number[], k: number) =>
  `rgb(${a.map((v, i) => Math.round(v + (b[i]! - v) * k)).join(',')})`;

// ── 물과 얼음 ──────────────────────────────────────
export function drawWater(g: Ctx, w: number, h: number, now: number): void {
  const deep = g.createLinearGradient(0, 0, 0, h);
  deep.addColorStop(0, '#0d2747');
  deep.addColorStop(1, '#0a1a33');
  g.fillStyle = deep;
  g.fillRect(0, 0, w, h);
  // 물에 비친 오로라
  g.save();
  g.globalCompositeOperation = 'lighter';
  ['#2fbf9a', '#3f7fd6', '#7a5cd0'].forEach((tone, i) => {
    const y = h * (0.14 + i * 0.3) + Math.sin(now / 2300 + i * 2) * 22;
    const band = g.createLinearGradient(0, y - 70, 0, y + 70);
    band.addColorStop(0, `${tone}00`);
    band.addColorStop(0.5, `${tone}40`);
    band.addColorStop(1, `${tone}00`);
    g.fillStyle = band;
    g.fillRect(0, y - 70, w, 140);
  });
  g.restore();
  g.strokeStyle = 'rgba(190,230,255,0.2)';
  g.lineWidth = 1.6;
  g.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    const x = (speck(i) * w + now * 0.006 * (1 + speck(i, 5))) % w;
    const y = speck(i, 2) * h;
    const len = 8 + speck(i, 3) * 16;
    g.globalAlpha = 0.35 + 0.5 * Math.sin(now / 900 + i * 1.3) ** 2;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + len / 2, y - 3, x + len, y);
    g.stroke();
  }
  g.globalAlpha = 1;
}

const CORNERS = Array.from({ length: 6 }, (_, i) => {
  const a = (i / 6) * TAU + Math.PI / 6;
  return [Math.cos(a) * HEX, Math.sin(a) * HEX] as const;
});
function hex(g: Ctx, x: number, y: number, k = 1): void {
  g.beginPath();
  for (const [cx, cy] of CORNERS) g.lineTo(x + cx * k, y + cy * k);
  g.closePath();
}

export function drawIce(g: Ctx, world: World, now: number): void {
  const tiles = [...world.tiles.values()].filter((t) => t.hp > 0);
  const layer = (dy: number, fill: string, grow: number) => {
    g.fillStyle = g.strokeStyle = fill;
    g.lineWidth = grow;
    g.lineJoin = 'round';
    for (const t of tiles) {
      hex(g, t.x, t.y + dy);
      g.fill();
      if (grow) g.stroke();
    }
  };
  // 물속으로 비치는 밑동, 두께, 윗면
  layer(20, 'rgba(98,190,226,0.16)', 12);
  layer(11, '#3f86b4', 1);
  layer(7, '#6fb4d9', 1);
  // 물과 닿은 곳의 흰 테두리
  layer(0, '#ffffff', 3);
  tiles.forEach((t) => {
    const n = Math.round(t.x * 3 + t.y * 7);
    const born = Math.min(1, Math.max(0, now / 1000 - t.at) / 0.35);
    const thin = t.hp < t.max;
    const shade = 0.25 + speck(n) * 0.5 + (t.y / 400) * 0.25;
    g.fillStyle = thin
      ? mix([176, 219, 240], [140, 194, 224], shade)
      : mix([238, 249, 255], [201, 228, 243], shade);
    hex(g, t.x, t.y, 1.012);
    g.fill();
    if (!thin && speck(n, 4) > 0.45) {
      // 눈이 얇게 덮인 데
      oval(
        g,
        t.x + speck(n, 5) * 10 - 5,
        t.y + speck(n, 6) * 10 - 5,
        13,
        8,
        'rgba(255,255,255,0.75)',
      );
    } else if (!thin) {
      g.strokeStyle = 'rgba(255,255,255,0.95)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(t.x - 10, t.y + 5);
      g.lineTo(t.x + 1, t.y - 7);
      g.moveTo(t.x - 3, t.y + 6);
      g.lineTo(t.x + 4, t.y - 1);
      g.stroke();
    }
    if (thin) {
      g.strokeStyle = 'rgba(38,92,140,0.85)';
      g.lineWidth = 1.7;
      g.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU + speck(n, 7) * 3;
        const bend = a + (speck(n, 8 + i) - 0.5) * 1.1;
        g.moveTo(t.x, t.y);
        g.lineTo(t.x + Math.cos(a) * 9, t.y + Math.sin(a) * 9);
        g.lineTo(t.x + Math.cos(bend) * 18, t.y + Math.sin(bend) * 17);
      }
      g.stroke();
      if (born < 1) {
        g.fillStyle = `rgba(255,255,255,${0.85 * (1 - born)})`;
        hex(g, t.x, t.y);
        g.fill();
      }
    }
  });
}

/** 깨져 물이 된 조각: 가라앉는 얼음 */
export function drawBroken(g: Ctx, t: Tile, since: number): void {
  if (since > 0.9) return;
  const k = since / 0.9;
  g.globalAlpha = 1 - k;
  g.fillStyle = '#9fd3ee';
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.5;
    g.save();
    g.translate(t.x + Math.cos(a) * (8 + k * 12), t.y + Math.sin(a) * (8 + k * 9) + k * 8);
    g.rotate(a + k * 1.6);
    g.fillRect(-8 * (1 - k * 0.5), -6 * (1 - k * 0.5), 16 * (1 - k * 0.5), 12 * (1 - k * 0.5));
    g.restore();
  }
  g.globalAlpha = 1;
}

// ── 나 ────────────────────────────────────────────
/** 달래의 커다란 나무 주걱. 원점은 손, +x가 끝 */
export function drawPaddle(g: Ctx, size: number, glow: number): void {
  g.save();
  g.scale(size, size);
  if (glow > 0) {
    g.globalAlpha = glow;
    oval(g, 33, 0, 19, 14, '#ffd86b');
    g.globalAlpha = 1;
  }
  g.lineCap = 'round';
  g.strokeStyle = '#6b431f';
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(-4, 0);
  g.lineTo(22, 0);
  g.stroke();
  g.strokeStyle = '#a8713a';
  g.lineWidth = 4;
  g.stroke();
  oval(g, 33, 0, 15, 11, '#6b431f');
  oval(g, 33, 0, 13, 9, '#c98f4e');
  oval(g, 31, -2, 8, 4, '#e2b277');
  g.restore();
}

export function drawMe(g: Ctx, w: World, now: number): void {
  const b = w.hero;
  const sunk = b.mode === 'sink';
  const v = Math.hypot(b.vx, b.vy);
  const charge = w.charge === null ? 0 : Math.min(1, w.charge / CHARGE_TIME);
  const reel = b.mode === 'slide' || b.mode === 'teeter';
  if (sunk) {
    sinkInto(g, b, () => {
      g.translate(0, -6);
      g.scale(1.3, 1.3);
      drawFigure(g, HERO, { look: 0 });
    });
    return;
  }
  if (w.safe > 0 && Math.floor(now / 90) % 2) g.globalAlpha = 0.55;
  shadow(g, b.x, b.y + 8, 15);
  const [cos, sin] = [Math.cos(b.face), Math.sin(b.face)];
  const swing = w.swing;
  const k = swing ? Math.min(1, swing.t / 0.12) : 0;
  const reach = swing ? b.face + (swing.heavy ? 1.9 : 1.25) * (k * 2 - 1) : 0;
  const hold = swing
    ? reach
    : charge > 0.1
      ? b.face - 1.5 - charge * 0.9 + (charge >= 1 ? Math.sin(now / 22) * 0.08 : 0)
      : b.face - 0.95;
  const big = 1 + charge * 0.35 + (swing?.heavy ? 0.5 : 0);
  const paddle = () => {
    g.save();
    g.translate(b.x + Math.cos(hold) * 9, b.y - 8 + Math.sin(hold) * 7);
    g.rotate(hold);
    drawPaddle(g, big, charge >= 1 ? 0.55 + Math.sin(now / 60) * 0.3 : 0);
    g.restore();
  };
  const behind = Math.sin(hold) < 0;
  if (behind) paddle();
  g.save();
  g.translate(b.x, b.y - 9);
  if (w.dash > 0) {
    // 배를 깔고 미끄러진다
    g.translate(0, 8);
    g.rotate(cos >= 0 ? 1.15 : -1.15);
  } else if (reel) g.rotate(Math.sin(now / 45) * 0.32);
  else g.rotate(Math.max(-0.28, Math.min(0.28, b.vx / 620)));
  g.scale(1.3, 1.3);
  drawFigure(g, HERO, {
    look: cos,
    back: sin < -0.6 && !reel,
    step: v > 40 && w.dash <= 0 ? Math.sin(now / 70) : 0,
  });
  if (reel) arms(g, now, '#2f6f8f');
  g.restore();
  if (!behind) paddle();
  g.globalAlpha = 1;
}

function arms(g: Ctx, now: number, tone: string): void {
  g.strokeStyle = tone;
  g.lineWidth = 4.5;
  g.lineCap = 'round';
  g.beginPath();
  for (const s of [-1, 1]) {
    const a = -0.6 + Math.sin(now / 40 + s) * 0.9;
    g.moveTo(s * 8, -3);
    g.lineTo(s * (8 + Math.cos(a) * 11), -3 + Math.sin(a) * 11);
  }
  g.stroke();
}

/** 휘두른 자국 */
export function drawSlash(g: Ctx, w: World): void {
  const { swing, hero } = w;
  if (!swing || hero.mode === 'sink') return;
  const k = swing.t / 0.24;
  const wide = swing.heavy ? 1.9 : 1.25;
  const r = swing.heavy ? 62 : 46;
  const to = hero.face - wide + wide * 2 * Math.min(1, k * 2);
  const from = hero.face - wide + wide * 2 * Math.max(0, k * 1.8 - 0.7);
  if (to <= from) return;
  g.save();
  g.translate(hero.x, hero.y - 6);
  g.lineCap = 'round';
  g.globalAlpha = 0.85 * (1 - k * 0.6);
  g.strokeStyle = swing.heavy ? '#ffc94d' : '#ffffff';
  g.lineWidth = swing.heavy ? 20 : 11;
  g.beginPath();
  g.arc(0, 0, r, from, to);
  g.stroke();
  g.strokeStyle = swing.heavy ? '#fff4cf' : '#a6dcff';
  g.lineWidth = swing.heavy ? 8 : 3;
  g.beginPath();
  g.arc(0, 0, r + 3, from, to);
  g.stroke();
  g.restore();
}

// ── 적 ────────────────────────────────────────────
/** 뭍에서 튀어 나가 물속으로 가라앉는 모습. 그림의 원점은 발밑 */
function sinkInto(g: Ctx, b: Body, draw: () => void): void {
  g.save();
  g.translate(b.x, b.y);
  if (!b.wet) {
    const k = b.t / 0.2;
    g.translate(0, -Math.sin(k * Math.PI) * 14);
    g.rotate(k * 0.6 * (b.vx >= 0 ? 1 : -1));
    draw();
  } else {
    const k = Math.min(1, (b.t - 0.2) / 0.95);
    g.globalAlpha = 1 - k ** 3;
    g.beginPath();
    g.rect(-60, -90, 120, 90 + 3);
    g.clip();
    g.translate(0, 8 + k * (b.r * 2 + 10) - Math.sin(k * 9) * 4 * (1 - k));
    draw();
  }
  g.restore();
}

type Mood = 'calm' | 'mad' | 'dizzy' | 'scared';
function face(g: Ctx, x: number, y: number, gap: number, size: number, mood: Mood, now: number) {
  for (const s of [-1, 1]) {
    const ex = x + s * gap;
    if (mood === 'dizzy') {
      g.strokeStyle = '#ffffff';
      g.lineWidth = size * 0.42;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(ex - size * 0.6, y - size * 0.6);
      g.lineTo(ex + size * 0.6, y + size * 0.6);
      g.moveTo(ex + size * 0.6, y - size * 0.6);
      g.lineTo(ex - size * 0.6, y + size * 0.6);
      g.stroke();
      continue;
    }
    const wide = mood === 'scared' ? 1.35 : 1;
    oval(g, ex, y, size * wide, size * 1.15 * wide, '#ffffff');
    const jit = mood === 'scared' ? Math.sin(now / 30 + s) * 0.8 : 0;
    oval(g, ex + x * 0.16 + jit, y + size * 0.2, size * 0.5, size * 0.62, '#16203a');
    if (mood === 'mad') {
      g.strokeStyle = '#16203a';
      g.lineWidth = size * 0.55;
      g.beginPath();
      g.moveTo(ex - s * size * 1.2, y - size * 0.7);
      g.lineTo(ex + s * size * 1.1, y - size * 1.7);
      g.stroke();
    }
  }
  g.fillStyle = '#16203a';
  g.beginPath();
  if (mood === 'dizzy' || mood === 'scared')
    g.ellipse(x, y + size * 2.3, size * 0.75, size * 0.95, 0, 0, TAU);
  else if (mood === 'mad') g.rect(x - size, y + size * 1.7, size * 2, size * 0.75);
  else g.arc(x, y + size * 1.4, size * 0.8, 0.2, Math.PI - 0.2);
  g.fill();
}

const moodOf = (b: Body): Mood =>
  b.mode === 'aim' || b.mode === 'rush' || b.mode === 'jump' || b.mode === 'sweep'
    ? 'mad'
    : b.mode === 'teeter' || b.mode === 'sink'
      ? 'scared'
      : b.mode === 'slide' || b.mode === 'rest'
        ? 'dizzy'
        : 'calm';

/** 맞은 만큼 몸에 금이 간다: 더 멀리 밀린다는 뜻 */
function cracks(g: Ctx, b: Body, r: number, tone: string): void {
  if (!b.crack) return;
  g.strokeStyle = tone;
  g.lineWidth = 1.8;
  g.beginPath();
  for (let i = 0; i < Math.min(5, b.crack); i++) {
    const a = speck(b.id, i) * TAU;
    g.moveTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95);
    g.lineTo(Math.cos(a + 0.3) * r * 0.62, Math.sin(a + 0.3) * r * 0.62);
    g.lineTo(Math.cos(a - 0.1) * r * 0.36, Math.sin(a - 0.1) * r * 0.36);
  }
  g.stroke();
}

/** 고드름 도깨비 */
function imp(g: Ctx, b: Body, now: number): void {
  const mood = moodOf(b);
  const hop = b.mode === 'walk' ? Math.abs(Math.sin(now / 95 + b.id)) * 4 : 0;
  g.translate(0, -12 - hop);
  const lean =
    b.mode === 'aim'
      ? -0.35 * Math.sign(Math.cos(b.face) || 1)
      : b.mode === 'rush'
        ? 0.5 * Math.sign(Math.cos(b.face) || 1)
        : b.mode === 'slide'
          ? (now / 90) * Math.sign(b.vx || 1)
          : b.mode === 'teeter'
            ? Math.sin(now / 50) * 0.35
            : 0;
  g.rotate(lean);
  g.strokeStyle = '#33307a';
  g.lineWidth = 5;
  g.lineCap = 'round';
  g.beginPath();
  const wave = b.mode === 'teeter' || b.mode === 'slide' ? Math.sin(now / 38) * 8 : 0;
  g.moveTo(-11, 0);
  g.lineTo(-18, -4 + wave);
  g.moveTo(11, 0);
  g.lineTo(18, -4 - wave);
  g.moveTo(-5, 10);
  g.lineTo(-6, 14);
  g.moveTo(5, 10);
  g.lineTo(6, 14);
  g.stroke();
  oval(g, 0, 0, 14, 13.5, '#33307a');
  oval(
    g,
    0,
    -0.5,
    12.3,
    12,
    b.hitAt > 0 && b.mode === 'slide' && b.t < 0.08 ? '#ffffff' : '#6d68d8',
  );
  oval(g, -4, -6, 5, 3, 'rgba(255,255,255,0.35)', -0.5);
  // 고드름 뿔
  g.fillStyle = '#e3f6ff';
  g.strokeStyle = '#7fb8dc';
  g.lineWidth = 1.2;
  for (const [x, h, tilt] of [
    [-6, 11, -4],
    [0, 16, 0],
    [6, 11, 4],
  ] as const) {
    g.beginPath();
    g.moveTo(x - 3.4, -9);
    g.lineTo(x + tilt, -9 - h);
    g.lineTo(x + 3.4, -9);
    g.closePath();
    g.fill();
    g.stroke();
  }
  cracks(g, b, 12, '#c9c6ff');
  face(g, Math.cos(b.face) * 3, -1, 4.6, 2.9, mood, now);
}

/** 배밀이: 배를 깔고 달려드는 물짐승 */
function belly(g: Ctx, b: Body, now: number): void {
  const mood = moodOf(b);
  const side = Math.cos(b.face) >= 0 ? 1 : -1;
  const wag = b.mode === 'aim' ? Math.sin(now / 28) * 5 : Math.sin(now / 130 + b.id) * 2;
  g.translate(0, -9);
  if (b.mode === 'slide') g.rotate((now / 110) * Math.sign(b.vx || 1));
  else if (b.mode === 'teeter') g.rotate(Math.sin(now / 50) * 0.3);
  else if (b.mode === 'rush' || b.mode === 'aim') g.rotate(Math.sin(b.face) * 0.5 * side);
  g.scale(side, 1);
  // 꼬리
  g.fillStyle = '#1b2747';
  g.beginPath();
  g.moveTo(-14, 0);
  g.lineTo(-28, -9 + wag);
  g.lineTo(-23, 0 + wag * 0.4);
  g.lineTo(-28, 8 + wag);
  g.closePath();
  g.fill();
  oval(g, 0, 0, 20, 12.5, '#1b2747');
  oval(g, 0, -1, 18.5, 11, '#35507f');
  oval(g, 3, 5, 14, 5.5, '#eaf4ff');
  oval(g, 13, -5, 10, 9.5, '#1b2747');
  oval(g, 13, -5.4, 8.7, 8.2, '#35507f');
  oval(g, 2, 6, 9, 3.4, '#1b2747', 0.5 + wag * 0.05);
  cracks(g, b, 12, '#a9c6f2');
  face(g, 15, -7, 3.6, 2.6, mood, now);
  oval(g, 21, -3, 2.6, 1.9, '#ff9d5c');
}

/** 쿵이: 뛰어올라 얼음을 깨는 바위 도깨비 */
function stomper(g: Ctx, b: Body, now: number): void {
  const mood = moodOf(b);
  const squash =
    b.mode === 'rest' ? Math.max(0, 0.3 - b.t) : b.mode === 'jump' && b.t < 0.12 ? 0.25 : 0;
  g.translate(0, -17 - b.z);
  g.scale(1 + squash, 1 - squash);
  if (b.mode === 'slide' || b.mode === 'teeter') g.rotate(Math.sin(now / 60) * 0.22);
  g.fillStyle = '#1f4a57';
  g.beginPath();
  g.roundRect(-13, 12, 10, 9, 4);
  g.roundRect(3, 12, 10, 9, 4);
  g.fill();
  g.beginPath();
  g.roundRect(-23, -20, 46, 38, 15);
  g.fill();
  g.fillStyle = '#3f8b99';
  g.beginPath();
  g.roundRect(-20.5, -18, 41, 33, 13);
  g.fill();
  oval(g, -9, -10, 8, 4, 'rgba(255,255,255,0.25)', -0.4);
  // 머리에 얹힌 눈
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(-21, -12);
  g.bezierCurveTo(-20, -28, 20, -28, 21, -12);
  g.quadraticCurveTo(14, -7, 9, -13);
  g.quadraticCurveTo(2, -6, -5, -13);
  g.quadraticCurveTo(-14, -6, -21, -12);
  g.fill();
  cracks(g, b, 19, '#0f2f38');
  face(g, Math.cos(b.face) * 4, -2, 7, 3.9, mood, now);
}

/** 얼음 장사: 붉은 샅바를 맨 집채만 한 눈사람 */
function giant(g: Ctx, b: Body, now: number): void {
  const mood = moodOf(b);
  const breath = Math.sin(now / 300) * 1.2;
  g.translate(0, -28 - b.z);
  const dir = Math.sign(Math.cos(b.face) || 1);
  if (b.mode === 'aim') g.rotate(-0.16 * dir + Math.sin(now / 26) * 0.03);
  else if (b.mode === 'rush') g.rotate(0.34 * dir);
  else if (b.mode === 'teeter') g.rotate(Math.sin(now / 70) * 0.26);
  else if (b.mode === 'slide') g.rotate(Math.sin(now / 60) * 0.12);
  const line = '#4c7fae';
  const snow = b.lives === 1 ? '#ffd9d2' : '#f4fbff';
  const ball = (x: number, y: number, r: number, ry = r) => {
    oval(g, x, y, r + 2, ry + 2, line);
    oval(g, x, y, r, ry, snow);
    oval(g, x + r * 0.2, y + ry * 0.45, r * 0.72, ry * 0.45, 'rgba(120,170,215,0.35)');
  };
  ball(-15, 27, 11, 9);
  ball(15, 27, 11, 9);
  const flap = b.mode === 'teeter' ? Math.sin(now / 45) * 18 : 0;
  const wide = b.mode === 'aim' || b.mode === 'sweep' ? -14 : b.mode === 'rush' ? 8 : 4;
  ball(-34, 0 + wide + flap, 11.5);
  ball(34, 0 + wide - flap, 11.5);
  ball(0, 6, 31 + breath * 0.5, 26 + breath);
  // 샅바
  g.fillStyle = '#c8352f';
  g.beginPath();
  g.moveTo(-31, 12);
  g.quadraticCurveTo(0, 25, 31, 12);
  g.lineTo(30, 20);
  g.quadraticCurveTo(0, 34, -30, 20);
  g.fill();
  g.beginPath();
  g.roundRect(-6, 18, 12, 15, 4);
  g.fill();
  ball(0, -22, 19, 17);
  // 고드름 상투와 이마 띠
  g.fillStyle = '#c8352f';
  g.fillRect(-18, -31, 36, 4.5);
  g.fillStyle = '#d7f1ff';
  g.strokeStyle = line;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(-6, -36);
  g.lineTo(0, -56);
  g.lineTo(6, -36);
  g.closePath();
  g.fill();
  g.stroke();
  cracks(g, b, 26, 'rgba(60,110,165,0.9)');
  face(g, Math.cos(b.face) * 5, -20, 7, 3.8, mood, now);
}

function block(g: Ctx, b: Body): void {
  g.translate(0, -8);
  g.fillStyle = '#3f86b4';
  g.beginPath();
  g.roundRect(-18, -8, 36, 26, 6);
  g.fill();
  g.fillStyle = '#7cc6ea';
  g.beginPath();
  g.roundRect(-18, -18, 36, 28, 6);
  g.fill();
  g.fillStyle = '#bfe8fb';
  g.beginPath();
  g.roundRect(-14, -14.5, 28, 20, 4);
  g.fill();
  g.strokeStyle = '#ffffff';
  g.lineWidth = 3;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-8, 0);
  g.lineTo(1, -10);
  g.moveTo(-1, 1);
  g.lineTo(4, -5);
  g.stroke();
  void b;
}

const DRAW = { imp, belly, stomper, giant, block } as const;

export function drawBody(g: Ctx, b: Body, now: number): void {
  if (b.kind === 'hero') return;
  const paint = () => DRAW[b.kind as keyof typeof DRAW](g, b, now);
  if (b.mode === 'sink') {
    sinkInto(g, b, paint);
    return;
  }
  const lift = 1 - Math.min(0.6, b.z / 130);
  shadow(g, b.x, b.y + 5, (b.r + 4) * lift);
  g.save();
  g.translate(b.x, b.y + 5);
  if (b.mode === 'climb') {
    const k = Math.min(1, b.t / 0.6);
    g.beginPath();
    g.rect(-70, -130, 140, 136);
    g.clip();
    g.translate(0, (1 - k) * 60);
  }
  paint();
  g.restore();
}

/** 곧 무엇이 올지 바닥에 미리 보인다 */
export function drawOmen(g: Ctx, b: Body, now: number): void {
  if (b.mode === 'aim') {
    const len = b.kind === 'imp' ? 112 : b.kind === 'giant' ? 190 : 210;
    const half = b.r * 0.9;
    const k = Math.min(1, b.t / 0.8);
    g.save();
    g.translate(b.x, b.y);
    g.rotate(b.face);
    const fade = g.createLinearGradient(0, 0, len, 0);
    fade.addColorStop(0, `rgba(232,62,52,${0.2 + k * 0.32})`);
    fade.addColorStop(1, 'rgba(232,62,52,0)');
    g.fillStyle = fade;
    g.fillRect(0, -half, len, half * 2);
    g.fillStyle = `rgba(255,255,255,${0.35 + k * 0.4})`;
    for (let i = 0; i < 4; i++) {
      const x = ((now / 5 + (i * len) / 4) % (len - 20)) + 10;
      g.beginPath();
      g.moveTo(x, -7);
      g.lineTo(x + 9, 0);
      g.lineTo(x, 7);
      g.fill();
    }
    g.restore();
  }
  if (b.mode === 'sweep') {
    const k = Math.min(1, b.t / SWEEP_TIME);
    oval(g, b.x, b.y, SWEEP_REACH, SWEEP_REACH * 0.86, `rgba(232,62,52,${0.12 + k * 0.2})`);
    g.strokeStyle = '#e83e34';
    g.lineWidth = 3;
    g.beginPath();
    g.ellipse(b.x, b.y, SWEEP_REACH * k, SWEEP_REACH * 0.86 * k, 0, 0, TAU);
    g.stroke();
  }
  if (b.mode === 'jump' && b.mark) {
    const r = b.kind === 'giant' ? 100 : 70;
    const k = Math.min(1, b.t / JUMP_TIME);
    oval(g, b.mark.x, b.mark.y, r, r * 0.86, `rgba(232,62,52,${0.1 + k * 0.16})`);
    g.strokeStyle = '#e83e34';
    g.lineWidth = 3;
    g.beginPath();
    g.ellipse(b.mark.x, b.mark.y, r * k, r * 0.86 * k, 0, 0, TAU);
    g.stroke();
    g.setLineDash([7, 6]);
    g.beginPath();
    g.ellipse(b.mark.x, b.mark.y, r, r * 0.86, 0, 0, TAU);
    g.stroke();
    g.setLineDash([]);
  }
}
