/** 다 키운 끝의 그림(M9-70b): 화면을 가로지르는 펫, 별이 되는 너구리, 갈라지는 땅, 감기는 실 */
import { ARENA } from '../../core/duel';
import type { MateDef } from '../../core/duelMate';
import { shadow, type Ctx } from '../../gfx/figure';
import { drawPet } from '../../gfx/pet';
import { disc, emojiAt, textAt } from '../duel/draw';
import { drawQuick } from '../duel/petBurst';

const TAU = Math.PI * 2;
interface At {
  x: number;
  y: number;
}
/** 왼쪽 밖에서 적까지, 적에서 오른쪽 밖까지(ms) */
export const PASS_MS = 200;

/** 싸움터가 어두워지고 적만 밝다 */
export function drawHush(g: Ctx, foe: At, k: number): void {
  if (k <= 0) return;
  g.save();
  g.beginPath();
  g.roundRect(ARENA.left, ARENA.top, ARENA.right - ARENA.left, ARENA.bottom - ARENA.top, 14);
  g.clip();
  const dark = g.createRadialGradient(foe.x, foe.y, 40, foe.x, foe.y, 230);
  dark.addColorStop(0, `rgba(12,10,34,${0.12 * k})`);
  dark.addColorStop(1, `rgba(12,10,34,${0.78 * k})`);
  g.fillStyle = dark;
  g.fillRect(ARENA.left, ARENA.top, ARENA.right - ARENA.left, ARENA.bottom - ARENA.top);
  g.restore();
}

/** 한 마리가 1.8배로 커져 화면을 가로지르며 꽂는다. since: 꽂힌 뒤의 시간(앞이면 음수) */
export function drawPass(
  g: Ctx,
  def: MateDef,
  since: number,
  at: { me: At; foe: At; calm: boolean; now: number },
): void {
  if (def.burst) drawQuick(g, def.burst.look, since, at);
  const k = since / PASS_MS;
  if (k < -1 || k > 1) return;
  const { foe, now, calm } = at;
  const far = k < 0 ? foe.x + 70 : 430 - foe.x;
  const x = foe.x + k * far;
  // 아래에서 솟아올라 지나간다
  const y = foe.y + 6 + k * k * 34;
  const form = def.form ?? 0;
  const size = (def.size * 1.8) / (1 + form * 0.08);
  if (!calm) {
    g.save();
    g.strokeStyle = def.glow ?? '#ffffff';
    g.lineCap = 'round';
    for (const [off, w] of [
      [-22, 5],
      [0, 9],
      [22, 5],
    ] as const) {
      g.globalAlpha = 0.5;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x - 24, y + off);
      g.lineTo(x - 150, y + off);
      g.stroke();
    }
    g.restore();
  }
  drawPet(g, def.emoji, x, y, now, { size, glow: def.glow, rank: def.rank, form, face: 1 });
}

/** 실에 감긴 적 */
export function drawBound(g: Ctx, x: number, y: number, r: number, k: number, now: number): void {
  g.save();
  g.translate(x, y);
  g.lineCap = 'round';
  const n = Math.ceil(7 * Math.min(1, k));
  for (let i = 0; i < n; i++) {
    const at = -0.75 + (i / 6) * 1.5;
    const w = r * 1.12 * Math.sqrt(Math.max(0.1, 1 - at * at * 0.8));
    for (const [width, color] of [
      [4, 'rgba(90,100,150,0.45)'],
      [2.2, i % 2 ? '#ffffff' : '#c9d6ff'],
    ] as const) {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.beginPath();
      g.ellipse(0, at * r, w, r * 0.17, i % 2 ? 0.3 : -0.3, 0, Math.PI);
      g.stroke();
    }
  }
  // 땅에 매인 줄 넷
  g.strokeStyle = 'rgba(225,232,255,0.8)';
  g.lineWidth = 1.6;
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const pull = 1 + Math.sin(now / 50 + i) * 0.02;
    g.beginPath();
    g.moveTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.7);
    g.lineTo(Math.cos(a) * r * 1.9 * pull, r * 0.35 + Math.sin(a) * r * 1.3 * pull);
    g.stroke();
  }
  g.restore();
}

/** 제 빛의 고리가 땅에 한 번 */
export function drawRipple(g: Ctx, x: number, y: number, k: number, color: string): void {
  if (k <= 0 || k >= 1) return;
  g.save();
  g.globalAlpha = 0.85 * (1 - k);
  g.strokeStyle = color;
  g.lineWidth = 7 * (1 - k) + 1;
  g.beginPath();
  g.ellipse(x, y, 150 * k, 150 * k * 0.5, 0, 0, TAU);
  g.stroke();
  g.restore();
}

/** 떨고 있는 놈의 땀 한 방울 */
export function drawSweat(g: Ctx, x: number, y: number, k: number): void {
  g.save();
  g.globalAlpha = Math.min(1, (1 - k) * 3);
  emojiAt(g, '💧', x, y + k * 16, 15);
  g.restore();
}

/** 하늘로 날아가며 작아지는 놈. k 0 → 1 */
export function drawFling(g: Ctx, emoji: string, from: At, to: At, k: number): void {
  const x = from.x + (to.x - from.x) * k;
  const y = from.y + (to.y - from.y) * (1 - (1 - k) ** 1.7);
  if (k < 0.4) shadow(g, from.x, from.y + 16, 16 * (1 - k * 2.5));
  g.save();
  g.translate(x, y);
  g.rotate(k * TAU * 4);
  emojiAt(g, emoji, 0, 0, 44 * (1 - k) + 4);
  g.restore();
}

/** 하늘에 남은 별. fresh: 막 '반짝'한 정도 1 → 0 */
export function drawTwinkle(g: Ctx, at: At, now: number, fresh: number): void {
  const beat = 0.75 + Math.sin(now / 420) * 0.25;
  const r = 11 * beat + 26 * fresh;
  g.save();
  g.translate(at.x, at.y);
  disc(g, 0, 0, r * 1.5, `rgba(255,243,191,${0.4 + 0.3 * fresh})`);
  g.fillStyle = '#fffbe6';
  g.strokeStyle = '#e59a00';
  g.lineWidth = 1;
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU - Math.PI / 2;
    const d = i % 2 ? r * 0.26 : r;
    g.lineTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
}

/** 땅이 갈라진다. k 0 → 1. heat: 막 갈라져 끓는 정도 1 → 0 */
export function drawCracks(g: Ctx, x: number, y: number, k: number, heat: number): void {
  if (k <= 0) return;
  /** 끝으로 갈수록 가늘어지는 들쭉날쭉한 금. 군데군데 가지를 친다 */
  const crack = (
    a: number,
    far: number,
    w: number,
    seed: number,
    from: { x: number; y: number },
  ) => {
    const left: { x: number; y: number }[] = [from];
    const right: { x: number; y: number }[] = [];
    const n = 6;
    for (let i = 1; i <= n; i++) {
      const jag = Math.sin(seed * 7.3 + i * 2.9) * 0.2;
      const d = (far * i) / n;
      const p = { x: from.x + Math.cos(a + jag) * d, y: from.y + Math.sin(a + jag) * d * 0.62 };
      const half = (w * (1 - i / n)) / 2;
      left.push({ x: p.x - Math.sin(a) * half, y: p.y + Math.cos(a) * half });
      right.unshift({ x: p.x + Math.sin(a) * half, y: p.y - Math.cos(a) * half });
      if (w > 6 && (i === 2 || i === 4)) {
        const side = (i + Math.round(seed)) % 4 < 2 ? 1 : -1;
        crack(a + side * 0.75, far * 0.32, w * 0.5, seed + i, p);
      }
    }
    g.beginPath();
    for (const p of [...left, ...right]) g.lineTo(p.x, p.y);
    g.closePath();
    g.fill();
  };
  g.save();
  g.translate(x, y);
  for (const [w, color] of [
    [15, 'rgba(52,30,18,0.8)'],
    [8, `rgba(255,122,26,${0.2 + 0.75 * heat})`],
    [4, `rgba(255,224,102,${heat})`],
  ] as const) {
    g.fillStyle = color;
    for (let i = 0; i < 8; i++)
      crack((i / 8) * TAU + 0.25, (100 + ((i * 5) % 3) * 32) * Math.min(1, k), w, i, {
        x: 0,
        y: 0,
      });
  }
  g.restore();
}

/** 말풍선 */
export function drawSay(g: Ctx, text: string, x: number, y: number): void {
  g.save();
  g.font = '800 20px system-ui, sans-serif';
  const w = g.measureText(text).width + 28;
  g.fillStyle = '#ffffff';
  g.strokeStyle = '#3b2a1e';
  g.lineWidth = 2.5;
  g.beginPath();
  g.roundRect(x - w / 2, y - 18, w, 36, 16);
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(x - 7, y + 16);
  g.lineTo(x, y + 28);
  g.lineTo(x + 7, y + 16);
  g.fill();
  g.beginPath();
  g.moveTo(x - 7, y + 18);
  g.lineTo(x, y + 28);
  g.lineTo(x + 7, y + 18);
  g.stroke();
  g.restore();
  textAt(g, text, x, y, 20, '#3b2a1e', false);
}
