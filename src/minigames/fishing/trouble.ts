/**
 * 낚시하다 물이 검어질 때의 그림(M9-83): 어두워지는 물, 발밑으로 지나가는 그림자, 놀러 온 터줏대감.
 * 언제 일어나는지는 core/jobs/mishap, 끌려가는 판은 minigames/mishap이 맡는다
 */
import { drawFigure, HERO } from '../../gfx/figure';
import { disc, textAt } from '../duel/draw';
import { drawBeast, drawCarp, drawDark, drawHead } from '../mishap/art';

type Ctx = CanvasRenderingContext2D;
interface Spot {
  x: number;
  y: number;
}
export const DARK_MS = 3000;
/** 이만큼 손을 떼고 있으면 놓아준 것 */
export const LET_MS = 1000;
/** 어두워진 것을 알아볼 틈. 이동안 떼고 있던 것은 세지 않는다 */
export const NOTICE_MS = 900;
export const GONE_MS = 3200;
export const VISIT_MS = 4200;
/** 줄에 끌려 나루의 배로 날아가는 동안 */
export const YANK_MS = 850;
const MOORED = { x: 246, y: -16 };

const ease = (k: number) => k * k * (3 - 2 * k);

/** k 0~1: 어두워진 정도. loose 0~1: 놓아준 정도(찌 둘레의 고리가 찬다) */
export function drawTroubled(
  g: Ctx,
  spot: Spot,
  k: number,
  loose: number,
  now: number,
  w: number,
  h: number,
  shore: number,
) {
  g.save();
  g.beginPath();
  g.rect(0, 0, w, shore);
  g.clip();
  g.translate(spot.x, spot.y);
  g.scale(1.8, 1.5);
  drawDark(g, 0, 0, ease(k), now);
  g.restore();
  const gloom = g.createRadialGradient(spot.x, spot.y, 40, spot.x, spot.y, 420);
  gloom.addColorStop(0, 'rgba(8,20,34,0)');
  gloom.addColorStop(1, `rgba(8,20,34,${0.62 * k})`);
  g.fillStyle = gloom;
  g.fillRect(0, 0, w, h);
  if (loose > 0) {
    g.strokeStyle = '#ffffff';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(spot.x, spot.y, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * loose);
    g.stroke();
  }
}

/** 나루에 매어 둔 배. 늘 있다. dip: 누가 떨어져 내려앉은 정도 */
export function drawMoored(g: Ctx, shore: number, now: number, dip = 0) {
  const y = shore + MOORED.y + Math.sin(now / 700) * 1.5 + dip;
  g.save();
  g.translate(MOORED.x, y);
  g.rotate(Math.sin(now / 900) * 0.02 - dip * 0.012);
  g.fillStyle = '#8a5a34';
  g.beginPath();
  g.moveTo(-42, -10);
  g.quadraticCurveTo(0, 2, 46, -16);
  g.quadraticCurveTo(36, 14, 16, 15);
  g.lineTo(-22, 15);
  g.quadraticCurveTo(-38, 12, -42, -10);
  g.fill();
  g.strokeStyle = '#b98a55';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(-42, -10);
  g.quadraticCurveTo(0, 2, 46, -16);
  g.stroke();
  g.restore();
}

/** 줄에 끌려 나루에서 배로 날아가 떨어진다 */
export function drawYank(g: Ctx, spot: Spot, age: number, now: number, shore: number) {
  const q = Math.min(1, age / 560);
  const x = 50 + (MOORED.x - 50) * q;
  const y = shore - 26 - Math.sin(q * Math.PI) * 96 - q * 6;
  g.strokeStyle = '#ff5b4a';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(x + 14, y - 8);
  g.lineTo(spot.x, spot.y);
  g.stroke();
  g.save();
  g.translate(x, y);
  g.rotate(q < 1 ? 0.5 - q * 0.5 : 0);
  g.scale(2.3, 2.3);
  drawFigure(g, HERO, { look: 1 });
  g.restore();
  drawMoored(g, shore, now, q >= 1 ? 6 : 0);
  if (q >= 1)
    for (let i = 0; i < 8; i++) {
      const a = Math.PI + (i / 7) * Math.PI;
      const r = 40 + (age - 560) / 6;
      disc(g, MOORED.x + Math.cos(a) * r, shore - 8 + Math.sin(a) * r * 0.7, 5, '#d8f1fb');
    }
}

/** 그림자가 찌에서 나루 밑으로 지나간다 */
export function drawPassing(g: Ctx, spot: Spot, age: number, now: number, shore: number) {
  const q = age / (GONE_MS - 300);
  if (q >= 1) return;
  g.save();
  g.beginPath();
  g.rect(0, 0, 360, shore);
  g.clip();
  const x = spot.x + (150 - spot.x) * ease(q) + Math.sin(q * 6) * 14;
  const y = spot.y + (shore + 130 - spot.y) * q;
  drawBeast(g, x, y, { turn: Math.PI, tired: 0, beat: now / 170, dark: true }, now);
  g.restore();
}

/** 아는 사이가 된 터줏대감이 머리를 내밀고 잉어를 던져 주고 간다 */
export function drawVisit(g: Ctx, age: number, now: number, shore: number, say: string) {
  const at = { x: 236, y: shore - 74 };
  const up = Math.min(1, age / 450, (VISIT_MS - age) / 450);
  const toss = (age - 1500) / 800;
  g.save();
  g.beginPath();
  g.rect(0, 0, 360, shore);
  g.clip();
  drawHead(
    g,
    at.x,
    at.y,
    {
      up: ease(Math.max(0, up)),
      look: -1,
      hurt: false,
      gape: toss > -0.3 && toss < 0.2 ? 1 : 0.15,
      bitten: false,
    },
    now,
  );
  g.restore();
  if (toss > 0 && toss < 1)
    drawCarp(
      g,
      at.x + (84 - at.x) * toss,
      at.y + (shore + 2 - at.y) * toss - Math.sin(toss * Math.PI) * 120,
      92,
      now / 40,
      true,
    );
  if (toss >= 1) {
    drawCarp(g, 84, shore + 12 - Math.abs(Math.sin(now / 90)) * 7, 92, now / 45, true);
    for (let i = 0; i < 5; i++)
      disc(g, 44 + i * 20, shore - 12 - Math.abs(Math.sin(now / 130 + i)) * 16, 2.6, '#d8f1fb');
  }
  if (age > 500 && age < VISIT_MS - 500) textAt(g, say, at.x, at.y - 76, 20, '#3b2a1e');
}
