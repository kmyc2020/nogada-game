/** 용의 숨결의 그림(M9-80b): 고개를 돌리는 다 자란 용, 숨결 줄기, 유리가 된 땅, 깨지는 달, 단추에 뜨는 용의 눈 */
import { cue } from '../../audio/cue';
import { BREATH, firePhase } from '../../core/breath';
import { ARENA, type DuelEvent, type DuelState, type Spot } from '../../core/duel';
import type { Mate } from '../../core/duelMate';
import { shadow, type Ctx } from '../../gfx/figure';
import { drawPet } from '../../gfx/pet';
import { disc } from '../duel/draw';

const TAU = Math.PI * 2;
const JADE = '#20c997';
const MOON = '#8ea2ff';
const GLASS_MS = 6000;
const BREAK_MS = 750;
const EYE_MS = 300;
/** 싸움터에서의 크기 */
const SIZE = 0.88;

export function hearBreath(e: DuelEvent, form = 3): boolean {
  switch (e.type) {
    case 'breathIn':
      cue('dash', -7);
      return true;
    case 'breathOut':
      // 어린 용은 재채기다
      if (form < 2) cue('bubble', form ? -4 : 3);
      else cue('roar', form < 3 ? 4 : 0);
      return true;
    case 'breathHit':
      if (!e.miss) cue('hit', -8 + e.n);
      return true;
    case 'breathEnd':
      cue('blast');
      if (e.with !== null) {
        cue('bell', 12);
        cue('crack', 5);
      }
      return true;
    case 'breathEye':
      cue('good', -5);
      return true;
    default:
      return false;
  }
}
/** top: 최종진화한 용 */
export function feelBreath(e: DuelEvent, top: boolean): { stop: number; shake: number } | null {
  if (e.type === 'breathOut') return top ? { stop: 90, shake: 14 } : { stop: 40, shake: 8 };
  if (e.type === 'breathHit') return { stop: 0, shake: e.miss ? 2 : top ? 10 : 5 };
  if (e.type === 'breathEnd') {
    if (top) return e.with === null ? { stop: 260, shake: 20 } : { stop: 340, shake: 26 };
    return e.with === null ? { stop: 150, shake: 12 } : { stop: 250, shake: 18 };
  }
  return null;
}

export interface DragonPose {
  /** 땅에서 뜬 높이. 그림자는 땅에 남는다 */
  lift?: number;
  /** 몸이 보는 쪽과 고개가 보는 쪽(오른쪽이면 양수) */
  face?: number;
  head?: number;
  /** 고개의 기울기(아래가 양수) */
  tilt?: number;
  /** 목에 모인 빛 0~1 */
  glow?: number;
  tint?: string;
  /** 벌린 입 0~1 */
  mouth?: number;
  /** 고개를 숙임 0~1 */
  bow?: number;
  /** 눈을 감음 0~1 */
  shut?: number;
  moving?: boolean;
  /** 붙잡힌 수염 끝(용의 자리에서 본, 크기를 곱하기 전) */
  whisker?: Spot | null;
  /** 최종진화(하늘을 두른 용): 몸이 둘레를 감고, 머리 위에 구슬이 돈다 */
  top?: boolean;
  k?: number;
}

/** 고개의 자리(발밑에서, 크기를 곱하기 전) */
const headAt = (bow: number): Spot => ({ x: 13 + bow * 13, y: -43 + bow * 25 });

/** 등뼈: 꼬리에서 목까지 */
function spine(now: number, neck: Spot): { x: number; y: number; r: number }[] {
  const w = (i: number) => Math.sin(now / 300 - i * 0.9) * 2;
  const p = [
    [-37, -21 + w(0) * 1.6, 1.6],
    [-32, -9 + w(1), 3.6],
    [-21, -6 + w(2), 6],
    [-11, -14 + w(3) * 0.6, 8],
    [0, -14, 9],
    [8, -21, 8.4],
    [(8 + neck.x) / 2 + 2, (-21 + neck.y) / 2 - 1, 7],
    [neck.x - 3, neck.y + 5, 6.2],
  ] as const;
  const out: { x: number; y: number; r: number }[] = [];
  const at = (i: number) => p[Math.max(0, Math.min(p.length - 1, i))]!;
  for (let i = 0; i < p.length - 1; i++)
    for (let t = 0; t < 1; t += 0.2) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      const mix = (n: 0 | 1 | 2) =>
        0.5 *
        (2 * b[n] +
          (c[n] - a[n]) * t +
          (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t +
          (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t);
      out.push({ x: mix(0), y: mix(1), r: Math.max(1, mix(2)) });
    }
  return out;
}

const blob = (g: Ctx, color: string, x: number, y: number, rx: number, ry: number, a = 0) => {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, a, 0, TAU);
  g.fill();
};
function stroke(g: Ctx, color: string, width: number, pts: readonly number[]): void {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(pts[0]!, pts[1]!);
  if (pts.length === 6) g.quadraticCurveTo(pts[2]!, pts[3]!, pts[4]!, pts[5]!);
  else for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i]!, pts[i + 1]!);
  g.stroke();
}

/** 고개. (0, 0)이 한가운데이고 오른쪽을 본다 */
export function drawDragonHead(
  g: Ctx,
  now: number,
  { mouth = 0, shut = 0, glow = 0, tint = JADE }: DragonPose = {},
  bare = false,
): void {
  const ink = '#075e46';
  const sway = Math.sin(now / 240) * 1.6;
  // 갈기: 해의 빛깔과 달의 빛깔이 번갈아
  for (const [i, c] of ['#ffa94d', '#b197fc', '#ffd43b', '#9775fa', '#ffa94d'].entries()) {
    const a = 2.1 + i * 0.52;
    const far = 18 + Math.sin(now / 200 + i) * 1.4;
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(Math.cos(a - 0.34) * 8, Math.sin(a - 0.34) * 8);
    g.lineTo(-3 + Math.cos(a) * far, Math.sin(a) * far);
    g.lineTo(Math.cos(a + 0.34) * 8, Math.sin(a + 0.34) * 8);
    g.fill();
  }
  // 갈라진 뿔
  for (const [x, lean] of [
    [2, 0],
    [-4, -4],
  ] as const)
    for (const [c, w] of [
      ['#a8731a', 4.4],
      ['#ffe066', 2.6],
    ] as const) {
      stroke(g, c, w, [x, -7, x - 1 + lean, -15, x - 6 + lean, -21]);
      stroke(g, c, w * 0.8, [x - 1 + lean * 0.6, -13, x + 4 + lean, -18]);
    }
  // 아래턱
  const drop = mouth * 6.5;
  g.save();
  g.translate(2, 5);
  g.rotate(mouth * 0.42);
  blob(g, ink, 6, 1.4, 9.8, 4.8);
  blob(g, '#96f2d7', 6, 1.2, 8.4, 3.5);
  g.restore();
  if (mouth > 0.05) {
    g.fillStyle = '#7a1f3d';
    g.beginPath();
    g.moveTo(3, 3);
    g.lineTo(17, 3);
    g.lineTo(14, 4 + drop);
    g.lineTo(4, 5 + drop * 0.5);
    g.fill();
    if (glow > 0) disc(g, 12, 4 + drop * 0.4, 5.5 * glow, '#f1fff9');
  }
  // 머리와 주둥이
  blob(g, ink, 0, -1, 12.2, 10.8);
  blob(g, ink, 11, 1, 8.6, 6);
  blob(g, JADE, 0, -1, 10.8, 9.4);
  blob(g, JADE, 11, 1, 7.2, 4.7);
  blob(g, '#96f2d7', 12.4, 2.4, 5.4, 2.8);
  blob(g, '#63e6be', -1, -6, 6, 2.6, -0.2);
  blob(g, ink, 16.2, -0.6, 0.9, 1.1);
  stroke(g, ink, 1, [17, 4, 12, 5.4, 6, 4.6]);
  g.fillStyle = '#ffffff';
  for (const x of [14.4, 9.6]) {
    g.beginPath();
    g.moveTo(x - 1.2, 4.6);
    g.lineTo(x + 1.2, 4.6);
    g.lineTo(x, 7.4);
    g.fill();
  }
  // 눈: 세로 눈동자. 단추에 뜨는 눈과 같다
  if (shut > 0.6) stroke(g, ink, 1.6, [0.4, -2.4, 3.4, -5.2, 6.6, -2.4]);
  else {
    blob(g, ink, 3.6, -3, 4.3, 4.6);
    blob(g, '#ffe066', 3.6, -3, 3.2, 3.5 * (1 - shut));
    blob(g, '#1f1712', 4.2, -3, 1, 2.9 * (1 - shut));
    disc(g, 5.2, -4.6, 0.9, '#ffffff');
  }
  stroke(g, ink, 1.8, [-0.6, -7.6, 3, -9.4, 7.6, -7]);
  blob(g, 'rgba(255,150,150,0.75)', -2.4, 3, 2.5, 1.6);
  // 앞 수염
  if (!bare) stroke(g, '#fff3bf', 1.3, [15, 3, 22, 3 + sway, 27, 9 + sway]);
  if (glow > 0) {
    g.globalAlpha = 0.25 * glow;
    disc(g, 10, 4, 15, tint);
    g.globalAlpha = 1;
  }
}

/** 제 몸이 둘레를 한 바퀴 감고 돈다. 뒤쪽 반은 몸보다 먼저, 앞쪽 반은 나중에 */
function drawCoil(g: Ctx, now: number, back: boolean): void {
  const many = 26;
  const turnBy = now / 900;
  const at = (i: number, grow: number) => {
    const a = (i / many) * TAU * 0.86 + turnBy;
    return {
      x: Math.cos(a) * 35,
      y: -15 + Math.sin(a) * 10 + Math.sin(now / 260 + i * 0.5) * 1.4,
      r: 1.6 + 4 * Math.sin(Math.PI * Math.min(1, (i + 2) / (many * 0.8))) ** 0.7 + grow,
      front: Math.sin(a) > 0,
    };
  };
  for (const [grow, tones] of [
    [1.5, ['#075e46', '#075e46']],
    [0, [JADE, '#ffd43b']],
  ] as const)
    for (let i = 0; i < many; i++) {
      const p = at(i, grow);
      if (p.front !== back) disc(g, p.x, p.y, Math.max(1, p.r || 1), tones[i % 5 === 0 ? 1 : 0]);
    }
}

/** 머리 위에서 도는 여의주 */
function drawPearl(g: Ctx, neck: Spot, now: number, tint: string): void {
  const a = now / 420;
  const x = neck.x + Math.cos(a) * 13;
  const y = neck.y - 27 + Math.sin(a) * 4;
  g.save();
  g.globalAlpha *= 0.35;
  disc(g, x, y, 11 + Math.sin(now / 130) * 1.5, tint);
  g.restore();
  disc(g, x, y, 6.4, '#e59a00');
  disc(g, x, y, 5.2, '#fff3bf');
  disc(g, x - 1.6, y - 1.8, 1.8, '#ffffff');
}

export const STRIKE_MS = 300;
/** 초전설이 문 자국: 용은 발톱 세 줄, 토끼는 공이가 찍은 초승달. k 0~1 */
export function drawStrike(
  g: Ctx,
  { x, y, side }: { x: number; y: number; side: number },
  r: number,
  k: number,
  look: 'claw' | 'moon',
  top: boolean,
): void {
  if (k >= 1) return;
  const big = (r + 10) * (top ? 1.45 : 1.1);
  g.save();
  g.translate(x, y - 4);
  g.scale(-side, 1);
  g.globalAlpha = Math.min(1, (1 - k) * 2);
  g.lineCap = 'round';
  if (look === 'claw') {
    // 위에서 비스듬히 그어 내린다. 가운데가 굵고 끝이 가늘다
    const reach = Math.min(1, k * 4);
    for (const lane of top ? [-1.5, -0.5, 0.5, 1.5] : [-1, 0, 1])
      for (const [color, wide] of [
        ['#075e46', 11],
        ['#63e6be', 7],
        ['#ffffff', 3.4],
      ] as const) {
        const w = (wide * (top ? 1.3 : 1) * (1 - k * 0.6)) / 2;
        const [ax, ay] = [-big * 0.55 + lane * 13, -big * 0.8];
        const [bx, by] = [ax + big * 1.1 * reach, ay + big * 1.6 * reach];
        g.fillStyle = color;
        g.beginPath();
        g.moveTo(ax, ay);
        g.quadraticCurveTo((ax + bx) / 2 + w * 2 + 7, (ay + by) / 2 - w, bx, by);
        g.quadraticCurveTo((ax + bx) / 2 - w * 2 + 7, (ay + by) / 2 + w, ax, ay);
        g.fill();
      }
  } else {
    const far = big * (0.55 + 0.6 * k);
    for (const [color, wide] of [
      ['#5b6cb8', top ? 12 : 8],
      ['#dbe4ff', top ? 7 : 4],
    ] as const) {
      g.strokeStyle = color;
      g.lineWidth = wide * (1 - k * 0.7);
      g.beginPath();
      g.arc(0, 0, far, -1.15, 1.15);
      g.stroke();
    }
  }
  g.restore();
}

/** 해와 달의 날개를 단 용. (x, y)는 발밑. 땅에 발이 안 닿는다 */
export function drawSkyDragon(g: Ctx, x: number, y: number, now: number, o: DragonPose = {}): void {
  const { face = 1, head = face, tilt = 0, glow = 0, tint = JADE, bow = 0, k = 1 } = o;
  const side = face >= 0 ? 1 : -1;
  const float = 4 + Math.sin(now / 380) * 2 + (o.moving ? 3 : 0);
  g.globalAlpha *= 0.7;
  shadow(g, x, y, 24 * k);
  g.globalAlpha /= 0.7;
  g.save();
  g.translate(x, y - float * k - (o.lift ?? 0));
  g.scale(k * side, k);
  const neck = headAt(bow);
  if (o.top) drawCoil(g, now, true);
  const bones = spine(now, neck);
  const ink = '#075e46';
  const flap = Math.sin(now / (o.moving ? 110 : 280));
  /** 날개 하나. 뒤는 달, 앞은 해 */
  const wing = (wx: number, wy: number, size: number, tones: readonly string[]) => {
    for (const [i, c] of tones.entries()) {
      const s = size * (1 - i * 0.27);
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(wx, wy);
      g.quadraticCurveTo(
        wx - s * 0.2,
        wy - s * (0.8 + flap * 0.2),
        wx - s,
        wy - s * (0.95 + flap * 0.3),
      );
      g.quadraticCurveTo(wx - s * 0.82, wy - s * 0.5, wx - s * 0.96, wy - s * (0.32 + flap * 0.1));
      g.quadraticCurveTo(wx - s * 0.6, wy - s * 0.2, wx - s * 0.62, wy + s * 0.05);
      g.quadraticCurveTo(wx - s * 0.3, wy - s * 0.02, wx, wy);
      g.fill();
    }
  };
  wing(8, -22, 31, ['#5f4bb6', '#b197fc', '#e5dbff']);
  // 꼬리 끝의 술
  const tail = bones[0]!;
  for (const [i, c] of ['#ffa94d', '#ffd43b', '#b197fc'].entries()) {
    const a = -2.5 + i * 0.6 + Math.sin(now / 260 + i) * 0.15;
    stroke(g, c, 3.4, [tail.x, tail.y, tail.x + Math.cos(a) * 11, tail.y + Math.sin(a) * 11]);
  }
  // 등지느러미
  for (let i = 3; i < bones.length - 2; i += 3) {
    const b = bones[i]!;
    const n = bones[i + 1]!;
    const a = Math.atan2(n.y - b.y, n.x - b.x) - Math.PI / 2;
    const c = ['#ffa94d', '#b197fc', '#ffd43b'][(i / 3) % 3]!;
    stroke(g, c, 3, [
      b.x + Math.cos(a) * (b.r - 1),
      b.y + Math.sin(a) * (b.r - 1),
      b.x + Math.cos(a - 0.4) * (b.r + 5),
      b.y + Math.sin(a - 0.4) * (b.r + 5),
    ]);
  }
  const step = o.moving ? Math.sin(now / 80) * 3 : Math.sin(now / 420);
  const leg = (lx: number, ly: number, d: number) => {
    stroke(g, ink, 6, [lx, ly, lx + 1 + d, ly + 8]);
    stroke(g, '#12b886', 4, [lx, ly, lx + 1 + d, ly + 8]);
    for (const c of [-2, 1, 4])
      stroke(g, '#fff3bf', 1.4, [lx + 1 + d + c, ly + 9, lx + 2 + d + c, ly + 11]);
  };
  leg(-15, -7, -step);
  leg(6, -13, step);
  for (const b of bones) disc(g, b.x, b.y, b.r + 1.5, ink);
  for (const [i, b] of bones.entries()) disc(g, b.x, b.y, b.r, i % 4 < 2 ? JADE : '#1fbf90');
  // 배의 비늘
  for (let i = 4; i < bones.length - 1; i += 2) {
    const b = bones[i]!;
    const n = bones[i + 1]!;
    const a = Math.atan2(n.y - b.y, n.x - b.x);
    const q = a + Math.PI / 2;
    blob(
      g,
      '#c3fae8',
      b.x + Math.cos(q) * b.r * 0.5,
      b.y + Math.sin(q) * b.r * 0.5,
      2.4,
      b.r * 0.42,
      a,
    );
  }
  leg(-9, -8, step);
  leg(1, -9, -step);
  wing(3, -20, 27, ['#c26a12', '#ffa94d', '#fff3bf']);
  // 목에 모인 빛
  if (glow > 0) {
    const b = bones[bones.length - 5]!;
    const beat = 1 + Math.sin(now / 110) * 0.1;
    for (const [r, a, c] of [
      [20, 0.3, tint],
      [12, 0.55, tint],
      [6.5, 0.95, '#f1fff9'],
    ] as const) {
      g.globalAlpha = a * Math.min(1, glow * 1.3);
      disc(g, b.x + 1, b.y, r * (0.45 + 0.55 * glow) * beat, c);
    }
    g.globalAlpha = 1;
  }
  g.save();
  g.translate(neck.x, neck.y);
  const flip = (head >= 0 ? 1 : -1) * side;
  g.scale(flip, 1);
  g.rotate(tilt);
  drawDragonHead(g, now, o);
  g.restore();
  if (o.top) {
    drawCoil(g, now, false);
    drawPearl(g, neck, now, tint);
  }
  if (o.whisker) {
    const { x: wx, y: wy } = o.whisker;
    const from = { x: neck.x + 13, y: neck.y + 3 };
    stroke(g, '#fff3bf', 1.5, [
      from.x,
      from.y,
      (from.x + wx) / 2,
      Math.max(from.y, wy) + 3,
      wx,
      wy,
    ]);
  }
  g.restore();
}

/** 세로 눈동자의 노란 눈. open 0~1 */
export function drawSlitEye(g: Ctx, x: number, y: number, wide: number, open: number): void {
  if (open <= 0) return;
  const h = wide * 0.42 * open;
  g.save();
  g.translate(x, y);
  g.beginPath();
  g.moveTo(-wide / 2, 0);
  g.quadraticCurveTo(0, -h * 2, wide / 2, 0);
  g.quadraticCurveTo(0, h * 2, -wide / 2, 0);
  g.closePath();
  g.fillStyle = '#ffe066';
  g.fill();
  g.save();
  g.clip();
  disc(g, 0, 0, wide * 0.3, '#f59f00');
  blob(g, '#1f1712', 0, 0, wide * 0.09, wide * 0.36);
  disc(g, wide * 0.1, -wide * 0.12, wide * 0.06, '#ffffff');
  g.restore();
  g.strokeStyle = '#075e46';
  g.lineWidth = 2.4;
  g.stroke();
  g.restore();
}

interface Strip {
  x: number;
  y: number;
  a: number;
  at: number;
}

export function createBreathShow(s: DuelState, r: number, calm: boolean) {
  const b = s.pack!.breath!;
  const dragon = s.pack!.mates[b.i]!;
  const form = dragon.def.form ?? 0;
  const top = form === 4;
  /** 아직 덜 자란 용: 몸은 여느 펫이고 숨결은 짧게 퍼진다(MYTHIC 5.1) */
  const young = form < 3;
  const size = SIZE * (top ? 1.12 : 1);
  /** 최종진화하면 줄기가 두 배로 넓다 */
  const broad = top ? 2 : young ? [0.5, 0.7, 0.85][form]! : 1;
  const reach = young ? [105, 165, 270][form]! : 620;
  /** 끝으로 갈수록 퍼지는 정도 */
  const fan = young ? [1.9, 1.7, 1.2][form]! : 1;
  let now = 0;
  let dark = 0;
  /** 고개: 지금 보는 각(느리게 따라간다) */
  let gaze = 0;
  let eyeAt = -1e9;
  let strips: Strip[] = [];
  let broke = { at: -1e9, x: 0, y: 0 };
  /** 이긴 순간 멈추지 않게 숨결의 나이는 따로 센다 */
  let blast = { at: -1e9, joint: false };

  const mouth = (m: Mate = dragon): Spot => {
    const face = Math.sign(s.foe.x - m.x) || 1;
    if (young) return { x: m.x + face * m.def.size * 0.35, y: m.y + 2 };
    const n = headAt(0);
    return { x: m.x + face * (n.x + 14) * size, y: m.y + 16 + (n.y - 1) * size };
  };
  /** 줄기의 방향: 용의 한가운데가 아니라 입에서 */
  const beam = (): Strip => {
    const f = b.fire!;
    const from = mouth();
    const d = Math.max(60, Math.hypot(s.foe.x - dragon.x, s.foe.y - dragon.y));
    const to = { x: dragon.x + Math.cos(f.dir) * d, y: dragon.y + Math.sin(f.dir) * d };
    return { ...from, a: Math.atan2(to.y - from.y, to.x - from.x), at: now };
  };

  function see(e: DuelEvent): void {
    if (e.type === 'breathOut') blast = { at: now, joint: b.fire?.with != null };
    else if (e.type === 'breathEye') eyeAt = now;
    else if (e.type === 'breathHit' && b.fire && !young) {
      const line = beam();
      if (!strips.some((v) => now - v.at < 2500 && Math.abs(v.a - line.a) < 0.2)) strips.push(line);
    } else if (e.type === 'breathEnd' && e.with !== null) broke = { at: now, x: e.x, y: e.y };
  }

  function tick(at: number): void {
    const dt = at - now;
    now = at;
    strips = strips.filter((v) => now - v.at < GLASS_MS);
    dark = Math.max(0, Math.min(1, dark + ((b.fire ? 1 : -1) * dt) / 300));
    const look = b.look === null ? null : s.pack!.mates[b.look]!;
    // 2초에 한 번 적을 흘끗 본다
    const glance = now % 2000 < 380;
    const to = look && !glance ? look : s.foe;
    const want = Math.atan2(to.y - dragon.y, to.x - dragon.x);
    const off = Math.atan2(Math.sin(want - gaze), Math.cos(want - gaze));
    gaze += off * Math.min(1, dt / 70);
  }

  const clip = (g: Ctx) => {
    g.beginPath();
    g.roundRect(ARENA.left, ARENA.top, ARENA.right - ARENA.left, ARENA.bottom - ARENA.top, 14);
    g.clip();
  };
  const taper = (g: Ctx, from: number, to: number, long: number) => {
    g.beginPath();
    g.moveTo(0, -from / 2);
    g.lineTo(long, -to / 2);
    g.lineTo(long, to / 2);
    g.lineTo(0, from / 2);
    g.arc(0, 0, from / 2, Math.PI / 2, -Math.PI / 2);
    g.fill();
  };

  function drawBeam(g: Ctx): void {
    const f = b.fire;
    if (!f || firePhase(f, s.t) !== 'out') return;
    const age = s.t - f.at - BREATH.inhaleMs;
    const joint = f.with !== null;
    const { x, y, a } = beam();
    const grow = Math.min(1, age / 130);
    const thin = Math.min(1, (BREATH.blowMs - age) / 160);
    const long = reach * grow;
    const beat = calm ? 1 : 1 + Math.sin(now / 38) * 0.07;
    const wide = (joint ? 1.35 : 1) * thin * beat * broad;
    const [edge, mid] = joint ? [MOON, '#c5d0ff'] : [JADE, '#96f2d7'];
    g.save();
    clip(g);
    g.translate(x, y);
    g.rotate(a);
    if (top) {
      // 줄기에 갈라진 구름이 양옆으로 밀려난다
      const open = Math.min(1, age / 420);
      for (const [far, fat, color, alpha] of [
        [1.18, 1.25, '#8fa3c8', 0.55],
        [1, 1, '#ffffff', 0.9],
      ] as const) {
        g.fillStyle = color;
        g.globalAlpha = alpha * thin;
        g.beginPath();
        for (let i = 0; i < 40; i++) {
          const at = (i / 40) * 620;
          if (at > long) break;
          const lump = Math.abs(Math.sin(i * 1.7)) * 9 + Math.abs(Math.sin(i * 0.61)) * 8;
          const off = (20 + 27 * (i / 40)) * wide * (0.5 + 0.5 * open) * far;
          const size = (9 + lump + 7 * (i / 40)) * fat;
          for (const q of [-1, 1]) {
            g.moveTo(at + size, q * off);
            g.arc(at, q * off, size, 0, TAU);
          }
        }
        g.fill();
      }
    }
    g.fillStyle = edge;
    g.globalAlpha = 0.4;
    taper(g, 48 * wide, 104 * wide * fan, long);
    g.globalAlpha = 0.95;
    taper(g, 34 * wide, 70 * wide * fan, long);
    g.fillStyle = mid;
    taper(g, 24 * wide, 52 * wide * fan, long);
    g.fillStyle = '#f1fff9';
    taper(g, 14 * wide, 33 * wide * fan, long);
    // 줄기를 타고 달려가는 결
    if (!calm)
      for (let i = 0; i < 16; i++) {
        const t = (now / 260 + i * 0.27) % 1;
        const w = (17 + 18 * t) * wide;
        const off = Math.sin(i * 2.4) * w * 0.95;
        g.globalAlpha = 0.85 * (1 - t * 0.6);
        g.fillStyle = i % 3 ? '#ffffff' : edge;
        g.beginPath();
        g.ellipse(t * long, off, 15 + 16 * t, 2.2, 0, 0, TAU);
        g.fill();
      }
    g.restore();
  }

  /** 발밑: 어두워진 싸움터, 유리가 된 땅, 줄기. 적의 예고보다 아래 */
  function under(g: Ctx): void {
    for (const v of strips) {
      const k = 1 - (now - v.at) / GLASS_MS;
      g.save();
      clip(g);
      g.translate(v.x, v.y + 14);
      g.rotate(v.a);
      g.globalAlpha = 0.5 * Math.min(1, k * 2);
      g.fillStyle = blast.joint ? '#c5d0ff' : '#b2f2e0';
      taper(g, 26 * broad, 58 * broad, 620);
      g.globalAlpha = 0.9 * Math.min(1, k * 2);
      g.strokeStyle = '#ffffff';
      g.lineWidth = 2.5;
      g.beginPath();
      for (let i = 0; i < 9; i++) {
        const t = i * 62 + ((now / 40) % 62);
        g.moveTo(24 + t, -9 + (i % 3) * 8);
        g.lineTo(38 + t, -15 + (i % 3) * 8);
      }
      g.stroke();
      g.restore();
    }
    if (dark > 0) {
      g.save();
      clip(g);
      g.fillStyle = `rgba(10,20,40,${0.6 * dark * (young ? form * 0.3 : 1)})`;
      g.fillRect(ARENA.left, ARENA.top, 400, 500);
      g.restore();
    }
    const f = b.fire;
    if (f && f.with !== null) {
      // 적의 뒤로 달이 떠오른다
      const k = Math.min(1, (s.t - f.at) / 900);
      const size = (r + 38) * (0.6 + 0.4 * k);
      g.globalAlpha = 0.9 * k;
      disc(g, s.foe.x, s.foe.y - 6, size, '#dbe4ff');
      for (const [dx, dy, q] of [
        [-0.4, -0.3, 0.2],
        [0.35, 0.3, 0.26],
        [0.4, -0.45, 0.13],
      ] as const)
        disc(g, s.foe.x + dx * size, s.foe.y - 6 + dy * size, q * size, 'rgba(140,160,215,0.45)');
      g.globalAlpha = 1;
    }
    drawBeam(g);
  }

  function drawDragon(g: Ctx, m: Mate, { x, y }: Spot, face: number, moving: boolean): void {
    const f = b.fire;
    const phase = f && firePhase(f, s.t);
    const age = f ? s.t - f.at : 0;
    const charged = m.trickLeft <= 0 ? Math.min(1, 0.45 + b.waited / 9000) : 0;
    const a = f ? f.dir : m.mode === 'stand' || b.look !== null ? gaze : face >= 0 ? 0 : Math.PI;
    const head = Math.cos(a) >= 0 ? 1 : -1;
    const tilt = Math.max(-0.7, Math.min(0.7, Math.asin(Math.sin(a)) * 0.7));
    const pull = phase === 'in' ? Math.min(1, age / BREATH.inhaleMs) : 0;
    // 뿜는 힘에 몸이 밀린다
    const kick = phase === 'out' && !calm ? 3 + Math.sin(now / 24) * 1.6 : pull * -4;
    if (young) {
      const glow = phase === 'in' ? pull : phase === 'out' ? 1 : charged * 0.6;
      // 재채기하고 제가 놀란다
      const jump =
        form === 0 && phase === 'hush' && !calm ? Math.sin(((age % 400) / 400) * Math.PI) : 0;
      const px = x - Math.cos(a) * kick * (form === 0 ? 1.8 : 1);
      drawPet(g, m.def.emoji, px, y - 16 - jump * 16, now, {
        size: (m.def.size / (1 + form * 0.08)) * (1 + pull * 0.16),
        form,
        glow: m.def.glow,
        coat: m.def.coat ?? null,
        ribbon: m.def.ribbon ?? null,
        rank: m.def.rank,
        face: f || m.mode === 'stand' ? head : face,
        moving,
      });
      if (glow > 0) {
        const at = { x: px + head * m.def.size * 0.35, y: y - 14 - jump * 16 };
        g.globalAlpha = 0.75 * glow;
        disc(g, at.x, at.y, 3 + 4 * glow, f && f.with !== null ? MOON : '#63e6be');
        disc(g, at.x, at.y, 1.5 + 2 * glow, '#f1fff9');
        g.globalAlpha = 1;
      }
      return;
    }
    drawSkyDragon(g, x - Math.cos(a) * kick, y, now, {
      face: f ? head : face,
      head,
      tilt: tilt - pull * 0.35,
      glow: phase === 'in' ? 0.6 + 0.4 * pull : phase === 'out' ? 1 : phase ? 0.3 : charged,
      tint: f && f.with !== null ? MOON : JADE,
      mouth: phase === 'out' ? 1 : phase === 'in' ? 0.35 : 0,
      moving,
      top,
      k: size * (1 + pull * 0.12),
    });
  }

  /** 빨려 드는 먼지, 맞는 자리의 빛살, 깨지는 달 */
  function over(g: Ctx): void {
    const f = b.fire;
    if (f && firePhase(f, s.t) === 'in') {
      const at = mouth();
      const k = (s.t - f.at) / BREATH.inhaleMs;
      for (let i = 0; i < 20; i++) {
        const t = (k * 1.7 + i * 0.37) % 1;
        const a = i * 2.4 + t * 1.6;
        const d = 118 * (1 - t) ** 1.4;
        g.globalAlpha = 0.9 * Math.min(1, t * 3);
        const c = i % 3 ? '#e6fcf5' : f.with !== null ? MOON : JADE;
        disc(g, at.x + Math.cos(a) * d, at.y + Math.sin(a) * d, 3.6 - t * 1.8, c);
      }
      g.globalAlpha = 1;
    }
    if (f && firePhase(f, s.t) === 'out') {
      const slips =
        f.done > 0 &&
        Math.abs(Math.sin(f.dir - Math.atan2(s.foe.y - dragon.y, s.foe.x - dragon.x))) > 0.22;
      if (!slips) {
        g.strokeStyle = '#ffffff';
        g.lineWidth = 4;
        g.lineCap = 'round';
        g.beginPath();
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * TAU + (calm ? 0 : Math.floor(now / 50) * 0.7);
          const far = r + 12 + ((i * 7 + Math.floor(now / 50) * 5) % 16);
          g.moveTo(s.foe.x + Math.cos(a) * (r + 2), s.foe.y + Math.sin(a) * (r + 2));
          g.lineTo(s.foe.x + Math.cos(a) * far, s.foe.y + Math.sin(a) * far);
        }
        g.stroke();
      }
    }
    const k = (now - broke.at) / BREAK_MS;
    if (k >= 1) return;
    // 달이 조각조각 깨져 흩어진다
    const size = r + 38;
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * TAU + 0.2;
      const far = 14 + k * (70 + (i % 4) * 26);
      g.save();
      g.translate(broke.x + Math.cos(a) * far, broke.y - 6 + Math.sin(a) * far + k * k * 50);
      g.rotate(a + k * (i % 2 ? 4 : -4));
      g.globalAlpha = 1 - k ** 2;
      g.fillStyle = i % 2 ? '#dbe4ff' : '#f8f9ff';
      g.strokeStyle = MOON;
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(-size * 0.2, -size * 0.12);
      g.lineTo(size * 0.42, -size * 0.2);
      g.lineTo(size * 0.5, size * 0.16);
      g.lineTo(0, size * 0.2);
      g.closePath();
      g.fill();
      g.stroke();
      g.restore();
    }
  }

  /** 동료의 단추 위에 용의 눈. 두근거리고 0.8초마다 깜빡인다 */
  function drawWink(g: Ctx, i: number, at: { x: number; y: number; r: number }): void {
    if (b.eyeAt === null || b.look !== i || s.outcome !== 'playing') return;
    const age = now - eyeAt;
    const beat = calm ? 0.5 : 0.5 + 0.5 * Math.sin(now / 110);
    g.strokeStyle = JADE;
    for (const more of [5, 11]) {
      g.globalAlpha = (more === 5 ? 1 : 0.45) * (0.55 + 0.45 * beat);
      g.lineWidth = 4;
      g.beginPath();
      g.arc(at.x, at.y, at.r + more + beat * 2, 0, TAU);
      g.stroke();
    }
    g.globalAlpha = 1;
    const blink = age > EYE_MS && age % 800 < 110 ? 0.12 : 1;
    const y = at.y - 7;
    disc(g, at.x, y, 16, '#0b3b2e');
    drawSlitEye(g, at.x, y, 26, Math.min(1, age / EYE_MS) * blink);
  }

  return {
    see,
    tick,
    under,
    over,
    drawDragon,
    drawWink,
    /** 용이 돌아보고 부르는 펫 */
    called: (i: number) => b.eyeAt !== null && b.look === i,
  };
}
