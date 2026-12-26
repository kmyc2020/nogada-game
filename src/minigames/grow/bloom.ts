/**
 * 자라는 장면(M9-71): 먹고, 떨고, 어둠 속 그림자가 세 번 부풀고, 빛이 터지며 새 모습.
 * 시각표는 docs/design/jobs/grow2.md §6.3. 빛이 터지기 전에는 새 모습의 빛깔이 보이지 않는다.
 */
import { cue, type Cue } from '../../audio/cue';
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import { drawPup, type Pup } from '../../gfx/pupArt';
import { drawBubble } from '../../world/art';
import { textAt } from '../duel/draw';
import type { StageView } from '../engine/types';
import { BOWL, drawDusk, drawYard, type YardLook } from './yard';

export const BLOOM_MS = 12_000;
/** 빛이 터지는 때 */
export const FLASH_AT = 8300;
/** 끝났을 때 내가 서 있는 자리(강아지에게서) */
export const ME_OFF = { x: -30, y: 6 } as const;
const NEAR = 5.5;
const MID = 3.3;
/** 화면에서 강아지의 발이 놓이는 곳 */
const FEET = { x: 180, y: 400 } as const;
/** 새 모습의 울음 높낮이 */
export const BARK: Record<Pup, number> = { pup: 5, friend: 0, guard: -5, sled: 2 };

export interface Bloom {
  from: Pup;
  to: Pup;
  name: string;
  sound: string;
  lines: readonly [string, string];
}

/** 때마다 나는 소리 */
const SOUNDS: readonly (readonly [number, Cue, number])[] = [
  [700, 'bubble', 0],
  [1000, 'eat', 0],
  [1700, 'eat', 0],
  [2400, 'eat', 0],
  [3000, 'tap', -5],
  [5500, 'bell', 0],
  [6500, 'bell', 4],
  [7500, 'bell', 7],
  [FLASH_AT, 'blast', 0],
  [10_350, 'good', 0],
];

/** was에서 ms까지 오는 사이에 난 소리 */
export function bloomSounds(b: Bloom, was: number, ms: number): void {
  for (const [at, name, up] of SOUNDS) if (was < at && ms >= at) cue(name, up);
  if (was < FLASH_AT + 250 && ms >= FLASH_AT + 250) cue('roar', BARK[b.to] + 4);
}

const clamp = (v: number) => Math.max(0, Math.min(1, v));
/** a에서 b까지의 사이를 부드럽게 */
const ease = (ms: number, a: number, b: number) => {
  const k = clamp((ms - a) / (b - a));
  return k * k * (3 - 2 * k);
};
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** 그림자가 부푸는 동안의 모습과 크기. 바뀌는 것은 부푼 꼭대기에서 */
export function shapeAt(b: Bloom, ms: number): { form: Pup; k: number } {
  if (ms < 5000) return { form: b.from, k: 1 };
  if (ms >= 8000) return { form: b.to, k: 1 };
  const i = Math.floor((ms - 5000) / 1000);
  const at = ((ms - 5000) % 1000) / 1000;
  const swell = 1 + 0.3 * Math.sin(at * Math.PI);
  const late = at >= 0.5;
  if (i === 0) return { form: b.from, k: swell };
  if (i === 1) return late ? { form: b.to, k: 0.8 * swell } : { form: b.from, k: swell };
  return { form: b.to, k: (late ? 1 : 0.8) * swell };
}

export function drawBloom(
  g: Ctx,
  view: StageView,
  ms: number,
  b: Bloom,
  yard: YardLook,
  /** 당기기 앞의 내 자리 */
  me: { x: number; y: number },
): void {
  const { now, calm } = yard;
  const dark =
    ms >= FLASH_AT
      ? 0.3 * (1 - ease(ms, 9800, 11_800))
      : mix(mix(0, 0.55, ease(ms, 0, 600)), 0.92, ease(ms, 3000, 5000));
  const inked = ms >= 5000 && ms < FLASH_AT;
  const back = ease(ms, 11_200, BLOOM_MS);
  let zoom = mix(1, NEAR, ease(ms, 0, 600));
  zoom = mix(zoom, MID, ease(ms, 9800, 10_200));
  zoom = mix(zoom, 1, back);
  // 당길수록 강아지의 발이 화면의 그 자리로 온다
  const near = clamp((zoom - 1) / (MID - 1));
  const quake = calm ? 0 : 12 * clamp(1 - (ms - FLASH_AT) / 420) * (ms >= FLASH_AT ? 1 : 0);

  g.save();
  g.translate(Math.sin(now * 0.9) * quake, Math.cos(now * 1.1) * quake);
  g.fillStyle = '#140d1c';
  g.fillRect(-20, -20, view.width + 40, view.height + 40);
  // 달려가 부딪히는 동안에는 둘의 가운데를 본다
  const meet = ease(ms, 9800, 10_200);
  const eye = { x: BOWL.x + ME_OFF.x * 0.5 * meet, y: BOWL.y };
  g.save();
  g.translate(mix(eye.x, FEET.x, near), mix(eye.y, FEET.y, near));
  g.scale(zoom, zoom);
  g.translate(-eye.x, -eye.y);
  if (!inked) {
    drawYard(g, view, { ...yard, fire: 1 - ease(ms, 3000, 5000) + ease(ms, FLASH_AT, 9000) });
    g.fillStyle = `rgba(20,13,28,${dark})`;
    g.fillRect(-400, -400, 1200, 1500);
  }
  const { form, k } = shapeAt(b, ms);
  if (inked) {
    const glow = g.createRadialGradient(BOWL.x, BOWL.y - 16, 2, BOWL.x, BOWL.y - 16, 150 / zoom);
    glow.addColorStop(0, 'rgba(255,217,138,0.85)');
    glow.addColorStop(0.6, 'rgba(255,217,138,0.4)');
    glow.addColorStop(1, 'rgba(255,217,138,0)');
    g.fillStyle = glow;
    g.fillRect(BOWL.x - 60, BOWL.y - 76, 120, 120);
  }

  if (ms < 600) drawMe(g, me, 1);
  if (ms >= 9800) {
    const hit = ms - 10_350;
    const push = hit > 0 ? 6 * Math.sin(clamp(hit / 260) * Math.PI) : 0;
    const come = ease(ms, 9800, 10_050);
    drawMe(g, { x: BOWL.x + ME_OFF.x - push, y: BOWL.y + ME_OFF.y - 14 }, 1, come);
  }

  const eating = ms >= 600 && ms < 3000;
  const shiver = ms >= 3000 && ms < 5000 && !calm ? mix(1, 4, (ms - 3000) / 2000) / zoom : 0;
  const dash = Math.sin(clamp((ms - 10_050) / 600) * Math.PI) * 9;
  const nod = eating ? 0.1 - 0.1 * Math.cos(((ms - 600) / 400) * Math.PI * 2) : 0;
  if (eating || (ms >= 3000 && ms < 5000)) {
    // 그릇
    g.fillStyle = '#e9e2d2';
    g.beginPath();
    g.ellipse(BOWL.x - 11, BOWL.y - 2, 5.5, 3.6, 0, 0, Math.PI);
    g.fill();
    g.fillStyle = '#c98f4a';
    g.beginPath();
    g.ellipse(BOWL.x - 11, BOWL.y - 2, 5.5, 1.5, 0, 0, Math.PI * 2);
    g.fill();
  }
  const tall = 1 + (ms >= FLASH_AT ? 0.12 * clamp(1 - (ms - FLASH_AT) / 350) : 0);
  g.save();
  g.translate(BOWL.x - dash + Math.sin(now / 16) * shiver, BOWL.y);
  g.scale(k / Math.sqrt(tall), k * tall);
  drawPup(g, form, 0, 0, inked ? 0 : now, {
    face: -1,
    sit: ms < 5000,
    moving: ms >= 10_050 && ms < 10_650,
    nod,
    bare: inked,
    ...(inked && { ink: '#0b0710' }),
  });
  g.restore();
  g.restore();

  // 마당의 저녁빛은 당겨진 만큼 걷힌다
  if (near < 1) drawDusk(g, view, 1 - near);
  if (ms >= FLASH_AT) after(g, view, ms, b, calm);
  g.restore();

  const box = { x: 0, y: 0, w: view.width, h: view.height };
  if (ms >= 800 && ms < 3600) drawBubble(g, b.lines[0], 120, 200, box);
  if (ms >= 10_300 && ms < 11_900) drawBubble(g, b.lines[1], 120, 180, box);
}

/** 빛이 걷히며 남는 것: 조각, 이름, 하트 */
function after(g: Ctx, view: StageView, ms: number, b: Bloom, calm: boolean): void {
  const t = ms - FLASH_AT;
  const [cx, cy] = [FEET.x, FEET.y - 90];
  if (t < 900 && !calm)
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + (i % 3) * 0.2;
      const far = (90 + (i % 5) * 34) * (1 - (1 - t / 900) ** 2) + 30;
      g.save();
      g.translate(cx + Math.cos(a) * far, cy + Math.sin(a) * far + (t / 900) ** 2 * 60);
      g.rotate(a + t / 120);
      g.globalAlpha = 1 - t / 900;
      g.fillStyle = ['#ffd43b', '#fff3bf', '#ff922b'][i % 3]!;
      g.fillRect(-5, -3, 10, 6);
      g.restore();
    }
  const name = clamp((t - 250) / 220);
  if (name > 0 && ms < 9900) {
    const pop = name < 1 ? name * 1.25 : 1;
    textAt(g, b.name, 180, 470, 26 * pop, '#d9480f');
  }
  if (t > 250 && t < 850) textAt(g, b.sound, 180, FEET.y - 250, 24, '#2f6f3f');
  const love = ms - 10_350;
  if (love > 0 && love < 1100)
    for (let i = 0; i < 3; i++) {
      const k = clamp((love - i * 130) / 800);
      if (k <= 0) continue;
      g.globalAlpha = 1 - k;
      g.font = '26px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#000';
      g.fillText('❤️', 150 + i * 32, 300 - k * 70);
      g.globalAlpha = 1;
    }
  if (t < 400) {
    g.fillStyle = `rgba(255,255,255,${(calm ? 0.6 : 1) * (1 - t / 400)})`;
    g.fillRect(-20, -20, view.width + 40, view.height + 40);
  }
}

function drawMe(g: Ctx, me: { x: number; y: number }, look: number, alpha = 1): void {
  g.globalAlpha = alpha;
  shadow(g, me.x, me.y + 14, 12);
  g.save();
  g.translate(me.x, me.y);
  drawFigure(g, HERO, { look });
  g.restore();
  g.globalAlpha = 1;
}
