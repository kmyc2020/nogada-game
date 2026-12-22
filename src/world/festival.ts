/** 큰장이 열린 밤(엔딩, M6-06): 등불·불꽃놀이·춤추는 마을 사람들. 그림만 그리고 게임 상태는 모른다 */
import type { Look } from '../data/schema';
import { drawFigure, HERO, shadow } from '../gfx/figure';
import { drawPet } from '../gfx/pet';
import { drawGrand } from './works';

type Ctx = CanvasRenderingContext2D;

export interface Cast {
  people: readonly Look[];
  pets: readonly string[];
}

/** 이 크기로 짜고 화면에 맞춰 늘인다 */
const W = 360;
const H = 420;
const GROUND = 292;
const COLORS = ['#ffd45e', '#ff8f6b', '#8fe3c7', '#9cc4ff', '#ff9fd0'];

/** 0~1 사이의 고정된 흩뿌림(시각이 같으면 같은 그림) */
const spread = (n: number) => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

export function drawFestival(g: Ctx, width: number, height: number, now: number, cast: Cast): void {
  const k = Math.min(width / W, height / H, 2.2);
  const sky = g.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#1b2147');
  sky.addColorStop(0.7, '#4a3f6e');
  sky.addColorStop(1, '#7a5a6a');
  g.fillStyle = sky;
  g.fillRect(0, 0, width, height);
  g.save();
  // 바닥을 화면 아래에 맞춘다
  g.translate(width / 2, height);
  g.scale(k, k);
  g.translate(-W / 2, -H);
  const left = W / 2 - width / 2 / k;
  const right = W / 2 + width / 2 / k;
  const top = H - height / k;

  g.fillStyle = '#fff';
  for (let i = 0; i < 60; i++) {
    g.globalAlpha = 0.35 + 0.35 * Math.sin(now / 700 + i);
    g.fillRect(
      left + spread(i) * (right - left),
      top + spread(i + 99) * (GROUND - 60 - top),
      1.6,
      1.6,
    );
  }
  g.globalAlpha = 1;
  g.fillStyle = '#fbeec0';
  g.beginPath();
  g.arc(right - 46, top + 52, 19, 0, 7);
  g.fill();

  for (let i = 0; i < 4; i++) firework(g, now, i, left, right, top);

  // 뒷산과 마당
  g.fillStyle = '#2d3559';
  g.beginPath();
  g.moveTo(left, GROUND);
  for (let x = left; x <= right + 30; x += 30)
    g.lineTo(x, GROUND - 46 - Math.sin(x / 61) * 16 - Math.sin(x / 23) * 6);
  g.lineTo(right + 30, GROUND);
  g.fill();
  g.fillStyle = '#c9a36b';
  g.fillRect(left, GROUND - 8, right - left, H - GROUND + 8);
  g.fillStyle = 'rgba(255,220,140,0.28)';
  g.beginPath();
  g.ellipse(W / 2, GROUND + 52, 210, 62, 0, 0, 7);
  g.fill();

  drawGrand(g, { x: 50, y: 138, w: 260, h: 158 }, 'done', now);
  lanterns(g, left, right, now);

  // 뒷줄과 앞줄의 사람들
  const rows = [
    { y: GROUND + 24, from: 0, size: 1.15 },
    { y: GROUND + 62, from: 1, size: 1.35 },
  ];
  for (const row of rows) {
    const people = cast.people.filter((_, i) => i % 2 === row.from);
    people.forEach((look, i) => {
      const x = W / 2 + (i - (people.length - 1) / 2) * (300 / Math.max(6, people.length));
      if (row.from === 1 && Math.abs(x - W / 2) < 26) return;
      dancer(g, look, x, row.y, row.size, now, i * 1.7 + row.from);
    });
  }
  cast.pets.slice(0, 6).forEach((emoji, i) => {
    const side = i % 2 === 0 ? -1 : 1;
    const x = W / 2 + side * (44 + Math.floor(i / 2) * 42);
    drawPet(g, emoji, x, GROUND + 100, now, {
      size: 26,
      face: -side,
      lift: Math.abs(Math.sin(now / 260 + i)) * 8,
    });
  });
  dancer(g, HERO, W / 2, GROUND + 88, 1.9, now, 0);
  g.restore();
}

function dancer(
  g: Ctx,
  look: Look,
  x: number,
  y: number,
  size: number,
  now: number,
  phase: number,
) {
  const beat = now / 300 + phase;
  const hop = Math.abs(Math.sin(beat)) * 7;
  shadow(g, x, y + 14 * size, 11 * size);
  g.save();
  g.translate(x, y - hop);
  g.scale(size, size);
  g.rotate(Math.sin(beat) * 0.09);
  drawFigure(g, look, { look: Math.sin(beat / 2), step: Math.sin(beat) });
  // 흔드는 두 팔
  g.strokeStyle = look.shirt;
  g.lineWidth = 4;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-8, -3);
  g.lineTo(-15, -11 - Math.sin(beat) * 5);
  g.moveTo(8, -3);
  g.lineTo(15, -11 + Math.sin(beat) * 5);
  g.stroke();
  g.restore();
}

function lanterns(g: Ctx, left: number, right: number, now: number) {
  g.strokeStyle = 'rgba(250,230,190,0.5)';
  g.lineWidth = 1.4;
  for (const [dy, off] of [
    [122, 0],
    [96, 33],
  ] as const) {
    for (let x = left - 66 + off; x < right; x += 66) {
      g.beginPath();
      g.moveTo(x, dy);
      g.quadraticCurveTo(x + 33, dy + 20, x + 66, dy);
      g.stroke();
      const y = dy + 14 + Math.sin(now / 600 + x) * 1.5;
      g.fillStyle = 'rgba(255,190,90,0.25)';
      g.beginPath();
      g.arc(x + 33, y + 4, 15, 0, 7);
      g.fill();
      g.fillStyle = '#e8573f';
      g.beginPath();
      g.roundRect(x + 27, y - 3, 12, 15, 5);
      g.fill();
      g.fillStyle = '#ffd98a';
      g.fillRect(x + 29, y + 1, 8, 6);
    }
  }
}

/** 올라가 터지고 스러지는 불꽃 하나. 끝나면 자리를 바꿔 다시 오른다 */
function firework(g: Ctx, now: number, lane: number, left: number, right: number, top: number) {
  const LIFE = 2600;
  const t = now + lane * 740;
  const round = Math.floor(t / LIFE);
  const p = (t % LIFE) / LIFE;
  const seed = round * 7 + lane * 31;
  const x = left + 30 + spread(seed) * (right - left - 60);
  const y = top + 24 + spread(seed + 3) * Math.max(30, 96 - top * 0.4);
  const color = COLORS[(round + lane) % COLORS.length]!;
  g.fillStyle = color;
  if (p < 0.3) {
    const q = p / 0.3;
    g.beginPath();
    g.arc(x, GROUND - 40 + (y - GROUND + 40) * q, 2.2, 0, 7);
    g.fill();
    return;
  }
  const q = (p - 0.3) / 0.7;
  g.globalAlpha = 1 - q;
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const r = 46 * Math.sqrt(q) * (i % 2 ? 1 : 0.62);
    g.beginPath();
    g.arc(x + Math.cos(a) * r, y + Math.sin(a) * r + q * q * 14, 2.4 * (1 - q * 0.5), 0, 7);
    g.fill();
  }
  g.globalAlpha = 1;
}
