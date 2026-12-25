/** 전시관 그림(M9-40e): 방, 진열대, 어항, 빈자리의 그림자 */
import type { Exhibit, MuseumRoom } from '../../core/museum';
import { shadow } from '../../gfx/figure';
import { drawGlow, spark } from '../../gfx/glow';
import { drawPet } from '../../gfx/pet';
import { museumText as t } from '../../ui/museumText';
import { box, write, type Ctx } from '../fair/frame';
import { drawLord } from '../lord/fish';
import {
  CASE_W,
  DEEP,
  GAP,
  HALL_W,
  MID,
  WALL_H,
  type Case,
  type RoomBox,
  type Slot,
} from './layout';

/** 아직 없는 것의 그림자. 그림 문자를 한 번 그려 검게 칠해 둔다 */
const shades = new Map<string, HTMLCanvasElement>();
function shade(emoji: string, color: string): HTMLCanvasElement {
  const key = emoji + color;
  const had = shades.get(key);
  if (had) return had;
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const g = c.getContext('2d')!;
  g.font = '64px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(emoji, 48, 50);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, 96, 96);
  shades.set(key, c);
  return c;
}

/** 전시품 하나의 그림. 없으면 그림자 */
export function icon(g: Ctx, ex: Exhibit, x: number, y: number, size: number, dark: string): void {
  if (ex.have) {
    g.font = `${size}px system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#000';
    g.fillText(ex.emoji, x, y);
  } else {
    const s = size * 1.5;
    g.drawImage(shade(ex.emoji, dark), x - s / 2, y - s / 2, s, s);
  }
}

/** 이름이 길면 두 줄로 */
function plate(g: Ctx, s: Slot, y: number): void {
  box(g, s.x - s.w / 2, y, s.w, 22, s.ex.have ? '#fff4d6' : '#b7ab98', '#7a5a32', 4);
  const name = s.ex.have ? s.ex.name! : '?';
  const words = name.split(' ');
  if (name.length > 5 && words.length > 1 && s.w < 100) {
    const cut = Math.ceil(words.length / 2);
    write(g, words.slice(0, cut).join(' '), s.x, y + 6.5, 10, '#3a2a18', 'center', true, s.w - 4);
    write(g, words.slice(cut).join(' '), s.x, y + 16, 10, '#3a2a18', 'center', true, s.w - 4);
  } else write(g, name, s.x, y + 11.5, 12, '#3a2a18', 'center', true, s.w - 4);
}

function tank(g: Ctx, c: Case, now: number): void {
  const [x, top, w, h] = [c.x, c.y - 84, CASE_W, 62];
  const deep = c.kind === 'lord';
  const water = g.createLinearGradient(0, top, 0, top + h);
  water.addColorStop(0, deep ? '#3b86a3' : '#8fd8e4');
  water.addColorStop(1, deep ? '#123a57' : '#3f9ab8');
  g.fillStyle = '#5c4630';
  g.fillRect(x - 3, top - 6, w + 6, h + 9);
  g.fillStyle = water;
  g.fillRect(x, top, w, h);
  g.save();
  g.beginPath();
  g.rect(x, top, w, h);
  g.clip();
  // 바닥의 모래와 물풀
  g.fillStyle = deep ? '#2f4a55' : '#e3cf9c';
  g.beginPath();
  g.ellipse(x + w / 2, top + h + 4, w * 0.6, 13, 0, 0, 7);
  g.fill();
  g.strokeStyle = deep ? '#1d5a52' : '#3f8f5a';
  g.lineWidth = 3;
  for (let i = 0; i < 7; i++) {
    const wx = x + 12 + i * 42;
    g.beginPath();
    g.moveTo(wx, top + h);
    g.quadraticCurveTo(
      wx + Math.sin(now / 700 + i) * 7,
      top + h - 14,
      wx + Math.sin(now / 700 + i + 0.8) * 9,
      top + h - 22 - (i % 3) * 5,
    );
    g.stroke();
  }
  c.slots.forEach((s, i) => {
    const { ex } = s;
    const seed = c.y * 0.7 + i * 2.1;
    if (ex.lord) {
      const a = now / 2600 + seed;
      drawLord(g, ex.lord, s.x + Math.sin(a) * 16, top + 31 + Math.sin(now / 900 + seed) * 3, {
        size: 96,
        now,
        flip: Math.cos(a) < 0,
        shadow: ex.have ? 0 : 1,
      });
      return;
    }
    const swims = ex.sort === 'fish';
    const a = now / (1500 + (i % 3) * 420) + seed;
    const fx = s.x + (swims && ex.have ? Math.sin(a) * 20 : 0);
    const fy = swims ? top + 27 + Math.sin(now / 620 + seed) * 5 + (i % 2) * 8 : top + h - 15;
    if (ex.have && ex.glow) drawGlow(g, fx, fy, 17, ex.glow, now);
    g.save();
    g.translate(fx, fy);
    // 그림 문자 물고기는 왼쪽을 본다
    if (swims && ex.have) {
      g.scale(Math.cos(a) > 0 ? -1 : 1, 1);
      g.rotate(Math.sin(now / 160 + seed) * 0.07);
    }
    icon(g, ex, 0, 0, 29, 'rgba(16,62,88,0.5)');
    g.restore();
  });
  // 공기 방울과 유리의 빛
  g.fillStyle = 'rgba(255,255,255,0.55)';
  for (let i = 0; i < 6; i++) {
    const k = (now / 3200 + i / 6 + c.y * 0.01) % 1;
    g.beginPath();
    g.arc(x + 22 + ((i * 97) % (w - 40)), top + h * (1 - k), 1.6 + (i % 3) * 0.8, 0, 7);
    g.fill();
  }
  g.fillStyle = 'rgba(255,255,255,0.14)';
  g.beginPath();
  g.moveTo(x + 20, top);
  g.lineTo(x + 58, top);
  g.lineTo(x + 22, top + h);
  g.lineTo(x - 16, top + h);
  g.fill();
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,0.7)';
  g.lineWidth = 2;
  g.strokeRect(x, top, w, h);
  box(g, x - 4, c.y - 22, w + 8, 24, '#8a6238', '#5c4630', 4);
}

function bench(g: Ctx, c: Case): void {
  const [top, front] = {
    tank: ['#8a6238', '#6b4a2a'],
    lord: ['#8a6238', '#6b4a2a'],
    stone: ['#3b3358', '#282240'],
    shelf: ['#8fa765', '#6b5230'],
    hunt: ['#a8623f', '#7a4128'],
    pet: ['#8cc06a', '#8a6238'],
  }[c.kind];
  g.fillStyle = 'rgba(40,30,20,0.22)';
  g.fillRect(c.x + 4, c.y, CASE_W, 8);
  box(g, c.x, c.y - DEEP - 22, CASE_W, DEEP + 10, top!, undefined, 6);
  box(g, c.x, c.y - 24, CASE_W, 26, front!, undefined, 4);
}

function stands(g: Ctx, c: Case, now: number): void {
  bench(g, c);
  const y = c.y - 44;
  if (c.kind === 'pet') {
    // 낮은 울타리 안의 풀밭
    g.fillStyle = '#f4ead0';
    for (let x = c.x + 6; x < c.x + CASE_W; x += 24) g.fillRect(x, c.y - 66, 5, 18);
    g.fillRect(c.x, c.y - 60, CASE_W, 4);
  }
  c.slots.forEach((s, i) => {
    const { ex } = s;
    if (c.kind === 'stone') {
      // 방석과 위에서 내려오는 빛
      if (ex.have) {
        const beam = g.createLinearGradient(0, y - 62, 0, y + 12);
        beam.addColorStop(0, 'rgba(255,246,200,0)');
        beam.addColorStop(1, 'rgba(255,246,200,0.5)');
        g.fillStyle = beam;
        g.beginPath();
        g.moveTo(s.x - 8, y - 62);
        g.lineTo(s.x + 8, y - 62);
        g.lineTo(s.x + 27, y + 12);
        g.lineTo(s.x - 27, y + 12);
        g.fill();
      }
      g.fillStyle = ex.have ? '#b5476a' : '#5d5478';
      g.beginPath();
      g.ellipse(s.x, y + 11, 24, 9, 0, 0, 7);
      g.fill();
    } else shadow(g, s.x, y + 14, 17);
    if (ex.have && ex.kind === 'pet')
      drawPet(g, ex.emoji, s.x, y, now + i * 370, {
        size: 32,
        face: Math.sin(now / 2300 + i * 1.7),
        moving: Math.sin(now / 1900 + i * 2.3 + c.y) > 0.72,
      });
    else {
      if (ex.have && ex.glow) drawGlow(g, s.x, y - 2, 21, ex.glow, now);
      icon(g, ex, s.x, y - 2, ex.kind === 'boss' ? 40 : 31, 'rgba(30,24,40,0.42)');
      if (ex.have && c.kind === 'stone' && !ex.glow) {
        const k = Math.sin(now / 430 + s.x);
        if (k > 0.2) spark(g, s.x + 11, y - 12, 5 * k, '#fff2a8');
      }
      if (ex.have && ex.kind === 'boss') write(g, '👑', s.x, y - 29, 15);
    }
  });
}

export function drawCase(g: Ctx, c: Case, now: number): void {
  if (c.kind === 'tank' || c.kind === 'lord') tank(g, c, now);
  else stands(g, c, now);
  for (const s of c.slots) plate(g, s, c.y - 21);
}

/** 방의 바닥과 뒷벽. 채운 만큼 양탄자, 등, 금빛 띠가 는다 */
export function drawRoom(
  g: Ctx,
  room: MuseumRoom,
  at: RoomBox,
  next: MuseumRoom | undefined,
  first: boolean,
  now: number,
): void {
  const { top, bottom } = at;
  const { def, found, exhibits } = room;
  const rank = Math.floor((found / Math.max(1, exhibits.length)) * 3);
  g.fillStyle = def.floor;
  g.fillRect(0, top, HALL_W, bottom - top);
  g.fillStyle = 'rgba(60,40,20,0.07)';
  for (let y = top + WALL_H, r = 0; y < bottom; y += 34, r++)
    for (let x = r % 2 ? 0 : 34; x < HALL_W; x += 68)
      g.fillRect(x, y, 34, Math.min(34, bottom - y));
  if (rank >= 1) {
    const w = 58;
    const y0 = top + WALL_H;
    g.fillStyle = rank >= 3 ? '#c9983a' : 'rgba(255,240,210,0.8)';
    g.fillRect(MID - w / 2 - 4, y0, w + 8, bottom - y0);
    g.fillStyle = def.wall;
    g.fillRect(MID - w / 2, y0, w, bottom - y0);
    g.fillStyle = 'rgba(255,255,255,0.16)';
    for (let y = y0 + 20; y < bottom - 10; y += 44) {
      g.beginPath();
      g.moveTo(MID, y);
      g.lineTo(MID + 12, y + 12);
      g.lineTo(MID, y + 24);
      g.lineTo(MID - 12, y + 12);
      g.fill();
    }
  }
  // 뒷벽
  g.fillStyle = def.wall;
  g.fillRect(0, top, HALL_W, WALL_H);
  g.fillStyle = 'rgba(255,255,255,0.09)';
  for (let x = 0; x < HALL_W; x += 40) g.fillRect(x, top, 20, WALL_H - 10);
  g.fillStyle = rank >= 3 ? '#e0b04b' : '#5c4630';
  g.fillRect(0, top, HALL_W, 7);
  g.fillRect(0, top + WALL_H - 10, HALL_W, 10);
  // 왼쪽은 이 방, 오른쪽은 문 너머의 방
  for (const [x, r] of [
    [150, room],
    [HALL_W - 150, next],
  ] as const) {
    if (!r) continue;
    box(g, x - 104, top + 20, 208, 34, '#fff6df', rank >= 3 ? '#e0b04b' : '#7a5a32', 8);
    write(
      g,
      r === room
        ? `${def.emoji} ${t.room(def.name, found, exhibits.length)}`
        : r.open
          ? `⬆️ ${r.def.emoji} ${r.def.name}`
          : t.shut(r.def.name),
      x,
      top + 37.5,
      15,
      '#3a2a18',
      'center',
      true,
      196,
    );
  }
  if (rank >= 2)
    for (const x of [28, 274, HALL_W - 274, HALL_W - 28]) {
      const sway = Math.sin(now / 900 + x) * 2;
      g.fillStyle = 'rgba(255,214,120,0.3)';
      g.beginPath();
      g.arc(x + sway, top + 28, 20, 0, 7);
      g.fill();
      g.font = '24px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#000';
      g.fillText('🏮', x + sway, top + 28);
    }
  if (rank >= 3)
    for (let i = 0; i < 5; i++) {
      const k = Math.sin(now / 380 + i * 1.9);
      if (k > 0) spark(g, 50 + i * 145, top + 12, 6 * k, '#e0b04b');
    }
  if (first) {
    // 들어온 문
    g.fillStyle = '#5c4630';
    g.fillRect(MID - 46, bottom - 14, 92, 14);
    g.fillStyle = '#cfe8b0';
    g.fillRect(MID - 38, bottom - 10, 76, 10);
  }
  if (!next) return;
  // 다음 방으로 난 문
  if (next.open) {
    g.fillStyle = next.def.floor;
    g.fillRect(GAP.x, top, GAP.w, WALL_H);
    g.fillStyle = 'rgba(40,25,10,0.28)';
    g.fillRect(GAP.x, top, GAP.w, 22);
    g.fillStyle = '#7a5a32';
    g.fillRect(GAP.x - 6, top, 7, WALL_H);
    g.fillRect(GAP.x + GAP.w - 1, top, 7, WALL_H);
  } else {
    g.fillStyle = '#6b4a2a';
    g.fillRect(GAP.x - 6, top + 4, GAP.w + 12, WALL_H - 4);
    g.fillStyle = '#8a6238';
    g.fillRect(GAP.x, top + 10, GAP.w / 2 - 1, WALL_H - 10);
    g.fillRect(MID + 1, top + 10, GAP.w / 2 - 1, WALL_H - 10);
    write(g, '🔒', MID, top + 46, 22);
  }
}
