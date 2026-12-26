/** 땅마다 다른 바닥과 얼음·안개, 업둥이의 등딱지(M9-101 다) */
import type { LandTrait } from '../../data/schema';
import type { Ctx } from '../../gfx/figure';
import { disc } from '../duel/draw';
import { ROOM, TAU, type Horde } from './horde';
import { RIDE } from './lands';

const FLOOR: Record<LandTrait, string> = {
  mist: '#46545a',
  split: '#34355c',
  ice: '#456680',
  blank: '#232129',
};
/** 섞인 땅은 첫째의 빛깔이다 */
export const floorOf = (land: ReadonlySet<LandTrait>): string | null =>
  land.size > 0 ? FLOOR[[...land][0]!] : null;

/** 바닥에 한 번만 구워 두는 것 */
export function bakeLand(g: Ctx, land: ReadonlySet<LandTrait>): void {
  if (land.has('split')) {
    // 바닥 밑에 갇힌 달
    for (const [r, a] of [
      [170, 0.06],
      [135, 0.08],
      [100, 0.1],
    ] as const)
      disc(g, 280, 260, r, `rgba(255,243,191,${a})`);
    disc(g, 312, 240, 84, 'rgba(52,53,92,0.75)');
  }
  if (land.has('ice')) {
    g.strokeStyle = 'rgba(208,235,255,0.22)';
    g.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
      let [x, y, a] = [40 + ((i * 197) % 480), 40 + ((i * 131) % 440), i * 1.9];
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 4; k++) {
        a += k % 2 ? 0.9 : -0.7;
        x += Math.cos(a) * 24;
        y += Math.sin(a) * 24;
        g.lineTo(x, y);
      }
      g.stroke();
    }
  }
}

/** 얼음판: 밝은 푸른빛에 흰 줄 둘 */
export function drawIce(g: Ctx, h: Horde): void {
  for (const i of h.ice) {
    const k = Math.min(1, (h.t - i.from) / 300, (i.until - h.t) / 800);
    g.save();
    g.translate(i.x, i.y);
    g.scale(k, k * 0.86);
    disc(g, 0, 0, i.r + 3, 'rgba(231,245,255,0.55)');
    disc(g, 0, 0, i.r, '#8fcdf0');
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = 3;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-i.r * 0.55, -i.r * 0.1);
    g.lineTo(-i.r * 0.1, -i.r * 0.55);
    g.moveTo(-i.r * 0.2, i.r * 0.2);
    g.lineTo(i.r * 0.25, -i.r * 0.25);
    g.stroke();
    g.restore();
  }
}

/** 떠다니는 안개. 졸개 밑에 깔아 아무것도 가리지 않는다 */
export function drawHaze(g: Ctx, now: number, calm: boolean): void {
  const t = calm ? 0 : now / 1000;
  for (let i = 0; i < 9; i++) {
    const x = ((i * 137 + t * (9 + (i % 3) * 5)) % (ROOM.w + 200)) - 100;
    const y = 60 + ((i * 89) % 400) + Math.sin(t * 0.5 + i) * 10;
    g.fillStyle = 'rgba(225,235,240,0.09)';
    g.beginPath();
    g.ellipse(x, y, 105, 34, 0, 0, TAU);
    g.ellipse(x + 40, y + 14, 80, 26, 0, 0, TAU);
    g.fill();
  }
}

/** 뒤집힌 등딱지. 타면 돈다 */
export function drawShell(g: Ctx, x: number, y: number, turn: number, k = 1): void {
  g.save();
  g.translate(x, y);
  g.scale(k, k * 0.72);
  g.rotate(turn);
  disc(g, 0, 0, 25, '#2b2233');
  disc(g, 0, 0, 22, '#5c940d');
  disc(g, 0, 0, 16, '#d8e8a8');
  g.strokeStyle = '#2b2233';
  g.lineWidth = 2.5;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    g.beginPath();
    g.moveTo(Math.cos(a) * 16, Math.sin(a) * 16);
    g.lineTo(Math.cos(a) * 22, Math.sin(a) * 22);
    g.stroke();
  }
  g.restore();
}
/** 바닥에서 나를 기다리는 등딱지: 빛나고 화살표가 까딱인다 */
export function drawRides(g: Ctx, h: Horde, now: number): void {
  for (const r of h.rides) {
    const left = r.until - h.t;
    if (left < 2500 && Math.floor(now / 140) % 2) continue;
    disc(g, r.x, r.y, 36 + Math.sin(now / 160) * 3, 'rgba(255,224,102,0.3)');
    drawShell(g, r.x, r.y, Math.sin(now / 300) * 0.15);
    const y = r.y - 40 + Math.sin(now / 140) * 5;
    g.fillStyle = '#ffd43b';
    g.strokeStyle = '#2b2233';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(r.x - 10, y - 8);
    g.lineTo(r.x + 10, y - 8);
    g.lineTo(r.x, y + 7);
    g.closePath();
    g.stroke();
    g.fill();
  }
}
/** 타고 있는 동안: 발밑의 등딱지와 남은 시간 */
export function drawRiding(g: Ctx, h: Horde): void {
  const { me } = h;
  if (!me.ride) return;
  const a = me.ride.dir + Math.PI;
  g.strokeStyle = 'rgba(255,255,255,0.45)';
  g.lineWidth = 4;
  g.lineCap = 'round';
  for (const s of [-13, 0, 13]) {
    const [x, y] = [me.x - Math.sin(a) * s, me.y + 12 + Math.cos(a) * s];
    g.beginPath();
    g.moveTo(x + Math.cos(a) * 26, y + Math.sin(a) * 26);
    g.lineTo(x + Math.cos(a) * 62, y + Math.sin(a) * 62);
    g.stroke();
  }
  drawShell(g, me.x, me.y + 12, h.t / 70, 1.25);
  g.strokeStyle = '#ffd43b';
  g.lineWidth = 4;
  g.beginPath();
  g.arc(me.x, me.y, 40, -Math.PI / 2, -Math.PI / 2 + (TAU * (me.ride.until - h.t)) / RIDE.ms);
  g.stroke();
}
