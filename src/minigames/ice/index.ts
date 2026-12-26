/**
 * 빙판 밀치기 첫 판(M9-61). 손맛만 보는 판이라 저장도 보상도 없다. 규칙은 world.ts.
 * 여기서는 맞는 순간의 멈칫, 흔들림, 얼음 조각, 물보라, 소리를 맡는다.
 */
import { cue, type Cue } from '../../audio/cue';
import { isCalm } from '../../gfx/comfort';
import { shadow, type Ctx } from '../../gfx/figure';
import { drawAim } from '../duel/aim';
import { Controls } from '../duel/controls';
import { textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { Scene, SceneContext, StageView } from '../engine/types';
import { words } from '../fair/frame';
import {
  drawBody,
  drawBroken,
  drawIce,
  drawMe,
  drawOmen,
  drawSlash,
  drawWater,
  speck,
} from './art';
import {
  braced,
  DASH_TIME,
  DASH_WAIT,
  dunksLeft,
  foesLeft,
  IDLE,
  startWave,
  step,
  tileAt,
  WAVE_COUNT,
  type IceEvent,
  type IceInput,
  type World,
} from './world';

export interface IcePlan {
  seed: string;
  /** 몇 바퀴째(0부터). 돌수록 많고 빠르다 */
  lap: number;
  /** 몇째 판부터 */
  wave: number;
}
export interface IceResult {
  won: boolean;
  ms: number;
  best: number;
  wet: number;
  lap: number;
}

interface Bit {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  life: number;
  all: number;
  tone: string;
}
interface Pop {
  s: string;
  x: number;
  y: number;
  t: number;
  size: number;
  tone: string;
}
interface Ring {
  x: number;
  y: number;
  t: number;
  r: number;
  tone: string;
}
interface Mark {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  t: number;
  w: number;
}

const NOTES: readonly Cue[] = ['ice0', 'ice1', 'ice2', 'ice3', 'ice4'];
const BANNER = 2.1;
const CLEAR_WAIT = 1.7;
const LOST_WAIT = 1.6;

export function createIceScene(plan: IcePlan, ctx: SceneContext<IceResult>): Scene<IceResult> {
  const say = words(ctx.labels);
  const calm = isCalm();
  const controls = new Controls();
  controls.only = ['attack', 'dash'];
  controls.strip = false;
  let world: World = startWave(plan.seed, plan.wave, plan.lap);
  let now = 0;
  let played = 0;
  let wet = 0;
  let guards = 0;
  /** 이 판이 시작된 때, 끝난 때 */
  let waveAt = 0;
  let doneAt: number | null = null;
  /** 맞는 순간의 멈칫과 느린 순간(ms) */
  let stop = 0;
  let slow = 0;
  /** 얼음판을 화면 어디에 어떤 크기로 그렸나: 마우스 자리를 얼음 위로 옮긴다 */
  let spot = { s: 1, x: 0, y: 0 };
  let shake = 0;
  let punch = 0;
  let finished = false;
  let bits: Bit[] = [];
  let pops: Pop[] = [];
  let rings: Ring[] = [];
  let marks: Mark[] = [];
  const trail = new Map<number, { x: number; y: number }>();

  const burst = (
    x: number,
    y: number,
    n: number,
    tone: string,
    o: { speed?: number; up?: number; size?: number; way?: number; wide?: number } = {},
  ) => {
    for (let i = 0; i < (calm ? n / 3 : n); i++) {
      const a = (o.way ?? 0) + (Math.random() - 0.5) * (o.wide ?? Math.PI * 2);
      const v = (o.speed ?? 120) * (0.35 + Math.random() * 0.8);
      const life = 0.35 + Math.random() * 0.4;
      bits.push({
        x,
        y,
        z: 6,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        vz: (o.up ?? 110) * (0.4 + Math.random() * 0.8),
        size: (o.size ?? 4) * (0.6 + Math.random() * 0.8),
        life,
        all: life,
        tone,
      });
    }
  };
  const pop = (s: string, x: number, y: number, size: number, tone: string) => {
    // 같은 자리에 막 뜬 글은 새 글로 바꾼다(겹치면 둘 다 못 읽는다)
    pops = pops.filter((p) => p.t > 0.5 || Math.hypot(p.x - x, p.y - y) > 60);
    pops.push({ s, x, y, t: 0, size, tone });
  };
  const jolt = (n: number) => {
    if (!calm) shake = Math.max(shake, n);
  };

  function hear(e: IceEvent): void {
    switch (e.type) {
      case 'swing':
        cue('swing');
        return;
      case 'hit':
        stop = Math.max(stop, e.heavy ? 105 : 45);
        jolt(e.heavy ? 9 : 4);
        if (e.heavy) punch = 1;
        cue(e.heavy ? 'heavy' : 'hit');
        burst(e.x, e.y, e.heavy ? 16 : 8, '#ffffff', { way: e.face, wide: 1.6, speed: 260 });
        rings.push({ x: e.x, y: e.y, t: 0, r: e.heavy ? 46 : 26, tone: '#ffffff' });
        return;
      case 'guard':
        cue('block');
        stop = Math.max(stop, 30);
        // 처음 두 번은 어떻게 뚫는지 알려 준다
        if (guards++ < 2) pop(say('guard'), world.hero.x, world.hero.y - 48, 17, '#8a5200');
        burst(e.x, e.y, 5, '#ffd24d', { speed: 170 });
        rings.push({ x: e.x, y: e.y, t: 0, r: 18, tone: '#ffd24d' });
        return;
      case 'sweep':
        cue('swing');
        jolt(6);
        rings.push({ x: e.x, y: e.y, t: 0, r: 92, tone: '#ffffff' });
        return;
      case 'bump':
        cue(e.speed > 260 ? 'thud' : 'block');
        jolt(Math.min(7, e.speed / 60));
        stop = Math.max(stop, Math.min(50, e.speed / 8));
        burst(e.x, e.y, 6, '#dff4ff', { speed: 160 });
        return;
      case 'ouch':
        cue('hurt');
        jolt(8);
        stop = Math.max(stop, 60);
        burst(e.x, e.y, 10, '#ffe9a8', { speed: 200 });
        return;
      case 'splash': {
        cue('splash');
        const big = e.kind === 'giant' || e.kind === 'stomper';
        burst(e.x, e.y, big ? 40 : 20, '#bfe9ff', { speed: big ? 150 : 95, up: big ? 330 : 230 });
        burst(e.x, e.y, big ? 16 : 8, '#ffffff', { speed: 70, up: big ? 380 : 260, size: 3 });
        rings.push({ x: e.x, y: e.y, t: 0, r: big ? 86 : 48, tone: '#d9f3ff' });
        rings.push({ x: e.x, y: e.y, t: -0.12, r: big ? 60 : 32, tone: '#ffffff' });
        jolt(big ? 10 : 3);
        if (e.kind === 'hero') wet += 1;
        else if (e.kind !== 'block' && world.combo < 2)
          pop(say(e.self ? 'self' : 'splash'), e.x, e.y - 30, e.self ? 19 : 18, '#1f5f95');
        if (e.kind !== 'block' && e.kind !== 'hero' && foesLeft(world) === 0) slow = 650;
        return;
      }
      case 'combo': {
        const s = e.n === 2 ? 'two' : e.n === 3 ? 'three' : e.n === 4 ? 'four' : 'many';
        pop(say(s, { n: e.n }), e.x, e.y - 34, 20 + Math.min(6, e.n) * 3, '#c23a1e');
        cue(NOTES[Math.min(4, e.n - 1)]!);
        if (e.n >= 3) slow = Math.max(slow, 420);
        return;
      }
      case 'rush':
        cue(e.kind === 'giant' ? 'roar' : 'dash');
        return;
      case 'stomp':
        cue('blast');
        jolt(e.big ? 13 : 9);
        stop = Math.max(stop, 55);
        rings.push({ x: e.x, y: e.y, t: 0, r: e.big ? 118 : 84, tone: '#ffffff' });
        burst(e.x, e.y, 22, '#e8f7ff', { speed: 240, up: 160 });
        return;
      case 'crack':
        cue('crack');
        burst(e.x, e.y, e.gone ? 12 : 5, '#c7ebff', { speed: 90, up: 150 });
        return;
      case 'dash':
        cue('dash');
        return;
      case 'charged':
        cue('nibble');
        rings.push({ x: world.hero.x, y: world.hero.y - 6, t: 0, r: 30, tone: '#ffd24d' });
        return;
      case 'climb':
        cue('roar');
        jolt(8);
        burst(e.x, e.y, 24, '#bfe9ff', { speed: 130, up: 260 });
        pop(e.lives > 1 ? say('lives', { n: e.lives }) : say('last'), e.x, e.y - 76, 21, '#c23a1e');
        return;
      case 'more':
        cue('bell');
        pop(say('more'), 0, -120, 24, '#1f5f95');
        return;
      case 'call':
        cue('magic');
        return;
      case 'clear':
        cue(world.wave === WAVE_COUNT - 1 ? 'won' : 'great');
        return;
      case 'lost':
        cue('lost');
        return;
      case 'grab':
        cue('block');
        jolt(5);
        slow = Math.max(slow, 380);
        burst(e.x, e.y, 8, '#ffffff', { speed: 120 });
        pop(say('grab'), e.x, e.y - 40, 22, '#c23a1e');
        return;
      case 'heart':
        return;
    }
  }

  /** 진 판을 다시 열면 도움이 하나씩 붙고, 다음 판으로 가면 없어진다 */
  function begin(wave: number): void {
    const help = wave === world.wave ? world.help + 1 : 0;
    world = startWave(plan.seed + now, wave, plan.lap, world.best, help);
    waveAt = now;
    doneAt = null;
    marks = [];
    pops = [];
    trail.clear();
  }
  const result = (won: boolean): IceResult => ({
    won,
    ms: played,
    best: world.best,
    wet,
    lap: plan.lap,
  });

  function update(dtMs: number, input: Parameters<Scene<IceResult>['update']>[1]): void {
    if (finished) return;
    now += dtMs;
    controls.read(input, { bomb: false, pet: false, aim: true }, now);
    const real = dtMs / 1000;
    shake = Math.max(0, shake - real * 34);
    punch = Math.max(0, punch - real * 4);
    for (const p of pops) p.t += real;
    pops = pops.filter((p) => p.t < 1.15);
    if (stop > 0) {
      stop -= dtMs;
      return;
    }
    const pace = slow > 0 ? 0.32 : 1;
    slow = Math.max(0, slow - dtMs);
    const dt = real * pace;
    const got = controls.take();
    const sight = aimed();
    const act: IceInput = world.done
      ? IDLE
      : {
          moveX: got.moveX,
          moveY: got.moveY,
          attack: got.attackPressed,
          held: got.attackHeld,
          dash: got.dash,
          aim: sight,
        };
    if (!world.done) played += dtMs;
    step(world, act, dt);
    for (const e of world.events) hear(e);
    world.events.length = 0;
    skate();
    for (const b of bits) {
      b.life -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z = Math.max(0, b.z + b.vz * dt);
      b.vz -= 620 * dt;
    }
    bits = bits.filter((b) => b.life > 0);
    for (const r of rings) r.t += dt;
    rings = rings.filter((r) => r.t < 0.5);
    if (!world.done) return;
    doneAt ??= now;
    const since = (now - doneAt) / 1000;
    if (world.done === 'lost') {
      if (since > LOST_WAIT) begin(world.wave);
    } else if (since > CLEAR_WAIT) {
      if (world.wave + 1 < WAVE_COUNT) begin(world.wave + 1);
      else {
        finished = true;
        ctx.finish(result(true));
      }
    }
  }

  /** 마우스가 가리키는 쪽. 글쇠나 손가락이면 null: 알아서 겨눈다 */
  function aimed(): number | null {
    const at = controls.cursor;
    if (!at) return null;
    const { hero } = world;
    return Math.atan2((at.y - spot.y) / spot.s - hero.y, (at.x - spot.x) / spot.s - hero.x);
  }

  /** 빠르게 미끄러진 자리에 금이 남는다 */
  function skate(): void {
    const t = now / 1000;
    for (const b of [world.hero, ...world.bodies]) {
      const from = trail.get(b.id);
      const fast = Math.hypot(b.vx, b.vy) > 130 && b.mode !== 'sink' && b.z < 4;
      if (!fast || !from) {
        trail.set(b.id, { x: b.x, y: b.y });
        continue;
      }
      if (Math.hypot(b.x - from.x, b.y - from.y) < 7) continue;
      marks.push({ x1: from.x, y1: from.y, x2: b.x, y2: b.y, t, w: b.r * 0.32 });
      trail.set(b.id, { x: b.x, y: b.y });
      if (!calm && Math.random() < 0.5)
        burst(b.x, b.y + 6, 1, '#ffffff', { speed: 40, up: 60, size: 3 });
    }
    if (marks.length > 260) marks.splice(0, marks.length - 260);
    marks = marks.filter((m) => t - m.t < 6);
  }

  // ── 그리기 ──────────────────────────────────────
  function place(view: StageView) {
    const wide = view.width > view.height;
    const top = wide ? 40 : 58;
    const s = wide
      ? Math.min((view.height - top - 18) / 384, view.width / 560)
      : Math.min(view.width / 384, (view.height - top - 196) / 384);
    // 남는 자리는 위아래로 고르게
    const room = view.height - top - (wide ? 18 : 196);
    return { s, x: view.width / 2, y: top + Math.max(192 * s, room / 2), low: 192 * s };
  }

  function render(g: Ctx, view: StageView): void {
    const at = place(view);
    spot = at;
    drawWater(g, view.width, view.height, now);
    g.save();
    const k = at.s * (1 + punch * 0.035);
    g.translate(
      at.x + (shake ? (Math.random() - 0.5) * shake : 0),
      at.y + (shake ? (Math.random() - 0.5) * shake : 0),
    );
    g.scale(k, k);
    const t = world.time;
    drawIce(g, world, world.time * 1000);
    for (const tile of world.tiles.values())
      if (tile.hp <= 0 && tile.at > 0) drawBroken(g, tile, t - tile.at);
    g.lineCap = 'butt';
    for (const m of marks) {
      if (!tileAt(world, m.x1, m.y1) || !tileAt(world, m.x2, m.y2)) continue;
      g.globalAlpha = 0.5 * Math.min(1, (6 - (now / 1000 - m.t)) / 2);
      g.strokeStyle = '#8fc4e4';
      g.lineWidth = m.w;
      g.beginPath();
      g.moveTo(m.x1, m.y1 + 6);
      g.lineTo(m.x2, m.y2 + 6);
      g.stroke();
    }
    g.globalAlpha = 1;
    for (const b of world.bodies) drawOmen(g, b, now);
    for (const r of rings) {
      if (r.t < 0) continue;
      const q = r.t / 0.5;
      g.globalAlpha = 1 - q;
      g.strokeStyle = r.tone;
      g.lineWidth = 5 * (1 - q) + 1;
      g.beginPath();
      g.ellipse(
        r.x,
        r.y,
        r.r * (0.3 + 0.7 * Math.sqrt(q)),
        r.r * 0.72 * (0.3 + 0.7 * Math.sqrt(q)),
        0,
        0,
        7,
      );
      g.stroke();
    }
    g.globalAlpha = 1;
    const list = [...world.bodies, world.hero].sort((a, b) => a.y - b.y);
    for (const b of list) {
      if (b !== world.hero) {
        drawBody(g, b, now);
        continue;
      }
      if (world.dash > 0) {
        g.globalAlpha = 0.3;
        for (let i = 1; i < 4; i++)
          shadow(g, b.x - b.vx * 0.022 * i, b.y - b.vy * 0.022 * i + 8, 14 - i * 2);
        g.globalAlpha = 1;
      }
      const sight = aimed();
      if (sight !== null && b.mode === 'walk' && !world.done) drawAim(g, b, sight, 54, 130);
      drawMe(g, world, now);
      drawSlash(g, world);
    }
    for (const b of world.bodies) sign(g, b);
    for (const b of bits) {
      g.globalAlpha = Math.min(1, (b.life / b.all) * 1.6);
      g.fillStyle = b.tone;
      g.beginPath();
      g.arc(b.x, b.y - b.z, b.size * (0.5 + (0.5 * b.life) / b.all), 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
    const top = (56 - at.y) / at.s;
    for (const p of pops) {
      const grow = p.t < 0.12 ? 0.5 + (p.t / 0.12) * 0.7 : p.t < 0.2 ? 1.2 - (p.t - 0.12) * 2.5 : 1;
      g.globalAlpha = Math.min(1, (1.15 - p.t) * 3);
      g.font = `800 ${p.size}px system-ui, sans-serif`;
      const half = view.width / 2 / at.s - g.measureText(p.s).width / 2 - 8;
      textAt(
        g,
        p.s,
        Math.max(-half, Math.min(half, p.x)),
        Math.max(top, p.y - p.t * 20),
        p.size * grow,
        p.tone,
      );
    }
    g.globalAlpha = 1;
    g.restore();
    snow(g, view);
    hud(g, view);
    banner(g, view, at);
    controls.place(view.width, view.height);
    controls.draw(g, {
      attack: { on: true, title: say('shove') },
      dash: { on: world.dashWait <= 0, title: say('dash'), left: world.dashWait / DASH_WAIT },
    });
  }

  function sign(g: Ctx, b: World['bodies'][number]): void {
    if (b.mode === 'aim' && b.kind === 'imp')
      textAt(g, '!', b.x, b.y - 44, braced(world, b) ? 28 : 20, '#d7321f');
    if (b.kind === 'giant' && b.mode === 'teeter')
      textAt(g, say('now'), b.x, b.y - 96 - Math.abs(Math.sin(now / 90)) * 6, 20, '#d7321f');
  }

  function snow(g: Ctx, view: StageView): void {
    if (calm) return;
    g.fillStyle = '#ffffff';
    for (let i = 0; i < 34; i++) {
      const y = (speck(i, 2) * view.height + now * (0.02 + speck(i, 5) * 0.04)) % (view.height + 8);
      const x = (speck(i) * view.width + Math.sin(now / 1300 + i) * 14 + view.width) % view.width;
      g.globalAlpha = 0.4 + speck(i, 3) * 0.45;
      g.beginPath();
      g.arc(x, y - 4, 1 + speck(i, 7) * 1.6, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  function hud(g: Ctx, view: StageView): void {
    const gap = world.full > 4 ? 20 : 25;
    for (let i = 0; i < world.full; i++) heart(g, 22 + i * gap, 22, i < world.hearts);
    textAt(
      g,
      say('at', { n: world.wave + 1, all: WAVE_COUNT }) +
        (plan.lap ? ` · ${say('lap', { n: plan.lap + 1 })}` : ''),
      view.width / 2,
      22,
      15,
      '#e9f6ff',
      false,
    );
    const left = dunksLeft(world);
    const w = left > 9 ? 1 : left;
    if (left > 9) textAt(g, `${left}`, view.width - 42, 22, 16, '#e9f6ff', false);
    for (let i = 0; i < w; i++) {
      const x = view.width - 18 - i * 15;
      g.fillStyle = '#8f8aff';
      g.beginPath();
      g.arc(x, 24, 5.6, 0, 7);
      g.fill();
      g.fillStyle = '#e3f6ff';
      g.beginPath();
      g.moveTo(x - 3, 19);
      g.lineTo(x, 11);
      g.lineTo(x + 3, 19);
      g.fill();
    }
  }

  /** 판 이름은 얼음 아래쪽 물 위에: 벌어지는 일을 가리지 않는다 */
  function banner(g: Ctx, view: StageView, at: { y: number; low: number }): void {
    const since = (now - waveAt) / 1000;
    const show = (title: string, sub: string, tone: string, k: number) => {
      const wide = view.width > view.height;
      const w = wide ? Math.min(250, view.width / 2 - at.low - 24) : view.width;
      const y = wide ? 100 : Math.min(view.height - 48, at.y + at.low + 20);
      g.globalAlpha = k;
      g.fillStyle = 'rgba(12,30,58,0.86)';
      g.fillRect(0, y - 38, w, 78);
      g.fillStyle = tone;
      g.fillRect(0, y - 40, w, 3);
      g.fillRect(0, y + 39, w, 3);
      textAt(g, title, w / 2, y - 10, wide ? 22 : 28, '#ffffff', false);
      // 자리가 좁으면 글을 줄여 화면 밖으로 넘치지 않게
      g.font = '800 14.5px system-ui, sans-serif';
      const fit = (14.5 * (w - 20)) / g.measureText(sub).width;
      textAt(g, sub, w / 2, y + 20, Math.min(wide ? 12.5 : 14.5, fit), '#cfeaff', false);
      g.globalAlpha = 1;
    };
    if (doneAt !== null) {
      const d = (now - doneAt) / 1000;
      if (world.done === 'lost')
        show(say('lost'), say(`tip.${world.wave}`), '#e2564a', Math.min(1, d * 4));
      else if (d > 0.35) {
        const end = world.wave === WAVE_COUNT - 1;
        const grow = Math.min(1, (d - 0.35) * 5);
        textAt(
          g,
          say(end ? 'won' : 'clear'),
          view.width / 2,
          at.y - 20,
          (end ? 32 : 40) * grow,
          '#d1481f',
        );
      }
    } else if (since < BANNER) {
      const key = `wave.${world.wave}`;
      const sub = world.help ? say('help') : say(`${key}.sub`);
      show(say(key), sub, '#ffd24d', Math.min(1, since * 6, (BANNER - since) * 4));
    }
  }

  return {
    update,
    render,
    currentResult: () => result(false),
    inspect: () => ({
      wave: world.wave,
      hearts: world.hearts,
      help: world.help,
      spot,
      face: world.hero.face,
      foes: foesLeft(world),
      best: world.best,
      dashing: world.dash > 0 ? world.dash / DASH_TIME : 0,
      hero: { x: world.hero.x, y: world.hero.y, mode: world.hero.mode },
      list: world.bodies.map((b) => ({ kind: b.kind, mode: b.mode, x: b.x, y: b.y })),
      done: world.done,
    }),
  };
}

function heart(g: Ctx, x: number, y: number, full: boolean): void {
  g.beginPath();
  g.moveTo(x, y + 8);
  g.bezierCurveTo(x - 13, y - 1, x - 8, y - 11, x, y - 4);
  g.bezierCurveTo(x + 8, y - 11, x + 13, y - 1, x, y + 8);
  g.fillStyle = full ? '#ff6b5e' : 'rgba(255,255,255,0.18)';
  g.fill();
  g.strokeStyle = '#ffffff';
  g.lineWidth = 1.8;
  g.stroke();
}

export const iceMinigame = defineMinigame<IcePlan, IceResult>('ice', createIceScene, { pad: true });
