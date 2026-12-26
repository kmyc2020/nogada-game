/**
 * 넋의 짓이 남기는 그림(M9-104 §6): 손에 든 무기, 엄니·혀·물길, 모으는 자국.
 * 뒷마당·빈터와 보스 싸움이 함께 쓴다. 규칙은 모른다
 */
import {
  HANDS,
  SCALE,
  TONGUE,
  TUSK,
  type Deed,
  type HandId,
  type Point,
  type SoulId,
  type Stream,
} from '../../core/souls';
import type { Ctx } from '../../gfx/figure';
import { disc, textAt } from '../duel/draw';

const TAU = Math.PI * 2;

const INK = '#3b2a1e';
export const BLUE = '#58b8ff';
const GHOST = '#7fd4ff';
const TONGUE_C = '#ff8fa0';
export const SOUL_COLOR: Record<SoulId, string> = {
  tusk: '#7fd4ff',
  tongue: '#ff8fa0',
  scale: '#63e6be',
};

/** 무기 하나. 손잡이가 (0,0), 끝이 오른쪽 */
export function drawArm(g: Ctx, hand: HandId, soul: SoulId, k = 1): void {
  g.save();
  g.scale(k, k);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const line = (color: string, w: number, x0: number, x1: number) => {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x0, 0);
    g.lineTo(x1, 0);
    g.stroke();
  };
  const glow = SOUL_COLOR[soul];
  if (hand === 'sword') {
    line(INK, 9, 2, 32);
    line('#dfe7ee', 5, 3, 31);
    line(glow, 2, 6, 27);
    line(INK, 6, -7, 1);
    g.strokeStyle = '#c98a2b';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(2, -7);
    g.lineTo(2, 7);
    g.stroke();
  } else if (hand === 'spear') {
    line(INK, 6.5, -16, 34);
    line('#a9713f', 3.5, -16, 34);
    g.fillStyle = glow;
    g.strokeStyle = INK;
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(49, 0);
    g.quadraticCurveTo(36, -9, 31, 0);
    g.quadraticCurveTo(36, 9, 49, 0);
    g.fill();
    g.stroke();
  } else {
    line(INK, 7, -8, 8);
    line('#7a5230', 4, -8, 8);
    g.fillStyle = '#4aa58c';
    g.strokeStyle = INK;
    g.lineWidth = 2.4;
    g.beginPath();
    g.roundRect(7, -9, 28, 18, 8);
    g.fill();
    g.stroke();
    g.strokeStyle = glow;
    g.lineWidth = 2;
    for (const x of [14, 21, 28]) {
      g.beginPath();
      g.arc(x, 0, 5, -1.2, 1.2);
      g.stroke();
    }
  }
  g.restore();
}
/** 물길: 옅은 파랑에 흰 물결이 끝 쪽으로 흐른다 */
export function drawStream(g: Ctx, s: Stream, t: number, now: number): void {
  if (s.path.length < 2) return;
  const age = Math.min(1, (t - s.at) / 180);
  const fade = Math.min(1, Math.max(0, (s.until - t) / 500));
  const n = Math.max(2, Math.ceil(s.path.length * age));
  const line = (color: string, w: number, off = 0) => {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const p = s.path[i]!;
      const q = s.path[Math.min(i + 1, s.path.length - 1)]!;
      const o =
        i + 1 < s.path.length
          ? q
          : { x: p.x * 2 - s.path[i - 1]!.x, y: p.y * 2 - s.path[i - 1]!.y };
      const a = Math.atan2(o.y - p.y, o.x - p.x) + Math.PI / 2;
      g.lineTo(p.x + Math.cos(a) * off, p.y + Math.sin(a) * off);
    }
    g.stroke();
  };
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.globalAlpha = fade;
  line('rgba(255,255,255,0.75)', s.width + 6);
  line('#74c7f2', s.width);
  line('#a5dcf7', s.width * 0.55);
  g.setLineDash([16, 20]);
  g.lineDashOffset = -now / 4;
  for (const off of [-s.width * 0.28, 0, s.width * 0.28]) line('rgba(255,255,255,0.9)', 3, off);
  g.setLineDash([]);
  const end = s.path[n - 1]!;
  disc(g, end.x, end.y, s.width * 0.5 + Math.sin(now / 90) * 2, 'rgba(255,255,255,0.45)');
  g.restore();
}

/** 모으는 동안: 떼면 어디로 갈지 */
export function drawCharge(
  g: Ctx,
  s: { id: SoulId; hand: HandId },
  me: Point,
  dir: number,
  q: number,
): void {
  const full = q >= 1;
  const { reach, size } = HANDS[s.hand];
  g.save();
  g.translate(me.x, me.y);
  g.rotate(dir);
  g.globalAlpha = full ? 1 : 0.55;
  if (s.id === 'tusk') {
    const far = TUSK.far * reach * Math.min(1, q);
    const half = TUSK.half * size;
    g.fillStyle = full ? 'rgba(88,184,255,0.34)' : 'rgba(255,255,255,0.22)';
    g.beginPath();
    g.moveTo(12, -half);
    g.lineTo(far - 16, -half);
    g.lineTo(far, 0);
    g.lineTo(far - 16, half);
    g.lineTo(12, half);
    g.fill();
  } else if (s.id === 'tongue') {
    const far = TONGUE.far * (s.hand === 'spear' ? reach : 1);
    for (let i = 1; i <= 7; i++)
      disc(g, 14 + ((far - 14) * i * Math.min(1, q)) / 7, 0, i === 7 ? 8 : 4.5, TONGUE_C);
  } else {
    const far = SCALE.far * reach * Math.min(1, q);
    g.fillStyle = full ? 'rgba(116,199,242,0.5)' : 'rgba(255,255,255,0.22)';
    g.beginPath();
    g.roundRect(8, (-SCALE.width * size) / 2, Math.max(1, far - 8), SCALE.width * size, 18);
    g.fill();
  }
  g.restore();
  g.strokeStyle = full ? BLUE : 'rgba(255,255,255,0.75)';
  g.lineWidth = full ? 5 : 3.5;
  g.beginPath();
  g.arc(me.x, me.y, 24, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, q));
  g.stroke();
}

/** 짓을 하는 동안 내 몸 둘레의 자국. 나보다 먼저(뒤) 그린다 */
export function drawDeedUnder(g: Ctx, d: Deed, me: Point, now: number): void {
  if (d.soul === 'tusk' && (d.stage === 'go' || d.stage === 'slash')) {
    const long = Math.min(130, d.stage === 'slash' ? 80 : d.gone);
    g.save();
    g.translate(me.x, me.y);
    g.rotate(d.dir);
    for (const [i, y] of [-17, -6, 6, 17].entries()) {
      g.strokeStyle = i % 2 ? 'rgba(255,255,255,0.7)' : 'rgba(127,212,255,0.75)';
      g.lineWidth = 5 - (i % 2) * 2;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(-14, y);
      g.lineTo(-14 - long * (0.65 + ((i * 7 + Math.floor(now / 40)) % 5) / 12), y * 1.15);
      g.stroke();
    }
    g.restore();
  }
}
/** 나보다 위에 그리는 자국 */
export function drawDeedOver(g: Ctx, d: Deed, me: Point, now: number): void {
  if (d.soul === 'tusk') {
    if (d.stage === 'flop') return stars(g, me, now);
    if (d.stage !== 'go') return;
    g.save();
    g.translate(me.x, me.y - 3);
    g.rotate(d.dir);
    g.globalAlpha = 0.5;
    g.fillStyle = GHOST;
    g.beginPath();
    g.ellipse(4, 0, 27, 23, 0, 0, TAU);
    g.fill();
    g.globalAlpha = 0.95;
    drawTusks(g, 17, 28);
    g.restore();
    return;
  }
  if (d.soul !== 'tongue') return;
  const l = d.line!;
  if (d.stage === 'hold') {
    // 볼이 불룩
    for (const s of [-1, 1]) disc(g, me.x + s * 10, me.y - 14, 6.5, '#ffc2b0');
    return ribbon(g, me, d.dir, 24, 7, 0, now);
  }
  if (d.stage === 'flop') return ribbon(g, me, d.dir, 46, 5, 9, now);
  if (d.stage !== 'go') return;
  const from = { x: me.x, y: me.y - 8 };
  let to: Point = l.tip;
  // 끌려오는 동안은 문 것까지
  if (l.stage === 'reel') to = l.pulled;
  const dir = Math.atan2(to.y - from.y, to.x - from.x);
  ribbon(g, from, dir, Math.hypot(to.x - from.x, to.y - from.y), l.stage === 'out' ? 5 : 9, 0, now);
}
/** 엄니 둘. 오른쪽을 보고 */
export function drawTusks(g: Ctx, y: number, long: number): void {
  for (const s of [-1, 1]) {
    g.fillStyle = '#f2fbff';
    g.strokeStyle = '#2b7fb8';
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(8, s * (y - 7));
    g.quadraticCurveTo(12 + long * 0.75, s * (y + 9), 12 + long, s * (y - 9));
    g.quadraticCurveTo(12 + long * 0.45, s * (y - 1), 10, s * (y - 13));
    g.closePath();
    g.fill();
    g.stroke();
  }
}
/** 혀 한 줄: 끝이 둥글다. limp면 바닥에 늘어져 물결친다 */
function ribbon(
  g: Ctx,
  from: Point,
  dir: number,
  long: number,
  wide: number,
  limp: number,
  now: number,
): void {
  g.save();
  g.translate(from.x, from.y);
  g.rotate(dir);
  g.lineCap = 'round';
  for (const [color, w] of [
    ['#a8324a', wide + 4],
    [TONGUE_C, wide],
    ['#ffc4cd', wide * 0.35],
  ] as const) {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(0, 0);
    for (let i = 1; i <= 8; i++)
      g.lineTo((long * i) / 8, limp ? Math.sin(i * 1.3 + now / 90) * limp * (i / 8) : 0);
    g.stroke();
  }
  const end = limp ? Math.sin(8 * 1.3 + now / 90) * limp : 0;
  disc(g, long, end, wide * 0.5 + 6, '#a8324a');
  disc(g, long, end, wide * 0.5 + 4, TONGUE_C);
  g.restore();
}
export function stars(g: Ctx, at: Point, now: number): void {
  for (let i = 0; i < 3; i++) {
    const a = now / 160 + (i * TAU) / 3;
    textAt(g, '★', at.x + Math.cos(a) * 17, at.y - 30 + Math.sin(a) * 5, 15, '#ffd43b', false);
  }
}
