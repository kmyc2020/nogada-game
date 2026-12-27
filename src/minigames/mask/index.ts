/**
 * 도적 옷 첫 판(M9-109, docs/design/jobs/mask.md): 도적 옷을 입고 소굴에 걸어 들어가 절을 받고, 솥뚜껑을 들고 쫓겨 나온다.
 * 저장도 보상도 없다. 규칙은 greet·sneak·run·play, 여기서는 잇고 소리·멈칫·카메라를 맡는다.
 */
import { createRng } from '../../core/rng';
import type { FieldDef } from '../../data/schema';
import { isCalm } from '../../gfx/comfort';
import type { Ctx } from '../../gfx/figure';
import { drawBubble, drawGround, drawProp } from '../../world/art';
import type { Point } from '../../world/walk';
import { Controls } from '../duel/controls';
import { disc, emojiAt, textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, PadFrame, Scene, SceneContext, StageView } from '../engine/types';
import { drawFire } from '../field/draw';
import { createFx } from '../horde/fx';
import {
  bent,
  drawBarrel,
  drawBed,
  drawBolt,
  drawBottle,
  drawBow,
  drawBro,
  drawBumper,
  drawChaser,
  drawChiefUp,
  drawClothesline,
  drawDalle,
  drawDust,
  drawEvening,
  drawGateDoor,
  drawJob,
  drawLid,
  drawLight,
  drawMe,
  drawNeck,
  drawPuppyHere,
  drawRings,
  drawSleeper,
  drawSpears,
  gangLook,
  type MePose,
} from './art';
import { shown, type Bump, type GreetEvent } from './greet';
import {
  BROS,
  CHIEF,
  denOf,
  denWalk,
  FIRE,
  gap,
  GATE,
  GUARDS,
  HALL,
  HOME,
  IDLERS,
  LAND,
  NECK,
  SEAT,
} from './land';
import {
  AIR_MS,
  hushed,
  openMask,
  restart,
  ROLL,
  stepMask,
  stuckId,
  useOf,
  WEAR_MS,
  type Bower,
  type MaskEvent,
  type MaskInput,
  type Who,
} from './play';
import { BARREL, clings, RUN, type RunEvent } from './run';

export interface MaskPlan {
  /** 본편에서는 이미 옷을 걸쳤고 들키면 이 날의 잠입은 끝난다. */
  dressed?: boolean;
  seed: string;
  field: FieldDef;
  from: 'start' | 'room' | 'run';
}
export interface MaskResult {
  ms: number;
  bows: number;
  throws: number;
  lid: boolean;
}
const TIP_MS = 2500;
const SAY_MS = 1700;
const INK = '#3b2a1e';
const SEASON = 'season.autumn';
const CARD = { w: 88, h: 64, gap: 8, up: 48 } as const;
const HUM = { w: 116, h: 52, up: 116 } as const;
/** 화면 왼쪽부터: 어깨 ←, 엉덩이 ↓, 팔꿈치 → */
const CARDS: readonly { id: Bump; key: 'left' | 'down' | 'right'; mark: string }[] = [
  { id: 'shoulder', key: 'left', mark: '←' },
  { id: 'hip', key: 'down', mark: '↓' },
  { id: 'elbow', key: 'right', mark: '→' },
];
const SHOUTS = ['gang.1', 'gang.2', 'gang.3', 'gang.4'] as const;

export function createMaskScene(plan: MaskPlan, ctx: SceneContext<MaskResult>): Scene<MaskResult> {
  const calm = isCalm();
  const rng = createRng(plan.seed, 1);
  const label = (key: string) => ctx.labels[key] ?? key;
  const den = denOf(plan.field);
  const walk = denWalk(den);
  const controls = new Controls();
  Object.assign(controls, { roaming: true, strides: true, strip: false });
  const fx = createFx();
  const s = openMask(plan.from);
  if (plan.dressed) s.worn = true;
  let view: StageView = { width: 360, height: 640 };
  let now = 0;
  let done = false;
  let stopUntil = 0;
  let shake = { at: -1e9, k: 0 };
  let tip: { text: string; until: number } | null = null;
  const told = new Set<string>();
  let says: { who: Who; text: string; until: number }[] = [];
  /** 인사에서 부딪힌 때 */
  let bumped: { id: Bump; who: number; at: number } | null = null;
  let snoredAt = -1e9;
  let shoutAt = 0;
  let shoutN = 0;
  let sneezeAt = -1e9;
  let gulpAt = -1e9;
  let tossAt = -1e9;
  let caught = false;
  let neckAt = 0;
  let boltFly = -1e9;
  let doorAt = -1e9;
  const cam = { x: s.me.x, y: s.me.y, z: 0, dx: 0, dy: 0 };
  let ground: { canvas: HTMLCanvasElement; k: number } | null = null;

  const stop = (ms: number) => (stopUntil = Math.max(stopUntil, now + ms));
  const jolt = (k: number) => (shake = { at: now, k });
  const hint = (key: string) => {
    if (told.has(key)) return;
    told.add(key);
    tip = { text: label(`tip.${key}`), until: now + TIP_MS };
    ctx.teach?.(key, key === 'lid' ? controls.spot('attack') : undefined);
  };
  const result = (): MaskResult => ({
    ms: Math.round(now),
    bows: s.bows,
    throws: s.throws,
    lid: plan.dressed ? done && s.mode === 'meet' : s.lid,
  });
  if (plan.from === 'start') hint(plan.dressed ? 'den' : 'wear');
  if (plan.from === 'run') restart(s, rng);

  // ── 한 걸음 ──────────────────────────────────────────

  const cardAt = (i: number) => ({
    x: view.width / 2 + (i - 1) * (CARD.w + CARD.gap),
    y: view.height - CARD.up,
  });
  const inBox = (p: Point, x: number, y: number, w: number, h: number) =>
    Math.abs(p.x - x) <= w / 2 + 4 && Math.abs(p.y - y) <= h / 2 + 4;
  /** 어깨 인사 동안의 입력: 그림 단추 셋과 에헴 */
  function greetInput(pad: PadFrame | undefined): Partial<MaskInput> {
    const out: Partial<MaskInput> = {};
    for (const p of pad?.pressed ?? []) {
      for (const [i, c] of CARDS.entries()) {
        const at = cardAt(i);
        if (inBox(p, at.x, at.y, CARD.w, CARD.h)) out.bump = c.id;
      }
      if (inBox(p, view.width / 2, view.height - HUM.up, HUM.w, HUM.h)) out.use = true;
    }
    for (const k of pad?.keyPressed ?? []) {
      const c = CARDS.find((o) => o.key === k);
      if (c) out.bump = c.id;
      if (k === 'item' || k === 'attack') out.use = true;
    }
    return out;
  }
  function read(input: InputFrame): MaskInput {
    const run = s.mode === 'run';
    controls.only = run ? ['attack', 'dash', 'run'] : ['eat', 'dash', 'run'];
    controls.read(input, { bomb: false, pet: false, aim: run }, now);
    const c = controls.take();
    const { pad } = input;
    return {
      x: c.moveX,
      y: c.moveY,
      run: controls.running,
      roll: c.dash,
      use: c.eat,
      hold: controls.useHeld,
      lid: c.attackPressed || (run && c.attackHeld && !!s.run && s.run.t >= s.run.lidReady),
      bump: null,
      skip: (pad?.pressed.length ?? 0) > 0 || (pad?.keyPressed.length ?? 0) > 0,
      ...(s.mode === 'greet' && { use: false, ...greetInput(pad) }),
    };
  }

  /** 멈칫하는 동안 누른 것을 잃지 않는다 */
  let kept: Partial<MaskInput> = {};
  function update(dt: number, input: InputFrame, at: number) {
    if (done) return;
    now = at;
    fx.tick(now);
    const next = read(input);
    if (now < stopUntil) {
      kept = {
        ...kept,
        ...(next.lid && { lid: true }),
        ...(next.roll && { roll: true }),
        ...(next.use && { use: true }),
        ...(next.bump && { bump: next.bump }),
      };
      return;
    }
    stepMask(s, walk, { ...next, ...kept }, rng, dt);
    kept = {};
    for (const e of s.events) react(e);
    s.events = [];
    if (s.mode === 'greet') ctx.teach?.('greet', { ...cardAt(1), r: 60 });
    if (s.snore && s.mode === 'walk') ctx.teach?.('room');
    if (s.snore?.phase === 'loud' && s.t - snoredAt > 880) {
      snoredAt = s.t;
      fx.ring('magic', -14);
    }
    if (s.mode === 'run') chatter();
    if (s.mode === 'walk' && s.lid && !s.run && s.me.y < 1200) hint('back');
    says = says.filter((o) => now < o.until);
  }
  /** 뒤에서 한마디씩 */
  function chatter() {
    const r = s.run!;
    if (r.t < 1300 || r.t < shoutAt) return;
    const near = r.gang
      .filter((c) => c.mode === 'run' && !c.chief && gap(c, s.me) < 230)
      .sort((a, b) => gap(a, s.me) - gap(b, s.me));
    const c = near[Math.min(1, near.length - 1)];
    if (!c) return;
    shoutAt = r.t + 1500;
    speak(`gang${c.id}`, SHOUTS[shoutN++ % SHOUTS.length]!, 1350);
  }
  function speak(who: Who, key: string, ms = SAY_MS) {
    says = says.filter((o) => o.who !== who);
    says.push({ who, text: label(key), until: now + ms });
    if (says.length > 3) says.shift();
  }

  // ── 일어난 일 ─────────────────────────────────────────

  const dusty = (p: Point, r = 14) => fx.burst({ x: p.x, y: p.y + 12 }, '#e8d6b0', 5, 60, r / 4);
  function react(e: MaskEvent) {
    const { me } = s;
    switch (e.type) {
      case 'bow': {
        const b = s.bowers[e.id]!;
        fx.ring('tap', e.n - 1);
        dusty(b, 10);
        if (e.deep) fx.ring('thud', 9);
        if (b.kind === 'row' || b.kind === 'idle') {
          const key = e.id === 4 || e.id === 10 ? 'boss.shy' : 'boss';
          speak(b.kind === 'row' ? `row${e.id}` : `idle${e.id - 9}`, key, 620);
        }
        if (s.bows === 1) hint('hum');
        return;
      }
      case 'say':
        return speak(e.who, e.key, e.ms);
      case 'shove':
        stop(40);
        jolt(5);
        fx.ring('block');
        fx.wave({ x: GATE.x, y: 1060 }, 34, '#ffffff', 5);
        return;
      case 'pup':
        fx.ring('good', 4);
        return hint('fetch');
      case 'wear':
        return fx.ring('swing', 5);
      case 'worn':
        stop(60);
        fx.ring('great');
        fx.burst(me, '#ffe066', 9, 150, 6, true);
        return;
      case 'open':
        doorAt = s.t;
        jolt(4);
        fx.ring('heavy', -3);
        fx.ring('good');
        return;
      case 'hum':
        fx.ring('bubble', -12);
        fx.word(me, label('ahem'), 22, '#fff6e0', 40);
        return;
      case 'stuck':
        fx.ring('crack');
        return speak(`row${stuckId(s)}`, 'back', 2300);
      case 'roll':
        fx.ring('dash');
        return;
      case 'sip':
        gulpAt = s.t;
        fx.ring('eat');
        return;
      case 'drunk':
        fx.ring('great', 3);
        fx.word(HALL, label('pass'), 30, '#ffd43b', 72);
        return;
      case 'greet':
        return greet(e.e);
      case 'snore':
        switch (e.e.type) {
          case 'catch':
            fx.ring('nibble', -8);
            return hint('stop');
          case 'brow':
            stop(60);
            fx.ring('tap', -8);
            fx.word({ x: CHIEF.x - 30, y: CHIEF.y }, label('brow'), 22, '#ff8787', 20);
            return;
          default:
            return;
        }
      case 'bottle':
        fx.ring('knock', 9);
        fx.ring('bubble', 9);
        fx.word(e, label('clink'), 16, '#fff6e0', 10);
        return;
      case 'hush':
        // 1초 동안 아무 소리도 없다
        says = [];
        return;
      case 'sneeze':
        sneezeAt = s.t;
        stop(80);
        jolt(6);
        fx.ring('blast', 7);
        fx.word(s.pup, label('achoo'), 30, '#ffffff', 26);
        fx.cloud(s.pup, 20);
        return;
      case 'start':
        jolt(9);
        fx.ring('roar');
        shoutAt = 0;
        shoutN = 0;
        boltFly = -1e9;
        return hint('lid');
      case 'again':
        cam.z = 0;
        return;
      case 'throw':
        says = [];
        fx.ring('throw');
        fx.cloud(me, 26);
        return;
      case 'land':
        if (plan.dressed) {
          done = true;
          ctx.finish(result());
          return;
        }
        jolt(8);
        fx.ring('thud');
        dusty(LAND, 24);
        fx.burst(LAND, '#ffd43b', 6, 140, 6, true);
        return;
      case 'toss':
        tossAt = s.t;
        fx.ring('throw', 3);
        return;
      case 'catch':
        caught = true;
        stop(50);
        fx.ring('bell', -7);
        fx.ring('grab');
        return;
      case 'end':
        done = true;
        fx.ring('won');
        ctx.finish(result());
        return;
      case 'run':
        return chase(e.e);
    }
  }
  function greet(e: GreetEvent) {
    switch (e.type) {
      case 'show':
        fx.ring('tap', e.n * 4);
        return;
      case 'bump': {
        bumped = { id: e.bump, who: e.who, at: s.t };
        const hip = e.bump === 'hip';
        stop(hip ? 90 : 40);
        jolt(hip ? 9 : 3);
        if (hip) fx.ring('thud');
        else fx.ring('knock', e.bump === 'elbow' ? 3 : 0);
        const at = { x: HALL.x + (e.bump === 'shoulder' ? -14 : 14), y: HALL.y };
        fx.burst(at, '#ffd43b', hip ? 12 : 7, hip ? 220 : 140, hip ? 8 : 6, true);
        fx.word(at, label(hip ? 'bang' : 'bump'), hip ? 34 : 24, '#ffd43b', 34);
        return;
      }
      case 'huh':
        says = [];
        speak((['kku', 'sal', 'deop'] as const)[s.greet!.who], 'huh', 1900);
        return;
      case 'next':
        fx.ring('good', e.who * 3);
        return;
      case 'busted':
        fx.ring('no');
        jolt(5);
        return;
      default:
    }
  }
  function chase(e: RunEvent) {
    const { me } = s;
    switch (e.type) {
      case 'lid':
        stop(50);
        jolt(7);
        fx.ring('bell', -7);
        fx.ring('heavy');
        fx.word(me, label('dong'), 30 + Math.min(8, e.n), '#ffd43b', 46);
        return;
      case 'cling':
        fx.ring('grab', clings(s.run!) - 1);
        jolt(2);
        return;
      case 'roll':
        fx.ring('dash');
        return;
      case 'under':
        neckAt = s.t;
        fx.ring('good', 5);
        fx.word(NECK, label('under'), 24, '#fff6e0', 30);
        return;
      case 'neck':
        neckAt = s.t;
        fx.ring('good', 3);
        return;
      case 'chief':
        jolt(6);
        fx.ring('roar', -3);
        return speak('chief', 'chief.pants', 1500);
      case 'astray':
        speak('sal', 'astray.1', 1500);
        return speak('deop', 'astray.2', 1900);
      case 'barrel':
        fx.ring('throw', -5);
        return;
      case 'crash':
        fx.ring('thud', 4);
        fx.burst(e, '#ffd43b', 4, 130, 6, true);
        return;
      case 'break':
        fx.ring('crack');
        fx.burst(e, '#a87840', 9, 170, 5);
        fx.splash(e, 0.7);
        return;
      case 'dizzy':
        stop(40);
        jolt(6);
        fx.ring('hurt');
        return;
      case 'bolt':
        if (e.open) {
          boltFly = s.t;
          doorAt = s.t;
          jolt(9);
          fx.ring('blast', 3);
          fx.word(GATE, label('clang'), 34, '#ffd43b', 104);
          speak('kku', 'kku.free', 1500);
        } else {
          fx.ring('crack');
          speak('kku', 'kku.once', 1500);
        }
        return;
      case 'fell':
        stop(90);
        jolt(9);
        fx.ring('lost');
        fx.cloud(me, 34);
        return;
      case 'out':
        fx.ring('great', 5);
        says = [];
    }
  }

  // ── 그리기 ──────────────────────────────────────────

  const base = () => Math.max(view.width > 600 ? 1.3 : 1.15, view.width / den.width);
  function frame() {
    const close = s.mode === 'intro' || s.mode === 'greet' || s.mode === 'drink';
    const run = s.mode === 'run';
    const room = s.snore !== null || s.mode === 'wake';
    const z = base() * (close ? 1.45 : run ? 0.92 : room ? 1.12 : 1);
    // 처음과 다시 시작할 때는 바로 그 자리를 본다
    const k = calm || cam.z === 0 ? 1 : 0.12;
    cam.z += (z - cam.z) * k;
    // 달아날 때는 뒤가 보이게 60px 물러선다
    const back = run ? 60 : 0;
    cam.dx += (-Math.cos(s.me.dir) * back - cam.dx) * (k * 0.4);
    cam.dy += (-Math.sin(s.me.dir) * back - cam.dy) * (k * 0.4);
    const lift = close ? 34 : room ? -36 : 0;
    const aim = close ? { x: HALL.x, y: HALL.y - 24 } : s.me;
    const halfW = view.width / 2 / cam.z;
    const halfH = view.height / 2 / cam.z;
    const clamp = (v: number, a: number, b: number) =>
      a > b ? (a + b) / 2 : Math.min(b, Math.max(a, v));
    const x = clamp(aim.x + cam.dx, halfW, den.width - halfW);
    const y = clamp(aim.y + cam.dy + lift, halfH, den.height - halfH);
    const q = run && k < 1 ? 0.3 : k;
    cam.x += (x - cam.x) * q;
    cam.y += (y - cam.y) * q;
  }
  function bake(k: number) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(den.width * k);
    canvas.height = Math.ceil(den.height * k);
    const c = canvas.getContext('2d')!;
    c.scale(k, k);
    drawGround(c, den, SEASON, { x: 0, y: 0, w: den.width, h: den.height });
    return { canvas, k };
  }

  function render(g: Ctx, next: StageView) {
    view = next;
    controls.place(view.width, view.height);
    frame();
    const k = Math.min(2, g.getTransform().a * base());
    if (ground?.k !== k) ground = bake(k);
    const box = {
      x: cam.x - view.width / 2 / cam.z,
      y: cam.y - view.height / 2 / cam.z,
      w: view.width / cam.z,
      h: view.height / cam.z,
    };
    const q = calm ? 0 : shake.k * Math.max(0, 1 - (now - shake.at) / 240);
    g.save();
    g.scale(cam.z, cam.z);
    g.translate(-box.x + Math.sin(now * 0.9) * q, -box.y + Math.cos(now * 1.1) * q);
    g.drawImage(ground.canvas, 0, 0, den.width, den.height);
    things(g, box);
    if (s.run) drawRings(g, s.me.x, s.me.y, s.run.t - s.run.lidAt);
    drawEvening(g, box);
    for (const p of den.props)
      if (p.kind === 'lamp' && seen(box, p, 110)) drawLight(g, p.x, p.y - 41, 92, now);
    if (seen(box, FIRE, 150)) drawLight(g, FIRE.x, FIRE.y - 8, 130, now);
    fx.over(g);
    for (const o of says) {
      const at = spot(o.who);
      if (!at || !seen(box, at, 60)) continue;
      drawBubble(
        g,
        o.text,
        Math.min(box.x + box.w - 16, Math.max(box.x + 16, at.x)),
        Math.max(box.y + 58, at.y),
        box,
      );
    }
    g.restore();
    overlay(g, box);
  }
  const seen = (b: { x: number; y: number; w: number; h: number }, p: Point, pad: number) =>
    p.x > b.x - pad && p.x < b.x + b.w + pad && p.y > b.y - pad && p.y < b.y + b.h + pad;
  /** 말하는 이의 머리 위 */
  function spot(who: Who): Point | null {
    const up = (p: Point | undefined, h = 27) => (p ? { x: p.x, y: p.y - h } : null);
    if (who === 'guard0' || who === 'guard1') return up(GUARDS[who === 'guard0' ? 0 : 1]);
    if (who === 'kku' || who === 'sal' || who === 'deop') {
      const i = who === 'kku' ? 0 : who === 'sal' ? 1 : 2;
      return up(broAt(i), i === 2 ? 38 : 30);
    }
    if (who === 'chief') {
      const c = s.run?.gang.at(-1);
      return c && c.mode !== 'wait' ? up(c, 52) : up(CHIEF, 56);
    }
    if (who === 'dalle') return up({ x: HOME.x + 26, y: HOME.y }, 44);
    if (who === 'neck') return { x: NECK.x, y: 545 };
    if (who === 'pup') return up(s.pup, 20);
    if (who.startsWith('row')) return up(s.bowers[Number(who.slice(3))], 24);
    if (who.startsWith('idle')) return up(s.bowers[9 + Number(who.slice(4))], 24);
    return up(s.run?.gang[Number(who.slice(4))]);
  }
  /** 삼 형제가 지금 있는 데 */
  function broAt(i: number): Point {
    if (s.mode === 'run' || s.mode === 'meet') {
      if (i === 0)
        return s.run?.bolt.open || s.mode === 'meet'
          ? { x: GATE.x + 40, y: GATE.y + 44 }
          : { x: GATE.x + 34, y: GATE.y + 14 };
      const late = (s.run?.forks ?? 2) >= 1 && s.me.y > 850;
      return late ? { x: 330 + i * 34, y: 1104 } : { x: 216 + i * 34, y: 626 };
    }
    const home = BROS[i]!;
    const g = s.greet;
    if (!g || g.who !== i || s.mode !== 'greet') return home;
    // 차례가 된 형제가 내 옆으로 나선다. 부딪칠 때는 그쪽에서 온다
    const stand = { x: HALL.x, y: HALL.y - 42 };
    if (!bumped || bumped.who !== i || g.phase !== 'bump') return stand;
    const k = Math.sin(Math.min(1, (s.t - bumped.at) / 420) * Math.PI);
    const side = bumped.id === 'shoulder' ? -1 : 1;
    return {
      x: HALL.x + side * (26 + 10 * (1 - k)),
      y: HALL.y - 42 * Math.max(0, 1 - k * 1.6) - 2,
    };
  }

  function mePose(): MePose {
    const age = s.t - s.since;
    const { me } = s;
    const g = s.greet;
    const air = s.mode === 'air' ? Math.min(1, age / AIR_MS) : 0;
    const waits = g && g.phase === 'bump' && bumped;
    const up = Math.sin(me.dir) < -0.75 && s.mode !== 'intro' && s.mode !== 'drink';
    return {
      worn: s.worn,
      spin: s.mode === 'wear' ? age / WEAR_MS : 0,
      moving: me.moving,
      running: me.running,
      toe: hushed(s),
      face: me.face,
      up: up || s.mode === 'greet',
      lid: s.lid && !caught && s.t - tossAt > 1e4,
      rang: s.run ? s.run.t - s.run.lidAt : 1e9,
      rolled: s.roll ? Math.max(0.01, 1 - (s.roll.until - (s.run ? s.run.t : s.t)) / ROLL.ms) : 0,
      hum: s.t - s.humAt,
      lift: air
        ? Math.sin(air * Math.PI) * 210 + 30 * (1 - air)
        : s.mode === 'caught'
          ? held(age)
          : seated()
            ? 9
            : 0,
      turned: air ? air * Math.PI * 4 : 0,
      sit: s.mode === 'sit' || seated(),
      bump: waits ? { id: bumped!.id, k: 1 } : null,
    };
  }
  /** 들려 올라간 높이: 두 번 헹가래 치고 던진다 */
  const held = (age: number) =>
    Math.min(1, age / 220) * 30 + (age > 220 ? Math.abs(Math.sin((age - 220) / 100)) * 12 : 0);
  /** 마지막 엉덩이에 밀려 궤짝에 앉아 있나 */
  const seated = () =>
    bumped?.id === 'hip' && s.greet?.phase === 'rest' && s.greet.who === 2 && s.mode === 'greet';
  /** 부딪혀 밀려난 만큼. 엉덩이는 60px, 나머지는 20px */
  function pushed(): number {
    if (seated()) return SEAT.x - HALL.x;
    if (bumped && s.mode === 'drink')
      return (SEAT.x - HALL.x) * Math.max(0, 1 - (s.t - s.since) / 300);
    if (!bumped || s.mode !== 'greet') return 0;
    const k = (s.t - bumped.at) / 420;
    if (k > 1) return 0;
    // 마지막 것은 밀려난 채 주저앉는다
    if (bumped.id === 'hip' && s.greet?.done === 3) return -62 * Math.min(1, k * 2.2);
    const far = bumped.id === 'hip' ? -60 : bumped.id === 'shoulder' ? 20 : -20;
    return far * Math.sin(Math.min(1, k * 1.05) * Math.PI);
  }

  function things(g: Ctx, box: { x: number; y: number; w: number; h: number }) {
    const { me, run } = s;
    const age = s.t - s.since;
    const list: { y: number; draw: () => void }[] = [];
    const add = (y: number, draw: () => void) => list.push({ y, draw });
    for (const p of den.props)
      if (seen(box, p, 60)) add(p.y, () => drawProp(g, p, SEASON, now, 1.2));
    add(1301, () => drawClothesline(g, s.worn || s.shoves >= 3 ? null : s.clothes, now));
    add(FIRE.y + 6, () => drawFire(g, FIRE.x, FIRE.y, now, true));
    if (seen(box, GATE, 160)) gate(g, add);
    // 절하는 이들
    for (const b of s.bowers) {
      if (b.kind === 'bro' || !seen(box, b, 40)) continue;
      add(b.y, () => bower(g, b));
    }
    // 길목
    if (seen(box, NECK, 140)) {
      const state = !s.greeted ? 'two' : s.mode === 'run' ? run!.neck.state : 'aside';
      add(state === 'two' || state === 'aside' ? 572 : NECK.y, () =>
        drawNeck(g, state, s.t - neckAt, now),
      );
    }
    // 삼 형제
    for (const i of [2, 1, 0] as const) {
      if (i === 0 && s.mode === 'run' && !run!.bolt.open) continue;
      const at = broAt(i);
      if (seen(box, at, 60)) add(at.y, () => bro(g, i, at));
    }
    // 두목의 방
    if (seen(box, CHIEF, 90)) chief(g, add);
    for (const b of s.bottles) if (seen(box, b, 30)) add(b.y - 8, () => drawBottle(g, b, s.t));
    if (run) {
      if (s.mode === 'run') drawDust(g, run.gang, now);
      for (const c of run.gang)
        if (seen(box, c, 60))
          add(c.mode === 'cling' ? me.y + 2 : c.y, () =>
            drawChaser(g, c, now, me, s.mode === 'meet'),
          );
      for (const b of run.barrels) add(b.at > run.t ? 0 : b.y, () => drawBarrel(g, b, run.t, now));
    }
    if (seen(box, HOME, 90))
      add(HOME.y, () => drawDalle(g, HOME.x + 26, HOME.y, caught, s.mode === 'meet', now));
    // 나와 강아지
    const pose = mePose();
    const air = s.mode === 'air';
    const x = me.x + pushed();
    add(FIRE.y + 9, () => drawProp(g, { kind: 'crate', ...SEAT }, SEASON, now, 0));
    add(air ? 5000 : s.mode === 'caught' ? me.y + 40 : me.y + 1, () =>
      drawMe(g, { x, y: me.y }, pose, now),
    );
    if (s.mode === 'drink' && s.t - gulpAt < 700)
      add(5001, () => emojiAt(g, '🍵', me.x + 9, me.y - 12, 17));
    const flip = s.t - sneezeAt;
    const late = air ? Math.max(0, Math.min(1, (age - 190) / (AIR_MS - 190))) : 0;
    const pup = air
      ? {
          x: s.from.x + (LAND.x + 30 - s.from.x) * late,
          y: s.from.y + (LAND.y - s.from.y) * late,
          face: s.pup.face,
          moving: true,
        }
      : s.pup;
    add(air ? 5002 : pup.y, () =>
      drawPuppyHere(
        g,
        pup,
        {
          worn: s.worn,
          carry: !s.worn && s.said.has('carry'),
          lift: air
            ? Math.sin(late * Math.PI) * 160
            : flip < 420
              ? Math.sin((flip / 420) * Math.PI) * 26
              : 0,
          turned: air ? -late * Math.PI * 4 : flip < 420 ? (-flip / 420) * Math.PI * 2 : 0,
          sniff: s.mode === 'wake' && age > 480 && age < 1000,
        },
        now,
      ),
    );
    if (s.t - tossAt < 560) {
      const k = (s.t - tossAt) / 560;
      add(5003, () =>
        drawLid(
          g,
          me.x + (HOME.x + 12 - me.x) * k,
          me.y - 20 - Math.sin(k * Math.PI) * 60,
          17,
          k * 9,
        ),
      );
    }
    list.sort((a, b) => a.y - b.y);
    for (const o of list) o.draw();
  }
  function gate(g: Ctx, add: (y: number, draw: () => void) => void) {
    const run = s.mode === 'run' ? s.run! : null;
    const shut = run && !run.bolt.open;
    const k = shut ? 0 : s.gateOpen === null ? 0 : Math.min(1, (s.t - doorAt) / 420);
    add(GATE.y + 11, () => drawGateDoor(g, k));
    if (run) {
      const fly = run.bolt.open ? (s.t - boltFly) / 700 : 0;
      if (fly < 1)
        add(shut ? GATE.y + 12 : 4000, () =>
          drawBolt(g, run.bolt.rings, run.t - run.bolt.at, fly, now),
        );
    }
    const [a, b] = GUARDS;
    const since = s.mode === 'shove' ? s.t - s.since : 1e9;
    // 옷이 없으면 다가설 때 막고, 옷을 입고 다가서면 창을 세운다
    const near = !s.worn && gap(s.me, GATE) < 200;
    const cross = s.gateOpen !== null ? 0 : near || since < 480 ? 1 : 0.55;
    add(a.y + 4, () => drawSpears(g, a, b, cross));
  }
  function bower(g: Ctx, b: Bower) {
    const k = bent(b, s.t, b.id === stuckId(s));
    const side = b.kind === 'guard' ? (b.x < GATE.x ? 1 : -1) : b.x < s.me.x ? 1 : -1;
    if (b.kind === 'idle') {
      const job = IDLERS[b.id - 9]!.job;
      const busy = s.t - b.at > 2200;
      // 하던 짓에 빠져 있다가 벌떡 일어선다
      const hop = s.t - b.at < 160 ? Math.sin(((s.t - b.at) / 160) * Math.PI) * 9 : 0;
      drawBow(g, b.x, b.y - hop + (busy ? 3 : 0), {
        look: gangLook(b.id),
        k,
        deep: b.deep,
        side: busy ? (job === 'arm' ? 0 : 1) : side,
        ...(busy && { sy: 0.88 }),
      });
      drawJob(g, b.x, b.y, job, now, busy);
      return;
    }
    drawBow(g, b.x, b.y, { look: gangLook(b.id), k, deep: b.deep, side });
    if (b.id === stuckId(s) && now % 700 < 450) textAt(g, '!', b.x, b.y - 22, 17, '#d43d3d');
  }
  function bro(g: Ctx, i: 0 | 1 | 2, at: Point) {
    const greet = s.mode === 'greet' ? s.greet : null;
    const b = s.bowers[s.bowers.length - 3 + i]!;
    const mine = greet?.who === i;
    const show = mine && greet ? shown(greet, s.t) : null;
    // 보여 준 뒤에는 마지막 자세가 아니라 다음에 할 자세로 기다려 준다
    const waits = mine && greet?.phase === 'wait' ? greet.show[greet.done]! : null;
    const hit = mine && greet?.phase === 'bump' && bumped ? bumped.id : null;
    const id = hit ?? show ?? waits;
    const run = s.mode === 'run';
    drawBro(
      g,
      i,
      at.x,
      at.y,
      {
        bump: id && { id, k: show ? Math.min(1, showK(greet!.at)) : 1 },
        bow: bent(b, s.t, false),
        side: run ? (i === 0 ? 0 : -1) : at.x < s.me.x - 6 ? 1 : at.x > s.me.x + 6 ? -1 : 0,
        step: run && i > 0 ? Math.sin(now / 90) * 0.5 : 0,
        asks: mine || run || s.mode === 'intro',
      },
      now,
    );
    if (run && i > 0) {
      // 엉뚱한 쪽을 가리킨다
      g.strokeStyle = '#f7d9b9';
      g.lineWidth = 5;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(at.x - 10, at.y - 4);
      g.lineTo(at.x - 27, at.y - 8 + Math.sin(now / 80) * 3);
      g.stroke();
    }
    if (greet?.phase === 'huh') textAt(g, '?', at.x + 16, at.y - 30, 24, '#f08c1a');
  }
  const showK = (at: number) => {
    const t = (s.t - at) % 850;
    return Math.min(1, t / 130);
  };
  function chief(g: Ctx, add: (y: number, draw: () => void) => void) {
    const age = s.t - s.since;
    const up = s.run?.gang.at(-1);
    if (up && up.mode !== 'wait') return add(100, () => drawBed(g));
    const wakes =
      s.mode === 'run' ||
      (s.lid && s.mode !== 'wake') ||
      (s.mode === 'wake' && age > 1450) ||
      (s.mode === 'caught' && !s.lid && s.me.y < 440);
    if (wakes) {
      add(CHIEF.y + 14, () =>
        drawChiefUp(
          g,
          CHIEF.x,
          CHIEF.y - (s.mode === 'wake' ? 0 : 4),
          {
            side: s.me.x < CHIEF.x ? -0.6 : 0.6,
            step: s.mode === 'run' ? Math.sin(now / 60) : 0,
            ears: false,
            pants: true,
            bed: true,
          },
          now,
        ),
      );
      return;
    }
    const sn = s.snore;
    add(CHIEF.y + 6, () =>
      drawSleeper(
        g,
        {
          phase: s.mode === 'wake' ? 'quiet' : (sn?.phase ?? 'loud'),
          age: sn ? s.t - sn.at : s.mode === 'wake' ? 0 : now,
          brows: sn?.brows ?? 0,
          lid: !s.lid,
          hold: sn ? Math.min(1, sn.hold / 800) : 0,
        },
        now,
      ),
    );
  }

  // ── 화면 위 ─────────────────────────────────────────

  function overlay(g: Ctx, box: { x: number; y: number; w: number; h: number }) {
    if (s.mode === 'greet') cards(g);
    else if (s.mode === 'walk' || s.mode === 'run' || s.mode === 'wake') buttons(g);
    if (s.mode === 'walk' || s.mode === 'run') arrow(g, box);
    if (s.snore && useOf(s) === 'grab') {
      // 쥔 만큼 차오르는 고리
      const k = Math.min(1, s.snore.hold / 800);
      const at = { x: (CHIEF.x + 6 - box.x) * cam.z, y: (CHIEF.y - 12 - box.y) * cam.z };
      g.lineWidth = 7;
      g.strokeStyle = 'rgba(59,42,30,0.35)';
      g.beginPath();
      g.arc(at.x, at.y, 42, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = '#ffd43b';
      g.beginPath();
      g.arc(at.x, at.y, 42, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
      g.stroke();
    }
    hush(g);
    if (tip && now < tip.until) textAt(g, tip.text, view.width / 2, tipY(), 20, INK);
  }
  /** 안내 글의 높이. 낮은 가로 화면에서는 장면과 안 겹치게 맨 위로 */
  const tipY = () => (view.height < 520 ? 34 : 78);
  /** 코골이가 끊기면 둘레가 어두워진다. 소리를 끄고 두목을 안 봐도 안다 */
  function hush(g: Ctx) {
    const sn = s.snore;
    if (!sn || sn.phase === 'loud') return;
    const k = sn.phase === 'catch' ? Math.min(1, (s.t - sn.at) / 260) : 1;
    const [w, h] = [view.width, view.height];
    const v = g.createRadialGradient(w / 2, h / 2, h * 0.22, w / 2, h / 2, h * 0.68);
    v.addColorStop(0, 'rgba(24,14,44,0)');
    v.addColorStop(1, `rgba(24,14,44,${(0.62 * k).toFixed(2)})`);
    g.fillStyle = v;
    g.fillRect(0, 0, w, h);
    if (sn.phase === 'quiet' && !(tip && now < tip.until))
      textAt(g, label('hush'), w / 2, tipY(), 26, '#d43d3d');
  }
  function buttons(g: Ctx) {
    const run = s.run;
    const t = run ? run.t : s.t;
    const wait = Math.max(0, Math.min(1, ((run ? run.rollReady : s.rollReady) - t) / ROLL.rest));
    const use = useOf(s);
    const lid = run ? Math.max(0, Math.min(1, (run.lidReady - run.t) / RUN.lid.rest)) : 0;
    const urge = run && lid === 0 && (clings(run) > 0 || gap(s.me, GATE) < 125);
    controls.draw(g, {
      ...(run && {
        attack: {
          on: lid === 0,
          title: '🔔',
          sub: label('dong'),
          color: '#c98a1a',
          left: lid,
          beat: urge && !calm ? 1 + Math.sin(now / 70) * 0.08 : 1,
        },
      }),
      ...(s.mode !== 'wake' &&
        !hushed(s) && { dash: { on: wait === 0, title: label('dash'), left: wait } }),
      ...(use && !run && { eat: { on: true, title: label(use), color: '#e59a00' } }),
      ...(!hushed(s) &&
        !run &&
        s.mode !== 'wake' && { run: { on: controls.running, title: '🏃' } }),
    });
  }
  /** 갈 데가 화면 밖이면 그쪽 가장자리에서 까딱인다 */
  function arrow(g: Ctx, box: { x: number; y: number; w: number; h: number }) {
    const goal = goalNow();
    if (!goal || seen(box, goal, -30)) return;
    const at = { x: (goal.x - box.x) * cam.z, y: (goal.y - box.y) * cam.z };
    const [cx, cy] = [view.width / 2, view.height / 2];
    const a = Math.atan2(at.y - cy, at.x - cx);
    const x = Math.min(view.width - 30, Math.max(30, cx + Math.cos(a) * view.width));
    const y = Math.min(view.height - 252, Math.max(112, cy + Math.sin(a) * view.height));
    const k = calm ? 0 : Math.sin(now / 160) * 4;
    g.save();
    g.translate(x + Math.cos(a) * k, y + Math.sin(a) * k);
    disc(g, 0, 0, 17, 'rgba(255,246,224,0.92)');
    g.rotate(a);
    g.fillStyle = '#e59a00';
    g.beginPath();
    g.moveTo(11, 0);
    g.lineTo(-6, -9);
    g.lineTo(-2, 0);
    g.lineTo(-6, 9);
    g.fill();
    g.restore();
  }
  function goalNow(): Point | null {
    if (s.mode === 'run') return s.me.y < 530 ? NECK : s.me.y < 980 ? GATE : HOME;
    if (!s.worn) return s.clothes;
    if (s.lid || s.me.y > GATE.y) return GATE;
    if (!s.greeted) return HALL;
    return s.me.y > NECK.y ? NECK : CHIEF;
  }
  function cards(g: Ctx) {
    const greet = s.greet!;
    const on = greet.phase === 'wait';
    for (const [i, c] of CARDS.entries()) {
      const { x, y } = cardAt(i);
      g.globalAlpha = on ? 1 : 0.5;
      g.fillStyle = '#fff6e0';
      g.strokeStyle = on ? '#e59a00' : '#8d6b45';
      g.lineWidth = on ? 4 : 2;
      g.beginPath();
      g.roundRect(x - CARD.w / 2, y - CARD.h / 2, CARD.w, CARD.h, 14);
      g.fill();
      g.stroke();
      g.save();
      g.translate(x - (c.id === 'elbow' ? 6 : c.id === 'shoulder' ? -5 : 4), y - 1);
      g.scale(1.05, 1.05);
      drawBumper(g, c.id, 1, { shirt: '#4a4038', hat: 'none' });
      g.restore();
      textAt(g, label(c.id), x, y + 23, 13, INK, false);
      if (!controls.touch) textAt(g, c.mark, x - 34, y - 21, 15, '#8d6b45', false);
    }
    g.globalAlpha = 1;
    const huh = greet.phase === 'huh';
    // 몇 번째인가
    for (let i = 0; i < greet.show.length && !huh; i++)
      disc(
        g,
        view.width / 2 + (i - (greet.show.length - 1) / 2) * 22,
        view.height - 98,
        7,
        i < greet.done ? '#4fae5a' : 'rgba(255,255,255,0.75)',
      );
    if (!huh) return;
    const y = view.height - HUM.up;
    const k = calm ? 1 : 1 + Math.sin(now / 90) * 0.05;
    g.save();
    g.translate(view.width / 2, y);
    g.scale(k, k);
    g.fillStyle = '#e59a00';
    g.strokeStyle = '#fff';
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(-HUM.w / 2, -HUM.h / 2, HUM.w, HUM.h, 18);
    g.fill();
    g.stroke();
    textAt(g, label(controls.touch ? 'ahem' : 'ahemKey'), 0, 0, 20, '#fff', false);
    g.restore();
    // 남은 시간
    const left = Math.max(0, (greet.until - s.t) / 2000);
    g.fillStyle = '#ffd43b';
    g.fillRect(view.width / 2 - (HUM.w / 2) * left, y + HUM.h / 2 + 4, HUM.w * left, 4);
  }

  return {
    update,
    render,
    currentResult: result,
    inspect: () => ({
      ...result(),
      mode: s.mode,
      me: { x: s.me.x, y: s.me.y },
      worn: s.worn,
      open: s.gateOpen !== null,
      greeted: s.greeted,
      greet: s.greet && { phase: s.greet.phase, want: s.greet.show[s.greet.done] ?? null },
      snore: s.snore && { phase: s.snore.phase, brows: s.snore.brows },
      clings: s.run ? clings(s.run) : 0,
      lidReady: s.run ? s.run.t >= s.run.lidReady : false,
      barrels: s.run?.barrels.filter((b) => b.at - s.run!.t < BARREL.warn).length ?? 0,
      view,
    }),
  };
}
export const maskMinigame = defineMinigame<MaskPlan, MaskResult>('mask', createMaskScene, {
  pad: true,
});
