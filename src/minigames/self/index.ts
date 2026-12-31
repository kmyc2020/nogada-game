/**
 * 세 번 진화하는 나 첫 판의 1부(M9-87, docs/design/jobs/self.md). 저장도 보상도 없다.
 * 밤의 대숲(299) → 거울 → 그림자와의 싸움과 깨어남 → 모습 → 같은 대숲(300).
 */
import { cue, hushNature } from '../../audio/cue';
import { ARENA } from '../../core/duel';
import { createRng } from '../../core/rng';
import type { CombatConfig } from '../../data/schema';
import { isCalm } from '../../gfx/comfort';
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import { createDuelScene, type DuelScene } from '../duel';
import { drawAim } from '../duel/aim';
import { Controls } from '../duel/controls';
import { disc, drawHero, textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { createFx } from '../horde/fx';
import { drawBird } from '../wild/art';
import {
  drawFlying,
  drawHalo,
  drawSteps,
  drawTails,
  drawReflection,
  drawWater,
  SILVER,
  type Step,
} from './art';
import { createGrove, GROVE, type Grove, type GroveEvent } from './grove';
import {
  drawBigMoon,
  drawCoon,
  drawGroveFloor,
  drawHand,
  drawLying,
  drawMirror,
  drawStalk,
  drawYard,
  YARD,
} from './groveArt';
import { SHADOW, shadowDuel, type ShadowWords } from './shadow';

export type SelfPart = 'first' | 'mirror' | 'shadow' | 'look' | 'last';
export interface SelfPlan {
  seed: string;
  config: CombatConfig;
  words: ShadowWords;
  /** 'shadow' = 대숲과 거울은 봤으니 그림자부터 */
  from: 'first' | 'shadow' | 'wake' | 'last';
  /** 그림자의 체력을 어디까지 깎아 봤나(0~1) */
  best?: number;
}
export interface SelfResult {
  ms: number;
  kills: number;
  cuts: number;
  /** 한 번 휘둘러 가장 많이 벤 수 */
  most: number;
  /** 그림자를 이겼다 */
  won: boolean;
  /** 그림자의 체력을 가장 많이 깎았을 때 남은 것(0~1). 못 만났으면 null */
  left: number | null;
}
const FADE = 500;
const LOOK_MS = 5000;
const LOOK_SKIP = 1200;
const YARD_WALK = 130;
const HAND = { near: 74, first: 500, mine: 900 } as const;

export function createSelfScene(plan: SelfPlan, ctx: SceneContext<SelfResult>): Scene<SelfResult> {
  const calm = isCalm();
  const label = (key: string) => ctx.labels[key] ?? key;
  const controls = new Controls();
  const fx = createFx();
  const { player: cfg, weapons } = plan.config;
  const weapon = weapons.find((w) => w.id === 'style.sword')!;
  let now = 0;
  let view: StageView = { width: 360, height: 640 } as StageView;
  let part: SelfPart = plan.from === 'first' ? 'first' : plan.from === 'last' ? 'last' : 'shadow';
  let partAt = 0;
  let going: { to: SelfPart | 'end'; at: number } | null = null;
  let stopUntil = 0;
  let shake = { at: -1e9, k: 0 };
  let bladeAt = -1e9;
  let grove: Grove | null = null;
  let cam = { x: 340, y: 340, z: 0 };
  let steps: Step[] = [];
  let stepAt = { x: 0, y: 0 };
  let birdsAt = -1e9;
  let hush = false;
  let over = false;
  let cutRun = { n: 0, at: -1e9 };
  let tip: { text: string; until: number } | null = null;
  /** 그림자의 체력을 어디까지 깎아 봤나(다시 할 때) */
  let best = plan.best ?? 1;
  let [won, met] = [false, false];
  let duel: DuelScene | null = null;
  let tries = 0;
  const told = new Set<string>();
  const yard = {
    x: YARD.start.x as number,
    y: YARD.start.y as number,
    dir: -Math.PI / 2,
    vx: 0,
    vy: 0,
    nearAt: null as number | null,
    lookAt: null as number | null,
  };

  const jolt = (k: number) => (shake = { at: now, k });
  const stop = (ms: number) => (stopUntil = Math.max(stopUntil, now + ms));
  const teach = (key: string, at?: { x: number; y: number; r?: number }) => {
    if (told.has(key)) return;
    told.add(key);
    ctx.teach?.(key, at);
  };
  const last = () => part === 'last';

  function open(next: SelfPart) {
    part = next;
    partAt = now;
    fx.clear();
    steps = [];
    controls.take();
    Object.assign(controls, {
      strip: false,
      roaming: next !== 'shadow',
      strides: next === 'first' || next === 'last',
      stickless: next === 'look',
      only:
        next === 'shadow'
          ? ['attack', 'dash', 'throw']
          : next === 'mirror' || next === 'look'
            ? []
            : ['attack', 'dash', 'run'],
    });
    if (next === 'first' || next === 'last') {
      grove = createGrove(createRng(plan.seed, 'grove'), next === 'last');
      cam = { x: grove.me.x, y: grove.me.y, z: 1 };
      hush = false;
    }
    if (next === 'shadow') {
      met = true;
      fightAgain();
    }
  }
  function fightAgain() {
    const from = plan.from === 'wake' ? SHADOW.wake : best < SHADOW.again ? SHADOW.again : 1;
    const scene: DuelScene = createDuelScene(
      shadowDuel(plan.config, plan.words, `${plan.seed}/${tries++}`, from),
      {
        labels: ctx.labels,
        finish: () => {
          if (scene.state.outcome === 'won') {
            [won, best] = [true, 0];
            return go('look');
          }
          const { foe } = scene.state;
          best = Math.min(best, foe.hp / foe.maxHp);
          tip = { text: label('again'), until: now + 2600 };
          going = { to: 'shadow', at: now };
        },
      },
      { autoStart: true, controls, overMs: 3000 },
    );
    scene.state.foe.until = 1500;
    duel = scene;
  }
  const go = (to: SelfPart | 'end') => (going ??= { to, at: now });

  // ── 대숲 ────────────────────────────────────────────

  function hear(e: GroveEvent) {
    const { me } = grove!;
    switch (e.type) {
      case 'swing':
        if (!hush) cue('swing', last() ? 5 : 0);
        if (last() && e.heavy) cue('magic', 4);
        break;
      case 'leak':
        cue('snap');
        cue('bell', -12);
        hushNature(true);
        hush = true;
        stop(40);
        jolt(3);
        bladeAt = now + 760;
        break;
      case 'gazed':
        hushNature(false);
        hush = false;
        break;
      case 'cut': {
        cutRun = { n: now - cutRun.at < 420 ? cutRun.n + 1 : 0, at: now };
        if (!hush || grove!.fallAt !== null) cue('snap', Math.min(12, cutRun.n));
        if (last()) jolt(1.5);
        fx.burst({ x: e.x, y: e.y - 40 }, '#9cc77c', 6, 90, 3);
        break;
      }
      case 'hit':
        fx.burst(e, e.both ? '#ffa94d' : '#ffffff', e.dead ? 6 : 3, 150, 3);
        fx.ring(e.dead ? 'heavy' : 'hit', last() ? 3 : 0);
        if (e.both) jolt(3);
        if (!last()) stop(35);
        break;
      case 'many':
        fx.word(me, label(`many.${e.n}`), e.n === 10 ? 38 : 30, '#ffe066', 60);
        cue('good', e.n === 10 ? 4 : 0);
        stop(60);
        jolt(6);
        break;
      case 'back':
        bladeAt = now;
        fx.ring('tap', 7);
        break;
      case 'ouch':
        cue('hurt');
        jolt(4);
        break;
      case 'dash':
        cue('dash');
        break;
      case 'birds':
        birdsAt = now;
        cue('throw', 6);
        break;
      case 'quiet':
        hushNature(true);
        hush = true;
        break;
      case 'fallAll':
        hushNature(false);
        hush = false;
        cue('great');
        break;
      case 'wave':
        break;
    }
  }
  function stepGrove(dt: number) {
    const w = grove!;
    const { me } = w;
    if (now - partAt > 600)
      teach(last() ? 'moon' : 'grove', last() ? controls.spot('attack') : undefined);
    const c = controls.take();
    let aim: number | undefined;
    if (controls.cursor) {
      const x = cam.x + (controls.cursor.x - view.width / 2) / cam.z;
      const y = cam.y + (controls.cursor.y - view.height / 2) / cam.z;
      aim = Math.atan2(y - me.y, x - me.x);
    }
    const list = w.step(
      {
        x: c.moveX,
        y: c.moveY,
        run: controls.running,
        dash: c.dash,
        attack: c.attackPressed,
        held: c.attackHeld,
        ...(aim !== undefined && { aim }),
      },
      dt,
    );
    for (const e of list) hear(e);
    walk(me);
    if (w.done) go(last() ? 'end' : 'mirror');
  }
  function walk(at: { x: number; y: number }) {
    if (Math.hypot(at.x - stepAt.x, at.y - stepAt.y) < 22) return;
    stepAt = { x: at.x, y: at.y };
    if (last()) steps.push({ ...stepAt, at: now });
  }

  // ── 거울 ────────────────────────────────────────────

  function stepYard(dt: number) {
    const c = controls.take();
    if (yard.lookAt !== null) {
      if (now - yard.lookAt > 1500) go('shadow');
      return;
    }
    const far = Math.max(1, Math.hypot(c.moveX, c.moveY));
    yard.vx = (c.moveX / far) * YARD_WALK;
    yard.vy = (c.moveY / far) * YARD_WALK;
    if (Math.hypot(yard.vx, yard.vy) > 5) yard.dir = Math.atan2(yard.vy, yard.vx);
    const half = Math.min(150, view.width / 2 - 24);
    yard.x = Math.min(180 + half, Math.max(180 - half, yard.x + (yard.vx * dt) / 1000));
    yard.y = Math.min(560, Math.max(276, yard.y + (yard.vy * dt) / 1000));
    const { mirror } = YARD;
    const close = Math.hypot(yard.x - mirror.x, yard.y - (mirror.y + 26)) < HAND.near;
    if (!close) yard.nearAt = null;
    else yard.nearAt ??= now;
    controls.only = close ? ['eat'] : [];
    if (close && c.eat) {
      yard.lookAt = now;
      cue('bell', -7);
      cue('magic', -5);
    }
  }
  function drawYardPart(g: Ctx) {
    const { width: w, height: h } = view;
    const lift = h < 600 ? 96 : 0;
    const box = { x: 180 - w / 2, y: 0, w, h: 720 };
    g.save();
    const zoom = yard.lookAt === null ? 1 : 1 + 0.9 * ((now - yard.lookAt) / 1500) ** 2;
    g.translate(w / 2, 180);
    g.scale(zoom, zoom);
    // 낮은 화면에서는 나를 따라 조금 내려간다
    const down = lift * Math.min(1, Math.max(0, (yard.y - 300) / 220));
    g.translate(-180, -180 - down);
    drawYard(g, box);
    // 거울 속의 나는 0.3초 뒤에 있을 자리에 먼저 가 있다
    const ahead = { x: yard.x + yard.vx * 0.3, y: Math.max(276, yard.y + yard.vy * 0.3) };
    const moving = Math.hypot(yard.vx, yard.vy) > 5;
    const near = yard.nearAt === null ? 0 : now - yard.nearAt;
    const raise = (from: number) => Math.min(1, Math.max(0, (near - from) / 260));
    const gone = yard.lookAt === null ? 0 : Math.min(1, (now - yard.lookAt) / 900);
    drawMirror(
      g,
      now,
      {
        x: Math.max(-56, Math.min(56, ahead.x - 180)),
        far: Math.min(1, (ahead.y - 276) / 250),
        step: moving ? Math.sin((now + 300) / 65) : 0,
        look: moving ? Math.cos(yard.dir) : 0,
        hand: raise(HAND.first),
      },
      gone,
    );
    shadow(g, yard.x, yard.y + 13, 13);
    g.save();
    g.translate(yard.x, yard.y);
    drawFigure(g, HERO, {
      step: moving ? Math.sin(now / 65) : 0,
      look: Math.cos(yard.dir),
      back: yard.nearAt !== null || (moving && Math.sin(yard.dir) < -0.5),
    });
    if (yard.nearAt !== null) drawHand(g, 1, raise(HAND.mine));
    g.restore();
    g.restore();
    if (gone > 0) {
      g.fillStyle = `rgba(238,246,255,${Math.max(0, gone * 1.6 - 0.6)})`;
      g.fillRect(0, 0, w, h);
    }
  }

  // ── 그림자 ──────────────────────────────────────────

  const shift = () => ({ x: Math.round((view.width - 360) / 2), y: 0 });
  function stepShadow(dt: number, input: InputFrame) {
    const d = duel!;
    const s = d.state;
    if (!going && now - partAt > 700) teach('shadow');
    d.update(dt, input, now);
    if (s.outcome !== 'playing' || !s.evo) return;
    best = Math.min(best, s.foe.hp / s.foe.maxHp);
    if (s.events.some((e) => e.type === 'mimic')) teach('mimic', controls.spot('attack'));
  }
  function drawShadowPart(g: Ctx) {
    const at = shift();
    drawWater(g, view.width, view.height, now, calm);
    g.save();
    g.translate(at.x, at.y);
    // 싸움터의 가: 물 밑의 얕은 데
    g.strokeStyle = 'rgba(255,255,255,0.55)';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(
      ARENA.left - 6,
      ARENA.top - 6,
      ARENA.right - ARENA.left + 12,
      ARENA.bottom - ARENA.top + 12,
      22,
    );
    g.stroke();
    duel!.paintFight(g);
    g.restore();
    duel!.paintHud(g, view);
  }

  // ── 모습 ────────────────────────────────────────────

  function drawLook(g: Ctx) {
    const { width: w, height: h } = view;
    const t = now - partAt;
    drawWater(g, w, h, now, calm);
    const z = 2 + 0.6 * Math.min(1, t / LOOK_MS);
    const me = { x: w / 2 / z, y: (h * 0.52) / z };
    g.save();
    g.scale(z, z);
    drawReflection(g, me.x, me.y, { step: 0, look: 0 }, 0);
    drawHalfRing(g, me, t);
    drawTails(g, me.x, me.y, 0, now, Math.min(1, t / 900));
    drawHero(g, {
      me: { ...me, dir: 0, moving: false, swing: null, dash: null, safeUntil: -1e9 },
      t: 0,
      now,
      cfg,
      weapon,
      glow: SILVER,
    });
    // 물방울이 거꾸로 떠오른다
    for (let i = 0; i < 34; i++) {
      const life = 2400 + ((i * 97) % 900);
      const k = ((t + i * 311) % life) / life;
      if (t < i * 30) continue;
      const x = me.x + (((i * 61) % 130) - 65) * (1 + k * 0.2);
      const y = me.y + 26 - k * k * 130;
      g.globalAlpha = Math.sin(k * Math.PI) * 0.9;
      disc(g, x, y, 1.2 + (i % 3) * 0.7, i % 2 ? '#ffffff' : '#a5d8ff');
    }
    g.restore();
    if (t > LOOK_SKIP) textAt(g, label('skip'), w / 2, h - 40, 14, 'rgba(40,60,90,0.7)', false);
  }
  function drawHalfRing(g: Ctx, at: { x: number; y: number }, t: number) {
    g.strokeStyle = 'rgba(255,255,255,0.7)';
    for (let i = 0; i < 3; i++) {
      const k = ((t + i * 700) % 2100) / 2100;
      g.globalAlpha = 1 - k;
      g.lineWidth = 1.2;
      g.beginPath();
      g.ellipse(at.x, at.y + 14, 10 + k * 60, 4 + k * 24, 0, 0, Math.PI * 2);
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  // ── 그리기: 대숲 ────────────────────────────────────

  function drawGrove(g: Ctx) {
    const w = grove!;
    const { me, t } = w;
    const half = { x: view.width / 2 / cam.z, y: view.height / 2 / cam.z };
    const keep = (v: number, h: number, all: number) =>
      h * 2 > all ? all / 2 : Math.min(all - h, Math.max(h, v));
    cam.x += (keep(me.x, half.x, GROVE.w) - cam.x) * 0.14;
    cam.y += (keep(me.y, half.y, GROVE.h + 30) - cam.y) * 0.14;
    const q = calm ? 0 : shake.k * Math.max(0, 1 - (now - shake.at) / 240);
    const moon = w.fallAt === null ? 0 : Math.min(1, Math.max(0, (t - w.fallAt - 900) / 900));
    g.save();
    g.scale(cam.z, cam.z);
    g.translate(half.x - cam.x + Math.sin(now * 0.9) * q, half.y - cam.y + Math.cos(now * 1.1) * q);
    const box = {
      x: cam.x - half.x - 20,
      y: cam.y - half.y - 20,
      w: half.x * 2 + 40,
      h: half.y * 2 + 40,
    };
    drawGroveFloor(g, box, moon);
    for (const b of w.bamboos) drawLying(g, b, t);
    drawSteps(g, steps, now);
    for (const h of w.halos) drawHalo(g, h.h, true);
    if (controls.cursor && !w.gazing())
      drawAim(g, me, me.dir, 13 + GROVE.light.reach, GROVE.light.arc);
    const list: { y: number; paint: () => void }[] = [];
    const hides = (b: { x: number; y: number }) => (p: { x: number; y: number }) =>
      Math.abs(p.x - b.x) < 24 && p.y < b.y && p.y > b.y - 125;
    for (const b of w.bamboos)
      list.push({
        y: b.y,
        paint: () =>
          drawStalk(
            g,
            b,
            t,
            now,
            hides(b)(me) || w.mobs.some((m) => m.deadAt === null && hides(b)(m)),
            calm,
          ),
      });
    for (const m of w.mobs) list.push({ y: m.y, paint: () => drawCoon(g, m, t, now) });
    list.push({ y: me.y, paint: () => drawMe(g) });
    list.sort((a, b) => a.y - b.y);
    for (const o of list) o.paint();
    for (const o of w.shots) {
      if (o.leak !== null) {
        // 새는 것은 형체 없는 흰 빛 한 줄
        g.save();
        g.strokeStyle = '#ffffff';
        g.shadowColor = '#a5d8ff';
        g.shadowBlur = 18;
        g.lineCap = 'round';
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(o.m.x - o.m.dx * 46, o.m.y - o.m.dy * 46);
        g.lineTo(o.m.x, o.m.y);
        g.stroke();
        g.restore();
      } else drawFlying(g, o.m, true, now, calm);
    }
    const flock = (now - birdsAt) / 2200;
    if (flock < 1)
      for (let i = 0; i < 16; i++)
        drawBird(
          g,
          cam.x - 200 + ((i * 47) % 260) + flock * 420,
          cam.y + 60 + ((i * 31) % 120) - flock * 460,
          now,
          i,
        );
    fx.over(g);
    g.restore();
    drawBigMoon(g, view.width, moon);
  }
  function drawMe(g: Ctx) {
    const { me, t, gazing } = grove!;
    const down = gazing();
    if (last()) drawTails(g, me.x, me.y, me.dir, now);
    drawHero(g, {
      me: { ...me, safeUntil: me.hurtAt + 900 },
      t,
      now,
      cfg,
      weapon,
      glow: last() || down || now < bladeAt || now - bladeAt < 100 ? SILVER : null,
      charging: me.chargeAt !== null,
      charge:
        last() && me.chargeAt !== null ? Math.min(1, (t - me.chargeAt) / GROVE.heavy.charge) : 0,
      hurt: t - me.hurtAt < 120,
    });
  }

  // ── 잇기 ────────────────────────────────────────────

  open(part);
  /** 싸우다 그만둬도 깎은 데까지는 남는다 */
  const leftNow = () => (part === 'shadow' && duel ? duel.state.foe.hp / duel.state.foe.maxHp : 1);
  const result = (): SelfResult => ({
    ms: Math.round(now),
    won: won || (part === 'shadow' && duel?.state.outcome === 'won'),
    left: met ? Math.min(best, leftNow()) : null,
    ...(grove && part === 'last' ? grove.score() : { kills: 0, cuts: 0, most: 0 }),
  });

  function update(dt: number, input: InputFrame, at: number) {
    now = at;
    fx.tick(now);
    if (over) return;
    controls.place(view.width, view.height);
    if (going && now - going.at >= FADE) {
      const { to } = going;
      going = null;
      if (to === 'end') {
        over = true;
        ctx.finish(result());
        return;
      }
      open(to);
    }
    if (part === 'shadow') {
      if (going) duel!.idle(now);
      else stepShadow(dt, input);
      return;
    }
    controls.read(
      input,
      { bomb: false, pet: false, aim: part !== 'look' && part !== 'mirror' },
      now,
    );
    if (going || now < stopUntil) {
      if (going) controls.take();
      return;
    }
    steps = steps.filter((s) => now - s.at < 1000);
    if (part === 'mirror') stepYard(dt);
    else if (part === 'look') {
      const tapped = (input.pad?.pressed.length ?? 0) + (input.pad?.keyPressed.length ?? 0) > 0;
      controls.take();
      if (now - partAt > LOOK_MS || (tapped && now - partAt > LOOK_SKIP)) go('last');
    } else stepGrove(dt);
  }
  function render(g: Ctx, v: StageView) {
    view = v;
    controls.place(v.width, v.height);
    if (part === 'mirror') drawYardPart(g);
    else if (part === 'shadow') drawShadowPart(g);
    else if (part === 'look') drawLook(g);
    else drawGrove(g);
    if (part === 'first' || part === 'last') {
      if (!grove!.quiet && grove!.fallAt === null)
        controls.draw(g, {
          attack: {
            on: true,
            title: label('attack'),
            ...(controls.attackHeld && { color: '#a8481f' }),
          },
          dash: { on: grove!.t >= grove!.me.dashAt, title: label('dash') },
          run: { on: controls.running, title: label('run') },
        });
    } else if (part === 'mirror' && yard.lookAt === null)
      controls.draw(
        g,
        yard.nearAt === null ? {} : { eat: { on: true, title: label('peer'), color: '#5b7fa6' } },
      );
    if (tip && now < tip.until) textAt(g, tip.text, v.width / 2, v.height * 0.4, 20, '#1b2a49');
    const out = going ? (now - going.at) / FADE : 0;
    const fresh = 1 - (now - partAt) / FADE;
    const dark = Math.max(out, partAt > 0 || part !== 'first' ? fresh : 0);
    if (dark > 0) {
      const white = part === 'shadow' || part === 'look' || (part === 'mirror' && going);
      g.fillStyle = white
        ? `rgba(238,246,255,${Math.min(1, dark)})`
        : `rgba(10,14,26,${Math.min(1, dark)})`;
      g.fillRect(0, 0, v.width, v.height);
    }
  }
  return {
    update,
    render,
    currentResult: result,
    inspect: () => ({
      part,
      going: going?.to ?? null,
      ...(part === 'shadow' && {
        duel: duel!.inspect!(),
        wake: duel!.state.evo?.wake?.phase ?? null,
        moons: duel!.state.evo?.moons.length,
        outcome: duel!.state.outcome,
      }),
      ...(part === 'mirror' && { me: { x: yard.x, y: yard.y }, near: yard.nearAt !== null }),
      ...(grove &&
        (part === 'first' || part === 'last') && {
          me: { x: grove.me.x, y: grove.me.y },
          t: grove.t,
          leaked: grove.leakAt !== null,
          fell: grove.fallAt !== null,
          score: grove.score(),
          mobs: grove.mobs
            .filter((m) => m.deadAt === null && grove!.t >= m.born)
            .map((m) => ({ x: m.x, y: m.y })),
        }),
    }),
  };
}
export const selfMinigame = defineMinigame<SelfPlan, SelfResult>('self', createSelfScene, {
  pad: true,
});
