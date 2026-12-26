/** 먹으면 바뀌는 몸(M9-107)의 땅 한 장: 왼쪽이 마을, 오른쪽이 숲(jobs/eat.md §2.1). 무엇이 어디를 막나 */
import { passes, type Gait, type Stuff } from '../../core/body';
import type { Place } from '../../data';
import type { Point } from '../../world/walk';

export const W = 960;
export const H = 640;
export const POT = { x: 120, y: 330, r: 20, near: 58 } as const;
export const JAR = { x: 60, y: 330, r: 14, near: 44 } as const;
export const WELL = { x: 320, y: 520, r: 17 } as const;
export const POND = { x: 600, y: 430, w: 180, h: 140 } as const;
export const ISLE = { x: 690, y: 500, r: 26 } as const;
export const HILL = { x: 700, y: 0, w: 260, h: 170 } as const;
export const LEDGE = { x: 830, y: 90, r: 40 } as const;
export const ROCKS: readonly Point[] = [
  { x: 560, y: 180 },
  { x: 640, y: 150 },
  { x: 620, y: 240 },
];
export const ROCK_R = 22;
/** 골짜기는 ㄱ자다: 건너의 좁은 땅으로 걸어 돌아갈 수 없게 */
export const PITS = [
  { x: 850, y: 400, w: 110, h: 50 },
  { x: 850, y: 450, w: 50, h: 190 },
] as const;
export const HEARTH = { x: 800, y: 270, r: 13 } as const;
export const PILE = { x: 880, y: 250, r: 20 } as const;
/** 울타리. 길(y 280~360)만 비었다 */
export const FENCES = [
  { x: 440, y: 0, w: 30, h: 280 },
  { x: 440, y: 360, w: 30, h: 280 },
] as const;
export const INN: Place = {
  id: 'place.eat_inn',
  name: '',
  emoji: '🍶',
  at: [120, 180],
  art: { kind: 'house', x: 66, y: 96, w: 108, h: 76, color: '#b8954f' },
} as unknown as Place;
const HOUSE = { x: 66, y: 112, w: 108, h: 60 } as const;

/** 솥에서 내려다보는 자리 */
export const START = { x: 120, y: 372 } as const;

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Shape {
  is: Stuff;
  rect?: Rect;
  ball?: Point & { r: number };
  /** 그 안의 설 수 있는 섬 */
  hole?: Point & { r: number };
}
const SHAPES: readonly Shape[] = [
  { is: 'water', rect: POND, hole: ISLE },
  { is: 'hill', rect: HILL, hole: LEDGE },
  ...PITS.map((rect) => ({ is: 'pit' as const, rect })),
  ...FENCES.map((rect) => ({ is: 'fence' as const, rect })),
  { is: 'house', rect: HOUSE },
  ...ROCKS.map((p) => ({ is: 'rock' as const, ball: { ...p, r: ROCK_R } })),
  ...[POT, JAR, WELL, HEARTH, PILE].map((ball) => ({ is: 'thing' as const, ball })),
];
const inRect = (a: Rect, x: number, y: number) =>
  x >= a.x && x <= a.x + a.w && y >= a.y && y <= a.y + a.h;
const from = (a: Point, x: number, y: number) => Math.atan2(y - a.y, x - a.x);

/** 네모가 미는 쪽. 안 닿았으면 null */
function offRect(a: Rect, x: number, y: number, r: number): number | null {
  if (inRect(a, x, y)) {
    const sides = [
      [x - a.x, Math.PI],
      [a.x + a.w - x, 0],
      [y - a.y, -Math.PI / 2],
      [a.y + a.h - y, Math.PI / 2],
    ] as const;
    return sides.reduce((m, s) => (s[0] < m[0] ? s : m))[1];
  }
  const [px, py] = [Math.min(a.x + a.w, Math.max(a.x, x)), Math.min(a.y + a.h, Math.max(a.y, y))];
  return Math.hypot(x - px, y - py) < r ? Math.atan2(y - py, x - px) : null;
}
function off(s: Shape, x: number, y: number, r: number): number | null {
  if (s.hole && Math.hypot(x - s.hole.x, y - s.hole.y) <= s.hole.r) return null;
  if (s.rect) return offRect(s.rect, x, y, s.hole ? r * 0.5 : r);
  const b = s.ball!;
  return Math.hypot(x - b.x, y - b.y) < b.r + r ? from(b, x, y) : null;
}
/** 거기 서면 무엇이 어느 쪽으로 미나 */
export function blockAt(
  x: number,
  y: number,
  r: number,
  gait: Gait,
): { is: Stuff; dir: number } | null {
  if (x < r) return { is: 'edge', dir: 0 };
  if (x > W - r) return { is: 'edge', dir: Math.PI };
  // 머리가 화면 밖으로 나가지 않게 위는 조금 더 남긴다
  if (y < r + 14) return { is: 'edge', dir: Math.PI / 2 };
  if (y > H - r - 4) return { is: 'edge', dir: -Math.PI / 2 };
  for (const s of SHAPES) {
    if (passes(gait, s.is)) continue;
    const dir = off(s, x, y, r);
    if (dir !== null) return { is: s.is, dir };
  }
  return null;
}
/** 발밑에 무엇이 있나(벽을 타는 그림과 물에 빠지는 졸개가 본다) */
export function under(x: number, y: number): Stuff | null {
  for (const s of SHAPES) {
    if (s.hole && Math.hypot(x - s.hole.x, y - s.hole.y) <= s.hole.r) continue;
    if (s.rect ? inRect(s.rect, x, y) : Math.hypot(x - s.ball!.x, y - s.ball!.y) < s.ball!.r)
      return s.is;
  }
  return null;
}
export const inWood = (p: Point): boolean => p.x > 455;
