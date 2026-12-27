/**
 * 해 보며 배우는 설명. 시키는 것을 할 때까지 사라지지 않는 종이 한 장과, 누를 곳을 가리키는 손가락.
 * 시간을 재지 않는다: 읽는 동안 판은 기다린다
 */
import { isCalm } from '../../gfx/comfort';
import { box, FONT, write, type Btn, type Ctx } from './frame';

const INK = '#3b2a1e';
const LINE = 24;

/** 낱말 사이에서만 줄을 바꾼다. `\n`은 꼭 바꾼다 */
export function wrap(g: Ctx, text: string, wide: number): string[] {
  const lines: string[] = [];
  for (const part of text.split('\n')) {
    let line = '';
    for (const word of part.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (line && g.measureText(next).width > wide) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

/** 줄 수는 그대로 두고 줄 길이를 고르게: 낱말 하나만 남는 줄이 없게 한다 */
function even(g: Ctx, part: string, wide: number): string[] {
  let best = wrap(g, part, wide);
  for (let w = wide - 8; w > wide / 2; w -= 8) {
    const next = wrap(g, part, w);
    if (next.length > best.length) break;
    best = next;
  }
  return best;
}

/** 설명 종이. 그린 높이를 돌려준다 */
export function drawTeach(
  g: Ctx,
  text: string,
  o: { x: number; y: number; w?: number; step?: readonly [number, number] | null; gap?: number },
): number {
  const w = o.w ?? 336;
  g.font = `bold 17px ${FONT}`;
  const gap = o.gap ?? 0;
  const lines = text
    .split('\n')
    .flatMap((part, i) => even(g, part, w - 32).map((line) => ({ line, drop: i * gap })));
  const h = lines.length * LINE + 22 + (lines.at(-1)?.drop ?? 0);
  box(g, o.x - w / 2, o.y + 3, w, h, 'rgba(40,24,10,0.3)', undefined, 14);
  box(g, o.x - w / 2, o.y, w, h, '#fff6e0', '#e59a00', 14);
  lines.forEach(({ line, drop }, i) =>
    write(g, line, o.x, o.y + 11 + drop + LINE * (i + 0.5), 17, INK),
  );
  if (o.step) {
    const [at, all] = o.step;
    for (let i = 0; i < all; i++) {
      g.beginPath();
      g.arc(o.x + (i - (all - 1) / 2) * 14, o.y + h, 4.5, 0, Math.PI * 2);
      g.fillStyle = i < at ? '#e59a00' : '#fff6e0';
      g.fill();
      g.strokeStyle = '#e59a00';
      g.lineWidth = 2;
      g.stroke();
    }
  }
  return h;
}

/** 여기를 누르라고 위에서 콕콕 찍는 화살표 */
export function drawPoint(g: Ctx, x: number, y: number, now: number) {
  const tip = y - 4 - (isCalm() ? 4 : Math.abs(Math.sin(now / 260)) * 12);
  g.beginPath();
  g.moveTo(x, tip);
  g.lineTo(x - 15, tip - 17);
  g.lineTo(x - 6, tip - 17);
  g.lineTo(x - 6, tip - 34);
  g.lineTo(x + 6, tip - 34);
  g.lineTo(x + 6, tip - 17);
  g.lineTo(x + 15, tip - 17);
  g.closePath();
  g.fillStyle = '#ffd43b';
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 2.5;
  g.lineJoin = 'round';
  g.stroke();
}

export const skipButton = (
  label: string,
  press: () => void,
  at: { x: number; y: number } = { x: 268, y: 8 },
): Btn => ({
  id: 'skip',
  ...at,
  w: 86,
  h: 44,
  label,
  press,
});
