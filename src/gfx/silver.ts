/** 진화한 나의 모습(M9-87·89): 바람 없이 날리는 옷자락과 은빛 발자국. 마을·숲·싸움이 함께 쓴다 */
import type { Ctx } from './figure';

export const SILVER = '#cfe8ff';
const TAU = Math.PI * 2;

/** 바람이 없어도 뒤로 날리는 옷자락 둘. 사람을 그리기 앞에 그린다 */
export function drawTails(g: Ctx, x: number, y: number, dir: number, now: number, k = 1): void {
  if (k <= 0) return;
  const back = Math.cos(dir) > 0 ? -1 : 1;
  g.save();
  g.translate(x, y);
  g.lineCap = 'round';
  for (const [i, off] of [0, 0.9].entries()) {
    const wave = Math.sin((now / 1000) * TAU * 1.5 - off) * 5;
    const len = (24 + i * 8) * k;
    g.strokeStyle = i ? '#2f6f8f' : SILVER;
    g.lineWidth = i ? 5 : 3.5;
    g.beginPath();
    g.moveTo(back * 5, -3 + i * 5);
    g.quadraticCurveTo(
      back * (len * 0.55),
      -4 + i * 6 - wave,
      back * len,
      -7 + i * 9 + wave + Math.sin(dir) * -4,
    );
    g.stroke();
  }
  g.restore();
}

/** 은빛 발자국. 1초에 스러진다 */
export interface Step {
  x: number;
  y: number;
  at: number;
}
export function drawSteps(g: Ctx, steps: readonly Step[], now: number): void {
  for (const s of steps) {
    const k = 1 - (now - s.at) / 1000;
    if (k <= 0) continue;
    g.fillStyle = `rgba(190,222,255,${0.75 * k})`;
    g.beginPath();
    g.ellipse(s.x, s.y + 13, 5, 2.6, 0, 0, TAU);
    g.fill();
  }
}
export const STEP_MS = 1000;
/** 걸은 만큼 발자국을 남긴다 */
export function createSteps(gap = 22) {
  let steps: Step[] = [];
  let last = { x: -1e9, y: -1e9 };
  return {
    walk(x: number, y: number, now: number) {
      steps = steps.filter((s) => now - s.at < STEP_MS);
      if (Math.hypot(x - last.x, y - last.y) < gap) return;
      last = { x, y };
      steps.push({ x, y, at: now });
    },
    draw: (g: Ctx, now: number) => drawSteps(g, steps, now),
  };
}
