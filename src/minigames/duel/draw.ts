/** 전투·탐험이 함께 쓰는 그림: 글자·막대·땅·주인공과 무기 */
import { ARENA, type DuelState } from '../../core/duel';
import type { CombatConfig, CombatWeapon, ExploreSite, FoeCard, PathKind } from '../../data/schema';
import { drawFigure, HERO, robeGlow, shadow } from '../../gfx/figure';
import type { StageView } from '../engine/types';

type Ctx = CanvasRenderingContext2D;
export type Theme = ExploreSite['theme'];

export function textAt(
  g: Ctx,
  str: string,
  x: number,
  y: number,
  size: number,
  color: string,
  outline = true,
): void {
  g.font = `800 ${size}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (outline) {
    g.lineWidth = 4;
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(255,255,255,0.9)';
    g.strokeText(str, x, y);
  }
  g.fillStyle = color;
  g.fillText(str, x, y);
}

export function disc(g: Ctx, x: number, y: number, r: number, color: string): void {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

export function emojiAt(g: Ctx, emoji: string, x: number, y: number, size: number): void {
  g.font = `${size}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#000';
  g.fillText(emoji, x, y);
}

/** 큰 사냥의 불꼬리(M8-06a): 뒤로 부채처럼 펼쳐 일렁인다 */
export function drawTails(
  g: Ctx,
  x: number,
  y: number,
  r: number,
  o: { count: number; back: 1 | -1; now: number; calm: boolean },
): void {
  const { count, back, now, calm } = o;
  for (let i = 0; i < count; i++) {
    const k = count === 1 ? 0 : i / (count - 1) - 0.5;
    const sway = calm ? 0 : Math.sin(now / 210 + i * 1.3) * 0.13;
    const a = -Math.PI / 2 + back * 0.55 + k * 1.9 + sway;
    const long = r * (1.75 + 0.25 * Math.cos(k * 3) + (calm ? 0 : Math.sin(now / 130 + i) * 0.08));
    const [cx, cy] = [Math.cos(a), Math.sin(a)];
    const root = { x: x + back * r * 0.35, y: y + r * 0.35 };
    for (const [w, l, color] of [
      [0.36, 1, 'rgba(232,89,12,0.85)'],
      [0.24, 0.8, 'rgba(255,146,43,0.95)'],
      [0.12, 0.55, 'rgba(255,224,102,0.95)'],
    ] as const) {
      const tip = { x: root.x + cx * long * l, y: root.y + cy * long * l };
      const mid = { x: root.x + cx * long * l * 0.55, y: root.y + cy * long * l * 0.55 };
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(root.x, root.y);
      g.quadraticCurveTo(mid.x - cy * r * w * 1.7, mid.y + cx * r * w * 1.7, tip.x, tip.y);
      g.quadraticCurveTo(mid.x + cy * r * w * 1.7, mid.y - cx * r * w * 1.7, root.x, root.y);
      g.fill();
    }
  }
}

/** 위에서 본 큰 나방(M8-06a): 눈알 무늬 날개 두 쌍. 머리가 위쪽이고 open은 날개를 편 정도 */
export function drawMoth(g: Ctx, r: number, o: { open: number; glow: boolean }): void {
  g.save();
  g.scale(r / 25, r / 25);
  for (const side of [-1, 1]) {
    g.save();
    g.scale(side * o.open, 1);
    // 아랫날개를 먼저 깔고 윗날개를 덮는다
    for (const [color, edge, path] of [
      ['#9d90c4', '#5a4f82', [4, 4, 30, 4, 40, 26, 20, 36, 10, 34, 4, 22]],
      ['#c9bfe6', '#6b5f94', [4, 0, 14, -30, 48, -36, 54, -16, 46, 8, 20, 12]],
    ] as const) {
      const [ax, ay, bx, by, cx, cy, dx, dy, ex, ey, fx, fy] = path;
      g.fillStyle = color;
      g.strokeStyle = edge;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(ax, ay);
      g.bezierCurveTo(bx, by, cx, cy, dx, dy);
      g.bezierCurveTo(ex, ey, fx, fy, ax, ay + 5);
      g.closePath();
      g.fill();
      g.stroke();
    }
    disc(g, 34, -14, 8.5, '#4a3f6b');
    disc(g, 34, -14, 5.5, o.glow ? '#ff8787' : '#f3e9b0');
    disc(g, 35, -14, 2.4, '#2b2342');
    disc(g, 22, 21, 4.5, '#4a3f6b');
    disc(g, 22, 21, 2.4, '#f3e9b0');
    g.restore();
    // 더듬이와 눈
    g.strokeStyle = '#4a3f6b';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(side * 2, -16);
    g.quadraticCurveTo(side * 5, -28, side * 13, -30);
    g.stroke();
  }
  g.fillStyle = '#efe9fb';
  g.beginPath();
  g.ellipse(0, 6, 6.5, 19, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#7d70a8';
  for (const y of [8, 14, 20]) g.fillRect(-5, y, 10, 2.5);
  disc(g, 0, -13, 7, '#efe9fb');
  for (const side of [-1, 1]) disc(g, side * 3.6, -15, 2.4, o.glow ? '#e03131' : '#2b2342');
  g.restore();
}

/** 위에서 본 까마귀(M8-06a). 머리가 위쪽이고 open은 날개를 편 정도 */
export function drawCrow(g: Ctx, r: number, o: { open: number; glow: boolean }): void {
  g.save();
  g.scale(r / 25, r / 25);
  g.fillStyle = '#17142b';
  g.beginPath();
  g.moveTo(-9, 34);
  g.lineTo(0, 14);
  g.lineTo(9, 34);
  g.lineTo(3, 31);
  g.lineTo(0, 36);
  g.lineTo(-3, 31);
  g.closePath();
  g.fill();
  for (const side of [-1, 1]) {
    g.save();
    g.scale(side * o.open, 1);
    g.fillStyle = '#231f3d';
    g.strokeStyle = '#4b4480';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(3, -10);
    g.quadraticCurveTo(26, -28, 54, -10);
    // 깃 끝이 갈라진다
    for (const [x, y] of [
      [46, 0],
      [48, 9],
      [37, 9],
      [37, 18],
      [26, 14],
      [24, 22],
      [5, 13],
    ] as const)
      g.lineTo(x, y);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
  }
  g.fillStyle = '#17142b';
  g.beginPath();
  g.ellipse(0, 3, 8.5, 18, 0, 0, Math.PI * 2);
  g.fill();
  disc(g, 0, -16, 8, '#231f3d');
  g.fillStyle = '#8b8a99';
  g.beginPath();
  g.moveTo(-3.5, -22);
  g.lineTo(0, -34);
  g.lineTo(3.5, -22);
  g.closePath();
  g.fill();
  for (const side of [-1, 1]) disc(g, side * 4, -18, 2.4, o.glow ? '#ff4d4d' : '#ffe066');
  g.restore();
}

/** 번개 장어(M8-06a): body는 머리부터 꼬리까지의 마디. 번개를 두르면 온몸이 노랗게 빛난다 */
export function drawEel(
  g: Ctx,
  body: readonly { x: number; y: number }[],
  r: number,
  o: { dir: number; hot: boolean; glow: boolean; now: number; lift: number },
): void {
  const thick = (i: number) => r * (0.62 - 0.46 * (i / body.length) ** 1.4);
  g.save();
  g.translate(0, -o.lift);
  if (o.hot)
    for (const [i, v] of body.entries()) disc(g, v.x, v.y, thick(i) + 6, 'rgba(255,224,102,0.55)');
  for (let i = body.length - 1; i > 0; i--)
    disc(g, body[i]!.x, body[i]!.y, thick(i) + 1.6, '#16283d');
  for (let i = body.length - 1; i > 0; i--) {
    const v = body[i]!;
    disc(g, v.x, v.y, thick(i), i % 3 === 0 ? '#ffd43b' : '#2f5d82');
    disc(g, v.x, v.y, thick(i) * 0.4, i % 3 === 0 ? '#fff3bf' : '#3f78a3');
  }
  const head = body[0]!;
  g.translate(head.x, head.y);
  g.rotate(o.dir);
  g.fillStyle = '#16283d';
  g.beginPath();
  g.ellipse(4, 0, r * 0.95, r * 0.72, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#2f5d82';
  g.beginPath();
  g.ellipse(4, 0, r * 0.87, r * 0.64, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#16283d';
  g.lineWidth = 2;
  g.beginPath();
  g.arc(r * 0.35, 0, r * 0.42, -0.9, 0.9);
  g.stroke();
  for (const side of [-1, 1]) {
    disc(g, r * 0.4, side * r * 0.36, 4.6, '#fff');
    disc(g, r * 0.46, side * r * 0.36, 2.6, o.glow ? '#e03131' : '#16283d');
  }
  g.restore();
}

/**
 * 숯덩이(M8-06b): 모난 숯을 뭉친 몸. heat(0~1)가 오를수록 금에서 불빛이 새고 머리에 불길이 인다.
 * crust(0~1)는 남은 껍질, null이면 껍질이 없다
 */
export function drawLump(
  g: Ctx,
  r: number,
  o: { heat: number; crust: number | null; tired: boolean; glow: boolean; now: number },
): void {
  const { heat, crust, now } = o;
  const edge = (i: number) => r * (1.04 + Math.sin(i * 2.7) * 0.1 + (i % 2) * 0.06);
  const spot = (i: number, k: number): [number, number] => {
    const a = (i / 11) * Math.PI * 2;
    return [Math.cos(a) * edge(i) * k, Math.sin(a) * edge(i) * k * 0.96];
  };
  const body = (k: number, color: string) => {
    g.fillStyle = color;
    g.beginPath();
    for (let i = 0; i < 11; i++) g.lineTo(...spot(i, k));
    g.closePath();
    g.fill();
  };
  // 머리의 불길
  for (const [w, color] of [
    [1, '#e8590c'],
    [0.66, '#ff922b'],
    [0.36, '#ffe066'],
  ] as const) {
    if (o.tired) break;
    g.fillStyle = color;
    for (let i = -2; i <= 2; i++) {
      const tall = r * (0.5 + heat * 0.75) * w * (1.25 - Math.abs(i) * 0.25);
      const sway = Math.sin(now / 95 + i * 1.7) * r * 0.1;
      const x = i * r * 0.34;
      g.beginPath();
      g.moveTo(x - r * 0.24 * w, -r * 0.62);
      g.quadraticCurveTo(x - r * 0.2 * w, -r * 0.8 - tall * 0.5, x + sway, -r * 0.78 - tall);
      g.quadraticCurveTo(x + r * 0.2 * w, -r * 0.8 - tall * 0.5, x + r * 0.24 * w, -r * 0.62);
      g.fill();
    }
  }
  for (const side of [-1, 1]) disc(g, side * r * 0.5, r * 0.92, r * 0.24, '#1b1614');
  if (heat > 0.5) body(1.14, `rgba(255,120,30,${(heat - 0.5) * 0.7})`);
  body(1.06, '#120e0d');
  body(1, crust === null ? '#2f2724' : '#8d8580');
  // 금: 가운데에서 바깥으로 꺾이며 뻗는다. 껍질이 깨질수록 많이 보인다
  const many = crust === null ? 11 : Math.round((1 - crust) * 9) + 1;
  const pulse = 0.75 + Math.sin(now / 160) * 0.25;
  const lit = o.tired ? '#6b5a52' : `rgba(255,${Math.round(110 + heat * 120)},40,${pulse})`;
  g.strokeStyle = lit;
  g.lineWidth = 1.6 + heat * 1.8;
  g.lineJoin = 'round';
  g.beginPath();
  for (let i = 0; i < many; i++) {
    const n = (i * 4) % 11;
    g.moveTo(...spot(n, 0.3));
    g.lineTo(...spot(n + 0.4, 0.62));
    g.lineTo(...spot(n, 0.96));
  }
  g.stroke();
  // 모난 면의 밝은 모서리
  g.strokeStyle = 'rgba(255,255,255,0.16)';
  g.lineWidth = 2;
  g.beginPath();
  for (let i = 6; i < 10; i++) g.lineTo(...spot(i, 0.9));
  g.stroke();
  for (const side of [-1, 1]) {
    g.save();
    g.translate(side * r * 0.34, -r * 0.08);
    g.rotate(side * 0.28);
    g.fillStyle = o.tired ? '#adb5bd' : o.glow ? '#fff3bf' : '#ffd43b';
    g.beginPath();
    g.ellipse(0, 0, r * 0.2, r * (o.tired ? 0.05 : 0.14), 0, 0, Math.PI * 2);
    g.fill();
    if (!o.tired) disc(g, 0, 0, r * 0.07, '#c92a2a');
    g.restore();
  }
  g.strokeStyle = o.tired ? '#adb5bd' : '#ffa94d';
  g.lineWidth = 2.4;
  g.beginPath();
  for (let i = 0; i <= 6; i++) g.lineTo((i - 3) * r * 0.13, r * (0.36 + (i % 2) * 0.12));
  g.stroke();
}

/** 위에서 본 거미(M8-06b). 머리가 위쪽이고, walk로 다리가 움직인다 */
export function drawSpider(
  g: Ctx,
  r: number,
  o: { walk: number; glow: boolean; tired: boolean; baby: boolean },
): void {
  g.save();
  g.scale(r / 30, r / 30);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  // 여덟 다리: 앞의 둘은 앞으로, 뒤의 둘은 뒤로 꺾인다
  for (const side of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const step = Math.sin(o.walk + i * 1.7 + (side > 0 ? Math.PI : 0)) * (o.tired ? 0 : 4);
      const slack = o.tired ? 8 : 0;
      const [kx, ky] = [
        [24, -26],
        [33, -11],
        [33, 9],
        [25, 25],
      ][i]!;
      const [fx, fy] = [
        [27, -50],
        [51, -22],
        [51, 21],
        [32, 50],
      ][i]!;
      for (const [w, color] of [
        [o.baby ? 9 : 6.5, '#2b2342'],
        [o.baby ? 5 : 3, i % 2 ? '#8f86b5' : '#6d6296'],
      ] as const) {
        g.strokeStyle = color;
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(side * 7, -6 + i * 4);
        g.lineTo(side * kx!, ky! + step * 0.5);
        g.lineTo(side * (fx! - slack), fy! + step);
        g.stroke();
      }
    }
  // 배: 안개가 소용돌이치는 무늬
  g.fillStyle = '#2b2342';
  g.beginPath();
  g.ellipse(0, 17, 22, 25, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = o.tired ? '#a49fb8' : '#6d6296';
  g.beginPath();
  g.ellipse(0, 17, 19, 22, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = o.glow ? '#ffd8f0' : '#d9d3f0';
  g.lineWidth = 2.6;
  g.beginPath();
  for (let i = 0; i < 26; i++) {
    const a = i * 0.48;
    g.lineTo(Math.cos(a) * i * 0.56, 17 + Math.sin(a) * i * 0.66);
  }
  g.stroke();
  // 머리와 여덟 눈
  disc(g, 0, -13, 14.5, '#2b2342');
  disc(g, 0, -13, 12, '#8f86b5');
  for (const side of [-1, 1]) {
    g.strokeStyle = '#2b2342';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(side * 5, -23);
    g.quadraticCurveTo(side * 9, -31, side * 3, -33);
    g.stroke();
    for (const [x, y, k] of [
      [3.6, -18, 2.9],
      [8.4, -16, 2.1],
      [3, -12, 1.6],
      [7, -10.5, 1.4],
    ] as const)
      disc(g, side * x, y, k, o.tired ? '#495057' : o.glow ? '#ff6b6b' : '#ffe066');
  }
  g.restore();
}

/** 바닥에 붙은 거미줄. stay(0~1)는 남은 만큼 */
export function drawSilk(g: Ctx, x: number, y: number, r: number, stay: number): void {
  g.save();
  g.translate(x, y);
  g.globalAlpha = Math.min(1, stay * 6);
  disc(g, 0, 0, r, 'rgba(226,221,245,0.42)');
  g.strokeStyle = 'rgba(255,255,255,0.95)';
  g.lineWidth = 1.7;
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + x;
    g.moveTo(0, 0);
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  for (const k of [0.32, 0.62, 0.92])
    for (let i = 0; i < 8; i++) {
      const [a, b] = [(i / 8) * Math.PI * 2 + x, ((i + 1) / 8) * Math.PI * 2 + x];
      g.moveTo(Math.cos(a) * r * k, Math.sin(a) * r * k);
      const mid = (a + b) / 2;
      g.quadraticCurveTo(
        Math.cos(mid) * r * k * 0.78,
        Math.sin(mid) * r * k * 0.78,
        Math.cos(b) * r * k,
        Math.sin(b) * r * k,
      );
    }
  g.stroke();
  g.strokeStyle = 'rgba(109,98,150,0.55)';
  g.lineWidth = 1.4;
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.stroke();
  g.restore();
}

/** 긴 몸을 가진 것의 빛깔 */
export interface SerpentSkin {
  ink: string;
  dark: string;
  scale: string;
  light: string;
  fin: string;
  finHot: string;
  mane: string;
  maneHot: string;
  horn: string;
  beard: string;
  aura: string;
  weary: string;
  wearyLight: string;
  /** 발 넷과 물결 꼬리(용) */
  legs?: true;
}
const IMUGI_SKIN: SerpentSkin = {
  ink: '#1b1740',
  dark: '#3b3f98',
  scale: '#4c53b8',
  light: '#747ce0',
  fin: '#f59f00',
  finHot: '#ffe066',
  mane: '#e67700',
  maneHot: '#ff922b',
  horn: '#fff3bf',
  beard: '#ffd43b',
  aura: 'rgba(255,224,102,0.5)',
  weary: '#8287b8',
  wearyLight: '#a8acce',
};
const DRAGON_SKIN: SerpentSkin = {
  ink: '#0b3142',
  dark: '#1098ad',
  scale: '#3bc9db',
  light: '#c5f6fa',
  fin: '#e3fafc',
  finHot: '#ffffff',
  mane: '#ff6b35',
  maneHot: '#ff6b35',
  horn: '#ffe8a1',
  beard: '#ffffff',
  aura: 'rgba(197,246,250,0.55)',
  weary: '#83aeb8',
  wearyLight: '#c3d9de',
  legs: true,
};
/** 용의 갈기와 등지느러미는 고비마다 불·안개·번개·그림자의 빛깔이 된다 */
const DRAGON_MANES = [
  { mane: '#ff6b35', fin: '#ffc078', aura: 'rgba(255,146,43,0.5)' },
  { mane: '#e5dbff', fin: '#f3f0ff', aura: 'rgba(229,219,255,0.6)' },
  { mane: '#ffd43b', fin: '#fff3bf', aura: 'rgba(255,224,102,0.55)' },
  { mane: '#5f3dc4', fin: '#9775fa', aura: 'rgba(95,61,196,0.5)' },
];
/** 성난 용(M8-06e): 먹빛 비늘 틈으로 붉은 빛이 샌다 */
const RAGING_SKIN: SerpentSkin = {
  ...DRAGON_SKIN,
  ink: '#12060a',
  dark: '#2b1a33',
  scale: '#4a2545',
  light: '#e03131',
  horn: '#ffe066',
  beard: '#ff8787',
};
export const dragonSkin = (stage: number, raging = false): SerpentSkin => {
  const { mane, fin, aura } = DRAGON_MANES[Math.min(stage, DRAGON_MANES.length - 1)]!;
  return { ...(raging ? RAGING_SKIN : DRAGON_SKIN), mane, maneHot: mane, fin, finHot: fin, aura };
};

/** 용의 발 넷과 물결처럼 퍼지는 꼬리 */
function drawPaws(
  g: Ctx,
  body: readonly { x: number; y: number }[],
  r: number,
  skin: SerpentSkin,
  now: number,
): void {
  g.lineCap = 'round';
  for (const [k, i] of [4, 11].entries()) {
    const v = body[i]!;
    const to = body[i - 1]!;
    const a = Math.atan2(to.y - v.y, to.x - v.x);
    for (const side of [-1, 1]) {
      const swing = Math.sin(now / 170 + k * 2 + side) * 0.25;
      const b = a + side * (1.25 + swing);
      const knee = { x: v.x + Math.cos(b) * r * 0.95, y: v.y + Math.sin(b) * r * 0.95 };
      for (const [w, color] of [
        [r * 0.36, skin.ink],
        [r * 0.22, skin.scale],
      ] as const) {
        g.strokeStyle = color;
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(v.x, v.y);
        g.lineTo(knee.x, knee.y);
        g.stroke();
      }
      g.strokeStyle = skin.horn;
      g.lineWidth = 2.6;
      g.beginPath();
      for (const t of [-0.6, 0, 0.6]) {
        g.moveTo(knee.x, knee.y);
        g.lineTo(knee.x + Math.cos(b + t) * r * 0.34, knee.y + Math.sin(b + t) * r * 0.34);
      }
      g.stroke();
    }
  }
  const tip = body[body.length - 1]!;
  const near = body[body.length - 3]!;
  const a = Math.atan2(tip.y - near.y, tip.x - near.x);
  g.fillStyle = skin.mane;
  for (const t of [-0.55, 0, 0.55]) {
    const b = a + t + Math.sin(now / 160 + t * 3) * 0.15;
    const long = r * (t ? 0.85 : 1.15);
    g.beginPath();
    g.moveTo(tip.x + Math.cos(a + 1.5) * 4, tip.y + Math.sin(a + 1.5) * 4);
    g.quadraticCurveTo(
      tip.x + Math.cos(b + 0.4) * long * 0.7,
      tip.y + Math.sin(b + 0.4) * long * 0.7,
      tip.x + Math.cos(b) * long,
      tip.y + Math.sin(b) * long,
    );
    g.lineTo(tip.x + Math.cos(a - 1.5) * 4, tip.y + Math.sin(a - 1.5) * 4);
    g.fill();
  }
}

/** 얼음 기둥. 솟는 동안 grow(0~1) */
export function drawPillar(g: Ctx, x: number, y: number, r: number, grow: number): void {
  const tall = r * 2.5 * grow;
  shadow(g, x, y + r * 0.35, r * 1.05);
  for (const [dx, w, h, face, side] of [
    [-r * 0.55, r * 0.62, 0.62, '#a5d8ff', '#74c0fc'],
    [r * 0.55, r * 0.6, 0.72, '#a5d8ff', '#4dabf7'],
    [0, r * 0.9, 1, '#e7f5ff', '#91d5ff'],
  ] as const) {
    const top = y + r * 0.35 - tall * h;
    for (const [color, to] of [
      [face, -1],
      [side, 1],
    ] as const) {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(x + dx + w * 0.1, top);
      g.lineTo(x + dx + (to * w) / 2, top + tall * h * 0.28);
      g.lineTo(x + dx + (to * w) / 2, y + r * 0.35);
      g.lineTo(x + dx + w * 0.1, y + r * 0.45);
      g.closePath();
      g.fill();
    }
    g.strokeStyle = '#1864ab';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(x + dx + w * 0.1, top);
    g.lineTo(x + dx - w / 2, top + tall * h * 0.28);
    g.lineTo(x + dx - w / 2, y + r * 0.35);
    g.lineTo(x + dx + w / 2, y + r * 0.35);
    g.lineTo(x + dx + w / 2, top + tall * h * 0.28);
    g.closePath();
    g.stroke();
  }
}

/** 번개 이무기(M8-06b): body는 머리부터 꼬리까지의 마디. 등지느러미와 갈기, 사슴 같은 뿔이 있다 */
export function drawImugi(
  g: Ctx,
  body: readonly { x: number; y: number }[],
  r: number,
  o: { dir: number; hot: boolean; glow: boolean; tired: boolean; now: number },
  skin: SerpentSkin = IMUGI_SKIN,
): void {
  const thick = (i: number) => r * (0.6 - 0.44 * (i / body.length) ** 1.6);
  g.save();
  if (o.hot) for (const [i, v] of body.entries()) disc(g, v.x, v.y, thick(i) + 7, skin.aura);
  for (let i = body.length - 1; i > 0; i--) disc(g, body[i]!.x, body[i]!.y, thick(i) + 2, skin.ink);
  if (skin.legs) drawPaws(g, body, r, skin, o.now);
  for (let i = body.length - 1; i > 0; i--) {
    const v = body[i]!;
    const to = body[i - 1]!;
    const a = Math.atan2(to.y - v.y, to.x - v.x);
    disc(g, v.x, v.y, thick(i), i % 2 ? skin.dark : skin.scale);
    // 등지느러미와 비늘의 금빛 테
    g.fillStyle = o.hot || o.glow ? skin.finHot : skin.fin;
    g.beginPath();
    g.moveTo(v.x + Math.cos(a) * 5, v.y + Math.sin(a) * 5);
    g.lineTo(v.x + Math.cos(a + 2.5) * thick(i) * 0.75, v.y + Math.sin(a + 2.5) * thick(i) * 0.75);
    g.lineTo(v.x + Math.cos(a - 2.5) * thick(i) * 0.75, v.y + Math.sin(a - 2.5) * thick(i) * 0.75);
    g.closePath();
    g.fill();
  }
  const head = body[0]!;
  g.translate(head.x, head.y);
  g.rotate(o.dir);
  g.scale(r / 29, r / 29);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  // 갈기
  g.fillStyle = o.glow ? skin.maneHot : skin.mane;
  for (let i = -3; i <= 3; i++) {
    const a = Math.PI + i * 0.36;
    const wave = Math.sin(o.now / 110 + i) * 3;
    g.beginPath();
    g.moveTo(Math.cos(a + 0.3) * 15, Math.sin(a + 0.3) * 15);
    g.lineTo(Math.cos(a) * 36, Math.sin(a) * 34 + wave);
    g.lineTo(Math.cos(a - 0.3) * 15, Math.sin(a - 0.3) * 15);
    g.closePath();
    g.fill();
  }
  for (const side of [-1, 1]) {
    // 뿔
    for (const [w, color] of [
      [7, skin.ink],
      [3.6, skin.horn],
    ] as const) {
      g.strokeStyle = color;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(-4, side * 11);
      g.quadraticCurveTo(-16, side * 20, -26, side * 19);
      g.moveTo(-14, side * 18);
      g.lineTo(-17, side * 28);
      g.stroke();
    }
    // 수염
    g.strokeStyle = skin.beard;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(26, side * 7);
    g.quadraticCurveTo(38, side * 18, 26, side * (27 + Math.sin(o.now / 140 + side) * 3));
    g.stroke();
  }
  const face = (grow: number, color: string) => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(-15 - grow, 0);
    g.quadraticCurveTo(-13, -19 - grow, 6, -17 - grow);
    g.quadraticCurveTo(18, -12 - grow, 31 + grow, -9 - grow);
    g.quadraticCurveTo(37 + grow, 0, 31 + grow, 9 + grow);
    g.quadraticCurveTo(18, 12 + grow, 6, 17 + grow);
    g.quadraticCurveTo(-13, 19 + grow, -15 - grow, 0);
    g.fill();
  };
  face(2, skin.ink);
  face(0, o.tired ? skin.weary : skin.scale);
  g.fillStyle = o.tired ? skin.wearyLight : skin.light;
  g.beginPath();
  g.ellipse(17, 0, 14, 6, 0, 0, Math.PI * 2);
  g.fill();
  for (const side of [-1, 1]) {
    disc(g, 28, side * 4, 1.6, skin.ink);
    disc(g, 7, side * 10, 5, skin.ink);
    disc(g, 7, side * 10, 3.8, o.tired ? '#adb5bd' : o.glow ? '#ff6b6b' : '#ffe066');
    disc(g, 8.6, side * 10, 1.7, skin.ink);
  }
  g.restore();
}

/** 싸움터를 가로질러 누운 이무기의 몸통. fade(0~1)는 사라지기 직전에 옅어진다 */
export function drawImugiBody(
  g: Ctx,
  a: { x: number; y: number },
  b: { x: number; y: number },
  half: number,
  o: { now: number; fade: number },
): void {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (length < 2) return;
  g.save();
  g.globalAlpha = o.fade;
  g.translate(a.x, a.y);
  g.rotate(Math.atan2(b.y - a.y, b.x - a.x));
  g.fillStyle = 'rgba(0,0,0,0.18)';
  g.fillRect(0, -half + 7, length, half * 2);
  g.fillStyle = '#1b1740';
  g.fillRect(0, -half - 2, length, half * 2 + 4);
  g.fillStyle = '#4c53b8';
  g.fillRect(0, -half, length, half * 2);
  g.fillStyle = '#747ce0';
  g.fillRect(0, half * 0.45, length, half * 0.55);
  const flow = (o.now / 14) % 20;
  g.lineWidth = 2;
  g.strokeStyle = '#3b3f98';
  g.beginPath();
  for (let x = flow; x < length; x += 20) {
    g.moveTo(x - 7, -half);
    g.quadraticCurveTo(x + 5, 0, x - 7, half);
  }
  g.stroke();
  g.fillStyle = '#f59f00';
  for (let x = flow; x < length - 4; x += 20) {
    g.beginPath();
    g.moveTo(x - 7, -6);
    g.lineTo(x + 6, -1);
    g.lineTo(x - 7, 4);
    g.closePath();
    g.fill();
  }
  g.restore();
}

/**
 * 옆에서 본 흰 그늘 범(M8-06b). 왼쪽을 본다. walk로 다리가 움직인다.
 * ghost면 떨어져 나온 그림자: 새까맣고 눈만 빛난다
 */
export function drawTiger(
  g: Ctx,
  r: number,
  o: { walk: number; glow: boolean; tired: boolean; ghost: boolean; now: number },
): void {
  const ink = o.ghost ? '#120c26' : '#2b2342';
  const fur = o.ghost ? '#241a45' : o.tired ? '#dcdce8' : '#ffffff';
  const dim = o.ghost ? '#1a1236' : '#c9c8e6';
  g.save();
  g.scale(r / 27, r / 27);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  // 등에서 피어오르는 그늘
  if (!o.ghost)
    for (let i = 0; i < 7; i++) {
      const t = (o.now / 1300 + i / 7) % 1;
      const x = -14 + i * 8 + Math.sin(i * 3 + t * 4) * 5;
      disc(g, x, -12 - t * 26, 8 * (1 - t) + 1, `rgba(72,49,140,${0.45 * (1 - t)})`);
    }
  // 꼬리
  const sway = Math.sin(o.now / 190) * 6;
  for (const [w, color] of [
    [10, ink],
    [6, fur],
  ] as const) {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(24, 0);
    g.bezierCurveTo(42, 4, 40, -22 + sway, 52, -24 + sway);
    g.stroke();
  }
  disc(g, 51, -24 + sway, 4.4, ink);
  // 다리: 먼 쪽 둘, 가까운 쪽 둘
  const leg = (x: number, phase: number, color: string) => {
    const swing = Math.sin(o.walk + phase) * 7;
    for (const [w, c] of [
      [13, ink],
      [9, color],
    ] as const) {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x, 8);
      g.lineTo(x + swing, 23);
      g.lineTo(x + swing - 3, 24);
      g.stroke();
    }
  };
  leg(-9, Math.PI, dim);
  leg(23, 0, dim);
  // 몸
  const body = (grow: number, color: string) => {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(7, 1, 25 + grow, 14 + grow, -0.06, 0, Math.PI * 2);
    g.fill();
  };
  body(2.2, ink);
  body(0, fur);
  leg(-14, 0, fur);
  leg(17, Math.PI, fur);
  g.fillStyle = fur;
  g.beginPath();
  g.ellipse(4, 3, 20, 10, 0, 0, Math.PI * 2);
  g.fill();
  // 줄무늬
  g.strokeStyle = o.ghost ? '#3b2a73' : ink;
  g.lineWidth = 3;
  g.beginPath();
  for (let i = 0; i < 5; i++) {
    const x = -3 + i * 7;
    g.moveTo(x, -12);
    g.quadraticCurveTo(x + 4, -6, x + 1, 0);
  }
  g.stroke();
  // 머리
  const bow = o.tired ? 7 : 0;
  g.translate(-21, -9 + bow);
  for (const side of [-1, 1]) {
    disc(g, side * 10, -11, 6.4, ink);
    disc(g, side * 10, -11, 4.2, o.ghost ? '#3b2a73' : '#f3c4d3');
  }
  disc(g, 0, 0, 16.6, ink);
  disc(g, 0, 0, 14.6, fur);
  disc(g, -4.5, 7, 6, o.ghost ? '#2e2158' : '#f1efff');
  disc(g, 3.5, 7, 6, o.ghost ? '#2e2158' : '#f1efff');
  g.strokeStyle = o.ghost ? '#3b2a73' : ink;
  g.lineWidth = 2.4;
  g.beginPath();
  // 이마의 무늬와 볼의 줄
  g.moveTo(-5, -11);
  g.lineTo(4, -11);
  g.moveTo(-4, -7.5);
  g.lineTo(3, -7.5);
  g.moveTo(-0.5, -12);
  g.lineTo(-0.5, -4);
  g.moveTo(14, 0);
  g.lineTo(9, 1);
  g.moveTo(13, 5);
  g.lineTo(9, 5);
  g.moveTo(-14, 0);
  g.lineTo(-11, 1);
  g.stroke();
  for (const side of [-1, 1]) {
    const x = side * 6 - 0.8;
    if (o.tired) {
      g.beginPath();
      g.moveTo(x - 2.6, -0.5);
      g.lineTo(x + 2.6, 0.8);
      g.stroke();
      continue;
    }
    const eye = o.glow ? '#ff6b6b' : '#74c0fc';
    disc(g, x, 0, 6.5, o.ghost || o.glow ? 'rgba(255,224,102,0.35)' : 'rgba(0,0,0,0)');
    disc(g, x, 0, 3.7, o.ghost ? '#ffe066' : ink);
    if (!o.ghost) {
      disc(g, x, 0, 2.9, eye);
      disc(g, x - 0.5, 0, 1.4, '#0b0820');
    }
  }
  g.fillStyle = o.ghost ? '#0b0820' : '#e8799a';
  g.beginPath();
  g.moveTo(-3, 3.5);
  g.lineTo(2, 3.5);
  g.lineTo(-0.5, 6.5);
  g.closePath();
  g.fill();
  // 달처럼 휜 송곳니
  g.fillStyle = o.ghost ? '#ffe066' : '#fff3bf';
  g.strokeStyle = ink;
  g.lineWidth = 0.9;
  for (const x of [-5, 4]) {
    g.beginPath();
    g.moveTo(x - 1.8, 9);
    g.lineTo(x + 1.8, 9);
    g.lineTo(x, 16);
    g.closePath();
    g.fill();
    g.stroke();
  }
  g.restore();
}

/** 떠 있는 여의주. crack(0~1)이 오를수록 금이 간다. charge(0~1)가 차면 벼락을 부른다 */
export function drawOrb(
  g: Ctx,
  r: number,
  o: { crack: number; charge: number; now: number },
): void {
  const beat = Math.sin(o.now / 120) * 2;
  const glow = g.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 2.5);
  glow.addColorStop(0, `rgba(255,236,153,${0.5 + o.charge * 0.4})`);
  glow.addColorStop(1, 'rgba(255,236,153,0)');
  g.fillStyle = glow;
  g.fillRect(-r * 2.5, -r * 2.5, r * 5, r * 5);
  g.strokeStyle = '#e67700';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(0, 0, r + 6 + beat * 0.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * o.charge);
  g.stroke();
  disc(g, 0, 0, r + 1.5, '#7a4a00');
  disc(g, 0, 0, r, '#ffd43b');
  disc(g, -r * 0.2, -r * 0.2, r * 0.66, '#ffec99');
  disc(g, -r * 0.35, -r * 0.4, r * 0.24, '#ffffff');
  const n = Math.round(o.crack * 6);
  g.strokeStyle = '#7a4a00';
  g.lineWidth = 2;
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = i * 2.2 + 0.4;
    g.moveTo(Math.cos(a) * r * 0.15, Math.sin(a) * r * 0.15);
    g.lineTo(Math.cos(a + 0.35) * r * 0.55, Math.sin(a + 0.35) * r * 0.55);
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.stroke();
}

/** 두 점 사이에 튀는 번개. seed가 바뀔 때마다 모양이 바뀐다 */
export function drawBolt(
  g: Ctx,
  a: { x: number; y: number },
  b: { x: number; y: number },
  seed: number,
  width: number,
): void {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const n = Math.max(3, Math.round(Math.hypot(dx, dy) / 16));
  for (const [w, color] of [
    [width * 2.4, 'rgba(255,224,102,0.45)'],
    [width, '#fffbe0'],
  ] as const) {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(a.x, a.y);
    for (let i = 1; i < n; i++) {
      const off = Math.sin(seed * 12.9 + i * 78.2) * 7;
      const k = i / n;
      g.lineTo(
        a.x + dx * k - (dy / Math.hypot(dx, dy)) * off,
        a.y + dy * k + (dx / Math.hypot(dx, dy)) * off,
      );
    }
    g.lineTo(b.x, b.y);
    g.stroke();
  }
}

/** 안개와 밤 어둠의 빛깔: 바탕, 흐르는 띠 */
const FOG = {
  mist: ['203,208,226', '245,246,252'],
  night: ['14,12,34', '46,40,84'],
} as const;

/** 짙은 안개나 어둠: 내 둘레만 보인다 */
export function drawFog(
  g: Ctx,
  at: { x: number; y: number },
  thick: number,
  now: number,
  kind: keyof typeof FOG = 'mist',
): void {
  const [base, band] = FOG[kind];
  const { left, top, right, bottom } = ARENA;
  g.save();
  g.beginPath();
  g.roundRect(left - 6, top - 6, right - left + 12, bottom - top + 12, 18);
  g.clip();
  const veil = g.createRadialGradient(at.x, at.y, 58, at.x, at.y, 150);
  veil.addColorStop(0, `rgba(${base},0)`);
  veil.addColorStop(1, `rgba(${base},${0.96 * thick})`);
  g.fillStyle = veil;
  g.fillRect(left - 6, top - 6, right - left + 12, bottom - top + 12);
  for (let i = 0; i < 9; i++) {
    const x = ((i * 137 + now * 0.02 * (1 + (i % 3))) % 560) - 100;
    const y = top + 20 + i * 48;
    const far = Math.min(1, Math.max(0, Math.hypot(x - at.x, y - at.y) - 110) / 80);
    g.fillStyle = `rgba(${band},${0.4 * thick * far})`;
    g.beginPath();
    g.ellipse(x, y, 90, 22, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

const tinted = new Map<string, HTMLCanvasElement>();
/** 사람 적의 몸짓: 걸음 -1~1, 무기를 쳐든 정도 0~1 */
export interface FoePose {
  step?: number;
  raise?: number;
}

/** 손에 든 것(M9-20c). 왼쪽을 보고 선 몸의 왼손에 들린다 */
function drawArm(g: Ctx, arm: NonNullable<FoeCard['arm']>, raise: number): void {
  g.save();
  g.translate(-10, 1);
  if (arm !== 'bow') g.rotate(-0.5 + raise * 1.7);
  g.lineCap = 'round';
  const stick = (from: number, to: number, width: number, color: string) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(0, from);
    g.lineTo(0, to);
    g.stroke();
  };
  if (arm === 'club') {
    stick(5, -8, 4, '#6b4423');
    stick(-8, -19, 7.5, '#8a5a2b');
  } else if (arm === 'axe') {
    stick(8, -21, 3.5, '#5c3d20');
    g.fillStyle = '#ced4da';
    g.strokeStyle = '#495057';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(1, -21);
    g.quadraticCurveTo(-13, -26, -13, -13);
    g.quadraticCurveTo(-6, -13, 1, -11);
    g.closePath();
    g.fill();
    g.stroke();
  } else if (arm === 'bow') {
    g.strokeStyle = '#7a4a1f';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(4, 0, 13, Math.PI * 0.62, Math.PI * 1.38);
    g.stroke();
    g.strokeStyle = '#f1f3f5';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(-0.7, -12);
    g.lineTo(raise * 7, 0);
    g.lineTo(-0.7, 12);
    g.stroke();
  } else {
    g.strokeStyle = '#d8b06a';
    g.lineWidth = 2.6;
    for (const r of [6, 8.5]) {
      g.beginPath();
      g.ellipse(-1, -5, r, r * 0.8, 0, 0, Math.PI * 2);
      g.stroke();
    }
  }
  g.restore();
}

/** 두목이 두른 호랑이 가죽의 줄무늬와 귀 */
function drawPelt(g: Ctx): void {
  g.strokeStyle = '#3b2412';
  g.lineWidth = 2;
  g.lineCap = 'round';
  for (const [x, y] of [
    [-7, -3],
    [-7, 3],
    [7, -3],
    [7, 3],
  ] as const) {
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x * 0.35, y + 1.5);
    g.stroke();
  }
  // 머리 가죽을 그대로 뒤집어썼다: 두 귀와 이마의 줄
  const disc = (color: string, x: number, y: number, r: number, from = 0) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, from, Math.PI * 2);
    g.fill();
  };
  for (const x of [-7, 7]) {
    disc('#d9822b', x, -22, 4);
    disc('#fbe3c0', x, -22, 1.8);
  }
  disc('#d9822b', 0, -14.5, 9.4, Math.PI);
  g.strokeStyle = '#3b2412';
  for (const x of [-4, 0, 4]) {
    g.beginPath();
    g.moveTo(x, -22.5 + Math.abs(x) * 0.3);
    g.lineTo(x * 0.8, -18);
    g.stroke();
  }
}

/** 적의 그림. 사람이면 사람으로, 특이한 적은 제 빛깔로 물든다(그림 문자 위에만 색을 얹는다) */
export function foeAt(
  g: Ctx,
  foe: Pick<FoeCard, 'emoji'> & Partial<Pick<FoeCard, 'tint' | 'look' | 'arm'>>,
  x: number,
  y: number,
  size: number,
  pose: FoePose = {},
): void {
  if (foe.look) {
    g.save();
    g.translate(x, y + size * 0.1);
    g.scale(size / 38, size / 38);
    drawFigure(g, foe.look, { look: -0.7, step: pose.step ?? 0 });
    if (foe.arm === 'axe') drawPelt(g);
    if (foe.arm) drawArm(g, foe.arm, pose.raise ?? 0);
    g.restore();
    return;
  }
  if (!foe.tint) return emojiAt(g, foe.emoji, x, y, size);
  const side = Math.ceil(size * 1.5);
  const key = `${foe.emoji}${foe.tint}${side}`;
  let pic = tinted.get(key);
  if (!pic) {
    pic = document.createElement('canvas');
    pic.width = pic.height = side * 3;
    const p = pic.getContext('2d')!;
    p.scale(3, 3);
    emojiAt(p, foe.emoji, side / 2, side / 2, size);
    p.globalCompositeOperation = 'source-atop';
    p.globalAlpha = 0.5;
    p.fillStyle = foe.tint;
    p.fillRect(0, 0, side, side);
    tinted.set(key, pic);
  }
  g.drawImage(pic, x - side / 2, y - side / 2, side, side);
}

/** 땅 색. bush는 덤불의 어두운·밝은 색, path는 길목 */
export const LAND: Record<
  Theme,
  {
    out: string;
    ground: string;
    patch: string;
    grass: string;
    flower: string;
    path: string;
    bush: [string, string];
  }
> = {
  wood: {
    out: '#6f9a58',
    ground: '#a9c882',
    patch: 'rgba(130,175,90,0.4)',
    grass: 'rgba(80,120,60,0.4)',
    flower: '#fffdf2',
    path: '#d9c08a',
    bush: ['#4c7d39', '#639a4b'],
  },
  mist: {
    out: '#5d7379',
    ground: '#a3b8b4',
    patch: 'rgba(110,145,150,0.4)',
    grass: 'rgba(60,90,90,0.4)',
    flower: '#d9d2f0',
    path: '#c4c0a8',
    bush: ['#4f7a68', '#68967f'],
  },
  cave: {
    out: '#2f3a45',
    ground: '#93a7b3',
    patch: 'rgba(80,130,165,0.35)',
    grass: 'rgba(60,85,105,0.4)',
    flower: '#bfeaf0',
    path: '#b9b3a2',
    bush: ['#2f7f86', '#49a3a0'],
  },
  night: {
    out: '#26304f',
    ground: '#7f92b5',
    patch: 'rgba(70,90,145,0.35)',
    grass: 'rgba(45,60,105,0.45)',
    flower: '#f3efc9',
    path: '#b3b2b8',
    bush: ['#34507a', '#4a6b93'],
  },
  snow: {
    out: '#a9bccb',
    ground: '#e6eef3',
    patch: 'rgba(170,195,215,0.35)',
    grass: 'rgba(140,165,185,0.45)',
    flower: '#ffffff',
    path: '#cfd9e0',
    bush: ['#5a8474', '#e8f0f2'],
  },
};

/** 싸움터. 곳곳이 달라 보이게 vary로 풀 자리를 흩는다 */
export function drawField(g: Ctx, view: StageView, theme: Theme = 'wood', vary = 0): void {
  const land = LAND[theme];
  g.fillStyle = land.out;
  g.fillRect(0, 0, view.width, view.height);
  g.fillStyle = land.ground;
  g.beginPath();
  g.roundRect(
    ARENA.left - 6,
    ARENA.top - 6,
    ARENA.right - ARENA.left + 12,
    ARENA.bottom - ARENA.top + 12,
    18,
  );
  g.fill();
  // 풀밭: 색이 조금 다른 자리와 풀포기·꽃·잔돌을 흩는다(그림일 뿐이라 간단한 섞기로 충분하다)
  const spot = (i: number) => {
    const a = Math.sin((i + 1) * 127.1 + vary * 311.7) * 43758.5453;
    const b = Math.sin((i + 1) * 269.5 + vary * 183.3) * 28001.8384;
    return {
      x: ARENA.left + 14 + (a - Math.floor(a)) * (ARENA.right - ARENA.left - 28),
      y: ARENA.top + 16 + (b - Math.floor(b)) * (ARENA.bottom - ARENA.top - 30),
    };
  };
  g.fillStyle = land.patch;
  for (let i = 0; i < 5; i++) {
    const { x, y } = spot(100 + i);
    g.beginPath();
    g.ellipse(
      Math.max(ARENA.left + 48, Math.min(ARENA.right - 48, x)),
      y,
      34 + i * 4,
      17 + i * 2,
      0,
      0,
      Math.PI * 2,
    );
    g.fill();
  }
  g.strokeStyle = land.grass;
  g.lineWidth = 2;
  g.beginPath();
  for (let i = 0; i < 30; i++) {
    const { x, y } = spot(i);
    g.moveTo(x - 4, y - 5);
    g.lineTo(x, y);
    g.lineTo(x + 4, y - 5);
  }
  g.stroke();
  for (let i = 0; i < 12; i++) {
    const { x, y } = spot(40 + i);
    if (i % 3 === 2) {
      disc(g, x, y, 4, 'rgba(120,115,100,0.55)');
      disc(g, x + 6, y + 2, 2.5, 'rgba(120,115,100,0.55)');
    } else {
      for (const [dx, dy] of [
        [-2.5, 0],
        [2.5, 0],
        [0, -2.5],
        [0, 2.5],
      ] as const)
        disc(g, x + dx, y + dy, 2, land.flower);
      disc(g, x, y, 1.6, '#f2b84b');
    }
  }
}

/** 위쪽을 막은 바위. gaps의 x 둘레는 비워 길을 낸다 */
export function drawRim(g: Ctx, gaps: readonly number[] = []): void {
  for (let i = 0; i < 17; i++) {
    const x = ARENA.left + (i / 16) * (ARENA.right - ARENA.left);
    if (gaps.some((gx) => Math.abs(gx - x) < 34)) continue;
    disc(g, x, ARENA.top - 8, 9 + (i % 3) * 2, '#8d8a7c');
    disc(g, x - 2, ARENA.top - 11, 5 + (i % 3), '#aba797');
  }
}

/** 안개: 천천히 흐르는 흰 띠 */
export function drawMist(g: Ctx, view: StageView, now: number, thick = 1): void {
  for (let i = 0; i < 5; i++) {
    const x = ((i * 137 + now * 0.012 * (1 + (i % 2))) % (view.width + 260)) - 130;
    const y = ARENA.top + 40 + i * 78;
    g.fillStyle = `rgba(235,242,244,${0.2 * thick})`;
    g.beginPath();
    g.ellipse(x, y, 130, 30, 0, 0, Math.PI * 2);
    g.fill();
  }
}

/** 굴속: 가장자리가 어둡고 천장에서 물방울이 떨어진다 */
export function drawCave(g: Ctx, view: StageView, now: number): void {
  const cy = (ARENA.top + ARENA.bottom) / 2;
  const dark = g.createRadialGradient(view.width / 2, cy, 120, view.width / 2, cy, 300);
  dark.addColorStop(0, 'rgba(15,25,40,0)');
  dark.addColorStop(1, 'rgba(15,25,40,0.5)');
  g.fillStyle = dark;
  g.fillRect(0, ARENA.top - 20, view.width, ARENA.bottom - ARENA.top + 30);
  for (let i = 0; i < 4; i++) {
    const k = ((now + i * 700) % 2800) / 2800;
    const x = ARENA.left + 40 + ((i * 97) % (ARENA.right - ARENA.left - 80));
    const floor = ARENA.top + 90 + ((i * 131) % 260);
    if (k < 0.5) disc(g, x, floor - 80 + k * 160, 2.5, 'rgba(190,230,250,0.9)');
    else {
      g.strokeStyle = `rgba(200,235,250,${1 - k})`;
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(x, floor, (k - 0.5) * 44, (k - 0.5) * 20, 0, 0, Math.PI * 2);
      g.stroke();
    }
  }
}

/** 밤 숲: 가장자리가 어둡고 달무리와 반딧불이 떠다닌다 */
export function drawNight(g: Ctx, view: StageView, now: number): void {
  const cy = (ARENA.top + ARENA.bottom) / 2;
  const dark = g.createRadialGradient(view.width / 2, cy, 110, view.width / 2, cy, 310);
  dark.addColorStop(0, 'rgba(240,236,190,0.12)');
  dark.addColorStop(0.45, 'rgba(15,20,55,0.08)');
  dark.addColorStop(1, 'rgba(12,16,48,0.55)');
  g.fillStyle = dark;
  g.fillRect(0, ARENA.top - 20, view.width, ARENA.bottom - ARENA.top + 30);
  for (let i = 0; i < 9; i++) {
    const x = ARENA.left + 24 + ((i * 83 + Math.sin(now / 1900 + i * 2) * 26) % 290);
    const y = ARENA.top + 30 + ((i * 127) % 330) + Math.cos(now / 1500 + i) * 14;
    const glow = 0.35 + 0.35 * Math.sin(now / 420 + i * 1.7);
    disc(g, x, y, 6, `rgba(235,245,150,${glow * 0.35})`);
    disc(g, x, y, 2, `rgba(250,255,190,${0.3 + glow})`);
  }
}

/** 눈: 바람에 흔들리며 내린다. wild = 눈보라. cam을 주면 걸어도 땅에 붙어 보인다 */
export function drawSnow(
  g: Ctx,
  view: { width: number; height: number },
  now: number,
  o: { wild?: boolean; cam?: { x: number; y: number } } = {},
): void {
  const { wild = false, cam = { x: 0, y: 0 } } = o;
  const w = view.width + 40;
  const h = view.height + 40;
  if (wild) {
    g.fillStyle = 'rgba(232,240,247,0.3)';
    g.fillRect(0, 0, view.width, view.height);
  }
  g.fillStyle = 'rgba(255,255,255,0.95)';
  g.strokeStyle = 'rgba(110,142,172,0.7)';
  g.lineWidth = 1;
  g.beginPath();
  const many = Math.round((w * h) / (wild ? 3200 : 7000));
  for (let i = 0; i < many; i++) {
    const near = 0.6 + (i % 5) * 0.16;
    const drift = wild ? now * 0.24 * near : Math.sin(now / 1300 + i) * 16;
    const x = (((i * 97.3 + drift - cam.x * near) % w) + w) % w;
    const y = (((i * 61.7 + now * (wild ? 0.2 : 0.055) * near - cam.y * near) % h) + h) % h;
    const r = 1.3 + near * 1.5;
    g.moveTo(x - 20 + r, y - 20);
    g.arc(x - 20, y - 20, r, 0, 7);
  }
  g.stroke();
  g.fill();
}

/** 탐험지마다의 공기: 안개, 굴속 어둠, 달밤, 눈 */
export function drawAir(g: Ctx, view: StageView, theme: Theme | undefined, now: number): void {
  if (theme === 'mist') drawMist(g, view, now);
  if (theme === 'cave') drawCave(g, view, now);
  if (theme === 'night') drawNight(g, view, now);
  if (theme === 'snow') drawSnow(g, view, now);
}

export function bar(g: Ctx, y: number, title: string, v: number, max: number, color: string): void {
  const x = 104;
  const w = 242;
  g.font = '700 13px system-ui, sans-serif';
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillStyle = '#fff';
  g.fillText(title, 12, y + 8, 88);
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.beginPath();
  g.roundRect(x, y, w, 16, 8);
  g.fill();
  if (v > 0) {
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(x, y, Math.max(10, (w * Math.min(v, max)) / max), 16, 8);
    g.fill();
  }
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.font = '700 12px system-ui, sans-serif';
  g.fillText(`${v} / ${max}`, x + w / 2, y + 8.5);
}

export interface HeroView {
  /** 입힌 쇠의 빛깔 */
  blade?: string | null;
  /** 빈손 */
  bare?: boolean;
  /** 무기에 박은 보석의 빛깔 */
  glow?: string | null;
  /** 무기의 갈래 */
  path?: PathKind | null;
  /** 든 방패의 도구 ID */
  shield?: string | null;
  me: Pick<DuelState['me'], 'x' | 'y' | 'dir' | 'moving' | 'swing' | 'dash' | 'safeUntil'> & {
    guard?: DuelState['me']['guard'];
  };
  /** 규칙의 시각(휘두르기·구르기)과 화면의 시각(걸음·깜빡임) */
  t: number;
  now: number;
  cfg: CombatConfig['player'];
  weapon: CombatWeapon;
  /** 모으는 정도 0~1, 모으는 중인지 */
  charge?: number;
  charging?: boolean;
  /** 방금 맞음 */
  hurt?: boolean;
  /** 쓰러짐 */
  down?: boolean;
  /** 만세(제자리에서 폴짝) */
  cheer?: boolean;
  /** 바뀐 몸(M9-107)이 입혀 그린다. 그림자와 구르는 모습도 그쪽이 한다 */
  wear?: (figure: () => void) => void;
}

export function drawHero(g: Ctx, v: HeroView): void {
  const { me, t, now, cfg } = v;
  const r = cfg.radius;
  // 맞은 뒤 잠깐 깜빡인다
  if (t < me.safeUntil && !me.dash && t - me.safeUntil + cfg.safeMs > 0)
    if (Math.floor(now / 70) % 2 === 0) g.globalAlpha = 0.45;
  const step = me.moving && !me.dash ? Math.sin(now / 65) : 0;
  const figure = () =>
    drawFigure(g, HERO, {
      step,
      look: Math.cos(me.dir),
      ...(v.hurt && { flash: '#ff8787' }),
    });
  if (v.wear && !v.down) v.wear(figure);
  else {
    shadow(g, me.x, me.y + r, r);
    g.save();
    g.translate(me.x, me.y - (v.cheer ? Math.abs(Math.sin(now / 170)) * 14 : 0));
    if (me.dash) g.rotate((1 - (me.dash.until - t) / cfg.dash.ms) * Math.PI * 2);
    if (v.down) g.rotate(Math.PI / 2);
    figure();
    g.restore();
  }
  if (!v.down && !v.cheer) {
    if (!me.guard && !v.bare) drawWeapon(g, v);
    if (v.shield) drawShield(g, v, v.shield);
  }
  g.globalAlpha = 1;

  const charge = v.charge ?? 0;
  if (charge > 0.12) {
    g.strokeStyle = charge >= 1 ? '#f59f00' : 'rgba(255,255,255,0.9)';
    g.lineWidth = charge >= 1 ? 5 : 4;
    g.beginPath();
    g.arc(me.x, me.y - 3, r + 13, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * charge);
    g.stroke();
  }
}

/** 방패마다 바탕·테두리·가운데 꼭지의 빛깔 */
const SHIELDS: Record<string, readonly [string, string, string]> = {
  'tool.shield.wood': ['#6c757d', '#495057', '#adb5bd'],
  'tool.shield.thorn': ['#8a5a2b', '#5c3a18', '#dee2e6'],
  'tool.shield.mirror': ['#d0ebff', '#868e96', '#ffffff'],
  'tool.shield.shell': ['#5c8a4a', '#36562b', '#a9d08e'],
  'tool.shield.gong': ['#e0b03a', '#9c6f12', '#fff3bf'],
};

/** 방패: 평소에는 옆구리에 끼고, 막을 때는 앞으로 내민다. 막 든 참에는 테두리가 빛난다 */
function drawShield(g: Ctx, v: HeroView, id: string): void {
  const { me, t, cfg } = v;
  const [face, rim, boss] = SHIELDS[id] ?? SHIELDS['tool.shield.wood']!;
  const up = me.guard ?? null;
  const k = up ? Math.min(1, (t - up.at) / 70) : 0;
  const a = me.dir - (1 - k) * 1.9;
  const x = me.x + Math.cos(a) * (12 + k * 7);
  const y = me.y + Math.sin(a) * (10 + k * 7) + 2;
  const r = 9 + k * 6;
  if (up && t - up.at <= cfg.guard.parryMs) {
    g.save();
    g.shadowColor = '#ffd43b';
    g.shadowBlur = 18;
    disc(g, x, y, r + 3, '#ffe066');
    g.restore();
  }
  if (id === 'tool.shield.thorn') {
    g.fillStyle = '#dee2e6';
    for (let i = 0; i < 10; i++) {
      const s = (i / 10) * Math.PI * 2;
      g.beginPath();
      g.moveTo(x + Math.cos(s - 0.2) * r, y + Math.sin(s - 0.2) * r);
      g.lineTo(x + Math.cos(s) * (r + 5), y + Math.sin(s) * (r + 5));
      g.lineTo(x + Math.cos(s + 0.2) * r, y + Math.sin(s + 0.2) * r);
      g.fill();
    }
  }
  disc(g, x, y, r, rim);
  disc(g, x, y, r - 2.2, face);
  if (id === 'tool.shield.shell') {
    g.strokeStyle = rim;
    g.lineWidth = 1.4;
    for (let i = 0; i < 6; i++) {
      const s = (i / 6) * Math.PI * 2;
      g.beginPath();
      g.moveTo(x + Math.cos(s) * r * 0.35, y + Math.sin(s) * r * 0.35);
      g.lineTo(x + Math.cos(s) * (r - 2), y + Math.sin(s) * (r - 2));
      g.stroke();
    }
  }
  disc(g, x, y, r * 0.32, boss);
}

function drawWeapon(g: Ctx, v: HeroView): void {
  const { me, t, cfg, weapon } = v;
  const glow = robeGlow(v.now) ?? v.glow;
  const swing = me.swing;
  if (weapon.bow) {
    drawBow(g, v, glow);
    return;
  }
  const strike = swing?.heavy ? weapon.heavy : weapon.light;
  const thrust = strike.arc < 80;
  // 갈래에 따라 가늘거나 굵다(M9-20b)
  const { path } = v;
  const bulk =
    path === 'flurry' || path === 'daze' ? 0.7 : path === 'wave' || path === 'quake' ? 1.5 : 1;
  const long = path === 'tip' ? 8 : 0;
  const reach = strike.reach + cfg.radius;
  let angle = me.dir + (thrust ? 0 : 0.7);
  let push = 6;
  if (swing) {
    // 맞는 순간에 가운데를 지나도록
    const k = Math.min(1, (t - swing.at) / (strike.hitAt * 2));
    const half = (Math.min(strike.arc, 330) * Math.PI) / 360;
    if (thrust) {
      angle = swing.dir;
      push = 6 + Math.sin(k * Math.PI) * (reach - 44);
    } else angle = swing.dir - half + half * 2 * k;
    const fade = 1 - (t - swing.at) / strike.duration;
    g.save();
    g.globalAlpha *= 0.55 * Math.max(0, fade);
    g.fillStyle = glow ?? '#fff';
    g.beginPath();
    if (thrust) {
      const nx = Math.cos(swing.dir);
      const ny = Math.sin(swing.dir);
      g.moveTo(me.x - ny * 9, me.y + nx * 9);
      g.lineTo(me.x + nx * reach, me.y + ny * reach);
      g.lineTo(me.x + ny * 9, me.y - nx * 9);
    } else {
      g.moveTo(me.x, me.y);
      g.arc(me.x, me.y, reach, swing.dir - half, angle);
    }
    g.fill();
    g.restore();
  } else if (v.charging) angle = me.dir + (thrust ? 0 : Math.PI * 0.75);
  g.save();
  g.translate(me.x, me.y);
  g.rotate(angle);
  if (v.charging && thrust) push = -6;
  g.lineCap = 'round';
  if (glow) {
    g.shadowColor = glow;
    g.shadowBlur = 12;
  }
  if (weapon.id === 'style.spear') {
    line(g, push - 8, push + 38 + long, 4, '#8a5a2b');
    line(g, push + 38 + long, push + 48 + long, path === 'sweep' ? 9 : 6, v.blade ?? '#ced4da');
  } else if (weapon.id === 'style.club') {
    line(g, push, push + 14, 5, '#8a5a2b');
    line(g, push + 14, push + 34, 11 * bulk, v.blade ?? '#a06a35');
  } else {
    line(g, push, push + 9, 5, '#8a5a2b');
    line(g, push + 10, push + 36, 5 * bulk, v.blade ?? '#dee2e6');
  }
  g.restore();
}

/** 활: 당길수록 시위가 뒤로 가고 살이 메겨진다 */
function drawBow(g: Ctx, v: HeroView, glow: string | null | undefined): void {
  const { me, t, weapon } = v;
  const { swing } = me;
  const early = swing && t < swing.at + weapon.light.hitAt;
  const pull = v.charging ? (v.charge ?? 0) : early ? 0.5 : 0;
  g.save();
  g.translate(me.x, me.y);
  g.rotate(swing ? swing.dir : me.dir);
  g.lineCap = 'round';
  if (glow) {
    g.shadowColor = glow;
    g.shadowBlur = 12;
  }
  const bend = pull * 5;
  g.strokeStyle = v.blade ?? '#a06a35';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(12 - bend, -22);
  g.quadraticCurveTo(34, 0, 12 - bend, 22);
  g.stroke();
  // 놓은 뒤에는 시위가 떤다
  const buzz = swing && !early ? Math.sin(t / 12) * 3 * Math.max(0, 1 - (t - swing.at) / 300) : 0;
  g.strokeStyle = '#f1f3f5';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(12 - bend, -22);
  g.lineTo(12 - bend - pull * 16 + buzz, 0);
  g.lineTo(12 - bend, 22);
  g.stroke();
  if (pull > 0) {
    g.translate(12 - bend - pull * 16 + 30, 0);
    drawShaft(g, pull >= 1);
  }
  g.restore();
}

/** 화살 하나. 살촉이 (0, 0)에서 오른쪽을 본다 */
function drawShaft(g: Ctx, full: boolean): void {
  line(g, -28, 0, 2.5, '#8a5a2b');
  g.fillStyle = '#e9ecef';
  g.beginPath();
  g.moveTo(-29, -4);
  g.lineTo(-20, 0);
  g.lineTo(-29, 4);
  g.fill();
  g.fillStyle = full ? '#f59f00' : '#adb5bd';
  g.beginPath();
  g.moveTo(8, 0);
  g.lineTo(-2, -4.5);
  g.lineTo(-2, 4.5);
  g.fill();
}

/** 날아가는 화살. 끝까지 당긴 것은 긴 꼬리를 끈다 */
export function drawArrow(
  g: Ctx,
  a: { x: number; y: number; vx: number; vy: number },
  o: { full: boolean; back: boolean; glow: string | null },
): void {
  g.save();
  g.translate(a.x, a.y);
  g.rotate(Math.atan2(a.vy, a.vx));
  const color = o.glow ?? (o.back ? '#66d9e8' : '#ffffff');
  const long = o.full || o.back ? 74 : 34;
  const tail = g.createLinearGradient(-long, 0, 0, 0);
  tail.addColorStop(0, 'rgba(255,255,255,0)');
  tail.addColorStop(1, color);
  g.fillStyle = tail;
  const half = o.full ? 6 : 3;
  g.beginPath();
  g.moveTo(-long, 0);
  g.lineTo(0, -half);
  g.lineTo(0, half);
  g.fill();
  drawShaft(g, o.full);
  g.restore();
}

function line(g: Ctx, a: number, b: number, width: number, color: string): void {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  g.moveTo(a, 0);
  g.lineTo(b, 0);
  g.stroke();
}

// ── 해 먹는 어둠 (M8-11a) ───────────────────────────

/** 고비마다 삼킨 하늘이 배 속에 비친다: 해, 노을, 눈, 번개, 마지막 해 */
const DUSK_SUNS = ['#ffd43b', '#ff922b', '#a5d8ff', '#b197fc', '#fff3bf'];

/** 해 먹는 어둠: 가장자리가 일렁이는 새까만 몸, 배 속에 비치는 해, 쩍 벌어지는 입 */
export function drawDusk(
  g: Ctx,
  r: number,
  o: { stage: number; bite: number; tired: boolean; now: number },
): void {
  const { stage, bite, now } = o;
  const sun = DUSK_SUNS[Math.min(stage, DUSK_SUNS.length - 1)]!;
  // 가려진 해의 테
  const beat = 0.75 + Math.sin(now / 300) * 0.25;
  const halo = g.createRadialGradient(0, 0, r * 0.9, 0, 0, r * 1.9);
  halo.addColorStop(0, sun);
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  g.save();
  g.globalAlpha = (o.tired ? 0.25 : 0.5) * beat;
  g.fillStyle = halo;
  g.fillRect(-r * 2, -r * 2, r * 4, r * 4);
  g.restore();
  // 일렁이는 가장자리. 고비마다 길어진다
  const n = 26;
  const long = o.tired ? 0.08 : 0.16 + stage * 0.05;
  for (const [k, color] of [
    [1.08, '#3b2a63'],
    [1, '#0d0a1a'],
  ] as const) {
    g.fillStyle = color;
    g.beginPath();
    for (let i = 0; i <= n * 2; i++) {
      const a = (i / (n * 2)) * Math.PI * 2;
      const lick = i % 2 ? long * (0.7 + 0.5 * Math.sin(now / 170 + i * 1.9)) : 0;
      const d = r * k * (0.96 + lick);
      g.lineTo(Math.cos(a) * d, Math.sin(a) * d);
    }
    g.closePath();
    g.fill();
  }
  // 배 속에 비치는 해
  const inside = g.createRadialGradient(0, r * 0.38, 0, 0, r * 0.38, r * 0.62);
  inside.addColorStop(0, sun);
  inside.addColorStop(0.3, sun);
  inside.addColorStop(1, 'rgba(13,10,26,0)');
  g.save();
  g.globalAlpha = 0.45 + 0.2 * beat;
  disc(g, 0, r * 0.38, r * 0.62, 'rgba(0,0,0,0)');
  g.fillStyle = inside;
  g.fill();
  g.restore();
  // 입: 벌릴수록 크고, 안에 이가 줄지어 있다
  const w = r * (0.5 + bite * 0.22);
  const h = r * (0.1 + bite * 0.5);
  g.fillStyle = '#4a1030';
  g.beginPath();
  g.ellipse(0, r * 0.12, w, h, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#f1ecff';
  g.beginPath();
  for (let i = -2; i <= 2; i++) {
    const x = (i / 2.6) * w;
    const lip = h * Math.sqrt(Math.max(0, 1 - (x / w) ** 2));
    for (const side of [-1, 1]) {
      const y = r * 0.12 + side * lip;
      g.moveTo(x - r * 0.08, y);
      g.lineTo(x + r * 0.08, y);
      g.lineTo(x, y - side * Math.min(lip, r * 0.2));
    }
  }
  g.fill();
  // 눈
  for (const side of [-1, 1]) {
    const [x, y] = [side * r * 0.4, -r * 0.36 - bite * r * 0.12];
    if (o.tired) {
      g.strokeStyle = '#8a7fb0';
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(x - r * 0.13, y);
      g.lineTo(x + r * 0.13, y + r * 0.04);
      g.stroke();
      continue;
    }
    disc(g, x, y, r * 0.2, 'rgba(255,255,255,0.18)');
    g.fillStyle = sun;
    g.beginPath();
    g.moveTo(x - side * r * 0.2, y + r * 0.06);
    g.quadraticCurveTo(x, y - r * 0.2, x + side * r * 0.2, y - r * 0.12);
    g.quadraticCurveTo(x + side * r * 0.05, y + r * 0.16, x - side * r * 0.2, y + r * 0.06);
    g.fill();
    disc(g, x + side * r * 0.02, y - r * 0.02, r * 0.055, '#0d0a1a');
  }
}

/** 돌등. 켜지면 불빛이 흔들린다 */
export function drawLamp(g: Ctx, lit: boolean, now: number): void {
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.beginPath();
  g.ellipse(0, 15, 13, 5, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#5c6270';
  g.fillRect(-4, 0, 8, 14);
  g.fillRect(-9, 11, 18, 5);
  g.fillStyle = '#7b8394';
  g.fillRect(-9, -15, 18, 16);
  g.fillStyle = lit ? '#ffe066' : '#1f2430';
  g.fillRect(-5.5, -12, 11, 10);
  if (lit) disc(g, 0, -7, 3 + Math.sin(now / 90) * 0.8, '#ffffff');
  g.fillStyle = '#5c6270';
  g.beginPath();
  g.moveTo(-13, -14);
  g.lineTo(0, -25);
  g.lineTo(13, -14);
  g.closePath();
  g.fill();
}

/** 삼킨 하늘이 싸움터에 쏟아진다: 불티, 비, 눈, 별 */
export function drawSky(g: Ctx, kind: 'ember' | 'rain' | 'snow' | 'star', now: number): void {
  const { left, top, right, bottom } = ARENA;
  const [w, h] = [right - left, bottom - top];
  g.save();
  g.beginPath();
  g.roundRect(left - 6, top - 6, w + 12, h + 12, 18);
  g.clip();
  const many = kind === 'rain' ? 46 : 34;
  for (let i = 0; i < many; i++) {
    const x0 = left + ((i * 97.3) % w);
    if (kind === 'star') {
      const y = top + ((i * 61.7) % h);
      disc(g, x0, y, 1.6, `rgba(255,255,255,${0.35 + 0.35 * Math.sin(now / 500 + i * 1.7)})`);
      continue;
    }
    const pace = { ember: 5200, rain: 620, snow: 4200 }[kind] * (0.8 + (i % 5) * 0.12);
    const k = (now / pace + i * 0.381) % 1;
    const y = kind === 'ember' ? bottom - k * h : top + k * h;
    if (kind === 'rain') {
      g.strokeStyle = 'rgba(208,220,255,0.4)';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(x0, y);
      g.lineTo(x0 - 4, y + 15);
      g.stroke();
    } else {
      const x = x0 + Math.sin(now / 700 + i) * 12;
      const color = kind === 'snow' ? 'rgba(255,255,255,0.8)' : 'rgba(255,146,43,0.75)';
      disc(g, x, y, 1.8 + (i % 3) * 0.7, color);
    }
  }
  g.restore();
}
