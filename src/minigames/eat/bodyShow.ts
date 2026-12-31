/**
 * 바뀐 몸의 그림과 소리(M9-107). 첫 판(eat)·보스 싸움·굴·숲이 함께 쓴다.
 * 판의 규칙은 모른다: 지금의 구르기와 바닥에 남은 것, 일어난 일만 받아 그린다.
 */
import type { Cue } from '../../audio/cue';
import { BOOM, PUFF, type BodyId, type BodyMove, type Trail } from '../../core/body';
import type { DuelBodyEvent } from '../../core/duelBody';
import { drawBall, dress } from '../../gfx/body';
import { shadow, type Ctx } from '../../gfx/figure';
import { bodyWords as words } from '../../ui/bodyText';
import type { Point } from '../../world/walk';
import { disc, emojiAt } from '../duel/draw';
import type { createFx } from '../horde/fx';

const TAU = Math.PI * 2;
/** 발은 걷는 자리보다 이만큼 아래 */
export const FEET = 13;

/** 바닥에 붙는 것: 얼음길과 불 */
export function drawTrails(g: Ctx, trails: readonly Trail[], t: number, now: number): void {
  const ice = trails.filter((q) => q.kind === 'ice');
  for (const [r, color] of [
    [2, '#8fc9e8'],
    [0, '#d9f2ff'],
  ] as const)
    for (const q of ice) {
      const k = Math.min(1, (q.until - t) / 500);
      disc(g, q.x, q.y + 6, Math.max(0, q.r * (0.35 + 0.65 * k) + r), color);
    }
  g.fillStyle = 'rgba(255,255,255,0.9)';
  for (const [i, q] of ice.entries())
    if (i % 3 === 0) g.fillRect(q.x - 5, q.y + 2 + (i % 2) * 5, 9, 1.6);
  for (const q of trails) {
    if (q.kind === 'fire')
      for (let i = 0; i < 3; i++)
        emojiAt(g, '🔥', q.x + (i - 1) * 13, q.y + 2 + Math.sin(now / 60 + i) * 3, 19);
  }
}
/** 노란 구름은 사람보다 위에 */
export function drawFumes(g: Ctx, trails: readonly Trail[], t: number, now: number): void {
  for (const q of trails) {
    if (q.kind !== 'fume') continue;
    const k = Math.min(1, (t - q.at) / 160);
    g.globalAlpha = Math.max(0, Math.min(0.62, (q.until - t) / 500));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + now / 1400;
      disc(
        g,
        q.x + Math.cos(a) * q.r * 0.6 * k,
        q.y + Math.sin(a) * q.r * 0.5 * k,
        q.r * 0.42 * k,
        i % 2 ? '#e3d96b' : '#cfc451',
      );
    }
    disc(g, q.x, q.y, q.r * 0.5 * k, '#e9e08a');
    g.globalAlpha = 1;
  }
}

export interface Bodied extends Point {
  dir: number;
  moving: boolean;
  body: BodyId | null;
  move: BodyMove | null;
  /** 규칙의 시각과 화면의 시각 */
  t: number;
  now: number;
  /** 구르는 것 말고 더 떠 있는 높이 */
  lift?: number;
  /** 맞은 지(ms) */
  hurt?: number;
  bounce?: { at: number; dir: number };
}
/** 바뀐 몸의 나. draw는 (0, 0)이 몸의 한가운데인 여느 그림, before는 몸을 덧입히기 앞서 더 비트는 것 */
export function drawBodied(g: Ctx, v: Bodied, draw: () => void, before?: () => void): void {
  const { x, y, body, move: m, now, t } = v;
  const lift = (m?.lift ?? 0) + (v.lift ?? 0);
  const face = Math.cos(v.dir) < 0 ? -1 : 1;
  if (m?.body === 'dough') {
    shadow(g, x, y + FEET, 13);
    const k = v.bounce ? Math.max(0, 1 - (t - v.bounce.at) / 130) : 0;
    g.save();
    g.translate(x, y - Math.abs(Math.sin((t - m.at) / 90)) * 7);
    drawBall(g, 15, ((t - m.at) / 1000) * 15 * face, { dir: v.bounce?.dir ?? 0, k });
    g.restore();
    return;
  }
  const fly = m?.body === 'puff';
  shadow(g, x, y + FEET, Math.max(4, (fly ? 15 : 12) * (1 - lift / 110)));
  g.save();
  g.translate(x, y + FEET - lift);
  const hurt = v.hurt ?? 1e9;
  if (body === 'dough' && hurt < 300) {
    const k = 1 + 0.6 * Math.cos((hurt / 300) * Math.PI * 0.5);
    g.scale(k, 1 / Math.sqrt(k));
  }
  before?.();
  if (fly) {
    const k = 1.12 + Math.min(0.42, m.lift / 90);
    g.rotate(Math.sin(now / 210) * 0.12);
    g.scale(k, k * 0.94);
  }
  if (m && (m.body === 'ice' || m.body === 'honey' || m.body === null || m.body === 'fire')) {
    g.translate(0, -12);
    if (m.body === 'ice') g.rotate(face * 1.35);
    else g.rotate(face * Math.min(1, m.gone / m.far) * TAU);
    g.translate(0, 12);
  }
  if (m?.body === 'toot') g.rotate(face * 0.5);
  dress(g, body, { tall: 44, wide: 27, moving: v.moving, face }, now, () => {
    g.save();
    g.translate(0, -FEET);
    draw();
    g.restore();
  });
  g.restore();
}

const ROLLS: Record<BodyId, [Cue, number]> = {
  puff: ['swing', -5],
  toot: ['bubble', -9],
  ice: ['ice1', 0],
  fire: ['sizzle', 3],
  dough: ['dash', 4],
  honey: ['dash', 0],
};
export interface Feel {
  stop: number;
  shake: number;
}
/** 일어난 일마다의 소리와 튀는 것. 멈칫과 흔들림은 판이 한다 */
export function showBody(
  fx: ReturnType<typeof createFx>,
  e: DuelBodyEvent,
  body: BodyId | null,
): Feel {
  const { at } = e;
  const feel = (stop: number, shake: number): Feel => ({ stop, shake });
  switch (e.type) {
    case 'roll': {
      const [name, up] = body ? ROLLS[body] : (['dash', 0] as const);
      fx.ring(name, up);
      if (body === 'fire') fx.flame({ x: at.x, y: at.y + 4 }, e.dir + Math.PI);
      if (body === 'puff') fx.cloud(at, 20);
      if (body !== 'toot') return feel(0, 0);
      fx.word(at, words.toot, 24, '#e6d94f', 24);
      return feel(0, 2);
    }
    case 'bounce':
      fx.ring('thud', Math.min(9, (e.n - 1) * 3));
      fx.wave(at, 24, '#ffffff', 5);
      fx.burst(at, '#fffaf0', 6, 150, 5);
      return feel(20, 4);
    case 'slam':
      fx.ring('heavy');
      fx.wave(at, PUFF.slam + 12, '#fff3bf', 11);
      fx.word(at, words.sit, 26, '#ffd43b');
      return feel(60, 9);
    case 'land':
      fx.ring('thud', 6);
      return feel(0, 0);
    case 'back':
      fx.ring('bubble', 6);
      fx.burst(at, '#ffffff', 5, 90, 4);
      return feel(0, 0);
    case 'shed':
      fx.ring('throw');
      fx.word(at, words.peel, 26, '#ffd43b');
      fx.burst(at, '#f5a614', 10, 190, 5);
      return feel(30, 5);
    case 'breath':
      fx.flame({ x: at.x, y: at.y }, e.dir);
      fx.ring('blast', 5);
      return feel(0, 3);
    case 'boom':
      fx.ring('blast');
      fx.wave(at, BOOM.r, '#ff922b', 14);
      fx.wave(at, BOOM.r * 0.6, '#ffe066', 9);
      fx.burst(at, '#ff922b', 16, 260, 7, true);
      fx.word(at, words.boom, 34, '#ff922b', 20);
      return feel(90, 12);
    case 'stick':
      fx.ring('grab', -3);
      fx.word(at, words.stick, 24, '#f5a614', 40);
      fx.burst(at, '#f5a614', 8, 130, 5);
      return feel(40, 3);
    case 'stretch':
      fx.ring('bubble', 3);
      fx.word(at, words.stretch, 20, '#fffaf0', 40);
      return feel(0, 0);
    case 'slip':
      fx.ring('ice1', 5);
      fx.word(at, words.slip, 24, '#a5d8ff', 48);
      return feel(30, 4);
  }
}
