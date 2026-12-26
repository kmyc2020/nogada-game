/** 굴의 무리 방에만 있는 그림(M9-101): 바닥에 남는 재주, 쏟아지는 것, 보스 여덟, 무기의 자국, 전리품과 구멍 */
import { shadow, type Ctx } from '../../gfx/figure';
import type { Point } from '../../world/walk';
import { disc, emojiAt, textAt } from '../duel/draw';
import { BREATH } from './petsWild';
import { KINDS, ROOM, TAU, type Chief, type Drop, type Mob, type Zone } from './horde';

const ring = (g: Ctx, x: number, y: number, r: number, color: string, wide: number) => {
  g.strokeStyle = color;
  g.lineWidth = wide;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.stroke();
};
/** 나타날 때와 사라질 때 옅다 */
const fade = (z: Zone, t: number) =>
  Math.max(0, Math.min(1, (t - z.from) / 180, (z.until - t) / 300));

/** 졸개 밑에 까는 자리 */
export function drawZone(g: Ctx, z: Zone, t: number, now: number): void {
  const k = fade(z, t);
  g.save();
  g.globalAlpha = k;
  if (z.kind === 'pit') {
    disc(g, z.x, z.y + 2, z.r + 7, '#6b5138');
    disc(g, z.x, z.y, z.r, '#2a1d15');
    disc(g, z.x, z.y + 6, z.r * 0.8, '#1a110c');
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + 0.3;
      disc(g, z.x + Math.cos(a) * (z.r + 5), z.y + Math.sin(a) * (z.r + 5), 7, '#8a6a4a');
    }
  } else if (z.kind === 'cage') {
    disc(g, z.x, z.y, z.r, 'rgba(255,146,43,0.12)');
    ring(g, z.x, z.y, z.r, 'rgba(255,120,30,0.75)', 9);
    ring(g, z.x, z.y, z.r, '#ffe066', 3);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + now / 2400;
      const lift = Math.sin(now / 90 + i * 2) * 3;
      emojiAt(g, '🔥', z.x + Math.cos(a) * z.r, z.y + Math.sin(a) * z.r - 6 + lift, 24);
    }
  } else if (z.kind === 'dark') {
    const v = g.createRadialGradient(z.x, z.y, z.r * 0.2, z.x, z.y, z.r);
    v.addColorStop(0, 'rgba(18,8,40,0.78)');
    v.addColorStop(0.8, 'rgba(18,8,40,0.62)');
    v.addColorStop(1, 'rgba(18,8,40,0)');
    disc(g, z.x, z.y, z.r, v as unknown as string);
    for (let i = 0; i < 10; i++) {
      const q = (now / 1700 + i * 0.37) % 1;
      const x = z.x + Math.sin(i * 2.4) * z.r * 0.8 + Math.sin(now / 260 + i) * 8;
      const y = z.y + Math.cos(i * 1.7) * z.r * 0.7 - 30 + q * 60;
      g.globalAlpha = k * Math.sin(q * Math.PI);
      emojiAt(g, '🪶', x, y, 17);
    }
  } else if (z.kind === 'moon') {
    g.fillStyle = 'rgba(90,120,255,0.26)';
    g.fillRect(ROOM.wall, ROOM.wall, ROOM.w - ROOM.wall * 2, ROOM.h - ROOM.wall * 2);
    disc(g, ROOM.w / 2, 70, 34, 'rgba(255,243,191,0.35)');
    disc(g, ROOM.w / 2, 70, 26, '#fff3bf');
  } else if (z.kind === 'sky') {
    g.fillStyle = 'rgba(165,216,255,0.2)';
    g.fillRect(ROOM.wall, ROOM.wall, ROOM.w - ROOM.wall * 2, ROOM.h - ROOM.wall * 2);
    for (let i = 0; i < 3; i++) {
      const q = (now / 700 + i / 3) % 1;
      ring(g, z.x, z.y, 40 + q * 220, `rgba(255,255,255,${(0.5 * (1 - q)).toFixed(2)})`, 4);
    }
  }
  g.restore();
}

/** 용의 숨결. 들이켜는 동안은 가는 줄, 뿜는 동안은 방을 가르는 줄기 */
export function drawBreath(g: Ctx, z: Zone, t: number, now: number): void {
  const age = t - z.from;
  const out = age - BREATH.wait;
  g.save();
  g.beginPath();
  g.rect(ROOM.wall, ROOM.wall, ROOM.w - ROOM.wall * 2, ROOM.h - ROOM.wall * 2);
  g.clip();
  g.translate(z.x, z.y - 8);
  if (out < 0) {
    const q = age / BREATH.wait;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + now / 300;
      const far = 70 * (1 - ((q * 2 + i / 12) % 1));
      disc(g, Math.cos(a) * far, Math.sin(a) * far, 3.5, '#a5f3fc');
    }
    g.rotate(z.dir);
    g.fillStyle = `rgba(165,243,252,${(0.12 + 0.2 * q).toFixed(2)})`;
    g.fillRect(0, (-z.r / 2) * q, BREATH.long, z.r * q);
    g.restore();
    return;
  }
  const k = Math.max(0, Math.min(1, out / 80, (z.until - t) / 140));
  g.rotate(z.dir);
  for (const [w, color] of [
    [1.25, 'rgba(34,184,207,0.35)'],
    [1, '#3bc9db'],
    [0.66, '#c5f6fa'],
    [0.34, '#ffffff'],
  ] as const) {
    const half = (z.r / 2) * w * k;
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(8, 0);
    for (let x = 0; x <= BREATH.long; x += 24)
      g.lineTo(x + 20, -half * Math.min(1, 0.25 + x / 130) + Math.sin(x / 26 - now / 32) * 5 * w);
    for (let x = BREATH.long; x >= 0; x -= 24)
      g.lineTo(
        x + 20,
        half * Math.min(1, 0.25 + x / 130) + Math.sin(x / 26 - now / 32 + 2) * 5 * w,
      );
    g.fill();
  }
  g.restore();
}

/** 쏟아질 자리: 원이 다 차면 떨어진다 */
export function drawDrop(g: Ctx, d: Drop, t: number, emoji: string): void {
  const q = Math.min(1, Math.max(0, (t - d.from) / (d.at - d.from)));
  disc(g, d.x, d.y, d.r, 'rgba(255,60,50,0.2)');
  disc(g, d.x, d.y, d.r * q, 'rgba(255,60,50,0.38)');
  ring(g, d.x, d.y, d.r, '#ff6b5e', 3);
  if (q < 0.72) return;
  const fall = (q - 0.72) / 0.28;
  emojiAt(g, emoji, d.x, d.y - 150 * (1 - fall), 34);
}
export const DROP_LOOK: Record<string, string> = {
  'foe.fox_tower': '🪨',
  'foe.octopus_storm': '⚡',
  'foe.snowhare_chief': '❄️',
};

/** 자라가 아닌 큰 놈. 움직임은 몸짓 셋(통통·숨 모으기·돌기)으로 */
export function drawChief(
  g: Ctx,
  chief: Chief,
  m: Mob,
  t: number,
  now: number,
  { dead, up }: { dead: boolean; up: number },
): void {
  const { r } = KINDS.boss;
  const flipped = m.flipped > t || dead;
  const winding = m.mode === 'wind';
  if (m.glow > t) disc(g, m.x, m.y, r + 18, 'rgba(255,60,50,0.55)');
  shadow(g, m.x, m.y + 34, (r + 4) * (1 - up / 260));
  g.save();
  g.translate(m.x, m.y - up - (m.moving ? Math.abs(Math.sin(now / 130)) * 6 : 0));
  if (m.act === 'spin' && m.mode === 'act') g.rotate(now / 45);
  else if (flipped) g.rotate(Math.PI + Math.sin(now / 90) * 0.14);
  else if (winding) g.translate(Math.sin(now / 22) * 2.2, 0);
  const squash = winding ? 0.9 : m.mode === 'act' ? 1.1 : 1;
  g.scale((Math.cos(m.dir) > 0.1 ? -1 : 1) * squash, 2 - squash);
  if (t - m.hitAt < 80) g.filter = 'brightness(1.9)';
  emojiAt(g, chief.emoji, 0, 0, 96);
  g.restore();
  if (flipped) {
    for (let i = 0; i < 3; i++) {
      const a = now / 220 + (i / 3) * TAU;
      textAt(g, '★', m.x + Math.cos(a) * 34, m.y - 50 + Math.sin(a) * 9, 20, '#ffd43b');
    }
    return;
  }
  if (!chief.hard || m.act === 'spin') return;
  // 단단한 앞
  g.strokeStyle = 'rgba(255,255,255,0.8)';
  g.lineWidth = 5;
  g.lineCap = 'round';
  g.beginPath();
  g.arc(m.x, m.y - up, r + 8, m.dir - 0.9, m.dir + 0.9);
  g.stroke();
}

/** 창과 활은 휘두르지 않는다: 곧게 뻗는 자국 */
export function drawThrust(
  g: Ctx,
  at: Point,
  s: { age: number; dir: number; n: number; reach: number },
  arm: 'spear' | 'bow',
  gold: boolean,
): void {
  if (s.age > 200) return;
  const q = s.age / 200;
  const heavy = s.n === 0;
  g.save();
  g.translate(at.x, at.y - 4);
  g.rotate(s.dir);
  g.globalAlpha = 1 - q * q;
  g.lineCap = 'round';
  if (arm === 'bow') {
    // 활대와 튕긴 시위
    g.strokeStyle = gold ? '#ffe066' : '#d9a86c';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(8, 0, 17, -1.2, 1.2);
    g.stroke();
    g.restore();
    return;
  }
  const out = s.reach * Math.min(1, 0.35 + q * 3);
  for (const [color, w] of [
    [gold ? '#ffe066' : '#bfe3ff', heavy ? 26 : s.n === 3 ? 17 : 11],
    ['#ffffff', heavy ? 12 : s.n === 3 ? 9 : 5],
  ] as const) {
    g.strokeStyle = color;
    g.lineWidth = w * (1 - q * 0.6);
    g.beginPath();
    g.moveTo(12, 0);
    g.lineTo(out - 8, 0);
    g.stroke();
  }
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(out + 14, 0);
  g.lineTo(out - 10, -10);
  g.lineTo(out - 10, 10);
  g.fill();
  g.restore();
}
export function drawArrow(g: Ctx, x: number, y: number, dir: number, big: boolean): void {
  g.save();
  g.translate(x, y - 5);
  g.rotate(dir);
  const long = big ? 58 : 34;
  g.lineCap = 'round';
  for (const [color, w] of [
    [big ? 'rgba(255,224,102,0.55)' : 'rgba(255,255,255,0.28)', big ? 26 : 9],
    ['#fff6df', big ? 7 : 3.4],
  ] as const) {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(-long, 0);
    g.lineTo(0, 0);
    g.stroke();
  }
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(big ? 17 : 10, 0);
  g.lineTo(-3, big ? -11 : -6);
  g.lineTo(-3, big ? 11 : 6);
  g.fill();
  g.restore();
}

/** 전리품: 가운데에서 솟았다가 0.5초 뒤 나에게 날아온다. 다 닿았으면 참 */
export const LOOT = { rise: 500, fly: 420, step: 90 } as const;
export function drawLoot(g: Ctx, all: readonly string[], age: number, me: Point): void {
  for (const [i, emoji] of all.entries()) {
    const t = age - i * LOOT.step;
    if (t < 0 || t > LOOT.rise + LOOT.fly) continue;
    const a = (i / all.length) * TAU - Math.PI / 2;
    const up = Math.min(1, t / 260);
    const from = {
      x: ROOM.w / 2 + Math.cos(a) * 60 * up,
      y: ROOM.h / 2 + Math.sin(a) * 40 * up - Math.sin(Math.min(1, t / LOOT.rise) * Math.PI) * 46,
    };
    const q = Math.max(0, (t - LOOT.rise) / LOOT.fly) ** 2;
    const [x, y] = [from.x + (me.x - from.x) * q, from.y + (me.y - from.y) * q];
    disc(g, x, y, 17 * (1 - q * 0.5), 'rgba(255,224,102,0.35)');
    emojiAt(g, emoji, x, y, 27 * (1 - q * 0.4));
  }
}
