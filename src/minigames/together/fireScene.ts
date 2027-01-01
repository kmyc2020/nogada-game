/**
 * 달래와 불 지피기(M9-76b): 꾹 누르면 부채질, 떼면 잦아든다. 참다가 마지막에 힘껏.
 * 규칙은 fire.ts, 그림은 fireArt.ts. 지시서는 docs/design/jobs/fire.md
 */
import { isCalm } from '../../gfx/comfort';
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import { BUILD, drawPup } from '../../gfx/pupArt';
import { drawBubble } from '../../world/art';
import type { Point } from '../../world/walk';
import { textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { ease, words } from '../fair/frame';
import { createFx } from '../horde/fx';
import { drawDallae } from './art';
import { acting, boiling, FIRE, startFire, stepFire, type FireEvent } from './fire';
import {
  drawBand,
  drawFan,
  drawGauge,
  drawHearth,
  drawKitchen,
  drawLog,
  drawNoses,
  drawOutside,
  drawPot,
  drawSteam,
  flameY,
  POT,
} from './fireArt';

export type FirePlan = Record<string, never>;
export interface FireResult {
  ms: number;
  spills: number;
  won: boolean;
}
const PUP = BUILD.pup.k * 1.35;
const ME: Point = { x: 142, y: 6 };
const HER: Point = { x: -142, y: 6 };
const LINES = ['close.1', 'close.2', 'close.3', 'close.4'] as const;
/** 뚜껑이 날아간 뒤 밖으로 나가기까지 */
const POP_MS = 1500;
const WALKERS = [
  { shirt: '#6f8f5a', hat: 'straw' },
  { shirt: '#8a6fb0', hat: 'gat' },
] as const;

export function createFireScene(_: FirePlan, ctx: SceneContext<FireResult>): Scene<FireResult> {
  const L = words(ctx.labels);
  const calm = isCalm();
  const fx = createFx();
  const s = startFire();
  let view: StageView = { width: 360, height: 640 };
  let now = 0;
  let down = false;
  let hold = false;
  let fan = 0;
  let fanAt = 0;
  let bubbleAt = 0;
  let boilK = 0;
  let steam = 0;
  let noses = 0;
  let shake = { at: -1e9, k: 0 };
  let poppedAt = -1;
  let line = -1;
  let lineAt = 0;
  let done = false;
  let first = true;
  let say: { text: string; until: number } | null = null;
  const toss: { at: number; n: number }[] = [];

  const result = (): FireResult => ({
    ms: Math.round(s.t),
    spills: s.spills,
    won: s.phase === 'end',
  });
  const speak = (key: string, ms = 2200) => (say = { text: L(`say.${key}`), until: now + ms });
  const jolt = (k: number) => (shake = { at: now, k });

  const frame = () => {
    const tall = view.height > view.width;
    const z = Math.min(view.width / 348, (view.height - 62) / (tall ? 380 : 366), 1.7);
    const spare = view.height - 62 - 366 * z;
    return { z, x: view.width / 2, y: 62 + 322 * z + Math.max(0, spare) * 0.45 };
  };
  const seen = (p: Point): Point => {
    const f = frame();
    return { x: f.x + p.x * f.z, y: f.y + p.y * f.z };
  };

  function hear(e: FireEvent) {
    switch (e.type) {
      case 'meat':
        toss.push({ at: now, n: e.n });
        fx.ring('throw', e.n * 2);
        if (e.n === FIRE.meats) say = null;
        break;
      case 'warn':
        speak(e.kind, 2400);
        fx.ring(e.kind === 'gust' ? 'dash' : 'nibble', e.kind === 'gust' ? -6 : 0);
        break;
      case 'start':
        if (e.kind === 'gust') {
          fx.ring('roar', 6);
          fx.word(seen({ x: -60, y: -110 }), L('gust'), 28, '#d0ebff', 0);
        } else {
          fx.ring('knock', -4);
          jolt(6);
          fx.burst(seen({ x: 0, y: -40 }), '#ffd43b', 18, 260, 6);
          fx.word(seen({ x: 40, y: -60 }), L('drop'), 26, '#ffffff', 0);
        }
        break;
      case 'spill':
        fx.ring('sizzle', -3);
        fx.ring('splash', 2);
        jolt(10);
        for (const x of [-80, -30, 30, 80]) fx.cloud(seen({ x, y: POT.y + 20 }), 34);
        fx.word(seen({ x: 0, y: -150 }), L('spill'), 34, '#ffffff', 0);
        speak('spill');
        break;
      case 'ready':
        fx.ring('great', 3);
        fx.ring('bell');
        speak('ready', 3200);
        break;
      case 'pop':
        poppedAt = now;
        say = null;
        jolt(26);
        fx.ring('blast', 2);
        fx.ring('won');
        fx.word(seen({ x: 0, y: POT.y - 20 }), L('pop'), 58, '#ffe066', 0);
        fx.burst(seen({ x: 0, y: POT.y }), '#ffe066', 40, 480, 9);
        for (let i = 0; i < 9; i++)
          fx.cloud(seen({ x: -100 + i * 25, y: POT.y - 20 - (i % 3) * 26 }), 62);
    }
  }
  function update(dt: number, input: InputFrame, at: number) {
    if (done) return;
    now = at;
    fx.tick(now);
    const pressed = input.isDown && !down;
    down = input.isDown;
    hold = input.isDown;
    if (now > 300 && first && s.phase === 'meat' && !say) speak('start', 1e9);
    const evs = stepFire(s, { hold, pressed }, dt);
    for (const e of evs) hear(e);
    while (toss[0] && now - toss[0].at > 380) {
      const { n } = toss.shift()!;
      fx.ring('splash', n);
      fx.burst(seen({ x: -80 + n * 32, y: POT.y }), '#ffd8a8', 9, 180, 5);
    }
    const fire = s.phase === 'boil' || s.phase === 'blast';
    if (fire && hold) {
      fan += dt / 62;
      if (now > fanAt) {
        fanAt = now + (s.phase === 'blast' ? 150 : 260);
        fx.ring('swing', Math.round(s.flame * 8));
        fx.burst(
          seen({ x: 0, y: flameY(s.flame) }),
          '#ffc078',
          s.phase === 'blast' ? 9 : 4,
          130,
          4,
        );
      }
      if (s.phase === 'blast') shake = { at: now, k: 3 + s.blast * 9 };
    }
    const good = boiling(s);
    boilK +=
      ((good || s.phase === 'blast' ? 1 : s.flame > FIRE.band[1] ? 1 : 0) - boilK) *
      Math.min(1, dt / 350);
    steam +=
      (Math.max(boilK * (0.35 + s.soup * 0.65), s.phase === 'end' ? 1 : 0) - steam) *
      Math.min(1, dt / 500);
    if (good) {
      if (first) {
        first = false;
        speak('first');
      }
      if (now > bubbleAt) {
        bubbleAt = now + 330 - s.soup * 170;
        fx.ring('bubble', Math.round(s.soup * 12));
      }
    }
    const want = s.soup > 0.72 ? 2 : s.soup > 0.33 ? 1 : 0;
    if (want > noses) {
      noses = want;
      if (want === 1) speak('nose', 2600);
    }
    if (poppedAt >= 0 && now - poppedAt > POP_MS) ending(pressed);
  }
  function ending(skip: boolean) {
    if (line < 0) {
      line = 0;
      lineAt = now;
      fx.clear();
      fx.ring('great', 5);
      return;
    }
    const age = now - lineAt;
    // 첫 줄은 연기가 그릇이 되는 것을 본 뒤에
    if (age > (line === 0 ? 4300 : 2500) || (skip && age > 400)) {
      if (line === LINES.length - 1) {
        done = true;
        ctx.finish(result());
        return;
      }
      line++;
      lineAt = now;
      fx.ring('tap', line);
    }
  }

  // ── 그리기 ──────────────────────────────────────
  function render(g: Ctx, v: StageView) {
    view = v;
    const f = frame();
    const q = calm ? 0 : shake.k * Math.max(0, 1 - Math.max(0, now - shake.at) / 300);
    g.fillStyle = '#2b1d14';
    g.fillRect(0, 0, v.width, v.height);
    g.save();
    g.translate(Math.sin(now * 0.9) * q, Math.cos(now * 1.1) * q);
    g.save();
    g.translate(f.x, f.y);
    g.scale(f.z, f.z);
    const room = { half: f.x / f.z + 20, up: f.y / f.z + 20, down: (v.height - f.y) / f.z + 20 };
    if (line >= 0) outside(g, room);
    else inside(g, room);
    g.restore();
    fx.over(g);
    g.restore();
    if (line >= 0) return told(g);
    hud(g);
    if (say && now < say.until) {
      const at = seen({ x: HER.x, y: -66 });
      drawBubble(g, say.text, at.x, at.y, { x: 0, y: 54, w: v.width, h: v.height - 60 });
    }
  }
  function inside(g: Ctx, room: { half: number; up: number; down: number }) {
    const good = boiling(s);
    drawKitchen(g, room.half, room.up, room.down, Math.min(1, s.flame));
    drawNoses(g, noses, now);
    const gust = acting(s, 'gust');
    drawHearth(g, s, now, gust ? 0.5 : 0);
    if (s.phase === 'boil') drawBand(g, s, good);
    const since = poppedAt < 0 ? -1 : now - poppedAt;
    drawSteam(g, steam, now);
    drawPot(g, {
      meat: s.meat - toss.length,
      boil: boilK,
      lid: since >= 0 ? null : s.phase === 'blast' ? 2 + s.blast * 15 : null,
      now,
      calm,
    });
    if (since >= 0) lid(g, since);
    for (const m of toss) {
      const k = (now - m.at) / 380;
      const x = ME.x + (-80 + m.n * 32 - ME.x) * k;
      const y = -50 + (POT.y + 50) * k - Math.sin(k * Math.PI) * 90;
      g.save();
      g.translate(x, y);
      g.rotate(k * 8);
      g.font = '30px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('🍖', 0, 0);
      g.restore();
    }
    drawGauge(g, s.soup, good);
    if (gust || (s.visit?.kind === 'gust' && now % 260 < 130)) wind(g, room.half, gust);
    g.save();
    g.translate(HER.x, HER.y);
    drawDallae(g, now, { face: 1, moving: false, ready: s.phase === 'blast', hit: 1 });
    g.restore();
    hero(g);
    dog(g, room.half);
  }
  function hero(g: Ctx) {
    g.save();
    g.translate(ME.x, ME.y);
    shadow(g, 0, 0, 14);
    const work = hold && (s.phase === 'boil' || s.phase === 'blast');
    g.translate(0, -18 - (work ? Math.abs(Math.sin(fan)) * 3 : 0));
    g.scale(1.35, 1.35);
    drawFigure(g, HERO, { look: -1, blink: now % 3100 < 120 });
    g.translate(-11, 2);
    g.scale(0.8, 0.8);
    drawFan(g, work ? Math.sin(fan) : -0.6);
    g.restore();
  }
  function dog(g: Ctx, half: number) {
    const v = s.visit?.kind === 'log' ? s.visit : null;
    const age = v ? s.t - v.at : -1;
    const home = { x: 84, y: 30 };
    if (!v) return drawPup(g, 'pup', home.x, home.y, now, { face: -1, sit: true, k: PUP });
    const k = Math.min(1, age / FIRE.warn);
    const from = Math.min(half - 20, 190);
    const x = from + (52 - from) * ease(k);
    drawPup(g, 'pup', x, home.y, now, { face: -1, moving: k < 1, k: PUP });
    if (k < 1) drawLog(g, x - 26, home.y - 20, Math.sin(now / 60) * 0.1);
    else {
      const q = Math.min(1, (age - FIRE.warn) / FIRE.logMs);
      drawLog(g, 26 - q * 26, 10 - Math.sin(q * 3.1) * 40 - q * 24, q * 5);
    }
  }
  function wind(g: Ctx, half: number, on: boolean) {
    g.strokeStyle = on ? 'rgba(208,235,255,0.85)' : 'rgba(208,235,255,0.45)';
    g.lineWidth = on ? 5 : 3;
    g.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const k = (now / (on ? 420 : 900) + i * 0.23) % 1;
      const [x, y] = [-half + k * half * 2, -150 + i * 24];
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + 30, y - 10, x + 62, y);
      g.stroke();
    }
  }
  function lid(g: Ctx, age: number) {
    const k = age / 900;
    g.save();
    g.translate(k * 120, POT.y - Math.sin(Math.min(1, k) * 1.9) * 190);
    g.rotate(k * 9);
    g.fillStyle = '#3a2718';
    g.beginPath();
    g.ellipse(0, 2, 84, 32, 0, Math.PI, 0);
    g.fill();
    g.fillStyle = '#83838f';
    g.beginPath();
    g.ellipse(0, 0, 79, 26, 0, Math.PI, 0);
    g.fill();
    g.restore();
  }
  function outside(g: Ctx, room: { half: number; up: number; down: number }) {
    const age = line === 0 ? now - lineAt : 1e9;
    drawOutside(g, room.half, room.up, room.down, ease(Math.min(1, age / 2200)), now);
    const people: [Point, number, (g: Ctx) => void][] = [];
    const walk = line < 2 ? 0 : Math.min(1, line > 2 ? 1 : (now - lineAt) / 900);
    for (const [i, look] of WALKERS.entries()) {
      const side = i ? 1 : -1;
      const x = side * (Math.min(room.half, 190) + 20 - ease(walk) * (i ? 96 : 84));
      people.push([
        { x, y: 34 },
        -side,
        (c) =>
          drawFigure(c, look, { look: -side, step: walk > 0 && walk < 1 ? Math.sin(now / 70) : 0 }),
      ]);
    }
    people.push([
      { x: 30, y: 22 },
      -1,
      (c) => drawFigure(c, HERO, { look: -0.6, blink: now % 3100 < 120 }),
    ]);
    for (const [p, , draw] of people) {
      g.save();
      g.translate(p.x, p.y);
      shadow(g, 0, 0, 13);
      g.translate(0, -18);
      g.scale(1.25, 1.25);
      draw(g);
      g.restore();
    }
    g.save();
    g.translate(-28, 22);
    drawDallae(g, now, { face: 1, moving: false, ready: false, hit: 1 });
    g.restore();
    drawPup(g, 'pup', 66, 34, now, { face: -1, sit: true, k: PUP });
  }
  function told(g: Ctx) {
    if (line === 0 && now - lineAt < 1900) return;
    const edge = Math.min(frame().x / frame().z + 20, 190);
    const at = seen(line === 2 ? { x: 64 - edge, y: -32 } : { x: -28, y: -40 });
    drawBubble(g, L(LINES[line]!), at.x, at.y, { x: 0, y: 8, w: view.width, h: view.height - 16 });
  }
  function hud(g: Ctx) {
    const f = s.flame;
    const [key, color] =
      s.phase === 'meat'
        ? (['meat', '#ffe066'] as const)
        : s.phase !== 'boil'
          ? (['blast', '#ffa94d'] as const)
          : s.visit?.kind === 'gust'
            ? (['wind', '#a5d8ff'] as const)
            : s.visit?.kind === 'log'
              ? (['log', '#ffc9c9'] as const)
              : f < FIRE.band[0]
                ? (['pup', '#ffffff'] as const)
                : f > FIRE.band[1]
                  ? (['big', '#ff8787'] as const)
                  : (['good', '#8ce99a'] as const);
    if (s.phase === 'end') return;
    const mid = view.width / 2;
    g.fillStyle = 'rgba(43,29,20,0.88)';
    g.beginPath();
    g.roundRect(mid - 150, 8, 300, 42, 16);
    g.fill();
    textAt(g, L(key, { n: s.meat, of: FIRE.meats }), mid, 30, 19, color, false);
  }

  return {
    update,
    render,
    currentResult: result,
    inspect: () => ({
      ...result(),
      phase: line >= 0 ? 'outside' : s.phase,
      flame: s.flame,
      soup: s.soup,
      visit: s.visit?.kind ?? null,
      line,
    }),
  };
}
export const fireMinigame = defineMinigame<FirePlan, FireResult>('fire', createFireScene);
