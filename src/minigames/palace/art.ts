/** 산호 마을 그림(M9-60b). s는 지금 보이는 단계(1~5, 사이는 천천히 이어진다), t는 물결의 시각(줄이기면 0) */
import { PALACE } from '../../data/palace';
import { drawFigure, HERO } from '../../gfx/figure';
import { createRng } from '../../core/rng';
import { write, type Ctx } from '../fair/frame';

export const W = 1800;
export const H = 980;
const TAU = Math.PI * 2;
export const clamp = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
/** n단계의 것이 얼마나 나타났는지 0~1 */
const show = (s: number, n: number) => clamp(s - (n - 1));

const mixed = new Map<string, string>();
/** 두 빛깔 사이. 스무 칸으로 끊어 되풀이해 쓴다 */
export function mix(a: string, b: string, k: number): string {
  const step = Math.round(clamp(k) * 20);
  const key = a + b + step;
  const old = mixed.get(key);
  if (old) return old;
  const [x, y] = [parseInt(a.slice(1), 16), parseInt(b.slice(1), 16)];
  const ch = (at: number) => {
    const p = (x >> at) & 255;
    return Math.round(p + (((y >> at) & 255) - p) * (step / 20));
  };
  const out = `rgb(${ch(16)},${ch(8)},${ch(0)})`;
  mixed.set(key, out);
  return out;
}
const DIM = '#43526b';
const lit = (color: string, k: number) => mix(DIM, color, 0.12 + 0.88 * k);

const oval = (g: Ctx, x: number, y: number, rx: number, ry: number, fill: string, turn = 0) => {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, rx, ry, turn, 0, TAU);
  g.fill();
};
const eyes = (g: Ctx, x: number, y: number, gap: number, r: number, look: number) => {
  for (const d of [-gap, gap]) {
    oval(g, x + d, y, r, r * 1.1, '#ffffff');
    oval(g, x + d + look * r * 0.4, y + 0.6, r * 0.52, r * 0.6, '#22212c');
  }
};
const smile = (g: Ctx, x: number, y: number, r: number) => {
  g.strokeStyle = '#5a2b33';
  g.lineWidth = 1.8;
  g.beginPath();
  g.arc(x, y, r, 0.25, Math.PI - 0.25);
  g.stroke();
};

/** 모랫바닥의 높이 */
export const ground = (x: number) => 905 + Math.sin(x / 170) * 14 + Math.sin(x / 61) * 5;

export interface Cam {
  x: number;
  y: number;
  w: number;
  h: number;
}

// ── 물과 빛 ────────────────────────────────────────────────

export function drawWater(g: Ctx, c: Cam, s: number, t: number): void {
  const k = (s - 1) / 4;
  const sky = g.createLinearGradient(0, -c.y, 0, H - c.y);
  sky.addColorStop(0, mix('#2b5a80', '#8df0ea', k));
  sky.addColorStop(0.45, mix('#1a3c62', '#3bb9cf', k));
  sky.addColorStop(1, mix('#101f42', '#2583b4', k));
  g.fillStyle = sky;
  g.fillRect(0, 0, c.w, c.h);
  // 먼 산호 언덕: 천천히 따라온다
  for (const [far, base, tall, a, b] of [
    [0.35, 700, 90, '#1a3a60', '#4cc0d0'],
    [0.6, 800, 80, '#173055', '#36a3bd'],
  ] as const) {
    g.fillStyle = mix(a, b, k);
    g.beginPath();
    g.moveTo(0, c.h);
    for (let x = 0; x <= c.w + 24; x += 24) {
      const wx = x + c.x * far;
      const lump =
        Math.abs(Math.sin(wx / 97)) * tall + Math.abs(Math.sin(wx / 41 + 1)) * tall * 0.4;
      g.lineTo(x, base - lump - c.y);
    }
    g.lineTo(c.w, c.h);
    g.fill();
  }
  // 햇살: 1단계에도 한 줄기는 있다
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) {
    const a = (0.05 + 0.1 * k) * (i === 2 ? 1 : show(s, i < 3 ? 2 : 3));
    if (a < 0.01) continue;
    const x = i * 340 + 40 - c.x * 0.8 + Math.sin(t / 2600 + i * 1.7) * 26;
    const wide = 60 + (i % 3) * 34;
    g.fillStyle = `rgba(255,250,205,${(a * (0.75 + 0.25 * Math.sin(t / 1500 + i))).toFixed(3)})`;
    g.beginPath();
    g.moveTo(x, -c.y - 20);
    g.lineTo(x + wide, -c.y - 20);
    g.lineTo(x + wide * 2.4 - 210, H - c.y);
    g.lineTo(x - 210 - wide * 0.4, H - c.y);
    g.fill();
  }
  g.restore();
}

export function drawSand(g: Ctx, c: Cam, s: number): void {
  const k = (s - 1) / 4;
  const from = Math.floor(c.x / 30) * 30;
  for (const [down, a, b] of [
    [0, '#55637d', '#ffe9b8'],
    [16, '#46536e', '#f2cf90'],
  ] as const) {
    g.fillStyle = mix(a, b, k);
    g.beginPath();
    g.moveTo(from, H + 200);
    for (let x = from; x <= c.x + c.w + 30; x += 30) g.lineTo(x, ground(x) + down);
    g.lineTo(c.x + c.w + 30, H + 200);
    g.fill();
  }
}

// ── 산호 ───────────────────────────────────────────────────

type Kind = 'branch' | 'fan' | 'tube' | 'weed' | 'brain';
interface Coral {
  x: number;
  kind: Kind;
  size: number;
  color: string;
  /** 이만큼 밝아지면 빛깔이 돌아온다 */
  wake: number;
  front: boolean;
}
const COLORS = ['#ff7a8a', '#ff9f5a', '#ffd35c', '#c98bff', '#ff8fd0', '#6be3b4', '#7fb2ff'];
const CORALS: Coral[] = (() => {
  const rng = createRng('산호 마을', 'coral');
  const kinds: Kind[] = ['branch', 'fan', 'tube', 'weed', 'brain'];
  return Array.from({ length: 58 }, (_, i) => ({
    x: 16 + i * 31 + rng.next() * 18,
    kind: kinds[Math.floor(rng.next() * kinds.length)]!,
    size: 0.7 + rng.next() * 0.75,
    color: COLORS[Math.floor(rng.next() * COLORS.length)]!,
    wake: rng.next() * 3,
    front: i % 4 === 0,
  })).filter(
    // 주민과 용왕, 용궁 문을 가리지 않는다
    (o) =>
      Math.abs(o.x - PALACE.king) > (o.front ? 70 : 185) &&
      !(o.front && PALACE.folk.some((f) => Math.abs(f.x - o.x) < 62)),
  );
})();

function coral(g: Ctx, o: Omit<Coral, 'wake' | 'front'>, y: number, k: number, t: number): void {
  const fill = o.kind === 'weed' ? lit('#4fbf7a', k) : lit(o.color, k);
  const sway = Math.sin(t / 1100 + o.x / 50);
  g.save();
  g.translate(o.x, y + 6);
  g.scale(o.size, o.size);
  g.lineCap = 'round';
  g.strokeStyle = fill;
  if (o.kind === 'branch') {
    for (const [w, list] of [
      [11, [[0, 0, 0, -46]]],
      [
        8,
        [
          [0, -16, -22, -52],
          [0, -26, 22, -62],
        ],
      ],
      [
        6,
        [
          [-13, -36, -34, -44],
          [13, -46, 34, -54],
          [0, -44, -7, -78],
          [0, -44, 9, -70],
        ],
      ],
    ] as const) {
      g.lineWidth = w;
      g.beginPath();
      for (const [x0, y0, x1, y1] of list) {
        g.moveTo(x0 - sway * y0 * 0.05, y0);
        g.lineTo(x1 - sway * y1 * 0.05, y1);
      }
      g.stroke();
    }
  } else if (o.kind === 'fan') {
    g.rotate(sway * 0.05);
    g.lineWidth = 6;
    g.beginPath();
    for (let i = -3; i <= 3; i++) {
      g.moveTo(0, 0);
      g.quadraticCurveTo(i * 5, -34, i * 14, -66 + Math.abs(i) * 7);
    }
    g.stroke();
    g.lineWidth = 3;
    g.beginPath();
    g.arc(0, -8, 32, Math.PI * 1.13, Math.PI * 1.87);
    g.moveTo(-41, -29);
    g.arc(0, -8, 46, Math.PI * 1.15, Math.PI * 1.85);
    g.stroke();
  } else if (o.kind === 'tube') {
    [
      [-15, 34],
      [0, 54],
      [16, 42],
    ].forEach(([x, h]) => {
      g.fillStyle = fill;
      g.beginPath();
      g.roundRect(x! - 8, -h!, 16, h! + 4, 7);
      g.fill();
      oval(g, x!, -h! + 4, 7, 4, mix('#26304a', '#7a2f5a', k));
    });
  } else if (o.kind === 'weed') {
    g.lineWidth = 7;
    for (let i = -1; i <= 1; i++) {
      const b = Math.sin(t / 900 + o.x / 40 + i) * 14;
      g.beginPath();
      g.moveTo(i * 11, 2);
      g.bezierCurveTo(i * 11 + b, -30, i * 11 - b, -58, i * 13 + b, -88 + Math.abs(i) * 18);
      g.stroke();
    }
  } else {
    oval(g, 0, -13, 28, 22, fill);
    g.strokeStyle = 'rgba(255,255,255,0.3)';
    g.lineWidth = 2.5;
    g.beginPath();
    for (let i = 0; i < 3; i++) g.arc(-11 + i * 11, -14, 7, Math.PI, 0);
    g.stroke();
  }
  g.restore();
}

export function drawCorals(g: Ctx, c: Cam, s: number, t: number, front: boolean): void {
  for (const o of CORALS)
    if (o.front === front && o.x > c.x - 70 && o.x < c.x + c.w + 70)
      coral(g, o, ground(o.x) + (front ? 34 : 0), clamp(s - 1 - o.wake), t);
}

/** 말미잘 꽃밭(4단계)과 줄지어 뜬 등불(3단계), 깃발 줄(4단계) */
export function drawJoys(g: Ctx, c: Cam, s: number, t: number): void {
  const bed = show(s, 4);
  if (bed > 0)
    for (let x = 44; x < W; x += 38) {
      if (x < c.x - 30 || x > c.x + c.w + 30) continue;
      const y = ground(x) + 22 + ((x * 7) % 22);
      const color = COLORS[((x / 2) % COLORS.length) | 0]!;
      g.strokeStyle = color;
      g.lineWidth = 4;
      g.lineCap = 'round';
      g.beginPath();
      for (let i = -2; i <= 2; i++) {
        g.moveTo(x + i * 3, y);
        g.lineTo(
          x + (i * 7 + Math.sin(t / 600 + x + i) * 3) * bed,
          y - (18 - Math.abs(i) * 2) * bed,
        );
      }
      g.stroke();
      oval(g, x, y, 9 * bed, 5 * bed, '#fff1c9');
    }
  const lamps = show(s, 3);
  if (lamps > 0)
    for (let i = 0; i < 14; i++) {
      const x = 130 + i * 122;
      if (x < c.x - 60 || x > c.x + c.w + 60) continue;
      lampJelly(g, x, 690 + (i % 2) * 34 + Math.sin(t / 900 + i) * 8, lamps, i, t);
    }
  const flags = show(s, 4);
  if (flags > 0) {
    g.globalAlpha = flags;
    for (let x = 180; x < 1500; x += 220) {
      if (x < c.x - 230 || x > c.x + c.w + 10) continue;
      g.strokeStyle = '#fff6da';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x, 640);
      g.quadraticCurveTo(x + 110, 700, x + 220, 640);
      g.stroke();
      for (let i = 1; i < 8; i++) {
        const p = i / 8;
        const [fx, fy] = [x + 220 * p, 640 + 120 * p * (1 - p)];
        g.fillStyle = COLORS[(i + x) % COLORS.length]!;
        g.beginPath();
        g.moveTo(fx - 9, fy);
        g.lineTo(fx + 9, fy);
        g.lineTo(fx + Math.sin(t / 400 + i) * 4, fy + 20);
        g.fill();
      }
    }
    g.globalAlpha = 1;
  }
}

function glow(g: Ctx, x: number, y: number, r: number, color: string, a: number): void {
  for (const [k, m] of [
    [1, 0.16],
    [0.62, 0.22],
  ] as const) {
    g.globalAlpha = a * m;
    oval(g, x, y, r * k, r * k, color);
  }
  g.globalAlpha = 1;
}
function lampJelly(g: Ctx, x: number, y: number, a: number, i: number, t: number): void {
  const color = ['#ffd77a', '#ffb0d8', '#a8f0ff'][i % 3]!;
  glow(g, x, y, 38, color, a);
  g.globalAlpha = a * 0.95;
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, 12, Math.PI, 0);
  g.closePath();
  g.fill();
  g.strokeStyle = color;
  g.lineWidth = 2;
  g.beginPath();
  for (const d of [-7, 0, 7]) {
    g.moveTo(x + d, y);
    g.quadraticCurveTo(x + d + Math.sin(t / 400 + d + i) * 5, y + 9, x + d, y + 17);
  }
  g.stroke();
  g.globalAlpha = 1;
}

// ── 집 ─────────────────────────────────────────────────────

const ROOFS: Record<string, string> = {
  octopus: '#d9735a',
  granny: '#e8b7c8',
  seahorse: '#e8a53a',
  puffer: '#f0d98a',
  crab: '#e0574f',
  jelly: '#b08be8',
};
export function drawHouse(g: Ctx, id: string, x: number, s: number, t: number): void {
  const y = ground(x) + 8;
  const k = (s - 1) / 4;
  const on = show(s, 2);
  const roof = lit(ROOFS[id]!, Math.max(k, on * 0.7));
  const wall = lit('#fff0d2', Math.max(k, on * 0.55));
  g.save();
  g.translate(x, y);
  if (id === 'octopus') g.rotate(-0.06);
  g.fillStyle = wall;
  g.beginPath();
  g.roundRect(-46, -74, 92, 78, 16);
  g.fill();
  g.fillStyle = roof;
  g.beginPath();
  if (id === 'granny') {
    // 조가비 지붕
    g.arc(0, -66, 60, Math.PI, 0);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.5)';
    g.lineWidth = 3;
    g.beginPath();
    for (let i = -3; i <= 3; i++) {
      g.moveTo(0, -66);
      g.lineTo(i * 17, -66 - Math.sqrt(Math.max(0, 3400 - (i * 17) ** 2)));
    }
    g.stroke();
  } else if (id === 'puffer') {
    g.ellipse(0, -76, 58, 34, 0, Math.PI, 0);
    g.fill();
    // 굴뚝과 김
    g.fillRect(20, -124, 16, 30);
    if (on > 0)
      for (let i = 0; i < 3; i++) {
        const p = (t / 2400 + i / 3) % 1;
        g.globalAlpha = on * (1 - p) * 0.7;
        oval(g, 28 + Math.sin(p * 6 + i) * 6, -130 - p * 46, 6 + p * 9, 6 + p * 8, '#ffffff');
      }
    g.globalAlpha = 1;
  } else if (id === 'seahorse') {
    g.roundRect(-52, -88, 104, 22, 8);
    g.roundRect(-26, -138, 52, 56, 10);
    g.fill();
    oval(g, 0, -112, 14, 11, lit('#fffbe8', on));
    g.strokeStyle = '#5b6b86';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(-10, -117);
    g.lineTo(0, -110);
    g.lineTo(10, -117);
    g.stroke();
  } else {
    g.moveTo(-60, -66);
    g.quadraticCurveTo(-20, -84, 0, -124);
    g.quadraticCurveTo(20, -84, 60, -66);
    g.fill();
  }
  if (id === 'crab') {
    // 돌아가는 이발소 기둥
    g.save();
    g.beginPath();
    g.roundRect(50, -62, 14, 52, 6);
    g.fillStyle = lit('#ffffff', Math.max(0.3, on));
    g.fill();
    g.clip();
    g.strokeStyle = lit('#e0574f', on);
    g.lineWidth = 6;
    g.beginPath();
    for (let i = -2; i < 6; i++) {
      const yy = -66 + i * 14 + ((t / 90) % 14);
      g.moveTo(46, yy + 8);
      g.lineTo(68, yy - 4);
    }
    g.stroke();
    g.restore();
  }
  if (id === 'jelly') {
    g.strokeStyle = roof;
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(0, -120);
    g.lineTo(0, -140);
    g.stroke();
    glow(g, 0, -148, 32, '#ffe58a', on);
    oval(g, 0, -148, 9, 9, mix('#4b5670', '#ffe58a', on));
  }
  // 문과 창: 불이 켜지면 따뜻한 빛
  g.fillStyle = lit('#8a5a3c', Math.max(k, on * 0.7));
  g.beginPath();
  g.roundRect(-13, -42, 26, 46, [13, 13, 0, 0]);
  g.fill();
  for (const d of [-30, 30]) {
    if (on > 0) glow(g, d, -46, 24, '#ffd76a', on);
    oval(g, d, -46, 9, 10, mix('#2c3752', '#ffe27a', on));
  }
  g.restore();
}

export function drawPalace(g: Ctx, s: number, t: number): void {
  const x = PALACE.king;
  const y = ground(x) + 6;
  const k = clamp((s - 1) / 4);
  const gold = show(s, 5);
  const on = Math.max(show(s, 4) * 0.6, gold);
  g.save();
  g.translate(x, y);
  if (gold > 0) {
    const halo = g.createRadialGradient(0, -190, 60, 0, -190, 340);
    halo.addColorStop(0, 'rgba(255,240,170,0.85)');
    halo.addColorStop(1, 'rgba(255,240,170,0)');
    g.globalAlpha = gold * (0.85 + 0.15 * Math.sin(t / 700));
    g.fillStyle = halo;
    g.fillRect(-340, -530, 680, 680);
    g.globalAlpha = 1;
  }
  const wall = lit('#ffe6d8', k);
  const roof = lit('#e2536b', k);
  const trim = mix('#5a6680', '#ffcf4a', k);
  // 계단
  g.fillStyle = lit('#f3f7ff', k);
  g.fillRect(-190, -16, 380, 22);
  g.fillRect(-168, -30, 336, 16);
  const floor = (w: number, top: number, h: number, wings: number) => {
    g.fillStyle = wall;
    g.fillRect(-w, top, w * 2, h);
    g.fillStyle = trim;
    for (let i = -2; i <= 2; i++) g.fillRect((i * w * 2) / 4.4 - 5, top, 10, h);
    for (let i = -2; i < 2; i++) {
      const cx = ((i + 0.5) * w * 2) / 4.4;
      if (Math.abs(cx) < 30 && top > -130) continue;
      if (on > 0) glow(g, cx, top + h / 2, 26, '#ffdf80', on);
      oval(g, cx, top + h / 2, 11, 15, mix('#2b3654', '#fff0a0', on));
    }
    // 처마가 들린 지붕
    g.fillStyle = roof;
    g.beginPath();
    g.moveTo(-w - wings, top - 14);
    g.quadraticCurveTo(-w * 0.7, top + 2, 0, top + 2);
    g.quadraticCurveTo(w * 0.7, top + 2, w + wings, top - 14);
    g.quadraticCurveTo(w * 0.6, top - 24, w * 0.45, top - 52);
    g.lineTo(-w * 0.45, top - 52);
    g.quadraticCurveTo(-w * 0.6, top - 24, -w - wings, top - 14);
    g.fill();
    g.strokeStyle = trim;
    g.lineWidth = 4;
    g.stroke();
  };
  floor(150, -122, 92, 48);
  floor(100, -226, 56, 40);
  floor(52, -316, 40, 30);
  oval(g, 0, -378, 13, 13, mix('#7b88a5', '#fff4c0', k));
  // 대문
  g.fillStyle = mix('#3a4663', '#b8324a', k);
  g.beginPath();
  g.roundRect(-34, -98, 68, 70, [34, 34, 0, 0]);
  g.fill();
  if (on > 0) {
    g.globalAlpha = on;
    g.fillStyle = '#ffe89a';
    g.beginPath();
    g.roundRect(-24, -86, 48, 58, [24, 24, 0, 0]);
    g.fill();
    g.globalAlpha = 1;
  }
  g.restore();
}

// ── 물건 자리 ──────────────────────────────────────────────

export function drawSpot(g: Ctx, id: string, x: number, s: number, t: number): void {
  const y = ground(x) + 14;
  const k = Math.max(0.35, (s - 1) / 4);
  const big = (kind: Kind, color: string) => coral(g, { x, kind, size: 1.5, color }, y, k, t);
  if (id === 'red') return big('branch', '#ff4a4a');
  if (id === 'yellow') return big('fan', '#ffd23c');
  if (id === 'weed') {
    for (const d of [-24, 0, 24])
      coral(g, { x: x + d, kind: 'weed', size: 1.3, color: '' }, y, k, t);
    return;
  }
  g.save();
  g.translate(x, y);
  if (id === 'jar') {
    g.rotate(0.12);
    oval(g, 0, -34, 32, 38, lit('#a5683f', k));
    g.fillStyle = lit('#8a5230', k);
    g.beginPath();
    g.roundRect(-20, -80, 40, 14, 6);
    g.fill();
    g.strokeStyle = lit('#e8c38a', k);
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(-31, -40);
    g.quadraticCurveTo(0, -28, 31, -40);
    g.stroke();
  } else if (id === 'anchor') {
    g.rotate(0.35);
    g.strokeStyle = lit('#b0714a', k);
    g.lineWidth = 11;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(0, -4);
    g.lineTo(0, -78);
    g.moveTo(-22, -62);
    g.lineTo(22, -62);
    g.moveTo(-34, -28);
    g.quadraticCurveTo(0, 14, 34, -28);
    g.stroke();
    g.lineWidth = 7;
    g.beginPath();
    g.arc(0, -90, 10, 0, TAU);
    g.stroke();
  } else if (id === 'boat') {
    g.rotate(-0.14);
    g.strokeStyle = lit('#7a5334', k);
    g.lineWidth = 8;
    g.beginPath();
    g.moveTo(4, -40);
    g.lineTo(14, -116);
    g.stroke();
    g.fillStyle = lit('#e9e2cf', k);
    g.beginPath();
    g.moveTo(16, -112);
    g.quadraticCurveTo(58, -84, 12 + Math.sin(t / 700) * 3, -58);
    g.fill();
    g.fillStyle = lit('#9a6a42', k);
    g.beginPath();
    g.moveTo(-80, -46);
    g.lineTo(78, -46);
    g.quadraticCurveTo(62, 6, 30, 8);
    g.lineTo(-46, 8);
    g.quadraticCurveTo(-68, -8, -80, -46);
    g.fill();
    oval(g, -10, -20, 10, 10, '#26304a');
  } else {
    oval(g, 0, -26, 48, 36, lit('#9aa7b8', k));
    oval(g, 30, -8, 26, 20, lit('#8593a6', k));
    oval(g, -14, -44, 16, 8, lit('#74c08a', k));
  }
  g.restore();
}

export function drawClam(
  g: Ctx,
  x: number,
  y: number,
  gape: number,
  pearl: boolean,
  hint: boolean,
  t: number,
): void {
  // 해초 받침에 떠 있다
  g.strokeStyle = '#4fa67a';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(x, y + 10);
  g.quadraticCurveTo(x + Math.sin(t / 900 + x) * 14, y + 90, x, ground(x) + 10);
  g.stroke();
  g.save();
  g.translate(x, y);
  const half = (up: boolean) => {
    g.save();
    g.fillStyle = '#f4b6c6';
    g.strokeStyle = '#b8657f';
    g.lineWidth = 3;
    const h = up ? -(12 + gape * 34) : 20;
    g.beginPath();
    g.moveTo(-36, 2);
    g.bezierCurveTo(-40, h * 1.25, 40, h * 1.25, 36, 2);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
  };
  half(true);
  if (gape > 0.15) {
    oval(g, 0, 0, 31, 4 + gape * 13, '#8e3c5c');
    if (pearl) {
      glow(g, 0, -1, 24 * gape, '#ffffff', 1);
      oval(g, 0, -1, 10 * gape, 10 * gape, '#fffaf0');
      oval(g, -3 * gape, -4 * gape, 3 * gape, 3 * gape, '#ffffff');
    }
  }
  half(false);
  // 졸린 눈
  g.strokeStyle = '#6e2f45';
  g.lineWidth = 2.4;
  g.beginPath();
  for (const d of [-11, 11]) {
    g.moveTo(d + 5, 8);
    g.arc(d, 8, 5, 0, Math.PI);
  }
  g.stroke();
  if (hint)
    for (let i = 0; i < 3; i++) {
      const p = (t / 700 + i / 3) % 1;
      ringOf(g, Math.sin(i * 2 + p * 5) * 10, -16 - p * 34, 3 + i, `rgba(255,255,255,${1 - p})`);
    }
  g.restore();
}
const ringOf = (g: Ctx, x: number, y: number, r: number, color: string, wide = 1.8) => {
  g.strokeStyle = color;
  g.lineWidth = wide;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.stroke();
};

/** 고리의 뒤쪽 반과 앞쪽 반: 거북이 사이로 지나간다 */
export function drawRing(g: Ctx, x: number, y: number, front: boolean, next: boolean, t: number) {
  const beat = next ? 1 + Math.sin(t / 260) * 0.05 : 1;
  if (!front && next) glow(g, x, y, 72 * beat, '#ffe27a', 1);
  g.globalAlpha = next ? 1 : 0.4;
  g.lineCap = 'butt';
  for (const [w, c] of [
    [13, next ? '#e09a1e' : '#a8dff0'],
    [7, next ? '#fff0a0' : '#e8fbff'],
  ] as const) {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath();
    g.ellipse(
      x,
      y,
      27 * beat,
      52 * beat,
      0,
      front ? -Math.PI / 2 : Math.PI / 2,
      front ? Math.PI / 2 : Math.PI * 1.5,
    );
    g.stroke();
  }
  g.globalAlpha = 1;
}

// ── 물고기 ─────────────────────────────────────────────────

function fish(g: Ctx, x: number, y: number, dir: number, size: number, color: string, wag: number) {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, 11 * size, 6 * size, 0, 0, TAU);
  g.moveTo(x - dir * 8 * size, y);
  g.lineTo(x - dir * 18 * size, y - (6 + wag * 2) * size);
  g.lineTo(x - dir * 18 * size, y + (6 - wag * 2) * size);
  g.fill();
  oval(g, x + dir * 6 * size, y - 1.5 * size, 1.6 * size, 1.6 * size, '#1f2233');
}
/** 물고기 떼: 단계가 오를수록 늘어난다. 거북이 다가가면 비켜 준다 */
export function drawFish(g: Ctx, c: Cam, s: number, t: number, me: { x: number; y: number }): void {
  const schools = 1 + Math.floor((s - 1) * 1.8 + 0.01);
  for (let i = 0; i < schools; i++) {
    const dir = i % 2 ? -1 : 1;
    const span = W + 400;
    const run = (t * (0.035 + (i % 3) * 0.012) + i * 523) % span;
    const hx = dir > 0 ? run - 200 : W + 200 - run;
    if (hx < c.x - 170 || hx > c.x + c.w + 170) continue;
    const hy = 210 + ((i * 137) % 480) + Math.sin(t / 1900 + i) * 24;
    const color = lit(COLORS[(i * 3 + 1) % COLORS.length]!, 0.35 + (s - 1) * 0.2);
    for (let n = 0; n < 8; n++) {
      let fx = hx - dir * ((n % 4) * 30 + (n > 3 ? 14 : 0));
      let fy = hy + (n > 3 ? 19 : -8) + Math.sin(t / 420 + n * 1.3) * 6;
      const [dx, dy] = [fx - me.x, fy - me.y];
      const d = Math.hypot(dx, dy) || 1;
      if (d < 90) {
        fx += (dx / d) * (90 - d);
        fy += (dy / d) * (90 - d);
      }
      fish(g, fx, fy, dir, 0.8 + (i % 3) * 0.25, color, Math.sin(t / 110 + n));
    }
  }
  // 다 밝으면 큰 고래가 지나간다
  const whale = show(s, 5);
  if (whale > 0) {
    const x = ((t * 0.03 + 700) % (W + 900)) - 450;
    if (x > c.x - 220 && x < c.x + c.w + 220) {
      const y = 250 + Math.sin(t / 2200) * 22;
      g.globalAlpha = whale;
      g.fillStyle = '#5f7fd0';
      g.beginPath();
      g.moveTo(x - 120, y);
      g.lineTo(x - 186, y - 34 + Math.sin(t / 500) * 10);
      g.lineTo(x - 170, y);
      g.lineTo(x - 186, y + 26 + Math.sin(t / 500) * 10);
      g.fill();
      oval(g, x, y, 136, 56, '#5f7fd0');
      oval(g, x + 22, y + 24, 104, 30, '#dcebff');
      oval(g, x + 96, y - 6, 5, 6, '#1f2233');
      oval(g, x + 6, y + 40 + Math.sin(t / 500) * 4, 30, 10, '#4c69b8', 0.5);
      g.globalAlpha = 1;
    }
  }
}

export function drawBubbles(g: Ctx, c: Cam, t: number): void {
  g.strokeStyle = 'rgba(255,255,255,0.4)';
  g.lineWidth = 1.5;
  for (let i = 0; i < 26; i++) {
    const p = (t / (6000 + (i % 5) * 900) + i * 0.137) % 1;
    const x = (i * 211) % W;
    if (x < c.x - 10 || x > c.x + c.w + 10) continue;
    g.beginPath();
    g.arc(x + Math.sin(p * 9 + i) * 10, H - 80 - p * 860, 2.5 + (i % 4) * 1.4, 0, TAU);
    g.stroke();
  }
}

// ── 주민과 거북 ────────────────────────────────────────────

/** 주민. hop: 신나서 뛰는 높이 */
export function drawFolk(
  g: Ctx,
  id: string,
  x: number,
  y: number,
  look: number,
  t: number,
  hop = 0,
) {
  const b = Math.sin(t / 520 + x) * 3;
  g.save();
  g.translate(x, y + b - hop);
  g.scale(1.25, 1.25);
  g.lineCap = 'round';
  const wave = (n: number) => Math.sin(t / 330 + n);
  if (id === 'octopus') {
    g.strokeStyle = '#d95f77';
    g.lineWidth = 7;
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const p = i - 3.5;
      g.moveTo(p * 4, 4);
      g.quadraticCurveTo(p * 8, 14, p * 8.5 + wave(i) * 3, 24 - Math.abs(p));
    }
    g.stroke();
    oval(g, 0, -10, 21, 23, '#ee7a8d');
    // 수건 두른 머리와 연필
    g.fillStyle = '#fff6e4';
    g.fillRect(-20, -23, 40, 7);
    g.strokeStyle = '#f0b52e';
    g.lineWidth = 3.5;
    g.beginPath();
    g.moveTo(15, -30);
    g.lineTo(25, -14);
    g.stroke();
    eyes(g, 0, -8, 7.5, 5.5, look);
    smile(g, 0, 0, 5);
  } else if (id === 'granny') {
    oval(g, 0, 12, 30, 14, '#caa0b8');
    g.fillStyle = '#f0cbd8';
    g.beginPath();
    g.moveTo(-31, 8);
    g.bezierCurveTo(-34, -46, 34, -46, 31, 8);
    g.fill();
    g.strokeStyle = '#d596ae';
    g.lineWidth = 2.5;
    g.beginPath();
    for (let i = -2; i <= 2; i++) {
      g.moveTo(i * 6, 4);
      g.lineTo(i * 12, -29 + Math.abs(i) * 4);
    }
    g.stroke();
    oval(g, 0, 4, 21, 12, '#fff1e6');
    eyes(g, 0, 2, 8, 4, look);
    // 돋보기
    ringOf(g, -8, 2, 7, '#a8772e', 2);
    ringOf(g, 8, 2, 7, '#a8772e', 2);
    smile(g, 0, 8, 4);
    oval(g, 0, -36, 9, 7, '#ffffff');
  } else if (id === 'seahorse') {
    g.strokeStyle = '#f0a43c';
    g.lineWidth = 11;
    g.beginPath();
    g.moveTo(0, -16);
    g.quadraticCurveTo(11, 4, 0, 17);
    g.stroke();
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(0, 17);
    g.quadraticCurveTo(-12, 30, -14 + wave(0) * 2, 18);
    g.stroke();
    oval(g, 0, -22, 12, 12, '#f8b551');
    const d = look < 0 ? -1 : 1;
    g.fillStyle = '#f8b551';
    g.beginPath();
    g.roundRect(d > 0 ? 6 : -24, -23, 18, 7, 3);
    g.fill();
    eyes(g, d * 2, -25, 4.5, 4, look);
    // 우체부 모자와 가방
    g.fillStyle = '#3c62b0';
    g.beginPath();
    g.arc(0, -31, 11, Math.PI, 0);
    g.fill();
    g.fillRect(d > 0 ? 0 : -18, -33, 18, 4);
    g.fillStyle = '#a4613a';
    g.beginPath();
    g.roundRect(-d * 16 - 9, -3, 18, 15, 3);
    g.fill();
    g.fillStyle = '#fffbe8';
    g.fillRect(-d * 16 - 5, -8, 11, 7);
  } else if (id === 'puffer') {
    const puff = 1 + Math.max(0, wave(1)) * 0.12;
    g.scale(puff, puff);
    g.strokeStyle = '#c99a35';
    g.lineWidth = 3;
    g.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      g.moveTo(Math.cos(a) * 24, Math.sin(a) * 21 - 6);
      g.lineTo(Math.cos(a) * 31, Math.sin(a) * 28 - 6);
    }
    g.stroke();
    oval(g, 0, -6, 26, 23, '#f6cf5f');
    oval(g, 0, 4, 20, 13, '#fff9e2');
    eyes(g, 0, -12, 10, 5.5, look);
    oval(g, 0, -1, 4, 3, '#b5533d');
    // 찐빵 모자
    oval(g, 0, -31, 15, 9, '#ffffff');
    oval(g, 0, -38, 4, 3, '#ffd9d9');
  } else if (id === 'crab') {
    g.strokeStyle = '#cf4a3f';
    g.lineWidth = 4.5;
    g.beginPath();
    for (const d of [-1, 1])
      for (let i = 0; i < 3; i++) {
        g.moveTo(d * 16, 6 + i * 3);
        g.lineTo(d * (30 - i * 3), 12 + i * 5 + wave(i) * 2);
      }
    g.moveTo(-20, -2);
    g.lineTo(-33, -16);
    g.moveTo(20, -2);
    g.lineTo(33, -16);
    g.stroke();
    for (const d of [-1, 1]) {
      const snip = 0.25 + Math.abs(wave(d * 2)) * 0.35;
      g.fillStyle = '#ec6457';
      g.beginPath();
      g.moveTo(d * 34, -22);
      g.arc(d * 34, -22, 12, -Math.PI / 2 + snip, Math.PI * 1.5 - snip);
      g.fill();
    }
    oval(g, 0, 2, 25, 17, '#ec6457');
    eyes(g, 0, -13, 8, 5.5, look);
    smile(g, 0, 3, 6);
    // 멋쟁이 콧수염
    g.strokeStyle = '#3a2430';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(-5, 0, 5, 0.2, Math.PI * 0.95);
    g.moveTo(10, 1);
    g.arc(5, 0, 5, 0.1, Math.PI * 0.9);
    g.stroke();
  } else {
    glow(g, 0, -8, 40, '#d8b8ff', 1);
    g.strokeStyle = '#c4a0f5';
    g.lineWidth = 3.5;
    g.beginPath();
    for (let i = -2; i <= 2; i++) {
      g.moveTo(i * 8, 0);
      g.bezierCurveTo(i * 8 + wave(i) * 6, 10, i * 8 - wave(i) * 6, 18, i * 8, 29);
    }
    g.stroke();
    g.fillStyle = '#dcc2ff';
    g.beginPath();
    g.moveTo(-25, 2);
    g.bezierCurveTo(-28, -40, 28, -40, 25, 2);
    g.quadraticCurveTo(12, 8, 0, 2);
    g.quadraticCurveTo(-12, 8, -25, 2);
    g.fill();
    eyes(g, 0, -11, 7, 4.5, look);
    smile(g, 0, -4, 4);
    // 손에 든 등불
    glow(g, 30, 6, 16, '#ffe27a', 1.6);
    oval(g, 30, 6, 6, 8, '#ffe58f');
  }
  g.restore();
}

export function drawKing(g: Ctx, x: number, y: number, look: number, t: number, hop = 0): void {
  g.save();
  g.translate(x, y - hop + Math.sin(t / 700) * 2);
  g.scale(2, 2);
  drawFigure(g, { shirt: '#b8324a', hat: 'none', beard: true }, { look, step: 0 });
  // 뿔과 관
  g.strokeStyle = '#8fd6b4';
  g.lineWidth = 2.6;
  g.lineCap = 'round';
  g.beginPath();
  for (const d of [-1, 1]) {
    g.moveTo(d * 6, -20);
    g.lineTo(d * 11, -31);
    g.moveTo(d * 9, -26);
    g.lineTo(d * 14, -27);
  }
  g.stroke();
  g.fillStyle = '#ffcf4a';
  g.beginPath();
  g.moveTo(-8, -19);
  g.lineTo(-9, -28);
  g.lineTo(-4, -23);
  g.lineTo(0, -30);
  g.lineTo(4, -23);
  g.lineTo(9, -28);
  g.lineTo(8, -19);
  g.fill();
  oval(g, 0, -22, 1.8, 1.8, '#4fd0e0');
  g.restore();
}

export interface Rider {
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: number;
}
export function drawRider(g: Ctx, me: Rider, now: number, t: number): void {
  const speed = Math.hypot(me.vx, me.vy);
  const flap = Math.sin(now / (speed > 0.05 ? 150 : 420));
  g.save();
  g.translate(me.x, me.y + Math.sin(t / 620) * 3);
  g.scale(me.face, 1);
  g.rotate(clamp(me.vy * 1.4, -0.35, 0.35));
  const skin = '#8fcf7a';
  // 먼 쪽 지느러미, 꼬리
  oval(g, 18, 12, 20, 7, '#6faf62', 0.9 + flap * 0.4);
  oval(g, -40, 8, 10, 5, skin, 0.3);
  // 머리
  oval(g, 47, -4, 17, 14, skin);
  oval(g, 52, -8, 4.5, 5, '#ffffff');
  oval(g, 53.5, -7.5, 2.5, 3, '#22212c');
  oval(g, 47, 1, 4, 2.5, '#f5a9a0');
  g.strokeStyle = '#3f6b3a';
  g.lineWidth = 2;
  g.beginPath();
  g.arc(55, -1, 5, 0.3, 1.9);
  g.stroke();
  // 등딱지
  oval(g, 0, 10, 38, 13, '#f3e2a8');
  g.fillStyle = '#4f9a86';
  g.beginPath();
  g.moveTo(-42, 10);
  g.bezierCurveTo(-40, -30, 38, -32, 42, 10);
  g.closePath();
  g.fill();
  g.strokeStyle = '#2f6f62';
  g.lineWidth = 3;
  g.stroke();
  g.lineWidth = 2.5;
  g.strokeStyle = '#8fd0b4';
  g.beginPath();
  for (const x of [-20, 0, 20]) {
    g.moveTo(x - 9, 2);
    g.lineTo(x - 5, -10);
    g.lineTo(x + 5, -10);
    g.lineTo(x + 9, 2);
  }
  g.stroke();
  // 탄 사람
  g.save();
  g.translate(-6, -34);
  g.scale(1.3, 1.3);
  drawFigure(g, HERO, { look: 0.7, step: 0, blink: now % 3600 < 130 });
  g.restore();
  // 가까운 쪽 지느러미
  oval(g, 12, 18, 25, 8, skin, 0.8 + flap * 0.55);
  oval(g, -26, 17, 14, 6, skin, 0.6 - flap * 0.4);
  g.restore();
}

/** 부탁 느낌표(!)나 놀이 음표 */
export function drawMark(g: Ctx, x: number, y: number, mark: string, t: number): void {
  const yy = y + Math.sin(t / 240) * 4;
  oval(g, x, yy, 17, 17, mark === '!' ? '#ffcf3a' : '#ffffff');
  ringOf(g, x, yy, 17, '#7a4a12', 2.5);
  write(g, mark, x, yy + 1, 22, '#5a2f0a');
}
