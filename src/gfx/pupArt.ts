/**
 * 강아지의 네 모습(M9-71). 길은 docs/design/img/puppy.svg의 글자 그대로다(시험이 견준다). 고치려면 거기부터.
 * 네 모습 모두 왼쪽을 보고, 발바닥은 y = 150.
 */
import type { Pup } from '../core/duelMate';
import { shadow, type Ctx } from './figure';

export type { Pup };
export const PUPS: readonly Pup[] = ['pup', 'friend', 'guard', 'sled'];

export interface PupPose {
  /** 양수면 오른쪽을 본다 */
  face?: number;
  moving?: boolean;
  sit?: boolean;
  /** 모든 조각을 이 빛 하나로(그림자) */
  ink?: string;
  /** 배율. 없으면 실제 크기 */
  k?: number;
  /** 갈기를 부풀린다(문지기개) */
  puff?: number;
  /** 고개를 숙인다(라디안) */
  nod?: number;
  /** 발밑 그림자를 뺀다 */
  bare?: boolean;
}

type Part = 'tail' | 'leg0' | 'leg1' | 'leg2' | 'leg3' | 'body' | 'mane' | 'head' | 'scarf';
export interface Piece {
  part: Part;
  d?: string;
  /** [가운데 x, y, 반지름 x, y] */
  oval?: readonly [number, number, number, number];
  fill?: string;
  stroke?: string;
  width?: number;
}

/** 그리는 차례대로 */
export const PIECES: Record<Pup, readonly Piece[]> = {
  pup: [
    { part: 'tail', d: 'M112 110 q14 -10 10 -26 q-2 -7 -8 -3 q1 14 -12 20z', fill: '#c9854a' },
    { part: 'body', oval: [90, 119, 25, 20], fill: '#d99a5b' },
    { part: 'leg1', d: 'M76 126 h12 v20 q0 5 -7 5 h-3 q-5 0 -4 -5z', fill: '#c9854a' },
    { part: 'leg2', d: 'M98 126 h12 v20 q1 5 -5 5 h-4 q-5 0 -4 -5z', fill: '#c9854a' },
    { part: 'leg0', d: 'M66 126 h12 v20 q0 5 -7 5 h-4 q-5 0 -4 -5z', fill: '#e6ae72' },
    { part: 'head', oval: [58, 86, 31, 31], fill: '#d99a5b' },
    { part: 'head', oval: [42, 98, 17, 13], fill: '#fbe9cf' },
    { part: 'head', d: 'M74 60 q22 4 20 32 q-2 16 -13 12 q-10 -6 -14 -30z', fill: '#9c5f30' },
    { part: 'head', d: 'M44 58 q-14 -4 -20 14 q-4 13 4 14 q9 -2 17 -20z', fill: '#9c5f30' },
    { part: 'head', oval: [29, 92, 5.5, 4.5], fill: '#3b2418' },
    { part: 'head', d: 'M30 98 q5 8 13 5', stroke: '#3b2418', width: 2.4 },
    { part: 'head', oval: [51, 84, 6.4, 6.4], fill: '#2b1a12' },
    { part: 'head', oval: [49, 81.5, 2.3, 2.3], fill: '#fff' },
    { part: 'head', oval: [33, 80, 4.6, 4.6], fill: '#2b1a12' },
    { part: 'head', oval: [31.5, 78, 1.6, 1.6], fill: '#fff' },
  ],
  friend: [
    { part: 'tail', d: 'M122 86 q26 -4 30 -34 q0 -8 -7 -5 q-6 20 -28 26z', fill: '#c9854a' },
    {
      part: 'body',
      d: 'M58 82 q30 -10 58 -4 q18 6 14 28 q-4 14 -22 12 h-34 q-20 0 -22 -16z',
      fill: '#d99a5b',
    },
    {
      part: 'leg3',
      d: 'M112 100 q14 10 10 26 l4 18 q2 6 -5 6 h-7 q-3 -1 -3 -5 l-6 -20 q-8 -8 -8 -22z',
      fill: '#c9854a',
    },
    { part: 'leg2', d: 'M100 104 l10 2 l-2 38 q0 6 -5 6 h-6 q-4 0 -3 -5z', fill: '#a96d3a' },
    { part: 'leg1', d: 'M74 106 h11 l-2 38 q0 6 -5 6 h-6 q-4 0 -3 -5z', fill: '#a96d3a' },
    { part: 'leg0', d: 'M56 98 h14 l-2 46 q0 6 -6 6 h-6 q-4 0 -3 -5z', fill: '#e6ae72' },
    { part: 'body', d: 'M54 96 q-6 -20 0 -38 l24 4 q0 20 4 26z', fill: '#d99a5b' },
    { part: 'body', d: 'M54 92 q0 12 8 18 q9 -4 8 -20z', fill: '#fbe9cf' },
    {
      part: 'head',
      d: 'M80 42 q4 22 -14 30 q-12 6 -26 2 l-20 0 q-8 -2 -7 -8 q1 -5 8 -7 l18 -6 q6 -20 24 -20 q14 0 17 9z',
      fill: '#d99a5b',
    },
    { part: 'head', d: 'M42 74 l-22 0 q-8 -2 -7 -8 q1 -4 7 -6 q14 2 26 4z', fill: '#fbe9cf' },
    { part: 'head', d: 'M57 38 l3 -19 q3 -5 7 -1 q9 10 10 24z', fill: '#9c5f30' },
    { part: 'head', d: 'M74 36 q18 0 20 16 q0 14 -9 12 q-8 -4 -13 -18z', fill: '#9c5f30' },
    { part: 'head', oval: [15, 62, 4.6, 3.8], fill: '#3b2418' },
    { part: 'head', oval: [47, 52, 4, 4], fill: '#2b1a12' },
    { part: 'head', oval: [45.8, 50.5, 1.4, 1.4], fill: '#fff' },
    { part: 'scarf', d: 'M50 80 q14 10 32 4 l2 7 q-18 8 -36 -3z', fill: '#d43d3d' },
    { part: 'scarf', d: 'M64 88 l-5 14 l7 -3 l5 6 l0 -16z', fill: '#b52f2f' },
  ],
  guard: [
    { part: 'tail', d: 'M130 84 q18 -2 18 -18 q-1 -8 -7 -5 q-2 10 -14 11z', fill: '#5b3a25' },
    {
      part: 'body',
      d: 'M46 70 q36 -20 74 -8 q22 8 20 34 q-2 24 -20 26 h-54 q-28 -2 -28 -28z',
      fill: '#8a5a34',
    },
    { part: 'leg3', d: 'M118 104 h20 l2 40 q1 7 -7 7 h-14 q-6 0 -6 -6z', fill: '#6f4527' },
    { part: 'leg2', d: 'M94 108 h16 v38 q0 5 -6 5 h-8 q-5 0 -5 -5z', fill: '#6f4527' },
    { part: 'leg0', d: 'M38 104 h20 l1 41 q0 6 -6 6 h-15 q-6 0 -5 -6z', fill: '#9c6a40' },
    { part: 'leg1', d: 'M66 108 h17 v38 q0 5 -6 5 h-9 q-5 0 -4 -5z', fill: '#6f4527' },
    {
      part: 'mane',
      d: 'M22 44 q-6 26 2 48 l-6 6 l12 2 l0 12 l12 -6 l6 12 l10 -10 l12 8 l4 -12 l14 2 l-2 -13 l12 -4 l-6 -12 l8 -10 l-10 -8 l2 -14 l-13 -2 l-4 -13 l-14 4z',
      fill: '#4a2d1c',
    },
    { part: 'head', d: 'M34 40 l-1 -21 q12 0 18 16z M52 36 l11 -19 q8 8 4 24z', fill: '#4a2d1c' },
    {
      part: 'head',
      d: 'M64 34 q10 28 -10 42 q-14 6 -30 2 q-16 0 -17 -13 q0 -10 14 -14 q4 -20 22 -22 q14 -1 21 5z',
      fill: '#8a5a34',
    },
    { part: 'head', d: 'M36 78 q-20 4 -28 -4 q-3 -12 8 -17 q16 -2 28 8z', fill: '#c79a6b' },
    { part: 'head', d: 'M10 70 q12 8 24 3', stroke: '#2b1a12', width: 2.6 },
    { part: 'head', oval: [11, 57, 5.5, 4.4], fill: '#2b1a12' },
    { part: 'head', d: 'M30 43 l14 5', stroke: '#2b1a12', width: 3.4 },
    { part: 'head', oval: [38, 50, 3, 3], fill: '#ffb02e' },
    { part: 'scarf', d: 'M30 98 q18 12 44 0 l2 7 q-24 13 -48 0z', fill: '#d43d3d' },
    { part: 'scarf', oval: [50, 112, 10, 10], fill: '#c9a13b' },
    { part: 'scarf', oval: [50, 112, 5.5, 5.5], stroke: '#7b5f1c', width: 2.2 },
  ],
  sled: [
    {
      part: 'tail',
      d: 'M112 78 q30 -2 32 -30 q-2 -26 -26 -24 q-18 4 -14 18 q8 -10 18 -4 q8 10 -4 18 q-8 4 -16 6z',
      fill: '#e8f1f8',
    },
    {
      part: 'tail',
      d: 'M118 74 q22 -4 23 -26 q-2 -18 -18 -19 q14 10 8 26 q-5 10 -18 13z',
      fill: '#6d8399',
    },
    {
      part: 'body',
      d: 'M54 74 q32 -12 58 -2 q18 8 12 28 q-6 14 -22 12 h-28 q-24 0 -24 -16z',
      fill: '#6d8399',
    },
    { part: 'body', d: 'M58 98 q22 14 58 6 q-6 10 -18 10 h-26 q-12 0 -14 -16z', fill: '#e8f1f8' },
    {
      part: 'leg3',
      d: 'M108 96 q16 8 12 26 l3 18 l6 4 q2 6 -5 6 h-15 q-3 -1 -2 -6 l-4 -20 q-8 -8 -6 -22z',
      fill: '#e8f1f8',
    },
    { part: 'leg2', d: 'M96 104 l10 2 l-1 36 l4 4 q0 5 -5 4 h-12 q-3 -1 -2 -5z', fill: '#b9cbd9' },
    { part: 'leg1', d: 'M72 104 h11 l-1 38 l3 3 q0 6 -5 5 h-12 q-3 -1 -2 -5z', fill: '#b9cbd9' },
    { part: 'leg0', d: 'M52 92 h15 l-1 48 l4 4 q1 6 -5 6 h-15 q-4 -1 -3 -6z', fill: '#fff' },
    { part: 'body', d: 'M50 92 q-8 -20 0 -38 l28 2 q2 20 8 28z', fill: '#6d8399' },
    { part: 'body', d: 'M44 74 q-2 20 10 34 q14 -4 18 -28z', fill: '#fff' },
    {
      part: 'head',
      d: 'M78 40 q4 24 -16 32 q-12 5 -26 2 l-22 -2 q-5 -2 -4 -6 q2 -5 8 -6 l16 -4 q5 -22 25 -23 q14 0 19 7z',
      fill: '#6d8399',
    },
    {
      part: 'head',
      d: 'M48 72 q-16 4 -34 0 q-5 -2 -4 -6 q2 -4 8 -6 q12 0 20 -6 q12 2 10 18z',
      fill: '#fff',
    },
    { part: 'head', d: 'M42 38 l2 -30 q12 8 17 24z M64 34 l12 -26 q8 14 4 34z', fill: '#4f6377' },
    { part: 'head', d: 'M46 32 l1 -15 q6 6 8 13z M69 32 l6 -13 q3 8 1 17z', fill: '#f3c6c6' },
    { part: 'head', oval: [12, 61, 4.4, 3.6], fill: '#22303d' },
    { part: 'head', d: 'M42 50 q5 -4 10 0', stroke: '#fff', width: 3 },
    { part: 'head', oval: [46, 53, 3.6, 3.6], fill: '#1d6fb8' },
    { part: 'head', oval: [45, 52, 1.2, 1.2], fill: '#fff' },
    { part: 'scarf', d: 'M50 82 q14 10 36 0 l2 7 q-20 11 -40 0z', fill: '#d43d3d' },
    { part: 'scarf', d: 'M84 72 l10 40', stroke: '#d43d3d', width: 6 },
    { part: 'scarf', oval: [92, 84, 3, 3], fill: '#c9a13b' },
  ],
};

type Axis = readonly [number, number];
interface Build {
  /** 두 앞발과 뒷발 사이의 가운데 */
  mid: number;
  tail: Axis;
  /** 앞에서 뒤로 */
  legs: readonly Axis[];
  neck: Axis;
  k: number;
  /** 실제 크기에서의 폭(그림자의 크기) */
  wide: number;
  tall: number;
}
export const BUILD: Record<Pup, Build> = {
  pup: {
    mid: 75,
    tail: [112, 108],
    legs: [
      [72, 126],
      [82, 126],
      [104, 126],
    ],
    neck: [70, 104],
    k: 0.2,
    wide: 20,
    tall: 19,
  },
  friend: {
    mid: 81,
    tail: [124, 84],
    legs: [
      [63, 100],
      [80, 108],
      [105, 106],
      [118, 104],
    ],
    neck: [64, 80],
    k: 0.24,
    wide: 34,
    tall: 32,
  },
  guard: {
    mid: 76,
    tail: [130, 82],
    legs: [
      [48, 106],
      [74, 110],
      [102, 110],
      [128, 106],
    ],
    neck: [66, 72],
    k: 0.3,
    wide: 43,
    tall: 40,
  },
  sled: {
    mid: 76,
    tail: [118, 76],
    legs: [
      [60, 94],
      [77, 106],
      [101, 106],
      [114, 98],
    ],
    neck: [62, 74],
    k: 0.3,
    wide: 41,
    tall: 43,
  },
};
const GROUND = 150;

interface Motion {
  leg(i: number): number;
  tail: number;
  head: number;
  /** 몸 전체 / 다리를 뺀 몸(화면의 px, 실제 크기에서) */
  hop: number;
  bob: number;
  side: number;
  wide: number;
  breath: number;
}
const STILL: Motion = {
  leg: () => 0,
  tail: 0,
  head: 0,
  hop: 0,
  bob: 0,
  side: 0,
  wide: 1,
  breath: 1,
};

function motionOf(form: Pup, t: number, moving: boolean): Motion {
  const w = (ms: number) => Math.sin(t / ms);
  switch (form) {
    case 'pup':
      return moving
        ? {
            ...STILL,
            leg: () => 0.35 * w(85),
            tail: 0.5 * w(70),
            hop: 5 * Math.abs(w(85)),
          }
        : { ...STILL, tail: 0.5 * w(70), head: 0.12 * w(300), side: 1.5 * w(170) };
    case 'friend':
      return moving
        ? {
            ...STILL,
            leg: (i) => 0.5 * w(95) * (i === 0 || i === 3 ? 1 : -1),
            tail: 0.35 * w(110),
            bob: 1.5 * Math.abs(w(95)),
          }
        : { ...STILL, tail: 0.35 * w(220), breath: 1 + 0.02 * w(420) };
    case 'guard':
      return moving
        ? {
            ...STILL,
            leg: (i) => 0.4 * w(140) * (i === 0 || i === 3 ? 1 : -1),
            tail: 0.12 * w(300),
            side: 0.8 * w(140),
          }
        : { ...STILL, tail: 0.12 * w(600) };
    case 'sled':
      return moving
        ? {
            ...STILL,
            leg: (i) => 0.6 * w(75) * (i < 2 ? 1 : -1),
            tail: 0.2 * w(160),
            bob: -1,
            wide: 1.06,
          }
        : { ...STILL, tail: 0.2 * w(320), head: 0.05 * w(500) };
  }
}

let cut: Record<Pup, { piece: Piece; path: Path2D }[]> | null = null;
function pathsOf(form: Pup) {
  cut ??= Object.fromEntries(
    PUPS.map((p) => [
      p,
      PIECES[p].map((piece) => {
        const path = new Path2D(piece.d);
        if (piece.oval) path.ellipse(...piece.oval, 0, 0, Math.PI * 2);
        return { piece, path };
      }),
    ]),
  ) as Record<Pup, { piece: Piece; path: Path2D }[]>;
  return cut[form];
}

const around = (g: Ctx, [x, y]: Axis, angle: number, sx = 1, sy = sx) => {
  g.translate(x, y);
  g.rotate(angle);
  g.scale(sx, sy);
  g.translate(-x, -y);
};

/** (x, y)는 발 사이의 땅 */
export function drawPup(
  g: Ctx,
  form: Pup,
  x: number,
  y: number,
  now: number,
  { face = -1, moving = false, sit = false, ink, k, puff = 1, nod = 0, bare }: PupPose = {},
): void {
  const b = BUILD[form];
  const scale = k ?? b.k;
  // 움직임의 px은 실제 크기에서의 것
  const px = 1 / b.k;
  const m = motionOf(form, now, moving);
  if (!bare) shadow(g, x, y, b.wide * 0.42 * (scale / b.k));
  g.save();
  g.translate(x, y);
  if (face > 0) g.scale(-1, 1);
  g.scale(scale * m.wide, scale);
  g.translate(-b.mid + m.side * px, -GROUND - m.hop * px);
  const rear = b.legs.at(-1)!;
  /** 앉으면 줄어드는 뒷다리의 길이 */
  const sink = sit ? (GROUND - rear[1]) * 0.4 : 0;
  for (const { piece, path } of pathsOf(form)) {
    g.save();
    const { part } = piece;
    if (part.startsWith('leg')) {
      const i = Number(part[3]);
      const at = b.legs[i]!;
      const hind = i >= b.legs.length - 2 && i > 0 && at[0] > 90;
      if (sit && hind) {
        g.translate(0, GROUND);
        g.scale(1, 0.6);
        g.translate(0, -GROUND);
      }
      around(g, at, m.leg(i));
    } else {
      g.translate(0, sink - m.bob * px);
      if (sit) around(g, rear, 0.25);
      if (m.breath !== 1) {
        g.translate(0, GROUND);
        g.scale(1, m.breath);
        g.translate(0, -GROUND);
      }
      if (part === 'tail') around(g, b.tail, m.tail);
      else if (part === 'head') around(g, b.neck, m.head - nod);
      else if (part === 'mane' && puff !== 1) around(g, b.neck, 0, puff);
    }
    if (piece.fill) {
      g.fillStyle = ink ?? piece.fill;
      g.fill(path);
    }
    if (piece.stroke) {
      g.strokeStyle = ink ?? piece.stroke;
      g.lineWidth = piece.width!;
      g.lineCap = 'round';
      g.stroke(path);
    }
    // 문지기개의 눈빛이 3초에 한 번 반짝
    if (form === 'guard' && !ink && piece.oval?.[0] === 38 && now % 3000 < 160) {
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(38, 50, 5, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
  g.restore();
}
