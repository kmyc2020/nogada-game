/** 전설·초전설 펫의 그림과 자란 모습. 커서 뒤에서 받는다(gfx/pet) */
import type { Ctx } from './figure';
import { drawKit, KIT } from './kitArt';

const blob = (g: Ctx, color: string, x: number, y: number, rx: number, ry: number, turn = 0) => {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  g.fill();
};
const line = (g: Ctx, color: string, width: number, points: readonly number[]) => {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  for (let i = 0; i < points.length; i += 2) g.lineTo(points[i]!, points[i + 1]!);
  g.stroke();
};
const eye = (g: Ctx, x: number, y: number, color = '#1b1b1b') => {
  blob(g, color, x, y, 1.3, 1.7);
  blob(g, '#fff', x - 0.4, y - 0.6, 0.5, 0.5);
};

/** 전설(M8-06c)과 초전설(M8-06d) 펫은 직접 그린다. 폭 22쯤, 왼쪽을 본다 */
export const ART: Record<string, (g: Ctx, now: number) => void> = {
  // 숯돼지: 까만 몸의 틈마다 불빛, 등에 숯불
  '🐖': (g, now) => {
    const hot = 0.6 + Math.sin(now / 260) * 0.4;
    for (const [dx, h] of [
      [-1, 7],
      [3, 10],
      [7, 6],
    ] as const) {
      const lick = h + Math.sin(now / 90 + dx) * 2;
      blob(g, '#f76707', dx, -6 - lick / 2, 2.4, lick / 2 + 1);
      blob(g, '#ffd43b', dx, -5 - lick / 3, 1.2, lick / 3);
    }
    for (const x of [-4, 0, 5, 9]) blob(g, '#211a18', x, 8, 1.9, 3.4);
    blob(g, '#352a27', 3, 1.5, 10, 7.5);
    blob(g, '#40332f', -7, -0.5, 6.4, 6);
    blob(g, '#211a18', -4.5, -6.5, 2.4, 3.2, 0.5);
    blob(g, '#211a18', -9.5, -6, 2, 2.8, -0.5);
    line(g, `rgba(255,120,30,${hot})`, 1.3, [0, -3, 3, 0, 1, 3, 5, 6]);
    line(g, `rgba(255,170,60,${hot})`, 1.1, [7, -3, 9, 1, 7, 4]);
    blob(g, '#e8896b', -12, 1.5, 2.6, 2.2);
    blob(g, '#6b2f22', -12.8, 1.5, 0.5, 0.8);
    blob(g, '#6b2f22', -11.2, 1.5, 0.5, 0.8);
    eye(g, -8, -1.5, '#ff922b');
    line(g, '#352a27', 1.6, [12.5, 0, 15, -2, 14, -4]);
  },
  // 꼬마 거미: 안개빛 털, 초롱초롱한 눈, 은실
  '🕷️': (g, now) => {
    for (const side of [-1, 1])
      for (let i = 0; i < 4; i++) {
        const step = Math.sin(now / 130 + i * 1.7 + side) * 1.3;
        const at = 3 + i * 2.6;
        line(g, '#5b4d7d', 1.7, [
          side * 4,
          1,
          side * (at + 5),
          -5 + i * 2.6 + step,
          side * (at + 6),
          6 + i + step,
        ]);
      }
    blob(g, '#7d6ba6', 4, -2, 7.5, 7);
    blob(g, '#b7a6dc', 4, -4.5, 3.4, 2.4);
    line(g, 'rgba(255,255,255,0.8)', 0.8, [1, -2, 4, 1, 7, -2]);
    blob(g, '#927fbd', -4.5, 1.5, 6, 5.4);
    eye(g, -7, 0.5);
    eye(g, -3, 0.5);
    eye(g, -8.6, -2.2);
    eye(g, -1.8, -2.4);
    blob(g, '#f4a7b9', -8.6, 3.4, 1.2, 0.8);
    blob(g, '#f4a7b9', -1.4, 3.4, 1.2, 0.8);
  },
  // 새끼 이무기: 푸른 몸을 세 번 굽이치고 작은 뿔과 여의주
  '🐍': (g, now) => {
    for (let i = 13; i >= 0; i--) {
      const x = -5 + i * 1.5;
      const y = 5 - Math.sin(i * 0.75 + now / 240) * 3.4 - (i < 4 ? (4 - i) * 2.2 : 0);
      blob(g, i % 2 ? '#1c7ed6' : '#228be6', x, y, 4.4 - i * 0.2, 4.2 - i * 0.2);
      if (i % 3 === 0) blob(g, '#a5d8ff', x, y + 2, 2.4 - i * 0.1, 1.3);
    }
    line(g, '#ffe066', 1.6, [-5, -9, -3.4, -13, -1.5, -14]);
    line(g, '#ffe066', 1.6, [-8, -9, -8.4, -13]);
    blob(g, '#339af0', -7.5, -5, 5.6, 4.8);
    blob(g, '#74c0fc', -11, -3.5, 3.2, 2.6);
    eye(g, -7.8, -6);
    line(g, '#ffe066', 0.9, [-12, -2.5, -15, -1 + Math.sin(now / 200)]);
    const spark = 0.6 + Math.sin(now / 110) * 0.4;
    blob(g, `rgba(255,236,153,${spark * 0.6})`, -13, 6, 4.4, 4.4);
    blob(g, '#fff3bf', -13, 6, 2.4, 2.4);
  },
  // 흰 범 새끼: 하얀 털에 푸른 줄무늬
  '🐯': (g, now) => {
    const wag = Math.sin(now / 260) * 3;
    line(g, '#f1f3f9', 3, [10, 2, 15, -2, 15 + wag * 0.4, -8]);
    line(g, '#5c6fb1', 3, [15 + wag * 0.3, -6.4, 15 + wag * 0.4, -8]);
    for (const x of [-3, 1, 6, 10]) blob(g, '#dfe4f2', x, 8, 2.1, 3.4);
    blob(g, '#f8f9fd', 4, 1.5, 10, 6.6);
    for (const x of [2, 6, 10]) line(g, '#5c6fb1', 1.5, [x, -4.4, x - 1, 0.5]);
    blob(g, '#f8f9fd', -11, -9.4, 2.4, 2.4);
    blob(g, '#f8f9fd', -2.6, -9.4, 2.4, 2.4);
    blob(g, '#f6b8c4', -11, -9.2, 1.2, 1.2);
    blob(g, '#f6b8c4', -2.6, -9.2, 1.2, 1.2);
    blob(g, '#ffffff', -7, -3.5, 7, 6.3);
    line(g, '#5c6fb1', 1.4, [-7, -9.4, -7, -7]);
    line(g, '#5c6fb1', 1.4, [-1, -4, -3, -3.4]);
    line(g, '#5c6fb1', 1.4, [-13, -4, -11.4, -3.4]);
    eye(g, -9.8, -3.6, '#1864ab');
    eye(g, -5, -3.6, '#1864ab');
    blob(g, '#e8798f', -7.4, -1, 1.2, 0.9);
    line(g, '#495057', 0.8, [-9, 1, -7.4, 0.2, -5.8, 1]);
  },
  // 불새: 노을빛 몸, 끝이 타오르는 긴 꽁지와 날갯짓
  '🦩': (g, now) => {
    const flap = Math.sin(now / 170);
    for (const [i, end] of [-9, -2, 6].entries()) {
      const wave = Math.sin(now / 210 + i) * 2.4;
      line(g, '#f03e3e', 3.4, [4, 2, 11, end * 0.5 + 2, 18, end + wave]);
      line(g, '#ffa94d', 1.7, [6, 2, 11, end * 0.5 + 2, 18, end + wave]);
      const tip = 2.4 + Math.sin(now / 95 + i * 2) * 0.7;
      blob(g, '#ffd43b', 18.5, end + wave, tip, tip);
      blob(g, '#e8590c', 18.5, end + wave, tip * 0.45, tip * 0.45);
    }
    line(g, '#e67700', 1.4, [-1, 7, -1, 11, -3, 11]);
    line(g, '#e67700', 1.4, [3, 7, 3, 11, 1, 11]);
    blob(g, '#f03e3e', 1, 2, 8, 6.2, -0.2);
    blob(g, '#ff922b', -1.5, 4, 5, 3.6);
    for (const [k, color] of [
      [1, '#e03131'],
      [0.72, '#ff922b'],
      [0.44, '#ffd43b'],
    ] as const) {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(-3 * k, 0);
      g.quadraticCurveTo(2 * k, -13 * k * flap - 5 * k, 12 * k, -15 * k * flap - 3 * k);
      g.quadraticCurveTo(11 * k, -3 * k, 5 * k, 3 * k);
      g.fill();
    }
    blob(g, '#f03e3e', -7, -6, 4.8, 4.6);
    for (const [dx, h] of [
      [-8, 5],
      [-5.6, 7],
      [-3.4, 5],
    ] as const)
      line(g, '#ffd43b', 1.6, [dx, -10, dx + 1.6, -10 - h - Math.sin(now / 110 + dx)]);
    line(g, '#ffd43b', 2.6, [-11.4, -5.6, -14, -4.4]);
    eye(g, -8, -6.6);
  },
  // 달 토끼: 은빛 털, 등 뒤의 달무리와 이마의 초승달
  '🐇': (g, now) => {
    const halo = 0.3 + Math.sin(now / 520) * 0.12;
    blob(g, `rgba(255,236,153,${halo})`, 0, -3, 16, 16);
    blob(g, '#ffffff', 11.5, 3, 3.4, 3.2);
    blob(g, '#e9ecf8', 4, 3, 9, 7);
    blob(g, '#ffffff', 5, 1.5, 6.4, 4);
    blob(g, '#ced4ea', 7, 9, 4.4, 1.9);
    blob(g, '#ced4ea', -3, 9, 2.6, 1.8);
    const perk = Math.sin(now / 340) * 0.09;
    for (const [x, turn] of [
      [-8.4, -0.16 + perk],
      [-3.6, 0.26 - perk],
    ] as const) {
      blob(g, '#ffffff', x, -13, 2.4, 6.8, turn);
      blob(g, '#ffc9d6', x, -12.6, 1.1, 4.8, turn);
    }
    blob(g, '#ffffff', -6, -3, 6.4, 5.8);
    blob(g, '#ffd43b', -6, -6.4, 2, 2);
    blob(g, '#ffffff', -5.1, -6.9, 1.7, 1.7);
    eye(g, -8.8, -2.6, '#c2255c');
    eye(g, -3.6, -2.6, '#c2255c');
    blob(g, '#ff8fab', -6.4, -0.4, 1, 0.8);
    for (let i = 0; i < 3; i++) {
      const t = (now / 1500 + i / 3) % 1;
      blob(g, `rgba(255,224,102,${1 - t})`, 12 - i * 11, -4 - t * 13, 1.1, 1.1);
    }
  },
  // 하늘 고래: 별이 박힌 밤하늘빛 몸, 하얀 배, 머리 위 물기둥
  '🐋': (g, now) => {
    const swim = Math.sin(now / 320);
    line(g, '#364fc7', 5, [9, 0, 14, -2 + swim * 1.5]);
    blob(g, '#4263eb', 16.5, -5 + swim * 2, 4.4, 2, -0.7);
    blob(g, '#4263eb', 17, 0.5 + swim * 2, 4.4, 2, 0.6);
    blob(g, '#364fc7', 0, 0, 12.5, 8.6);
    blob(g, '#e7f5ff', -3, 4.4, 9, 4);
    for (const x of [-8, -4.6, -1.2, 2.2]) line(g, '#a5d8ff', 0.8, [x, 3, x + 0.6, 7]);
    blob(g, '#4263eb', 1.5, 5 + swim, 5.4, 2.2, 0.6 + swim * 0.2);
    for (const [i, x] of [-5, 0, 4, 7].entries()) {
      const k = 0.7 + Math.sin(now / 240 + i * 2) * 0.4;
      blob(g, '#fff3bf', x, -4.6 + (i % 2) * 2.6, k, k);
    }
    eye(g, -8.4, 0.4);
    blob(g, '#ffa8c0', -7, 3, 1.5, 0.9);
    for (const side of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const t = (now / 900 + i / 3) % 1;
        const size = 1.7 - t;
        blob(g, '#74c0fc', -2 + side * t * 6, -9 - Math.sin(t * Math.PI) * 7, size, size);
      }
  },
  // 천마: 새하얀 몸, 무지갯빛 갈기, 구름을 밟는 발과 날개
  '🦄': (g, now) => {
    const flap = Math.sin(now / 200);
    const step = Math.sin(now / 130) * 1.5;
    const mane = ['#b197fc', '#74c0fc', '#8ce99a', '#ffd43b'] as const;
    mane.forEach((c, i) =>
      line(g, c, 2, [11, -1 + i, 16, 1 + i * 1.5 + flap, 17 - i, 7 + i + flap]),
    );
    for (const [x, d] of [
      [-4, step],
      [0, -step],
      [7, step],
      [10, -step],
    ] as const) {
      line(g, '#dbe4ff', 2.8, [x, 3, x + d, 9]);
      blob(g, 'rgba(255,255,255,0.85)', x + d, 10.6, 3.2, 1.7);
    }
    blob(g, '#ffffff', 3.5, 0, 9.4, 5.6);
    line(g, '#ffffff', 6, [-3, -2, -7.5, -10]);
    mane.forEach((c, i) =>
      line(g, c, 1.9, [-4.6 + i * 0.7, -13 + i * 3, 0.4 + i * 0.6, -9 + i * 3]),
    );
    blob(g, '#ffffff', -9.5, -11, 5, 3.6, -0.45);
    blob(g, '#ffd8e4', -13, -9.4, 2.2, 1.9);
    line(g, '#ffffff', 2.2, [-6.4, -14, -5.8, -17]);
    eye(g, -9.2, -12, '#364fc7');
    for (const [k, color] of [
      [1, '#dbe4ff'],
      [0.68, '#ffffff'],
    ] as const) {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, -1);
      g.quadraticCurveTo(3 * k, -11 * k * flap - 7 * k, 15 * k, -13 * k * flap - 6 * k);
      g.quadraticCurveTo(13 * k, -2 * k, 7 * k, 2);
      g.fill();
    }
  },
};

/** 새끼 용(M8-06e): 물빛 몸을 굽이치고, 해와 달을 한쪽씩 품은 뿔과 짧은 발 */
const drawBabyDragon = (g: Ctx, now: number): void => {
  for (let i = 15; i >= 0; i--) {
    const x = -6 + i * 1.55;
    const y = 4 - Math.sin(i * 0.62 + now / 260) * 4 - (i < 4 ? (4 - i) * 2 : 0);
    const r = 4.6 - i * 0.2;
    if (i % 2 === 0) {
      const hue = ['#ff922b', '#d0bfff', '#ffd43b', '#9775fa'][(i / 2) % 4]!;
      line(g, hue, 2.2, [x, y - r + 1, x + 1.6, y - r - 2.6]);
    }
    blob(g, i % 2 ? '#0ca678' : '#20c997', x, y, r, r);
    if (i % 3 === 0) blob(g, '#c3fae8', x, y + r * 0.5, r * 0.55, r * 0.35);
  }
  const step = Math.sin(now / 200) * 1.4;
  line(g, '#0ca678', 2.2, [1, 7, 0 + step, 11]);
  line(g, '#0ca678', 2.2, [9, 6, 10 - step, 10]);
  line(g, '#ff8787', 2, [-2, -8, 2.5, -10 + step * 0.4]);
  line(g, '#ffa94d', 2, [-2.5, -5, 2.5, -6 + step * 0.4]);
  line(g, '#ffe066', 1.9, [-5.4, -11, -3.4, -15.5, -1, -16.5]);
  line(g, '#ffe066', 1.9, [-10, -11, -11, -15.5, -9.6, -17.5]);
  blob(g, '#20c997', -8, -6.5, 6.4, 5.6);
  blob(g, '#96f2d7', -12, -4.4, 3.8, 3);
  blob(g, '#087f5b', -13.6, -5.4, 0.6, 0.6);
  blob(g, '#087f5b', -11.4, -5.7, 0.6, 0.6);
  eye(g, -8.4, -8, '#0b3142');
  blob(g, '#ffa8a8', -6, -4.4, 1.4, 0.9);
  const sway = Math.sin(now / 240) * 1.6;
  line(g, '#fff9db', 0.9, [-14, -3.4, -18, -1.5 + sway]);
  line(g, '#fff9db', 0.9, [-12, -2.4, -15, 1.6 + sway]);
  const glow = 0.7 + Math.sin(now / 300) * 0.3;
  blob(g, `rgba(255,236,153,${glow * 0.45})`, -14, 7, 5, 5);
  blob(g, '#fff3bf', -14, 7, 2.8, 2.8);
  blob(g, '#343a56', -13.1, 6.7, 2, 2.2);
};
ART['🐲'] = drawBabyDragon;
ART[KIT] = (g, now) => {
  g.translate(-1, 9);
  drawKit(g, now, { moving: false, face: -1, k: 0.56 });
};

// ── 자라면 달라지는 모습 (M9-04) ─────────────────────────────

/** 펫마다의 두 빛깔: 몸을 도는 빛과 그 속의 밝은 빛 */
const HUES: Record<string, readonly [string, string]> = {
  '🐖': ['#ff6b1a', '#ffd43b'],
  '🕷️': ['#b197fc', '#f1f3f9'],
  '🐍': ['#339af0', '#c5f6fa'],
  '🐯': ['#748ffc', '#ffffff'],
  '🦩': ['#ff6b35', '#ffe066'],
  '🐇': ['#ffe066', '#ffffff'],
  '🐋': ['#5c7cfa', '#fff3bf'],
  '🦄': ['#b197fc', '#ffffff'],
  '🐲': ['#20c997', '#ffe066'],
};
const TAU = Math.PI * 2;

function star(g: Ctx, color: string, x: number, y: number, r: number, turn = 0): void {
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = turn + (i / 8) * TAU;
    const k = i % 2 ? r * 0.38 : r;
    g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  g.fill();
}
const flame = (g: Ctx, x: number, y: number, h: number, now: number, colors: readonly string[]) => {
  const lick = h + Math.sin(now / 90 + x) * h * 0.18;
  colors.forEach((c, i) => {
    const k = 1 - i * 0.34;
    blob(g, c, x, y - (lick / 2) * k, h * 0.27 * k, (lick / 2) * k);
  });
};
/** 작은 관. x, y는 이마 한가운데 */
function crown(g: Ctx, x: number, y: number, now: number, gem: string): void {
  g.fillStyle = '#ffd43b';
  g.strokeStyle = '#e67700';
  g.lineWidth = 0.7;
  g.beginPath();
  g.moveTo(x - 4.2, y);
  g.lineTo(x - 4.8, y - 5);
  g.lineTo(x - 2, y - 2.6);
  g.lineTo(x, y - 6.4);
  g.lineTo(x + 2, y - 2.6);
  g.lineTo(x + 4.8, y - 5);
  g.lineTo(x + 4.2, y);
  g.closePath();
  g.fill();
  g.stroke();
  blob(g, gem, x, y - 2, 1.1, 1.1);
  if (Math.sin(now / 260) > 0.5) star(g, '#ffffff', x + 4.6, y - 5.4, 2.4, now / 600);
}

/** 몸 뒤: 한 번 자라면 도는 빛, 두 번이면 빛 고리, 세 번이면 등 뒤에 해와 달 같은 원이 뜬다 */
export function drawBehind(g: Ctx, emoji: string, form: number, now: number, glow: string): void {
  const [main, bright] = HUES[emoji] ?? [glow, '#ffffff'];
  if (form >= 3) {
    const r = 19 + Math.sin(now / 500) * 0.8;
    g.save();
    g.translate(1, -4);
    g.rotate(now / 5200);
    g.globalAlpha *= 0.55;
    for (let i = 0; i < 12; i++) {
      g.rotate(TAU / 12);
      g.fillStyle = i % 2 ? main : bright;
      g.beginPath();
      g.moveTo(r * 0.8, -1.8);
      g.lineTo(r * (i % 2 ? 1.22 : 1.42), 0);
      g.lineTo(r * 0.8, 1.8);
      g.fill();
    }
    g.restore();
    const disc = g.createRadialGradient(1, -4, 3, 1, -4, r);
    disc.addColorStop(0, `${bright}00`);
    disc.addColorStop(0.7, `${main}44`);
    disc.addColorStop(1, `${bright}cc`);
    g.fillStyle = disc;
    g.beginPath();
    g.arc(1, -4, r, 0, TAU);
    g.fill();
  }
  if (form >= 2) {
    g.save();
    g.translate(0, 9.5);
    g.scale(1, 0.34);
    g.rotate(now / 900);
    g.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      g.strokeStyle = i % 2 ? bright : main;
      g.lineWidth = 2.6;
      g.beginPath();
      g.arc(0, 0, 16, (i / 3) * TAU, (i / 3) * TAU + 1.5);
      g.stroke();
    }
    g.restore();
  }
}

/** 몸 위에 더해지는 것. 왼쪽을 보는 그림에 맞췄다 */
const GROWN: Record<string, (g: Ctx, form: number, now: number) => void> = {
  // 숯돼지: 등의 불길이 커지고, 발굽마다 불이 붙고 엄니가 난다
  '🐖': (g, form, now) => {
    for (const [x, h] of [
      [-2, 12],
      [3, 16],
      [8, 13],
      [12, 9],
    ] as const)
      flame(g, x, -4, h, now, ['#e8590c', '#ff922b', '#fff3bf']);
    if (form < 2) return;
    for (const x of [-4, 0, 5, 9]) flame(g, x, 12, 5, now + x * 40, ['#ff922b', '#ffe066']);
    line(g, '#fff9db', 1.9, [-10.6, 3.6, -13.6, 2.6, -14.6, -0.6]);
    line(g, '#fff9db', 1.9, [-7.6, 4.2, -8.6, 2, -8.2, -0.4]);
  },
  // 꼬마 거미: 은빛 관, 머리 위에 늘어진 별 거미줄
  '🕷️': (g, form, now) => {
    crown(g, -5, -4.2, now, '#b197fc');
    if (form < 2) return;
    for (let i = 0; i < 5; i++) {
      const a = Math.PI + (i / 4) * Math.PI;
      const [x, y] = [3 + Math.cos(a) * 17, -2 + Math.sin(a) * 15];
      line(g, 'rgba(241,243,249,0.75)', 0.8, [4, -4, x, y]);
      star(g, i % 2 ? '#ffffff' : '#d0bfff', x, y, 2.6, now / 700 + i);
    }
  },
  // 새끼 이무기: 뿔이 사슴뿔처럼 갈라지고, 수염이 길어지고 구름을 탄다
  '🐍': (g, form, now) => {
    for (const [x, d] of [
      [-5, 1],
      [-8.6, -1],
    ] as const) {
      line(g, '#ffe066', 1.9, [x, -9, x + d * 3, -15, x + d * 2.4, -19]);
      line(g, '#ffe066', 1.5, [x + d * 2.2, -13.6, x + d * 6, -16]);
    }
    if (form < 2) return;
    const sway = Math.sin(now / 230) * 2;
    line(g, '#fff9db', 1, [-12, -3.4, -18, -2 + sway, -19, 3 + sway]);
    line(g, '#fff9db', 1, [-10, -1.4, -14, 2 + sway, -13, 5]);
    for (const [x, r] of [
      [-8, 4],
      [-2, 5],
      [5, 4.6],
      [11, 3.6],
    ] as const)
      blob(g, 'rgba(231,245,255,0.92)', x + sway * 0.4, 10.4, r, r * 0.52);
  },
  // 흰 범 새끼: 목에 갈기가 일고, 이마의 무늬가 빛나고 꼬리 끝에 푸른 불이 붙는다
  '🐯': (g, form, now) => {
    for (let i = 0; i < 6; i++) {
      const y = -8 + i * 2.6;
      const w = Math.sin(now / 160 + i) * 1.2;
      line(g, i % 2 ? '#bac8ff' : '#ffffff', 2.4, [-0.6, y, 4 + w, y - 2]);
    }
    const lit = 0.6 + Math.sin(now / 240) * 0.4;
    line(g, `rgba(66,99,235,${lit})`, 1.6, [-9, -8, -5, -8]);
    line(g, `rgba(66,99,235,${lit})`, 1.6, [-8.4, -6, -5.6, -6]);
    if (form < 2) return;
    flame(g, 15.4 + Math.sin(now / 260), -5, 11, now, ['#4263eb', '#91a7ff', '#ffffff']);
    for (const x of [-3, 1, 6, 10]) flame(g, x, 12, 4.4, now + x * 50, ['#748ffc', '#dbe4ff']);
  },
  // 불새: 볏이 관처럼 서고, 꽁지마다 불꽃 눈이 하나 더, 끝내 온몸에 불티가 인다
  '🦩': (g, form, now) => {
    for (const [x, y, h] of [
      [-10, -10, 9],
      [-7, -10.6, 13],
      [-4, -10, 9],
    ] as const)
      flame(g, x, y, h, now, ['#ffd43b', '#fff9db']);
    if (form < 2) return;
    for (const [i, end] of [-13, 11].entries()) {
      const wave = Math.sin(now / 210 + i * 2) * 2.4;
      line(g, '#ffd43b', 2.4, [5, 2, 13, end * 0.5 + 2, 21, end + wave]);
      star(g, '#fff3bf', 22, end + wave, 3.4, now / 400);
    }
    if (form < 3) return;
    for (let i = 0; i < 6; i++) {
      const t = (now / 1100 + i / 6) % 1;
      blob(g, `rgba(255,212,59,${1 - t})`, -12 + i * 5.4, 8 - t * 26, 1.5, 1.5);
    }
  },
  // 달 토끼: 귀에 별 꽂이, 초승달 목걸이, 끝내 절구를 멘다
  '🐇': (g, form, now) => {
    star(g, '#ffd43b', -1.8, -12, 3.6, now / 900);
    blob(g, '#ffe066', -5.6, 4, 2.8, 2.8);
    blob(g, '#ffffff', -4.7, 3, 2.3, 2.3);
    if (form < 2) return;
    for (let i = 0; i < 4; i++) {
      const a = now / 1300 + (i / 4) * TAU;
      star(g, i % 2 ? '#fff3bf' : '#ffc9d6', Math.cos(a) * 17, -3 + Math.sin(a) * 12, 2.6, a);
    }
    if (form < 3) return;
    const pound = Math.abs(Math.sin(now / 420)) * 4;
    line(g, '#c08457', 2.4, [9, -14 - pound, 9, -3 - pound]);
    blob(g, '#e9c46a', 9, -14 - pound, 3.8, 2.4);
    blob(g, '#a9714b', 9, 1.4, 4.4, 3);
    blob(g, '#fff9f0', 9, -0.2, 3.2, 1.4);
  },
  // 하늘 고래: 별을 이고, 지느러미에 구름을 달고, 끝내 별자리를 두른다
  '🐋': (g, form, now) => {
    for (const [i, x] of [-9, -4, 1].entries())
      star(g, '#fff3bf', x, -10 - (i % 2) * 2.4 + Math.sin(now / 300 + i), 3, now / 800);
    if (form < 2) return;
    for (const [x, y, r] of [
      [-10, 8, 4],
      [-4, 10, 5.4],
      [4, 10, 5],
      [10, 7.6, 3.8],
    ] as const)
      blob(g, 'rgba(255,255,255,0.88)', x + Math.sin(now / 500 + x) * 1.2, y, r, r * 0.55);
    if (form < 3) return;
    const at = [0, 1, 2, 3, 4, 5].map((i) => {
      const a = now / 2400 + (i / 6) * TAU;
      return [Math.cos(a) * 21, -2 + Math.sin(a) * 13] as const;
    });
    line(g, 'rgba(255,243,191,0.55)', 0.8, [...at, at[0]!].flat());
    at.forEach(([x, y], i) => star(g, i % 2 ? '#ffffff' : '#ffe066', x, y, 2.8, now / 500));
  },
  // 천마: 이마에 빛 뿔, 발굽에 번개, 끝내 갈기가 은하수가 된다
  '🦄': (g, form, now) => {
    line(g, '#ffd43b', 2.6, [-9.4, -14, -12.4, -22]);
    line(g, '#fff9db', 1.1, [-9.8, -15, -12.2, -21.4]);
    if (Math.sin(now / 220) > 0) star(g, '#ffffff', -12.6, -22.4, 3.4, now / 500);
    if (form < 2) return;
    for (const x of [-4, 0, 7, 10]) {
      const j = Math.sin(now / 60 + x * 3) * 1.4;
      line(g, '#ffd43b', 1.2, [x, 8, x + 2 + j, 10.4, x - 1, 11.4, x + 2, 14]);
    }
    if (form < 3) return;
    for (let i = 0; i < 16; i++) {
      const t = (now / 2600 + i / 16) % 1;
      const x = -4 + t * 27;
      const y = -12 + Math.sin(t * 5 + now / 700) * 4 + t * 8;
      const hue = ['#b197fc', '#74c0fc', '#ffffff', '#ffd43b'][i % 4]!;
      if (i % 4 === 0) star(g, hue, x, y, 3 * (1 - t) + 1, now / 400);
      else blob(g, hue, x, y, 1.7 * (1 - t) + 0.5, 1.7 * (1 - t) + 0.5);
    }
  },
  // 새끼 용: 뿔이 갈라지고, 여의주가 둘이 되고, 끝내 해와 달의 날개가 돋는다
  '🐲': (g, form, now) => {
    line(g, '#ffe066', 2, [-3.4, -15.5, 1.4, -20]);
    line(g, '#ffe066', 2, [-11, -15.5, -14.6, -20]);
    if (form < 2) return;
    for (let i = 0; i < 2; i++) {
      const a = now / 900 + i * Math.PI;
      const [x, y] = [Math.cos(a) * 19, 1 + Math.sin(a) * 8];
      blob(g, i ? 'rgba(208,191,255,0.5)' : 'rgba(255,212,59,0.5)', x, y, 4.6, 4.6);
      blob(g, i ? '#e5dbff' : '#fff3bf', x, y, 2.6, 2.6);
    }
    if (form < 3) return;
    const flap = Math.sin(now / 260);
    for (const [k, c] of [
      [1, '#ffa94d'],
      [0.72, '#ffe066'],
      [0.44, '#fff9db'],
    ] as const) {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(1, -3);
      g.quadraticCurveTo(4 * k, -16 * k - 6 * k * flap, 19 * k, -20 * k - 7 * k * flap);
      g.quadraticCurveTo(16 * k, -7 * k, 8 * k, -1);
      g.fill();
    }
  },
};

/** 승급해서 전설이 된 펫은 제 모습 그대로 관을 쓰고 별을 두른다 */
export function drawGrown(g: Ctx, emoji: string, form: number, now: number, glow: string): void {
  const own = GROWN[emoji];
  if (own) return own(g, form, now);
  crown(g, 0, -10, now, glow);
  if (form < 2) return;
  for (let i = 0; i < 4; i++) {
    const a = now / 1100 + (i / 4) * TAU;
    star(g, i % 2 ? '#ffffff' : glow, Math.cos(a) * 16, Math.sin(a) * 11, 2.8, a);
  }
}

// ── 숨은 빛깔 (M9-04 ③) ─────────────────────────────────────

const SHEET = 128;
let sheets: [HTMLCanvasElement, HTMLCanvasElement] | null = null;
const still = new Map<string, HTMLCanvasElement>();

/** 몸만 그 빛깔로 물들인 그림. 그림 문자는 한 번만 물들이고, 움직이는 그림은 늘 새로 물들인다 */
function dyed(emoji: string, coat: string, now: number): HTMLCanvasElement {
  const key = `${emoji}${coat}`;
  const kept = still.get(key);
  if (kept) return kept;
  const make = () => {
    const c = document.createElement('canvas');
    c.width = c.height = SHEET;
    return c;
  };
  const own = ART[emoji];
  const [plain, out] = own ? (sheets ??= [make(), make()]) : [make(), make()];
  const a = plain.getContext('2d')!;
  a.setTransform(1, 0, 0, 1, 0, 0);
  a.clearRect(0, 0, SHEET, SHEET);
  a.translate(SHEET / 2, SHEET / 2);
  if (own) {
    a.scale(3, 3);
    own(a, now);
  } else {
    a.font = '66px system-ui, sans-serif';
    a.textAlign = 'center';
    a.textBaseline = 'middle';
    a.fillStyle = '#000';
    a.fillText(emoji, 0, 0);
  }
  const b = out.getContext('2d')!;
  b.globalCompositeOperation = 'source-over';
  b.clearRect(0, 0, SHEET, SHEET);
  b.drawImage(plain, 0, 0);
  b.fillStyle = coat;
  for (const [mode, alpha] of [
    ['color', 0.85],
    ['soft-light', 0.6],
    ['source-over', 0.2],
  ] as const) {
    b.globalCompositeOperation = mode;
    b.globalAlpha = alpha;
    b.fillRect(0, 0, SHEET, SHEET);
  }
  b.globalAlpha = 1;
  b.globalCompositeOperation = 'destination-in';
  b.drawImage(plain, 0, 0);
  if (!own) still.set(key, out);
  return out;
}

export function drawCoat(g: Ctx, emoji: string, coat: string, size: number, now: number): void {
  const w = (size / 22) * (SHEET / 3);
  g.drawImage(dyed(emoji, coat, now), -w / 2, -w / 2, w, w);
  // 몸에서 같은 빛깔이 반짝인다
  for (let i = 0; i < 3; i++) {
    const t = (now / 1500 + i / 3) % 1;
    const r = size * 0.045 * Math.sin(t * Math.PI);
    const x = Math.cos(i * 2.4 + Math.floor(now / 1500 + i / 3)) * size * 0.42;
    blob(g, '#ffffff', x, size * (0.25 - t * 0.6), r, r);
    blob(g, coat, x, size * (0.25 - t * 0.6), r * 0.6, r * 0.6);
  }
}
