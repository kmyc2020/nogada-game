/** 곶감 서리의 자리들(M9-91): 밤하늘, 원님 댁 담과 처마, 뒷골목, 장독대 */
import type { Ctx } from '../../../gfx/figure';
import { ALLEY, DOOR, mid, TILE, TUB, type Chase } from './chase';
import { drawLord } from './people';
import { GATE } from './jars';

/** 옆에서 본 화면의 높이들 */
export const LINE = { ground: 520, wall: 424, eave: 258 } as const;
export const WORLD_W = 540;
export const WINDOW = { x: 254, y: 282, w: 112, h: 62 } as const;

const disc = (g: Ctx, x: number, y: number, r: number, c: string) => {
  g.fillStyle = c;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
};

export function drawSky(g: Ctx, w: number, h: number, moon = { x: 306, y: 84, r: 34 }): void {
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#1d2747');
  sky.addColorStop(1, '#3a4470');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 20; i++)
    disc(g, (i * 97 + 23) % w, (i * 61 + 17) % 210, i % 4 ? 1 : 1.7, 'rgba(255,248,220,0.8)');
  disc(g, moon.x, moon.y, moon.r + 16, 'rgba(255,244,200,0.12)');
  disc(g, moon.x, moon.y, moon.r, '#fff3c9');
  disc(g, moon.x - moon.r * 0.3, moon.y + moon.r * 0.2, moon.r * 0.18, '#f0deaa');
  disc(g, moon.x + moon.r * 0.35, moon.y - moon.r * 0.2, moon.r * 0.12, '#f0deaa');
}

/** 기와 한 줄 */
function tiles(g: Ctx, x: number, y: number, w: number, r: number, dark: string, light: string) {
  g.fillStyle = dark;
  g.fillRect(x, y - r, w, r);
  for (let i = 0; i <= w / (r * 2); i++) {
    disc(g, x + r + i * r * 2, y, r, dark);
    disc(g, x + r + i * r * 2, y, r * 0.55, light);
  }
}

export interface Sleeper {
  /** 0 누움 ~ 1 일어나 앉음 */
  sit: number;
  /** 창이 열린 정도 0~1 */
  open: number;
  /** 웃는다 */
  glad: boolean;
  t: number;
}
export function drawHouse(g: Ctx, s: Sleeper): void {
  const { ground, wall, eave } = LINE;
  // 벽과 기둥
  g.fillStyle = '#4a4256';
  g.fillRect(112, eave - 6, WORLD_W - 112, wall - eave + 10);
  g.fillStyle = '#3a2d2c';
  for (const x of [120, 184, 324, 392, 456, 520]) g.fillRect(x, eave - 6, 10, wall - eave + 10);
  // 창
  const { x, y, w, h } = WINDOW;
  g.fillStyle = '#2f2422';
  g.fillRect(x - w / 2 - 6, y - 6, w + 12, h + 12);
  g.fillStyle = '#ffd98a';
  g.fillRect(x - w / 2, y, w, h);
  g.save();
  g.beginPath();
  g.rect(x - w / 2, y, w, h);
  g.clip();
  if (s.open > 0.5) {
    g.save();
    g.translate(x, y + 48);
    g.scale(1.75, 1.75);
    drawLord(g, { look: 0.2, glad: s.glad });
    g.restore();
  } else {
    // 누운 그림자가 숨을 쉬다가, 일어나 앉는다
    const breath = Math.sin(s.t * 3.5) * 2.5 * (1 - s.sit);
    g.fillStyle = 'rgba(92,58,34,0.72)';
    g.beginPath();
    g.ellipse(x + 8, y + h + 2, 44 - s.sit * 20, 16 + breath + s.sit * 12, 0, 0, Math.PI * 2);
    g.fill();
    disc(g, x - 34 + s.sit * 40, y + h - 13 - s.sit * 27, 11, 'rgba(92,58,34,0.72)');
    g.fillRect(x - 38 + s.sit * 42, y + h - 28 - s.sit * 27 + (1 - s.sit) * 12, 6, 8);
  }
  g.restore();
  // 창살: 열리면 양옆으로 접힌다
  const leaf = (w / 2) * (1 - 0.82 * s.open);
  for (const k of [-1, 1]) {
    const x0 = k < 0 ? x - w / 2 : x + w / 2 - leaf;
    if (s.open > 0.05) {
      g.fillStyle = 'rgba(240,196,120,0.95)';
      g.fillRect(x0, y, leaf, h);
    }
    g.strokeStyle = '#6b4a30';
    g.lineWidth = 2;
    g.strokeRect(x0, y, leaf, h);
    g.lineWidth = 1.2;
    g.beginPath();
    for (let i = 1; i < 4; i++) {
      g.moveTo(x0 + (leaf * i) / 4, y);
      g.lineTo(x0 + (leaf * i) / 4, y + h);
      g.moveTo(x0, y + (h * i) / 4);
      g.lineTo(x0 + leaf, y + (h * i) / 4);
    }
    g.stroke();
  }
  if (s.open > 0) {
    // 노란 빛이 마당으로
    g.fillStyle = `rgba(255,217,138,${(0.2 * s.open).toFixed(3)})`;
    g.beginPath();
    g.moveTo(x - w / 2, y + h);
    g.lineTo(x + w / 2, y + h);
    g.lineTo(x + w, ground + 60);
    g.lineTo(x - w, ground + 60);
    g.fill();
  }
  // 처마
  g.fillStyle = '#23283a';
  g.beginPath();
  g.moveTo(84, eave - 4);
  g.quadraticCurveTo(110, eave - 26, 150, eave - 52);
  g.lineTo(WORLD_W, eave - 52);
  g.lineTo(WORLD_W, eave - 4);
  g.fill();
  for (let i = 0; i < 3; i++)
    tiles(g, 128 - i * 14, eave - 38 + i * 15, WORLD_W - 100, 7, '#333a52', '#454d69');
}

export function drawFence(g: Ctx, w = WORLD_W): void {
  const { ground, wall } = LINE;
  g.fillStyle = '#d8d2c0';
  g.fillRect(-20, wall, w + 40, ground - wall);
  g.fillStyle = 'rgba(29,39,71,0.35)';
  g.fillRect(-20, wall, w + 40, ground - wall);
  g.fillStyle = 'rgba(94,88,84,0.6)';
  for (let i = 0; i * 26 < w + 40; i++) {
    g.beginPath();
    g.roundRect(-20 + i * 26, ground - 22, 24, 10, 4);
    g.roundRect(-33 + i * 26, ground - 11, 24, 11, 4);
    g.fill();
  }
  tiles(g, -20, wall, w + 40, 8, '#3c4257', '#5a617c');
  g.fillStyle = '#4b516a';
  g.fillRect(-20, wall - 14, w + 40, 7);
}
export function drawGround(g: Ctx, w = WORLD_W): void {
  const { ground } = LINE;
  g.fillStyle = '#39384a';
  g.fillRect(-20, ground, w + 40, 140);
  g.fillStyle = '#46455a';
  g.fillRect(-20, ground, w + 40, 7);
  g.fillStyle = 'rgba(255,255,255,0.05)';
  for (let i = 0; i < 14; i++) g.fillRect((i * 73) % w, ground + 18 + ((i * 31) % 90), 16, 3);
}
/** 왼쪽 끝의 소나무: 여기까지 걸어오면 내려온다 */
export function drawPine(g: Ctx): void {
  g.strokeStyle = '#4b3527';
  g.lineCap = 'round';
  g.lineWidth = 17;
  g.beginPath();
  g.moveTo(6, LINE.ground + 6);
  g.quadraticCurveTo(26, 440, 6, 350);
  g.stroke();
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(16, 430);
  g.quadraticCurveTo(36, 420, 48, 404);
  g.stroke();
  for (const [x, y, r] of [
    [6, 336, 44],
    [44, 364, 26],
    [-14, 380, 30],
    [54, 398, 18],
  ] as const) {
    disc(g, x, y, r, '#1f3b36');
    disc(g, x - r * 0.2, y - r * 0.25, r * 0.62, '#2c5148');
  }
}

/** 뒷골목. 화면에 드는 칸만 그린다 */
export function drawAlley(g: Ctx, view: { x: number; y: number; w: number; h: number }, c: Chase) {
  g.fillStyle = '#23253a';
  g.fillRect(view.x - 10, view.y - 10, view.w + 20, view.h + 20);
  const x0 = Math.max(0, Math.floor(view.x / TILE));
  const y0 = Math.max(0, Math.floor(view.y / TILE));
  const x1 = Math.min(15, Math.floor((view.x + view.w) / TILE));
  const y1 = Math.min(12, Math.floor((view.y + view.h) / TILE));
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      if (ALLEY[y]![x] === '#') continue;
      const [px, py] = [x * TILE, y * TILE];
      g.fillStyle = '#4a4a5e';
      g.fillRect(px, py, TILE + 0.5, TILE + 0.5);
      g.fillStyle = 'rgba(255,255,255,0.05)';
      g.beginPath();
      g.roundRect(px + 5 + ((x * 7 + y * 3) % 12), py + 8 + ((x * 5 + y * 11) % 16), 13, 7, 3);
      g.fill();
      if (ALLEY[y - 1]?.[x] === '#') {
        // 위쪽 담의 앞면과 그림자
        g.fillStyle = '#8b8798';
        g.fillRect(px, py - 2, TILE + 0.5, 10);
        g.fillStyle = 'rgba(20,20,40,0.35)';
        g.fillRect(px, py + 8, TILE + 0.5, 7);
      }
      if (ALLEY[y]![x - 1] === '#') {
        g.fillStyle = 'rgba(20,20,40,0.3)';
        g.fillRect(px, py + 8, 7, TILE - 8);
      }
    }
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      if (ALLEY[y]![x] !== '#') continue;
      const [px, py] = [x * TILE, y * TILE];
      g.fillStyle = '#2f3148';
      g.fillRect(px, py - 2, TILE + 0.5, TILE + 0.5);
      g.fillStyle = '#3d4160';
      for (let i = 0; i < 4; i++) g.fillRect(px + 3 + i * 10, py, 5, TILE - 4);
      g.fillStyle = '#565c80';
      g.fillRect(px, py + TILE / 2 - 4, TILE + 0.5, 4);
    }
  // 마당으로 나가는 문
  const out = mid({ x: 14, y: 1 });
  g.fillStyle = 'rgba(255,214,110,0.25)';
  g.beginPath();
  g.arc(out.x, out.y, 26, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#7a4e2e';
  g.fillRect(out.x - 18, out.y - 24, 5, 26);
  g.fillRect(out.x + 13, out.y - 24, 5, 26);
  g.fillRect(out.x - 20, out.y - 27, 40, 6);
  if (!c.doorOpen) {
    const d = mid(DOOR);
    drawPanel(g, d.x, d.y, 0);
  }
  if (c.spill !== null) {
    const k = Math.min(1, (c.t - c.spill) / 0.35);
    g.save();
    g.beginPath();
    g.rect((TUB.x + 0.2) * TILE, TUB.y * TILE + 9, 5.7 * TILE * k, TILE - 12);
    g.clip();
    for (let i = 0; i < 9; i++) {
      const at = mid({ x: TUB.x + 0.3 + i * 0.62, y: TUB.y });
      g.fillStyle = i % 2 ? 'rgba(120,176,222,0.75)' : 'rgba(150,200,236,0.7)';
      g.beginPath();
      g.ellipse(at.x, at.y + 3 + (i % 3) * 2, 22, 11, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
}
export function drawPanel(g: Ctx, x: number, y: number, turn: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.fillStyle = '#7a4e2e';
  g.fillRect(-6, -19, 12, 38);
  g.fillStyle = '#5b3820';
  g.fillRect(-6, -8, 12, 3);
  g.fillRect(-6, 7, 12, 3);
  g.restore();
}
/** 물통과 굴러가는 통. 누우면 옆으로 구른다 */
export function drawBarrel(g: Ctx, x: number, y: number, lying: number | null): void {
  g.save();
  g.translate(x, y);
  if (lying !== null) g.rotate(Math.PI / 2 + lying);
  g.fillStyle = '#8a5d36';
  g.beginPath();
  g.roundRect(-11, -15, 22, 28, 6);
  g.fill();
  g.fillStyle = '#4c3a2a';
  g.fillRect(-11.5, -9, 23, 3);
  g.fillRect(-11.5, 5, 23, 3);
  if (lying === null) {
    g.fillStyle = '#8fc1e6';
    g.beginPath();
    g.ellipse(0, -14, 9, 3.4, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

/** 장독대. 위쪽 담의 오른쪽에 뒷문이 있다 */
export function drawYard(g: Ctx): void {
  drawSky(g, 360, 640, { x: 70, y: 66, r: 26 });
  g.fillStyle = '#4b4d5f';
  g.fillRect(0, 150, 360, 490);
  g.fillStyle = 'rgba(255,255,255,0.045)';
  for (let i = 0; i < 26; i++)
    g.fillRect((i * 83) % 350, 176 + ((i * 47) % 440), 20 + (i % 3) * 8, 4);
  // 돌 단
  g.fillStyle = '#5d5f74';
  g.beginPath();
  g.roundRect(18, 214, 324, 262, 16);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.09)';
  g.lineWidth = 3;
  g.stroke();
  g.fillStyle = '#8f8a92';
  g.fillRect(0, 112, 360, 42);
  tiles(g, 0, 112, 360, 7, '#3c4257', '#5a617c');
  // 뒷문
  g.fillStyle = 'rgba(255,240,190,0.22)';
  g.beginPath();
  g.arc(GATE.x, GATE.y - 6, 38, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#141627';
  g.fillRect(GATE.x - 22, 104, 44, 52);
  g.fillStyle = '#7a4e2e';
  g.fillRect(GATE.x - 27, 98, 7, 60);
  g.fillRect(GATE.x + 20, 98, 7, 60);
  g.fillRect(GATE.x - 32, 92, 64, 9);
}
export { disc };
