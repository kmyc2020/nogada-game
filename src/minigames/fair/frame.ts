/** 큰 장날 판 넷이 함께 쓰는 틀: 단추·글·구경꾼·등불 */
import { isCalm } from '../../gfx/comfort';
import { drawFigure, shadow } from '../../gfx/figure';
import type { NightDeal } from '../../core/night';
import type { Serving } from '../../core/tavern';
import type { Look } from '../../data/schema';
import type { InputFrame, StageView } from '../engine/types';

export type Ctx = CanvasRenderingContext2D;
export const FONT = 'system-ui, sans-serif';

export interface Btn {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  sub?: string;
  off?: boolean;
  on?: boolean;
  tone?: 'main' | 'plain' | 'warn';
  /** 이름의 빛깔 */
  ink?: string;
  /** 그림은 판이 그린다. 누르는 곳과 키보드 테두리만 */
  bare?: boolean;
  press(): void;
}

/** 판 하나. 고르면 바로 규칙이 돌고, `busy` 동안만 움직임을 보여 준다 */
export interface Board {
  buttons(): Btn[];
  draw(g: Ctx, view: StageView, now: number): void;
  won(): boolean | null;
  /** 칼 맞대기: 수첩에 적힌 초식 */
  known?(): number;
  /** 저녁 주막: 손님마다 낸 음식 */
  /** 제목 줄 오른쪽에 적을 것 */
  aside?(): string;
  score?(): [number, number];
  bids?(): (number | null)[];
  /** 도깨비 야시장: 바꾼 것들, 씨름을 하러 가는지 */
  deals?(): NightDeal[];
  wrestles?(): boolean;
  serves?(): Serving[];
  /** 달 없는 밤: 남은 마을 등불 */
  lights?(): number;
  inspect(): Record<string, unknown>;
  /** 방금 고른 것이 움직이는 동안 */
  busy(now: number): boolean;
}

export const words =
  (labels: Readonly<Record<string, string>>) =>
  (key: string, vars: Record<string, string | number> = {}): string =>
    (labels[key] ?? key).replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));
export type Say = ReturnType<typeof words>;

export function write(
  g: Ctx,
  s: string,
  x: number,
  y: number,
  size: number,
  color = '#2b2b2b',
  align: CanvasTextAlign = 'center',
  bold = true,
  max?: number,
): void {
  g.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillStyle = color;
  g.fillText(s, x, y, max);
}

export function box(
  g: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  line?: string,
  r = 10,
): void {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fillStyle = fill;
  g.fill();
  if (!line) return;
  g.strokeStyle = line;
  g.lineWidth = 2;
  g.stroke();
}

export function person(
  g: Ctx,
  look: Look,
  x: number,
  y: number,
  size: number,
  pose: { look?: number; turn?: number; back?: boolean; hop?: number; step?: number } = {},
): void {
  shadow(g, x, y + 14 * size, 11 * size);
  g.save();
  g.translate(x, y - (pose.hop ?? 0));
  g.scale(size, size);
  g.rotate(pose.turn ?? 0);
  drawFigure(g, look, { look: pose.look ?? 0, back: pose.back ?? false, step: pose.step ?? 0 });
  g.restore();
}

function ring(g: Ctx, b: Btn) {
  g.strokeStyle = '#1f6fd1';
  g.lineWidth = 4;
  g.strokeRect(b.x - 3, b.y - 3, b.w + 6, b.h + 6);
}

/** 누를 수 있는 곳. 키보드로는 방향키로 옮기고 스페이스로 누른다 */
export function buttonPad() {
  let focus: string | null = null;
  let keyed = false;
  return {
    read(input: InputFrame, list: readonly Btn[]): Btn | null {
      for (const e of input.events) {
        if (e.type === 'command') {
          keyed = true;
          const now = list.find((b) => b.id === focus) ?? list[0];
          if (!now) continue;
          const [dx, dy] =
            e.command === 'left'
              ? [-1, 0]
              : e.command === 'right'
                ? [1, 0]
                : e.command === 'up'
                  ? [0, -1]
                  : e.command === 'down'
                    ? [0, 1]
                    : [0, 0];
          if (!list.some((b) => b.id === focus)) {
            focus = now.id;
            continue;
          }
          let best: Btn | null = null;
          let near = Infinity;
          for (const b of list) {
            const ax = b.x + b.w / 2 - now.x - now.w / 2;
            const ay = b.y + b.h / 2 - now.y - now.h / 2;
            const along = ax * dx + ay * dy;
            if (b === now || along < 8) continue;
            const far = along + Math.abs(ax * dy) * 2 + Math.abs(ay * dx) * 2;
            if (far < near) [near, best] = [far, b];
          }
          if (best) focus = best.id;
        }
        if (e.type !== 'tap' && e.type !== 'longpress') continue;
        const hit = e.byKey
          ? (list.find((b) => b.id === focus) ?? null)
          : (list.find((b) => e.x >= b.x && e.x <= b.x + b.w && e.y >= b.y && e.y <= b.y + b.h) ??
            null);
        if (e.byKey) {
          keyed = true;
          if (!hit) focus = list[0]?.id ?? null;
        } else keyed = false;
        if (hit && !hit.off) return hit;
      }
      return null;
    },
    draw(g: Ctx, list: readonly Btn[]) {
      for (const b of list) {
        if (b.bare) {
          if (keyed && b.id === focus) ring(g, b);
          continue;
        }
        const main = b.tone === 'main';
        g.globalAlpha = b.off ? 0.42 : 1;
        box(g, b.x, b.y + 3, b.w, b.h, 'rgba(40,24,10,0.3)');
        box(
          g,
          b.x,
          b.y,
          b.w,
          b.h,
          b.on ? '#ffe08a' : main ? '#3d7d54' : b.tone === 'warn' ? '#f6d3c2' : '#fff8e8',
          b.on ? '#b9791b' : main ? '#245237' : '#b59a72',
        );
        const cy = b.y + b.h / 2;
        const ink = main && !b.on ? '#ffffff' : '#33261a';
        write(
          g,
          b.label,
          b.x + b.w / 2,
          b.sub ? cy - 9 : cy,
          16,
          b.ink ?? ink,
          'center',
          true,
          b.w - 8,
        );
        if (b.sub) write(g, b.sub, b.x + b.w / 2, cy + 12, 12.5, ink, 'center', false, b.w - 8);
        g.globalAlpha = 1;
        if (keyed && b.id === focus) ring(g, b);
      }
    },
  };
}

const CROWD: Look[] = [
  { shirt: '#d9688a', hat: 'none' },
  { shirt: '#5d7a3f', hat: 'straw' },
  { shirt: '#e6e0cf', hat: 'gat', beard: true },
  { shirt: '#2f6f8a', hat: 'scarf' },
  { shirt: '#a8743a', hat: 'none' },
  { shirt: '#6b5a52', hat: 'none', beard: true },
  { shirt: '#c9853a', hat: 'straw' },
];
/** 구경하는 마을 사람들 */
export function crowd(g: Ctx, y: number, now: number, happy: boolean, size = 1): void {
  CROWD.forEach((look, i) => {
    const hop = isCalm()
      ? 0
      : Math.abs(Math.sin(now / (happy ? 130 : 520) + i * 1.3)) * (happy ? 9 : 2);
    person(g, look, 28 + i * 51, y, size, { hop, look: i < 3 ? 0.6 : i > 3 ? -0.6 : 0 });
  });
}

const PAPER = ['#ff8f6b', '#ffd45e', '#8fe3c7', '#9cc4ff', '#ff9fd0'];
export function lanternRow(g: Ctx, y: number, now: number): void {
  g.strokeStyle = '#6a4a30';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(0, y);
  g.quadraticCurveTo(180, y + 20, 360, y);
  g.stroke();
  for (let i = 0; i < 9; i++) {
    const t = (i + 0.5) / 9;
    const x = t * 360;
    const sway = isCalm() ? 0 : Math.sin(now / 800 + i) * 1.5;
    const cy = y + 40 * t * (1 - t) + 9;
    g.fillStyle = PAPER[i % PAPER.length]!;
    g.beginPath();
    g.ellipse(x + sway, cy, 7, 9, 0, 0, 7);
    g.fill();
    g.fillStyle = '#6a4a30';
    g.fillRect(x + sway - 3, cy - 10, 6, 2);
  }
}

/** 한 줄 안내 띠 */
export function ribbon(g: Ctx, s: string, y: number, tone: 'plain' | 'good' | 'bad' = 'plain') {
  const fill = { plain: 'rgba(255,250,238,0.95)', good: '#dff3d8', bad: '#fbdcd0' }[tone];
  box(g, 8, y, 344, 34, fill, 'rgba(90,60,30,0.35)');
  write(g, s, 180, y + 17, 14, '#33261a', 'center', true, 332);
}

export const ease = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 2;
