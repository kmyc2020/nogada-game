/** 철에만 열리는 길 셋이 함께 쓰는 것: 누른 쪽, 화면에 맞추기, 말풍선 (M9-50b) */
import type { InputFrame, PadKey, StageView } from '../engine/types';
import type { Ctx, Say } from '../fair/frame';
import type { Rng } from '../../core/rng';

/** 길의 너비. 이보다 넓은 화면에는 가장자리 풍경이 이어진다 */
export const WIDE = 400;
export interface Point {
  x: number;
  y: number;
}
export type Heading = 'up' | 'down' | 'left' | 'right';
export const STEPS: Readonly<Record<Heading, readonly [number, number]>> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};
export const HEADINGS = Object.keys(STEPS) as Heading[];

export interface TrailTools {
  say: Say;
  rng: Rng;
  /** 떠오르는 한마디 */
  shout(text: string, at: Point, color?: string): void;
  /** 화면 좌표(입력)를 길의 좌표로 */
  toWorld(p: Point): Point;
}

/** 길 하나. 끝에 닿으면 done이 참이 된다 */
export interface Trail {
  update(dt: number, input: InputFrame, now: number): void;
  draw(g: Ctx, rect: { x: number; y: number; w: number; h: number }, now: number): void;
  /** 어둠처럼 화면에 덮는 것 */
  veil?(g: Ctx, view: StageView, me: Point, k: number): void;
  me(): Point;
  /** 내가 화면의 어디쯤에 서는지(0 위, 1 아래) */
  at: number;
  done(): boolean;
  /** 길에서 만난 것의 수 */
  found(): number;
  inspect(): Record<string, unknown>;
}

const HELD: readonly (readonly [PadKey, number, number])[] = [
  ['up', 0, -1],
  ['down', 0, 1],
  ['left', -1, 0],
  ['right', 1, 0],
];
/** 누르고 있는 쪽. 손가락이나 마우스는 나에게서 그쪽으로 */
export function pull(input: InputFrame, tools: TrailTools, me: Point): Point {
  let x = 0;
  let y = 0;
  for (const [key, dx, dy] of HELD)
    if (input.pad?.keys.has(key)) {
      x += dx;
      y += dy;
    }
  const finger = input.pad?.pointers[0];
  if (!x && !y && finger) {
    const to = tools.toWorld(finger);
    x = (to.x - me.x) / 60;
    y = (to.y - me.y) / 60;
    if (Math.hypot(x, y) < 0.2) return { x: 0, y: 0 };
  }
  const len = Math.max(1, Math.hypot(x, y));
  return { x: x / len, y: y / len };
}
