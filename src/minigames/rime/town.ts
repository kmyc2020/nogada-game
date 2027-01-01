/** 서리 마을의 그림(M9-64c): 굴뚝이 막힌 집 여덟, 꺼진 화로, 얼어붙은 못과 그 밑의 빛 */
import type { Look } from '../../data/schema';
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import { BUILD, drawPup } from '../../gfx/pupArt';
import { drawBubble, drawNameTag, noise } from '../../world/art';
import type { Point } from '../../world/walk';
import { disc, textAt } from '../duel/draw';
import type { StageView } from '../engine/types';
import { flakes } from '../gone/close';
import { box, oval } from '../together/leakArt';
import {
  H,
  HEARTH,
  HOUSES,
  PEOPLE,
  PINES,
  POND,
  ROADS,
  START,
  STOVE,
  W,
  type House,
  type Person,
} from './plan';

export const FEET = 13;
const INK = '#2f3a4c';
const TAU = Math.PI * 2;
const PUP_K = BUILD.friend.k * 1.15;
/** 서리댁: 같은 얼굴에 빛바랜 옷 */
const RIME: Look = { shirt: '#a9bccb', hat: 'none' };
const HAIR = '#3b2f26';

export interface Folk extends Point {
  id: Person['id'];
  face: number;
  step: number;
  /** 불을 밟는 중: 몸이 뛴 높이 */
  hop: number;
}
export interface TownLook {
  now: number;
  calm: boolean;
  me: Point & { face: number; moving: boolean; back: boolean };
  pup: Point & { face: number; moving: boolean; sit: boolean; cold: boolean; joy: boolean };
  rime: Point & { face: number; moving: boolean };
  folk: readonly Folk[];
  /** 아직 안 주운 나뭇가지 */
  twigs: readonly Point[];
  /** 0 해질녘 전 ~ 1 한밤 */
  dusk: number;
  /** 못가에 쌓은 나뭇가지와 불의 세기 0~1, 밟아 끈 뒤의 연기 */
  pile: boolean;
  fire: number;
  smoke: number;
  /** 못 밑을 지나가는 빛 0~1. 없으면 -1 */
  under: number;
  crack: number;
  tag: (Point & { name: string }) | null;
  talk: { who: Point; text: string } | null;
  bark: string | null;
  roads: Record<string, string>;
}

const line = (g: Ctx, color: string, wide: number, pts: readonly (readonly [number, number])[]) => {
  g.strokeStyle = color;
  g.lineWidth = wide;
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  for (const [i, [x, y]] of pts.entries())
    if (i) g.lineTo(x, y);
    else g.moveTo(x, y);
  g.stroke();
};

/** 서리댁. 원점은 몸 가운데. 손이 자꾸 앞치마가 있을 자리로 간다 */
export function drawRime(g: Ctx, now: number, o: { face: number; step: number }): void {
  oval(g, HAIR, -o.face * 9, -14, 5, 6.5);
  drawFigure(g, RIME, { look: o.face, step: o.step, blink: now % 3100 < 120 });
  g.fillStyle = HAIR;
  g.beginPath();
  g.arc(0, -15.5, 8.2, Math.PI, 0);
  g.fill();
  const t = (now % 3600) / 3600;
  const touch = t < 0.45 ? Math.sin((t / 0.45) * Math.PI) : 0;
  for (const s of [-1, 1]) disc(g, s * (9.5 - touch * 6), 5 - touch * 2, 2.6, '#f7d9b9');
  // 허리에 꽂은 나무 주걱
  g.save();
  const side = o.face < 0 ? 1 : -1;
  g.translate(side * 11, 6);
  g.rotate(side * 0.75);
  box(g, '#8f673c', -1.5, -12, 3, 15, 1.5);
  oval(g, '#b98a55', 0, -14, 4, 5.5);
  g.restore();
}

function pine(g: Ctx, p: Point): void {
  shadow(g, p.x, p.y, 15);
  box(g, '#5b4634', p.x - 3, p.y - 10, 6, 12, 1);
  for (let i = 0; i < 3; i++) {
    const r = 23 - i * 5;
    const y = p.y - 6 - i * 15;
    g.fillStyle = ['#3d5f66', '#476c72', '#52797d'][i]!;
    g.beginPath();
    g.moveTo(p.x - r, y);
    g.lineTo(p.x + r, y);
    g.lineTo(p.x, y - 30);
    g.fill();
    g.fillStyle = '#f2f8ff';
    g.beginPath();
    g.moveTo(p.x - r * 0.62, y - 11);
    g.quadraticCurveTo(p.x - r * 0.2, y - 6, p.x, y - 11);
    g.quadraticCurveTo(p.x + r * 0.3, y - 5, p.x + r * 0.62, y - 11);
    g.lineTo(p.x, y - 30);
    g.fill();
  }
}

function house(g: Ctx, h: House, n: number): void {
  const mid = h.x + h.w / 2;
  const low = h.y + h.h;
  oval(g, 'rgba(70,95,130,0.25)', mid, low + 2, h.w * 0.58, 10);
  box(g, INK, h.x - 1, h.y - 1, h.w + 2, h.h + 2, 4);
  box(g, n % 2 ? '#a99f95' : '#b3a697', h.x + 1, h.y + 1, h.w - 2, h.h - 2, 3);
  for (const x of [h.x + 4, mid - 15, mid + 11, h.x + h.w - 8])
    box(g, '#77695c', x, h.y + 6, 4, h.h - 8, 0);
  // 닫힌 문과 안에서 널빤지를 댄 창. 새는 빛이 없다
  box(g, INK, mid - 11, low - 32, 22, 32, 2);
  box(g, '#6c5b4b', mid - 9, low - 30, 18, 29, 1);
  disc(g, mid + 5, low - 15, 1.5, '#d5c6ae');
  for (const x of [h.x + 10, h.x + h.w - 27]) {
    box(g, INK, x, low - 33, 17, 15, 1);
    box(g, '#3f4a5c', x + 1.5, low - 31.5, 14, 12, 0);
    line(g, '#8b7a67', 3, [
      [x + 1, low - 31],
      [x + 16, low - 20],
    ]);
    line(g, '#8b7a67', 3, [
      [x + 16, low - 31],
      [x + 1, low - 20],
    ]);
  }
  // 막힌 굴뚝: 짚뭉치를 쑤셔 넣고 돌로 눌렀다
  const cx = h.x + (n % 2 ? h.w - 20 : 20);
  box(g, INK, cx - 10, h.y - 50, 20, 34, 2);
  box(g, '#8d8378', cx - 8, h.y - 48, 16, 32, 1);
  // 눈을 인 지붕
  const roof = (k: number, color: string, up: number) => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(h.x - 15 * k, h.y + 9 - up);
    g.quadraticCurveTo(h.x - 2, h.y - 24 * k - up, h.x + 22, h.y - 29 * k - up);
    g.lineTo(h.x + h.w - 22, h.y - 29 * k - up);
    g.quadraticCurveTo(h.x + h.w + 2, h.y - 24 * k - up, h.x + h.w + 15 * k, h.y + 9 - up);
    g.quadraticCurveTo(mid, h.y + 16 - up, h.x - 15 * k, h.y + 9 - up);
    g.fill();
  };
  roof(1.06, INK, -1.5);
  roof(1, '#74685e', 0);
  roof(0.96, '#f3f8ff', 5);
  for (let i = 0; i < 6; i++) {
    const x = h.x - 4 + i * ((h.w + 8) / 5);
    const long = 7 + noise(x, h.y) * 9;
    g.fillStyle = '#cfe6fa';
    g.beginPath();
    g.moveTo(x - 2.6, h.y + 9);
    g.lineTo(x + 2.6, h.y + 9);
    g.lineTo(x, h.y + 9 + long);
    g.fill();
  }
  for (const [dx, dy, a] of [
    [-5, -53, -0.5],
    [1, -56, 0.1],
    [6, -53, 0.6],
  ] as const) {
    g.save();
    g.translate(cx + dx, h.y + dy);
    g.rotate(a);
    oval(g, INK, 0, 0, 6, 7.5);
    oval(g, '#c9ab69', 0, 0, 4.6, 6);
    g.restore();
  }
  oval(g, INK, cx, h.y - 61, 10, 6.5);
  oval(g, '#8f99a8', cx, h.y - 61, 8.4, 5);
  oval(g, '#eef5fc', cx, h.y - 64, 6.5, 2.4);
}

/** 꺼진 큰 화로: 재도 눈에 덮였다. 불씨 자리 셋이 비어 있다 */
function stove(g: Ctx): void {
  const { x, y, w, h } = STOVE;
  const mid = x + w / 2;
  oval(g, 'rgba(70,95,130,0.28)', mid, y + h + 2, w * 0.6, 10);
  for (const s of [-1, 1]) box(g, INK, mid + s * 24 - 5, y + h - 12, 10, 16, 3);
  g.fillStyle = INK;
  g.beginPath();
  g.ellipse(mid, y, w / 2 + 4, 17, 0, Math.PI, TAU);
  g.quadraticCurveTo(mid + w / 2, y + h + 4, mid, y + h + 4);
  g.quadraticCurveTo(mid - w / 2, y + h + 4, mid - w / 2 - 4, y);
  g.fill();
  g.fillStyle = '#626d7e';
  g.beginPath();
  g.moveTo(mid - w / 2, y);
  g.quadraticCurveTo(mid - w / 2 + 2, y + h, mid, y + h);
  g.quadraticCurveTo(mid + w / 2 - 2, y + h, mid + w / 2, y);
  g.fill();
  oval(g, '#7d899b', mid, y, w / 2, 14);
  oval(g, '#39424f', mid, y + 1, w / 2 - 6, 10);
  oval(g, '#eaf2fb', mid, y + 3, w / 2 - 12, 6.5);
  for (const dx of [-22, 0, 22]) {
    disc(g, mid + dx, y + 20, 6.2, INK);
    disc(g, mid + dx, y + 20.5, 4.4, '#1e2632');
  }
}

function ground(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e6eff8';
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) {
    const x = noise(i, 3) * W;
    const y = noise(7, i) * H;
    oval(g, i % 2 ? '#dce8f4' : '#f2f8ff', x, y, 14 + noise(i, i) * 30, 5 + noise(i, 9) * 8);
  }
  // 밟아 다진 길: 들어온 길에서 화로로, 화로에서 세 어귀로
  const hub = { x: 300, y: 380 };
  const ways: readonly (readonly (readonly [number, number])[])[] = [
    [
      [START.x, H],
      [350, 620],
      [250, 580],
      [236, 470],
      [hub.x, hub.y],
    ],
    [
      [hub.x, hub.y],
      [180, 360],
      [60, 384],
      [0, 384],
    ],
    [
      [hub.x, hub.y],
      [300, 250],
      [450, 226],
      [516, 110],
      [530, 0],
    ],
    [
      [hub.x, hub.y],
      [450, 372],
      [550, 410],
      [640, 490],
      [W, 490],
    ],
  ];
  for (const [color, wide] of [
    ['#cbd9e8', 42],
    ['#d5e1ee', 32],
  ] as const)
    for (const way of ways) {
      g.strokeStyle = color;
      g.lineWidth = wide;
      g.lineCap = g.lineJoin = 'round';
      g.beginPath();
      g.moveTo(way[0]![0], way[0]![1]);
      for (let i = 1; i < way.length - 1; i++) {
        const [a, b] = [way[i]!, way[i + 1]!];
        g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      }
      g.lineTo(way.at(-1)![0], way.at(-1)![1]);
      g.stroke();
    }
  const { x, y, rx, ry } = POND;
  oval(g, '#f8fcff', x, y, rx + 12, ry + 9);
  oval(g, '#9dbdd8', x, y + 2, rx + 2, ry + 2);
  oval(g, '#8fc0e0', x, y, rx, ry);
  oval(g, '#a5d1ec', x - 8, y - 8, rx - 22, ry - 16);
  for (const [dx, dy, s] of [
    [-70, -14, 1],
    [-20, 24, 0.8],
    [44, -24, 1],
    [66, 20, 0.7],
  ] as const)
    line(g, 'rgba(255,255,255,0.75)', 3, [
      [x + dx, y + dy],
      [x + dx + 20 * s, y + dy - 14 * s],
    ]);
  return c;
}

/** 못 밑을 지나가는 커다란 빛. 얼음이 걸러 흐릿하다 */
function below(g: Ctx, k: number, now: number): void {
  const { x, y, rx, ry } = POND;
  g.save();
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, TAU);
  g.clip();
  g.fillStyle = `rgba(20,42,78,${(0.5 * Math.min(1, k * 6, (1 - k) * 6)).toFixed(3)})`;
  g.fillRect(x - rx, y - ry, rx * 2, ry * 2);
  const at = x - rx - 130 + k * (rx * 2 + 260);
  const sway = Math.sin(now / 190) * 9;
  // 몸은 못보다 길다
  g.fillStyle = 'rgba(190,226,255,0.3)';
  g.beginPath();
  g.ellipse(at, y + sway * 0.3, 128, 42, 0, 0, TAU);
  g.moveTo(at - 110, y);
  g.lineTo(at - 176, y - 40 + sway);
  g.lineTo(at - 158, y + sway * 0.5);
  g.lineTo(at - 176, y + 40 + sway);
  g.fill();
  const c = g.createRadialGradient(at, y, 4, at, y, 96);
  c.addColorStop(0, 'rgba(255,238,170,1)');
  c.addColorStop(0.35, 'rgba(255,170,70,0.85)');
  c.addColorStop(1, 'rgba(255,120,40,0)');
  g.fillStyle = c;
  g.fillRect(x - rx, y - ry, rx * 2, ry * 2);
  disc(g, at + 96, y - 12, 9, 'rgba(12,24,48,0.75)');
  g.restore();
}

const CRACKS: readonly (readonly (readonly [number, number])[])[] = [
  [
    [-112, 10],
    [-60, -6],
    [-34, 14],
    [18, -4],
    [52, 16],
    [110, 2],
  ],
  [
    [-34, 14],
    [-48, 44],
  ],
  [
    [18, -4],
    [6, -44],
  ],
  [
    [52, 16],
    [74, 42],
  ],
];
function cracks(g: Ctx, k: number): void {
  for (const [i, pts] of CRACKS.entries()) {
    const n = Math.ceil(pts.length * Math.min(1, k * 1.6 - (i ? 0.5 : 0)));
    if (n < 2) continue;
    const at = pts.slice(0, n).map(([x, y]) => [POND.x + x, POND.y + y] as const);
    line(g, '#3d6f97', i ? 3 : 5, at);
    line(g, '#ffffff', i ? 1.4 : 2.2, at);
  }
}

export function drawTwig(g: Ctx, x: number, y: number, k = 1): void {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  const pts = [
    [-15, 4],
    [0, 0],
    [15, -6],
  ] as const;
  const arm = [
    [0, 0],
    [7, 8],
  ] as const;
  for (const [color, wide] of [
    ['#3a2718', 7.5],
    ['#a06c3c', 4],
  ] as const) {
    line(g, color, wide, pts);
    line(g, color, wide * 0.8, arm);
  }
  g.restore();
}

function campfire(g: Ctx, s: TownLook): void {
  const { x } = HEARTH;
  const y = HEARTH.y + 2;
  if (s.fire > 0 || s.smoke > 0) oval(g, '#8f9aa5', x, y + 3, 27, 10);
  for (const a of [-0.35, 0.35, 1.2]) {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    drawTwig(g, 0, 0, s.smoke > 0 ? 0.75 : 0.95);
    g.restore();
  }
  if (s.fire > 0)
    for (const [r, color] of [
      [13, '#f0622a'],
      [9, '#ffa63d'],
      [5, '#ffe98a'],
    ] as const) {
      const w = s.calm ? 0 : Math.sin(s.now / 80 + r) * 2.5;
      const high = r * 3 * s.fire;
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(x - r, y);
      g.quadraticCurveTo(x - r, y - high * 0.5, x + w, y - high);
      g.quadraticCurveTo(x + r, y - high * 0.5, x + r, y);
      g.quadraticCurveTo(x, y + r * 0.5, x - r, y);
      g.fill();
    }
  if (s.smoke > 0)
    for (let i = 0; i < 4; i++) {
      const k = (s.now / 2200 + i / 4) % 1;
      disc(
        g,
        x + Math.sin(k * 5 + i) * 8,
        y - 8 - k * 46,
        4 + k * 8,
        `rgba(200,210,224,${(0.5 * (1 - k) * s.smoke).toFixed(3)})`,
      );
    }
}

export function createRimeTown() {
  let base: HTMLCanvasElement | null = null;

  function draw(g: Ctx, view: StageView, cam: Point, s: TownLook) {
    const rect = { x: cam.x, y: cam.y, w: view.width, h: view.height };
    const now = s.calm ? 0 : s.now;
    g.save();
    g.translate(-cam.x, -cam.y);
    g.drawImage((base ??= ground()), 0, 0);
    if (s.under >= 0 && s.under < 1) below(g, s.under, s.now);
    if (s.crack > 0) cracks(g, s.crack);
    const items: { y: number; draw(): void }[] = [];
    for (const p of PINES) items.push({ y: p.y, draw: () => pine(g, p) });
    for (const [i, h] of HOUSES.entries()) items.push({ y: h.y + h.h, draw: () => house(g, h, i) });
    items.push({ y: STOVE.y + STOVE.h, draw: () => stove(g) });
    for (const r of ROADS) {
      const { x, y } = r.sign;
      items.push({
        y,
        draw() {
          const name = s.roads[r.id]!;
          const wide = 22 + name.length * 9;
          box(g, INK, x - 4, y - 30, 8, 32, 2);
          box(g, '#8a6a4a', x - 2.5, y - 29, 5, 30, 1);
          box(g, INK, x - wide / 2, y - 47, wide, 23, 4);
          box(g, '#c19a6b', x - wide / 2 + 2, y - 45, wide - 4, 19, 3);
          box(g, '#f4f9ff', x - wide / 2, y - 50, wide, 6, 3);
          textAt(g, name, x, y - 34, 11, '#3b2a1e', false);
        },
      });
    }
    for (const t of s.twigs)
      items.push({
        y: t.y,
        draw() {
          const k = (now / 900) % 1;
          g.strokeStyle = `rgba(255,190,60,${(0.9 * (1 - k)).toFixed(3)})`;
          g.lineWidth = 3;
          g.beginPath();
          g.ellipse(t.x, t.y, 16 + k * 14, 8 + k * 7, 0, 0, TAU);
          g.stroke();
          drawTwig(g, t.x, t.y, 1.15);
        },
      });
    if (s.pile) items.push({ y: HEARTH.y, draw: () => campfire(g, s) });
    const body = (p: Point, hop: number, k: number, show: () => void) => () => {
      shadow(g, p.x, p.y + FEET, 11 * k);
      g.save();
      g.translate(p.x, p.y - hop + FEET * (1 - k));
      g.scale(k, k);
      show();
      g.restore();
    };
    for (const f of s.folk) {
      const who = PEOPLE.find((p) => p.id === f.id)!;
      items.push({
        y: f.y + FEET,
        draw: body(f, f.hop, who.k ?? 1, () =>
          drawFigure(g, who.look, { look: f.face, step: f.step }),
        ),
      });
    }
    items.push({
      y: s.rime.y + FEET,
      draw: body(s.rime, 0, 1, () =>
        drawRime(g, s.now, {
          face: s.rime.face,
          step: s.rime.moving ? Math.sin(s.now / 65) : 0,
        }),
      ),
    });
    items.push({
      y: s.me.y + FEET,
      draw: body(s.me, 0, 1, () =>
        drawFigure(g, HERO, {
          look: s.me.face,
          step: s.me.moving ? Math.sin(s.now / 65) : 0,
          back: s.me.back && s.me.moving,
        }),
      ),
    });
    const { pup } = s;
    items.push({
      y: pup.y + FEET + 0.5,
      draw() {
        const shiver = pup.cold && !s.calm ? Math.sin(s.now / 24) * 1.1 : 0;
        const leap = pup.joy && !s.calm ? Math.abs(Math.sin(s.now / 150)) * 9 : 0;
        drawPup(g, 'friend', pup.x + shiver, pup.y + FEET - leap, pup.moving ? s.now : now, {
          face: pup.face,
          moving: pup.moving,
          sit: pup.sit,
          k: PUP_K,
          nod: pup.cold ? 0.35 : 0,
        });
      },
    });
    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.draw();
    night(g, rect, s);
    flakes(g, rect, now, Math.round((rect.w * rect.h) / 5200), 1);
    if (s.tag) drawNameTag(g, s.tag.name, null, s.tag.x, s.tag.y - 37, s.now);
    if (s.bark) drawBubble(g, s.bark, pup.x, pup.y - 16, rect);
    if (s.talk) drawBubble(g, s.talk.text, s.talk.who.x, s.talk.who.y - 30, rect);
    g.restore();
  }

  /** 어두워지는 저녁. 불이 있으면 그 둘레만 환하다 */
  function night(g: Ctx, r: { x: number; y: number; w: number; h: number }, s: TownLook) {
    const k = 0.1 + s.dusk * 0.55;
    const under = s.under > 0 && s.under < 1 ? Math.sin(s.under * Math.PI) * 0.6 : 0;
    const lit = Math.max(s.fire, under);
    const flick = s.calm ? 0 : Math.sin(s.now / 90) * 5;
    const pool = (stops: readonly (readonly [number, string])[]) => {
      const [x, y] = [HEARTH.x, HEARTH.y - 12];
      const c = g.createRadialGradient(x, y, 6, x, y, 60 + 130 * lit + flick);
      for (const [at, color] of stops) c.addColorStop(at, color);
      g.fillStyle = c;
      g.fillRect(r.x - 20, r.y - 20, r.w + 40, r.h + 40);
    };
    const dark = (a: number) => `rgba(18,30,66,${a.toFixed(3)})`;
    pool([
      [0, dark(k * (1 - lit * 0.9))],
      [0.5, dark(k * (1 - lit * 0.65))],
      [1, dark(k)],
    ]);
    if (lit > 0)
      pool([
        [0, `rgba(255,160,60,${(0.5 * lit).toFixed(3)})`],
        [0.5, `rgba(240,130,60,${(0.26 * lit).toFixed(3)})`],
        [1, 'rgba(240,130,60,0)'],
      ]);
  }

  return { draw };
}
