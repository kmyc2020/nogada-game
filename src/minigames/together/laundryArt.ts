/** 빨래 줄다리기의 그림(M9-76f): 주막 마당, 염소, 줄에 걸린 빨래 */
import { shadow, type Ctx } from '../../gfx/figure';
import { LAUNDRY, THINGS, thingAt, type Cloth, type GoatMode, type Pt } from './laundry';

const TAU = Math.PI * 2;
const INK = '#4a3526';

const box = (g: Ctx, x: number, y: number, w: number, h: number, color: string, r = 0) => {
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
};
const oval = (g: Ctx, x: number, y: number, rx: number, ry: number, color: string, turn = 0) => {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, turn, 0, TAU);
  g.fill();
};
const shape = (
  g: Ctx,
  points: readonly (readonly [number, number])[],
  fill: string,
  line = INK,
) => {
  g.beginPath();
  for (const [x, y] of points) g.lineTo(x, y);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  g.strokeStyle = line;
  g.lineWidth = 2;
  g.lineJoin = 'round';
  g.stroke();
};
const line = (
  g: Ctx,
  color: string,
  wide: number,
  ...p: readonly (readonly [number, number])[]
) => {
  g.strokeStyle = color;
  g.lineWidth = wide;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  for (const [x, y] of p) g.lineTo(x, y);
  g.stroke();
};

/** 아침 마당: 흙바닥, 뒤의 주막 벽과 울타리, 비어 버린 빨랫줄 기둥 */
export function drawYard(g: Ctx, { w, h }: { w: number; h: number }, now: number): void {
  box(g, -400, -60, w + 800, h + 400, '#8fbf6a');
  box(g, -10, -14, w + 20, h + 26, '#c9a573', 26);
  box(g, 0, 0, w, h, '#dfc08c', 20);
  for (let i = 0; i < 26; i++) {
    const x = ((i * 97) % 100) / 100;
    const y = ((i * 61 + 13) % 100) / 100;
    oval(g, 14 + x * (w - 28), 20 + y * (h - 34), 3 + (i % 3), 1.8, 'rgba(150,110,60,0.25)');
  }
  // 뒤의 주막
  box(g, -400, -60, w + 800, 22, '#a98a4e');
  box(g, w * 0.5 - 92, -58, 184, 54, '#f4e3c0', 4);
  for (const x of [-92, -34, 28, 86]) box(g, w * 0.5 + x, -58, 7, 54, '#8f6a43');
  box(g, w * 0.5 - 24, -42, 48, 38, '#a06a3c', 3);
  box(g, w * 0.5 - 1, -42, 2, 38, '#6f4727');
  g.fillStyle = '#c79f4e';
  g.beginPath();
  g.moveTo(w * 0.5 - 118, -50);
  g.quadraticCurveTo(w * 0.5, -92, w * 0.5 + 118, -50);
  g.fill();
  for (let x = -6; x < w; x += 24) {
    if (Math.abs(x + 8 - w / 2) < 108) continue;
    box(g, x, -32, 7, 32, '#a47b4b', 2);
    box(g, x - 8, -24, 26, 4, '#8f6a43');
  }
  // 기둥만 남은 빨랫줄
  for (const k of [0.06, 0.94]) {
    box(g, w * k - 3, -58, 6, 62, '#7d5a38', 2);
    line(g, '#efe7d4', 2, [w * k, -52], [w * k + 7 + Math.sin(now / 400) * 3, -36]);
  }
}
/** 마당의 살림. hit: 부딪친 지 얼마나(0~1) */
export function drawThing(
  g: Ctx,
  s: { w: number; h: number },
  i: number,
  now: number,
  hit: number,
) {
  const p = thingAt(s, i);
  g.save();
  g.translate(p.x + Math.sin(hit * 30) * (1 - hit) * 6, p.y);
  shadow(g, 0, 6, p.r + 3);
  switch (THINGS[i]!.id) {
    case 'jar':
      oval(g, 0, -10, 19, 20, INK);
      oval(g, 0, -10, 17, 18, '#8a4f35');
      oval(g, -6, -15, 4, 7, 'rgba(255,255,255,0.25)');
      box(g, -13, -32, 26, 7, INK, 3);
      box(g, -11, -31, 22, 4, '#a8654a', 2);
      break;
    case 'wood':
      for (const [x, y] of [
        [-13, 0],
        [0, 0],
        [13, 0],
        [-7, -11],
        [7, -11],
        [0, -22],
      ] as const) {
        oval(g, x, y, 8.5, 7.5, INK);
        oval(g, x, y, 7, 6, '#d6a468');
        oval(g, x, y, 3.2, 2.7, '#b17e47');
      }
      break;
    case 'tub':
      oval(g, 0, -2, 23, 13, INK);
      box(g, -23, -14, 46, 13, INK, 3);
      oval(g, 0, -3, 21, 11, '#a9743f');
      box(g, -21, -14, 42, 11, '#a9743f');
      oval(g, 0, -14, 22, 9, INK);
      oval(g, 0, -14, 19.5, 7, '#7cc4e0');
      for (const [x, r] of [
        [-8, 5],
        [1, 7],
        [10, 4],
      ] as const)
        oval(g, x, -16 + Math.sin(now / 500 + x) * 1.2, r, r * 0.8, '#ffffff');
      break;
    default: {
      // 알 품은 암탉
      const peck = Math.sin(now / 330) > 0.8 ? 3 : 0;
      oval(g, 0, 0, 17, 8, '#c79f4e');
      oval(g, 0, -8, 13, 10, INK);
      oval(g, 0, -8, 11.5, 8.6, '#fff8ea');
      oval(g, 9, -18 + peck, 6.5, 6.5, INK);
      oval(g, 9, -18 + peck, 5.2, 5.2, '#fff8ea');
      oval(g, 9, -25 + peck, 3.4, 2.6, '#e03131');
      shape(
        g,
        [
          [14, -19 + peck],
          [20, -17 + peck],
          [14, -15 + peck],
        ],
        '#f59f00',
        '#b36b00',
      );
      oval(g, 11, -19 + peck, 1.3, 1.3, '#2b1a12');
      oval(g, -3, -8, 6, 4.5, '#ead9bd', 0.3);
    }
  }
  g.restore();
}

export type Hung = Cloth | 'rag' | 'towel' | 'case';
/** 염소 쪽에 걸린 것. 염소에서 가까운 것이 뒤 */
export const SPARES: readonly Hung[] = ['case', 'towel', 'rag'];
/** 줄에 걸린 빨래 한 장. 원점은 줄에 닿는 가운데 */
export function drawCloth(g: Ctx, kind: Hung, k = 1): void {
  g.save();
  g.scale(k, k);
  switch (kind) {
    case 'sock':
      shape(
        g,
        [
          [-5, 0],
          [5, 0],
          [6, 13],
          [15, 17],
          [14, 23],
          [-4, 22],
          [-6, 15],
        ],
        '#fffdf6',
      );
      line(g, '#e8590c', 2, [-5, 4], [5, 4]);
      break;
    case 'jacket':
      shape(
        g,
        [
          [-8, 0],
          [8, 0],
          [22, 9],
          [19, 16],
          [10, 13],
          [11, 24],
          [-11, 24],
          [-10, 13],
          [-19, 16],
          [-22, 9],
        ],
        '#f783ac',
      );
      line(g, '#fff6e6', 3, [-5, 1], [1, 11]);
      line(g, '#fff6e6', 3, [5, 1], [-1, 11]);
      line(g, '#c2255c', 2.6, [0, 11], [4, 20]);
      break;
    case 'pants':
      shape(
        g,
        [
          [-11, 0],
          [11, 0],
          [14, 30],
          [3, 30],
          [0, 12],
          [-3, 30],
          [-14, 30],
        ],
        '#2f6f8f',
      );
      line(g, '#1f4f68', 2, [-11, 4], [11, 4]);
      shape(
        g,
        [
          [4, 15],
          [11, 14],
          [12, 21],
          [5, 22],
        ],
        '#ffd43b',
      );
      break;
    case 'quilt':
      shape(
        g,
        [
          [-22, 0],
          [22, 0],
          [24, 32],
          [0, 36],
          [-24, 32],
        ],
        '#e64980',
      );
      shape(
        g,
        [
          [-14, 5],
          [14, 5],
          [15, 26],
          [-15, 26],
        ],
        '#63e6be',
      );
      oval(g, 0, 15, 7, 7, '#fff3bf');
      break;
    case 'apron':
      shape(
        g,
        [
          [-8, 0],
          [8, 0],
          [8, 9],
          [16, 13],
          [17, 33],
          [-17, 33],
          [-16, 13],
          [-8, 9],
        ],
        '#fff6e6',
      );
      shape(
        g,
        [
          [-7, 18],
          [7, 18],
          [6, 26],
          [-6, 26],
        ],
        '#ffc9c9',
      );
      break;
    case 'towel':
      shape(
        g,
        [
          [-7, 0],
          [7, 0],
          [8, 27],
          [-8, 27],
        ],
        '#a5d8ff',
      );
      line(g, '#ffffff', 2.5, [-7, 21], [8, 21]);
      break;
    case 'case':
      shape(
        g,
        [
          [-14, 0],
          [14, 0],
          [15, 19],
          [-15, 19],
        ],
        '#ffe066',
      );
      for (const x of [-7, 0, 7]) oval(g, x, 10, 2, 2, '#f08c00');
      break;
    default:
      shape(
        g,
        [
          [-9, 0],
          [9, 0],
          [7, 17],
          [-1, 14],
          [-8, 18],
        ],
        '#dee2e6',
      );
      oval(g, 2, 8, 3.5, 2.6, '#adb5bd');
  }
  g.restore();
}

export interface GoatPose {
  mode: GoatMode;
  face: number;
  age: number;
  now: number;
  /** 머리에 앞치마를 뒤집어썼다 */
  blind: boolean;
  won: boolean;
  calm: boolean;
}
/** 염소의 입. 발밑이 원점 */
export const mouthOf = (face: number, mode: GoatMode): Pt =>
  mode === 'brace' ? { x: face * 27, y: -23 } : { x: face * 31, y: -31 };
/** 염소. 원점은 발밑 가운데, face가 양수면 오른쪽 */
export function drawGoat(g: Ctx, o: GoatPose): void {
  const { mode, age, now } = o;
  const run = mode === 'run' || mode === 'drift';
  const brace = mode === 'brace';
  const shy = mode === 'tell';
  const wow = mode === 'stun';
  const sulk = mode === 'flat' && o.won;
  const hop = run
    ? Math.abs(Math.sin(now / 62)) * 9
    : wow && age < 320
      ? Math.sin((age / 320) * Math.PI) * 26
      : 0;
  shadow(g, 0, 0, 24 - hop * 0.2);
  g.save();
  g.scale(o.face, 1);
  g.translate(brace && !o.calm ? Math.sin(now / 24) * 1.4 : 0, -hop);
  const swing = run ? Math.sin(now / 62) * 11 : 0;
  const stamp = mode === 'stomp' ? Math.abs(Math.sin(now / 75)) * 9 : 0;
  // 다리
  const legs: readonly (readonly [number, number, number])[] = sulk
    ? [
        [-14, -4, 0],
        [12, -4, 0],
      ]
    : brace
      ? [
          [-12, 10, 0],
          [-6, 14, 0],
          [10, 15, 0],
          [16, 19, 0],
        ]
      : [
          [-15, -swing, 0],
          [-9, swing, 0],
          [9, -swing, stamp],
          [15, swing, 0],
        ];
  for (const [x, lean, up] of legs) {
    line(g, INK, 8, [x, -17], [x + lean, -3 - up]);
    line(g, '#f1e9da', 4.6, [x, -17], [x + lean, -4 - up]);
    box(g, x + lean - 4, -5 - up, 8.5, 5.5, INK, 2);
  }
  g.save();
  if (brace) g.rotate(-0.16);
  if (sulk) g.translate(0, 9);
  // 꼬리
  oval(g, -24, -33, 7, 4.5, INK, run ? 0.9 : 0.5);
  oval(g, -24, -33, 5.2, 2.9, '#ffffff', run ? 0.9 : 0.5);
  // 몸: 북슬북슬
  oval(g, 0, -25, 25, 15.5, INK);
  oval(g, 0, -25, 23, 13.5, '#fffaf0');
  for (let i = 0; i < 6; i++) oval(g, -17 + i * 7, -14.5, 4.6, 5, '#f1e9da');
  oval(g, -7, -28, 7, 5, '#e6d2b0');
  // 목과 머리
  const nod = mode === 'chew' ? Math.sin(now / 95) * 1.5 : 0;
  g.translate(20, -37 + (brace ? 9 : sulk ? 5 : 0) + nod);
  oval(g, -5, 7, 9, 12, INK, 0.5);
  oval(g, -5, 7, 7.2, 10, '#fffaf0', 0.5);
  // 뿔
  for (const k of [0, 1]) {
    g.strokeStyle = INK;
    g.lineWidth = 6.5;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-1 + k * 5, -7);
    g.quadraticCurveTo(-3 + k * 5, -19, -13 + k * 5, -20);
    g.stroke();
    g.strokeStyle = '#c9a66b';
    g.lineWidth = 3.4;
    g.stroke();
  }
  // 귀: 눕히면 곧 버틴다
  const flat = shy || brace;
  oval(g, -7, flat ? 0 : -4, 9, 4, INK, flat ? 0.55 : -0.35 + (wow ? -0.7 : 0));
  oval(g, -7, flat ? 0 : -4, 7, 2.5, '#f0c8b0', flat ? 0.55 : -0.35 + (wow ? -0.7 : 0));
  oval(g, 4, 0, 12.5, 9.5, INK, 0.25);
  oval(g, 4, 0, 10.7, 7.7, '#fffaf0', 0.25);
  // 우물거리는 주둥이
  const jaw = mode === 'chew' ? Math.sin(now / 62) * 2.6 : 0;
  oval(g, 11 + jaw * 0.5, 5 + Math.abs(jaw) * 0.5, 7, 5.6, INK);
  oval(g, 11 + jaw * 0.5, 5 + Math.abs(jaw) * 0.5, 5.3, 4, '#f3d9c4');
  // 수염
  shape(
    g,
    [
      [4, 8],
      [10, 9],
      [4, 20 + Math.sin(now / 120) * 1.5],
    ],
    '#ffffff',
  );
  // 눈: 가로로 길쭉한 눈동자
  if (wow) {
    oval(g, 3, -2, 5.5, 5.5, INK);
    oval(g, 3, -2, 4.3, 4.3, '#fff');
    oval(g, 3.5, -2, 1.4, 1.4, INK);
  } else if (sulk) line(g, INK, 2.2, [-1, -1], [3, 0.5], [7, -1]);
  else {
    oval(g, 3, -2, 4.2, 3.8, '#ffe066');
    box(g, 0, -3, 6, 2.2, INK, 1);
    if (flat || mode === 'stomp') line(g, INK, 3, [-2, -7], [8, -3.5]);
  }
  if (o.blind && !sulk) {
    g.save();
    g.translate(2, -13);
    g.rotate(0.12 + Math.sin(now / 130) * 0.08);
    drawCloth(g, 'apron', 0.95);
    g.restore();
  }
  g.restore();
  // 콧김
  if (brace || mode === 'stomp') {
    const k = (now % 420) / 420;
    for (const d of [0, 7])
      oval(
        g,
        38 + k * 15,
        -25 - d * 0.5 + (brace ? 8 : 0),
        3 + k * 5,
        2 + k * 4,
        `rgba(255,255,255,${(0.9 * (1 - k)).toFixed(2)})`,
      );
  }
  g.restore();
}

export const TONE = { go: '#37b24d', warn: '#fab005', stop: '#f03e3e', tow: '#efe7d4' } as const;
/** 줄과 거기 걸린 빨래. 내 손에서 염소 입까지 */
export function drawRope(
  g: Ctx,
  from: Pt,
  to: Pt,
  o: {
    hung: readonly Hung[];
    /** 첫 장이 내게 온 몫과 끝 장이 먹힌 몫(0~1) */
    pull: number;
    eat: number;
    tone: string;
    sag: number;
    now: number;
    wind: number;
  },
): void {
  const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 + o.sag };
  const on = (k: number): Pt => ({
    x: from.x * (1 - k) ** 2 + 2 * mid.x * k * (1 - k) + to.x * k * k,
    y: from.y * (1 - k) ** 2 + 2 * mid.y * k * (1 - k) + to.y * k * k,
  });
  const path = (color: string, wide: number) => {
    g.strokeStyle = color;
    g.lineWidth = wide;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(from.x, from.y);
    g.quadraticCurveTo(mid.x, mid.y, to.x, to.y);
    g.stroke();
  };
  const n = o.hung.length;
  for (let i = n - 1; i >= 0; i--) {
    let k = (i + 0.75) / (n + 0.5);
    if (i === 0) k *= 1 - o.pull * 0.8;
    const last = i === n - 1;
    if (last) k += (1 - k) * o.eat * 0.9;
    const p = on(k);
    const big = last && o.hung[i] !== 'apron' ? 1 - o.eat * 0.55 : 1;
    g.save();
    g.translate(p.x, p.y);
    g.rotate(Math.sin(o.now / 150 + i * 1.4) * (0.1 + o.wind * 0.12) - o.wind * 0.55);
    drawCloth(g, o.hung[i]!, 0.7 * big);
    g.restore();
  }
  // 색이 보이도록 줄은 빨래 위에
  path(INK, 8);
  path(o.tone, 5);
}
/** 이불이 낙하산처럼 부푼다. 원점은 두 손 */
export function drawSail(g: Ctx, now: number): void {
  const puff = 1 + Math.sin(now / 160) * 0.05;
  for (const x of [-44, -16, 16, 44]) line(g, INK, 1.8, [0, 0], [x * puff, -46]);
  g.beginPath();
  g.moveTo(-54 * puff, -42);
  g.quadraticCurveTo(0, -128 * puff, 54 * puff, -42);
  g.quadraticCurveTo(27, -58, 0, -46);
  g.quadraticCurveTo(-27, -58, -54 * puff, -42);
  g.fillStyle = '#e64980';
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 2.5;
  g.stroke();
  g.beginPath();
  g.moveTo(-28, -58);
  g.quadraticCurveTo(0, -104 * puff, 28, -58);
  g.quadraticCurveTo(0, -66, -28, -58);
  g.fillStyle = '#63e6be';
  g.fill();
  oval(g, 0, -74, 8, 7, '#fff3bf');
}
/** 내가 걷어 걸친 빨래. 원점은 머리 꼭대기 */
export function drawWorn(g: Ctx, saved: number, now: number): void {
  const on: readonly (readonly [Hung, number, number, number, number])[] = [
    ['sock', 7, -5, 0.9, 0.7],
    ['jacket', 0, 19, 0, 0.6],
    ['pants', -9, 1, -0.5, 0.5],
    ['quilt', -13, 22, 0.3, 0.5],
  ];
  on.slice(0, saved).forEach(([kind, x, y, turn, k], i) => {
    g.save();
    g.translate(x, y);
    g.rotate(turn + Math.sin(now / 200 + i) * 0.06);
    drawCloth(g, kind, k);
    g.restore();
  });
}
/** 염소 발밑의 둘레: 줄과 같은 색 */
export function drawMood(g: Ctx, tone: string, now: number): void {
  const k = 1 + Math.sin(now / 90) * 0.05;
  g.globalAlpha = 0.35;
  oval(g, 0, 0, 36 * k, 15 * k, tone);
  g.globalAlpha = 1;
  g.strokeStyle = tone;
  g.lineWidth = 4;
  g.beginPath();
  g.ellipse(0, 0, 36 * k, 15 * k, 0, 0, TAU);
  g.stroke();
}
/** 내려앉을 자리: 염소 등 */
export function drawLanding(g: Ctx, at: Pt, now: number, near: boolean): void {
  g.strokeStyle = near ? TONE.go : '#ffffff';
  g.lineWidth = 5;
  g.setLineDash([10, 7]);
  g.lineDashOffset = -now / 30;
  g.beginPath();
  g.ellipse(at.x, at.y, LAUNDRY.land, LAUNDRY.land * 0.62, 0, 0, TAU);
  g.stroke();
  g.setLineDash([]);
}
