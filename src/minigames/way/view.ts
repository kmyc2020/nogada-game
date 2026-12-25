/** 길 끝의 그 철 풍경 (M9-50b). 재촉하는 것 없이 거닐며 본다 */
import { cue } from '../../audio/cue';
import { isCalm } from '../../gfx/comfort';
import { HERO } from '../../gfx/figure';
import type { WayDef } from '../../data/schema';
import { person, write, type Ctx } from '../fair/frame';
import { pull, WIDE, type Point, type TrailTools } from './frame';
import type { InputFrame } from '../engine/types';

/** 하늘과 땅이 만나는 높이. 거니는 땅은 그 아래 */
const HORIZON = 210;
const ROOM = { left: 34, right: WIDE - 34, top: 322, bottom: 500 };
const GIFT: Point = { x: WIDE / 2, y: 330 };

export function makeView(
  id: WayDef['id'],
  tools: TrailTools,
  o: { gift: string | null; found: number },
) {
  const me = { x: WIDE / 2, y: 480 };
  let face = { x: 0, y: -1 };
  let moving = false;
  let now = 0;
  let took = false;
  const PAINT = { 'way.raft': pond, 'way.ice': frost, 'way.leaf': gold }[id];
  return {
    me: () => me,
    took: () => took,
    /** 받을 것이 남아 있는지 */
    waiting: () => o.gift !== null && !took,
    update(dt: number, input: InputFrame, t: number) {
      now = t;
      const to = pull(input, tools, me);
      moving = Math.hypot(to.x, to.y) > 0.15;
      if (moving) face = to;
      me.x = Math.max(ROOM.left, Math.min(ROOM.right, me.x + to.x * 130 * dt));
      me.y = Math.max(ROOM.top, Math.min(ROOM.bottom, me.y + to.y * 130 * dt));
      if (o.gift && !took && Math.hypot(me.x - GIFT.x, me.y - GIFT.y) < 46) {
        took = true;
        cue('great');
        tools.shout(tools.say('took'), { x: GIFT.x, y: GIFT.y - 60 }, '#8a4a10');
      }
    },
    draw(g: Ctx, rect: { x: number; y: number; w: number; h: number }) {
      const t = isCalm() ? 0 : now;
      PAINT(g, rect, t, o.found);
      if (o.gift && !took) {
        const bob = Math.sin(t / 300) * 4;
        g.fillStyle = 'rgba(255,236,150,0.55)';
        g.beginPath();
        g.arc(GIFT.x, GIFT.y - 18 + bob, 27 + Math.sin(t / 240) * 3, 0, 7);
        g.fill();
        write(g, o.gift, GIFT.x, GIFT.y - 18 + bob, 32);
      }
      const hop = took && !moving ? Math.abs(Math.sin(t / 260)) * 4 : 0;
      person(g, HERO, me.x, me.y, 1.5, {
        look: face.x,
        back: face.y < -0.5 && moving,
        step: moving ? Math.sin(now / 80) : 0,
        hop,
      });
    },
  };
}
type Rect = { x: number; y: number; w: number; h: number };

function sky(g: Ctx, r: Rect, top: string, low: string) {
  const s = g.createLinearGradient(0, r.y, 0, HORIZON);
  s.addColorStop(0, top);
  s.addColorStop(1, low);
  g.fillStyle = s;
  g.fillRect(r.x, r.y, r.w, HORIZON - r.y + 2);
}
function hills(g: Ctx, r: Rect, base: number, tall: number, step: number, color: string) {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(r.x, base);
  for (let x = r.x; x <= r.x + r.w + step; x += 14)
    g.lineTo(
      x,
      base - tall * (0.55 + 0.45 * Math.sin(x / step) * Math.cos(x / (step * 0.37) + tall)),
    );
  g.lineTo(r.x + r.w, base);
  g.fill();
}

/** 비 갠 연못: 무지개와 연꽃, 태워 온 개구리들의 노래 */
function pond(g: Ctx, r: Rect, t: number, frogs: number) {
  sky(g, r, '#8cc7e8', '#fdf0d0');
  g.lineWidth = 9;
  ['#ff8787', '#ffb86b', '#ffe37a', '#9be08b', '#84c5f4', '#b89af0'].forEach((c, i) => {
    g.strokeStyle = c;
    g.globalAlpha = 0.62;
    g.beginPath();
    g.arc(WIDE / 2, HORIZON + 30, 206 - i * 9, Math.PI, 0);
    g.stroke();
  });
  g.globalAlpha = 1;
  hills(g, r, HORIZON + 4, 70, 90, '#7fae7d');
  hills(g, r, HORIZON + 4, 36, 60, '#5f9663');
  g.fillStyle = '#6fb0b8';
  g.fillRect(r.x, HORIZON, r.w, r.y + r.h - HORIZON);
  g.fillStyle = 'rgba(255,255,255,0.35)';
  for (let i = 0; i < 40; i++) {
    const x = r.x + ((i * 131.7) % r.w);
    g.fillRect(x + Math.sin(t / 900 + i) * 6, HORIZON + 8 + ((i * 47) % 390), 22, 2);
  }
  for (let i = 0; i < 34; i++) {
    const x = WIDE / 2 + ((i * 97) % 1500) - 750;
    const y = HORIZON + 22 + ((i * 53) % 400);
    if (y > 296 && Math.abs(x - WIDE / 2) < 216) continue;
    const k = 0.6 + (y - HORIZON) / 500;
    g.fillStyle = i % 2 ? '#4f9553' : '#3f8349';
    g.beginPath();
    g.ellipse(x, y, 27 * k, 11 * k, 0, 0, 7);
    g.fill();
    if (i % 3 === 0) lotus(g, x, y - 12 * k + Math.sin(t / 700 + i) * 1.5, k);
  }
  // 나무 마루
  g.fillStyle = '#7a5630';
  g.fillRect(4, 306, WIDE - 8, 250);
  for (let i = 0; i < 9; i++) {
    g.fillStyle = i % 2 ? '#b98a54' : '#c4965f';
    g.fillRect(4, 302 + i * 27, WIDE - 8, 25);
  }
  for (let i = 0; i < 4; i++) {
    const [x, y] = [
      [62, 262],
      [334, 258],
      [122, 236],
      [276, 238],
    ][i]! as [number, number];
    g.fillStyle = '#3f8349';
    g.beginPath();
    g.ellipse(x, y + 9, 27, 10, 0, 0, 7);
    g.fill();
    if (i >= frogs) continue;
    write(g, '🐸', x, y - 6 - Math.abs(Math.sin(t / 260 + i * 1.7)) * 9, 27);
    const k = (t / 1700 + i * 0.29) % 1;
    g.globalAlpha = 1 - k;
    write(g, i % 2 ? '♪' : '♫', x + 20 + Math.sin(k * 6) * 5, y - 24 - k * 46, 20, '#1e5b52');
    g.globalAlpha = 1;
  }
}
function lotus(g: Ctx, x: number, y: number, k: number) {
  for (const [a, c] of [
    [-0.9, '#f3a6c4'],
    [0.9, '#f3a6c4'],
    [-0.45, '#f8c3d8'],
    [0.45, '#f8c3d8'],
    [0, '#fde0ec'],
  ] as const) {
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(x + Math.sin(a) * 9 * k, y - 5 * k, 5 * k, 12 * k, a, 0, 7);
    g.fill();
  }
}

/** 겨울 강 건너: 얼어붙은 폭포와 상고대, 벙어리장갑을 낀 눈사람들 */
function frost(g: Ctx, r: Rect, t: number, mittens: number) {
  sky(g, r, '#5f7fb8', '#fbd3c4');
  hills(g, r, HORIZON + 4, 120, 110, '#a9bcd8');
  hills(g, r, HORIZON + 4, 62, 70, '#d5e0ee');
  g.fillStyle = '#f2f7fb';
  g.fillRect(r.x, HORIZON, r.w, r.y + r.h - HORIZON);
  // 폭포
  g.fillStyle = '#6f7f95';
  g.beginPath();
  g.roundRect(118, 66, 164, 226, 26);
  g.fill();
  for (let i = 0; i < 11; i++) {
    const x = 138 + i * 12.4;
    const long = 170 + Math.sin(i * 2.1) * 34;
    g.fillStyle = ['#cfeafa', '#a9d8f2', '#e9f8ff'][i % 3]!;
    g.beginPath();
    g.moveTo(x - 9, 74);
    g.lineTo(x + 9, 74);
    g.lineTo(x + 3, 74 + long);
    g.lineTo(x - 2, 82 + long);
    g.fill();
    const k = (Math.sin(t / 420 + i * 1.9) + 1) / 2;
    g.fillStyle = `rgba(255,255,255,${(k * 0.95).toFixed(2)})`;
    g.beginPath();
    g.arc(x + 2, 110 + ((i * 37) % 120), 2.6, 0, 7);
    g.fill();
  }
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.ellipse(200, 68, 98, 17, 0, 0, 7);
  g.fill();
  g.fillStyle = '#bfe0f0';
  g.beginPath();
  g.ellipse(200, 284, 118, 19, 0, 0, 7);
  g.fill();
  // 상고대 핀 나무
  for (let i = 0; i < 12; i++) {
    const side = i % 2 ? 1 : -1;
    const x = WIDE / 2 + side * (150 + Math.floor(i / 2) * 92);
    frostTree(g, x, 274 + (i % 3) * 16, i);
  }
  for (let i = 0; i < 3; i++) {
    const x = [66, 334, 114][i]!;
    const y = [398, 392, 452][i]!;
    snowman(g, x, y, i < mittens, t);
  }
  g.fillStyle = 'rgba(255,255,255,0.95)';
  for (let i = 0; i < 46; i++) {
    const x = r.x + ((i * 83.1 + Math.sin(t / 900 + i) * 14 + r.w) % r.w);
    const y = r.y + ((i * 57.7 + t * 0.022) % r.h);
    g.beginPath();
    g.arc(x, y, 1.5 + (i % 3) * 0.7, 0, 7);
    g.fill();
  }
}
function frostTree(g: Ctx, x: number, y: number, n: number) {
  g.lineCap = 'round';
  const limb = (ax: number, ay: number, a: number, len: number, w: number) => {
    const [bx, by] = [ax + Math.cos(a) * len, ay + Math.sin(a) * len];
    g.strokeStyle = w > 3 ? '#8b93a6' : '#ffffff';
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(ax, ay);
    g.lineTo(bx, by);
    g.stroke();
    if (len < 13) return;
    limb(bx, by, a - 0.5 - (n % 3) * 0.05, len * 0.72, w * 0.68);
    limb(bx, by, a + 0.46, len * 0.7, w * 0.68);
  };
  limb(x, y, -Math.PI / 2, 38, 7);
}
function snowman(g: Ctx, x: number, y: number, warm: boolean, t: number) {
  g.fillStyle = 'rgba(70,100,130,0.2)';
  g.beginPath();
  g.ellipse(x, y + 17, 24, 8, 0, 0, 7);
  g.fill();
  g.fillStyle = '#ffffff';
  g.strokeStyle = '#c4d4e2';
  g.lineWidth = 1.5;
  for (const [dy, s] of [
    [0, 20],
    [-27, 14],
  ] as const) {
    g.beginPath();
    g.arc(x, y + dy, s, 0, 7);
    g.fill();
    g.stroke();
  }
  g.fillStyle = '#33302c';
  for (const dx of [-5, 5]) {
    g.beginPath();
    g.arc(x + dx, y - 30, 2, 0, 7);
    g.fill();
  }
  g.fillStyle = '#e8803a';
  g.beginPath();
  g.moveTo(x, y - 27);
  g.lineTo(x + 11, y - 25);
  g.lineTo(x, y - 23);
  g.fill();
  if (!warm) return;
  write(g, '🧤', x + 25, y - 14 - Math.abs(Math.sin(t / 260 + x)) * 9, 19);
  g.fillStyle = '#d1495b';
  g.fillRect(x - 12, y - 17, 24, 5);
}

/** 낙엽 굴 끝: 하늘이 뚫린 곳에 선 금빛 은행나무 */
function gold(g: Ctx, r: Rect, t: number, acorns: number) {
  g.fillStyle = '#3a2c22';
  g.fillRect(r.x, r.y, r.w, r.h);
  // 뚫린 하늘과 햇살
  g.fillStyle = '#aedcf2';
  g.beginPath();
  g.ellipse(200, 40, 186, 118, 0, 0, 7);
  g.fill();
  g.fillStyle = '#c99a4b';
  g.fillRect(r.x, 290, r.w, r.y + r.h - 290);
  g.fillStyle = '#e8b93f';
  g.beginPath();
  g.ellipse(200, 402, Math.max(230, r.w * 0.44), 118, 0, 0, 7);
  g.fill();
  // 줄기와 가지
  g.fillStyle = '#7a5434';
  g.beginPath();
  g.moveTo(170, 308);
  g.quadraticCurveTo(188, 240, 180, 150);
  g.lineTo(220, 150);
  g.quadraticCurveTo(212, 240, 232, 308);
  g.fill();
  for (let i = 0; i < 46; i++) {
    const a = i * 2.399;
    const d = Math.sqrt(i / 46) * 128;
    g.fillStyle = ['#f5c93c', '#ffdc62', '#e9b02e'][i % 3]!;
    g.beginPath();
    g.arc(
      200 + Math.cos(a) * d * 1.18 + Math.sin(t / 1300 + i) * 1.5,
      126 + Math.sin(a) * d * 0.7,
      29 - d * 0.06,
      0,
      7,
    );
    g.fill();
  }
  for (let i = 0; i < 4; i++) {
    g.fillStyle = `rgba(255,240,180,${(0.13 + Math.sin(t / 1100 + i) * 0.04).toFixed(3)})`;
    g.beginPath();
    g.moveTo(88 + i * 66, r.y);
    g.lineTo(124 + i * 66, r.y);
    g.lineTo(170 + i * 84, 500);
    g.lineTo(70 + i * 84, 500);
    g.fill();
  }
  for (let i = 0; i < 70; i++) {
    const x = 200 + Math.sin(i * 12.9) * Math.min(400, r.w * 0.45);
    const y = 312 + ((i * 41) % 190);
    drawFan(g, x, y, i, i % 2 ? '#f7d14e' : '#dba42b');
  }
  for (let i = 0; i < 16; i++) {
    const k = (t / 6200 + i / 16) % 1;
    drawFan(
      g,
      60 + ((i * 71) % 290) + Math.sin(k * 9 + i) * 20,
      90 + k * 380,
      k * 9 + i,
      '#ffe37a',
    );
  }
  for (let i = 0; i < 5; i++) {
    const x = [52, 348, 96, 306, 150][i]!;
    const y = [372, 366, 440, 446, 344][i]!;
    if (i >= acorns) continue;
    write(g, '🐿️', x, y - Math.abs(Math.sin(t / 280 + i * 1.3)) * 7, 27);
    write(g, '🌰', x + 19, y + 9, 15);
  }
}
/** 은행잎 */
function drawFan(g: Ctx, x: number, y: number, turn: number, color: string) {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x, y);
  g.arc(x, y, 8, turn, turn + 1.7);
  g.fill();
}
