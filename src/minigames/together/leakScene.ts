/**
 * 비 새는 밤(M9-76h): 천장에서 떨어지는 물을 솥뚜껑으로 받는 30초, 그리고 둘이 앉아 먹는 늦은 국.
 * 규칙은 leak.ts. 지시서는 docs/design/jobs/leak.md
 */
import { createRng } from '../../core/rng';
import { isCalm } from '../../gfx/comfort';
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import { BUILD, drawPup, type Pup } from '../../gfx/pupArt';
import { drawBubble } from '../../world/art';
import type { Point } from '../../world/walk';
import { textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { words } from '../fair/frame';
import { createFx } from '../horde/fx';
import { drawDallae } from './art';
import { drawKitchen } from './fireArt';
import { box, drawBundle, oval } from './leakArt';
import { LEAK, leakX, startLeak, stepLeak, type LeakEvent } from './leak';

export interface LeakPlan {
  seed: string;
  pup?: Pup;
}
export interface LeakResult {
  ms: number;
  caught: number;
  missed: number;
  best: number;
  won: boolean;
}
const ROOF = -246;
const LID = -78;
/** 받을 때마다 한 음씩. 이어 받으면 노래가 된다 */
const TUNE = [0, 4, 7, 9, 7, 4, 2, 4, 7, 12, 9, 7, 4, 7, 2, 0] as const;
type Who = 'her' | 'me' | null;
const TALK: readonly (readonly [Who, string, number])[] = [
  ['her', 'sit', 2000],
  [null, '', 1900],
  ['me', 'spoon.1', 2300],
  ['her', 'spoon.2', 2900],
  [null, '', 1600],
  ['her', 'night.1', 2900],
  ['her', 'night.2', 2300],
  ['her', 'night.3', 2900],
  [null, '', 1500],
  ['her', 'shelf', 1900],
];
const [SET, SHELF] = [1, 8] as const;
const INK = '#3a2718';

export function createLeakScene(plan: LeakPlan, ctx: SceneContext<LeakResult>): Scene<LeakResult> {
  const L = words(ctx.labels);
  const calm = isCalm();
  const fx = createFx();
  const s = startLeak(createRng('leak', plan.seed));
  let view: StageView = { width: 360, height: 640 };
  let now = 0;
  let started = false;
  let lastX = -1;
  let look = 1;
  let ding = -1e9;
  let say: { text: string; until: number } | null = null;
  const puddles: { x: number; at: number; r: number }[] = [];
  let line = -1;
  let lineAt = 0;
  let talking = false;
  let done = false;

  const result = (): LeakResult => ({
    ms: Math.round(s.t),
    caught: s.caught,
    missed: s.missed,
    best: s.best,
    won: s.over,
  });
  const speak = (key: string, ms = 2000) => (say = { text: L(key), until: now + ms });
  const frame = () => {
    const top = 58;
    const z = Math.min(view.width / 348, (view.height - top - 8) / 306, 1.9);
    return {
      z,
      x: view.width / 2,
      y: top + 258 * z + Math.max(0, view.height - top - 306 * z) / 2,
    };
  };
  const seen = (p: Point): Point => {
    const f = frame();
    return { x: f.x + p.x * f.z, y: f.y + p.y * f.z };
  };
  function hear(e: LeakEvent) {
    if (e.type === 'over') {
      talking = true;
      lineAt = now + 900;
      say = null;
      fx.ring('great', 4);
      return;
    }
    if (e.type === 'bead') {
      if (e.kind === 'pour') speak('say.pour', 1600);
      if (e.kind === 'big') {
        speak('say.big', 2600);
        fx.ring('crack', 2);
        fx.word(seen({ x: 0, y: ROOF + 50 }), L('big'), 32, '#a5d8ff', 0);
      } else fx.ring('tap', -4);
      return;
    }
    if (e.type === 'catch') {
      ding = now;
      fx.ring('ice0', TUNE[(e.combo - 1) % TUNE.length]!);
      fx.burst(seen({ x: e.x, y: LID - 6 }), '#d0ebff', e.kind === 'drop' ? 8 : 4, 150, 4);
      if (e.combo === 8) speak('say.tune');
      if (e.combo === 20) speak('say.dance');
      return;
    }
    fx.ring('splash', -2);
    puddles.push({ x: e.x, at: now, r: e.kind === 'drop' ? 15 : 8 });
    if (puddles.length > 26) puddles.shift();
    if (s.missed === 1) speak('say.miss');
  }
  function update(dt: number, input: InputFrame, t: number) {
    if (done) return;
    now = t;
    fx.tick(now);
    const pressed = input.events.some((e) => e.type === 'press');
    if (talking) return talkOn(pressed);
    if (!started) {
      started = true;
      speak('say.start', 2400);
    }
    const before = s.x;
    const move = (input.axis * LEAK.speed * dt) / 1000 + input.moveDx / frame().z;
    for (const e of stepLeak(s, null, move, dt)) hear(e);
    if (Math.abs(s.x - before) > 0.4) look = s.x > before ? 1 : -1;
    lastX = before;
  }
  function talkOn(skip: boolean) {
    if (now < lineAt) return;
    const age = now - lineAt;
    if (line >= 0 && age < TALK[line]![2] && !(skip && age > 350 && TALK[line]![0])) return;
    line++;
    lineAt = now;
    if (line === 0) fx.clear();
    if (line >= TALK.length) {
      done = true;
      ctx.finish(result());
      return;
    }
    if (line !== SHELF) fx.ring('tap', line % 3);
  }

  // ── 그리기 ──────────────────────────────────────
  function render(g: Ctx, v: StageView) {
    view = v;
    const f = frame();
    g.fillStyle = '#2b1d14';
    g.fillRect(0, 0, v.width, v.height);
    g.save();
    g.translate(f.x, f.y);
    g.scale(f.z, f.z);
    const half = f.x / f.z + 20;
    drawKitchen(g, half, f.y / f.z + 20, (v.height - f.y) / f.z + 20, 0.5);
    rainOut(g);
    roof(g, half, f.y / f.z + 20);
    shelf(g);
    for (const p of puddles) {
      const k = Math.min(1, (now - p.at) / 300);
      oval(g, 'rgba(165,216,255,0.5)', p.x, 12, p.r * k, p.r * 0.34 * k);
    }
    if (line >= 0) table(g);
    else play(g);
    g.restore();
    fx.over(g);
    if (line >= 0) return told(g);
    hud(g);
    if (say && now < say.until) {
      // 떨어지는 물을 가리지 않게: 세로는 지붕 위, 가로는 왼쪽 바깥
      const wide = v.width > v.height;
      const p = seen(wide ? { x: -235, y: -60 } : { x: -110, y: ROOF - 14 });
      drawBubble(g, say.text, p.x, p.y, { x: 0, y: 54, w: v.width, h: v.height - 60 });
    }
  }
  function rainOut(g: Ctx) {
    g.save();
    g.beginPath();
    g.rect(-159, -245, 66, 56);
    g.clip();
    box(g, '#1d2340', -159, -245, 66, 56, 0);
    g.strokeStyle = 'rgba(190,215,255,0.75)';
    g.lineWidth = 1.6;
    g.beginPath();
    for (let i = 0; i < 14; i++) {
      const k = ((calm ? 0 : now / 420) + i * 0.37) % 1;
      const x = -162 + ((i * 29) % 74);
      g.moveTo(x - k * 8, -252 + k * 70);
      g.lineTo(x - k * 8 - 2, -240 + k * 70);
    }
    g.stroke();
    g.restore();
  }
  function roof(g: Ctx, half: number, up: number) {
    box(g, '#3f2a1a', -half, -up, half * 2, up + ROOF, 0);
    box(g, '#54371f', -half, ROOF - 8, half * 2, 8, 0);
    for (const x of LEAK.cracks) {
      g.strokeStyle = '#1e130b';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x - 9, ROOF - 9);
      g.lineTo(x - 2, ROOF - 3);
      g.lineTo(x + 3, ROOF - 8);
      g.lineTo(x + 9, ROOF - 2);
      g.stroke();
    }
  }
  function shelf(g: Ctx) {
    const glow = line >= SHELF;
    if (glow) oval(g, 'rgba(255,224,102,0.25)', 124, -176, 44, 30);
    box(g, INK, 76, -162, 92, 9, 2);
    box(g, '#a06a3c', 78, -160, 88, 5, 1);
    for (const x of [90, 152]) box(g, INK, x, -155, 5, 12, 1);
    for (const x of [88, 158]) {
      box(g, INK, x - 7, -180, 14, 18, 4);
      box(g, x > 100 ? '#7a8f6a' : '#8a6a52', x - 5, -178, 10, 14, 3);
    }
    drawBundle(g, 122, -162, 1);
  }
  function play(g: Ctx) {
    for (const l of s.list) {
      if (l.done || s.t < l.at) continue;
      const age = s.t - l.at;
      const wide = l.kind === 'drop' ? 1 : l.kind === 'pour' ? 1.5 : 2.3;
      const x = leakX(l, s.t);
      if (age < LEAK.warn) {
        const k = age / LEAK.warn;
        const jig = calm ? 0 : Math.sin(now / 45) * k * 1.5;
        oval(g, '#e7f5ff', x + jig, ROOF + 4 + k * 8, (3 + k * 5) * wide, (3 + k * 8) * wide);
        oval(g, '#74c0fc', x + jig, ROOF + 5 + k * 8, (1.5 + k * 4) * wide, (1.5 + k * 6.5) * wide);
        // 떨어질 자리
        g.strokeStyle = `rgba(165,216,255,${(0.25 + k * 0.5).toFixed(2)})`;
        g.lineWidth = 2.5;
        g.beginPath();
        g.ellipse(x, 12, 20 * wide, 7 * wide, 0, 0, 7);
        g.stroke();
        continue;
      }
      const k = Math.min(1, (age - LEAK.warn) / LEAK.fall);
      const y = ROOF + 12 + (LID - ROOF - 12) * k * k;
      if (l.kind === 'drop') {
        oval(g, '#e7f5ff', x, y, 7.5, 12);
        oval(g, '#74c0fc', x, y + 1, 5.5, 9.5);
      } else {
        const caught = Math.abs(s.x - x) <= LEAK.reach;
        const low = k < 1 ? y : caught ? LID : 10;
        const w = 9 * wide + (calm ? 0 : Math.sin(now / 40) * 2);
        box(g, '#e7f5ff', x - w / 2 - 2, ROOF, w + 4, low - ROOF, 4);
        box(g, '#74c0fc', x - w / 2, ROOF, w, low - ROOF - 1, 4);
        box(g, '#d0ebff', x - w / 4, ROOF, 3, low - ROOF - 6, 1);
      }
    }
    g.save();
    g.translate(-132, 8);
    drawDallae(g, now, { face: 1, moving: false, ready: false, hit: 1 });
    g.restore();
    pup(g, 138, 18, -1);
    hero(g);
  }
  function pup(g: Ctx, x: number, y: number, face: number) {
    const p = plan.pup ?? 'friend';
    drawPup(g, p, x, y, now, { face, sit: true, k: BUILD[p].k * 1.15 });
  }
  function hero(g: Ctx) {
    g.save();
    g.translate(s.x, 20);
    shadow(g, 0, 0, 15);
    const going = Math.abs(s.x - lastX) > 0.4;
    g.save();
    g.translate(0, -19);
    g.scale(1.35, 1.35);
    drawFigure(g, HERO, {
      look: look * 0.7,
      step: going ? Math.sin(now / 50) : 0,
      blink: now % 3100 < 120,
    });
    g.restore();
    // 머리 위로 치켜든 솥뚜껑
    const dip = Math.max(0, 1 - (now - ding) / 130) * 5;
    g.strokeStyle = '#f7d9b9';
    g.lineWidth = 6;
    g.lineCap = 'round';
    g.beginPath();
    for (const w of [-1, 1]) {
      g.moveTo(w * 12, -24);
      g.lineTo(w * 19, -84 + dip);
    }
    g.stroke();
    g.translate(0, LID - 20 + 12 + dip);
    oval(g, INK, 0, 0, LEAK.reach + 4, 12);
    oval(g, '#6f6f7a', 0, -1, LEAK.reach + 1, 9.5);
    oval(g, '#8fc7ee', 0, -2, LEAK.reach - 5, 6);
    box(g, INK, -7, 9, 14, 6, 3);
    g.restore();
  }
  /** 물을 다 받고 둘이 앉는다. 수저는 세 벌 */
  function table(g: Ctx) {
    const seats: [Who, number][] = [
      ['her', -84],
      ['me', 84],
    ];
    for (const [who, x] of seats) {
      g.save();
      g.translate(x, 14);
      if (who === 'her') drawDallae(g, now, { face: 1, moving: false, ready: false, hit: 1 });
      else {
        shadow(g, 0, 0, 14);
        g.translate(0, -19);
        g.scale(1.3, 1.3);
        drawFigure(g, HERO, {
          look: line >= SHELF ? 0.9 : -1,
          blink: now % 3100 < 120,
        });
      }
      g.restore();
    }
    shadow(g, 0, 30, 58);
    for (const x of [-46, 38]) box(g, INK, x, 8, 8, 24, 2);
    oval(g, INK, 0, 4, 64, 19);
    oval(g, '#b27a45', 0, 2, 61, 16);
    const k = line > SET ? 3 : line === SET ? Math.min(3, Math.floor((now - lineAt) / 480)) : 0;
    const spots: readonly (readonly [number, number])[] = [
      [-36, 3],
      [36, 3],
      [0, 10],
    ];
    for (const [i, [x, y]] of spots.entries()) {
      if (i < 2) {
        oval(g, INK, x, y - 4, 13, 7);
        oval(g, '#f3ead8', x, y - 5, 11, 5.5);
        oval(g, '#d8a860', x, y - 5.5, 8, 3.6);
      }
      if (i >= k) continue;
      const sx = x + (i === 2 ? -4 : i ? -19 : 15);
      for (const [dx, long] of [
        [0, 13],
        [4.5, 13],
      ] as const)
        box(g, '#e9ecef', sx + dx, y - 9, 2, long, 1);
      oval(g, '#e9ecef', sx + 1, y - 9, 2.8, 3.8);
    }
    pup(g, 136, 32, -1);
  }
  function told(g: Ctx) {
    if (line >= TALK.length) return;
    const [who, key] = TALK[line]!;
    if (!who) return;
    const p = seen({ x: who === 'her' ? -84 : 84, y: -42 });
    drawBubble(g, L(key), p.x, p.y, { x: 0, y: 8, w: view.width, h: view.height - 16 });
  }
  function hud(g: Ctx) {
    const mid = view.width / 2;
    box(g, 'rgba(43,29,20,0.9)', mid - 160, 8, 320, 40, 16);
    const left = Math.ceil(Math.max(0, LEAK.ms - s.t) / 1000);
    textAt(g, L('left', { n: left }), mid - 104, 28, 16, '#ffffff', false);
    textAt(g, L('caught', { n: s.caught }), mid - 4, 28, 16, '#a5d8ff', false);
    textAt(
      g,
      L('combo', { n: s.combo }),
      mid + 104,
      28,
      16,
      s.combo > 7 ? '#ffe066' : '#ced4da',
      false,
    );
  }

  return {
    update,
    render,
    currentResult: result,
    inspect: () => {
      const next = s.list.find((l) => !l.done && s.t > l.at);
      return {
        ...result(),
        phase: talking ? 'talk' : 'play',
        line,
        x: s.x,
        want: next ? leakX(next, s.t) : null,
      };
    },
  };
}
export const leakMinigame = defineMinigame<LeakPlan, LeakResult>('leak', createLeakScene);
